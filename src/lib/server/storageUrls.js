import { buildAppStorageObjectUrl, getStorageObjectPath } from '@/lib/storage'

export async function resolveRecordImageUrlsWithServerClient(client, records, bucket, field = 'url_foto') {
    const safeRecords = Array.isArray(records) ? records : []
    void client

    return safeRecords.map((record) => {
        const storagePath = getStorageObjectPath(record?.[field], bucket)
        if (!storagePath) return record

        return {
            ...record,
            [`${field}_storage_path`]: storagePath,
            [`${field}_missing`]: false,
            [field]: buildAppStorageObjectUrl(bucket, storagePath)
        }
    })
}
