// client/src/lib/supabaseClient.ts
'use client'

import { createBrowserClient } from '@supabase/ssr'

// Minimal browser client that also manages Supabase auth cookies.
// No custom storage needed — @supabase/ssr handles cookie sync.
export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

