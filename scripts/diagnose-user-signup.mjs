#!/usr/bin/env node
/**
 * Diagnóstico de un usuario de Supabase que no recibe el email de confirmación.
 *
 * Uso:
 *   SUPABASE_SERVICE_ROLE_KEY=xxx node scripts/diagnose-user-signup.mjs usuario@example.com
 *
 * Opciones:
 *   --resend        Reenvía el email de confirmación (respeta el rate-limit de Supabase).
 *   --confirm       Marca el email como confirmado manualmente (salta verificación).
 *   --delete        Borra el usuario en Supabase Auth (para poder volver a registrarse).
 */

import { createClient } from '@supabase/supabase-js'
import fs from 'node:fs'
import path from 'node:path'

function readLocalEnv(file) {
    const envPath = path.resolve(file)
    if (!fs.existsSync(envPath)) return {}
    return Object.fromEntries(
        fs.readFileSync(envPath, 'utf8')
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line && !line.startsWith('#'))
            .map((line) => {
                const idx = line.indexOf('=')
                return [line.slice(0, idx), line.slice(idx + 1)]
            })
    )
}

const env = { ...readLocalEnv('.env.local'), ...readLocalEnv('.env.production.local'), ...process.env }

const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceRoleKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY')
    console.error('Pasa la service role key, por ejemplo:')
    console.error('  SUPABASE_SERVICE_ROLE_KEY=xxx node scripts/diagnose-user-signup.mjs usuario@example.com')
    process.exit(1)
}

const args = process.argv.slice(2)
const email = args.find((arg) => !arg.startsWith('--'))
const shouldResend = args.includes('--resend')
const shouldConfirm = args.includes('--confirm')
const shouldDelete = args.includes('--delete')

if (!email) {
    console.error('Debes pasar el email del usuario como argumento')
    process.exit(1)
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
})

function fmt(value) {
    if (!value) return '—'
    try { return new Date(value).toISOString() } catch { return value }
}

async function findUser(target) {
    let page = 1
    const perPage = 1000
    while (true) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage })
        if (error) throw error
        const match = data.users.find((u) => u.email?.toLowerCase() === target.toLowerCase())
        if (match) return match
        if (!data.users.length || data.users.length < perPage) return null
        page += 1
        if (page > 50) return null
    }
}

console.log(`\nBuscando ${email} en ${supabaseUrl} ...`)
const user = await findUser(email)

if (!user) {
    console.log('→ El usuario NO existe en auth.users.')
    process.exit(0)
}

console.log('\n=== Estado del usuario ===')
console.log('id:                 ', user.id)
console.log('email:              ', user.email)
console.log('created_at:         ', fmt(user.created_at))
console.log('email_confirmed_at: ', fmt(user.email_confirmed_at))
console.log('confirmation_sent_at:', fmt(user.confirmation_sent_at))
console.log('last_sign_in_at:    ', fmt(user.last_sign_in_at))
console.log('banned_until:       ', fmt(user.banned_until))
console.log('is_anonymous:       ', user.is_anonymous ?? false)
console.log('identities:         ', (user.identities || []).map((i) => i.provider).join(', ') || '—')
console.log('user_metadata:      ', JSON.stringify(user.user_metadata, null, 2))

if (user.email_confirmed_at) {
    console.log('\nEl email YA está confirmado. El usuario puede iniciar sesión.')
}

if (shouldConfirm) {
    console.log('\n→ Confirmando email manualmente ...')
    const { data, error } = await admin.auth.admin.updateUserById(user.id, { email_confirm: true })
    if (error) {
        console.error('Error confirmando:', error.message)
        process.exit(1)
    }
    console.log('OK, email_confirmed_at:', fmt(data.user.email_confirmed_at))
}

if (shouldResend) {
    console.log('\n→ Generando nuevo link de confirmación ...')
    const { data, error } = await admin.auth.admin.generateLink({
        type: 'signup',
        email: user.email,
        options: { redirectTo: 'https://brillanteseguro.es/' }
    })
    if (error) {
        console.error('Error generando link:', error.message)
        process.exit(1)
    }
    console.log('action_link:', data.properties?.action_link)
    console.log('email_otp:  ', data.properties?.email_otp)
    console.log('\n(Este endpoint TAMBIÉN dispara el envío de email vía SMTP si está configurado.)')
}

if (shouldDelete) {
    console.log('\n→ Borrando usuario ...')
    const { error } = await admin.auth.admin.deleteUser(user.id)
    if (error) {
        console.error('Error borrando:', error.message)
        process.exit(1)
    }
    console.log('Usuario borrado. Ya puede volver a registrarse.')
}
