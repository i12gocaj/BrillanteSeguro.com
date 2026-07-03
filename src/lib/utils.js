// Utilidades generales para brillanteseguro.es

// Formateo de fechas en español
export function formatDate(date, options = {}) {
    const defaultOptions = {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    }
    return new Date(date).toLocaleDateString('es-ES', { ...defaultOptions, ...options })
}

export function formatDateShort(date) {
    return new Date(date).toLocaleDateString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    })
}

export function formatTimeAgo(date) {
    const seconds = Math.floor((new Date() - new Date(date)) / 1000)

    const intervals = {
        año: 31536000,
        mes: 2592000,
        semana: 604800,
        día: 86400,
        hora: 3600,
        minuto: 60
    }

    for (const [unit, secondsInUnit] of Object.entries(intervals)) {
        const interval = Math.floor(seconds / secondsInUnit)
        if (interval >= 1) {
            const plural = interval > 1 ? (unit === 'mes' ? 'es' : 's') : ''
            return `hace ${interval} ${unit}${plural}`
        }
    }

    return 'hace un momento'
}

// Listas de tipos para filtrado por categoría
export const TIPOS_SEGURIDAD = [
    'robo_vivienda',
    'robo_garaje_trastero',
    'robo_vehiculo',
    'intento_robo',
    'presencia_sospechosa'
]

export const TIPOS_VIA_PUBLICA = [
    'farola_fundida',
    'acera_peligrosa',
    'cristal_roto',
    'mobiliario_urbano_roto',
    'basura',
    'publica',
    'otra'
]

// Etiquetas legibles para enums
export const TIPO_INCIDENTE_LABELS = {
    // Seguridad
    robo_vivienda: 'Robo en vivienda',
    robo_garaje_trastero: 'Robo en garaje/trastero',
    robo_vehiculo: 'Robo de vehículo',
    intento_robo: 'Intento de robo',
    timo: 'Timo',
    presencia_sospechosa: 'Presencia sospechosa',

    // Vía pública
    farola_fundida: 'Farola fundida',
    acera_peligrosa: 'Acera peligrosa',
    cristal_roto: 'Carretera defectuosa',
    mobiliario_urbano_roto: 'Mobiliario urbano roto',
    basura: 'Basura / Limpieza',
    publica: 'Incidencia pública',
    otra: 'Otra'
}

export const FRANJA_HORARIA_LABELS = {
    mañana: 'Mañana (6:00-12:00)',
    tarde: 'Tarde (12:00-20:00)',
    noche: 'Noche (20:00-00:00)',
    madrugada: 'Madrugada (00:00-6:00)'
}

export const TIPO_TIMO_LABELS = {
    falso_tecnico: 'Falso técnico',
    llamada_telefonica: 'Telefonillo',
    phishing_papel: 'Phishing/carta',
    vendedor_puerta: 'Vendedor puerta a puerta',
    otro: 'Otro'
}

export const TIPO_INCIDENCIA_LABELS = {
    farola_fundida: 'Farola fundida',
    acera_peligrosa: 'Acera peligrosa',
    cristal_roto: 'Carretera defectuosa',
    mobiliario_urbano_roto: 'Mobiliario urbano roto',
    otra: 'Otra'
}

export const ESTADO_INCIDENCIA_LABELS = {
    abierta: 'Abierta',
    en_curso: 'En curso',
    solucionada: 'Solucionada'
}

export const TIPO_OPERACION_LABELS = {
    venta: 'Venta',
    alquiler: 'Alquiler',
    prestamo: 'Préstamo'
}

export const ESTADO_PUBLICACION_MERCADO_LABELS = {
    disponible: 'Disponible',
    reservado: 'Reservado',
    vendido: 'Vendido',
    devuelto: 'Prestado devuelto'
}

export const CATEGORIA_MERCADO_LABELS = {
    hogar: 'Hogar',
    herramientas: 'Herramientas',
    deporte: 'Deporte',
    seguridad: 'Seguridad',
    otros: 'Otros'
}

export const CATEGORIA_PROFESIONAL_LABELS = {
    seguridad: 'Seguridad',
    reformas: 'Reformas',
    jardineria: 'Jardinería',
    limpieza: 'Limpieza',
    cuidados: 'Cuidados',
    tecnologia: 'Tecnología',
    asesoria: 'Asesoría',
    otros: 'Otros'
}

export const TIPO_CONTACTO_PROFESIONAL_LABELS = {
    propio: 'Servicio propio',
    recomendado: 'Recomendación vecinal'
}

export const MAX_ACTIVE_MARKETPLACE_ITEMS = 3
export const MAX_PROFESSIONAL_CONTACTS_PER_USER = 5
export const HOME_TUTORIAL_VERSION = 1

export const NIVEL_EXPOSICION_LABELS = {
    bajo: 'Bajo',
    medio: 'Medio',
    alto: 'Alto'
}

export const ESTADO_VALIDACION_LABELS = {
    pendiente: 'Pendiente',
    validado: 'Validado',
    rechazado: 'Rechazado'
}

export const AUDIT_ACTION_LABELS = {
    created: 'Creación',
    updated: 'Edición',
    deleted: 'Borrado',
    moderated: 'Moderación',
    visibility_changed: 'Cambio de visibilidad',
    status_changed: 'Cambio de estado',
    role_changed: 'Cambio de rol',
    submitted: 'Envío'
}

export const AUDIT_TARGET_LABELS = {
    incidentes: 'Seguridad',
    incidencias_publicas: 'Vía pública',
    timos: 'Timos',
    animales_perdidos: 'Mascotas',
    anuncios_mercado: 'Mercado',
    contactos_profesionales: 'Profesionales',
    buzon_sugerencias: 'Buzón',
    checklist_respuestas: 'Checklist',
    perfiles_usuarios: 'Usuarios'
}

// Colores simplificados: Rojo (Seguridad) y Amarillo (Vía Pública)
export const TIPO_INCIDENTE_COLORS = {
    // Seguridad -> ROJO
    robo_vivienda: '#ef4444',
    robo_garaje_trastero: '#ef4444',
    robo_vehiculo: '#ef4444',
    intento_robo: '#ef4444',
    presencia_sospechosa: '#ef4444',

    // Timos -> VERDE
    timo: '#22c55e',

    // Mascotas perdidas -> MORADO
    mascota: '#a855f7',

    // Vía pública -> AMARILLO
    farola_fundida: '#facc15',
    acera_peligrosa: '#facc15',
    cristal_roto: '#facc15',
    mobiliario_urbano_roto: '#facc15',
    basura: '#facc15',
    publica: '#facc15',
    otra: '#facc15'
}

// Iconos SVG para los tipos de incidente e incidencia pública
export const TIPO_INCIDENTE_ICONS = {
    // Seguridad
    robo_vivienda: '🏠',
    robo_garaje_trastero: '🚗',
    robo_vehiculo: '🚙',
    intento_robo: '⚠️',
    presencia_sospechosa: '👀',

    // Timos
    timo: '🎭',

    // Mascotas
    mascota: '🐾',

    // Vía pública
    farola_fundida: '💡',
    acera_peligrosa: '🚧',
    cristal_roto: '🛣️',
    mobiliario_urbano_roto: '🪑',
    basura: '🗑️',
    publica: '🔧'
}

// Formateo de precios
export function formatPrice(price) {
    if (price === null || price === undefined || Number(price) === 0) return 'Gratis'
    return new Intl.NumberFormat('es-ES', {
        style: 'currency',
        currency: 'EUR'
    }).format(price)
}

// Validación de email
export function isValidEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return re.test(email)
}

// Validación de teléfono español
export function isValidPhone(phone) {
    const re = /^(\+34)?[6789]\d{8}$/
    return re.test(phone.replace(/\s/g, ''))
}

// Truncar texto
export function truncateText(text, maxLength = 100) {
    if (!text || text.length <= maxLength) return text
    return text.substring(0, maxLength) + '...'
}

export function getMarketplacePublicationLabel(status, operation) {
    if (status === 'devuelto' && operation !== 'prestamo') {
        return 'Devuelto'
    }

    return ESTADO_PUBLICACION_MERCADO_LABELS[status] || ESTADO_PUBLICACION_MERCADO_LABELS.disponible
}

export function getMarketplacePublicationOptions(operation) {
    const baseOptions = [
        { value: 'disponible', label: ESTADO_PUBLICACION_MERCADO_LABELS.disponible },
        { value: 'reservado', label: ESTADO_PUBLICACION_MERCADO_LABELS.reservado }
    ]

    if (operation === 'prestamo') {
        return [
            ...baseOptions,
            { value: 'devuelto', label: ESTADO_PUBLICACION_MERCADO_LABELS.devuelto }
        ]
    }

    return [
        ...baseOptions,
        { value: 'vendido', label: ESTADO_PUBLICACION_MERCADO_LABELS.vendido }
    ]
}

export function maskPhoneNumber(phone) {
    const digits = String(phone || '').replace(/\D/g, '')
    if (!digits) return ''
    if (digits.length <= 4) return '••••'
    return `${digits.slice(0, 3)} ••• •• ${digits.slice(-2)}`
}

export function maskEmail(email) {
    const normalizedEmail = String(email || '').trim()
    if (!normalizedEmail.includes('@')) return ''

    const [localPart, domain] = normalizedEmail.split('@')
    if (!localPart || !domain) return ''

    const visibleLocal = localPart.length <= 2
        ? `${localPart.charAt(0) || ''}•`
        : `${localPart.slice(0, 2)}•••`

    return `${visibleLocal}@${domain}`
}

const PUBLIC_ZONE_STREET_HINT_RE = /^(?:c\/|calle|av(?:da)?\.?|avenida|paseo|plaza|camino|carretera|glorieta|pasaje|traves(?:ia|ía)|ronda|cuesta|urbanizaci(?:on|ón)|bulevar)(?=\s|$)/i
const PUBLIC_ZONE_DETAIL_TOKEN_RE = /^(?:n(?:[º°o]|um(?:ero)?)?\.?|portal|bloque|blq|escalera|esc|piso|planta|pta|puerta|bajo|local|izq|izqda|izquierda|dcha|derecha|sn|s\/n|km)$/i
const PUBLIC_ZONE_DETAIL_VALUE_RE = /^n(?:[º°o]|um(?:ero)?)?\.?\d+[A-Za-zºª/-]*$/i
const PUBLIC_ZONE_HOUSE_NUMBER_RE = /^\d+[A-Za-zºª/-]*$/
const PUBLIC_ZONE_DETAIL_SEGMENT_RE = /^(?:\d+[A-Za-zºª/-]*|n(?:[º°o]|um(?:ero)?)?\.?\s*\d+|portal\b|bloque\b|blq\b|escalera\b|esc\b|piso\b|planta\b|pta\b|puerta\b|bajo\b|local\b|izq(?:da|uierda)?\b|dcha\b|derecha\b|sn\b|s\/n\b|km\b)/i

export function sanitizePublicZoneText(value) {
    const normalizedValue = String(value || '')
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .replace(/\s*,\s*/g, ', ')
        .trim()

    if (!normalizedValue) return ''

    const segments = normalizedValue.split(',').map(segment => segment.trim()).filter(Boolean)
    const [primarySegment, ...secondarySegments] = segments
    const primaryTokens = primarySegment.split(' ')
    const shouldTrimNumbers = (
        PUBLIC_ZONE_STREET_HINT_RE.test(primarySegment)
        || primaryTokens.some((token) => PUBLIC_ZONE_DETAIL_TOKEN_RE.test(token.replace(/[.,;:]+$/g, '')))
    )

    const keptTokens = []

    for (const [index, token] of primaryTokens.entries()) {
        const cleanedToken = token.replace(/^[,;:]+|[,;:]+$/g, '')
        if (!cleanedToken) continue

        if (PUBLIC_ZONE_DETAIL_TOKEN_RE.test(cleanedToken) || PUBLIC_ZONE_DETAIL_VALUE_RE.test(cleanedToken)) break
        if (
            shouldTrimNumbers
            && PUBLIC_ZONE_HOUSE_NUMBER_RE.test(cleanedToken)
            && index >= primaryTokens.length - 2
        ) {
            break
        }
        if (/^\d{5}$/.test(cleanedToken)) break

        keptTokens.push(cleanedToken)
    }

    const sanitizedPrimary = keptTokens.join(' ').trim() || primarySegment
    const sanitizedSecondary = secondarySegments.filter(
        (segment) => !PUBLIC_ZONE_DETAIL_SEGMENT_RE.test(segment)
    )

    return [sanitizedPrimary, ...sanitizedSecondary].join(', ').trim()
}

export function getSearchParamValue(searchParams, key) {
    const value = searchParams?.[key]
    return Array.isArray(value) ? value[0] : value
}

// Generar slug de texto
export function slugify(text) {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '')
}

// Debounce para búsquedas
export function debounce(func, wait) {
    let timeout
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout)
            func(...args)
        }
        clearTimeout(timeout)
        timeout = setTimeout(later, wait)
    }
}

// Calcular nivel de exposición basado en respuestas del checklist
export function calcularNivelExposicion(respuestas) {
    let puntuacion = 0
    const totalPreguntas = Object.keys(respuestas).length

    // Cada respuesta negativa suma puntos de exposición
    for (const [pregunta, respuesta] of Object.entries(respuestas)) {
        if (respuesta === false || respuesta === 'no') {
            puntuacion++
        }
    }

    const porcentajeRiesgo = (puntuacion / totalPreguntas) * 100

    if (porcentajeRiesgo <= 30) return 'bajo'
    if (porcentajeRiesgo <= 60) return 'medio'
    return 'alto'
}

// Coordenadas por defecto (El Brillante/Patriarca - Córdoba, España)
export const DEFAULT_COORDS = {
    lat: parseFloat(process.env.NEXT_PUBLIC_DEFAULT_LAT) || 37.9098,
    lng: parseFloat(process.env.NEXT_PUBLIC_DEFAULT_LNG) || -4.7995,
    zoom: parseFloat(process.env.NEXT_PUBLIC_DEFAULT_ZOOM) || 14
}

// Límites del mapa (zona norte de Córdoba - El Brillante/Patriarca/Sierra)
export const MAP_BOUNDS = {
    southWest: [37.88, -4.82],  // Esquina suroeste
    northEast: [37.94, -4.72]   // Esquina noreste
}

// Obtener ubicación actual del usuario
export function getCurrentPosition() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error('Geolocalización no soportada'))
            return
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                resolve({
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                })
            },
            (error) => {
                reject(error)
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            }
        )
    })
}

export function getLoginRedirectUrl(nextPath = '') {
    const normalized = typeof nextPath === 'string' ? nextPath.trim() : ''

    if (!normalized || normalized === '/login' || normalized.startsWith('/login?')) {
        return '/login?reason=auth'
    }

    const safePath = normalized.startsWith('/') ? normalized : `/${normalized}`
    return `/login?reason=auth&next=${encodeURIComponent(safePath)}`
}

export function getCurrentAppPath() {
    if (typeof window === 'undefined') return '/'
    return `${window.location.pathname}${window.location.search || ''}`
}

export function getAppBaseUrl() {
    if (typeof window !== 'undefined' && window.location?.origin) {
        return window.location.origin
    }

    const configuredUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://brillanteseguro.es'
    return configuredUrl.replace(/\/+$/, '')
}

export function buildAbsoluteAppUrl(path = '/') {
    const normalizedPath = typeof path === 'string' && path.startsWith('/') ? path : `/${path || ''}`
    return `${getAppBaseUrl()}${normalizedPath}`
}

export function getNextDayDateString(dateString) {
    if (!dateString) return null

    const [year, month, day] = dateString.split('-').map(Number)
    if (!year || !month || !day) return null

    const nextDay = new Date(Date.UTC(year, month - 1, day))
    nextDay.setUTCDate(nextDay.getUTCDate() + 1)

    return nextDay.toISOString().split('T')[0]
}

// Classnames helper (similar a classnames/clsx)
export function cn(...classes) {
    return classes.filter(Boolean).join(' ')
}
