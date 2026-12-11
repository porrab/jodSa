// Trip-session ledger math. Money is integer satang throughout (lib/money.ts).
//
// Splits are equal among explicit participants. NULL preserves the legacy
// headcount behavior; the payer never owes themselves in either mode.

export type Participant = { id: string; nickname: string; is_owner: boolean }

export type Expense = {
  id: string
  payer_participant_id: string
  title: string
  total_amount_satang: number
  split_among: number
  split_participant_ids: string[] | null
}

export type Slip = {
  id: string
  expense_id: string | null
  payer_participant_id: string | null
  amount_satang: number
  confirmed: boolean
}

export function perHead(expense: Pick<Expense, 'total_amount_satang' | 'split_among'> & Partial<Pick<Expense, 'split_participant_ids'>>): number {
  const count = expense.split_participant_ids?.length ?? expense.split_among
  return count > 0 ? Math.round(expense.total_amount_satang / count) : 0
}

export function sharersOf(expense: Expense, participants: Participant[]): Participant[] {
  const ids = expense.split_participant_ids
  return ids === null
    ? participants
    : participants.filter((p) => ids.includes(p.id))
}

/** Bound payments to one debtor and bill; overpayments cannot settle other bills. */
export function expenseSettlement(expense: Expense, participantId: string, slips: Slip[]) {
  const payments = slips.filter((s) => s.expense_id === expense.id && s.payer_participant_id === participantId)
  const paid = Math.min(perHead(expense), payments.filter((s) => s.confirmed).reduce((sum, s) => sum + s.amount_satang, 0))
  return {
    paid,
    remaining: Math.max(0, perHead(expense) - paid),
    pending: payments.some((s) => !s.confirmed),
  }
}

export function expensePaymentState(expense: Expense, participants: Participant[], participantId: string, slips: Slip[]) {
  const settlement = expenseSettlement(expense, participantId, slips)
  const included = sharersOf(expense, participants).some((p) => p.id === participantId)
  // Settled wins over a stray unconfirmed duplicate; pending only matters while something remains.
  const status = !included ? 'excluded' : settlement.remaining === 0 ? 'settled' : settlement.pending ? 'pending' : 'owes'
  return { ...settlement, status }
}

export function tripSlipWarnings(amount: number | null, remaining: number, paidAt: string, tripCreatedAt: string) {
  return {
    amountMismatch: amount !== null && amount !== remaining,
    oldSlip: Date.parse(paidAt) < Date.parse(tripCreatedAt) - 86_400_000,
  }
}

/**
 * Per-participant settlement summary across a whole trip.
 * - `owes`: total per-head shares the participant must pay (expenses they didn't front).
 * - `paid`: confirmed payments toward those shares, capped per bill and debtor.
 * - `owedToThem`: remaining shares others owe on bills THIS participant fronted.
 * Returns a map keyed by participant id.
 */
export function computeTripLedger(
  participants: Participant[],
  expenses: Expense[],
  slips: Slip[],
) {
  const summary = new Map<string, { owes: number; paid: number; owedToThem: number }>()
  for (const p of participants) summary.set(p.id, { owes: 0, paid: 0, owedToThem: 0 })

  for (const e of expenses) {
    const share = perHead(e)
    const payer = summary.get(e.payer_participant_id)
    for (const p of sharersOf(e, participants)) {
      if (p.id === e.payer_participant_id) continue
      const settlement = expenseSettlement(e, p.id, slips)
      const s = summary.get(p.id)
      if (s) { s.owes += share; s.paid += settlement.paid }
      if (payer) payer.owedToThem += settlement.remaining
    }
  }

  return summary
}

export type TripDebt = { fromId: string; toId: string; amountSatang: number }

/**
 * J5 — "ใครติดใคร เท่าไหร่": the trip home's focal element. Reuses the same
 * per-head math as `computeTripLedger` (perHead), just re-aggregated per
 * debtor→payer pair instead of per participant, so it can render directly as
 * "บอส → ธนภูมิ ฿420" lines. Only the remaining (unpaid-toward-that-expense)
 * amount counts; fully-settled pairs are omitted. Sorted largest first.
 */
export function computeTripDebts(
  participants: Participant[],
  expenses: Expense[],
  slips: Slip[],
): TripDebt[] {
  const debts = new Map<string, number>() // key: `${fromId}>${toId}`

  for (const e of expenses) {
    for (const p of sharersOf(e, participants)) {
      if (p.id === e.payer_participant_id) continue
      const { remaining } = expenseSettlement(e, p.id, slips)
      if (remaining <= 0) continue
      const key = `${p.id}>${e.payer_participant_id}`
      debts.set(key, (debts.get(key) ?? 0) + remaining)
    }
  }

  return [...debts.entries()]
    .map(([key, amountSatang]) => {
      const [fromId, toId] = key.split('>')
      return { fromId, toId, amountSatang }
    })
    .sort((a, b) => b.amountSatang - a.amountSatang)
}
