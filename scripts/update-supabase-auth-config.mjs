import { config as loadEnv } from 'dotenv'
import payload from '../supabase/auth-email-config.mjs'

loadEnv({ path: '.env.local' })

function resolveProjectRef() {
    if (process.env.SUPABASE_PROJECT_REF) {
        return process.env.SUPABASE_PROJECT_REF
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    if (supabaseUrl) {
        try {
            return new URL(supabaseUrl).hostname.split('.')[0]
        } catch (error) {
            console.error('Could not parse NEXT_PUBLIC_SUPABASE_URL:', error.message)
            process.exit(1)
        }
    }

    console.error('Missing SUPABASE_PROJECT_REF and NEXT_PUBLIC_SUPABASE_URL')
    process.exit(1)
}

const projectRef = resolveProjectRef()
const accessToken = process.env.SUPABASE_ACCESS_TOKEN

if (!accessToken) {
    console.error('Missing SUPABASE_ACCESS_TOKEN')
    process.exit(1)
}

const response = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/config/auth`, {
    method: 'PATCH',
    headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
})

const body = await response.text()

if (!response.ok) {
    console.error(body)
    process.exit(1)
}

console.log(body)
