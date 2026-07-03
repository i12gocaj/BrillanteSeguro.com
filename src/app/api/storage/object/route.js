import { createServerSupabaseClient, getSessionTokenFromRequest, getVerifiedServerSession } from '@/lib/server/supabaseServer'
import { readAppStorageObject } from '@/lib/server/appStorage'
import { isUserMediaBucket, normalizeStorageObjectPath } from '@/lib/storage'

function buildErrorResponse(message, status) {
    return new Response(message, {
        status,
        headers: {
            'Cache-Control': 'no-store',
            'Content-Type': 'text/plain; charset=utf-8'
        }
    })
}

export async function GET(request) {
    try {
        createServerSupabaseClient()
    } catch {
        return buildErrorResponse('Supabase no configurado', 500)
    }

    const accessToken = getSessionTokenFromRequest(request)
    const { supabase, user, error } = await getVerifiedServerSession(accessToken)

    if (error || !user || !supabase) {
        return buildErrorResponse('Sesión no válida', 401)
    }

    const { searchParams } = new URL(request.url)
    const bucket = String(searchParams.get('bucket') || '').trim()
    const objectPath = normalizeStorageObjectPath(searchParams.get('path') || '')

    if (!isUserMediaBucket(bucket) || !objectPath) {
        return buildErrorResponse('Recurso no válido', 400)
    }

    try {
        const { bytes, contentType } = await readAppStorageObject(supabase, bucket, objectPath)

        return new Response(bytes, {
            status: 200,
            headers: {
                'Cache-Control': 'private, max-age=21600, stale-while-revalidate=86400',
                'Content-Type': contentType || 'application/octet-stream',
                'X-Robots-Tag': 'noindex, nofollow'
            }
        })
    } catch (readError) {
        console.warn('Storage object read failed:', readError)
        return buildErrorResponse('Archivo no encontrado', 404)
    }
}
