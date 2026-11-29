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

export interface Card {
  id: string
  name: string
  theme: 'forest' | 'ink' | 'sand' | 'plum'
  annualFeeCents: number
  rates: Record<Category, number>
}

export const maxMonthlyCents = 100_000_000
const unitsPerCent = 10_000

export function parseMonthlySpend(value: string): number | null {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null
  const [dollars, cents = ''] = value.split('.')
  const amount = Number(dollars) * 100 + Number(cents.padEnd(2, '0'))
  return amount <= maxMonthlyCents ? amount : null
}

export function scoreCard(card: Card, spending: Spending) {
  const breakdown = categories.map(([category, label]) => {
    const monthlyCents = spending[category]
    if (!Number.isSafeInteger(monthlyCents) || monthlyCents < 0 || monthlyCents > maxMonthlyCents) {
      throw new RangeError('Monthly spend must be an integer in cents within the supported range.')
    }
    const annualSpendCents = monthlyCents * 12
    const rate = card.rates[category]
    // Convert percentage points to basis points before multiplying integer cents.
    const rewardUnits = annualSpendCents * Math.round(rate * 100)
    return { category, label, rate, annualSpendCents, rewardUnits, rewardCents: Math.round(rewardUnits / unitsPerCent) }
  })
  const grossUnits = breakdown.reduce((total, row) => total + row.rewardUnits, 0)
  const netUnits = grossUnits - card.annualFeeCents * unitsPerCent
  const grossCents = Math.round(grossUnits / unitsPerCent)
  const topCategory = breakdown.reduce<(typeof breakdown)[number] | undefined>(
    (best, row) => row.rewardUnits > (best?.rewardUnits ?? 0) ? row : best,
    undefined,
  )
  return { card, breakdown, grossCents, netCents: grossCents - card.annualFeeCents, netUnits, topCategory }
}

export function rankCards(cards: readonly Card[], spending: Spending) {
  return cards.map(card => scoreCard(card, spending)).sort((a, b) =>
    b.netUnits - a.netUnits ||
    a.card.annualFeeCents - b.card.annualFeeCents ||
    (a.card.id < b.card.id ? -1 : Number(a.card.id > b.card.id)),
  )
}
