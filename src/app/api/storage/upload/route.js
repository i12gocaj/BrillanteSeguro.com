import { NextResponse } from 'next/server'
import { createServerSupabaseClient, getSessionTokenFromRequest, getVerifiedServerSession } from '@/lib/server/supabaseServer'
import { uploadAppStorageObject } from '@/lib/server/appStorage'
import { getProfessionalStorageOwner } from '@/lib/server/professionalStorage'
import { isUserMediaBucket, normalizeStorageObjectPath, validateGeneralImageUpload } from '@/lib/storage'

function buildStorageObjectPath(userId, filename) {
    const safeUserId = String(userId || '').trim().replace(/[^a-zA-Z0-9._-]+/g, '-')
    const safeFilename = String(filename || 'upload.webp')
        .trim()
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')

    const timestamp = Date.now()
    const randomId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2)

    return `${safeUserId}/${timestamp}-${randomId}-${safeFilename || 'upload.webp'}`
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

    const formData = await request.formData().catch(() => null)
    const bucket = String(formData?.get('bucket') || '').trim()
    const professionalContactId = String(formData?.get('professionalContactId') || '').trim()
    const file = formData?.get('file')

    if (!isUserMediaBucket(bucket)) {
        return NextResponse.json({ error: 'Bucket no permitido' }, { status: 400 })
    }

    if (!(file instanceof File)) {
        return NextResponse.json({ error: 'Selecciona un archivo válido' }, { status: 400 })
    }

    try {
        validateGeneralImageUpload(file)

        const ownerId = bucket === 'profesionales-fotos' && professionalContactId
            ? await getProfessionalStorageOwner(supabase, user.id, professionalContactId)
            : user.id

        if (!ownerId) {
            return NextResponse.json({ error: 'No puedes cambiar la portada de esta ficha' }, { status: 403 })
        }

        const filename = normalizeStorageObjectPath(file.name || 'upload.webp').split('/').at(-1) || 'upload.webp'
        const objectPath = buildStorageObjectPath(ownerId, filename)
        const bytes = new Uint8Array(await file.arrayBuffer())
        const storedPath = await uploadAppStorageObject(
            supabase,
            bucket,
            objectPath,
            bytes,
            file.type || 'application/octet-stream',
            { upsert: false }
        )

        return NextResponse.json({
            ok: true,
            path: storedPath
        }, {
            headers: {
                'Cache-Control': 'no-store'
            }
        })
    } catch (uploadError) {
        console.error('Storage upload failed:', uploadError)
        return NextResponse.json(
            { error: uploadError?.message || 'No se pudo subir la imagen' },
            { status: 400 }
        )
    }
}
