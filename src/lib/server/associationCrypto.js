const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

let cachedCryptoKeyPromise = null

function toUint8Array(value) {
    if (value instanceof Uint8Array) return value
    if (value instanceof ArrayBuffer) return new Uint8Array(value)
    if (ArrayBuffer.isView(value)) {
        return new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
    }

    return textEncoder.encode(String(value || ''))
}

function toBase64(value) {
    return Buffer.from(toUint8Array(value)).toString('base64')
}

function fromBase64(value) {
    return new Uint8Array(Buffer.from(String(value || ''), 'base64'))
}

function getAssociationSecret() {
    const configuredSecret = process.env.ASSOCIATION_CRYPTO_SECRET || process.env.FORM_ENCRYPTION_KEY || ''

    if (configuredSecret) {
        return configuredSecret
    }

    if (process.env.NODE_ENV !== 'production') {
        return 'dev-only-association-secret-change-me'
    }

    throw new Error('Configura ASSOCIATION_CRYPTO_SECRET o FORM_ENCRYPTION_KEY')
}

async function getCryptoKey() {
    if (!cachedCryptoKeyPromise) {
        cachedCryptoKeyPromise = crypto.subtle.importKey(
            'raw',
            await crypto.subtle.digest('SHA-256', textEncoder.encode(getAssociationSecret())),
            { name: 'AES-GCM' },
            false,
            ['encrypt', 'decrypt']
        )
    }

    return cachedCryptoKeyPromise
}

export async function sha256Hex(value) {
    const digest = await crypto.subtle.digest('SHA-256', toUint8Array(value))
    return Buffer.from(digest).toString('hex')
}

export async function sha256Base64(value) {
    const digest = await crypto.subtle.digest('SHA-256', toUint8Array(value))
    return toBase64(digest)
}

export async function encryptSensitiveValue(value) {
    const normalized = String(value || '').trim()
    if (!normalized) return null

    const key = await getCryptoKey()
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const encrypted = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        textEncoder.encode(normalized)
    )

    return `${toBase64(iv)}.${toBase64(encrypted)}`
}

export async function decryptSensitiveValue(payload) {
    const normalized = String(payload || '').trim()
    if (!normalized) return ''

    const [ivBase64, dataBase64] = normalized.split('.')
    if (!ivBase64 || !dataBase64) {
        throw new Error('Valor cifrado inválido')
    }

    const key = await getCryptoKey()
    const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: fromBase64(ivBase64) },
        key,
        fromBase64(dataBase64)
    )

    return textDecoder.decode(decrypted)
}

export function createOtpCode() {
    const min = 100000
    const range = 900000
    const maxUint32 = 0x100000000
    const biasLimit = maxUint32 - (maxUint32 % range)
    const randomBuffer = new Uint32Array(1)

    let candidate = 0
    do {
        crypto.getRandomValues(randomBuffer)
        candidate = randomBuffer[0]
    } while (candidate >= biasLimit)

    return String(min + (candidate % range))
}

export async function hashOtpForRequest(requestId, otpCode) {
    return sha256Hex(`${String(requestId || '')}:${String(otpCode || '')}:${getAssociationSecret()}`)
}

export async function hashSessionFingerprint(input) {
    return sha256Hex(String(input || ''))
}
