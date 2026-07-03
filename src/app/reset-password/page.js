'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { BrandLockup } from '@/components/branding/Brand'
import { supabase } from '@/lib/supabase'
import { Input } from '@/components/ui/FormFields'
import { Alert, Spinner } from '@/components/ui/Common'

const PASSWORD_RECOVERY_STORAGE_KEY = 'bs-password-recovery'

function getRecoveryContextFromLocation() {
    if (typeof window === 'undefined') {
        return { authCode: null, hasRecoveryHint: false }
    }

    const searchParams = new URLSearchParams(window.location.search)
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const authCode = searchParams.get('code')
    const type = searchParams.get('type') || hashParams.get('type')
    const tokenHash = searchParams.get('token_hash') || hashParams.get('token_hash')
    const accessToken = searchParams.get('access_token') || hashParams.get('access_token')
    const refreshToken = searchParams.get('refresh_token') || hashParams.get('refresh_token')

    return {
        authCode,
        hasRecoveryHint: Boolean(type === 'recovery' || tokenHash || accessToken || refreshToken || authCode)
    }
}

export default function ResetPasswordPage() {
    const router = useRouter()
    const [loading, setLoading] = useState(false)
    const [checkingSession, setCheckingSession] = useState(true)
    const [hasRecoverySession, setHasRecoverySession] = useState(false)
    const [error, setError] = useState(null)
    const [success, setSuccess] = useState(false)
    const [formData, setFormData] = useState({
        password: '',
        confirmPassword: ''
    })

    useEffect(() => {
        let isMounted = true

        async function validateRecoverySession() {
            try {
                const recoveryContext = getRecoveryContextFromLocation()
                const storedRecoverySession = window.sessionStorage.getItem(PASSWORD_RECOVERY_STORAGE_KEY) === '1'
                let { data } = await supabase.auth.getSession()

                if (!data.session && recoveryContext.authCode && !storedRecoverySession) {
                    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(recoveryContext.authCode)
                    if (exchangeError) throw exchangeError
                    const refreshedSession = await supabase.auth.getSession()
                    data = refreshedSession.data
                }

                if (!isMounted) return

                const isValidRecoverySession = Boolean(data.session) && (recoveryContext.hasRecoveryHint || storedRecoverySession)

                if (isValidRecoverySession) {
                    window.sessionStorage.setItem(PASSWORD_RECOVERY_STORAGE_KEY, '1')
                } else {
                    window.sessionStorage.removeItem(PASSWORD_RECOVERY_STORAGE_KEY)
                }

                setHasRecoverySession(isValidRecoverySession)
            } catch (err) {
                console.error('Validate recovery session error:', err)
                if (isMounted) {
                    setError('No se pudo validar el enlace de recuperación.')
                    setHasRecoverySession(false)
                }
            } finally {
                if (isMounted) {
                    setCheckingSession(false)
                }
            }
        }

        validateRecoverySession()

        return () => {
            isMounted = false
        }
    }, [])

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError(null)

        if (formData.password.length < 6) {
            setError('La contraseña debe tener al menos 6 caracteres')
            return
        }

        if (formData.password !== formData.confirmPassword) {
            setError('Las contraseñas no coinciden')
            return
        }

        setLoading(true)

        try {
            const { error: updateError } = await supabase.auth.updateUser({
                password: formData.password
            })

            if (updateError) throw updateError

            window.sessionStorage.removeItem(PASSWORD_RECOVERY_STORAGE_KEY)

            try {
                await supabase.auth.signOut({ scope: 'local' })
            } catch (signOutError) {
                console.warn('Could not clear recovery session locally:', signOutError)
            }

            setSuccess(true)
            setTimeout(() => {
                router.replace('/login?passwordReset=1')
            }, 2000)
        } catch (err) {
            console.error('Reset password error:', err)
            setError('No se pudo actualizar la contraseña. Solicita un nuevo enlace.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="auth-shell">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative w-full max-w-md"
            >
                <div className="text-center mb-8">
                    <Link href="/" className="inline-flex">
                        <BrandLockup tagline="Seguridad vecinal en Córdoba" />
                    </Link>
                </div>

                <div className="card">
                    {checkingSession ? (
                        <div className="py-12 flex items-center justify-center">
                            <Spinner size="lg" />
                        </div>
                    ) : success ? (
                        <div className="text-center py-8">
                            <div className="text-5xl mb-4">✅</div>
                            <h1 className="text-2xl font-bold text-success-400 mb-2">Contraseña actualizada</h1>
                            <p className="text-dark-400">Redirigiendo al inicio de sesión...</p>
                        </div>
                    ) : hasRecoverySession ? (
                        <>
                            <h1 className="text-2xl font-bold text-dark-100 mb-2 text-center">
                                Nueva contraseña
                            </h1>
                            <p className="text-dark-400 text-center mb-6">
                                Introduce tu nueva contraseña para recuperar el acceso.
                            </p>

                            <form onSubmit={handleSubmit} noValidate className="space-y-4">
                                {error && (
                                    <Alert type="error" onClose={() => setError(null)}>
                                        {error}
                                    </Alert>
                                )}

                                <Input
                                    label="Nueva contraseña"
                                    name="password"
                                    type="password"
                                    value={formData.password}
                                    onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                                    autoComplete="new-password"
                                    placeholder="Mínimo 6 caracteres"
                                />

                                <Input
                                    label="Confirmar contraseña"
                                    name="confirmPassword"
                                    type="password"
                                    value={formData.confirmPassword}
                                    onChange={(e) => setFormData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                                    autoComplete="new-password"
                                    placeholder="Repite la contraseña"
                                />

                                <button type="submit" disabled={loading} className="btn-primary w-full btn-lg">
                                    {loading ? <Spinner size="sm" className="border-white/30 border-t-white" /> : 'Guardar contraseña'}
                                </button>
                            </form>
                        </>
                    ) : (
                        <div className="text-center py-8">
                            <div className="text-5xl mb-4">⚠️</div>
                            <h1 className="text-2xl font-bold text-dark-100 mb-2">Enlace no válido</h1>
                            <p className="text-dark-400 mb-6">
                                El enlace ha caducado o ya no es válido. Solicita uno nuevo para continuar.
                            </p>
                            <Link href="/recuperar" className="btn-primary">
                                Solicitar nuevo enlace
                            </Link>
                        </div>
                    )}
                </div>
            </motion.div>
        </div>
    )
}
