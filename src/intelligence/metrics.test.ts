import { describe, expect, it } from 'vitest'
import { recordLocal, type Session, type SessionEvent, type Variant } from './events'
import { dateWindow, sessionDurationMs, summarize, type Filters } from './metrics'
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

it('records only the observed action and deduplicates without carrying arbitrary fields', () => {
  const click = { name: 'decision_confirmed', spending: 350, chosenCard: 'private' } as const
  const log = recordLocal(null, click, date)
  expect(log.session).toEqual({ id: 'local-demo', variant: 'demo', startedAt: date })
  expect(log.events).toEqual([{ name: 'decision_confirmed', sessionId: 'local-demo', timestamp: date }])
  expect(recordLocal(log, click, date + 1000)).toEqual(log)
  const feedback = recordLocal(log, { name: 'trust_feedback_submitted', rating: 4 }, date - 1)
  expect(feedback.events.at(-1)).toMatchObject({ timestamp: date, rating: 4 })
  expect(recordLocal(feedback, { name: 'trust_feedback_submitted', rating: 5 }, date + 1000)).toEqual(feedback)
})

it('records isolated feedback without creating a start or observed view', () => {
  const log = recordLocal(null, { name: 'trust_feedback_submitted', rating: 5 }, date)
  expect(log.events.map(event => event.name)).toEqual(['trust_feedback_submitted'])
})

it('uses the first eligible decision as the strict cutoff for optional exploration', () => {
  const start = event('one', 'explorer_started')
  const view = event('one', 'recommendation_viewed', date + 100)
  const scopedEvents: SessionEvent[] = [
    event('one', 'scenario_inspected', date + 400),
    event('one', 'decision_confirmed', date + 500),
    event('one', 'decision_confirmed', date + 20), // before view
    event('one', 'scenario_inspected', date + 20), // before view
    event('one', 'scenario_inspected', date + 300), // same millisecond as first eligible decision
    event('one', 'decision_confirmed', date + 300),
    event('one', 'explanation_opened', date + 200),
    { sessionId: 'one', name: 'trust_feedback_submitted', timestamp: date + 90, rating: 1 },
    { sessionId: 'one', name: 'trust_feedback_submitted', timestamp: date + 350, rating: 5 },
    view, start,
  ]
  const result = summarize(sessions.slice(0, 1), scopedEvents, filters)
  expect(result).toMatchObject({ confirmed: 1, medianSeconds: 0.3, trustMean: 5 })
  expect(result.explanationRate.value).toBe(100)
  expect(result.scenarioRate.value).toBe(0)
})

it('requires a matching start and a view before decision, engagement or feedback', () => {
  const scopedEvents: SessionEvent[] = [
    event('one', 'explorer_started', date + 1),
    event('one', 'recommendation_viewed', date + 2),
    event('two', 'explorer_started'),
    event('two', 'decision_confirmed', date + 1),
    event('two', 'explanation_opened', date + 1),
    { sessionId: 'two', name: 'trust_feedback_submitted', timestamp: date + 1, rating: 5 },
  ]
  expect(summarize(sessions.slice(0, 2), scopedEvents, filters)).toMatchObject({
    sessions: 2, started: 1, viewed: 0, confirmed: 0, trustMean: null,
    explanationRate: { numerator: 0, denominator: 0 },
  })
})

it('allows feedback at the inclusive session boundary and discards malformed or expired events', () => {
  const end = date + sessionDurationMs
  const scopedEvents: SessionEvent[] = [
    event('one', 'explorer_started'), event('two', 'explorer_started'),
    event('one', 'recommendation_viewed'), event('two', 'recommendation_viewed'),
    event('one', 'decision_confirmed', end),
    event('two', 'decision_confirmed', end + 1),
    event('two', 'scenario_inspected', end + 1),
    event('two', 'explanation_opened', NaN),
    { sessionId: 'one', name: 'trust_feedback_submitted', timestamp: end - 1, rating: 6 as 5 },
    { sessionId: 'one', name: 'trust_feedback_submitted', timestamp: end - 0.5, rating: 2 },
    { sessionId: 'one', name: 'trust_feedback_submitted', timestamp: end, rating: 4 },
    { sessionId: 'two', name: 'trust_feedback_submitted', timestamp: end + 1, rating: 1 },
  ]
  expect(summarize(sessions.slice(0, 2), scopedEvents, filters)).toMatchObject({
    viewed: 2, confirmed: 1, medianSeconds: 1800, missingFeedback: 1, trustMean: 4,
    explanationRate: { numerator: 0, denominator: 2 }, scenarioRate: { numerator: 0, denominator: 2 },
  })
})

it('supports epoch zero and the maximum UTC date without walking past the timestamp range', () => {
  const max = 8.64e15
  const boundarySessions: Session<Variant>[] = [
    { id: 'epoch', variant: 'A', startedAt: 0 },
    { id: 'max', variant: 'A', startedAt: max },
    { id: 'beyond', variant: 'A', startedAt: max + 1 },
  ]
  const boundaryEvents = [
    event('epoch', 'explorer_started', 0),
    event('epoch', 'recommendation_viewed', -1),
    event('max', 'recommendation_viewed', max),
    event('max', 'explorer_started', max),
    event('max', 'decision_confirmed', max + 1),
  ]
  const fullWindow: Filters = { variant: 'all', from: '1970-01-01', to: '+275760-09-13' }
  expect(dateWindow(fullWindow)).toEqual({ start: 0, endInclusive: max })
  expect(dateWindow({ ...fullWindow, to: '275760-09-13' })).toEqual({ start: 0, endInclusive: max })
  expect(dateWindow({ ...fullWindow, to: '275760-09-14' })).toBeNull()
  expect(dateWindow({ ...fullWindow, from: '1969-12-31' })).toBeNull()
  expect(summarize(boundarySessions, boundaryEvents, fullWindow)).toMatchObject({ sessions: 2, started: 2, viewed: 1, confirmed: 0 })
  expect(summarize(boundarySessions, boundaryEvents, { ...fullWindow, from: '', to: '' }).sessions).toBe(2)
})
