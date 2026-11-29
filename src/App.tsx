import { useEffect, useRef, useState, type MouseEvent } from 'react'
import {
  ArrowDown, ArrowDownRight, ArrowRight, ArrowUpRight, BadgeCheck, ChevronDown,
  CreditCard, Fuel, Info, Layers3, Plane, RotateCcw, ShoppingBag, ShoppingBasket,
  Utensils, Wallet,
} from 'lucide-react'
import { cards, demoSpending } from './data/fixtures'
import { categories, classifyMonthlySpend, compareScenarios, type Card, type Category, type Spending } from './engine/rewards'

import { Dashboard } from './intelligence/Dashboard'
import { DemoDecision, LocalInspector } from './intelligence/LocalDemo'
import { recordLocal, type Interaction, type LocalLog } from './intelligence/events'
import './intelligence/intelligence.css'

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const usd = (cents: number) => money.format(cents / 100)
const icons = { groceries: ShoppingBasket, dining: Utensils, travel: Plane, transport: Fuel, shopping: ShoppingBag, other: Wallet }
const demoInputs = Object.fromEntries(categories.map(([key]) => [key, String(demoSpending[key] / 100)])) as Record<Category, string>

function CardArt({ card, hero = false }: { card: Card, hero?: boolean }) {
  return <div aria-hidden="true" className={`card-art ${card.theme} ${hero ? 'hero-card' : ''}`}>
    {hero && <><span className="card-wordmark">CARD<span>IQ</span></span><span className="card-chip" /></>}
    <span className="card-lines" />
    {hero ? <span className="card-edition">DEMO EDITION</span> : <CreditCard size={19} />}
  </div>
}

type Comparison = ReturnType<typeof compareScenarios>
type Result = Comparison['results'][number]
const scenarioLabel = { low: 'Low', base: 'Base', high: 'High' }
const redemptionPercent = (bps: number) => `${bps / 100}%`

function ScenarioValues({ result }: { result: Result }) {
  return <dl className="scenario-values" aria-label="Net annual value by scenario">
    <div><dt>Low</dt><dd>{usd(result.low.netCents)}</dd></div>
    <div><dt>Base</dt><dd>{usd(result.netCents)}</dd></div>
    <div><dt>High</dt><dd>{usd(result.high.netCents)}</dd></div>
  </dl>
}

function ScenarioSummary({ comparison, inspect }: { comparison: Comparison; inspect?: () => void }) {
  const { cases, stability } = comparison
  const contenders = comparison.results.filter(result =>
    cases.some(({ leaders }) => leaders.some(leader => leader.card.id === result.card.id)),
  )
  const variableContenders = contenders.filter(result => result.low.grossCents !== result.high.grossCents)
  return <section className="scenario-summary" aria-labelledby="stability-title">
    <h4 id="stability-title">{stability === 'stable' ? 'Stable across these scenarios' : stability === 'changes' ? 'Leaders change across scenarios' : 'Tied across these scenarios'}</h4>
    <p>We hold your spending and fees fixed and vary synthetic redemption value. These are scenario estimates, with no guaranteed bounds.</p>
    <dl className="scenario-leaders">
      {cases.map(({ scenario, leaders }) => <div key={scenario}>
        <dt>{scenarioLabel[scenario]}</dt>
        <dd>{leaders.map(({ card }) => card.name).join(' / ')} · {usd(leaders[0].netCents)}{leaders.length > 1 && ' (tie)'}</dd>
      </div>)}
    </dl>
    {variableContenders.map(result => <p key={result.card.id}>
      {result.card.name} redeems at {redemptionPercent(result.low.redemptionBps)} in the low case and {redemptionPercent(result.high.redemptionBps)} in the high case.
      Its rewards move from {usd(result.low.grossCents)} to {usd(result.high.grossCents)} before the fixed {usd(result.card.annualFeeCents)} fee.
    </p>)}
    <details className="scenario-inspection">
      <summary onClick={event => {
        if (!event.currentTarget.closest('details')?.open) inspect?.()
      }}>Inspect scenario assumptions</summary>
      <p>The same monthly amounts apply to every case. Cash-equivalent cards keep the same value, while a variable redemption multiplier changes earned rewards before the fixed fee.</p>
    </details>
    {cases.some(({ leaders }) => leaders.length > 1) && <p>Cards that display the same leading value share the lead. The list is ordered by exact value, then lower fee and card ID.</p>}
  </section>
}

function Breakdown({ result, onOpen }: { result: Result; onOpen?: () => void }) {
  return <details className="breakdown">
    <summary className="flex items-center justify-between gap-2" onClick={event => {
      if (!event.currentTarget.closest('details')?.open) onOpen?.()
    }}>Why this card? <ChevronDown size={17} aria-hidden="true" /></summary>
    <div className="breakdown-content">
      <p>{result.topCategory
        ? `${result.topCategory.label} contributes the most in the base case, at ${usd(result.topCategory.rewardCents)} per year.`
        : 'This spending profile earns no base-case rewards on this card.'}</p>
      <h5>Base-case category calculation</h5>
      <ul className="category-breakdown" aria-label="Base-case category rewards">
        {result.breakdown.map(row => <li key={row.category}>
          <strong>{row.label} · {usd(row.rewardCents)}</strong>
          <span>{usd(row.annualSpendCents)} annual spend · {usd(row.eligibleCents)} eligible</span>
          {row.rule?.kind === 'excluded' ? <span>Excluded · earns $0.00</span> : <>
            <span>{usd(row.headlineCents)} at {row.rate}% → {usd(row.headlineRewardCents)} at base redemption</span>
            {row.rule?.kind === 'capped' && <span>{usd(row.rule.annualCapCents)} annual bonus spend cap · {usd(row.fallbackCents)} above cap at {row.fallbackRate}% → {usd(row.fallbackRewardCents)}</span>}
          </>}
        </li>)}
      </ul>
      <h5>Redemption and annual fee</h5>
      <ul className="scenario-formulas" aria-label="Net annual value equations">
        {([{ label: 'Low', score: result.low }, { label: 'Base', score: result }, { label: 'High', score: result.high }]).map(({ label, score }) =>
          <li key={label}><strong>{label} ({redemptionPercent(score.redemptionBps)})</strong> · {usd(score.grossCents)} rewards − {usd(result.card.annualFeeCents)} fee = <strong>{usd(score.netCents)}</strong> net</li>,
        )}
      </ul>
      <p className="fine-print">The redemption multiplier applies to earned rewards only. Totals can differ from displayed category amounts due to rounding.</p>
    </div>
  </details>
}

const views = [
  ['explorer', 'Rewards explorer'],
  ['intelligence', 'Product intelligence'],
  ['inspector', 'Interaction inspector'],
] as const
type View = typeof views[number][0]

function readView(): View {
  const value = new URLSearchParams(window.location.search).get('view')
  return value === 'intelligence' || value === 'inspector' ? value : 'explorer'
}

export function App() {
  const [view, setView] = useState(readView)
  const [log, setLog] = useState<LocalLog | null>(null)
  const [localReset, setLocalReset] = useState(0)
  const previousView = useRef(view)

  useEffect(() => {
    const onPopState = () => setView(readView())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (view !== previousView.current) document.querySelector<HTMLElement>('#main h1')?.focus()
    previousView.current = view
  }, [view])

  function record(interaction: Interaction) {
    const now = Date.now()
    setLog(current => recordLocal(current, interaction, now))
  }

  function navigate(event: MouseEvent<HTMLAnchorElement>, next: View) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (next === view) {
      document.querySelector<HTMLElement>('#main h1')?.focus()
      return
    }
    window.history.pushState(null, '', event.currentTarget.href)
    setView(next)
  }

  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header">
      <div className="shell app-nav">
        <a href="?view=explorer" className="brand flex items-center gap-2" onClick={event => navigate(event, 'explorer')}>
          <span className="brand-icon"><Layers3 size={19} aria-hidden="true" /></span> Card<span className="brand-iq">IQ</span>
        </a>
        <nav aria-label="Main navigation">
          {views.map(([key, label]) => <a key={key} href={`?view=${key}`} aria-current={key === view ? 'page' : undefined} onClick={event => navigate(event, key)}>{label}</a>)}
          {view === 'explorer' && <a href="#methodology">Methodology <ArrowUpRight size={13} aria-hidden="true" /></a>}
        </nav>
      </div>
    </header>
    <Explorer active={view === 'explorer'} log={log} localReset={localReset} record={record} />
    {view === 'intelligence' && <Dashboard />}
    {view === 'inspector' && <LocalInspector log={log} reset={() => {
      setLog(null)
      setLocalReset(current => current + 1)
    }} />}
    <footer className="site-footer"><div className="shell flex flex-wrap items-center justify-between gap-3"><span>CardIQ · Independent portfolio concept</span>{view === 'explorer' && <a href="#methodology">Demo / synthetic data <ArrowDownRight size={14} aria-hidden="true" /></a>}</div></footer>
  </>
}

function Explorer({ active, log, localReset, record }: {
  active: boolean
  log: LocalLog | null
  localReset: number
  record: (interaction: Interaction) => void
}) {
  const [inputs, setInputs] = useState(demoInputs)
  const [noFee, setNoFee] = useState(false)
  const spendingInputs = useRef<Partial<Record<Category, HTMLInputElement | null>>>({})
  const resultsHeading = useRef<HTMLHeadingElement>(null)
  const amounts = categories.map(([key]) => classifyMonthlySpend(inputs[key]))
  const invalid = amounts.some(amount => amount.kind === 'invalid')
  const unknown = amounts.some(amount => amount.kind === 'unknown')
  const valid = !invalid && !unknown
  const firstAttentionIndex = amounts.findIndex(amount => amount.kind === (invalid ? 'invalid' : 'unknown'))
  const firstAttentionCategory = categories[firstAttentionIndex]?.[0]
  let comparison: Comparison | undefined
  let total = 0
  if (valid) {
    const spending = Object.fromEntries(categories.flatMap(([key], index) => {
      const amount = amounts[index]
      return amount.kind === 'known' ? [[key, amount.cents]] : []
    })) as Spending
    total = Object.values(spending).reduce((sum, amount) => sum + amount, 0)
    const availableCards = cards.filter(card => !noFee || card.annualFeeCents === 0)
    if (availableCards.length > 0) comparison = compareScenarios(availableCards, spending)
  }
  const zeroSpend = valid && total === 0
  const baseLeaders = comparison?.cases[1].leaders ?? []
  const winner = !zeroSpend && baseLeaders.length === 1 ? comparison?.results[0] : undefined
  const comparisons = comparison?.results.slice(winner ? 1 : 0) ?? []
  let status = invalid
    ? 'Fix invalid spending amounts to compare.'
    : 'Enter the missing spending amounts to compare. Use 0 for categories with no spending.'
  if (valid && !comparison) {
    status = 'No cards match the annual fee filter. Clear the filter to compare cards.'
  } else if (zeroSpend) {
    status = `Zero spending. Any card without an annual fee has $0.00 net value per year.${noFee ? ' Only no-fee cards are shown.' : ' Cards with fees have negative net value equal to the fee charged.'}`
  } else if (winner) {
    status = `${winner.card.name} leads with ${usd(winner.netCents)} estimated base-case net annual value. ${comparison?.stability === 'stable' ? 'Stable across these scenarios.' : 'Leaders change across scenarios.'}`
  } else if (baseLeaders.length > 1) {
    status = `Base-case tie at ${usd(baseLeaders[0].netCents)}. ${baseLeaders.map(({ card }) => card.name).join(' and ')} share the lead.`
  }

  function reset() {
    setInputs(demoInputs)
    setNoFee(false)
  }

  function recordExposure(engagement?: 'explanation_opened' | 'scenario_inspected') {
    record({ name: 'explorer_started' })
    record({ name: 'recommendation_viewed' })
    if (engagement) record({ name: engagement })
  }

  const canRecordResults = !!comparison && !zeroSpend
  return <main id={active ? 'main' : undefined} className="shell" hidden={!active}>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <div className="demo-pill"><span /> Demo / synthetic data</div>
          <h1 id="hero-title" tabIndex={-1}>Find the card that<br className="hidden sm:block" /> <em>fits your spend.</em></h1>
          <p>Compare fictional credit cards by estimated yearly rewards after fees. See how each dollar of spending adds up.</p>
          <p id="local-disclosure" className="local-disclosure">Demo interactions stay in this tab’s memory. Spending amounts are excluded from the event log.</p>
          <a className="hero-action inline-flex items-center gap-3" href="#explorer" aria-describedby="local-disclosure" onClick={() => record({ name: 'explorer_started' })}>Find my best card <ArrowDown size={18} aria-hidden="true" /></a>
        </div>
        <div className="hero-art"><CardArt card={cards[0]} hero /><span className="art-caption" aria-hidden="true">ILLUSTRATIVE CARD</span></div>
      </section>

      <section id="explorer" aria-labelledby="explorer-title">
        <div className="section-heading">
          <p className="eyebrow">REWARDS EXPLORER</p>
          <h2 id="explorer-title" tabIndex={-1}>Compare by spending</h2>
          <p>Start with the synthetic example or change the monthly amounts to explore a different scenario.</p>
        </div>
        <div className="explorer-grid grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <section className="panel spending-panel" aria-labelledby="spending-title">
            <div className="panel-heading flex flex-wrap items-center justify-between gap-2">
              <h3 id="spending-title">Monthly spending</h3>
              <button className="reset inline-flex items-center gap-2" type="button" onClick={reset}><RotateCcw size={15} aria-hidden="true" /> Reset example</button>
            </div>
            <div className="spend-fields grid grid-cols-1 gap-4 sm:grid-cols-2">
              {categories.map(([key, label], index) => {
                const Icon = icons[key]
                const error = amounts[index].kind === 'invalid'
                const missing = amounts[index].kind === 'unknown'
                return <div key={key}>
                  <label htmlFor={key} className="flex items-center gap-2"><Icon size={16} aria-hidden="true" /> {label}</label>
                  <div className="money-input">
                    <span aria-hidden="true">$</span>
                    <input id={key} type="text" inputMode="decimal" autoComplete="off" value={inputs[key]}
                      ref={element => { spendingInputs.current[key] = element }}
                      aria-invalid={error} aria-describedby={error ? `${key}-error` : missing ? `${key}-unknown` : 'spending-units'}
                      onChange={event => {
                        record({ name: 'explorer_started' })
                        setInputs({ ...inputs, [key]: event.target.value })
                      }} />
                  </div>
                  {missing && <p className="fine-print" id={`${key}-unknown`}>Unknown. Enter an amount or 0.</p>}
                  {error && <p className="field-error" id={`${key}-error`}>Enter 0 to 1,000,000 with up to 2 decimal places.</p>}
                </div>
              })}
            </div>
            <p id="spending-units" className="fine-print">Monthly amounts in US dollars.</p>
            <label className="preference flex items-center gap-3"><input type="checkbox" checked={noFee} onChange={event => setNoFee(event.target.checked)} /> Only show cards with no annual fee</label>
            <div className="spend-total flex items-center justify-between gap-2"><span>Total monthly spending</span><strong>{valid ? usd(total) : '—'}</strong></div>
            <p id="live-results-note" className="fine-print live-results-note">Recommendations update as you edit.</p>
            <button type="button" className="compare flex w-full items-center justify-center gap-2"
              aria-describedby="live-results-note" onClick={() => {
                if (canRecordResults) recordExposure()
                resultsHeading.current?.focus()
              }}>
              Jump to results <ArrowRight size={17} aria-hidden="true" />
            </button>
          </section>

          <section className="panel results-panel" aria-labelledby="results-title">
            <div className="panel-heading">
              <h3 id="results-title" tabIndex={-1} ref={resultsHeading}>Ranked recommendations</h3>
              <p>By estimated base-case net annual value</p>
              <p className="result-disclosure">Estimates, not financial advice. <a href="#methodology">View assumptions</a></p>
            </div>
            <p className="sr-only" role="status">{status}</p>
            {zeroSpend && comparison && <div className="empty-state">
              <h4>Zero-spend comparison</h4>
              <p>All cards earn $0.00 in annual rewards. Any card without an annual fee has $0.00 net value per year. For cards with an annual fee, the net value is $0.00 minus the fee.</p>
            </div>}
            {baseLeaders.length > 1 && !zeroSpend && <div className="empty-state">
              <h4>Base-case tie</h4>
              <p>{baseLeaders.map(({ card }) => card.name).join(' / ')} share the displayed lead at {usd(baseLeaders[0].netCents)} net per year.</p>
            </div>}
            {winner && <>
              <article className="winner">
                <div className="winner-label flex items-center gap-2"><BadgeCheck size={17} aria-hidden="true" /> TOP MATCH</div>
                <div className="winner-main flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3"><CardArt card={winner.card} /><h4>{winner.card.name}</h4></div>
                  <div className="winner-value"><strong>{usd(winner.netCents)}</strong><span>Net per year</span></div>
                </div>
                <dl className="winner-math flex flex-wrap gap-x-6 gap-y-1">
                  <div><dt>Annual rewards</dt><dd>{usd(winner.grossCents)}</dd></div>
                  <div><dt>Annual fee</dt><dd>{usd(winner.card.annualFeeCents)}</dd></div>
                </dl>
                <ScenarioValues result={winner} />
              </article>
              <Breakdown result={winner} onOpen={() => recordExposure('explanation_opened')} />
            </>}
            {comparison && <ScenarioSummary comparison={comparison} inspect={canRecordResults ? () => recordExposure('scenario_inspected') : undefined} />}
            {comparison ? <ol start={winner ? 2 : 1} aria-label={winner ? 'Runner-up cards' : zeroSpend ? 'Cards at zero spending' : 'Base-case comparison'} className="runner-list">
              {comparisons.map(result => <li key={result.card.id}>
                <div className="runner-main flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3"><CardArt card={result.card} /><div><h4>{result.card.name}</h4><p>{usd(result.card.annualFeeCents)} annual fee</p></div></div>
                  <div className="runner-value"><strong>{usd(result.netCents)}</strong><span>Net per year</span></div>
                </div>
                <ScenarioValues result={result} />
                <Breakdown result={result} onOpen={canRecordResults ? () => recordExposure('explanation_opened') : undefined} />
              </li>)}
            </ol> : valid ? <div className="empty-state">
              <h4>No matching cards</h4>
              <p>Clear the no-annual-fee filter to compare cards.</p>
            </div> : <div className="empty-state">
              <Wallet size={27} aria-hidden="true" />
              <h4>{invalid ? 'Check your spending amounts' : 'Enter missing spending amounts'}</h4>
              <p>{invalid ? 'Correct the highlighted amounts.' : 'Blank amounts are unknown.'} Enter a monthly amount in each category, or 0 for categories with no spending.</p>
              {firstAttentionCategory && <button type="button" className="return-to-spend"
                onClick={() => spendingInputs.current[firstAttentionCategory]?.focus()}>
                Go to the first {invalid ? 'invalid' : 'missing'} amount
              </button>}
            </div>}
            {canRecordResults && <DemoDecision key={localReset} log={log} record={record} />}
          </section>
        </div>
      </section>

      <section id="methodology" className="methodology panel" aria-labelledby="method-title">
        <div className="method-icon"><Info size={21} aria-hidden="true" /></div>
        <div>
          <h2 id="method-title">How the estimate works</h2>
          <p>We multiply monthly spending by 12. Excluded categories earn zero. Eligible spending earns the headline rate up to the annual bonus spend cap, and any excess earns the fallback rate.</p>
          <p>We hold spending constant in all three scenarios. The synthetic redemption multiplier adjusts rewards before subtracting the annual fee once. We assume full repayment with no interest. Scenario values illustrate the tested assumptions and do not represent statistical confidence intervals.</p>
          <p className="disclosures"><strong>Estimates, not financial advice.</strong> <strong>Does not assess eligibility or credit approval.</strong> All cards and example amounts are fictional.</p>
        </div>
      </section>
  </main>
}
