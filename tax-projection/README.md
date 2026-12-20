# Tax Projection

Estimates your federal (and Washington) tax for the year from your latest paystub, RSU vests and investment income. It tells you whether you're headed for a refund or a balance due, and how much extra to withhold per remaining paycheck.

See [REQUIREMENTS.md](REQUIREMENTS.md) for scope.

## Use it

Open `index.html` in your browser by double-clicking it in Finder. Nothing to install, no server.
Your entries are saved in the browser's localStorage. Use **Export JSON** to keep a copy or move to another browser.

## Layout

| Path | What |
|---|---|
| `js/params/federal-2026.js` | 2026 federal tax figures, with sources |
| `js/params/wa-2026.js` | 2026 Washington capital gains tax figures |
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

- **New year:** copy `js/params/federal-2026.js` to `federal-2027.js`, update the figures, and add a `<script>` tag in `index.html` and a line in `tests/run.sh`.
- **Filing status:** fill in that status's values in each params file, add it to `supportedStatuses`, and enable it in the Profile dropdown in `js/app.js`.
- **State:** add `js/params/<st>-<year>.js` and `js/engine/states/<st>.js` that registers `TaxProj.states.<ST> = { name, compute }`.
