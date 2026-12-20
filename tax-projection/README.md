# Tax Projection

Estimates your federal (and Washington) tax for the year from your latest paystub, RSU vests and investment income. It tells you whether you're headed for a refund or a balance due, and how much extra to withhold per remaining paycheck.

See [REQUIREMENTS.md](REQUIREMENTS.md) for scope.

## Use it

Open `index.html` in your browser by double-clicking it in Finder. Nothing to install, no server.
Your entries are saved in the browser's localStorage. Use **Export JSON** to keep a copy or move to another browser.

## Layout

| Path | What |
|---|---|
| `js/params/federal-<year>.js` | Federal tax figures for one year (2026, 2027), with sources |
| `js/params/wa-<year>.js` | Washington capital gains tax figures for one year (2027 is provisional) |
| `js/engine/core.js` | Helpers: brackets, pay-date counting, holding period |
| `js/engine/federal.js` | Federal tax from annual amounts (pure function) |
| `js/engine/states/wa.js` | Washington module (`compute(ctx, params)`) |
| `js/engine/projection.js` | Paystub YTD + remaining paychecks + vests → annual totals, payments, safe harbor, fix |
| `js/app.js` | The page (forms, results, save/export/import) |
| `tests/` | Engine tests |

## Tests

```bash
./tests/run.sh
```

Runs with macOS's built-in JavaScriptCore, so Node isn't needed. With Node: `node tests/run-node.js` (this is what CI runs).

## Adding a year, filing status or state

- **New year:** copy the latest `js/params/federal-<year>.js` and `wa-<year>.js`, update the figures (IRS figures win wherever sources conflict; mark a state file `provisional` if its figures aren't published yet), then load the new files in `index.html`, `tests/run.sh` and `tests/run-node.js`, and add tests. The year picker lists every loaded year and defaults to the current one.
- **Filing status:** fill in that status's values in each params file, add it to `supportedStatuses`, and enable it in the Profile dropdown in `js/app.js`.
- **State:** add `js/params/<st>-<year>.js` and `js/engine/states/<st>.js` that registers `TaxProj.states.<ST> = { name, compute }`.
