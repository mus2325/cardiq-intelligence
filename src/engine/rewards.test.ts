import { describe, expect, it } from 'vitest'
import { cards, demoSpending } from '../data/fixtures'
import { parseMonthlySpend, rankCards, scoreCard, type Spending } from './rewards'

const zero: Spending = { groceries: 0, dining: 0, travel: 0, transport: 0, shopping: 0, other: 0 }

describe('scoreCard', () => {
  it('annualizes each category and subtracts the annual fee once', () => {
    const result = scoreCard(cards[1], demoSpending)
    expect(result.breakdown.map(row => row.rewardCents)).toEqual([15600, 17280, 17280, 4320, 3360, 3480])
    expect(result.breakdown[0].annualSpendCents).toBe(780000)
    expect(result.grossCents).toBe(61320)
    expect(result.netCents).toBe(51820)
    expect(result.topCategory?.category).toBe('dining')
  })

  it('rounds the total after combining precise category rewards', () => {
    const result = scoreCard(cards[2], { ...zero, groceries: 1, dining: 1, travel: 1 })
    expect(result.breakdown.map(row => row.rewardCents)).toEqual([0, 0, 0, 0, 0, 0])
    expect(result.grossCents).toBe(1)
  })

  it('earns no rewards at zero spend and still subtracts the fee', () => {
    const result = scoreCard(cards[1], zero)
    expect(result.grossCents).toBe(0)
    expect(result.netCents).toBe(-9500)
    expect(result.topCategory).toBeUndefined()
  })

  it.each([-1, Infinity, NaN, 1.5, 100_000_001])('rejects invalid cents (%s)', groceries => {
    expect(() => scoreCard(cards[0], { ...zero, groceries })).toThrow(RangeError)
  })
})

describe('rankCards', () => {
  it('ranks the demo by net value instead of gross rewards', () => {
    expect(rankCards(cards, demoSpending).map(result => result.card.id)).toEqual([
      'verdant-everyday', 'lumen-market', 'waypoint-reserve', 'copperline-cash',
    ])
  })

  it('uses exact values before breaking ties', () => {
    const ranked = rankCards([
      { ...cards[2], id: 'a' },
      { ...cards[0], id: 'z' },
    ], { ...zero, groceries: 1 })
    expect(ranked.map(result => result.netCents)).toEqual([0, 0])
    expect(ranked.map(result => result.card.id)).toEqual(['z', 'a'])
  })

  it('breaks exact ties by lower fee, then stable ID regardless of input order', () => {
    const tied = [
      { ...cards[2], id: 'z' },
      { ...cards[0], id: 'a', annualFeeCents: 2400 },
      { ...cards[2], id: 'b' },
    ]
    const spending = { ...zero, groceries: 10000 }
    for (const input of [tied, [...tied].reverse()]) {
      const ranked = rankCards(input, spending)
      expect(ranked.map(result => result.netCents)).toEqual([2400, 2400, 2400])
      expect(ranked.map(result => result.card.id)).toEqual(['b', 'z', 'a'])
    }
  })
})

describe('parseMonthlySpend', () => {
  it.each([['0', 0], ['.05', 5], ['1.', 100], ['12.30', 1230], ['1000000', 100000000]])(
    'parses %s into %s cents', (input, expected) => expect(parseMonthlySpend(input)).toBe(expected),
  )

  it.each(['', '-1', 'NaN', 'Infinity', '1e3', '1000000.01', '0.001'])(
    'rejects %j', input => expect(parseMonthlySpend(input)).toBeNull(),
  )
})
