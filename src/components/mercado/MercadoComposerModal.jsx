'use client'
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from 'react'
import { motion, Reorder } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Input, Textarea, Select, PriceInput, Switch } from '@/components/ui/FormFields'
import { Alert, Spinner } from '@/components/ui/Common'
import AddressAutocomplete from '@/components/ui/AddressAutocomplete'
import { createAnuncio, deleteImages, uploadImage, validateImageFile } from '@/lib/supabase'
import { CATEGORIA_MERCADO_LABELS, TIPO_OPERACION_LABELS } from '@/lib/utils'

const TUTORIAL_MARKETPLACE_FORM = {
    tipo_operacion: 'prestamo',
    titulo: 'Escalera telescópica de aluminio',
    descripcion: 'Ejemplo de anuncio: ideal para tareas puntuales en casa y recogida coordinada entre vecinos.',
    categoria: 'hogar',
    precio: '',
    zona_texto: 'Avenida del Brillante',
    contacto_telefono: '',
    contacto_email: '',
    mostrar_contacto_telefono: true,
    mostrar_contacto_email: false,
}

export default function MercadoComposerModal({ limitStatus, onClose, onSuccess, tutorialMode = false }) {
    const { user, profile } = useAuth()
    const fileInputRef = useRef(null)
    const fotosRef = useRef([])

    const [loading, setLoading] = useState(false)
    const [uploadingPhotos, setUploadingPhotos] = useState(false)
    const [error, setError] = useState(null)
    const [formData, setFormData] = useState({
        ...(tutorialMode ? TUTORIAL_MARKETPLACE_FORM : {
            tipo_operacion: '',
            titulo: '',
            descripcion: '',
            categoria: '',
            precio: '',
            zona_texto: '',
            contacto_telefono: '',
            contacto_email: '',
            mostrar_contacto_telefono: false,
            mostrar_contacto_email: false,
        })
    })
    const [fotos, setFotos] = useState([])
    const [errors, setErrors] = useState({})

    useEffect(() => {
        if (profile) {
            setFormData(prev => ({
                ...prev,
                ...(tutorialMode && !prev.titulo ? TUTORIAL_MARKETPLACE_FORM : {}),
                contacto_telefono: prev.contacto_telefono || profile.telefono || '',
                contacto_email: user?.email || prev.contacto_email || '',
                zona_texto: prev.zona_texto || profile.direccion_aproximada || '',
                mostrar_contacto_telefono: prev.mostrar_contacto_telefono || (!prev.mostrar_contacto_email && Boolean(prev.contacto_telefono || profile.telefono)),
                mostrar_contacto_email: prev.mostrar_contacto_email || (!Boolean(prev.contacto_telefono || profile.telefono) && Boolean(prev.contacto_email || user?.email)),
            }))
        }
    }, [profile, tutorialMode, user])

    useEffect(() => {
        fotosRef.current = fotos
    }, [fotos])

    useEffect(() => {
        return () => {
            fotosRef.current.forEach((foto) => {
                if (foto.preview) {
                    URL.revokeObjectURL(foto.preview)
                }
            })
        }
    }, [])

    const clearFieldError = (field) => {
        if (errors[field]) {
            setErrors(prev => ({ ...prev, [field]: null }))
        }
    }

    const handleChange = (e) => {
        if (tutorialMode) return
        const { name, value } = e.target
        setError(null)
        clearFieldError(name)
        setFormData(prev => ({
            ...prev,
            [name]: value
        }))
    }

    const handleFotoAdd = (e) => {
        if (tutorialMode) return
        const files = Array.from(e.target.files || [])

        if (fotos.length + files.length > 4) {
            setError('Maximo 4 fotos por anuncio')
            return
        }

        const newFotos = files
            .slice(0, 4 - fotos.length)
            .map((file) => {
                try {
                    validateImageFile(file)
                } catch (err) {
                    setError(err.message)
                    return null
                }

                return {
                    file,
                    preview: URL.createObjectURL(file),
                    url: null,
                    id: `${Date.now()}-${Math.random()}`
                }
            })
            .filter(Boolean)

        setError(null)
        setFotos(prev => [...prev, ...newFotos])

        if (fileInputRef.current) {
            fileInputRef.current.value = ''
        }
    }

    const removeFoto = (id) => {
        if (tutorialMode) return
        setFotos(prev => {
            const foto = prev.find((item) => item.id === id)
            if (foto?.preview) {
                URL.revokeObjectURL(foto.preview)
            }
            return prev.filter((item) => item.id !== id)
        })
    }

    const validate = (nextFormData = formData) => {
        const nextErrors = {}
        const normalizedPrice = String(nextFormData.precio ?? '').trim()
        const requiresPrice = nextFormData.tipo_operacion && nextFormData.tipo_operacion !== 'prestamo'
        const parsedPrice = normalizedPrice === '' ? null : parseFloat(normalizedPrice)
        const visiblePhone = nextFormData.mostrar_contacto_telefono && nextFormData.contacto_telefono?.trim()
        const visibleEmail = nextFormData.mostrar_contacto_email && nextFormData.contacto_email?.trim()

        if (!nextFormData.tipo_operacion) {
            nextErrors.tipo_operacion = 'Selecciona el tipo de operacion'
        }

        if (!nextFormData.titulo?.trim()) {
            nextErrors.titulo = 'El titulo es obligatorio'
        } else if (nextFormData.titulo.length > 150) {
            nextErrors.titulo = 'Maximo 150 caracteres'
        }

        if (!nextFormData.categoria) {
            nextErrors.categoria = 'Selecciona una categoria'
        }

        if (requiresPrice && (normalizedPrice === '' || Number.isNaN(parsedPrice))) {
            nextErrors.precio = 'Indica un precio para venta o alquiler'
        } else if (requiresPrice && parsedPrice < 0) {
            nextErrors.precio = 'El precio no puede ser negativo'
        } else if (!requiresPrice && parsedPrice !== null && parsedPrice < 0) {
            nextErrors.precio = 'El precio no puede ser negativo'
        }

        if (nextFormData.mostrar_contacto_telefono && !nextFormData.contacto_telefono?.trim()) {
            nextErrors.contacto_telefono = 'Anade un telefono en tu perfil o desactiva su visibilidad'
        }

        if (nextFormData.mostrar_contacto_email && !nextFormData.contacto_email?.trim()) {
            nextErrors.contacto_email = 'Anade un email de contacto o desactiva su visibilidad'
        }

        if (!visiblePhone && !visibleEmail) {
            nextErrors.contacto_publico = 'Selecciona al menos un canal de contacto visible para este anuncio'
        }

        setErrors(nextErrors)
        return Object.keys(nextErrors).length === 0
    }

    const handleSubmit = async (e) => {
        e.preventDefault()

        if (!user || loading || uploadingPhotos || tutorialMode) return

        const currentFormData = {
            ...formData,
            tipo_operacion: e.currentTarget.elements.tipo_operacion?.value ?? formData.tipo_operacion,
            categoria: e.currentTarget.elements.categoria?.value ?? formData.categoria,
            titulo: e.currentTarget.elements.titulo?.value ?? formData.titulo,
            descripcion: e.currentTarget.elements.descripcion?.value ?? formData.descripcion,
            precio: e.currentTarget.elements.precio?.value ?? formData.precio,
        }

        if (!limitStatus?.canCreate) {
            setError(`Has alcanzado el limite de ${limitStatus?.maxActiveItems ?? 3} anuncios activos. Oculta o elimina alguno antes de publicar mas.`)
            return
        }

        setFormData(prev => ({ ...prev, ...currentFormData }))
        if (!validate(currentFormData)) return

        setLoading(true)
        setError(null)
        let uploadedPhotoPaths = []

        try {
            let uploadedFotos = []

            if (fotos.length > 0) {
                setUploadingPhotos(true)
                for (const foto of fotos) {
                    const url = await uploadImage(foto.file, 'mercado-fotos', user.id)
                    uploadedPhotoPaths.push(url)
                }

                uploadedFotos = uploadedPhotoPaths.map((url) => ({ url }))
            }

            const createdAnuncio = await createAnuncio({
                usuario_id: user.id,
                tipo_operacion: currentFormData.tipo_operacion,
                titulo: currentFormData.titulo.trim(),
                descripcion: currentFormData.descripcion.trim(),
                categoria: currentFormData.categoria,
                precio: currentFormData.precio === '' ? null : parseFloat(currentFormData.precio),
                zona_texto: formData.zona_texto.trim(),
                contacto_telefono: formData.contacto_telefono,
                contacto_email: formData.contacto_email,
                mostrar_contacto_telefono: formData.mostrar_contacto_telefono,
                mostrar_contacto_email: formData.mostrar_contacto_email,
            }, uploadedFotos)
            uploadedPhotoPaths = []

            if (onSuccess) {
                await onSuccess(createdAnuncio)
            } else if (onClose) {
                onClose()
            }
        } catch (err) {
            console.error('Error creating anuncio:', err)
            if (uploadedPhotoPaths.length > 0) {
                try {
                    await deleteImages('mercado-fotos', uploadedPhotoPaths)
                } catch (cleanupError) {
                    console.warn('Could not clean up marketplace photos after failure:', cleanupError)
                }
            }
            if (err?.code === '23514' || err?.message?.includes('anuncios_mercado_precio_requerido_chk')) {
                setErrors(prev => ({ ...prev, precio: 'Indica un precio valido para venta o alquiler' }))
                setError('Indica un precio valido para venta o alquiler.')
                return
            }
            setError(err.message || 'Error al publicar el anuncio. Intentalo de nuevo.')
        } finally {
            setLoading(false)
            setUploadingPhotos(false)
        }
    }

    if (!user) return null

    const closeDisabled = loading || uploadingPhotos
    const tipoOptions = Object.entries(TIPO_OPERACION_LABELS).map(([value, label]) => ({ value, label }))
    const categoriaOptions = Object.entries(CATEGORIA_MERCADO_LABELS).map(([value, label]) => ({ value, label }))
    const requiresPrice = formData.tipo_operacion && formData.tipo_operacion !== 'prestamo'
    const visibleContacts = [
        formData.mostrar_contacto_telefono && formData.contacto_telefono
            ? { key: 'telefono', label: 'Teléfono', value: formData.contacto_telefono, mono: true }
            : null,
        formData.mostrar_contacto_email && formData.contacto_email
            ? { key: 'email', label: 'Email', value: formData.contacto_email, mono: false }
            : null
    ].filter(Boolean)

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="modal-overlay"
            onClick={() => {
                if (!closeDisabled) {
                    onClose?.()
                }
            }}
        >
            <motion.div
                initial={{ scale: 0.96, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="w-full max-w-4xl overflow-visible rounded-3xl border border-white/10 bg-dark-900/95 shadow-2xl shadow-dark-950/90"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="h-1 w-full bg-gradient-to-r from-primary-500 via-accent-500 to-success-500" />

                <div className="border-b border-white/10 px-6 py-5">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-dark-300">
                                Mercado
                            </span>
                            <h2 className="mt-3 text-xl font-semibold text-dark-50">Nuevo Anuncio</h2>
                            <p className="mt-1 text-sm text-dark-400">Publica lo que quieras vender, alquilar o prestar sin salir del tablon.</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => onClose?.()}
                            disabled={closeDisabled}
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
                            Te quedan {limitStatus?.slotsLeft ?? 0} hueco{limitStatus?.slotsLeft === 1 ? '' : 's'} antes de alcanzar el maximo de {limitStatus?.maxActiveItems ?? 3} anuncios activos. Los anuncios se publican al instante.
                        </Alert>

                        {!limitStatus?.canCreate && (
                            <Alert type="warning">
                                Ya tienes {limitStatus?.activeCount ?? 0} anuncios activos. Oculta o elimina alguno desde tu listado antes de publicar otro.
                            </Alert>
                        )}

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Select
                                label="Tipo de operacion *"
                                name="tipo_operacion"
                                value={formData.tipo_operacion}
                                onChange={handleChange}
                                disabled={tutorialMode}
                                options={tipoOptions}
                                placeholder="Selecciona"
                                error={errors.tipo_operacion}
                            />

                            <Select
                                label="Categoria *"
                                name="categoria"
                                value={formData.categoria}
                                onChange={handleChange}
                                disabled={tutorialMode}
                                options={categoriaOptions}
                                placeholder="Selecciona"
                                error={errors.categoria}
                            />
                        </div>

                        <Input
                            label="Titulo *"
                            name="titulo"
                            value={formData.titulo}
                            onChange={handleChange}
                            disabled={tutorialMode}
                            placeholder="Ej: Mesa de comedor de madera maciza"
                            error={errors.titulo}
                            maxLength={150}
                        />

                        <Textarea
                            label="Descripcion"
                            name="descripcion"
                            value={formData.descripcion}
                            onChange={handleChange}
                            disabled={tutorialMode}
                            placeholder="Describe el producto: estado, medidas, caracteristicas..."
                            maxLength={2000}
                            rows={4}
                        />

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <PriceInput
                                label={requiresPrice ? 'Precio *' : 'Precio (opcional)'}
                                name="precio"
                                required={requiresPrice}
                                min="0"
                                value={formData.precio}
                                onChange={handleChange}
                                disabled={tutorialMode}
                                onInvalid={(event) => event.target.setCustomValidity('Indica un precio valido para venta o alquiler')}
                                onInput={(event) => event.target.setCustomValidity('')}
                                placeholder={requiresPrice ? '0.00' : 'Gratis'}
                                error={errors.precio}
                                hint={formData.tipo_operacion === 'alquiler' ? 'Precio por dia/semana/mes' : null}
                            />

                            <div className="relative z-30">
                                <AddressAutocomplete
                                    label="Zona"
                                    value={formData.zona_texto}
                                    onChange={(value) => {
                                        if (tutorialMode) return
                                        setError(null)
                                        clearFieldError('zona_texto')
                                        setFormData(prev => ({ ...prev, zona_texto: value }))
                                    }}
                                    onSelect={(place) => {
                                        if (tutorialMode) return
                                        setFormData(prev => ({ ...prev, zona_texto: place.address }))
                                    }}
                                    disabled={tutorialMode}
                                    placeholder="Calle, barrio o zona..."
                                    hint={
                                        profile?.direccion_aproximada
                                            ? 'Partimos de la direccion de tu perfil; puedes cambiarla por otra calle cercana.'
                                            : 'Anade una calle o referencia cercana para el anuncio.'
                                    }
                                    className="z-30"
                                />
                            </div>
                        </div>

                        <div className="rounded-2xl border border-white/10 bg-dark-900/40 p-4">
                            <label className="input-label">Fotos (hasta 4)</label>

                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <Reorder.Group axis="x" values={fotos} onReorder={setFotos} className="contents">
                                    {fotos.map((foto) => (
                                        <Reorder.Item key={foto.id} value={foto} className="relative">
                                            <motion.div
                                                layout
                                                className="relative aspect-square cursor-grab overflow-hidden rounded-xl bg-dark-800 active:cursor-grabbing"
                                            >
                                                <img src={foto.preview} alt="Preview" className="h-full w-full object-cover" />
                                                <button
                                                    type="button"
                                                    onClick={() => removeFoto(foto.id)}
                                                    disabled={tutorialMode}
                                                    className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-dark-900/80 transition-colors hover:bg-danger-500"
                                                >
                                                    <svg className="h-3 w-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                                    </svg>
                                                </button>
                                            </motion.div>
                                        </Reorder.Item>
                                    ))}
                                </Reorder.Group>

                                {fotos.length < 4 && (
                                    <label className={`flex aspect-square flex-col items-center justify-center rounded-xl border-2 border-dashed border-dark-700 transition-colors ${tutorialMode ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:border-dark-600'}`}>
                                        <svg className="mb-1 h-6 w-6 text-dark-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                        </svg>
                                        <span className="text-xs text-dark-500">Anadir</span>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp"
                                            multiple
                                            disabled={tutorialMode}
                                            onChange={handleFotoAdd}
                                            className="hidden"
                                        />
                                    </label>
                                )}
                            </div>

                            <p className="input-hint mt-2">Arrastra para reordenar. La primera foto sera la principal.</p>
                        </div>

                        <div className="space-y-3 rounded-2xl border border-white/10 bg-dark-900/40 p-4">
                            <label className="input-label">Contacto visible</label>

                            <Switch
                                label={formData.contacto_telefono ? `Mostrar telefono (${formData.contacto_telefono})` : 'Mostrar telefono'}
                                checked={formData.mostrar_contacto_telefono}
                                disabled={tutorialMode || !formData.contacto_telefono}
                                onChange={(checked) => {
                                    if (tutorialMode) return
                                    setError(null)
                                    setFormData(prev => ({ ...prev, mostrar_contacto_telefono: checked }))
                                    setErrors(prev => ({ ...prev, contacto_publico: null, contacto_telefono: null }))
                                }}
                            />
                            {!formData.contacto_telefono && (
                                <p className="text-xs text-dark-500">Anade un telefono en tu perfil si quieres usarlo como contacto publico.</p>
                            )}

                            <Switch
                                label={formData.contacto_email ? `Mostrar email (${formData.contacto_email})` : 'Mostrar email'}
                                checked={formData.mostrar_contacto_email}
                                disabled={tutorialMode || !formData.contacto_email}
                                onChange={(checked) => {
                                    if (tutorialMode) return
                                    setError(null)
                                    setFormData(prev => ({ ...prev, mostrar_contacto_email: checked }))
                                    setErrors(prev => ({ ...prev, contacto_publico: null, contacto_email: null }))
                                }}
                            />
                            {!formData.contacto_email && (
                                <p className="text-xs text-dark-500">Tu email principal se usa como contacto alternativo cuando no muestras el telefono.</p>
                            )}

                            <div className="rounded-xl border border-white/10 bg-dark-950/55 px-4 py-3">
                                <p className="mb-2 text-xs uppercase tracking-wide text-dark-500">Vista previa pública</p>
                                {visibleContacts.length > 0 ? (
                                    <div className="space-y-1 text-sm">
                                        {visibleContacts.map((contact) => (
                                            <p key={contact.key} className="text-dark-400">
                                                {contact.label}: <span className={contact.mono ? 'font-mono text-white' : 'text-white'}>{contact.value}</span>
                                            </p>
                                        ))}
                                        <p className="pt-2 text-xs text-dark-500">
                                            El vecino verá directamente estos datos en la tarjeta del anuncio.
                                        </p>
                                    </div>
                                ) : (
                                    <p className="text-sm text-dark-500">Este anuncio no tiene todavia ningun canal de contacto visible.</p>
                                )}
                            </div>

                            {errors.contacto_publico && <p className="input-error-message">{errors.contacto_publico}</p>}
                            {errors.contacto_telefono && <p className="input-error-message">{errors.contacto_telefono}</p>}
                            {errors.contacto_email && <p className="input-error-message">{errors.contacto_email}</p>}
                        </div>

                        <div className="flex gap-3 border-t border-white/10 pt-2">
                            <button
                                type="button"
                                onClick={() => onClose?.()}
                                disabled={closeDisabled}
                                className="btn-secondary flex-1"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={tutorialMode || loading || uploadingPhotos || !limitStatus?.canCreate}
                                className="btn-primary flex-1"
                            >
                                {uploadingPhotos ? (
                                    <>
                                        <Spinner size="sm" className="border-white/30 border-t-white" />
                                        Subiendo fotos...
                                    </>
                                ) : loading ? (
                                    <Spinner size="sm" className="border-white/30 border-t-white" />
                                ) : (
                                    'Publicar anuncio'
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            </motion.div>
        </motion.div>
    )
}
