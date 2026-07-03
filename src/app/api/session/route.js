import { NextResponse } from 'next/server'
import {
    createServerSupabaseClient,
    getSessionTokenFromRequest,
    getVerifiedServerSession,
    getUserRoleForServerSession
} from '@/lib/server/supabaseServer'

const COOKIE_OPTIONS = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
}

function getTokenMaxAge(accessToken) {
    try {
        const [, payloadSegment] = accessToken.split('.')
        const payload = JSON.parse(atob(payloadSegment))

        if (!payload?.exp) return undefined

        const maxAge = payload.exp - Math.floor(Date.now() / 1000)
        return maxAge > 0 ? maxAge : undefined
    } catch (error) {
        return undefined
    }
}

export async function GET(request) {
    try {
        createServerSupabaseClient()
    } catch (error) {
        return NextResponse.json({ authenticated: false, error: 'Supabase no configurado' }, { status: 500 })
    }

    const accessToken = getSessionTokenFromRequest(request)

    if (!accessToken) {
        return NextResponse.json({ authenticated: false }, { status: 401 })
    }

    const { user, error } = await getVerifiedServerSession(accessToken)

    if (error || !user) {
        return NextResponse.json({ authenticated: false }, { status: 401 })
    }

    return NextResponse.json({
        authenticated: true,
        userId: user.id
    }, {
        headers: {
            'Cache-Control': 'no-store'
        }
    })
}

export async function POST(request) {
    try {
        createServerSupabaseClient()
    } catch (error) {
        return NextResponse.json({ error: 'Supabase no configurado' }, { status: 500 })
    }

    const { accessToken } = await request.json().catch(() => ({}))

    if (!accessToken || typeof accessToken !== 'string') {
        return NextResponse.json({ error: 'Token inválido' }, { status: 400 })
    }

    const { user, supabase: authedSupabase, error } = await getVerifiedServerSession(accessToken)
    if (error || !user || !authedSupabase) {
        return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })
    }

    const role = await getUserRoleForServerSession(user.id, authedSupabase)

    const response = NextResponse.json({ ok: true })
    response.headers.set('Cache-Control', 'no-store')
    const maxAge = getTokenMaxAge(accessToken)
    const cookieOptions = maxAge ? { ...COOKIE_OPTIONS, maxAge } : COOKIE_OPTIONS

    response.cookies.set('bs_session', accessToken, cookieOptions)
    response.cookies.set('bs_role', role || 'vecino', cookieOptions)

    return response
}

export async function DELETE() {
    const response = NextResponse.json({ ok: true })
    response.headers.set('Cache-Control', 'no-store')

    response.cookies.set('bs_session', '', { ...COOKIE_OPTIONS, maxAge: 0 })
    response.cookies.set('bs_role', '', { ...COOKIE_OPTIONS, maxAge: 0 })

    return response
}
