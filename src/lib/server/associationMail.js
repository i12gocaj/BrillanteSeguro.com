import { Resend } from 'resend'

function getMailSender() {
    const apiKey = process.env.RESEND_API_KEY || process.env.MAIL_API_KEY || ''
    const from = process.env.MAIL_FROM || 'Brillante Seguro <contacto@example.com>'
    const allowDebugFallback = process.env.NODE_ENV !== 'production' || process.env.ALLOW_MAIL_DEBUG_FALLBACK === 'true'

    if (!apiKey) {
        if (allowDebugFallback) {
            return {
                enabled: false,
                from,
                client: null
            }
        }

        throw new Error('Configura RESEND_API_KEY o MAIL_API_KEY')
    }

    return {
        enabled: true,
        from,
        client: new Resend(apiKey)
    }
}

function getReviewEmail() {
    return process.env.ASOCIACION_REVIEW_EMAIL || 'review@example.com'
}

function buildMailError(error) {
    const message = error?.message || 'No se pudo enviar el correo'
    const mailError = new Error(message)
    mailError.name = error?.name || 'MailDeliveryError'
    mailError.statusCode = error?.statusCode ?? null
    return mailError
}

async function sendWithFallback(payload) {
    const sender = getMailSender()

    if (!sender.enabled) {
        console.info('association-email-dev-fallback', {
            to: payload.to,
            subject: payload.subject
        })

        return {
            delivered: false,
            debug: true
        }
    }

    const result = await sender.client.emails.send({
        from: sender.from,
        ...payload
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

export async function sendAssociationOtpEmail({ to, requestNumber, otpCode }) {
    const subject = `Código para firmar tu solicitud ${requestNumber}`
    const html = `
        <div style="font-family:Arial,sans-serif;line-height:1.5">
            <h2>Código de firma</h2>
            <p>Tu código para completar la firma manuscrita digital es:</p>
            <p style="font-size:28px;font-weight:700;letter-spacing:6px">${otpCode}</p>
            <p>Caduca en 10 minutos. Si no estabas firmando la solicitud, ignora este mensaje.</p>
        </div>
    `

    return sendWithFallback({
        to,
        subject,
        html
    })
}

export async function sendAssociationSubmissionEmails({
    requestNumber,
    pdfBytes,
    staffLink,
    adminAttachments = []
}) {
    const reviewEmail = getReviewEmail()
    const reviewPayload = {
        to: reviewEmail,
        subject: `Nueva solicitud de asociación ${requestNumber}`,
        html: `
            <div style="font-family:Arial,sans-serif;line-height:1.5">
                <h2>Nueva solicitud pendiente</h2>
                <p>Se ha registrado una nueva solicitud de asociación.</p>
                <p>Expediente: <strong>${requestNumber}</strong></p>
                <p>Revisa el detalle y la documentación desde el panel staff.</p>
                ${staffLink ? `<p><a href="${staffLink}">Abrir panel</a></p>` : ''}
            </div>
        `,
        attachments: [
            {
                filename: `solicitud-asociacion-${requestNumber}.pdf`,
                content: Buffer.from(pdfBytes).toString('base64')
            },
            ...adminAttachments
        ]
    }

    const reviewResult = await sendWithFallback(reviewPayload)

    return {
        reviewResult
    }
}

function formatAcceptanceDate(value) {
    if (!value) return ''

    return new Date(value).toLocaleDateString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    })
}

function buildAcceptedFamilyMembersHtml(convivientes = []) {
    if (!Array.isArray(convivientes) || convivientes.length === 0) {
        return '<p>No constan otros integrantes de la unidad familiar asociados en esta solicitud.</p>'
    }

    const items = convivientes
        .filter((item) => item?.nombre_completo)
        .map((item) => {
            const number = item?.numero_socio || '-'
            return `<li>D/a ${item.nombre_completo} con número de socio ${number}</li>`
        })
        .join('')

    return `
        <p>Así como los siguientes integrantes de esa unidad familiar:</p>
        <ul>${items}</ul>
    `
}

export async function sendAssociationAcceptedEmail({
    to,
    acceptedAt,
    holderName,
    holderNumber,
    convivientes = []
}) {
    const formattedDate = formatAcceptanceDate(acceptedAt)
    const subject = 'Aceptación de solicitud de inscripción en la Asociación de Vecinos El Brillante'
    const html = `
        <div style="font-family:Arial,sans-serif;line-height:1.6">
            <p>
                De conformidad con el Artículo 32 de esta Asociación de Vecinos de "El Brillante" y una vez comprobado el cumplimiento de los requisitos para su incorporación a la misma, le comunico que la Junta Directiva ha aceptado su solicitud de inscripción con fecha ${formattedDate}, quedando registrado D/a ${holderName} como miembro asociado con el número ${holderNumber}.
            </p>
            ${buildAcceptedFamilyMembersHtml(convivientes)}
            <p>Fdo. El Secretario: Santiago Echevarría Márquez</p>
        </div>
    `

    return sendWithFallback({
        to,
        subject,
        html
    })
}

export async function sendAssociationReenrollmentRequiredEmail({
    to,
    holderName,
    requestNumber
}) {
    const subject = 'Necesitamos que repitas tu inscripción en la Asociación de Vecinos El Brillante'
    const resolvedName = String(holderName || '').trim() || 'vecina/o'
    const requestLabel = requestNumber ? `expediente ${requestNumber}` : 'tu inscripción'
    const html = `
        <div style="font-family:Arial,sans-serif;line-height:1.6">
            <p>Hola ${resolvedName},</p>
            <p>
                Hemos detectado un error interno en ${requestLabel} de la Asociación de Vecinos El Brillante.
            </p>
            <p>
                Para evitar inconsistencias en tu alta, hemos anulado esa inscripción y necesitamos que la realices de nuevo desde la web.
            </p>
            <p>
                Te pedimos disculpas por las molestias. En cuanto vuelvas a completar la solicitud, la revisaremos de nuevo con normalidad.
            </p>
            <p>
                Si necesitas ayuda durante el proceso, responde a este correo y te ayudamos.
            </p>
            <p>Gracias por tu comprensión.</p>
            <p>Asociación de Vecinos El Brillante</p>
        </div>
    `

    return sendWithFallback({
        to,
        subject,
        html
    })
}
