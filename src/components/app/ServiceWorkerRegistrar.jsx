'use client'

import { useEffect } from 'react'

export default function ServiceWorkerRegistrar() {
    useEffect(() => {
        if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
            return undefined
        }

        const isLocalDevelopment = ['localhost', '127.0.0.1'].includes(window.location.hostname)

        if (isLocalDevelopment) {
            navigator.serviceWorker.getRegistrations().then((registrations) => {
                registrations.forEach((registration) => {
                    registration.unregister()
                })
            })

            return undefined
        }

        const registerServiceWorker = () => {
            navigator.serviceWorker.register('/sw.js').catch(() => {})
        }

        if (document.readyState === 'complete') {
            registerServiceWorker()
            return undefined
        }

        window.addEventListener('load', registerServiceWorker)

        return () => {
            window.removeEventListener('load', registerServiceWorker)
        }
    }, [])

    return null
}
