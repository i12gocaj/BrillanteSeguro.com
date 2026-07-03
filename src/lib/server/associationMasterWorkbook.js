import { buildAssociationMasterWorkbook } from '@/lib/server/associationExcel'
import { ASSOCIATION_STORAGE_BUCKETS, uploadStorageObject } from '@/lib/server/associationStorage'
import { listAssociationRequestsForStaff } from '@/lib/server/associationService'
import { createServiceRoleSupabaseClient } from '@/lib/server/supabaseAdmin'

export async function refreshAssociationMasterWorkbook(supabaseClient = null) {
    const supabase = supabaseClient || createServiceRoleSupabaseClient()
    const result = await listAssociationRequestsForStaff(supabase, {})
    const workbookBytes = buildAssociationMasterWorkbook(result.records)

    await uploadStorageObject(
        supabase,
        ASSOCIATION_STORAGE_BUCKETS.xlsx,
        'staff/master/inscripciones-asociacion.xlsx',
        workbookBytes,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )

    return {
        workbookBytes,
        totalCount: result.totalCount || 0
    }
}
