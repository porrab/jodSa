'use server'

import { revalidatePath } from 'next/cache'
import { nanoid } from 'nanoid'
import { createClient } from '@/lib/supabase/server'
import { sessionSchema, guestSlipSchema, tripExpenseSchema, splitParticipantIdsSchema } from '@/lib/validators/session'
import { uploadTripQr, copyAccountQrToTrip, TRIP_QR_MAX_BYTES } from '@/lib/trip-storage'
import { validateTripSharers } from '@/lib/trip-server'

export async function createSession(_prev: { error: string }, formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const type = (formData.get('type') as string) === 'trip' ? 'trip' : 'collect'
  const title = ((formData.get('title') as string) ?? '').trim()
  if (!title) return { error: 'กรุณาใส่ชื่อรายการ' }

  // 21-char nanoid (~126 bits) IS the capability token — knowing it = guest access
  const id = nanoid(21)

  if (type === 'trip') {
    // Trip session: no single receiving account, no target. Each payer attaches
    // their own QR per expense.
    const { error } = await supabase.from('payment_sessions').insert({
      id, owner: user.id, account_id: null, type: 'trip', title, target_amount_satang: null,
    })
    if (error) return { error: error.message }

    // Auto-join the owner as a participant so they're in the ledger immediately.
    const { data: profile } = await supabase
      .from('users').select('display_name').eq('id', user.id).single()
    const { error: pErr } = await supabase.from('session_participants').insert({
      session_id: id,
      nickname: profile?.display_name ?? 'เจ้าของทริป',
      participant_token: nanoid(21),
      user_id: user.id,
      is_owner: true,
    })
    if (pErr) return { error: pErr.message }

    revalidatePath('/sessions')
    return { error: '' }
  }

  // collect (existing single-account behavior)
  const targetRaw = formData.get('target_amount_satang') as string | null
  const parsed = sessionSchema.safeParse({
    title,
    account_id: formData.get('account_id'),
    target_amount_satang: targetRaw ? Number(targetRaw) : null,
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const { data: account } = await supabase
    .from('accounts')
    .select('qr_image_path')
    .eq('id', parsed.data.account_id)
    .single()
  if (!account) return { error: 'ไม่พบบัญชี' }
  if (!account.qr_image_path) {
    return { error: 'บัญชีนี้ยังไม่มี QR รับเงิน — อัปโหลดได้ที่หน้าบัญชี' }
  }

  const { error } = await supabase.from('payment_sessions').insert({
    id, owner: user.id, type: 'collect', ...parsed.data,
  })
  if (error) return { error: error.message }

  revalidatePath('/sessions')
  return { error: '' }
}

// Trip: owner adds an expense in-app (authenticated). Unlike the anonymous
// /expenses route, the owner may reuse a saved account QR (qr_account_id) — the
// account is selected through the user-session client so RLS enforces ownership.
export async function addTripExpenseAsOwner(
  sessionId: string,
  formData: FormData,
): Promise<{ error: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const parsed = tripExpenseSchema.omit({ participant_token: true }).safeParse({
    title: formData.get('title'),
    total_amount_satang: Number(formData.get('total_amount_satang')),
    split_participant_ids: formData.getAll('split_participant_ids'),
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }
  const { title, total_amount_satang: total, split_participant_ids: ids } = parsed.data
  const { data: session } = await supabase.from('payment_sessions').select('id')
    .eq('id', sessionId).eq('owner', user.id).eq('type', 'trip').eq('status', 'open').maybeSingle()
  if (!session) return { error: 'Session is closed or does not exist' }

  const { data: me } = await supabase
    .from('session_participants').select('id')
    .eq('session_id', sessionId).eq('user_id', user.id).maybeSingle()
  if (!me) return { error: 'ไม่พบผู้เข้าร่วม' }
  const invalid = await validateTripSharers(supabase, sessionId, ids)
  if (invalid) return { error: invalid.error }

  const expenseId = crypto.randomUUID()
  let qrPath: string | null = null

  const accountId = formData.get('qr_account_id') as string | null
  const file = formData.get('qr')
  if (accountId) {
    // RLS (accounts_select_own) means this returns the account only if the owner
    // actually owns it — the ownership guard.
    const { data: account } = await supabase
      .from('accounts').select('qr_image_path').eq('id', accountId).maybeSingle()
    if (!account?.qr_image_path) return { error: 'บัญชีนี้ไม่มี QR รับเงิน' }
    try {
      qrPath = await copyAccountQrToTrip(account.qr_image_path, sessionId, expenseId)
    } catch {
      return { error: 'ใช้ QR ไม่สำเร็จ' }
    }
  } else if (file instanceof File && file.size > 0) {
    if (!file.type.startsWith('image/')) return { error: 'กรุณาเลือกไฟล์รูปภาพ' }
    if (file.size > TRIP_QR_MAX_BYTES) return { error: 'ไฟล์ใหญ่เกิน 2MB' }
    try {
      qrPath = await uploadTripQr(sessionId, expenseId, file)
    } catch {
      return { error: 'อัปโหลด QR ไม่สำเร็จ' }
    }
  }

  const { error } = await supabase.from('session_expenses').insert({
    id: expenseId,
    session_id: sessionId,
    payer_participant_id: me.id,
    title,
    total_amount_satang: total,
    split_among: ids.length,
    split_participant_ids: ids,
    qr_image_path: qrPath,
  })
  if (error) return { error: error.message }

  revalidatePath(`/sessions/${sessionId}`)
  return { error: '' }
}

export async function editTripExpenseSplitAsOwner(
  sessionId: string,
  expenseId: string,
  participantIds: string[],
): Promise<{ error: string }> {
  const parsed = splitParticipantIdsSchema.safeParse(participantIds)
  if (!parsed.success) return { error: parsed.error.errors[0].message }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }
  const { data: session } = await supabase.from('payment_sessions').select('id')
    .eq('id', sessionId).eq('owner', user.id).eq('type', 'trip').eq('status', 'open').maybeSingle()
  if (!session) return { error: 'Session is closed or does not exist' }
  const { data: me } = await supabase.from('session_participants').select('id')
    .eq('session_id', sessionId).eq('user_id', user.id).maybeSingle()
  if (!me) return { error: 'Not a participant' }
  const { data: expense } = await supabase.from('session_expenses').select('id')
    .eq('id', expenseId).eq('session_id', sessionId).eq('payer_participant_id', me.id).maybeSingle()
  if (!expense) return { error: 'Not the payer' }
  const invalid = await validateTripSharers(supabase, sessionId, parsed.data)
  if (invalid) return { error: invalid.error }
  const { error } = await supabase.from('session_expenses')
    .update({ split_participant_ids: parsed.data, split_among: parsed.data.length })
    .eq('id', expenseId).eq('session_id', sessionId).eq('payer_participant_id', me.id)
  if (error) return { error: error.message }
  revalidatePath(`/sessions/${sessionId}`)
  return { error: '' }
}

// Host-side slip add. The owner inserts directly via their own session, so RLS
// (session_slips_owner_all) is the authority — no token/anon path here. Slips
// land unconfirmed, just like guest submissions: "recorded, not verified".
export async function addSessionSlip(
  sessionId: string,
  input: { amount_satang: number; ref_code: string | null; paid_at: string },
): Promise<{ error: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const parsed = guestSlipSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const { error } = await supabase.from('session_slips').insert({
    session_id: sessionId,
    ...parsed.data,
  })
  if (error) {
    if (error.code === '23505') return { error: 'duplicate' }
    return { error: error.message }
  }

  revalidatePath('/sessions')
  revalidatePath(`/sessions/${sessionId}`)
  return { error: '' }
}

export async function setSessionStatus(id: string, status: 'open' | 'closed') {
  const supabase = await createClient()
  const { error } = await supabase
    .from('payment_sessions')
    .update({ status })
    .eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/sessions')
  revalidatePath(`/sessions/${id}`)
}

export async function deleteSession(id: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('payment_sessions').delete().eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/sessions')
}

export async function setSlipConfirmed(slipId: string, sessionId: string, confirmed: boolean) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('session_slips')
    .update({ confirmed })
    .eq('id', slipId)
  if (error) throw new Error(error.message)
  revalidatePath(`/sessions/${sessionId}`)
}

export async function deleteSlip(slipId: string, sessionId: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('session_slips').delete().eq('id', slipId)
  if (error) throw new Error(error.message)
  revalidatePath(`/sessions/${sessionId}`)
}
