import { describe, expect, it } from 'vitest'
import { splitParticipantIdsSchema, tripExpenseSchema, tripExpenseSplitSchema } from '@/lib/validators/session'
import th from '@/messages/th.json'
import en from '@/messages/en.json'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

describe('trip sharer validation', () => {
  it('keeps Thai and English translation key sets identical', () => {
    function keys(value: object, prefix = ''): string[] {
      return Object.entries(value).flatMap(([key, item]) => typeof item === 'object' && item !== null
        ? keys(item, `${prefix}${key}.`) : [`${prefix}${key}`]).sort()
    }
    expect(keys(th)).toEqual(keys(en))
  })
  it.each([undefined, null, [], ['bad-id'], [A, 1], A])('rejects invalid list %j', (value) => {
    expect(splitParticipantIdsSchema.safeParse(value).success).toBe(false)
  })
  it('deduplicates canonical UUIDs and accepts a single personal sharer', () => {
    expect(splitParticipantIdsSchema.parse([A, A.toUpperCase(), B])).toEqual([A, B])
    expect(splitParticipantIdsSchema.parse([A])).toEqual([A])
  })
  it('caps the deduplicated list at 99 participants', () => {
    const ids = Array.from({ length: 100 }, (_, i) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, '0')}`)
    expect(splitParticipantIdsSchema.safeParse(ids.slice(0, 99)).success).toBe(true)
    expect(splitParticipantIdsSchema.safeParse(ids).success).toBe(false)
  })
  it('requires explicit sharers on create and edit and ignores a forged numeric divisor', () => {
    const input = { participant_token: 'secret', title: 'taxi', total_amount_satang: 30000, split_among: 99 }
    expect(tripExpenseSchema.safeParse(input).success).toBe(false)
    expect(tripExpenseSchema.parse({ ...input, split_participant_ids: [A, B] })).not.toHaveProperty('split_among')
    expect(tripExpenseSplitSchema.safeParse({ participant_token: 'secret', split_participant_ids: [] }).success).toBe(false)
  })
})
