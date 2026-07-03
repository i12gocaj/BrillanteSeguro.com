'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Header, BottomNav } from '@/components/layout/Header'
import { Modal, Spinner, Alert, Tabs, ConfirmDialog, PaginationControls } from '@/components/ui/Common'
import { Select, Textarea, DateInput } from '@/components/ui/FormFields'
import {
    deleteUserAccountAsAdmin,
    getAdminAuditTimeline,
    deleteSuggestionAsStaff,
    getAdminOverviewCounts,
    getAdminQueue,
    getAdminUserActivity,
    getAdminUsersPage,
    searchAdminUsers,
    supabase,
    updateSuggestionAsStaff
} from '@/lib/supabase'
import {
    TIPO_INCIDENTE_LABELS,
    ESTADO_VALIDACION_LABELS,
    TIPO_TIMO_LABELS,
    TIPO_INCIDENCIA_LABELS,
    ESTADO_INCIDENCIA_LABELS,
    TIPO_OPERACION_LABELS,
    AUDIT_ACTION_LABELS,
    AUDIT_TARGET_LABELS,
    TIPOS_SEGURIDAD,
    formatPrice,
    formatDate,
    formatTimeAgo,
    getMarketplacePublicationLabel,
    getCurrentAppPath,
    getLoginRedirectUrl
} from '@/lib/utils'

const ADMIN_LIST_PAGE_SIZE = 12
const ADMIN_AUDIT_PAGE_SIZE = 12
const DEFAULT_CONTENT_FILTERS = {
    search: '',
    validationState: '',
    status: '',
    type: '',
    ownerId: ''
}
const DEFAULT_AUDIT_FILTERS = {
    userId: '',
    resource: '',
    action: '',
    startDate: '',
    endDate: ''
}
const EMPTY_ACTIVITY = {
    incidentes: [],
    incidenciasPublicas: [],
    timos: [],
    mascotas: [],
    mercado: [],
    sugerencias: []
}
const suggestionTypeLabels = {
    mejora: 'Mejora',
    problema: 'Problema',
    idea: 'Idea'
}
const suggestionStatusLabels = {
    pendiente: 'Pendiente',
    en_revision: 'En revision',
    solucionada: 'Solucionada'
}
const ADMIN_VISIBILITY_FILTER_OPTIONS = [
    { value: '', label: 'Todas' },
    { value: 'validado', label: 'Publicado' },
    { value: 'rechazado', label: 'Oculto' }
]
const ADMIN_VISIBILITY_OPTIONS = [
    { value: 'validado', label: 'Publicado' },
    { value: 'rechazado', label: 'Oculto' }
]

function AdminFilterChipGroup({ label, options, value, onChange }) {
    return (
        <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-dark-500">{label}</p>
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

function getSuggestionBadgeClass(status) {
    if (status === 'solucionada') return 'badge-success'
    if (status === 'en_revision') return 'badge-warning'
    return 'badge-gray'
}

function getMarketplaceStatusBadgeClass(status) {
    if (status === 'reservado') return 'badge-warning'
    if (status === 'vendido' || status === 'devuelto') return 'badge-gray'
    return 'badge-success'
}

function getAuditEventTitle(item) {
    const metadata = item.metadata || {}

    return (
        metadata.titulo
        || metadata.descripcion_corta
        || metadata.nombre_animal
        || metadata.tipo_incidente
        || metadata.tipo_timo
        || metadata.tipo_incidencia
        || metadata.tipo
        || metadata.estado_publicacion
        || 'Actividad registrada'
    )
}

function getAuditEventDetails(item) {
    const metadata = item.metadata || {}
    const details = []
    const formatMarketplaceStatus = (status) => (status ? getMarketplacePublicationLabel(status, metadata.tipo_operacion) : 'sin estado')

    if (metadata.zona_texto) details.push(`Zona: ${metadata.zona_texto}`)
    if (metadata.estado_publicacion) details.push(`Estado: ${formatMarketplaceStatus(metadata.estado_publicacion)}`)
    if (metadata.previous_status || metadata.next_status) {
        details.push(`Cambio: ${formatMarketplaceStatus(metadata.previous_status)} → ${formatMarketplaceStatus(metadata.next_status)}`)
    }
    if (metadata.previous_validation || metadata.next_validation) {
        details.push(`Validación: ${metadata.previous_validation || 'sin valor'} → ${metadata.next_validation || 'sin valor'}`)
    }
    if (metadata.previous_role || metadata.next_role) {
        details.push(`Rol: ${metadata.previous_role || 'sin rol'} → ${metadata.next_role || 'sin rol'}`)
    }
    if (metadata.resolved_state !== undefined) {
        details.push(`Mascota encontrada: ${metadata.resolved_state ? 'sí' : 'no'}`)
    }

    return details
}

function getTabTypeOptions(tabId) {
    if (tabId === 'incidentes') {
        return TIPOS_SEGURIDAD
            .filter((value) => value !== 'timo')
            .map((value) => ({ value, label: TIPO_INCIDENTE_LABELS[value] }))
    }

    if (tabId === 'timos') {
        return Object.entries(TIPO_TIMO_LABELS).map(([value, label]) => ({ value, label }))
    }

    if (tabId === 'incidencias') {
        return Object.entries(TIPO_INCIDENCIA_LABELS).map(([value, label]) => ({ value, label }))
    }

    if (tabId === 'mercado') {
        return Object.entries(TIPO_OPERACION_LABELS).map(([value, label]) => ({ value, label }))
    }

    if (tabId === 'sugerencias') {
        return Object.entries(suggestionTypeLabels).map(([value, label]) => ({ value, label }))
    }

    return []
}

function getStatusOptions(tabId) {
    if (tabId === 'mercado') {
        return [
            { value: '', label: 'Todos' },
            { value: 'true', label: 'Visible' },
            { value: 'false', label: 'Oculto' }
        ]
    }

    if (tabId === 'incidencias') {
        return [
            { value: '', label: 'Todos' },
            { value: 'abierta', label: 'Abierta' },
            { value: 'en_curso', label: 'En curso' },
            { value: 'solucionada', label: 'Solucionada' }
        ]
    }

    if (tabId === 'mascotas') {
        return [
            { value: '', label: 'Todas' },
            { value: 'false', label: 'Perdidas' },
            { value: 'true', label: 'Encontradas' }
        ]
    }

    if (tabId === 'sugerencias') {
        return [
            { value: '', label: 'Todas' },
            { value: 'pendiente', label: 'Pendiente' },
            { value: 'en_revision', label: 'En revision' },
            { value: 'solucionada', label: 'Solucionada' }
        ]
    }

    return []
}

function getSearchPlaceholder(tabId) {
    if (tabId === 'mercado') return 'Buscar en anuncios, zona o categoria'
    if (tabId === 'sugerencias') return 'Buscar en asunto, mensaje o respuesta'
    if (tabId === 'mascotas') return 'Buscar en nombre, descripcion o zona'
    return 'Buscar en descripcion, tipo o zona'
}

function UserActivitySummary({ title, items, onFilter }) {
    return (
        <div className="rounded-2xl border border-white/10 bg-dark-900/40 p-4">
            <div className="flex items-center justify-between gap-3">
                <h4 className="text-sm font-semibold text-dark-100">{title}</h4>
                <button type="button" onClick={onFilter} className="text-xs text-primary-300 hover:text-primary-200">
                    Filtrar en panel
                </button>
            </div>
            <p className="mt-2 text-2xl font-bold text-dark-50">{items.length}</p>
            {items.length > 0 ? (
                <div className="mt-3 space-y-2">
                    {items.slice(0, 3).map((item) => (
                        <div key={item.id} className="rounded-xl border border-white/10 bg-dark-950/60 px-3 py-2 text-xs text-dark-300">
                            <p className="font-medium text-dark-100">
                                {item.titulo || item.nombre_animal || item.descripcion_corta || item.descripcion || 'Sin titulo'}
                            </p>
                            <p className="mt-1 text-dark-500">{formatTimeAgo(item.fecha_creacion || item.created_at || item.fecha_desaparicion)}</p>
                        </div>
                    ))}
                </div>
            ) : (
                <p className="mt-3 text-xs text-dark-500">Sin actividad reciente</p>
            )}
        </div>
    )
}

export default function AdminPage() {
    const router = useRouter()
    const { user, profile, loading: authLoading } = useAuth()

    const [loading, setLoading] = useState(true)
    const [queueLoading, setQueueLoading] = useState(true)
    const [error, setError] = useState(null)
    const [successMessage, setSuccessMessage] = useState(null)
    const [activeTab, setActiveTab] = useState('incidentes')
    const [records, setRecords] = useState([])
    const [currentPage, setCurrentPage] = useState(1)
    const [queueTotalCount, setQueueTotalCount] = useState(0)
    const [totals, setTotals] = useState({
        incidentes: 0,
        incidencias: 0,
        timos: 0,
        mascotas: 0,
        mercado: 0,
        sugerencias: 0
    })
    const [usuarios, setUsuarios] = useState([])
    const [usersDirectoryCount, setUsersDirectoryCount] = useState(0)
    const [usersResultCount, setUsersResultCount] = useState(0)
    const [userSearch, setUserSearch] = useState('')
    const [contentFilters, setContentFilters] = useState(DEFAULT_CONTENT_FILTERS)
    const [ownerFilterLabel, setOwnerFilterLabel] = useState('')
    const [deleteTarget, setDeleteTarget] = useState(null)
    const [deleteType, setDeleteType] = useState(null)
    const [selectedUser, setSelectedUser] = useState(null)
    const [selectedUserActivity, setSelectedUserActivity] = useState(EMPTY_ACTIVITY)
    const [activityLoading, setActivityLoading] = useState(false)
    const [auditFilters, setAuditFilters] = useState(DEFAULT_AUDIT_FILTERS)
    const [auditRecords, setAuditRecords] = useState([])
    const [auditLoading, setAuditLoading] = useState(false)
    const [auditUserSearch, setAuditUserSearch] = useState('')
    const [auditUserResults, setAuditUserResults] = useState([])
    const [auditUserSearchLoading, setAuditUserSearchLoading] = useState(false)
    const [auditSelectedUser, setAuditSelectedUser] = useState(null)
    const [auditCurrentPage, setAuditCurrentPage] = useState(1)
    const [auditTotalCount, setAuditTotalCount] = useState(0)
    const [adminUserCount, setAdminUserCount] = useState(0)
    const [baseVersion, setBaseVersion] = useState(0)
    const [queueVersion, setQueueVersion] = useState(0)
    const successTimerRef = useRef(null)

    const isStaff = profile?.rol === 'administrador_barrio' || profile?.rol === 'moderador_barrio'
    const isAdmin = profile?.rol === 'administrador_barrio'
    const waitingForRole = !!user && !profile

    useEffect(() => {
        if (authLoading || waitingForRole) {
            return
        }

        if (!user) {
            router.replace(getLoginRedirectUrl(getCurrentAppPath()))
            return
        }

        if (!isStaff) {
            router.replace('/?reason=admin')
        }
    }, [user, authLoading, router, isStaff, waitingForRole])

    useEffect(() => {
        if (!isStaff) return

        let cancelled = false

        async function loadBaseData() {
            try {
                setLoading(true)
                setError(null)
                const [nextTotals, nextUsersSummary] = await Promise.all([
                    getAdminOverviewCounts(),
                    isAdmin
                        ? getAdminUsersPage({ page: 1, pageSize: 1 })
                        : Promise.resolve(null)
                ])

                if (cancelled) return

                setTotals(nextTotals)
                if (nextUsersSummary) {
                    setUsersDirectoryCount(nextUsersSummary.totalCount || 0)
                    setAdminUserCount(nextUsersSummary.adminCount || 0)
                }
            } catch (err) {
                console.error('Error loading admin overview:', err)
                if (!cancelled) {
                    setError('No se pudo cargar el panel de administracion')
                }
            } finally {
                if (!cancelled) {
                    setLoading(false)
                }
            }
        }

        loadBaseData()

        return () => {
            cancelled = true
        }
    }, [isStaff, isAdmin, baseVersion])

    useEffect(() => {
        if (!isStaff || activeTab === 'usuarios' || activeTab === 'actividad') {
            setQueueLoading(false)
            if (activeTab === 'usuarios' || activeTab === 'actividad') {
                setRecords([])
                setQueueTotalCount(0)
            }
            return
        }

        let cancelled = false

        async function loadQueue() {
            try {
                setQueueLoading(true)
                setError(null)
                const nextRecords = await getAdminQueue({
                    resource: activeTab,
                    search: contentFilters.search,
                    validationState: contentFilters.validationState,
                    status: contentFilters.status,
                    type: contentFilters.type,
                    ownerId: contentFilters.ownerId,
                    page: currentPage,
                    pageSize: ADMIN_LIST_PAGE_SIZE,
                    withMeta: true
                })

                if (!cancelled) {
                    if (currentPage > 1 && (nextRecords.records || []).length === 0 && (nextRecords.totalCount || 0) > 0) {
                        setCurrentPage((prev) => Math.max(prev - 1, 1))
                        return
                    }

                    setRecords(nextRecords.records || [])
                    setQueueTotalCount(nextRecords.totalCount || 0)
                }
            } catch (err) {
                console.error('Error loading moderation queue:', err)
                if (!cancelled) {
                    setError('No se pudo cargar el contenido del panel')
                }
            } finally {
                if (!cancelled) {
                    setQueueLoading(false)
                }
            }
        }

        loadQueue()

        return () => {
            cancelled = true
        }
    }, [isStaff, activeTab, contentFilters, currentPage, queueVersion])

    useEffect(() => {
        if (!isAdmin || activeTab !== 'usuarios') {
            if (activeTab !== 'usuarios') {
                setUsuarios([])
                setUsersResultCount(0)
            }
            return
        }

        let cancelled = false

        async function loadUsers() {
            try {
                setQueueLoading(true)
                setError(null)
                const nextUsersPage = await getAdminUsersPage({
                    search: userSearch,
                    page: currentPage,
                    pageSize: ADMIN_LIST_PAGE_SIZE
                })

                if (!cancelled) {
                    if (currentPage > 1 && (nextUsersPage.records || []).length === 0 && (nextUsersPage.totalCount || 0) > 0) {
                        setCurrentPage((prev) => Math.max(prev - 1, 1))
                        return
                    }

                    setUsuarios(nextUsersPage.records || [])
                    setUsersResultCount(nextUsersPage.totalCount || 0)
                    if (!userSearch.trim()) {
                        setUsersDirectoryCount(nextUsersPage.totalCount || 0)
                    }
                    setAdminUserCount(nextUsersPage.adminCount || 0)
                }
            } catch (err) {
                console.error('Error loading admin users:', err)
                if (!cancelled) {
                    setError('No se pudo cargar el directorio de usuarios')
                }
            } finally {
                if (!cancelled) {
                    setQueueLoading(false)
                }
            }
        }

        loadUsers()

        return () => {
            cancelled = true
        }
    }, [activeTab, currentPage, isAdmin, userSearch, queueVersion])

    useEffect(() => {
        if (!isStaff || activeTab !== 'actividad') {
            setAuditLoading(false)
            if (activeTab !== 'actividad') {
                setAuditRecords([])
                setAuditTotalCount(0)
            }
            return
        }

        let cancelled = false

        async function loadAuditTimeline() {
            try {
                setAuditLoading(true)
                setError(null)
                const nextAuditRecords = await getAdminAuditTimeline({
                    userId: auditFilters.userId || null,
                    resource: auditFilters.resource,
                    action: auditFilters.action,
                    startDate: auditFilters.startDate || null,
                    endDate: auditFilters.endDate || null,
                    page: auditCurrentPage,
                    pageSize: ADMIN_AUDIT_PAGE_SIZE
                })

                if (!cancelled) {
                    setAuditRecords(nextAuditRecords.records || [])
                    setAuditTotalCount(nextAuditRecords.totalCount || 0)
                }
            } catch (err) {
                console.error('Error loading audit timeline:', err)
                if (!cancelled) {
                    setError('No se pudo cargar la actividad del sistema')
                }
            } finally {
                if (!cancelled) {
                    setAuditLoading(false)
                }
            }
        }

        loadAuditTimeline()

        return () => {
            cancelled = true
        }
    }, [activeTab, auditCurrentPage, auditFilters, isStaff, queueVersion])

    useEffect(() => {
        if (!isStaff || activeTab !== 'actividad') {
            setAuditUserResults([])
            setAuditUserSearchLoading(false)
            return
        }

        const normalizedSearch = auditUserSearch.trim()

        if (!normalizedSearch) {
            setAuditUserResults([])
            setAuditUserSearchLoading(false)
            return
        }

        let cancelled = false
        const timeoutId = setTimeout(async () => {
            try {
                setAuditUserSearchLoading(true)
                const nextUsers = await searchAdminUsers(normalizedSearch, 8)
                if (!cancelled) {
                    setAuditUserResults(nextUsers)
                }
            } catch (err) {
                console.error('Error searching admin users:', err)
                if (!cancelled) {
                    setAuditUserResults([])
                }
            } finally {
                if (!cancelled) {
                    setAuditUserSearchLoading(false)
                }
            }
        }, 250)

        return () => {
            cancelled = true
            clearTimeout(timeoutId)
        }
    }, [activeTab, auditUserSearch, isStaff])

    useEffect(() => {
        return () => {
            if (successTimerRef.current) {
                clearTimeout(successTimerRef.current)
            }
        }
    }, [])

    const adminCount = adminUserCount
    const currentTypeOptions = getTabTypeOptions(activeTab)
    const currentStatusOptions = getStatusOptions(activeTab)
    const supportsValidation = activeTab === 'incidentes' || activeTab === 'timos' || activeTab === 'incidencias'
    const auditResourceOptions = [
        { value: '', label: 'Todos los recursos' },
        { value: 'incidentes', label: 'Seguridad' },
        { value: 'timos', label: 'Timos' },
        { value: 'incidencias_publicas', label: 'Vía pública' },
        { value: 'animales_perdidos', label: 'Mascotas' },
        { value: 'anuncios_mercado', label: 'Mercado' },
        { value: 'checklist_respuestas', label: 'Checklist' },
        { value: 'perfiles_usuarios', label: 'Usuarios' },
        { value: 'buzon_sugerencias', label: 'Buzón' }
    ]
    const auditActionOptions = [
        { value: '', label: 'Todas las acciones' },
        ...Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => ({ value, label }))
    ]

    const showSuccess = (message) => {
        setSuccessMessage(message)

        if (successTimerRef.current) {
            clearTimeout(successTimerRef.current)
        }

        successTimerRef.current = setTimeout(() => {
            setSuccessMessage(null)
        }, 2500)
    }

    const refreshAll = () => {
        setBaseVersion(prev => prev + 1)
        setQueueVersion(prev => prev + 1)
    }

    const handleTabChange = (nextTab) => {
        setActiveTab(nextTab)
        setCurrentPage(1)
        setAuditCurrentPage(1)
        if (nextTab !== 'usuarios') {
            setContentFilters((prev) => ({
                ...DEFAULT_CONTENT_FILTERS,
                ownerId: prev.ownerId
            }))
        }
        if (nextTab !== 'actividad') {
            setAuditFilters(DEFAULT_AUDIT_FILTERS)
            setAuditUserSearch('')
            setAuditUserResults([])
            setAuditSelectedUser(null)
        }
    }

    const handleContentFilterChange = (field, value) => {
        setCurrentPage(1)
        if (field === 'ownerId' && !value) {
            setOwnerFilterLabel('')
        }
        setContentFilters(prev => ({
            ...prev,
            [field]: value
        }))
    }

    const handleAuditFilterChange = (field, value) => {
        setAuditCurrentPage(1)
        setAuditFilters((prev) => ({
            ...prev,
            [field]: value
        }))
    }

    const handleUpdateValidation = async (table, id, nextState) => {
        try {
            setError(null)
            const { error: updateError } = await supabase
                .from(table)
                .update({ estado_validacion: nextState })
                .eq('id', id)

            if (updateError) throw updateError

            setRecords(prev => prev.map((item) => (
                item.id === id
                    ? { ...item, estado_validacion: nextState }
                    : item
            )))
            showSuccess('Visibilidad actualizada.')
        } catch (err) {
            console.error(err)
            setError('No se pudo actualizar el estado')
        }
    }

    const handleUpdateIncidenciaEstado = async (id, nextState) => {
        try {
            setError(null)
            const { error: updateError } = await supabase
                .from('incidencias_publicas')
                .update({ estado: nextState })
                .eq('id', id)

            if (updateError) throw updateError

            setRecords(prev => prev.map((item) => (
                item.id === id
                    ? { ...item, estado: nextState }
                    : item
            )))
            showSuccess('Estado de la incidencia actualizado.')
        } catch (err) {
            console.error(err)
            setError('No se pudo actualizar la incidencia')
        }
    }

    const handleUpdateMercadoActivo = async (item, nextValue) => {
        try {
            setError(null)
            if (nextValue && (item.estado_publicacion === 'vendido' || item.estado_publicacion === 'devuelto')) {
                setError('Un anuncio vendido o devuelto no puede volver a mostrarse sin cambiar antes su estado.')
                return
            }
            const { error: updateError } = await supabase
                .from('anuncios_mercado')
                .update({ activo: nextValue })
                .eq('id', item.id)

            if (updateError) throw updateError

            setRecords(prev => prev.map((record) => (
                record.id === item.id
                    ? { ...record, activo: nextValue }
                    : record
            )))
            showSuccess(nextValue ? 'Anuncio visible en el mercado.' : 'Anuncio ocultado correctamente.')
        } catch (err) {
            console.error(err)
            setError('No se pudo actualizar la visibilidad del anuncio')
        }
    }

    const handleSuggestionFieldChange = (id, field, value) => {
        setRecords(prev => prev.map((item) => (
            item.id === id
                ? { ...item, [field]: value }
                : item
        )))
    }

    const handleSaveSuggestion = async (item) => {
        try {
            setError(null)
            const updatedSuggestion = await updateSuggestionAsStaff(item.id, {
                estado: item.estado,
                respuesta_admin: item.respuesta_admin
            })

            setRecords(prev => prev.map((candidate) => (
                candidate.id === item.id ? updatedSuggestion : candidate
            )))
            showSuccess('Sugerencia actualizada.')
        } catch (err) {
            console.error(err)
            setError('No se pudo guardar la respuesta del buzon')
        }
    }

    const handleUpdateRol = async (id, nextRole) => {
        if (!isAdmin) return

        const targetUser = usuarios.find((candidate) => candidate.id === id)

        if (id === user?.id && nextRole !== 'administrador_barrio') {
            setError('No puedes cambiar tu propio rol desde este panel.')
            return
        }

        if (targetUser?.rol === 'administrador_barrio' && nextRole !== 'administrador_barrio' && adminCount <= 1) {
            setError('Debe quedar al menos un administrador activo.')
            return
        }

        try {
            setError(null)
            const { error: updateError } = await supabase
                .from('perfiles_usuarios')
                .update({ rol: nextRole })
                .eq('id', id)

            if (updateError) throw updateError

            setUsuarios(prev => prev.map((candidate) => (
                candidate.id === id
                    ? { ...candidate, rol: nextRole }
                    : candidate
            )))
            showSuccess('Rol actualizado correctamente.')
        } catch (err) {
            console.error(err)
            setError('No se pudo actualizar el rol')
        }
    }

    const openUserActivity = async (targetUser) => {
        try {
            setSelectedUser(targetUser)
            setSelectedUserActivity(EMPTY_ACTIVITY)
            setActivityLoading(true)
            const nextActivity = await getAdminUserActivity(targetUser.id)
            setSelectedUserActivity(nextActivity)
        } catch (err) {
            console.error(err)
            setError('No se pudo cargar la actividad del usuario')
        } finally {
            setActivityLoading(false)
        }
    }

    const applyOwnerFilter = (targetUser, targetTab) => {
        setSelectedUser(null)
        setActiveTab(targetTab)
        setCurrentPage(1)
        setOwnerFilterLabel(targetUser.nombre || targetUser.correo_principal || targetUser.id)
        setContentFilters({
            ...DEFAULT_CONTENT_FILTERS,
            ownerId: targetUser.id
        })
    }

    const handleDelete = async () => {
        if (!deleteTarget || !deleteType) return false

        try {
            setError(null)
            setLoading(true)

            if (deleteType === 'perfiles_usuarios') {
                await deleteUserAccountAsAdmin(deleteTarget)
            } else if (deleteType === 'buzon_sugerencias') {
                await deleteSuggestionAsStaff(deleteTarget)
            } else {
                const { error: deleteError } = await supabase.from(deleteType).delete().eq('id', deleteTarget)
                if (deleteError) throw deleteError
            }

            if (deleteType === 'perfiles_usuarios') {
                setUsuarios(prev => prev.filter((candidate) => candidate.id !== deleteTarget))
            } else {
                setRecords(prev => prev.filter((candidate) => candidate.id !== deleteTarget))
            }

            refreshAll()
            setDeleteTarget(null)
            setDeleteType(null)
            showSuccess(deleteType === 'perfiles_usuarios' ? 'Usuario eliminado correctamente.' : 'Elemento eliminado correctamente.')
            return true
        } catch (err) {
            console.error(err)
            setError(err?.message || 'No se pudo eliminar el elemento')
            return false
        } finally {
            setLoading(false)
        }
    }

    const tabs = [
        { id: 'incidentes', label: `Incidentes (${totals.incidentes})` },
        { id: 'timos', label: `Timos (${totals.timos})` },
        { id: 'mascotas', label: `Mascotas (${totals.mascotas})` },
        { id: 'mercado', label: `Mercado (${totals.mercado})` },
        { id: 'incidencias', label: `Inc. Publicas (${totals.incidencias})` }
    ]

    if (isAdmin) {
        tabs.push(
            { id: 'sugerencias', label: `Buzon (${totals.sugerencias})` },
            { id: 'actividad', label: 'Actividad' }
        )
        tabs.push({ id: 'usuarios', label: `Usuarios (${usersDirectoryCount})` })
    }

    useEffect(() => {
        if (!isStaff) return
        if (!isAdmin && ['sugerencias', 'actividad', 'usuarios'].includes(activeTab)) {
            setActiveTab('incidentes')
            setCurrentPage(1)
        }
    }, [activeTab, isAdmin, isStaff])

    const deleteDialogConfig = deleteType === 'perfiles_usuarios'
        ? {
            title: 'Eliminar usuario',
            message: 'Se borrara la cuenta seleccionada y tambien sus anuncios, reportes y sugerencias. Esta accion es permanente.',
            confirmLabel: 'Eliminar usuario'
        }
        : {
            title: 'Eliminar elemento',
            message: 'Esta accion es permanente.',
            confirmLabel: 'Eliminar'
        }

    const auditStartItem = auditTotalCount === 0
        ? 0
        : ((auditCurrentPage - 1) * ADMIN_AUDIT_PAGE_SIZE) + 1
    const auditEndItem = auditTotalCount === 0
        ? 0
        : Math.min(auditCurrentPage * ADMIN_AUDIT_PAGE_SIZE, auditTotalCount)

    if (authLoading || waitingForRole || !isStaff) {
        return <div className="min-h-screen bg-dark-950 flex items-center justify-center"><Spinner size="xl" /></div>
    }

    return (
        <div className="page-container">
            <Header />

            <main className="page-content">
                <div className="mb-6">
                    <h1 className="text-2xl font-bold text-dark-100">Panel de {isAdmin ? 'Administracion' : 'Moderacion'}</h1>
                    <p className="text-dark-400">
                        {isAdmin
                            ? 'Gestiona avisos, buzón, actividad y revisión general de la comunidad.'
                            : 'Gestiona avisos publicados y la revisión operativa de la comunidad.'}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                        <Link href={isAdmin ? '/admin/inscripciones' : '/moderador/inscripciones'} className="btn-secondary text-sm">
                            Gestionar inscripciones de la asociación
                        </Link>
                    </div>
                </div>

                {error && <Alert type="error" onClose={() => setError(null)} className="mb-4">{error}</Alert>}
                {successMessage && <Alert type="success" onClose={() => setSuccessMessage(null)} className="mb-4">{successMessage}</Alert>}

                <div className="mb-6 flex flex-col gap-4">
                    <Tabs tabs={tabs} activeTab={activeTab} onChange={handleTabChange} className="mb-0" scrollOnMobile />

                    {activeTab === 'usuarios' ? (
                        <div className="relative w-full max-w-md">
                            <input
                                type="text"
                                value={userSearch}
                                onChange={(event) => {
                                    setUserSearch(event.target.value)
                                    setCurrentPage(1)
                                }}
                                placeholder="Buscar por nombre, email o telefono"
                                className="input w-full pl-10"
                            />
                            <svg className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-dark-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                        </div>
                    ) : activeTab === 'actividad' ? (
                        <div className="rounded-2xl border border-white/10 bg-dark-900/45 p-4">
                            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                                <div className="md:col-span-2 xl:col-span-2">
                                    <label className="input-label">Usuario</label>
                                    <div className="relative">
                                        <input
                                            type="text"
                                            value={auditUserSearch}
                                            onChange={(event) => {
                                                const nextValue = event.target.value
                                                setAuditUserSearch(nextValue)
                                                setAuditSelectedUser(null)
                                                setAuditCurrentPage(1)
                                                handleAuditFilterChange('userId', '')
                                            }}
                                            placeholder="Buscar por nombre, email, teléfono o ID"
                                            className="input w-full pr-24"
                                        />
                                        {auditFilters.userId && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setAuditUserSearch('')
                                                    setAuditUserResults([])
                                                    setAuditSelectedUser(null)
                                                    setAuditCurrentPage(1)
                                                    handleAuditFilterChange('userId', '')
                                                }}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-dark-400 hover:text-dark-200"
                                            >
                                                Limpiar
                                            </button>
                                        )}
                                    </div>
                                    {auditSelectedUser && (
                                        <p className="input-hint">
                                            Filtrando por {auditSelectedUser.nombre || auditSelectedUser.correo_principal || auditSelectedUser.id}
                                        </p>
                                    )}
                                    {!auditSelectedUser && auditUserSearchLoading && (
                                        <p className="input-hint">Buscando usuarios…</p>
                                    )}
                                    {!auditSelectedUser && auditUserResults.length > 0 && (
                                        <div className="mt-2 max-h-48 overflow-y-auto rounded-2xl border border-white/10 bg-dark-950/70 p-2">
                                            {auditUserResults.map((candidate) => (
                                                <button
                                                    key={candidate.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setAuditUserSearch(candidate.nombre || candidate.correo_principal || candidate.id)
                                                        setAuditUserResults([])
                                                        setAuditSelectedUser(candidate)
                                                        setAuditCurrentPage(1)
                                                        handleAuditFilterChange('userId', candidate.id)
                                                    }}
                                                    className="flex w-full items-start justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.05]"
                                                >
                                                    <div>
                                                        <p className="text-sm font-medium text-dark-100">{candidate.nombre || 'Sin nombre'}</p>
                                                        <p className="text-xs text-dark-400">{candidate.correo_principal || candidate.id}</p>
                                                    </div>
                                                    {candidate.telefono && (
                                                        <span className="text-xs text-dark-500">{candidate.telefono}</span>
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <Select
                                    label="Recurso"
                                    value={auditFilters.resource}
                                    onChange={(event) => handleAuditFilterChange('resource', event.target.value)}
                                    options={auditResourceOptions}
                                />
                                <Select
                                    label="Acción"
                                    value={auditFilters.action}
                                    onChange={(event) => handleAuditFilterChange('action', event.target.value)}
                                    options={auditActionOptions}
                                />
                                <DateInput
                                    label="Desde"
                                    value={auditFilters.startDate}
                                    onChange={(event) => handleAuditFilterChange('startDate', event.target.value)}
                                />
                                <DateInput
                                    label="Hasta"
                                    value={auditFilters.endDate}
                                    onChange={(event) => handleAuditFilterChange('endDate', event.target.value)}
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-2xl border border-white/10 bg-dark-900/45 p-4">
                            <div className="grid gap-4">
                            <div className="relative">
                                <input
                                    type="text"
                                    value={contentFilters.search}
                                    onChange={(event) => handleContentFilterChange('search', event.target.value)}
                                    placeholder={getSearchPlaceholder(activeTab)}
                                    className="input w-full pl-10"
                                />
                                <svg className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-dark-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                </svg>
                            </div>

                                {supportsValidation && (
                                    <AdminFilterChipGroup
                                        label="Publicación"
                                        value={contentFilters.validationState}
                                        onChange={(nextValue) => handleContentFilterChange('validationState', nextValue)}
                                        options={ADMIN_VISIBILITY_FILTER_OPTIONS.map((option) => ({
                                            value: option.value,
                                            label: option.label
                                        }))}
                                    />
                                )}

                                {currentStatusOptions.length > 0 && (
                                    <AdminFilterChipGroup
                                        label="Estado"
                                        value={contentFilters.status}
                                        onChange={(nextValue) => handleContentFilterChange('status', nextValue)}
                                        options={currentStatusOptions}
                                    />
                                )}

                                {currentTypeOptions.length > 0 && (
                                    <AdminFilterChipGroup
                                        label="Tipo"
                                        value={contentFilters.type}
                                        onChange={(nextValue) => handleContentFilterChange('type', nextValue)}
                                        options={[{ value: '', label: 'Todos' }, ...currentTypeOptions]}
                                    />
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {activeTab !== 'usuarios' && activeTab !== 'actividad' && (
                    <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
                        <span className="rounded-full border border-white/10 bg-dark-900/60 px-3 py-1 text-dark-400">
                            Mostrando {queueTotalCount === 0 ? '0' : `${((currentPage - 1) * ADMIN_LIST_PAGE_SIZE) + 1}-${Math.min(currentPage * ADMIN_LIST_PAGE_SIZE, queueTotalCount)}`} de {queueTotalCount} registros
                        </span>
                        {contentFilters.ownerId && ownerFilterLabel && (
                            <span className="rounded-full border border-primary-500/20 bg-primary-500/10 px-3 py-1 text-primary-200">
                                Filtrado por {ownerFilterLabel}
                            </span>
                        )}
                        {(contentFilters.search || contentFilters.validationState || contentFilters.status || contentFilters.type || contentFilters.ownerId) && activeTab !== 'usuarios' && (
                            <button
                                type="button"
                                onClick={() => {
                                    setCurrentPage(1)
                                    setOwnerFilterLabel('')
                                    setContentFilters(DEFAULT_CONTENT_FILTERS)
                                }}
                                className="text-dark-400 hover:text-dark-200"
                            >
                                Limpiar filtros
                            </button>
                        )}
                    </div>
                )}

                {activeTab === 'usuarios' && (
                    <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
                        <span className="rounded-full border border-white/10 bg-dark-900/60 px-3 py-1 text-dark-400">
                            Mostrando {usersResultCount === 0 ? '0' : `${((currentPage - 1) * ADMIN_LIST_PAGE_SIZE) + 1}-${Math.min(currentPage * ADMIN_LIST_PAGE_SIZE, usersResultCount)}`} de {usersResultCount} usuarios
                        </span>
                        {userSearch.trim() && (
                            <button
                                type="button"
                                onClick={() => {
                                    setUserSearch('')
                                    setCurrentPage(1)
                                }}
                                className="text-dark-400 hover:text-dark-200"
                            >
                                Limpiar búsqueda
                            </button>
                        )}
                    </div>
                )}

                {activeTab === 'actividad' && (
                    <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
                        <span className="rounded-full border border-white/10 bg-dark-900/60 px-3 py-1 text-dark-400">
                            Mostrando {auditTotalCount === 0 ? '0' : `${auditStartItem}-${auditEndItem}`} de {auditTotalCount} eventos
                        </span>
                        {(auditFilters.userId || auditFilters.resource || auditFilters.action || auditFilters.startDate || auditFilters.endDate) && (
                            <button
                                type="button"
                                onClick={() => {
                                    setAuditFilters(DEFAULT_AUDIT_FILTERS)
                                    setAuditUserSearch('')
                                    setAuditUserResults([])
                                    setAuditSelectedUser(null)
                                    setAuditCurrentPage(1)
                                }}
                                className="text-dark-400 hover:text-dark-200"
                            >
                                Limpiar filtros
                            </button>
                        )}
                    </div>
                )}

                {loading || (activeTab === 'actividad' ? auditLoading : queueLoading) ? (
                    <div className="flex items-center justify-center py-20">
                        <Spinner size="lg" />
                    </div>
                ) : activeTab === 'usuarios' ? (
                    <div className="space-y-3">
                        {usuarios.map((candidate) => (
                            <motion.div
                                key={candidate.id}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="card flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between"
                            >
                                <div>
                                    <div className="font-bold text-dark-100">{candidate.nombre}</div>
                                    <div className="text-sm text-dark-300">{candidate.correo_principal || 'Sin email principal'}</div>
                                    <div className="text-sm text-dark-400">{candidate.telefono || 'Sin telefono guardado'}</div>
                                    {candidate.direccion_aproximada && <div className="text-xs text-dark-500">Dirección: {candidate.direccion_aproximada}</div>}
                                    <div className="text-xs text-dark-500">ID: {candidate.id}</div>
                                </div>

                                <div className="grid gap-2 sm:grid-cols-2 xl:min-w-[28rem] xl:max-w-[28rem]">
                                    <button type="button" onClick={() => openUserActivity(candidate)} className="btn-secondary">
                                        Ver actividad
                                    </button>
                                    <button type="button" onClick={() => applyOwnerFilter(candidate, 'incidentes')} className="btn-secondary">
                                        Filtrar avisos
                                    </button>
                                    <Select
                                        value={candidate.rol}
                                        onChange={(event) => handleUpdateRol(candidate.id, event.target.value)}
                                        options={[
                                            { value: 'usuario_normal', label: 'Usuario' },
                                            { value: 'moderador_barrio', label: 'Moderador' },
                                            { value: 'administrador_barrio', label: 'Administrador' }
                                        ]}
                                        className="w-full min-w-0"
                                        disabled={candidate.id === user?.id || (candidate.rol === 'administrador_barrio' && adminCount <= 1)}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDeleteTarget(candidate.id)
                                            setDeleteType('perfiles_usuarios')
                                        }}
                                        disabled={candidate.id === user?.id || (candidate.rol === 'administrador_barrio' && adminCount <= 1)}
                                        className="rounded-xl border border-danger-500/20 bg-danger-500/10 px-4 py-2 text-sm text-danger-300 disabled:cursor-not-allowed disabled:opacity-40 sm:col-span-2"
                                    >
                                        Eliminar usuario
                                    </button>
                                </div>
                            </motion.div>
                        ))}

                        {usuarios.length === 0 && (
                            <p className="py-10 text-center text-dark-500">No se encontraron usuarios con ese filtro.</p>
                        )}

                        <PaginationControls
                            currentPage={currentPage}
                            totalCount={usersResultCount}
                            pageSize={ADMIN_LIST_PAGE_SIZE}
                            onPageChange={setCurrentPage}
                        />
                    </div>
                ) : activeTab === 'actividad' ? (
                    <div className="space-y-3">
                        {auditRecords.map((item) => {
                            const actionLabel = AUDIT_ACTION_LABELS[item.action] || item.action
                            const targetLabel = AUDIT_TARGET_LABELS[item.target_table] || item.target_table
                            const metadataDetails = getAuditEventDetails(item)

                            return (
                                <motion.div
                                    key={item.id}
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    className="card"
                                >
                                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="badge badge-primary">{actionLabel}</span>
                                                <span className="badge badge-gray">{targetLabel}</span>
                                                <span className="text-xs text-dark-500">
                                                    {item.actor_name || 'Sistema'} · {formatTimeAgo(item.created_at)}
                                                </span>
                                            </div>
                                            <h3 className="mt-3 text-base font-semibold text-dark-100">
                                                {getAuditEventTitle(item)}
                                            </h3>
                                            <p className="mt-2 text-xs text-dark-500">
                                                Actor: {item.actor_name || 'Sistema'} · Rol: {item.actor_role || 'desconocido'} · Fecha: {formatDate(item.created_at, {
                                                    day: '2-digit',
                                                    month: '2-digit',
                                                    year: 'numeric',
                                                    hour: '2-digit',
                                                    minute: '2-digit'
                                                })}
                                            </p>
                                            {metadataDetails.length > 0 && (
                                                <div className="mt-3 flex flex-wrap gap-2">
                                                    {metadataDetails.map((detail) => (
                                                        <span key={detail} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-dark-300">
                                                            {detail}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        <div className="rounded-2xl border border-white/10 bg-dark-950/50 px-4 py-3 text-xs text-dark-400">
                                            <p>ID evento: {item.id}</p>
                                            {item.target_id && <p className="mt-1">Objetivo: {item.target_id}</p>}
                                        </div>
                                    </div>
                                </motion.div>
                            )
                        })}

                        {auditRecords.length === 0 && (
                            <p className="py-10 text-center text-dark-500">No hay eventos con esos filtros.</p>
                        )}

                        <PaginationControls
                            currentPage={auditCurrentPage}
                            totalCount={auditTotalCount}
                            pageSize={ADMIN_AUDIT_PAGE_SIZE}
                            onPageChange={setAuditCurrentPage}
                        />
                    </div>
                ) : (
                    <div className="space-y-3">
                        {records.map((item) => {
                            if (activeTab === 'mascotas') {
                                return (
                                    <motion.div key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card flex flex-col gap-4 sm:flex-row sm:items-start">
                                        {item.url_foto ? (
                                            <Image
                                                src={item.url_foto}
                                                alt={item.nombre_animal || 'Mascota'}
                                                width={84}
                                                height={84}
                                                unoptimized
                                                className="h-20 w-20 rounded-xl object-cover"
                                            />
                                        ) : (
                                            <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-dark-800 text-2xl">🐾</div>
                                        )}
                                        <div className="flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className={`badge ${item.encontrado ? 'badge-success' : 'badge-warning'}`}>
                                                    {item.encontrado ? 'Encontrado' : 'Perdido'}
                                                </span>
                                                <span className="text-xs text-dark-500">{item.perfiles_usuarios?.nombre || 'Sin nombre'}</span>
                                            </div>
                                            <h3 className="mt-3 font-semibold text-dark-100">{item.nombre_animal || 'Mascota sin nombre'}</h3>
                                            <p className="mt-2 text-sm text-dark-300">{item.descripcion || 'Sin descripcion'}</p>
                                            <p className="mt-2 text-xs text-dark-500">{item.zona_texto || 'Sin zona'} · {formatTimeAgo(item.created_at)}</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDeleteTarget(item.id)
                                                setDeleteType('animales_perdidos')
                                            }}
                                            className="rounded-xl border border-danger-500/20 bg-danger-500/10 px-3 py-2 text-sm text-danger-300"
                                        >
                                            Eliminar
                                        </button>
                                    </motion.div>
                                )
                            }

                            if (activeTab === 'mercado') {
                                return (
                                    <motion.div key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className={`badge ${item.activo ? 'badge-success' : 'badge-gray'}`}>
                                                    {item.activo ? 'Publicado' : 'Oculto'}
                                                </span>
                                                <span className={`badge ${getMarketplaceStatusBadgeClass(item.estado_publicacion)}`}>
                                                    {getMarketplacePublicationLabel(item.estado_publicacion, item.tipo_operacion)}
                                                </span>
                                                <span className="text-xs text-dark-500">{TIPO_OPERACION_LABELS[item.tipo_operacion] || item.tipo_operacion}</span>
                                                <span className="text-xs text-dark-500">{formatPrice(item.precio)}</span>
                                            </div>
                                            <h3 className="mt-3 font-semibold text-dark-100">{item.titulo || 'Sin titulo'}</h3>
                                            <p className="mt-2 text-sm text-dark-300">{item.descripcion || 'Sin descripcion'}</p>
                                            <p className="mt-2 text-xs text-dark-500">
                                                {item.perfiles_usuarios?.nombre || 'Sin nombre'} · {item.zona_texto || 'Sin zona'} · {formatTimeAgo(item.fecha_creacion)}
                                            </p>
                                        </div>
                                        <div className="flex flex-col gap-2 sm:flex-row">
                                            <Select
                                                value={item.activo ? 'true' : 'false'}
                                                onChange={(event) => handleUpdateMercadoActivo(item, event.target.value === 'true')}
                                                options={[
                                                    { value: 'true', label: 'Visible' },
                                                    { value: 'false', label: 'Oculto' }
                                                ]}
                                                className="w-full sm:w-32"
                                                fullWidth={false}
                                                disabled={(item.estado_publicacion === 'vendido' || item.estado_publicacion === 'devuelto') && item.activo === false}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDeleteTarget(item.id)
                                                    setDeleteType('anuncios_mercado')
                                                }}
                                                className="rounded-xl border border-danger-500/20 bg-danger-500/10 px-3 py-2 text-sm text-danger-300"
                                            >
                                                Eliminar
                                            </button>
                                        </div>
                                    </motion.div>
                                )
                            }

                            if (activeTab === 'incidencias') {
                                return (
                                    <motion.div key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card flex flex-col gap-4">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className={`badge ${item.estado_validacion === 'validado' ? 'badge-success' : item.estado_validacion === 'rechazado' ? 'badge-danger' : 'badge-gray'}`}>
                                                    {ESTADO_VALIDACION_LABELS[item.estado_validacion] || item.estado_validacion}
                                                </span>
                                                <span className={`badge ${item.estado === 'solucionada' ? 'badge-success' : item.estado === 'en_curso' ? 'badge-warning' : 'badge-danger'}`}>
                                                    {ESTADO_INCIDENCIA_LABELS[item.estado] || item.estado}
                                                </span>
                                                <span className="text-xs text-dark-500">{TIPO_INCIDENCIA_LABELS[item.tipo_incidencia] || item.tipo_incidencia}</span>
                                            </div>
                                            <p className="mt-3 text-sm text-dark-300">{item.descripcion || 'Sin descripcion'}</p>
                                            <p className="mt-2 text-xs text-dark-500">
                                                {item.perfiles_usuarios?.nombre || 'Sin nombre'} · {item.zona_texto || 'Sin zona'} · {formatTimeAgo(item.fecha_creacion)}
                                            </p>
                                        </div>
                                        <div className="flex flex-col gap-2 sm:flex-row">
                                            <Select
                                                value={item.estado_validacion || 'validado'}
                                                onChange={(event) => handleUpdateValidation('incidencias_publicas', item.id, event.target.value)}
                                                options={ADMIN_VISIBILITY_OPTIONS}
                                                className="w-full sm:w-36"
                                                fullWidth={false}
                                            />
                                            <Select
                                                value={item.estado}
                                                onChange={(event) => handleUpdateIncidenciaEstado(item.id, event.target.value)}
                                                options={[
                                                    { value: 'abierta', label: 'Abierta' },
                                                    { value: 'en_curso', label: 'En curso' },
                                                    { value: 'solucionada', label: 'Solucionada' }
                                                ]}
                                                className="w-full sm:w-36"
                                                fullWidth={false}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDeleteTarget(item.id)
                                                    setDeleteType('incidencias_publicas')
                                                }}
                                                className="rounded-xl border border-danger-500/20 bg-danger-500/10 px-3 py-2 text-sm text-danger-300"
                                            >
                                                Eliminar
                                            </button>
                                        </div>
                                    </motion.div>
                                )
                            }

                            if (activeTab === 'sugerencias') {
                                return (
                                    <motion.div key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card space-y-4">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`badge ${getSuggestionBadgeClass(item.estado)}`}>
                                                {suggestionStatusLabels[item.estado] || item.estado}
                                            </span>
                                            <span className="text-xs uppercase tracking-[0.18em] text-dark-500">
                                                {suggestionTypeLabels[item.tipo] || item.tipo}
                                            </span>
                                            <span className="text-xs text-dark-500">
                                                {item.perfiles_usuarios?.nombre || 'Sin nombre'} · {formatTimeAgo(item.fecha_creacion)}
                                            </span>
                                        </div>

                                        <div>
                                            <h3 className="font-semibold text-dark-100">{item.titulo}</h3>
                                            <p className="mt-2 text-sm leading-6 text-dark-300">{item.mensaje}</p>
                                        </div>

                                        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
                                            <Select
                                                label="Estado"
                                                value={item.estado}
                                                onChange={(event) => handleSuggestionFieldChange(item.id, 'estado', event.target.value)}
                                                options={[
                                                    { value: 'pendiente', label: 'Pendiente' },
                                                    { value: 'en_revision', label: 'En revision' },
                                                    { value: 'solucionada', label: 'Solucionada' }
                                                ]}
                                            />
                                            <Textarea
                                                label="Respuesta"
                                                value={item.respuesta_admin || ''}
                                                onChange={(event) => handleSuggestionFieldChange(item.id, 'respuesta_admin', event.target.value)}
                                                rows={4}
                                                placeholder="Escribe aqui la respuesta para el vecino"
                                            />
                                        </div>

                                        <div className="flex flex-col gap-2 sm:flex-row">
                                            <button type="button" onClick={() => handleSaveSuggestion(item)} className="btn-primary">
                                                Guardar respuesta
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDeleteTarget(item.id)
                                                    setDeleteType('buzon_sugerencias')
                                                }}
                                                className="rounded-xl border border-danger-500/20 bg-danger-500/10 px-4 py-2 text-sm text-danger-300"
                                            >
                                                Eliminar
                                            </button>
                                        </div>
                                    </motion.div>
                                )
                            }

                            const isValidated = item.estado_validacion === 'validado'
                            const validationBadgeClass = isValidated ? 'badge-success' : item.estado_validacion === 'rechazado' ? 'badge-danger' : 'badge-gray'
                            const typeLabel = activeTab === 'incidentes'
                                ? TIPO_INCIDENTE_LABELS[item.tipo_incidente]
                                : TIPO_TIMO_LABELS[item.tipo_timo]
                            const description = item.descripcion_corta || item.descripcion || item.titulo || 'Sin descripcion'

                            return (
                                <motion.div key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`badge ${validationBadgeClass}`}>
                                                {ESTADO_VALIDACION_LABELS[item.estado_validacion] || item.estado_validacion}
                                            </span>
                                            <span className="text-xs text-dark-500">{typeLabel || 'Sin tipo'}</span>
                                        </div>
                                        <p className="mt-3 text-sm text-dark-300">{description}</p>
                                        <p className="mt-2 text-xs text-dark-500">
                                            {item.perfiles_usuarios?.nombre || 'Sin nombre'} · {item.zona_texto || 'Sin zona'} · {formatTimeAgo(item.fecha_creacion)}
                                        </p>
                                    </div>
                                    <div className="flex flex-col gap-2 sm:flex-row">
                                        <Select
                                            value={item.estado_validacion || 'validado'}
                                            onChange={(event) => handleUpdateValidation(activeTab === 'incidentes' ? 'incidentes' : 'timos', item.id, event.target.value)}
                                            options={ADMIN_VISIBILITY_OPTIONS}
                                            className="w-full sm:w-36"
                                            fullWidth={false}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDeleteTarget(item.id)
                                                setDeleteType(activeTab === 'incidentes' ? 'incidentes' : 'timos')
                                            }}
                                            className="rounded-xl border border-danger-500/20 bg-danger-500/10 px-3 py-2 text-sm text-danger-300"
                                        >
                                            Eliminar
                                        </button>
                                    </div>
                                </motion.div>
                            )
                        })}

                        {records.length === 0 && (
                            <p className="py-10 text-center text-dark-500">No hay resultados con los filtros actuales.</p>
                        )}

                        <PaginationControls
                            currentPage={currentPage}
                            totalCount={queueTotalCount}
                            pageSize={ADMIN_LIST_PAGE_SIZE}
                            onPageChange={setCurrentPage}
                        />
                    </div>
                )}
            </main>

            <Modal
                isOpen={Boolean(selectedUser)}
                onClose={() => setSelectedUser(null)}
                title={selectedUser ? `Actividad de ${selectedUser.nombre}` : 'Actividad del usuario'}
                size="xl"
            >
                {selectedUser && (
                    <div className="space-y-6">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="rounded-2xl border border-white/10 bg-dark-900/40 p-4">
                                <p className="text-xs uppercase tracking-[0.18em] text-dark-500">Contacto</p>
                                <p className="mt-3 text-sm text-dark-100">{selectedUser.correo_principal || 'Sin email principal'}</p>
                                <p className="mt-1 text-sm text-dark-300">{selectedUser.telefono || 'Sin telefono guardado'}</p>
                            </div>
                            <div className="rounded-2xl border border-white/10 bg-dark-900/40 p-4">
                                <p className="text-xs uppercase tracking-[0.18em] text-dark-500">Dirección</p>
                                <p className="mt-3 text-sm text-dark-100">{selectedUser.direccion_aproximada || 'Sin dirección guardada'}</p>
                                <p className="mt-1 text-sm text-dark-300">Alta: {selectedUser.fecha_alta ? formatTimeAgo(selectedUser.fecha_alta) : 'Sin fecha'}</p>
                            </div>
                        </div>

                        {activityLoading ? (
                            <div className="flex items-center justify-center py-12">
                                <Spinner size="lg" />
                            </div>
                        ) : (
                            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                                <UserActivitySummary title="Incidentes" items={selectedUserActivity.incidentes} onFilter={() => applyOwnerFilter(selectedUser, 'incidentes')} />
                                <UserActivitySummary title="Timos" items={selectedUserActivity.timos} onFilter={() => applyOwnerFilter(selectedUser, 'timos')} />
                                <UserActivitySummary title="Incidencias publicas" items={selectedUserActivity.incidenciasPublicas} onFilter={() => applyOwnerFilter(selectedUser, 'incidencias')} />
                                <UserActivitySummary title="Mascotas" items={selectedUserActivity.mascotas} onFilter={() => applyOwnerFilter(selectedUser, 'mascotas')} />
                                <UserActivitySummary title="Mercado" items={selectedUserActivity.mercado} onFilter={() => applyOwnerFilter(selectedUser, 'mercado')} />
                                <UserActivitySummary title="Buzon" items={selectedUserActivity.sugerencias} onFilter={() => applyOwnerFilter(selectedUser, 'sugerencias')} />
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            <ConfirmDialog
                isOpen={Boolean(deleteTarget)}
                onClose={() => {
                    setDeleteTarget(null)
                    setDeleteType(null)
                }}
                onConfirm={handleDelete}
                title={deleteDialogConfig.title}
                message={deleteDialogConfig.message}
                confirmLabel={deleteDialogConfig.confirmLabel}
                variant="danger"
            />

            <BottomNav />
        </div>
    )
}
