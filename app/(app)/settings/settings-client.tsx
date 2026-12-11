'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useTheme } from 'next-themes'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Chip } from '@/components/ui/chip'
import { setLocale, deleteOwnAccount } from '@/app/actions/preferences'
import { createClient } from '@/lib/supabase/client'
import { LogOut } from 'lucide-react'
import CsvExport from '@/components/csv-export'
import { VisionSettings } from '@/components/vision-settings'
import { removePushSubscription } from '@/app/actions/notifications'
import { PushSettings } from '@/components/push-settings'
import { createApiToken, revokeApiToken } from '@/app/actions/api-tokens'

type ApiTokenSummary = {
  id: string
  name: string | null
  prefix: string | null
  created_at: string
  last_used_at: string | null
  revoked_at: string | null
}

export default function SettingsClient({ email, apiTokens }: { email: string; apiTokens: ApiTokenSummary[] }) {
  const t = useTranslations('settings')
  const locale = useLocale()
  const { theme, setTheme } = useTheme()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [deleting, setDeleting] = useState(false)
  const [tokenName, setTokenName] = useState('')
  const [newToken, setNewToken] = useState('')
  const [tokenPending, setTokenPending] = useState(false)
  const activeTokenCount = apiTokens.filter((token) => !token.revoked_at).length

  const dateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })

  async function handleCreateToken() {
    setTokenPending(true)
    const result = await createApiToken(tokenName)
    setTokenPending(false)
    if (result.error) return toast.error(t('apiTokenError'))
    setNewToken(result.token)
    setTokenName('')
    router.refresh()
  }

  async function handleRevokeToken(id: string) {
    setTokenPending(true)
    const result = await revokeApiToken(id)
    setTokenPending(false)
    if (result.error) return toast.error(t('apiTokenError'))
    toast.success(t('apiTokenRevoked'))
    router.refresh()
  }

  async function handleCopyToken() {
    await navigator.clipboard.writeText(newToken)
    toast.success(t('apiTokenCopied'))
  }

  function handleLocaleChange(next: string) {
    startTransition(async () => {
      await setLocale(next)
      router.refresh()
    })
  }

  async function handleDeleteAccount() {
    if (!confirm(t('deleteConfirm1'))) return
    if (!confirm(t('deleteConfirm2'))) return
    setDeleting(true)
    const result = await deleteOwnAccount()
    if (result.error) {
      toast.error(result.error)
      setDeleting(false)
      return
    }
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  async function handleLogout() {
    try { if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()
      if (subscription) {
        try { await removePushSubscription(subscription.endpoint) } finally { await subscription.unsubscribe() }
      }
    } } catch { /* Push cleanup must not block sign-out. */ }
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <div className="max-w-xl divide-y divide-border border-y border-border">
          <div className="flex min-h-16 items-center justify-between gap-4 py-3">
            <Label>{t('language')}</Label>
            <div className="flex flex-wrap justify-end gap-2">
              <Chip pressed={locale === 'th'} onClick={() => handleLocaleChange('th')} disabled={isPending}>ไทย</Chip>
              <Chip pressed={locale === 'en'} onClick={() => handleLocaleChange('en')} disabled={isPending}>English</Chip>
            </div>
          </div>
          <div className="flex min-h-16 items-center justify-between gap-4 py-3">
            <Label>{t('theme')}</Label>
            <div className="flex flex-wrap justify-end gap-2">
              {(['light', 'dark', 'system'] as const).map((value) => (
                <Chip key={value} pressed={(theme ?? 'system') === value} onClick={() => setTheme(value)}>{t(`theme${value[0].toUpperCase()}${value.slice(1)}`)}</Chip>
              ))}
            </div>
          </div>
          <CsvExport />
          <VisionSettings />
          <PushSettings />
          <details data-testid="settings-api-tokens" className="py-2">
            <summary className="min-h-11 cursor-pointer py-2"><span className="font-semibold">{t('apiTokenTitle')}</span><span className="ml-2 text-sm text-muted-foreground">{activeTokenCount > 0 ? t('apiTokenActiveCount', { count: activeTokenCount }) : t('apiTokenNone')}</span></summary>
            <section className="space-y-3 pb-3">
            <p className="text-sm text-muted-foreground">{t('apiTokenDescription')}</p>
            <div className="flex gap-2">
              <Input
                value={tokenName}
                onChange={(event) => setTokenName(event.target.value)}
                placeholder={t('apiTokenNamePlaceholder')}
                maxLength={80}
              />
              <Button type="button" size="sm" onClick={handleCreateToken} disabled={tokenPending}>
                {tokenPending ? t('apiTokenWorking') : t('apiTokenCreate')}
              </Button>
            </div>
            {newToken && (
              <div className="space-y-2 rounded-md bg-muted p-3">
                <p className="text-sm font-medium">{t('apiTokenShowOnce')}</p>
                <code className="block break-all text-sm" data-testid="new-owner-api-token">{newToken}</code>
                <Button type="button" variant="outline" size="sm" onClick={handleCopyToken}>{t('apiTokenCopy')}</Button>
              </div>
            )}
            {apiTokens.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('apiTokenEmpty')}</p>
            ) : (
              <ul className="space-y-2">
                {apiTokens.map((token) => (
                  <li key={token.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-3 text-sm">
                    <div>
                      <p className="font-medium">{token.name || token.prefix || 'jds_…'}</p>
                      <p className="text-muted-foreground">{token.prefix}… · {t('apiTokenCreatedAt', { date: dateFormatter.format(new Date(token.created_at)) })}</p>
                      <p className="text-muted-foreground">{token.last_used_at ? t('apiTokenLastUsed', { date: dateFormatter.format(new Date(token.last_used_at)) }) : t('apiTokenNeverUsed')}</p>
                    </div>
                    {token.revoked_at ? (
                      <span className="text-muted-foreground">{t('apiTokenRevoked')}</span>
                    ) : (
                      <Button type="button" variant="outline" size="sm" disabled={tokenPending} onClick={() => handleRevokeToken(token.id)}>{t('apiTokenRevoke')}</Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            </section>
          </details>
          <div className="space-y-2 py-4">
            <p className="text-sm text-muted-foreground">{email}</p>
            <div className="space-y-2 bg-blush p-4">
            <p className="text-sm font-medium text-destructive">{t('dangerZone')}</p>
            <p className="text-sm text-muted-foreground">{t('deleteAccountDesc')}</p>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleDeleteAccount}
              disabled={deleting}
            >
              {deleting ? t('deleting') : t('deleteAccount')}
            </Button>
            </div>
          </div>
          <button type="button" onClick={handleLogout} className="flex min-h-14 w-full items-center gap-3 py-3 text-left font-medium md:hidden">
            <LogOut className="size-4" />{t('logout')}
          </button>
    </div>
  )
}
