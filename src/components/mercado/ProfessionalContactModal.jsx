'use client'
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Input, Select, Switch, Textarea } from '@/components/ui/FormFields'
import { Alert, Spinner } from '@/components/ui/Common'
import AddressAutocomplete from '@/components/ui/AddressAutocomplete'
import { deleteImages, upsertProfessionalContact, uploadImage, validateImageFile } from '@/lib/supabase'
import { CATEGORIA_PROFESIONAL_LABELS, TIPO_CONTACTO_PROFESIONAL_LABELS } from '@/lib/utils'

export default function ProfessionalContactModal({
    initialContact = null,
    onClose,
    onSuccess
}) {
    const { user, profile } = useAuth()
    const coverInputRef = useRef(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [coverFile, setCoverFile] = useState(null)
    const [coverPreview, setCoverPreview] = useState(null)
    const [coverRemoved, setCoverRemoved] = useState(false)
    const [formData, setFormData] = useState({
        tipo_contacto: 'propio',
        nombre_publico: '',
        categoria: '',
        descripcion: '',
        zona_texto: '',
        contacto_telefono: '',
        contacto_email: '',
        enlace_externo: '',
        activo: true
    })

    useEffect(() => {
        if (!user) return

        const tipoContacto = initialContact?.tipo_contacto === 'recomendado' ? 'recomendado' : 'propio'
        const isRecomendado = tipoContacto === 'recomendado'

        setFormData({
            tipo_contacto: tipoContacto,
            nombre_publico: initialContact?.nombre_publico || '',
            categoria: initialContact?.categoria || '',
            descripcion: initialContact?.descripcion || '',
            zona_texto: initialContact?.zona_texto || (isRecomendado ? '' : profile?.direccion_aproximada || ''),
            contacto_telefono: initialContact?.contacto_telefono || (isRecomendado ? '' : profile?.telefono || ''),
            contacto_email: initialContact?.contacto_email || (isRecomendado ? '' : user.email || ''),
            enlace_externo: initialContact?.enlace_externo || '',
            activo: initialContact?.activo ?? true
        })
        setCoverFile(null)
        setCoverRemoved(false)
        setCoverPreview(initialContact?.url_foto_portada || null)

        if (coverInputRef.current) {
            coverInputRef.current.value = ''
        }
    }, [initialContact, profile, user])

    useEffect(() => {
        return () => {
            if (coverPreview?.startsWith?.('blob:')) {
                URL.revokeObjectURL(coverPreview)
            }
        }
    }, [coverPreview])

    if (!user) return null

    const categoriaOptions = Object.entries(CATEGORIA_PROFESIONAL_LABELS).map(([value, label]) => ({
        value,
        label
    }))

    const tipoContactoOptions = Object.entries(TIPO_CONTACTO_PROFESIONAL_LABELS).map(([value, label]) => ({
        value,
        label
    }))

    const isRecomendado = formData.tipo_contacto === 'recomendado'

    const handleChange = (event) => {
        const { name, value } = event.target
        setError(null)
        setFormData((prev) => ({ ...prev, [name]: value }))
    }

    const clearLocalCoverPreview = () => {
        if (coverPreview?.startsWith?.('blob:')) {
            URL.revokeObjectURL(coverPreview)
        }
    }

    const handleCoverChange = (event) => {
        const [file] = Array.from(event.target.files || [])
        if (!file) return

        try {
            validateImageFile(file)
        } catch (fileError) {
            setError(fileError.message || 'No se pudo cargar la portada.')
            event.target.value = ''
            return
        }

        clearLocalCoverPreview()
        setError(null)
        setCoverRemoved(false)
        setCoverFile(file)
        setCoverPreview(URL.createObjectURL(file))
    }

    const handleRemoveCover = () => {
        clearLocalCoverPreview()
        setCoverFile(null)
        setCoverRemoved(true)
        setCoverPreview(null)

        if (coverInputRef.current) {
            coverInputRef.current.value = ''
        }
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        if (loading) return

        setLoading(true)
        setError(null)
        const previousCoverReference = initialContact?.url_foto_portada_storage_path || initialContact?.url_foto_portada || null
        let uploadedCoverPath = null

        try {
            if (coverFile) {
                uploadedCoverPath = await uploadImage(coverFile, 'profesionales-fotos', user.id)
            }

            const savedContact = await upsertProfessionalContact({
                id: initialContact?.id,
                usuario_id: user.id,
                ...formData,
                url_foto_portada: coverRemoved
                    ? uploadedCoverPath
                    : uploadedCoverPath || previousCoverReference || null
            })

            if ((coverRemoved || uploadedCoverPath) && previousCoverReference && previousCoverReference !== uploadedCoverPath) {
                try {
                    await deleteImages('profesionales-fotos', [previousCoverReference])
                } catch (cleanupError) {
                    console.warn('Could not clean up previous professional cover:', cleanupError)
                }
            }

            await onSuccess?.(savedContact)
            onClose?.()
        } catch (submitError) {
            console.error('Error saving professional contact:', submitError)
            if (uploadedCoverPath) {
                try {
                    await deleteImages('profesionales-fotos', [uploadedCoverPath])
                } catch (cleanupError) {
                    console.warn('Could not clean up professional cover after failure:', cleanupError)
                }
            }
            setError(submitError.message || 'No se pudo guardar la ficha profesional.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="modal-overlay"
            onClick={() => !loading && onClose?.()}
        >
            <motion.div
                initial={{ scale: 0.96, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="w-full max-w-3xl overflow-visible rounded-3xl border border-white/10 bg-dark-900/95 shadow-2xl shadow-dark-950/90"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="h-1 w-full bg-gradient-to-r from-success-500 via-primary-500 to-accent-500" />

                <div className="border-b border-white/10 px-6 py-5">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-dark-300">
                                Agenda profesional
                            </span>
                            <h2 className="mt-3 text-xl font-semibold text-dark-50">
                                {initialContact ? 'Editar ficha profesional' : 'Añadir ficha a la agenda'}
                            </h2>
                            <p className="mt-1 text-sm text-dark-400">
                                Publica tu propio servicio o recomienda a un profesional de confianza para que otros vecinos puedan encontrarlo.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => !loading && onClose?.()}
                            disabled={loading}
                            className="rounded-xl p-2 text-dark-400 transition-colors hover:bg-white/[0.05] hover:text-dark-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                </div>

                <div className="max-h-[calc(90vh-104px)] overflow-y-auto px-6 py-5">
                    <form onSubmit={handleSubmit} className="space-y-6">
                        {error && (
                            <Alert type="error" onClose={() => setError(null)}>
                                {error}
                            </Alert>
                        )}

                        <Alert type="info">
                            {isRecomendado
                                ? 'Publica los datos de un profesional de confianza que quieras recomendar a tus vecinos. Asegúrate de tener su consentimiento para compartir sus datos.'
                                : 'Puedes publicar tantas fichas como servicios ofrezcas: tus servicios propios y también profesionales de confianza que quieras recomendar.'}
                        </Alert>

                        <Select
                            label="Tipo de ficha *"
                            name="tipo_contacto"
                            value={formData.tipo_contacto}
                            onChange={handleChange}
                            options={tipoContactoOptions}
                            hint={isRecomendado
                                ? 'Aparecerá como recomendación tuya hacia un profesional externo.'
                                : 'Aparecerá como servicio que ofreces tú mismo.'}
                            required
                        />

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Input
                                label={isRecomendado ? 'Profesional o negocio recomendado *' : 'Profesional o negocio *'}
                                name="nombre_publico"
                                value={formData.nombre_publico}
                                onChange={handleChange}
                                placeholder="Ej: Cerrajería Los Brillantes"
                                maxLength={120}
                                required
                            />

                            <Select
                                label="Categoría *"
                                name="categoria"
                                value={formData.categoria}
                                onChange={handleChange}
                                options={categoriaOptions}
                                placeholder="Selecciona"
                                required
                            />
                        </div>

                        <Textarea
                            label="Descripción *"
                            name="descripcion"
                            value={formData.descripcion}
                            onChange={handleChange}
                            placeholder={isRecomendado
                                ? 'Cuenta por qué lo recomiendas, qué trabajos suele hacer y cualquier detalle útil.'
                                : 'Qué servicio ofreces, cobertura, horarios o especialidad.'}
                            rows={4}
                            maxLength={1500}
                            required
                        />

                        <div className="rounded-2xl border border-white/10 bg-dark-900/40 p-4">
                            <div className="flex items-start justify-between gap-4">
                                <div>
                                    <label className="input-label">Foto de portada</label>
                                    <p className="input-hint mt-0">Opcional. Se mostrará arriba de tu ficha en la agenda profesional.</p>
                                </div>
                                {coverPreview && (
                                    <button
                                        type="button"
                                        onClick={handleRemoveCover}
                                        className="rounded-full border border-white/10 px-3 py-1.5 text-xs font-medium text-dark-300 transition-colors hover:border-white/20 hover:text-dark-100"
                                    >
                                        Quitar
                                    </button>
                                )}
                            </div>

                            {coverPreview ? (
                                <div className="mt-3 overflow-hidden rounded-2xl border border-white/10 bg-dark-950/70">
                                    <img src={coverPreview} alt="Portada profesional" className="h-44 w-full object-cover" />
                                </div>
                            ) : (
                                <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-dark-700 px-4 py-10 text-center transition-colors hover:border-dark-500">
                                    <svg className="mb-2 h-7 w-7 text-dark-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                    </svg>
                                    <span className="text-sm font-medium text-dark-200">Añadir portada</span>
                                    <span className="mt-1 text-xs text-dark-500">JPG, PNG o WebP. Máximo 10 MB.</span>
                                    <input
                                        ref={coverInputRef}
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        onChange={handleCoverChange}
                                        className="hidden"
                                    />
                                </label>
                            )}
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="relative z-30">
                                <AddressAutocomplete
                                    label="Zona"
                                    value={formData.zona_texto}
                                    onChange={(value) => {
                                        setError(null)
                                        setFormData((prev) => ({ ...prev, zona_texto: value }))
                                    }}
                                    onSelect={(place) => {
                                        setFormData((prev) => ({ ...prev, zona_texto: place.address }))
                                    }}
                                    placeholder="Calle, barrio o zona..."
                                    hint="Sirve para que los vecinos ubiquen tu área habitual de trabajo."
                                    className="z-30"
                                />
                            </div>

                            <Input
                                label="Web o enlace"
                                name="enlace_externo"
                                value={formData.enlace_externo}
                                onChange={handleChange}
                                placeholder="https://tuweb.es o perfil profesional"
                            />
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Input
                                label="Teléfono"
                                name="contacto_telefono"
                                value={formData.contacto_telefono}
                                onChange={handleChange}
                                placeholder="Teléfono de contacto"
                            />

                            <Input
                                label="Email"
                                name="contacto_email"
                                type="email"
                                value={formData.contacto_email}
                                onChange={handleChange}
                                placeholder="Email de contacto"
                            />
                        </div>

                        <div className="rounded-2xl border border-white/10 bg-dark-900/40 p-4">
                            <Switch
                                label={formData.activo ? 'Ficha visible en la agenda profesional' : 'Ficha pausada temporalmente'}
                                checked={formData.activo}
                                onChange={(checked) => setFormData((prev) => ({ ...prev, activo: checked }))}
                            />
                            <p className="mt-2 text-sm text-dark-400">
                                Puedes pausar tu ficha sin borrarla si dejas de ofrecer el servicio durante una temporada.
                            </p>
                        </div>

                        <div className="flex gap-3 border-t border-white/10 pt-2">
                            <button
                                type="button"
                                onClick={() => onClose?.()}
                                disabled={loading}
                                className="btn-secondary flex-1"
                            >
                                Cancelar
                            </button>
                            <button type="submit" disabled={loading} className="btn-primary flex-1">
                                {loading ? (
                                    <>
                                        <Spinner size="sm" className="border-white/30 border-t-white" />
                                        Guardando...
                                    </>
                                ) : (
                                    initialContact ? 'Guardar ficha' : 'Publicar ficha'
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            </motion.div>
        </motion.div>
    )
}
