'use client'
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Header, BottomNav } from '@/components/layout/Header'
import { Spinner, EmptyState, Alert, Tabs, ConfirmDialog, PaginationControls } from '@/components/ui/Common'
import MercadoComposerModal from '@/components/mercado/MercadoComposerModal'
import ProfessionalContactModal from '@/components/mercado/ProfessionalContactModal'
import ProfessionalCover from '@/components/mercado/ProfessionalCover'
import MarketplaceImageLightbox from '@/components/mercado/MarketplaceImageLightbox'
import TutorialOverlay from '@/components/tutorial/TutorialOverlay'
import { Select, PriceInput } from '@/components/ui/FormFields'
import {
    deleteAnuncio,
    deleteProfessionalContact,
    getAnunciosMercadoPage,
    getMarketplaceUserSummary,
    getMisAnunciosPage,
    getMyProfessionalContacts,
    getProfessionalContactsPage,
    markTutorialSeen,
    updateAnuncio
} from '@/lib/supabase'
import {
    CATEGORIA_PROFESIONAL_LABELS,
    MAX_ACTIVE_MARKETPLACE_ITEMS,
    MAX_PROFESSIONAL_CONTACTS_PER_USER,
    HOME_TUTORIAL_VERSION,
    TIPO_OPERACION_LABELS,
    TIPO_CONTACTO_PROFESIONAL_LABELS,
    CATEGORIA_MERCADO_LABELS,
    formatPrice,
    formatTimeAgo,
    getMarketplacePublicationLabel,
    getMarketplacePublicationOptions,
    getCurrentAppPath,
    getLoginRedirectUrl
} from '@/lib/utils'

const MARKET_PAGE_SIZE = 12

function getMarketplaceStatusBadgeClass(status) {
    if (status === 'reservado') return 'badge-warning'
    if (status === 'vendido' || status === 'devuelto') return 'badge-gray'
    return 'badge-success'
}

function getProfessionalCategoryBadgeClass(category) {
    if (category === 'seguridad') return 'badge-danger'
    if (category === 'reformas' || category === 'jardineria') return 'badge-warning'
    if (category === 'tecnologia' || category === 'asesoria') return 'badge-primary'
    return 'badge-success'
}

export default function MercadoPageClient({ initialTab = 'todos', initialComposer = false, tutorialMode = false }) {
    const router = useRouter()
    const { user, profile, loading: authLoading } = useAuth()
    const isAdmin = profile?.rol === 'administrador_barrio'
    const [anuncios, setAnuncios] = useState([])
    const [misAnuncios, setMisAnuncios] = useState([])
    const [professionalContacts, setProfessionalContacts] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const [activeTab, setActiveTab] = useState(initialTab)
    const [deleteTarget, setDeleteTarget] = useState(null)
    const [professionalDeleteTarget, setProfessionalDeleteTarget] = useState(null)
    const [showCreateForm, setShowCreateForm] = useState(false)
    const [showProfessionalForm, setShowProfessionalForm] = useState(false)
    const [initialComposerHandled, setInitialComposerHandled] = useState(false)
    const [currentPage, setCurrentPage] = useState(1)
    const [totalCount, setTotalCount] = useState(0)
    const [misTotalCount, setMisTotalCount] = useState(0)
    const [refreshNonce, setRefreshNonce] = useState(0)
    const [myProfessionalContacts, setMyProfessionalContacts] = useState([])
    const [professionalFormInitial, setProfessionalFormInitial] = useState(null)
    const [marketLimitStatus, setMarketLimitStatus] = useState({
        activeCount: 0,
        maxActiveItems: MAX_ACTIVE_MARKETPLACE_ITEMS,
        canCreate: true,
        slotsLeft: MAX_ACTIVE_MARKETPLACE_ITEMS
    })
    const [imageViewerState, setImageViewerState] = useState({
        isOpen: false,
        title: '',
        photos: [],
        index: 0
    })

    // Search and filters
    const [busqueda, setBusqueda] = useState('')
    const [searchTerm, setSearchTerm] = useState('')
    const [filtroCategoria, setFiltroCategoria] = useState('')
    const [filtroOperacion, setFiltroOperacion] = useState('')
    const [precioMin, setPrecioMin] = useState('')
    const [precioMax, setPrecioMax] = useState('')
    const [busquedaProfesional, setBusquedaProfesional] = useState('')
    const [professionalSearchTerm, setProfessionalSearchTerm] = useState('')
    const [filtroCategoriaProfesional, setFiltroCategoriaProfesional] = useState('')
    const [includePausedProfessionals, setIncludePausedProfessionals] = useState(false)

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            setSearchTerm(busqueda)
        }, 300)

        return () => {
            clearTimeout(timeoutId)
        }
    }, [busqueda])

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            setProfessionalSearchTerm(busquedaProfesional)
        }, 300)

        return () => {
            clearTimeout(timeoutId)
        }
    }, [busquedaProfesional])

    useEffect(() => {
        setActiveTab(initialTab)
    }, [initialTab])

    useEffect(() => {
        setCurrentPage(1)
    }, [activeTab, searchTerm, filtroCategoria, filtroOperacion, precioMin, precioMax, professionalSearchTerm, filtroCategoriaProfesional, includePausedProfessionals])

    const clearComposerQueryParam = useCallback(() => {
        if (typeof window === 'undefined') return

        const url = new URL(window.location.href)
        url.searchParams.delete('nuevo')
        const search = url.searchParams.toString()
        router.replace(`${url.pathname}${search ? `?${search}` : ''}`, { scroll: false })
    }, [router])

    const loadData = useCallback(async () => {
        if (!user) return

        try {
            setLoading(true)
            if (activeTab === 'mis') {
                setMisAnuncios([])
            } else if (activeTab === 'profesionales') {
                setProfessionalContacts([])
            } else {
                setAnuncios([])
            }

            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Timeout cargando datos')), 15000)
            )

            const filters = {
                busqueda: searchTerm,
                categoria: filtroCategoria || null,
                operacion: filtroOperacion || null,
                precioMin: precioMin ? parseFloat(precioMin) : null,
                precioMax: precioMax ? parseFloat(precioMax) : null,
                page: currentPage,
                pageSize: MARKET_PAGE_SIZE
            }

            const pagePromise = activeTab === 'mis'
                ? getMisAnunciosPage(user.id, filters)
                : activeTab === 'profesionales'
                    ? getProfessionalContactsPage({
                        busqueda: professionalSearchTerm,
                        categoria: filtroCategoriaProfesional || null,
                        includePaused: includePausedProfessionals,
                        page: currentPage,
                        pageSize: MARKET_PAGE_SIZE
                    })
                    : getAnunciosMercadoPage(filters)

            const pageData = await Promise.race([pagePromise, timeoutPromise])

            if (activeTab === 'mis') {
                setMisAnuncios(pageData.records || [])
                setTotalCount(pageData.totalCount || 0)
            } else if (activeTab === 'profesionales') {
                setProfessionalContacts(pageData.records || [])
                setTotalCount(pageData.totalCount || 0)
            } else {
                setAnuncios(pageData.records || [])
                setTotalCount(pageData.totalCount || 0)
            }
        } catch (err) {
            console.error('Error loading anuncios:', err)
            setError(activeTab === 'profesionales'
                ? 'Error al cargar la agenda profesional. Inténtalo de nuevo.'
                : 'Error al cargar los anuncios. Inténtalo de nuevo.')
        } finally {
            setLoading(false)
        }
    }, [user, searchTerm, filtroCategoria, filtroOperacion, precioMin, precioMax, activeTab, currentPage, professionalSearchTerm, filtroCategoriaProfesional, includePausedProfessionals])

    const loadMarketplaceSummary = useCallback(async () => {
        if (!user) return

        try {
            const summary = await getMarketplaceUserSummary(user.id)
            setMisTotalCount(summary.totalCount || 0)
            setMarketLimitStatus({
                activeCount: summary.activeCount || 0,
                maxActiveItems: summary.maxActiveItems || MAX_ACTIVE_MARKETPLACE_ITEMS,
                canCreate: summary.canCreate ?? true,
                slotsLeft: summary.slotsLeft ?? MAX_ACTIVE_MARKETPLACE_ITEMS
            })
        } catch (summaryError) {
            console.error('Error loading marketplace summary:', summaryError)
            setError('Error al cargar el estado del mercado. Inténtalo de nuevo.')
        }
    }, [user])

    const loadMyProfessionalContacts = useCallback(async () => {
        if (!user) return

        try {
            const contacts = await getMyProfessionalContacts(user.id)
            setMyProfessionalContacts(contacts || [])
        } catch (professionalError) {
            console.error('Error loading professional contacts:', professionalError)
            setError('No se pudieron cargar tus fichas profesionales.')
        }
    }, [user])

    useEffect(() => {
        if (!initialComposer || initialComposerHandled || !user || (!tutorialMode && loading)) {
            return
        }

        if (tutorialMode || marketLimitStatus.canCreate) {
            setShowCreateForm(true)
        }

        clearComposerQueryParam()
        setInitialComposerHandled(true)
    }, [initialComposer, initialComposerHandled, user, loading, marketLimitStatus.canCreate, clearComposerQueryParam, tutorialMode])

    useEffect(() => {
        if (!authLoading) {
            if (!user) {
                router.replace(getLoginRedirectUrl(getCurrentAppPath()))
                return
            }
            loadData()
        }
    }, [user, authLoading, router, loadData, refreshNonce])

    useEffect(() => {
        if (!authLoading && user) {
            loadMarketplaceSummary()
        }
    }, [user, authLoading, loadMarketplaceSummary, refreshNonce])

    useEffect(() => {
        if (!authLoading && user) {
            loadMyProfessionalContacts()
        }
    }, [user, authLoading, loadMyProfessionalContacts, refreshNonce])

    const handleDelete = async () => {
        if (!deleteTarget) return false

        try {
            await deleteAnuncio(deleteTarget)
            setDeleteTarget(null)
            if (activeTab === 'mis' && misAnuncios.length === 1 && currentPage > 1) {
                setCurrentPage((prev) => Math.max(1, prev - 1))
            } else if (activeTab === 'todos' && anuncios.length === 1 && currentPage > 1) {
                setCurrentPage((prev) => Math.max(1, prev - 1))
            } else {
                setRefreshNonce((prev) => prev + 1)
            }
            return true
        } catch (err) {
            console.error('Error deleting anuncio:', err)
            setError('Error al eliminar el anuncio')
            return false
        }
    }

    const handleDeleteProfessional = async () => {
        if (!professionalDeleteTarget) return false

        try {
            await deleteProfessionalContact(professionalDeleteTarget)
            setProfessionalDeleteTarget(null)
            if (activeTab === 'profesionales' && professionalContacts.length === 1 && currentPage > 1) {
                setCurrentPage((prev) => Math.max(1, prev - 1))
            } else {
                setRefreshNonce((prev) => prev + 1)
            }
            return true
        } catch (err) {
            console.error('Error deleting professional contact:', err)
            setError('Error al eliminar la ficha profesional')
            return false
        }
    }

    const openProfessionalForm = (contact = null) => {
        setProfessionalFormInitial(contact)
        setShowProfessionalForm(true)
    }

    const closeProfessionalForm = () => {
        setShowProfessionalForm(false)
        setProfessionalFormInitial(null)
    }

    const handleToggleActive = async (anuncio) => {
        try {
            setError(null)
            if (anuncio.estado_publicacion === 'vendido' || anuncio.estado_publicacion === 'devuelto') {
                setError('Cambia el estado del anuncio a disponible o reservado antes de volver a publicarlo.')
                return
            }
            await updateAnuncio(anuncio.id, { activo: !anuncio.activo })
            setRefreshNonce((prev) => prev + 1)
        } catch (err) {
            console.error('Error toggling anuncio:', err)
            setError(err.message || 'Error al actualizar la visibilidad del anuncio')
        }
    }

    const handleUpdatePublicationState = async (anuncio, nextState) => {
        try {
            setError(null)
            await updateAnuncio(anuncio.id, {
                estado_publicacion: nextState,
                activo: nextState === 'vendido' || nextState === 'devuelto' ? false : anuncio.activo
            })
            setRefreshNonce((prev) => prev + 1)
        } catch (err) {
            console.error('Error updating marketplace publication state:', err)
            setError(err.message || 'Error al actualizar el estado del anuncio')
        }
    }

    const openImageViewer = (title, photos) => {
        setImageViewerState({
            isOpen: true,
            title,
            photos,
            index: 0
        })
    }

    const handleOpenImageViewer = (anuncio) => {
        const photos = (anuncio.fotos || [])
            .map((foto) => foto?.url_foto || foto?.url)
            .filter(Boolean)

        if (photos.length) openImageViewer(anuncio.titulo, photos)
    }

    const handleCloseImageViewer = () => {
        setImageViewerState((current) => ({ ...current, isOpen: false }))
    }

    const handlePreviousImage = () => {
        setImageViewerState((current) => {
            const totalPhotos = current.photos.length || 1
            return {
                ...current,
                index: (current.index - 1 + totalPhotos) % totalPhotos
            }
        })
    }

    const handleNextImage = () => {
        setImageViewerState((current) => {
            const totalPhotos = current.photos.length || 1
            return {
                ...current,
                index: (current.index + 1) % totalPhotos
            }
        })
    }

    const clearFilters = () => {
        if (activeTab === 'profesionales') {
            setBusquedaProfesional('')
            setFiltroCategoriaProfesional('')
            return
        }

        setBusqueda('')
        setFiltroCategoria('')
        setFiltroOperacion('')
        setPrecioMin('')
        setPrecioMax('')
    }

    const isProfessionalTab = activeTab === 'profesionales'
    const hasActiveFilters = isProfessionalTab
        ? Boolean(busquedaProfesional || filtroCategoriaProfesional)
        : Boolean(busqueda || filtroCategoria || filtroOperacion || precioMin || precioMax)
    const categoriaOptions = [
        { value: '', label: 'Categoría' },
        ...Object.entries(CATEGORIA_MERCADO_LABELS).map(([value, label]) => ({ value, label }))
    ]
    const professionalCategoryOptions = [
        { value: '', label: 'Categoría profesional' },
        ...Object.entries(CATEGORIA_PROFESIONAL_LABELS).map(([value, label]) => ({ value, label }))
    ]

    const operacionOptions = [
        { value: '', label: 'Operación' },
        ...Object.entries(TIPO_OPERACION_LABELS).map(([value, label]) => ({ value, label }))
    ]

    const tabs = [
        { id: 'todos', label: 'Mercadillo' },
        { id: 'profesionales', label: 'Agenda profesional' },
        { id: 'mis', label: `Mis anuncios (${misTotalCount})` }
    ]

    const handleTabChange = (nextTab) => {
        setActiveTab(nextTab)
        setCurrentPage(1)
        router.replace(
            nextTab === 'mis'
                ? '/mercado?tab=mis'
                : nextTab === 'profesionales'
                    ? '/mercado?tab=profesionales'
                    : '/mercado',
            { scroll: false }
        )
    }

    const handleCreateSuccess = async () => {
        setShowCreateForm(false)
        handleTabChange('mis')
        setRefreshNonce((prev) => prev + 1)
    }

    const handleProfessionalSuccess = async () => {
        closeProfessionalForm()
        setRefreshNonce((prev) => prev + 1)
    }

    const handleCloseTutorial = async () => {
        try {
            if (user?.id) {
                await markTutorialSeen(user.id, HOME_TUTORIAL_VERSION)
            }
        } catch (tutorialError) {
            console.error('Error finishing marketplace tutorial:', tutorialError)
        } finally {
            router.replace('/')
        }
    }

    const displayedAnuncios = activeTab === 'mis' ? misAnuncios : anuncios
    const displayedProfessionalContacts = professionalContacts
    const hasMarketplaceLimitReached = !marketLimitStatus.canCreate
    const extraAdsToHide = Math.max(marketLimitStatus.activeCount - marketLimitStatus.maxActiveItems, 0)
    const hasProfessionalLimitReached = myProfessionalContacts.length >= MAX_PROFESSIONAL_CONTACTS_PER_USER
    const displayedRecordsCount = isProfessionalTab ? displayedProfessionalContacts.length : displayedAnuncios.length

    if (authLoading || !user) {
        return (
            <div className="min-h-screen bg-dark-950 flex items-center justify-center">
                <Spinner size="xl" />
            </div>
        )
    }

    return (
        <div className="page-container">
            <Header />

            <main className="page-content">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                    <div>
                        <h1 className="text-2xl font-bold text-dark-100">Mercado Vecinal</h1>
                        <p className="text-dark-400">Compra y presta en el mercadillo, y descubre o recomienda profesionales de confianza del barrio</p>
                    </div>

                    {user && (
                        isProfessionalTab ? (
                            <button
                                type="button"
                                onClick={() => openProfessionalForm(null)}
                                className="btn-primary"
                                disabled={hasProfessionalLimitReached}
                                title={hasProfessionalLimitReached
                                    ? `Has alcanzado el límite de ${MAX_PROFESSIONAL_CONTACTS_PER_USER} fichas`
                                    : undefined}
                            >
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                </svg>
                                Añadir ficha
                            </button>
                        ) : hasMarketplaceLimitReached ? (
                            <button
                                type="button"
                                onClick={() => handleTabChange('mis')}
                                className="btn-secondary"
                                title="Revisa y gestiona tus anuncios activos"
                            >
                                Gestionar mis anuncios
                            </button>
                        ) : (
                            <button type="button" onClick={() => setShowCreateForm(true)} className="btn-primary">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                </svg>
                                Nuevo anuncio
                            </button>
                        )
                    )}
                </div>

                {error && (
                    <Alert type="error" onClose={() => setError(null)} className="mb-4">
                        {error}
                    </Alert>
                )}

                {!isProfessionalTab && hasMarketplaceLimitReached && (
                    <Alert type="warning" className="mb-4">
                        Has alcanzado el límite de {marketLimitStatus.maxActiveItems} anuncios activos. Oculta o elimina
                        {extraAdsToHide > 0
                            ? ` al menos ${extraAdsToHide} anuncio${extraAdsToHide !== 1 ? 's' : ''}`
                            : ' alguno de tus anuncios'}
                        {' '}para publicar nuevos.
                    </Alert>
                )}

                {isProfessionalTab && hasProfessionalLimitReached && (
                    <Alert type="warning" className="mb-4">
                        Has alcanzado el límite de {MAX_PROFESSIONAL_CONTACTS_PER_USER} fichas profesionales por usuario. Elimina alguna para añadir otra nueva.
                    </Alert>
                )}

                <div className="mb-6">
                    <Tabs tabs={tabs} activeTab={activeTab} onChange={handleTabChange} scrollOnMobile />
                </div>

                <div className="card mb-6">
                    {isProfessionalTab ? (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <input
                                type="text"
                                placeholder="Buscar profesional, servicio o zona..."
                                value={busquedaProfesional}
                                onChange={(e) => setBusquedaProfesional(e.target.value)}
                                className="input"
                            />

                            <Select
                                value={filtroCategoriaProfesional}
                                onChange={(e) => setFiltroCategoriaProfesional(e.target.value)}
                                options={professionalCategoryOptions}
                            />
                            {(isAdmin || myProfessionalContacts.some((contact) => !contact.activo)) && (
                                <label className="flex items-center gap-2 text-sm text-dark-200 sm:col-span-2">
                                    <input
                                        type="checkbox"
                                        checked={includePausedProfessionals}
                                        onChange={(event) => {
                                            setCurrentPage(1)
                                            setIncludePausedProfessionals(event.target.checked)
                                        }}
                                    />
                                    {isAdmin ? 'Incluir fichas pausadas' : 'Incluir mis fichas pausadas'}
                                </label>
                            )}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                            <input
                                type="text"
                                placeholder="Buscar..."
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                className="input"
                            />

                            <Select
                                value={filtroCategoria}
                                onChange={(e) => setFiltroCategoria(e.target.value)}
                                options={categoriaOptions}
                            />

                            <Select
                                value={filtroOperacion}
                                onChange={(e) => setFiltroOperacion(e.target.value)}
                                options={operacionOptions}
                            />

                            <PriceInput
                                value={precioMin}
                                onChange={(e) => setPrecioMin(e.target.value)}
                                placeholder="Precio mínimo"
                                min={0}
                            />

                            <PriceInput
                                value={precioMax}
                                onChange={(e) => setPrecioMax(e.target.value)}
                                placeholder="Precio máximo"
                                min={0}
                            />
                        </div>
                    )}

                    <div className="flex items-center justify-between mt-4">
                        {hasActiveFilters && (
                            <button onClick={clearFilters} className="btn-ghost btn-sm">
                                Limpiar
                            </button>
                        )}
                    </div>
                </div>

                {!loading && (
                    <p className="text-sm text-dark-500 mb-4">
                        Mostrando {displayedRecordsCount} de {totalCount} {isProfessionalTab ? `profesional${totalCount !== 1 ? 'es' : ''}` : `anuncio${totalCount !== 1 ? 's' : ''}`}
                        {hasActiveFilters && ` encontrado${displayedRecordsCount !== 1 ? 's' : ''}`}
                    </p>
                )}

                {loading ? (
                    <div className="flex items-center justify-center py-20">
                        <Spinner size="lg" />
                    </div>
                ) : displayedRecordsCount === 0 ? (
                    <EmptyState
                        title={isProfessionalTab
                            ? 'No hay profesionales visibles ahora mismo'
                            : activeTab === 'mis'
                                ? 'Aún no has publicado anuncios'
                                : 'No hay anuncios disponibles'}
                        description={isProfessionalTab
                            ? 'Prueba a cambiar la búsqueda o crea tu ficha profesional para aparecer aquí.'
                            : activeTab === 'mis'
                                ? 'Publica tu primer anuncio para vender, alquilar o prestar a tus vecinos.'
                                : 'Prueba a cambiar los filtros o vuelve más tarde.'}
                        action={isProfessionalTab
                            ? () => openProfessionalForm(null)
                            : activeTab === 'mis' && marketLimitStatus.canCreate
                                ? () => setShowCreateForm(true)
                                : null}
                        actionLabel={isProfessionalTab ? 'Añadir ficha' : 'Crear anuncio'}
                    />
                ) : (
                    <>
                        {isProfessionalTab ? (
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                                {displayedProfessionalContacts.map((contact) => (
                                    <motion.div
                                        key={contact.id}
                                        initial={{ opacity: 0, y: 20 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        className="card"
                                    >
                                        <ProfessionalCover
                                            src={contact.url_foto_portada}
                                            name={contact.nombre_publico}
                                            onOpen={() => openImageViewer(contact.nombre_publico, [contact.url_foto_portada])}
                                            className="mb-4 h-56 sm:h-64"
                                        />

                                        <div className="mb-3 flex items-start justify-between gap-4">
                                            <div className="min-w-0">
                                                <h3 className="truncate text-lg font-semibold text-dark-100">{contact.nombre_publico}</h3>
                                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                                    <span className={`badge ${getProfessionalCategoryBadgeClass(contact.categoria)}`}>
                                                        {CATEGORIA_PROFESIONAL_LABELS[contact.categoria] || contact.categoria}
                                                    </span>
                                                    {!contact.activo && <span className="badge badge-gray">Pausada</span>}
                                                    {contact.tipo_contacto === 'recomendado' && (
                                                        <span className="badge badge-primary">
                                                            {TIPO_CONTACTO_PROFESIONAL_LABELS.recomendado}
                                                        </span>
                                                    )}
                                                    <span className="text-sm text-dark-500">
                                                        {contact.tipo_contacto === 'recomendado'
                                                            ? `Recomendado por ${contact.perfiles_usuarios?.nombre || 'un vecino'}`
                                                            : (contact.perfiles_usuarios?.nombre || 'Vecino verificado')}
                                                    </span>
                                                </div>
                                            </div>

                                            {(contact.usuario_id === user.id || isAdmin) && (
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => openProfessionalForm(contact)}
                                                        className="rounded-lg p-2 text-dark-400 hover:text-primary-400"
                                                        title="Editar ficha"
                                                        aria-label={`Editar ficha de ${contact.nombre_publico}`}
                                                    >
                                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                                        </svg>
                                                    </button>
                                                    {contact.usuario_id === user.id && <button
                                                        type="button"
                                                        onClick={() => setProfessionalDeleteTarget(contact.id)}
                                                        className="rounded-lg p-2 text-dark-400 hover:text-danger-400"
                                                        title="Eliminar ficha"
                                                    >
                                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                        </svg>
                                                    </button>}
                                                </div>
                                            )}
                                        </div>

                                        <p className="mb-4 whitespace-pre-wrap break-words text-dark-300">{contact.descripcion}</p>

                                        <div className="mb-4 rounded-2xl border border-white/10 bg-dark-950/45 p-4">
                                            <p className="text-xs uppercase tracking-[0.18em] text-dark-500">Contacto profesional</p>
                                            <div className="mt-2 space-y-2 text-sm text-dark-300">
                                                {contact.contacto_telefono && (
                                                    <p>
                                                        Teléfono:{' '}
                                                        <a href={`tel:${contact.contacto_telefono}`} className="font-mono text-dark-100 hover:text-primary-300">
                                                            {contact.contacto_telefono}
                                                        </a>
                                                    </p>
                                                )}
                                                {contact.contacto_email && (
                                                    <p>
                                                        Email:{' '}
                                                        <a href={`mailto:${contact.contacto_email}`} className="break-all text-dark-100 hover:text-primary-300">
                                                            {contact.contacto_email}
                                                        </a>
                                                    </p>
                                                )}
                                                {contact.enlace_externo && (
                                                    <p>
                                                        Web:{' '}
                                                        <a href={contact.enlace_externo} target="_blank" rel="noreferrer" className="break-all text-primary-300 hover:text-primary-200">
                                                            {contact.enlace_externo}
                                                        </a>
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-3 text-sm text-dark-500">
                                            <span>{contact.zona_texto || 'Sin zona especificada'}</span>
                                            <span>·</span>
                                            <span>{formatTimeAgo(contact.fecha_creacion)}</span>
                                        </div>
                                    </motion.div>
                                ))}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                                {displayedAnuncios.map((anuncio) => {
                                    const firstPhoto = anuncio.fotos?.[0]?.url_foto || anuncio.fotos?.[0]?.url || null

                                    return (
                                        <motion.div
                                            key={anuncio.id}
                                            initial={{ opacity: 0, y: 20 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            className="card"
                                        >
                                            <div className="mb-3 flex items-start justify-between gap-4">
                                                <div className="min-w-0">
                                                    <h3 className="truncate text-lg font-semibold text-dark-100">{anuncio.titulo}</h3>
                                                    <div className="mt-1 flex flex-wrap items-center gap-2">
                                                        <span className="badge badge-primary">
                                                            {TIPO_OPERACION_LABELS[anuncio.tipo_operacion]}
                                                        </span>
                                                        <span className={`badge ${getMarketplaceStatusBadgeClass(anuncio.estado_publicacion)}`}>
                                                            {getMarketplacePublicationLabel(anuncio.estado_publicacion, anuncio.tipo_operacion)}
                                                        </span>
                                                        <span className="text-sm font-semibold text-primary-400">
                                                            {anuncio.tipo_operacion === 'prestamo' ? 'Préstamo' : formatPrice(anuncio.precio)}
                                                        </span>
                                                    </div>
                                                </div>

                                                {activeTab === 'mis' && (
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            onClick={() => router.push(`/mercado/${anuncio.id}/editar`)}
                                                            className="rounded-lg p-2 text-dark-400 hover:text-primary-400"
                                                            title="Editar anuncio"
                                                        >
                                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                                            </svg>
                                                        </button>
                                                        <button
                                                            onClick={() => handleToggleActive(anuncio)}
                                                            className={`rounded-lg p-2 ${anuncio.activo ? 'text-success-400 hover:text-warning-400' : 'text-dark-400 hover:text-success-400'}`}
                                                            title={anuncio.activo ? 'Ocultar anuncio' : 'Publicar anuncio'}
                                                        >
                                                            {anuncio.activo ? (
                                                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-5.523 0-10-4.477-10-10 0-1.27.236-2.485.667-3.606m2.213-2.213A9.957 9.957 0 0112 3c5.523 0 10 4.477 10 10 0 2.208-.715 4.25-1.925 5.907M15 12a3 3 0 11-6 0 3 3 0 016 0zm6 6L3 3" />
                                                                </svg>
                                                            ) : (
                                                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                                                </svg>
                                                            )}
                                                        </button>
                                                        <button
                                                            onClick={() => setDeleteTarget(anuncio.id)}
                                                            className="rounded-lg p-2 text-dark-400 hover:text-danger-400"
                                                            title="Eliminar anuncio"
                                                        >
                                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                            </svg>
                                                        </button>
                                                    </div>
                                                )}
                                            </div>

                                            {firstPhoto && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenImageViewer(anuncio)}
                                                    className="relative mb-4 block w-full overflow-hidden rounded-2xl border border-white/10 bg-dark-950/60 text-left transition-transform hover:scale-[1.01]"
                                                    aria-label={`Ver fotos de ${anuncio.titulo}`}
                                                >
                                                    <div className="flex h-56 items-center justify-center bg-gradient-to-br from-dark-950/90 via-dark-900/75 to-dark-950/90 p-3">
                                                        <img src={firstPhoto} alt={anuncio.titulo} className="h-full w-full object-contain" />
                                                    </div>
                                                    {anuncio.fotos?.length > 1 && (
                                                        <span className="absolute right-3 top-3 rounded-full border border-white/10 bg-dark-950/85 px-2.5 py-1 text-xs font-medium text-dark-100">
                                                            {anuncio.fotos.length} fotos
                                                        </span>
                                                    )}
                                                </button>
                                            )}

                                            <p className="mb-3 line-clamp-3 text-dark-300">{anuncio.descripcion}</p>

                                            {activeTab !== 'mis' && (
                                                <div className="mb-4 rounded-2xl border border-white/10 bg-dark-950/45 p-4">
                                                    <p className="text-xs uppercase tracking-[0.18em] text-dark-500">Contacto</p>
                                                    <div className="mt-2 space-y-1 text-sm text-dark-300">
                                                        {anuncio.contacto_telefono && (
                                                            <p>
                                                                Teléfono:{' '}
                                                                <a href={`tel:${anuncio.contacto_telefono}`} className="font-mono text-dark-100 hover:text-primary-300">
                                                                    {anuncio.contacto_telefono}
                                                                </a>
                                                            </p>
                                                        )}
                                                        {anuncio.contacto_email && (
                                                            <p>
                                                                Email:{' '}
                                                                <a href={`mailto:${anuncio.contacto_email}`} className="break-all text-dark-100 hover:text-primary-300">
                                                                    {anuncio.contacto_email}
                                                                </a>
                                                            </p>
                                                        )}
                                                        {!anuncio.contacto_telefono && !anuncio.contacto_email && (
                                                            <p className="text-dark-500">Sin contacto público visible ahora mismo.</p>
                                                        )}
                                                    </div>
                                                </div>
                                            )}

                                            {activeTab === 'mis' && (
                                                <div className="mb-4 rounded-2xl border border-white/10 bg-dark-950/45 p-4">
                                                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                                                        <Select
                                                            label="Estado"
                                                            value={anuncio.estado_publicacion || 'disponible'}
                                                            onChange={(event) => handleUpdatePublicationState(anuncio, event.target.value)}
                                                            options={getMarketplacePublicationOptions(anuncio.tipo_operacion)}
                                                        />
                                                        <div className="text-xs text-dark-500">
                                                            {anuncio.estado_publicacion === 'vendido' || anuncio.estado_publicacion === 'devuelto'
                                                                ? 'Queda cerrado y oculto hasta que lo reabras.'
                                                                : 'Puedes reservarlo sin sacarlo del mercado.'}
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            <div className="flex items-center justify-between text-sm text-dark-500">
                                                <div className="flex items-center gap-3">
                                                    <span>{CATEGORIA_MERCADO_LABELS[anuncio.categoria]}</span>
                                                    <span>·</span>
                                                    <span>{formatTimeAgo(anuncio.fecha_creacion)}</span>
                                                </div>
                                                {activeTab === 'mis' && (
                                                    <span className={`badge ${anuncio.activo ? 'badge-success' : 'badge-gray'}`}>
                                                        {anuncio.activo ? 'Publicado' : 'Oculto'}
                                                    </span>
                                                )}
                                            </div>
                                        </motion.div>
                                    )
                                })}
                            </div>
                        )}

                        <PaginationControls
                            currentPage={currentPage}
                            totalCount={totalCount}
                            pageSize={MARKET_PAGE_SIZE}
                            onPageChange={(nextPage) => setCurrentPage(nextPage)}
                        />
                    </>
                )}
            </main>

            {showCreateForm && (
                <MercadoComposerModal
                    limitStatus={marketLimitStatus}
                    tutorialMode={tutorialMode}
                    onClose={() => setShowCreateForm(false)}
                    onSuccess={handleCreateSuccess}
                />
            )}

            {showProfessionalForm && (
                <ProfessionalContactModal
                    initialContact={professionalFormInitial}
                    onClose={closeProfessionalForm}
                    onSuccess={handleProfessionalSuccess}
                />
            )}

            <ConfirmDialog
                isOpen={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleDelete}
                title="Eliminar anuncio"
                message="¿Seguro que quieres eliminar este anuncio? Esta acción no se puede deshacer."
                confirmLabel="Eliminar"
                variant="danger"
            />

            <ConfirmDialog
                isOpen={!!professionalDeleteTarget}
                onClose={() => setProfessionalDeleteTarget(null)}
                onConfirm={handleDeleteProfessional}
                title="Eliminar ficha profesional"
                message="¿Seguro que quieres eliminar esta ficha? Dejará de aparecer en la agenda."
                confirmLabel="Eliminar ficha"
                variant="danger"
            />

            <MarketplaceImageLightbox
                isOpen={imageViewerState.isOpen}
                title={imageViewerState.title}
                photos={imageViewerState.photos}
                currentIndex={imageViewerState.index}
                onClose={handleCloseImageViewer}
                onPrevious={handlePreviousImage}
                onNext={handleNextImage}
            />

            {tutorialMode && (
                <TutorialOverlay
                    badge="Tutorial rápido"
                    title="Así se publica en el mercado"
                    description="Aquí eliges operación, estado del anuncio y el contacto visible que verán los vecinos al publicarlo."
                    step={4}
                    totalSteps={8}
                    previousHref="/incidentes?seccion=seguridad&nuevo=1&tutorial=incidencias"
                    nextHref="/estadisticas?tutorial=estadisticas"
                    onClose={handleCloseTutorial}
                />
            )}

            <BottomNav />
        </div>
    )
}
