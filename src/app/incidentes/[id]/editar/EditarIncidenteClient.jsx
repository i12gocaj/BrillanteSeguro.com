'use client'
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Header, BottomNav } from '@/components/layout/Header'
import { Input, Textarea, Select, Checkbox, DateInput } from '@/components/ui/FormFields'
import { Spinner } from '@/components/ui/Common'
import { deleteImage, deleteImages, getMiIncidenteById, updateIncidente, uploadImage, validateImageFile } from '@/lib/supabase'
import {
    TIPO_INCIDENTE_LABELS,
    TIPOS_SEGURIDAD,
    FRANJA_HORARIA_LABELS,
    getCurrentAppPath,
    getLoginRedirectUrl
} from '@/lib/utils'

function isBlobPreview(url) {
    return typeof url === 'string' && url.startsWith('blob:')
}

export default function EditarIncidenteClient({ id }) {
    const router = useRouter()
    const { user, loading: authLoading } = useAuth()

    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState(null)
    const [success, setSuccess] = useState(false)
    const [notFound, setNotFound] = useState(false)
    const [isReady, setIsReady] = useState(false)
    const [foto, setFoto] = useState(null)
    const [fotoPreview, setFotoPreview] = useState(null)
    const [originalPhotoReference, setOriginalPhotoReference] = useState(null)
    const [photoRemoved, setPhotoRemoved] = useState(false)

    const [formData, setFormData] = useState({
        tipo_incidente: '',
        descripcion_corta: '',
        fecha_incidente_aproximada: '',
        franja_horaria: '',
        hay_denuncia: false,
        numero_denuncia: '',
        zona_texto: '',
        hay_camaras_cerca: false,
    })

    const [errors, setErrors] = useState({})

    useEffect(() => {
        if (!authLoading && !user) {
            router.replace(getLoginRedirectUrl(getCurrentAppPath()))
            return
        }

        async function loadIncidente() {
            if (!user || !id) return

            try {
                const incidente = await getMiIncidenteById(user.id, id)

                if (!incidente) {
                    setNotFound(true)
                    return
                }

                setFormData({
                    tipo_incidente: incidente.tipo_incidente || '',
                    descripcion_corta: incidente.descripcion_corta || '',
                    fecha_incidente_aproximada: incidente.fecha_incidente_aproximada || '',
                    franja_horaria: incidente.franja_horaria || '',
                    hay_denuncia: incidente.hay_denuncia || false,
                    numero_denuncia: incidente.numero_denuncia || '',
                    zona_texto: incidente.zona_texto || '',
                    hay_camaras_cerca: incidente.hay_camaras_cerca || false,
                })
                setFotoPreview(incidente.url_foto || null)
                setOriginalPhotoReference(incidente.url_foto_storage_path || incidente.url_foto || null)
                setPhotoRemoved(false)
                setIsReady(true)
            } catch (err) {
                console.error('Error loading incidente:', err)
                setError('Error al cargar el incidente')
            } finally {
                setLoading(false)
            }
        }

        if (!authLoading) loadIncidente()
    }, [user, authLoading, router, id])

    useEffect(() => () => {
        if (isBlobPreview(fotoPreview)) {
            URL.revokeObjectURL(fotoPreview)
        }
    }, [fotoPreview])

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

    const handlePhotoChange = (e) => {
        const nextFile = e.target.files?.[0]
        if (!nextFile) return

        try {
            validateImageFile(nextFile)
            if (isBlobPreview(fotoPreview)) {
                URL.revokeObjectURL(fotoPreview)
            }
            setFoto(nextFile)
            setFotoPreview(URL.createObjectURL(nextFile))
            setPhotoRemoved(false)
            setError(null)
        } catch (validationError) {
            setError(validationError.message)
            e.target.value = ''
        }
    }

    const handlePhotoRemove = () => {
        if (isBlobPreview(fotoPreview)) {
            URL.revokeObjectURL(fotoPreview)
        }
        setFoto(null)
        setFotoPreview(null)
        setPhotoRemoved(Boolean(originalPhotoReference))
        setError(null)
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

        setErrors(newErrors)
        return Object.keys(newErrors).length === 0
    }

    const handleSubmit = async (e) => {
        e.preventDefault()

        if (!validate()) return

        setSaving(true)
        setError(null)
        let uploadedPhotoPath = null

        try {
            let nextPhotoReference = originalPhotoReference

            if (photoRemoved) {
                nextPhotoReference = null
            }

            if (foto) {
                uploadedPhotoPath = await uploadImage(foto, 'seguridad-fotos', user.id)
                nextPhotoReference = uploadedPhotoPath
            }

            await updateIncidente(id, {
                ...formData,
                url_foto: nextPhotoReference
            })

            if (originalPhotoReference && (photoRemoved || (uploadedPhotoPath && uploadedPhotoPath !== originalPhotoReference))) {
                try {
                    await deleteImage('seguridad-fotos', originalPhotoReference)
                } catch (cleanupError) {
                    console.warn('Could not remove replaced incident photo:', cleanupError)
                }
            }

            setSuccess(true)
            setTimeout(() => {
                router.push('/incidentes?seccion=seguridad&vista=mis')
            }, 2000)
        } catch (err) {
            console.error('Error updating incident:', err)
            if (uploadedPhotoPath) {
                try {
                    await deleteImages('seguridad-fotos', [uploadedPhotoPath])
                } catch (cleanupError) {
                    console.warn('Could not clean up uploaded incident photo after failure:', cleanupError)
                }
            }
            setError('Error al actualizar el incidente')
        } finally {
            setSaving(false)
        }
    }

    const tipoOptions = TIPOS_SEGURIDAD.map((value) => ({
        value,
        label: TIPO_INCIDENTE_LABELS[value]
    }))

    const franjaOptions = Object.entries(FRANJA_HORARIA_LABELS).map(([value, label]) => ({
        value,
        label
    }))

    if (authLoading || loading || !user) {
        return (
            <div className="min-h-screen bg-dark-950 flex items-center justify-center">
                <Spinner size="xl" />
            </div>
        )
    }

    if (notFound) {
        return (
            <div className="page-container">
                <Header />
                <main className="page-content max-w-2xl mx-auto">
                    <div className="card text-center py-12">
                        <div className="text-6xl mb-4">🚫</div>
                        <h2 className="text-xl font-semibold text-dark-100 mb-2">
                            Incidente no disponible
                        </h2>
                        <p className="text-dark-400 mb-4">
                            El incidente no existe, ya no está disponible o no tienes permisos para editarlo.
                        </p>
                        <Link href="/incidentes?seccion=seguridad&vista=mis" className="btn-primary">
                            Volver a mis incidentes
                        </Link>
                    </div>
                </main>
                <BottomNav />
            </div>
        )
    }

    if (!isReady) {
        return (
            <div className="page-container">
                <Header />
                <main className="page-content max-w-2xl mx-auto">
                    <div className="card text-center py-12">
                        <div className="text-6xl mb-4">⚠️</div>
                        <h2 className="text-xl font-semibold text-dark-100 mb-2">
                            No se pudo cargar el incidente
                        </h2>
                        {error && (
                            <p className="text-dark-400 mb-4">{error}</p>
                        )}
                        <Link href="/incidentes?seccion=seguridad&vista=mis" className="btn-primary">
                            Volver a mis incidentes
                        </Link>
                    </div>
                </main>
                <BottomNav />
            </div>
        )
    }

    return (
        <div className="page-container">
            <Header />

            <main className="page-content max-w-2xl mx-auto">
                <div className="mb-6">
                    <Link href="/incidentes?seccion=seguridad&vista=mis" className="text-sm text-dark-400 hover:text-dark-200 mb-2 inline-flex items-center gap-1">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                        Volver a mis incidentes
                    </Link>
                    <h1 className="text-2xl font-bold text-dark-100">Editar Incidente</h1>
                </div>

                {success ? (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="card text-center py-12"
                    >
                        <div className="text-6xl mb-4">✅</div>
                        <h2 className="text-xl font-semibold text-success-400 mb-2">
                            Cambios validados
                        </h2>
                        <p className="text-dark-400">
                            El incidente ya está actualizado y visible para el resto de vecinos.
                        </p>
                    </motion.div>
                ) : (
                    <motion.form
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        onSubmit={handleSubmit}
                        className="card space-y-6"
                    >
                        <Select
                            label="Tipo de incidente *"
                            name="tipo_incidente"
                            value={formData.tipo_incidente}
                            onChange={handleChange}
                            options={tipoOptions}
                            placeholder="Selecciona el tipo"
                            error={errors.tipo_incidente}
                        />

                        <Input
                            label="Zona"
                            name="zona_texto"
                            value={formData.zona_texto}
                            onChange={handleChange}
                            placeholder="Describe la zona"
                        />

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

                        <Textarea
                            label="Descripción breve"
                            name="descripcion_corta"
                            value={formData.descripcion_corta}
                            onChange={handleChange}
                            placeholder="¿Qué ocurrió?"
                            maxLength={300}
                            rows={3}
                        />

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

                        <Checkbox
                            label="Hay cámaras de seguridad cerca"
                            name="hay_camaras_cerca"
                            checked={formData.hay_camaras_cerca}
                            onChange={handleChange}
                        />

                        <div className="space-y-3 rounded-2xl border border-white/10 bg-dark-900/40 p-4">
                            <div>
                                <p className="text-sm font-medium text-dark-100">Foto del incidente</p>
                                <p className="mt-1 text-sm text-dark-400">
                                    Puedes mantener la actual, sustituirla o borrarla.
                                </p>
                            </div>

                            {fotoPreview ? (
                                <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-dark-950/60">
                                    <img src={fotoPreview} alt="Foto del incidente" className="h-56 w-full object-cover" />
                                    <button
                                        type="button"
                                        onClick={handlePhotoRemove}
                                        disabled={saving}
                                        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-dark-950/80 text-white transition-colors hover:bg-danger-500 disabled:cursor-not-allowed disabled:opacity-50"
                                        aria-label="Eliminar foto"
                                    >
                                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                </div>
                            ) : (
                                <label className={`flex cursor-pointer items-center justify-center rounded-2xl border-2 border-dashed border-dark-700 bg-dark-950/40 px-4 py-8 text-center text-dark-400 transition-colors hover:border-dark-500 hover:text-dark-200 ${saving ? 'pointer-events-none opacity-60' : ''}`}>
                                    <div>
                                        <svg className="mx-auto mb-3 h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                        </svg>
                                        <p className="text-sm font-medium">Añadir foto</p>
                                        <p className="mt-1 text-xs text-dark-500">PNG, JPG o WebP hasta 10MB</p>
                                    </div>
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        disabled={saving}
                                        onChange={handlePhotoChange}
                                        className="hidden"
                                    />
                                </label>
                            )}

                            {fotoPreview && (
                                <label className={`flex cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-dark-950/55 px-4 py-3 text-sm text-dark-200 transition-colors hover:border-white/20 hover:text-white ${saving ? 'pointer-events-none opacity-60' : ''}`}>
                                    Sustituir foto
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        disabled={saving}
                                        onChange={handlePhotoChange}
                                        className="hidden"
                                    />
                                </label>
                            )}
                        </div>

                        <div className="flex gap-3 pt-4">
                            <Link href="/incidentes?seccion=seguridad&vista=mis" className="btn-secondary flex-1">
                                Cancelar
                            </Link>
                            <button
                                type="submit"
                                disabled={saving}
                                className="btn-primary flex-1"
                            >
                                {saving ? <Spinner size="sm" className="border-white/30 border-t-white" /> : 'Guardar cambios'}
                            </button>
                        </div>
                    </motion.form>
                )}
            </main>

            <BottomNav />
        </div>
    )
}
