# Tax Projection Tool: Requirements (v1)

## Goal

At any point in the year, answer four questions:

1. **Projected tax.** What will my total tax be for the year?
2. **Projected payments.** How much will be withheld or paid by December 31?
3. **Refund or balance due.** What's the gap, and am I inside the underpayment-penalty safe harbor?
4. **The fix.** If I'm short, how much extra should come out of each remaining paycheck (W-4 Step 4(c)), compared with making an estimated payment?

## Scope

| | v1 | Later |
|---|---|---|
| Filing status | Single | Married filing jointly, married filing separately, head of household |
| Jurisdiction | Federal + Washington | Other states, each as a plug-in module |
| Income | W-2 salary, bonus, RSU, ESPP, interest, dividends, capital gains | Self-employment / 1099, rental, retirement distributions |
| Tax years | 2026 and 2027, with tax figures stored per year | Each new year added as a data file |
| Deductions | Standard or itemized (SALT, mortgage interest, charity) | Other below-the-line adjustments as needed |

Every figure and function is keyed by filing status from the start, even though only Single is filled in for now. Adding a filing status should mean adding data, not rewriting code.

## Inputs

### Profile
- Tax year, filing status, state of residence
- Age 65 or older (for the senior deduction)
- Prior-year total tax (Form 1040 line 24) and prior-year AGI, for the penalty safe harbor

### W-2 wages (per employer)
- **From the latest paystub, year-to-date:**
  - Pay date
  - Gross pay
  - Federal taxable wages
  - Federal income tax withheld
  - Social Security wages and tax
  - Medicare wages and tax
- **One regular paycheck:**
  - Gross pay
  - Pre-tax deductions (401k, HSA, health premiums)
  - Federal withholding
- **Pay schedule:** frequency (weekly, biweekly, semimonthly, monthly) and next pay date. The tool works out how many paychecks remain before December 31.
- **Expected bonuses** not yet paid: amount, date, and whether the flat supplemental rate applies. A bonus dated on or before the latest paystub is treated as already in its YTD totals and not added again

The tool must not double-count RSU or ESPP income that already appears in paystub YTD figures. The paystub YTD values are the source of truth for past events. Separately listed RSU vests and ESPP income are used only for future events, plus a breakdown of past ones.

### Equity-only sources (no paystub)
- For equity from a company not paying a salary this year, e.g. RSUs still vesting from a former employer (reported on that company's W-2)
- No paystub or paychecks: every vest assigned to the source counts, past and future, with withholding from the vest's rate or $ withheld
- Social Security and Medicare are assumed withheld at the normal rates, so the excess Social Security credit applies across sources

### RSU vests (each one)
- Vest date, shares vested, price at vest
- Shares withheld for tax, or the dollar amount withheld
- Flag for actual vs. projected. A projected vest uses an estimated price.
- For projected vests, the withholding rate: 22% by default, 37% on supplemental wages above $1M. With no rate entered, bonuses and vests are taken in date order with a running total per employer, and the part above $1M gets 37%

### ESPP
- Ordinary-income amount recognized this year (entered by you in v1, not calculated)

### Investment income (per account; any number of accounts, totaled)
- Taxable interest
- Ordinary dividends, and the qualified part of them
- Short-term and long-term capital gains and losses, as net totals or one row per sale
- For each sale: proceeds, adjusted cost basis, and dates acquired and sold. For RSU shares, the adjusted basis is the value at vest; brokers often report $0. A sale missing a date (with the term on automatic) is treated as long-term, with a warning.
- Capital-loss carryover from the prior year

### Roth conversions and retirement distributions (each one, Form 1099-R)
- Type (Roth conversion, including in-plan 401(k) conversions, or another distribution), date, amount, after-tax basis, federal tax withheld
- Taxable part = amount − after-tax basis. Taxed as ordinary income. Not wages (no FICA, no Additional Medicare) and not net investment income, but it raises AGI/MAGI
- Withholding from it counts as withholding (treated as paid evenly through the year)
- Not modeled: the IRA pro-rata calculation (enter the result from Form 8606) and the 10% early-withdrawal penalty

### Other payments
- Estimated payments already made (date and amount), counted by the payment window under "Tax year" below

### Deductions and credits
- Itemized items: state and local tax, mortgage interest, charitable gifts. The tool uses whichever is larger, itemized or standard.
- New 2025–2028 deductions where they apply: overtime pay, tips, senior deduction

### Tax year
- One set of entries; the year picker chooses which year to project. Anything dated outside that year is ignored and listed on the page: a paystub (its YTD totals), pay dates, bonuses, RSU vests, sales, conversions and estimated payments. Entries with a blank date count toward the selected year.
- An estimated payment counts toward year Y when it was paid after the previous year's 4th-quarter due date (in January of Y) and on or before Y's own 4th-quarter due date (in January of Y+1). A 4th-quarter payment made in January therefore counts toward the year before. With no figures loaded for the previous year, the window starts after January 15 of Y.
- Undated amounts (prior-year tax and AGI, investment account totals, loss carryovers, ESPP income, deductions) always count. The page remembers which year they were last entered for. When that isn't the selected year and any of them are filled in, one warning lists them and asks you to check they're for the selected year (prior-year tax and AGI for the year before). It goes away when you edit one of them or choose "These are for <year>". Saved or exported data from before this was added is taken as entered for its own tax year.
- A saved or imported tax year with no figures loaded switches to the default year: the current year if its figures are loaded, else the latest loaded year.

## Calculations

### Federal
- Gross income → AGI → taxable income, after the standard or itemized deduction and the new deductions
- Ordinary income taxed by bracket. Qualified dividends and long-term gains are taxed at 0/15/20%, stacked on top of ordinary income.
- Capital losses netted, with up to $3,000 deducted against ordinary income and the rest carried forward, split into short- and long-term as on the Schedule D Capital Loss Carryover Worksheet (the deduction uses short-term loss first)
- 0.9% Additional Medicare Tax on wages above the threshold for the filing status. The tool notes any shortfall, since employers withhold it only above $200k per employer.
- 3.8% Net Investment Income Tax above the MAGI threshold
- Excess Social Security tax, when more than one employer together withheld above the wage base. It's credited back on the return.
- Phase-outs for the new deductions, where they apply

### Washington
- 7% on long-term capital gains above the annual exemption, plus 2.9% on gains over $1M
- Gains are offset by the standard deduction and allowed losses, per the Washington rules
- Never withheld. Shown separately as "due April 15, set aside."
- WA Cares and Paid Family Leave premiums are out of scope: they're payroll premiums, not income tax.

### Projection
- Projected annual wages = YTD + remaining regular paychecks + projected bonuses + projected RSU vests
- Projected withholding = YTD + per-paycheck withholding × remaining paychecks + supplemental withholding on projected bonuses and vests + estimated payments
- Gap = projected total tax − projected payments

### Safe harbor and fix
- Required annual payment = the smaller of:
  - 90% of current-year tax
  - 100% of prior-year tax (110% if prior-year AGI was over $150k; 110% is assumed, with a warning, when prior-year AGI is blank)
- Two targets:
  - **Avoid a penalty:** reach the required annual payment, or bring what's owed after withholding under $1,000, whichever takes less extra withholding (only withholding counts toward the $1,000 rule).
  - **Break even:** close the whole gap.
- Extra withholding per remaining paycheck for each target. Flag when the amount is more than a paycheck's net pay can cover.
- Comparison with an estimated payment:
  - Withholding counts as if it were paid evenly through the year.
  - An estimated payment counts on the date it's paid. A late-year estimated payment may not avoid a penalty for earlier quarters.

## Outputs

- **Summary:**
  - Projected federal tax
  - Projected payments
  - Projected refund or balance due
  - Whether the safe harbor is met
  - Washington capital gains tax due
- **Recommended actions:**
  - New W-4 Step 4(c) amount per paycheck for each target
  - Estimated-payment alternative, with due dates
- **Breakdown:** income by type, deductions, tax by component, marginal and effective rates
- **RSU table:** each vest's withholding compared with the tax at your marginal rate, and the shortfall per vest
- **Assumptions:** remaining paychecks, estimated prices, and which year's tax-figure file was used

## Architecture

- A static web page in this folder, opened directly in the browser, with no server and no build step.
- **Tax engine:** pure JavaScript functions that take an input object and a tax-figure set and return the results. No screen code in the engine.
- **Tax figures:** one data file per year per jurisdiction (for example `federal-2026`, `wa-2026`), each with a link to its source (IRS Rev. Proc., Washington DOR).
- **State modules:** one interface, `computeStateTax(inputs, params, federalResult)`. Washington is the first module.
- **Data:** stored in the browser's localStorage, with export and import as a JSON file. Nothing is sent over the network.
- **Tests:** engine tests that run in Node against hand-checked scenarios and IRS worked examples.

## To verify before building

- 2026 federal figures:
  - Brackets and standard deduction for Single
  - Long-term capital gains rate breakpoints
  - Social Security wage base
  - Additional Medicare Tax and NIIT thresholds
  - Limits and phase-outs for the overtime, tips, and senior deductions
  - SALT cap and its income phase-down
- 2026 Washington figures: capital gains exemption amount, and the rules for the 2.9% tier over $1M
- Supplemental withholding rates (22% and 37%) and the $1M threshold
- The details of the safe-harbor rule, and how withholding is treated as paid evenly through the year
