import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import {
  getOwnerAccountsData,
  getOwnerBudgetsData,
  getOwnerHoldingsData,
} from '@/lib/api/owner-data'
import type { Database } from '@/lib/supabase/types'

type Call = { source: string; filters: Array<[string, unknown]> }

class Query {
  readonly filters: Array<[string, unknown]> = []
  constructor(readonly source: string, private readonly data: unknown, calls: Call[]) {
    calls.push(this)
  }
  select() { return this }
  eq(column: string, value: unknown) { this.filters.push([column, value]); return this }
  gte(column: string, value: unknown) { this.filters.push([column, value]); return this }
  lt(column: string, value: unknown) { this.filters.push([column, value]); return this }
  order() { return this }
  then(resolve: (value: { data: unknown; error: null }) => unknown) {
    return Promise.resolve({ data: this.data, error: null }).then(resolve)
  }
}

function ownerClient(rows: Record<string, unknown>) {
  const calls: Call[] = []
  const client = {
    from(table: string) { return new Query(table, rows[table] ?? [], calls) },
    rpc(fn: string) { return new Query(`rpc:${fn}`, rows[`rpc:${fn}`] ?? [], calls) },
  } as unknown as SupabaseClient<Database>
  return { client, calls }
}

function expectUserFiltered(calls: Call[], userId: string) {
  for (const call of calls) expect(call.filters, call.source).toContainEqual(['user_id', userId])
}

const asset = (id: string, currency: string) => ({
  id,
  symbol: id.toUpperCase(),
  name: id,
  asset_class: 'etf',
  region: null,
  currency,
  proxy_class: null,
  lookthrough: null,
  is_system: true,
  user_id: null,
  created_at: '2026-01-01T00:00:00Z',
})

const holding = (id: string, currency: string, value: string) => ({
  id,
  user_id: 'user-a',
  asset_id: id,
  sleeve: 'core',
  broker: null,
  current_value_minor: value,
  current_value_currency: currency,
  current_fx_to_display: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  asset: asset(id, currency),
})

const transaction = (holdingId: string, currency: string) => ({
  id: `tx-${holdingId}`,
  user_id: 'user-a',
  holding_id: holdingId,
  type: 'buy',
  qty: '1',
  price_minor: '10000',
  currency,
  fees_minor: '0',
  fx_rate: null,
  datetime: '2026-01-01T00:00:00Z',
  ref: null,
  created_at: '2026-01-01T00:00:00Z',
})

describe('owner API data isolation', () => {
  it('filters every accounts query to the token user', async () => {
    const fake = ownerClient({
      accounts: [{ id: 'a1', name: 'Cash', bank: 'other', created_at: '2026-01-01T00:00:00Z' }],
      'rpc:owner_account_balances': [{ user_id: 'user-a', account_id: 'a1', balance_satang: 1234 }],
    })
    const data = await getOwnerAccountsData(fake.client, 'user-a')
    expect(data.total.amount_minor).toBe('1234')
    expectUserFiltered(fake.calls, 'user-a')
  })

  it('filters every holdings query and never sums mixed currencies', async () => {
    const fake = ownerClient({
      holdings: [holding('thb', 'THB', '30000'), holding('usd', 'USD', '20000')],
      asset_transactions: [transaction('thb', 'THB'), transaction('usd', 'USD')],
    })
    const data = await getOwnerHoldingsData(fake.client, 'user-a')
    expectUserFiltered(fake.calls, 'user-a')
    expect(data.totals).toEqual([
      { currency: 'THB', value_minor: '30000', cost_minor: '10000', unpriced_count: 0, excluded_count: 0 },
      { currency: 'USD', value_minor: '20000', cost_minor: '10000', unpriced_count: 0, excluded_count: 0 },
    ])
    expect(data).not.toHaveProperty('total')
  })

  it('filters every budget query and uses the shared budget status math', async () => {
    const fake = ownerClient({
      budgets: [{ id: 'b1', user_id: 'user-a', period: 'month', scope: 'overall', category: null, amount_satang: 100000 }],
      transactions: [{ type: 'expense', amount_satang: 120000, category: null, datetime: '2026-06-12T12:00:00+07:00' }],
    })
    const data = await getOwnerBudgetsData(fake.client, 'user-a', '2026-06', new Date('2026-06-12T12:00:00+07:00'))
    expectUserFiltered(fake.calls, 'user-a')
    expect(data.budgets[0]).toMatchObject({
      budget: { amount_minor: '100000', currency: 'THB' },
      spent: { amount_minor: '120000', currency: 'THB' },
      over: true,
    })
  })
})
