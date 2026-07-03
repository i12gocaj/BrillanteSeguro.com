'use client'

import { useEffect, useRef } from 'react'
import { useAuth } from '@/context/AuthContext'
import { resolveAddressSelection } from '@/lib/geocoding'

function hasCoordinatePair(lat, lng) {
    return lat !== null && lat !== undefined && lng !== null && lng !== undefined
}

export function useProfileAddressPrefill(setFormData, {
    enabled = true,
    addressKey = 'zona_texto',
    latKey = null,
    lngKey = null,
    sourceKey = null,
    sourceValue = 'manual'
} = {}) {
    const { profile } = useAuth()
    const appliedRef = useRef(false)
    const defaultAddress = typeof profile?.direccion_aproximada === 'string'
        ? profile.direccion_aproximada.trim()
        : ''

    useEffect(() => {
        if (!enabled || !defaultAddress || appliedRef.current) return

        appliedRef.current = true
        let cancelled = false

        const applyDefaultAddress = async () => {
            const resolved = latKey && lngKey
                ? await resolveAddressSelection(defaultAddress).catch(() => null)
                : null

            if (cancelled) return

            setFormData((prev) => {
                const currentAddress = typeof prev?.[addressKey] === 'string'
                    ? prev[addressKey].trim()
                    : prev?.[addressKey]
                const currentLat = latKey ? prev?.[latKey] : null
                const currentLng = lngKey ? prev?.[lngKey] : null

                if (currentAddress || hasCoordinatePair(currentLat, currentLng)) {
                    return prev
                }

                const nextState = {
                    ...prev,
                    [addressKey]: defaultAddress
                }

                if (latKey) {
                    nextState[latKey] = resolved?.lat ?? null
                }

                if (lngKey) {
                    nextState[lngKey] = resolved?.lng ?? null
                }

                if (sourceKey && resolved) {
                    nextState[sourceKey] = sourceValue
                }

                return nextState
            })
        }

        void applyDefaultAddress()

        return () => {
            cancelled = true
        }
    }, [addressKey, defaultAddress, enabled, latKey, lngKey, setFormData, sourceKey, sourceValue])

    return defaultAddress
}

export default useProfileAddressPrefill
