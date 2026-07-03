import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const VERIFIED_SESSION_CACHE_TTL_MS = 10 * 1000
const USER_ROLE_CACHE_TTL_MS = 60 * 1000
const VERIFIED_SESSION_CACHE_KEY = '__brillanteSeguroVerifiedSessionCache__'
const USER_ROLE_CACHE_KEY = '__brillanteSeguroUserRoleCache__'
const verifiedSessionCache = globalThis[VERIFIED_SESSION_CACHE_KEY] || new Map()
const userRoleCache = globalThis[USER_ROLE_CACHE_KEY] || new Map()

if (!globalThis[VERIFIED_SESSION_CACHE_KEY]) {
    globalThis[VERIFIED_SESSION_CACHE_KEY] = verifiedSessionCache
}

if (!globalThis[USER_ROLE_CACHE_KEY]) {
    globalThis[USER_ROLE_CACHE_KEY] = userRoleCache
}

function ensureSupabaseConfig() {
    if (!supabaseUrl || !supabaseAnonKey) {
        throw new Error('Supabase no configurado')
    }
}

export function createServerSupabaseClient(accessToken) {
    ensureSupabaseConfig()

    return createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        },
        global: accessToken
            ? {
                headers: {
                    Authorization: `Bearer ${accessToken}`
                }
            }
            : undefined
    })
}

export function getSessionTokenFromRequest(request) {
    return request.cookies.get('bs_session')?.value || null
}

function decodeJwtPayload(accessToken) {
    const [, payloadSegment] = String(accessToken || '').split('.')
    if (!payloadSegment) return null

    try {
        const normalizedPayload = payloadSegment
            .replace(/-/g, '+')
            .replace(/_/g, '/')
            .padEnd(Math.ceil(payloadSegment.length / 4) * 4, '=')

        return JSON.parse(atob(normalizedPayload))
    } catch (error) {
        return null
    }
}

function getJwtExpirationMs(accessToken) {
    const payload = decodeJwtPayload(accessToken)
    return typeof payload?.exp === 'number' ? payload.exp * 1000 : null
}

function getCachedVerifiedSession(accessToken) {
    const cachedEntry = verifiedSessionCache.get(accessToken)
    if (!cachedEntry) return null

    if (cachedEntry.expiresAt <= Date.now()) {
        verifiedSessionCache.delete(accessToken)
        return null
    }

    return cachedEntry.user
}

function setCachedVerifiedSession(accessToken, user) {
    const now = Date.now()
    const tokenExpirationMs = getJwtExpirationMs(accessToken)
    const expiresAt = Math.min(
        now + VERIFIED_SESSION_CACHE_TTL_MS,
        tokenExpirationMs ? Math.max(now + 1000, tokenExpirationMs) : now + VERIFIED_SESSION_CACHE_TTL_MS
    )

    verifiedSessionCache.set(accessToken, { user, expiresAt })
}

function getCachedUserRole(userId) {
    const cachedEntry = userRoleCache.get(userId)
    if (!cachedEntry) return null

    if (cachedEntry.expiresAt <= Date.now()) {
        userRoleCache.delete(userId)
        return null
    }

    return cachedEntry.role
}

function setCachedUserRole(userId, role) {
    userRoleCache.set(userId, {
        role,
        expiresAt: Date.now() + USER_ROLE_CACHE_TTL_MS
    })
}

export async function getVerifiedServerSession(accessToken) {
    if (!accessToken) {
        return { user: null, supabase: null, error: new Error('Sesión ausente') }
    }

    const cachedUser = getCachedVerifiedSession(accessToken)
    if (cachedUser) {
        return {
            user: cachedUser,
            supabase: createServerSupabaseClient(accessToken),
            error: null
        }
    }

    try {
        const supabase = createServerSupabaseClient()
        const {
            data: { user },
            error
        } = await supabase.auth.getUser(accessToken)

        if (error || !user) {
            return { user: null, supabase: null, error: error || new Error('Sesión no válida') }
        }

        setCachedVerifiedSession(accessToken, user)

        return {
            user,
            supabase: createServerSupabaseClient(accessToken),
            error: null
        }
    } catch (error) {
        return { user: null, supabase: null, error }
    }
}

export async function getUserRoleForServerSession(userId, supabaseClient) {
    if (!userId || !supabaseClient) return null

    const cachedRole = getCachedUserRole(userId)
    if (cachedRole) {
        return cachedRole
    }

    const { data, error } = await supabaseClient
        .from('perfiles_usuarios')
        .select('rol')
        .eq('id', userId)
        .maybeSingle()

    if (error) {
        throw error
    }

    const role = data?.rol || null
    setCachedUserRole(userId, role)
    return role
}
