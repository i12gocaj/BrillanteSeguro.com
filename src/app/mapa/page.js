'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import dynamic from 'next/dynamic'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Header, BottomNav } from '@/components/layout/Header'
import { Spinner, Alert } from '@/components/ui/Common'
import { Select, Switch, DateInput } from '@/components/ui/FormFields'
import TutorialOverlay from '@/components/tutorial/TutorialOverlay'
import { markTutorialSeen } from '@/lib/supabase'
import {
    HOME_TUTORIAL_VERSION,
    TIPO_INCIDENTE_LABELS,
    TIPO_INCIDENCIA_LABELS,
    TIPO_TIMO_LABELS,
    FRANJA_HORARIA_LABELS,
    TIPOS_SEGURIDAD,
    MAP_BOUNDS,
    getCurrentAppPath,
    getLoginRedirectUrl
} from '@/lib/utils'

const DEFAULT_FETCH_BOUNDS = {
    north: MAP_BOUNDS.northEast[0],
    south: MAP_BOUNDS.southWest[0],
    east: MAP_BOUNDS.northEast[1],
    west: MAP_BOUNDS.southWest[1]
}
const DEFAULT_QUICK_DATE_RANGE = 'todo'
const MAP_THEME_STORAGE_KEY = 'bs-mapa-theme'

function toInputDateString(date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

function getRelativeInputDateString(daysBack) {
    const date = new Date()
    date.setDate(date.getDate() - daysBack)
    return toInputDateString(date)
}

function getQuickDateRangeValues(preset) {
    if (preset === 'semana') {
        return {
            start: getRelativeInputDateString(7),
            end: toInputDateString(new Date())
        }
    }

    if (preset === 'mes') {
        return {
            start: getRelativeInputDateString(30),
            end: toInputDateString(new Date())
        }
    }

    return {
        start: '',
        end: ''
    }
}

// Dynamic import of MapView (client-only)
const MapView = dynamic(
    () => import('@/components/map/MapView'),
    {
        ssr: false,
        loading: () => (
            <div className="h-full bg-dark-900 rounded-2xl flex items-center justify-center">
                <Spinner size="lg" />
            </div>
        )
    }
)

export default function MapaPage() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const { user, loading: authLoading } = useAuth()
    const [incidentes, setIncidentes] = useState([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [error, setError] = useState(null)
    const [selectedIncidente, setSelectedIncidente] = useState(null)
    const [mapBounds, setMapBounds] = useState(DEFAULT_FETCH_BOUNDS)
    const hasFetchedRef = useRef(false)

    // Filters
    const [showHeatmap, setShowHeatmap] = useState(false)
    const [filtroCategoria, setFiltroCategoria] = useState('')
    const [filtroTipo, setFiltroTipo] = useState('')
    const [filtroFranja, setFiltroFranja] = useState('')
    const [quickDateRange, setQuickDateRange] = useState(DEFAULT_QUICK_DATE_RANGE)
    const [filtroFechaInicio, setFiltroFechaInicio] = useState(() => getQuickDateRangeValues(DEFAULT_QUICK_DATE_RANGE).start)
    const [filtroFechaFin, setFiltroFechaFin] = useState(() => getQuickDateRangeValues(DEFAULT_QUICK_DATE_RANGE).end)
    const [showFilters, setShowFilters] = useState(false)
    const [slowLoading, setSlowLoading] = useState(false)
    const [showNewMenu, setShowNewMenu] = useState(false)
    const [mapTheme, setMapTheme] = useState('dark')
    const tutorialMode = searchParams.get('tutorial') === 'mapa'

    const franjaAplicaASeguridad = filtroCategoria === 'seguridad'
    const tipoRequiereCategoria = filtroCategoria && filtroCategoria !== 'mascotas'
    const defaultDateRangeValues = getQuickDateRangeValues(DEFAULT_QUICK_DATE_RANGE)
    const hasPartialDateRange = Boolean(filtroFechaInicio) !== Boolean(filtroFechaFin)
    const shouldApplyDateRange = Boolean(filtroFechaInicio && filtroFechaFin) && !hasPartialDateRange

    useEffect(() => {
        if (tutorialMode) {
            setShowFilters(true)
        }
    }, [tutorialMode])

    useEffect(() => {
        if (typeof window === 'undefined') return

        const savedTheme = window.localStorage.getItem(MAP_THEME_STORAGE_KEY)
        if (savedTheme === 'light' || savedTheme === 'dark') {
            setMapTheme(savedTheme)
        }
    }, [])

    useEffect(() => {
        if (typeof window === 'undefined') return

        window.localStorage.setItem(MAP_THEME_STORAGE_KEY, mapTheme)
    }, [mapTheme])


    useEffect(() => {
        let isMounted = true
        let requestTimeout = null
        const abortController = new AbortController()
        setSlowLoading(false)

        if (!authLoading) {
            if (!user) {
                router.replace(getLoginRedirectUrl(getCurrentAppPath()))
                return
            }

            // Load incidents
            async function loadIncidentes() {
                try {
                    if (!isMounted) return

                    if (!hasFetchedRef.current) {
                        setLoading(true)
                    } else {
                        setRefreshing(true)
                    }

                    const params = new URLSearchParams({
                        north: String(mapBounds.north),
                        south: String(mapBounds.south),
                        east: String(mapBounds.east),
                        west: String(mapBounds.west)
                    })

                    if (filtroCategoria) params.set('categoria', filtroCategoria)
                    if (filtroTipo) params.set('tipo', filtroTipo)
                    if (franjaAplicaASeguridad && filtroFranja) params.set('franja', filtroFranja)
                    if (shouldApplyDateRange) {
                        params.set('fechaInicio', filtroFechaInicio)
                        params.set('fechaFin', filtroFechaFin)
                    }

                    // Timeout wrapper
                    const timeoutPromise = new Promise((_, reject) =>
                        setTimeout(() => reject(new Error('Timeout cargando datos')), 15000)
                    )

                    const data = await Promise.race([
                        fetch(`/api/mapa?${params.toString()}`, {
                            credentials: 'same-origin',
                            cache: 'no-store',
                            signal: abortController.signal
                        }).then(async (response) => {
                            if (response.status === 401) {
                                throw new Error('UNAUTHORIZED')
                            }

                            if (!response.ok) {
                                throw new Error('Error cargando mapa')
                            }

                            return response.json()
                        }),
                        timeoutPromise
                    ])

                    if (isMounted) {
                        const nextIncidentes = data?.incidentes || []
                        hasFetchedRef.current = true
                        setError(null)
                        setIncidentes(nextIncidentes)
                        setSelectedIncidente((current) => (
                            current && !nextIncidentes.some((item) => item.id === current.id && item.tipo === current.tipo)
                                ? null
                                : current
                        ))
                    }
                } catch (err) {
                    if (err?.name === 'AbortError') {
                        return
                    }

                    if (err?.message === 'UNAUTHORIZED') {
                        router.replace(getLoginRedirectUrl(getCurrentAppPath()))
                        return
                    }

                    console.error('Error loading incidentes:', err)
                    if (isMounted) {
                        setError('Error al cargar los incidentes. Inténtalo de nuevo.')
                        setIncidentes([]) // Mostrar vacío en lugar de colgarse
                    }
                } finally {
                    if (isMounted) {
                        setLoading(false)
                        setRefreshing(false)
                        setSlowLoading(false)
                    }
                }
            }

            // Show "slow loading" message after 5 seconds
            const slowTimeout = setTimeout(() => {
                if (isMounted) {
                    setSlowLoading(true)
                }
            }, 5000)

            requestTimeout = setTimeout(() => {
                loadIncidentes().finally(() => clearTimeout(slowTimeout))
            }, 250)
        }
        return () => {
            isMounted = false
            clearTimeout(requestTimeout)
            abortController.abort()
        }
    }, [
        user,
        authLoading,
        router,
        mapBounds,
        filtroCategoria,
        filtroTipo,
        filtroFranja,
        franjaAplicaASeguridad,
        filtroFechaInicio,
        filtroFechaFin,
        shouldApplyDateRange
    ])

    const categoriaOptions = [
        { value: '', label: 'Todas las categorías' },
        { value: 'seguridad', label: '🔴 Seguridad' },
        { value: 'via_publica', label: '🟡 Vía pública' },
        { value: 'timos', label: '🟢 Timos' },
        { value: 'mascotas', label: '🟣 Mascotas' }
    ]

    const handleCloseTutorial = async () => {
        try {
            if (user?.id) {
                await markTutorialSeen(user.id, HOME_TUTORIAL_VERSION)
            }
        } catch (tutorialError) {
            console.error('Error finishing map tutorial:', tutorialError)
        } finally {
            router.replace('/')
        }
    }

    // Dependent options
    const tipoOptions = tipoRequiereCategoria
        ? [
            { value: '', label: 'Todos los tipos' },
            ...(() => {
                if (filtroCategoria === 'seguridad') {
                    return Object.entries(TIPO_INCIDENTE_LABELS)
                        .filter(([key]) => TIPOS_SEGURIDAD.includes(key))
                }
                if (filtroCategoria === 'via_publica') {
                    return Object.entries(TIPO_INCIDENCIA_LABELS)
                }
                if (filtroCategoria === 'timos') {
                    return Object.entries(TIPO_TIMO_LABELS)
                }
                return []
            })().map(([value, label]) => ({ value, label }))
        ]
        : []

    // Reset subtype when category changes
    useEffect(() => {
        setFiltroTipo('')
    }, [filtroCategoria])

    useEffect(() => {
        if (filtroCategoria !== 'seguridad' && filtroFranja) {
            setFiltroFranja('')
        }
    }, [filtroCategoria, filtroFranja])

    const franjaOptions = [
        { value: '', label: 'Todas las franjas' },
        ...Object.entries(FRANJA_HORARIA_LABELS).map(([value, label]) => ({ value, label }))
    ]

    const applyQuickDateRange = (preset) => {
        const nextRange = getQuickDateRangeValues(preset)
        setQuickDateRange(preset)
        setFiltroFechaInicio(nextRange.start)
        setFiltroFechaFin(nextRange.end)
    }

    const clearFilters = () => {
        setFiltroCategoria('')
        setFiltroTipo('')
        setFiltroFranja('')
        applyQuickDateRange(DEFAULT_QUICK_DATE_RANGE)
    }

    const isDefaultDateRange = quickDateRange === DEFAULT_QUICK_DATE_RANGE
        && filtroFechaInicio === defaultDateRangeValues.start
        && filtroFechaFin === defaultDateRangeValues.end
    const hasAppliedManualDateRange = shouldApplyDateRange && !isDefaultDateRange
    const hasActiveFilters = Boolean(
        filtroCategoria
        || filtroTipo
        || (franjaAplicaASeguridad && filtroFranja)
        || hasAppliedManualDateRange
    )
    const activeDateRangeLabel = !shouldApplyDateRange
        ? 'todo el histórico'
        : quickDateRange === 'todo'
        ? 'todo el histórico'
        : quickDateRange === 'semana'
            ? 'la última semana'
            : quickDateRange === 'mes'
                ? 'el último mes'
                : 'el periodo elegido'
    const mapThemeOptions = [
        { value: 'dark', label: 'Oscuro', icon: '🌙' },
        { value: 'light', label: 'Claro', icon: '☀️' }
    ]

    if (authLoading || !user) {
        return (
            <div className="min-h-screen bg-dark-950 flex items-center justify-center">
                <Spinner size="xl" />
            </div>
        )
    }

    return (
        <div className="min-h-screen flex flex-col overflow-hidden">
            <Header />

            <main className="flex h-[calc(100dvh-8rem)] flex-1 min-h-0 flex-col overflow-hidden lg:h-[calc(100dvh-4rem)]">
                {/* Controls Bar */}
                <div className="bg-dark-900/80 backdrop-blur-xl border-b border-dark-800 px-4 py-3 flex-shrink-0">
                    <div className="max-w-7xl mx-auto">
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            <h1 className="text-lg font-semibold text-dark-100">
                                Mapa Comunitario
                            </h1>

                            <div className="flex items-center rounded-full border border-white/10 bg-white/[0.03] p-1">
                                {mapThemeOptions.map((option) => {
                                    const active = mapTheme === option.value

                                    return (
                                        <button
                                            key={option.value}
                                            type="button"
                                            onClick={() => setMapTheme(option.value)}
                                            aria-pressed={active}
                                            aria-label={`Usar mapa ${option.label.toLowerCase()}`}
                                            title={option.label}
                                            className={`rounded-full px-2.5 py-1.5 text-sm font-medium transition-colors ${active
                                                ? 'bg-primary-500/15 text-primary-200'
                                                : 'text-dark-300 hover:bg-white/[0.05] hover:text-dark-100'
                                                }`}
                                        >
                                            <span aria-hidden="true">{option.icon}</span>
                                        </button>
                                    )
                                })}
                            </div>

                            <button
                                onClick={() => setShowFilters(!showFilters)}
                                className={`btn-secondary btn-sm ${hasActiveFilters ? 'border-primary-500 text-primary-400' : ''}`}
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                                </svg>
                                Filtros
                                {hasActiveFilters && (
                                    <span className="w-2 h-2 bg-primary-500 rounded-full" />
                                )}
                            </button>

                            <Switch
                                label="Mapa de calor"
                                checked={showHeatmap}
                                onChange={setShowHeatmap}
                                className="hidden sm:flex sm:ml-auto"
                            />

                            <div className="hidden lg:flex items-center gap-2">
                                {[
                                    { value: 'todo', label: 'Ver todo' },
                                    { value: 'semana', label: '7 días' },
                                    { value: 'mes', label: '30 días' }
                                ].map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        onClick={() => applyQuickDateRange(option.value)}
                                        className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${quickDateRange === option.value
                                            ? 'border-primary-500/40 bg-primary-500/15 text-primary-200'
                                            : 'border-white/10 bg-white/[0.03] text-dark-300 hover:border-white/20 hover:text-dark-100'
                                            }`}
                                    >
                                        {option.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                    </div>

                    {/* Filters Panel */}
                    {showFilters && (
                        <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="mt-4 pt-4 border-t border-dark-800"
                        >
                            <div className="max-w-7xl mx-auto">
                                <div className="mb-4 lg:hidden">
                                    <p className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-dark-500">
                                        Rango rápido
                                    </p>
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                        {[
                                            { value: 'todo', label: 'Ver todo' },
                                            { value: 'semana', label: 'Última semana' },
                                            { value: 'mes', label: 'Último mes' }
                                        ].map((option) => (
                                            <button
                                                key={option.value}
                                                type="button"
                                                onClick={() => applyQuickDateRange(option.value)}
                                                className={`min-h-[44px] w-full rounded-2xl border px-3 py-2 text-center text-xs font-medium leading-tight transition-colors ${quickDateRange === option.value
                                                    ? 'border-primary-500/40 bg-primary-500/15 text-primary-200'
                                                    : 'border-white/10 bg-white/[0.03] text-dark-300 hover:border-white/20 hover:text-dark-100'
                                                    }`}
                                            >
                                                {option.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
                                    <Select
                                        value={filtroCategoria}
                                        onChange={(e) => setFiltroCategoria(e.target.value)}
                                        options={categoriaOptions}
                                        placeholder="Categoría"
                                    />
                                    <Select
                                        value={filtroTipo}
                                        onChange={(e) => setFiltroTipo(e.target.value)}
                                        options={tipoOptions}
                                        placeholder={!filtroCategoria ? 'Elige una categoría' : filtroCategoria === 'mascotas' ? 'Sin subtipos' : undefined}
                                        disabled={!tipoRequiereCategoria}
                                    />
                                    <div className="hidden lg:block">
                                        <DateInput
                                            label="Desde"
                                            value={filtroFechaInicio}
                                            onChange={(e) => {
                                                setQuickDateRange('custom')
                                                setFiltroFechaInicio(e.target.value)
                                            }}
                                            max={filtroFechaFin || undefined}
                                            error={hasPartialDateRange && !filtroFechaInicio ? 'Indica la fecha inicial' : null}
                                            className="min-w-0"
                                        />
                                    </div>
                                    <div className="hidden lg:block">
                                        <DateInput
                                            label="Hasta"
                                            value={filtroFechaFin}
                                            onChange={(e) => {
                                                setQuickDateRange('custom')
                                                setFiltroFechaFin(e.target.value)
                                            }}
                                            min={filtroFechaInicio || undefined}
                                            error={hasPartialDateRange && !filtroFechaFin ? 'Indica la fecha final' : null}
                                            className="min-w-0"
                                        />
                                    </div>
                                    {franjaAplicaASeguridad && (
                                        <Select
                                            value={filtroFranja}
                                            onChange={(e) => setFiltroFranja(e.target.value)}
                                            options={franjaOptions}
                                            placeholder="Franja horaria"
                                        />
                                    )}
                                    {hasActiveFilters && (
                                        <button
                                            type="button"
                                            onClick={clearFilters}
                                            className="btn-ghost min-h-[44px] text-sm sm:col-span-2 xl:col-span-1"
                                        >
                                            Restablecer filtros
                                        </button>
                                    )}
                                </div>

                                <div className="mt-4 overflow-x-hidden rounded-2xl border border-white/10 bg-dark-950/35 p-4 lg:hidden">
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <DateInput
                                            label="Desde"
                                            value={filtroFechaInicio}
                                            onChange={(e) => {
                                                setQuickDateRange('custom')
                                                setFiltroFechaInicio(e.target.value)
                                            }}
                                            max={filtroFechaFin || undefined}
                                            error={hasPartialDateRange && !filtroFechaInicio ? 'Indica la fecha inicial' : null}
                                            className="min-w-0"
                                        />
                                        <DateInput
                                            label="Hasta"
                                            value={filtroFechaFin}
                                            onChange={(e) => {
                                                setQuickDateRange('custom')
                                                setFiltroFechaFin(e.target.value)
                                            }}
                                            min={filtroFechaInicio || undefined}
                                            error={hasPartialDateRange && !filtroFechaFin ? 'Indica la fecha final' : null}
                                            className="min-w-0"
                                        />
                                    </div>

                                    {hasPartialDateRange && (
                                        <p className="mt-3 text-sm text-warning-400">
                                            El mapa no filtrará por fecha hasta que completes desde y hasta.
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Mobile heatmap toggle */}
                            <div className="sm:hidden mt-3">
                                <Switch
                                    label="Mapa de calor"
                                    checked={showHeatmap}
                                    onChange={setShowHeatmap}
                                />
                            </div>
                        </motion.div>
                    )}
                </div>

                {/* Error */}
                {error && (
                    <div className="px-4 py-2">
                        <Alert type="error" onClose={() => setError(null)}>
                            {error}
                        </Alert>
                    </div>
                )}

                {/* Map */}
                <div className="relative flex-1 min-h-[18rem] overflow-hidden lg:min-h-0">
                    {loading ? (
                        <div className={`absolute inset-0 flex items-center justify-center ${mapTheme === 'light' ? 'bg-stone-200' : 'bg-dark-900'}`}>
                            <Spinner size="xl" />
                        </div>
                    ) : (
                        <>
                            <MapView
                                incidentes={incidentes}
                                showHeatmap={showHeatmap}
                                selectedIncidente={selectedIncidente}
                                onMarkerClick={setSelectedIncidente}
                                mapTheme={mapTheme}
                                onBoundsChange={(bounds) => {
                                    if (!bounds) return

                                    const nextBounds = {
                                        north: Number(bounds.getNorth().toFixed(6)),
                                        south: Number(bounds.getSouth().toFixed(6)),
                                        east: Number(bounds.getEast().toFixed(6)),
                                        west: Number(bounds.getWest().toFixed(6))
                                    }

                                    setMapBounds((current) => {
                                        const changed = Object.keys(nextBounds).some((key) => current[key] !== nextBounds[key])
                                        return changed ? nextBounds : current
                                    })
                                }}
                                className="h-full w-full"
                            />
                            {refreshing && (
                                <div className="absolute top-4 right-4 bg-dark-900/90 backdrop-blur-xl border border-dark-700 rounded-full px-3 py-1.5 text-xs text-dark-200 z-20">
                                    Actualizando mapa…
                                </div>
                            )}
                        </>
                    )}

                    {/* Legend */}
                    <div className={`absolute bottom-[5.75rem] left-3 z-10 rounded-xl border border-dark-800 bg-dark-900/95 p-3 backdrop-blur-xl sm:bottom-28 lg:bottom-4 ${selectedIncidente ? 'hidden lg:block' : ''}`}>
                        <h3 className="text-xs font-medium text-dark-500 uppercase mb-2">Leyenda</h3>
                        <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full bg-red-500" />
                                <span className="text-xs text-dark-200">Seguridad</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full bg-yellow-400" />
                                <span className="text-xs text-dark-200">Vía pública</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full bg-green-500" />
                                <span className="text-xs text-dark-200">Timos</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full bg-purple-500" />
                                <span className="text-xs text-dark-200">Mascotas</span>
                            </div>
                        </div>
                    </div>

                    {/* FAB - New Incident */}
                    {user && (
                        <div className={`absolute bottom-[5.75rem] right-3 z-20 sm:bottom-28 lg:bottom-6 ${selectedIncidente ? 'hidden lg:block' : ''}`}>
                            {/* FAB Menu */}
                            {showNewMenu && (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.9, y: 10 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.9, y: 10 }}
                                    className="absolute bottom-16 right-0 bg-dark-900/95 backdrop-blur-xl border border-dark-700 rounded-xl shadow-2xl overflow-hidden mb-2 w-48"
                                >
                                    <Link
                                        href="/incidentes?seccion=seguridad&nuevo=1"
                                        className="flex items-center gap-3 px-4 py-3 text-dark-200 hover:bg-dark-800 transition-colors"
                                        onClick={() => setShowNewMenu(false)}
                                    >
                                        <span className="text-lg">🔴</span>
                                        <span className="text-sm font-medium">Seguridad</span>
                                    </Link>
                                    <Link
                                        href="/incidentes?seccion=publica&nuevo=1"
                                        className="flex items-center gap-3 px-4 py-3 text-dark-200 hover:bg-dark-800 transition-colors"
                                        onClick={() => setShowNewMenu(false)}
                                    >
                                        <span className="text-lg">🟡</span>
                                        <span className="text-sm font-medium">Vía Pública</span>
                                    </Link>
                                    <Link
                                        href="/incidentes?seccion=timos&nuevo=1"
                                        className="flex items-center gap-3 px-4 py-3 text-dark-200 hover:bg-dark-800 transition-colors"
                                        onClick={() => setShowNewMenu(false)}
                                    >
                                        <span className="text-lg">🟢</span>
                                        <span className="text-sm font-medium">Timos</span>
                                    </Link>
                                    <Link
                                        href="/incidentes?seccion=mascotas&nuevo=1"
                                        className="flex items-center gap-3 px-4 py-3 text-dark-200 hover:bg-dark-800 transition-colors"
                                        onClick={() => setShowNewMenu(false)}
                                    >
                                        <span className="text-lg">🟣</span>
                                        <span className="text-sm font-medium">Mascotas</span>
                                    </Link>
                                </motion.div>
                            )}

                            {/* FAB Button */}
                            <button
                                onClick={() => setShowNewMenu(!showNewMenu)}
                                className="w-14 h-14 rounded-full bg-gradient-to-br from-primary-500 to-accent-500 text-white shadow-lg shadow-primary-500/30 flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-xl hover:shadow-primary-500/40 active:scale-95"
                            >
                                <svg className={`w-6 h-6 transition-transform ${showNewMenu ? 'rotate-45' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                </svg>
                            </button>
                        </div>
                    )}

                    {/* Backdrop for FAB menu */}
                    {showNewMenu && (
                        <div
                            className="fixed inset-0 z-10"
                            onClick={() => setShowNewMenu(false)}
                        />
                    )}
                </div>
            </main>

            <BottomNav />

            {tutorialMode && (
                <TutorialOverlay
                    badge="Tutorial rápido"
                    title="Mapa y filtros del barrio"
                    description="Aquí filtras por categoría, tipo, franja y fechas para ver patrones. El mapa mezcla seguridad, vía pública, timos y mascotas en una sola vista rápida."
                    step={2}
                    totalSteps={8}
                    previousHref="/?tutorial=dashboard"
                    nextHref="/incidentes?seccion=seguridad&nuevo=1&tutorial=incidencias"
                    onClose={handleCloseTutorial}
                />
            )}
        </div>
    )
}
