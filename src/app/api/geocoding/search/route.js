import { NextResponse } from 'next/server'
import { searchAddressesDirect } from '@/lib/geocoding'
import {
    createServerSupabaseClient,
    getSessionTokenFromRequest,
    getVerifiedServerSession
} from '@/lib/server/supabaseServer'

const MIN_QUERY_LENGTH = 2
const MAX_QUERY_LENGTH = 120
const RATE_LIMIT_WINDOW_MS = 60 * 1000
const RATE_LIMIT_MAX_REQUESTS = 30
const RATE_LIMIT_STORE_KEY = '__brillanteSeguroGeocodingRateLimit__'
const rateLimitStore = globalThis[RATE_LIMIT_STORE_KEY] || new Map()

if (!globalThis[RATE_LIMIT_STORE_KEY]) {
    globalThis[RATE_LIMIT_STORE_KEY] = rateLimitStore
}

function normalizeQuery(rawQuery) {
    return String(rawQuery || '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, MAX_QUERY_LENGTH)
}

function getClientAddress(request) {
    const forwardedFor = request.headers.get('cf-connecting-ip')
        || request.headers.get('x-real-ip')
        || request.headers.get('x-forwarded-for')

    if (!forwardedFor) {
        return 'unknown'
    }

    return forwardedFor.split(',')[0]?.trim() || 'unknown'
}

function consumeRateLimit(key) {
    const now = Date.now()
    const currentWindow = rateLimitStore.get(key) || { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS }

    if (currentWindow.resetAt <= now) {
        const nextWindow = { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS }
        rateLimitStore.set(key, nextWindow)
        return nextWindow
    }

    const nextWindow = {
        count: currentWindow.count + 1,
        resetAt: currentWindow.resetAt
    }
    rateLimitStore.set(key, nextWindow)

    for (const [entryKey, entryValue] of rateLimitStore.entries()) {
        if (entryValue.resetAt <= now) {
            rateLimitStore.delete(entryKey)
        }
    }

    return nextWindow
}

export async function GET(request) {
    try {
        createServerSupabaseClient()
    } catch (error) {
        return NextResponse.json({ error: 'Supabase no configurado', results: [] }, { status: 500 })
    }

    const accessToken = getSessionTokenFromRequest(request)
    const { user, error: authError } = await getVerifiedServerSession(accessToken)

    if (authError || !user) {
        return NextResponse.json({ error: 'Sesión no válida', results: [] }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const query = normalizeQuery(searchParams.get('q'))

    if (query.length < MIN_QUERY_LENGTH) {
        return NextResponse.json({ results: [] })
    }

    const rateLimitKey = `${user.id}:${getClientAddress(request)}`
    const windowState = consumeRateLimit(rateLimitKey)

    if (windowState.count > RATE_LIMIT_MAX_REQUESTS) {
        const retryAfterSeconds = Math.max(1, Math.ceil((windowState.resetAt - Date.now()) / 1000))
        return NextResponse.json(
            { error: 'Demasiadas búsquedas. Espera un momento antes de intentarlo de nuevo.', results: [] },
            {
                status: 429,
                headers: {
                    'Cache-Control': 'private, no-store',
                    'Retry-After': String(retryAfterSeconds),
                    'Vary': 'Cookie'
                }
            }
        )
    }

    try {
        const results = await searchAddressesDirect(query)
        return NextResponse.json(
            { results },
            {
                headers: {
                    'Cache-Control': 'private, max-age=60',
                    'Vary': 'Cookie'
                }
            }
        )
    } catch (error) {
        console.error('Geocoding search failed:', error)
        return NextResponse.json(
            { results: [] },
            {
                status: 200,
                headers: {
                    'Cache-Control': 'private, no-store',
                    'Vary': 'Cookie'
                }
            }
        )
    }
}
