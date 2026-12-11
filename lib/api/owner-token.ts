import 'server-only'

import { createHash, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/lib/supabase/types'

const TOKEN_PATTERN = /^jds_[A-Za-z0-9_-]{43}$/
export const OWNER_API_UNAUTHORIZED = { error: 'Unauthorized' } as const

export function generateOwnerToken() {
  const token = `jds_${randomBytes(32).toString('base64url')}`
  return { token, tokenHash: hashOwnerToken(token), prefix: token.slice(0, 8) }
}

export function hashOwnerToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function parseBearerToken(authorization: string | null): string | null {
  if (!authorization) return null
  const match = authorization.match(/^Bearer\s+([^\s]+)$/i)
  return match && TOKEN_PATTERN.test(match[1]) ? match[1] : null
}

export async function verifyOwnerToken(
  token: string,
  admin: SupabaseClient<Database> = createAdminClient(),
): Promise<string | null> {
  if (!TOKEN_PATTERN.test(token)) return null
  const tokenHash = hashOwnerToken(token)
  const { data, error } = await admin
    .from('api_tokens')
    .select('id, user_id')
    .eq('token_hash', tokenHash)
    .is('revoked_at', null)
    .maybeSingle()
  if (error || !data) return null

  const { error: updateError } = await admin
    .from('api_tokens')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', data.id)
    .eq('user_id', data.user_id)
    .is('revoked_at', null)
  return updateError ? null : data.user_id
}

export type OwnerAuthorization =
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse<typeof OWNER_API_UNAUTHORIZED> }

export async function authorizeOwnerRequest(
  request: Request,
  admin?: SupabaseClient<Database>,
): Promise<OwnerAuthorization> {
  const token = parseBearerToken(request.headers.get('authorization'))
  if (!token) {
    return { ok: false, response: NextResponse.json(OWNER_API_UNAUTHORIZED, { status: 401 }) }
  }
  const userId = await verifyOwnerToken(token, admin)
  if (!userId) {
    return { ok: false, response: NextResponse.json(OWNER_API_UNAUTHORIZED, { status: 401 }) }
  }
  return { ok: true, userId }
}
