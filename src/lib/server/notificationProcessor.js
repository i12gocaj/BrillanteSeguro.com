import { createServiceRoleSupabaseClient } from '@/lib/server/supabaseAdmin'
import {
    sendNotificationEmail,
    buildIncidentDigestHtml,
    buildMarketplaceAlertHtml,
    buildInscriptionReminderHtml
} from '@/lib/server/notificationMail'

// ─── Helpers ───────────────────────────────────────

function getAdminSupabase() {
    return createServiceRoleSupabaseClient()
}

async function getUserEmail(supabase, userId) {
    const { data } = await supabase.auth.admin.getUserById(userId)
    return data?.user?.email || null
}

async function alreadySent(supabase, tipo, referenceId, userId) {
    const { count } = await supabase
        .from('notification_log')
        .select('id', { count: 'exact', head: true })
        .eq('tipo', tipo)
        .eq('reference_id', referenceId)
        .eq('user_id', userId)

    return (count || 0) > 0
}

async function logNotification(supabase, tipo, referenceId, userId) {
    await supabase
        .from('notification_log')
        .insert({ tipo, reference_id: referenceId, user_id: userId })
}

async function getNotificationWindowStart(supabase, tipo, fallbackHours = 72) {
    const fallbackDate = new Date(Date.now() - fallbackHours * 60 * 60 * 1000)
    const { data, error } = await supabase
        .from('notification_log')
        .select('sent_at')
        .eq('tipo', tipo)
        .order('sent_at', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (error) throw error

    return data?.sent_at || fallbackDate.toISOString()
}

// ─── 1. Incident Digest ───────────────────────────

export async function processIncidentDigest() {
    const supabase = getAdminSupabase()
    const since = await getNotificationWindowStart(supabase, 'incidentes_digest')

    // Fetch recent validated incidents
    const { data: incidents, error: incError } = await supabase
        .from('incidentes')
        .select('id, tipo_incidente, descripcion_corta, zona_texto, fecha_incidente_aproximada')
        .eq('estado_validacion', 'validado')
        .gt('fecha_creacion', since)
        .order('fecha_creacion', { ascending: false })
        .limit(20)

    if (incError) throw incError
    if (!incidents || incidents.length === 0) {
        return { type: 'incidentes_digest', sent: 0, reason: 'no new incidents' }
    }

    // Also check public incidents
    const { data: publicInc } = await supabase
        .from('incidencias_publicas')
        .select('id, tipo_incidencia, descripcion, zona_texto, fecha_creacion')
        .eq('estado_validacion', 'validado')
        .gt('fecha_creacion', since)
        .order('fecha_creacion', { ascending: false })
        .limit(10)

    // Merge into a single digest list
    const allIncidents = [
        ...incidents.map(i => ({
            ...i,
            source: 'seguridad'
        })),
        ...(publicInc || []).map(i => ({
            id: i.id,
            tipo_incidente: i.tipo_incidencia || 'publica',
            descripcion_corta: (i.descripcion || '').slice(0, 80),
            zona_texto: i.zona_texto,
            fecha_incidente_aproximada: i.fecha_creacion,
            source: 'publica'
        }))
    ]

    if (allIncidents.length === 0) {
        return { type: 'incidentes_digest', sent: 0, reason: 'no incidents after merge' }
    }

    // Use a synthetic reference ID for the digest batch (based on hour)
    const digestHour = new Date().toISOString().slice(0, 13) // "2026-03-24T21"
    const digestRefId = allIncidents[0].id // use first incident as reference

    // Get subscribed users
    const { data: prefs } = await supabase
        .from('notification_preferences')
        .select('user_id')
        .eq('notify_incidentes', true)

    if (!prefs || prefs.length === 0) {
        return { type: 'incidentes_digest', sent: 0, reason: 'no subscribers' }
    }

    const html = buildIncidentDigestHtml(allIncidents)
    let sent = 0

    for (const pref of prefs) {
        // Check if already sent this digest period to this user
        if (await alreadySent(supabase, 'incidentes_digest', digestRefId, pref.user_id)) {
            continue
        }

        const email = await getUserEmail(supabase, pref.user_id)
        if (!email) continue

        try {
            await sendNotificationEmail(
                email,
                `🔔 ${allIncidents.length} nuevas incidencias en el barrio`,
                html
            )
            await logNotification(supabase, 'incidentes_digest', digestRefId, pref.user_id)
            sent++
        } catch (emailError) {
            console.error(`notification-incident-digest-fail user=${pref.user_id}`, emailError.message)
        }
    }

    return { type: 'incidentes_digest', sent, total: prefs.length, incidents: allIncidents.length }
}

// ─── 2. Marketplace Notifications ─────────────────

export async function processMarketplaceNotifications() {
    const supabase = getAdminSupabase()
    const since = await getNotificationWindowStart(supabase, 'mercado_nuevo')

    // Fetch recent active marketplace items
    const { data: items, error: mktError } = await supabase
        .from('anuncios_mercado')
        .select('id, titulo, descripcion, precio, tipo_operacion, categoria')
        .eq('activo', true)
        .gt('fecha_creacion', since)
        .order('fecha_creacion', { ascending: false })
        .limit(20)

    if (mktError) throw mktError
    if (!items || items.length === 0) {
        return { type: 'mercado_nuevo', sent: 0, reason: 'no new items' }
    }

    // Get subscribed users with their category preferences
    const { data: prefs } = await supabase
        .from('notification_preferences')
        .select('user_id, categorias_mercado')
        .eq('notify_mercado', true)

    if (!prefs || prefs.length === 0) {
        return { type: 'mercado_nuevo', sent: 0, reason: 'no subscribers' }
    }

    let sent = 0

    for (const pref of prefs) {
        const userCategories = pref.categorias_mercado || []
        const hasFilter = userCategories.length > 0

        // Filter items by user's category preferences (if any)
        const matchingItems = hasFilter
            ? items.filter(item => userCategories.includes(item.categoria))
            : items

        if (matchingItems.length === 0) continue

        // Check if already notified for the first item in this batch
        const refId = matchingItems[0].id
        if (await alreadySent(supabase, 'mercado_nuevo', refId, pref.user_id)) {
            continue
        }

        const email = await getUserEmail(supabase, pref.user_id)
        if (!email) continue

        try {
            const html = buildMarketplaceAlertHtml(matchingItems)
            await sendNotificationEmail(
                email,
                `🛒 ${matchingItems.length} nuevo${matchingItems.length !== 1 ? 's' : ''} en el mercado vecinal`,
                html
            )
            await logNotification(supabase, 'mercado_nuevo', refId, pref.user_id)
            sent++
        } catch (emailError) {
            console.error(`notification-mercado-fail user=${pref.user_id}`, emailError.message)
        }
    }

    return { type: 'mercado_nuevo', sent, total: prefs.length, items: items.length }
}

// ─── 3. Inscription Reminders ─────────────────────

export async function processInscriptionReminders() {
    const supabase = getAdminSupabase()
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

    // Find draft inscriptions older than 24h that haven't been completed
    const { data: drafts, error: draftError } = await supabase
        .from('solicitudes_asociacion')
        .select('id, usuario_id, numero_expediente, updated_at')
        .eq('estado', 'borrador')
        .lt('updated_at', cutoff)
        .limit(50)

    if (draftError) throw draftError
    if (!drafts || drafts.length === 0) {
        return { type: 'inscripcion_reminder', sent: 0, reason: 'no stale drafts' }
    }

    let sent = 0

    for (const draft of drafts) {
        // Only send one reminder per inscription
        if (await alreadySent(supabase, 'inscripcion_reminder', draft.id, draft.usuario_id)) {
            continue
        }

        const email = await getUserEmail(supabase, draft.usuario_id)
        if (!email) continue

        try {
            const html = buildInscriptionReminderHtml(draft.numero_expediente || '—')
            await sendNotificationEmail(
                email,
                '📋 Tu inscripción en la asociación está pendiente',
                html
            )
            await logNotification(supabase, 'inscripcion_reminder', draft.id, draft.usuario_id)
            sent++
        } catch (emailError) {
            console.error(`notification-inscription-reminder-fail user=${draft.usuario_id}`, emailError.message)
        }
    }

    return { type: 'inscripcion_reminder', sent, drafts: drafts.length }
}

// ─── 3b. Broad reminder for every pending inscription ─────
// One-shot sweep that targets every solicitud whose state is NOT
// "aceptada" or "enviada_pendiente_revision" regardless of staleness.

const PENDING_REMINDER_STATES = [
    'borrador',
    'documentacion_completa',
    'firma_pendiente',
    'firma_pendiente_reintento'
]

export async function processAllPendingInscriptionReminders() {
    const supabase = getAdminSupabase()

    const { data: requests, error: requestError } = await supabase
        .from('solicitudes_asociacion')
        .select('id, usuario_id, numero_expediente, estado, correo_electronico')
        .in('estado', PENDING_REMINDER_STATES)

    if (requestError) throw requestError
    if (!requests || requests.length === 0) {
        return { type: 'inscripcion_reminder_broad', sent: 0, total: 0, reason: 'no pending inscriptions' }
    }

    let sent = 0
    let skipped = 0
    let failed = 0

    for (const request of requests) {
        if (await alreadySent(supabase, 'inscripcion_reminder_broad', request.id, request.usuario_id)) {
            skipped++
            continue
        }

        const email = (request.correo_electronico || '').trim()
            || await getUserEmail(supabase, request.usuario_id)

        if (!email) {
            skipped++
            continue
        }

        try {
            const html = buildInscriptionReminderHtml(request.numero_expediente || '—')
            await sendNotificationEmail(
                email,
                '📋 Tu inscripción en la asociación está pendiente',
                html
            )
            await logNotification(supabase, 'inscripcion_reminder_broad', request.id, request.usuario_id)
            sent++
        } catch (emailError) {
            failed++
            console.error(`notification-inscription-reminder-broad-fail user=${request.usuario_id}`, emailError.message)
        }
    }

    return {
        type: 'inscripcion_reminder_broad',
        total: requests.length,
        sent,
        skipped,
        failed
    }
}
