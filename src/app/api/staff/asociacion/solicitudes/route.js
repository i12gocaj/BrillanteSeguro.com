import { NextResponse } from 'next/server'
import { listAssociationRequestsForStaff, requireAssociationSession } from '@/lib/server/associationService'

function jsonError(message, status = 400) {
    return NextResponse.json({ error: message }, { status })
}

function ensureStaff(profile) {
    if (!profile || !['administrador_barrio', 'moderador_barrio'].includes(profile.rol)) {
        throw new Error('No autorizado')
    }
}

export async function GET(request) {
    try {
        const { supabase, profile } = await requireAssociationSession(request)
        ensureStaff(profile)
        const url = new URL(request.url)
        const search = url.searchParams.get('search') || ''
        const status = url.searchParams.get('status') || ''
        const result = await listAssociationRequestsForStaff(supabase, {
            search,
            status
        })

        return NextResponse.json(result)
    } catch (error) {
        return jsonError(error.message || 'No se pudieron cargar las solicitudes', 403)
    }
}
