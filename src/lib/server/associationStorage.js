import { ASSOCIATION_STORAGE_BUCKETS } from '@/lib/storage'
import {
    readAppStorageObject,
    removeAppStorageObject,
    uploadAppStorageObject
} from '@/lib/server/appStorage'

export { ASSOCIATION_STORAGE_BUCKETS }

function normalizePathPart(value) {
    return String(value || '')
        .trim()
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
}

export function buildAssociationStoragePath(userId, requestId, filename) {
    const safeUserId = normalizePathPart(userId)
    const safeRequestId = normalizePathPart(requestId)
    const safeFilename = normalizePathPart(filename)
    return `${safeUserId}/${safeRequestId}/${safeFilename}`
}

export async function uploadStorageObject(client, bucket, objectPath, data, contentType) {
    return uploadAppStorageObject(client, bucket, objectPath, data, contentType, { upsert: true })
}

export async function downloadStorageObject(client, bucket, objectPath) {
    const { bytes } = await readAppStorageObject(client, bucket, objectPath)
    return bytes
}

export async function removeStorageObject(client, bucket, objectPath) {
    await removeAppStorageObject(client, bucket, objectPath)
}
