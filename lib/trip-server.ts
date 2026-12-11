// Server-only admin reads + guards for trip sessions. Anonymous participants
// have no RLS policy on the trip tables, so the shared ledger is read here via
// the service-role client AFTER the capability token (the URL) has been treated
// as the credential. Mirrors app/pay/[token]/page.tsx (token → admin read).
// NEVER import from client code.
import { createAdminClient } from '@/lib/supabase/admin'
import { signTripQrUrl } from '@/lib/trip-storage'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'
import { tripExpenseSplitSchema } from '@/lib/validators/session'

export type TripParticipant = { id: string; nickname: string; is_owner: boolean }
export type TripExpense = {
  id: string
  payer_participant_id: string
  title: string
  total_amount_satang: number
  split_among: number
  split_participant_ids: string[] | null
}
export type TripSlip = {
  id: string
  expense_id: string | null
  payer_participant_id: string | null
  amount_satang: number
  ref_code: string | null
  paid_at: string
  confirmed: boolean
}

export type TripLedger = {
  participants: TripParticipant[]
  expenses: TripExpense[]
  slips: TripSlip[]
  qrByExpense: Record<string, string | null>
}

// Resolve a participant by their secret token within a session. Returns null if
// the token doesn't belong to this session.
export async function findParticipant(sessionId: string, participantToken: string) {
  const admin = createAdminClient()
  const { data } = await admin
    .from('session_participants')
    .select('id, is_owner')
    .eq('session_id', sessionId)
    .eq('participant_token', participantToken)
    .maybeSingle()
  return data
}

export async function tripHeadcount(sessionId: string): Promise<number> {
  const admin = createAdminClient()
  const { count } = await admin
    .from('session_participants')
    .select('id', { count: 'exact', head: true })
    .eq('session_id', sessionId)
  return count ?? 0
}

// Full ledger for rendering. QR paths are signed to short-lived URLs.
export async function loadTripLedger(sessionId: string): Promise<TripLedger> {
  const admin = createAdminClient()
  const [{ data: participants }, { data: expenses }, { data: slips }] = await Promise.all([
    admin.from('session_participants').select('id, nickname, is_owner')
      .eq('session_id', sessionId).order('created_at'),
    admin.from('session_expenses')
      .select('id, payer_participant_id, title, total_amount_satang, split_among, split_participant_ids, qr_image_path')
      .eq('session_id', sessionId).order('created_at'),
    admin.from('session_slips')
      .select('id, expense_id, payer_participant_id, amount_satang, ref_code, paid_at, confirmed')
      .eq('session_id', sessionId).not('expense_id', 'is', null).order('created_at'),
  ])

  const qrByExpense: Record<string, string | null> = {}
  for (const e of expenses ?? []) {
    qrByExpense[e.id] = await signTripQrUrl(e.qr_image_path)
  }

  return {
    participants: (participants ?? []) as TripParticipant[],
    // qr_image_path is dropped from the client payload (signed URLs go via
    // qrByExpense instead — raw storage paths never reach the browser).
    expenses: (expenses ?? []).map((e) => ({
      id: e.id,
      payer_participant_id: e.payer_participant_id,
      title: e.title,
      total_amount_satang: e.total_amount_satang,
      split_among: e.split_among,
      split_participant_ids: e.split_participant_ids,
    })),
    slips: (slips ?? []) as TripSlip[],
    qrByExpense,
  }
}

// Pass the caller's client: authenticated writes retain RLS; anonymous writes
// use this only after the route has checked the session and participant token.
export async function validateTripSharers(client: SupabaseClient<Database>, sessionId: string, ids: string[]) {
  const { data, error } = await client.from('session_participants').select('id')
    .eq('session_id', sessionId).in('id', ids)
  if (error) return { error: 'Could not validate participants', status: 500 }
  if (!data || data.length !== ids.length) return { error: 'Invalid split participants', status: 400 }
  return null
}

// The PATCH route delegates its capability-guarded operation here to keep
// service-role access contained in the existing trip server boundary.
export async function editTripExpenseSplitForParticipant(sessionId: string, expenseId: string, body: unknown) {
  const parsed = tripExpenseSplitSchema.safeParse(body)
  if (!parsed.success) return { error: parsed.error.errors[0].message, status: 400 }
  const admin = createAdminClient()
  const { data: session } = await admin.from('payment_sessions').select('id, status, type')
    .eq('id', sessionId).maybeSingle()
  if (!session || session.type !== 'trip' || session.status !== 'open') {
    return { error: 'Session is closed or does not exist', status: 403 }
  }
  const participant = await findParticipant(sessionId, parsed.data.participant_token)
  if (!participant) return { error: 'Not a participant', status: 403 }
  const { data: expense } = await admin.from('session_expenses').select('id, payer_participant_id')
    .eq('id', expenseId).eq('session_id', sessionId).maybeSingle()
  if (!expense) return { error: 'Expense not found', status: 404 }
  if (expense.payer_participant_id !== participant.id) return { error: 'Not the payer', status: 403 }
  const ids = parsed.data.split_participant_ids
  const invalid = await validateTripSharers(admin, sessionId, ids)
  if (invalid) return invalid
  const { error } = await admin.from('session_expenses')
    .update({ split_participant_ids: ids, split_among: ids.length })
    .eq('id', expenseId).eq('session_id', sessionId).eq('payer_participant_id', participant.id)
  return error ? { error: 'Could not edit split', status: 500 } : null
}
