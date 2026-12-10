'use client'

import { useState, useEffect, useRef, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { DataProtectionNotice } from '@/components/legal/DataProtectionNotice'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { BrandLockup, BrandMark } from '@/components/branding/Brand'
import { Header, BottomNav, Icons } from '@/components/layout/Header'
import { Input, Select, Textarea } from '@/components/ui/FormFields'
import TutorialOverlay from '@/components/tutorial/TutorialOverlay'
import { Alert, Modal, Spinner } from '@/components/ui/Common'
import { createSuggestion, getHomeSnapshot, getMySuggestions, getUltimoChecklist, markTutorialSeen } from '@/lib/supabase'
import { HOME_TUTORIAL_VERSION } from '@/lib/utils'

// Animation variants
const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 }
}

const stagger = {
    visible: {
        transition: {
            staggerChildren: 0.1
        }
    }
}

const noopSubscribe = () => () => {}

// Quick action cards for logged-in users
const quickActions = [
    {
        href: '/mapa',
        title: 'Mapa del barrio',
        description: 'Explora incidentes y patrones por zona',
        icon: 'Map',
        color: 'from-primary-500 to-primary-700',
        bgColor: 'bg-primary-500/10',
        borderColor: 'border-primary-500/20'
    },
    {
        href: '/incidentes?seccion=seguridad',
        title: 'Alertas de seguridad',
        description: 'Robos, intrusiones y avisos relevantes',
        icon: 'Alert',
        color: 'from-danger-500 to-accent-500',
        bgColor: 'bg-red-500/10',
        borderColor: 'border-red-500/20'
    },
    {
        href: '/incidentes?seccion=timos',
        title: 'Tablón de Timos',
        description: 'Fraudes, mensajes dudosos y suplantaciones',
        icon: 'Megaphone',
        color: 'from-warning-500 to-accent-500',
        bgColor: 'bg-warning-500/10',
        borderColor: 'border-warning-500/20'
    },
    {
        href: '/incidentes?seccion=publica',
        title: 'Incidencias públicas',
        description: 'Averías, alumbrado y zonas comunes',
        icon: 'Building',
        color: 'from-dark-500 to-dark-700',
        bgColor: 'bg-amber-500/10',
        borderColor: 'border-amber-500/20'
    },
    {
        href: '/incidentes?seccion=mascotas',
        title: 'Alertas de mascotas',
        description: 'Busca, reporta y sigue avisos cercanos',
        icon: 'Pet',
        color: 'from-success-500 to-primary-500',
        bgColor: 'bg-success-500/10',
        borderColor: 'border-success-500/20'
    },
    {
        href: '/mercado',
        title: 'Mercado Vecinal',
        description: 'Compra, vende o presta entre vecinos',
        icon: 'Shop',
        color: 'from-accent-500 to-primary-500',
        bgColor: 'bg-accent-500/10',
        borderColor: 'border-accent-500/20'
    },
    {
        href: '/asociacion',
        title: 'Asociación',
        description: 'Alta, seguimiento y descarga de tu solicitud',
        icon: 'Users',
        color: 'from-primary-500 to-accent-500',
        bgColor: 'bg-sky-500/10',
        borderColor: 'border-sky-500/20'
    },
]

// Feature highlights for landing
const features = [
    {
        icon: 'Map',
        eyebrow: 'Mapa',
        title: 'Mapa del barrio',
        description: 'Ubica por zonas incidentes, timos, incidencias públicas y mascotas.'
    },
    {
        icon: 'Alert',
        eyebrow: 'Avisos',
        title: 'Avisos que sí importan',
        description: 'Seguridad, fraudes y vía pública sin perderte en chats.'
    },
    {
        icon: 'ChartBar',
        eyebrow: 'Control',
        title: 'Estadísticas',
        description: 'Compara periodos y detecta patrones con más contexto.'
    },
    {
        icon: 'Shop',
        eyebrow: 'Comunidad',
        title: 'Herramientas vecinales',
        description: 'Mercado, checklist y buzón para resolver el día a día.'
    },
]

const suggestionTypeOptions = [
    { value: 'mejora', label: 'Mejora' },
    { value: 'problema', label: 'Problema' },
    { value: 'idea', label: 'Idea' }
]

const suggestionStatusMeta = {
    pendiente: { label: 'Pendiente', className: 'badge-gray' },
    en_revision: { label: 'En revision', className: 'badge-warning' },
    solucionada: { label: 'Solucionada', className: 'badge-success' }
}

const checklistStatusMeta = {
    alta: {
        label: 'Seguridad alta',
        badgeClass: 'badge-success',
        cardClass: 'border-success-500/20 bg-success-500/10'
    },
    media: {
        label: 'Seguridad media',
        badgeClass: 'badge-warning',
        cardClass: 'border-warning-500/20 bg-warning-500/10'
    },
    baja: {
        label: 'Seguridad baja',
        badgeClass: 'badge-danger',
        cardClass: 'border-danger-500/20 bg-danger-500/10'
    },
    pendiente: {
        label: 'Checklist pendiente',
        badgeClass: 'badge-gray',
        cardClass: 'border-primary-500/20 bg-primary-500/8'
    }
}

function getSecurityLevelFromExposure(exposureLevel) {
    if (exposureLevel === 'bajo') return 'alta'
    if (exposureLevel === 'medio') return 'media'
    if (exposureLevel === 'alto') return 'baja'
    return 'pendiente'
}

function HeroPanel() {
    return (
        <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.55 }}
            className="relative mx-auto w-full max-w-lg"
        >
            <div className="absolute inset-0 rounded-[2rem] bg-accent-500/10 blur-3xl" />
            <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.04] px-5 pb-6 pt-7 shadow-[0_40px_100px_-54px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:px-6 sm:pb-7 sm:pt-8 lg:px-7 lg:pb-8 lg:pt-10">
                <div className="pointer-events-none absolute inset-x-5 top-5 h-[12rem] rounded-t-[8.5rem] border border-white/10 bg-gradient-to-b from-white/[0.08] to-transparent sm:inset-x-8 sm:top-6 sm:h-44 sm:rounded-t-[9rem]" />

                <div className="relative grid min-h-[12rem] place-items-center sm:flex sm:min-h-0 sm:items-center sm:justify-center lg:mt-0">
                    <div className="w-full max-w-[17.5rem] text-center sm:max-w-none lg:translate-y-3">
                        <p className="text-[11px] uppercase tracking-[0.24em] text-accent-200 sm:text-xs sm:tracking-[0.28em]">
                            El Brillante · Córdoba
                        </p>
                        <h2 className="mx-auto mt-3 max-w-[13.25rem] font-display text-[1.95rem] leading-[1.02] text-dark-50 sm:max-w-none sm:text-3xl">
                            El barrio, mejor conectado.
                        </h2>
                        <p className="mx-auto mt-3 max-w-[17.25rem] text-[13px] leading-6 text-dark-300 sm:max-w-[22rem] sm:text-sm sm:leading-7 lg:hidden">
                            Consulta qué pasa y dónde pasa, sin perderte entre chats ni avisos.
                        </p>
                        <p className="mx-auto mt-4 hidden max-w-md text-sm leading-7 text-dark-300 lg:block">
                            Consulta qué pasa, dónde pasa y qué puedes hacer sin saltar entre chats, mensajes y avisos sueltos.
                        </p>
                    </div>
                </div>

                <div className="relative mt-7 grid gap-3 sm:mt-8 sm:grid-cols-2">
                    {features.map((feature) => {
                        const Icon = Icons[feature.icon]

                        return (
                        <div
                            key={feature.title}
                            className="rounded-[1.4rem] border border-white/10 bg-dark-950/55 px-4 py-5 text-center sm:px-5"
                        >
                            <div className="flex flex-col items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-accent-300">
                                    <Icon />
                                </div>
                                <div className="mx-auto max-w-[14.75rem] sm:max-w-[16.5rem]">
                                    <p className="text-sm uppercase tracking-[0.18em] text-accent-200">{feature.eyebrow}</p>
                                    <p className="mt-1 text-sm font-semibold text-dark-100">{feature.title}</p>
                                    <p className="mt-2 text-xs leading-6 text-dark-400">{feature.description}</p>
                                </div>
                            </div>
                        </div>
                        )
                    })}
                </div>

            </div>
        </motion.div>
    )
}

function LandingPage() {
    return (
        <div className="min-h-screen overflow-hidden bg-dark-950">
            <Header />

            <main className="relative">
                <section className="relative overflow-hidden pb-20 pt-12 sm:pb-24 sm:pt-20">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.04),transparent_52%)] opacity-60" />

                    <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)] lg:px-8">
                        <motion.div
                            initial="hidden"
                            animate="visible"
                            variants={stagger}
                            className="max-w-2xl"
                        >
                            <motion.span variants={fadeInUp} className="section-kicker mb-6">
                                El Brillante · comunidad vecinal
                            </motion.span>

                            <motion.h1
                                variants={fadeInUp}
                                className="mb-6 font-display text-5xl leading-[0.94] text-dark-50 sm:text-6xl lg:text-7xl"
                            >
                                El Brillante,
                                <span className="text-gradient"> de un vistazo.</span>
                            </motion.h1>

                            <motion.p
                                variants={fadeInUp}
                                className="mb-10 max-w-xl text-lg leading-8 text-dark-300 sm:text-xl"
                            >
                                <span className="text-dark-50">brillanteseguro.es</span> reúne mapa, alertas de
                                seguridad, timos, incidencias públicas, mascotas, estadísticas, mercado vecinal,
                                checklist y sugerencias. Lo que importa del barrio, ordenado y sin relleno.
                            </motion.p>
                        </motion.div>

                        <HeroPanel />
                    </div>
                </section>

                <div className="mx-auto mt-8 max-w-5xl px-4"><DataProtectionNotice /></div>
            </main>

            {/* Footer */}
            <footer className="border-t border-white/10 bg-dark-950/70 py-10">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                        <>
                            <BrandLockup compact className="md:hidden" />
                            <BrandMark className="hidden h-8 md:inline-flex" />
                        </>

                        <div className="flex items-center gap-6 text-sm">
                            <Link href="/aviso-legal" className="text-dark-400 hover:text-dark-200 transition-colors">
                                Aviso legal
                            </Link>
                            <Link href="/privacidad" className="text-dark-400 hover:text-dark-200 transition-colors">
                                Privacidad
                            </Link>
                            <Link href="/cookies" className="text-dark-400 hover:text-dark-200 transition-colors">
                                Cookies
                            </Link>
                            <Link href="/terminos" className="text-dark-400 hover:text-dark-200 transition-colors">
                                Términos
                            </Link>
                            <span className="text-dark-500">
                                © {new Date().getFullYear()} brillanteseguro.es
                            </span>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    )
}

const EMPTY_HOME_SNAPSHOT = {
    suggestions: [],
    checklist: {
        answersCount: 0,
        level: null,
        savedAt: null
    },
    tutorialVersionSeen: 0,
    tutorialSeenAt: null
}

const TUTORIAL_SUGGESTION_DRAFT = {
    tipo: 'idea',
    titulo: 'Atajos de filtros en el mapa',
    mensaje: 'Ejemplo de mensaje: proponer botones rápidos para ver robos o incidencias públicas en un toque.'
}

function SuggestionsSection({ initialItems = [], loading = false, tutorialMode = false, sectionRef = null }) {
    const { user } = useAuth()
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState(null)
    const [success, setSuccess] = useState(false)
    const [items, setItems] = useState(initialItems)
    const [formData, setFormData] = useState({
        tipo: 'mejora',
        titulo: '',
        mensaje: ''
    })

    useEffect(() => {
        setItems(initialItems)
    }, [initialItems])

    useEffect(() => {
        setFormData(tutorialMode ? TUTORIAL_SUGGESTION_DRAFT : {
            tipo: 'mejora',
            titulo: '',
            mensaje: ''
        })
    }, [tutorialMode])

    const handleChange = (event) => {
        if (tutorialMode) return
        const { name, value } = event.target
        setFormData(prev => ({ ...prev, [name]: value }))
        setSuccess(false)
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        if (!user?.id || tutorialMode) return

        setSaving(true)
        setError(null)

        try {
            const createdSuggestion = await createSuggestion({
                usuario_id: user.id,
                tipo: formData.tipo,
                titulo: formData.titulo,
                mensaje: formData.mensaje
            })

            setItems(prev => [createdSuggestion, ...prev].slice(0, 10))
            setFormData({ tipo: 'mejora', titulo: '', mensaje: '' })
            setSuccess(true)
        } catch (err) {
            console.error('Error creating suggestion:', err)
            setError(err?.message || 'No se pudo enviar tu mensaje')
        } finally {
            setSaving(false)
        }
    }

    return (
        <motion.section
            ref={sectionRef}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="mt-8 scroll-mt-24 grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(320px,0.95fr)]"
        >
            <div className="card">
                <span className="section-kicker mb-4">Buzon de sugerencias</span>
                <h2 className="text-2xl font-display text-dark-50">Ayuda a mejorar el portal</h2>
                <p className="mt-3 text-sm leading-6 text-dark-300">
                    Escribe una mejora, una incidencia de la web o una idea para la comunidad del Brillante.
                    Lo revisa el equipo administrador desde su panel.
                </p>

                {error && <Alert type="error" onClose={() => setError(null)} className="mt-4">{error}</Alert>}
                {success && <Alert type="success" onClose={() => setSuccess(false)} className="mt-4">Tu mensaje se ha enviado correctamente.</Alert>}
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                    <Select
                        label="Tipo"
                        name="tipo"
                        value={formData.tipo}
                        onChange={handleChange}
                        disabled={tutorialMode}
                        options={suggestionTypeOptions}
                    />
                    <Input
                        label="Asunto"
                        name="titulo"
                        value={formData.titulo}
                        onChange={handleChange}
                        disabled={tutorialMode}
                        placeholder="Resumen breve"
                        maxLength={120}
                        required
                    />
                    <Textarea
                        label="Mensaje"
                        name="mensaje"
                        value={formData.mensaje}
                        onChange={handleChange}
                        disabled={tutorialMode}
                        placeholder="Cuenta la mejora o el problema con claridad"
                        rows={5}
                        maxLength={1500}
                        required
                    />
                    <DataProtectionNotice inbox />
                    <button type="submit" disabled={tutorialMode || saving} className="btn-primary w-full sm:w-auto">
                        {saving ? <Spinner size="sm" /> : 'Enviar al buzon'}
                    </button>
                </form>
            </div>

            <div className="card">
                <span className="section-kicker mb-4">Seguimiento</span>
                <h3 className="text-xl font-semibold text-dark-50">Tus mensajes recientes</h3>

                {loading ? (
                    <div className="flex items-center justify-center py-12">
                        <Spinner size="lg" />
                    </div>
                ) : items.length === 0 ? (
                    <p className="mt-6 text-sm text-dark-400">
                        Aun no has enviado sugerencias. Si ves algo mejorable en la web, este es el sitio.
                    </p>
                ) : (
                    <div className="mt-6 space-y-4">
                        {items.map((item) => {
                            const statusMeta = suggestionStatusMeta[item.estado] || suggestionStatusMeta.pendiente

                            return (
                                <div key={item.id} className="rounded-2xl border border-white/10 bg-dark-900/45 p-4">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className={`badge ${statusMeta.className}`}>{statusMeta.label}</span>
                                        <span className="text-xs uppercase tracking-[0.18em] text-dark-500">{item.tipo}</span>
                                    </div>
                                    <h4 className="mt-3 text-sm font-semibold text-dark-100">{item.titulo}</h4>
                                    <p className="mt-2 text-sm leading-6 text-dark-300">{item.mensaje}</p>
                                    {item.respuesta_admin && (
                                        <div className="mt-4 rounded-xl border border-primary-500/20 bg-primary-500/10 px-4 py-3">
                                            <p className="text-xs uppercase tracking-[0.18em] text-primary-300">Respuesta del administrador</p>
                                            <p className="mt-2 text-sm leading-6 text-dark-200">{item.respuesta_admin}</p>
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
        </motion.section>
    )
}

function ChecklistQuickActionCard({ summary, loading = false }) {
    const answersCount = Number(summary?.answersCount) || 0
    const securityLevel = answersCount > 0
        ? getSecurityLevelFromExposure(summary?.level)
        : 'pendiente'
    const statusMeta = checklistStatusMeta[securityLevel] || checklistStatusMeta.pendiente
    const statusDescription = loading
        ? 'Recuperando tu progreso actual.'
        : answersCount > 0
            ? `${answersCount} respuestas guardadas en tu último checklist.`
            : 'Aún no has guardado ningún checklist.'

    return (
        <motion.div variants={fadeInUp} className="h-full lg:col-span-2">
            <Link
                href="/checklist"
                className={`block h-full min-h-[7.1rem] !p-4 sm:!p-5 card-hover ${statusMeta.cardClass} border group`}
            >
                <div className="flex h-full items-start justify-start gap-3 lg:items-center lg:justify-center">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-success-500 to-primary-500 text-dark-50 shadow-lg sm:h-11 sm:w-11">
                        <Icons.Check />
                    </div>
                    <div className="flex min-h-full flex-1 flex-col lg:justify-center">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-dark-100 transition-colors group-hover:text-primary-400 sm:text-base">
                                Checklist de seguridad
                            </h3>
                            <span className={`badge ${loading ? 'badge-gray' : statusMeta.badgeClass}`}>
                                {loading ? 'Cargando' : statusMeta.label}
                            </span>
                        </div>
                        <p className="mt-1 text-xs leading-5 text-dark-400 sm:text-sm">
                            Evalúa vivienda, portal y hábitos esenciales en unos minutos.
                        </p>
                        <p className="mt-2 text-xs text-dark-300">{statusDescription}</p>
                    </div>
                </div>
            </Link>
        </motion.div>
    )
}

function DashboardPage({ accessDenied }) {
    const router = useRouter()
    const searchParams = useSearchParams()
    const { profile, user, refreshProfile } = useAuth()
    const displayName = profile?.nombre || user?.email?.split('@')?.[0] || 'vecino'
    const tutorialStep = searchParams.get('tutorial')
    const isDashboardTutorial = tutorialStep === 'dashboard'
    const isBuzonTutorial = tutorialStep === 'buzon'
    const [homeSnapshot, setHomeSnapshot] = useState(EMPTY_HOME_SNAPSHOT)
    const [snapshotLoading, setSnapshotLoading] = useState(true)
    const [snapshotError, setSnapshotError] = useState(null)
    const [showTutorialPrompt, setShowTutorialPrompt] = useState(false)
    const [tutorialSaving, setTutorialSaving] = useState(false)
    const suggestionsSectionRef = useRef(null)

    useEffect(() => {
        let cancelled = false

        async function loadSnapshot() {
            if (!user?.id) {
                if (!cancelled) {
                    setHomeSnapshot(EMPTY_HOME_SNAPSHOT)
                    setSnapshotLoading(false)
                }
                return
            }

            try {
                setSnapshotLoading(true)
                setSnapshotError(null)
                const snapshot = await getHomeSnapshot(user.id)
                if (!cancelled) {
                    setHomeSnapshot({
                        ...EMPTY_HOME_SNAPSHOT,
                        ...snapshot
                    })
                }
            } catch (err) {
                console.error('Error loading home snapshot:', err)

                try {
                    const [suggestions, latestChecklist] = await Promise.all([
                        getMySuggestions(user.id),
                        getUltimoChecklist(user.id)
                    ])

                    if (!cancelled) {
                        const answersCount = latestChecklist?.datos_json && typeof latestChecklist.datos_json === 'object'
                            ? Object.keys(latestChecklist.datos_json).length
                            : 0

                        setHomeSnapshot({
                            suggestions: suggestions || [],
                            checklist: latestChecklist
                                ? {
                                    id: latestChecklist.id,
                                    level: latestChecklist.nivel_exposicion_calculado || null,
                                    answersCount,
                                    savedAt: latestChecklist.fecha_respuesta || null
                                }
                                : { answersCount: 0, level: null, savedAt: null },
                            tutorialVersionSeen: Number(profile?.tutorial_version_seen) || 0,
                            tutorialSeenAt: profile?.tutorial_seen_at || null
                        })
                        setSnapshotError(null)
                    }
                } catch (fallbackError) {
                    console.error('Error loading fallback home snapshot:', fallbackError)
                    if (!cancelled) {
                        setSnapshotError('No se pudo cargar el resumen del panel principal.')
                        setHomeSnapshot(EMPTY_HOME_SNAPSHOT)
                    }
                }
            } finally {
                if (!cancelled) {
                    setSnapshotLoading(false)
                }
            }
        }

        loadSnapshot()

        return () => {
            cancelled = true
        }
    }, [profile?.tutorial_seen_at, profile?.tutorial_version_seen, user?.id])

    useEffect(() => {
        if (snapshotLoading || isDashboardTutorial || isBuzonTutorial) {
            return
        }

        setShowTutorialPrompt(homeSnapshot.tutorialVersionSeen < HOME_TUTORIAL_VERSION)
    }, [homeSnapshot.tutorialVersionSeen, isBuzonTutorial, isDashboardTutorial, snapshotLoading])

    useEffect(() => {
        if (!isBuzonTutorial) return

        const timeoutId = setTimeout(() => {
            suggestionsSectionRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            })
        }, 150)

        return () => clearTimeout(timeoutId)
    }, [isBuzonTutorial, snapshotLoading])

    const persistTutorialSeen = async () => {
        if (!user?.id) return

        setTutorialSaving(true)

        try {
            await markTutorialSeen(user.id, HOME_TUTORIAL_VERSION)
            await refreshProfile?.()
            setHomeSnapshot((prev) => ({
                ...prev,
                tutorialVersionSeen: HOME_TUTORIAL_VERSION,
                tutorialSeenAt: new Date().toISOString()
            }))
        } finally {
            setTutorialSaving(false)
        }
    }

    const handleSkipTutorial = async () => {
        try {
            await persistTutorialSeen()
        } catch (err) {
            console.error('Error skipping tutorial:', err)
        } finally {
            setShowTutorialPrompt(false)
        }
    }

    const handleStartTutorial = () => {
        setShowTutorialPrompt(false)
        router.push('/?tutorial=dashboard')
    }

    const handleCloseTutorial = async () => {
        try {
            await persistTutorialSeen()
        } catch (err) {
            console.error('Error closing tutorial:', err)
        } finally {
            router.replace('/')
        }
    }

    return (
        <div className="page-container">
            <Header />

            <main className="page-content">
                {accessDenied && (
                    <Alert type="warning" className="mb-6">
                        No tienes permisos para acceder al panel de administración.
                    </Alert>
                )}

                {snapshotError && (
                    <Alert type="error" onClose={() => setSnapshotError(null)} className="mb-6">
                        {snapshotError}
                    </Alert>
                )}

                {/* Welcome */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-8"
                >
                    <h1 className="text-2xl sm:text-3xl font-bold text-dark-100 mb-2">
                        ¡Hola, {displayName}! 👋
                    </h1>
                    <p className="text-dark-400">
                        Aquí tienes un resumen de la actividad en tu barrio
                    </p>
                </motion.div>

                <DashboardQuickActions checklistSummary={homeSnapshot.checklist} checklistLoading={snapshotLoading} />

                <SuggestionsSection
                    initialItems={homeSnapshot.suggestions}
                    loading={snapshotLoading}
                    tutorialMode={isBuzonTutorial}
                    sectionRef={suggestionsSectionRef}
                />
                <div className="mx-auto mt-8 max-w-5xl px-4"><DataProtectionNotice /></div>
            </main>

            <Modal
                isOpen={showTutorialPrompt}
                onClose={() => {
                    if (!tutorialSaving) {
                        setShowTutorialPrompt(false)
                    }
                }}
                title="Tutorial rápido de bienvenida"
                size="md"
            >
                <p className="text-sm leading-6 text-dark-300">
                    Puedes hacer un recorrido corto para ver mapa, creación de avisos, mercado, estadísticas, checklist y buzón sin generar contenido real.
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                    <button type="button" onClick={handleStartTutorial} className="btn-primary flex-1">
                        Empezar
                    </button>
                    <button type="button" onClick={handleSkipTutorial} disabled={tutorialSaving} className="btn-secondary flex-1">
                        {tutorialSaving ? 'Guardando...' : 'Omitir'}
                    </button>
                </div>
            </Modal>

            {isDashboardTutorial && (
                <TutorialOverlay
                    badge="Tutorial rápido"
                    title="Este es tu panel principal"
                    description="Desde aquí entras al mapa, alertas, mercado, checklist de seguridad y buzón de sugerencias. La guía recorre cada sección una vez para que entiendas cómo funciona la web."
                    step={1}
                    totalSteps={8}
                    nextHref="/mapa?tutorial=mapa"
                    onClose={handleCloseTutorial}
                />
            )}

            {isBuzonTutorial && (
                <TutorialOverlay
                    badge="Tutorial rápido"
                    title="Buzón y seguimiento"
                    description="Aquí enviarías mejoras o problemas de la web y verías respuestas del equipo. También puedes comprobar el estado y la respuesta de cada mensaje sin salir del panel."
                    step={8}
                    totalSteps={8}
                    previousHref="/asociacion/alta?tutorial=inscripcion"
                    finishLabel="Terminar tutorial"
                    onFinish={handleCloseTutorial}
                    onClose={handleCloseTutorial}
                />
            )}

            <BottomNav />
        </div>
    )
}

function DashboardQuickActions({ checklistSummary, checklistLoading }) {
    const router = useRouter()
    const { ensureServerSession } = useAuth()

    return (
        <motion.div
            initial="hidden"
            animate="visible"
            variants={stagger}
            className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
            {quickActions.map((action) => {
                const Icon = Icons[action.icon]

                return (
                    <motion.div key={action.href} variants={fadeInUp} className="h-full">
                        <Link
                            href={action.href}
                            onClick={async (event) => {
                                event.preventDefault()

                                try {
                                    await ensureServerSession?.()
                                } catch {
                                    // continue with navigation; protected routes will validate on the server
                                }

                                router.push(action.href)
                            }}
                            className={`block h-full min-h-[7.1rem] !p-4 sm:!p-5 card-hover ${action.bgColor} ${action.borderColor} border group`}
                        >
                            <div className="flex h-full items-start justify-start gap-3 lg:items-center lg:justify-center">
                                <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${action.color} text-dark-50 shadow-lg sm:h-11 sm:w-11`}>
                                    <Icon />
                                </div>
                                <div className="flex-1 lg:flex lg:flex-col lg:justify-center">
                                    <h3 className="text-sm font-semibold text-dark-100 transition-colors group-hover:text-primary-400 sm:text-base">
                                        {action.title}
                                    </h3>
                                    <p className="mt-1 text-xs leading-5 text-dark-400 sm:text-sm">
                                        {action.description}
                                    </p>
                                </div>
                            </div>
                        </Link>
                    </motion.div>
                )
            })}
            <ChecklistQuickActionCard summary={checklistSummary} loading={checklistLoading} />
        </motion.div>
    )
}

export default function HomePageClient({ accessDenied = false }) {
    const { user, loading } = useAuth()
    const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)

    if (!mounted) {
        return <LandingPage />
    }

    if (loading) {
        return (
            <div className="min-h-screen bg-dark-950 flex items-center justify-center">
                <Spinner size="xl" />
            </div>
        )
    }

    return user ? <DashboardPage accessDenied={accessDenied} /> : <LandingPage />
}
