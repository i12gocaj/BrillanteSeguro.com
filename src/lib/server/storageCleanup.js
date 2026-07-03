import { USER_MEDIA_BUCKETS } from '@/lib/storage'
import { listAppStorageObjectsWithPrefix, removeAppStorageObjects } from '@/lib/server/appStorage'

export async function deleteUserStorageObjectsWithServerClient(client, userId) {
    if (!client || !userId) return

    for (const bucket of USER_MEDIA_BUCKETS) {
        const bucketPaths = await listAppStorageObjectsWithPrefix(client, bucket, userId, { allowMissingBucket: true })
        await removeAppStorageObjects(client, bucket, bucketPaths, { allowMissingBucket: true })
    }
}
