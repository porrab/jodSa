import { test, expect, type Browser, type BrowserContext } from '@playwright/test'
import { env } from './helpers/env'
import { findUserByEmail } from './helpers/admin'
import {
  seedTripSession, deleteTripSession, apiCtx, joinTrip, ensureSwitchOn, clickUntilVisible,
  type SeededTrip,
} from './helpers/trip'

// Authoring only: requires migration 0018 before this can run.
let trip: SeededTrip
test.beforeAll(async () => {
  const owner = await findUserByEmail(env.userA.email)
  if (!owner) throw new Error('Test user A missing')
  trip = await seedTripSession(owner.id, 'QA-TRIP-8 selective split')
})
test.afterAll(async () => { if (trip) await deleteTripSession(trip) })

async function participantPage(browser: Browser, contexts: BrowserContext[], identity: {
  participantId: string; participantToken: string; nickname: string
}) {
  const ctx = await browser.newContext()
  contexts.push(ctx)
  await ctx.addInitScript(({ token, identity }) => {
    localStorage.setItem(`jodsa:trip:${token}`, JSON.stringify(identity))
  }, { token: trip.token, identity })
  const page = await ctx.newPage()
  await page.goto(`/pay/${trip.token}`)
  await expect(page.getByText('รายการในทริป')).toBeVisible()
  return page
}

test('TRIP-FIX: selected sharers, late joiner edit, partial remainder, and pending slip', async ({ browser }) => {
  test.setTimeout(180_000)
  const api = await apiCtx('198.51.100.188')
  const contexts: BrowserContext[] = []
  try {
    const members = []
    for (const nickname of ['แพร', 'แบงค์', 'ส้ม']) {
      const member = await joinTrip(api, trip.token, nickname)
      expect(member.status).toBe(201)
      members.push({ participantId: member.participantId!, participantToken: member.participantToken!, nickname })
    }
    const payer = await participantPage(browser, contexts, {
      participantId: trip.ownerParticipantId, participantToken: trip.ownerParticipantToken, nickname: 'เจ้าของทริป',
    })
    await clickUntilVisible(payer.getByRole('button', { name: 'จดบิล', exact: true }), payer.getByRole('dialog'))
    const add = payer.getByRole('dialog')
    await expect(add.getByRole('checkbox')).toHaveCount(4)
    for (const checkbox of await add.getByRole('checkbox').all()) await expect(checkbox).toBeChecked()
    await add.getByLabel('ชื่อรายการ').fill('แท็กซี่')
    await add.getByLabel('ยอดที่จ่ายไป (บาท)').fill('300')
    await add.getByRole('checkbox', { name: 'แบงค์' }).uncheck()
    await add.getByRole('checkbox', { name: 'ส้ม' }).uncheck()
    await add.getByRole('button', { name: 'บันทึกรายการ', exact: true }).click()
    await expect(add).toBeHidden()

    const prae = await participantPage(browser, contexts, members[0])
    await expect(prae.getByText('คุณต้องจ่ายอีก ฿150.00', { exact: true })).toBeVisible()
    for (const member of members.slice(1)) {
      const excluded = await participantPage(browser, contexts, member)
      await expect(excluded.getByText('ไม่ได้หารรายการนี้', { exact: true })).toBeVisible()
      await expect(excluded.getByRole('button', { name: 'จ่าย / ส่งสลิป' })).toHaveCount(0)
    }

    const late = await joinTrip(api, trip.token, 'มาทีหลัง')
    expect(late.status).toBe(201)
    const latePage = await participantPage(browser, contexts, {
      participantId: late.participantId!, participantToken: late.participantToken!, nickname: 'มาทีหลัง',
    })
    await expect(latePage.getByText('ไม่ได้หารรายการนี้', { exact: true })).toBeVisible()
    await payer.reload()
    await clickUntilVisible(payer.getByRole('button', { name: 'แก้ไขคนหาร', exact: true }), payer.getByRole('dialog'))
    const edit = payer.getByRole('dialog')
    await expect(edit.getByRole('checkbox', { name: 'มาทีหลัง' })).not.toBeChecked()
    await edit.getByRole('checkbox', { name: 'มาทีหลัง' }).check()
    await edit.getByRole('button', { name: 'บันทึกคนหาร', exact: true }).click()
    await expect(edit).toBeHidden()
    await latePage.reload()
    await expect(latePage.getByText('คุณต้องจ่ายอีก ฿100.00', { exact: true })).toBeVisible()

    await prae.reload()
    await clickUntilVisible(prae.getByRole('button', { name: 'จ่าย / ส่งสลิป' }), prae.getByRole('dialog'))
    const slip = prae.getByRole('dialog')
    await slip.getByRole('button', { name: 'พิมพ์เอง' }).click()
    await expect(slip.getByLabel('จำนวนเงิน (บาท)')).toHaveValue('100.00')
    await slip.getByLabel('จำนวนเงิน (บาท)').fill('10')
    await slip.getByLabel('วันเวลาที่โอน').fill('2020-01-01T10:00')
    await expect(slip.getByText('ยอดไม่ตรงกับส่วนที่ต้องจ่าย (฿100.00)', { exact: true })).toBeVisible()
    await expect(slip.getByText('สลิปนี้เก่ากว่าวันที่เริ่มทริป', { exact: true })).toBeVisible()
    await slip.getByRole('button', { name: 'ส่งสลิป', exact: true }).click()
    await expect(slip).toBeHidden()
    await expect(prae.getByText('ส่งสลิปแล้ว รอยืนยัน', { exact: true })).toBeVisible()
    await expect(prae.getByRole('button', { name: 'จ่าย / ส่งสลิป' })).toHaveCount(0)

    await payer.reload()
    await Promise.all([
      payer.waitForResponse((res) => res.url().includes('/confirm') && res.status() === 200),
      ensureSwitchOn(payer.getByRole('switch', { name: 'ยืนยันสลิป' }).first()),
    ])
    await prae.reload()
    await expect(prae.getByText('คุณต้องจ่ายอีก ฿90.00', { exact: true })).toBeVisible()
    await expect(prae.getByText('คุณจ่ายรายการนี้แล้ว', { exact: true })).toHaveCount(0)
    await clickUntilVisible(prae.getByRole('button', { name: 'จ่าย / ส่งสลิป' }), prae.getByRole('dialog'))
    const remainder = prae.getByRole('dialog')
    await expect(remainder.getByLabel('จำนวนเงิน (บาท)')).toHaveValue('90.00')
    await remainder.getByRole('button', { name: 'พิมพ์เอง' }).click()
    await remainder.getByLabel('วันเวลาที่โอน').fill('2026-12-12T12:00')
    await remainder.getByRole('button', { name: 'ส่งสลิป', exact: true }).click()
    await expect(remainder).toBeHidden()
    await expect(prae.getByText('ส่งสลิปแล้ว รอยืนยัน', { exact: true })).toBeVisible()
    await expect(prae.getByRole('button', { name: 'จ่าย / ส่งสลิป' })).toHaveCount(0)
  } finally {
    await Promise.all(contexts.map((ctx) => ctx.close()))
    await api.dispose()
  }
})
