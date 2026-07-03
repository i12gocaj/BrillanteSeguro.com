import { NextResponse } from 'next/server'
import { refreshAssociationMasterWorkbook } from '@/lib/server/associationMasterWorkbook'
import { sendAssociationAcceptedEmail } from '@/lib/server/associationMail'
import { createServiceRoleSupabaseClient } from '@/lib/server/supabaseAdmin'
import {
    assignOfficialAssociationMembershipNumbers,
    clearOfficialAssociationMembershipNumbers,
    getAssociationRequestById,
    recordAssociationAuditEvent,
    requireAssociationSession,
    updateAssociationRequest,
    validateAssociationReadyForAcceptance
} from '@/lib/server/associationService'

function jsonError(message, status = 400) {
    return NextResponse.json({ error: message }, { status })
}

function ensureStaff(profile) {
    if (!profile || !['administrador_barrio', 'moderador_barrio'].includes(profile.rol)) {
        throw new Error('No autorizado')
    }
}

const ALLOWED_REVIEW_STATES = new Set([
    'enviada_pendiente_revision',
    'aceptada'
])

function ensureValidReviewTransition(record, nextState) {
    const currentState = String(record?.estado || '').trim()

    if (nextState === 'aceptada' && !['enviada_pendiente_revision', 'aceptada'].includes(currentState)) {
        throw new Error('Solo se puede aceptar una solicitud que ya esté enviada y pendiente de revisión')
    }

    if (nextState === 'enviada_pendiente_revision' && !['enviada_pendiente_revision', 'aceptada'].includes(currentState)) {
        throw new Error('Solo se puede revisar o revertir una solicitud ya enviada')
    }
}

export async function POST(request, { params }) {
    try {
        const { id } = await params
        const { user, profile } = await requireAssociationSession(request)
        ensureStaff(profile)
        const adminSupabase = createServiceRoleSupabaseClient()
        const body = await request.json()
        const nextState = String(body?.nextState || '').trim()
        const reviewNotes = String(body?.reviewNotes || '').trim()
        const nextReviewedAt = new Date().toISOString()

        if (!ALLOWED_REVIEW_STATES.has(nextState)) {
            return jsonError('Estado de revisión no válido')
        }

        const associationRequest = await getAssociationRequestById(adminSupabase, id)
        ensureValidReviewTransition(associationRequest, nextState)

        if (nextState === 'aceptada') {
            validateAssociationReadyForAcceptance(associationRequest)
        }

        await updateAssociationRequest(adminSupabase, id, {
            estado: nextState,
            reviewed_at: nextReviewedAt,
            reviewed_by: user.id,
            review_notes: reviewNotes || null
        })

        try {
            if (nextState === 'aceptada' && associationRequest.estado !== 'aceptada') {
                await assignOfficialAssociationMembershipNumbers(adminSupabase, id)
            } else if (nextState !== 'aceptada' && associationRequest.estado === 'aceptada') {
                await clearOfficialAssociationMembershipNumbers(adminSupabase, id)
            }
        } catch (reviewTransitionError) {
            if (nextState === 'aceptada' && associationRequest.estado !== 'aceptada') {
                await updateAssociationRequest(adminSupabase, id, {
                    estado: associationRequest.estado,
                    reviewed_at: associationRequest.reviewed_at || null,
                    reviewed_by: associationRequest.reviewed_by || null,
                    review_notes: associationRequest.review_notes || null
                })
                await clearOfficialAssociationMembershipNumbers(adminSupabase, id).catch(() => {})
            }

            throw reviewTransitionError
        }

        await recordAssociationAuditEvent(adminSupabase, 'moderated', id, {
            request_number: associationRequest.numero_expediente,
            previous_state: associationRequest.estado,
            next_state: nextState,
            review_notes: reviewNotes || null
        })

        try {
            await refreshAssociationMasterWorkbook(adminSupabase)
        } catch (masterWorkbookError) {
            console.error('association-master-refresh-failed-after-review', {
                requestId: id,
                error: masterWorkbookError?.message || String(masterWorkbookError)
            })
        }

        let updated = await getAssociationRequestById(adminSupabase, id)
        let acceptanceMail = null

        if (nextState === 'aceptada' && associationRequest.estado !== 'aceptada') {
            try {
                if (!updated.numero_socio_titular) {
                    updated = await assignOfficialAssociationMembershipNumbers(adminSupabase, id)
                }

                if (!updated.numero_socio_titular) {
                    throw new Error('No se pudo asignar un número de socio al titular antes de enviar el correo de aceptación')
                }

                if (!updated.correo_electronico) {
                    throw new Error('La solicitud aceptada no tiene correo electrónico')
                }

                const delivery = await sendAssociationAcceptedEmail({
                    to: updated.correo_electronico,
                    acceptedAt: updated.reviewed_at || nextReviewedAt,
                    holderName: updated.nombre_completo,
                    holderNumber: updated.numero_socio_titular,
                    convivientes: updated.convivientes || []
                })
                acceptanceMail = {
                    delivered: delivery.delivered,
                    debug: Boolean(delivery.debug),
                    messageId: delivery.messageId || null
                }

                await recordAssociationAuditEvent(adminSupabase, 'accepted_email_sent', id, {
                    request_number: updated.numero_expediente,
                    to: updated.correo_electronico,
                    holder_number: updated.numero_socio_titular,
                    message_id: delivery.messageId || null,
                    debug: Boolean(delivery.debug)
                })
            } catch (acceptanceMailError) {
                acceptanceMail = {
                    delivered: false,
                    error: acceptanceMailError?.message || String(acceptanceMailError)
                }
                console.error('association-accepted-mail-failed', {
                    requestId: id,
                    error: acceptanceMailError?.message || String(acceptanceMailError)
                })

                await recordAssociationAuditEvent(adminSupabase, 'accepted_email_failed', id, {
                    request_number: updated.numero_expediente,
                    to: updated.correo_electronico || null,
                    error: acceptanceMailError?.message || String(acceptanceMailError)
                })
            }
        }

        return NextResponse.json({ request: updated, acceptanceMail })
    } catch (error) {
        return jsonError(error.message || 'No se pudo revisar la solicitud', 403)
    }
}
