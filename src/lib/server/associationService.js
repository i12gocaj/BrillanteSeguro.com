import {
    isValidIban,
    normalizeAssociationDraft,
    validateAssociationDraft,
    normalizeAssociationConvivientes
} from '@/lib/association'
import { buildAbsoluteAppUrl } from '@/lib/utils'
import { createServerSupabaseClient, getSessionTokenFromRequest, getVerifiedServerSession } from '@/lib/server/supabaseServer'
import { decryptSensitiveValue, encryptSensitiveValue } from '@/lib/server/associationCrypto'
import { refreshAssociationMasterWorkbook } from '@/lib/server/associationMasterWorkbook'
import { deleteAutoFirmaBridgePayload } from '@/lib/server/associationAutofirmaBridge'
import { ASSOCIATION_STORAGE_BUCKETS, buildAssociationStoragePath, removeStorageObject } from '@/lib/server/associationStorage'
import { createServiceRoleSupabaseClient } from '@/lib/server/supabaseAdmin'

const ACTIVE_ASSOCIATION_STATES = [
    'borrador',
    'documentacion_completa',
    'firma_pendiente',
    'firma_pendiente_reintento',
    'enviada_pendiente_revision',
    // 'aceptada' también debe considerarse "activa" para que la página de alta
    // cargue la solicitud ya resuelta en modo bloqueado y no muestre al usuario
    // un formulario vacío sugiriéndole volver a inscribirse.
    'aceptada'
]

const EDITABLE_ASSOCIATION_STATES = [
    'borrador',
    'documentacion_completa',
    'firma_pendiente',
    'firma_pendiente_reintento'
]

const LOCKED_ASSOCIATION_STATES = [
    'enviada_pendiente_revision',
    'aceptada'
]

const ASSOCIATION_REQUEST_NOT_FOUND_CODE = 'ASSOCIATION_REQUEST_NOT_FOUND'

function buildRequestSelect() {
    return `
        *,
        convivientes:solicitud_asociacion_convivientes(*),
        documentos:solicitud_asociacion_documentos(*)
    `
}

function createAssociationRequestNotFoundError() {
    const error = new Error('Solicitud no encontrada')
    error.code = ASSOCIATION_REQUEST_NOT_FOUND_CODE
    return error
}

export function isAssociationRequestNotFoundError(error) {
    return error?.code === ASSOCIATION_REQUEST_NOT_FOUND_CODE
}

export async function requireAssociationSession(request) {
    try {
        createServerSupabaseClient()
    } catch {
        throw new Error('Supabase no configurado')
    }

    const accessToken = getSessionTokenFromRequest(request)
    const { user, supabase, error } = await getVerifiedServerSession(accessToken)

    if (error || !user || !supabase) {
        throw new Error('Sesión no válida')
    }

    const { data: profile, error: profileError } = await supabase
        .from('perfiles_usuarios')
        .select('*')
        .eq('id', user.id)
        .single()

    if (profileError || !profile) {
        throw new Error('No se pudo cargar el perfil del usuario')
    }

    return {
        user,
        profile,
        supabase
    }
}

async function decryptRequestIban(record) {
    if (!record) return null

    const decryptedIban = record.iban_cifrado
        ? await decryptSensitiveValue(record.iban_cifrado).catch(() => '')
        : ''

    return {
        ...record,
        iban: decryptedIban,
        convivientes: normalizeAssociationConvivientes(record.convivientes),
        documentos: (record.documentos || []).sort((left, right) => left.created_at.localeCompare(right.created_at))
    }
}

async function maybeSyncDraftState(supabase, record) {
    if (!record || record.locked_at || LOCKED_ASSOCIATION_STATES.includes(record.estado)) {
        return record
    }

    const nextState = resolveAssociationDraftState(record, record.estado || '')
    if (nextState === record.estado) {
        return record
    }

    await updateAssociationRequest(supabase, record.id, {
        estado: nextState
    })

    return {
        ...record,
        estado: nextState
    }
}

export async function listAssociationRequestsForUser(supabase, userId) {
    const { data, error } = await supabase
        .from('solicitudes_asociacion')
        .select(buildRequestSelect())
        .eq('usuario_id', userId)
        .order('created_at', { ascending: false })

    if (error) throw error

    const decrypted = await Promise.all((data || []).map((item) => decryptRequestIban(item)))
    return Promise.all(decrypted.map((item) => maybeSyncDraftState(supabase, item)))
}

export async function listAssociationRequestsForStaff(supabase, filters = {}, options = {}) {
    let query = supabase
        .from('solicitudes_asociacion')
        .select(buildRequestSelect(), { count: 'exact' })
        .order('submitted_at', { ascending: false, nullsFirst: false })

    if (filters.status) {
        query = query.eq('estado', filters.status)
    }

    if (filters.search) {
        const term = String(filters.search || '').trim()
        if (term) {
            query = query.or([
                `nombre_completo.ilike.%${term}%`,
                `dni_nif.ilike.%${term}%`,
                `correo_electronico.ilike.%${term}%`,
                `domicilio.ilike.%${term}%`
            ].join(','))
        }
    }

    const { data, error, count } = await query
    if (error) throw error

    const records = options.skipIbanDecryption
        ? (data || []).map((item) => ({
            ...item,
            iban: '',
            convivientes: normalizeAssociationConvivientes(item.convivientes),
            documentos: (item.documentos || []).sort((left, right) => left.created_at.localeCompare(right.created_at))
        }))
        : await Promise.all((data || []).map((item) => decryptRequestIban(item)))

    return {
        totalCount: count || 0,
        records
    }
}

export async function countSubmittedAssociationRequests(supabase) {
    const { count, error } = await supabase
        .from('solicitudes_asociacion')
        .select('id', { count: 'exact', head: true })
        .not('submitted_at', 'is', null)

    if (error) throw error
    return count || 0
}

export async function getAssociationRequestById(supabase, requestId) {
    const { data, error } = await supabase
        .from('solicitudes_asociacion')
        .select(buildRequestSelect())
        .eq('id', requestId)
        .maybeSingle()

    if (error) throw error
    if (!data) throw createAssociationRequestNotFoundError()
    return maybeSyncDraftState(supabase, await decryptRequestIban(data))
}

export async function findActiveAssociationRequest(supabase, userId) {
    const { data, error } = await supabase
        .from('solicitudes_asociacion')
        .select(buildRequestSelect())
        .eq('usuario_id', userId)
        .in('estado', ACTIVE_ASSOCIATION_STATES)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (error) throw error
    return maybeSyncDraftState(supabase, await decryptRequestIban(data))
}

async function findEditableAssociationRequest(supabase, userId) {
    const { data, error } = await supabase
        .from('solicitudes_asociacion')
        .select(buildRequestSelect())
        .eq('usuario_id', userId)
        .in('estado', EDITABLE_ASSOCIATION_STATES)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (error) throw error
    return maybeSyncDraftState(supabase, await decryptRequestIban(data))
}

async function findLatestAssociationRequest(supabase, userId) {
    const { data, error } = await supabase
        .from('solicitudes_asociacion')
        .select(buildRequestSelect())
        .eq('usuario_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (error) throw error
    return maybeSyncDraftState(supabase, await decryptRequestIban(data))
}

async function replaceAssociationConvivientes(supabase, requestId, convivientes) {
    if (!convivientes.length) {
        const { error: deleteError } = await supabase
            .from('solicitud_asociacion_convivientes')
            .delete()
            .eq('solicitud_id', requestId)

        if (deleteError) throw deleteError
        return
    }

    const payload = convivientes.map((item, index) => ({
        solicitud_id: requestId,
        orden: index + 1,
        nombre_completo: item.nombre_completo,
        dni_nif: item.dni_nif || '',
        relacion: item.relacion || ''
    }))

    const { error: upsertError } = await supabase
        .from('solicitud_asociacion_convivientes')
        .upsert(payload, {
            onConflict: 'solicitud_id,orden'
        })

    if (upsertError) throw upsertError

    const { error: pruneError } = await supabase
        .from('solicitud_asociacion_convivientes')
        .delete()
        .eq('solicitud_id', requestId)
        .gt('orden', payload.length)

    if (pruneError) throw pruneError
}

function buildAssociationRequestPayload(draft, userId) {
    return {
        usuario_id: userId,
        current_step: draft.current_step,
        nombre_completo: draft.nombre_completo,
        dni_nif: draft.dni_nif,
        domicilio: draft.domicilio,
        codigo_postal: draft.codigo_postal,
        localidad: draft.localidad,
        telefono_principal: draft.telefono_principal,
        telefono_notificaciones: draft.telefono_principal,
        correo_electronico: draft.correo_electronico,
        entidad_bancaria: draft.entidad_bancaria,
        firma_metodo: draft.firma_metodo || null,
        convivientes_count: draft.convivientes_count,
        observaciones: draft.observaciones || null,
        lugar_firma: draft.lugar_firma || 'Córdoba',
        empadronamiento_requerido: draft.empadronamiento_requerido,
        acepta_estatutos: draft.acepta_estatutos,
        acepta_proteccion_datos: draft.acepta_proteccion_datos,
        acepta_comunicaciones: draft.acepta_comunicaciones,
        acepta_imagenes: draft.acepta_imagenes,
        acepta_convivientes_mayores_edad: draft.acepta_convivientes_mayores_edad
    }
}

function sortAssociationRecordsForMembershipAssignment(records = []) {
    return [...records].sort((left, right) => {
        const leftDate = new Date(left?.reviewed_at || left?.submitted_at || left?.created_at || 0).getTime()
        const rightDate = new Date(right?.reviewed_at || right?.submitted_at || right?.created_at || 0).getTime()

        if (leftDate !== rightDate) {
            return leftDate - rightDate
        }

        return Number(left?.numero_expediente || 0) - Number(right?.numero_expediente || 0)
    })
}

function normalizeMembershipNumber(value) {
    const parsed = Number(value)
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

function takeNextAvailableMembershipNumber(occupiedNumbers) {
    let currentNumber = 1

    while (occupiedNumbers.has(currentNumber)) {
        currentNumber += 1
    }

    occupiedNumbers.add(currentNumber)
    return currentNumber
}

export async function assignOfficialAssociationMembershipNumbers(supabase, requestId) {
    const { records } = await listAssociationRequestsForStaff(supabase, {})
    const acceptedRecords = sortAssociationRecordsForMembershipAssignment(
        records.filter((item) => item?.estado === 'aceptada')
    )
    const occupiedNumbers = new Set()

    for (const record of acceptedRecords) {
        const holderNumber = normalizeMembershipNumber(record?.numero_socio_titular)
        if (holderNumber) {
            occupiedNumbers.add(holderNumber)
        }

        for (const conviviente of record?.convivientes || []) {
            const convivienteNumber = normalizeMembershipNumber(conviviente?.numero_socio)
            if (convivienteNumber) {
                occupiedNumbers.add(convivienteNumber)
            }
        }
    }

    for (const record of acceptedRecords) {
        const holderNumber = normalizeMembershipNumber(record?.numero_socio_titular)
        const declaredConvivientes = Array.isArray(record?.convivientes)
            ? record.convivientes.filter((item) => item?.nombre_completo)
            : []
        const storedConvivienteNumbers = declaredConvivientes
            .map((item) => normalizeMembershipNumber(item?.numero_socio))
            .filter(Boolean)

        const requiresAssignment = !holderNumber || storedConvivienteNumbers.length !== declaredConvivientes.length
        if (!requiresAssignment) {
            continue
        }

        const nextHolderNumber = holderNumber || takeNextAvailableMembershipNumber(occupiedNumbers)
        const convivienteNumbers = declaredConvivientes.map((item) => {
            const existingNumber = normalizeMembershipNumber(item?.numero_socio)
            return existingNumber || takeNextAvailableMembershipNumber(occupiedNumbers)
        })

        await updateAssociationRequest(supabase, record.id, {
            numero_socio_titular: nextHolderNumber
        })

        for (const [index, conviviente] of declaredConvivientes.entries()) {
            let query = supabase
                .from('solicitud_asociacion_convivientes')
                .update({ numero_socio: convivienteNumbers[index] })

            if (conviviente?.id) {
                query = query.eq('id', conviviente.id)
            } else {
                query = query
                    .eq('solicitud_id', record.id)
                    .eq('orden', conviviente.orden)
            }

            const { error } = await query

            if (error) throw error
        }
    }

    return getAssociationRequestById(supabase, requestId)
}

export async function clearOfficialAssociationMembershipNumbers(supabase, requestId) {
    await updateAssociationRequest(supabase, requestId, {
        numero_socio_titular: null
    })

    const { error } = await supabase
        .from('solicitud_asociacion_convivientes')
        .update({ numero_socio: null })
        .eq('solicitud_id', requestId)

    if (error) throw error

    return getAssociationRequestById(supabase, requestId)
}

function resolveAssociationDraftState(draft, currentState = '') {
    if ([
        'enviada_pendiente_revision',
        'aceptada'
    ].includes(currentState)) {
        return currentState
    }

    const submissionErrors = validateAssociationDraft(draft, {
        requireDocuments: true
    })
    const hasSubmissionErrors = Object.keys(submissionErrors).length > 0

    if (currentState === 'firma_pendiente_reintento' && draft.current_step >= 5 && !hasSubmissionErrors) {
        return currentState
    }

    if (draft.current_step >= 5 && !hasSubmissionErrors) {
        return 'firma_pendiente'
    }

    if (draft.current_step >= 4) {
        const documentErrorKeys = ['dni_anverso', 'dni_reverso', 'empadronamiento']
        const hasDocumentErrors = documentErrorKeys.some((key) => Boolean(submissionErrors[key]))

        if (!hasDocumentErrors) {
            return 'documentacion_completa'
        }
    }

    return 'borrador'
}

export async function syncAssociationDraftState(supabase, requestId) {
    const requestRecord = await getAssociationRequestById(supabase, requestId)
    const nextState = resolveAssociationDraftState(requestRecord, requestRecord.estado || '')

    if (nextState !== requestRecord.estado) {
        await updateAssociationRequest(supabase, requestId, {
            estado: nextState
        })

        return getAssociationRequestById(supabase, requestId)
    }

    return requestRecord
}

export async function saveAssociationDraft(supabase, user, profile, input) {
    const draft = normalizeAssociationDraft(input, user, profile)
    const encryptedIban = await encryptSensitiveValue(draft.iban)
    const explicitRequest = draft.id
        ? await getAssociationRequestById(supabase, draft.id)
        : null

    if (explicitRequest && (explicitRequest.locked_at || LOCKED_ASSOCIATION_STATES.includes(explicitRequest.estado))) {
        throw new Error('La solicitud ya fue enviada y no puede modificarse.')
    }

    const currentEditable = explicitRequest || await findEditableAssociationRequest(supabase, user.id)

    if (!explicitRequest) {
        const latestRequest = await findLatestAssociationRequest(supabase, user.id)
        if (!currentEditable && latestRequest && (latestRequest.locked_at || LOCKED_ASSOCIATION_STATES.includes(latestRequest.estado))) {
            throw new Error('Ya existe una solicitud enviada para esta cuenta. Si hay una errata, un administrador o moderador debe eliminarla antes de empezar otra.')
        }
    }

    const payload = {
        ...buildAssociationRequestPayload(draft, user.id),
        iban_cifrado: encryptedIban,
        iban_ultimos4: draft.iban ? draft.iban.slice(-4) : null,
        estado: resolveAssociationDraftState(draft, currentEditable?.estado || '')
    }

    let savedId = currentEditable?.id || draft.id

    if (savedId) {
        const { error } = await supabase
            .from('solicitudes_asociacion')
            .update(payload)
            .eq('id', savedId)

        if (error) throw error
    } else {
        const { data, error } = await supabase
            .from('solicitudes_asociacion')
            .insert(payload)
            .select('id')
            .single()

        if (error) throw error
        savedId = data.id
    }

    await replaceAssociationConvivientes(supabase, savedId, draft.convivientes)
    return getAssociationRequestById(supabase, savedId)
}

export async function updateAssociationRequest(supabase, requestId, updates) {
    const { data, error } = await supabase
        .from('solicitudes_asociacion')
        .update(updates)
        .eq('id', requestId)
        .select('id')
        .maybeSingle()

    if (error) throw error
    if (!data?.id) {
        throw new Error('No se pudo actualizar la solicitud')
    }
}

export async function upsertAssociationDocument(supabase, requestId, userId, documentRecord) {
    const payload = {
        solicitud_id: requestId,
        usuario_id: userId,
        tipo: documentRecord.tipo,
        storage_path: documentRecord.storage_path,
        filename: documentRecord.filename,
        mime_type: documentRecord.mime_type,
        size_bytes: documentRecord.size_bytes,
        sha256: documentRecord.sha256 || null
    }

    const { error } = await supabase
        .from('solicitud_asociacion_documentos')
        .upsert(payload, {
            onConflict: 'solicitud_id,tipo'
        })

    if (error) throw error

    return syncAssociationDraftState(supabase, requestId)
}

export async function deleteAssociationDocument(supabase, requestId, documentId) {
    const normalizedDocumentId = String(documentId || '').trim()
    if (!normalizedDocumentId) {
        throw new Error('Documento no válido')
    }

    const associationRequest = await getAssociationRequestById(supabase, requestId)
    const targetDocument = (associationRequest.documentos || []).find((item) => item.id === normalizedDocumentId)

    if (!targetDocument) {
        throw new Error('Documento no encontrado')
    }

    await removeStorageObject(supabase, ASSOCIATION_STORAGE_BUCKETS.attachments, targetDocument.storage_path)

    const { error } = await supabase
        .from('solicitud_asociacion_documentos')
        .delete()
        .eq('id', normalizedDocumentId)
        .eq('solicitud_id', requestId)

    if (error) throw error

    return syncAssociationDraftState(supabase, requestId)
}

export async function recordAssociationAuditEvent(supabase, action, requestId, metadata = {}) {
    await supabase.rpc('write_audit_event', {
        event_action: action,
        event_target_table: 'solicitudes_asociacion',
        event_target_id: requestId,
        event_metadata: metadata
    })
}

export function buildAssociationStaffLink(requestId) {
    return buildAbsoluteAppUrl(`/admin/inscripciones?request=${encodeURIComponent(requestId)}`)
}

// Mapa de campo → paso del formulario, alineado con STEP_FIELD_KEYS del cliente.
const ASSOCIATION_FIELD_TO_STEP = {
    nombre_completo: 1,
    dni_nif: 1,
    domicilio: 1,
    codigo_postal: 1,
    localidad: 1,
    telefono_principal: 1,
    correo_electronico: 1,
    entidad_bancaria: 2,
    iban: 2,
    acepta_estatutos: 2,
    acepta_proteccion_datos: 2,
    convivientes_count: 3,
    acepta_convivientes_mayores_edad: 3,
    dni_anverso: 4,
    dni_reverso: 4,
    empadronamiento: 4
}

const ASSOCIATION_STEP_LABELS = {
    1: 'Datos personales',
    2: 'Datos bancarios y aceptaciones',
    3: 'Convivientes y declaración',
    4: 'Documentación',
    5: 'Firma'
}

function getStepForFieldKey(fieldKey) {
    if (typeof fieldKey === 'string' && fieldKey.startsWith('conviviente_')) {
        return 3
    }
    return ASSOCIATION_FIELD_TO_STEP[fieldKey] || null
}

function buildSubmissionReadinessError(errors) {
    const errorKeys = Object.keys(errors)
    const failingSteps = new Set()
    for (const key of errorKeys) {
        const step = getStepForFieldKey(key)
        if (step) failingSteps.add(step)
    }

    const sortedSteps = [...failingSteps].sort((a, b) => a - b)
    const error = new Error(
        sortedSteps.length > 0
            ? `La solicitud no está lista para firmarse. Vuelve al paso ${sortedSteps[0]} (${ASSOCIATION_STEP_LABELS[sortedSteps[0]]}) y revisa los datos pendientes.`
            : 'La solicitud no está lista para firmarse'
    )
    error.code = 'ASSOCIATION_NOT_READY_FOR_SUBMISSION'
    error.failingSteps = sortedSteps
    error.firstFailingStep = sortedSteps[0] || null
    error.fieldErrors = errors
    return error
}

export function validateAssociationReadyForSubmission(record, adultDeclarationAccepted = false) {
    const errors = validateAssociationDraft({
        ...record,
        acepta_convivientes_mayores_edad: Boolean(adultDeclarationAccepted || record?.acepta_convivientes_mayores_edad)
    }, {
        requireDocuments: true,
        requireAdultDeclaration: true
    })

    if (Object.keys(errors).length > 0) {
        throw buildSubmissionReadinessError(errors)
    }
}

export function validateAssociationReadyForAcceptance(record) {
    // La declaración de convivientes mayores de edad es una afirmación del
    // solicitante que se valida en el flujo de envío/firma (pdf-preview,
    // send-otp, firma pantalla/AutoFirma). En la aceptación no la re-exigimos
    // porque:
    //   - Las solicitudes firmadas antes de añadirse la columna
    //     (migración 202604070001) nunca pudieron marcarla.
    //   - Si el expediente llegó a submitted_at + locked_at + pdf_final_path +
    //     firma registrada, ya pasó la validación que aplicaba en su momento.
    // Seguimos validando el resto de campos obligatorios.
    const errors = validateAssociationDraft(record, {
        requireDocuments: true,
        requireAdultDeclaration: false
    })

    if (Object.keys(errors).length > 0) {
        throw new Error('La solicitud no está lista para firmarse')
    }

    if (!record?.submitted_at || !record?.locked_at) {
        throw new Error('No se puede aceptar una solicitud que no consta como enviada')
    }

    if (!record?.firma_metodo || !record?.firma_hash_sha256) {
        throw new Error('No se puede aceptar una solicitud sin firma registrada')
    }

    if (!record?.pdf_final_path) {
        throw new Error('No se puede aceptar una solicitud sin PDF final firmado')
    }

    if (!record?.iban || !isValidIban(record.iban)) {
        throw new Error('No se puede aceptar una solicitud con IBAN incompleto o inválido')
    }
}

export async function deleteAssociationRequestCompletely(requestId, { refreshMasterWorkbook = true } = {}) {
    const normalizedId = String(requestId || '').trim()
    if (!normalizedId) {
        throw new Error('Solicitud no válida')
    }

    const adminSupabase = createServiceRoleSupabaseClient()
    const associationRequest = await getAssociationRequestById(adminSupabase, normalizedId)

    const storageRemovals = [
        [ASSOCIATION_STORAGE_BUCKETS.pdf, associationRequest.pdf_preview_path],
        [ASSOCIATION_STORAGE_BUCKETS.pdf, associationRequest.pdf_final_path],
        [ASSOCIATION_STORAGE_BUCKETS.xlsx, associationRequest.xlsx_individual_path],
        [ASSOCIATION_STORAGE_BUCKETS.evidence, buildAssociationStoragePath(associationRequest.usuario_id, associationRequest.id, 'evidencia-firma.pdf')],
        [ASSOCIATION_STORAGE_BUCKETS.evidence, buildAssociationStoragePath(associationRequest.usuario_id, associationRequest.id, 'evidencia.json')],
        ...((associationRequest.documentos || []).map((document) => [ASSOCIATION_STORAGE_BUCKETS.attachments, document.storage_path]))
    ].filter(([, objectPath]) => Boolean(objectPath))

    await Promise.all(
        storageRemovals.map(([bucket, objectPath]) =>
            removeStorageObject(adminSupabase, bucket, objectPath)
        )
    )

    const { error: deleteRequestError } = await adminSupabase
        .from('solicitudes_asociacion')
        .delete()
        .eq('id', normalizedId)

    if (deleteRequestError) throw deleteRequestError

    const { error: deleteAuditError } = await adminSupabase
        .from('audit_events')
        .delete()
        .eq('target_table', 'solicitudes_asociacion')
        .eq('target_id', normalizedId)

    if (deleteAuditError) throw deleteAuditError

    await deleteAutoFirmaBridgePayload(normalizedId, adminSupabase)
    if (refreshMasterWorkbook) {
        try {
            await refreshAssociationMasterWorkbook(adminSupabase)
        } catch (masterWorkbookError) {
            console.error('association-master-refresh-failed-after-delete', {
                requestId: normalizedId,
                error: masterWorkbookError?.message || String(masterWorkbookError)
            })
        }
    }

    return associationRequest
}
