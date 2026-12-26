# Personal Finance Tools

Small, private projection tools that run entirely in the browser: static HTML and JavaScript, no server, no build step, no tracking. What you enter is saved in your browser's localStorage and in JSON files you export.

## Tools

| Tool | What it does |
|---|---|
| [Tax Projection](tax-projection/) | Projects this year's federal and Washington tax from paystub YTD, RSU vests, investments and Roth conversions. Shows refund vs. balance due and the extra withholding per paycheck to fix it. See [its README](tax-projection/README.md). |
| [FIRE Calculator](fire-calculator/) | Projects investments year by year to age 90 when you leave full pay for lower-paid work, with optional marriage, children, home purchase and a market drop. Shows the earliest transition age that holds and when work becomes fully optional. See [its README](fire-calculator/README.md). |

## Use locally

Open `index.html` in a browser. Each tool also works on its own: open `<tool>/index.html`.

## Tests

Each tool keeps its math in plain JavaScript with tests:

```bash
node tax-projection/tests/run-node.js    # with Node
./tax-projection/tests/run.sh            # macOS, no Node needed (JavaScriptCore)
node fire-calculator/tests/run-node.js
./fire-calculator/tests/run.sh
```

## Hosting

`.github/workflows/pages.yml` runs the tests on every push and pull request. On `main` it then publishes the site to GitHub Pages: the landing page plus each tool's `index.html`, `css/` and `js/`. Tests and docs are not published.

To turn it on: repository **Settings → Pages → Source: GitHub Actions**.

## Adding a tool

1. Create a folder, e.g. `budget-projection/`, with its own `index.html`, `css/`, `js/` and `tests/`.
2. Add a card for it in the root `index.html`.
3. Add its test command and its files to `.github/workflows/pages.yml`.

## Privacy

`*.json` is git-ignored so exported data never gets committed. Don't put real figures in example files.
