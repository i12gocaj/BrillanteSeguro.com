import {
    processIncidentDigest,
    processMarketplaceNotifications,
    processInscriptionReminders
} from '@/lib/server/notificationProcessor'

function verifyCronSecret(request) {
    const cronSecret = process.env.CRON_SECRET
    if (!cronSecret) {
        return { ok: false, reason: 'CRON_SECRET not configured' }
    }

    const authHeader = request.headers.get('authorization') || ''
    const token = authHeader.replace(/^Bearer\s+/i, '')

    if (token !== cronSecret) {
        return { ok: false, reason: 'invalid token' }
    }

    return { ok: true }
}

export async function POST(request) {
    const auth = verifyCronSecret(request)
    if (!auth.ok) {
        return Response.json({ error: auth.reason }, { status: 401 })
    }

    const results = {}
    const errors = []

    // Process each notification type independently
    try {
        results.incidentDigest = await processIncidentDigest()
    } catch (err) {
        console.error('cron-notification-incidents-error', err)
        errors.push({ processor: 'incidentDigest', error: err.message })
    }

    try {
        results.marketplace = await processMarketplaceNotifications()
    } catch (err) {
        console.error('cron-notification-marketplace-error', err)
        errors.push({ processor: 'marketplace', error: err.message })
    }

    try {
        results.inscriptionReminders = await processInscriptionReminders()
    } catch (err) {
        console.error('cron-notification-inscription-error', err)
        errors.push({ processor: 'inscriptionReminders', error: err.message })
    }

    return Response.json({
        ok: errors.length === 0,
        timestamp: new Date().toISOString(),
        results,
        errors: errors.length > 0 ? errors : undefined
    })
}
