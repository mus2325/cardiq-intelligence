import { useState } from 'react'
import { ArrowUpRight, BarChart3, FlaskConical, Layers3, ShieldCheck } from 'lucide-react'
import { dateWindow, summarize, type Filters } from './metrics'
import { assumptions, firstDay, generateSynthetic, lastDay, seed } from './synthetic'

const dataset = generateSynthetic()
const defaults: Filters = { variant: 'all', from: firstDay, to: lastDay }
const labels = { all: 'All variants', A: 'Variant A', B: 'Variant B' }
type Metrics = ReturnType<typeof summarize>
type Rate = Metrics['completionRate']
const percent = (value: number | null) => value === null ? '—' : `${value.toFixed(1)}%`
const number = (value: number | null, digits = 1) => value === null ? '—' : value.toFixed(digits)
const rate = ({ value, numerator, denominator }: Rate) => `${percent(value)} · ${numerator} / ${denominator}`
const trust = (m: Metrics) => `${number(m.trustMean, 2)} / 5 · n=${m.responseRate.numerator}`
const time = (m: Metrics) => `${number(m.medianSeconds)} s · n=${m.confirmed}`
const delta = (a: number | null, b: number | null, unit: string, digits = 1) => {
  if (a === null || b === null) return '—'
  const difference = Number((b - a).toFixed(digits))
  return `${difference > 0 ? '+' : ''}${difference.toFixed(digits)} ${unit}`
}

function Funnel({ metrics }: { metrics: Metrics }) {
  const stages = [
    { label: 'Explorer started', count: metrics.started, conversion: null },
    { label: 'Recommendations viewed', count: metrics.viewed, conversion: metrics.viewedRate },
    { label: 'Demo decision confirmed', count: metrics.confirmed, conversion: metrics.confirmedRate },
  ]
  return <section className="intel-panel" aria-labelledby="funnel-title">
    <div className="intel-panel-top"><div><h2 id="funnel-title">Decision funnel</h2><p>Unique sessions at each stage</p></div><BarChart3 aria-hidden="true" size={21} /></div>
    <div className="funnel-bars" aria-hidden="true">
      {stages.map(({ label, count }) => <div key={label}>
        <div className="funnel-label"><span>{label}</span><strong>{count}</strong></div>
        <div className="funnel-track"><span style={{ width: `${metrics.started ? 100 * count / metrics.started : 0}%` }} /></div>
      </div>)}
    </div>
    <table className="intel-table">
      <caption className="sr-only">Decision funnel chart data</caption>
      <thead><tr><th scope="col">Stage</th><th scope="col">Sessions</th><th scope="col">From prior stage</th></tr></thead>
      <tbody>{stages.map(({ label, count, conversion }) => <tr key={label}>
        <th scope="row">{label}</th><td>{count}</td><td>{conversion ? rate(conversion) : 'Entry stage'}</td>
      </tr>)}</tbody>
    </table>
  </section>
}

function ExperimentPlan() {
  return <section className="intel-panel experiment-plan" aria-labelledby="plan-title">
    <div className="intel-panel-top"><div><h2 id="plan-title">Experiment plan</h2><p>Proposed protocol for a future study</p></div><FlaskConical aria-hidden="true" size={21} /></div>
    <div className="plan-grid">
      <div><h3>Hypothesis</h3><p>A concise explanation up front improves reported trust without adding meaningful decision friction. Both variants retain the same ranking, disclosures, optional feedback prompt, and expandable details.</p></div>
      <div><h3>Eligibility, assignment, and exposure</h3><p>Enroll consenting prototype sessions that reach their first valid result. Randomize 1:1 by session before showing results. Keep the assignment fixed through repeat views, log first exposure once, and analyze by assigned arm among exposed sessions.</p></div>
      <div><h3>Primary metric and guardrails</h3><p>Primary target is at least +0.20 points on mean trust (1–5) among respondents. Check response rates and missingness. Guardrails use exposed-session decision completion (B may fall by at most 3 pp) and median start-to-confirmation time among completers (B may increase by at most 5 seconds).</p></div>
      <div><h3>Sample size and stopping</h3><p>Before launch, estimate rating variance, response rate and guardrail baselines in a pilot. Power a two-sided test for a 0.20-point difference at 80% power and 5% alpha, inflate for nonresponse, and use the largest sample required by the primary metric or guardrails. Run for at least two full weeks and until the pre-set sample is reached. Set a maximum duration before launch and report an underpowered run as inconclusive. Review early only for safety, privacy, or broken instrumentation.</p></div>
    </div>
    <div className="decision-note"><strong>Conditional decision</strong><p>Advance B to a follow-up study only if the pre-registered analysis meets the trust target and guardrails, and response imbalance does not undermine interpretation. Otherwise keep the simpler treatment or revise and retest. Optional responses and completer-only timing can introduce selection bias. Novelty may fade. Synthetic metrics provide no evidence of impact.</p></div>
  </section>
}

export function Dashboard() {
  const [filters, setFilters] = useState(defaults)
  const metrics = summarize(dataset.sessions, dataset.events, filters)
  const a = summarize(dataset.sessions, dataset.events, { ...filters, variant: 'A' })
  const b = summarize(dataset.sessions, dataset.events, { ...filters, variant: 'B' })
  const comparison = [
    { name: 'Recommendations viewed / started', a: rate(a.viewedRate), b: rate(b.viewedRate), diff: delta(a.viewedRate.value, b.viewedRate.value, 'pp') },
    { name: 'Decisions / viewed', a: rate(a.confirmedRate), b: rate(b.confirmedRate), diff: delta(a.confirmedRate.value, b.confirmedRate.value, 'pp') },
    { name: 'Decisions / started', a: rate(a.completionRate), b: rate(b.completionRate), diff: delta(a.completionRate.value, b.completionRate.value, 'pp') },
    { name: 'Explanation opened / viewed', a: rate(a.explanationRate), b: rate(b.explanationRate), diff: delta(a.explanationRate.value, b.explanationRate.value, 'pp') },
    { name: 'Scenarios inspected / viewed', a: rate(a.scenarioRate), b: rate(b.scenarioRate), diff: delta(a.scenarioRate.value, b.scenarioRate.value, 'pp') },
    { name: 'Trust mean among responders', a: trust(a), b: trust(b), diff: delta(a.trustMean, b.trustMean, 'points', 2) },
    { name: 'Trust responses / viewed', a: rate(a.responseRate), b: rate(b.responseRate), diff: delta(a.responseRate.value, b.responseRate.value, 'pp') },
    { name: 'Missing trust feedback', a: `${a.missingFeedback} / ${a.viewed}`, b: `${b.missingFeedback} / ${b.viewed}`, diff: '—' },
    { name: 'Median time to confirm', a: time(a), b: time(b), diff: delta(a.medianSeconds, b.medianSeconds, 's') },
  ]
  const invalidDates = dateWindow(filters) === null

  return <main id="main" className="shell intel-page">
    <section className="intel-hero" aria-labelledby="intelligence-title">
      <div><span className="demo-pill"><span /> Synthetic experiment data</span>
        <h1 id="intelligence-title" tabIndex={-1}>Product intelligence</h1>
        <p>Would showing an explanation sooner improve trust without slowing down a decision?</p>
        <a href="#plan-title">Read the experiment plan <ArrowUpRight size={15} aria-hidden="true" /></a>
      </div>
      <div className="intel-cohort"><Layers3 aria-hidden="true" size={23} /><strong>{dataset.sessions.length}</strong><span>Simulated sessions</span><small>2 variants · 14 days · Seed {seed}</small></div>
    </section>
    <section className="intel-panel intel-filters" aria-labelledby="filter-title">
      <div className="filter-heading"><h2 id="filter-title">Cohort filters</h2><button className="reset" type="button" onClick={() => setFilters(defaults)}>Reset filters</button></div>
      <div className="filter-fields">
        <label>Variant<select value={filters.variant} onChange={event => setFilters({ ...filters, variant: event.target.value as Filters['variant'] })}><option value="all">All variants</option><option value="A">Variant A</option><option value="B">Variant B</option></select></label>
        <label>From (UTC)<input type="date" value={filters.from} aria-invalid={invalidDates} aria-describedby="date-hint" onChange={event => setFilters({ ...filters, from: event.target.value })} /></label>
        <label>Through (UTC)<input type="date" value={filters.to} aria-invalid={invalidDates} aria-describedby="date-hint" onChange={event => setFilters({ ...filters, to: event.target.value })} /></label>
      </div>
      <p id="date-hint" className={invalidDates ? 'field-error' : 'fine-print'}>{invalidDates ? 'Enter a valid date range with the start on or before the end.' : 'Dates are inclusive and based on session start. The A/B comparison keeps both arms for the selected dates.'}</p>
    </section>
    <p className="cohort-label" role="status">{invalidDates ? 'Correct the dates to show results.' : `${labels[filters.variant]} · ${metrics.sessions} synthetic sessions${metrics.sessions === 0 ? ' in this date range.' : ''}`}</p>
    <div className="intel-kpis" aria-label="Key metrics">
      <div><h2>Demo completion</h2><strong>{percent(metrics.completionRate.value)}</strong><p>{metrics.confirmed} confirmed / {metrics.started} started</p></div>
      <div><h2>Mean trust rating</h2><strong>{number(metrics.trustMean, 2)} <small>/ 5</small></strong><p>{metrics.responseRate.numerator} responses / {metrics.viewed} eligible ({percent(metrics.responseRate.value)})</p></div>
      <div><h2>Median decision time</h2><strong>{number(metrics.medianSeconds)} <small>s</small></strong><p>{metrics.confirmed} completers · start to confirmation</p></div>
    </div>
    <div className="intel-analysis">
      <Funnel metrics={metrics} />
      <section className="intel-panel" aria-labelledby="engagement-title">
        <div className="intel-panel-top"><div><h2 id="engagement-title">Explanation &amp; trust</h2><p>Optional actions among sessions that viewed results</p></div><ShieldCheck aria-hidden="true" size={21} /></div>
        <dl className="intel-branches">
          <div><dt>Opened full explanation</dt><dd>{rate(metrics.explanationRate)}</dd></div>
          <div><dt>Inspected scenario assumptions</dt><dd>{rate(metrics.scenarioRate)}</dd></div>
          <div><dt>Submitted trust rating</dt><dd>{rate(metrics.responseRate)}</dd></div>
          <div><dt>Missing trust feedback</dt><dd>{metrics.missingFeedback} / {metrics.viewed}</dd></div>
        </dl>
        <p className="fine-print">Explanation and scenario engagement count before confirmation. Trust averages use responses only, including eligible ratings after confirmation. Completion and time are prototype decision proxies. The explorer has no checkout.</p>
      </section>
    </div>
    <section className="intel-panel" aria-labelledby="variant-title">
      <div className="intel-panel-top"><div><h2 id="variant-title">Variant comparison</h2><p>Side by side for the selected dates</p></div></div>
      <div className="variant-notes">
        <p><strong>A · Collapsed explanation</strong><span>{a.sessions} simulated sessions · {a.started} started</span></p>
        <p><strong>B · Upfront summary + expandable detail</strong><span>{b.sessions} simulated sessions · {b.started} started</span></p>
      </div>
      <table className="intel-table variant-table">
        <caption className="sr-only">Variant metrics and absolute differences</caption>
        <thead><tr><th scope="col">Metric</th><th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th></tr></thead>
        <tbody>{comparison.map(row => <tr key={row.name}><th scope="row">{row.name}</th><td>{row.a}</td><td>{row.b}</td><td>{row.diff}</td></tr>)}</tbody>
      </table>
      <p className="fine-print">pp = percentage points. A dash indicates no eligible denominator or an unavailable comparison. Differences describe the simulated cohort.</p>
    </section>
    <ExperimentPlan />
    <section className="intel-panel" aria-labelledby="provenance-title">
      <div className="intel-panel-top"><div><h2 id="provenance-title">Data provenance</h2><p>Deterministic simulation · {firstDay} through {lastDay} UTC</p></div></div>
      <p className="provenance-copy">A seeded generator produces 20 sessions per variant per day. The inputs are illustrative. No live randomized experiment is running. Local interactions are excluded from this dataset.</p>
      <details className="simulation-assumptions">
        <summary>View generator assumptions</summary>
        <table className="intel-table">
          <caption className="sr-only">Generator assumptions by variant</caption>
          <thead><tr><th scope="col">Input</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
          <tbody>
            {([
              ['Viewed / started', 'viewed'],
              ['Opened explanation / viewed', 'opened'],
              ['Inspected scenarios / viewed', 'inspected'],
              ['Confirmed / viewed', 'confirmed'],
              ['Submitted feedback / viewed', 'responded'],
            ] as const).map(([label, key]) => <tr key={key}><th scope="row">{label}</th><td>{Math.round(assumptions.A[key] * 100)}%</td><td>{Math.round(assumptions.B[key] * 100)}%</td></tr>)}
            <tr><th scope="row">Rating weights for 1–5 (%)</th><td>{assumptions.A.ratingWeights.join(' / ')}</td><td>{assumptions.B.ratingWeights.join(' / ')}</td></tr>
            <tr><th scope="row">Start to confirmation (uniform, seconds)</th><td>{assumptions.A.seconds.join('–')}</td><td>{assumptions.B.seconds.join('–')}</td></tr>
          </tbody>
        </table>
      </details>
    </section>
  </main>
}
