import { NextResponse } from 'next/server'
import { createOtpCode, hashOtpForRequest } from '@/lib/server/associationCrypto'
import { sendAssociationOtpEmail } from '@/lib/server/associationMail'
import { getAssociationRequestById, recordAssociationAuditEvent, requireAssociationSession, updateAssociationRequest, validateAssociationReadyForSubmission } from '@/lib/server/associationService'

function jsonError(message, status = 400, extra = null) {
    const body = { error: message }
    if (extra) Object.assign(body, extra)
    return NextResponse.json(body, { status })
}

function parseAdultDeclaration(value) {
    return value === true || value === 'true' || value === 1 || value === '1'
}

export async function POST(request, { params }) {
    try {
        const { id } = await params
        const body = await request.json().catch(() => ({}))
        const { supabase } = await requireAssociationSession(request)
        const associationRequest = await getAssociationRequestById(supabase, id)

        validateAssociationReadyForSubmission(associationRequest, parseAdultDeclaration(body?.aceptaConvivientesMayoresEdad))

        if (associationRequest.locked_at) {
            return jsonError('La solicitud ya fue enviada', 409)
        }

        const now = Date.now()
        const lastSentAt = associationRequest.firma_otp_sent_at
            ? new Date(associationRequest.firma_otp_sent_at).getTime()
            : 0
        const cooldownMs = 60 * 1000
        const resendAvailableAtMs = lastSentAt ? lastSentAt + cooldownMs : 0

        if (resendAvailableAtMs > now) {
            const retryAfterSeconds = Math.max(1, Math.ceil((resendAvailableAtMs - now) / 1000))
            return jsonError(`Ya se ha enviado un código. Espera ${retryAfterSeconds} segundos para solicitar otro.`, 429)
        }

        const otpCode = createOtpCode()
        const otpHash = await hashOtpForRequest(associationRequest.id, otpCode)
        const expiresAt = new Date(Date.now() + (10 * 60 * 1000)).toISOString()
        const sentAt = new Date(now).toISOString()
        const resendAvailableAt = new Date(now + cooldownMs).toISOString()

        await updateAssociationRequest(supabase, associationRequest.id, {
            estado: 'firma_pendiente',
            firma_otp_hash: otpHash,
            firma_otp_expires_at: expiresAt,
            firma_otp_sent_at: sentAt,
            firma_otp_attempts: 0
        })

        const delivery = await sendAssociationOtpEmail({
            to: associationRequest.correo_electronico,
            requestNumber: associationRequest.numero_expediente,
            otpCode
        })

        await recordAssociationAuditEvent(supabase, 'updated', associationRequest.id, {
            request_number: associationRequest.numero_expediente,
            otp_sent: true,
            debug_delivery: delivery.debug || false
        })

        return NextResponse.json({
            ok: true,
            debugOtp: delivery.debug ? otpCode : undefined,
            sentAt,
            resendAvailableAt,
            retryAfterSeconds: 60
        })
    } catch (error) {
        if (error?.code === 'ASSOCIATION_NOT_READY_FOR_SUBMISSION') {
            return jsonError(error.message, 400, {
                code: error.code,
                firstFailingStep: error.firstFailingStep,
                failingSteps: error.failingSteps,
                fieldErrors: error.fieldErrors
            })
        }
        return jsonError(error.message || 'No se pudo enviar el código')
    }
}
