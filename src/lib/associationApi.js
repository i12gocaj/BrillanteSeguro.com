function normalizeApiErrorMessage(payload, rawText = '') {
    const candidate = String(payload?.error || rawText || '').trim()
    if (!candidate) {
        return 'No se pudo completar la operación'
    }

    return candidate
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

async function parseJsonResponse(response) {
    const rawText = await response.text()
    let payload = null

    try {
        payload = rawText ? JSON.parse(rawText) : null
    } catch {
        payload = null
    }

    if (!response.ok) {
        const error = new Error(normalizeApiErrorMessage(payload, rawText))
        // Adjuntamos metadatos estructurados (p.ej. el paso del formulario que
        // ha fallado) para que la UI pueda redirigir al usuario al sitio
        // correcto en vez de mostrar un mensaje genérico.
        if (payload && typeof payload === 'object') {
            if (payload.code) error.code = payload.code
            if (payload.firstFailingStep != null) error.firstFailingStep = payload.firstFailingStep
            if (Array.isArray(payload.failingSteps)) error.failingSteps = payload.failingSteps
            if (payload.fieldErrors && typeof payload.fieldErrors === 'object') {
                error.fieldErrors = payload.fieldErrors
            }
        }
        throw error
    }

    return payload
}

async function jsonFetch(url, init = {}) {
    const response = await fetch(url, {
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...(init.headers || {})
        },
        ...init
    })

    return parseJsonResponse(response)
}

async function formFetch(url, formData, init = {}) {
    const response = await fetch(url, {
        credentials: 'same-origin',
        method: 'POST',
        body: formData,
        ...init
    })

    return parseJsonResponse(response)
}

export function getAssociationDownloadUrl(requestId, kind = 'pdf', extra = {}) {
    const url = new URL(`/api/asociacion/solicitudes/${encodeURIComponent(requestId)}/download`, window.location.origin)
    url.searchParams.set('kind', kind)

    Object.entries(extra).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
            url.searchParams.set(key, value)
        }
    })

    return url.toString()
}

export function getAssociationPreviewViewerUrl(requestId) {
    return new URL(`/asociacion/vista-previa/${encodeURIComponent(requestId)}`, window.location.origin).toString()
}

export function getStaffAssociationExportUrl() {
    return '/api/staff/asociacion/export/master.xlsx'
}

export async function fetchAssociationRequests() {
    return jsonFetch('/api/asociacion/solicitudes')
}

export async function fetchAssociationRequestById(requestId) {
    return jsonFetch(`/api/asociacion/solicitudes/${encodeURIComponent(requestId)}`)
}

export async function saveAssociationDraft(payload) {
    return jsonFetch('/api/asociacion/solicitudes', {
        method: 'POST',
        body: JSON.stringify(payload)
    })
}

export async function uploadAssociationDocument(requestId, tipo, file) {
    const formData = new FormData()
    formData.append('tipo', tipo)
    formData.append('file', file)
    return formFetch(`/api/asociacion/solicitudes/${encodeURIComponent(requestId)}/documentos`, formData)
}

export async function deleteAssociationDocument(requestId, documentId) {
    const url = new URL(`/api/asociacion/solicitudes/${encodeURIComponent(requestId)}/documentos`, window.location.origin)
    url.searchParams.set('documentId', documentId)
    return jsonFetch(url.toString(), {
        method: 'DELETE'
    })
}

export async function generateAssociationPreview(requestId, payload = {}) {
    return jsonFetch(`/api/asociacion/solicitudes/${encodeURIComponent(requestId)}/pdf-preview`, {
        method: 'POST',
        body: JSON.stringify(payload)
    })
}

export async function sendAssociationOtp(requestId, payload = {}) {
    return jsonFetch(`/api/asociacion/solicitudes/${encodeURIComponent(requestId)}/send-otp`, {
        method: 'POST',
        body: JSON.stringify(payload)
    })
}

export async function submitAssociationScreenSignature(requestId, payload) {
    return jsonFetch(`/api/asociacion/solicitudes/${encodeURIComponent(requestId)}/firma/pantalla`, {
        method: 'POST',
        body: JSON.stringify(payload)
    })
}

export async function submitAssociationCertificateSignature(requestId, file, extraFields = {}) {
    const formData = new FormData()
    formData.append('signedPdf', file)
    Object.entries(extraFields).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
            formData.append(key, value)
        }
    })
    return formFetch(`/api/asociacion/solicitudes/${encodeURIComponent(requestId)}/firma/autofirma`, formData)
}

export async function submitAssociationAutoFirmaSignature(requestId, payload) {
    return jsonFetch(`/api/asociacion/solicitudes/${encodeURIComponent(requestId)}/firma/autofirma`, {
        method: 'POST',
        body: JSON.stringify(payload)
    })
}

export async function fetchStaffAssociationRequests({ search = '', status = '' } = {}) {
    const url = new URL('/api/staff/asociacion/solicitudes', window.location.origin)
    if (search) url.searchParams.set('search', search)
    if (status) url.searchParams.set('status', status)
    return jsonFetch(url.toString())
}

export async function fetchStaffAssociationRequest(requestId) {
    return jsonFetch(`/api/staff/asociacion/solicitudes/${encodeURIComponent(requestId)}`)
}

export async function reviewAssociationRequest(requestId, payload) {
    return jsonFetch(`/api/staff/asociacion/solicitudes/${encodeURIComponent(requestId)}/review`, {
        method: 'POST',
        body: JSON.stringify(payload)
    })
}

export async function deleteStaffAssociationRequest(requestId) {
    return jsonFetch(`/api/staff/asociacion/solicitudes/${encodeURIComponent(requestId)}`, {
        method: 'DELETE'
    })
}
