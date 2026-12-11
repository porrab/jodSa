'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { generateOwnerToken } from '@/lib/api/owner-token'
import { createClient } from '@/lib/supabase/server'

const nameSchema = z.string().trim().max(80)
const idSchema = z.string().uuid()

export async function createApiToken(name: string) {
  const parsedName = nameSchema.safeParse(name)
  if (!parsedName.success) return { token: '', error: 'Invalid token name' }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { token: '', error: 'Not authenticated' }
  const generated = generateOwnerToken()
  const { error } = await supabase.from('api_tokens').insert({
    user_id: user.id,
    name: parsedName.data || null,
    token_hash: generated.tokenHash,
    prefix: generated.prefix,
  })
  if (error) return { token: '', error: 'Could not create token' }
  revalidatePath('/settings')
  return { token: generated.token, error: '' }
}

export async function revokeApiToken(id: string) {
  const parsedId = idSchema.safeParse(id)
  if (!parsedId.success) return { error: 'Invalid token' }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }
  const { error } = await supabase
    .from('api_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', parsedId.data)
    .eq('user_id', user.id)
    .is('revoked_at', null)
  if (error) return { error: 'Could not revoke token' }
  revalidatePath('/settings')
  return { error: '' }
}
