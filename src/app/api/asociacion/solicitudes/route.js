import { NextResponse } from 'next/server'
import { findActiveAssociationRequest, listAssociationRequestsForUser, requireAssociationSession, saveAssociationDraft } from '@/lib/server/associationService'

function jsonError(message, status = 400) {
    return NextResponse.json({ error: message }, { status })
}

export async function GET(request) {
    try {
        const { user, supabase } = await requireAssociationSession(request)
        const [activeRequest, requests] = await Promise.all([
            findActiveAssociationRequest(supabase, user.id),
            listAssociationRequestsForUser(supabase, user.id)
        ])

        return NextResponse.json({
            activeRequest,
            requests
        })
    } catch (error) {
        return jsonError(error.message || 'No se pudieron cargar las solicitudes', 401)
    }
}

export async function POST(request) {
    try {
        const { user, profile, supabase } = await requireAssociationSession(request)
        const payload = await request.json()
        const saved = await saveAssociationDraft(supabase, user, profile, payload)

        return NextResponse.json({
            request: saved
        })
    } catch (error) {
        return jsonError(error.message || 'No se pudo guardar la solicitud')
    }
}
