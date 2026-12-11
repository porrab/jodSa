import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

type Row = Record<string, unknown>
const state = vi.hoisted(() => ({
  rows: {} as Record<string, Row[]>,
  writes: [] as { table: string; operation: string; payload: Row; filters: Record<string, unknown> }[],
  client: null as unknown,
  user: { id: 'owner-user' } as { id: string } | null,
  failedTable: '',
  failedOperation: '',
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.client }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.client }))
vi.mock('@/lib/trip-storage', () => ({
  uploadTripQr: vi.fn(), copyAccountQrToTrip: vi.fn(), signTripQrUrl: vi.fn(), TRIP_QR_MAX_BYTES: 2_000_000,
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@supabase/ssr', () => ({ createServerClient: () => { throw new Error('Guest route must bypass auth refresh') } }))

import { POST } from '@/app/api/sessions/[token]/expenses/route'
import { PATCH } from '@/app/api/sessions/[token]/expenses/[id]/route'
import { addTripExpenseAsOwner, editTripExpenseSplitAsOwner } from '@/app/actions/sessions'
import { middleware } from '@/middleware'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const FOREIGN = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const EXPENSE = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const token = 'trip-capability'

function fakeClient() {
  return {
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from(table: string) {
      const filters: Record<string, unknown> = {}
      let operation = 'select'
      let payload: Row = {}
      function result() {
        if (state.failedTable === table && (!state.failedOperation || state.failedOperation === operation)) {
          return { data: null, error: { message: 'Test failure' } }
        }
        const rows = (state.rows[table] ?? []).filter((row) => Object.entries(filters).every(([key, value]) =>
          Array.isArray(value) ? value.includes(row[key]) : row[key] === value))
        if (operation !== 'select') state.writes.push({ table, operation, payload, filters })
        return { data: rows, error: null }
      }
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => { filters[key] = value; return query },
        in: (key: string, value: unknown[]) => { filters[key] = value; return query },
        insert: (value: Row) => { operation = 'insert'; payload = value; return query },
        update: (value: Row) => { operation = 'update'; payload = value; return query },
        maybeSingle: async () => { const r = result(); return { ...r, data: r.data?.[0] ?? null } },
        then: (resolve: (value: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(resolve),
      }
      return query
    },
  }
}

beforeEach(() => {
  state.rows = {
    payment_sessions: [{ id: token, type: 'trip', status: 'open', owner: 'owner-user' }],
    session_participants: [
      { id: A, session_id: token, participant_token: 'payer-secret', user_id: 'owner-user' },
      { id: B, session_id: token, participant_token: 'guest-secret' },
      { id: FOREIGN, session_id: 'another-trip', participant_token: 'foreign-secret' },
    ],
    session_expenses: [{ id: EXPENSE, session_id: token, payer_participant_id: A }],
  }
  state.writes = []
  state.user = { id: 'owner-user' }
  state.failedTable = ''
  state.failedOperation = ''
  state.client = fakeClient()
})

function form(ids = [A, B]) {
  const fd = new FormData()
  fd.set('participant_token', 'payer-secret')
  fd.set('title', 'taxi')
  fd.set('total_amount_satang', '30000')
  fd.set('split_among', '99') // must never become the divisor
  ids.forEach((id) => fd.append('split_participant_ids', id))
  return fd
}
function patch(ids = [A, B], participantToken = 'payer-secret', id = EXPENSE) {
  return PATCH(new NextRequest(`http://localhost/api/sessions/${token}/expenses/${id}`, {
    method: 'PATCH', body: JSON.stringify({ participant_token: participantToken, split_participant_ids: ids }),
    headers: { 'Content-Type': 'application/json' },
  }), { params: Promise.resolve({ token, id }) })
}

describe('anonymous expense routes (mocked database)', () => {
  it('creates explicit deduplicated sharers and derives the divisor', async () => {
    const res = await POST(new NextRequest('http://localhost', { method: 'POST', body: form([A, B, B]) }), { params: Promise.resolve({ token }) })
    expect(res.status).toBe(201)
    expect(state.writes[0].payload).toMatchObject({ split_participant_ids: [A, B], split_among: 2, payer_participant_id: A })
  })
  it('rejects a participant from another session on create', async () => {
    const res = await POST(new NextRequest('http://localhost', { method: 'POST', body: form([A, FOREIGN]) }), { params: Promise.resolve({ token }) })
    expect(res.status).toBe(400)
    expect(state.writes).toEqual([])
  })
  it('lets only the bill payer edit, preserving all slip rows', async () => {
    expect((await patch([A, B, B])).status).toBe(200)
    expect(state.writes).toEqual([{
      table: 'session_expenses', operation: 'update', payload: { split_participant_ids: [A, B], split_among: 2 },
      filters: { id: EXPENSE, session_id: token, payer_participant_id: A },
    }])
  })
  it.each(['guest-secret', 'foreign-secret', 'wrong-secret'])('rejects edit with %s', async (secret) => {
    expect((await patch([A], secret)).status).toBe(403)
    expect(state.writes).toEqual([])
  })
  it('rejects edits to closed and non-trip sessions', async () => {
    state.rows.payment_sessions[0].status = 'closed'
    expect((await patch()).status).toBe(403)
    state.rows.payment_sessions[0].status = 'open'
    state.rows.payment_sessions[0].type = 'collect'
    expect((await patch()).status).toBe(403)
    expect(state.writes).toEqual([])
  })
  it('rejects a foreign-session bill even if its payer id matches', async () => {
    state.rows.session_expenses[0].session_id = 'another-trip'
    expect((await patch()).status).toBe(404)
    expect(state.writes).toEqual([])
  })
  it('rejects foreign sharers and fails closed when membership validation fails', async () => {
    expect((await patch([A, FOREIGN])).status).toBe(400)
    state.failedTable = 'session_participants'
    expect((await patch()).status).toBe(403)
    expect(state.writes).toEqual([])
  })
  it('rejects malformed JSON and expense ids', async () => {
    expect((await PATCH(new NextRequest('http://localhost', { method: 'PATCH', body: '{' }), { params: Promise.resolve({ token, id: EXPENSE }) })).status).toBe(400)
    expect((await patch([A], 'payer-secret', 'bad-id')).status).toBe(400)
    expect(state.writes).toEqual([])
  })
  it('surfaces an update failure', async () => {
    state.failedTable = 'session_expenses'
    state.failedOperation = 'update'
    expect((await patch()).status).toBe(500)
    expect(state.writes).toEqual([])
  })
})

describe('owner expense actions (mocked user-session client)', () => {
  it('uses the same participant validation for create and edit', async () => {
    expect(await addTripExpenseAsOwner(token, form([A, B, B]))).toEqual({ error: '' })
    expect(await editTripExpenseSplitAsOwner(token, EXPENSE, [A])).toEqual({ error: '' })
    expect(state.writes.map((w) => w.payload.split_among)).toEqual([2, 1])
    expect(state.writes.every((w) => w.table === 'session_expenses')).toBe(true)
  })
  it('rejects foreign sharers on both actions', async () => {
    expect((await addTripExpenseAsOwner(token, form([FOREIGN]))).error).toBeTruthy()
    expect((await editTripExpenseSplitAsOwner(token, EXPENSE, [FOREIGN])).error).toBeTruthy()
    expect(state.writes).toEqual([])
  })
  it('requires an authenticated owner who paid the bill', async () => {
    state.user = null
    expect((await editTripExpenseSplitAsOwner(token, EXPENSE, [A])).error).toBeTruthy()
    state.user = { id: 'other-user' }
    expect((await editTripExpenseSplitAsOwner(token, EXPENSE, [A])).error).toBeTruthy()
    state.user = { id: 'owner-user' }
    state.rows.session_expenses[0].payer_participant_id = B
    expect((await editTripExpenseSplitAsOwner(token, EXPENSE, [A])).error).toBeTruthy()
    expect(state.writes).toEqual([])
  })
  it('rejects owner additions and edits on closed sessions', async () => {
    state.rows.payment_sessions[0].status = 'closed'
    expect((await addTripExpenseAsOwner(token, form())).error).toBeTruthy()
    expect((await editTripExpenseSplitAsOwner(token, EXPENSE, [A])).error).toBeTruthy()
    expect(state.writes).toEqual([])
  })
})

it('rate-limits anonymous PATCH requests in the existing per-IP/session bucket', async () => {
  const req = () => new NextRequest(`http://localhost/api/sessions/${token}/expenses/${EXPENSE}`, {
    method: 'PATCH', headers: { 'x-forwarded-for': '198.51.100.181' },
  })
  for (let i = 0; i < 10; i++) expect((await middleware(req())).status).toBe(200)
  const throttled = await middleware(req())
  expect(throttled.status).toBe(429)
  expect(throttled.headers.get('Retry-After')).toBe('60')
})
