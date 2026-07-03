'use client'

import { useEffect, useRef, useState } from 'react'
import { Header } from '@/components/layout/Header'
import { Alert, Spinner } from '@/components/ui/Common'
import { Input, Select, Textarea } from '@/components/ui/FormFields'
import { ASSOCIATION_REQUEST_STATE_LABELS, ASSOCIATION_SIGNATURE_METHOD_LABELS, ASSOCIATION_DOCUMENT_TYPE_LABELS } from '@/lib/association'
import { deleteStaffAssociationRequest, fetchStaffAssociationRequest, fetchStaffAssociationRequests, getAssociationDownloadUrl, getStaffAssociationExportUrl, reviewAssociationRequest } from '@/lib/associationApi'
import { useAuth } from '@/context/AuthContext'
import { getCurrentAppPath, getLoginRedirectUrl } from '@/lib/utils'
import { useRouter } from 'next/navigation'

const REVIEW_OPTIONS = [
    { value: 'enviada_pendiente_revision', label: 'Pendiente de revisión' },
    { value: 'aceptada', label: 'Aceptada' }
]

export default function AssociationRequestsDashboard({ mode = 'admin' }) {
    const router = useRouter()
    const { user, profile, loading } = useAuth()
    const [records, setRecords] = useState([])
    const [selected, setSelected] = useState(null)
    const [search, setSearch] = useState('')
    const [debouncedSearch, setDebouncedSearch] = useState('')
    const [status, setStatus] = useState('')
    const [error, setError] = useState(null)
    const [success, setSuccess] = useState(null)
    const [loadingData, setLoadingData] = useState(true)
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
    const [reviewNotes, setReviewNotes] = useState('')
    const [nextState, setNextState] = useState('enviada_pendiente_revision')
    const [deleting, setDeleting] = useState(false)
    const selectedIdRef = useRef(null)

    useEffect(() => {
        selectedIdRef.current = selected?.id || null
    }, [selected])

    const selectedIban = selected?.iban || (selected?.iban_ultimos4 ? `****${selected.iban_ultimos4}` : '')

    useEffect(() => {
        if (loading) return
        if (!user) {
            router.replace(getLoginRedirectUrl(getCurrentAppPath()))
            return
        }
        if (!profile || !['administrador_barrio', 'moderador_barrio'].includes(profile.rol)) {
            router.replace('/?reason=admin')
        }
    }, [loading, user, profile, router])

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search)
        }, 400)
        return () => clearTimeout(timer)
    }, [search])

    useEffect(() => {
        if (!profile || !['administrador_barrio', 'moderador_barrio'].includes(profile.rol)) return
        let cancelled = false
        async function loadData() {
            try {
                setLoadingData(true)
                const response = await fetchStaffAssociationRequests({ search: debouncedSearch, status })
                if (cancelled) return
                const sortedRecords = (response.records || []).slice().sort((a, b) => {
                    const numA = parseInt(a.numero_expediente, 10) || 0
                    const numB = parseInt(b.numero_expediente, 10) || 0
                    return numA - numB
                })
                setRecords(sortedRecords)
                const nextSelected = sortedRecords.find((item) => item.id === selectedIdRef.current) || sortedRecords[0] || null
                setSelected(nextSelected)
                setNextState(nextSelected?.estado || 'enviada_pendiente_revision')
                setReviewNotes(nextSelected?.review_notes || '')
            } catch (loadError) {
                if (!cancelled) setError(loadError.message || 'No se pudieron cargar las inscripciones')
            } finally {
                if (!cancelled) {
                    setLoadingData(false)
                    setHasLoadedOnce(true)
                }
            }
        }
        loadData()
        return () => {
            cancelled = true
        }
    }, [profile, debouncedSearch, status])

    async function openRecord(recordId) {
        try {
            setError(null)
            const response = await fetchStaffAssociationRequest(recordId)
            setSelected(response.request)
            setNextState(response.request.estado)
            setReviewNotes(response.request.review_notes || '')
        } catch (loadError) {
            setError(loadError.message || 'No se pudo abrir el expediente')
        }
    }

    async function handleReview() {
        if (!selected) return
        try {
            setError(null)
            setSuccess(null)
            const response = await reviewAssociationRequest(selected.id, {
                nextState,
                reviewNotes
            })
            setSelected(response.request)
            setRecords((prev) => prev.map((item) => item.id === response.request.id ? response.request : item))

            if (response.acceptanceMail?.error) {
                setSuccess('Estado actualizado.')
                setError(`El correo de aceptación no se pudo enviar: ${response.acceptanceMail.error}`)
                return
            }

            if (response.acceptanceMail?.delivered) {
                setSuccess('Estado actualizado y correo de aceptación enviado.')
                return
            }

            setSuccess('Estado actualizado.')
        } catch (reviewError) {
            setError(reviewError.message || 'No se pudo actualizar el expediente')
        }
    }

    async function handleDelete() {
        if (!selected || deleting) return

        const confirmed = window.confirm(`Se eliminará por completo el expediente #${selected.numero_expediente}. El solicitante podrá empezar de cero y se borrarán PDF, Excel interno, adjuntos y auditoría asociada. ¿Continuar?`)
        if (!confirmed) return

        try {
            setDeleting(true)
            setError(null)
            await deleteStaffAssociationRequest(selected.id)
            setRecords((prev) => prev.filter((item) => item.id !== selected.id))
            setSelected((prev) => {
                if (!prev || prev.id !== selected.id) return prev
                return null
            })
            setSuccess('Expediente eliminado y reiniciado correctamente.')
        } catch (deleteError) {
            setError(deleteError.message || 'No se pudo eliminar el expediente')
        } finally {
            setDeleting(false)
        }
    }

    if (loading || (!hasLoadedOnce && loadingData)) {
        return <div className="min-h-screen flex items-center justify-center bg-dark-950"><Spinner size="xl" /></div>
    }

    return (
        <div className="page-container">
            <Header />

            <main className="page-content space-y-6">
                <section className="card">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div>
                            <h1 className="text-3xl font-bold text-dark-100">
                                {mode === 'moderador' ? 'Moderación' : 'Administración'} de inscripciones
                            </h1>
                            <p className="mt-2 text-dark-400">Revisa documentación, cambia estado y descarga el Excel maestro acumulado.</p>
                        </div>

                        <a href={getStaffAssociationExportUrl()} className="btn-primary">
                            Descargar Excel maestro
                        </a>
                    </div>
                </section>

                {error && <Alert type="error" onClose={() => setError(null)}>{error}</Alert>}
                {success && <Alert type="success" onClose={() => setSuccess(null)}>{success}</Alert>}

                <section className="grid gap-6 xl:grid-cols-[420px_minmax(0,1fr)]">
                    <div className="card space-y-4">
                        <Input label="Buscar" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre, DNI, email, domicilio" />
                        <Select
                            label="Estado"
                            value={status}
                            onChange={(event) => setStatus(event.target.value)}
                            options={[{ value: '', label: 'Todos' }, ...Object.entries(ASSOCIATION_REQUEST_STATE_LABELS).map(([value, label]) => ({ value, label }))]}
                        />
                        {loadingData && (
                            <p className="text-xs text-dark-500">Actualizando resultados…</p>
                        )}
                        <div className="space-y-3">
                            {records.length === 0 ? (
                                <div className="rounded-2xl border border-white/10 bg-dark-900/35 p-4 text-sm text-dark-400">
                                    No hay inscripciones que coincidan con los filtros actuales.
                                </div>
                            ) : (
                                records.map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => openRecord(item.id)}
                                        className={`w-full rounded-2xl border p-4 text-left ${selected?.id === item.id ? 'border-primary-500/40 bg-primary-500/10' : 'border-white/10 bg-dark-900/35'}`}
                                    >
                                        <p className="font-semibold text-dark-100">#{item.numero_expediente} · {item.nombre_completo}</p>
                                        <p className="mt-1 text-sm text-dark-400">{ASSOCIATION_REQUEST_STATE_LABELS[item.estado] || item.estado}</p>
                                        <p className="mt-1 text-xs text-dark-500">{item.correo_electronico}</p>
                                    </button>
                                ))
                            )}
                        </div>
                    </div>

                    <div className="card space-y-5">
                        {!selected ? (
                            <p className="text-dark-400">Selecciona un expediente para ver el detalle.</p>
                        ) : (
                            <>
                                <div className="flex flex-wrap gap-3">
                                    <a href={getAssociationDownloadUrl(selected.id, 'pdf')} target="_blank" rel="noreferrer" className="btn-secondary text-sm">Descargar solicitud</a>
                                    <a href={getAssociationDownloadUrl(selected.id, 'xlsx')} target="_blank" rel="noreferrer" className="btn-secondary text-sm">Excel individual</a>
                                    <a href={getAssociationDownloadUrl(selected.id, 'evidence')} target="_blank" rel="noreferrer" className="btn-secondary text-sm">Evidencia de firma</a>
                                </div>

                                <div className="grid gap-4 md:grid-cols-2">
                                    <Input label="Nombre completo" value={selected.nombre_completo || ''} disabled />
                                    <Input label="DNI/NIF" value={selected.dni_nif || ''} disabled />
                                    <Input label="Email" value={selected.correo_electronico || ''} disabled />
                                    <Input label="Teléfono" value={selected.telefono_principal || ''} disabled />
                                    <Input label="Dirección completa" value={`${selected.domicilio || ''} ${selected.codigo_postal || ''} ${selected.localidad || ''}`.trim()} disabled />
                                    <Input label="Entidad bancaria" value={selected.entidad_bancaria || ''} disabled />
                                    <Input label="IBAN" value={selectedIban} disabled />
                                    <Input label="Firma" value={ASSOCIATION_SIGNATURE_METHOD_LABELS[selected.firma_metodo] || selected.firma_metodo || ''} disabled />
                                </div>

                                <div className="space-y-3">
                                    <h2 className="text-lg font-semibold text-dark-100">Convivientes</h2>
                                    {(selected.convivientes || []).length === 0 ? (
                                        <p className="text-dark-400">No hay convivientes asociados.</p>
                                    ) : (
                                        selected.convivientes.map((item) => (
                                            <div key={item.id} className="rounded-2xl border border-white/10 bg-dark-900/35 p-4">
                                                <p className="font-medium text-dark-100">{item.nombre_completo}</p>
                                                <p className="text-sm text-dark-400">{item.dni_nif || 'Sin DNI/NIF indicado'}</p>
                                                <p className="text-sm text-dark-400">{item.relacion || 'Sin relación indicada'}</p>
                                            </div>
                                        ))
                                    )}
                                </div>

                                <div className="space-y-3">
                                    <h2 className="text-lg font-semibold text-dark-100">Documentación</h2>
                                    {(selected.documentos || []).map((doc) => (
                                        <div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-dark-900/35 p-4">
                                            <div>
                                                <p className="font-medium text-dark-100">{doc.filename}</p>
                                                <p className="text-sm text-dark-400">{ASSOCIATION_DOCUMENT_TYPE_LABELS[doc.tipo] || doc.tipo}</p>
                                            </div>
                                            <a href={getAssociationDownloadUrl(selected.id, 'document', { documentId: doc.id })} target="_blank" rel="noreferrer" className="btn-secondary text-sm">
                                                Descargar
                                            </a>
                                        </div>
                                    ))}
                                </div>

                                <div className="space-y-4 rounded-3xl border border-white/10 bg-dark-900/35 p-5">
                                    <h2 className="text-lg font-semibold text-dark-100">Revisión</h2>
                                    <Select label="Nuevo estado" value={nextState} onChange={(event) => setNextState(event.target.value)} options={REVIEW_OPTIONS} />
                                    <Textarea label="Notas internas" value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} rows={4} />
                                    <div className="flex flex-wrap gap-3">
                                        <button type="button" className="btn-primary" onClick={handleReview}>
                                            Guardar revisión
                                        </button>
                                        <button type="button" className="btn-secondary" onClick={handleDelete} disabled={deleting}>
                                            {deleting ? 'Eliminando…' : 'Eliminar solicitud'}
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </section>
            </main>
        </div>
    )
}
