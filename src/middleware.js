import { NextResponse } from 'next/server'
import {
    getSessionTokenFromRequest,
    getVerifiedServerSession,
    getUserRoleForServerSession
} from '@/lib/server/supabaseServer'

const AUTH_REQUIRED_PREFIXES = [
    '/admin',
    '/asociacion',
    '/checklist',
    '/estadisticas',
    '/incidencias',
    '/incidentes',
    '/mapa',
    '/mercado',
    '/moderador',
    '/perfil'
]
const STAFF_ROLES = new Set(['administrador_barrio', 'moderador_barrio'])
const SESSION_COOKIE_OPTIONS = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0
}

function buildContentSecurityPolicy(nonce, hostname) {
    const isDevelopment = process.env.NODE_ENV !== 'production'
    const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'

    return [
        "default-src 'self' afirma:",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'self'",
        "frame-src 'self' afirma:",
        "object-src 'none'",
        `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ''}`,
        isDevelopment
            ? "style-src 'self' 'unsafe-inline'"
            : `style-src 'self' 'nonce-${nonce}' 'sha256-uEDqKwnBqCyEjxrcuNpXRk+/ynnenxsqlkSdQiOHJ00='`,
        "style-src-attr 'unsafe-inline'",
        "img-src 'self' data: blob: https:",
        "font-src 'self' data:",
        "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.supabase.in wss://*.supabase.in https://nominatim.openstreetmap.org",
        "worker-src 'self' blob:",
        "manifest-src 'self'",
        ...((isDevelopment || isLocalHost) ? [] : ['upgrade-insecure-requests'])
    ].join('; ')
}

function isProtectedPath(pathname) {
    return AUTH_REQUIRED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

function isStaffPath(pathname) {
    return pathname === '/admin'
        || pathname.startsWith('/admin/')
        || pathname === '/moderador'
        || pathname.startsWith('/moderador/')
}

function buildLoginRedirectUrl(request) {
    const loginUrl = new URL('/login', request.url)
    const nextPath = `${request.nextUrl.pathname}${request.nextUrl.search || ''}`

    loginUrl.searchParams.set('reason', 'auth')
    if (nextPath && nextPath !== '/login' && nextPath !== '/login/') {
        loginUrl.searchParams.set('next', nextPath)
    }

    return loginUrl
}

function attachSecurityHeaders(request, response, nonce, contentSecurityPolicy) {
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-nonce', nonce)
    requestHeaders.set('Content-Security-Policy', contentSecurityPolicy)

    const securedResponse = response || NextResponse.next({
        request: {
            headers: requestHeaders
        }
    })

    securedResponse.headers.set('Content-Security-Policy', contentSecurityPolicy)

    return securedResponse
}

function clearSessionCookies(response) {
    response.cookies.set('bs_session', '', SESSION_COOKIE_OPTIONS)
    response.cookies.set('bs_role', '', SESSION_COOKIE_OPTIONS)
    return response
}

export async function middleware(request) {
    const nonce = btoa(crypto.randomUUID()).replace(/=+/g, '')
    const contentSecurityPolicy = buildContentSecurityPolicy(nonce, request.nextUrl.hostname)
    const pathname = request.nextUrl.pathname

    if (!isProtectedPath(pathname)) {
        return attachSecurityHeaders(request, null, nonce, contentSecurityPolicy)
    }

    const sessionCookie = getSessionTokenFromRequest(request)
    if (!sessionCookie) {
        return attachSecurityHeaders(
            request,
            clearSessionCookies(NextResponse.redirect(buildLoginRedirectUrl(request))),
            nonce,
            contentSecurityPolicy
        )
    }

    const { user, supabase, error } = await getVerifiedServerSession(sessionCookie)
    if (error || !user || !supabase) {
        return attachSecurityHeaders(
            request,
            clearSessionCookies(NextResponse.redirect(buildLoginRedirectUrl(request))),
            nonce,
            contentSecurityPolicy
        )
    }

    if (isStaffPath(pathname)) {
        try {
            const role = await getUserRoleForServerSession(user.id, supabase)
            if (!STAFF_ROLES.has(role)) {
                return attachSecurityHeaders(
                    request,
                    NextResponse.redirect(new URL('/?reason=admin', request.url)),
                    nonce,
                    contentSecurityPolicy
                )
            }
        } catch (roleError) {
            return attachSecurityHeaders(
                request,
                clearSessionCookies(NextResponse.redirect(buildLoginRedirectUrl(request))),
                nonce,
                contentSecurityPolicy
            )
        }
    }

    return attachSecurityHeaders(request, null, nonce, contentSecurityPolicy)
}

export const config = {
    matcher: [
        '/((?!api|_next/static|_next/image|favicon.ico|manifest.json|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'
    ]
}
