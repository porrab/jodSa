import { getTranslations } from 'next-intl/server'
import { createClient, getUser } from '@/lib/supabase/server'
import SettingsClient from './settings-client'

export default async function SettingsPage() {
  const t = await getTranslations('settings')
  const user = await getUser()
  const supabase = await createClient()
  const { data: apiTokens } = user
    ? await supabase
      .from('api_tokens')
      .select('id, name, prefix, created_at, last_used_at, revoked_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
    : { data: [] }

  return (
    <div className="space-y-6">
      <h1 className="text-[28px] font-bold leading-[1.7]">{t('title')}</h1>
      <SettingsClient email={user?.email ?? ''} apiTokens={apiTokens ?? []} />
    </div>
  )
}
