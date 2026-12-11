import type { SupabaseClient } from '@supabase/supabase-js'
import { getAccountBalances } from '@/lib/account-balances'
import { budgetStatus, daysRemainingInBangkokMonth, type BudgetRow, type ExpenseRow } from '@/lib/budget'
import {
  computeTotals,
  getHoldingsTotal,
  getPortfolioValuationNotes,
  valueHolding,
  type HoldingInput,
  type ValuedHolding,
} from '@/lib/invest/portfolio'
import type { Database } from '@/lib/supabase/types'
import type { AssetClass, Sleeve } from '@/lib/validators/invest'

type OwnerApiClient = SupabaseClient<Database>
type AssetRow = Database['public']['Tables']['assets']['Row']
type HoldingRow = Database['public']['Tables']['holdings']['Row']
type AssetTransactionRow = Database['public']['Tables']['asset_transactions']['Row']
type HoldingWithAsset = HoldingRow & { asset: AssetRow | null }

function requireData<T>(data: T | null, error: { message: string } | null): T {
  if (error) throw new Error(error.message)
  return data as T
}

export async function getOwnerAccountsData(supabase: OwnerApiClient, userId: string) {
  const [{ data, error }, balanceByAccount] = await Promise.all([
    supabase
      .from('accounts')
      .select('id, name, bank, created_at')
      .eq('user_id', userId)
      .order('created_at'),
    getAccountBalances(supabase, userId),
  ])
  const accounts = requireData(data, error).map((account) => ({
    id: account.id,
    name: account.name,
    bank: account.bank,
    balance: {
      amount_minor: String(balanceByAccount.get(account.id) ?? 0),
      currency: 'THB',
    },
  }))
  const total = accounts.reduce((sum, account) => sum + BigInt(account.balance.amount_minor), 0n)
  return {
    accounts,
    total: { amount_minor: total.toString(), currency: 'THB' },
  }
}

function toHoldingInput(
  holding: HoldingWithAsset,
  transactions: AssetTransactionRow[],
): HoldingInput | null {
  if (!holding.asset) return null
  return {
    holdingId: holding.id,
    assetId: holding.asset_id,
    assetClass: holding.asset.asset_class as AssetClass,
    currency: holding.asset.currency,
    sleeve: holding.sleeve as Sleeve,
    currentValueMinor: holding.current_value_minor,
    currentValueCurrency: holding.current_value_currency,
    currentFxToDisplay: holding.current_fx_to_display,
    transactions: transactions.map((transaction) => ({
      type: transaction.type,
      qty: transaction.qty,
      priceMinor: transaction.price_minor,
      feesMinor: transaction.fees_minor,
      fxRate: transaction.fx_rate,
      datetime: transaction.datetime,
    })),
  }
}

export async function getOwnerHoldingsData(supabase: OwnerApiClient, userId: string) {
  const [holdingsResult, transactionsResult] = await Promise.all([
    supabase
      .from('holdings')
      .select('*, asset:assets(*)')
      .eq('user_id', userId)
      .order('created_at'),
    supabase
      .from('asset_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('datetime'),
  ])
  const holdings = requireData(holdingsResult.data, holdingsResult.error) as unknown as HoldingWithAsset[]
  const transactions = requireData(transactionsResult.data, transactionsResult.error)
  const transactionsByHolding = new Map<string, AssetTransactionRow[]>()
  for (const transaction of transactions) {
    const rows = transactionsByHolding.get(transaction.holding_id) ?? []
    rows.push(transaction)
    transactionsByHolding.set(transaction.holding_id, rows)
  }

  const rows: Array<{
    holding: HoldingWithAsset
    input: HoldingInput
    valued: ValuedHolding
  }> = []
  for (const holding of holdings) {
    const input = toHoldingInput(holding, transactionsByHolding.get(holding.id) ?? [])
    if (!input) continue
    rows.push({ holding, input, valued: valueHolding(input, input.currency) })
  }

  const byCurrency = new Map<string, ValuedHolding[]>()
  for (const row of rows) {
    const currencyRows = byCurrency.get(row.input.currency) ?? []
    currencyRows.push(row.valued)
    byCurrency.set(row.input.currency, currencyRows)
  }

  let unpricedCount = 0
  let excludedCount = 0
  const totals = [...byCurrency.entries()].map(([currency, valuedRows]) => {
    const total = computeTotals(valuedRows, currency)
    unpricedCount += total.unpricedCount
    excludedCount += total.excludedCount
    return {
      currency,
      value_minor: getHoldingsTotal(total),
      cost_minor: total.totalCostMinor.toString(),
      unpriced_count: total.unpricedCount,
      excluded_count: total.excludedCount,
    }
  })

  return {
    holdings: rows.map(({ holding, input, valued }) => ({
      id: holding.id,
      symbol_or_name: holding.asset?.symbol ?? holding.asset?.name ?? '',
      asset_class: input.assetClass,
      sleeve: input.sleeve,
      quantity: String(valued.qty),
      value: valued.effectiveMinor === null
        ? null
        : { amount_minor: valued.effectiveMinor.toString(), currency: input.currency },
      cost: valued.costMinor === null
        ? null
        : { amount_minor: valued.costMinor.toString(), currency: input.currency },
      valuation_source: valued.qty === 0
        ? 'closed_position'
        : valued.unconverted
          ? 'excluded_missing_fx'
          : valued.hasCurrentValue
            ? 'current_value'
            : 'cost_basis',
    })),
    totals,
    valuation_notes: getPortfolioValuationNotes({ unpricedCount, excludedCount }),
  }
}

export function parseBudgetMonth(value: string | null, now = new Date()): string | null {
  if (value === null) {
    return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }).slice(0, 7)
  }
  const match = value.match(/^(\d{4})-(\d{2})$/)
  if (!match) return null
  const month = Number(match[2])
  return month >= 1 && month <= 12 ? value : null
}

function nextMonth(month: string): string {
  const [year, value] = month.split('-').map(Number)
  const next = value === 12 ? [year + 1, 1] : [year, value + 1]
  return `${next[0]}-${String(next[1]).padStart(2, '0')}`
}

function daysRemainingForMonth(month: string, now: Date): number {
  const current = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }).slice(0, 7)
  if (month < current) return 0
  const [year, monthNumber] = month.split('-').map(Number)
  if (month > current) return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return daysRemainingInBangkokMonth(now)
}

export async function getOwnerBudgetsData(
  supabase: OwnerApiClient,
  userId: string,
  month: string,
  now = new Date(),
) {
  const start = `${month}-01T00:00:00+07:00`
  const end = `${nextMonth(month)}-01T00:00:00+07:00`
  const [budgetsResult, expensesResult] = await Promise.all([
    supabase
      .from('budgets')
      .select('*')
      .eq('user_id', userId)
      .eq('period', 'month'),
    supabase
      .from('transactions')
      .select('type, amount_satang, category, datetime')
      .eq('user_id', userId)
      .eq('type', 'expense')
      .gte('datetime', start)
      .lt('datetime', end),
  ])
  const budgets = requireData(budgetsResult.data, budgetsResult.error) as BudgetRow[]
  const expenses = requireData(expensesResult.data, expensesResult.error) as ExpenseRow[]
  const evaluationDate = month === parseBudgetMonth(null, now)
    ? now
    : new Date(`${month}-15T12:00:00+07:00`)

  return {
    month,
    days_remaining: daysRemainingForMonth(month, now),
    budgets: budgets.map((budget) => {
      const status = budgetStatus(budget, expenses, evaluationDate)
      return {
        id: budget.id,
        scope: budget.scope,
        category: budget.category,
        budget: { amount_minor: String(budget.amount_satang), currency: 'THB' },
        spent: { amount_minor: String(status.spent), currency: 'THB' },
        over: status.over,
      }
    }),
  }
}
