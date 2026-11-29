# CardIQ

CardIQ compares fictional credit cards against a synthetic spending profile and shows how each category and annual fee affects the ranking. It is an independent portfolio concept with no affiliation with or endorsement by Uno Wallet.

## Run locally

Use Node.js 22.12 or later. CI uses Node.js 24.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Run the same checks as CI with `npm run typecheck`, `npm test`, and `npm run build`. Use `npm run preview` to serve the production build locally. Vercel can use the Vite preset and the default `dist` output directory. No environment variables, runtime APIs, or banking connections are required.

## Architecture

- `src/engine/rewards.ts` contains pure input validation, scoring, explanation data, and ranking. Nearby Vitest tests cover calculation and edge cases.
- `src/data/fixtures.ts` holds the typed fictional card catalog and synthetic monthly example.
- `src/App.tsx` renders the spending editor, ranked comparisons, and explanations. `src/styles.css` combines Tailwind with component styles.

## Calculation and scope

For each category, multiply monthly spending by 12 and apply the card’s cashback-equivalent percentage. Sum annual rewards and subtract the annual fee once. Inputs are USD amounts from $0 to $1 million per category with up to two decimal places. The engine uses integer cents and basis points and ranks before display rounding. Exact ties favor the lower fee, then ascending card ID. Displayed category rewards can differ from the rounded total by a few cents.

The calculator assumes uncapped rates and full eligibility for synthetic rewards. The percentages are simplified estimates. Redemption value can vary. Results are estimates, not financial advice, and do not assess eligibility or credit approval.

- **V2** adds caps, exclusions, category eligibility, uncertain redemptions, missing-input support, and more edge-case tests.
- **V3** adds synthetic funnel analytics, instrumented events, and experiment design.
- **V4** covers the Vercel launch, PM product brief, portfolio integration, and founder outreach.
