import { createClient } from '@supabase/supabase-js'
import fs from 'node:fs'
import path from 'node:path'

const REQUIRED_ENV_KEYS = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY'
]

const USER_MEDIA_BUCKETS = [
    'seguridad-fotos',
    'via-fotos',
    'timos-fotos',
    'mercado-fotos',
    'mascotas-fotos'
]

const STORAGE_BUCKET_ALIASES = {
    'seguridad-fotos': ['incidentes-fotos']
}

const OWNED_CONTENT_TABLES = [
    'incidentes',
    'timos',
    'incidencias_publicas',
    'animales_perdidos',
    'anuncios_mercado',
    'buzon_sugerencias',
    'checklist_respuestas'
]

function readLocalEnv() {
    const envPath = path.resolve('.env.local')
    if (!fs.existsSync(envPath)) {
        return {}
    }

    return Object.fromEntries(
        fs.readFileSync(envPath, 'utf8')
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line && !line.startsWith('#') && line.includes('='))
            .map((line) => {
                const separatorIndex = line.indexOf('=')
                const key = line.slice(0, separatorIndex).trim()
                const value = line.slice(separatorIndex + 1).trim()
                return [key, value]
            })
    )
}

function getEnv(key, fallbackEnv) {
    return process.env[key] || fallbackEnv[key] || ''
}

function getArgValue(name) {
    const prefix = `--${name}=`
    const arg = process.argv.find((candidate) => candidate.startsWith(prefix))
    return arg ? arg.slice(prefix.length) : ''
}

function chunk(items, size) {
    const result = []
    for (let index = 0; index < items.length; index += size) {
        result.push(items.slice(index, index + size))
    }
    return result
}

function candidateBuckets(bucket) {
    return [bucket, ...(STORAGE_BUCKET_ALIASES[bucket] || [])]
}

async function listFolder(client, bucket, folder, allowMissingBucket = false) {
    const { data, error } = await client.storage
        .from(bucket)
        .list(folder, {
            limit: 1000,
            sortBy: { column: 'name', order: 'asc' }
        })

    if (error) {
        const message = String(error.message || '').toLowerCase()
        const missingBucket = message.includes('bucket not found') || message.includes('resource was not found')
        if (allowMissingBucket && missingBucket) {
            return []
        }
        throw error
    }

    return (data || [])
        .filter((item) => item?.name && item.name !== '.emptyFolderPlaceholder')
        .map((item) => `${folder}/${item.name}`)
}

async function removePaths(client, bucket, paths, allowMissingBucket = false) {
    const uniquePaths = [...new Set(paths.filter(Boolean))]
    if (uniquePaths.length === 0) return

    for (const batch of chunk(uniquePaths, 100)) {
        const { error } = await client.storage.from(bucket).remove(batch)
        if (error) {
            const message = String(error.message || '').toLowerCase()
            const missingBucket = message.includes('bucket not found') || message.includes('resource was not found')
            if (allowMissingBucket && missingBucket) {
                return
            }
            throw error
        }
    }
}

async function deleteUserMedia(client, userId) {
    for (const bucket of USER_MEDIA_BUCKETS) {
        for (const resolvedBucket of candidateBuckets(bucket)) {
            const allowMissingBucket = resolvedBucket !== bucket
            const paths = await listFolder(client, resolvedBucket, userId, allowMissingBucket)
            await removePaths(client, resolvedBucket, paths, allowMissingBucket)
        }
    }
}

async function deleteOwnedContent(client, userId) {
    for (const table of OWNED_CONTENT_TABLES) {
        const { error } = await client
            .from(table)
            .delete()
            .eq('usuario_id', userId)

        if (error) throw error
    }
}

async function getAdminUsers(client) {
    const { data, error } = await client.rpc('get_admin_user_directory')
    if (error) throw error
    return data || []
}

async function getCounts(client) {
    const tables = [
        'incidentes',
        'timos',
        'incidencias_publicas',
        'animales_perdidos',
        'anuncios_mercado',
        'buzon_sugerencias',
        'checklist_respuestas'
    ]

    const entries = await Promise.all(tables.map(async (table) => {
        const { count, error } = await client.from(table).select('id', { head: true, count: 'exact' })
        if (error) throw error
        return [table, count || 0]
    }))

    return Object.fromEntries(entries)
}

async function ensureDemoUser(signupClient, adminClient, { email, password }) {
    const { data, error } = await signupClient.auth.signUp({
        email,
        password,
        options: {
            emailRedirectTo: 'https://brillanteseguro.es/login',
            data: {
                nombre: 'Usuario Demo',
                direccion_aproximada: 'Dirección de prueba, Córdoba',
                telefono: '600000000'
            }
        }
    })

    if (error && !String(error.message || '').toLowerCase().includes('already registered')) {
        throw error
    }

    for (let attempt = 0; attempt < 10; attempt += 1) {
        const users = await getAdminUsers(adminClient)
        const demoUser = users.find((user) => user.correo_principal?.toLowerCase() === email.toLowerCase())
        if (demoUser) return { demoUser, signUpData: data }
        await new Promise((resolve) => setTimeout(resolve, 1000))
    }

    throw new Error('No se pudo confirmar la creación del perfil demo')
}

async function main() {
    const localEnv = readLocalEnv()

    for (const key of REQUIRED_ENV_KEYS) {
        if (!getEnv(key, localEnv)) {
            throw new Error(`Falta la variable ${key}`)
        }
    }

    const adminEmail = getArgValue('admin-email')
    const adminPassword = getArgValue('admin-password')
    const demoEmail = getArgValue('demo-email') || 'demo@example.com'
    const demoPassword = getArgValue('demo-password') || 'ChangeMe123!'

    if (!adminEmail || !adminPassword) {
        throw new Error('Uso: node scripts/reset-launch-data.mjs --admin-email=... --admin-password=... [--demo-email=...] [--demo-password=...]')
    }

    const supabaseUrl = getEnv('NEXT_PUBLIC_SUPABASE_URL', localEnv)
    const supabaseAnonKey = getEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', localEnv)

    const adminClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false }
    })
    const signupClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false }
    })

    const { data: signInData, error: signInError } = await adminClient.auth.signInWithPassword({
        email: adminEmail,
        password: adminPassword
    })

    if (signInError) throw signInError
    if (!signInData.user?.id) throw new Error('No se pudo abrir sesión admin')

    const { data: currentProfile, error: currentProfileError } = await adminClient
        .from('perfiles_usuarios')
        .select('id, nombre, rol')
        .eq('id', signInData.user.id)
        .single()

    if (currentProfileError) throw currentProfileError

    if (currentProfile.rol !== 'administrador_barrio') {
        throw new Error(`La cuenta ${adminEmail} no tiene rol administrador_barrio`)
    }

    console.log(`Admin activo: ${adminEmail} (${currentProfile.nombre})`)

    let users = await getAdminUsers(adminClient)
    console.log(`Usuarios detectados antes de limpiar: ${users.length}`)

    const usersToDelete = users.filter((user) => user.id !== currentProfile.id)
    for (const user of usersToDelete) {
        console.log(`Eliminando usuario: ${user.correo_principal}`)
        await deleteUserMedia(adminClient, user.id)
        const { error } = await adminClient.rpc('admin_delete_user_account', {
            target_user_id: user.id
        })
        if (error) throw error
    }

    console.log('Limpiando contenido propio del administrador')
    await deleteUserMedia(adminClient, currentProfile.id)
    await deleteOwnedContent(adminClient, currentProfile.id)

    console.log(`Creando usuario demo: ${demoEmail}`)
    const { demoUser } = await ensureDemoUser(signupClient, adminClient, {
        email: demoEmail,
        password: demoPassword
    })

    users = await getAdminUsers(adminClient)
    const counts = await getCounts(adminClient)

    console.log('--- RESUMEN ---')
    console.log(`Usuarios finales: ${users.length}`)
    for (const user of users) {
        console.log(`- ${user.correo_principal} | ${user.nombre} | ${user.rol}`)
    }
    console.log(`Usuario demo creado con rol: ${demoUser.rol}`)
    console.log(`Credenciales demo: ${demoEmail} / ${demoPassword}`)
    console.log(`Conteos finales: ${JSON.stringify(counts)}`)
}

main().catch((error) => {
    console.error(error.message || error)
    process.exit(1)
})
