// client/src/middleware.ts
import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

// Skip static assets/Next internals/api
const isAsset = (p: string) =>
  p.startsWith('/_next') ||
  p.startsWith('/favicon') ||
  p.startsWith('/images') ||
  p.startsWith('/public') ||
  p.startsWith('/api') ||
  /\.[a-zA-Z0-9]+$/.test(p)

// Copy any Set-Cookie set on the temp response to the redirect response
function redirectWithCookies(from: NextResponse, url: URL) {
  const resp = NextResponse.redirect(url)
  const setCookie = from.headers.get('set-cookie')
  if (setCookie) resp.headers.append('set-cookie', setCookie)
  return resp
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl
  if (isAsset(pathname)) return NextResponse.next()

  const res = NextResponse.next()

  // ✅ Deprecated cookie shape (matches your d.ts and avoids TS errors)
  const cookiesDeprecated = {
    getAll() {
      return req.cookies.getAll().map(c => ({ name: c.name, value: c.value }))
    },
    setAll(cookies: Array<{ name: string; value: string; options?: Parameters<NextResponse['cookies']['set']>[2] }>) {
      for (const c of cookies) res.cookies.set(c.name, c.value, c.options)
    },
  } as any

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: cookiesDeprecated }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Smart landing from root
  if (pathname === '/') {
    const url = req.nextUrl.clone()
    url.pathname = user ? 'admin/dashboard/welcome' : '/login'
    return redirectWithCookies(res, url)
  }

  // Gate /client/**, /admin/**, and /welcome
  const gated =
    pathname.startsWith('/client') ||
    pathname.startsWith('/admin')  ||
    pathname === 'admin/dashboard/welcome'

  if (gated && !user) {
    const url = req.nextUrl.clone()
    url.pathname = '/login'
    url.search = `?next=${encodeURIComponent(pathname + (search || ''))}`
    return redirectWithCookies(res, url)
  }

  // Auth OK or not gated
  return res
}

export const config = {
  matcher: [
    '/',               // smart landing
    '/client/:path*',  // protected
    '/admin/:path*',   // protected
    '/welcome',        // protected
    // intentionally NOT matching /login
  ],
}
