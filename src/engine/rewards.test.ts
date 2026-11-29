import { describe, expect, it } from 'vitest'
import { cards, demoSpending } from '../data/fixtures'
import { classifyMonthlySpend, compareScenarios, parseMonthlySpend, rankCards, scoreCard, validateCard, type Card, type Spending } from './rewards'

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
  it('ranks the constrained demo by net value instead of gross rewards', () => {
    expect(rankCards(cards, demoSpending).map(result => result.card.id)).toEqual([
      'verdant-everyday', 'waypoint-reserve', 'copperline-cash', 'lumen-market',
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

describe('reward constraints', () => {
  it.each([
    [40_000, 480_000, 0, 19_200],
    [50_000, 600_000, 0, 24_000],
    [65_000, 600_000, 180_000, 25_800],
  ])('applies the headline and fallback rates at monthly grocery spend %s', (groceries, headline, fallback, rewards) => {
    const result = scoreCard(cards[0], { ...zero, groceries })
    expect(result.breakdown[0]).toMatchObject({
      annualSpendCents: groceries * 12,
      eligibleCents: groceries * 12,
      headlineCents: headline,
      fallbackCents: fallback,
      fallbackRewardCents: fallback / 100,
      rewardCents: rewards,
    })
  })

  it('excludes spending and applies the annual fee even when no rewards are earned', () => {
    const result = scoreCard(cards[3], { ...zero, other: 100_000 })
    expect(result.breakdown[5]).toMatchObject({ annualSpendCents: 1_200_000, eligibleCents: 0, rewardCents: 0 })
    expect(result.netCents).toBe(-4900)
  })

  it('shows when a cap reverses a headline-rate advantage', () => {
    const lumen = cards[3]
    const withoutShoppingCap = { ...lumen, constraints: { other: lumen.constraints?.other } }
    expect(scoreCard(withoutShoppingCap, demoSpending).netCents).toBe(48_980)
    expect(scoreCard(lumen, demoSpending).netCents).toBe(45_140)
    expect(scoreCard(cards[2], demoSpending).netCents).toBe(48_000)
  })

  it.each<Partial<Card>>([
    { annualFeeCents: -1 },
    { constraints: { groceries: { kind: 'capped', annualCapCents: 1.5, fallbackRate: 1 } } },
    { constraints: { groceries: { kind: 'capped', annualCapCents: 100, fallbackRate: 5 } } },
    { rates: { ...cards[0].rates, travel: 1.001 } },
    { redemptionBps: { low: 12_000, base: 10_000, high: 10_000 } },
    { redemptionBps: { low: 0, base: 10_000, high: 20_001 } },
  ])('rejects malformed fixture constraints %j', override => {
    expect(() => validateCard({ ...cards[0], ...override })).toThrow(RangeError)
  })

  it('keeps precise arithmetic across the supported maximum spending and rates', () => {
    const card = {
      ...cards[2],
      rates: Object.fromEntries(Object.keys(zero).map(key => [key, 100])) as Card['rates'],
      redemptionBps: { low: 10_000, base: 10_000, high: 20_000 },
    }
    const spending = Object.fromEntries(Object.keys(zero).map(key => [key, 100_000_000])) as Spending
    expect(scoreCard(card, spending, 'high').netCents).toBe(14_400_000_000)
  })
})

describe('scenario comparison', () => {
  it('changes the leader when redemption changes and deducts the same fee in each case', () => {
    const comparison = compareScenarios(cards, demoSpending)
    expect(comparison.stability).toBe('changes')
    expect(comparison.cases.map(result => result.leaders.map(({ card }) => card.id))).toEqual([
      ['verdant-everyday'], ['verdant-everyday'], ['waypoint-reserve'],
    ])
    const waypoint = comparison.results.find(({ card }) => card.id === 'waypoint-reserve')!
    expect([waypoint.low.netCents, waypoint.netCents, waypoint.high.netCents]).toEqual([33_424, 51_820, 73_282])
    for (const result of [waypoint.low, waypoint, waypoint.high]) {
      expect(result.grossCents - result.netCents).toBe(9500)
    }
  })

  it('is stable in the demo with the no-fee filter', () => {
    const comparison = compareScenarios(cards.filter(card => card.annualFeeCents === 0), demoSpending)
    expect(comparison.stability).toBe('stable')
    expect(comparison.cases.every(({ leaders }) => leaders[0].card.id === 'verdant-everyday')).toBe(true)
  })

  it('reports a displayed tie even when exact values differ and detects a change in the tied set', () => {
    const variable = { ...cards[2], rates: { ...cards[2].rates, groceries: 1.5 }, redemptionBps: { low: 10_000, base: 10_000, high: 20_000 } }
    const comparison = compareScenarios([cards[0], variable], { ...zero, groceries: 2 })
    expect(comparison.cases.map(({ leaders }) => leaders.length)).toEqual([1, 1, 2])
    expect(comparison.cases[2].leaders[0].netCents).toBe(1)
    expect(comparison.stability).toBe('changes')

    const tied = compareScenarios([cards[0], cards[2]], { ...zero, groceries: 1 })
    expect(tied.stability).toBe('no-unique-leader')
    expect(tied.cases.every(({ leaders }) => leaders.length === 2)).toBe(true)
    expect(tied.cases[1].leaders[0].netUnits).not.toBe(tied.cases[1].leaders[1].netUnits)
  })
})

it('distinguishes an unknown amount from zero and invalid input', () => {
  expect(classifyMonthlySpend('')).toEqual({ kind: 'unknown' })
  expect(classifyMonthlySpend('  ')).toEqual({ kind: 'unknown' })
  expect(classifyMonthlySpend('0')).toEqual({ kind: 'known', cents: 0 })
  expect(classifyMonthlySpend('-1')).toEqual({ kind: 'invalid' })
})
