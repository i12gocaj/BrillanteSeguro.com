const siteUrl = 'https://brillanteseguro.es'
const redirectAllowList = [
    'http://localhost:3000/**',
    'https://brillanteseguro.es/**',
    'https://www.brillanteseguro.es/**'
].join(',')

const smtpConfig = {
    adminEmail: process.env.SMTP_ADMIN_EMAIL || 'contacto@example.com',
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    senderName: process.env.SMTP_SENDER_NAME || 'brillanteseguro.es',
    rateLimitPerHour: Number.parseInt(process.env.SUPABASE_RATE_LIMIT_EMAIL_SENT || '30', 10)
}

const hasCustomSmtp = Boolean(
    smtpConfig.adminEmail
    && smtpConfig.host
    && smtpConfig.port
    && smtpConfig.user
    && smtpConfig.pass
)

// Supabase solo permite personalizar el límite de emails por hora cuando el proyecto usa SMTP propio.
function buildEmailTemplate({
    eyebrow,
    title,
    intro,
    body,
    buttonLabel,
    buttonHref = '{{ .ConfirmationURL }}',
    note,
    footer = 'El Brillante · Córdoba'
}) {
    return `
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
  </head>
  <body style="margin:0;padding:0;background:#f4f0ea;color:#191816;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f4f0ea;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:620px;background:#fffdf9;border:1px solid #e6dccd;border-radius:24px;overflow:hidden;">
            <tr>
              <td style="padding:28px 32px 18px 32px;border-bottom:1px solid #efe8de;background:linear-gradient(180deg,#fffdf9 0%,#f9f3ea 100%);">
                <div style="font-size:12px;letter-spacing:0.24em;text-transform:uppercase;color:#756553;margin-bottom:12px;">${eyebrow}</div>
                <div style="font-family:Georgia,serif;font-size:30px;line-height:1.1;color:#1f322e;">brillanteseguro<span style="color:#bb7232;">.es</span></div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 16px 0;font-family:Georgia,serif;font-size:32px;line-height:1.15;color:#191816;">${title}</h1>
                <p style="margin:0 0 14px 0;font-size:16px;line-height:1.7;color:#4d4339;">${intro}</p>
                <p style="margin:0 0 24px 0;font-size:16px;line-height:1.7;color:#4d4339;">${body}</p>
                <table role="presentation" cellpadding="0" cellspacing="0">
                  <tr>
                    <td align="center" bgcolor="#4b7469" style="border-radius:999px;">
                      <a href="${buttonHref}" style="display:inline-block;padding:14px 24px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px;">${buttonLabel}</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:24px 0 0 0;font-size:13px;line-height:1.7;color:#756553;">${note}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px 28px 32px;border-top:1px solid #efe8de;font-size:12px;line-height:1.7;color:#756553;">
                <div style="margin-bottom:6px;">${footer}</div>
                <div>Si el botón no funciona, copia y pega este enlace en tu navegador:</div>
                <div style="margin-top:6px;word-break:break-all;color:#4b7469;">${buttonHref}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim()
}

const payload = {
    site_url: siteUrl,
    uri_allow_list: redirectAllowList,
    jwt_exp: 604800,
    mailer_autoconfirm: false,
    mailer_secure_email_change_enabled: false,
    mailer_subjects_confirmation: 'Confirma tu acceso a brillanteseguro.es',
    mailer_subjects_recovery: 'Restablece tu contraseña',
    mailer_subjects_email_change: 'Confirma el cambio de email',
    mailer_subjects_magic_link: 'Tu enlace de acceso',
    mailer_subjects_invite: 'Invitación a brillanteseguro.es',
    mailer_subjects_reauthentication: 'Confirma esta acción',
    mailer_subjects_password_changed_notification: 'Tu contraseña se ha actualizado',
    mailer_subjects_email_changed_notification: 'Tu email se ha actualizado',
    mailer_templates_confirmation_content: buildEmailTemplate({
        eyebrow: 'Alta de cuenta',
        title: 'Confirma tu acceso',
        intro: 'Tu cuenta en brillanteseguro.es ya está creada.',
        body: 'Solo falta confirmar tu email para activar el acceso y empezar a usar el mapa, las alertas y las herramientas vecinales.',
        buttonLabel: 'Confirmar cuenta',
        note: 'Si no has solicitado esta cuenta, puedes ignorar este mensaje.'
    }),
    mailer_templates_recovery_content: buildEmailTemplate({
        eyebrow: 'Recuperación',
        title: 'Restablece tu contraseña',
        intro: 'Hemos recibido una solicitud para recuperar el acceso a tu cuenta.',
        body: 'Pulsa el botón para elegir una nueva contraseña. Por seguridad, usa este enlace solo si has iniciado tú la solicitud.',
        buttonLabel: 'Crear nueva contraseña',
        note: 'Si no has pedido este cambio, ignora el correo. Tu contraseña actual seguirá siendo válida.'
    }),
    mailer_templates_email_change_content: buildEmailTemplate({
        eyebrow: 'Cambio de email',
        title: 'Confirma tu nuevo email',
        intro: 'Has solicitado actualizar el correo asociado a tu cuenta.',
        body: 'Confirma esta dirección para completar el cambio y mantener el acceso a las notificaciones y acciones de seguridad de la comunidad.',
        buttonLabel: 'Confirmar nuevo email',
        note: 'Si no has solicitado este cambio, no pulses el botón y revisa la seguridad de tu cuenta.'
    }),
    mailer_templates_magic_link_content: buildEmailTemplate({
        eyebrow: 'Acceso',
        title: 'Tu enlace de acceso',
        intro: 'Puedes entrar en brillanteseguro.es sin contraseña desde este enlace.',
        body: 'Úsalo solo si has iniciado tú el acceso. El enlace está pensado para un único uso.',
        buttonLabel: 'Entrar ahora',
        note: 'Si no has pedido este acceso, ignora el mensaje.'
    }),
    mailer_templates_invite_content: buildEmailTemplate({
        eyebrow: 'Invitación',
        title: 'Tienes una invitación pendiente',
        intro: 'Se ha generado una invitación para crear una cuenta en brillanteseguro.es.',
        body: 'Acepta la invitación para incorporarte al portal y acceder a avisos, incidencias y herramientas de la comunidad.',
        buttonLabel: 'Aceptar invitación',
        note: 'Si no esperabas esta invitación, puedes ignorar el mensaje.'
    }),
    mailer_templates_reauthentication_content: buildEmailTemplate({
        eyebrow: 'Verificación',
        title: 'Confirma esta acción',
        intro: 'Tu cuenta requiere una verificación adicional para completar esta operación.',
        body: 'Introduce este código cuando la aplicación te lo solicite: <strong style="color:#1f322e;">{{ .Token }}</strong>.',
        buttonLabel: 'Abrir brillanteseguro.es',
        buttonHref: siteUrl,
        note: 'Si no estabas realizando ninguna acción, ignora este mensaje.'
    }),
    mailer_notifications_password_changed_enabled: true,
    mailer_templates_password_changed_notification_content: buildEmailTemplate({
        eyebrow: 'Seguridad',
        title: 'Tu contraseña se ha actualizado',
        intro: 'Te confirmamos que la contraseña de tu cuenta acaba de cambiarse.',
        body: 'Si has sido tú, no tienes que hacer nada. Si no reconoces este cambio, recupera el acceso cuanto antes y revisa tu cuenta.',
        buttonLabel: 'Ir a brillanteseguro.es',
        buttonHref: siteUrl,
        note: 'Cuenta afectada: {{ .Email }}.'
    }),
    mailer_notifications_email_changed_enabled: true,
    mailer_templates_email_changed_notification_content: buildEmailTemplate({
        eyebrow: 'Seguridad',
        title: 'Tu email se ha actualizado',
        intro: 'El correo asociado a tu cuenta ha cambiado.',
        body: 'El cambio registrado ha sido de <strong>{{ .OldEmail }}</strong> a <strong>{{ .Email }}</strong>.',
        buttonLabel: 'Revisar mi cuenta',
        buttonHref: siteUrl,
        note: 'Si no reconoces esta modificación, revisa la seguridad de tu cuenta de inmediato.'
    })
}

if (hasCustomSmtp) {
    payload.smtp_admin_email = smtpConfig.adminEmail
    payload.smtp_host = smtpConfig.host
    payload.smtp_port = smtpConfig.port
    payload.smtp_user = smtpConfig.user
    payload.smtp_pass = smtpConfig.pass
    payload.smtp_sender_name = smtpConfig.senderName
    payload.rate_limit_email_sent = Number.isFinite(smtpConfig.rateLimitPerHour)
        ? smtpConfig.rateLimitPerHour
        : 30
}

export default payload
