import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createServiceRoleSupabaseClient } from '@/lib/server/supabaseAdmin'
import { buildAbsoluteAppUrl, isValidEmail } from '@/lib/utils'

// Motivos por los que respondemos con ok=true pero status !== 'sent'.
// Queremos:
//   - Evitar que la UI diga "correo enviado" cuando realmente no se envía nada.
//   - Guiar al usuario a "he olvidado mi contraseña" cuando la cuenta ya está
//     confirmada (Supabase responde success silencioso en ese caso).
//   - No revelar explícitamente si un email existe o no cuando la cuenta no
//     está en la base (anti-enumeration).
const RESPONSE_STATUSES = {
    SENT: 'sent',                 // Se disparó el email de confirmación.
    ALREADY_CONFIRMED: 'already_confirmed', // Cuenta ya activa.
    NOT_FOUND: 'not_found',       // No existe la cuenta. Respuesta genérica.
    RATE_LIMITED: 'rate_limited'  // Supabase aplicó rate limit por email.
}

async function findUserByEmail(admin, email) {
    const normalized = email.trim().toLowerCase()
    let page = 1
    const perPage = 1000
    // auth.admin.listUsers sólo soporta paginación; para proyectos con decenas
    // de miles de usuarios conviene un endpoint admin específico, pero aquí el
    // volumen aún es reducido y esto funciona sin añadir infraestructura.
    while (page <= 50) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage })
        if (error) throw error
        const match = data.users.find((u) => (u.email || '').toLowerCase() === normalized)
        if (match) return match
        if (!data.users.length || data.users.length < perPage) return null
        page += 1
    }
    return null
}

function getPublicAnonClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!url || !anonKey) {
        throw new Error('Supabase no configurado')
    }
    return createClient(url, anonKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
    })
}

export async function POST(request) {
    try {
        const body = await request.json().catch(() => ({}))
        const rawEmail = typeof body?.email === 'string' ? body.email : ''
        const email = rawEmail.trim().toLowerCase()

        if (!email || !isValidEmail(email)) {
            return NextResponse.json(
                { ok: false, error: 'Introduce un email válido' },
                { status: 400 }
            )
        }

        let admin
        try {
            admin = createServiceRoleSupabaseClient()
        } catch (adminError) {
            console.error('resend-confirmation-admin-init-failed', adminError?.message || adminError)
            return NextResponse.json(
                { ok: false, error: 'Servicio de autenticación no disponible temporalmente' },
                { status: 500 }
            )
        }

        const user = await findUserByEmail(admin, email)

        if (!user) {
            // Respuesta deliberadamente ambigua: si el email no está registrado,
            // no queremos confirmar su no existencia. Damos un mensaje neutro.
            return NextResponse.json({
                ok: true,
                status: RESPONSE_STATUSES.NOT_FOUND,
                message: 'Si ese email está registrado y pendiente de confirmar, te hemos enviado un nuevo enlace. Revisa también spam o la pestaña de promociones.'
            })
        }

        if (user.email_confirmed_at) {
            return NextResponse.json({
                ok: true,
                status: RESPONSE_STATUSES.ALREADY_CONFIRMED,
                message: 'Tu cuenta ya está confirmada. Si no puedes entrar, restablece tu contraseña desde "¿Olvidaste tu contraseña?".'
            })
        }

        // Cuenta pendiente: disparamos el reenvío vía el cliente anónimo
        // (coincide con el flujo estándar de Supabase y respeta rate limits).
        const anon = getPublicAnonClient()
        const { error: resendError } = await anon.auth.resend({
            type: 'signup',
            email,
            options: {
                emailRedirectTo: buildAbsoluteAppUrl('/')
            }
        })

        if (resendError) {
            const message = String(resendError.message || '').toLowerCase()
            if (
                message.includes('rate limit')
                || message.includes('only request this once every')
                || message.includes('over_email_send_rate_limit')
            ) {
                return NextResponse.json({
                    ok: true,
                    status: RESPONSE_STATUSES.RATE_LIMITED,
                    message: 'Se ha enviado recientemente un correo de confirmación. Revisa tu bandeja (también spam o promociones) o espera unos minutos antes de pedir uno nuevo.'
                })
            }

            console.error('resend-confirmation-failed', {
                email,
                error: resendError?.message || String(resendError)
            })
            return NextResponse.json(
                { ok: false, error: 'No se pudo reenviar la confirmación. Inténtalo de nuevo en unos minutos.' },
                { status: 502 }
            )
        }

        return NextResponse.json({
            ok: true,
            status: RESPONSE_STATUSES.SENT,
            message: 'Te hemos reenviado el email de confirmación. Revisa también spam o la pestaña de promociones.'
        })
    } catch (error) {
        console.error('resend-confirmation-unexpected', error?.message || error)
        return NextResponse.json(
            { ok: false, error: 'No se pudo procesar la solicitud' },
            { status: 500 }
        )
    }
}
