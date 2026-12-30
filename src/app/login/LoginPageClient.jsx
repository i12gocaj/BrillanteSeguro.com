'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { BrandLockup } from '@/components/branding/Brand'
import { Input } from '@/components/ui/FormFields'
import { Alert, Spinner } from '@/components/ui/Common'
import { isValidEmail } from '@/lib/utils'
import { resendSignupConfirmation } from '@/lib/supabase'

const RESEND_COOLDOWN_SECONDS = 300
const RESEND_STORAGE_KEY = 'bse_resend_confirmation_at'

export default function LoginPageClient() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const pendingVerification = searchParams.get('pendingVerification') === '1'
    const authRequired = searchParams.get('reason') === 'auth'
    const nextParam = searchParams.get('next')
    const redirectTo = typeof nextParam === 'string' ? nextParam : ''
    const passwordReset = searchParams.get('passwordReset') === '1'
    const { login, loading, user, clearError } = useAuth()

    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [errors, setErrors] = useState({})
    const [authError, setAuthError] = useState(null)
    const [resendMessage, setResendMessage] = useState(null)
    const [resendMessageType, setResendMessageType] = useState('success')
    const [resendingConfirmation, setResendingConfirmation] = useState(false)
    const [resendCooldownRemaining, setResendCooldownRemaining] = useState(0)
    const [submitting, setSubmitting] = useState(false)

    useEffect(() => {
        clearError()
        setAuthError(null)
        setResendMessage(null)

        try {
            const storedTimestamp = Number(localStorage.getItem(RESEND_STORAGE_KEY) || 0)
            if (storedTimestamp > 0) {
                const elapsed = Math.floor((Date.now() - storedTimestamp) / 1000)
                const remaining = Math.max(0, RESEND_COOLDOWN_SECONDS - elapsed)
                setResendCooldownRemaining(remaining)
            }
        } catch {
            // localStorage may not be available
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (resendCooldownRemaining <= 0) return undefined

        const timer = window.setInterval(() => {
            setResendCooldownRemaining((current) => Math.max(0, current - 1))
        }, 1000)

        return () => window.clearInterval(timer)
    }, [resendCooldownRemaining])

    useEffect(() => {
        if (loading || !user) return

        const safeRedirect = typeof redirectTo === 'string' && redirectTo.startsWith('/') && !redirectTo.startsWith('/login')
            ? redirectTo
            : '/'

        router.replace(safeRedirect)
    }, [loading, redirectTo, router, user])

    const validate = () => {
        const newErrors = {}

        if (!email.trim()) {
            newErrors.email = 'El email es obligatorio'
        } else if (!isValidEmail(email)) {
            newErrors.email = 'Introduce un email válido'
        }

        if (!password) {
            newErrors.password = 'La contraseña es obligatoria'
        }

        setErrors(newErrors)
        return Object.keys(newErrors).length === 0
    }

    const handleResendConfirmation = async () => {
        const normalizedEmail = email.trim()

        if (!normalizedEmail) {
            setAuthError('Escribe tu email para reenviar la confirmación')
            return
        }

        if (!isValidEmail(normalizedEmail)) {
            setAuthError('Introduce un email válido')
            return
        }

        if (resendCooldownRemaining > 0) {
            return
        }

        setResendingConfirmation(true)
        setAuthError(null)
        setResendMessage(null)

        try {
            const result = await resendSignupConfirmation(normalizedEmail)
            const fallbackMessage = 'Te hemos reenviado el email de confirmación. Revisa también spam o la pestaña de promociones.'

            if (result?.status === 'already_confirmed') {
                // Caso habitual: la cuenta ya está activa y el usuario está
                // intentando resolver un "no puedo entrar" que en realidad
                // es una contraseña olvidada, no una cuenta sin confirmar.
                setResendMessageType('info')
                setResendMessage(result.message || 'Tu cuenta ya está confirmada. Usa "¿Olvidaste tu contraseña?" para recuperar el acceso.')
            } else if (result?.status === 'rate_limited') {
                setResendMessageType('info')
                setResendMessage(result.message || fallbackMessage)
            } else {
                setResendMessageType('success')
                setResendMessage(result?.message || fallbackMessage)
            }

            try {
                localStorage.setItem(RESEND_STORAGE_KEY, String(Date.now()))
            } catch {
                // ignore localStorage errors
            }
            setResendCooldownRemaining(RESEND_COOLDOWN_SECONDS)
        } catch (err) {
            console.error('Resend confirmation error:', err)
            setAuthError(err.message || 'No se pudo reenviar la confirmación')
        } finally {
            setResendingConfirmation(false)
        }
    }

    const handleAuthNavigation = (href) => (event) => {
        event.preventDefault()
        setAuthError(null)
        setResendMessage(null)
        clearError()
        window.location.assign(href)
    }

    const handleSubmit = async (e) => {
        e.preventDefault()

        if (!validate()) return

        try {
            setSubmitting(true)
            await login(email, password)
            const safeRedirect = typeof redirectTo === 'string' && redirectTo.startsWith('/') && !redirectTo.startsWith('/login')
                ? redirectTo
                : '/'
            router.push(safeRedirect)
        } catch (err) {
            console.error('Login error:', err)
            setAuthError(err.message || 'No se pudo iniciar sesión')
            setResendMessage(null)
        } finally {
            setSubmitting(false)
        }
    }

    const canResendConfirmation = pendingVerification || authError?.includes('Email no confirmado')

    return (
        <div className="auth-shell">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative w-full max-w-md"
            >
                {/* Logo */}
                <div className="text-center mb-8">
                    <Link href="/" className="inline-flex">
                        <BrandLockup tagline="Seguridad vecinal en Córdoba" />
                    </Link>
                </div>

                <div className="card">
                    <h1 className="text-2xl font-bold text-dark-100 mb-2 text-center">
                        Iniciar sesión
                    </h1>
                    <p className="text-dark-400 text-center mb-6">
                        Accede a tu cuenta
                    </p>

                    <form onSubmit={handleSubmit} noValidate className="space-y-4">
                        {pendingVerification && (
                            <Alert type="info">
                                Cuenta creada. Revisa tu email y confirma el acceso antes de iniciar sesión. Si no lo ves, comprueba también la carpeta de no deseado o spam.
                            </Alert>
                        )}

                        {passwordReset && (
                            <Alert type="success">
                                Contraseña actualizada. Ya puedes iniciar sesión con la nueva clave.
                            </Alert>
                        )}

                        {authRequired && (
                            <Alert type="info">
                                Inicia sesión para acceder a la sección que intentabas abrir.
                            </Alert>
                        )}

                        {/* Error Alert */}
                        {authError && (
                            <Alert type="error" onClose={() => setAuthError(null)}>
                                {authError}
                            </Alert>
                        )}

                        {resendMessage && (
                            <Alert type={resendMessageType} onClose={() => setResendMessage(null)}>
                                <div className="space-y-2">
                                    <p>{resendMessage}</p>
                                    {resendMessageType === 'info' && resendMessage?.toLowerCase().includes('confirmada') && (
                                        <Link
                                            href="/recuperar"
                                            onClick={handleAuthNavigation('/recuperar')}
                                            className="inline-flex text-sm font-medium text-primary-400 hover:underline"
                                        >
                                            Ir a recuperar contraseña →
                                        </Link>
                                    )}
                                </div>
                            </Alert>
                        )}

                        {/* Email */}
                        <Input
                            label="Email"
                            name="email"
                            type="email"
                            value={email}
                            onChange={(e) => {
                                setEmail(e.target.value)
                                if (errors.email) setErrors(prev => ({ ...prev, email: null }))
                                if (authError) setAuthError(null)
                                clearError()
                            }}
                            autoComplete="email"
                            placeholder="tu@email.com"
                            error={errors.email}
                        />

                        {/* Password */}
                        <Input
                            label="Contraseña"
                            name="password"
                            type="password"
                            value={password}
                            onChange={(e) => {
                                setPassword(e.target.value)
                                if (errors.password) setErrors(prev => ({ ...prev, password: null }))
                                if (authError) setAuthError(null)
                                clearError()
                            }}
                            autoComplete="current-password"
                            placeholder="Tu contraseña"
                            error={errors.password}
                        />

                        {canResendConfirmation && (
                            <div className="rounded-2xl border border-white/10 bg-dark-950/35 px-4 py-3">
                                <p className="text-sm text-dark-300">
                                    No has confirmado tu cuenta todavía. Introduce tu email y reenvía la confirmación.
                                </p>
                                <button
                                    type="button"
                                    onClick={handleResendConfirmation}
                                    disabled={resendingConfirmation || resendCooldownRemaining > 0}
                                    className="mt-3 btn-secondary w-full"
                                >
                                    {resendingConfirmation
                                        ? 'Reenviando…'
                                        : resendCooldownRemaining > 0
                                            ? `Espera ${Math.floor(resendCooldownRemaining / 60)}:${String(resendCooldownRemaining % 60).padStart(2, '0')} para reenviar`
                                            : 'Reenviar confirmación'}
                                </button>
                            </div>
                        )}

                        {/* Forgot password link */}
                        <div className="text-right">
                            <Link href="/recuperar" onClick={handleAuthNavigation('/recuperar')} className="text-sm text-primary-400 hover:underline">
                                ¿Olvidaste tu contraseña?
                            </Link>
                        </div>

                        {/* Submit */}
                        <button
                            type="submit"
                            disabled={submitting}
                            className="btn-primary w-full btn-lg"
                        >
                            {submitting ? (
                                <Spinner size="sm" className="border-white/30 border-t-white" />
                            ) : (
                                'Entrar'
                            )}
                        </button>
                    </form>

                    {/* Register link */}
                    <p className="text-center text-dark-400 mt-6">
                        ¿No tienes cuenta?{' '}
                        <Link href="/registro" onClick={handleAuthNavigation('/registro')} className="text-primary-400 hover:underline font-medium">
                            Regístrate
                        </Link>
                    </p>
                </div>
            </motion.div>
        </div>
    )
}
