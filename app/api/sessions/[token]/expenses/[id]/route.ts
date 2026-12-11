import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { editTripExpenseSplitForParticipant } from '@/lib/trip-server'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ token: string; id: string }> },
) {
  const { token, id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid expense id' }, { status: 400 })
  }
  let body: unknown
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const result = await editTripExpenseSplitForParticipant(token, id, body)
  return result
    ? NextResponse.json({ error: result.error }, { status: result.status })
    : NextResponse.json({ ok: true })
}
