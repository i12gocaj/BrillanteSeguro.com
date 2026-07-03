import { NextResponse } from 'next/server'
import { refreshAssociationMasterWorkbook } from '@/lib/server/associationMasterWorkbook'
import { recordAssociationAuditEvent, requireAssociationSession } from '@/lib/server/associationService'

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
        const { workbookBytes, totalCount } = await refreshAssociationMasterWorkbook(supabase)

        await recordAssociationAuditEvent(supabase, 'submitted', null, {
            master_export: true,
            total_records: totalCount
        })

        return new NextResponse(workbookBytes, {
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': 'attachment; filename="inscripciones-asociacion.xlsx"',
                'Cache-Control': 'private, no-store'
            }
        })
    } catch (error) {
        return jsonError(error.message || 'No se pudo generar el Excel maestro', 403)
    }
}
