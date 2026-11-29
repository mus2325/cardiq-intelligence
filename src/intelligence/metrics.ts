import { eventNames, type Session, type SessionEvent, type Variant } from './events'

export type Filters = { variant: 'all' | Variant; from: string; to: string }
type Rate = { numerator: number; denominator: number; value: number | null }
const dayMs = 86_400_000
const maxTimestamp = 8.64e15
export const sessionDurationMs = 30 * 60_000

function validTime(value: number) {
  return Number.isSafeInteger(value) && value >= 0 && value <= maxTimestamp
}

function utcDay(value: string) {
  const match = /^(\d{4}|[1-9]\d{4,5}|\+\d{6})(-\d{2}-\d{2})$/.exec(value)
  if (!match) return null
  const [, year, monthDay] = match
  const isoYear = year.length === 4 || year.startsWith('+') ? year : `+${year.padStart(6, '0')}`
  const isoDay = isoYear + monthDay
  const time = Date.parse(`${isoDay}T00:00:00.000Z`)
  return validTime(time) && new Date(time).toISOString().startsWith(`${isoDay}T`) ? time : null
}

export function dateWindow({ from, to }: Filters) {
  const start = from ? utcDay(from) : 0
  const endDay = to ? utcDay(to) : maxTimestamp
  if (start === null || endDay === null || start > endDay) return null
  return { start, endInclusive: Math.min(maxTimestamp, endDay + dayMs - 1) }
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
      if (validTime(session.startedAt) && session.startedAt >= window.start && session.startedAt <= window.endInclusive &&
          (filters.variant === 'all' || filters.variant === session.variant) && !selected.has(session.id)) {
        selected.set(session.id, session)
      }
    }
  }

  const grouped = new Map<string, SessionEvent[]>()
  for (const event of events) {
    const session = selected.get(event.sessionId)
    if (!session || !validTime(event.timestamp) || event.timestamp < session.startedAt ||
        event.timestamp > Math.min(maxTimestamp, session.startedAt + sessionDurationMs) ||
        !eventNames.includes(event.name)) continue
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
    group.sort((a, b) => a.timestamp - b.timestamp)
    const start = group.find(event => event.name === 'explorer_started' && event.timestamp === selected.get(id)?.startedAt)
    if (!start) continue
    started++

    const view = group.find(event => event.name === 'recommendation_viewed' && event.timestamp >= start.timestamp)
    if (!view) continue
    viewed++

    const decision = group.find(event => event.name === 'decision_confirmed' && event.timestamp >= view.timestamp)
    // Same-millisecond exploration cannot be established as preceding confirmation.
    const isPreDecision = (event: SessionEvent) =>
      event.timestamp >= view.timestamp && (!decision || event.timestamp < decision.timestamp)
    if (group.some(event => event.name === 'explanation_opened' && isPreDecision(event))) explained++
    if (group.some(event => event.name === 'scenario_inspected' && isPreDecision(event))) inspected++
    if (decision) durations.push((decision.timestamp - start.timestamp) / 1000)

    const feedback = group.find(event => event.name === 'trust_feedback_submitted' && event.timestamp >= view.timestamp)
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
