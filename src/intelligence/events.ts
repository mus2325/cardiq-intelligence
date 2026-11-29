export const eventNames = [
  'explorer_started', 'recommendation_viewed', 'explanation_opened',
  'scenario_inspected', 'decision_confirmed', 'trust_feedback_submitted',
] as const

export type EventName = typeof eventNames[number]
export type TrustRating = 1 | 2 | 3 | 4 | 5
export type Variant = 'A' | 'B'

export const eventLabels: Record<EventName, string> = {
  explorer_started: 'Explorer started',
  recommendation_viewed: 'Recommendations viewed',
  explanation_opened: 'Explanation opened',
  scenario_inspected: 'Scenarios inspected',
  decision_confirmed: 'Demo decision confirmed',
  trust_feedback_submitted: 'Trust feedback submitted',
}

export type Interaction =
  | { name: Exclude<EventName, 'trust_feedback_submitted'> }
  | { name: 'trust_feedback_submitted'; rating: TrustRating }

export type Session<V extends Variant | 'demo'> = {
  id: string
  variant: V
  startedAt: number
}

export type SessionEvent = Interaction & { sessionId: string; timestamp: number }
export type LocalLog = { session: Session<'demo'>; events: readonly SessionEvent[] }

export function recordLocal(log: LocalLog | null, interaction: Interaction, now: number): LocalLog {
  if (log?.events.some(event => event.name === interaction.name)) return log
  const session = log?.session ?? { id: 'local-demo', variant: 'demo', startedAt: now }
  const events = [...log?.events ?? []]
  const timestamp = Math.max(now, events.at(-1)?.timestamp ?? session.startedAt)

  function add(event: Interaction) {
    if (events.some(({ name }) => name === event.name)) return
    const payload = event.name === 'trust_feedback_submitted'
      ? { name: event.name, rating: event.rating }
      : { name: event.name }
    events.push({ ...payload, sessionId: session.id, timestamp })
  }

  add({ name: 'explorer_started' })
  if (interaction.name !== 'explorer_started') add({ name: 'recommendation_viewed' })
  add(interaction)
  return { session, events }
}
