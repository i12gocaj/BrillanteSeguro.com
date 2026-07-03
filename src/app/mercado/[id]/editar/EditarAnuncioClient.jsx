'use client'
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion, Reorder } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { Header, BottomNav } from '@/components/layout/Header'
import { Input, Textarea, Select, PriceInput, Switch, FormSection } from '@/components/ui/FormFields'
import AddressAutocomplete from '@/components/ui/AddressAutocomplete'
import { Alert, Spinner } from '@/components/ui/Common'
import { deleteImages, getMiAnuncioById, updateAnuncio, updateFotosAnuncio, uploadImage, validateImageFile } from '@/lib/supabase'
import {
    TIPO_OPERACION_LABELS,
    CATEGORIA_MERCADO_LABELS,
    getCurrentAppPath,
    getLoginRedirectUrl,
    getMarketplacePublicationOptions,
    getMarketplacePublicationLabel,
} from '@/lib/utils'

function isBlobPreview(url) {
    return typeof url === 'string' && url.startsWith('blob:')
}

export default function EditarAnuncioClient({ id }) {
    const router = useRouter()
    const { user, profile, loading: authLoading } = useAuth()
    const fileInputRef = useRef(null)
    const fotosRef = useRef([])

    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState(null)
    const [success, setSuccess] = useState(false)
    const [notFound, setNotFound] = useState(false)
    const [isReady, setIsReady] = useState(false)

    const [formData, setFormData] = useState({
        tipo_operacion: '',
        titulo: '',
        descripcion: '',
        categoria: '',
        precio: '',
        activo: true,
        estado_publicacion: 'disponible',
        zona_texto: '',
        contacto_telefono: '',
        contacto_email: '',
        mostrar_contacto_telefono: false,
        mostrar_contacto_email: false,
    })
    const [fotos, setFotos] = useState([])
    const [originalPhotoPaths, setOriginalPhotoPaths] = useState([])

    useEffect(() => {
        fotosRef.current = fotos
    }, [fotos])

    useEffect(() => {
        return () => {
            fotosRef.current.forEach((foto) => {
                if (isBlobPreview(foto.preview)) {
                    URL.revokeObjectURL(foto.preview)
                }
            })
        }
    }, [])

    useEffect(() => {
        if (!authLoading && !user) {
            router.replace(getLoginRedirectUrl(getCurrentAppPath()))
            return
        }

        async function loadAnuncio() {
            if (!user || !id) return

            try {
                const anuncio = await getMiAnuncioById(user.id, id)

                if (!anuncio) {
                    setNotFound(true)
                    return
                }

                const normalizedPhotos = [...(anuncio.fotos || [])]
                    .sort((a, b) => (a.orden || 0) - (b.orden || 0))
                    .map((foto, index) => ({
                        id: `existing-${foto.id || index}`,
                        preview: foto.url_foto || foto.url || null,
                        path: foto.path || foto.url_foto_storage_path || foto.url_foto || foto.url || null,
                        file: null,
                        existing: true
                    }))
                    .filter((foto) => foto.preview || foto.path)

                setFormData({
                    tipo_operacion: anuncio.tipo_operacion || '',
                    titulo: anuncio.titulo || '',
                    descripcion: anuncio.descripcion || '',
                    categoria: anuncio.categoria || '',
                    precio: anuncio.precio ?? '',
                    activo: anuncio.activo !== false,
                    estado_publicacion: anuncio.estado_publicacion || 'disponible',
                    zona_texto: anuncio.zona_texto || '',
                    contacto_telefono: profile?.telefono || anuncio.contacto_telefono || '',
                    contacto_email: user?.email || anuncio.contacto_email || '',
                    mostrar_contacto_telefono: anuncio.mostrar_contacto_telefono ?? Boolean(anuncio.contacto_telefono),
                    mostrar_contacto_email: anuncio.mostrar_contacto_email ?? (!anuncio.contacto_telefono && Boolean(anuncio.contacto_email)),
                })
                setFotos(normalizedPhotos)
                setOriginalPhotoPaths(normalizedPhotos.map((foto) => foto.path).filter(Boolean))
                setIsReady(true)
            } catch (err) {
                console.error('Error loading anuncio:', err)
                setError('Error al cargar el anuncio')
            } finally {
                setLoading(false)
            }
        }

        if (!authLoading) loadAnuncio()
    }, [user, profile, authLoading, router, id])

    useEffect(() => {
        if (!isReady || !profile?.direccion_aproximada) return

        setFormData((prev) => (
            prev.zona_texto?.trim()
                ? prev
                : {
                    ...prev,
                    zona_texto: profile.direccion_aproximada
                }
        ))
    }, [isReady, profile?.direccion_aproximada])

    useEffect(() => {
        if (!formData.tipo_operacion) return

        const currentOptions = getMarketplacePublicationOptions(formData.tipo_operacion)
        const isCurrentStatusAllowed = currentOptions.some((option) => option.value === formData.estado_publicacion)

        if (!isCurrentStatusAllowed) {
            setFormData((prev) => ({ ...prev, estado_publicacion: 'disponible' }))
            return
        }

        if (formData.estado_publicacion === 'vendido' || formData.estado_publicacion === 'devuelto') {
            setFormData((prev) => (
                prev.activo
                    ? { ...prev, activo: false }
                    : prev
            ))
        }
    }, [formData.tipo_operacion, formData.estado_publicacion])

    const handleChange = (e) => {
        const { name, value } = e.target
        setFormData(prev => ({ ...prev, [name]: value }))
    }

    const handleFotoAdd = (e) => {
        const files = Array.from(e.target.files || [])

        if (fotos.length + files.length > 4) {
            setError('Máximo 4 fotos por anuncio')
            if (fileInputRef.current) {
                fileInputRef.current.value = ''
            }
            return
        }

        const newFotos = files
            .slice(0, 4 - fotos.length)
            .map((file) => {
                try {
                    validateImageFile(file)
                } catch (validationError) {
                    setError(validationError.message)
                    return null
                }

                return {
                    id: `new-${Date.now()}-${Math.random()}`,
                    preview: URL.createObjectURL(file),
                    path: null,
                    file,
                    existing: false
                }
            })
            .filter(Boolean)

        if (newFotos.length > 0) {
            setError(null)
            setFotos((prev) => [...prev, ...newFotos])
        }

        if (fileInputRef.current) {
            fileInputRef.current.value = ''
        }
    }

    const removeFoto = (photoId) => {
        setFotos((prev) => {
            const photo = prev.find((item) => item.id === photoId)
            if (photo && isBlobPreview(photo.preview)) {
                URL.revokeObjectURL(photo.preview)
            }
            return prev.filter((item) => item.id !== photoId)
        })
        setError(null)
    }

    const handleSubmit = async (e) => {
        e.preventDefault()

        if (!formData.tipo_operacion || !formData.titulo || !formData.categoria) {
            setError('Completa los campos obligatorios')
            return
        }

        const requiresPrice = formData.tipo_operacion !== 'prestamo'
        const parsedPrice = formData.precio === '' ? null : parseFloat(formData.precio)
        const visiblePhone = formData.mostrar_contacto_telefono && formData.contacto_telefono?.trim()
        const visibleEmail = formData.mostrar_contacto_email && formData.contacto_email?.trim()

        if (requiresPrice && (parsedPrice === null || Number.isNaN(parsedPrice))) {
            setError('Indica un precio para venta o alquiler')
            return
        }

        if (requiresPrice && parsedPrice < 0) {
            setError('El precio no puede ser negativo')
            return
        }

        if (!requiresPrice && parsedPrice !== null && parsedPrice < 0) {
            setError('El precio no puede ser negativo')
            return
        }

        if (formData.mostrar_contacto_telefono && !formData.contacto_telefono?.trim()) {
            setError('Añade un teléfono o desactiva su visibilidad en el anuncio')
            return
        }

        if (formData.mostrar_contacto_email && !formData.contacto_email?.trim()) {
            setError('Añade un email o desactiva su visibilidad en el anuncio')
            return
        }

        if (!visiblePhone && !visibleEmail) {
            setError('Selecciona al menos un canal de contacto visible para el anuncio')
            return
        }

        setSaving(true)
        setError(null)
        let uploadedPhotoPaths = []

        try {
            await updateAnuncio(id, {
                ...formData,
                precio: formData.precio === '' ? null : parseFloat(formData.precio)
            })

            const removedPhotoPaths = originalPhotoPaths.filter((path) => !fotos.some((foto) => foto.path === path))
            const nextPhotoReferences = []

            for (const foto of fotos) {
                if (foto.file) {
                    const uploadedPath = await uploadImage(foto.file, 'mercado-fotos', user.id)
                    uploadedPhotoPaths.push(uploadedPath)
                    nextPhotoReferences.push({ path: uploadedPath })
                    continue
                }

                if (foto.path) {
                    nextPhotoReferences.push({ path: foto.path })
                }
            }

            await updateFotosAnuncio(id, nextPhotoReferences)

            if (removedPhotoPaths.length > 0) {
                try {
                    await deleteImages('mercado-fotos', removedPhotoPaths)
                } catch (cleanupError) {
                    console.warn('Could not remove deleted marketplace photos after save:', cleanupError)
                }
            }

            uploadedPhotoPaths = []
            setSuccess(true)
            setTimeout(() => {
                router.push('/mercado?tab=mis')
            }, 2000)
        } catch (err) {
            console.error('Error updating anuncio:', err)
            if (uploadedPhotoPaths.length > 0) {
                try {
                    await deleteImages('mercado-fotos', uploadedPhotoPaths)
                } catch (cleanupError) {
                    console.warn('Could not clean up uploaded marketplace photos after failure:', cleanupError)
                }
            }
            if (err?.code === '23514' || err?.message?.includes('anuncios_mercado_precio_requerido_chk')) {
                setError('Indica un precio válido para venta o alquiler')
                return
            }
            setError(err.message || 'Error al actualizar el anuncio')
        } finally {
            setSaving(false)
        }
    }

    const operacionOptions = Object.entries(TIPO_OPERACION_LABELS).map(([value, label]) => ({
        value,
        label
    }))
    const publicationOptions = formData.tipo_operacion
        ? getMarketplacePublicationOptions(formData.tipo_operacion)
        : [{ value: 'disponible', label: getMarketplacePublicationLabel('disponible') }]

    const categoriaOptions = Object.entries(CATEGORIA_MERCADO_LABELS).map(([value, label]) => ({
        value,
        label
    }))

    const requiresPrice = formData.tipo_operacion && formData.tipo_operacion !== 'prestamo'
    const visibleContacts = [
        formData.mostrar_contacto_telefono && formData.contacto_telefono
            ? { key: 'telefono', label: 'Teléfono', value: formData.contacto_telefono }
            : null,
        formData.mostrar_contacto_email && formData.contacto_email
            ? { key: 'email', label: 'Email', value: formData.contacto_email }
            : null
    ].filter(Boolean)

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
                            Anuncio no disponible
                        </h2>
                        <p className="text-dark-400 mb-4">
                            El anuncio no existe, ya no está disponible o no tienes permisos para editarlo.
                        </p>
                        <Link href="/mercado?tab=mis" className="btn-primary">
                            Volver a mis anuncios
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
                            No se pudo cargar el anuncio
                        </h2>
                        {error && (
                            <p className="text-dark-400 mb-4">{error}</p>
                        )}
                        <Link href="/mercado?tab=mis" className="btn-primary">
                            Volver a mis anuncios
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
                    <Link href="/mercado?tab=mis" className="text-sm text-dark-400 hover:text-dark-200 mb-2 inline-flex items-center gap-1">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                        Volver al mercado
                    </Link>
                    <h1 className="text-2xl font-bold text-dark-100">Editar Anuncio</h1>
                </div>

                {success ? (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="card text-center py-12"
                    >
                        <div className="text-6xl mb-4">✅</div>
                        <h2 className="text-xl font-semibold text-success-400 mb-2">
                            Cambios guardados
                        </h2>
                        <p className="text-dark-400">
                            El anuncio se ha actualizado correctamente.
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

                        <FormSection
                            title="Detalles del anuncio"
                            description="Mismo esquema que el resto de formularios: datos principales, categoría y descripción clara."
                            className="rounded-2xl border border-white/10 bg-dark-950/40 p-4"
                        >
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <Select
                                    label="Tipo de operación *"
                                    name="tipo_operacion"
                                    value={formData.tipo_operacion}
                                    onChange={handleChange}
                                    options={operacionOptions}
                                    placeholder="Selecciona"
                                />
                                <Select
                                    label="Categoría *"
                                    name="categoria"
                                    value={formData.categoria}
                                    onChange={handleChange}
                                    options={categoriaOptions}
                                    placeholder="Selecciona"
                                />
                            </div>

                            <Input
                                label="Título *"
                                name="titulo"
                                value={formData.titulo}
                                onChange={handleChange}
                                placeholder="Título del anuncio"
                                maxLength={150}
                            />

                            <Textarea
                                label="Descripción"
                                name="descripcion"
                                value={formData.descripcion}
                                onChange={handleChange}
                                placeholder="Describe lo que ofreces..."
                                rows={4}
                            />

                            <Select
                                label="Estado del anuncio"
                                name="estado_publicacion"
                                value={formData.estado_publicacion}
                                onChange={handleChange}
                                options={publicationOptions}
                            />

                            <div className="rounded-2xl border border-white/10 bg-dark-900/40 px-4 py-3">
                                <Switch
                                    label={formData.activo ? 'Anuncio activo y visible en el mercado' : 'Anuncio oculto temporalmente'}
                                    checked={formData.activo}
                                    disabled={formData.estado_publicacion === 'vendido' || formData.estado_publicacion === 'devuelto'}
                                    onChange={(checked) => setFormData(prev => ({ ...prev, activo: checked }))}
                                />
                                <p className="mt-2 text-sm text-dark-400">
                                    {formData.estado_publicacion === 'vendido' || formData.estado_publicacion === 'devuelto'
                                        ? 'Los anuncios cerrados quedan ocultos. Cámbialo a disponible o reservado si quieres volver a mostrarlo.'
                                        : 'Usa este control para pausar un anuncio sin eliminarlo.'}
                                </p>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Precio y localización"
                            description="Mantén el mismo patrón del resto del portal con una referencia de zona clara."
                            className="rounded-2xl border border-white/10 bg-dark-950/40 p-4"
                        >
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <PriceInput
                                    label={requiresPrice ? 'Precio *' : 'Precio (opcional)'}
                                    name="precio"
                                    required={requiresPrice}
                                    min="0"
                                    value={formData.precio}
                                    onChange={handleChange}
                                    onInvalid={(event) => event.target.setCustomValidity('Indica un precio válido para venta o alquiler')}
                                    onInput={(event) => event.target.setCustomValidity('')}
                                    placeholder={requiresPrice ? '0.00' : 'Gratis'}
                                    hint={formData.tipo_operacion === 'alquiler' ? 'Precio por día/semana/mes' : null}
                                />
                                <div className="relative z-30">
                                    <AddressAutocomplete
                                        label="Zona"
                                        value={formData.zona_texto}
                                        onChange={val => setFormData(p => ({ ...p, zona_texto: val }))}
                                        onSelect={place => setFormData(p => ({
                                            ...p,
                                            zona_texto: place.address
                                        }))}
                                        placeholder="Ej: Los Brillantes"
                                        hint={
                                            profile?.direccion_aproximada
                                                ? 'Partimos de la dirección de tu perfil; puedes cambiarla por otra calle cercana.'
                                                : 'Añade una calle o referencia cercana para el anuncio.'
                                        }
                                        className="z-30"
                                    />
                                </div>
                            </div>
                        </FormSection>

                        <FormSection
                            title="Fotos del anuncio"
                            description="Puedes quitar, añadir y reordenar fotos. La primera será la principal."
                            className="rounded-2xl border border-white/10 bg-dark-950/40 p-4"
                        >
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <Reorder.Group axis="x" values={fotos} onReorder={setFotos} className="contents">
                                    {fotos.map((foto, index) => (
                                        <Reorder.Item key={foto.id} value={foto} className="relative">
                                            <motion.div
                                                layout
                                                className="relative aspect-square cursor-grab overflow-hidden rounded-2xl border border-white/10 bg-dark-900/50 active:cursor-grabbing"
                                            >
                                                {foto.preview ? (
                                                    <img src={foto.preview} alt={`Foto ${index + 1} del anuncio`} className="h-full w-full object-cover" />
                                                ) : (
                                                    <div className="flex h-full items-center justify-center text-xs text-dark-500">
                                                        Sin vista previa
                                                    </div>
                                                )}
                                                <div className="absolute left-2 top-2 rounded-full bg-dark-950/80 px-2 py-1 text-[11px] font-semibold text-dark-100">
                                                    {index === 0 ? 'Principal' : `#${index + 1}`}
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => removeFoto(foto.id)}
                                                    disabled={saving}
                                                    className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-dark-950/80 text-white transition-colors hover:bg-danger-500 disabled:cursor-not-allowed disabled:opacity-50"
                                                    aria-label="Eliminar foto"
                                                >
                                                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                                    </svg>
                                                </button>
                                            </motion.div>
                                        </Reorder.Item>
                                    ))}
                                </Reorder.Group>

                                {fotos.length < 4 && (
                                    <label className={`flex aspect-square cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-dark-700 bg-dark-900/30 text-dark-400 transition-colors hover:border-dark-500 hover:text-dark-200 ${saving ? 'pointer-events-none opacity-60' : ''}`}>
                                        <svg className="mb-2 h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                        </svg>
                                        <span className="text-xs font-medium">Añadir foto</span>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp"
                                            multiple
                                            disabled={saving}
                                            onChange={handleFotoAdd}
                                            className="hidden"
                                        />
                                    </label>
                                )}
                            </div>

                            <p className="mt-3 text-sm text-dark-400">
                                Hasta 4 fotos. Las nuevas se optimizan antes de subirlas y las que quites se borrarán del anuncio.
                            </p>
                        </FormSection>

                        <FormSection
                            title="Contacto visible"
                            description="Decide qué dato de tu perfil verán los vecinos en este anuncio."
                            className="rounded-2xl border border-white/10 bg-dark-950/40 p-4"
                        >
                            <div className="space-y-4 rounded-2xl border border-white/10 bg-dark-900/40 p-4">
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div className="rounded-xl border border-white/10 bg-dark-950/55 px-4 py-3">
                                        <p className="text-xs uppercase tracking-wide text-dark-500">Teléfono actual</p>
                                        <p className="mt-2 text-sm text-dark-200">{formData.contacto_telefono || 'Añádelo en tu perfil'}</p>
                                    </div>
                                    <div className="rounded-xl border border-white/10 bg-dark-950/55 px-4 py-3">
                                        <p className="text-xs uppercase tracking-wide text-dark-500">Email principal</p>
                                        <p className="mt-2 break-all text-sm text-dark-200">{formData.contacto_email || 'No disponible'}</p>
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <Switch
                                        label={formData.contacto_telefono ? `Mostrar teléfono (${formData.contacto_telefono})` : 'Mostrar teléfono'}
                                        checked={formData.mostrar_contacto_telefono}
                                        disabled={!formData.contacto_telefono}
                                        onChange={(checked) => {
                                            setFormData(prev => ({ ...prev, mostrar_contacto_telefono: checked }))
                                            setError(null)
                                        }}
                                    />
                                    <Switch
                                        label={formData.contacto_email ? `Mostrar email (${formData.contacto_email})` : 'Mostrar email'}
                                        checked={formData.mostrar_contacto_email}
                                        disabled={!formData.contacto_email}
                                        onChange={(checked) => {
                                            setFormData(prev => ({ ...prev, mostrar_contacto_email: checked }))
                                            setError(null)
                                        }}
                                    />
                                </div>

                                {!formData.contacto_telefono && (
                                    <p className="text-xs text-dark-500">
                                        Si quieres mostrar teléfono, añádelo antes en <Link href="/perfil" className="text-primary-400 hover:text-primary-300">tu perfil</Link>.
                                    </p>
                                )}

                                <div className="rounded-xl border border-white/10 bg-dark-950/55 px-4 py-3">
                                    <p className="text-xs uppercase tracking-wide text-dark-500 mb-2">Vista pública del contacto</p>
                                    {visibleContacts.length > 0 ? (
                                        <div className="space-y-1 text-sm text-dark-300">
                                            {visibleContacts.map((contact) => (
                                                <p key={contact.key}>
                                                    {contact.label}: <span className="text-white">{contact.value}</span>
                                                </p>
                                            ))}
                                            <p className="pt-2 text-xs text-dark-500">
                                                El listado mostrará directamente estos datos en la tarjeta del anuncio.
                                            </p>
                                        </div>
                                    ) : (
                                        <p className="text-sm text-dark-500">Este anuncio se quedaría sin contacto visible.</p>
                                    )}
                                </div>
                            </div>
                        </FormSection>

                        <div className="flex gap-3 pt-4">
                            <Link href="/mercado?tab=mis" className="btn-secondary flex-1">
                                Cancelar
                            </Link>
                            <button
                                type="submit"
                                disabled={saving}
                                className="btn-primary flex-1"
                            >
                                {saving ? <Spinner size="sm" /> : 'Guardar cambios'}
                            </button>
                        </div>
                    </motion.form>
                )}
            </main>

            <BottomNav />
        </div>
    )
}
