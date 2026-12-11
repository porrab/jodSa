import { NextResponse } from 'next/server'
import { authorizeOwnerRequest } from '@/lib/api/owner-token'
import { getOwnerAccountsData } from '@/lib/api/owner-data'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET(request: Request) {
  const admin = createAdminClient()
  const authorization = await authorizeOwnerRequest(request, admin)
  if (!authorization.ok) return authorization.response
  try {
    const data = await getOwnerAccountsData(admin, authorization.userId)
    return NextResponse.json({ data, generated_at: new Date().toISOString() })
  } catch {
    return NextResponse.json({ error: 'Unable to load accounts' }, { status: 500 })
  }
}
