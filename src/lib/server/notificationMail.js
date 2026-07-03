import { Resend } from 'resend'

function getMailSender() {
    const apiKey = process.env.RESEND_API_KEY || process.env.MAIL_API_KEY || ''
    const from = process.env.MAIL_FROM || 'Brillante Seguro <contacto@example.com>'

    if (!apiKey) {
        return { enabled: false, from, client: null }
    }

    return { enabled: true, from, client: new Resend(apiKey) }
}

function buildMailError(error) {
    const message = error?.message || 'No se pudo enviar el correo'
    const mailError = new Error(message)
    mailError.name = error?.name || 'MailDeliveryError'
    mailError.statusCode = error?.statusCode ?? null
    return mailError
}

async function sendNotificationEmail(to, subject, html) {
    const sender = getMailSender()

    if (!sender.enabled) {
        console.info('notification-email-dev-skip', { to, subject })
        return { delivered: false, debug: true }
    }

    const result = await sender.client.emails.send({
        from: sender.from,
        to,
        subject,
        html
    })

    if (result?.error) {
        throw buildMailError(result.error)
    }

    return {
        delivered: true,
        debug: false,
        messageId: result?.data?.id || null
    }
}

const LAYOUT_HEAD = `
<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:560px;margin:0 auto;background:#1a1a2e;color:#e0e0e0;border-radius:12px;overflow:hidden">
<div style="height:4px;background:linear-gradient(90deg,#6366f1,#a855f7)"></div>
<div style="padding:28px 24px">
`

const LAYOUT_FOOT = `
<hr style="border:none;border-top:1px solid #333;margin:24px 0 16px"/>
<p style="font-size:11px;color:#888;line-height:1.5">
Recibes este email porque tienes activadas las notificaciones en
<a href="https://brillanteseguro.es/perfil" style="color:#a78bfa;text-decoration:none">brillanteseguro.es</a>.
Puedes desactivarlas en cualquier momento desde tu perfil.
</p>
</div></div>
`

export function buildIncidentDigestHtml(incidents) {
    const rows = incidents.slice(0, 10).map(inc => {
        const tipo = inc.tipo_incidente || 'otro'
        const fecha = inc.fecha_incidente_aproximada
            ? new Date(inc.fecha_incidente_aproximada).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
            : ''
        const zona = inc.zona_texto || ''
        const desc = (inc.descripcion_corta || 'Sin descripción').slice(0, 80)

        return `
        <tr>
            <td style="padding:10px 0;border-bottom:1px solid #2a2a3e">
                <span style="display:inline-block;background:#6366f120;color:#a5b4fc;font-size:11px;padding:2px 8px;border-radius:999px;margin-bottom:4px">${tipo}</span>
                <p style="margin:4px 0 2px;font-size:14px;color:#e0e0e0">${desc}</p>
                <p style="margin:0;font-size:12px;color:#888">${fecha}${zona ? ' · ' + zona : ''}</p>
            </td>
        </tr>`
    }).join('')

    const extra = incidents.length > 10 ? `<p style="color:#888;font-size:12px">y ${incidents.length - 10} más…</p>` : ''

    return `${LAYOUT_HEAD}
    <h2 style="color:#fff;font-size:18px;margin:0 0 4px">🔔 Nuevas incidencias en el barrio</h2>
    <p style="color:#aaa;font-size:13px;margin:0 0 20px">Resumen de las últimas horas</p>
    <table style="width:100%;border-collapse:collapse">${rows}</table>
    ${extra}
    <div style="text-align:center;margin-top:20px">
        <a href="https://brillanteseguro.es/incidentes" style="display:inline-block;background:#6366f1;color:#fff;padding:10px 24px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600">Ver todo en la web</a>
    </div>
    ${LAYOUT_FOOT}`
}

export function buildMarketplaceAlertHtml(items) {
    const rows = items.slice(0, 8).map(item => {
        const precio = item.tipo_operacion === 'prestamo' ? 'Préstamo' : item.precio ? `${item.precio} €` : ''
        const titulo = (item.titulo || '').slice(0, 60)

        return `
        <tr>
            <td style="padding:10px 0;border-bottom:1px solid #2a2a3e">
                <p style="margin:0 0 2px;font-size:14px;color:#e0e0e0;font-weight:600">${titulo}</p>
                <span style="font-size:13px;color:#a78bfa;font-weight:600">${precio}</span>
            </td>
        </tr>`
    }).join('')

    return `${LAYOUT_HEAD}
    <h2 style="color:#fff;font-size:18px;margin:0 0 4px">🛒 Novedades en el mercado vecinal</h2>
    <p style="color:#aaa;font-size:13px;margin:0 0 20px">Nuevos anuncios que pueden interesarte</p>
    <table style="width:100%;border-collapse:collapse">${rows}</table>
    <div style="text-align:center;margin-top:20px">
        <a href="https://brillanteseguro.es/mercado" style="display:inline-block;background:#a855f7;color:#fff;padding:10px 24px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600">Explorar mercado</a>
    </div>
    ${LAYOUT_FOOT}`
}

export function buildInscriptionReminderHtml(requestNumber) {
    return `${LAYOUT_HEAD}
    <h2 style="color:#fff;font-size:18px;margin:0 0 4px">📋 Tu inscripción está casi lista</h2>
    <p style="color:#aaa;font-size:13px;margin:0 0 20px">Expediente #${requestNumber}</p>
    <p style="font-size:14px;color:#d0d0d0;line-height:1.6">
        Empezaste tu solicitud de asociación pero aún no la has completado.
        El formulario guarda tu progreso automáticamente — puedes retomarlo donde lo dejaste.
    </p>
    <div style="text-align:center;margin-top:20px">
        <a href="https://brillanteseguro.es/asociacion/alta" style="display:inline-block;background:#6366f1;color:#fff;padding:10px 24px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600">Continuar inscripción</a>
    </div>
    ${LAYOUT_FOOT}`
}

export { sendNotificationEmail }
