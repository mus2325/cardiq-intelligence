import { useState } from 'react'
import { eventLabels, type Interaction, type LocalLog, type TrustRating } from './events'

export function DemoDecision({ log, record }: { log: LocalLog | null; record: (interaction: Interaction) => void }) {
  const [rating, setRating] = useState<TrustRating>()
  const [skipped, setSkipped] = useState(false)
  const confirmed = log?.events.some(event => event.name === 'decision_confirmed')
  const feedback = log?.events.find(event => event.name === 'trust_feedback_submitted')

  return <section className="demo-decision" aria-labelledby="demo-decision-title">
    <h4 id="demo-decision-title" tabIndex={-1}>Optional demo decision</h4>
    <p>Confirm when you feel ready to make a decision, or leave a trust rating. This prototype has no application or purchase. Actions stay in this tab’s memory.</p>
    {skipped ? <button className="reset" type="button" onClick={() => {
      setSkipped(false)
      document.getElementById('demo-decision-title')?.focus()
    }}>Show optional actions</button> : <>
      <button className="demo-confirm" type="button" disabled={confirmed} onClick={() => record({ name: 'decision_confirmed' })}>{confirmed ? 'Demo decision confirmed' : 'Confirm demo decision'}</button>
      <form onSubmit={event => {
        event.preventDefault()
        if (rating && !feedback) record({ name: 'trust_feedback_submitted', rating })
      }}>
        <fieldset disabled={!!feedback}>
          <legend>How much do you trust this recommendation?</legend>
          <p id="trust-anchors">1 = No trust · 3 = Moderate trust · 5 = Complete trust</p>
          <div className="rating-options">
            {([1, 2, 3, 4, 5] as const).map(value => <label key={value}><input name="trust" type="radio" value={value} checked={rating === value} aria-describedby="trust-anchors" onChange={() => setRating(value)} /> {value}</label>)}
          </div>
        </fieldset>
        <button className="reset" type="submit" disabled={!rating || !!feedback}>Submit trust rating</button>
      </form>
      <button className="reset demo-skip" type="button" onClick={() => {
        setSkipped(true)
        document.getElementById('demo-decision-title')?.focus()
      }}>Skip optional actions</button>
    </>}
    <p aria-live="polite">{[confirmed && 'Demo decision recorded.', feedback && `Trust rating recorded: ${feedback.rating} of 5.`, skipped && 'Optional actions skipped.'].filter(Boolean).join(' ')}</p>
  </section>
}

export function LocalInspector({ log, reset }: { log: LocalLog | null; reset: () => void }) {
  return <main id="main" className="shell intel-page">
    <section className="intel-hero" aria-labelledby="inspector-title">
      <div><span className="demo-pill"><span /> Local interactions only</span>
        <h1 id="inspector-title" tabIndex={-1}>Interaction inspector</h1>
        <p>Inspect actions from this tab’s demo session. Events stay in memory and never enter the synthetic dashboard.</p>
      </div>
    </section>
    <section className="intel-panel" aria-labelledby="local-log-title">
      <div className="filter-heading"><h2 id="local-log-title">Local event log</h2><button type="button" className="reset" onClick={reset}>Reset local interactions</button></div>
      <p className="provenance-copy">The session has no experiment assignment. The log contains timestamps, event types, and any optional trust rating. Spending amounts, card selections, and personal data stay out of the log. Reload or reset to clear it.</p>
      <p className="cohort-label" role="status">{log ? `${log.events.length} deduplicated events · demo session` : 'No local interactions recorded.'}</p>
      {log && <table className="intel-table local-table">
        <caption className="sr-only">Event log for this tab</caption>
        <thead><tr><th scope="col">Event</th><th scope="col">Time (UTC)</th><th scope="col">Rating</th></tr></thead>
        <tbody>{log.events.map(event => <tr key={event.name}><th scope="row">{eventLabels[event.name]}</th><td><time dateTime={new Date(event.timestamp).toISOString()}>{new Date(event.timestamp).toISOString().slice(11, 23)}</time></td><td>{event.name === 'trust_feedback_submitted' ? `${event.rating} / 5` : '—'}</td></tr>)}</tbody>
      </table>}
    </section>
  </main>
}
