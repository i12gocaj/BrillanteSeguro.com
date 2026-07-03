import { NextResponse } from 'next/server'
import {
    deleteAssociationRequestCompletely,
    getAssociationRequestById,
    isAssociationRequestNotFoundError,
    requireAssociationSession
} from '@/lib/server/associationService'

function jsonError(message, status = 400) {
    return NextResponse.json({ error: message }, { status })
}

function ensureStaff(profile) {
    if (!profile || !['administrador_barrio', 'moderador_barrio'].includes(profile.rol)) {
        throw new Error('No autorizado')
    }
}

export async function GET(request, { params }) {
    try {
        const { id } = await params
        const { supabase, profile } = await requireAssociationSession(request)
        ensureStaff(profile)
        const associationRequest = await getAssociationRequestById(supabase, id)
        return NextResponse.json({ request: associationRequest })
    } catch (error) {
        if (error?.message === 'Sesión no válida') {
            return jsonError('Sesión no válida', 401)
        }

        if (isAssociationRequestNotFoundError(error)) {
            return jsonError('Solicitud no encontrada', 404)
        }

        return jsonError('No se pudo cargar el expediente', 403)
    }
}

export async function DELETE(request, { params }) {
    try {
        const { id } = await params
        const { profile } = await requireAssociationSession(request)
        ensureStaff(profile)
        const deletedRequest = await deleteAssociationRequestCompletely(id)
        return NextResponse.json({
            ok: true,
            deletedRequestId: id,
            deletedRequestNumber: deletedRequest.numero_expediente
        })
    } catch (error) {
        if (error?.message === 'Sesión no válida') {
            return jsonError('Sesión no válida', 401)
        }

        if (isAssociationRequestNotFoundError(error)) {
            return jsonError('Solicitud no encontrada', 404)
        }

        return jsonError('No se pudo eliminar el expediente', 403)
    }
}
