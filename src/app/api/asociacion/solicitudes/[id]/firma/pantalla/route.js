import { NextResponse } from 'next/server'
import { buildAssociationPdf, loadAssociationTemplatePdf } from '@/lib/server/associationPdf'
import { finalizeAssociationSubmission } from '@/lib/server/associationSubmission'
import { hashOtpForRequest, hashSessionFingerprint, sha256Hex } from '@/lib/server/associationCrypto'
import { getAssociationRequestById, recordAssociationAuditEvent, requireAssociationSession, updateAssociationRequest, validateAssociationReadyForSubmission } from '@/lib/server/associationService'
import { timestampAssociationPdf } from '@/lib/server/associationTimestamp'

const MAX_SIGNATURE_IMAGE_BYTES = 1024 * 1024
const MAX_OTP_ATTEMPTS = 5

function jsonError(message, status = 400, extra = null) {
    const body = { error: message }
    if (extra) Object.assign(body, extra)
    return NextResponse.json(body, { status })
}

function parseAdultDeclaration(value) {
    return value === true || value === 'true' || value === 1 || value === '1'
}

function parseSignatureDataUrl(dataUrl) {
    const normalized = String(dataUrl || '').trim()
    const match = normalized.match(/^data:image\/png;base64,(.+)$/)
    if (!match) {
        throw new Error('La firma manuscrita no es válida')
    }

    const bytes = new Uint8Array(Buffer.from(match[1], 'base64'))
    if (!bytes.length || bytes.byteLength > MAX_SIGNATURE_IMAGE_BYTES) {
        throw new Error('La firma manuscrita no es válida o supera el tamaño máximo permitido')
    }

    return bytes
}

export async function POST(request, { params }) {
    try {
        const { id } = await params
        const { user, supabase } = await requireAssociationSession(request)
        const body = await request.json()
        const associationRequest = await getAssociationRequestById(supabase, id)
        const otpCode = String(body?.otpCode || '').trim()
        const signatureDataUrl = body?.signatureDataUrl

        validateAssociationReadyForSubmission(associationRequest, parseAdultDeclaration(body?.aceptaConvivientesMayoresEdad))

        if (associationRequest.locked_at) {
            return jsonError('La solicitud ya fue enviada', 409)
        }

        if (!associationRequest.firma_otp_hash || !associationRequest.firma_otp_expires_at) {
            return jsonError('Primero debes solicitar el código')
        }

        if (Number(associationRequest.firma_otp_attempts || 0) >= MAX_OTP_ATTEMPTS) {
            await updateAssociationRequest(supabase, associationRequest.id, {
                estado: 'firma_pendiente_reintento',
                firma_otp_hash: null,
                firma_otp_expires_at: null
            })
            return jsonError('Has superado el número máximo de intentos para este código. Solicita uno nuevo.')
        }

        if (new Date(associationRequest.firma_otp_expires_at).getTime() < Date.now()) {
            await updateAssociationRequest(supabase, associationRequest.id, {
                estado: 'firma_pendiente_reintento',
                firma_otp_hash: null,
                firma_otp_expires_at: null
            })
            return jsonError('El código ha caducado. Solicita uno nuevo.')
        }

        const expectedOtpHash = await hashOtpForRequest(associationRequest.id, otpCode)
        if (expectedOtpHash !== associationRequest.firma_otp_hash) {
            const nextAttempts = Number(associationRequest.firma_otp_attempts || 0) + 1
            await updateAssociationRequest(supabase, associationRequest.id, {
                estado: 'firma_pendiente_reintento',
                firma_otp_attempts: nextAttempts,
                firma_otp_hash: nextAttempts >= MAX_OTP_ATTEMPTS ? null : associationRequest.firma_otp_hash,
                firma_otp_expires_at: nextAttempts >= MAX_OTP_ATTEMPTS ? null : associationRequest.firma_otp_expires_at
            })
            return jsonError(
                nextAttempts >= MAX_OTP_ATTEMPTS
                    ? 'Has superado el número máximo de intentos para este código. Solicita uno nuevo.'
                    : 'El código no es correcto'
            )
        }

        const templateBytes = await loadAssociationTemplatePdf(new URL(request.url).origin)
        const signaturePng = parseSignatureDataUrl(signatureDataUrl)
        const ipSource = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || ''
        const sessionFingerprint = await hashSessionFingerprint(`${user.id}:${ipSource}:${request.headers.get('user-agent') || ''}`)
        const submittedAt = new Date().toISOString()
        const requestForPdf = {
            ...associationRequest,
            submitted_at: submittedAt
        }

        const unsignedPdfBytes = await buildAssociationPdf({
            templateBytes,
            request: requestForPdf,
            convivientes: associationRequest.convivientes,
            signatureImageBytes: signaturePng
        })
        const unsignedPdfHash = await sha256Hex(unsignedPdfBytes)

        const evidencePayload = {
            method: 'firma_pantalla_reforzada',
            methodLabel: 'Firma manuscrita digital',
            source: 'Firma en pantalla con código',
            documentHash: unsignedPdfHash,
            otpValidatedAt: submittedAt,
            signatureCapturedAt: submittedAt,
            sessionFingerprint,
            requestNumber: associationRequest.numero_expediente,
            accountEmail: associationRequest.correo_electronico
        }
        const timestamped = await timestampAssociationPdf(unsignedPdfBytes, {
            location: associationRequest.lugar_firma || 'Córdoba'
        })
        const completedEvidencePayload = {
            ...evidencePayload,
            timestampReference: timestamped.timestamp?.serialNumber || null,
            timestampGeneratedAt: timestamped.timestamp?.genTime || null,
            otp_validated_at: submittedAt,
            session_fingerprint: sessionFingerprint,
            request_number: associationRequest.numero_expediente,
            account_email: associationRequest.correo_electronico,
            tsa_serial_number: timestamped.timestamp?.serialNumber || null,
            tsa_gen_time: timestamped.timestamp?.genTime || null,
            tsa_message_digest: timestamped.timestamp?.messageDigest || null
        }

        const result = await finalizeAssociationSubmission({
            supabase,
            requestRecord: associationRequest,
            finalPdfBytes: timestamped.pdfBytes,
            signatureMethod: 'firma_pantalla_reforzada',
            evidencePayload: completedEvidencePayload,
            timestampInfo: timestamped.timestamp
        })

        await recordAssociationAuditEvent(supabase, 'updated', associationRequest.id, {
            request_number: associationRequest.numero_expediente,
            screen_signature_completed: true
        })

        return NextResponse.json({
            request: result.request,
            mailResult: result.mailResult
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
        return jsonError(error.message || 'No se pudo completar la firma manuscrita')
    }
}
