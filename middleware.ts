import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter } from '@/lib/rate-limit'

// Anonymous trip + collect mutations: slips, join, expenses, confirm, split edits.
// Captures the session token in group 1 for per-token rate-limit keys.
const GUEST_MUTATION = /^\/api\/sessions\/([^/]+)\/(?:slips(?:\/[^/]+\/confirm)?|join|expenses(?:\/[^/]+)?)$/
const checkRateLimit = createRateLimiter(10, 60_000)
const OWNER_API = /^\/api\/v1(?:\/|$)/
const checkOwnerApiRateLimit = createRateLimiter(60, 60_000)

export async function middleware(request: NextRequest) {
  if (OWNER_API.test(request.nextUrl.pathname)) {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
    const bearer = request.headers.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i)?.[1]
    const key = bearer?.startsWith('jds_') ? bearer.slice(0, 8) : ip
    if (!checkOwnerApiRateLimit(`owner-api:${key}`)) {
      return NextResponse.json(
        { error: 'Too many requests' },
        { status: 429, headers: { 'Retry-After': '60' } },
      )
    }
    return NextResponse.next({ request })
  }

  // Rate-limit anonymous session mutations by IP + token (RLS cannot rate-limit)
  if (request.method === 'POST' || request.method === 'PATCH') {
    const match = request.nextUrl.pathname.match(GUEST_MUTATION)
    if (match) {
      const ip =
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
      if (!checkRateLimit(`${ip}:${match[1]}`)) {
        return NextResponse.json(
          { error: 'Too many requests' },
          { status: 429, headers: { 'Retry-After': '60' } },
        )
      }
      // Guest endpoint is anonymous by design — skip the auth cookie refresh
      return NextResponse.next({ request })
    }
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  // Refresh session — must not use getSession() here (use getUser() for server-side auth)
  await supabase.auth.getUser()

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
