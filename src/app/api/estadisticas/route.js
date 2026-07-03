import { NextResponse } from 'next/server'
import {
    CATEGORIA_PROFESIONAL_LABELS,
    CATEGORIA_MERCADO_LABELS,
    ESTADO_INCIDENCIA_LABELS,
    FRANJA_HORARIA_LABELS,
    TIPO_INCIDENTE_COLORS,
    TIPO_INCIDENTE_LABELS,
    TIPO_INCIDENCIA_LABELS,
    TIPO_OPERACION_LABELS,
    TIPO_TIMO_LABELS
} from '@/lib/utils'
import {
    createServerSupabaseClient,
    getSessionTokenFromRequest,
    getVerifiedServerSession
} from '@/lib/server/supabaseServer'

const PUBLICA_COLORS = {
    farola_fundida: '#facc15',
    acera_peligrosa: '#fb923c',
    cristal_roto: '#38bdf8',
    mobiliario_urbano_roto: '#a78bfa',
    otra: '#6b7280'
}

const TIMO_COLORS = {
    falso_tecnico: '#ef4444',
    llamada_telefonica: '#f97316',
    phishing_papel: '#8b5cf6',
    vendedor_puerta: '#ec4899',
    otro: '#94a3b8'
}

const MERCADO_COLORS = {
    hogar: '#38bdf8',
    herramientas: '#f59e0b',
    deporte: '#22c55e',
    seguridad: '#ef4444',
    otros: '#94a3b8'
}

const PROFESIONALES_COLORS = {
    seguridad: '#ef4444',
    reformas: '#f97316',
    jardineria: '#22c55e',
    limpieza: '#38bdf8',
    cuidados: '#a855f7',
    tecnologia: '#6366f1',
    asesoria: '#f59e0b',
    otros: '#94a3b8'
}

function ensureStatsArray(value) {
    return Array.isArray(value) ? value : []
}

function applyDateRange(query, field, fechaInicio, fechaFin) {
    let nextQuery = query

    if (fechaInicio) {
        nextQuery = nextQuery.gte(field, `${fechaInicio}T00:00:00`)
    }

    if (fechaFin) {
        nextQuery = nextQuery.lte(field, `${fechaFin}T23:59:59.999`)
    }

    return nextQuery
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
    const fechaInicio = searchParams.get('fechaInicio') || null
    const fechaFin = searchParams.get('fechaFin') || null

    const { data: snapshot, error: snapshotError } = await supabase.rpc('get_statistics_snapshot', {
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin
    })

    if (snapshotError) {
        throw snapshotError
    }

    let professionalContactsQuery = supabase
        .from('contactos_profesionales')
        .select('categoria')
        .eq('activo', true)

    professionalContactsQuery = applyDateRange(
        professionalContactsQuery,
        'fecha_creacion',
        fechaInicio,
        fechaFin
    )

    const { data: professionalContacts, error: professionalContactsError } = await professionalContactsQuery

    if (professionalContactsError) {
        throw professionalContactsError
    }

    const activeProfessionalContacts = professionalContacts || []
    const professionalContactsByCategory = Object.entries(
        activeProfessionalContacts.reduce((accumulator, item) => {
            const categoryKey = item?.categoria || 'otros'
            accumulator[categoryKey] = (accumulator[categoryKey] || 0) + 1
            return accumulator
        }, {})
    ).map(([key, value]) => ({
        key,
        value
    }))

    const baseMetrics = snapshot?.metrics || {
        total: 0,
        totalSeguridad: 0,
        totalPublicas: 0,
        totalTimos: 0,
        totalMascotas: 0,
        totalMercado: 0,
        totalProfesionales: 0,
        solucionadas: 0,
        sinResolver: 0,
        tasaSolucion: 0,
        mascotasActivas: 0,
        mercadoActivos: 0,
        profesionalesActivos: 0
    }
    const metrics = {
        ...baseMetrics,
        totalProfesionales: activeProfessionalContacts.length,
        profesionalesActivos: activeProfessionalContacts.length,
        total: (baseMetrics.total || 0) + activeProfessionalContacts.length
    }

    const incidentesPorTipo = ensureStatsArray(snapshot?.incidentesPorTipo)
    const incidentesPorFranja = ensureStatsArray(snapshot?.incidentesPorFranja)
    const publicasPorTipo = ensureStatsArray(snapshot?.publicasPorTipo)
    const publicasPorEstado = ensureStatsArray(snapshot?.publicasPorEstado)
    const timosPorTipo = ensureStatsArray(snapshot?.timosPorTipo)
    const mercadoPorCategoria = ensureStatsArray(snapshot?.mercadoPorCategoria)
    const mercadoPorOperacion = ensureStatsArray(snapshot?.mercadoPorOperacion)
    const totalMascotas = snapshot?.mascotasActivas || 0

    const response = NextResponse.json({
        metrics,
        statsSeguridad: incidentesPorTipo
            .filter((item) => item.value > 0)
            .map((item) => ({
                name: TIPO_INCIDENTE_LABELS[item.key] || item.key,
                value: item.value,
                color: TIPO_INCIDENTE_COLORS[item.key] || '#6366f1'
            })),
        statsPublicas: publicasPorTipo
            .filter((item) => item.value > 0)
            .map((item) => ({
                name: TIPO_INCIDENCIA_LABELS[item.key] || item.key,
                value: item.value,
                color: PUBLICA_COLORS[item.key] || '#6b7280'
            })),
        statsTimos: timosPorTipo
            .filter((item) => item.value > 0)
            .map((item) => ({
                name: TIPO_TIMO_LABELS[item.key] || item.key,
                value: item.value,
                color: TIMO_COLORS[item.key] || '#ec4899'
            })),
        statsFranja: incidentesPorFranja
            .filter((item) => item.value > 0)
            .map((item) => ({
                name: FRANJA_HORARIA_LABELS[item.key] || item.key,
                value: item.value
            })),
        statsMascotas: totalMascotas > 0 ? [{ name: 'Alertas activas', value: totalMascotas, color: '#a855f7' }] : [],
        statsMercadoCategorias: mercadoPorCategoria
            .filter((item) => item.value > 0)
            .map((item) => ({
                name: CATEGORIA_MERCADO_LABELS[item.key] || item.key,
                value: item.value,
                color: MERCADO_COLORS[item.key] || '#94a3b8'
            })),
        statsMercadoOperaciones: mercadoPorOperacion
            .filter((item) => item.value > 0)
            .map((item) => ({
                name: TIPO_OPERACION_LABELS[item.key] || item.key,
                value: item.value
            })),
        statsProfesionalesCategorias: professionalContactsByCategory
            .filter((item) => item.value > 0)
            .map((item) => ({
                name: CATEGORIA_PROFESIONAL_LABELS[item.key] || item.key,
                value: item.value,
                color: PROFESIONALES_COLORS[item.key] || '#94a3b8'
            })),
        publicasPorEstado: publicasPorEstado
            .filter((item) => item.value > 0)
            .map((item) => ({
                name: ESTADO_INCIDENCIA_LABELS[item.key] || item.key,
                value: item.value
            }))
    })

    response.headers.set('Cache-Control', 'private, no-store')
    return response
}
