import { buildAssociationIndividualWorkbook } from '@/lib/server/associationExcel'
import { refreshAssociationMasterWorkbook } from '@/lib/server/associationMasterWorkbook'
import { sendAssociationSubmissionEmails } from '@/lib/server/associationMail'
import { buildAssociationEvidencePdf } from '@/lib/server/associationPdf'
import { ASSOCIATION_STORAGE_BUCKETS, buildAssociationStoragePath, downloadStorageObject, uploadStorageObject } from '@/lib/server/associationStorage'
import { buildAssociationStaffLink, countSubmittedAssociationRequests, recordAssociationAuditEvent, updateAssociationRequest } from '@/lib/server/associationService'
import { sha256Hex } from '@/lib/server/associationCrypto'
import { createServiceRoleSupabaseClient } from '@/lib/server/supabaseAdmin'

export async function persistAssociationArtifacts({
    supabase,
    requestRecord,
    pdfBytes,
    xlsxBytes,
    evidencePdfBytes = null
}) {
    const pdfPath = buildAssociationStoragePath(
        requestRecord.usuario_id,
        requestRecord.id,
        'solicitud-final.pdf'
    )
    const xlsxPath = buildAssociationStoragePath(
        requestRecord.usuario_id,
        requestRecord.id,
        'solicitud-individual.xlsx'
    )

    const uploadPromises = [
        uploadStorageObject(supabase, ASSOCIATION_STORAGE_BUCKETS.pdf, pdfPath, pdfBytes, 'application/pdf'),
        uploadStorageObject(
            supabase,
            ASSOCIATION_STORAGE_BUCKETS.xlsx,
            xlsxPath,
            xlsxBytes,
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
    ]

    let evidencePath = null
    if (evidencePdfBytes) {
        evidencePath = buildAssociationStoragePath(
            requestRecord.usuario_id,
            requestRecord.id,
            'evidencia-firma.pdf'
        )
        uploadPromises.push(
            uploadStorageObject(
                supabase,
                ASSOCIATION_STORAGE_BUCKETS.evidence,
                evidencePath,
                evidencePdfBytes,
                'application/pdf'
            )
        )
    }

    await Promise.all(uploadPromises)

    return {
        pdfPath,
        xlsxPath,
        evidencePath
    }
}

export async function finalizeAssociationSubmission({
    supabase,
    requestRecord,
    finalPdfBytes,
    signatureMethod,
    evidencePayload = null,
    timestampInfo = null
}) {
    const submittedAt = new Date().toISOString()
    const finalHash = await sha256Hex(finalPdfBytes)
    const enrichedEvidencePayload = {
        ...(evidencePayload || {}),
        document_hash_sha256: finalHash,
        timestamp_reference: timestampInfo?.serialNumber || null,
        timestamp_gen_time: timestampInfo?.genTime || null
    }
    const enrichedRequestRecord = {
        ...requestRecord,
        estado: 'enviada_pendiente_revision',
        firma_metodo: signatureMethod,
        firma_hash_sha256: finalHash,
        firma_sello_tiempo_referencia: timestampInfo?.serialNumber || null,
        firma_sello_tiempo_payload: timestampInfo ? timestampInfo : {},
        firma_evidencia_json: enrichedEvidencePayload,
        submitted_at: submittedAt,
        locked_at: submittedAt
    }

    let adminSupabase = null
    let membership = null

    try {
        adminSupabase = createServiceRoleSupabaseClient()
        const submittedCount = await countSubmittedAssociationRequests(adminSupabase)
        membership = {
            holderNumber: submittedCount + 1,
            convivienteNumbers: (requestRecord.convivientes || []).map((_, i) => submittedCount + 2 + i)
        }
    } catch (membershipError) {
        console.error('association-membership-numbering-failed', {
            requestId: requestRecord.id,
            error: membershipError?.message || String(membershipError)
        })
    }

    const xlsxBytes = buildAssociationIndividualWorkbook({
        request: enrichedRequestRecord,
        convivientes: requestRecord.convivientes,
        documentos: requestRecord.documentos,
        membership
    })
    const evidencePdfBytes = await buildAssociationEvidencePdf({
        request: enrichedRequestRecord,
        evidence: enrichedEvidencePayload
    })
    const artifactPaths = await persistAssociationArtifacts({
        supabase,
        requestRecord,
        pdfBytes: finalPdfBytes,
        xlsxBytes,
        evidencePdfBytes
    })

    await updateAssociationRequest(supabase, requestRecord.id, {
        estado: 'enviada_pendiente_revision',
        current_step: 5,
        firma_metodo: signatureMethod,
        firma_hash_sha256: finalHash,
        firma_sello_tiempo_referencia: timestampInfo?.serialNumber || null,
        firma_sello_tiempo_payload: timestampInfo ? timestampInfo : {},
        firma_evidencia_json: enrichedEvidencePayload,
        submitted_at: submittedAt,
        locked_at: submittedAt,
        firma_otp_hash: null,
        firma_otp_expires_at: null,
        pdf_final_path: artifactPaths.pdfPath,
        xlsx_individual_path: artifactPaths.xlsxPath
    })

    await recordAssociationAuditEvent(supabase, 'submitted', requestRecord.id, {
        request_number: requestRecord.numero_expediente,
        signature_method: signatureMethod,
        final_hash: finalHash,
        timestamp_reference: timestampInfo?.serialNumber || null
    })

    // Fire-and-forget master workbook refresh — don't block the response
    try {
        adminSupabase = adminSupabase || createServiceRoleSupabaseClient()
        refreshAssociationMasterWorkbook(adminSupabase).catch((masterWorkbookError) => {
            console.error('association-master-refresh-failed-after-submit', {
                requestId: requestRecord.id,
                error: masterWorkbookError?.message || String(masterWorkbookError)
            })
        })
    } catch (masterWorkbookError) {
        console.error('association-master-refresh-init-failed', {
            requestId: requestRecord.id,
            error: masterWorkbookError?.message || String(masterWorkbookError)
        })
    }

    const nextRecord = {
        ...enrichedRequestRecord,
        firma_evidencia_json: enrichedEvidencePayload,
        pdf_final_path: artifactPaths.pdfPath,
        xlsx_individual_path: artifactPaths.xlsxPath,
        evidence_pdf_path: artifactPaths.evidencePath
    }

    const dniDocuments = (requestRecord.documentos || []).filter(
        (doc) => doc.tipo === 'dni_anverso' || doc.tipo === 'dni_reverso'
    )
    const adminAttachments = await Promise.all(
        dniDocuments.map(async (doc) => {
            const bytes = await downloadStorageObject(supabase, ASSOCIATION_STORAGE_BUCKETS.attachments, doc.storage_path)
            return {
                filename: doc.filename || `${doc.tipo}.bin`,
                content: Buffer.from(bytes).toString('base64')
            }
        })
    )

    const staffLink = buildAssociationStaffLink(requestRecord.id)
    const mailResult = await sendAssociationSubmissionEmails({
        requestNumber: requestRecord.numero_expediente,
        pdfBytes: finalPdfBytes,
        staffLink,
        adminAttachments
    })

    return {
        request: nextRecord,
        mailResult,
        xlsxBytes
    }
}
