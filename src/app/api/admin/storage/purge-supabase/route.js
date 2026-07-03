import { NextResponse } from 'next/server'
import {
    createServerSupabaseClient,
    getSessionTokenFromRequest,
    getUserRoleForServerSession,
    getVerifiedServerSession
} from '@/lib/server/supabaseServer'
import { ALL_APP_STORAGE_BUCKETS, chunkArray } from '@/lib/storage'
import { hasAppStorageObjectInR2 } from '@/lib/server/appStorage'
import { createServiceRoleSupabaseClient } from '@/lib/server/supabaseAdmin'

const PAGE_SIZE = 500
const REMOVE_BATCH_SIZE = 100

function isMissingBucketError(error) {
    const message = String(error?.message || '').toLowerCase()
    return message.includes('bucket not found') || message.includes('resource was not found')
}

function isProbablyFile(item) {
    return Boolean(
        item?.metadata?.size != null
        || item?.metadata?.mimetype
        || item?.metadata?.lastModified
        || item?.id
    )
}

async function listFolderEntries(adminSupabase, bucket, folder) {
    const entries = []
    let offset = 0

    while (true) {
        const { data, error } = await adminSupabase.storage
            .from(bucket)
            .list(folder, {
                limit: PAGE_SIZE,
                offset,
                sortBy: { column: 'name', order: 'asc' }
            })

        if (error) {
            throw error
        }

        const batch = data || []
        entries.push(...batch)

        if (batch.length < PAGE_SIZE) {
            break
        }

        offset += PAGE_SIZE
    }

    return entries
}

async function listBucketObjectsRecursively(adminSupabase, bucket, folder = '') {
    const entries = await listFolderEntries(adminSupabase, bucket, folder)
    const objects = []

    for (const entry of entries) {
        if (!entry?.name || entry.name === '.emptyFolderPlaceholder') {
            continue
        }

        const entryPath = folder ? `${folder}/${entry.name}` : entry.name

        if (isProbablyFile(entry)) {
            objects.push(entryPath)
            continue
        }

        const nestedObjects = await listBucketObjectsRecursively(adminSupabase, bucket, entryPath)
        if (nestedObjects.length > 0) {
            objects.push(...nestedObjects)
        } else {
            objects.push(entryPath)
        }
    }

    return objects
}

export async function POST(request) {
    try {
        createServerSupabaseClient()
    } catch {
        return NextResponse.json({ error: 'Supabase no configurado' }, { status: 500 })
    }

    const accessToken = getSessionTokenFromRequest(request)
    const { supabase, user, error } = await getVerifiedServerSession(accessToken)

    if (error || !user || !supabase) {
        return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })
    }

    const currentRole = await getUserRoleForServerSession(user.id, supabase)
    if (currentRole !== 'administrador_barrio') {
        return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
    }

    try {
        const adminSupabase = createServiceRoleSupabaseClient()
        const deletedSummary = []
        const skipped = []

        for (const bucket of ALL_APP_STORAGE_BUCKETS) {
            let bucketObjects = []

            try {
                bucketObjects = await listBucketObjectsRecursively(adminSupabase, bucket, '')
            } catch (bucketError) {
                if (isMissingBucketError(bucketError)) {
                    continue
                }

                throw bucketError
            }

            const verifiedObjects = []

            for (const objectPath of bucketObjects) {
                if (await hasAppStorageObjectInR2(bucket, objectPath)) {
                    verifiedObjects.push(objectPath)
                } else {
                    skipped.push({ bucket, path: objectPath })
                }
            }

            for (const batch of chunkArray(verifiedObjects, REMOVE_BATCH_SIZE)) {
                const { error: removeError } = await adminSupabase.storage
                    .from(bucket)
                    .remove(batch)

                if (removeError) {
                    throw removeError
                }
            }

            if (verifiedObjects.length > 0) {
                deletedSummary.push({ bucket, files: verifiedObjects.length })
            }
        }

        return NextResponse.json({
            ok: true,
            deleted: deletedSummary,
            skipped
        }, {
            headers: {
                'Cache-Control': 'no-store'
            }
        })
    } catch (purgeError) {
        console.error('Supabase storage purge failed:', purgeError)
        return NextResponse.json(
            { error: purgeError?.message || 'No se pudo purgar el storage legado de Supabase' },
            { status: 500 }
        )
    }
}
