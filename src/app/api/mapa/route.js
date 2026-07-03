import { NextResponse } from 'next/server'
import { MAP_BOUNDS, sanitizePublicZoneText } from '@/lib/utils'
import {
    createServerSupabaseClient,
    getSessionTokenFromRequest,
    getVerifiedServerSession
} from '@/lib/server/supabaseServer'
import { resolveRecordImageUrlsWithServerClient } from '@/lib/server/storageUrls'

function toFiniteNumber(value) {
    const parsed = typeof value === 'number' ? value : Number.parseFloat(value)
    return Number.isFinite(parsed) ? parsed : null
}

function getBoundsFromRequest(searchParams) {
    const north = toFiniteNumber(searchParams.get('north'))
    const south = toFiniteNumber(searchParams.get('south'))
    const east = toFiniteNumber(searchParams.get('east'))
    const west = toFiniteNumber(searchParams.get('west'))

    if ([north, south, east, west].some((value) => value === null)) {
        return {
            north: MAP_BOUNDS.northEast[0],
            south: MAP_BOUNDS.southWest[0],
            east: MAP_BOUNDS.northEast[1],
            west: MAP_BOUNDS.southWest[1]
        }
    }

    return {
        north: Math.max(north, south),
        south: Math.min(north, south),
        east: Math.max(east, west),
        west: Math.min(east, west)
    }
}

function getStableOffset(seed, axis) {
    const key = `${seed}:${axis}`
    let hash = 0

    for (let index = 0; index < key.length; index += 1) {
        hash = ((hash << 5) - hash) + key.charCodeAt(index)
        hash |= 0
    }

    return (((hash >>> 0) % 1000) / 1000 - 0.5) * 0.0003
}

function addOffset(coord, seed, axis) {
    return Number.isFinite(coord) ? coord + getStableOffset(seed, axis) : coord
}

async function resolveMapRowImages(supabase, rows) {
    const kindBuckets = {
        incidente: 'seguridad-fotos',
        timo: 'timos-fotos',
        publica: 'via-fotos',
        mascota: 'mascotas-fotos'
    }

    const groupedRows = new Map()
    for (const row of rows || []) {
        const currentRows = groupedRows.get(row.item_kind) || []
        currentRows.push(row)
        groupedRows.set(row.item_kind, currentRows)
    }

    const resolvedRows = new Map()

    await Promise.all(
        Object.entries(kindBuckets).map(async ([itemKind, bucket]) => {
            const kindRows = groupedRows.get(itemKind) || []
            const signedRows = await resolveRecordImageUrlsWithServerClient(supabase, kindRows, bucket)

            for (const row of signedRows) {
                resolvedRows.set(`${row.item_kind}:${row.id}`, row)
            }
        })
    )

    return (rows || []).map((row) => resolvedRows.get(`${row.item_kind}:${row.id}`) || row)
}

function normalizeMapRows(rows) {
    return (rows || []).map((item) => {
        const lat = Number.parseFloat(item.latitud_mostrada)
        const lng = Number.parseFloat(item.longitud_mostrada)

        if (item.item_kind === 'publica') {
            return {
                ...item,
                tipo: 'publica',
                tipo_incidente: item.subtype || 'publica',
                fecha_incidente_aproximada: item.fecha_evento || item.fecha_creacion,
                descripcion_corta: item.descripcion,
                latitud_mostrada: lat,
                longitud_mostrada: lng
            }
        }

        if (item.item_kind === 'timo') {
            return {
                ...item,
                tipo: 'timo',
                tipo_incidente: 'timo',
                descripcion_corta: item.titulo,
                fecha_incidente_aproximada: item.fecha_evento,
                franja_horaria: null,
                zona_texto: sanitizePublicZoneText(item.zona_texto) || null,
                latitud_mostrada: addOffset(lat, item.id, 'lat'),
                longitud_mostrada: addOffset(lng, item.id, 'lng')
            }
        }

        if (item.item_kind === 'mascota') {
            return {
                ...item,
                tipo: 'mascota',
                tipo_incidente: 'mascota',
                nombre_animal: item.titulo,
                descripcion_corta: item.titulo,
                fecha_incidente_aproximada: item.fecha_evento,
                franja_horaria: null,
                latitud_mostrada: lat,
                longitud_mostrada: lng
            }
        }

        return {
            ...item,
            tipo: 'incidente',
            tipo_incidente: item.subtype,
            descripcion_corta: item.descripcion,
            fecha_incidente_aproximada: item.fecha_evento,
            zona_texto: sanitizePublicZoneText(item.zona_texto) || null,
            latitud_mostrada: addOffset(lat, item.id, 'lat'),
            longitud_mostrada: addOffset(lng, item.id, 'lng')
        }
    })
}

export async function GET(request) {
    try {
        createServerSupabaseClient()
    } catch (error) {
        return NextResponse.json({ error: 'Supabase no configurado' }, { status: 500 })
    }

    const accessToken = getSessionTokenFromRequest(request)
    const { user, supabase, error } = await getVerifiedServerSession(accessToken)

    if (error || !user || !supabase) {
        return NextResponse.json({ error: 'Sesión no válida' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const bounds = getBoundsFromRequest(searchParams)
    const categoria = searchParams.get('categoria') || ''
    const tipo = searchParams.get('tipo') || ''
    const franja = searchParams.get('franja') || ''
    const fechaInicio = searchParams.get('fechaInicio') || null
    const fechaFin = searchParams.get('fechaFin') || null

    const { data, error: queryError } = await supabase.rpc('get_map_points', {
        current_user_id: user.id,
        category_filter: categoria || null,
        type_filter: tipo || null,
        franja_filter: franja || null,
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin,
        north_bound: bounds.north,
        south_bound: bounds.south,
        east_bound: bounds.east,
        west_bound: bounds.west
    })

    if (queryError) {
        throw queryError
    }

    const signedRows = await resolveMapRowImages(supabase, data || [])

    const response = NextResponse.json({
        incidentes: normalizeMapRows(signedRows)
    })
    response.headers.set('Cache-Control', 'private, no-store')
    return response
}
