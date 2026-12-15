import { NextResponse } from 'next/server'
import { createServerSupabaseClient, getSessionTokenFromRequest, getVerifiedServerSession } from '@/lib/server/supabaseServer'
import { removeAppStorageObjects } from '@/lib/server/appStorage'
import { getProfessionalStorageOwner } from '@/lib/server/professionalStorage'
import { getStorageObjectPath, isUserMediaBucket } from '@/lib/storage'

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

    const payload = await request.json().catch(() => null)
    const bucket = String(payload?.bucket || '').trim()
    const references = Array.isArray(payload?.paths) ? payload.paths : []
    const professionalContactId = String(payload?.professionalContactId || '').trim()

    if (!isUserMediaBucket(bucket)) {
        return NextResponse.json({ error: 'Bucket no permitido' }, { status: 400 })
    }

    try {
        const ownerId = bucket === 'profesionales-fotos' && professionalContactId
            ? await getProfessionalStorageOwner(supabase, user.id, professionalContactId)
            : user.id

        if (!ownerId) {
            return NextResponse.json({ error: 'No puedes gestionar la portada de esta ficha' }, { status: 403 })
        }

        const storagePaths = [...new Set(
            references
                .map((reference) => getStorageObjectPath(reference, bucket))
                .filter((path) => typeof path === 'string' && path.startsWith(`${ownerId}/`))
        )]
        if (storagePaths.length) {
            await removeAppStorageObjects(supabase, bucket, storagePaths, { allowMissingBucket: true })
        }

        return NextResponse.json({ ok: true }, {
            headers: {
                'Cache-Control': 'no-store'
            }
        })
    } catch (deleteError) {
        console.error('Storage delete failed:', deleteError)
        return NextResponse.json(
            { error: deleteError?.message || 'No se pudo eliminar la imagen' },
            { status: 500 }
        )
    }
}
