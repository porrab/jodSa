import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'

export async function getAccountBalances(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .rpc('owner_account_balances', { p_user_id: userId })
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
  return new Map((data ?? []).map((row) => [row.account_id, row.balance_satang]))
}
