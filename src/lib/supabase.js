import { createClient } from '@supabase/supabase-js'
import {
    buildAbsoluteAppUrl,
    MAX_ACTIVE_MARKETPLACE_ITEMS,
    MAX_PROFESSIONAL_CONTACTS_PER_USER,
    getNextDayDateString,
    sanitizePublicZoneText
} from './utils'
import {
    buildAppStorageObjectUrl,
    validateGeneralImageUpload,
    getStorageObjectPath
} from './storage'

// Cliente Supabase singleton
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
if (!supabaseUrl || !supabaseAnonKey) {
    console.warn('Supabase credentials not configured. Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY')
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '')

export const DEFAULT_NOTIFICATION_PREFERENCES = Object.freeze({
    notify_incidentes: false,
    notify_mercado: false,
    categorias_mercado: []
})

function getSupabaseProjectRef() {
    try {
        return new URL(supabaseUrl || '').hostname.split('.')[0] || ''
    } catch {
        return ''
    }
}

function toFiniteCoordinate(value) {
    const parsed = typeof value === 'number' ? value : parseFloat(value)
    return Number.isFinite(parsed) ? parsed : null
}

function getApproximateCoordinates(lat, lng, amplitude = 0.002) {
    const parsedLat = toFiniteCoordinate(lat)
    const parsedLng = toFiniteCoordinate(lng)
    const offset = () => (Math.random() - 0.5) * amplitude

    return {
        latitud_mostrada: parsedLat !== null ? parsedLat + offset() : null,
        longitud_mostrada: parsedLng !== null ? parsedLng + offset() : null
    }
}

function normalizeTextValue(value) {
    if (typeof value !== 'string') return null
    const trimmedValue = value.trim()
    return trimmedValue ? trimmedValue : null
}

function sanitizePublicZoneValue(value) {
    return normalizeTextValue(sanitizePublicZoneText(value))
}

function withSanitizedPublicZone(record) {
    if (!record || typeof record !== 'object') return record

    const nextZoneText = sanitizePublicZoneValue(record.zona_texto)
    if (nextZoneText === record.zona_texto) {
        return record
    }

    return {
        ...record,
        zona_texto: nextZoneText
    }
}

function withSanitizedPublicZones(records) {
    return (records || []).map(withSanitizedPublicZone)
}

function normalizeSearchTerm(value) {
    return String(value || '')
        .normalize('NFC')
        .trim()
        .replace(/[^\p{L}\p{N}\s@.+-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .slice(0, 80)
}

function buildPostgrestIlikeOrQuery(fields, searchTerm) {
    const safeFields = Array.isArray(fields) ? fields.filter(Boolean) : []
    const normalizedSearchTerm = normalizeSearchTerm(searchTerm)

    if (!normalizedSearchTerm || safeFields.length === 0) {
        return ''
    }

    const pattern = `%${normalizedSearchTerm}%`
    return safeFields.map((field) => `${field}.ilike.${pattern}`).join(',')
}

async function performApiMutation(url, init = {}) {
    const nextHeaders = new Headers(init.headers || {})
    const isFormDataBody = typeof FormData !== 'undefined' && init.body instanceof FormData

    if (init.body && !isFormDataBody && !nextHeaders.has('Content-Type')) {
        nextHeaders.set('Content-Type', 'application/json')
    }

    if (!nextHeaders.has('Accept')) {
        nextHeaders.set('Accept', 'application/json')
    }

    const response = await fetch(url, {
        method: init.method || 'POST',
        credentials: 'same-origin',
        ...init,
        headers: nextHeaders
    })
    const payload = await response.json().catch(() => null)

    if (!response.ok) {
        throw new Error(payload?.error || 'No se pudo completar la operación')
    }

    return payload
}

function normalizeMarketplacePayload(payload) {
    const contactoTelefono = normalizeTextValue(payload.contacto_telefono)
    const contactoEmail = normalizeTextValue(payload.contacto_email)?.toLowerCase() || null
    const mostrarContactoTelefono = Boolean(payload.mostrar_contacto_telefono && contactoTelefono)
    const mostrarContactoEmail = Boolean(payload.mostrar_contacto_email && contactoEmail)

    if (!mostrarContactoTelefono && !mostrarContactoEmail) {
        throw new Error('Selecciona al menos un canal de contacto visible para este anuncio')
    }

    return {
        ...payload,
        contacto_telefono: contactoTelefono,
        contacto_email: contactoEmail,
        mostrar_contacto_telefono: mostrarContactoTelefono,
        mostrar_contacto_email: mostrarContactoEmail,
        estado_publicacion: payload.estado_publicacion || 'disponible'
    }
}

function normalizeExternalUrlValue(value) {
    const normalizedValue = normalizeTextValue(value)
    if (!normalizedValue) return null

    if (/^https?:\/\//i.test(normalizedValue)) {
        return normalizedValue
    }

    return `https://${normalizedValue}`
}

function getImageCompressionOptions(file, bucket) {
    const fileSizeMb = Number(file?.size || 0) / (1024 * 1024)
    const isMarketplaceBucket = bucket === 'mercado-fotos' || bucket === 'profesionales-fotos'

    if (isMarketplaceBucket) {
        if (fileSizeMb > 6) {
            return {
                maxSizeMB: 1.5,
                maxWidthOrHeight: 2048,
                useWebWorker: true,
                fileType: 'image/webp',
                initialQuality: 0.9,
                maxIteration: 12,
                preserveExif: false
            }
        }

        return {
            maxSizeMB: 1.8,
            maxWidthOrHeight: 2300,
            useWebWorker: true,
            fileType: 'image/webp',
            initialQuality: 0.92,
            maxIteration: 12,
            preserveExif: false
        }
    }

    return {
        maxSizeMB: 1,
        maxWidthOrHeight: 1600,
        useWebWorker: true,
        fileType: 'image/webp',
        initialQuality: 0.82,
        maxIteration: 10,
        preserveExif: false
    }
}

function getImageExtensionFromMimeType(mimeType = '') {
    switch (String(mimeType || '').toLowerCase()) {
        case 'image/webp':
            return 'webp'
        case 'image/png':
            return 'png'
        case 'image/jpeg':
        case 'image/jpg':
            return 'jpg'
        default:
            return 'webp'
    }
}

function normalizeProfessionalContactPayload(payload) {
    const nombrePublico = normalizeTextValue(payload.nombre_publico)
    const descripcion = normalizeTextValue(payload.descripcion)
    const contactoTelefono = normalizeTextValue(payload.contacto_telefono)
    const contactoEmail = normalizeTextValue(payload.contacto_email)?.toLowerCase() || null
    const enlaceExterno = normalizeExternalUrlValue(payload.enlace_externo)
    const hasCoverField = Object.prototype.hasOwnProperty.call(payload, 'url_foto_portada')
    const coverPhotoReference = hasCoverField
        ? (payload.url_foto_portada ? getStorageObjectPath(payload.url_foto_portada, 'profesionales-fotos') : null)
        : undefined
    const tipoContacto = payload.tipo_contacto === 'recomendado' ? 'recomendado' : 'propio'
    const nombreRecomendador = tipoContacto === 'recomendado'
        ? normalizeTextValue(payload.nombre_recomendador)
        : null

    if (!nombrePublico) {
        throw new Error('Indica el nombre profesional o comercial')
    }

    if (!descripcion) {
        throw new Error('Añade una descripción breve del servicio')
    }

    if (!contactoTelefono && !contactoEmail && !enlaceExterno) {
        throw new Error('Añade al menos un teléfono, email o enlace para el contacto profesional')
    }

    return {
        ...payload,
        nombre_publico: nombrePublico,
        descripcion,
        zona_texto: sanitizePublicZoneValue(payload.zona_texto),
        contacto_telefono: contactoTelefono,
        contacto_email: contactoEmail,
        enlace_externo: enlaceExterno,
        activo: payload.activo !== false,
        tipo_contacto: tipoContacto,
        nombre_recomendador: nombreRecomendador,
        ...(hasCoverField ? { url_foto_portada: coverPhotoReference } : {})
    }
}

function applyDateRange(query, field, fechaInicio, fechaFin) {
    let rangedQuery = query

    if (fechaInicio) {
        rangedQuery = rangedQuery.gte(field, fechaInicio)
    }

    if (fechaFin) {
        const nextDay = getNextDayDateString(fechaFin)
        rangedQuery = nextDay ? rangedQuery.lt(field, nextDay) : rangedQuery.lte(field, fechaFin)
    }

    return rangedQuery
}

function getPaginationRange(page = 1, pageSize = 12) {
    const safePage = Math.max(1, Number(page) || 1)
    const safePageSize = Math.max(1, Number(pageSize) || 12)
    const from = (safePage - 1) * safePageSize
    const to = from + safePageSize - 1

    return {
        page: safePage,
        pageSize: safePageSize,
        from,
        to
    }
}

function buildPaginatedResult(records, count, page, pageSize) {
    const totalCount = typeof count === 'number' ? count : records.length

    return {
        records,
        totalCount,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(totalCount / pageSize))
    }
}

async function countActiveMarketplaceItems(userId, excludeId = null) {
    let query = supabase
        .from('anuncios_mercado')
        .select('*', { count: 'exact', head: true })
        .eq('usuario_id', userId)
        .eq('activo', true)
        .neq('estado_publicacion', 'vendido')
        .neq('estado_publicacion', 'devuelto')

    if (excludeId) {
        query = query.neq('id', excludeId)
    }

    const { count, error } = await query

    if (error) throw error
    return count || 0
}

function getStoragePathsForBucket(bucket, references = []) {
    return [...new Set(
        (references || [])
            .map((reference) => getStorageObjectPath(reference, bucket))
            .filter(Boolean)
    )]
}

async function attachMarketplacePhotos(anuncios = []) {
    const safeAnuncios = Array.isArray(anuncios) ? anuncios : []
    const anuncioIds = [...new Set(safeAnuncios.map((anuncio) => anuncio?.id).filter(Boolean))]

    if (anuncioIds.length === 0) {
        return safeAnuncios.map((anuncio) => ({
            ...anuncio,
            fotos_anuncios: anuncio?.fotos_anuncios || anuncio?.fotos || [],
            fotos: anuncio?.fotos || anuncio?.fotos_anuncios || []
        }))
    }

    const { data: fotosData, error } = await supabase
        .from('fotos_anuncios')
        .select('*')
        .in('anuncio_id', anuncioIds)
        .order('orden', { ascending: true })

    if (error) throw error

    const fotosByAnuncioId = new Map()
    for (const foto of fotosData || []) {
        const currentPhotos = fotosByAnuncioId.get(foto.anuncio_id) || []
        currentPhotos.push(foto)
        fotosByAnuncioId.set(foto.anuncio_id, currentPhotos)
    }

    return safeAnuncios.map((anuncio) => {
        const fotos = fotosByAnuncioId.get(anuncio.id) || anuncio?.fotos_anuncios || anuncio?.fotos || []
        return {
            ...anuncio,
            fotos_anuncios: fotos,
            fotos
        }
    })
}

export async function resolveRecordImageUrls(records, bucket, field = 'url_foto', _client = supabase) {
    void _client
    const safeRecords = Array.isArray(records) ? records : []

    return safeRecords.map((record) => {
        const storagePath = getStorageObjectPath(record?.[field], bucket)
        if (!storagePath) return record

        return {
            ...record,
            [`${field}_storage_path`]: storagePath,
            [`${field}_missing`]: false,
            [field]: buildAppStorageObjectUrl(bucket, storagePath)
        }
    })
}

export async function resolveRecordImageUrl(record, bucket, field = 'url_foto', client = supabase) {
    if (!record) return record

    const [resolvedRecord] = await resolveRecordImageUrls([record], bucket, field, client)
    return resolvedRecord || record
}

export async function resolveRecordImageUrlsWithClient(client, records, bucket, field = 'url_foto') {
    return resolveRecordImageUrls(records, bucket, field, client)
}

export async function resolveRecordImageUrlWithClient(client, record, bucket, field = 'url_foto') {
    return resolveRecordImageUrl(record, bucket, field, client)
}

export async function resolveMarketplaceImageUrls(anuncios, photoField = 'fotos') {
    const safeAnuncios = Array.isArray(anuncios) ? anuncios : []

    return safeAnuncios.map((anuncio) => {
        const fotos = (anuncio?.[photoField] || []).map((foto) => {
            const reference = foto?.url_foto || foto?.url
            const storagePath = getStorageObjectPath(reference, 'mercado-fotos')
            const resolvedUrl = storagePath ? buildAppStorageObjectUrl('mercado-fotos', storagePath) : reference

            return {
                ...foto,
                path: storagePath || foto?.path || null,
                missing: false,
                url_foto: resolvedUrl,
                url: resolvedUrl
            }
        }).filter((foto) => foto.url_foto || foto.url)

        return {
            ...anuncio,
            [photoField]: fotos,
            fotos
        }
    })
}

// =====================================================
// AUTENTICACIÓN
// =====================================================

export async function signUp({ email, password, nombre, direccion_aproximada, telefono }) {
    const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
            emailRedirectTo: buildAbsoluteAppUrl('/'),
            data: {
                nombre,
                direccion_aproximada,
                telefono
            }
        }
    })

    if (error) throw error

    // If signup creates an authenticated session we can safely upsert the profile.
    // When email confirmation is required, rely on the DB trigger / first-login sync.
    if (data.user && data.session?.user) {
        try {
            const { error: profileError } = await supabase.from('perfiles_usuarios').upsert({
                id: data.user.id,
                nombre,
                direccion_aproximada,
                telefono
            })

            if (profileError) {
                console.warn('Profile creation failed, user will need to complete profile later:', profileError.message)
            }
        } catch (err) {
            console.warn('Could not create profile:', err.message)
        }
    }

    return data
}

export async function signIn({ email, password }) {
    const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
    })

    if (error) throw error

    // Actualizar último login
    if (data.user) {
        await supabase.from('perfiles_usuarios')
            .update({ fecha_ultimo_login: new Date().toISOString() })
            .eq('id', data.user.id)
    }

    return data
}

export async function resendSignupConfirmation(email) {
    const normalizedEmail = normalizeTextValue(email)?.toLowerCase()

    if (!normalizedEmail) {
        throw new Error('Introduce tu email para reenviar la confirmación')
    }

    // Pasamos por nuestro endpoint para poder:
    //   1) Detectar cuentas ya confirmadas y redirigir al flujo de "olvidé mi
    //      contraseña" en lugar de fingir un envío silencioso de Supabase.
    //   2) Devolver mensajes específicos de rate-limit sin filtrar errores
    //      crudos al usuario final.
    let response
    try {
        response = await fetch(buildAbsoluteAppUrl('/api/auth/resend-confirmation'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: normalizedEmail })
        })
    } catch (networkError) {
        throw new Error('No se pudo reenviar la confirmación. Revisa tu conexión e inténtalo de nuevo.')
    }

    let payload = null
    try {
        payload = await response.json()
    } catch {
        payload = null
    }

    if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error || 'No se pudo reenviar la confirmación')
    }

    return {
        ok: true,
        status: payload.status || 'sent',
        message: payload.message || null
    }
}

export async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
}

export function clearLocalSupabaseAuthState() {
    if (typeof window === 'undefined') return

    const projectRef = getSupabaseProjectRef()
    const authStoragePattern = /^sb-[a-z0-9]+-auth-token(?:-code-verifier)?$/i
    const storagePrefix = projectRef ? `sb-${projectRef}-auth-token` : ''

    ;[window.localStorage, window.sessionStorage].forEach((storage) => {
        if (!storage) return

        for (let index = storage.length - 1; index >= 0; index -= 1) {
            const key = storage.key(index)
            if (!key) continue

            if (
                (storagePrefix && key.startsWith(storagePrefix))
                || authStoragePattern.test(key)
            ) {
                storage.removeItem(key)
            }
        }
    })
}

export async function getCurrentUser() {
    const { data: { user } } = await supabase.auth.getUser()
    return user
}

export async function getUserProfile(userId) {
    const { data, error } = await supabase
        .from('perfiles_usuarios')
        .select('*')
        .eq('id', userId)
        .single()

    if (error) throw error
    return data
}

export async function getAdminUsersPage({
    search = '',
    page = 1,
    pageSize = 12
} = {}) {
    const pagination = getPaginationRange(page, pageSize)
    const { data, error } = await supabase.rpc('get_admin_user_directory_paginated', {
        search_term: search.trim() || null,
        page_number: pagination.page,
        page_size: pagination.pageSize
    })

    if (error) throw error

    return {
        ...buildPaginatedResult(
            Array.isArray(data?.records) ? data.records : [],
            Number(data?.totalCount) || 0,
            pagination.page,
            pagination.pageSize
        ),
        adminCount: Number(data?.adminCount) || 0
    }
}

export async function searchAdminUsers(searchTerm, limit = 8) {
    const { data, error } = await supabase.rpc('search_admin_users', {
        search_term: searchTerm || null,
        limit_count: limit
    })

    if (error) throw error
    return data || []
}

// Ensure user profile exists (creates if missing)
// Call this after login to make sure the profile row exists for foreign keys
// Uses upsert to handle concurrent calls from multiple tabs
export async function ensureProfileExists(userId, userData = {}) {
    const { data: existingProfile, error: existingError } = await supabase
        .from('perfiles_usuarios')
        .select('id')
        .eq('id', userId)
        .maybeSingle()

    if (existingError) throw existingError
    if (existingProfile) {
        await ensureNotificationPreferencesExists(userId)
        return existingProfile
    }

    const { data, error } = await supabase
        .from('perfiles_usuarios')
        .insert({
            id: userId,
            nombre: userData.nombre || userData.email?.split('@')[0] || 'Usuario',
            direccion_aproximada: userData.direccion_aproximada || null,
            telefono: userData.telefono || null,
            rol: 'usuario_normal',
            fecha_alta: new Date().toISOString()
        })
        .select('id')
        .maybeSingle()

    if (error) throw error
    await ensureNotificationPreferencesExists(userId)
    return data
}

export async function updateProfile(userId, updates) {
    // CRITICAL: Never allow rol to be updated via this function
    // Role changes should only happen through updateUserRole (admin function)
    const { rol, ...safeUpdates } = updates

    // First check if profile exists
    const { data: existing } = await supabase
        .from('perfiles_usuarios')
        .select('id')
        .eq('id', userId)
        .single()

    if (existing) {
        // Profile exists - just update the safe fields (no rol)
        const { data, error } = await supabase
            .from('perfiles_usuarios')
            .update(safeUpdates)
            .eq('id', userId)
            .select()
            .single()

        if (error) throw error
        return data
    } else {
        // New profile - create with default rol
        const { data, error } = await supabase
            .from('perfiles_usuarios')
            .insert({
                id: userId,
                ...safeUpdates,
                rol: 'usuario_normal',
                fecha_alta: new Date().toISOString()
            })
            .select()
            .single()

        if (error) throw error
        return data
    }
}

// =====================================================
// INCIDENTES
// =====================================================

export async function getIncidentes({ tipo, fechaInicio, fechaFin, franja, estado = 'validado' }) {
    let query = supabase
        .from('incidentes')
        .select('*, perfiles_usuarios(nombre)')
        .order('fecha_incidente_aproximada', { ascending: false })

    if (estado) query = query.eq('estado_validacion', estado)
    if (tipo) query = query.eq('tipo_incidente', tipo)
    if (franja) query = query.eq('franja_horaria', franja)
    query = applyDateRange(query, 'fecha_incidente_aproximada', fechaInicio, fechaFin)

    const { data, error } = await query
    if (error) throw error
    const records = await resolveRecordImageUrls(data || [], 'seguridad-fotos')
    return withSanitizedPublicZones(records)
}

export async function getIncidenteById(id) {
    const { data, error } = await supabase
        .from('incidentes')
        .select('*, perfiles_usuarios(nombre)')
        .eq('id', id)
        .maybeSingle()

    if (error) throw error
    const record = await resolveRecordImageUrl(data, 'seguridad-fotos')
    return withSanitizedPublicZone(record)
}

export async function getMiIncidenteById(userId, id) {
    const { data, error } = await supabase
        .from('incidentes')
        .select('*')
        .eq('id', id)
        .eq('usuario_id', userId)
        .maybeSingle()

    if (error) throw error
    const record = await resolveRecordImageUrl(data, 'seguridad-fotos')
    return withSanitizedPublicZone(record)
}

export async function getMisIncidentes(userId) {
    const { data, error } = await supabase
        .from('incidentes')
        .select('*')
        .eq('usuario_id', userId)
        .order('fecha_creacion', { ascending: false })

    if (error) throw error
    const records = await resolveRecordImageUrls(data || [], 'seguridad-fotos')
    return withSanitizedPublicZones(records)
}

export async function getIncidentesPage({
    tipo,
    fechaInicio,
    fechaFin,
    franja,
    estado = 'validado',
    page = 1,
    pageSize = 12
}) {
    const pagination = getPaginationRange(page, pageSize)
    let query = supabase
        .from('incidentes')
        .select('*, perfiles_usuarios(nombre)', { count: 'exact' })
        .order('fecha_incidente_aproximada', { ascending: false })
        .range(pagination.from, pagination.to)

    if (estado) query = query.eq('estado_validacion', estado)
    if (tipo) query = query.eq('tipo_incidente', tipo)
    if (franja) query = query.eq('franja_horaria', franja)
    query = applyDateRange(query, 'fecha_incidente_aproximada', fechaInicio, fechaFin)

    const { data, error, count } = await query
    if (error) throw error

    const records = await resolveRecordImageUrls(data || [], 'seguridad-fotos')
    return buildPaginatedResult(withSanitizedPublicZones(records), count, pagination.page, pagination.pageSize)
}

export async function getMisIncidentesPage(userId, {
    tipo,
    fechaInicio,
    fechaFin,
    franja,
    page = 1,
    pageSize = 12
} = {}) {
    const pagination = getPaginationRange(page, pageSize)
    let query = supabase
        .from('incidentes')
        .select('*', { count: 'exact' })
        .eq('usuario_id', userId)
        .order('fecha_creacion', { ascending: false })
        .range(pagination.from, pagination.to)

    if (tipo) query = query.eq('tipo_incidente', tipo)
    if (franja) query = query.eq('franja_horaria', franja)
    query = applyDateRange(query, 'fecha_incidente_aproximada', fechaInicio, fechaFin)

    const { data, error, count } = await query
    if (error) throw error

    const records = await resolveRecordImageUrls(data || [], 'seguridad-fotos')
    return buildPaginatedResult(withSanitizedPublicZones(records), count, pagination.page, pagination.pageSize)
}

export async function createIncidente(incidente) {
    const incidenteConOfuscacion = {
        ...incidente,
        zona_texto: sanitizePublicZoneValue(incidente.zona_texto),
        ...getApproximateCoordinates(incidente.latitud_precisa, incidente.longitud_precisa),
        estado_validacion: incidente.estado_validacion || 'validado'
    }

    const { data, error } = await supabase
        .from('incidentes')
        .insert(incidenteConOfuscacion)
        .select()
        .single()

    if (error) throw error
    return data
}

export async function updateIncidente(id, updates) {
    const nextUpdates = { ...updates }

    if (Object.prototype.hasOwnProperty.call(nextUpdates, 'zona_texto')) {
        nextUpdates.zona_texto = sanitizePublicZoneValue(nextUpdates.zona_texto)
    }

    if (
        Object.prototype.hasOwnProperty.call(nextUpdates, 'latitud_precisa')
        || Object.prototype.hasOwnProperty.call(nextUpdates, 'longitud_precisa')
    ) {
        Object.assign(
            nextUpdates,
            getApproximateCoordinates(nextUpdates.latitud_precisa, nextUpdates.longitud_precisa)
        )
    }

    const { data, error } = await supabase
        .from('incidentes')
        .update(nextUpdates)
        .eq('id', id)
        .select()
        .single()

    if (error) throw error
    return data
}

export async function deleteIncidente(id) {
    const { error } = await supabase
        .from('incidentes')
        .delete()
        .eq('id', id)

    if (error) throw error
}

// =====================================================
// TIMOS
// =====================================================

export async function getTimos({ tipo, fechaInicio, fechaFin }) {
    let query = supabase
        .from('timos')
        .select('*, perfiles_usuarios(nombre)')
        .eq('estado_validacion', 'validado')
        .order('fecha_creacion', { ascending: false })

    if (tipo) query = query.eq('tipo_timo', tipo)
    query = applyDateRange(query, 'fecha_suceso', fechaInicio, fechaFin)

    const { data, error } = await query
    if (error) throw error
    const records = await resolveRecordImageUrls(data || [], 'timos-fotos')
    return withSanitizedPublicZones(records)
}

export async function getMisTimos(userId) {
    const { data, error } = await supabase
        .from('timos')
        .select('*')
        .eq('usuario_id', userId)
        .order('fecha_creacion', { ascending: false })

    if (error) throw error
    const records = await resolveRecordImageUrls(data || [], 'timos-fotos')
    return withSanitizedPublicZones(records)
}

export async function getTimosPage({
    tipo,
    fechaInicio,
    fechaFin,
    page = 1,
    pageSize = 12
}) {
    const pagination = getPaginationRange(page, pageSize)
    let query = supabase
        .from('timos')
        .select('*, perfiles_usuarios(nombre)', { count: 'exact' })
        .eq('estado_validacion', 'validado')
        .order('fecha_creacion', { ascending: false })
        .range(pagination.from, pagination.to)

    if (tipo) query = query.eq('tipo_timo', tipo)
    query = applyDateRange(query, 'fecha_suceso', fechaInicio, fechaFin)

    const { data, error, count } = await query
    if (error) throw error

    const records = await resolveRecordImageUrls(data || [], 'timos-fotos')
    return buildPaginatedResult(withSanitizedPublicZones(records), count, pagination.page, pagination.pageSize)
}

export async function getMisTimosPage(userId, {
    tipo,
    fechaInicio,
    fechaFin,
    page = 1,
    pageSize = 12
} = {}) {
    const pagination = getPaginationRange(page, pageSize)
    let query = supabase
        .from('timos')
        .select('*', { count: 'exact' })
        .eq('usuario_id', userId)
        .order('fecha_creacion', { ascending: false })
        .range(pagination.from, pagination.to)

    if (tipo) query = query.eq('tipo_timo', tipo)
    query = applyDateRange(query, 'fecha_suceso', fechaInicio, fechaFin)

    const { data, error, count } = await query
    if (error) throw error

    const records = await resolveRecordImageUrls(data || [], 'timos-fotos')
    return buildPaginatedResult(withSanitizedPublicZones(records), count, pagination.page, pagination.pageSize)
}

export async function getTimoById(id) {
    const { data, error } = await supabase
        .from('timos')
        .select('*')
        .eq('id', id)
        .single()

    if (error) throw error
    const record = await resolveRecordImageUrl(data, 'timos-fotos')
    return withSanitizedPublicZone(record)
}

export async function createTimo(timo) {
    const { data, error } = await supabase
        .from('timos')
        .insert({
            ...timo,
            zona_texto: sanitizePublicZoneValue(timo.zona_texto),
            ...getApproximateCoordinates(timo.latitud_mostrada, timo.longitud_mostrada),
            estado_validacion: timo.estado_validacion || 'validado'
        })
        .select()
        .single()

    if (error) throw error
    return data
}

export async function updateTimo(id, updates) {
    const nextUpdates = { ...updates }

    if (Object.prototype.hasOwnProperty.call(nextUpdates, 'zona_texto')) {
        nextUpdates.zona_texto = sanitizePublicZoneValue(nextUpdates.zona_texto)
    }

    if (
        Object.prototype.hasOwnProperty.call(nextUpdates, 'latitud_mostrada')
        || Object.prototype.hasOwnProperty.call(nextUpdates, 'longitud_mostrada')
    ) {
        Object.assign(
            nextUpdates,
            getApproximateCoordinates(nextUpdates.latitud_mostrada, nextUpdates.longitud_mostrada)
        )
    }

    const { data, error } = await supabase
        .from('timos')
        .update(nextUpdates)
        .eq('id', id)
        .select()
        .single()

    if (error) throw error
    return data
}

export async function deleteTimo(id) {
    const { error } = await supabase
        .from('timos')
        .delete()
        .eq('id', id)

    if (error) throw error
}

// =====================================================
// INCIDENCIAS PÚBLICAS
// =====================================================

export async function getIncidenciasPublicas({ tipo, estado }) {
    let query = supabase
        .from('incidencias_publicas')
        .select('*, perfiles_usuarios(nombre)')
        .eq('estado_validacion', 'validado')
        .order('fecha_detectada', { ascending: false })

    if (tipo) query = query.eq('tipo_incidencia', tipo)
    if (estado) query = query.eq('estado', estado)

    const { data, error } = await query
    if (error) throw error
    return resolveRecordImageUrls(data || [], 'via-fotos')
}

export async function getMisIncidenciasPublicas(userId) {
    const { data, error } = await supabase
        .from('incidencias_publicas')
        .select('*')
        .eq('usuario_id', userId)
        .order('fecha_detectada', { ascending: false })

    if (error) throw error
    return resolveRecordImageUrls(data || [], 'via-fotos')
}

export async function getIncidenciasPublicasPage({
    tipo,
    estado,
    fechaInicio,
    fechaFin,
    page = 1,
    pageSize = 12
}) {
    const pagination = getPaginationRange(page, pageSize)
    let query = supabase
        .from('incidencias_publicas')
        .select('*, perfiles_usuarios(nombre)', { count: 'exact' })
        .eq('estado_validacion', 'validado')
        .order('fecha_detectada', { ascending: false })
        .range(pagination.from, pagination.to)

    if (tipo) query = query.eq('tipo_incidencia', tipo)
    if (estado) query = query.eq('estado', estado)
    query = applyDateRange(query, 'fecha_detectada', fechaInicio, fechaFin)

    const { data, error, count } = await query
    if (error) throw error

    const records = await resolveRecordImageUrls(data || [], 'via-fotos')
    return buildPaginatedResult(records, count, pagination.page, pagination.pageSize)
}

export async function getMisIncidenciasPublicasPage(userId, {
    tipo,
    estado,
    fechaInicio,
    fechaFin,
    page = 1,
    pageSize = 12
} = {}) {
    const pagination = getPaginationRange(page, pageSize)
    let query = supabase
        .from('incidencias_publicas')
        .select('*', { count: 'exact' })
        .eq('usuario_id', userId)
        .order('fecha_detectada', { ascending: false })
        .range(pagination.from, pagination.to)

    if (tipo) query = query.eq('tipo_incidencia', tipo)
    if (estado) query = query.eq('estado', estado)
    query = applyDateRange(query, 'fecha_detectada', fechaInicio, fechaFin)

    const { data, error, count } = await query
    if (error) throw error

    const records = await resolveRecordImageUrls(data || [], 'via-fotos')
    return buildPaginatedResult(records, count, pagination.page, pagination.pageSize)
}

export async function createIncidenciaPublica(incidencia) {
    const { data, error } = await supabase
        .from('incidencias_publicas')
        .insert({
            ...incidencia,
            estado: 'abierta',
            estado_validacion: incidencia.estado_validacion || 'validado'
        })
        .select()
        .single()

    if (error) throw error
    return data
}

export async function updateIncidenciaPublica(id, updates) {
    const { data, error } = await supabase
        .from('incidencias_publicas')
        .update(updates)
        .eq('id', id)
        .select()
        .single()

    if (error) throw error
    return data
}

export async function deleteIncidenciaPublica(id) {
    const { error } = await supabase
        .from('incidencias_publicas')
        .delete()
        .eq('id', id)

    if (error) throw error
}

// =====================================================
// ANIMALES PERDIDOS
// =====================================================

export async function getAnimalesPerdidos(soloActivos = true) {
    let query = supabase
        .from('animales_perdidos')
        .select('*')
        .order('created_at', { ascending: false })

    if (soloActivos) {
        query = query.eq('encontrado', false)
    }

    const { data, error } = await query

    if (error) throw error
    return resolveRecordImageUrls(data || [], 'mascotas-fotos')
}

export async function getMisAnimalesPerdidos(userId) {
    const { data, error } = await supabase
        .from('animales_perdidos')
        .select('*')
        .eq('usuario_id', userId)
        .order('created_at', { ascending: false })

    if (error) throw error
    return resolveRecordImageUrls(data || [], 'mascotas-fotos')
}

export async function getAnimalesPerdidosPage({
    soloActivos = true,
    fechaInicio,
    fechaFin,
    page = 1,
    pageSize = 12
} = {}) {
    const pagination = getPaginationRange(page, pageSize)
    let query = supabase
        .from('animales_perdidos')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(pagination.from, pagination.to)

    if (soloActivos) {
        query = query.eq('encontrado', false)
    }

    query = applyDateRange(query, 'fecha_desaparicion', fechaInicio, fechaFin)

    const { data, error, count } = await query

    if (error) throw error

    const records = await resolveRecordImageUrls(data || [], 'mascotas-fotos')
    return buildPaginatedResult(records, count, pagination.page, pagination.pageSize)
}

export async function getMisAnimalesPerdidosPage(userId, {
    fechaInicio,
    fechaFin,
    page = 1,
    pageSize = 12
} = {}) {
    const pagination = getPaginationRange(page, pageSize)
    let query = supabase
        .from('animales_perdidos')
        .select('*', { count: 'exact' })
        .eq('usuario_id', userId)
        .order('created_at', { ascending: false })
        .range(pagination.from, pagination.to)

    query = applyDateRange(query, 'fecha_desaparicion', fechaInicio, fechaFin)

    const { data, error, count } = await query

    if (error) throw error

    const records = await resolveRecordImageUrls(data || [], 'mascotas-fotos')
    return buildPaginatedResult(records, count, pagination.page, pagination.pageSize)
}

export async function createAnimalPerdido(animal) {
    const { data, error } = await supabase
        .from('animales_perdidos')
        .insert(animal)
        .select()
        .single()

    if (error) throw error
    return data
}

export async function updateAnimalPerdido(id, updates) {
    const { data, error } = await supabase
        .from('animales_perdidos')
        .update(updates)
        .eq('id', id)
        .select()
        .single()

    if (error) throw error
    return data
}

export async function marcarAnimalEncontrado(id) {
    const { data, error } = await supabase
        .from('animales_perdidos')
        .update({
            encontrado: true,
            fecha_encontrado: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single()

    if (error) throw error
    return data
}

export async function deleteAnimalPerdido(id) {
    const { error } = await supabase
        .from('animales_perdidos')
        .delete()
        .eq('id', id)

    if (error) throw error
}

// =====================================================
// MERCADO VECINAL
// =====================================================

export async function getAnunciosMercado({ busqueda, categoria, operacion, precioMin, precioMax }) {
    const pageResult = await getAnunciosMercadoPage({
        busqueda,
        categoria,
        operacion,
        precioMin,
        precioMax,
        page: 1,
        pageSize: 100
    })

    return pageResult.records
}

export async function getAnunciosMercadoPage({
    busqueda,
    categoria,
    operacion,
    precioMin,
    precioMax,
    page = 1,
    pageSize = 12
}) {
    const pagination = getPaginationRange(page, pageSize)
    const rpcParams = {
        termino_busqueda: normalizeSearchTerm(busqueda) || null,
        filtro_categoria: categoria || null,
        filtro_operacion: operacion || null,
        precio_min: precioMin ?? null,
        precio_max: precioMax ?? null
    }

    const [{ data, error }, { data: countData, error: countError }] = await Promise.all([
        supabase.rpc('get_marketplace_public_page', {
            ...rpcParams,
            page_number: pagination.page,
            page_size: pagination.pageSize
        }),
        supabase.rpc('count_marketplace_public_page', rpcParams)
    ])

    if (error) throw error
    if (countError) throw countError

    const anunciosConFotos = await attachMarketplacePhotos(data || [])
    const records = await resolveMarketplaceImageUrls(anunciosConFotos)
    const totalCount = typeof countData === 'number' ? countData : Number(countData) || 0

    return buildPaginatedResult(records, totalCount, pagination.page, pagination.pageSize)
}

export async function getAnuncioById(id) {
    const { data, error } = await supabase
        .from('anuncios_mercado')
        .select('*, fotos_anuncios(*), perfiles_usuarios(nombre)')
        .eq('id', id)
        .maybeSingle()

    if (error) throw error
    if (!data) return null

    const [anuncio] = await resolveMarketplaceImageUrls([{ ...data, fotos_anuncios: data.fotos_anuncios || [] }], 'fotos_anuncios')
    return { ...anuncio, fotos: anuncio.fotos_anuncios || [] }
}

export async function getMiAnuncioById(userId, id) {
    const { data, error } = await supabase
        .from('anuncios_mercado')
        .select('*, fotos_anuncios(*)')
        .eq('id', id)
        .eq('usuario_id', userId)
        .maybeSingle()

    if (error) throw error
    if (!data) return null

    const [anuncio] = await resolveMarketplaceImageUrls([{ ...data, fotos_anuncios: data.fotos_anuncios || [] }], 'fotos_anuncios')
    return { ...anuncio, fotos: anuncio.fotos_anuncios || [] }
}

export async function getMisAnuncios(userId) {
    const { data, error } = await supabase
        .from('anuncios_mercado')
        .select('*, fotos_anuncios(*)')
        .eq('usuario_id', userId)
        .order('fecha_creacion', { ascending: false })

    if (error) throw error
    const anuncios = data.map(a => ({ ...a, fotos: a.fotos_anuncios || [] }))
    return resolveMarketplaceImageUrls(anuncios)
}

export async function getMisAnunciosPage(userId, {
    busqueda,
    categoria,
    operacion,
    precioMin,
    precioMax,
    page = 1,
    pageSize = 12
} = {}) {
    const pagination = getPaginationRange(page, pageSize)
    let query = supabase
        .from('anuncios_mercado')
        .select('*, fotos_anuncios(*)', { count: 'exact' })
        .eq('usuario_id', userId)
        .order('fecha_creacion', { ascending: false })
        .range(pagination.from, pagination.to)

    if (categoria) query = query.eq('categoria', categoria)
    if (operacion) query = query.eq('tipo_operacion', operacion)
    if (precioMin !== null && precioMin !== undefined) query = query.gte('precio', precioMin)
    if (precioMax !== null && precioMax !== undefined) query = query.lte('precio', precioMax)

    const searchClause = buildPostgrestIlikeOrQuery(['titulo', 'descripcion'], busqueda)
    if (searchClause) {
        query = query.or(searchClause)
    }

    const { data, error, count } = await query
    if (error) throw error

    const records = await resolveMarketplaceImageUrls((data || []).map(a => ({ ...a, fotos: a.fotos_anuncios || [] })))
    return buildPaginatedResult(records, count, pagination.page, pagination.pageSize)
}

export async function countMisAnuncios(userId) {
    const { count, error } = await supabase
        .from('anuncios_mercado')
        .select('*', { count: 'exact', head: true })
        .eq('usuario_id', userId)

    if (error) throw error
    return count || 0
}

export async function getMarketplaceUserSummary(userId) {
    const { data, error } = await supabase.rpc('get_marketplace_user_summary', {
        target_user_id: userId
    })

    if (error) throw error

    return {
        totalCount: data?.totalCount || 0,
        activeCount: data?.activeCount || 0,
        maxActiveItems: data?.maxActiveItems || MAX_ACTIVE_MARKETPLACE_ITEMS,
        canCreate: data?.canCreate ?? true,
        slotsLeft: data?.slotsLeft ?? MAX_ACTIVE_MARKETPLACE_ITEMS
    }
}

export async function getProfessionalContactsPage({
    busqueda,
    categoria,
    includePaused = false,
    page = 1,
    pageSize = 12
} = {}) {
    const pagination = getPaginationRange(page, pageSize)
    let query = supabase
        .from('contactos_profesionales')
        .select('*, perfiles_usuarios(nombre)', { count: 'exact' })
        .order('activo', { ascending: false })
        .order('fecha_creacion', { ascending: false })
        .range(pagination.from, pagination.to)

    if (!includePaused) query = query.eq('activo', true)

    if (categoria) {
        query = query.eq('categoria', categoria)
    }

    const searchClause = buildPostgrestIlikeOrQuery(['nombre_publico', 'descripcion', 'zona_texto'], busqueda)
    if (searchClause) {
        query = query.or(searchClause)
    }

    const { data, error, count } = await query

    if (error) throw error
    const resolvedContacts = await resolveRecordImageUrls(data || [], 'profesionales-fotos', 'url_foto_portada')

    return buildPaginatedResult(resolvedContacts, count, pagination.page, pagination.pageSize)
}

export async function getMyProfessionalContacts(userId) {
    const { data, error } = await supabase
        .from('contactos_profesionales')
        .select('*')
        .eq('usuario_id', userId)
        .order('fecha_creacion', { ascending: false })

    if (error) throw error
    return resolveRecordImageUrls(data || [], 'profesionales-fotos', 'url_foto_portada')
}

export async function upsertProfessionalContact(payload) {
    const { id, usuario_id: ownerId, ...contactFields } = normalizeProfessionalContactPayload(payload)

    if (!id && ownerId) {
        const { count, error: countError } = await supabase
            .from('contactos_profesionales')
            .select('id', { count: 'exact', head: true })
            .eq('usuario_id', ownerId)

        if (countError) throw countError

        if ((count || 0) >= MAX_PROFESSIONAL_CONTACTS_PER_USER) {
            throw new Error(`Has alcanzado el límite de ${MAX_PROFESSIONAL_CONTACTS_PER_USER} fichas profesionales. Elimina alguna antes de añadir otra.`)
        }
    }

    const query = id
        ? supabase
            .from('contactos_profesionales')
            .update(contactFields)
            .eq('id', id)
        : supabase
            .from('contactos_profesionales')
            .insert({ ...contactFields, usuario_id: ownerId })

    const { data, error } = await query.select().single()

    if (error) throw error
    return resolveRecordImageUrl(data, 'profesionales-fotos', 'url_foto_portada')
}

export async function deleteProfessionalContact(id) {
    const { data: existingContact, error: existingError } = await supabase
        .from('contactos_profesionales')
        .select('url_foto_portada')
        .eq('id', id)
        .maybeSingle()

    if (existingError) throw existingError

    const { error } = await supabase
        .from('contactos_profesionales')
        .delete()
        .eq('id', id)

    if (error) throw error

    if (existingContact?.url_foto_portada) {
        try {
            await deleteImages('profesionales-fotos', [existingContact.url_foto_portada])
        } catch (cleanupError) {
            console.warn('Could not clean up professional cover after delete:', cleanupError)
        }
    }
}

export async function getMarketplaceContact(anuncioId) {
    const { data, error } = await supabase.rpc('get_marketplace_contact', {
        target_anuncio_id: anuncioId
    })

    if (error) throw error

    return {
        telefono: data?.telefono || null,
        email: data?.email || null,
        title: data?.title || null
    }
}

export async function getMarketplaceLimitStatus(userId) {
    const activeCount = await countActiveMarketplaceItems(userId)

    return {
        activeCount,
        maxActiveItems: MAX_ACTIVE_MARKETPLACE_ITEMS,
        canCreate: activeCount < MAX_ACTIVE_MARKETPLACE_ITEMS,
        slotsLeft: Math.max(MAX_ACTIVE_MARKETPLACE_ITEMS - activeCount, 0)
    }
}

export async function createAnuncio(anuncio, fotos = []) {
    const sanitizedAnuncio = normalizeMarketplacePayload(anuncio)

    // Check if user has reached the limit of 3 active products
    const activeCount = await countActiveMarketplaceItems(sanitizedAnuncio.usuario_id)

    if (activeCount >= MAX_ACTIVE_MARKETPLACE_ITEMS) {
        throw new Error(`Has alcanzado el límite de ${MAX_ACTIVE_MARKETPLACE_ITEMS} anuncios activos. Desactiva o elimina alguno antes de publicar más.`)
    }

    // Crear anuncio
    const { data: nuevoAnuncio, error } = await supabase
        .from('anuncios_mercado')
        .insert(sanitizedAnuncio)
        .select()
        .single()

    if (error) throw error

    // Subir fotos
    if (fotos.length > 0) {
        const fotoRows = fotos
            .slice(0, 4)
            .map((foto, index) => ({
                anuncio_id: nuevoAnuncio.id,
                url_foto: getStorageObjectPath(foto.url || foto.url_foto || foto.path, 'mercado-fotos'),
                orden: index + 1
            }))
            .filter((foto) => Boolean(foto.url_foto))

        if (fotoRows.length > 0) {
            const { error: fotosError } = await supabase
                .from('fotos_anuncios')
                .insert(fotoRows)

            if (fotosError) {
                const { error: rollbackError } = await supabase
                    .from('anuncios_mercado')
                    .delete()
                    .eq('id', nuevoAnuncio.id)

                if (rollbackError) {
                    console.error('Error rolling back anuncio after photo insert failure:', rollbackError)
                }

                throw fotosError
            }
        }
    }

    return nuevoAnuncio
}

export async function updateAnuncio(id, updates) {
    const nextUpdates = (
        Object.prototype.hasOwnProperty.call(updates, 'contacto_telefono')
        || Object.prototype.hasOwnProperty.call(updates, 'contacto_email')
        || Object.prototype.hasOwnProperty.call(updates, 'mostrar_contacto_telefono')
        || Object.prototype.hasOwnProperty.call(updates, 'mostrar_contacto_email')
    )
        ? normalizeMarketplacePayload(updates)
        : updates

    if (Object.prototype.hasOwnProperty.call(nextUpdates, 'activo')) {
        const { data: currentAnuncio, error: currentError } = await supabase
            .from('anuncios_mercado')
            .select('usuario_id, activo')
            .eq('id', id)
            .single()

        if (currentError) throw currentError

        if (nextUpdates.activo === true && !currentAnuncio.activo) {
            const activeCount = await countActiveMarketplaceItems(currentAnuncio.usuario_id, id)

            if (activeCount >= MAX_ACTIVE_MARKETPLACE_ITEMS) {
                throw new Error(`No puedes activar más de ${MAX_ACTIVE_MARKETPLACE_ITEMS} anuncios al mismo tiempo.`)
            }
        }
    }

    const { data, error } = await supabase
        .from('anuncios_mercado')
        .update(nextUpdates)
        .eq('id', id)
        .select()
        .single()

    if (error) throw error
    return data
}

export async function deleteAnuncio(id) {
    const { error } = await supabase
        .from('anuncios_mercado')
        .delete()
        .eq('id', id)

    if (error) throw error
}

export async function updateFotosAnuncio(anuncioId, fotos) {
    const normalizedFotos = fotos
        .slice(0, 4)
        .map((foto, index) => ({
            anuncio_id: anuncioId,
            url_foto: getStorageObjectPath(foto.url || foto.url_foto || foto.path, 'mercado-fotos'),
            orden: index + 1
        }))
        .filter((foto) => Boolean(foto.url_foto))

    const { data: previousRows, error: previousRowsError } = await supabase
        .from('fotos_anuncios')
        .select('anuncio_id, url_foto, orden')
        .eq('anuncio_id', anuncioId)
        .order('orden', { ascending: true })

    if (previousRowsError) throw previousRowsError

    const { error: deleteError } = await supabase
        .from('fotos_anuncios')
        .delete()
        .eq('anuncio_id', anuncioId)

    if (deleteError) throw deleteError

    // Insertar nuevas fotos
    if (normalizedFotos.length > 0) {
        const { error } = await supabase
            .from('fotos_anuncios')
            .insert(normalizedFotos)

        if (error) {
            if (previousRows?.length > 0) {
                const { error: restoreError } = await supabase
                    .from('fotos_anuncios')
                    .insert(previousRows)

                if (restoreError) {
                    console.error('Could not restore previous marketplace photos after update failure:', restoreError)
                }
            }

            throw error
        }
    }
}

// =====================================================
// CHECKLIST DE SEGURIDAD
// =====================================================

export async function getUltimoChecklist(userId) {
    const { data, error } = await supabase
        .from('checklist_respuestas')
        .select('*')
        .eq('usuario_id', userId)
        .order('fecha_respuesta', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (error && error.code !== 'PGRST116') throw error // PGRST116 = no rows
    return data
}

export async function guardarChecklist(respuesta) {
    const { data, error } = await supabase
        .from('checklist_respuestas')
        .insert(respuesta)
        .select()
        .single()

    if (error) throw error
    return data
}

export async function getHomeSnapshot(userId) {
    const { data, error } = await supabase.rpc('get_home_snapshot', {
        target_user_id: userId
    })

    if (error) throw error

    return {
        suggestions: Array.isArray(data?.suggestions) ? data.suggestions : [],
        checklist: data?.checklist || { answersCount: 0 },
        tutorialVersionSeen: Number(data?.tutorialVersionSeen) || 0,
        tutorialSeenAt: data?.tutorialSeenAt || null
    }
}

export async function markTutorialSeen(userId, version) {
    const { data, error } = await supabase
        .from('perfiles_usuarios')
        .update({
            tutorial_version_seen: version,
            tutorial_seen_at: new Date().toISOString()
        })
        .eq('id', userId)
        .select()
        .single()

    if (error) throw error
    return data
}

// =====================================================
// BUZON DE SUGERENCIAS
// =====================================================

export async function getMySuggestions(userId) {
    const { data, error } = await supabase
        .from('buzon_sugerencias')
        .select('*')
        .eq('usuario_id', userId)
        .order('fecha_creacion', { ascending: false })
        .limit(10)

    if (error) throw error
    return data || []
}

export async function createSuggestion(suggestion) {
    const payload = {
        usuario_id: suggestion.usuario_id,
        tipo: normalizeTextValue(suggestion.tipo) || 'mejora',
        titulo: normalizeTextValue(suggestion.titulo),
        mensaje: normalizeTextValue(suggestion.mensaje),
        estado: 'pendiente'
    }

    if (!payload.titulo) {
        throw new Error('Escribe un asunto breve para la sugerencia')
    }

    if (!payload.mensaje) {
        throw new Error('Describe la mejora o el problema que has detectado')
    }

    const { data, error } = await supabase
        .from('buzon_sugerencias')
        .insert(payload)
        .select()
        .single()

    if (error) throw error
    return data
}

export async function findSimilarIncidentes({
    lat,
    lng,
    tipo,
    fecha,
    franja,
    radiusMeters = 200,
    hoursWindow = 48
}) {
    const { data, error } = await supabase.rpc('find_similar_incidentes', {
        target_lat: lat,
        target_lng: lng,
        target_tipo: tipo || null,
        target_fecha: fecha || null,
        target_franja: franja || null,
        radius_meters: radiusMeters,
        hours_window: hoursWindow
    })

    if (error) throw error
    return withSanitizedPublicZones(data || [])
}

export async function updateSuggestionAsStaff(id, updates) {
    const payload = {
        estado: normalizeTextValue(updates.estado) || 'pendiente',
        respuesta_admin: normalizeTextValue(updates.respuesta_admin),
        fecha_solucion: updates.estado === 'solucionada' ? new Date().toISOString() : null
    }

    const { data, error } = await supabase
        .from('buzon_sugerencias')
        .update(payload)
        .eq('id', id)
        .select('*, perfiles_usuarios(nombre)')
        .single()

    if (error) throw error
    return data
}

export async function deleteSuggestionAsStaff(id) {
    const { error } = await supabase
        .from('buzon_sugerencias')
        .delete()
        .eq('id', id)

    if (error) throw error
}

const ADMIN_QUEUE_CONFIG = {
    incidentes: {
        table: 'incidentes',
        select: '*, perfiles_usuarios(nombre)',
        orderField: 'fecha_creacion',
        validationField: 'estado_validacion',
        typeField: 'tipo_incidente',
        searchFields: ['descripcion_corta', 'zona_texto', 'tipo_incidente'],
        resolver: (rows) => resolveRecordImageUrls(rows, 'seguridad-fotos')
    },
    timos: {
        table: 'timos',
        select: '*, perfiles_usuarios(nombre)',
        orderField: 'fecha_creacion',
        validationField: 'estado_validacion',
        typeField: 'tipo_timo',
        searchFields: ['titulo', 'descripcion', 'zona_texto', 'tipo_timo'],
        resolver: (rows) => resolveRecordImageUrls(rows, 'timos-fotos')
    },
    mascotas: {
        table: 'animales_perdidos',
        select: '*, perfiles_usuarios(nombre)',
        orderField: 'created_at',
        statusField: 'encontrado',
        searchFields: ['nombre_animal', 'descripcion', 'zona_texto'],
        resolver: (rows) => resolveRecordImageUrls(rows, 'mascotas-fotos')
    },
    mercado: {
        table: 'anuncios_mercado',
        select: '*, perfiles_usuarios(nombre)',
        orderField: 'fecha_creacion',
        statusField: 'activo',
        typeField: 'tipo_operacion',
        searchFields: ['titulo', 'descripcion', 'zona_texto', 'categoria']
    },
    incidencias: {
        table: 'incidencias_publicas',
        select: '*, perfiles_usuarios(nombre)',
        orderField: 'fecha_creacion',
        validationField: 'estado_validacion',
        statusField: 'estado',
        typeField: 'tipo_incidencia',
        searchFields: ['descripcion', 'zona_texto', 'tipo_incidencia'],
        resolver: (rows) => resolveRecordImageUrls(rows, 'via-fotos')
    },
    sugerencias: {
        table: 'buzon_sugerencias',
        select: '*, perfiles_usuarios(nombre)',
        orderField: 'fecha_creacion',
        statusField: 'estado',
        typeField: 'tipo',
        searchFields: ['titulo', 'mensaje', 'respuesta_admin']
    }
}

export async function getAdminQueue({
    resource,
    search = '',
    validationState = '',
    status = '',
    type = '',
    ownerId = '',
    page = 1,
    pageSize = 12,
    withMeta = false
}) {
    const config = ADMIN_QUEUE_CONFIG[resource]

    if (!config) {
        throw new Error('Recurso de administración no soportado')
    }

    const normalizedSearch = search.trim()
    const pagination = getPaginationRange(page, pageSize)
    let query = supabase
        .from(config.table)
        .select(config.select, { count: 'exact' })
        .order(config.orderField, { ascending: false })
        .range(pagination.from, pagination.to)

    if (ownerId) {
        query = query.eq('usuario_id', ownerId)
    }

    if (config.validationField && validationState) {
        query = query.eq(config.validationField, validationState)
    }

    if (config.statusField && status !== '') {
        const normalizedStatus = status === 'true'
            ? true
            : status === 'false'
                ? false
                : status
        query = query.eq(config.statusField, normalizedStatus)
    }

    if (config.typeField && type) {
        query = query.eq(config.typeField, type)
    }

    const searchClause = buildPostgrestIlikeOrQuery(config.searchFields, normalizedSearch)
    if (searchClause) {
        query = query.or(searchClause)
    }

    const { data, error, count } = await query

    if (error) throw error

    let rows = data || []

    if (config.resolver) {
        rows = await config.resolver(rows)
    }

    if (withMeta) {
        return buildPaginatedResult(rows, count, pagination.page, pagination.pageSize)
    }

    return rows
}

export async function getAdminOverviewCounts() {
    const { data, error } = await supabase.rpc('get_admin_overview_counts')

    if (error) throw error

    return {
        incidentes: data?.incidentes || 0,
        incidencias: data?.incidencias || 0,
        timos: data?.timos || 0,
        mascotas: data?.mascotas || 0,
        mercado: data?.mercado || 0,
        sugerencias: data?.sugerencias || 0
    }
}

export async function getAdminUserActivity(userId) {
    const { data, error } = await supabase.rpc('get_admin_user_activity', {
        target_user_id: userId,
        limit_count: 20
    })

    if (error) throw error

    return {
        incidentes: data?.incidentes || [],
        incidenciasPublicas: data?.incidenciasPublicas || [],
        timos: data?.timos || [],
        mascotas: data?.mascotas || [],
        mercado: data?.mercado || [],
        sugerencias: data?.sugerencias || []
    }
}

export async function getAdminAuditTimeline({
    userId = null,
    resource = '',
    action = '',
    startDate = null,
    endDate = null,
    page = 1,
    pageSize = 12
} = {}) {
    const normalizedStartDate = startDate ? `${startDate}T00:00:00` : null
    const normalizedEndDate = endDate ? `${endDate}T23:59:59.999` : null
    const pagination = getPaginationRange(page, pageSize)

    const { data, error } = await supabase.rpc('get_admin_audit_timeline_paginated', {
        filter_user_id: userId,
        filter_resource: resource || null,
        filter_action: action || null,
        fecha_inicio: normalizedStartDate,
        fecha_fin: normalizedEndDate,
        page_number: pagination.page,
        page_size: pagination.pageSize
    })

    if (error) throw error

    return buildPaginatedResult(
        Array.isArray(data?.records) ? data.records : [],
        Number(data?.totalCount) || 0,
        pagination.page,
        pagination.pageSize
    )
}

export async function getDashboardStats() {
    const { data, error } = await supabase.rpc('get_dashboard_stats')

    if (error) {
        throw error
    }

    return {
        actividadMes: data?.actividadMes || 0,
        avisosVisiblesMes: data?.avisosVisiblesMes || 0,
        seguridadActivos: data?.seguridadActivos || 0,
        timosActivos: data?.timosActivos || 0,
        incidenciasAbiertas: data?.incidenciasAbiertas || 0,
        mascotasActivas: data?.mascotasActivas || 0,
        mercadoActivos: data?.mercadoActivos || 0
    }
}

export async function deleteCurrentUserAccount() {
    await performApiMutation('/api/account/delete')
}

export async function deleteUserAccountAsAdmin(userId) {
    const normalizedUserId = normalizeTextValue(userId)

    if (!normalizedUserId) {
        throw new Error('Debes indicar un usuario válido')
    }

    await performApiMutation(`/api/admin/users/${encodeURIComponent(normalizedUserId)}/delete`)
}

// =====================================================
// UPLOAD DE IMÁGENES
// =====================================================

export function validateImageFile(file) {
    return validateGeneralImageUpload(file)
}

export async function uploadImage(file, bucket, folder = '', { professionalContactId } = {}) {
    validateImageFile(file)

    // Comprimir imagen a WebP con una estrategia algo más conservadora
    // para mercado y agenda profesional, donde el detalle visual importa más.
    const options = getImageCompressionOptions(file, bucket)
    const { default: imageCompression } = await import('browser-image-compression')

    const compressedFile = await imageCompression(file, options)
    const finalMimeType = compressedFile?.type || 'image/webp'
    const finalExtension = getImageExtensionFromMimeType(finalMimeType)

    // Generar nombre único no predecible dentro de la carpeta del usuario
    const timestamp = Date.now()
    const randomId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2)
    const fileName = `${folder ? folder + '/' : ''}${timestamp}-${randomId}.${finalExtension}`

    const formData = new FormData()
    formData.append('bucket', bucket)
    if (professionalContactId) formData.append('professionalContactId', professionalContactId)
    formData.append('file', compressedFile, fileName.split('/').at(-1) || 'upload.webp')

    const response = await fetch('/api/storage/upload', {
        method: 'POST',
        credentials: 'same-origin',
        body: formData
    })
    const payload = await response.json().catch(() => null)

    if (!response.ok) {
        throw new Error(payload?.error || 'No se pudo subir la imagen')
    }

    return payload?.path || fileName
}

export async function deleteImages(bucket, references = [], { professionalContactId } = {}) {
    const storagePaths = getStoragePathsForBucket(bucket, references)
    if (storagePaths.length === 0) return

    await performApiMutation('/api/storage/delete', {
        body: JSON.stringify({
            bucket,
            paths: storagePaths,
            professionalContactId
        })
    })
}

export async function deleteImage(bucket, path) {
    await deleteImages(bucket, [path])
}

// =====================================================
// NOTIFICACIONES
// =====================================================

export async function getNotificationPreferences(userId) {
    const { data, error } = await supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle()

    if (error) throw error
    if (data) return data
    return ensureNotificationPreferencesExists(userId)
}

export async function ensureNotificationPreferencesExists(userId, prefs = {}) {
    const { data, error } = await supabase
        .from('notification_preferences')
        .upsert({
            user_id: userId,
            ...DEFAULT_NOTIFICATION_PREFERENCES,
            ...prefs,
            categorias_mercado: prefs.categorias_mercado || DEFAULT_NOTIFICATION_PREFERENCES.categorias_mercado,
            updated_at: new Date().toISOString()
        })
        .select()
        .single()

    if (error) throw error
    return data
}

export async function upsertNotificationPreferences(userId, prefs) {
    const { data, error } = await supabase
        .from('notification_preferences')
        .upsert({
            user_id: userId,
            ...prefs,
            updated_at: new Date().toISOString()
        })
        .select()
        .single()

    if (error) throw error
    return data
}

// =====================================================
// UTILIDADES
// =====================================================

export function onAuthStateChange(callback) {
    return supabase.auth.onAuthStateChange(callback)
}

export { supabase as supabaseClient }
