'use client'

import { useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { BrandLockup } from '@/components/branding/Brand'
import { supabase } from '@/lib/supabase'
import { Input } from '@/components/ui/FormFields'
import { Alert, Spinner } from '@/components/ui/Common'
import { isValidEmail } from '@/lib/utils'

export default function RecuperarPage() {
    const [email, setEmail] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [success, setSuccess] = useState(false)
    const [emailError, setEmailError] = useState(null)

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError(null)
        setEmailError(null)

        if (!email.trim()) {
            setEmailError('El email es obligatorio')
            return
        }

        if (!isValidEmail(email)) {
            setEmailError('Introduce un email válido')
            return
        }

        setLoading(true)

        try {
            const { error } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/reset-password`,
            })

            if (error) throw error

            setSuccess(true)
        } catch (err) {
            console.error('Reset password error:', err)
            setError('Error al enviar el email de recuperación. Inténtalo de nuevo.')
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
                {/* Logo */}
                <div className="text-center mb-8">
                    <Link href="/" className="inline-flex">
                        <BrandLockup tagline="Seguridad vecinal en Córdoba" />
                    </Link>
                </div>

                <div className="card">
                    {success ? (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="text-center py-6"
                        >
                            <div className="text-5xl mb-4">📧</div>
                            <h2 className="text-xl font-semibold text-success-400 mb-2">
                                Email enviado
                            </h2>
                            <p className="text-dark-400 mb-6">
                                Revisa tu bandeja de entrada (y spam) para restablecer tu contraseña.
                            </p>
                            <Link href="/login" className="btn-primary">
                                Volver al inicio de sesión
                            </Link>
                        </motion.div>
                    ) : (
                        <>
                            <h1 className="text-2xl font-bold text-dark-100 mb-2 text-center">
                                Recuperar contraseña
                            </h1>
                            <p className="text-dark-400 text-center mb-6">
                                Te enviaremos un enlace para restablecer tu contraseña
                            </p>

                            <form onSubmit={handleSubmit} noValidate className="space-y-4">
                                {error && (
                                    <Alert type="error" onClose={() => setError(null)}>
                                        {error}
                                    </Alert>
                                )}

                                <Input
                                    label="Email"
                                    name="email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => {
                                        setEmail(e.target.value)
                                        setEmailError(null)
                                    }}
                                    autoComplete="email"
                                    placeholder="tu@email.com"
                                    error={emailError}
                                />

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="btn-primary w-full btn-lg"
                                >
                                    {loading ? (
                                        <Spinner size="sm" className="border-white/30 border-t-white" />
                                    ) : (
                                        'Enviar enlace de recuperación'
                                    )}
                                </button>
                            </form>

                            <p className="text-center text-dark-400 mt-6">
                                <Link href="/login" className="text-primary-400 hover:underline font-medium">
                                    ← Volver al inicio de sesión
                                </Link>
                            </p>
                        </>
                    )}
                </div>
            </motion.div>
        </div>
    )
}
