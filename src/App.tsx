import { useRef, useState } from 'react'
import {
  ArrowDown, ArrowDownRight, ArrowRight, ArrowUpRight, BadgeCheck, ChevronDown,
  CreditCard, Fuel, Info, Layers3, Plane, RotateCcw, ShoppingBag, ShoppingBasket,
  Utensils, Wallet,
} from 'lucide-react'
import { cards, demoSpending } from './data/fixtures'
import { categories, parseMonthlySpend, rankCards, type Card, type Category, type Spending } from './engine/rewards'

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

type Result = ReturnType<typeof rankCards>[number]

function Breakdown({ result }: { result: Result }) {
  return <details className="breakdown">
    <summary className="flex items-center justify-between gap-2">Why this card? <ChevronDown size={17} aria-hidden="true" /></summary>
    <div className="breakdown-content">
      <p>{result.topCategory
        ? `${result.topCategory.label} contributes the most, at ${usd(result.topCategory.rewardCents)} per year at a ${result.topCategory.rate}% rate.`
        : 'This spending profile earns no rewards on this card.'}</p>
      <table>
        <caption className="sr-only">Annual rewards calculation for {result.card.name}</caption>
        <thead><tr><th scope="col">Category</th><th scope="col">Annual spend</th><th scope="col">Rate</th><th scope="col">Rewards</th></tr></thead>
        <tbody>{result.breakdown.map(row => <tr key={row.category}>
          <th scope="row">{row.label}</th><td>{usd(row.annualSpendCents)}</td><td>{row.rate}%</td><td>{usd(row.rewardCents)}</td>
        </tr>)}</tbody>
      </table>
      <p className="formula">{usd(result.grossCents)} rewards − {usd(result.card.annualFeeCents)} fee = <strong>{usd(result.netCents)}</strong> net per year</p>
      <p className="fine-print">The estimate assumes uncapped rates and full eligibility for synthetic rewards. The total can differ from the sum of displayed category amounts due to rounding.</p>
    </div>
  </details>
}

export function App() {
  const [inputs, setInputs] = useState(demoInputs)
  const [noFee, setNoFee] = useState(false)
  const resultsHeading = useRef<HTMLHeadingElement>(null)
  const amounts = categories.map(([key]) => parseMonthlySpend(inputs[key]))
  const valid = amounts.every(amount => amount !== null)
  const empty = categories.every(([key]) => inputs[key] === '')
  const spending = Object.fromEntries(categories.map(([key], index) => [key, amounts[index] ?? 0])) as Spending
  const total = Object.values(spending).reduce((sum, amount) => sum + amount, 0)
  const zeroSpend = valid && total === 0
  const results = valid ? rankCards(cards.filter(card => !noFee || card.annualFeeCents === 0), spending) : []
  const winner = zeroSpend ? undefined : results[0]
  const comparisons = winner ? results.slice(1) : results
  const status = zeroSpend
    ? `Zero spending. No-fee cards tie at $0.00 net per year.${noFee ? ' Only no-fee cards are shown.' : ' Cards with fees have negative net value equal to the fee charged.'}`
    : winner
      ? `${winner.card.name} leads with ${usd(winner.netCents)} estimated net annual value. ${results.length} cards ranked.`
      : 'Complete the spending fields to compare.'

  function reset() {
    setInputs(demoInputs)
    setNoFee(false)
  }

  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header">
      <div className="shell flex items-center justify-between gap-3">
        <a href="#" className="brand flex items-center gap-2">
          <span className="brand-icon"><Layers3 size={19} aria-hidden="true" /></span> Card<span className="brand-iq">IQ</span>
        </a>
        <nav aria-label="Main navigation" className="flex items-center gap-4 sm:gap-7">
          <a className="nav-explore" href="#explorer">Rewards explorer</a>
          <a href="#methodology">Methodology <ArrowUpRight size={13} aria-hidden="true" /></a>
        </nav>
      </div>
    </header>
    <main id="main" className="shell">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <div className="demo-pill"><span /> Demo / synthetic data</div>
          <h1 id="hero-title">Find the card that<br className="hidden sm:block" /> <em>fits your spend.</em></h1>
          <p>Compare fictional credit cards by estimated yearly rewards after fees. See how each dollar of spending adds up.</p>
          <a className="hero-action inline-flex items-center gap-3" href="#explorer">Find my best card <ArrowDown size={18} aria-hidden="true" /></a>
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
                const error = amounts[index] === null
                return <div key={key}>
                  <label htmlFor={key} className="flex items-center gap-2"><Icon size={16} aria-hidden="true" /> {label}</label>
                  <div className="money-input">
                    <span aria-hidden="true">$</span>
                    <input id={key} type="text" inputMode="decimal" autoComplete="off" value={inputs[key]}
                      aria-invalid={error} aria-describedby={error ? `${key}-error` : 'spending-units'}
                      onChange={event => setInputs({ ...inputs, [key]: event.target.value })} />
                  </div>
                  {error && <p className="field-error" id={`${key}-error`}>Enter 0 to 1,000,000 with up to 2 decimal places.</p>}
                </div>
              })}
            </div>
            <p id="spending-units" className="fine-print">Monthly amounts in US dollars.</p>
            <label className="preference flex items-center gap-3"><input type="checkbox" checked={noFee} onChange={event => setNoFee(event.target.checked)} /> Only show cards with no annual fee</label>
            <div className="spend-total flex items-center justify-between gap-2"><span>Total monthly spending</span><strong>{valid ? usd(total) : '—'}</strong></div>
            <p id="live-results-note" className="fine-print live-results-note">Recommendations update as you edit.</p>
            <button type="button" className="compare flex w-full items-center justify-center gap-2"
              aria-describedby="live-results-note" onClick={() => resultsHeading.current?.focus()}>
              Jump to results <ArrowRight size={17} aria-hidden="true" />
            </button>
          </section>

          <section className="panel results-panel" aria-labelledby="results-title">
            <div className="panel-heading">
              <h3 id="results-title" tabIndex={-1} ref={resultsHeading}>Ranked recommendations</h3>
              <p>By estimated net annual value</p>
              <p className="result-disclosure">Estimates, not financial advice. <a href="#methodology">View assumptions</a></p>
            </div>
            <p className="sr-only" role="status">{status}</p>
            {zeroSpend && <div className="empty-state">
              <h4>Zero-spend comparison</h4>
              <p>All cards earn $0.00 in annual rewards. No-fee cards tie at $0.00 net per year. For cards with an annual fee, the net value is $0.00 minus the fee.</p>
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
              </article>
              <Breakdown result={winner} />
            </>}
            {valid ? <ol start={winner ? 2 : 1} aria-label={winner ? 'Runner-up cards' : 'Cards at zero spending'} className="runner-list">
              {comparisons.map(result => <li key={result.card.id}>
                <div className="runner-main flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3"><CardArt card={result.card} /><div><h4>{result.card.name}</h4><p>{usd(result.card.annualFeeCents)} annual fee</p></div></div>
                  <div className="runner-value"><strong>{usd(result.netCents)}</strong><span>Net per year</span></div>
                </div>
                <Breakdown result={result} />
              </li>)}
            </ol> : <div className="empty-state">
              <Wallet size={27} aria-hidden="true" />
              <h4>{empty ? 'Enter monthly spending' : 'Check your spending amounts'}</h4>
              <p>Use a valid dollar amount in each category. Enter 0 for any category without spending.</p>
            </div>}
          </section>
        </div>
      </section>

      <section id="methodology" className="methodology panel" aria-labelledby="method-title">
        <div className="method-icon"><Info size={21} aria-hidden="true" /></div>
        <div>
          <h2 id="method-title">How the estimate works</h2>
          <p>We multiply monthly spending by 12, apply each category’s cashback-equivalent percentage, and add the rewards. Then we subtract the annual fee. Ties favor the lower annual fee, followed by the card’s stable ID.</p>
          <p>Rates are uncapped and assume full eligibility for synthetic rewards. Percentages are a simplified cashback equivalent. Actual redemption values can vary.</p>
          <p className="disclosures"><strong>Estimates, not financial advice.</strong> <strong>Does not assess eligibility or credit approval.</strong> All cards and example amounts are fictional.</p>
        </div>
      </section>
    </main>
    <footer className="site-footer"><div className="shell flex flex-wrap items-center justify-between gap-3"><span>CardIQ · Independent portfolio concept</span><a href="#methodology">Demo / synthetic data <ArrowDownRight size={14} aria-hidden="true" /></a></div></footer>
  </>
}
