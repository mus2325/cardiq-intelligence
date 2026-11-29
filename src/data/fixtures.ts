import type { Card, Spending } from '../engine/rewards'

export const demoSpending: Spending = {
  groceries: 65000,
  dining: 36000,
  travel: 24000,
  transport: 18000,
  shopping: 28000,
  other: 29000,
}

export const cards: readonly Card[] = [
  {
    id: 'verdant-everyday',
    name: 'Verdant Everyday',
    theme: 'forest',
    annualFeeCents: 0,
    constraints: { groceries: { kind: 'capped', annualCapCents: 600000, fallbackRate: 1 } },
    rates: { groceries: 4, dining: 3, travel: 1, transport: 2, shopping: 1, other: 1 },
  },
  {
    id: 'waypoint-reserve',
    name: 'Waypoint Reserve',
    theme: 'ink',
    annualFeeCents: 9500,
    redemptionBps: { low: 7000, base: 10000, high: 13500 },
    rates: { groceries: 2, dining: 4, travel: 6, transport: 2, shopping: 1, other: 1 },
  },
  {
    id: 'copperline-cash',
    name: 'Copperline Cash',
    theme: 'sand',
    annualFeeCents: 0,
    rates: { groceries: 2, dining: 2, travel: 2, transport: 2, shopping: 2, other: 2 },
  },
  {
    id: 'lumen-market',
    name: 'Lumen Market',
    theme: 'plum',
    annualFeeCents: 4900,
    constraints: {
      shopping: { kind: 'capped', annualCapCents: 240000, fallbackRate: 1 },
      other: { kind: 'excluded' },
    },
    rates: { groceries: 3, dining: 2, travel: 1, transport: 1, shopping: 5, other: 1.5 },
  },
]
