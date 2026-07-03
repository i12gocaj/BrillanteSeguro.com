'use client'
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Header, BottomNav } from '@/components/layout/Header'
import { Spinner, EmptyState, Alert, Tabs, ConfirmDialog, GridSkeleton, PaginationControls } from '@/components/ui/Common'
import { Select, DateInput, Textarea, Input, Checkbox } from '@/components/ui/FormFields'
import AddressAutocomplete from '@/components/ui/AddressAutocomplete'
import SimilarIncidentesDialog from '@/components/incidentes/SimilarIncidentesDialog'
import TutorialOverlay from '@/components/tutorial/TutorialOverlay'
import { ensureResolvedLocation } from '@/lib/geocoding'
import { useProfileAddressPrefill } from '@/hooks/useProfileAddressPrefill'
import {
    getMiIncidenteById,
    deleteIncidente,
    createIncidente,
    createIncidenciaPublica,
    deleteIncidenciaPublica,
    updateIncidenciaPublica,
    deleteImage,
    deleteImages,
    uploadImage,
    createTimo,
    updateTimo,
    deleteTimo,
    createAnimalPerdido,
    updateAnimalPerdido,
    marcarAnimalEncontrado,
    deleteAnimalPerdido,
    validateImageFile,
    findSimilarIncidentes,
    getIncidentesPage,
    getMisIncidentesPage,
    getIncidenciasPublicasPage,
    getMisIncidenciasPublicasPage,
    getTimosPage,
    getMisTimosPage,
    getAnimalesPerdidosPage,
    getMisAnimalesPerdidosPage,
    markTutorialSeen
} from '@/lib/supabase'
import {
    HOME_TUTORIAL_VERSION,
    TIPO_INCIDENTE_LABELS,
    TIPO_INCIDENTE_COLORS,
    TIPO_INCIDENTE_ICONS,
    FRANJA_HORARIA_LABELS,
    ESTADO_VALIDACION_LABELS,
    TIPO_INCIDENCIA_LABELS,
    ESTADO_INCIDENCIA_LABELS,
    TIPO_TIMO_LABELS,
    TIPOS_SEGURIDAD,
    formatDate,
    getCurrentAppPath,
    getCurrentPosition,
    getLoginRedirectUrl
} from '@/lib/utils'

const INCIDENTS_PAGE_SIZE = 12
const SIMILAR_INCIDENT_RADIUS_METERS = 200
const SIMILAR_INCIDENT_HOURS_WINDOW = 48
const TUTORIAL_SECURITY_INCIDENT = {
    tipo_incidente: 'presencia_sospechosa',
    descripcion_corta: 'Ejemplo: vehículo dando vueltas varias veces por la misma calle durante la noche.',
    fecha_incidente_aproximada: getTodayInputDate(),
    franja_horaria: 'noche',
    hay_denuncia: false,
    numero_denuncia: '',
    zona_texto: 'Avenida del Brillante',
    hay_camaras_cerca: true,
    fuente_ubicacion: null,
    latitud_precisa: null,
    longitud_precisa: null
}

function FilterChipGroup({ label, options, value, onChange }) {
    return (
        <div className="space-y-2">
            {label && <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-dark-500">{label}</p>}
            <div className="flex flex-wrap gap-2">
                {options.map((option) => {
                    const active = value === option.value

                    return (
                        <button
                            key={option.value}
                            type="button"
                            onClick={() => onChange(option.value)}
                            className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                                active
                                    ? 'border-primary-500/40 bg-primary-500/15 text-primary-200'
                                    : 'border-white/10 bg-white/[0.03] text-dark-300 hover:border-white/20 hover:text-dark-100'
                            }`}
                        >
                            {option.label}
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

function toDateInputValue(value) {
    if (!value) return ''

    if (typeof value === 'string') {
        return value.split('T')[0]
    }

    const date = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(date.getTime())) return ''

    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

function getTodayInputDate() {
    return toDateInputValue(new Date())
}

export default function IncidentesPageClient({ initialSection = 'seguridad', initialTab = 'todos', createdItemId = null, initialComposer = null, tutorialMode = false }) {
    const router = useRouter()
    const { user, loading: authLoading } = useAuth()

    // Main Section State: 'seguridad' | 'publica' | 'timos' | 'mascotas'
    const [activeSection, setActiveSection] = useState(initialSection)

    // Data States
    const [incidentes, setIncidentes] = useState([])
    const [misIncidentes, setMisIncidentes] = useState([])
    const [incidenciasPub, setIncidenciasPub] = useState([])
    const [misIncidenciasPub, setMisIncidenciasPub] = useState([])
    const [timos, setTimos] = useState([])
    const [misTimos, setMisTimos] = useState([])
    const [activeTab, setActiveTab] = useState(initialTab) // 'todos' | 'mis'

    useEffect(() => {
        setActiveSection(initialSection)
    }, [initialSection])

    useEffect(() => {
        setActiveTab(initialTab)
    }, [initialTab])

    const [mascotas, setMascotas] = useState([])
    const [misMascotas, setMisMascotas] = useState([])

    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const [deleteTarget, setDeleteTarget] = useState(null)
    const [currentPage, setCurrentPage] = useState(1)
    const [currentTotalCount, setCurrentTotalCount] = useState(0)
    const [refreshNonce, setRefreshNonce] = useState(0)

    // Forms State
    const [showPublicForm, setShowPublicForm] = useState(false)
    const [showTimoForm, setShowTimoForm] = useState(false)
    const [showMascotaForm, setShowMascotaForm] = useState(false)
    const [showSecurityForm, setShowSecurityForm] = useState(false)
    const [editingPublica, setEditingPublica] = useState(null)
    const [editingTimo, setEditingTimo] = useState(null)
    const [editingMascota, setEditingMascota] = useState(null)
    const [initialComposerHandled, setInitialComposerHandled] = useState(false)

    // Filters (Security)
    const [filtroTipo, setFiltroTipo] = useState('')

    // Filters (Public)
    const [filtroEstado, setFiltroEstado] = useState('')

    // Filters (Timos)
    const [filtroTipoTimo, setFiltroTipoTimo] = useState('')

    // Filtro de tiempo global (todos, hoy, semana, mes)
    const [filtroTiempo, setFiltroTiempo] = useState('')
    const [slowLoading, setSlowLoading] = useState(false)

    const updateRouteState = (nextSection, nextTab) => {
        if (typeof window === 'undefined') return

        const url = new URL(window.location.href)
        url.searchParams.delete('nuevo')
        if (nextSection === 'seguridad') {
            url.searchParams.delete('seccion')
        } else {
            url.searchParams.set('seccion', nextSection)
        }

        if (nextTab === 'todos') {
            url.searchParams.delete('vista')
        } else {
            url.searchParams.set('vista', nextTab)
        }

        const search = url.searchParams.toString()
        router.replace(`${url.pathname}${search ? `?${search}` : ''}`, { scroll: false })
    }

    const openComposerForSection = (section) => {
        setEditingPublica(null)
        setEditingTimo(null)
        setEditingMascota(null)

        if (section === 'seguridad') {
            setShowSecurityForm(true)
            return
        }

        if (section === 'publica') {
            setShowPublicForm(true)
            return
        }

        if (section === 'timos') {
            setShowTimoForm(true)
            return
        }

        if (section === 'mascotas') {
            setShowMascotaForm(true)
        }
    }

    const handleSectionChange = (nextSection) => {
        setActiveSection(nextSection)
        setCurrentPage(1)
        updateRouteState(nextSection, activeTab)
    }

    const handleTabChange = (nextTab) => {
        setActiveTab(nextTab)
        setCurrentPage(1)
        updateRouteState(activeSection, nextTab)
    }

    const handleCloseTutorial = async () => {
        try {
            if (user?.id) {
                await markTutorialSeen(user.id, HOME_TUTORIAL_VERSION)
            }
        } catch (tutorialError) {
            console.error('Error finishing incidents tutorial:', tutorialError)
        } finally {
            router.replace('/')
        }
    }

    useEffect(() => {
        if (initialComposerHandled || !initialComposer || !user) {
            return
        }

        openComposerForSection(initialComposer)

        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href)
            url.searchParams.delete('nuevo')
            const search = url.searchParams.toString()
            router.replace(`${url.pathname}${search ? `?${search}` : ''}`, { scroll: false })
        }

        setInitialComposerHandled(true)
    }, [initialComposerHandled, initialComposer, router, user])

    useEffect(() => {
        setCurrentPage(1)
    }, [activeSection, activeTab, filtroTiempo, filtroTipo, filtroEstado, filtroTipoTimo])


    // Load data
    useEffect(() => {
        let isMounted = true
        setSlowLoading(false)

        async function loadData() {
            try {
                if (isMounted) {
                    setLoading(true)
                    setCurrentTotalCount(0)
                    if (activeSection === 'seguridad') {
                        if (activeTab === 'mis') {
                            setMisIncidentes([])
                        } else {
                            setIncidentes([])
                        }
                    } else if (activeSection === 'publica') {
                        if (activeTab === 'mis') {
                            setMisIncidenciasPub([])
                        } else {
                            setIncidenciasPub([])
                        }
                    } else if (activeSection === 'timos') {
                        if (activeTab === 'mis') {
                            setMisTimos([])
                        } else {
                            setTimos([])
                        }
                    } else if (activeSection === 'mascotas') {
                        if (activeTab === 'mis') {
                            setMisMascotas([])
                        } else {
                            setMascotas([])
                        }
                    }
                }

                const timeoutPromise = new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Timeout cargando datos')), 15000)
                )

                const today = new Date()
                const todayDate = toDateInputValue(today)
                let fechaInicio = null
                let fechaFin = null

                if (filtroTiempo === 'hoy') {
                    fechaInicio = todayDate
                    fechaFin = todayDate
                } else if (filtroTiempo === 'semana') {
                    fechaInicio = toDateInputValue(new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000))
                    fechaFin = todayDate
                } else if (filtroTiempo === 'mes') {
                    fechaInicio = toDateInputValue(new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000))
                    fechaFin = todayDate
                }

                let pageData = { records: [], totalCount: 0 }

                if (activeSection === 'seguridad') {
                    pageData = await Promise.race([
                        activeTab === 'mis'
                            ? getMisIncidentesPage(user.id, {
                                tipo: filtroTipo || null,
                                fechaInicio,
                                fechaFin,
                                page: currentPage,
                                pageSize: INCIDENTS_PAGE_SIZE
                            })
                            : getIncidentesPage({
                                tipo: filtroTipo || null,
                                fechaInicio,
                                fechaFin,
                                page: currentPage,
                                pageSize: INCIDENTS_PAGE_SIZE
                            }),
                        timeoutPromise
                    ])

                    let nextRecords = pageData.records || []

                    if (activeTab === 'mis' && currentPage === 1 && createdItemId && !nextRecords.some((item) => item.id === createdItemId)) {
                        const retryDelays = [250, 750, 1500]

                        for (const delay of retryDelays) {
                            await new Promise((resolve) => setTimeout(resolve, delay))

                            try {
                                const createdIncident = await getMiIncidenteById(user.id, createdItemId)
                                if (createdIncident) {
                                    nextRecords = [createdIncident, ...nextRecords.filter((item) => item.id !== createdItemId)].slice(0, INCIDENTS_PAGE_SIZE)
                                    break
                                }
                            } catch (retryError) {
                                console.error('Error syncing recent incident:', retryError)
                            }
                        }
                    }

                    if (isMounted) {
                        if (activeTab === 'mis') {
                            setMisIncidentes(nextRecords)
                        } else {
                            setIncidentes(nextRecords)
                        }
                    }
                } else if (activeSection === 'publica') {
                    pageData = await Promise.race([
                        activeTab === 'mis'
                            ? getMisIncidenciasPublicasPage(user.id, {
                                estado: filtroEstado || null,
                                fechaInicio,
                                fechaFin,
                                page: currentPage,
                                pageSize: INCIDENTS_PAGE_SIZE
                            })
                            : getIncidenciasPublicasPage({
                                estado: filtroEstado || null,
                                fechaInicio,
                                fechaFin,
                                page: currentPage,
                                pageSize: INCIDENTS_PAGE_SIZE
                            }),
                        timeoutPromise
                    ])

                    if (isMounted) {
                        if (activeTab === 'mis') {
                            setMisIncidenciasPub(pageData.records || [])
                        } else {
                            setIncidenciasPub(pageData.records || [])
                        }
                    }
                } else if (activeSection === 'timos') {
                    pageData = await Promise.race([
                        activeTab === 'mis'
                            ? getMisTimosPage(user.id, {
                                tipo: filtroTipoTimo || null,
                                fechaInicio,
                                fechaFin,
                                page: currentPage,
                                pageSize: INCIDENTS_PAGE_SIZE
                            })
                            : getTimosPage({
                                tipo: filtroTipoTimo || null,
                                fechaInicio,
                                fechaFin,
                                page: currentPage,
                                pageSize: INCIDENTS_PAGE_SIZE
                            }),
                        timeoutPromise
                    ])

                    if (isMounted) {
                        if (activeTab === 'mis') {
                            setMisTimos(pageData.records || [])
                        } else {
                            setTimos(pageData.records || [])
                        }
                    }
                } else if (activeSection === 'mascotas') {
                    pageData = await Promise.race([
                        activeTab === 'mis'
                            ? getMisAnimalesPerdidosPage(user.id, {
                                fechaInicio,
                                fechaFin,
                                page: currentPage,
                                pageSize: INCIDENTS_PAGE_SIZE
                            })
                            : getAnimalesPerdidosPage({
                                soloActivos: true,
                                fechaInicio,
                                fechaFin,
                                page: currentPage,
                                pageSize: INCIDENTS_PAGE_SIZE
                            }),
                        timeoutPromise
                    ])

                    if (isMounted) {
                        if (activeTab === 'mis') {
                            setMisMascotas(pageData.records || [])
                        } else {
                            setMascotas(pageData.records || [])
                        }
                    }
                }

                if (isMounted) {
                    setCurrentTotalCount(pageData.totalCount || 0)
                }
            } catch (err) {
                console.error('Error loading data:', err)
                if (isMounted) setError('Error al cargar los datos. Por favor, refresca la página.')
            } finally {
                if (isMounted) {
                    setLoading(false)
                    setSlowLoading(false)
                }
            }
        }

        if (!authLoading) {
            if (!user) {
                router.replace(getLoginRedirectUrl(getCurrentAppPath()))
                return
            }

            const slowTimeout = setTimeout(() => {
                if (isMounted) {
                    setSlowLoading(true)
                }
            }, 5000)

            loadData().finally(() => clearTimeout(slowTimeout))
        }

        return () => { isMounted = false }
    }, [user, authLoading, router, activeSection, activeTab, filtroTiempo, filtroTipo, filtroEstado, filtroTipoTimo, currentPage, refreshNonce, createdItemId])

    const handleDelete = async () => {
        if (!deleteTarget) return false

        try {
            if (activeSection === 'seguridad') {
                await deleteIncidente(deleteTarget)
            } else if (activeSection === 'publica') {
                await deleteIncidenciaPublica(deleteTarget)
            } else if (activeSection === 'timos') {
                await deleteTimo(deleteTarget)
            } else if (activeSection === 'mascotas') {
                await deleteAnimalPerdido(deleteTarget)
            }
            setDeleteTarget(null)
            if (displayedItems.length === 1 && currentPage > 1) {
                setCurrentPage((prev) => Math.max(1, prev - 1))
            } else {
                setRefreshNonce((prev) => prev + 1)
            }
            return true
        } catch (err) {
            console.error('Error deleting:', err)
            setError('Error al eliminar')
            return false
        }
    }

    const handleNewPublica = () => {
        handleTabChange('mis')
        setShowPublicForm(false)
        setRefreshNonce((prev) => prev + 1)
    }

    const handleNewTimo = () => {
        handleTabChange('mis')
        setShowTimoForm(false)
        setRefreshNonce((prev) => prev + 1)
    }

    const handleNewSecurity = () => {
        handleTabChange('mis')
        setShowSecurityForm(false)
        setRefreshNonce((prev) => prev + 1)
    }

    if (authLoading || !user) {
        return (
            <div className="min-h-screen bg-dark-950 flex items-center justify-center">
                <Spinner size="xl" />
            </div>
        )
    }

    const handleMarkResolved = async (incidencia) => {
        if (!incidencia || incidencia.estado_validacion === 'rechazado') {
            setError('La incidencia no puede marcarse como resuelta mientras esté rechazada.')
            return
        }

        try {
            await updateIncidenciaPublica(incidencia.id, { estado: 'solucionada' })
            setRefreshNonce((prev) => prev + 1)
        } catch (err) {
            setError(err?.message || 'Error al actualizar estado')
        }
    }

    let displayedItems = []
    if (activeSection === 'seguridad') {
        displayedItems = activeTab === 'mis' ? misIncidentes : incidentes
    } else if (activeSection === 'publica') {
        displayedItems = activeTab === 'mis' ? misIncidenciasPub : incidenciasPub
    } else if (activeSection === 'timos') {
        displayedItems = activeTab === 'mis' ? misTimos : timos
    } else if (activeSection === 'mascotas') {
        displayedItems = activeTab === 'mis' ? misMascotas : mascotas
    }

    const hasActiveSectionFilters = Boolean(
        filtroTiempo ||
        (activeSection === 'seguridad' && filtroTipo) ||
        (activeSection === 'publica' && filtroEstado) ||
        (activeSection === 'timos' && filtroTipoTimo)
    )

    const shouldShowOwnDataSkeleton = loading && displayedItems.length === 0

    const sectionTabs = [
        { id: 'seguridad', label: '👮 Seguridad' },
        { id: 'publica', label: '🔧 Vía Pública' },
        { id: 'timos', label: '🎭 Timos' },
        { id: 'mascotas', label: '🐾 Mascotas' }
    ]

    const filterTabs = [
        { id: 'todos', label: 'Todos' },
        { id: 'mis', label: `Mis reportes` }
    ]

    // Options - filtrar solo tipos de seguridad
    const tipoOptions = [
        { value: '', label: 'Todos los tipos' },
        ...TIPOS_SEGURIDAD.map(tipo => ({ value: tipo, label: TIPO_INCIDENTE_LABELS[tipo] }))
    ]

    const estadoOptions = [
        { value: '', label: 'Todos los estados' },
        ...Object.entries(ESTADO_INCIDENCIA_LABELS).map(([v, l]) => ({ value: v, label: l }))
    ]

    const tipoTimoOptions = [
        { value: '', label: 'Todos los tipos' },
        ...Object.entries(TIPO_TIMO_LABELS).map(([v, l]) => ({ value: v, label: l }))
    ]

    const tiempoOptions = [
        { value: '', label: 'Todo el tiempo' },
        { value: 'hoy', label: 'Hoy' },
        { value: 'semana', label: 'Última semana' },
        { value: 'mes', label: 'Último mes' }
    ]

    const resultLabel = activeSection === 'seguridad'
        ? 'avisos de seguridad'
        : activeSection === 'publica'
            ? 'incidencias públicas'
            : activeSection === 'timos'
                ? 'avisos de timos'
                : 'alertas de mascotas'

    if (loading && displayedItems.length === 0) {
        return (
            <div className="page-container">
                <Header />
                <main className="page-content">
                    <div className="mb-6">
                        <div className="h-8 w-48 bg-dark-800 rounded-lg mb-2 animate-pulse" />
                        <div className="h-4 w-64 bg-dark-800 rounded animate-pulse" />
                    </div>
                    <GridSkeleton count={4} type="incident" />
                    {slowLoading && (
                        <p className="text-dark-400 text-sm animate-pulse text-center mt-6">
                            Esto está tardando más de lo esperado...
                        </p>
                    )}
                </main>
                <BottomNav />
            </div>
        )
    }

    return (
        <div className="page-container">
            <Header />

            <main className="page-content">
                {/* Header & Main Tabs */}
                <div className="flex flex-col gap-6 mb-6">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-bold text-dark-100">
                                {activeSection === 'seguridad' ? 'Incidentes' :
                                    activeSection === 'publica' ? 'Incidencias Públicas' :
                                        activeSection === 'mascotas' ? 'Alertas de Mascotas' : 'Avisos de Timos'}
                            </h1>
                            <p className="text-dark-400">
                                {activeSection === 'seguridad' ? 'Robos y seguridad ciudadana' :
                                    activeSection === 'publica' ? 'Mantenimiento y vía pública' :
                                        activeSection === 'mascotas' ? 'Mascotas perdidas y seguimiento de avisos del barrio' : 'Reportes de estafas y vendedores puerta a puerta'}
                            </p>
                        </div>

                        {user && (
                            <div className="flex-shrink-0">
                                {activeSection === 'seguridad' && (
                                    <button onClick={() => setShowSecurityForm(true)} className="btn-primary">
                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                        </svg>
                                        Nuevo Incidente
                                    </button>
                                )}
                                {activeSection === 'publica' && (
                                    <button onClick={() => setShowPublicForm(true)} className="btn-primary">
                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                        </svg>
                                        Reportar Problema
                                    </button>
                                )}
                                {activeSection === 'timos' && (
                                    <button onClick={() => setShowTimoForm(true)} className="btn-primary">
                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                        </svg>
                                        Reportar Timo
                                    </button>
                                )}
                                {activeSection === 'mascotas' && (
                                    <button onClick={() => setShowMascotaForm(true)} className="btn-primary">
                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                        </svg>
                                        Reportar Mascota
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Mobile: Dropdown selector */}
                    <div className="md:hidden">
                        <select
                            value={activeSection}
                            onChange={(e) => handleSectionChange(e.target.value)}
                            className="w-full bg-dark-800 border border-dark-700 text-dark-100 px-4 py-3 rounded-xl text-sm font-medium focus:outline-none focus:border-primary-500"
                        >
                            {sectionTabs.map(tab => (
                                <option key={tab.id} value={tab.id}>{tab.label}</option>
                            ))}
                        </select>
                    </div>

                    {/* Desktop: Horizontal tabs */}
                    <div className="hidden md:flex bg-dark-800 p-1 rounded-xl gap-1 self-start">
                        {sectionTabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => handleSectionChange(tab.id)}
                                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${activeSection === tab.id
                                    ? 'bg-dark-700 text-white shadow-sm'
                                    : 'text-dark-400 hover:text-dark-200'
                                    }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                {error && <Alert type="error" onClose={() => setError(null)} className="mb-4">{error}</Alert>}

                {/* Sub-Tabs (Filters) */}
                {user && <Tabs tabs={filterTabs} activeTab={activeTab} onChange={handleTabChange} className="mb-4" />}

                {/* Specific Filters */}
                <div className="mb-6 rounded-2xl border border-white/10 bg-dark-900/45 p-4">
                    <div className="flex flex-col gap-4">
                        <FilterChipGroup
                            label="Periodo"
                            options={tiempoOptions}
                            value={filtroTiempo}
                            onChange={setFiltroTiempo}
                        />

                        {activeSection === 'seguridad' && (
                            <FilterChipGroup
                                label="Tipo"
                                options={tipoOptions}
                                value={filtroTipo}
                                onChange={setFiltroTipo}
                            />
                        )}

                        {activeSection === 'publica' && (
                            <FilterChipGroup
                                label="Estado"
                                options={estadoOptions}
                                value={filtroEstado}
                                onChange={setFiltroEstado}
                            />
                        )}

                        {activeSection === 'timos' && (
                            <FilterChipGroup
                                label="Tipo"
                                options={tipoTimoOptions}
                                value={filtroTipoTimo}
                                onChange={setFiltroTipoTimo}
                            />
                        )}

                        {hasActiveSectionFilters && (
                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFiltroTiempo('')
                                        setFiltroTipo('')
                                        setFiltroEstado('')
                                        setFiltroTipoTimo('')
                                    }}
                                    className="rounded-full border border-white/10 px-3 py-1.5 text-sm font-medium text-dark-300 transition-colors hover:border-white/20 hover:text-dark-100"
                                >
                                    Limpiar filtros
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
                    <span className="rounded-full border border-white/10 bg-dark-900/60 px-3 py-1 text-dark-300">
                        Mostrando {displayedItems.length} de {currentTotalCount} {resultLabel}
                    </span>
                    {hasActiveSectionFilters && (
                        <span className="rounded-full border border-primary-500/20 bg-primary-500/10 px-3 py-1 text-primary-200">
                            con los filtros actuales
                        </span>
                    )}
                </div>

                {/* Content List */}
                {shouldShowOwnDataSkeleton ? (
                    <div className="space-y-4">
                        <GridSkeleton count={3} type="incident" />
                        {createdItemId && activeSection === 'seguridad' && (
                            <p className="text-sm text-dark-500 text-center">
                                Estamos actualizando tu nuevo aviso en tus reportes.
                            </p>
                        )}
                    </div>
                ) : displayedItems.length === 0 ? (
                    <EmptyState
                        icon={() => activeSection === 'seguridad' ? (
                            <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                            </svg>
                        ) : activeSection === 'publica' ? (
                            <span className="text-5xl">🔧</span>
                        ) : activeSection === 'mascotas' ? (
                            <span className="text-5xl">🐾</span>
                        ) : (
                            <span className="text-5xl">🎭</span>
                        )}
                        title={activeSection === 'seguridad' ? 'No hay incidentes de seguridad' :
                            activeSection === 'publica' ? 'No hay reportes en vía pública' :
                                activeSection === 'mascotas' ? 'No hay alertas de mascotas activas' : 'No hay timos reportados'}
                        description={hasActiveSectionFilters
                            ? (activeTab === 'mis'
                                ? 'No tienes elementos que coincidan con los filtros actuales.'
                                : 'No hay resultados con los filtros actuales.')
                            : activeTab === 'mis'
                            ? (activeSection === 'mascotas'
                                ? 'Todavía no has publicado alertas de mascotas en esta sección.'
                                : 'Todavía no has enviado reportes en esta sección.')
                            : (activeSection === 'mascotas'
                                ? 'No hay alertas activas de mascotas en este momento.'
                                : 'Todo parece estar tranquilo por ahora.')}
                    />
                ) : (
                    <>
                        <motion.div initial="hidden" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.05 } } }} className="space-y-3">
                            {displayedItems.map((item) => {
                                if (activeSection === 'seguridad') {
                                    return (
                                        <IncidenteCard
                                            key={item.id}
                                            incidente={item}
                                            isOwner={user?.id === item.usuario_id}
                                            onDelete={() => setDeleteTarget(item.id)}
                                        />
                                    )
                                }
                                if (activeSection === 'publica') {
                                    return (
                                        <IncidenciaPublicaCard
                                            key={item.id}
                                            incidencia={item}
                                            isOwner={user?.id === item.usuario_id}
                                            onEdit={(incidencia) => {
                                                setEditingPublica(incidencia)
                                                setShowPublicForm(true)
                                            }}
                                            onDelete={() => setDeleteTarget(item.id)}
                                            onMarkResolved={() => handleMarkResolved(item)}
                                        />
                                    )
                                }
                                if (activeSection === 'timos') {
                                    return (
                                        <TimoCard
                                            key={item.id}
                                            timo={item}
                                            isOwner={user?.id === item.usuario_id}
                                            onEdit={(fraude) => {
                                                setEditingTimo(fraude)
                                                setShowTimoForm(true)
                                            }}
                                            onDelete={() => setDeleteTarget(item.id)}
                                        />
                                    )
                                } else if (activeSection === 'mascotas') {
                                    return (
                                        <MascotaCard
                                            key={item.id}
                                            mascota={item}
                                            isOwner={user?.id === item.usuario_id}
                                            onEdit={(m) => { setEditingMascota(m); setShowMascotaForm(true) }}
                                            onMarkFound={async (id) => {
                                                try {
                                                    await marcarAnimalEncontrado(id)
                                                    if (displayedItems.length === 1 && currentPage > 1) {
                                                        setCurrentPage((prev) => Math.max(1, prev - 1))
                                                    } else {
                                                        setRefreshNonce((prev) => prev + 1)
                                                    }
                                                } catch {
                                                    setError('Error al marcar como encontrado')
                                                }
                                            }}
                                            onDelete={() => setDeleteTarget(item.id)}
                                        />
                                    )
                                }
                            })}
                        </motion.div>

                        <PaginationControls
                            currentPage={currentPage}
                            totalCount={currentTotalCount}
                            pageSize={INCIDENTS_PAGE_SIZE}
                            onPageChange={(nextPage) => setCurrentPage(nextPage)}
                        />
                    </>
                )}
            </main>

            {showSecurityForm && (
                <SecurityFormModal
                    userId={user.id}
                    tutorialMode={tutorialMode}
                    onClose={() => setShowSecurityForm(false)}
                    onSuccess={handleNewSecurity}
                />
            )}

            {showPublicForm && (
                <IncidenciaFormModal
                    key={editingPublica?.id || 'new-publica'}
                    userId={user.id}
                    incidencia={editingPublica}
                    onClose={() => {
                        setShowPublicForm(false)
                        setEditingPublica(null)
                    }}
                    onSuccess={async (savedIncidencia) => {
                        setShowPublicForm(false)
                        const wasEditing = Boolean(editingPublica)
                        setEditingPublica(null)

                        if (wasEditing) {
                            setRefreshNonce((prev) => prev + 1)
                            return
                        }

                        handleNewPublica(savedIncidencia)
                    }}
                />
            )}

            {showTimoForm && (
                <TimoFormModal
                    key={editingTimo?.id || 'new-timo'}
                    userId={user.id}
                    timo={editingTimo}
                    onClose={() => {
                        setShowTimoForm(false)
                        setEditingTimo(null)
                    }}
                    onSuccess={async (savedTimo) => {
                        setShowTimoForm(false)
                        const wasEditing = Boolean(editingTimo)
                        setEditingTimo(null)

                        if (wasEditing) {
                            setRefreshNonce((prev) => prev + 1)
                            return
                        }

                        handleNewTimo(savedTimo)
                    }}
                />
            )}

            {showMascotaForm && (
                <MascotaFormModal
                    key={editingMascota?.id || 'new-mascota'}
                    userId={user.id}
                    mascota={editingMascota}
                    onClose={() => { setShowMascotaForm(false); setEditingMascota(null) }}
                    onSuccess={async () => {
                        setShowMascotaForm(false)
                        const wasEditing = Boolean(editingMascota)
                        setEditingMascota(null)
                        if (!wasEditing) {
                            handleTabChange('mis')
                            setRefreshNonce((prev) => prev + 1)
                            return
                        }
                        setRefreshNonce((prev) => prev + 1)
                    }}
                />
            )}

            <ConfirmDialog
                isOpen={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleDelete}
                title="Eliminar elemento"
                message="¿Estás seguro? Esta acción es irreversible."
                confirmLabel="Eliminar"
                variant="danger"
            />

            {tutorialMode && (
                <TutorialOverlay
                    badge="Tutorial rápido"
                    title="Así crearías un aviso de seguridad"
                    description="Primero eliges tipo, ubicación y franja horaria. Antes de publicar, el sistema revisa si ya existe algo parecido cerca para evitar duplicados."
                    step={3}
                    totalSteps={8}
                    previousHref="/mapa?tutorial=mapa"
                    nextHref="/mercado?nuevo=1&tutorial=mercado"
                    onClose={handleCloseTutorial}
                />
            )}

            <BottomNav />
        </div>
    )
}

function IncidenteCard({ incidente, isOwner, onDelete }) {
    return (
        <motion.div variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="card-hover flex gap-4">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl flex-shrink-0"
                style={{ backgroundColor: `${TIPO_INCIDENTE_COLORS[incidente.tipo_incidente]}20`, border: `1px solid ${TIPO_INCIDENTE_COLORS[incidente.tipo_incidente]}30` }}>
                {TIPO_INCIDENTE_ICONS[incidente.tipo_incidente]}
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium text-white" style={{ backgroundColor: TIPO_INCIDENTE_COLORS[incidente.tipo_incidente] }}>
                        {TIPO_INCIDENTE_LABELS[incidente.tipo_incidente]}
                    </span>
                    {isOwner && (
                        <span className={`badge ${incidente.estado_validacion === 'validado' ? 'badge-success' : incidente.estado_validacion === 'rechazado' ? 'badge-danger' : 'badge-gray'}`}>
                            {ESTADO_VALIDACION_LABELS[incidente.estado_validacion]}
                        </span>
                    )}
                </div>
                <p className="text-dark-200 text-sm mb-2 line-clamp-2">{incidente.descripcion_corta || 'Sin descripción'}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-dark-500">
                    <span>📅 {formatDate(incidente.fecha_incidente_aproximada)}</span>
                    <span>🕐 {FRANJA_HORARIA_LABELS[incidente.franja_horaria]}</span>
                    {incidente.zona_texto && <span>📍 {incidente.zona_texto}</span>}
                    {incidente.hay_denuncia && <span className="text-success-400">✓ Denuncia</span>}
                </div>
            </div>
            {isOwner && (
                <div className="flex flex-col gap-1">
                    <Link href={`/incidentes/${incidente.id}/editar`} className="p-2 text-dark-400 hover:text-primary-400 hover:bg-dark-800 rounded-lg transition-all">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </Link>
                    <button onClick={onDelete} className="p-2 text-dark-400 hover:text-danger-400 hover:bg-dark-800 rounded-lg transition-all">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                </div>
            )}
        </motion.div>
    )
}

function IncidenciaPublicaCard({ incidencia, isOwner, onEdit, onDelete, onMarkResolved }) {
    const estadoColors = { abierta: 'badge-danger', en_curso: 'badge-warning', solucionada: 'badge-success' }
    const iconos = { farola_fundida: '💡', acera_peligrosa: '🚶', cristal_roto: '🛣️', mobiliario_urbano_roto: '🪑', otra: '⚠️' }
    const validationState = incidencia.estado_validacion || 'validado'
    const canMarkResolved = validationState !== 'rechazado' && incidencia.estado !== 'solucionada'

    return (
        <motion.div variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="card-hover flex gap-4">
            <div className="text-3xl">{iconos[incidencia.tipo_incidencia] || '🔧'}</div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                    {isOwner && (
                        <span className={`badge ${validationState === 'validado' ? 'badge-success' : validationState === 'rechazado' ? 'badge-danger' : 'badge-gray'}`}>
                            {ESTADO_VALIDACION_LABELS[validationState] || validationState}
                        </span>
                    )}
                    <span className={`badge ${estadoColors[incidencia.estado]}`}>{ESTADO_INCIDENCIA_LABELS[incidencia.estado]}</span>
                    <span className="text-xs text-dark-500">{TIPO_INCIDENCIA_LABELS[incidencia.tipo_incidencia]}</span>
                </div>
                <p className="text-dark-200 text-sm mb-2 line-clamp-2">{incidencia.descripcion}</p>
                <div className="flex items-center gap-3 text-xs text-dark-500">
                    {incidencia.zona_texto && <span>📍 {incidencia.zona_texto}</span>}
                    <span>📅 {formatDate(incidencia.fecha_detectada || incidencia.fecha_creacion)}</span>
                </div>
            </div>
            {isOwner && (
                <div className="flex flex-col gap-1">
                    {incidencia.estado !== 'solucionada' && (
                        <button
                            onClick={onMarkResolved}
                            disabled={!canMarkResolved}
                            className={`p-2 rounded-lg transition-colors ${canMarkResolved
                                ? 'text-success-400 hover:bg-success-500/10'
                                : 'text-dark-600 cursor-not-allowed'
                                }`}
                            title={canMarkResolved ? 'Marcar resuelta' : 'No disponible mientras esté rechazada'}
                        >
                            ✓
                        </button>
                    )}
                    <button onClick={() => onEdit?.(incidencia)} className="p-2 text-dark-400 hover:text-primary-400 rounded-lg">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button onClick={onDelete} className="p-2 text-dark-400 hover:text-danger-400 rounded-lg">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                </div>
            )}
        </motion.div>
    )
}

function TimoCard({ timo, isOwner, onEdit, onDelete }) {
    return (
        <motion.div variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="card-hover flex gap-4">
            <div className="text-3xl">🎭</div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="badge badge-danger">
                        {TIPO_TIMO_LABELS[timo.tipo_timo] || timo.tipo_timo}
                    </span>
                    {isOwner && (
                        <span className={`badge ${timo.estado_validacion === 'validado' ? 'badge-success' : timo.estado_validacion === 'rechazado' ? 'badge-danger' : 'badge-gray'}`}>
                            {ESTADO_VALIDACION_LABELS[timo.estado_validacion]}
                        </span>
                    )}
                </div>
                <h3 className="font-bold text-dark-100">{timo.titulo}</h3>
                <p className="text-dark-200 text-sm mb-2 line-clamp-2">{timo.descripcion}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-dark-500">
                    <span>📅 {formatDate(timo.fecha_suceso)}</span>
                    {timo.zona_texto && <span>📍 {timo.zona_texto}</span>}
                </div>
            </div>
            {isOwner && (
                <div className="flex flex-col gap-1">
                    <button onClick={() => onEdit?.(timo)} className="p-2 text-dark-400 hover:text-primary-400 rounded-lg">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button onClick={onDelete} className="p-2 text-dark-400 hover:text-danger-400 rounded-lg">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                </div>
            )}
        </motion.div>
    )
}

function isBlobPreview(url) {
    return typeof url === 'string' && url.startsWith('blob:')
}

function replacePreviewImage(file, currentPreview, setFoto, setFotoPreview, setError, clearError, inputElement = null) {
    try {
        validateImageFile(file)
        clearError?.()
        if (isBlobPreview(currentPreview)) {
            URL.revokeObjectURL(currentPreview)
        }
        setFoto(file)
        setFotoPreview(URL.createObjectURL(file))
    } catch (err) {
        setError(err.message)
        if (inputElement) {
            inputElement.value = ''
        }
    }
}

function clearPreviewImage(currentPreview, setFoto, setFotoPreview, clearError) {
    clearError?.()
    setFoto(null)
    if (isBlobPreview(currentPreview)) {
        URL.revokeObjectURL(currentPreview)
    }
    setFotoPreview(null)
}

function ReportModalShell({ accentClass, badge, title, subtitle, onClose, children }) {
    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="modal-overlay" onClick={onClose}>
            <motion.div
                initial={{ scale: 0.95, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="modal-content border border-white/10 bg-dark-900/95 shadow-2xl shadow-dark-950/90"
                onClick={(e) => e.stopPropagation()}
            >
                <div className={`h-1 w-full bg-gradient-to-r ${accentClass}`} />
                <div className="px-6 py-5 border-b border-white/10">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-dark-300">
                                {badge}
                            </span>
                            <h2 className="mt-3 text-xl font-semibold text-dark-50">{title}</h2>
                            {subtitle && <p className="mt-1 text-sm text-dark-400">{subtitle}</p>}
                        </div>
                        <button type="button" onClick={onClose} className="rounded-xl p-2 text-dark-400 transition-colors hover:bg-white/[0.05] hover:text-dark-100">
                            ×
                        </button>
                    </div>
                </div>

                {children}
            </motion.div>
        </motion.div>
    )
}

function ReportInfoNote({ accentClass, children }) {
    return (
        <div className={`rounded-2xl border bg-white/[0.03] px-4 py-3 text-xs leading-6 text-dark-300 ${accentClass}`}>
            {children}
        </div>
    )
}

function LocationAssistButton({ active, onClick, disabled = false }) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className="btn-secondary btn-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
            📍 Usar GPS actual
            {active && <span className="ml-2 text-success-400">✓ GPS</span>}
        </button>
    )
}

function ReportImageField({ label, preview, onRemove, onChange, emptyText, disabled = false }) {
    return (
        <div>
            <label className="input-label">{label}</label>
            {preview ? (
                <div className="relative h-32 w-32 overflow-hidden rounded-2xl border border-white/10 bg-dark-950/70">
                    <img src={preview} alt="" className="h-full w-full object-cover" />
                    <button
                        type="button"
                        onClick={onRemove}
                        disabled={disabled}
                        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-dark-950/85 text-sm text-white transition-colors hover:bg-danger-500"
                    >
                        ×
                    </button>
                </div>
            ) : (
                <label className={`flex h-24 w-36 flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-dark-950/40 text-center transition-colors ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:border-white/25 hover:bg-white/[0.04]'}`}>
                    <span className="text-sm font-medium text-dark-300">{emptyText}</span>
                    <span className="mt-1 text-[11px] text-dark-500">JPG, PNG o WebP · hasta 10MB</span>
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onChange} disabled={disabled} />
                </label>
            )}
        </div>
    )
}

function SecurityFormModal({ userId, onClose, onSuccess, tutorialMode = false }) {
    const [loading, setLoading] = useState(false)
    const [gettingLocation, setGettingLocation] = useState(false)
    const [error, setError] = useState(null)
    const [errors, setErrors] = useState({})
    const [similarMatches, setSimilarMatches] = useState([])
    const [pendingSubmission, setPendingSubmission] = useState(null)
    const [formData, setFormData] = useState({
        ...(tutorialMode ? TUTORIAL_SECURITY_INCIDENT : {
            tipo_incidente: '',
            descripcion_corta: '',
            fecha_incidente_aproximada: getTodayInputDate(),
            franja_horaria: '',
            hay_denuncia: false,
            numero_denuncia: '',
            zona_texto: '',
            hay_camaras_cerca: false,
            fuente_ubicacion: null,
            latitud_precisa: null,
            longitud_precisa: null
        })
    })
    const [foto, setFoto] = useState(null)
    const [fotoPreview, setFotoPreview] = useState(null)
    const defaultAddress = useProfileAddressPrefill(setFormData, {
        latKey: 'latitud_precisa',
        lngKey: 'longitud_precisa',
        sourceKey: 'fuente_ubicacion'
    })

    useEffect(() => () => {
        if (isBlobPreview(fotoPreview)) {
            URL.revokeObjectURL(fotoPreview)
        }
    }, [fotoPreview])

    const tipoOptions = Object.entries(TIPO_INCIDENTE_LABELS)
        .filter(([value]) => TIPOS_SEGURIDAD.includes(value) && value !== 'timo')
        .map(([value, label]) => ({ value, label }))

    const franjaOptions = Object.entries(FRANJA_HORARIA_LABELS).map(([value, label]) => ({
        value,
        label
    }))

    const clearError = () => {
        if (error) setError(null)
    }

    const clearFieldError = (field) => {
        if (errors[field]) {
            setErrors(prev => ({ ...prev, [field]: null }))
        }
    }

    const handleChange = (e) => {
        if (tutorialMode) return
        const { name, value, type, checked } = e.target
        clearError()
        clearFieldError(name)
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }))
    }

    const handleGetLocation = async () => {
        if (tutorialMode) return
        setGettingLocation(true)
        clearError()

        try {
            const { lat, lng } = await getCurrentPosition()
            setFormData(prev => ({
                ...prev,
                fuente_ubicacion: 'gps',
                latitud_precisa: lat,
                longitud_precisa: lng
            }))
            clearFieldError('zona_texto')
        } catch {
            setError('No se pudo obtener la ubicación. Asegúrate de permitir el acceso.')
        } finally {
            setGettingLocation(false)
        }
    }

    const validate = () => {
        const nextErrors = {}

        if (!formData.tipo_incidente) {
            nextErrors.tipo_incidente = 'Selecciona el tipo de incidente'
        }

        if (!formData.fecha_incidente_aproximada) {
            nextErrors.fecha_incidente_aproximada = 'Indica la fecha aproximada'
        }

        if (!formData.franja_horaria) {
            nextErrors.franja_horaria = 'Indica la franja horaria'
        }

        if (!formData.zona_texto?.trim() && !formData.latitud_precisa) {
            nextErrors.zona_texto = 'Indica la zona o usa ubicación GPS'
        }

        setErrors(nextErrors)
        return Object.keys(nextErrors).length === 0
    }

    const publishIncident = async (draft) => {
        setLoading(true)
        clearError()
        let uploadedPhotoPath = null

        try {
            let url_foto = null
            const { incidentPayload, resolvedLocation, photoFile } = draft

            if (photoFile) {
                uploadedPhotoPath = await uploadImage(photoFile, 'seguridad-fotos', userId)
                url_foto = uploadedPhotoPath
            }

            const createdIncident = await createIncidente({
                usuario_id: userId,
                ...incidentPayload,
                zona_texto: resolvedLocation.address || incidentPayload.zona_texto?.trim() || '',
                latitud_precisa: resolvedLocation.lat,
                longitud_precisa: resolvedLocation.lng,
                url_foto
            })
            uploadedPhotoPath = null
            setPendingSubmission(null)
            setSimilarMatches([])

            onSuccess(createdIncident)
        } catch (submitError) {
            console.error('Error creating incident:', submitError)
            if (uploadedPhotoPath) {
                try {
                    await deleteImages('seguridad-fotos', [uploadedPhotoPath])
                } catch (cleanupError) {
                    console.warn('Could not clean up incident photo after failure:', cleanupError)
                }
            }
            setError('Error al registrar el incidente. Inténtalo de nuevo.')
        } finally {
            setLoading(false)
        }
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (loading || tutorialMode) return
        if (!validate()) return

        setLoading(true)
        clearError()

        try {
            const resolvedLocation = await ensureResolvedLocation({
                address: formData.zona_texto,
                lat: formData.latitud_precisa,
                lng: formData.longitud_precisa,
                source: formData.fuente_ubicacion
            })

            if (!resolvedLocation.lat || !resolvedLocation.lng) {
                setErrors(prev => ({
                    ...prev,
                    zona_texto: 'Selecciona una dirección válida de la lista o usa tu GPS'
                }))
                setError('Necesitamos una ubicación válida para colocar el aviso en el mapa.')
                return
            }

            const { fuente_ubicacion, ...incidentPayload } = formData
            const similarItems = await findSimilarIncidentes({
                lat: resolvedLocation.lat,
                lng: resolvedLocation.lng,
                tipo: incidentPayload.tipo_incidente,
                fecha: incidentPayload.fecha_incidente_aproximada,
                franja: incidentPayload.franja_horaria,
                radiusMeters: SIMILAR_INCIDENT_RADIUS_METERS,
                hoursWindow: SIMILAR_INCIDENT_HOURS_WINDOW
            })

            const draft = {
                incidentPayload,
                resolvedLocation,
                photoFile: foto
            }

            if (similarItems.length > 0) {
                setPendingSubmission(draft)
                setSimilarMatches(similarItems)
                return
            }

            await publishIncident(draft)
        } catch (submitError) {
            console.error('Error preparing incident submission:', submitError)
            setError('No se pudo validar la ubicación ni comprobar incidencias parecidas.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <ReportModalShell
            accentClass="from-danger-500 via-primary-500 to-accent-500"
            badge="Seguridad"
            title="Registrar incidente de seguridad"
            subtitle="Robos, intentos, presencias sospechosas y avisos relevantes para el barrio."
            onClose={onClose}
        >
            <form onSubmit={handleSubmit} className="max-h-[70vh] space-y-4 overflow-y-auto p-6">
                {error && <Alert type="error" onClose={() => setError(null)}>{error}</Alert>}

                <Select
                    label="Tipo de incidente *"
                    name="tipo_incidente"
                    value={formData.tipo_incidente}
                    onChange={handleChange}
                    disabled={tutorialMode}
                    options={tipoOptions}
                    placeholder="Selecciona el tipo"
                    error={errors.tipo_incidente}
                />

                <Textarea
                    label="Descripción breve (opcional)"
                    name="descripcion_corta"
                    value={formData.descripcion_corta}
                    onChange={handleChange}
                    disabled={tutorialMode}
                    placeholder="Cuenta qué ocurrió si quieres dar más contexto"
                    maxLength={300}
                    rows={3}
                />

                <div className="flex gap-3">
                    <LocationAssistButton
                        onClick={handleGetLocation}
                        active={Boolean(formData.latitud_precisa && formData.fuente_ubicacion === 'gps')}
                        disabled={tutorialMode || gettingLocation}
                    />
                    {gettingLocation && (
                        <div className="flex items-center text-sm text-dark-400">
                            <Spinner size="sm" />
                            <span className="ml-2">Obteniendo ubicación...</span>
                        </div>
                    )}
                </div>
                {formData.fuente_ubicacion === 'manual' && formData.latitud_precisa && (
                    <p className="text-xs text-success-400 -mt-2">
                        Ubicación seleccionada manualmente.
                    </p>
                )}

                <AddressAutocomplete
                    label="Zona aproximada *"
                    value={formData.zona_texto}
                    onChange={(value) => {
                        if (tutorialMode) return
                        clearError()
                        clearFieldError('zona_texto')
                        setFormData(prev => ({
                            ...prev,
                            zona_texto: value,
                            fuente_ubicacion: null,
                            latitud_precisa: null,
                            longitud_precisa: null
                        }))
                    }}
                    onSelect={(result) => {
                        if (tutorialMode) return
                        clearError()
                        clearFieldError('zona_texto')
                        setFormData(prev => ({
                            ...prev,
                            zona_texto: result.address,
                            fuente_ubicacion: 'manual',
                            latitud_precisa: result.lat,
                            longitud_precisa: result.lng
                        }))
                    }}
                    placeholder="Busca una calle o zona..."
                    disabled={tutorialMode}
                    error={errors.zona_texto}
                    hint={
                        defaultAddress
                            ? 'Hemos precargado tu dirección del perfil. Puedes usarla tal cual o cambiarla por otra calle cercana.'
                            : 'Selecciona una sugerencia o usa tu GPS para ubicar el aviso en el mapa.'
                    }
                    requireSelection
                    selectionConfirmed={Boolean(formData.latitud_precisa && formData.longitud_precisa)}
                    pendingSelectionHint="Selecciona una sugerencia antes de enviar el incidente."
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <DateInput
                        label="Fecha del incidente *"
                        name="fecha_incidente_aproximada"
                        value={formData.fecha_incidente_aproximada}
                        onChange={handleChange}
                        disabled={tutorialMode}
                        max={getTodayInputDate()}
                        error={errors.fecha_incidente_aproximada}
                    />

                    <Select
                        label="Franja horaria *"
                        name="franja_horaria"
                        value={formData.franja_horaria}
                        onChange={handleChange}
                        disabled={tutorialMode}
                        options={franjaOptions}
                        placeholder="Selecciona horario"
                        error={errors.franja_horaria}
                    />
                </div>

                <div className="space-y-3 rounded-2xl border border-white/10 bg-dark-950/40 p-4">
                    <Checkbox
                        label="Hay denuncia policial"
                        name="hay_denuncia"
                        checked={formData.hay_denuncia}
                        onChange={handleChange}
                        disabled={tutorialMode}
                    />

                    {formData.hay_denuncia && (
                        <Input
                            label="Número de denuncia"
                            name="numero_denuncia"
                            value={formData.numero_denuncia}
                            onChange={handleChange}
                            disabled={tutorialMode}
                            placeholder="Opcional"
                        />
                    )}

                    <Checkbox
                        label="Hay cámaras de seguridad cerca"
                        name="hay_camaras_cerca"
                        checked={formData.hay_camaras_cerca}
                        onChange={handleChange}
                        disabled={tutorialMode}
                    />
                </div>

                <ReportInfoNote accentClass="border-danger-500/20 text-dark-300">
                    ℹ️ El aviso se publica de inmediato en el portal, con ubicación aproximada y foto optimizada sin metadatos EXIF.
                </ReportInfoNote>

                <div>
                    <ReportImageField
                        label="Foto (opcional)"
                        preview={fotoPreview}
                        emptyText="+ Añadir foto"
                        disabled={tutorialMode}
                        onRemove={() => clearPreviewImage(fotoPreview, setFoto, setFotoPreview, clearError)}
                        onChange={(e) => {
                            if (tutorialMode) return
                            const nextFile = e.target.files?.[0]
                            if (nextFile) {
                                replacePreviewImage(nextFile, fotoPreview, setFoto, setFotoPreview, setError, clearError, e.target)
                            }
                        }}
                    />
                    <p className="input-hint mt-3">
                        La imagen se convierte a WebP, se comprime antes de subir y nunca muestra la ubicación exacta en el mapa público.
                    </p>
                </div>

                <div className="flex gap-3 pt-2">
                    <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancelar</button>
                    <button type="submit" disabled={tutorialMode || loading} className="btn-primary flex-1">
                        {loading ? <Spinner size="sm" /> : 'Publicar aviso'}
                    </button>
                </div>
            </form>

            <SimilarIncidentesDialog
                isOpen={similarMatches.length > 0}
                items={similarMatches}
                radiusMeters={SIMILAR_INCIDENT_RADIUS_METERS}
                hoursWindow={SIMILAR_INCIDENT_HOURS_WINDOW}
                onClose={() => {
                    setSimilarMatches([])
                    setPendingSubmission(null)
                }}
                onConfirm={async () => {
                    if (!pendingSubmission) return
                    const draft = pendingSubmission
                    setSimilarMatches([])
                    setPendingSubmission(null)
                    await publishIncident(draft)
                }}
            />
        </ReportModalShell>
    )
}

function IncidenciaFormModal({ incidencia, userId, onClose, onSuccess }) {
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [errors, setErrors] = useState({})
    const isEditing = Boolean(incidencia)
    const [formData, setFormData] = useState({
        tipo_incidencia: incidencia?.tipo_incidencia || '',
        descripcion: incidencia?.descripcion || '',
        zona_texto: incidencia?.zona_texto || '',
        fecha_detectada: toDateInputValue(incidencia?.fecha_detectada) || getTodayInputDate(),
        fuente_ubicacion: incidencia?.latitud_mostrada && incidencia?.longitud_mostrada ? 'manual' : null,
        latitud_mostrada: incidencia?.latitud_mostrada || null,
        longitud_mostrada: incidencia?.longitud_mostrada || null
    })
    const [foto, setFoto] = useState(null)
    const [fotoPreview, setFotoPreview] = useState(incidencia?.url_foto || null)
    const [fotoRemoved, setFotoRemoved] = useState(false)
    const defaultAddress = useProfileAddressPrefill(setFormData, {
        latKey: 'latitud_mostrada',
        lngKey: 'longitud_mostrada',
        sourceKey: 'fuente_ubicacion'
    })

    // Cleanup blob URL on unmount to prevent memory leak
    useEffect(() => () => {
        if (isBlobPreview(fotoPreview)) {
            URL.revokeObjectURL(fotoPreview)
        }
    }, [fotoPreview])

    const clearError = () => {
        if (error) setError(null)
    }

    const clearFieldError = (field) => {
        if (errors[field]) {
            setErrors(prev => ({ ...prev, [field]: null }))
        }
    }

    const handlePhotoRemove = () => {
        setFotoRemoved(Boolean(incidencia?.url_foto_storage_path || incidencia?.url_foto))
        clearPreviewImage(fotoPreview, setFoto, setFotoPreview, clearError)
    }

    const handleGetLocation = async () => {
        try {
            clearError()
            const { lat, lng } = await getCurrentPosition()
            setFormData(p => ({ ...p, fuente_ubicacion: 'gps', latitud_mostrada: lat, longitud_mostrada: lng }))
            clearFieldError('zona_texto')
        } catch { setError('No se pudo obtener la ubicación') }
    }

    const validate = () => {
        const nextErrors = {}

        if (!formData.tipo_incidencia) {
            nextErrors.tipo_incidencia = 'Selecciona el tipo'
        }

        if (!formData.fecha_detectada) {
            nextErrors.fecha_detectada = 'Indica la fecha detectada'
        }

        if (!formData.zona_texto?.trim() && !formData.latitud_mostrada) {
            nextErrors.zona_texto = 'Indica la zona o usa ubicación GPS'
        }

        setErrors(nextErrors)
        return Object.keys(nextErrors).length === 0
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (loading) return // Prevent double submit
        if (!validate()) return

        setLoading(true)
        const previousPhotoReference = incidencia?.url_foto_storage_path || incidencia?.url_foto || null
        let uploadedPhotoPath = null
        try {
            let url_foto = previousPhotoReference
            if (fotoRemoved) {
                url_foto = null
            }
            const resolvedLocation = await ensureResolvedLocation({
                address: formData.zona_texto,
                lat: formData.latitud_mostrada,
                lng: formData.longitud_mostrada,
                source: formData.fuente_ubicacion
            })

            if (!resolvedLocation.lat || !resolvedLocation.lng) {
                setErrors(prev => ({
                    ...prev,
                    zona_texto: 'Selecciona una dirección válida de la lista o usa tu GPS'
                }))
                setError('Selecciona una zona válida de la lista o usa tu GPS para ubicar la incidencia.')
                setLoading(false)
                return
            }

            const { fuente_ubicacion, ...payload } = formData
            if (foto) {
                uploadedPhotoPath = await uploadImage(foto, 'via-fotos', userId)
                url_foto = uploadedPhotoPath
            }

            const nextPayload = {
                ...payload,
                zona_texto: resolvedLocation.address || formData.zona_texto?.trim() || '',
                latitud_mostrada: resolvedLocation.lat,
                longitud_mostrada: resolvedLocation.lng,
                url_foto
            }

            const savedIncidencia = isEditing
                ? await updateIncidenciaPublica(incidencia.id, nextPayload)
                : await createIncidenciaPublica({
                    usuario_id: userId,
                    ...nextPayload
                })

            if (previousPhotoReference && (fotoRemoved || (uploadedPhotoPath && previousPhotoReference !== uploadedPhotoPath))) {
                try {
                    await deleteImage('via-fotos', previousPhotoReference)
                } catch (cleanupError) {
                    console.warn('Could not remove replaced public issue photo:', cleanupError)
                }
            }
            uploadedPhotoPath = null

            onSuccess(savedIncidencia)
        } catch (err) {
            if (uploadedPhotoPath) {
                try {
                    await deleteImages('via-fotos', [uploadedPhotoPath])
                } catch (cleanupError) {
                    console.warn('Could not clean up public issue photo after failure:', cleanupError)
                }
            }
            setError('Error al reportar')
        } finally { setLoading(false) }
    }

    const tipoOptions = Object.entries(TIPO_INCIDENCIA_LABELS).map(([v, l]) => ({ value: v, label: l }))

    return (
        <ReportModalShell
            accentClass="from-warning-500 via-accent-500 to-primary-500"
            badge={isEditing ? 'Vía pública · editar' : 'Vía pública'}
            title={isEditing ? 'Editar incidencia' : 'Reportar incidencia'}
            subtitle="Averías, alumbrado, aceras y problemas de mantenimiento del barrio."
            onClose={onClose}
        >
            <form onSubmit={handleSubmit} className="max-h-[70vh] space-y-4 overflow-y-auto p-6">
                    {error && <Alert type="error" onClose={() => setError(null)}>{error}</Alert>}

                    <Select
                        label="Tipo *"
                        value={formData.tipo_incidencia}
                        onChange={e => {
                            clearError()
                            clearFieldError('tipo_incidencia')
                            setFormData(p => ({ ...p, tipo_incidencia: e.target.value }))
                        }}
                        options={tipoOptions}
                        placeholder="Selecciona"
                        error={errors.tipo_incidencia}
                    />
                    <Textarea
                        label="Descripción (opcional)"
                        value={formData.descripcion}
                        onChange={e => {
                            clearError()
                            clearFieldError('descripcion')
                            setFormData(p => ({ ...p, descripcion: e.target.value }))
                        }}
                        placeholder="Añade detalles del problema si quieres"
                        rows={3}
                    />

                    <div className="flex gap-3">
                        <LocationAssistButton
                            onClick={handleGetLocation}
                            active={formData.fuente_ubicacion === 'gps' && Boolean(formData.latitud_mostrada)}
                        />
                    </div>
                    {formData.fuente_ubicacion === 'manual' && formData.latitud_mostrada && (
                        <p className="text-xs text-success-400 -mt-2">
                            Ubicación seleccionada manualmente.
                        </p>
                    )}

                    <AddressAutocomplete
                        label="Zona *"
                        value={formData.zona_texto}
                        hint={
                            defaultAddress
                                ? 'Partimos de la dirección de tu perfil. Puedes cambiarla o usar el GPS.'
                                : 'Escribe la zona y elige una sugerencia, o usa tu GPS.'
                        }
                        onChange={val => {
                            clearError()
                            clearFieldError('zona_texto')
                            setFormData(p => ({
                                ...p,
                                zona_texto: val,
                                fuente_ubicacion: null,
                                latitud_mostrada: null,
                                longitud_mostrada: null
                            }))
                        }}
                        onSelect={place => {
                            clearError()
                            clearFieldError('zona_texto')
                            setFormData(p => ({
                                ...p,
                                zona_texto: place.address,
                                fuente_ubicacion: 'manual',
                                latitud_mostrada: place.lat,
                                longitud_mostrada: place.lng
                            }))
                        }}
                        placeholder="Calle o zona"
                        error={errors.zona_texto}
                        requireSelection
                        selectionConfirmed={Boolean(formData.latitud_mostrada && formData.longitud_mostrada)}
                        pendingSelectionHint="Selecciona una sugerencia antes de enviar la incidencia."
                    />
                    <div className="max-w-sm">
                        <DateInput
                            label="Fecha detectada *"
                            value={formData.fecha_detectada}
                            onChange={e => {
                                clearError()
                                clearFieldError('fecha_detectada')
                                setFormData(p => ({ ...p, fecha_detectada: e.target.value }))
                            }}
                            max={getTodayInputDate()}
                            error={errors.fecha_detectada}
                        />
                    </div>

                    <ReportInfoNote accentClass="border-warning-500/20 text-dark-300">
                        ℹ️ El aviso se publicará de forma inmediata para el resto del barrio.
                    </ReportInfoNote>

                    <ReportImageField
                        label="Foto (opcional)"
                        preview={fotoPreview}
                        emptyText="+ Foto"
                        onRemove={handlePhotoRemove}
                        onChange={(e) => {
                            const nextFile = e.target.files?.[0]
                            if (nextFile) {
                                setFotoRemoved(false)
                                replacePreviewImage(nextFile, fotoPreview, setFoto, setFotoPreview, setError, clearError, e.target)
                            }
                        }}
                    />

                    <div className="flex gap-3 pt-4">
                        <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancelar</button>
                        <button type="submit" disabled={loading} className="btn-primary flex-1">{loading ? <Spinner size="sm" /> : isEditing ? 'Guardar cambios' : 'Reportar'}</button>
                    </div>
            </form>
        </ReportModalShell>
    )
}

function TimoFormModal({ timo, userId, onClose, onSuccess }) {
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [errors, setErrors] = useState({})
    const isEditing = Boolean(timo)
    const [formData, setFormData] = useState({
        tipo_timo: timo?.tipo_timo || '',
        titulo: timo?.titulo || '',
        descripcion: timo?.descripcion || '',
        zona_texto: timo?.zona_texto || '',
        fecha_suceso: toDateInputValue(timo?.fecha_suceso) || getTodayInputDate(),
        fuente_ubicacion: timo?.latitud_mostrada && timo?.longitud_mostrada ? 'manual' : null,
        latitud_mostrada: timo?.latitud_mostrada || null,
        longitud_mostrada: timo?.longitud_mostrada || null
    })
    const [foto, setFoto] = useState(null)
    const [fotoPreview, setFotoPreview] = useState(timo?.url_foto || null)
    const [fotoRemoved, setFotoRemoved] = useState(false)
    const defaultAddress = useProfileAddressPrefill(setFormData, {
        latKey: 'latitud_mostrada',
        lngKey: 'longitud_mostrada',
        sourceKey: 'fuente_ubicacion'
    })

    // Cleanup blob URL on unmount to prevent memory leak
    useEffect(() => () => {
        if (isBlobPreview(fotoPreview)) {
            URL.revokeObjectURL(fotoPreview)
        }
    }, [fotoPreview])

    const clearError = () => {
        if (error) setError(null)
    }

    const clearFieldError = (field) => {
        if (errors[field]) {
            setErrors(prev => ({ ...prev, [field]: null }))
        }
    }

    const handlePhotoRemove = () => {
        setFotoRemoved(Boolean(timo?.url_foto_storage_path || timo?.url_foto))
        clearPreviewImage(fotoPreview, setFoto, setFotoPreview, clearError)
    }

    const handleGetLocation = async () => {
        try {
            clearError()
            const { lat, lng } = await getCurrentPosition()
            setFormData(p => ({ ...p, fuente_ubicacion: 'gps', latitud_mostrada: lat, longitud_mostrada: lng }))
            clearFieldError('zona_texto')
        } catch { setError('No se pudo obtener la ubicación') }
    }

    const validate = () => {
        const nextErrors = {}

        if (!formData.tipo_timo) {
            nextErrors.tipo_timo = 'Selecciona el tipo'
        }

        if (!formData.titulo?.trim()) {
            nextErrors.titulo = 'Añade un título breve'
        }

        if (!formData.fecha_suceso) {
            nextErrors.fecha_suceso = 'Indica la fecha del suceso'
        }

        if (!formData.zona_texto?.trim() && !formData.latitud_mostrada) {
            nextErrors.zona_texto = 'Indica la zona o usa ubicación GPS'
        }

        setErrors(nextErrors)
        return Object.keys(nextErrors).length === 0
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (loading) return // Prevent double submit
        if (!validate()) return

        setLoading(true)
        const previousPhotoReference = timo?.url_foto_storage_path || timo?.url_foto || null
        let uploadedPhotoPath = null
        try {
            let url_foto = previousPhotoReference
            if (fotoRemoved) {
                url_foto = null
            }
            const resolvedLocation = await ensureResolvedLocation({
                address: formData.zona_texto,
                lat: formData.latitud_mostrada,
                lng: formData.longitud_mostrada,
                source: formData.fuente_ubicacion
            })

            if (!resolvedLocation.lat || !resolvedLocation.lng) {
                setErrors(prev => ({
                    ...prev,
                    zona_texto: 'Selecciona una dirección válida de la lista o usa tu GPS'
                }))
                setError('Selecciona una zona válida de la lista o usa tu GPS para ubicar el aviso.')
                setLoading(false)
                return
            }

            const { fuente_ubicacion, ...payload } = formData
            if (foto) {
                uploadedPhotoPath = await uploadImage(foto, 'timos-fotos', userId)
                url_foto = uploadedPhotoPath
            }

            const nextPayload = {
                ...payload,
                zona_texto: resolvedLocation.address || formData.zona_texto?.trim() || '',
                latitud_mostrada: resolvedLocation.lat,
                longitud_mostrada: resolvedLocation.lng,
                url_foto,
                estado_validacion: 'validado'
            }

            const savedTimo = isEditing
                ? await updateTimo(timo.id, nextPayload)
                : await createTimo({
                    usuario_id: userId,
                    ...nextPayload
                })

            if (previousPhotoReference && (fotoRemoved || (uploadedPhotoPath && previousPhotoReference !== uploadedPhotoPath))) {
                try {
                    await deleteImage('timos-fotos', previousPhotoReference)
                } catch (cleanupError) {
                    console.warn('Could not remove replaced scam photo:', cleanupError)
                }
            }
            uploadedPhotoPath = null

            onSuccess(savedTimo)
        } catch (err) {
            if (uploadedPhotoPath) {
                try {
                    await deleteImages('timos-fotos', [uploadedPhotoPath])
                } catch (cleanupError) {
                    console.warn('Could not clean up scam photo after failure:', cleanupError)
                }
            }
            setError('Error al reportar')
        } finally { setLoading(false) }
    }

    const tipoOptions = Object.entries(TIPO_TIMO_LABELS).map(([v, l]) => ({ value: v, label: l }))

    return (
        <ReportModalShell
            accentClass="from-danger-500 via-accent-500 to-warning-500"
            badge={isEditing ? 'Timos · editar' : 'Timos y fraudes'}
            title={isEditing ? 'Editar timo o estafa' : 'Reportar timo o estafa'}
            subtitle="Mensajes dudosos, falsos técnicos, vendedores puerta a puerta o intentos de engaño."
            onClose={onClose}
        >
            <form onSubmit={handleSubmit} className="max-h-[70vh] space-y-4 overflow-y-auto p-6">
                    {error && <Alert type="error" onClose={() => setError(null)}>{error}</Alert>}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Select
                            label="Tipo de engaño *"
                            value={formData.tipo_timo}
                            onChange={e => {
                                clearError()
                                clearFieldError('tipo_timo')
                                setFormData(p => ({ ...p, tipo_timo: e.target.value }))
                            }}
                            options={tipoOptions}
                            placeholder="Selecciona"
                            error={errors.tipo_timo}
                        />
                        <Input
                            label="Título breve *"
                            value={formData.titulo}
                            onChange={e => {
                                clearError()
                                clearFieldError('titulo')
                                setFormData(p => ({ ...p, titulo: e.target.value }))
                            }}
                            placeholder="Ej: Falso revisor de gas"
                            error={errors.titulo}
                        />
                    </div>

                    <Textarea
                        label="Descripción detallada"
                        value={formData.descripcion}
                        onChange={e => {
                            clearError()
                            setFormData(p => ({ ...p, descripcion: e.target.value }))
                        }}
                        placeholder="Cuenta qué pasó para alertar a otros..."
                        rows={3}
                    />

                    <div className="flex gap-3">
                        <LocationAssistButton
                            onClick={handleGetLocation}
                            active={formData.fuente_ubicacion === 'gps' && Boolean(formData.latitud_mostrada)}
                        />
                    </div>
                    {formData.fuente_ubicacion === 'manual' && formData.latitud_mostrada && (
                        <p className="text-xs text-success-400 -mt-2">
                            Ubicación seleccionada manualmente.
                        </p>
                    )}

                    <AddressAutocomplete
                        label="Zona aproximada *"
                        value={formData.zona_texto}
                        hint={
                            defaultAddress
                                ? 'Partimos de la dirección de tu perfil. Puedes cambiarla o usar el GPS.'
                                : 'Escribe la zona y elige una sugerencia, o usa tu GPS.'
                        }
                        onChange={val => {
                            clearError()
                            clearFieldError('zona_texto')
                            setFormData(p => ({
                                ...p,
                                zona_texto: val,
                                fuente_ubicacion: null,
                                latitud_mostrada: null,
                                longitud_mostrada: null
                            }))
                        }}
                        onSelect={place => {
                            clearError()
                            clearFieldError('zona_texto')
                            setFormData(p => ({
                                ...p,
                                zona_texto: place.address,
                                fuente_ubicacion: 'manual',
                                latitud_mostrada: place.lat,
                                longitud_mostrada: place.lng
                            }))
                        }}
                        placeholder="Calle o zona"
                        error={errors.zona_texto}
                        requireSelection
                        selectionConfirmed={Boolean(formData.latitud_mostrada && formData.longitud_mostrada)}
                        pendingSelectionHint="Selecciona una sugerencia antes de enviar el aviso."
                    />
                    <div className="max-w-sm">
                        <DateInput
                            label="Fecha del suceso *"
                            value={formData.fecha_suceso}
                            onChange={e => {
                                clearError()
                                clearFieldError('fecha_suceso')
                                setFormData(p => ({ ...p, fecha_suceso: e.target.value }))
                            }}
                            max={getTodayInputDate()}
                            error={errors.fecha_suceso}
                        />
                    </div>

                    <ReportImageField
                        label="Foto o prueba (opcional)"
                        preview={fotoPreview}
                        emptyText="+ Imagen"
                        onRemove={handlePhotoRemove}
                        onChange={(e) => {
                            const nextFile = e.target.files?.[0]
                            if (nextFile) {
                                setFotoRemoved(false)
                                replacePreviewImage(nextFile, fotoPreview, setFoto, setFotoPreview, setError, clearError, e.target)
                            }
                        }}
                    />

                    <ReportInfoNote accentClass="border-danger-500/20 text-dark-300">
                        ℹ️ Tu aviso se publicará de forma inmediata en el tablón general.
                    </ReportInfoNote>

                    <div className="flex gap-3 pt-4">
                        <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancelar</button>
                        <button type="submit" disabled={loading} className="btn-primary flex-1">{loading ? <Spinner size="sm" /> : isEditing ? 'Guardar cambios' : 'Alertar vecinos'}</button>
                    </div>
            </form>
        </ReportModalShell>
    )
}

// MascotaCard Component
function MascotaCard({ mascota, isOwner, onEdit, onMarkFound, onDelete }) {
    return (
        <motion.div
            variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }}
            className={`card-hover flex gap-4 relative ${mascota.encontrado ? 'opacity-60' : ''}`}
            style={{ borderLeft: '3px solid #a855f7' }}
        >
            {mascota.url_foto ? (
                <img
                    src={mascota.url_foto}
                    alt={mascota.nombre_animal}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover flex-shrink-0"
                />
            ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                    <span className="text-3xl">🐾</span>
                </div>
            )}

            <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2 mb-1">
                    <h3 className="text-lg font-semibold text-white truncate">
                        {mascota.nombre_animal}
                    </h3>
                    <div className="flex gap-1 flex-shrink-0">
                        {mascota.encontrado && (
                            <span className="badge bg-success-500/20 text-success-400">✓ Encontrado</span>
                        )}
                        {!mascota.encontrado && (
                            <span className="badge bg-purple-500/20 text-purple-400">Perdido</span>
                        )}
                    </div>
                </div>

                <p className="text-dark-400 text-sm line-clamp-2">
                    {mascota.descripcion || 'Sin descripción'}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-dark-500">
                    <span>📍 {mascota.zona_texto}</span>
                    <span>📅 {formatDate(mascota.fecha_desaparicion)}</span>
                </div>

                {isOwner && !mascota.encontrado && (
                    <div className="flex gap-2 mt-3">
                        <button
                            onClick={() => onMarkFound(mascota.id)}
                            className="text-xs bg-success-500/20 text-success-400 px-3 py-1.5 rounded-lg hover:bg-success-500/30 transition"
                        >
                            Marcar como encontrado
                        </button>
                        <button
                            onClick={() => onEdit(mascota)}
                            className="text-xs bg-dark-700 text-dark-300 px-3 py-1.5 rounded-lg hover:bg-dark-600 transition"
                        >
                            Editar
                        </button>
                        <button
                            onClick={onDelete}
                            className="text-xs text-danger-400 px-2 py-1.5 hover:bg-danger-500/20 rounded-lg transition"
                        >
                            🗑️
                        </button>
                    </div>
                )}
            </div>
        </motion.div>
    )
}

// MascotaFormModal Component
function MascotaFormModal({ mascota, userId, onClose, onSuccess }) {
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [formData, setFormData] = useState({
        nombre_animal: mascota?.nombre_animal || '',
        descripcion: mascota?.descripcion || '',
        zona_texto: mascota?.zona_texto || '',
        fecha_desaparicion: toDateInputValue(mascota?.fecha_desaparicion) || getTodayInputDate(),
        latitud_mostrada: mascota?.latitud_mostrada || null,
        longitud_mostrada: mascota?.longitud_mostrada || null
    })
    const [foto, setFoto] = useState(null)
    const [fotoPreview, setFotoPreview] = useState(mascota?.url_foto || null)
    const [fotoRemoved, setFotoRemoved] = useState(false)

    // Cleanup blob URL on unmount to prevent memory leak
    // Only revoke if it's a blob URL (not an existing URL from mascota)
    useEffect(() => () => {
        if (isBlobPreview(fotoPreview)) {
            URL.revokeObjectURL(fotoPreview)
        }
    }, [fotoPreview])

    const isEditing = !!mascota
    const clearError = () => {
        if (error) setError(null)
    }

    const handlePhotoRemove = () => {
        setFotoRemoved(Boolean(mascota?.url_foto_storage_path || mascota?.url_foto))
        clearPreviewImage(fotoPreview, setFoto, setFotoPreview, clearError)
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (loading) return // Prevent double submit
        if (!formData.zona_texto.trim()) {
            setError('La última ubicación es obligatoria')
            return
        }

        setLoading(true)
        const previousPhotoReference = mascota?.url_foto_storage_path || mascota?.url_foto || null
        let uploadedPhotoPath = null
        try {
            const normalizedAnimalName = formData.nombre_animal.trim() || 'Desconocido'
            let url_foto = previousPhotoReference
            if (fotoRemoved) {
                url_foto = null
            }
            const resolvedLocation = await ensureResolvedLocation({
                address: formData.zona_texto,
                lat: formData.latitud_mostrada,
                lng: formData.longitud_mostrada
            })

            if (!resolvedLocation.lat || !resolvedLocation.lng) {
                setError('Selecciona una ubicación válida de la lista para que la alerta aparezca en el mapa.')
                setLoading(false)
                return
            }

            if (foto) {
                uploadedPhotoPath = await uploadImage(foto, 'mascotas-fotos', userId)
                url_foto = uploadedPhotoPath
            }

            const data = {
                ...formData,
                nombre_animal: normalizedAnimalName,
                zona_texto: resolvedLocation.address || formData.zona_texto?.trim() || '',
                latitud_mostrada: resolvedLocation.lat,
                longitud_mostrada: resolvedLocation.lng,
                url_foto
            }

            if (isEditing) {
                await updateAnimalPerdido(mascota.id, data)
            } else {
                await createAnimalPerdido({ usuario_id: userId, ...data })
            }

            if (previousPhotoReference && (fotoRemoved || (uploadedPhotoPath && previousPhotoReference !== uploadedPhotoPath))) {
                try {
                    await deleteImage('mascotas-fotos', previousPhotoReference)
                } catch (cleanupError) {
                    console.warn('Could not remove replaced pet photo:', cleanupError)
                }
            }
            uploadedPhotoPath = null

            onSuccess()
        } catch (err) {
            console.error(err)
            if (uploadedPhotoPath) {
                try {
                    await deleteImages('mascotas-fotos', [uploadedPhotoPath])
                } catch (cleanupError) {
                    console.warn('Could not clean up pet photo after failure:', cleanupError)
                }
            }
            setError('Error al guardar')
        } finally {
            setLoading(false)
        }
    }

    const handleFotoChange = (e) => {
        const file = e.target.files?.[0]
        if (file) {
            setFotoRemoved(false)
            replacePreviewImage(file, fotoPreview, setFoto, setFotoPreview, setError, clearError, e.target)
        }
    }

    return (
        <ReportModalShell
            accentClass="from-success-500 via-primary-500 to-accent-500"
            badge={isEditing ? 'Mascotas · editar' : 'Mascotas'}
            title={isEditing ? 'Editar alerta de mascota' : 'Reportar mascota perdida'}
            subtitle="Comparte la última zona vista y una foto para que el aviso se difunda rápido."
            onClose={onClose}
        >
            <div className="max-h-[70vh] overflow-y-auto p-6">
                {error && <Alert type="error" onClose={() => setError(null)} className="mb-4">{error}</Alert>}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <Input
                        label="Nombre del animal"
                        value={formData.nombre_animal}
                        onChange={(e) => {
                            clearError()
                            setFormData(p => ({ ...p, nombre_animal: e.target.value }))
                        }}
                        placeholder="Ej: Max, Luna o Desconocido"
                        hint="Si no lo sabes, puedes dejarlo vacío y se guardará como Desconocido."
                    />

                    <Textarea
                        label="Descripción"
                        value={formData.descripcion}
                        onChange={(e) => {
                            clearError()
                            setFormData(p => ({ ...p, descripcion: e.target.value }))
                        }}
                        placeholder="Raza, color, características, collar..."
                        rows={3}
                    />

                    <AddressAutocomplete
                        label="Última ubicación vista *"
                        value={formData.zona_texto}
                        hint="Escribe la zona y elige una sugerencia para ubicar la alerta en el mapa."
                        onChange={(val) => {
                            clearError()
                            setFormData(p => ({
                                ...p,
                                zona_texto: val,
                                latitud_mostrada: null,
                                longitud_mostrada: null
                            }))
                        }}
                        onSelect={(place) => {
                            clearError()
                            setFormData(p => ({
                                ...p,
                                zona_texto: place.address,
                                latitud_mostrada: place.lat,
                                longitud_mostrada: place.lng
                            }))
                        }}
                        placeholder="Calle donde se vio por última vez..."
                        requireSelection
                        selectionConfirmed={Boolean(formData.latitud_mostrada && formData.longitud_mostrada)}
                        pendingSelectionHint="Selecciona una sugerencia antes de publicar la alerta."
                    />

                    <DateInput
                        label="Fecha de desaparición"
                        value={formData.fecha_desaparicion}
                        onChange={(e) => {
                            clearError()
                            setFormData(p => ({ ...p, fecha_desaparicion: e.target.value }))
                        }}
                        max={getTodayInputDate()}
                    />

                    <ReportInfoNote accentClass="border-success-500/20 text-dark-300">
                        ℹ️ Las alertas de mascotas se publican al instante para acelerar su difusión entre vecinos.
                    </ReportInfoNote>

                    <ReportImageField
                        label="Foto del animal"
                        preview={fotoPreview}
                        emptyText="+ Añadir foto"
                        onRemove={handlePhotoRemove}
                        onChange={handleFotoChange}
                    />

                    <div className="flex gap-3 pt-2">
                        <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancelar</button>
                        <button type="submit" disabled={loading} className="btn-primary flex-1">
                            {loading ? <Spinner size="sm" /> : (isEditing ? 'Guardar' : 'Publicar')}
                        </button>
                    </div>
                </form>
            </div>
        </ReportModalShell>
    )
}
