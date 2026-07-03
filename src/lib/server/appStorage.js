import { getCloudflareContext } from '@opennextjs/cloudflare'
import {
    chunkArray,
    getCandidateStorageBuckets,
    isSupportedAppStorageBucket,
    normalizeStorageObjectPath
} from '@/lib/storage'

const R2_BINDING_NAME = 'APP_STORAGE_R2'
const STORAGE_DELETE_BATCH_SIZE = 100

function buildR2ObjectKey(bucket, objectPath) {
    return `${String(bucket || '').trim()}/${normalizeStorageObjectPath(objectPath)}`
}

async function getAppR2Bucket() {
    try {
        const cloudflareContext = await getCloudflareContext({ async: true })
        return cloudflareContext?.env?.[R2_BINDING_NAME] || null
    } catch {
        return null
    }
}

export async function hasAppStorageObjectInR2(bucket, objectPath) {
    const normalizedBucket = String(bucket || '').trim()
    const normalizedPath = normalizeStorageObjectPath(objectPath)
    const candidateBuckets = getCandidateStorageBuckets(normalizedBucket)
    const r2Bucket = await getAppR2Bucket()

    if (!r2Bucket) {
        return false
    }

    for (const candidateBucket of candidateBuckets) {
        const object = await r2Bucket.head(buildR2ObjectKey(candidateBucket, normalizedPath))
        if (object) {
            return true
        }
    }

    return false
}

function isMissingStorageBucketError(error) {
    const message = String(error?.message || '').toLowerCase()
    return message.includes('bucket not found') || message.includes('resource was not found')
}

function isMissingStorageObjectError(error) {
    const message = String(error?.message || '').toLowerCase()
    return (
        error?.statusCode === 404
        || error?.statusCode === '404'
        || message.includes('not found')
        || message.includes('resource was not found')
        || message.includes('object not found')
        || message.includes('does not exist')
    )
}

async function toUint8Array(data) {
    if (data instanceof Uint8Array) {
        return data
    }

    if (data instanceof ArrayBuffer) {
        return new Uint8Array(data)
    }

    if (data && typeof data.arrayBuffer === 'function') {
        return new Uint8Array(await data.arrayBuffer())
    }

    throw new Error('Formato de datos no compatible para storage')
}

function splitStoragePath(objectPath) {
    const normalizedPath = normalizeStorageObjectPath(objectPath)
    const segments = normalizedPath.split('/')

    if (segments.length <= 1) {
        return {
            folder: '',
            filename: normalizedPath
        }
    }

    return {
        folder: segments.slice(0, -1).join('/'),
        filename: segments.at(-1)
    }
}

export async function uploadAppStorageObject(client, bucket, objectPath, data, contentType, { upsert = true } = {}) {
    const normalizedBucket = String(bucket || '').trim()
    const normalizedPath = normalizeStorageObjectPath(objectPath)

    if (!isSupportedAppStorageBucket(normalizedBucket)) {
        throw new Error('Bucket de storage no permitido')
    }

    const buffer = await toUint8Array(data)
    const r2Bucket = await getAppR2Bucket()

    if (r2Bucket) {
        await r2Bucket.put(buildR2ObjectKey(normalizedBucket, normalizedPath), buffer, {
            httpMetadata: contentType ? { contentType } : undefined
        })
        return normalizedPath
    }

    const { data: uploaded, error } = await client.storage
        .from(normalizedBucket)
        .upload(normalizedPath, buffer, {
            contentType,
            upsert
        })

    if (error) throw error
    return uploaded?.path || normalizedPath
}

export async function readAppStorageObject(client, bucket, objectPath) {
    const normalizedBucket = String(bucket || '').trim()
    const normalizedPath = normalizeStorageObjectPath(objectPath)
    const candidateBuckets = getCandidateStorageBuckets(normalizedBucket)
    const r2Bucket = await getAppR2Bucket()

    if (r2Bucket) {
        for (const candidateBucket of candidateBuckets) {
            const object = await r2Bucket.get(buildR2ObjectKey(candidateBucket, normalizedPath))
            if (object) {
                return {
                    bytes: new Uint8Array(await object.arrayBuffer()),
                    contentType: object.httpMetadata?.contentType || 'application/octet-stream'
                }
            }
        }
    }

    let lastError = null
    for (const candidateBucket of candidateBuckets) {
        const { data, error } = await client.storage
            .from(candidateBucket)
            .download(normalizedPath)

        if (error) {
            lastError = error
            continue
        }

        const bytes = new Uint8Array(await data.arrayBuffer())
        const contentType = data.type || 'application/octet-stream'

        if (r2Bucket) {
            await r2Bucket.put(buildR2ObjectKey(normalizedBucket, normalizedPath), bytes, {
                httpMetadata: { contentType }
            })
        }

        return {
            bytes,
            contentType
        }
    }

    if (!lastError || isMissingStorageObjectError(lastError)) {
        throw new Error('Object not found')
    }

    throw lastError
}

export async function removeAppStorageObjects(client, bucket, paths, { allowMissingBucket = false } = {}) {
    const normalizedBucket = String(bucket || '').trim()
    const normalizedPaths = [...new Set((paths || []).map(normalizeStorageObjectPath).filter(Boolean))]

    if (normalizedPaths.length === 0) {
        return
    }

    const candidateBuckets = getCandidateStorageBuckets(normalizedBucket)
    const r2Bucket = await getAppR2Bucket()

    if (r2Bucket) {
        await Promise.all(
            candidateBuckets.flatMap((candidateBucket) => normalizedPaths.map((path) => (
                r2Bucket.delete(buildR2ObjectKey(candidateBucket, path))
            )))
        )
    }

    for (const candidateBucket of candidateBuckets) {
        const missingBucketAllowed = allowMissingBucket || candidateBucket !== normalizedBucket

        for (const pathBatch of chunkArray(normalizedPaths, STORAGE_DELETE_BATCH_SIZE)) {
            const { error } = await client.storage
                .from(candidateBucket)
                .remove(pathBatch)

            if (error) {
                if (missingBucketAllowed && isMissingStorageBucketError(error)) {
                    break
                }

                throw error
            }
        }
    }
}

export async function removeAppStorageObject(client, bucket, objectPath, options) {
    await removeAppStorageObjects(client, bucket, [objectPath], options)
}

export async function listAppStorageObjectsWithPrefix(client, bucket, prefix, { allowMissingBucket = false } = {}) {
    const normalizedBucket = String(bucket || '').trim()
    const normalizedPrefix = normalizeStorageObjectPath(prefix)
    const candidateBuckets = getCandidateStorageBuckets(normalizedBucket)
    const objectPaths = new Set()
    const r2Bucket = await getAppR2Bucket()

    if (r2Bucket) {
        for (const candidateBucket of candidateBuckets) {
            let cursor = undefined

            do {
                const result = await r2Bucket.list({
                    prefix: `${candidateBucket}/${normalizedPrefix}/`,
                    cursor
                })

                for (const object of result.objects || []) {
                    const objectKey = String(object?.key || '')
                    if (!objectKey.startsWith(`${candidateBucket}/`)) continue
                    objectPaths.add(objectKey.slice(candidateBucket.length + 1))
                }

                cursor = result.truncated ? result.cursor : undefined
            } while (cursor)
        }
    }

    for (const candidateBucket of candidateBuckets) {
        const missingBucketAllowed = allowMissingBucket || candidateBucket !== normalizedBucket
        const { data, error } = await client.storage
            .from(candidateBucket)
            .list(normalizedPrefix, {
                limit: 1000,
                sortBy: { column: 'name', order: 'asc' }
            })

        if (error) {
            if (missingBucketAllowed && isMissingStorageBucketError(error)) {
                continue
            }

            throw error
        }

        for (const item of data || []) {
            if (!item?.name || item.name === '.emptyFolderPlaceholder') continue
            objectPaths.add(`${normalizedPrefix}/${item.name}`)
        }
    }

    return [...objectPaths]
}
