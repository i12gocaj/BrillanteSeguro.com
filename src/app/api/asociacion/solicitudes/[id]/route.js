import { NextResponse } from 'next/server'
import {
    getAssociationRequestById,
    isAssociationRequestNotFoundError,
    requireAssociationSession
} from '@/lib/server/associationService'

function jsonError(message, status = 400) {
    return NextResponse.json({ error: message }, { status })
}

export async function GET(request, { params }) {
    try {
        const { id } = await params
        const { supabase } = await requireAssociationSession(request)
        const associationRequest = await getAssociationRequestById(supabase, id)
        return NextResponse.json({ request: associationRequest })
    } catch (error) {
        if (error?.message === 'Sesión no válida') {
            return jsonError('Sesión no válida', 401)
        }

        if (isAssociationRequestNotFoundError(error)) {
            return jsonError('Solicitud no encontrada', 404)
        }

        return jsonError('No se pudo cargar la solicitud', 400)
    }
}
