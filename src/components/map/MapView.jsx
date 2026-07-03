'use client'
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import dynamic from 'next/dynamic'
import { motion, AnimatePresence } from 'framer-motion'
import {
    TIPO_INCIDENTE_LABELS,
    TIPO_INCIDENTE_COLORS,
    TIPO_INCIDENTE_ICONS,
    FRANJA_HORARIA_LABELS,
    formatDate,
    DEFAULT_COORDS,
    MAP_BOUNDS
} from '@/lib/utils'

// Dynamic import of Leaflet components (no SSR)
const MapContainer = dynamic(
    () => import('react-leaflet').then(mod => mod.MapContainer),
    { ssr: false }
)
const TileLayer = dynamic(
    () => import('react-leaflet').then(mod => mod.TileLayer),
    { ssr: false }
)
const Marker = dynamic(
    () => import('react-leaflet').then(mod => mod.Marker),
    { ssr: false }
)
const Popup = dynamic(
    () => import('react-leaflet').then(mod => mod.Popup),
    { ssr: false }
)

// Dynamic import of components that use useMap hook
const HeatLayer = dynamic(
    () => import('./MapComponents').then(mod => mod.HeatLayer),
    { ssr: false }
)
const MapController = dynamic(
    () => import('./MapComponents').then(mod => mod.MapController),
    { ssr: false }
)
const MapBoundsObserver = dynamic(
    () => import('./MapComponents').then(mod => mod.MapBoundsObserver),
    { ssr: false }
)

const noopSubscribe = () => () => {}

// Custom marker icons
function createCustomIcon(tipo) {
    if (typeof window === 'undefined') return null

    const L = require('leaflet')
    const color = TIPO_INCIDENTE_COLORS[tipo] || '#6366f1'
    const icon = TIPO_INCIDENTE_ICONS[tipo] || '📍'

    return L.divIcon({
        className: 'custom-marker',
        html: `
      <div style="
        background: linear-gradient(135deg, ${color}, ${color}dd);
        width: 36px;
        height: 36px;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 12px ${color}40;
        border: 2px solid white;
      ">
        <span style="transform: rotate(45deg); font-size: 16px;">${icon}</span>
      </div>
    `,
        iconSize: [36, 36],
        iconAnchor: [18, 36],
        popupAnchor: [0, -36],
    })
}

export default function MapView({
    incidentes = [],
    showHeatmap = false,
    onMarkerClick,
    onBoundsChange,
    selectedIncidente,
    center,
    zoom,
    mapTheme = 'dark',
    className = ''
}) {
    const mapReady = useSyncExternalStore(noopSubscribe, () => true, () => false)
    const mapWrapperRef = useRef(null)
    const mapInstanceRef = useRef(null)
    const resolvedMapTheme = mapTheme === 'light' ? 'light' : 'dark'
    const tileErrorCountRef = useRef(0)
    const tileLoadCountRef = useRef(0)
    const [mapHeight, setMapHeight] = useState(null)
    const [tileStageState, setTileStageState] = useState({
        theme: resolvedMapTheme,
        stage: 'primary',
        loadedTiles: 0
    })
    const effectiveTileStageState = tileStageState.theme === resolvedMapTheme
        ? tileStageState
        : {
            theme: resolvedMapTheme,
            stage: 'primary',
            loadedTiles: 0
        }
    const useFallbackTiles = effectiveTileStageState.stage === 'fallback'
    const useSimplifiedMap = effectiveTileStageState.stage === 'simplified'
    const requiredLoadedTileCount = 1
    const tileLoadSucceeded = effectiveTileStageState.loadedTiles >= requiredLoadedTileCount
    const showCompatibilityBackdrop = useFallbackTiles && !tileLoadSucceeded && !useSimplifiedMap
    const primaryTileLayerConfig = resolvedMapTheme === 'light'
        ? {
            attribution: '&copy; <a href="https://carto.com/">CARTO</a>',
            url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'
        }
        : {
            attribution: '&copy; <a href="https://carto.com/">CARTO</a>',
            url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        }
    const fallbackTileLayerConfig = {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
    }
    const tileLayerConfig = useFallbackTiles ? fallbackTileLayerConfig : primaryTileLayerConfig

    // Prepare heat map data
    const heatData = useMemo(() => {
        return incidentes
            .filter(i => i.latitud_mostrada && i.longitud_mostrada)
            .map(i => [i.latitud_mostrada, i.longitud_mostrada, 1])
    }, [incidentes])

    const markerIcons = useMemo(() => {
        if (!mapReady) return {}

        return [...new Set(incidentes.map((incidente) => incidente.tipo_incidente).filter(Boolean))]
            .reduce((icons, tipo) => {
                icons[tipo] = createCustomIcon(tipo)
                return icons
            }, {})
    }, [incidentes, mapReady])

    useEffect(() => {
        // Fix Leaflet default icon issue
        if (typeof window !== 'undefined') {
            const L = require('leaflet')
            delete L.Icon.Default.prototype._getIconUrl
            L.Icon.Default.mergeOptions({
                iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
                iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
                shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
            })
        }
    }, [])

    useEffect(() => {
        tileErrorCountRef.current = 0
        tileLoadCountRef.current = 0
    }, [resolvedMapTheme, useFallbackTiles, useSimplifiedMap])

    useEffect(() => {
        if (typeof window === 'undefined') return undefined

        const wrapperElement = mapWrapperRef.current
        const parentElement = wrapperElement?.parentElement

        if (!wrapperElement || !parentElement) {
            return undefined
        }

        const updateMapHeight = () => {
            const nextHeight = Math.max(
                parentElement.getBoundingClientRect().height || 0,
                parentElement.clientHeight || 0,
                288
            )
            setMapHeight(nextHeight)
        }

        updateMapHeight()

        const resizeObserver = typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver(() => updateMapHeight())
            : null

        resizeObserver?.observe(parentElement)
        window.addEventListener('resize', updateMapHeight)
        window.addEventListener('orientationchange', updateMapHeight)

        return () => {
            resizeObserver?.disconnect()
            window.removeEventListener('resize', updateMapHeight)
            window.removeEventListener('orientationchange', updateMapHeight)
        }
    }, [])

    useEffect(() => {
        if (!mapInstanceRef.current || !mapHeight || typeof window === 'undefined') {
            return undefined
        }

        const invalidate = () => {
            window.requestAnimationFrame(() => {
                try {
                    mapInstanceRef.current?.invalidateSize(true)
                } catch {
                    // Map might have been unmounted between frames
                }
            })
        }

        invalidate()
        const timeoutIds = [120, 320, 700].map((delay) => window.setTimeout(invalidate, delay))

        return () => {
            timeoutIds.forEach((timeoutId) => window.clearTimeout(timeoutId))
        }
    }, [mapHeight, resolvedMapTheme, useFallbackTiles, useSimplifiedMap])

    useEffect(() => {
        if (tileLoadSucceeded || useSimplifiedMap) {
            return undefined
        }

        const timeoutId = window.setTimeout(() => {
            setTileStageState((current) => {
                const currentState = current.theme === resolvedMapTheme
                    ? current
                    : {
                        theme: resolvedMapTheme,
                        stage: 'primary',
                        loadedTiles: 0
                    }

                if (currentState.loadedTiles >= requiredLoadedTileCount || currentState.stage === 'simplified') {
                    return currentState
                }

                return {
                    theme: resolvedMapTheme,
                    stage: currentState.stage === 'primary' ? 'fallback' : 'simplified',
                    loadedTiles: 0
                }
            })
        }, useFallbackTiles ? 2600 : 3400)

        return () => window.clearTimeout(timeoutId)
    }, [tileLoadSucceeded, useFallbackTiles, useSimplifiedMap, resolvedMapTheme, requiredLoadedTileCount])

    if (!mapReady || !mapHeight) {
        return (
            <div
                ref={mapWrapperRef}
                className={`${resolvedMapTheme === 'light' ? 'bg-stone-200' : 'bg-dark-900'} rounded-2xl flex items-center justify-center ${className}`}
                style={{ minHeight: '288px' }}
            >
                <div className={resolvedMapTheme === 'light' ? 'text-stone-600' : 'text-dark-400'}>Cargando mapa...</div>
            </div>
        )
    }

    return (
        <div
            ref={mapWrapperRef}
            className={`relative overflow-hidden rounded-2xl ${className}`}
            style={{ height: `${mapHeight}px`, minHeight: `${mapHeight}px` }}
        >
            {showCompatibilityBackdrop && (
                <SimplifiedMapFallback
                    incidentes={incidentes}
                    selectedIncidente={selectedIncidente}
                    onMarkerClick={onMarkerClick}
                    mapTheme={resolvedMapTheme}
                    interactive={false}
                    compactMessage
                />
            )}
            {useSimplifiedMap ? (
                <SimplifiedMapFallback
                    incidentes={incidentes}
                    selectedIncidente={selectedIncidente}
                    onMarkerClick={onMarkerClick}
                    mapTheme={resolvedMapTheme}
                />
            ) : (
                <MapContainer
                    key={`map-${resolvedMapTheme}-${useFallbackTiles ? 'fallback' : 'primary'}`}
                    center={center || [DEFAULT_COORDS.lat, DEFAULT_COORDS.lng]}
                    zoom={zoom || DEFAULT_COORDS.zoom}
                    minZoom={12}
                    zoomSnap={0.25}
                    zoomDelta={0.5}
                    maxBounds={[MAP_BOUNDS.southWest, MAP_BOUNDS.northEast]}
                    maxBoundsViscosity={1.0}
                    style={{ height: `${mapHeight}px`, width: '100%', background: 'transparent' }}
                    className="z-10"
                    whenReady={(e) => {
                        const map = e?.target
                        mapInstanceRef.current = map || null
                        if (map && typeof map.invalidateSize === 'function') {
                            setTimeout(() => {
                                try {
                                    map.invalidateSize()
                                } catch {
                                    // Map might have been unmounted
                                }
                            }, 200)
                        }
                    }}
                >
                    <TileLayer
                        key={`${resolvedMapTheme}-${useFallbackTiles ? 'fallback' : 'primary'}`}
                        attribution={tileLayerConfig.attribution}
                        url={tileLayerConfig.url}
                        eventHandlers={{
                            tileload: () => {
                                tileLoadCountRef.current += 1
                                setTileStageState((current) => ({
                                    theme: resolvedMapTheme,
                                    stage: current.theme === resolvedMapTheme
                                        ? current.stage
                                        : 'primary',
                                    loadedTiles: current.theme === resolvedMapTheme
                                        ? Math.max(current.loadedTiles, tileLoadCountRef.current)
                                        : tileLoadCountRef.current
                                }))
                            },
                            tileerror: () => {
                                tileErrorCountRef.current += 1

                                if (!tileLoadSucceeded && tileErrorCountRef.current >= 3) {
                                    setTileStageState((current) => {
                                        const currentState = current.theme === resolvedMapTheme
                                            ? current
                                            : {
                                                theme: resolvedMapTheme,
                                                stage: 'primary',
                                                loadedTiles: 0
                                            }

                                        return {
                                            theme: resolvedMapTheme,
                                            stage: currentState.stage === 'primary' ? 'fallback' : 'simplified',
                                            loadedTiles: 0
                                        }
                                    })
                                }
                            }
                        }}
                    />

                    <MapController
                        center={center}
                        zoom={zoom}
                        sizeToken={`${mapHeight}-${resolvedMapTheme}-${effectiveTileStageState.stage}`}
                    />
                    <MapBoundsObserver onBoundsChange={onBoundsChange} />

                    {showHeatmap ? (
                        <HeatLayer points={heatData} />
                    ) : (
                        incidentes
                            .filter(i => i.latitud_mostrada && i.longitud_mostrada)
                            .map((incidente) => (
                                <Marker
                                    key={incidente.id}
                                    position={[incidente.latitud_mostrada, incidente.longitud_mostrada]}
                                    icon={markerIcons[incidente.tipo_incidente]}
                                    eventHandlers={{
                                        click: () => onMarkerClick?.(incidente),
                                    }}
                                />
                            ))
                    )}
                </MapContainer>
            )}

            {/* Selected incident detail panel */}
            <AnimatePresence>
                {selectedIncidente && (
                    <IncidenteDetailPanel
                        incidente={selectedIncidente}
                        onClose={() => onMarkerClick?.(null)}
                    />
                )}
            </AnimatePresence>

            {useFallbackTiles && (
                <div className="absolute left-3 top-3 z-20 rounded-full border border-white/10 bg-dark-900/90 px-3 py-1.5 text-xs text-dark-200 shadow-lg shadow-dark-950/40">
                    Mapa en modo compatible
                </div>
            )}
        </div>
    )
}

function SimplifiedMapFallback({
    incidentes,
    selectedIncidente,
    onMarkerClick,
    mapTheme,
    interactive = true,
    compactMessage = false
}) {
    const lngSpan = MAP_BOUNDS.northEast[1] - MAP_BOUNDS.southWest[1]
    const latSpan = MAP_BOUNDS.northEast[0] - MAP_BOUNDS.southWest[0]
    const resolvedTheme = mapTheme === 'light' ? 'light' : 'dark'
    const visibleIncidentes = incidentes.filter((incidente) => incidente.latitud_mostrada && incidente.longitud_mostrada)

    return (
        <div
            className={`absolute inset-0 ${resolvedTheme === 'light' ? 'bg-stone-200' : 'bg-dark-950'} ${interactive ? 'pointer-events-auto z-10' : 'pointer-events-none z-0 opacity-80'}`}
        >
            <div
                className={`absolute inset-0 opacity-90 ${resolvedTheme === 'light'
                    ? 'bg-[radial-gradient(circle_at_top,_rgba(251,191,36,0.18),_transparent_35%),linear-gradient(180deg,rgba(255,255,255,0.55),rgba(231,229,228,0.9))]'
                    : 'bg-[radial-gradient(circle_at_top,_rgba(251,191,36,0.12),_transparent_35%),linear-gradient(180deg,rgba(17,17,17,0.9),rgba(9,9,11,0.98))]'
                    }`}
            />
            <div
                className={`absolute inset-0 ${resolvedTheme === 'light'
                    ? 'bg-[linear-gradient(rgba(120,113,108,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(120,113,108,0.08)_1px,transparent_1px)]'
                    : 'bg-[linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)]'
                    } bg-[size:48px_48px]`}
            />

            <div className="absolute inset-x-3 top-3 z-10 rounded-2xl border border-white/10 bg-dark-950/80 px-4 py-3 text-xs text-dark-200 shadow-xl shadow-dark-950/40 backdrop-blur-xl">
                <p className="font-semibold text-dark-50">
                    {compactMessage ? 'Cargando mapa compatible' : 'Vista simplificada del mapa'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-dark-300">
                    {compactMessage
                        ? 'Si las teselas reales no cargan, la vista compatible seguirá visible automáticamente.'
                        : 'Tu navegador ha entrado en modo compatible. Puedes seguir viendo y abriendo avisos aunque no se carguen las teselas del mapa.'}
                </p>
            </div>

            {visibleIncidentes.length === 0 ? (
                <div className="absolute inset-x-6 top-1/2 z-10 -translate-y-1/2 rounded-2xl border border-white/10 bg-dark-950/80 px-4 py-3 text-center text-sm text-dark-200 shadow-xl shadow-dark-950/40 backdrop-blur-xl">
                    No hay avisos visibles en esta zona.
                </div>
            ) : (
                <div className="absolute inset-0">
                    {visibleIncidentes.map((incidente, index) => {
                        const normalizedX = ((incidente.longitud_mostrada - MAP_BOUNDS.southWest[1]) / lngSpan) * 100
                        const normalizedY = (1 - ((incidente.latitud_mostrada - MAP_BOUNDS.southWest[0]) / latSpan)) * 100
                        const jitterOffset = (index % 4) * 0.55
                        const left = Math.min(94, Math.max(6, normalizedX + jitterOffset))
                        const top = Math.min(92, Math.max(14, normalizedY - jitterOffset))
                        const isSelected = selectedIncidente?.id === incidente.id && selectedIncidente?.tipo === incidente.tipo

                        return (
                            <button
                                key={`${incidente.tipo}-${incidente.id}`}
                                type="button"
                                onClick={() => onMarkerClick?.(incidente)}
                                className={`absolute z-10 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-base text-white shadow-lg transition-transform hover:scale-105 ${isSelected ? 'scale-110 ring-4 ring-white/20' : ''} ${interactive ? '' : 'cursor-default'}`}
                                style={{
                                    left: `${left}%`,
                                    top: `${top}%`,
                                    backgroundColor: TIPO_INCIDENTE_COLORS[incidente.tipo_incidente] || '#6366f1'
                                }}
                                aria-label={`Abrir aviso de ${TIPO_INCIDENTE_LABELS[incidente.tipo_incidente] || 'incidente'}`}
                            >
                                <span aria-hidden="true">{TIPO_INCIDENTE_ICONS[incidente.tipo_incidente] || '📍'}</span>
                            </button>
                        )
                    })}
                </div>
            )}
        </div>
    )
}

function IncidentePopup({ incidente }) {
    return (
        <div className="min-w-[200px]">
            <div className="flex items-center gap-2 mb-2">
                <span className="text-xl">
                    {TIPO_INCIDENTE_ICONS[incidente.tipo_incidente]}
                </span>
                <span
                    className="px-2 py-0.5 rounded-full text-xs font-medium text-white"
                    style={{ backgroundColor: TIPO_INCIDENTE_COLORS[incidente.tipo_incidente] }}
                >
                    {TIPO_INCIDENTE_LABELS[incidente.tipo_incidente]}
                </span>
            </div>
            <p className="text-sm text-dark-300 mb-2">
                {incidente.descripcion_corta || 'Sin descripción'}
            </p>
            <div className="text-xs text-dark-500 space-y-1">
                <div>📅 {formatDate(incidente.fecha_incidente_aproximada)}</div>
                {incidente.tipo !== 'timo' && incidente.tipo !== 'publica' && (
                    <div>🕐 {FRANJA_HORARIA_LABELS[incidente.franja_horaria]}</div>
                )}
                {incidente.tipo === 'publica' && (
                    <div>ℹ️ {incidente.estado === 'abierta' ? 'Abierta' :
                        incidente.estado === 'en_curso' ? 'En curso' : 'Solucionada'}</div>
                )}
                {incidente.zona_texto && <div>📍 {incidente.zona_texto}</div>}
            </div>
        </div>
    )
}

function IncidenteDetailPanel({ incidente, onClose }) {
    const panelRef = useRef(null)

    useEffect(() => {
        const panelElement = panelRef.current

        if (!panelElement) {
            return undefined
        }

        const stopPropagation = (event) => {
            event.stopPropagation()
        }

        const eventOptions = { passive: true }
        const events = ['touchstart', 'touchmove', 'pointerdown', 'pointermove', 'wheel']

        events.forEach((eventName) => {
            panelElement.addEventListener(eventName, stopPropagation, eventOptions)
        })

        return () => {
            events.forEach((eventName) => {
                panelElement.removeEventListener(eventName, stopPropagation, eventOptions)
            })
        }
    }, [])

    return (
        <motion.div
            ref={panelRef}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className="absolute inset-x-3 bottom-[5.75rem] z-20 flex max-h-[min(68dvh,36rem)] flex-col overflow-hidden rounded-2xl border border-dark-800 bg-dark-900/95 shadow-2xl backdrop-blur-xl sm:bottom-28 lg:top-4 lg:right-4 lg:bottom-4 lg:left-auto lg:w-80 lg:max-h-none"
        >
            {/* Header */}
            <div
                className="p-4 border-b border-dark-800"
                style={{
                    background: `linear-gradient(to right, ${TIPO_INCIDENTE_COLORS[incidente.tipo_incidente] || '#a855f7'}20, transparent)`
                }}
            >
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <span className="text-2xl">
                            {TIPO_INCIDENTE_ICONS[incidente.tipo_incidente] || '🐾'}
                        </span>
                        <span
                            className="px-2 py-1 rounded-full text-xs font-medium text-white"
                            style={{ backgroundColor: TIPO_INCIDENTE_COLORS[incidente.tipo_incidente] || '#a855f7' }}
                        >
                            {incidente.tipo === 'mascota' ? 'Mascota perdida' :
                                incidente.tipo === 'timo' ? 'Timo / Estafa' :
                                    incidente.tipo === 'publica' ? 'Vía pública' :
                                        TIPO_INCIDENTE_LABELS[incidente.tipo_incidente] || 'Incidente'}
                        </span>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1 hover:bg-dark-800 rounded-lg transition-colors"
                    >
                        <svg className="w-5 h-5 text-dark-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 [touch-action:pan-y] [-webkit-overflow-scrolling:touch]">
                {/* Description */}
                <div>
                    <h4 className="text-xs font-medium text-dark-500 uppercase mb-1">
                        {incidente.tipo === 'mascota' ? 'Nombre' : 'Descripción'}
                    </h4>
                    <p className="text-dark-200">
                        {incidente.tipo === 'mascota'
                            ? incidente.nombre_animal || incidente.descripcion_corta || 'Sin nombre'
                            : incidente.descripcion || incidente.descripcion_corta || 'Sin descripción proporcionada'}
                    </p>
                </div>

                {/* Additional info for pets */}
                {incidente.tipo === 'mascota' && incidente.descripcion && (
                    <div>
                        <h4 className="text-xs font-medium text-dark-500 uppercase mb-1">Descripción</h4>
                        <p className="text-dark-200">{incidente.descripcion}</p>
                    </div>
                )}

                {/* Date and time */}
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <h4 className="text-xs font-medium text-dark-500 uppercase mb-1">Fecha</h4>
                        <p className="text-dark-200">
                            {formatDate(incidente.fecha_incidente_aproximada)}
                        </p>
                    </div>
                    {incidente.tipo !== 'timo' && incidente.tipo !== 'publica' && (
                        <div>
                            <h4 className="text-xs font-medium text-dark-500 uppercase mb-1">Franja horaria</h4>
                            <p className="text-dark-200">
                                {FRANJA_HORARIA_LABELS[incidente.franja_horaria]}
                            </p>
                        </div>
                    )}
                    {/* Status for Public Incidents */}
                    {incidente.tipo === 'publica' && (
                        <div>
                            <h4 className="text-xs font-medium text-dark-500 uppercase mb-1">Estado</h4>
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${incidente.estado === 'abierta' ? 'bg-red-500/20 text-red-300' :
                                incidente.estado === 'en_curso' ? 'bg-yellow-500/20 text-yellow-300' :
                                    'bg-green-500/20 text-green-300'
                                }`}>
                                {incidente.estado === 'abierta' ? 'Abierta' :
                                    incidente.estado === 'en_curso' ? 'En curso' : 'Solucionada'}
                            </span>
                        </div>
                    )}
                </div>

                {/* Location */}
                {incidente.zona_texto && (
                    <div>
                        <h4 className="text-xs font-medium text-dark-500 uppercase mb-1">Zona</h4>
                        <p className="text-dark-200">{incidente.zona_texto}</p>
                    </div>
                )}

                {/* Status badges */}
                <div className="flex flex-wrap gap-2">
                    {incidente.hay_denuncia && (
                        <span className="badge-success">
                            ✓ Con denuncia
                        </span>
                    )}
                    {incidente.hay_camaras_cerca && (
                        <span className="badge-primary">
                            📹 Cámaras cerca
                        </span>
                    )}
                </div>

                {/* Photo */}
                {incidente.url_foto && (
                    <div>
                        <h4 className="text-xs font-medium text-dark-500 uppercase mb-2">Foto</h4>
                        <div className="overflow-hidden rounded-xl border border-dark-800 bg-dark-950/70 p-2">
                            <img
                                src={incidente.url_foto}
                                alt="Foto del incidente"
                                className="max-h-[38vh] w-full rounded-lg object-contain"
                            />
                        </div>
                    </div>
                )}
                {!incidente.url_foto && incidente.url_foto_missing && (
                    <div className="rounded-xl border border-dark-700 bg-dark-800/60 px-3 py-2">
                        <h4 className="text-xs font-medium text-dark-500 uppercase mb-1">Foto</h4>
                        <p className="text-sm text-dark-400">La foto original ya no está disponible.</p>
                    </div>
                )}
            </div>
        </motion.div>
    )
}

// Export additional components
export { HeatLayer, MapController }
