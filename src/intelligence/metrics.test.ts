import { describe, expect, it } from 'vitest'
import { recordLocal, type Session, type SessionEvent, type Variant } from './events'
import { dateWindow, summarize, type Filters } from './metrics'
import { generateSynthetic } from './synthetic'

const date = Date.parse('2026-10-01')
const filters: Filters = { from: '2026-10-01', to: '2026-10-01', variant: 'all' }
const sessions: Session<Variant>[] = [
  { id: 'one', variant: 'A', startedAt: date },
  { id: 'two', variant: 'A', startedAt: date },
  { id: 'three', variant: 'A', startedAt: date },
  { id: 'four', variant: 'B', startedAt: date + 86_399_000 },
  { id: 'next', variant: 'B', startedAt: date + 86_400_000 },
]
const event = (sessionId: string, name: Exclude<SessionEvent['name'], 'trust_feedback_submitted'>, timestamp = date): SessionEvent => ({ sessionId, name, timestamp })
const events: SessionEvent[] = [
  event('two', 'decision_confirmed', date + 10_000),
  event('one', 'decision_confirmed', date + 40_000),
  event('one', 'decision_confirmed', date + 30_000),
  event('one', 'explanation_opened', date + 8_000),
  event('one', 'explanation_opened', date + 7_000),
  event('one', 'scenario_inspected', date + 6_000),
  event('one', 'scenario_inspected', Infinity),
  event('one', 'recommendation_viewed', date - 1),
  event('three', 'recommendation_viewed', date - 1),
  event('three', 'recommendation_viewed', date + 0.5),
  event('two', 'scenario_inspected', date + 4_000), // before viewing
  event('one', 'recommendation_viewed', date + 5_000),
  event('two', 'recommendation_viewed', date + 5_000),
  event('one', 'explorer_started'),
  event('one', 'explorer_started'),
  event('two', 'explorer_started'),
  event('three', 'explorer_started'),
  event('four', 'explorer_started', sessions[3].startedAt),
  event('four', 'recommendation_viewed', date + 86_401_000),
  event('next', 'explorer_started', sessions[4].startedAt),
  { sessionId: 'one', name: 'trust_feedback_submitted', timestamp: date + 21_000, rating: 2 },
  { sessionId: 'one', name: 'trust_feedback_submitted', timestamp: date + 20_000, rating: 4 },
]

describe('synthetic metrics', () => {
  it('computes unique funnel and optional metrics from out-of-order and duplicate events', () => {
    const result = summarize(sessions, events, { ...filters, variant: 'A' })
    expect(result).toMatchObject({
      sessions: 3, started: 3, viewed: 2, confirmed: 2,
      viewedRate: { numerator: 2, denominator: 3 },
      confirmedRate: { value: 100, numerator: 2, denominator: 2 },
      explanationRate: { value: 50, numerator: 1, denominator: 2 },
      scenarioRate: { value: 50, numerator: 1, denominator: 2 },
      responseRate: { value: 50, numerator: 1, denominator: 2 },
      missingFeedback: 1, trustMean: 4, medianSeconds: 20,
    })
    expect(result.completionRate.value).toBeCloseTo(66.67, 2)
    expect(events[0].name).toBe('decision_confirmed')
  })

  it('filters on UTC start dates and retains later events in eligible sessions', () => {
    const result = summarize(sessions, events, { ...filters, variant: 'B' })
    expect(result).toMatchObject({ sessions: 1, viewed: 1, confirmed: 0, trustMean: null, medianSeconds: null, missingFeedback: 1 })
  })

  it('rejects impossible ranges and displays empty segments as unavailable metrics', () => {
    expect(dateWindow({ ...filters, from: '2026-02-30' })).toBeNull()
    expect(dateWindow({ ...filters, from: '2026-10-02' })).toBeNull()
    const result = summarize(sessions, events, { ...filters, from: '2026-09-30', to: '2026-09-30' })
    expect(result).toMatchObject({
      sessions: 0, trustMean: null, medianSeconds: null,
      completionRate: { value: null, numerator: 0, denominator: 0 },
      responseRate: { value: null, numerator: 0, denominator: 0 },
    })
  })

  it('reproduces the same two-arm data from the seed', () => {
    const generated = generateSynthetic()
    expect(generateSynthetic()).toEqual(generated)
    expect(generateSynthetic(8)).not.toEqual(generated)
    expect(generated.sessions.filter(session => session.variant === 'A')).toHaveLength(280)
    expect(generated.sessions.filter(session => session.variant === 'B')).toHaveLength(280)
    expect(summarize(generated.sessions, generated.events, filters).started).toBe(40)
  })
})

it('starts only on an explicit action, records an eligible view, and deduplicates without carrying arbitrary fields', () => {
  const click = { name: 'decision_confirmed', spending: 350, chosenCard: 'private' } as const
  const log = recordLocal(null, click, date)
  expect(log.session).toEqual({ id: 'local-demo', variant: 'demo', startedAt: date })
  expect(log.events.map(({ name }) => name)).toEqual(['explorer_started', 'recommendation_viewed', 'decision_confirmed'])
  expect(log.events[2]).toEqual({ name: 'decision_confirmed', sessionId: 'local-demo', timestamp: date })
  expect(recordLocal(log, click, date + 1000)).toEqual(log)
  const feedback = recordLocal(log, { name: 'trust_feedback_submitted', rating: 4 }, date - 1)
  expect(feedback.events.at(-1)).toMatchObject({ timestamp: date, rating: 4 })
  expect(recordLocal(feedback, { name: 'trust_feedback_submitted', rating: 5 }, date + 1000)).toEqual(feedback)
})
