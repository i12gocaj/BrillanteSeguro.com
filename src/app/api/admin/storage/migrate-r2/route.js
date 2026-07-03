import { NextResponse } from 'next/server'
import {
    createServerSupabaseClient,
    getSessionTokenFromRequest,
    getUserRoleForServerSession,
    getVerifiedServerSession
} from '@/lib/server/supabaseServer'
import { uploadAppStorageObject } from '@/lib/server/appStorage'
import { ALL_APP_STORAGE_BUCKETS } from '@/lib/storage'
import { createServiceRoleSupabaseClient } from '@/lib/server/supabaseAdmin'

const PAGE_SIZE = 500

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

async function listStorageObjects(adminSupabase) {
    const objects = []

    for (const bucket of ALL_APP_STORAGE_BUCKETS) {
        try {
            const bucketObjects = await listBucketObjectsRecursively(adminSupabase, bucket, '')
            objects.push(...bucketObjects.map((name) => ({ bucket_id: bucket, name })))
        } catch (error) {
            if (isMissingBucketError(error)) {
                continue
            }

            throw error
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
        const objects = await listStorageObjects(adminSupabase)
        const summary = new Map()

        for (const object of objects) {
            const { data, error: downloadError } = await adminSupabase.storage
                .from(object.bucket_id)
                .download(object.name)

            if (downloadError) {
                throw downloadError
            }

            await uploadAppStorageObject(
                adminSupabase,
                object.bucket_id,
                object.name,
                new Uint8Array(await data.arrayBuffer()),
                data.type || 'application/octet-stream',
                { upsert: true }
            )

            const currentBucket = summary.get(object.bucket_id) || { files: 0 }
            currentBucket.files += 1
            summary.set(object.bucket_id, currentBucket)
        }

        return NextResponse.json({
            ok: true,
            total: objects.length,
            buckets: [...summary.entries()].map(([bucket, bucketSummary]) => ({
                bucket,
                files: bucketSummary.files
            }))
        }, {
            headers: {
                'Cache-Control': 'no-store'
            }
        })
    } catch (migrationError) {
        console.error('R2 migration failed:', migrationError)
        return NextResponse.json(
            { error: migrationError?.message || 'No se pudo migrar el storage a R2' },
            { status: 500 }
        )
    }
}
