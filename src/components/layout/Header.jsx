'use client'

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { BrandMark, BrandWordmark } from '@/components/branding/Brand'
import { cn } from '@/lib/utils'

// Iconos SVG inline para evitar dependencias
const Icons = {
    Home: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
    ),
    Map: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
        </svg>
    ),
    Alert: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
    ),
    Shop: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
        </svg>
    ),
    User: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
    ),
    Menu: () => (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
    ),
    Close: () => (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
    ),
    Shield: () => (
        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
    ),
    ChartBar: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
    ),
    Check: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
    ),
    Settings: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
    ),
    Logout: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
        </svg>
    ),
    Lock: () => (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
        </svg>
    ),
    Paw: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 21c-1.5 0-2.5-1-3-2s-1.5-2-3-2c-.5 0-1-.5-1-1s.5-1 1-1c2 0 3 1.5 3.5 2.5.5-1 1.5-2.5 3.5-2.5s3 1.5 3.5 2.5c.5-1 1.5-2.5 3.5-2.5.5 0 1 .5 1 1s-.5 1-1 1c-1.5 0-2.5 1-3 2s-1.5 2-3 2z" />
            <circle cx="7" cy="8" r="2" />
            <circle cx="17" cy="8" r="2" />
            <circle cx="10" cy="5" r="1.5" />
            <circle cx="14" cy="5" r="1.5" />
        </svg>
    ),
    Search: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <circle cx="11" cy="11" r="6" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M20 20l-4.35-4.35" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 11l1.5 1.5L13 10" />
        </svg>
    ),
    Pet: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <circle cx="7" cy="7.5" r="1.7" fill="currentColor" stroke="none" />
            <circle cx="11.2" cy="5.6" r="1.7" fill="currentColor" stroke="none" />
            <circle cx="16.9" cy="5.8" r="1.7" fill="currentColor" stroke="none" />
            <circle cx="18.8" cy="10.1" r="1.7" fill="currentColor" stroke="none" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M12.4 11.7c-3 0-5.5 2.2-5.5 4.8 0 1.8 1.4 3 3 3 .9 0 1.8-.3 2.5-.9.7.6 1.6.9 2.5.9 1.7 0 3-1.2 3-3 0-2.6-2.5-4.8-5.5-4.8Z" />
        </svg>
    ),
    Users: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M16 3.13a4 4 0 010 7.75" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 7a4 4 0 11-8 0 4 4 0 018 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M20 21v-2a4 4 0 00-3-3.87" />
        </svg>
    ),
    Megaphone: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 11v2a2 2 0 002 2h2l4 4V5L7 9H5a2 2 0 00-2 2z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 8.5a4.5 4.5 0 010 7" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M17.5 6a8 8 0 010 12" />
        </svg>
    ),
    Wrench: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M14.7 6.3a4 4 0 01-5.66 5.66L3 18v3h3l6.04-6.04a4 4 0 005.66-5.66l-2.12 2.12-3.18-3.18L14.7 6.3z" />
        </svg>
    ),
    Building: () => (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 21h16" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M7 21V7l5-3 5 3v14" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 10h.01M10 13h.01M10 16h.01M14 10h.01M14 13h.01M14 16h.01" />
        </svg>
    ),
}

export { Icons }

export function Header() {
    const pathname = usePathname()
    const router = useRouter()
    const { user, profile, logout, isStaff, loading, ensureServerSession } = useAuth()
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
    const displayName = profile?.nombre || user?.email?.split('@')?.[0] || 'Mi perfil'
    const displayInitial = displayName?.[0]?.toUpperCase() || 'M'
    const canUsePortal = typeof document !== 'undefined'
    const staffHref = profile?.rol === 'moderador_barrio' ? '/moderador' : '/admin'
    const staffLabel = profile?.rol === 'moderador_barrio' ? 'Moderación' : 'Admin'

    const navItems = [
        { href: '/', label: 'Inicio', icon: 'Home', public: true },
        { href: '/mapa', label: 'Mapa', icon: 'Map', public: false },
        { href: '/incidentes', label: 'Incidentes', icon: 'Alert', public: false },
        { href: '/mercado', label: 'Mercado', icon: 'Shop', public: false },
        { href: '/asociacion', label: 'Asociación', icon: 'Users', public: false },
        { href: '/estadisticas', label: 'Estadísticas', icon: 'ChartBar', public: false },
    ]

    if (isStaff) {
        navItems.push({ href: staffHref, label: staffLabel, icon: 'Settings', public: false })
    }

    useEffect(() => {
        if (typeof document === 'undefined') return undefined

        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = mobileMenuOpen ? 'hidden' : previousOverflow

        return () => {
            document.body.style.overflow = previousOverflow
        }
    }, [mobileMenuOpen])

    const handleLogout = async () => {
        setMobileMenuOpen(false)
        await logout()
        router.push('/')
    }

    const handleProtectedNavigation = async (event, href, isMobile = false) => {
        if (!user) return

        event.preventDefault()

        if (isMobile) {
            setMobileMenuOpen(false)
        }

        try {
            await ensureServerSession?.()
        } catch {
            // fall through to client navigation; middleware will decide if the session is valid
        }

        router.push(href)
    }

    const renderNavItem = (item, isMobile = false) => {
        const Icon = Icons[item.icon]
        const isActive = pathname === item.href
        const isLocked = !user && !item.public

        const content = (
            <>
                <Icon />
                <span>{item.label}</span>
                {isLocked && <Icons.Lock />}
            </>
        )

        const baseClasses = isMobile
            ? 'flex items-center gap-3 rounded-2xl px-4 py-3 font-medium transition-all duration-200'
            : 'flex items-center gap-1.5 rounded-full px-2.5 py-2 text-xs font-medium transition-all duration-200 xl:gap-2 xl:px-3 xl:text-[13px] 2xl:px-4 2xl:text-sm'

        if (isLocked) {
            return (
                <div
                    key={item.href}
                    className={cn(
                        baseClasses,
                        isMobile
                            ? 'cursor-not-allowed border border-white/10 bg-dark-900 text-dark-300'
                            : 'cursor-not-allowed text-dark-500 opacity-60'
                    )}
                >
                    {content}
                </div>
            )
        }

        return (
            <Link
                key={item.href}
                href={item.href}
                onClick={(event) => {
                    if (!item.public && user) {
                        void handleProtectedNavigation(event, item.href, isMobile)
                        return
                    }

                    if (isMobile) {
                        setMobileMenuOpen(false)
                    }
                }}
                className={cn(
                    baseClasses,
                    isActive
                        ? 'border border-white/10 bg-white/[0.06] text-dark-50'
                        : 'text-dark-300 hover:bg-white/[0.04] hover:text-dark-50'
                )}
            >
                {content}
            </Link>
        )
    }

    const renderDesktopActions = () => {
        if (user) {
            return (
                <div className="hidden lg:flex items-center gap-2 xl:gap-3">
                    <Link
                        href="/perfil"
                        className="flex items-center gap-2 text-dark-300 hover:text-dark-100 transition-colors"
                    >
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center text-sm font-bold text-white">
                            {displayInitial}
                        </div>
                        <span className="hidden 2xl:block text-sm font-medium">
                            {user && loading && !profile ? 'Cargando...' : displayName}
                        </span>
                    </Link>
                    <button
                        onClick={handleLogout}
                        className="p-2 text-dark-400 hover:text-danger-400 hover:bg-dark-800 rounded-lg transition-all"
                        title="Cerrar sesión"
                    >
                        <Icons.Logout />
                    </button>
                </div>
            )
        }

        return (
            <div className="hidden lg:flex items-center gap-2">
                <Link href="/login" className="btn-ghost text-sm">
                    Entrar
                </Link>
                <Link href="/registro" className="btn-primary text-sm">
                    Registrarse
                </Link>
            </div>
        )
    }

    const header = (
        <header className="page-header relative">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex h-16 items-center gap-3 lg:gap-4 xl:gap-6">
                    <Link
                        href="/"
                        aria-label="Ir al inicio de brillanteseguro.es"
                        className="flex shrink-0 items-center gap-3 pr-1 group lg:pr-2"
                    >
                        <BrandMark className="h-10 transition-transform duration-300 group-hover:-translate-y-0.5" />
                        <BrandWordmark compact className="hidden whitespace-nowrap lg:block" />
                    </Link>

                    <div className="hidden min-w-0 flex-1 overflow-hidden lg:flex">
                        <nav className="flex min-w-full items-center justify-start gap-0.5 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden xl:gap-1 2xl:justify-center">
                            {navItems.map((item) => renderNavItem(item))}
                        </nav>
                    </div>

                    <div className="ml-auto flex shrink-0 items-center gap-3">
                        {user ? (
                            <Link
                                href="/perfil"
                                className="lg:hidden flex items-center gap-2 text-dark-300 hover:text-dark-100 transition-colors"
                                aria-label="Ir a mi perfil"
                            >
                                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center text-sm font-bold text-white">
                                    {displayInitial}
                                </div>
                            </Link>
                        ) : (
                            <div className="flex items-center gap-2 lg:hidden">
                                <Link
                                    href="/login"
                                    className="rounded-full px-3 py-2 text-xs font-medium text-dark-300 transition-all duration-200 hover:bg-white/[0.04] hover:text-dark-50"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    Entrar
                                </Link>
                                <Link
                                    href="/registro"
                                    className="rounded-full bg-primary-500 px-3 py-2 text-xs font-semibold text-white transition-all duration-200 hover:bg-primary-400"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    Registrarse
                                </Link>
                            </div>
                        )}

                        <button
                            type="button"
                            className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] p-2 text-dark-200 transition-all duration-200 hover:border-white/20 hover:bg-white/[0.06] lg:hidden"
                            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
                            aria-expanded={mobileMenuOpen}
                            aria-controls="mobile-menu"
                            onClick={() => setMobileMenuOpen((current) => !current)}
                        >
                            {mobileMenuOpen ? <Icons.Close /> : <Icons.Menu />}
                        </button>

                        {renderDesktopActions()}
                    </div>
                </div>
            </div>

        </header>
    )

    const mobileMenu = mobileMenuOpen && canUsePortal
        ? createPortal(
            <>
                <button
                    type="button"
                    aria-label="Cerrar menú"
                    className="fixed inset-0 z-[70] bg-dark-950/78 lg:hidden"
                    onClick={() => setMobileMenuOpen(false)}
                />
                <div
                    id="mobile-menu"
                    className="fixed inset-x-0 top-16 bottom-0 z-[80] overflow-y-auto bg-dark-950 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 shadow-2xl shadow-dark-950/80 lg:hidden"
                >
                    <nav aria-label="Menú principal móvil" className="space-y-2">
                        {navItems.map((item) => renderNavItem(item, true))}
                    </nav>

                    {user && (
                        <div className="mt-6 rounded-3xl border border-white/10 bg-dark-900/45 p-4">
                            <Link
                                href="/perfil"
                                onClick={() => setMobileMenuOpen(false)}
                                className="flex items-center gap-3 rounded-2xl px-4 py-3 text-dark-100 transition-all duration-200 hover:bg-white/[0.04]"
                            >
                                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-primary-500 to-accent-500 text-sm font-bold text-white">
                                    {displayInitial}
                                </div>
                                <div>
                                    <p className="font-medium">{displayName}</p>
                                    <p className="text-sm text-dark-400">Abrir perfil</p>
                                </div>
                            </Link>

                            <button
                                type="button"
                                onClick={handleLogout}
                                className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 px-4 py-3 text-dark-200 transition-all duration-200 hover:border-danger-500/30 hover:bg-danger-500/10 hover:text-danger-200"
                            >
                                <Icons.Logout />
                                <span>Cerrar sesión</span>
                            </button>
                        </div>
                    )}
                </div>
            </>,
            document.body
        )
        : null

    return (
        <>
            {header}
            {mobileMenu}
        </>
    )
}

export function BottomNav() {
    return null
}
