import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const ADMIN_CLIENT_CACHE_KEY = '__brillanteSeguroSupabaseAdminClient__'

function ensureAdminConfig() {
    if (!supabaseUrl || !serviceRoleKey) {
        throw new Error('Configura SUPABASE_SERVICE_ROLE_KEY para las operaciones server-side de asociación')
    }
}

export function createServiceRoleSupabaseClient() {
    ensureAdminConfig()

    if (!globalThis[ADMIN_CLIENT_CACHE_KEY]) {
        globalThis[ADMIN_CLIENT_CACHE_KEY] = createClient(supabaseUrl, serviceRoleKey, {
            auth: {
                persistSession: false,
                autoRefreshToken: false
            }
        })
    }

    return globalThis[ADMIN_CLIENT_CACHE_KEY]
}
