'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { DataProtectionNotice } from '@/components/legal/DataProtectionNotice'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { BrandLockup } from '@/components/branding/Brand'
import { Input, Checkbox } from '@/components/ui/FormFields'
import { Alert, Spinner } from '@/components/ui/Common'
import { isValidEmail, isValidPhone } from '@/lib/utils'

export default function RegistroPage() {
    const router = useRouter()
    const { register, loading, clearError } = useAuth()

    const [formData, setFormData] = useState({
        nombre: '',
        email: '',
        password: '',
        confirmPassword: '',
        direccion_aproximada: '',
        telefono: '',
        aceptaPrivacidad: false,
        aceptaComunidadAbierta: false,
    })

    const [errors, setErrors] = useState({})
    const [success, setSuccess] = useState(null)
    const [authError, setAuthError] = useState(null)

    useEffect(() => {
        clearError()
        setAuthError(null)
        // Only needed once when the page mounts.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }))
        // Clear field error on change
        if (errors[name]) {
            setErrors(prev => ({ ...prev, [name]: null }))
        }
        if (authError) {
            setAuthError(null)
        }
        clearError()
    }

    const validate = () => {
        const newErrors = {}

        if (!formData.nombre.trim()) {
            newErrors.nombre = 'El nombre es obligatorio'
        }

        if (!formData.email.trim()) {
            newErrors.email = 'El email es obligatorio'
        } else if (!isValidEmail(formData.email)) {
            newErrors.email = 'Introduce un email válido'
        }

        if (!formData.password) {
            newErrors.password = 'La contraseña es obligatoria'
        } else if (formData.password.length < 6) {
            newErrors.password = 'Mínimo 6 caracteres'
        }

        if (!formData.confirmPassword) {
            newErrors.confirmPassword = 'Confirma la contraseña'
        } else if (formData.password !== formData.confirmPassword) {
            newErrors.confirmPassword = 'Las contraseñas no coinciden'
        }

        if (!formData.telefono) {
            newErrors.telefono = 'El teléfono es obligatorio'
        } else if (!isValidPhone(formData.telefono)) {
            newErrors.telefono = 'Introduce un teléfono válido'
        }

        if (!formData.direccion_aproximada.trim()) {
            newErrors.direccion_aproximada = 'La dirección es obligatoria'
        }

        if (!formData.aceptaPrivacidad) {
            newErrors.aceptaPrivacidad = 'Debes aceptar la política de privacidad'
        }

        if (!formData.aceptaComunidadAbierta) {
            newErrors.aceptaComunidadAbierta = 'Debes aceptar las condiciones de visibilidad y registro abierto'
        }

        setErrors(newErrors)
        return Object.keys(newErrors).length === 0
    }

    const handleAuthNavigation = (href) => (event) => {
        event.preventDefault()
        setAuthError(null)
        clearError()
        window.location.assign(href)
    }

    const handleSubmit = async (e) => {
        e.preventDefault()

        if (!validate()) return

        try {
            // Sanitizar espacios en todos los campos de texto
            const result = await register({
                email: formData.email.trim(),
                password: formData.password,
                nombre: formData.nombre.trim(),
                direccion_aproximada: formData.direccion_aproximada.trim(),
                telefono: formData.telefono.trim(),
            })

            const requiresEmailConfirmation = !result.session
            setSuccess(requiresEmailConfirmation ? 'confirmacion' : 'activa')
            setTimeout(() => {
                if (requiresEmailConfirmation) {
                    router.push('/login?pendingVerification=1')
                    return
                }

                router.push('/')
            }, 2000)
        } catch (err) {
            console.error('Registration error:', err)
            setAuthError(err.message || 'No se pudo crear la cuenta')
        }
    }

    return (
        <div className="auth-shell">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative w-full max-w-lg"
            >
                {/* Logo */}
                <div className="text-center mb-8">
                    <Link href="/" className="inline-flex">
                        <BrandLockup tagline="Seguridad vecinal en Córdoba" />
                    </Link>
                </div>

                <div className="card">
                    <h1 className="text-2xl font-bold text-dark-100 mb-2 text-center">
                        Crear cuenta
                    </h1>
                    <p className="text-dark-400 text-center mb-6">
                        Únete a tu comunidad vecinal
                    </p>

                    {success ? (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="text-center py-8"
                        >
                            <div className="text-5xl mb-4">✅</div>
                            <h2 className="text-xl font-semibold text-success-400 mb-2">
                                {success === 'confirmacion' ? 'Cuenta creada' : '¡Cuenta creada correctamente!'}
                            </h2>
                            <p className="text-dark-400">
                                {success === 'confirmacion'
                                    ? 'Revisa tu email y confirma la cuenta para poder entrar. Si no lo ves, mira también en no deseado o spam.'
                                    : 'Redirigiendo al inicio...'}
                            </p>
                        </motion.div>
                    ) : (
                        <form onSubmit={handleSubmit} noValidate className="space-y-4">
                            {/* Error Alert */}
                            {authError && (
                                <Alert type="error" onClose={() => setAuthError(null)}>
                                    {authError}
                                </Alert>
                            )}

                            {/* Nombre */}
                            <Input
                                label="Nombre completo"
                                name="nombre"
                                value={formData.nombre}
                                onChange={handleChange}
                                autoComplete="name"
                                placeholder="Tu nombre completo visible"
                                error={errors.nombre}
                            />

                            {/* Email */}
                            <Input
                                label="Email"
                                name="email"
                                type="email"
                                value={formData.email}
                                onChange={handleChange}
                                autoComplete="email"
                                placeholder="tu@email.com"
                                error={errors.email}
                            />

                            {/* Contraseñas */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input
                                    label="Contraseña"
                                    name="password"
                                    type="password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    autoComplete="new-password"
                                    placeholder="Mínimo 6 caracteres"
                                    error={errors.password}
                                />
                                <Input
                                    label="Repetir contraseña"
                                    name="confirmPassword"
                                    type="password"
                                    value={formData.confirmPassword}
                                    onChange={handleChange}
                                    autoComplete="new-password"
                                    placeholder="Repetir contraseña"
                                    error={errors.confirmPassword}
                                />
                            </div>

                            <Input
                                label="Dirección en Córdoba *"
                                name="direccion_aproximada"
                                value={formData.direccion_aproximada}
                                onChange={handleChange}
                                autoComplete="street-address"
                                placeholder="Ej: Avenida principal"
                                hint="Sin piso ni puerta. Se usará como referencia para tus avisos y sugerencias de ubicación."
                                error={errors.direccion_aproximada}
                                required
                            />

                            {/* Teléfono */}
                            <Input
                                label="Teléfono"
                                name="telefono"
                                type="tel"
                                value={formData.telefono}
                                onChange={handleChange}
                                autoComplete="tel"
                                placeholder="600123456"
                                error={errors.telefono}
                                hint="Obligatorio para verificar cuenta"
                            />

                            <DataProtectionNotice />

                            {/* Privacidad */}
                            <div className="pt-2">
                                <Checkbox
                                    label="Acepto la política de privacidad"
                                    name="aceptaPrivacidad"
                                    checked={formData.aceptaPrivacidad}
                                    onChange={handleChange}
                                    error={errors.aceptaPrivacidad}
                                />
                                <Checkbox
                                    className="mt-3 items-start"
                                    label="Entiendo y acepto que el registro es abierto, que no se valida si una persona registrada es realmente vecina del barrio y que cualquier contenido que publique podrá ser visible para cualquier persona registrada."
                                    name="aceptaComunidadAbierta"
                                    checked={formData.aceptaComunidadAbierta}
                                    onChange={handleChange}
                                    error={errors.aceptaComunidadAbierta}
                                />
                                <p className="mt-2 text-sm text-dark-400">
                                    Puedes revisar la{' '}
                                    <Link href="/privacidad" className="text-primary-400 hover:underline">
                                        política de privacidad
                                    </Link>, el{' '}
                                    <Link href="/aviso-legal" className="text-primary-400 hover:underline">
                                        aviso legal
                                    </Link>, la{' '}
                                    <Link href="/cookies" className="text-primary-400 hover:underline">
                                        política de cookies
                                    </Link>{' '}
                                    y los{' '}
                                    <Link href="/terminos" className="text-primary-400 hover:underline">
                                        términos de uso
                                    </Link>{' '}
                                    antes de continuar.
                                </p>
                            </div>

                            {/* Submit */}
                            <button
                                type="submit"
                                disabled={loading}
                                className="btn-primary w-full btn-lg mt-6"
                            >
                                {loading ? (
                                    <Spinner size="sm" className="border-white/30 border-t-white" />
                                ) : (
                                    'Crear cuenta'
                                )}
                            </button>
                        </form>
                    )}

                    {/* Login link */}
                    {!success && (
                    <p className="text-center text-dark-400 mt-6">
                        ¿Ya tienes cuenta?{' '}
                        <Link href="/login" onClick={handleAuthNavigation('/login')} className="text-primary-400 hover:underline font-medium">
                            Inicia sesión
                        </Link>
                    </p>
                    )}
                </div>
            </motion.div>
        </div>
    )
}
