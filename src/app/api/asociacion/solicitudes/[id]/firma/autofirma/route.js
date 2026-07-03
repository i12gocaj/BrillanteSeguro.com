import { NextResponse } from 'next/server'
import { X509Certificate } from 'crypto'
import { hashSessionFingerprint, sha256Hex } from '@/lib/server/associationCrypto'
import { normalizeSignedPdfStructure } from '@/lib/server/associationSignedPdf'
import { finalizeAssociationSubmission } from '@/lib/server/associationSubmission'
import { getAssociationRequestById, recordAssociationAuditEvent, requireAssociationSession, validateAssociationReadyForSubmission } from '@/lib/server/associationService'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function jsonError(message, status = 400, extra = null) {
    const body = { error: message }
    if (extra) Object.assign(body, extra)
    return NextResponse.json(body, { status })
}

function parseAdultDeclaration(value) {
    return value === true || value === 'true' || value === 1 || value === '1'
}

function normalizeBase64Payload(payload) {
    let normalized = String(payload || '')
        .trim()

    if (!normalized) {
        return ''
    }

    if (normalized.startsWith('data:')) {
        normalized = normalized.split(',', 2)[1] || ''
    }

    try {
        normalized = decodeURIComponent(normalized)
    } catch {
        // value is already decoded
    }

    normalized = normalized
        .replace(/ /g, '+')
        .replace(/[\t\r\n]+/g, '')
        .replace(/-/g, '+')
        .replace(/_/g, '/')

    if (!normalized) {
        return ''
    }

    const padding = normalized.length % 4
    return padding === 0 ? normalized : `${normalized}${'='.repeat(4 - padding)}`
}

function decodeSignedPdfBase64(payload) {
    const normalized = normalizeBase64Payload(payload)
    if (!normalized) {
        throw new Error('No se ha recibido el PDF firmado')
    }

    const bytes = new Uint8Array(Buffer.from(normalized, 'base64'))
    if (bytes.length === 0) {
        throw new Error('El PDF firmado no es válido')
    }

    return bytes
}

function normalizeComparableText(value = '') {
    return String(value || '')
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, ' ')
        .trim()
}

function buildCertificateComparableBlob(x509, certificateText = '') {
    return normalizeComparableText([
        x509.subject,
        x509.subjectAltName,
        x509.issuer,
        x509.serialNumber,
        certificateText
    ].filter(Boolean).join(' '))
}

function isSelfIssuedCertificate(x509) {
    const subject = normalizeComparableText(x509.subject)
    const issuer = normalizeComparableText(x509.issuer)
    return Boolean(subject && issuer && subject === issuer)
}

function assertCertificateMatchesRequest(certificateBlob, associationRequest) {
    const normalizedRequestName = normalizeComparableText(associationRequest?.nombre_completo)
    const normalizedRequestDocument = normalizeComparableText(associationRequest?.dni_nif)

    if (normalizedRequestDocument && !certificateBlob.includes(normalizedRequestDocument)) {
        throw new Error(`El certificado seleccionado no pertenece al titular de la solicitud. Debe corresponder a ${associationRequest?.nombre_completo || 'la persona solicitante'} (${associationRequest?.dni_nif || 'documento indicado'}).`)
    }

    const nameTokens = normalizedRequestName
        .split(/\s+/)
        .filter((token) => token.length >= 3)
    const matchedTokens = nameTokens.filter((token) => certificateBlob.includes(token))
    const minimumMatches = nameTokens.length >= 3 ? 2 : Math.min(nameTokens.length, 1)

    if (minimumMatches > 0 && matchedTokens.length < minimumMatches) {
        throw new Error(`El certificado seleccionado no coincide con el nombre del titular de la solicitud. Usa un certificado personal de ${associationRequest?.nombre_completo || 'la persona solicitante'}.`)
    }
}

function assertSupportedCertificate(certificateBase64, associationRequest) {
    const normalized = normalizeBase64Payload(certificateBase64)
    if (!normalized) {
        throw new Error('AutoFirma no ha devuelto el certificado del firmante. Selecciona un certificado personal válido e inténtalo de nuevo.')
    }

    const certificateBuffer = Buffer.from(normalized, 'base64')
    if (!certificateBuffer.length) {
        throw new Error('AutoFirma no ha devuelto un certificado utilizable.')
    }

    let x509
    try {
        x509 = new X509Certificate(certificateBuffer)
    } catch {
        throw new Error('AutoFirma no ha devuelto un certificado X.509 válido. Selecciona un certificado personal reconocido e inténtalo de nuevo.')
    }

    const certificateText = certificateBuffer.toString('latin1')
    const now = Date.now()
    const validFrom = x509.validFromDate?.getTime?.() || new Date(x509.validFrom).getTime()
    const validTo = x509.validToDate?.getTime?.() || new Date(x509.validTo).getTime()

    if (/Apple Development|Developer ID|Apple Worldwide Developer|Mac Developer/i.test(certificateText)) {
        throw new Error('El certificado seleccionado es de desarrollo de Apple y no sirve para firmar esta solicitud. Usa un certificado personal válido, DNIe o equivalente.')
    }

    if (!Number.isFinite(validFrom) || !Number.isFinite(validTo) || validFrom > now || validTo < now) {
        throw new Error('El certificado seleccionado está caducado o todavía no es válido. Usa un certificado vigente.')
    }

    if (x509.ca || isSelfIssuedCertificate(x509)) {
        throw new Error('El certificado seleccionado es autofirmado o de pruebas y no se admite para esta solicitud.')
    }

    const certificateBlob = buildCertificateComparableBlob(x509, certificateText)
    assertCertificateMatchesRequest(certificateBlob, associationRequest)
}

export async function POST(request, { params }) {
    try {
        const { id } = await params
        const { supabase, user } = await requireAssociationSession(request)
        const associationRequest = await getAssociationRequestById(supabase, id)
        const ipSource = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || ''
        const sessionFingerprint = await hashSessionFingerprint(`${user.id}:${ipSource}:${request.headers.get('user-agent') || ''}`)

        if (associationRequest.locked_at) {
            return jsonError('La solicitud ya fue enviada', 409)
        }

        let signedPdfBytes
        let evidencePayload
        let adultDeclarationAccepted = false
        const contentType = request.headers.get('content-type') || ''

        if (contentType.includes('application/json')) {
            const body = await request.json()
            adultDeclarationAccepted = parseAdultDeclaration(body?.aceptaConvivientesMayoresEdad)
            assertSupportedCertificate(body?.certificateBase64, associationRequest)
            signedPdfBytes = decodeSignedPdfBase64(body?.signedPdfBase64)
            signedPdfBytes = normalizeSignedPdfStructure(signedPdfBytes).bytes
            evidencePayload = {
                method: 'certificado_local',
                source: 'AutoFirma en el navegador',
                signed_at: new Date().toISOString(),
                certificate_sha256: body?.certificateBase64
                    ? await sha256Hex(Buffer.from(normalizeBase64Payload(body.certificateBase64), 'base64'))
                    : null,
                session_fingerprint: sessionFingerprint,
                extra_info: body?.extraInfo || null
            }
        } else {
            const formData = await request.formData()
            const file = formData.get('signedPdf')
            const signedPdfBase64 = String(formData.get('signedPdfBase64') || '').trim()
            const signatureSource = String(formData.get('signatureSource') || '').trim()
            const certificateBase64 = String(formData.get('certificateBase64') || '').trim()
            const extraInfo = String(formData.get('extraInfo') || '').trim()
            adultDeclarationAccepted = parseAdultDeclaration(formData.get('aceptaConvivientesMayoresEdad'))

            if (signatureSource === 'autofirma_web' || certificateBase64) {
                assertSupportedCertificate(certificateBase64, associationRequest)
            }

            if (!file || typeof file.arrayBuffer !== 'function') {
                return jsonError('Adjunta el PDF firmado con AutoFirma o certificado')
            }

            let fileValidationError = null
            let base64ValidationError = null

            signedPdfBytes = new Uint8Array(await file.arrayBuffer())

            try {
                signedPdfBytes = normalizeSignedPdfStructure(signedPdfBytes).bytes
            } catch (error) {
                fileValidationError = error
                signedPdfBytes = null
            }

            if (!signedPdfBytes && signedPdfBase64) {
                try {
                    const decodedBytes = decodeSignedPdfBase64(signedPdfBase64)
                    signedPdfBytes = normalizeSignedPdfStructure(decodedBytes).bytes
                } catch (error) {
                    base64ValidationError = error
                }
            }

            if (!signedPdfBytes) {
                throw base64ValidationError || fileValidationError || new Error(
                    signatureSource === 'autofirma_web'
                        ? 'No se pudo validar el PDF firmado devuelto por AutoFirma'
                        : 'Adjunta un PDF firmado válido'
                )
            }

            evidencePayload = {
                method: 'certificado_local',
                source: signatureSource === 'autofirma_web'
                    ? 'AutoFirma en el navegador'
                    : 'PDF firmado subido manualmente',
                uploaded_filename: file.name || 'signed.pdf',
                uploaded_at: new Date().toISOString(),
                signed_at: new Date().toISOString(),
                certificate_sha256: certificateBase64
                    ? await sha256Hex(Buffer.from(normalizeBase64Payload(certificateBase64), 'base64'))
                    : null,
                session_fingerprint: sessionFingerprint,
                extra_info: extraInfo || null
            }
        }

        validateAssociationReadyForSubmission(associationRequest, adultDeclarationAccepted)

        const result = await finalizeAssociationSubmission({
            supabase,
            requestRecord: associationRequest,
            finalPdfBytes: signedPdfBytes,
            signatureMethod: 'certificado_local',
            evidencePayload
        })

        await recordAssociationAuditEvent(supabase, 'updated', associationRequest.id, {
            request_number: associationRequest.numero_expediente,
            certificate_signature_uploaded: true,
            certificate_signature_source: evidencePayload.source || 'manual_upload'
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
        return jsonError(error.message || 'No se pudo registrar el PDF firmado')
    }
}
