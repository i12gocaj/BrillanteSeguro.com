import { NextResponse } from 'next/server'
import {
    createServerSupabaseClient,
    getSessionTokenFromRequest,
    getVerifiedServerSession
} from '@/lib/server/supabaseServer'
import { deleteUserStorageObjectsWithServerClient } from '@/lib/server/storageCleanup'

const COOKIE_OPTIONS = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
}

function getErrorStatus(error) {
    switch (error?.code) {
        case '22004':
        case '23514':
            return 400
        case '42501':
            return 403
        case 'P0002':
            return 404
        default:
            return 500
    }
}

function clearSessionCookies(response) {
    response.cookies.set('bs_session', '', { ...COOKIE_OPTIONS, maxAge: 0 })
    response.cookies.set('bs_role', '', { ...COOKIE_OPTIONS, maxAge: 0 })
}

export async function POST(request) {
    try {
        createServerSupabaseClient()
    } catch (error) {
        return NextResponse.json({ error: 'Supabase no configurado' }, { status: 500 })
    }

    const accessToken = getSessionTokenFromRequest(request)
    const { user, supabase, error } = await getVerifiedServerSession(accessToken)

    if (error || !user || !supabase) {
        return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })
    }

    try {
        await deleteUserStorageObjectsWithServerClient(supabase, user.id)

        const { error: deleteError } = await supabase.rpc('delete_my_account')
        if (deleteError) throw deleteError

        const response = NextResponse.json({ ok: true })
        response.headers.set('Cache-Control', 'no-store')
        clearSessionCookies(response)
        return response
    } catch (deleteError) {
        console.error('Error deleting current user account:', deleteError)
        return NextResponse.json(
            { error: deleteError?.message || 'No se pudo eliminar la cuenta' },
            { status: getErrorStatus(deleteError) }
        )
    }
}
