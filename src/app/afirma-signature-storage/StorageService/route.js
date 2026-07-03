import { NextResponse } from 'next/server'
import { storeAutoFirmaBridgePayload } from '@/lib/server/associationAutofirmaBridge'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BRIDGE_ID_LENGTH = 64
const MAX_BRIDGE_PAYLOAD_LENGTH = 10 * 1024 * 1024
const BRIDGE_ID_PATTERN = /^[A-Za-z0-9_-]{20,64}$/

function buildPlainResponse(body, status = 200) {
    return new NextResponse(body, {
        status,
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
        }
    })
}

function safeDecodeComponent(value, { preservePlus = false } = {}) {
    const normalized = preservePlus ? value : value.replace(/\+/g, ' ')

    try {
        return decodeURIComponent(normalized)
    } catch {
        return normalized
    }
}

function parseAutoFirmaBody(bodyText) {
    const entries = new Map()
    const raw = String(bodyText || '').trim()

    for (const chunk of raw.split('&')) {
        if (!chunk) continue
        const separatorIndex = chunk.indexOf('=')
        const rawKey = separatorIndex >= 0 ? chunk.slice(0, separatorIndex) : chunk
        const rawValue = separatorIndex >= 0 ? chunk.slice(separatorIndex + 1) : ''
        const key = safeDecodeComponent(rawKey)
        const preservePlus = key === 'dat'
        entries.set(key, safeDecodeComponent(rawValue, { preservePlus }))
    }

    return {
        get(key) {
            return entries.get(key) || ''
        }
    }
}

function validateBridgeId(id) {
    const normalizedId = String(id || '').trim()

    if (!normalizedId || normalizedId.length > MAX_BRIDGE_ID_LENGTH || !BRIDGE_ID_PATTERN.test(normalizedId)) {
        throw new Error('Identificador AutoFirma no válido')
    }

    return normalizedId
}

function validateBridgePayload(payload) {
    const normalizedPayload = String(payload || '')

    if (!normalizedPayload || normalizedPayload.length > MAX_BRIDGE_PAYLOAD_LENGTH) {
        throw new Error('Carga AutoFirma no válida')
    }

    return normalizedPayload
}

export function OPTIONS() {
    return buildPlainResponse('', 204)
}

export function GET(request) {
    const url = new URL(request.url)
    const operation = url.searchParams.get('op') || ''

    if (operation === 'check') {
        return buildPlainResponse('OK')
    }

    return buildPlainResponse('ERR-00:=Operación no soportada', 400)
}

export async function POST(request) {
    try {
        const params = parseAutoFirmaBody(await request.text())
        const operation = params.get('op') || ''

        if (operation !== 'put') {
            return buildPlainResponse('ERR-00:=Operación no soportada', 400)
        }

        const id = validateBridgeId(params.get('id') || '')
        const payload = validateBridgePayload(params.get('dat') || '')

        await storeAutoFirmaBridgePayload({
            id,
            payload
        })

        return buildPlainResponse('OK')
    } catch (error) {
        return buildPlainResponse('ERR-00:=No se pudo almacenar la operación AutoFirma', 500)
    }
}
