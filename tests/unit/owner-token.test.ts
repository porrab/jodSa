import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import {
  authorizeOwnerRequest,
  generateOwnerToken,
  hashOwnerToken,
  verifyOwnerToken,
} from '@/lib/api/owner-token'
import type { Database } from '@/lib/supabase/types'

function tokenClient(options: { unknown?: boolean; revoked?: boolean } = {}) {
  const updates: Record<string, unknown>[] = []
  const filters: Array<[string, unknown]> = []
  const row = options.unknown || options.revoked ? null : { id: 'token-id', user_id: 'user-a' }
  return {
    client: {
      from() {
        return {
          select() { return this },
          update(value: Record<string, unknown>) { updates.push(value); return this },
          eq(column: string, value: unknown) { filters.push([column, value]); return this },
          is(column: string, value: unknown) { filters.push([column, value]); return this },
          maybeSingle: async () => ({ data: row, error: null }),
          then(resolve: (value: unknown) => unknown) {
            return Promise.resolve({ data: null, error: null }).then(resolve)
          },
        }
      },
    } as unknown as SupabaseClient<Database>,
    updates,
    filters,
  }
}

describe('owner API tokens', () => {
  it('generates the required format and stores only a deterministic SHA-256 hash', () => {
    const first = generateOwnerToken()
    const second = generateOwnerToken()
    expect(first.token).toMatch(/^jds_[A-Za-z0-9_-]{43}$/)
    expect(first.token).not.toBe(second.token)
    expect(first.tokenHash).toBe(hashOwnerToken(first.token))
    expect(first.tokenHash).toMatch(/^[a-f0-9]{64}$/)
    expect(first.prefix).toBe(first.token.slice(0, 8))
  })

  it('verifies by hash, filters revoked rows, and records last_used_at', async () => {
    const raw = generateOwnerToken().token
    const fake = tokenClient()
    await expect(verifyOwnerToken(raw, fake.client)).resolves.toBe('user-a')
    expect(fake.filters).toContainEqual(['token_hash', hashOwnerToken(raw)])
    expect(fake.filters).toContainEqual(['revoked_at', null])
    expect(fake.filters).toContainEqual(['user_id', 'user-a'])
    expect(fake.updates[0]).toHaveProperty('last_used_at')
  })

  it.each([
    ['missing', null, tokenClient().client],
    ['unknown', `Bearer ${generateOwnerToken().token}`, tokenClient({ unknown: true }).client],
    ['revoked', `Bearer ${generateOwnerToken().token}`, tokenClient({ revoked: true }).client],
  ])('returns the same 401 shape for a %s token', async (_case, authorization, client) => {
    const headers = authorization ? { authorization } : undefined
    const result = await authorizeOwnerRequest(new Request('https://jodsa.test/api/v1/accounts', { headers }), client)
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('expected unauthorized response')
    expect(result.response.status).toBe(401)
    await expect(result.response.json()).resolves.toEqual({ error: 'Unauthorized' })
  })
})
