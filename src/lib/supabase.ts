import { createClient } from '@supabase/supabase-js'

const configuredUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const configuredPublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const configuredAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
const projectUrl = configuredUrl?.replace(/\/rest\/v1\/?$/, '')
const publicKey = configuredPublishableKey || configuredAnonKey
export const demo = !projectUrl && !publicKey
let configurationError = ''
function connect() {
  if (demo) return null
  if (!projectUrl || !publicKey) {
    configurationError = 'Set both the Supabase project URL and publishable key.'
    return null
  }
  try {
    return createClient(projectUrl, publicKey, { auth: { flowType: 'pkce' } })
  } catch {
    configurationError = 'Check the Supabase project URL and publishable key.'
    return null
  }
}

export const supabase = connect()
export { configurationError }
