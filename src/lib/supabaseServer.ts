// src/lib/supabaseServer.ts
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'

/**
 * Server-only helper for RSC & Route Handlers.
 * Note: cookies() is async in your environment, so this helper is async too.
 */
export async function getServerSupabase() {
  const cookieStore = await cookies() // <-- IMPORTANT

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get: (name: string) => cookieStore.get(name)?.value,
        // TS types differ between Next versions; cast options to any to satisfy both
        set: (name: string, value: string, options?: any) => {
          // In some RSC contexts, set/delete may throw; guard to avoid crashes
          try { (cookieStore as any).set?.(name, value, options) } catch {}
        },
        remove: (name: string, options?: any) => {
          try {
            if ((cookieStore as any).delete) (cookieStore as any).delete(name)
            else (cookieStore as any).set?.(name, '', { ...(options || {}), maxAge: 0 })
          } catch {}
        },
      },
    }
  )

  return supabase
}
