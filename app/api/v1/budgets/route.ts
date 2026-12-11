import { NextResponse } from 'next/server'
import { authorizeOwnerRequest } from '@/lib/api/owner-token'
import { getOwnerBudgetsData, parseBudgetMonth } from '@/lib/api/owner-data'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET(request: Request) {
  const admin = createAdminClient()
  const authorization = await authorizeOwnerRequest(request, admin)
  if (!authorization.ok) return authorization.response
  const month = parseBudgetMonth(new URL(request.url).searchParams.get('month'))
  if (!month) return NextResponse.json({ error: 'month must be YYYY-MM' }, { status: 400 })
  try {
    const data = await getOwnerBudgetsData(admin, authorization.userId, month)
    return NextResponse.json({ data, generated_at: new Date().toISOString() })
  } catch {
    return NextResponse.json({ error: 'Unable to load budgets' }, { status: 500 })
  }
}
