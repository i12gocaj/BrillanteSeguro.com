'use client'

import { useState, useEffect } from 'react'
import dynamic from 'next/dynamic'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Header, BottomNav } from '@/components/layout/Header'
import { Spinner } from '@/components/ui/Common'
import TutorialOverlay from '@/components/tutorial/TutorialOverlay'
import { markTutorialSeen } from '@/lib/supabase'
import {
    HOME_TUTORIAL_VERSION,
    formatDateShort,
    getCurrentAppPath,
    getLoginRedirectUrl
} from '@/lib/utils'

const QUICK_FILTERS = [
    { id: 'all', label: 'Todo' },
    { id: '7d', label: '7D', days: 7 },
    { id: '30d', label: '30D', days: 30 },
    { id: '3m', label: '3M', days: 90 }
]

const EMPTY_STATS = {
    metrics: {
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
    },
    statsSeguridad: [],
    statsPublicas: [],
    statsTimos: [],
    statsFranja: [],
    statsMascotas: [],
    statsMercadoCategorias: [],
    statsMercadoOperaciones: [],
    statsProfesionalesCategorias: []
}

const EstadisticasCharts = dynamic(
    () => import('@/components/estadisticas/EstadisticasCharts'),
    {
        ssr: false,
        loading: () => (
            <div className="space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-8 gap-4">
                    {Array.from({ length: 8 }).map((_, index) => (
                        <div key={index} className="rounded-2xl border border-dark-700/50 bg-dark-900/60 p-6 animate-pulse">
                            <div className="h-3 w-24 bg-dark-700 rounded mb-4" />
                            <div className="h-10 w-16 bg-dark-700 rounded mb-3" />
                            <div className="h-3 w-20 bg-dark-800 rounded" />
                        </div>
                    ))}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {Array.from({ length: 6 }).map((_, index) => (
                        <div key={index} className="card p-6 bg-dark-900/70 border-dark-700/50 animate-pulse">
                            <div className="h-5 w-40 bg-dark-700 rounded mb-6" />
                            <div className="h-[220px] bg-dark-800 rounded-xl" />
                        </div>
                    ))}
                </div>
            </div>
        )
    }
)

export default function EstadisticasPage() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const { user, loading: authLoading } = useAuth()
    const [loading, setLoading] = useState(true)
    const [stats, setStats] = useState(EMPTY_STATS)
    const [fechaInicio, setFechaInicio] = useState('')
    const [fechaFin, setFechaFin] = useState('')
    const [selectedQuickFilter, setSelectedQuickFilter] = useState('all')

    const [debouncedFechaInicio, setDebouncedFechaInicio] = useState('')
    const [debouncedFechaFin, setDebouncedFechaFin] = useState('')
    const tutorialMode = searchParams.get('tutorial') === 'estadisticas'

    // Debounce effect
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedFechaInicio(fechaInicio)
            setDebouncedFechaFin(fechaFin)
        }, 800)

        return () => clearTimeout(timer)
    }, [fechaInicio, fechaFin])


    useEffect(() => {
        let isMounted = true

        if (!authLoading && !user) {
            router.replace(getLoginRedirectUrl(getCurrentAppPath()))
            return
        }

        async function loadData() {
            try {
                if (isMounted) setLoading(true)

                // Timeout de 15 segundos
                const timeoutPromise = new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Timeout')), 15000)
                )

                const params = new URLSearchParams()
                if (debouncedFechaInicio) params.set('fechaInicio', debouncedFechaInicio)
                if (debouncedFechaFin) params.set('fechaFin', debouncedFechaFin)

                const dataPromise = fetch(`/api/estadisticas${params.toString() ? `?${params.toString()}` : ''}`, {
                    credentials: 'same-origin',
                    cache: 'no-store'
                }).then(async (response) => {
                    if (!response.ok) {
                        throw new Error('No se pudieron cargar las estadísticas')
                    }

                    return response.json()
                })

                const nextStats = await Promise.race([dataPromise, timeoutPromise])

                if (isMounted) {
                    setStats({
                        ...EMPTY_STATS,
                        ...nextStats
                    })
                }
            } catch (err) {
                console.error('Error loading stats:', err)
                if (isMounted) {
                    setStats(EMPTY_STATS)
                }
            } finally {
                if (isMounted) setLoading(false)
            }
        }

        if (!authLoading && user) loadData()

        return () => { isMounted = false }
    }, [user, authLoading, debouncedFechaInicio, debouncedFechaFin, router])

    const applyQuickFilter = (filter) => {
        setSelectedQuickFilter(filter.id)

        if (!filter.days) {
            setFechaInicio('')
            setFechaFin('')
            return
        }

        const end = new Date()
        const start = new Date()
        start.setDate(end.getDate() - (filter.days - 1))
        setFechaInicio(start.toISOString().split('T')[0])
        setFechaFin(end.toISOString().split('T')[0])
    }

    const handleCloseTutorial = async () => {
        try {
            if (user?.id) {
                await markTutorialSeen(user.id, HOME_TUTORIAL_VERSION)
            }
        } catch (tutorialError) {
            console.error('Error finishing statistics tutorial:', tutorialError)
        } finally {
            router.replace('/')
        }
    }

    if (authLoading || !user) return <div className="min-h-screen bg-dark-950 flex items-center justify-center"><Spinner size="xl" /></div>

    return (
        <div className="page-container">
            <Header />

            <main className="page-content">
                <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4"
                >
                    <div>
                        <h1 className="text-3xl md:text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-white via-dark-200 to-dark-400">
                            Estadísticas del Barrio
                        </h1>
                        <p className="text-dark-400 mt-2">Análisis en tiempo real de seguridad, convivencia y actividad vecinal</p>
                    </div>

                    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }} className="flex flex-col sm:flex-row gap-4 items-end sm:items-center">
                        {/* Quick Filters */}
                        <div className="flex bg-dark-800/50 p-1 rounded-xl border border-dark-700">
                            {QUICK_FILTERS.map((period) => (
                                <button
                                    key={period.id}
                                    onClick={() => applyQuickFilter(period)}
                                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${selectedQuickFilter === period.id
                                        ? 'bg-dark-700 text-white'
                                        : 'text-dark-400 hover:text-white hover:bg-dark-700'
                                        }`}
                                >
                                    {period.label}
                                </button>
                            ))}
                        </div>

                        <div className="flex gap-2 items-center">
                            {selectedQuickFilter === 'all' ? (
                                <div className="flex items-center gap-2 bg-dark-800/50 px-3 py-1.5 rounded-xl border border-dark-700 text-xs text-dark-300">
                                    <span>Histórico completo</span>
                                </div>
                            ) : (
                                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-2 bg-dark-800/50 px-3 py-1.5 rounded-xl border border-dark-700 text-xs text-dark-300">
                                    <span>{fechaInicio && formatDateShort(fechaInicio)}</span>
                                    {fechaInicio && fechaFin && <span>→</span>}
                                    <span>{fechaFin && formatDateShort(fechaFin)}</span>
                                    <button onClick={() => applyQuickFilter(QUICK_FILTERS[0])} className="hover:text-white ml-2">×</button>
                                </motion.div>
                            )}
                        </div>
                    </motion.div>
                </motion.div>

                {loading ? (
                    <div className="flex items-center justify-center py-32"><Spinner size="lg" /></div>
                ) : (
                    <EstadisticasCharts
                        metrics={stats.metrics}
                        statsSeguridad={stats.statsSeguridad}
                        statsPublicas={stats.statsPublicas}
                        statsTimos={stats.statsTimos}
                        statsFranja={stats.statsFranja}
                        statsMascotas={stats.statsMascotas}
                        statsMercadoCategorias={stats.statsMercadoCategorias}
                        statsMercadoOperaciones={stats.statsMercadoOperaciones}
                        statsProfesionalesCategorias={stats.statsProfesionalesCategorias}
                    />
                )}
            </main>

            <BottomNav />

            {tutorialMode && (
                <TutorialOverlay
                    badge="Tutorial rápido"
                    title="Lectura rápida de estadísticas"
                    description="Esta vista resume actividad del barrio y te deja comparar periodos con filtros rápidos o rangos manuales. Sirve para detectar si un problema es puntual o repetitivo."
                    step={5}
                    totalSteps={8}
                    previousHref="/mercado?nuevo=1&tutorial=mercado"
                    nextHref="/checklist?tutorial=checklist"
                    onClose={handleCloseTutorial}
                />
            )}
        </div>
    )
}
