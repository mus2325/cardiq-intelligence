export const categories = [
  ['groceries', 'Groceries'],
  ['dining', 'Dining'],
  ['travel', 'Travel'],
  ['transport', 'Gas / transit'],
  ['shopping', 'Online shopping'],
  ['other', 'Other'],
] as const

export type Category = (typeof categories)[number][0]
export type Spending = Record<Category, number>

export const scenarios = ['low', 'base', 'high'] as const
export type Scenario = (typeof scenarios)[number]
type Constraint = { kind: 'excluded' } | {
  kind: 'capped'
  annualCapCents: number
  fallbackRate: number
}

export interface Card {
  id: string
  name: string
  theme: 'forest' | 'ink' | 'sand' | 'plum'
  annualFeeCents: number
  rates: Record<Category, number>
  constraints?: Partial<Record<Category, Constraint>>
  redemptionBps?: Record<Scenario, number>
}

export const maxMonthlyCents = 100_000_000
const maxAnnualCents = maxMonthlyCents * 12
const parBps = 10_000
// Spend cents × rate basis points × redemption basis points.
const unitsPerCent = 100_000_000n
const flatRedemption = { low: parBps, base: parBps, high: parBps }

export function parseMonthlySpend(value: string): number | null {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null
  const [dollars, cents = ''] = value.split('.')
  const amount = Number(dollars) * 100 + Number(cents.padEnd(2, '0'))
  return amount <= maxMonthlyCents ? amount : null
}

export function classifyMonthlySpend(value: string) {
  if (value.trim() === '') return { kind: 'unknown' } as const
  const cents = parseMonthlySpend(value)
  return cents === null ? { kind: 'invalid' } as const : { kind: 'known', cents } as const
}

function isBoundedInteger(value: number, maximum: number) {
  return Number.isSafeInteger(value) && value >= 0 && value <= maximum
}

function rateBps(rate: number) {
  const bps = Math.round(rate * 100)
  if (!isBoundedInteger(bps, parBps) || rate !== bps / 100) {
    throw new RangeError('Rates must be percentages between 0 and 100 with up to two decimals.')
  }
  return BigInt(bps)
}

export function validateCard(card: Card) {
  if (!isBoundedInteger(card.annualFeeCents, maxAnnualCents)) {
    throw new RangeError('Annual fee cents are out of bounds.')
  }
  const redemption = card.redemptionBps ?? flatRedemption
  if (!scenarios.every(key => isBoundedInteger(redemption[key], 2 * parBps)) ||
      redemption.low > redemption.base || redemption.base > redemption.high) {
    throw new RangeError('Redemption basis points must be ordered and between 0 and 20,000.')
  }
  for (const [category] of categories) {
    const headline = rateBps(card.rates[category])
    const rule = card.constraints?.[category]
    if (!rule || rule.kind === 'excluded') continue
    if (!isBoundedInteger(rule.annualCapCents, maxAnnualCents) || rateBps(rule.fallbackRate) > headline) {
      throw new RangeError('A cap must be bounded annual spend cents, with a fallback at or below the headline rate.')
    }
  }
}

function roundedCents(units: bigint) {
  return Number((units + unitsPerCent / 2n) / unitsPerCent)
}

export function scoreCard(card: Card, spending: Spending, scenario: Scenario = 'base') {
  validateCard(card)
  const redemptionBps = (card.redemptionBps ?? flatRedemption)[scenario]
  const redemption = BigInt(redemptionBps)
  const breakdown = categories.map(([category, label]) => {
    const monthlyCents = spending[category]
    if (!isBoundedInteger(monthlyCents, maxMonthlyCents)) {
      throw new RangeError('Monthly spend must be an integer in cents within the supported range.')
    }
    const annualSpendCents = monthlyCents * 12
    const rate = card.rates[category]
    const rule = card.constraints?.[category]
    const eligibleCents = rule?.kind === 'excluded' ? 0 : annualSpendCents
    const headlineCents = rule?.kind === 'capped' ? Math.min(eligibleCents, rule.annualCapCents) : eligibleCents
    const fallbackCents = eligibleCents - headlineCents
    const fallbackRate = rule?.kind === 'capped' ? rule.fallbackRate : 0
    const headlineUnits = BigInt(headlineCents) * rateBps(rate) * redemption
    const fallbackUnits = BigInt(fallbackCents) * rateBps(fallbackRate) * redemption
    const rewardUnits = headlineUnits + fallbackUnits
    return {
      category, label, rate, rule, annualSpendCents, eligibleCents, headlineCents, fallbackCents, fallbackRate,
      headlineRewardCents: roundedCents(headlineUnits), fallbackRewardCents: roundedCents(fallbackUnits),
      rewardUnits, rewardCents: roundedCents(rewardUnits),
    }
  })
  const grossUnits = breakdown.reduce((total, row) => total + row.rewardUnits, 0n)
  const netUnits = grossUnits - BigInt(card.annualFeeCents) * unitsPerCent
  const grossCents = roundedCents(grossUnits)
  const topCategory = breakdown.reduce<(typeof breakdown)[number] | undefined>(
    (best, row) => row.rewardUnits > (best?.rewardUnits ?? 0n) ? row : best,
    undefined,
  )
  return { card, redemptionBps, breakdown, grossCents, netCents: grossCents - card.annualFeeCents, netUnits, topCategory }
}

export function rankCards(cards: readonly Card[], spending: Spending, scenario: Scenario = 'base') {
  return cards.map(card => scoreCard(card, spending, scenario)).sort((a, b) => {
    if (a.netUnits !== b.netUnits) return a.netUnits > b.netUnits ? -1 : 1
    return a.card.annualFeeCents - b.card.annualFeeCents ||
      (a.card.id < b.card.id ? -1 : Number(a.card.id > b.card.id))
  })
}

export function compareScenarios(cards: readonly Card[], spending: Spending) {
  const cases = scenarios.map(scenario => {
    const ranking = rankCards(cards, spending, scenario)
    const leaders = ranking.filter(result => result.netCents === ranking[0]?.netCents)
    return { scenario, ranking, leaders }
  })
  const [low, base, high] = cases
  const sameLeaders = cases.every(({ leaders }) =>
    leaders.length === base.leaders.length &&
    leaders.every(({ card }) => base.leaders.some(result => result.card.id === card.id)),
  )
  const stability = !sameLeaders ? 'changes' : base.leaders.length === 1 ? 'stable' : 'no-unique-leader'
  const results = base.ranking.map(result => {
    const lowResult = low.ranking.find(({ card }) => card.id === result.card.id)!
    const highResult = high.ranking.find(({ card }) => card.id === result.card.id)!
    return { ...result, low: lowResult, high: highResult }
  })
  return { cases, stability, results }
}
