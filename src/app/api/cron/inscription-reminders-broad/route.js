import { processAllPendingInscriptionReminders } from '@/lib/server/notificationProcessor'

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

    try {
        const result = await processAllPendingInscriptionReminders()
        return Response.json({
            ok: true,
            timestamp: new Date().toISOString(),
            result
        })
    } catch (err) {
        console.error('cron-broad-inscription-reminders-error', err)
        return Response.json({ ok: false, error: err.message }, { status: 500 })
    }
}
