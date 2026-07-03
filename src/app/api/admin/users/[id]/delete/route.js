import { NextResponse } from 'next/server'
import {
    createServerSupabaseClient,
    getSessionTokenFromRequest,
    getUserRoleForServerSession,
    getVerifiedServerSession
} from '@/lib/server/supabaseServer'
import { deleteUserStorageObjectsWithServerClient } from '@/lib/server/storageCleanup'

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

export async function POST(request, context) {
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

    const currentRole = await getUserRoleForServerSession(user.id, supabase)
    if (currentRole !== 'administrador_barrio') {
        return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
    }

    const params = await Promise.resolve(context?.params)
    const targetUserId = typeof params?.id === 'string' ? params.id.trim() : ''

    if (!targetUserId) {
        return NextResponse.json({ error: 'Debes indicar un usuario válido' }, { status: 400 })
    }

    try {
        await deleteUserStorageObjectsWithServerClient(supabase, targetUserId)

        const { error: deleteError } = await supabase.rpc('admin_delete_user_account', {
            target_user_id: targetUserId
        })
        if (deleteError) throw deleteError

        const response = NextResponse.json({ ok: true })
        response.headers.set('Cache-Control', 'no-store')
        return response
    } catch (deleteError) {
        console.error('Error deleting user account as admin:', deleteError)
        return NextResponse.json(
            { error: deleteError?.message || 'No se pudo eliminar la cuenta' },
            { status: getErrorStatus(deleteError) }
        )
    }
}
