import './globals.css'
import { Manrope, Marcellus } from 'next/font/google'
import { connection } from 'next/server'
import { AuthProvider } from '@/context/AuthContext'
import ServiceWorkerRegistrar from '@/components/app/ServiceWorkerRegistrar'

const manrope = Manrope({
    subsets: ['latin'],
    variable: '--font-sans',
    display: 'swap',
})

const marcellus = Marcellus({
    subsets: ['latin'],
    weight: '400',
    variable: '--font-display',
    display: 'swap',
})

export const metadata = {
    metadataBase: new URL('https://brillanteseguro.es'),
    applicationName: 'brillanteseguro.es',
    title: 'brillanteseguro.es | Comunidad de El Brillante',
    description: 'Mapa, avisos y estadísticas para la comunidad de El Brillante, Córdoba.',
    manifest: '/manifest.json',
    icons: {
        icon: [
            { url: '/favicon.ico', type: 'image/x-icon' },
            { url: '/brand/favicon.svg', type: 'image/svg+xml' },
        ],
        shortcut: '/favicon.ico',
        apple: '/icons/icon-192x192.png',
    },
    appleWebApp: {
        capable: true,
        statusBarStyle: 'black-translucent',
        title: 'brillanteseguro.es',
    },
    openGraph: {
        title: 'brillanteseguro.es | Comunidad de El Brillante',
        description: 'Mapa, avisos y estadísticas para la comunidad de El Brillante, Córdoba.',
        type: 'website',
        locale: 'es_ES',
        siteName: 'brillanteseguro.es',
    },
}

export const viewport = {
    width: 'device-width',
    initialScale: 1,
    themeColor: '#4b7469',
}

export default async function RootLayout({ children }) {
    await connection()

    return (
        <html lang="es" className="dark">
            <head>
                <meta name="apple-mobile-web-app-capable" content="yes" />
                <meta name="mobile-web-app-capable" content="yes" />
            </head>
            <body className={`${manrope.variable} ${marcellus.variable} antialiased`}>
                <AuthProvider>
                    {children}
                </AuthProvider>
                <ServiceWorkerRegistrar />
            </body>
        </html>
    )
}
