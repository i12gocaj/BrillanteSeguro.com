export const GENERAL_IMAGE_UPLOAD_MAX_BYTES = 10 * 1024 * 1024
export const GENERAL_IMAGE_UPLOAD_ALLOWED_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp'
])

export const STORAGE_BUCKET_ALIASES = {
    'seguridad-fotos': ['incidentes-fotos']
}

export const USER_MEDIA_BUCKETS = [
    'seguridad-fotos',
    'via-fotos',
    'timos-fotos',
    'mercado-fotos',
    'mascotas-fotos',
    'profesionales-fotos'
]

export const ASSOCIATION_STORAGE_BUCKETS = {
    pdf: 'asociacion-pdfs',
    attachments: 'asociacion-adjuntos',
    xlsx: 'asociacion-xlsx',
    evidence: 'asociacion-evidencias'
}

export const ALL_APP_STORAGE_BUCKETS = [
    ...USER_MEDIA_BUCKETS,
    ...Object.values(ASSOCIATION_STORAGE_BUCKETS),
    ...Object.values(STORAGE_BUCKET_ALIASES).flat()
]

export function normalizeStorageObjectPath(value) {
    return String(value || '').trim().replace(/^\/+/, '')
}

export function getCandidateStorageBuckets(bucket) {
    const normalizedBucket = String(bucket || '').trim()
    if (!normalizedBucket) return []
    return [normalizedBucket, ...(STORAGE_BUCKET_ALIASES[normalizedBucket] || [])]
}

export function isUserMediaBucket(bucket) {
    return USER_MEDIA_BUCKETS.includes(String(bucket || '').trim())
}

export function isSupportedAppStorageBucket(bucket) {
    return ALL_APP_STORAGE_BUCKETS.includes(String(bucket || '').trim())
}

export function buildAppStorageObjectUrl(bucket, objectPath) {
    const params = new URLSearchParams({
        bucket: String(bucket || '').trim(),
        path: normalizeStorageObjectPath(objectPath)
    })

    return `/api/storage/object?${params.toString()}`
}

export function getStorageObjectPath(reference, bucket) {
    if (!reference || typeof reference !== 'string') return null

    const trimmedReference = reference.trim()
    if (!trimmedReference) return null

    if (!trimmedReference.startsWith('/') && !/^[a-z]+:\/\//i.test(trimmedReference)) {
        return normalizeStorageObjectPath(trimmedReference)
    }

    try {
        const parsedUrl = new URL(trimmedReference, 'https://brillanteseguro.local')

        if (parsedUrl.pathname === '/api/storage/object') {
            const routeBucket = parsedUrl.searchParams.get('bucket') || ''
            const routePath = parsedUrl.searchParams.get('path') || ''

            if (!bucket || getCandidateStorageBuckets(bucket).includes(routeBucket)) {
                return normalizeStorageObjectPath(routePath)
            }
        }

        const buckets = bucket ? getCandidateStorageBuckets(bucket) : ALL_APP_STORAGE_BUCKETS
        const candidates = buckets.flatMap((candidateBucket) => [
            `/storage/v1/object/public/${candidateBucket}/`,
            `/storage/v1/object/sign/${candidateBucket}/`,
            `/storage/v1/object/authenticated/${candidateBucket}/`,
            `/storage/v1/object/${candidateBucket}/`
        ])
        const fullPath = `${parsedUrl.pathname}${parsedUrl.search}`

        for (const candidate of candidates) {
            const index = fullPath.indexOf(candidate)
            if (index >= 0) {
                return normalizeStorageObjectPath(
                    decodeURIComponent(fullPath.slice(index + candidate.length).split('?')[0])
                )
            }
        }
    } catch {
        return normalizeStorageObjectPath(trimmedReference)
    }

    return null
}

export function chunkArray(items, size) {
    const chunks = []

    for (let index = 0; index < items.length; index += size) {
        chunks.push(items.slice(index, index + size))
    }

    return chunks
}

export function validateGeneralImageUpload(file) {
    if (!file || typeof file !== 'object') {
        throw new Error('Selecciona una imagen válida antes de continuar.')
    }

    if (!GENERAL_IMAGE_UPLOAD_ALLOWED_TYPES.has(file.type)) {
        throw new Error('Formato no permitido. Usa JPG, PNG o WebP.')
    }

    if (typeof file.size === 'number' && file.size > GENERAL_IMAGE_UPLOAD_MAX_BYTES) {
        throw new Error('La imagen no puede superar 10MB.')
    }

    return file
}
