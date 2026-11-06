import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

if (!url || !publishableKey) {
  throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in frontend/.env.local.')
}

// Use a publishable/anon key. Never place server credentials in a VITE variable.
if (publishableKey.startsWith('sb_secret_')) {
  throw new Error('A Supabase secret key must never be used in the browser.')
}

export const supabase = createClient(url, publishableKey)
