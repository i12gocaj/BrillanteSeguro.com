import { NextResponse } from 'next/server'
import { buildAssociationPdf, loadAssociationTemplatePdf } from '@/lib/server/associationPdf'
import {
    ASSOCIATION_STORAGE_BUCKETS,
    buildAssociationStoragePath,
    downloadStorageObject,
    uploadStorageObject
} from '@/lib/server/associationStorage'
import { getAssociationRequestById, recordAssociationAuditEvent, requireAssociationSession, updateAssociationRequest, validateAssociationReadyForSubmission } from '@/lib/server/associationService'

function jsonError(message, status = 400, extra = null) {
    const body = { error: message }
    if (extra) Object.assign(body, extra)
    return NextResponse.json(body, { status })
}

function structuredErrorPayload(error) {
    if (error?.code === 'ASSOCIATION_NOT_READY_FOR_SUBMISSION') {
        return {
            code: error.code,
            firstFailingStep: error.firstFailingStep,
            failingSteps: error.failingSteps,
            fieldErrors: error.fieldErrors
        }
    }
    return null
}

function parseAdultDeclaration(value) {
    return value === true || value === 'true' || value === 1 || value === '1'
}

async function generateAndPersistPreview(request, supabase, associationRequest, adultDeclarationAccepted = false) {
    validateAssociationReadyForSubmission(associationRequest, adultDeclarationAccepted)

    const templateBytes = await loadAssociationTemplatePdf(new URL(request.url).origin)
    const previewBaseBytes = await buildAssociationPdf({
        templateBytes,
        request: associationRequest,
        convivientes: associationRequest.convivientes,
        useCertificateLabel: true
    })
    const previewPath = buildAssociationStoragePath(
        associationRequest.usuario_id,
        associationRequest.id,
        'solicitud-preview.pdf'
    )

    await uploadStorageObject(
        supabase,
        ASSOCIATION_STORAGE_BUCKETS.pdf,
        previewPath,
        previewBaseBytes,
        'application/pdf'
    )

    await updateAssociationRequest(supabase, associationRequest.id, {
        current_step: 5,
        estado: 'firma_pendiente',
        pdf_preview_path: previewPath
    })

    await recordAssociationAuditEvent(supabase, 'updated', associationRequest.id, {
        request_number: associationRequest.numero_expediente,
        preview_generated: true
    })

    return previewBaseBytes
}

export async function POST(request, { params }) {
    try {
        const { id } = await params
        const body = await request.json().catch(() => ({}))
        const { supabase } = await requireAssociationSession(request)
        const associationRequest = await getAssociationRequestById(supabase, id)
        await generateAndPersistPreview(request, supabase, associationRequest, parseAdultDeclaration(body?.aceptaConvivientesMayoresEdad))

        return NextResponse.json({
            previewUrl: `/api/asociacion/solicitudes/${associationRequest.id}/pdf-preview`
        })
    } catch (error) {
        return jsonError(error.message || 'No se pudo generar la vista previa', 400, structuredErrorPayload(error))
    }
}

export async function GET(request, { params }) {
    try {
        const { id } = await params
        const { supabase } = await requireAssociationSession(request)
        const associationRequest = await getAssociationRequestById(supabase, id)
        const url = new URL(request.url)
        const adultDeclarationAccepted = parseAdultDeclaration(url.searchParams.get('aceptaConvivientesMayoresEdad'))
        const forceRegenerate = ['1', 'true', 'yes'].includes(String(url.searchParams.get('force') || '').toLowerCase())

        let previewBaseBytes = null

        if (!forceRegenerate && associationRequest.pdf_preview_path) {
            try {
                previewBaseBytes = await downloadStorageObject(
                    supabase,
                    ASSOCIATION_STORAGE_BUCKETS.pdf,
                    associationRequest.pdf_preview_path
                )
            } catch (downloadError) {
                console.warn('association-preview-cache-miss', {
                    requestId: associationRequest.id,
                    path: associationRequest.pdf_preview_path,
                    error: downloadError?.message || String(downloadError)
                })
            }
        }

        if (!previewBaseBytes) {
            previewBaseBytes = await generateAndPersistPreview(request, supabase, associationRequest, adultDeclarationAccepted)
        }

        return new NextResponse(previewBaseBytes, {
            status: 200,
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `inline; filename="solicitud-preview-${associationRequest.numero_expediente}.pdf"`,
                'Cache-Control': 'private, no-store'
            }
        })
    } catch (error) {
        return jsonError(error.message || 'No se pudo generar la vista previa', 400, structuredErrorPayload(error))
    }
}
