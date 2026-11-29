# CardIQ

CardIQ compares fictional credit cards against a synthetic spending profile. It shows how spending, reward constraints, redemption assumptions, and annual fees affect the ranking. It is an independent portfolio concept with no affiliation with or endorsement by Uno Wallet.

## Run locally

The locked dependencies support Node.js **22.22.2 through 22.x**, **24.15.0 through 24.x**, or **26.0.0 and later**. The minimum patches come from jsdom and its dependencies. Vitest excludes Node 23 and 25. CI uses Node 24.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Run the same checks as CI with `npm run typecheck`, `npm test`, and `npm run build`. Use `npm run preview` to serve the production build locally. Vercel can use the Vite preset and the default `dist` output directory. No environment variables, runtime APIs, tracking, or banking connections are required.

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

## Roadmap

- **V3** adds synthetic funnel analytics, instrumented events, and experiment design.
- **V4** covers the Vercel launch, PM product brief, portfolio integration, and founder outreach.
