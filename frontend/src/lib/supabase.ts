import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const demoMode = import.meta.env.VITE_DEMO_MODE === 'true'

if ((!url || !publishableKey) && !demoMode) {
  throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in frontend/.env.local.')
}

// Use a publishable/anon key. Never place server credentials in a VITE variable.
if (publishableKey?.startsWith('sb_secret_')) {
  throw new Error('A Supabase secret key must never be used in the browser.')
}

// Demo mode deliberately points at an unused loopback endpoint and ships no
// real credentials. Only the synthetic Product Costing preview is interactive.
export const supabase = createClient(
  demoMode ? 'http://127.0.0.1:54321' : url!,
  demoMode ? 'demo-public-key-not-a-credential' : publishableKey!,
)
