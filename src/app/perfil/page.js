'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Header, BottomNav } from '@/components/layout/Header'
import { Input } from '@/components/ui/FormFields'
import { Alert, ConfirmDialog, Spinner } from '@/components/ui/Common'
import { clearLocalSupabaseAuthState, deleteCurrentUserAccount, updateProfile, getNotificationPreferences, upsertNotificationPreferences } from '@/lib/supabase'
import { supabase } from '@/lib/supabase'
import { buildAbsoluteAppUrl, CATEGORIA_MERCADO_LABELS, getCurrentAppPath, getLoginRedirectUrl, isValidPhone } from '@/lib/utils'

export default function PerfilPage() {
    const router = useRouter()
    const { user, profile, loading: authLoading, refreshProfile, logout } = useAuth()
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [success, setSuccess] = useState(false)
    const [changingPassword, setChangingPassword] = useState(false)
    const [passwordSuccess, setPasswordSuccess] = useState(false)
    const [passwords, setPasswords] = useState({ newPassword: '', confirmPassword: '' })
    const [passwordError, setPasswordError] = useState(null)

    // Email change state
    const [changingEmail, setChangingEmail] = useState(false)
    const [emailSuccess, setEmailSuccess] = useState(false)
    const [newEmail, setNewEmail] = useState('')
    const [emailError, setEmailError] = useState(null)
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [deletingAccount, setDeletingAccount] = useState(false)

    // Notification preferences state
    const [notifPrefs, setNotifPrefs] = useState(null)
    const [notifLoading, setNotifLoading] = useState(false)
    const [notifSaved, setNotifSaved] = useState(false)

    const [formData, setFormData] = useState({
        nombre: '',
        direccion_aproximada: '',
        telefono: '',
    })

    useEffect(() => {
        if (!authLoading && !user) {
            router.replace(getLoginRedirectUrl(getCurrentAppPath()))
            return
        }

        if (profile) {
            setFormData({
                nombre: profile.nombre || '',
                direccion_aproximada: profile.direccion_aproximada || '',
                telefono: profile.telefono || '',
            })
        }
    }, [profile, user, authLoading, router])

    // Load notification preferences
    useEffect(() => {
        if (!user) return
        getNotificationPreferences(user.id)
            .then(data => setNotifPrefs(data || { notify_incidentes: false, notify_mercado: false, categorias_mercado: [] }))
            .catch(() => setNotifPrefs({ notify_incidentes: false, notify_mercado: false, categorias_mercado: [] }))
    }, [user])

    const handleNotifToggle = async (field, value) => {
        const next = { ...notifPrefs, [field]: value }
        setNotifPrefs(next)
        setNotifSaved(false)
        setNotifLoading(true)
        try {
            await upsertNotificationPreferences(user.id, {
                notify_incidentes: next.notify_incidentes,
                notify_mercado: next.notify_mercado,
                categorias_mercado: next.categorias_mercado || []
            })
            setNotifSaved(true)
            setTimeout(() => setNotifSaved(false), 2000)
        } catch (err) {
            console.error('Error saving notification prefs:', err)
        } finally {
            setNotifLoading(false)
        }
    }

    const handleCategoryToggle = async (cat) => {
        const current = notifPrefs?.categorias_mercado || []
        const next = current.includes(cat)
            ? current.filter(c => c !== cat)
            : [...current, cat]
        await handleNotifToggle('categorias_mercado', next)
    }

    const normalizePhone = (value) => value.replace(/[^\d+]/g, '')

    const handleChange = (e) => {
        const { name, value } = e.target
        setFormData(prev => ({ ...prev, [name]: value }))
        setSuccess(false)
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        setLoading(true)
        setError(null)

        try {
            const cleanedTelefono = normalizePhone(formData.telefono.trim())

            if (!formData.nombre.trim()) {
                throw new Error('El nombre completo es obligatorio')
            }

            if (!cleanedTelefono) {
                throw new Error('El teléfono es obligatorio')
            }

            if (!isValidPhone(cleanedTelefono)) {
                throw new Error('Introduce un teléfono válido')
            }

            if (!formData.direccion_aproximada.trim()) {
                throw new Error('La dirección es obligatoria')
            }

            await updateProfile(user.id, {
                nombre: formData.nombre.trim(),
                direccion_aproximada: formData.direccion_aproximada.trim(),
                telefono: cleanedTelefono,
            })
            await refreshProfile()
            setSuccess(true)
        } catch (err) {
            const message = String(err?.message || '')
            if (message.includes('telefono_unico')) {
                setError('Ese teléfono ya está registrado en otra cuenta')
            } else if (message.toLowerCase().includes('duplicate key')) {
                setError('Ya existe otra cuenta con ese dato de contacto')
            } else {
                setError(message || 'Error al guardar los cambios')
            }
        } finally {
            setLoading(false)
        }
    }

    const handlePasswordChange = async (e) => {
        e.preventDefault()
        setPasswordError(null)
        setPasswordSuccess(false)

        if (passwords.newPassword.length < 6) {
            setPasswordError('La contraseña debe tener al menos 6 caracteres')
            return
        }

        if (passwords.newPassword !== passwords.confirmPassword) {
            setPasswordError('Las contraseñas no coinciden')
            return
        }

        setChangingPassword(true)

        try {
            const { error } = await supabase.auth.updateUser({ password: passwords.newPassword })
            if (error) throw error

            setPasswordSuccess(true)
            setPasswords({ newPassword: '', confirmPassword: '' })
        } catch (err) {
            console.error(err)
            setPasswordError('Error al cambiar la contraseña')
        } finally {
            setChangingPassword(false)
        }
    }

    const handleEmailChange = async (e) => {
        e.preventDefault()
        setEmailError(null)
        setEmailSuccess(false)

        if (!newEmail.trim()) {
            setEmailError('El email es obligatorio')
            return
        }

        // Basic email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        if (!emailRegex.test(newEmail)) {
            setEmailError('Introduce un email válido')
            return
        }

        if (newEmail === user?.email) {
            setEmailError('El nuevo email es igual al actual')
            return
        }

        setChangingEmail(true)

        try {
            const { error } = await supabase.auth.updateUser(
                { email: newEmail },
                { emailRedirectTo: buildAbsoluteAppUrl('/perfil') }
            )
            if (error) throw error

            setEmailSuccess(true)
            setNewEmail('')
        } catch (err) {
            console.error(err)
            setEmailError('Error al cambiar el email. Inténtalo de nuevo.')
        } finally {
            setChangingEmail(false)
        }
    }

    const handleLogout = async () => {
        await logout()
        router.push('/')
    }

    const handleDeleteAccount = async () => {
        setDeletingAccount(true)
        setError(null)

        try {
            await deleteCurrentUserAccount()
            clearLocalSupabaseAuthState()
            if (typeof window !== 'undefined') {
                window.location.replace('/')
            } else {
                router.replace('/')
            }
            return true
        } catch (err) {
            console.error(err)
            setError(err?.message || 'No se pudo eliminar la cuenta')
            return false
        } finally {
            setDeletingAccount(false)
        }
    }

    if (authLoading || !user) {
        return <div className="min-h-screen bg-dark-950 flex items-center justify-center"><Spinner size="xl" /></div>
    }

    const getRolLabel = (rol) => {
        switch (rol) {
            case 'administrador_barrio': return { label: 'Administrador', color: 'text-primary-400 bg-primary-500/20' }
            case 'moderador_barrio': return { label: 'Moderador', color: 'text-yellow-400 bg-yellow-500/20' }
            default: return { label: 'Vecino', color: 'text-green-400 bg-green-500/20' }
        }
    }

    const rolInfo = getRolLabel(profile?.rol)

    return (
        <div className="page-container">
            <Header />

            <main className="page-content max-w-2xl mx-auto">
                {/* Profile Header */}
                <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="relative mb-8 text-center"
                >
                    <div className="w-24 h-24 bg-gradient-to-br from-primary-500 to-accent-500 rounded-full mx-auto flex items-center justify-center text-4xl shadow-xl shadow-primary-500/20 mb-4">
                        {profile?.nombre ? profile.nombre.charAt(0).toUpperCase() : '👤'}
                    </div>
                    <h1 className="text-2xl font-bold text-white">{profile?.nombre || 'Mi Perfil'}</h1>
                    <p className="text-dark-400 text-sm">{user?.email}</p>
                    <span className={`inline-block mt-2 px-3 py-1 rounded-full text-xs font-medium ${rolInfo.color}`}>
                        {rolInfo.label}
                    </span>
                </motion.div>

                {error && <Alert type="error" onClose={() => setError(null)} className="mb-4">{error}</Alert>}
                {success && <Alert type="success" onClose={() => setSuccess(false)} className="mb-4">Cambios guardados correctamente</Alert>}

                {/* Personal Info Form */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="card mb-6"
                >
                    <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                        📝 Información Personal
                    </h3>
                    <form onSubmit={handleSubmit} noValidate className="space-y-4">
                        <Input
                            label="Nombre completo"
                            name="nombre"
                            value={formData.nombre}
                            onChange={handleChange}
                            autoComplete="name"
                            placeholder="Tu nombre completo visible"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Dirección en Córdoba *"
                                name="direccion_aproximada"
                                value={formData.direccion_aproximada}
                                onChange={handleChange}
                                autoComplete="street-address"
                                placeholder="Calle o edificio (sin piso)"
                                hint="Se usará como sugerencia al reportar incidentes"
                                required
                            />
                            <Input
                                label="Teléfono"
                                name="telefono"
                                type="tel"
                                value={formData.telefono}
                                onChange={handleChange}
                                autoComplete="tel"
                                inputMode="tel"
                                placeholder="+34600123456"
                                hint="Obligatorio. Se usará como contacto rápido en tus anuncios"
                                required
                            />
                            <div className="rounded-xl border border-dark-800 bg-dark-900/50 px-4 py-3 sm:col-span-2">
                                <p className="text-sm font-medium text-dark-200">Email principal</p>
                                <p className="text-sm text-dark-400 mt-1 break-all">{user?.email}</p>
                                <p className="text-xs text-dark-500 mt-2">Puedes cambiarlo en la sección inferior sin perder la sesión actual.</p>
                            </div>
                        </div>

                        <button type="submit" disabled={loading} className="btn-primary w-full">
                            {loading ? <Spinner size="sm" /> : 'Guardar cambios'}
                        </button>
                    </form>
                </motion.div>

                {/* Change Password */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="card mb-6"
                >
                    <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                        🔐 Cambiar Contraseña
                    </h3>

                    {passwordError && <Alert type="error" onClose={() => setPasswordError(null)} className="mb-4">{passwordError}</Alert>}
                    {passwordSuccess && <Alert type="success" onClose={() => setPasswordSuccess(false)} className="mb-4">Contraseña actualizada correctamente</Alert>}

                    <form onSubmit={handlePasswordChange} noValidate className="space-y-4">
                        <Input
                            label="Nueva contraseña"
                            name="newPassword"
                            type="password"
                            value={passwords.newPassword}
                            onChange={(e) => setPasswords(p => ({ ...p, newPassword: e.target.value }))}
                            autoComplete="new-password"
                            placeholder="Mínimo 6 caracteres"
                        />
                        <Input
                            label="Confirmar contraseña"
                            name="confirmPassword"
                            type="password"
                            value={passwords.confirmPassword}
                            onChange={(e) => setPasswords(p => ({ ...p, confirmPassword: e.target.value }))}
                            autoComplete="new-password"
                            placeholder="Repite la contraseña"
                        />
                        <button type="submit" disabled={changingPassword} className="btn-secondary w-full">
                            {changingPassword ? <Spinner size="sm" /> : 'Cambiar contraseña'}
                        </button>
                    </form>
                </motion.div>

                {/* Change Email */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.25 }}
                    className="card mb-6"
                >
                    <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                        📧 Cambiar Email
                    </h3>

                    {emailError && <Alert type="error" onClose={() => setEmailError(null)} className="mb-4">{emailError}</Alert>}
                    {emailSuccess && (
                        <Alert type="success" onClose={() => setEmailSuccess(false)} className="mb-4">
                            Se ha enviado un enlace de confirmación a tu nuevo email. Revisa tu bandeja de entrada.
                        </Alert>
                    )}

                    <p className="text-dark-400 text-sm mb-4">
                        Email actual: <span className="text-white">{user?.email}</span>
                    </p>

                    <form onSubmit={handleEmailChange} noValidate className="space-y-4">
                        <Input
                            label="Nuevo email"
                            name="newEmail"
                            type="email"
                            value={newEmail}
                            onChange={(e) => setNewEmail(e.target.value)}
                            autoComplete="email"
                            placeholder="nuevo@email.com"
                        />
                        <button type="submit" disabled={changingEmail} className="btn-secondary w-full">
                            {changingEmail ? <Spinner size="sm" /> : 'Cambiar email'}
                        </button>
                    </form>
                </motion.div>

                {/* Account info */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                    className="card mb-6"
                >
                    <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                        ℹ️ Información de Cuenta
                    </h3>
                    <div className="space-y-3 text-sm">
                        <div className="flex justify-between py-2 border-b border-dark-700">
                            <span className="text-dark-400">Email</span>
                            <span className="text-dark-200">{user?.email}</span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-dark-700">
                            <span className="text-dark-400">Rol</span>
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${rolInfo.color}`}>{rolInfo.label}</span>
                        </div>
                        <div className="flex justify-between py-2">
                            <span className="text-dark-400">Miembro desde</span>
                            <span className="text-dark-200">
                                {profile?.fecha_alta ? new Date(profile.fecha_alta).toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' }) : '-'}
                            </span>
                        </div>
                    </div>
                </motion.div>

                {/* Notification Preferences */}
                {notifPrefs && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                        className="card mb-6"
                    >
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                                🔔 Notificaciones por email
                            </h3>
                            {notifSaved && (
                                <span className="text-xs text-success-400 animate-pulse">✓ Guardado</span>
                            )}
                        </div>

                        <div className="space-y-4">
                            {/* Incidents toggle */}
                            <label className="flex items-center justify-between gap-4 cursor-pointer rounded-xl border border-white/10 bg-dark-900/50 px-4 py-3">
                                <div>
                                    <p className="text-sm font-medium text-dark-200">Avisos de incidencias nuevas</p>
                                    <p className="text-xs text-dark-500">Resumen de las últimas incidencias del barrio</p>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={notifPrefs.notify_incidentes}
                                    onChange={(e) => handleNotifToggle('notify_incidentes', e.target.checked)}
                                    disabled={notifLoading}
                                    className="h-5 w-5 rounded border-dark-600 bg-dark-800 text-primary-500 focus:ring-primary-500 focus:ring-offset-0 cursor-pointer"
                                />
                            </label>

                            {/* Marketplace toggle */}
                            <label className="flex items-center justify-between gap-4 cursor-pointer rounded-xl border border-white/10 bg-dark-900/50 px-4 py-3">
                                <div>
                                    <p className="text-sm font-medium text-dark-200">Avisos de productos del mercado</p>
                                    <p className="text-xs text-dark-500">Nuevos anuncios según tus categorías de interés</p>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={notifPrefs.notify_mercado}
                                    onChange={(e) => handleNotifToggle('notify_mercado', e.target.checked)}
                                    disabled={notifLoading}
                                    className="h-5 w-5 rounded border-dark-600 bg-dark-800 text-primary-500 focus:ring-primary-500 focus:ring-offset-0 cursor-pointer"
                                />
                            </label>

                            {/* Category chips (shown only when mercado is ON) */}
                            {notifPrefs.notify_mercado && (
                                <div className="rounded-xl border border-white/10 bg-dark-900/50 px-4 py-3">
                                    <p className="text-xs text-dark-400 mb-2">Categorías que te interesan <span className="text-dark-600">(vacío = todas)</span></p>
                                    <div className="flex flex-wrap gap-2">
                                        {Object.entries(CATEGORIA_MERCADO_LABELS).map(([key, label]) => {
                                            const active = (notifPrefs.categorias_mercado || []).includes(key)
                                            return (
                                                <button
                                                    key={key}
                                                    type="button"
                                                    onClick={() => handleCategoryToggle(key)}
                                                    disabled={notifLoading}
                                                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all border ${
                                                        active
                                                            ? 'bg-primary-500/20 text-primary-300 border-primary-500/40'
                                                            : 'bg-dark-800 text-dark-400 border-white/10 hover:border-white/20 hover:text-dark-200'
                                                    }`}
                                                >
                                                    {label}
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.35 }}
                    className="card mb-6 border border-danger-500/30 bg-danger-500/5"
                >
                    <h3 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
                        ⚠️ Eliminar Cuenta
                    </h3>
                    <p className="text-sm text-dark-300 mb-4">
                        Esta acción elimina tu acceso y tus datos asociados de la comunidad, incluidos anuncios, reportes y checklist.
                    </p>
                    <button
                        type="button"
                        onClick={() => setDeleteDialogOpen(true)}
                        disabled={deletingAccount}
                        className="btn-danger w-full"
                    >
                        {deletingAccount ? <Spinner size="sm" /> : 'Eliminar mi cuenta'}
                    </button>
                </motion.div>

                {/* Logout */}
                <motion.button
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 }}
                    onClick={handleLogout}
                    className="btn-danger w-full"
                >
                    Cerrar sesión
                </motion.button>
            </main>

            <ConfirmDialog
                isOpen={deleteDialogOpen}
                onClose={() => setDeleteDialogOpen(false)}
                onConfirm={handleDeleteAccount}
                title="Eliminar cuenta"
                message="¿Seguro que quieres borrar tu cuenta y todos tus datos? Esta acción es permanente."
                confirmLabel="Sí, eliminar"
                variant="danger"
            />

            <BottomNav />
        </div>
    )
}
