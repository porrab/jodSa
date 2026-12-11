import { createHash, randomBytes } from 'node:crypto'
import { test, expect } from '@playwright/test'
import { env, STORAGE_A } from './helpers/env'
import {
  adminClient,
  findUserByEmail,
  resetAllUserData,
  resetInvestData,
  seedAccount,
  seedBudget,
  seedInvestHolding,
  seedTransaction,
  testUserClient,
} from './helpers/admin'

test.use({ storageState: STORAGE_A })

test('OWNER-API API-3 production isolation, revocation, and page parity', async ({ page }) => {
  test.skip(process.env.JODSA_OWNER_API !== '1', 'Owner-authorized production API verification only')

  const userA = await findUserByEmail(env.userA.email)
  const userB = await findUserByEmail(env.userB.email)
  if (!userA || !userB) throw new Error('Owner API test users are missing')
  const clientA = await testUserClient(userA.id)
  const rawToken = `jds_${randomBytes(32).toString('base64url')}`
  const month = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }).slice(0, 7)

  try {
    await Promise.all([
      resetAllUserData(userA.id), resetAllUserData(userB.id),
      resetInvestData(userA.id), resetInvestData(userB.id),
    ])

    const accountA = await seedAccount(userA.id, 'OWNER API A', 'SCB')
    const accountB = await seedAccount(userB.id, 'OWNER API B', 'KBank')
    await adminClient().from('accounts').update({ opening_balance_satang: 100000 }).eq('id', accountA).eq('user_id', userA.id)
    await adminClient().from('accounts').update({ opening_balance_satang: 777777 }).eq('id', accountB).eq('user_id', userB.id)
    await seedBudget(userA.id, 50000)
    await seedBudget(userB.id, 777777)
    await seedTransaction(userA.id, accountA, { amountSatang: 10000, datetime: new Date().toISOString() })
    await seedInvestHolding(userA.id, { symbol: 'PTT', currentValueMinor: '300000', ledger: [{ type: 'buy', qty: '1', priceMinor: '200000', datetime: new Date().toISOString() }] })
    await seedInvestHolding(userB.id, { symbol: 'AAPL', currentValueMinor: '888888', ledger: [{ type: 'buy', qty: '1', priceMinor: '444444', datetime: new Date().toISOString() }] })

    const { data: tokenRow, error: tokenError } = await clientA.from('api_tokens').insert({
      user_id: userA.id,
      name: 'owner-api-e2e',
      token_hash: createHash('sha256').update(rawToken).digest('hex'),
      prefix: rawToken.slice(0, 8),
    }).select('id').single()
    if (tokenError) throw new Error(tokenError.message)

    const headers = { Authorization: `Bearer ${rawToken}` }
    const [accountsResponse, holdingsResponse, budgetsResponse] = await Promise.all([
      page.request.get('/api/v1/accounts', { headers }),
      page.request.get('/api/v1/holdings', { headers }),
      page.request.get(`/api/v1/budgets?month=${month}`, { headers }),
    ])
    expect(accountsResponse.status()).toBe(200)
    expect(holdingsResponse.status()).toBe(200)
    expect(budgetsResponse.status()).toBe(200)
    const accounts = await accountsResponse.json()
    const holdings = await holdingsResponse.json()
    const budgets = await budgetsResponse.json()

    expect(JSON.stringify([accounts, holdings, budgets])).not.toContain('OWNER API B')
    expect(JSON.stringify([accounts, holdings, budgets])).not.toContain('777777')
    expect(JSON.stringify([accounts, holdings, budgets])).not.toContain('888888')
    expect(accounts.data.total).toEqual({ amount_minor: '90000', currency: 'THB' })
    expect(holdings.data.totals).toContainEqual(expect.objectContaining({ currency: 'THB', value_minor: '300000' }))
    expect(budgets.data.budgets).toContainEqual(expect.objectContaining({
      budget: { amount_minor: '50000', currency: 'THB' },
      spent: { amount_minor: '10000', currency: 'THB' },
    }))

    await page.goto('/accounts')
    await expect(page.getByText('OWNER API A')).toBeVisible()
    await expect(page.getByText(/900\.00/).first()).toBeVisible()
    await page.goto('/invest')
    await expect(page.getByText(/3,000\.00/).first()).toBeVisible()
    await page.goto('/budgets')
    // The budget strip shows whole baht (formatWholeTHB): ฿500 budget, ฿100 spent.
    await expect(page.getByText(/จาก ฿500\b/).first()).toBeVisible()
    await expect(page.getByText(/ใช้ไป ฿100\b/).first()).toBeVisible()

    const { error: revokeError } = await clientA
      .from('api_tokens')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', tokenRow.id)
      .eq('user_id', userA.id)
    if (revokeError) throw new Error(revokeError.message)
    expect((await page.request.get('/api/v1/accounts', { headers })).status()).toBe(401)
  } finally {
    await adminClient().from('api_tokens').delete().eq('user_id', userA.id)
    await adminClient().from('api_tokens').delete().eq('user_id', userB.id)
    await Promise.all([
      resetAllUserData(userA.id), resetAllUserData(userB.id),
      resetInvestData(userA.id), resetInvestData(userB.id),
    ])
  }
})
