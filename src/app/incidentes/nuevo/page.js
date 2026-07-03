'use client'
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Header, BottomNav } from '@/components/layout/Header'
import { Input, Textarea, Select, Checkbox, DateInput } from '@/components/ui/FormFields'
import AddressAutocomplete from '@/components/ui/AddressAutocomplete'
import { Alert, Spinner } from '@/components/ui/Common'
import SimilarIncidentesDialog from '@/components/incidentes/SimilarIncidentesDialog'
import { ensureResolvedLocation } from '@/lib/geocoding'
import { useProfileAddressPrefill } from '@/hooks/useProfileAddressPrefill'
import { createIncidente, deleteImages, findSimilarIncidentes, uploadImage, validateImageFile } from '@/lib/supabase'
import {
    TIPO_INCIDENTE_LABELS,
    FRANJA_HORARIA_LABELS,
    TIPOS_SEGURIDAD,
    getCurrentAppPath,
    getCurrentPosition,
    getLoginRedirectUrl
    } from '@/lib/utils'

const SIMILAR_INCIDENT_RADIUS_METERS = 200
const SIMILAR_INCIDENT_HOURS_WINDOW = 48

export default function NuevoIncidentePage() {
    const router = useRouter()
    const { user, loading: authLoading } = useAuth()

    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [success, setSuccess] = useState(false)
    const [gettingLocation, setGettingLocation] = useState(false)

    const [formData, setFormData] = useState({
        tipo_incidente: '',
        descripcion_corta: '',
        fecha_incidente_aproximada: new Date().toISOString().split('T')[0],
        franja_horaria: '',
        hay_denuncia: false,
        numero_denuncia: '',
        zona_texto: '',
        hay_camaras_cerca: false,
        fuente_ubicacion: null,
        latitud_precisa: null,
        longitud_precisa: null,
    })

    const [foto, setFoto] = useState(null)
    const [fotoPreview, setFotoPreview] = useState(null)
    const [errors, setErrors] = useState({})
    const [similarMatches, setSimilarMatches] = useState([])
    const [pendingSubmission, setPendingSubmission] = useState(null)
    const defaultAddress = useProfileAddressPrefill(setFormData, {
        latKey: 'latitud_precisa',
        lngKey: 'longitud_precisa',
        sourceKey: 'fuente_ubicacion'
    })

    // Cleanup blob URL on unmount to prevent memory leak
    useEffect(() => {
        return () => {
            if (fotoPreview) {
                URL.revokeObjectURL(fotoPreview)
            }
        }
    }, [fotoPreview])

    // Redirect if not logged in
    useEffect(() => {
        if (!authLoading && !user) {
            router.replace(getLoginRedirectUrl(getCurrentAppPath()))
        }
    }, [user, authLoading, router])

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }))
        if (errors[name]) {
            setErrors(prev => ({ ...prev, [name]: null }))
        }
    }

    const handleGetLocation = async () => {
        setGettingLocation(true)
        try {
            const { lat, lng } = await getCurrentPosition()
            setFormData(prev => ({
                ...prev,
                fuente_ubicacion: 'gps',
                latitud_precisa: lat,
                longitud_precisa: lng
            }))
        } catch (err) {
            setError('No se pudo obtener la ubicación. Asegúrate de permitir el acceso.')
        } finally {
            setGettingLocation(false)
        }
    }

    const handleFotoChange = (e) => {
        const file = e.target.files?.[0]
        if (file) {
            try {
                validateImageFile(file)
                setError(null)
                setFoto(file)
                setFotoPreview(URL.createObjectURL(file))
            } catch (err) {
                setError(err.message)
                e.target.value = ''
            }
        }
    }

    const removeFoto = () => {
        setFoto(null)
        if (fotoPreview) {
            URL.revokeObjectURL(fotoPreview)
            setFotoPreview(null)
        }
    }

    const validate = () => {
        const newErrors = {}

        if (!formData.tipo_incidente) {
            newErrors.tipo_incidente = 'Selecciona el tipo de incidente'
        }

        if (!formData.fecha_incidente_aproximada) {
            newErrors.fecha_incidente_aproximada = 'Indica la fecha aproximada'
        }

        if (!formData.franja_horaria) {
            newErrors.franja_horaria = 'Indica la franja horaria'
        }

        if (!formData.zona_texto?.trim() && !formData.latitud_precisa) {
            newErrors.zona_texto = 'Indica la zona o usa ubicación GPS'
        }

        setErrors(newErrors)
        return Object.keys(newErrors).length === 0
    }

    const publishIncident = async (draft) => {
        setLoading(true)
        setError(null)
        let uploadedPhotoPath = null

        try {
            let url_foto = null
            const { incidentPayload, resolvedLocation, photoFile } = draft

            if (photoFile) {
                uploadedPhotoPath = await uploadImage(photoFile, 'seguridad-fotos', user.id)
                url_foto = uploadedPhotoPath
            }

            const createdIncident = await createIncidente({
                usuario_id: user.id,
                ...incidentPayload,
                zona_texto: resolvedLocation.address || incidentPayload.zona_texto?.trim() || '',
                latitud_precisa: resolvedLocation.lat,
                longitud_precisa: resolvedLocation.lng,
                url_foto,
            })
            uploadedPhotoPath = null
            setPendingSubmission(null)
            setSimilarMatches([])

            setSuccess(true)
            setTimeout(() => {
                const createdId = createdIncident?.id ? `&creado=${encodeURIComponent(createdIncident.id)}` : ''
                router.push(`/incidentes?seccion=seguridad&vista=mis${createdId}`)
            }, 2000)
        } catch (err) {
            console.error('Error creating incident:', err)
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
        if (loading) return
        if (!validate()) return

        setLoading(true)
        setError(null)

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
        } catch (err) {
            console.error('Error preparing incident submission:', err)
            setError('No se pudo validar la ubicación ni comprobar incidencias parecidas.')
        } finally {
            setLoading(false)
        }
    }

    // Only show security types (excluding 'timo' which has its own section)
    const tipoOptions = Object.entries(TIPO_INCIDENTE_LABELS)
        .filter(([value]) => TIPOS_SEGURIDAD.includes(value) && value !== 'timo')
        .map(([value, label]) => ({ value, label }))

    const franjaOptions = Object.entries(FRANJA_HORARIA_LABELS).map(([value, label]) => ({
        value,
        label
    }))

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

            <main className="page-content max-w-2xl mx-auto">
                {/* Header */}
                <div className="mb-6">
                    <Link href="/mapa" className="text-sm text-dark-400 hover:text-dark-200 mb-2 inline-flex items-center gap-1">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                        Volver al mapa
                    </Link>
                    <h1 className="text-2xl font-bold text-dark-100">Registrar Incidente</h1>
                    <p className="text-dark-400">Ayuda a mantener tu barrio seguro reportando incidentes</p>
                </div>

                {success ? (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="card text-center py-12"
                    >
                        <div className="text-6xl mb-4">✅</div>
                        <h2 className="text-xl font-semibold text-success-400 mb-2">
                            ¡Incidente registrado!
                        </h2>
                        <p className="text-dark-400">
                            Ya está disponible para el resto de vecinos en el portal.
                        </p>
                    </motion.div>
                ) : (
                    <motion.form
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        onSubmit={handleSubmit}
                        className="card space-y-6"
                    >
                        {error && (
                            <Alert type="error" onClose={() => setError(null)}>
                                {error}
                            </Alert>
                        )}

                        {/* Tipo de incidente */}
                        <Select
                            label="Tipo de incidente *"
                            name="tipo_incidente"
                            value={formData.tipo_incidente}
                            onChange={handleChange}
                            options={tipoOptions}
                            placeholder="Selecciona el tipo"
                            error={errors.tipo_incidente}
                        />

                        {/* Localización */}
                        <div className="space-y-3">
                            <label className="input-label">Localización *</label>

                            <div className="flex gap-3">
                                <button
                                    type="button"
                                    onClick={handleGetLocation}
                                    disabled={gettingLocation}
                                    className="btn-secondary flex-shrink-0"
                                >
                                    {gettingLocation ? (
                                        <Spinner size="sm" />
                                    ) : (
                                        <>
                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                            </svg>
                                            Usar GPS
                                        </>
                                    )}
                                </button>

                                {formData.latitud_precisa && (
                                    <span className="text-sm text-success-400 self-center">
                                        {formData.fuente_ubicacion === 'gps' ? '✓ GPS obtenido' : '✓ Zona seleccionada'}
                                    </span>
                                )}
                            </div>

                            <AddressAutocomplete
                                value={formData.zona_texto}
                                onChange={(value) => {
                                    setFormData(prev => ({
                                        ...prev,
                                        zona_texto: value,
                                        fuente_ubicacion: null,
                                        latitud_precisa: null,
                                        longitud_precisa: null
                                    }))
                                    if (errors.zona_texto) setErrors(prev => ({ ...prev, zona_texto: null }))
                                }}
                                onSelect={(result) => {
                                    setFormData(prev => ({
                                        ...prev,
                                        zona_texto: result.address,
                                        fuente_ubicacion: 'manual',
                                        latitud_precisa: result.lat,
                                        longitud_precisa: result.lng
                                    }))
                                    if (errors.zona_texto) setErrors(prev => ({ ...prev, zona_texto: null }))
                                }}
                                placeholder="Busca una calle o zona..."
                                error={errors.zona_texto}
                                hint={
                                    defaultAddress
                                        ? 'Hemos precargado tu dirección del perfil. Puedes usarla tal cual o cambiarla por otra zona.'
                                        : 'Selecciona una sugerencia o usa tu GPS para ubicar el aviso en el mapa'
                                }
                                requireSelection
                                selectionConfirmed={Boolean(formData.latitud_precisa && formData.longitud_precisa)}
                                pendingSelectionHint="Selecciona una sugerencia antes de enviar el incidente."
                            />
                        </div>

                        {/* Fecha y franja */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <DateInput
                                label="Fecha del incidente *"
                                name="fecha_incidente_aproximada"
                                value={formData.fecha_incidente_aproximada}
                                onChange={handleChange}
                                max={new Date().toISOString().split('T')[0]}
                                error={errors.fecha_incidente_aproximada}
                            />

                            <Select
                                label="Franja horaria *"
                                name="franja_horaria"
                                value={formData.franja_horaria}
                                onChange={handleChange}
                                options={franjaOptions}
                                placeholder="Selecciona horario"
                                error={errors.franja_horaria}
                            />
                        </div>

                        {/* Descripción */}
                        <Textarea
                            label="Descripción breve"
                            name="descripcion_corta"
                            value={formData.descripcion_corta}
                            onChange={handleChange}
                            placeholder="¿Qué ocurrió? (sin datos personales ni direcciones exactas)"
                            maxLength={300}
                            rows={3}
                        />

                        {/* Denuncia */}
                        <div className="space-y-3">
                            <Checkbox
                                label="Hay denuncia policial"
                                name="hay_denuncia"
                                checked={formData.hay_denuncia}
                                onChange={handleChange}
                            />

                            {formData.hay_denuncia && (
                                <Input
                                    name="numero_denuncia"
                                    value={formData.numero_denuncia}
                                    onChange={handleChange}
                                    placeholder="Número de denuncia (opcional)"
                                />
                            )}
                        </div>

                        {/* Cámaras */}
                        <Checkbox
                            label="Hay cámaras de seguridad cerca"
                            name="hay_camaras_cerca"
                            checked={formData.hay_camaras_cerca}
                            onChange={handleChange}
                        />

                        {/* Foto */}
                        <div className="rounded-2xl border border-white/10 bg-dark-900/40 p-4">
                            <label className="input-label">Foto (opcional)</label>

                            {fotoPreview ? (
                                <div className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-dark-950/70">
                                    <img
                                        src={fotoPreview}
                                        alt="Preview"
                                        className="h-48 w-full object-cover"
                                    />
                                    <button
                                        type="button"
                                        onClick={removeFoto}
                                        className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-dark-950/85 transition-colors hover:bg-danger-500"
                                    >
                                        <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                </div>
                            ) : (
                                <label className="flex h-24 w-40 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-dark-950/40 text-center transition-colors hover:border-white/25 hover:bg-white/[0.04]">
                                    <span className="text-sm font-medium text-dark-300">+ Añadir foto</span>
                                    <span className="mt-1 text-[11px] text-dark-500">JPG, PNG o WebP · hasta 10MB</span>
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        onChange={handleFotoChange}
                                        className="hidden"
                                    />
                                </label>
                            )}
                            <p className="input-hint mt-3">La imagen se convierte a WebP, se optimiza antes de subir y la ubicación exacta no se expone en el mapa público.</p>
                        </div>

                        {/* Submit */}
                        <div className="flex gap-3 pt-4">
                            <Link href="/mapa" className="btn-secondary flex-1">
                                Cancelar
                            </Link>
                            <button
                                type="submit"
                                disabled={loading}
                                className="btn-primary flex-1"
                            >
                                {loading ? <Spinner size="sm" className="border-white/30 border-t-white" /> : 'Registrar incidente'}
                            </button>
                        </div>
                    </motion.form>
                )}
            </main>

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

            <BottomNav />
        </div>
    )
}
