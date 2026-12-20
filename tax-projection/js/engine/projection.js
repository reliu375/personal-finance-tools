// Projection: turns the saved input (paystub YTD, remaining paychecks, RSU
// vests, investments...) into annual totals, runs the federal and state
// calculations, and works out the refund/balance and the withholding fix.
(function (root) {
  const TP = (root.TaxProj = root.TaxProj || {});
  const { num, sum, clamp0, byStatus, parseDate, payDatesThrough, isLongTerm } = TP.util;

  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const blank = (v) => v === '' || v === null || v === undefined;
  // Blank dates count as "this tax year"; anything dated in another year is ignored.
  const inYear = (d, year) => !d || String(d).slice(0, 4) === String(year);

  TP.availableYears = () => Object.keys((TP.params && TP.params.federal) || {}).map(Number).sort((a, b) => a - b);
  TP.defaultTaxYear = () => {
    const years = TP.availableYears();
    const now = new Date().getFullYear();
    return years.includes(now) ? now : years[years.length - 1];
  };

  // ---------- Input shape ----------
  // kind: 'paystub' (a job with a paystub) or 'equity' (no paystub this year,
  // e.g. RSUs still vesting from a former employer, which issues a W-2 for them)
  TP.newEmployer = (kind = 'paystub') => ({
    kind,
    name: '',
    payFrequency: 'biweekly',
    nextPayDate: '',
    remainingOverride: '',
    ytd: { payDate: '', gross: '', fedTaxable: '', fedWithheld: '', ssWages: '', ssTax: '', medicareWages: '', medicareTax: '' },
    paycheck: { gross: '', retirement: '', section125: '', fedWithheld: '' },
    bonuses: [],
  });
  TP.newBonus = () => ({ date: '', amount: '', rate: '' });
  TP.newVest = () => ({ employer: 0, date: '', shares: '', price: '', withheld: '', rate: '' });
  TP.newSale = () => ({ description: '', proceeds: '', basis: '', acquired: '', sold: '', term: 'auto' });
  TP.newEstimatedPayment = () => ({ date: '', amount: '' });
  // kind: 'conversion' (Roth conversion, incl. in-plan 401(k)) or 'distribution'
  TP.newRetirement = () => ({ description: '', kind: 'conversion', date: '', amount: '', basis: '', withheld: '' });
  TP.newAccount = () => ({ name: '', interest: '', ordinaryDividends: '', qualifiedDividends: '', shortTermGains: '', longTermGains: '' });
  const ACCOUNT_FIELDS = ['interest', 'ordinaryDividends', 'qualifiedDividends', 'shortTermGains', 'longTermGains'];

  // Older saves:
  // - had no dataYear: their undated entries were entered for the year they were saved with;
  // - kept one set of investment totals: move them into an account.
  TP.migrateInput = (raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    if (blank(raw.dataYear) && !blank(raw.taxYear)) raw = { ...raw, dataYear: num(raw.taxYear) };
    if (!raw.investments) return raw;
    const inv = { ...raw.investments };
    const legacy = ACCOUNT_FIELDS.filter((k) => k in inv);
    if (!legacy.length) return raw;
    const acct = TP.newAccount();
    acct.name = 'Investments';
    let any = false;
    for (const k of legacy) { if (!blank(inv[k])) { acct[k] = inv[k]; any = true; } delete inv[k]; }
    inv.accounts = [...(inv.accounts || []), ...(any ? [acct] : [])];
    return { ...raw, investments: inv };
  };

  TP.emptyInput = () => ({
    version: 1,
    taxYear: TP.defaultTaxYear(),
    // The tax year the undated entries (prior-year tax, account totals, carryovers,
    // ESPP, deductions) were last entered or confirmed for. See undatedCheck().
    dataYear: TP.defaultTaxYear(),
    filingStatus: 'single',
    state: 'WA',
    asOfDate: '',
    age65: false,
    priorYear: { totalTax: '', agi: '' },
    employers: [TP.newEmployer()],
    rsuVests: [],
    espp: { ordinaryIncome: '', onPaystub: true },
    investments: {
      accounts: [TP.newAccount()],
      carryoverShortTerm: '', carryoverLongTerm: '',
      sales: [],
    },
    retirement: [],
    estimatedPayments: [],
    deductions: { saltPaid: '', mortgageInterest: '', charity: '', overtime: '', tips: '' },
  });

  // ---------- Helpers ----------
  function medicareWithholding(wages, p) {
    return p.medicare.rate * wages + p.medicare.additionalRate * clamp0(wages - p.medicare.employerWithholdingThreshold);
  }

  function vestValue(v) { return num(v.shares) * num(v.price); }
  // Withholding on a vest: dollars entered, else the rate entered, else the default
  // supplemental withholding worked out by supplementalDefaults().
  function vestWithheld(v, p, defaults) {
    if (!blank(v.withheld)) return num(v.withheld);
    if (!blank(v.rate)) return vestValue(v) * num(v.rate) / 100;
    return defaults && defaults.has(v) ? defaults.get(v) : vestValue(v) * p.supplementalWithholding.rate;
  }

  // Default supplemental withholding: 22% up to $1M of supplemental wages from one
  // employer in the year, and a mandatory 37% above that. Bonuses and vests are taken
  // in date order (undated ones last) with a running total per employer. Items with
  // their own rate or dollars still add to the running total.
  function supplementalDefaults(input, p) {
    const sw = p.supplementalWithholding;
    const defaults = new Map();
    (input.employers || []).forEach((e, i) => {
      const items = [
        ...(e.kind === 'equity' ? [] : e.bonuses || []).filter((b) => inYear(b.date, input.taxYear)).map((b) => ({ ref: b, date: b.date, amount: num(b.amount) })),
        ...(input.rsuVests || []).filter((v) => num(v.employer) === i && inYear(v.date, input.taxYear)).map((v) => ({ ref: v, date: v.date, amount: vestValue(v) })),
      ].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
      let running = 0;
      items.forEach((it) => {
        const over = clamp0(running + it.amount - sw.threshold) - clamp0(running - sw.threshold);
        defaults.set(it.ref, sw.rate * (it.amount - over) + sw.over1MRate * over);
        running += it.amount;
      });
    });
    return defaults;
  }

  // Where a vest's income comes from:
  //   'equity'    employer is equity-only (no paystub): every vest counts
  //   'projected' after the employer's latest paystub: counts
  //   'paystub'   on or before the latest paystub: already in its YTD totals
  //   'other-year' dated outside the tax year: ignored
  function vestSource(v, input, asOf) {
    if (!inYear(v.date, input.taxYear)) return 'other-year';
    const e = (input.employers || [])[num(v.employer)] || {};
    if (e.kind === 'equity') return 'equity';
    const payDate = e.ytd && e.ytd.payDate;
    // A paystub from another year has no YTD for this one, so nothing this year is "on" it.
    const cutoff = payDate ? (inYear(payDate, input.taxYear) ? payDate : '') : asOf;
    return !cutoff || !v.date || v.date > cutoff ? 'projected' : 'paystub';
  }

  function projectEmployer(e, index, input, p, cutoffDefault, warnings, supp) {
    const equityOnly = e.kind === 'equity';
    const label = e.name || (equityOnly ? `Equity source ${index + 1}` : `Employer ${index + 1}`);
    const yearEnd = `${input.taxYear}-12-31`;
    // Equity-only sources have no paystub or paychecks: only their vests count.
    let y = equityOnly ? {} : e.ytd || {};
    if (y.payDate && !inYear(y.payDate, input.taxYear)) {
      warnings.push(`${label}: the latest paystub is dated ${y.payDate}, outside ${input.taxYear}, so its year-to-date totals are ignored for this projection.`);
      y = {};
    }
    const pc = equityOnly ? {} : e.paycheck || {};

    // Remaining regular paychecks
    let payDates = [];
    let remaining;
    if (equityOnly) {
      remaining = 0;
    } else if (!blank(e.remainingOverride)) {
      remaining = Math.max(0, Math.round(num(e.remainingOverride)));
    } else {
      payDates = payDatesThrough(e.nextPayDate, e.payFrequency, yearEnd).filter((d) => inYear(d, input.taxYear));
      remaining = payDates.length;
      if (!e.nextPayDate && num(pc.gross) > 0) warnings.push(`${label}: no next pay date, so no future paychecks are projected.`);
    }

    const pcGross = num(pc.gross);
    const pcFed = pcGross - num(pc.retirement) - num(pc.section125);
    const pcFica = pcGross - num(pc.section125);
    const pcWithheld = num(pc.fedWithheld);

    // Future bonuses (only ones not yet paid should be entered)
    const allBonuses = equityOnly ? [] : e.bonuses || [];
    const inYearBonuses = allBonuses.filter((b) => inYear(b.date, input.taxYear));
    if (inYearBonuses.length < allBonuses.length) warnings.push(`${label}: ${allBonuses.length - inYearBonuses.length} bonus(es) dated outside ${input.taxYear} are ignored.`);
    // A bonus paid on or before the latest paystub is already in its YTD totals.
    const onPaystub = (b) => !!(b.date && y.payDate && b.date <= y.payDate);
    const paidBonuses = inYearBonuses.filter(onPaystub);
    if (paidBonuses.length) warnings.push(`${label}: ${paidBonuses.length} bonus(es) dated on or before the latest paystub (${y.payDate}) are already in its year-to-date totals, so they aren’t added again.`);
    const bonuses = inYearBonuses.filter((b) => !onPaystub(b)).map((b) => {
      const amount = num(b.amount);
      const withheld = !blank(b.rate) ? amount * num(b.rate) / 100
        : supp && supp.has(b) ? supp.get(b) : amount * p.supplementalWithholding.rate;
      return { date: b.date, amount, withheld };
    });
    const bonusTotal = sum(bonuses, (b) => b.amount);
    const bonusWithheld = sum(bonuses, (b) => b.withheld);

    // RSU vests for this employer not already in its paystub YTD are added
    const vests = (input.rsuVests || []).filter((v) => num(v.employer) === index);
    const futureVests = vests.filter((v) => !['paystub', 'other-year'].includes(vestSource(v, input, cutoffDefault)));
    const futureVestValue = sum(futureVests, vestValue);
    const futureVestWithheld = sum(futureVests, (v) => vestWithheld(v, p, supp));

    // YTD with fallbacks when a paystub field was left blank
    const ytdGross = num(y.gross);
    const ytdFed = blank(y.fedTaxable) ? ytdGross : num(y.fedTaxable);
    const ytdMedWages = blank(y.medicareWages) ? ytdGross : num(y.medicareWages);
    const ytdSsWages = blank(y.ssWages) ? Math.min(ytdMedWages, p.socialSecurity.wageBase) : num(y.ssWages);
    const ytdSsTax = blank(y.ssTax) ? p.socialSecurity.rate * Math.min(ytdSsWages, p.socialSecurity.wageBase) : num(y.ssTax);
    const ytdMedTax = blank(y.medicareTax) ? medicareWithholding(ytdMedWages, p) : num(y.medicareTax);
    if (ytdGross > 0 && blank(y.fedTaxable)) warnings.push(`${label}: federal taxable wages YTD is blank, so gross pay is used (pre-tax 401k/health deductions are not subtracted).`);

    const futureFicaWages = remaining * pcFica + bonusTotal + futureVestValue;
    const fedWages = ytdFed + remaining * pcFed + bonusTotal + futureVestValue;
    const medicareWages = ytdMedWages + futureFicaWages;
    const ssCap = p.socialSecurity.wageBase * p.socialSecurity.rate;
    const ssTax = ytdSsTax + Math.min(clamp0(ssCap - ytdSsTax), p.socialSecurity.rate * futureFicaWages);
    const medicareTax = ytdMedTax + medicareWithholding(medicareWages, p) - medicareWithholding(ytdMedWages, p);
    const additionalMedicareWithheld = p.medicare.additionalRate * clamp0(medicareWages - p.medicare.employerWithholdingThreshold);
    const fedWithheld = num(y.fedWithheld) + remaining * pcWithheld + bonusWithheld + futureVestWithheld;

    // Rough take-home per regular paycheck, to check an extra-withholding amount fits
    const ssOnCheck = ytdSsTax < ssCap ? p.socialSecurity.rate * pcFica : 0;
    const netPerCheck = pcGross - num(pc.retirement) - num(pc.section125) - pcWithheld - ssOnCheck - p.medicare.rate * pcFica;

    const supplemental = bonusTotal + sum(vests.filter((v) => inYear(v.date, input.taxYear)), vestValue);
    if (supplemental > p.supplementalWithholding.threshold) {
      warnings.push(`${label}: supplemental wages (bonus + RSU) exceed $1M this year. Withholding above $1M is a mandatory ${p.supplementalWithholding.over1MRate * 100}%. The projection applies it to vests and bonuses with no rate entered (counting them in date order); check any rates you entered, and add bonuses already paid this year if they aren’t listed.`);
    }

    return {
      index, label, kind: equityOnly ? 'equity' : 'paystub', payFrequency: e.payFrequency, payDates, remaining,
      perPaycheck: { gross: pcGross, fedTaxable: pcFed, fedWithheld: pcWithheld, net: netPerCheck },
      ytd: { fedWages: ytdFed, fedWithheld: num(y.fedWithheld), medicareWages: ytdMedWages },
      future: {
        regularWages: remaining * pcFed, regularWithheld: remaining * pcWithheld,
        bonus: bonusTotal, bonusWithheld, vestValue: futureVestValue, vestWithheld: futureVestWithheld,
      },
      fedWages, medicareWages, ssTax, medicareTax, additionalMedicareWithheld, fedWithheld,
    };
  }

  function classifySales(sales, year) {
    let shortTerm = 0, longTerm = 0, assumedTerm = 0;
    const rows = (sales || []).map((s) => {
      if (!inYear(s.sold, year)) return { ...s, gain: 0, termUsed: '', otherYear: true };
      const gain = num(s.proceeds) - num(s.basis);
      let term = s.term;
      if (!term || term === 'auto') {
        const lt = isLongTerm(s.acquired, s.sold);
        term = lt === null ? 'long' : lt ? 'long' : 'short';
        if (lt === null) assumedTerm += 1;
      }
      if (term === 'long') longTerm += gain; else shortTerm += gain;
      return { ...s, gain, termUsed: term };
    });
    return { rows, shortTerm, longTerm, assumedTerm };
  }

  // An estimated payment counts toward year Y when it's undated, or paid after the
  // previous year's January (Q4) due date and on or before Y's own Q4 due date.
  // So a Q4 2026 payment made 2027-01-15 counts for 2026, not 2027.
  function estimatedPaymentWindow(year) {
    const prev = TP.params.federal[year - 1];
    const after = prev && prev.estimatedTaxDueDates ? prev.estimatedTaxDueDates[3] : `${year}-01-15`;
    return { after, through: TP.params.federal[year].estimatedTaxDueDates[3] };
  }

  // Undated entries carry over when the tax year changes. If they were last entered
  // for another year, list the ones that have values so they can be checked.
  function undatedCheck(input, year) {
    if (blank(input.dataYear) || num(input.dataYear) === year) return null;
    const any = (o, keys) => !!o && keys.some((k) => !blank(o[k]));
    const inv = input.investments || {};
    const d = input.deductions || {};
    const fields = [];
    const prior = any(input.priorYear, ['totalTax', 'agi']);
    if (prior) fields.push('prior-year tax and AGI');
    if ((inv.accounts || []).some((a) => any(a, ACCOUNT_FIELDS))) fields.push('investment account totals');
    if (any(inv, ['carryoverShortTerm', 'carryoverLongTerm'])) fields.push('loss carryovers');
    if (input.espp && !blank(input.espp.ordinaryIncome)) fields.push('ESPP income');
    if (any(d, ['saltPaid', 'mortgageInterest', 'charity', 'overtime', 'tips'])) fields.push('deductions');
    if (!fields.length) return null;
    const dataYear = num(input.dataYear);
    return {
      dataYear, fields,
      message: `These entries have no date and were last entered for ${dataYear}: ${fields.join(', ')}. They still count, so check they’re for ${year}${prior ? ` (prior-year tax and AGI: for ${year - 1})` : ''}.`,
    };
  }

  // ---------- Main ----------
  function project(input) {
    input = TP.migrateInput(input);
    const year = num(input.taxYear);
    const p = TP.params.federal[year];
    if (!p) throw new Error(`No federal tax figures for ${year}`);
    const status = input.filingStatus || 'single';
    const warnings = [];
    if (!p.supportedStatuses.includes(status)) warnings.push(`Filing status "${status}" is not fully supported for ${year} yet; results may be wrong.`);
    const asOf = input.asOfDate || todayStr();

    // Employers
    const supp = supplementalDefaults(input, p);
    const employers = (input.employers || []).map((e, i) => projectEmployer(e, i, input, p, asOf, warnings, supp));

    // ESPP ordinary income not already on a paystub (not subject to FICA)
    const esppExtra = input.espp && !input.espp.onPaystub ? num(input.espp.ordinaryIncome) : 0;

    // Investments
    const inv = input.investments || {};
    const accounts = (inv.accounts || []).map((a, i) => {
      const row = { label: a.name || `Account ${i + 1}` };
      for (const k of ACCOUNT_FIELDS) row[k] = num(a[k]);
      return row;
    });
    const totals = {};
    for (const k of ACCOUNT_FIELDS) totals[k] = sum(accounts, (a) => a[k]);
    const sales = classifySales(inv.sales, year);
    const salesOther = sales.rows.filter((s) => s.otherYear).length;
    if (sales.assumedTerm) warnings.push(`${sales.assumedTerm} sale(s) are missing a date acquired or sold, so they’re treated as long-term. If held a year or less, enter the dates or set the term to short: short-term gains are taxed at ordinary rates.`);
    if (salesOther) warnings.push(`${salesOther} investment sale(s) sold outside ${year} are ignored.`);
    const netShortTerm = totals.shortTermGains + sales.shortTerm - num(inv.carryoverShortTerm);
    const netLongTerm = totals.longTermGains + sales.longTerm - num(inv.carryoverLongTerm);

    const d = input.deductions || {};
    // Roth conversions and other IRA/401(k) distributions (1099-R)
    const retirement = (input.retirement || []).map((x, i) => {
      const amount = num(x.amount);
      const basis = Math.min(clamp0(num(x.basis)), clamp0(amount));
      const label = x.description || (x.kind === 'distribution' ? `Distribution ${i + 1}` : `Roth conversion ${i + 1}`);
      if (!inYear(x.date, year)) return { label, kind: x.kind || 'conversion', date: x.date, amount, basis, taxable: 0, withheld: 0, otherYear: true };
      return { label, kind: x.kind || 'conversion', date: x.date, amount, basis, taxable: clamp0(amount - basis), withheld: num(x.withheld) };
    });
    const retirementOther = retirement.filter((x) => x.otherYear).length;
    if (retirementOther) warnings.push(`${retirementOther} Roth conversion(s) or distribution(s) dated outside ${year} are ignored.`);
    const retirementIncome = sum(retirement, (x) => x.taxable);
    const retirementWithheld = sum(retirement, (x) => x.withheld);

    const amounts = {
      retirementIncome,
      wages: sum(employers, (e) => e.fedWages) + esppExtra,
      medicareWages: sum(employers, (e) => e.medicareWages),
      interest: totals.interest,
      ordinaryDividends: totals.ordinaryDividends,
      qualifiedDividends: totals.qualifiedDividends,
      netShortTerm, netLongTerm,
      age65: !!input.age65,
      itemized: { saltPaid: d.saltPaid, mortgageInterest: d.mortgageInterest, charity: d.charity },
      overtime: d.overtime, tips: d.tips,
    };
    accounts.forEach((a) => {
      if (a.qualifiedDividends > a.ordinaryDividends) warnings.push(`${a.label}: qualified dividends are more than ordinary dividends. Qualified dividends are part of ordinary dividends (1099-DIV box 1b is included in box 1a).`);
    });

    const federal = TP.computeFederal(amounts, p, status);

    // Marginal rates from +$1,000 of wages
    const bump = TP.computeFederal({ ...amounts, wages: amounts.wages + 1000, medicareWages: amounts.medicareWages + 1000 }, p, status);
    const marginal = {
      total: (bump.totalTax - federal.totalTax) / 1000,
      incomeTax: (bump.incomeTax + bump.niit - federal.incomeTax - federal.niit) / 1000,
    };

    // Payments
    const withholding = sum(employers, (e) => e.fedWithheld) + retirementWithheld;
    const additionalMedicareWithheld = sum(employers, (e) => e.additionalMedicareWithheld);
    const ssCap = p.socialSecurity.wageBase * p.socialSecurity.rate;
    const excessSocialSecurity = employers.length > 1 ? clamp0(sum(employers, (e) => e.ssTax) - ssCap) : 0;
    const estWindow = estimatedPaymentWindow(year);
    const estimatedPayments = (input.estimatedPayments || []).map((x) => {
      const counts = !x.date || (x.date > estWindow.after && x.date <= estWindow.through);
      return { date: x.date, amount: num(x.amount), otherYear: !counts };
    });
    const estimatedTotal = sum(estimatedPayments.filter((x) => !x.otherYear), (x) => x.amount);
    const estOther = estimatedPayments.filter((x) => x.otherYear).length;
    if (estOther) warnings.push(`${estOther} estimated payment(s) dated outside ${year}’s payment window (after ${estWindow.after} through ${estWindow.through}) are ignored.`);
    const withholdingAndCredits = withholding + additionalMedicareWithheld + excessSocialSecurity;
    const totalPayments = withholdingAndCredits + estimatedTotal;
    const balanceDue = federal.totalTax - totalPayments; // > 0 owe, < 0 refund

    if (federal.additionalMedicare - additionalMedicareWithheld > 1) {
      warnings.push(`Additional Medicare Tax owed ($${Math.round(federal.additionalMedicare)}) is more than employers withheld for it ($${Math.round(additionalMedicareWithheld)}). This is included in the balance due.`);
    }

    // Safe harbor (Form 2210)
    const sh = p.safeHarbor;
    const priorGiven = input.priorYear && !blank(input.priorYear.totalTax);
    const priorTax = priorGiven ? num(input.priorYear.totalTax) : null;
    const priorAgiBlank = !input.priorYear || blank(input.priorYear.agi);
    const priorAgi = priorAgiBlank ? null : num(input.priorYear.agi);
    const highIncomeAgi = byStatus(sh.highIncomeAgi, status);
    // Blank prior-year AGI: assume the stricter 110% rule rather than risk understating.
    const priorPct = priorAgiBlank || priorAgi > highIncomeAgi ? sh.highIncomePriorYearPct : sh.priorYearPct;
    if (priorGiven && priorAgiBlank) warnings.push(`Prior-year AGI is blank, so the safe harbor assumes the ${Math.round(sh.highIncomePriorYearPct * 100)}% rule for AGI over $${highIncomeAgi.toLocaleString('en-US')}. If last year’s AGI was $${highIncomeAgi.toLocaleString('en-US')} or less, enter it: the rule is then ${Math.round(sh.priorYearPct * 100)}%.`);
    const requiredCurrent = sh.currentYearPct * federal.totalTax;
    const requiredPrior = priorGiven ? priorPct * priorTax : null;
    const required = requiredPrior === null ? requiredCurrent : Math.min(requiredCurrent, requiredPrior);
    const owedAfterWithholding = federal.totalTax - withholdingAndCredits;
    const underMinimum = owedAfterWithholding < sh.minimumBalanceDue;
    const meetsRequired = totalPayments >= required;
    const safe = underMinimum || meetsRequired;
    if (!priorGiven) warnings.push('Prior-year total tax is blank, so the penalty safe harbor uses only 90% of this year’s tax.');

    // The fix
    // Two ways out of the penalty with more withholding: reach the safe-harbor amount,
    // or bring what's owed after withholding under $1,000. Take the cheaper.
    const viaSafeHarbor = clamp0(required - totalPayments);
    const viaMinimum = clamp0(owedAfterWithholding - sh.minimumBalanceDue + 1);
    const penaltyRoute = safe ? null : viaMinimum < viaSafeHarbor ? 'minimum' : 'safeHarbor';
    const penaltyShortfall = safe ? 0 : Math.min(viaSafeHarbor, viaMinimum);
    const breakEvenShortfall = clamp0(balanceDue);
    const primary = employers.filter((e) => e.remaining > 0).sort((a, b) => b.remaining - a.remaining)[0] || null;
    const perCheck = (shortfall) => {
      if (!primary || shortfall <= 0) return null;
      const amount = Math.ceil(shortfall / primary.remaining);
      return { employer: primary.label, paychecks: primary.remaining, amount, fits: amount <= primary.perPaycheck.net, net: primary.perPaycheck.net };
    };
    const nextDue = p.estimatedTaxDueDates.find((dd) => dd >= asOf) || null;
    const fix = {
      penalty: { shortfall: penaltyShortfall, perCheck: perCheck(penaltyShortfall), route: penaltyRoute },
      breakEven: { shortfall: breakEvenShortfall, perCheck: perCheck(breakEvenShortfall) },
      estimatedPayment: { nextDueDate: nextDue },
      primaryEmployer: primary ? primary.label : null,
    };

    // RSU vest table
    const rsu = (input.rsuVests || []).map((v) => {
      const value = vestValue(v);
      const withheld = vestWithheld(v, p, supp);
      const emp = employers[num(v.employer)];
      const source = vestSource(v, input, asOf);
      const taxAtMarginal = value * marginal.incomeTax;
      return {
        date: v.date, employer: emp ? emp.label : '', employerIndex: num(v.employer), shares: num(v.shares), price: num(v.price), value, withheld,
        withheldRate: value ? withheld / value : 0,
        taxAtMarginal, shortfall: taxAtMarginal - withheld,
        source, counts: source === 'projected' || source === 'equity', future: source === 'projected',
      };
    });

    const vestsOther = rsu.filter((v) => v.source === 'other-year').length;
    if (vestsOther) warnings.push(`${vestsOther} RSU vest(s) dated outside ${year} are ignored.`);

    const undated = undatedCheck(input, year);
    if (undated) warnings.push(undated.message);

    // State
    let state = null;
    if (input.state && TP.states[input.state]) {
      const sp = (TP.params.states[input.state] || {})[year];
      if (sp) {
        if (sp.provisional) warnings.push(sp.provisional);
        state = TP.states[input.state].compute({
          waLongTermGains: totals.longTermGains + sales.longTerm,
          charity: d.charity,
          federal,
        }, sp);
      } else {
        warnings.push(`No ${input.state} tax figures for ${year}.`);
      }
    }

    return {
      year, status, asOf,
      employers, esppExtra, sales, accounts, investmentTotals: totals, retirement, retirementWithheld,
      federal, marginal,
      payments: { withholding, additionalMedicareWithheld, excessSocialSecurity, estimatedPayments, estimatedTotal, withholdingAndCredits, total: totalPayments },
      balanceDue,
      effectiveRate: federal.agi > 0 ? federal.totalTax / federal.agi : 0,
      safeHarbor: { required, requiredCurrent, requiredPrior, priorPct, underMinimum, meetsRequired, safe, owedAfterWithholding },
      fix, rsu, state, warnings, undatedCheck: undated,
      assumptions: [
        `Uses ${year} federal tax figures${state ? ` and ${year} ${TP.states[input.state].name} figures` : ''}.`,
        'Regular paychecks for the rest of the year are assumed equal to the sample paycheck you entered.',
        'Bonuses and RSU vests after the latest paystub are withheld at the flat supplemental rate unless you enter the actual amount.',
        'Not modeled: AMT, tax credits, self-employment income, 28%/25% capital gains, and the penalty’s exact quarterly timing.',
      ],
    };
  }

  TP.project = project;
  TP.estimatedPaymentWindow = estimatedPaymentWindow;
  TP.todayStr = todayStr;
})(globalThis);
