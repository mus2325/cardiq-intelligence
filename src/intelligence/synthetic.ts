import type { Session, SessionEvent, TrustRating, Variant } from './events'

export const seed = 314159
export const firstDay = '2026-10-01'
export const lastDay = '2026-10-14'
export const dayMs = 86_400_000

// These inputs define illustrative behaviors, independent of the local explorer.
export const assumptions = {
  A: { viewed: 0.86, opened: 0.38, inspected: 0.29, confirmed: 0.63, responded: 0.49, ratingWeights: [5, 9, 26, 43, 17], seconds: [26, 86] },
  B: { viewed: 0.86, opened: 0.52, inspected: 0.32, confirmed: 0.65, responded: 0.52, ratingWeights: [3, 6, 20, 42, 29], seconds: [27, 89] },
} as const

export function generateSynthetic(initialSeed = seed) {
  let state = initialSeed >>> 0
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 2 ** 32
  }
  const sessions: Session<Variant>[] = []
  const events: SessionEvent[] = []

  for (let day = 0; day < 14; day++) {
    for (const variant of ['A', 'B'] as const) {
      const model = assumptions[variant]
      for (let i = 0; i < 20; i++) {
        const id = `sim-${day}-${variant}-${i}`
        const startedAt = Date.parse(firstDay) + day * dayMs + Math.floor(random() * (dayMs - 120_000))
        sessions.push({ id, variant, startedAt })
        events.push({ sessionId: id, name: 'explorer_started', timestamp: startedAt })
        if (random() >= model.viewed) continue
        const add = (name: Exclude<SessionEvent['name'], 'trust_feedback_submitted'>, seconds: number) =>
          events.push({ sessionId: id, name, timestamp: startedAt + seconds * 1000 })
        add('recommendation_viewed', 7 + Math.floor(random() * 8))
        if (random() < model.opened) add('explanation_opened', 17)
        if (random() < model.inspected) add('scenario_inspected', 23)
        if (random() < model.confirmed) {
          add('decision_confirmed', model.seconds[0] + Math.floor(random() * (model.seconds[1] - model.seconds[0] + 1)))
        }
        if (random() < model.responded) {
          let draw = random() * 100
          const rating = (model.ratingWeights.findIndex(weight => (draw -= weight) < 0) + 1) as TrustRating
          events.push({ sessionId: id, name: 'trust_feedback_submitted', rating, timestamp: startedAt + 95_000 })
        }
      }
    }
  }
  return { sessions, events }
}
