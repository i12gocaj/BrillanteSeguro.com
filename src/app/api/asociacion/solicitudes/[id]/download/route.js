import { NextResponse } from 'next/server'
import { downloadStorageObject, ASSOCIATION_STORAGE_BUCKETS, uploadStorageObject } from '@/lib/server/associationStorage'
import { buildAssociationEvidencePdf } from '@/lib/server/associationPdf'
import { normalizeSignedPdfStructure } from '@/lib/server/associationSignedPdf'
import {
    getAssociationRequestById,
    isAssociationRequestNotFoundError,
    requireAssociationSession
} from '@/lib/server/associationService'

function buildFileResponse(bytes, filename, contentType, { disposition = 'attachment' } = {}) {
    return new NextResponse(bytes, {
        status: 200,
        headers: {
            'Content-Type': contentType,
            'Content-Disposition': `${disposition}; filename="${filename}"`,
            'Cache-Control': 'private, no-store'
        }
    })
}

export async function GET(request, { params }) {
    try {
        const { id } = await params
        const { supabase, profile } = await requireAssociationSession(request)
        const associationRequest = await getAssociationRequestById(supabase, id)
        const url = new URL(request.url)
        const kind = url.searchParams.get('kind') || 'pdf'
        const documentId = url.searchParams.get('documentId')
        const isStaff = ['administrador_barrio', 'moderador_barrio'].includes(profile?.rol)

        if (kind === 'preview' && associationRequest.pdf_preview_path) {
            const bytes = await downloadStorageObject(supabase, ASSOCIATION_STORAGE_BUCKETS.pdf, associationRequest.pdf_preview_path)
            return buildFileResponse(bytes, `solicitud-preview-${associationRequest.numero_expediente}.pdf`, 'application/pdf', {
                disposition: 'inline'
            })
        }

        if (kind === 'pdf' && associationRequest.pdf_final_path) {
            let bytes = await downloadStorageObject(supabase, ASSOCIATION_STORAGE_BUCKETS.pdf, associationRequest.pdf_final_path)

            if (associationRequest.firma_metodo === 'certificado_local') {
                const normalized = normalizeSignedPdfStructure(bytes)
                bytes = normalized.bytes

                if (normalized.repaired) {
                    try {
                        await uploadStorageObject(
                            supabase,
                            ASSOCIATION_STORAGE_BUCKETS.pdf,
                            associationRequest.pdf_final_path,
                            bytes,
                            'application/pdf'
                        )
                    } catch (error) {
                        console.error('association-pdf-self-heal-failed', {
                            requestId: associationRequest.id,
                            error: error?.message || String(error)
                        })
                    }
                }
            }

            return buildFileResponse(bytes, `solicitud-asociacion-${associationRequest.numero_expediente}.pdf`, 'application/pdf')
        }

        if (kind === 'xlsx' && associationRequest.xlsx_individual_path) {
            if (!isStaff) {
                return NextResponse.json({ error: 'El Excel individual solo está disponible para administración y moderación' }, { status: 403 })
            }

            const bytes = await downloadStorageObject(supabase, ASSOCIATION_STORAGE_BUCKETS.xlsx, associationRequest.xlsx_individual_path)
            return buildFileResponse(
                bytes,
                `solicitud-asociacion-${associationRequest.numero_expediente}.xlsx`,
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            )
        }

        if (kind === 'document') {
            const document = (associationRequest.documentos || []).find((item) => item.id === documentId)
            if (!document) {
                return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 })
            }

            const bytes = await downloadStorageObject(supabase, ASSOCIATION_STORAGE_BUCKETS.attachments, document.storage_path)
            return buildFileResponse(bytes, document.filename, document.mime_type)
        }

        if (kind === 'evidence') {
            const evidenceBytes = await buildAssociationEvidencePdf({
                request: associationRequest,
                evidence: associationRequest.firma_evidencia_json || {}
            })
            return buildFileResponse(evidenceBytes, `evidencia-firma-${associationRequest.numero_expediente}.pdf`, 'application/pdf')
        }

        return NextResponse.json({ error: 'Archivo no disponible' }, { status: 404 })
    } catch (error) {
        if (error?.message === 'Sesión no válida') {
            return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })
        }

        if (isAssociationRequestNotFoundError(error)) {
            return NextResponse.json({ error: 'Solicitud no encontrada' }, { status: 404 })
        }

        console.error('association-download-failed', error)
        return NextResponse.json({ error: 'No se pudo descargar el archivo solicitado' }, { status: 400 })
    }
}
