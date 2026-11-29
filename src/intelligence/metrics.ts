import { eventNames, type EventName, type Session, type SessionEvent, type Variant } from './events'

export type Filters = { variant: 'all' | Variant; from: string; to: string }
type Rate = { numerator: number; denominator: number; value: number | null }
const dayMs = 86_400_000

function validTime(value: number) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15
}

function utcDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const time = Date.parse(value)
  return validTime(time) && new Date(time).toISOString().slice(0, 10) === value ? time : null
}

export function dateWindow({ from, to }: Filters) {
  const start = from ? utcDay(from) : 0
  const end = to ? utcDay(to) : 8.64e15
  return start === null || end === null || start > end ? null : { start, end: end + (to ? dayMs : 1) }
}

function rate(numerator: number, denominator: number): Rate {
  return { numerator, denominator, value: denominator ? 100 * numerator / denominator : null }
}

export function summarize(
  sessions: readonly Session<Variant>[],
  events: readonly SessionEvent[],
  filters: Filters,
) {
  const window = dateWindow(filters)
  const selected = new Map<string, Session<Variant>>()
  if (window) {
    for (const session of sessions) {
      if (validTime(session.startedAt) && session.startedAt >= window.start && session.startedAt < window.end &&
          (filters.variant === 'all' || filters.variant === session.variant) && !selected.has(session.id)) {
        selected.set(session.id, session)
      }
    }
  }

  const grouped = new Map<string, SessionEvent[]>()
  for (const event of events) {
    const session = selected.get(event.sessionId)
    if (!session || !validTime(event.timestamp) || event.timestamp < session.startedAt || !eventNames.includes(event.name)) continue
    if (event.name === 'trust_feedback_submitted' && (!Number.isInteger(event.rating) || event.rating < 1 || event.rating > 5)) continue
    const group = grouped.get(event.sessionId) ?? []
    group.push(event)
    grouped.set(event.sessionId, group)
  }

  let started = 0
  let viewed = 0
  let explained = 0
  let inspected = 0
  const ratings: number[] = []
  const durations: number[] = []

  for (const [id, group] of grouped) {
    group.sort((a, b) => a.timestamp - b.timestamp || eventNames.indexOf(a.name) - eventNames.indexOf(b.name))
    const first = new Map<EventName, SessionEvent>()
    for (const event of group) {
      if (first.has(event.name)) continue
      if (event.name === 'explorer_started') {
        if (event.timestamp === selected.get(id)?.startedAt) first.set(event.name, event)
      } else if (first.has(event.name === 'recommendation_viewed' ? 'explorer_started' : 'recommendation_viewed')) {
        first.set(event.name, event)
      }
    }

    const start = first.get('explorer_started')
    if (!start) continue
    started++
    if (first.has('recommendation_viewed')) viewed++
    if (first.has('explanation_opened')) explained++
    if (first.has('scenario_inspected')) inspected++
    const decision = first.get('decision_confirmed')
    if (decision) durations.push((decision.timestamp - start.timestamp) / 1000)
    const feedback = first.get('trust_feedback_submitted')
    if (feedback?.name === 'trust_feedback_submitted') ratings.push(feedback.rating)
  }

  durations.sort((a, b) => a - b)
  const middle = Math.floor(durations.length / 2)
  const medianSeconds = durations.length
    ? (durations[middle] + durations[Math.floor((durations.length - 1) / 2)]) / 2
    : null

  return {
    sessions: selected.size, started, viewed, confirmed: durations.length,
    viewedRate: rate(viewed, started),
    confirmedRate: rate(durations.length, viewed),
    completionRate: rate(durations.length, started),
    explanationRate: rate(explained, viewed),
    scenarioRate: rate(inspected, viewed),
    responseRate: rate(ratings.length, viewed),
    missingFeedback: viewed - ratings.length,
    trustMean: ratings.length ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length : null,
    medianSeconds,
  }
}
