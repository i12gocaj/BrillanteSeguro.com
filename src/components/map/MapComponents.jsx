'use client'

import { useEffect } from 'react'
import { useMap, useMapEvents } from 'react-leaflet'

// Heat layer component - uses Leaflet.heat plugin
export function HeatLayer({ points, options }) {
    const map = useMap()

    useEffect(() => {
        if (!map || !points || points.length === 0) return

        let heat = null
        let isMounted = true

        import('leaflet.heat').then(() => {
            const L = require('leaflet')
            if (!isMounted) return // Prevent adding if unmounted during load

            heat = L.heatLayer(points, {
                radius: options?.radius || 25,
                blur: options?.blur || 15,
                maxZoom: options?.maxZoom || 17,
                max: options?.max || 1.0,
                gradient: {
                    0.0: '#0ea5e9',
                    0.3: '#22c55e',
                    0.5: '#eab308',
                    0.7: '#f97316',
                    1.0: '#ef4444'
                }
            }).addTo(map)
        })

        return () => {
            isMounted = false
            if (heat && map) {
                map.removeLayer(heat)
            }
        }
    }, [map, points, options])

    return null
}

// Map controller component - handles center/zoom changes
export function MapController({ center, zoom, sizeToken }) {
    const map = useMap()

    useEffect(() => {
        if (center && map) {
            map.setView(center, zoom || map.getZoom())
        }
    }, [map, center, zoom])

    useEffect(() => {
        if (!map || typeof window === 'undefined') return undefined

        const invalidate = () => {
            window.requestAnimationFrame(() => {
                try {
                    map.invalidateSize(true)
                } catch {
                    // noop
                }
            })
        }

        const timeoutIds = [120, 380, 900].map((delay) => window.setTimeout(invalidate, delay))
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                invalidate()
            }
        }

        window.addEventListener('resize', invalidate)
        window.addEventListener('orientationchange', invalidate)
        window.addEventListener('pageshow', invalidate)
        document.addEventListener('visibilitychange', handleVisibilityChange)

        return () => {
            timeoutIds.forEach((timeoutId) => window.clearTimeout(timeoutId))
            window.removeEventListener('resize', invalidate)
            window.removeEventListener('orientationchange', invalidate)
            window.removeEventListener('pageshow', invalidate)
            document.removeEventListener('visibilitychange', handleVisibilityChange)
        }
    }, [map])

    useEffect(() => {
        if (!map || typeof window === 'undefined') return undefined

        const invalidate = () => {
            window.requestAnimationFrame(() => {
                try {
                    map.invalidateSize(true)
                } catch {
                    // noop
                }
            })
        }

        invalidate()
        const timeoutId = window.setTimeout(invalidate, 180)

        return () => {
            window.clearTimeout(timeoutId)
        }
    }, [map, sizeToken])

    return null
}

export function MapBoundsObserver({ onBoundsChange }) {
    const map = useMapEvents({
        moveend: () => {
            onBoundsChange?.(map.getBounds())
        },
        zoomend: () => {
            onBoundsChange?.(map.getBounds())
        }
    })

    useEffect(() => {
        onBoundsChange?.(map.getBounds())
    }, [map, onBoundsChange])

    return null
}
