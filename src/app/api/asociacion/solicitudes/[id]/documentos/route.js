import { NextResponse } from 'next/server'
import { validateAssociationUpload } from '@/lib/association'
import { sha256Hex } from '@/lib/server/associationCrypto'
import { ASSOCIATION_STORAGE_BUCKETS, buildAssociationStoragePath, removeStorageObject, uploadStorageObject } from '@/lib/server/associationStorage'
import { deleteAssociationDocument, getAssociationRequestById, recordAssociationAuditEvent, requireAssociationSession, upsertAssociationDocument } from '@/lib/server/associationService'

function jsonError(message, status = 400) {
    return NextResponse.json({ error: message }, { status })
}

export async function POST(request, { params }) {
    try {
        const { id } = await params
        const { supabase } = await requireAssociationSession(request)
        const associationRequest = await getAssociationRequestById(supabase, id)
        const formData = await request.formData()
        const tipo = String(formData.get('tipo') || '')
        const file = formData.get('file')

        validateAssociationUpload(file, tipo)

        const previousDocument = (associationRequest.documentos || []).find((item) => item.tipo === tipo)
        const bytes = new Uint8Array(await file.arrayBuffer())
        const objectPath = buildAssociationStoragePath(
            associationRequest.usuario_id,
            associationRequest.id,
            `${tipo}-${Date.now()}-${file.name || 'documento'}`
        )

        const storagePath = await uploadStorageObject(
            supabase,
            ASSOCIATION_STORAGE_BUCKETS.attachments,
            objectPath,
            bytes,
            file.type
        )

        const updated = await upsertAssociationDocument(supabase, associationRequest.id, associationRequest.usuario_id, {
            tipo,
            storage_path: storagePath,
            filename: file.name || `${tipo}.bin`,
            mime_type: file.type || 'application/octet-stream',
            size_bytes: file.size || bytes.byteLength,
            sha256: await sha256Hex(bytes)
        })

        if (previousDocument?.storage_path && previousDocument.storage_path !== storagePath) {
            await removeStorageObject(supabase, ASSOCIATION_STORAGE_BUCKETS.attachments, previousDocument.storage_path)
        }

        await recordAssociationAuditEvent(supabase, 'updated', associationRequest.id, {
            request_number: associationRequest.numero_expediente,
            document_type: tipo,
            filename: file.name || null
        })

        return NextResponse.json({
            request: updated
        })
    } catch (error) {
        return jsonError(error.message || 'No se pudo subir el documento')
    }
}

export async function DELETE(request, { params }) {
    try {
        const { id } = await params
        const { supabase } = await requireAssociationSession(request)
        const documentId = new URL(request.url).searchParams.get('documentId')
        const associationRequest = await getAssociationRequestById(supabase, id)
        const updated = await deleteAssociationDocument(supabase, id, documentId)

        await recordAssociationAuditEvent(supabase, 'updated', associationRequest.id, {
            request_number: associationRequest.numero_expediente,
            deleted_document_id: documentId
        })

        return NextResponse.json({
            request: updated
        })
    } catch (error) {
        return jsonError(error.message || 'No se pudo eliminar el documento')
    }
}
