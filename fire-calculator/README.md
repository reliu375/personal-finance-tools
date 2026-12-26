# FIRE Calculator

Tests whether you can leave full pay for lower-paid work (ministry, nonprofit, part-time, anything) and still have money to age 90, through marriage, children and a home purchase. Every figure is in today's dollars.

Ported from the "Life plan simulator" prototype. The math is the same; the page now loads nothing from other sites (no web fonts, no chart library from a CDN), the math lives in a tested engine, and each slider has a box for typing an exact amount.

## What it shows

- **Verdict**: whether leaving full pay at your chosen age lasts to 90, and if not, when the money runs out.
- **Earliest transition that holds**: the first age, up to 70 (the transition input's limit), where the money lasts to 90.
- **Work fully optional**: the first age where investments cover that year's spending at your withdrawal rate *and* would last to 90 with no paychecks at all.
- Charts of investments against the full FI number, and of yearly spending by category against household pay, plus a timeline strip and a year-by-year table.

## The model, year by year

Start-of-year balance → minus the home down payment and 2% closing costs in the purchase year → minus 35% if the market-drop switch is on and this is the year you leave full pay → grows at the real return → plus household take-home pay → minus that year's spending. A balance below zero means the money ran out; it is floored at zero.

- Pay grows at the real pay-growth rate until you leave full pay, then is flat at the lower pay. A partner's pay is flat from the marriage age.
- Housing is rent until you buy, then tax, insurance and upkeep (a share of the price) plus the 30-year fixed mortgage payment, which shrinks in real terms with inflation and stops after 30 years.
- Full FI number = that year's spending ÷ withdrawal rate.

Left out: taxes on withdrawals, Social Security, home equity, college costs, and market swings beyond the one switch.

## Files

- `js/fields.js`: inputs, bounds and defaults (generic placeholders; don't put real figures here), plus `sanitize` for saved data.
- `js/engine.js`: the projection. No DOM access.
- `js/charts.js`: small SVG charts.
- `js/app.js`: the page.
- `tests/`: engine tests (`node tests/run-node.js` or `./tests/run.sh`).

Inputs are saved in the browser's localStorage under `fire-calculator-v1`.
