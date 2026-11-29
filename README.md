# CardIQ

CardIQ compares fictional credit cards against a synthetic spending profile. It shows how spending, reward constraints, redemption assumptions, and annual fees affect the ranking. It is an independent portfolio concept with no affiliation with or endorsement by Uno Wallet.

## Run locally

The locked dependencies support Node.js **22.22.2 through 22.x**, **24.15.0 through 24.x**, or **26.0.0 and later**. The minimum patches come from jsdom and its dependencies. Vitest excludes Node 23 and 25. CI uses Node 24.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Run the same checks as CI with `npm run typecheck`, `npm test`, and `npm run build`. Use `npm run preview` to serve the production build locally. Vercel can use the Vite preset and the default `dist` output directory. No environment variables, runtime APIs, external tracking, or banking connections are required.

## Architecture

- `src/engine/rewards.ts` validates inputs and fixture bounds, scores each card, ranks exact net values, and compares the scenario leads. Vitest covers arithmetic and edge cases.
- `src/data/fixtures.ts` holds the fictional card catalog and synthetic monthly example.
- `src/App.tsx` renders the spending editor, scenario comparisons, and expandable calculations. UI tests cover editing, ties, filtering, and focus navigation.

## Calculation and assumptions

Enter monthly USD amounts from $0 to $1 million per category with up to two decimals. Blank amounts are unknown. Comparisons resume once all fields are valid. Enter an explicit 0 for categories with no spending.

1. Annualize each category at 12 times the entered monthly amount. Annual bonus caps are expressed in spend cents and apply independently by category.
2. Excluded categories earn zero. Apply the headline reward rate to eligible annual spend up to its cap, then the fallback rate to excess spend. An uncapped eligible category earns its headline rate on all spend.
3. Multiply total nominal rewards by the scenario's synthetic redemption multiplier. Apply the same spending profile in all three scenarios. Waypoint Reserve uses **70%, 100%, and 135%** of nominal rewards. The cash-equivalent fixtures use **100%** in every scenario.
4. Subtract the annual fee once. The estimate assumes full repayment without interest. Interest, taxes, sign-up bonuses, credit approval, and actual redemption availability are outside this model.

Rates use percentage points with up to two decimals. Redemption multipliers use integer basis points (10,000 equals 100%). The engine uses exact fixed-point arithmetic and ranks by base-case net value before rounding to cents for display. Lower annual fee and then ascending stable card ID order exact ties. The UI treats equal displayed cents as a shared lead and checks whether the displayed leader set changes across scenarios. A stable lead applies only to the scenarios shown. Scenario values are illustrative estimates without statistical confidence intervals or guaranteed bounds. Row rounding can cause small differences from the total.

## Reproducible examples

- **Changing lead.** Reset to the demo profile. Verdant Everyday leads the low and base cases at $528.00. Waypoint Reserve leads the high case at $732.82 after its $95.00 fee.
- **Stable lead.** On that same demo profile, apply the no-fee filter. Verdant Everyday leads all three cases at $528.00.
- **Cap reverses the order.** Lumen Market advertises a synthetic 5% online shopping rate. The demo's $3,360.00 annual shopping spend earns 5% on $2,400.00 and 1% on $960.00. With the cap and all other rules held constant, Lumen nets $451.40, below Copperline Cash at $480.00. Removing just the cap would raise Lumen to $489.80.

All cards, profiles, and redemption assumptions are synthetic. Estimates are not financial advice. CardIQ does not assess eligibility or credit approval.

## Product intelligence and local demo events

See the dashboard on [desktop](docs/intelligence-desktop.png) and [mobile](docs/intelligence-mobile.png).

Use the main navigation to switch between the rewards explorer, synthetic product intelligence dashboard, and local interaction inspector. These views have separate data sources. The dashboard reads only the generated dataset. The inspector reads only the current tab's in-memory demo session, which is cleared on reload or from **Reset local interactions**. No analytics are sent over the network or written to browser storage. The log excludes spending amounts, card selections, device IDs, and personal information.

The local session starts at the first recorded interaction, has a tab-local constant key and the `demo` variant, and records millisecond UTC timestamps. There is no live assignment. Events count once per name per session. The first observed action of each type wins. A direct confirmation or rating records only that action. The inspector can show actions with no recorded result view. The clock is clamped to the previous recorded timestamp if it moves backwards.

| Event | Eligibility and trigger |
| --- | --- |
| `explorer_started` | Activate **Find my best card**, edit a spending field, or actively view an eligible result (jump to results, open an explanation, or inspect scenarios). Rendering, navigation between views, and resetting inputs do not start a session. |
| `recommendation_viewed` | Activate **Jump to results** with a complete nonzero comparison, or open an explanation or scenario details for that comparison. |
| `explanation_opened` | Open a card's expandable explanation in an eligible comparison. Closing it, reopening it, or opening another card does not increment the unique-session count. |
| `scenario_inspected` | Open **Inspect scenario assumptions** in an eligible comparison. Seeing scenario values on render does not count. |
| `decision_confirmed` | Choose **Confirm demo decision** in eligible results. Explanation engagement is optional. The confirmation carries no card identifier. |
| `trust_feedback_submitted` | Explicitly submit a 1–5 trust rating in eligible results. No decision is required. The rating is the only extra payload. |

The confirmation and feedback can both be skipped. They are prototype interactions with no application, purchase, or checkout. Deep-linking to the explorer, dashboard, or inspector uses the `view` query parameter.

## Synthetic data and metrics

The reproducible generator in `src/intelligence/synthetic.ts` uses a seeded 32-bit linear congruential generator (default seed 314159), with 20 sessions per arm per UTC day from October 1–14, 2026. Arm A illustrates collapsed detail. Arm B illustrates a concise upfront explanation plus expandable detail. The generator applies declared synthetic probabilities for viewing, opening explanations, inspecting scenarios, completing a decision, and submitting feedback. It uses declared per-arm rating weights and a discrete uniform time range for completers. Those assumptions drive the illustrative differences.

Filters use inclusive UTC session-start dates. A selected session's eligible events still count if they occur after the end date. The variant filter applies to headline metrics and the funnel. The side-by-side comparison retains both arms for the selected dates. The synthetic engine accepts integer UTC milliseconds from the Unix epoch through ECMAScript’s maximum timestamp. Date bounds are inclusive, and the final day is clamped to the maximum timestamp. Eligible events must fall within the inclusive 30-minute window from session start, also clamped at that maximum. The engine sorts by timestamp and takes the first eligible event of each type. Exact timestamp ties for duplicate events keep input order.

A start observation must match the session’s recorded start. A view must occur at or after that start, and confirmation must occur at or after the first eligible view. Explanation and scenario engagement count after or at the view and strictly before the first eligible confirmation, or through session end if there is no confirmation. Equal-millisecond engagement and confirmation cannot establish pre-decision engagement. Feedback can occur at or after the view, including at or after confirmation through session end. Invalid timestamps and malformed ratings are excluded. The local log remains an interaction inspector and does not apply these synthetic funnel rules.

- **Funnel** counts unique starts, views, and confirmations. Stage conversion divides views by starts and confirmations by views. Headline completion divides confirmations by starts.
- **Explanation and scenario engagement** divide unique actions by sessions that viewed results. These are optional branches.
- **Trust** averages ratings among respondents and shows responses and missing feedback out of sessions that viewed results.
- **Decision time** measures the median elapsed seconds from start to confirmation among completers.
- **A/B differences** subtract A from B. Percentage metrics use absolute percentage-point differences. Empty denominators display a dash.

## Proposed experiment

The future hypothesis is that an upfront explanation improves reported trust without adding decision friction. Enroll consenting sessions at the first valid result and assign them 1:1 by session before exposure, keeping exposure unique and the design identical apart from explanation presentation. The proposed target is +0.20 trust points among respondents. Monitor response-rate imbalance, a maximum 3 pp decline in completion among exposed sessions, and a maximum 5-second increase in median decision time among completers.

Use pilot variance, response rates, and guardrail baselines for the sample-size calculation before launch, targeting 80% power at two-sided 5% alpha for the primary metric, and satisfy the more demanding guardrail requirement. Pre-register a maximum duration, run for at least two full weeks and to the pre-set sample, and report an inconclusive result if the cutoff arrives first. Advance only if pre-registered criteria hold and response imbalance allows interpretation. Self-selection into feedback, completer-only timing, and novelty can bias conclusions. Simulated results do not establish significance, causality, or behavior of real users.

## Roadmap

- **V4** covers the Vercel launch, PM product brief, portfolio integration, and founder outreach.
