import { isValidEmail, isValidPhone } from '@/lib/utils'

export const ASSOCIATION_REQUEST_STEPS = [
    { id: 1, key: 'solicitante', label: 'Solicitante' },
    { id: 2, key: 'bancarios', label: 'Bancarios' },
    { id: 3, key: 'convivientes', label: 'Convivientes' },
    { id: 4, key: 'documentacion', label: 'Documentación' },
    { id: 5, key: 'firma', label: 'Firma' }
]

export const ASSOCIATION_REQUEST_STATE_LABELS = {
    borrador: 'Borrador',
    documentacion_completa: 'Documentación completa',
    firma_pendiente: 'Firma pendiente',
    firma_pendiente_reintento: 'Reintento de firma',
    enviada_pendiente_revision: 'Pendiente de revisión',
    aceptada: 'Aceptada'
}

export const ASSOCIATION_SIGNATURE_METHOD_LABELS = {
    certificado_local: 'Certificado / AutoFirma',
    firma_pantalla_reforzada: 'Firma manuscrita digital'
}

export const ASSOCIATION_DOCUMENT_TYPE_LABELS = {
    dni_anverso: 'DNI anverso',
    dni_reverso: 'DNI reverso',
    empadronamiento: 'Empadronamiento',
    otro: 'Otro'
}

export const ASSOCIATION_STATUTES_PDF_URL = '/forms/estatutos-asociacion-el-brillante.pdf'

export const ASSOCIATION_MAX_FILE_BYTES = 10 * 1024 * 1024
export const ASSOCIATION_MAX_FILE_BYTES_BY_TYPE = {
    dni_anverso: 3 * 1024 * 1024,
    dni_reverso: 3 * 1024 * 1024,
    empadronamiento: 5 * 1024 * 1024,
    otro: ASSOCIATION_MAX_FILE_BYTES
}
export const ASSOCIATION_FILE_ACCEPT = 'application/pdf,image/png,image/jpeg'
const ASSOCIATION_ALLOWED_FILE_TYPES_BY_TYPE = {
    dni_anverso: new Set([
        'application/pdf',
        'image/png',
        'image/jpeg'
    ]),
    dni_reverso: new Set([
        'application/pdf',
        'image/png',
        'image/jpeg'
    ]),
    empadronamiento: new Set([
        'application/pdf',
        'image/png',
        'image/jpeg'
    ]),
    otro: new Set([
        'application/pdf',
        'image/png',
        'image/jpeg'
    ])
}

export const ASSOCIATION_DEFAULT_CONVIVIENTE = {
    nombre_completo: '',
    dni_nif: '',
    relacion: ''
}

export function createEmptyAssociationRequest(user = null, profile = null) {
    return {
        id: null,
        estado: 'borrador',
        current_step: 1,
        nombre_completo: profile?.nombre || '',
        dni_nif: '',
        domicilio: profile?.direccion_aproximada || '',
        codigo_postal: '14012',
        localidad: 'Córdoba',
        telefono_principal: profile?.telefono || '',
        telefono_notificaciones: profile?.telefono || '',
        correo_electronico: user?.email || '',
        entidad_bancaria: '',
        iban: '',
        observaciones: '',
        lugar_firma: 'Córdoba',
        empadronamiento_requerido: false,
        acepta_estatutos: false,
        acepta_proteccion_datos: false,
        acepta_comunicaciones: false,
        acepta_imagenes: false,
        acepta_convivientes_mayores_edad: false,
        firma_metodo: '',
        firma_otp_sent_at: null,
        convivientes_count: 0,
        convivientes: [],
        documentos: []
    }
}

export function normalizeAssociationConvivientes(items = []) {
    return (Array.isArray(items) ? items : [])
        .map((item, index) => ({
            id: item?.id || null,
            solicitud_id: item?.solicitud_id || null,
            nombre_completo: String(item?.nombre_completo || '').trim(),
            dni_nif: String(item?.dni_nif || '').trim().toUpperCase(),
            relacion: String(item?.relacion || '').trim(),
            numero_socio: item?.numero_socio ?? null,
            orden: Number(item?.orden) || index + 1
        }))
        .sort((left, right) => left.orden - right.orden)
}

export function normalizeAssociationDraft(draft = {}, user = null, profile = null) {
    const base = createEmptyAssociationRequest(user, profile)
    const normalizedConvivientes = normalizeAssociationConvivientes(draft?.convivientes)
    const normalizedPhone = String(draft?.telefono_principal ?? base.telefono_principal).trim()
    const convivientesCount = Math.max(
        normalizedConvivientes.length,
        Math.max(0, Number(draft?.convivientes_count) || 0)
    )

    return {
        ...base,
        ...draft,
        current_step: Math.min(5, Math.max(1, Number(draft?.current_step) || 1)),
        nombre_completo: String(draft?.nombre_completo ?? base.nombre_completo).trim(),
        dni_nif: String(draft?.dni_nif || '').trim().toUpperCase(),
        domicilio: String(draft?.domicilio ?? base.domicilio).trim(),
        codigo_postal: String(draft?.codigo_postal ?? base.codigo_postal).trim(),
        localidad: String(draft?.localidad ?? base.localidad).trim(),
        telefono_principal: normalizedPhone,
        telefono_notificaciones: normalizedPhone,
        correo_electronico: String(user?.email || draft?.correo_electronico || base.correo_electronico).trim().toLowerCase(),
        entidad_bancaria: String(draft?.entidad_bancaria || '').trim(),
        iban: normalizeIban(draft?.iban || ''),
        observaciones: String(draft?.observaciones || '').trim(),
        lugar_firma: String(draft?.lugar_firma || base.lugar_firma).trim() || 'Córdoba',
        empadronamiento_requerido: Boolean(draft?.empadronamiento_requerido),
        acepta_estatutos: Boolean(draft?.acepta_estatutos),
        acepta_proteccion_datos: Boolean(draft?.acepta_proteccion_datos),
        acepta_comunicaciones: Boolean(draft?.acepta_comunicaciones),
        acepta_imagenes: Boolean(draft?.acepta_imagenes),
        acepta_convivientes_mayores_edad: Boolean(draft?.acepta_convivientes_mayores_edad),
        firma_metodo: String(draft?.firma_metodo || '').trim(),
        firma_otp_sent_at: draft?.firma_otp_sent_at || null,
        convivientes_count: convivientesCount,
        convivientes: normalizedConvivientes
    }
}

export function normalizeIban(value = '') {
    return String(value || '')
        .toUpperCase()
        .replace(/\s+/g, '')
        .trim()
}

export function maskIban(value = '') {
    const normalized = normalizeIban(value)
    if (normalized.length < 4) return normalized
    return `${normalized.slice(0, 4)} ${'*'.repeat(Math.max(0, normalized.length - 8))} ${normalized.slice(-4)}`
}

export function formatIban(value = '') {
    return normalizeIban(value).replace(/(.{4})/g, '$1 ').trim()
}

export function hasMinimumFullNameWords(value = '', minimumWords = 3) {
    return String(value || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .length >= minimumWords
}

function normalizeNameForComparison(value = '') {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()
}

export function isValidIban(value = '') {
    const normalized = normalizeIban(value)
    if (!/^[A-Z]{2}[0-9A-Z]{13,32}$/.test(normalized)) {
        return false
    }

    const rearranged = `${normalized.slice(4)}${normalized.slice(0, 4)}`
        .split('')
        .map((character) => {
            const code = character.charCodeAt(0)
            return code >= 65 && code <= 90 ? String(code - 55) : character
        })
        .join('')

    let remainder = 0
    for (const digit of rearranged) {
        remainder = (remainder * 10 + Number(digit)) % 97
    }

    return remainder === 1
}

function getDniControlLetter(number) {
    const letters = 'TRWAGMYFPDXBNJZSQVHLCKE'
    return letters[number % 23]
}

function isValidDniOrNie(value = '') {
    const normalized = String(value || '').trim().toUpperCase()

    if (/^\d{8}[A-Z]$/.test(normalized)) {
        return getDniControlLetter(Number(normalized.slice(0, 8))) === normalized.slice(-1)
    }

    if (/^[XYZ]\d{7}[A-Z]$/.test(normalized)) {
        const prefixMap = { X: '0', Y: '1', Z: '2' }
        const numericValue = Number(`${prefixMap[normalized[0]]}${normalized.slice(1, 8)}`)
        return getDniControlLetter(numericValue) === normalized.slice(-1)
    }

    return false
}

function isValidCif(value = '') {
    const normalized = String(value || '').trim().toUpperCase()
    if (!/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(normalized)) {
        return false
    }

    const digits = normalized
        .slice(1, 8)
        .split('')
        .map((character) => Number(character))

    const evenSum = digits
        .filter((_, index) => index % 2 === 1)
        .reduce((total, digit) => total + digit, 0)

    const oddSum = digits
        .filter((_, index) => index % 2 === 0)
        .reduce((total, digit) => {
            const doubled = digit * 2
            return total + Math.floor(doubled / 10) + (doubled % 10)
        }, 0)

    const total = evenSum + oddSum
    const controlDigit = (10 - (total % 10)) % 10
    const controlLetter = 'JABCDEFGHI'[controlDigit]
    const controlValue = normalized.slice(-1)

    if ('PQRSNW'.includes(normalized[0])) {
        return controlValue === controlLetter
    }

    if ('ABEH'.includes(normalized[0])) {
        return controlValue === String(controlDigit)
    }

    return controlValue === String(controlDigit) || controlValue === controlLetter
}

export function isValidSpanishDocumentId(value = '') {
    return isValidDniOrNie(value) || isValidCif(value)
}

export function validateAssociationDraft(draft, { requireDocuments = false, requireAdultDeclaration = true } = {}) {
    const nextDraft = normalizeAssociationDraft(draft)
    const errors = {}

    if (!nextDraft.nombre_completo) {
        errors.nombre_completo = 'Indica nombre y apellidos'
    } else if (!hasMinimumFullNameWords(nextDraft.nombre_completo, 3)) {
        errors.nombre_completo = 'Indica el nombre completo con al menos tres palabras'
    }

    if (!nextDraft.dni_nif) {
        errors.dni_nif = 'Indica DNI, NIE o NIF'
    } else if (!isValidSpanishDocumentId(nextDraft.dni_nif)) {
        errors.dni_nif = 'Indica un DNI, NIE o NIF válido'
    }

    if (!nextDraft.domicilio) {
        errors.domicilio = 'Indica la dirección completa'
    }

    if (!nextDraft.codigo_postal) {
        errors.codigo_postal = 'Indica el código postal'
    }

    if (!nextDraft.localidad) {
        errors.localidad = 'Indica la localidad'
    }

    if (!nextDraft.telefono_principal || !isValidPhone(nextDraft.telefono_principal)) {
        errors.telefono_principal = 'Indica un teléfono válido'
    }

    if (!nextDraft.correo_electronico || !isValidEmail(nextDraft.correo_electronico)) {
        errors.correo_electronico = 'El email de la cuenta no es válido'
    }

    if (!nextDraft.entidad_bancaria) {
        errors.entidad_bancaria = 'Indica la entidad bancaria'
    }

    if (!nextDraft.iban || !isValidIban(nextDraft.iban)) {
        errors.iban = 'Indica un IBAN válido'
    }

    if (!nextDraft.acepta_estatutos) {
        errors.acepta_estatutos = 'Debes leer y aceptar los estatutos de la asociación'
    }

    if (!nextDraft.acepta_proteccion_datos) {
        errors.acepta_proteccion_datos = 'Debes aceptar la política de protección de datos'
    }

    // La declaración solo tiene sentido si hay convivientes que declarar.
    // Si no hay convivientes, la afirmación "todos los convivientes son
    // mayores de edad" es vacuamente verdadera y exigirla bloquea injustamente
    // borradores sin acompañantes (incluidos los anteriores a la migración
    // 202604070001 que la introdujo con DEFAULT false).
    if (
        requireAdultDeclaration
        && nextDraft.convivientes_count > 0
        && !nextDraft.acepta_convivientes_mayores_edad
    ) {
        errors.acepta_convivientes_mayores_edad = 'Debes confirmar que todos los convivientes declarados son mayores de edad'
    }

    if (nextDraft.convivientes_count > nextDraft.convivientes.length) {
        errors.convivientes_count = 'Completa todos los convivientes añadidos o reduce su número'
    } else if (nextDraft.convivientes_count > 0) {
        const declaredConvivientes = nextDraft.convivientes.slice(0, nextDraft.convivientes_count)

        declaredConvivientes.forEach((item, index) => {
            const nameKey = `conviviente_${index}_nombre_completo`
            const documentKey = `conviviente_${index}_dni_nif`
            const relationKey = `conviviente_${index}_relacion`
            const isSameDocumentAsHolder = item?.dni_nif
                && nextDraft.dni_nif
                && item.dni_nif === nextDraft.dni_nif
            const isSameNameAsHolder = item?.nombre_completo
                && normalizeNameForComparison(item.nombre_completo) === normalizeNameForComparison(nextDraft.nombre_completo)

            if (!item?.nombre_completo) {
                errors[nameKey] = 'Indica el nombre completo del conviviente'
            } else if (isSameNameAsHolder && isSameDocumentAsHolder) {
                errors[nameKey] = 'No incluyas al titular como conviviente; añade solo personas adicionales'
            } else if (!hasMinimumFullNameWords(item.nombre_completo, 3)) {
                errors[nameKey] = 'Indica el nombre completo del conviviente con al menos tres palabras'
            }

            if (!item?.dni_nif) {
                errors[documentKey] = 'Indica el DNI/NIE/NIF del conviviente'
            } else if (isSameDocumentAsHolder) {
                errors[documentKey] = 'El DNI/NIE/NIF del conviviente no puede coincidir con el del titular'
            } else if (!isValidSpanishDocumentId(item.dni_nif)) {
                errors[documentKey] = 'Indica un DNI/NIE/NIF válido'
            }

            if (!item?.relacion) {
                errors[relationKey] = 'Indica la relación con el solicitante'
            }
        })

        if (!errors.convivientes_count && Object.keys(errors).some((key) => key.startsWith('conviviente_'))) {
            errors.convivientes_count = 'Completa nombre completo, DNI/NIE/NIF y relación de todos los convivientes declarados'
        }
    }

    if (requireDocuments) {
        const docs = Array.isArray(draft?.documentos) ? draft.documentos : []
        const hasDniFront = docs.some((item) => item?.tipo === 'dni_anverso')
        const hasDniBack = docs.some((item) => item?.tipo === 'dni_reverso')
        const hasEmpadronamiento = docs.some((item) => item?.tipo === 'empadronamiento')

        if (!hasDniFront) errors.dni_anverso = 'Sube el anverso del DNI'
        if (!hasDniBack) errors.dni_reverso = 'Sube el reverso del DNI'
        if (nextDraft.empadronamiento_requerido && !hasEmpadronamiento) {
            errors.empadronamiento = 'Sube el empadronamiento si el domicilio no coincide'
        }
    }

    return errors
}

export function getAssociationStatusTone(status) {
    switch (status) {
        case 'aceptada':
        case 'enviada_pendiente_revision':
            return 'success'
        case 'firma_pendiente_reintento':
            return 'warning'
        default:
            return 'info'
    }
}

export function getAssociationStepLabel(step) {
    return ASSOCIATION_REQUEST_STEPS.find((item) => item.id === step)?.label || `Paso ${step}`
}

export function getAssociationUploadLimitBytes(type = '') {
    return ASSOCIATION_MAX_FILE_BYTES_BY_TYPE[String(type || '').trim()] || ASSOCIATION_MAX_FILE_BYTES
}

export function getAssociationUploadAccept(type = '') {
    return ASSOCIATION_FILE_ACCEPT
}

function getAssociationAllowedFileTypes(type = '') {
    return ASSOCIATION_ALLOWED_FILE_TYPES_BY_TYPE[String(type || '').trim()] || ASSOCIATION_ALLOWED_FILE_TYPES_BY_TYPE.otro
}

export function getAssociationUploadRuleLabel(type = '') {
    const limitBytes = getAssociationUploadLimitBytes(type)
    const maxMb = Math.round(limitBytes / (1024 * 1024))

    switch (String(type || '').trim()) {
        case 'dni_anverso':
        case 'dni_reverso':
            return `Formatos permitidos: PDF, JPG, JPEG o PNG. Tamaño máximo: ${maxMb} MB.`
        case 'empadronamiento':
            return `Formatos permitidos: PDF, JPG, JPEG o PNG. Tamaño máximo: ${maxMb} MB.`
        default:
            return `Formatos permitidos: PDF, JPG, JPEG o PNG. Tamaño máximo: ${maxMb} MB.`
    }
}

export function validateAssociationUpload(file, type = '') {
    if (!file || typeof file !== 'object') {
        throw new Error('Selecciona un archivo válido')
    }

    if (!getAssociationAllowedFileTypes(type).has(file.type)) {
        if (type === 'dni_anverso' || type === 'dni_reverso') {
            throw new Error('Formato no permitido. Para el DNI usa PDF, JPG, JPEG o PNG.')
        }

        throw new Error('Formato no permitido. Usa PDF, JPG, JPEG o PNG.')
    }

    const maxBytes = getAssociationUploadLimitBytes(type)
    if (typeof file.size === 'number' && file.size > maxBytes) {
        throw new Error(`El archivo no puede superar ${Math.round(maxBytes / (1024 * 1024))}MB.`)
    }

    return file
}
