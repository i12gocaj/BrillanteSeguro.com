import { createServiceRoleSupabaseClient } from '@/lib/server/supabaseAdmin'

const BRIDGE_TABLE = 'association_autofirma_bridge'
const BRIDGE_TTL_MINUTES = 20

function buildExpirationIsoString() {
    return new Date(Date.now() + BRIDGE_TTL_MINUTES * 60 * 1000).toISOString()
}

export async function cleanupExpiredAutoFirmaBridgeEntries(client = null) {
    const supabase = client || createServiceRoleSupabaseClient()
    const now = new Date().toISOString()

    const { error } = await supabase
        .from(BRIDGE_TABLE)
        .delete()
        .lt('expires_at', now)

    if (error) throw error
}

export async function storeAutoFirmaBridgePayload({ id, payload, client = null }) {
    const normalizedId = String(id || '').trim()
    if (!normalizedId) {
        throw new Error('Identificador AutoFirma no válido')
    }

    const supabase = client || createServiceRoleSupabaseClient()
    await cleanupExpiredAutoFirmaBridgeEntries(supabase)

    const { error } = await supabase
        .from(BRIDGE_TABLE)
        .upsert({
            id: normalizedId,
            payload: String(payload || ''),
            expires_at: buildExpirationIsoString()
        }, {
            onConflict: 'id'
        })

    if (error) throw error
}

export async function getAutoFirmaBridgePayload(id, client = null) {
    const normalizedId = String(id || '').trim()
    if (!normalizedId) {
        return null
    }

    const supabase = client || createServiceRoleSupabaseClient()
    await cleanupExpiredAutoFirmaBridgeEntries(supabase)

    const { data, error } = await supabase
        .from(BRIDGE_TABLE)
        .select('payload, expires_at')
        .eq('id', normalizedId)
        .gt('expires_at', new Date().toISOString())
        .maybeSingle()

    if (error) throw error
    return data?.payload || null
}

export async function deleteAutoFirmaBridgePayload(id, client = null) {
    const normalizedId = String(id || '').trim()
    if (!normalizedId) return

    const supabase = client || createServiceRoleSupabaseClient()
    const { error } = await supabase
        .from(BRIDGE_TABLE)
        .delete()
        .eq('id', normalizedId)

    if (error) throw error
}
