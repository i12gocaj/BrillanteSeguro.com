import { getUserRoleForServerSession } from './supabaseServer'

export async function getProfessionalStorageOwner(supabase, userId, contactId) {
    if (await getUserRoleForServerSession(userId, supabase) !== 'administrador_barrio') return null

    const { data, error } = await supabase
        .from('contactos_profesionales')
        .select('usuario_id')
        .eq('id', contactId)
        .maybeSingle()

    if (error) throw error
    return data?.usuario_id || null
}
