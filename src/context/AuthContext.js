'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { clearLocalSupabaseAuthState, supabase, signIn, signUp, signOut, getUserProfile, ensureProfileExists } from '@/lib/supabase'

const AuthContext = createContext({})

async function syncServerSessionCookieFromSession(session) {
    if (typeof window === 'undefined') return

    if (!session?.access_token) {
        await clearServerSessionCookie()
        return
    }

    await fetch('/api/session', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        credentials: 'same-origin',
        body: JSON.stringify({
            accessToken: session.access_token
        })
    })
}

async function syncServerSessionCookie() {
    if (typeof window === 'undefined') return

    const { data: { session } } = await supabase.auth.getSession()
    await syncServerSessionCookieFromSession(session)
}

async function clearServerSessionCookie() {
    if (typeof window === 'undefined') return

    await fetch('/api/session', {
        method: 'DELETE',
        credentials: 'same-origin'
    })
}

function withTimeout(promise, ms, timeoutMessage) {
    return Promise.race([
        promise,
        new Promise((_, reject) => {
            setTimeout(() => reject(new Error(timeoutMessage)), ms)
        })
    ])
}

// Traducción de errores de Supabase al español
function translateError(message) {
    const normalizedMessage = String(message || '').toLowerCase()
    const translations = [
        ['invalid login credentials', 'Credenciales incorrectas'],
        ['email not confirmed', 'Email no confirmado. Revisa tu bandeja de entrada.'],
        ['user already registered', 'Este email ya está registrado'],
        ['password should be at least 6 characters', 'La contraseña debe tener al menos 6 caracteres'],
        ['unable to validate email address: invalid format', 'Formato de email inválido'],
        ['email address is invalid', 'No se pudo validar ese email. Revisa la dirección o prueba otro proveedor.'],
        ['email address', 'No se pudo validar ese email. Revisa la dirección o prueba otro proveedor.'],
        ['signup requires a valid password', 'Se requiere una contraseña válida'],
        ['database error saving new user', 'Error al crear la cuenta. Por favor, inténtalo de nuevo.'],
        ['user not found', 'Usuario no encontrado'],
        ['email rate limit exceeded', 'Demasiados intentos. Espera unos minutos.'],
        ['over_email_send_rate_limit', 'Se ha alcanzado el límite de emails enviados. Espera unos minutos antes de intentarlo de nuevo.'],
        ['too many requests', 'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.'],
        ['for security purposes, you can only request this once every 60 seconds', 'Por seguridad, espera 60 segundos antes de intentarlo de nuevo'],
        ['new password should be different from the old password', 'La nueva contraseña debe ser diferente a la anterior'],
        ['telefono_unico', 'Este teléfono ya está registrado en otra cuenta'],
    ]

    for (const [en, es] of translations) {
        if (normalizedMessage.includes(en)) {
            return es
        }
    }

    // Si no hay traducción, devolver mensaje genérico en español
    if (normalizedMessage.includes('error') || normalizedMessage.includes('failed')) {
        return 'Ha ocurrido un error. Por favor, inténtalo de nuevo.'
    }

    return message
}

export function AuthProvider({ children }) {
    const pathname = usePathname()
    const [user, setUser] = useState(null)
    const [profile, setProfile] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const userIdRef = useRef(null)
    const accessTokenRef = useRef(null)
    const loadingRef = useRef(true)
    const profileRef = useRef(null)

    useEffect(() => {
        setError(null)
    }, [pathname])

    useEffect(() => {
        loadingRef.current = loading
    }, [loading])

    useEffect(() => {
        profileRef.current = profile
    }, [profile])

    useEffect(() => {
        if (loading) return

        const syncSession = async () => {
            try {
                if (user) {
                    await syncServerSessionCookie()
                } else {
                    await clearServerSessionCookie()
                }
            } catch (err) {
                console.warn('Could not sync server session cookie:', err.message)
            }
        }

        syncSession()
    }, [loading, user, profile?.rol])

    // Cargar sesión inicial y escuchar cambios
    useEffect(() => {
        let isMounted = true
        let authSubscription = null

        const applySignedOutState = () => {
            userIdRef.current = null
            accessTokenRef.current = null
            setUser(null)
            setProfile(null)
            setError(null)
            setLoading(false)
            setTimeout(() => {
                clearServerSessionCookie().catch((err) => {
                    console.warn('Could not clear server session cookie:', err.message)
                })
            }, 0)
        }

        // Función para cargar sesión y perfil
        const loadSessionAndProfile = async (session) => {
            if (!session?.user || !isMounted) {
                if (isMounted) setLoading(false)
                return
            }

            const isPasswordRecoveryRoute = typeof window !== 'undefined'
                && (() => {
                    const currentUrl = new URL(window.location.href)
                    const normalizedPathname = currentUrl.pathname.replace(/\/+$/, '') || '/'
                    return normalizedPathname === '/reset-password'
                        || (normalizedPathname === '/login' && currentUrl.searchParams.get('passwordReset') === '1')
                })()

            try {
                userIdRef.current = session.user.id
                accessTokenRef.current = session.access_token || null
                setUser(session.user)
                await syncServerSessionCookieFromSession(session)

                if (isPasswordRecoveryRoute) {
                    if (isMounted) setProfile(null)
                    return
                }

                // Ensure profile exists (creates if missing)
                try {
                    await withTimeout(ensureProfileExists(session.user.id, {
                        email: session.user.email,
                        nombre: session.user.user_metadata?.nombre,
                        direccion_aproximada: session.user.user_metadata?.direccion_aproximada,
                        telefono: session.user.user_metadata?.telefono
                    }), 5000, 'Timeout asegurando el perfil')
                } catch (err) {
                    console.warn('Could not ensure profile exists:', err.message)
                }

                try {
                    const userProfile = await withTimeout(getUserProfile(session.user.id), 5000, 'Timeout cargando el perfil')
                    if (isMounted) setProfile(userProfile)
                } catch (err) {
                    console.warn('Could not load profile:', err.message)
                }
            } finally {
                // ALWAYS set loading to false, even if profile loading fails
                if (isMounted) setLoading(false)
            }
        }

        const revalidateSessionFromBrowserState = async () => {
            try {
                const serverSessionResponse = await fetch('/api/session', {
                    method: 'GET',
                    credentials: 'same-origin',
                    cache: 'no-store'
                })

                if (!serverSessionResponse.ok) {
                    applySignedOutState()
                    return
                }

                const { data: { session } } = await withTimeout(
                    supabase.auth.getSession(),
                    5000,
                    'Timeout revalidando la sesión'
                )

                if (!isMounted) return

                if (!session?.user) {
                    applySignedOutState()
                    return
                }

                const sameUser = session.user.id === userIdRef.current
                const tokenChanged = Boolean(session.access_token && session.access_token !== accessTokenRef.current)

                if (!sameUser || tokenChanged || !profileRef.current) {
                    await loadSessionAndProfile(session)
                    return
                }

                await syncServerSessionCookieFromSession(session)
            } catch (err) {
                console.warn('Could not revalidate browser session:', err.message)
            }
        }

        // Cargar sesión inicial inmediatamente
        const initAuth = async () => {
            try {
                const { data: { session } } = await withTimeout(
                    supabase.auth.getSession(),
                    5000,
                    'Timeout cargando la sesión'
                )

                if (session?.user) {
                    await loadSessionAndProfile(session)
                } else {
                    if (isMounted) setLoading(false)
                }
            } catch (err) {
                console.error('Error loading initial session:', err)
                if (isMounted) setLoading(false)
            }
        }

        const bootstrapAuth = async () => {
            await initAuth()

            if (!isMounted) return

            // Escuchar cambios de autenticación DESPUÉS del init
            const { data: { subscription } } = supabase.auth.onAuthStateChange(
                (event, session) => {
                    if (!isMounted) return

                    const sameUser = Boolean(session?.user?.id && session.user.id === userIdRef.current)
                    const tokenChanged = Boolean(session?.access_token && session.access_token !== accessTokenRef.current)

                    if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && session?.user) {
                        if (event === 'SIGNED_IN' && sameUser && !tokenChanged) {
                            return
                        }

                        if (event === 'SIGNED_IN' && sameUser && tokenChanged) {
                            if (loadingRef.current) {
                                setTimeout(() => {
                                    if (!isMounted) return
                                    loadSessionAndProfile(session)
                                }, 0)
                            } else {
                                accessTokenRef.current = session.access_token || null
                                setTimeout(() => {
                                    syncServerSessionCookieFromSession(session).catch((err) => {
                                        console.warn('Could not refresh server session cookie:', err.message)
                                    })
                                }, 0)
                            }
                            return
                        }

                        // Avoid awaiting Supabase calls directly inside the auth callback.
                        setTimeout(() => {
                            if (!isMounted) return
                            loadSessionAndProfile(session)
                        }, 0)
                    } else if (event === 'TOKEN_REFRESHED' && session?.user) {
                        accessTokenRef.current = session.access_token || null
                        setTimeout(() => {
                            syncServerSessionCookieFromSession(session).catch((err) => {
                                console.warn('Could not refresh server session cookie:', err.message)
                            })
                        }, 0)
                    } else if (event === 'SIGNED_OUT') {
                        applySignedOutState()
                    }
                }
            )

            authSubscription = subscription

            const handlePageShow = (event) => {
                if (event?.persisted) {
                    window.location.reload()
                    return
                }

                setTimeout(() => {
                    revalidateSessionFromBrowserState()
                }, 0)
            }

            const handleVisibilityChange = () => {
                if (document.visibilityState === 'visible') {
                    revalidateSessionFromBrowserState()
                }
            }

            const handleHistoryNavigation = () => {
                setTimeout(() => {
                    revalidateSessionFromBrowserState()
                }, 0)
            }

            window.addEventListener('pageshow', handlePageShow)
            window.addEventListener('popstate', handleHistoryNavigation)
            document.addEventListener('visibilitychange', handleVisibilityChange)

            return () => {
                window.removeEventListener('pageshow', handlePageShow)
                window.removeEventListener('popstate', handleHistoryNavigation)
                document.removeEventListener('visibilitychange', handleVisibilityChange)
            }
        }

        let removeBrowserSessionListeners = null

        bootstrapAuth().then((cleanup) => {
            removeBrowserSessionListeners = cleanup || null
        })

        return () => {
            isMounted = false
            removeBrowserSessionListeners?.()
            authSubscription?.unsubscribe()
        }
    }, [])

    // Registro
    const register = async (data) => {
        setLoading(true)
        setError(null)
        try {
            const result = await signUp(data)
            return result
        } catch (err) {
            const translatedError = translateError(err.message)
            setError(translatedError)
            throw new Error(translatedError)
        } finally {
            setLoading(false)
        }
    }

    // Login
    const login = async (email, password) => {
        setLoading(true)
        setError(null)
        try {
            try {
                await clearServerSessionCookie()
            } catch (cookieError) {
                console.warn('Could not clear server session cookie before login:', cookieError.message)
            }

            clearLocalSupabaseAuthState()

            // Safety timeout wrapper
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Tiempo de espera agotado. Inténtalo de nuevo.')), 15000)
            )

            const loginPromise = signIn({ email, password })

            // Race between login and timeout
            const result = await Promise.race([loginPromise, timeoutPromise])
            if (result?.session?.user) {
                userIdRef.current = result.session.user.id
                accessTokenRef.current = result.session.access_token || null
            }

            await withTimeout(
                syncServerSessionCookieFromSession(result?.session),
                5000,
                'Timeout sincronizando la sesión'
            )
            return result
        } catch (err) {
            const translatedError = translateError(err.message)
            setError(translatedError)
            setLoading(false)
            throw new Error(translatedError)
        }
    }

    // Logout
    const logout = async () => {
        setLoading(true)
        try {
            // Safety timeout
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Timeout')), 5000)
            )

            await Promise.race([signOut(), timeoutPromise])

            // Forzar limpieza local por si el listener tarda
            setUser(null)
            setProfile(null)
            await clearServerSessionCookie()
        } catch (err) {
            console.error('Logout error:', err)
            // Incluso si falla, limpiamos estado local para permitir al usuario salir
            setUser(null)
            setProfile(null)
            try {
                await clearServerSessionCookie()
            } catch (cookieError) {
                console.warn('Could not clear server session cookie:', cookieError.message)
            }
        } finally {
            setLoading(false)
        }
    }

    // Refrescar perfil
    const refreshProfile = async () => {
        if (!user) return
        try {
            const userProfile = await getUserProfile(user.id)
            setProfile(userProfile)
            return userProfile
        } catch (err) {
            console.error('Error refreshing profile:', err)
            throw err
        }
    }

    const ensureServerSession = async () => {
        try {
            const { data: { session } } = await withTimeout(
                supabase.auth.getSession(),
                5000,
                'Timeout comprobando la sesión'
            )

            if (!session?.access_token) {
                await clearServerSessionCookie()
                return false
            }

            await withTimeout(
                syncServerSessionCookieFromSession(session),
                5000,
                'Timeout sincronizando la sesión'
            )

            userIdRef.current = session.user?.id || null
            accessTokenRef.current = session.access_token || null
            return true
        } catch (err) {
            console.warn('Could not ensure server session cookie:', err.message)
            return false
        }
    }

    const value = {
        user,
        profile,
        loading,
        error,
        isAuthenticated: !!user,
        isAdmin: profile?.rol === 'administrador_barrio',
        isStaff: profile?.rol === 'administrador_barrio' || profile?.rol === 'moderador_barrio',
        register,
        login,
        logout,
        refreshProfile,
        ensureServerSession,
        clearError: () => setError(null)
    }

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    const context = useContext(AuthContext)
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider')
    }
    return context
}

export default AuthContext
