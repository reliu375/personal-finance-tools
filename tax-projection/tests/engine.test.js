// Engine tests. Runs in macOS JavaScriptCore (tests/run.sh) or Node (tests/run-node.js, used in CI).
(function (root) {
  const TP = root.TaxProj;
  const out = [];
  const log = (s) => (typeof print === 'function' ? print(s) : console.log(s));
  let passed = 0, failed = 0;

  function near(actual, expected, msg, tol = 0.01) {
    if (Math.abs(actual - expected) <= tol) { passed++; }
    else { failed++; out.push(`FAIL ${msg}: expected ${expected}, got ${actual}`); }
  }
  function eq(actual, expected, msg) {
    const a = JSON.stringify(actual), e = JSON.stringify(expected);
    if (a === e) passed++; else { failed++; out.push(`FAIL ${msg}: expected ${e}, got ${a}`); }
  }
  function test(name, fn) {
    try { fn(); } catch (err) { failed++; out.push(`FAIL ${name}: threw ${err && err.message}`); }
  }

  const p = TP.params.federal[2026];
  const wa = TP.params.states.WA[2026];
  const fed = (a) => TP.computeFederal(a, p, 'single');
  const B = p.brackets.single;

  test('bracket tax, $100k wages', () => {
    const r = fed({ wages: 100000, medicareWages: 100000 });
    near(r.taxableIncome, 83900, 'taxable income');
    near(r.incomeTax, 0.10 * 12400 + 0.12 * (50400 - 12400) + 0.22 * (83900 - 50400), 'income tax');
    near(r.totalTax, r.incomeTax, 'no NIIT or Additional Medicare');
    eq(r.ordinaryBracketRate, 0.22, 'bracket');
  });

  test('high earner with investments: preferential rates, Additional Medicare, NIIT', () => {
    const r = fed({ wages: 300000, medicareWages: 300000, interest: 5000, ordinaryDividends: 10000, qualifiedDividends: 10000, netLongTerm: 50000 });
    near(r.agi, 365000, 'AGI');
    near(r.taxableIncome, 348900, 'TI');
    near(r.preferential, 60000, 'preferential income');
    const ord = 288900;
    const ordTax = 1240 + 4560 + 0.22 * (105700 - 50400) + 0.24 * (201775 - 105700) + 0.32 * (256225 - 201775) + 0.35 * (ord - 256225);
    near(r.ordinaryTax, ordTax, 'ordinary tax');
    near(r.preferentialTax, 0.15 * 60000, 'LTCG tax at 15%');
    near(r.additionalMedicare, 0.009 * 100000, 'Additional Medicare');
    near(r.niit, 0.038 * 65000, 'NIIT on lesser of NII and MAGI excess');
    near(r.totalTax, ordTax + 9000 + 900 + 2470, 'total');
  });

  test('0% capital gains band', () => {
    const r = fed({ wages: 40000, medicareWages: 40000, netLongTerm: 20000 });
    near(r.taxableIncome, 43900, 'TI');
    near(r.at0, 20000, 'all gains at 0%');
    near(r.preferentialTax, 0, 'no LTCG tax');
    near(r.incomeTax, 1240 + 0.12 * (23900 - 12400), 'ordinary only');
  });

  test('LTCG straddling 15%/20%', () => {
    const r = fed({ wages: 600000, medicareWages: 600000, netLongTerm: 100000 });
    // TI 683,900; ordinary 583,900; 15% up to 545,500 -> none; all 100k... ordinary already above 545,500
    near(r.at15, 0, 'no 15% room');
    near(r.at20, 100000, 'all at 20%');
  });

  test('capital loss limited to $3,000 with carryforward', () => {
    const r = fed({ wages: 100000, medicareWages: 100000, netShortTerm: -10000 });
    near(r.capitalGainIncluded, -3000, 'deductible loss');
    near(r.lossCarryforward, 7000, 'carryforward');
    near(r.agi, 97000, 'AGI');
  });

  test('short-term loss offsets long-term gain', () => {
    const r = fed({ wages: 100000, medicareWages: 100000, netShortTerm: -5000, netLongTerm: 20000 });
    near(r.netCapitalGain, 15000, 'net capital gain');
    near(r.capitalGainIncluded, 15000, 'included');
  });

  test('SALT cap phase-down and floor', () => {
    const r = fed({ wages: 525000, medicareWages: 525000, itemized: { saltPaid: 50000 } });
    near(r.saltCap, 34400, 'cap at $525k MAGI');
    const r2 = fed({ wages: 900000, medicareWages: 900000, itemized: { saltPaid: 50000 } });
    near(r2.saltCap, 10000, 'floor');
  });

  test('itemized: charity 0.5% floor and 2/37 limitation', () => {
    const r = fed({ wages: 1000000, medicareWages: 1000000, itemized: { saltPaid: 40000, mortgageInterest: 30000, charity: 50000 } });
    near(r.charityItemized, 45000, 'charity above 0.5% of AGI');
    near(r.itemizedBeforeLimit, 85000, 'before limit');
    near(r.itemizedReduction, 85000 * 2 / 37, '2/37 reduction');
    eq(r.useItemized, true, 'itemizes');
    near(r.taxableIncome, 1000000 - (85000 - 85000 * 2 / 37), 'TI');
  });

  test('standard-deduction filer gets non-itemizer charity deduction', () => {
    const r = fed({ wages: 100000, medicareWages: 100000, itemized: { charity: 2500 } });
    eq(r.useItemized, false, 'standard');
    near(r.charityForStandard, 1000, 'capped at $1,000');
    near(r.taxableIncome, 100000 - 16100 - 1000, 'TI');
  });

  test('senior deduction phase-out', () => {
    const r = fed({ wages: 100000, medicareWages: 100000, age65: true });
    near(r.senior, 6000 - 0.06 * 25000, 'senior deduction');
    near(r.standard, 16100 + 2050, 'standard with 65+ add-on');
  });

  test('overtime deduction phase-out', () => {
    const r = fed({ wages: 160000, medicareWages: 160000, overtime: 20000 });
    near(r.overtime, 12500 - 1000, 'max reduced $100 per $1,000 over $150k');
  });

  test('pay date generation', () => {
    eq(TP.util.payDatesThrough('2026-12-11', 'biweekly', '2026-12-31'), ['2026-12-11', '2026-12-25'], 'biweekly');
    eq(TP.util.payDatesThrough('2026-12-04', 'weekly', '2026-12-31'), ['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25'], 'weekly');
    eq(TP.util.payDatesThrough('2026-11-30', 'semimonthly', '2026-12-31'), ['2026-11-30', '2026-12-15', '2026-12-31'], 'semimonthly 15th/EOM');
    eq(TP.util.payDatesThrough('2026-12-01', 'semimonthly', '2026-12-31'), ['2026-12-01', '2026-12-16'], 'semimonthly 1st/16th');
    eq(TP.util.payDatesThrough('2026-10-31', 'monthly', '2026-12-31'), ['2026-10-31', '2026-11-30', '2026-12-31'], 'monthly clamps to month end');
    eq(TP.util.payDatesThrough('2027-01-08', 'biweekly', '2026-12-31'), [], 'next pay after year end');
  });

  test('holding period', () => {
    eq(TP.util.isLongTerm('2025-03-01', '2026-03-01'), false, 'exactly one year is short-term');
    eq(TP.util.isLongTerm('2025-03-01', '2026-03-02'), true, 'more than one year');
  });

  test('Washington capital gains tax', () => {
    const c = (g, charity) => TP.states.WA.compute({ waLongTermGains: g, charity }, wa).tax;
    near(c(200000), 0, 'under the deduction');
    near(c(400000), 0.07 * 110000, '7%');
    near(c(1500000), 0.07 * 1000000 + 0.099 * 210000, '9.9% over $1M taxable');
    near(c(400000, 300000), 0.07 * (110000 - 10000), 'charity over threshold');
    near(c(-5000), 0, 'loss');
  });

  test('projection: example household end to end', () => {
    const r = TP.project(TP.exampleInput());
    const e = r.employers[0];
    eq(e.remaining, 2, 'two paychecks left (Dec 11, Dec 25)');
    near(e.future.vestValue, 0, 'all vests already on paystub');
    const pcFed = 8461.54 - 904.17 - 250;
    near(e.fedWages, 275377 + 2 * pcFed, 'projected wages');
    near(e.medicareWages, 297077 + 2 * (8461.54 - 250), 'Medicare wages');
    near(e.fedWithheld, 58000 + 2 * 1500, 'withholding');
    near(e.ssTax, 11439, 'SS already at cap');
    near(r.sales.longTerm, 12000, 'RSU share sale is long-term');
    near(r.federal.agi, e.fedWages + 3000 + 6000 + 12000, 'AGI');
    near(r.federal.deduction, 16100, 'standard deduction');
    near(r.federal.charityForStandard, 1000, 'non-itemizer charity');
    near(r.payments.additionalMedicareWithheld, 0.009 * (e.medicareWages - 200000), 'Addl Medicare withheld');
    near(r.balanceDue, r.federal.totalTax - r.payments.total, 'balance');
    near(r.safeHarbor.requiredPrior, 1.10 * 62000, '110% of prior year (AGI > $150k)');
    near(r.safeHarbor.required, Math.min(0.9 * r.federal.totalTax, 68200), 'required');
    eq(r.fix.breakEven.perCheck.amount, Math.ceil(r.balanceDue / 2), 'break-even per check');
    eq(r.fix.estimatedPayment.nextDueDate, '2027-01-15', 'Q4 due date');
    // NIIT is capped by investment income (21k < MAGI excess), so extra wages add only the 35% bracket
    near(r.marginal.incomeTax, 0.35, 'marginal: 35% bracket', 0.001);
    eq(r.state.tax, 0, 'WA: gains under deduction');
  });

  test('projection: future RSU vest and bonus are added; past vest is not double-counted', () => {
    const inp = TP.exampleInput();
    inp.rsuVests.push({ employer: 0, date: '2026-12-15', shares: '100', price: '200', withheld: '', rate: '' });
    inp.employers[0].bonuses.push({ date: '2026-12-18', amount: '10000', rate: '' });
    const base = TP.project(TP.exampleInput()).employers[0];
    const r = TP.project(inp).employers[0];
    near(r.fedWages - base.fedWages, 30000, 'vest + bonus added');
    near(r.fedWithheld - base.fedWithheld, 0.22 * 30000, '22% supplemental withholding');
  });

  test('projection: two employers, excess Social Security credit', () => {
    const inp = TP.emptyInput();
    inp.asOfDate = '2026-12-31';
    inp.priorYear.totalTax = '0';
    inp.employers = [TP.newEmployer(), TP.newEmployer()];
    inp.employers[0].ytd = { payDate: '2026-06-30', gross: '150000', fedTaxable: '150000', fedWithheld: '30000', ssWages: '150000', ssTax: '9300', medicareWages: '150000', medicareTax: '2175' };
    inp.employers[1].ytd = { payDate: '2026-12-31', gross: '150000', fedTaxable: '150000', fedWithheld: '30000', ssWages: '150000', ssTax: '9300', medicareWages: '150000', medicareTax: '2175' };
    const r = TP.project(inp);
    near(r.payments.excessSocialSecurity, 18600 - 11439, 'excess SS');
    near(r.federal.additionalMedicare, 0.009 * 100000, 'Addl Medicare owed on combined wages');
    near(r.payments.additionalMedicareWithheld, 0, 'neither employer withheld it');
    eq(r.safeHarbor.safe, true, 'prior-year tax of 0 is a safe harbor');
  });

  test('projection: investment accounts are totaled', () => {
    const inp = TP.exampleInput();
    inp.investments.accounts.push({ name: 'Roboadvisor', interest: '', ordinaryDividends: '1000', qualifiedDividends: '800', shortTermGains: '-500', longTermGains: '2500' });
    const r = TP.project(inp);
    near(r.investmentTotals.interest, 3000, 'interest across accounts');
    near(r.federal.ordinaryDividends, 7000, 'ordinary dividends');
    near(r.federal.qualifiedDividends, 5800, 'qualified dividends');
    near(r.federal.netShortTerm, -500, 'ST from account');
    near(r.federal.netLongTerm, 12000 + 2500, 'LT from sale + account');
  });

  test('projection: legacy single-total investments still load', () => {
    const inp = TP.exampleInput();
    inp.investments = { interest: '3000', ordinaryDividends: '6000', qualifiedDividends: '5000', shortTermGains: '', longTermGains: '', carryoverShortTerm: '', carryoverLongTerm: '', sales: TP.exampleInput().investments.sales };
    const r = TP.project(inp);
    near(r.federal.agi, TP.project(TP.exampleInput()).federal.agi, 'same AGI as account-based example');
    eq(r.accounts.length, 1, 'migrated into one account');
  });

  test('projection: two employers mid-year job change', () => {
    const inp = TP.exampleInput();
    const old = TP.newEmployer();
    old.name = 'Old Job';
    old.ytd = { payDate: '2026-03-31', gross: '40000', fedTaxable: '38000', fedWithheld: '6000', ssWages: '40000', ssTax: '2480', medicareWages: '40000', medicareTax: '580' };
    inp.employers.unshift(old);
    inp.rsuVests.forEach((v) => { v.employer = 1; });
    const base = TP.project(TP.exampleInput());
    const r = TP.project(inp);
    eq(r.employers[0].remaining, 0, 'old job: no paychecks left');
    near(r.federal.wages - base.federal.wages, 38000, 'old job wages added');
    near(r.payments.withholding - base.payments.withholding, 6000, 'old job withholding added');
    near(r.payments.excessSocialSecurity, 2480, 'SS over the wage base comes back');
    eq(r.fix.primaryEmployer, 'Example Co', 'fix uses the employer still paying');
  });

  test('projection: equity-only source counts past and future vests', () => {
    const inp = TP.exampleInput();
    const eq_ = TP.newEmployer('equity');
    eq_.name = 'Former Co';
    // Paystub-style fields are ignored for an equity-only source
    eq_.ytd.gross = '999999'; eq_.paycheck.gross = '5000'; eq_.nextPayDate = '2026-12-11';
    inp.employers.push(eq_);
    inp.rsuVests.push({ employer: 1, date: '2026-06-01', shares: '250', price: '200', withheld: '', rate: '22' });
    inp.rsuVests.push({ employer: 1, date: '2026-12-20', shares: '100', price: '100', withheld: '1500', rate: '' });
    const base = TP.project(TP.exampleInput());
    const r = TP.project(inp);
    const e = r.employers[1];
    eq(e.kind, 'equity', 'kind');
    eq(e.remaining, 0, 'no paychecks');
    near(e.fedWages, 60000, 'past + future vests both count');
    near(e.fedWithheld, 0.22 * 50000 + 1500, 'withholding from both vests');
    near(e.ssTax, 0.062 * 60000, 'own Social Security withholding');
    near(r.federal.wages - base.federal.wages, 60000, 'added to wages');
    near(r.payments.excessSocialSecurity, 0.062 * 60000, 'excess SS since main job hit the wage base');
    eq(r.rsu.slice(-2).map((v) => v.source), ['equity', 'equity'], 'vest source');
    eq(r.rsu[0].source, 'paystub', 'main-job past vest still on paystub');
    eq(r.fix.primaryEmployer, 'Example Co', 'fix uses the job with paychecks');
  });

  test('federal: retirement income is ordinary income, not wages or NII', () => {
    const r = fed({ wages: 190000, medicareWages: 190000, interest: 20000, retirementIncome: 50000 });
    near(r.agi, 260000, 'AGI includes conversion');
    near(r.additionalMedicare, 0, 'no Additional Medicare on conversion');
    near(r.netInvestmentIncome, 20000, 'NII excludes conversion');
    near(r.niit, 0.038 * 20000, 'but MAGI over threshold triggers NIIT on the interest');
  });

  test('projection: Roth conversions and distributions', () => {
    const base = TP.project(TP.exampleInput());
    const inp = TP.exampleInput();
    inp.retirement = [
      { description: 'Traditional IRA to Roth', kind: 'conversion', date: '2026-12-10', amount: '40000', basis: '', withheld: '' },
      { description: 'Backdoor Roth', kind: 'conversion', date: '2026-01-05', amount: '7050', basis: '7000', withheld: '' },
      { description: 'Mega backdoor (in-plan)', kind: 'conversion', date: '2026-06-30', amount: '30000', basis: '29500', withheld: '3000' },
    ];
    const r = TP.project(inp);
    near(r.federal.retirementIncome, 40000 + 50 + 500, 'only pre-tax money and earnings are taxable');
    near(r.federal.wages, base.federal.wages, 'wages unchanged');
    near(r.federal.agi - base.federal.agi, 40550, 'AGI up');
    near(r.payments.withholding - base.payments.withholding, 3000, 'withholding from a conversion counts');
    near(r.federal.totalTax - base.federal.totalTax, 0.35 * 40550, 'taxed at the 35% bracket');
    eq(r.state.tax, 0, 'no WA tax on conversions');
  });

  // ---------- 2027 ----------
  const p27 = TP.params.federal[2027];
  const fed27 = (a) => TP.computeFederal(a, p27, 'single');

  test('2027: brackets and standard deduction (IRS Rev. Proc. 2026-35)', () => {
    const r = fed27({ wages: 100000, medicareWages: 100000 });
    near(r.taxableIncome, 100000 - 16600, 'TI');
    near(r.incomeTax, 0.10 * 12800 + 0.12 * (52025 - 12800) + 0.22 * (83400 - 52025), 'income tax');
    const top = fed27({ wages: 700000, medicareWages: 700000 });
    eq(top.ordinaryBracketRate, 0.37, '37% above $661,375');
    near(p27.standardDeduction.hoh, 24925, 'HoH uses the IRS figure, not the $24,900 estimate');
  });

  test('2027: capital gains breakpoints', () => {
    const r = fed27({ wages: 40000, medicareWages: 40000, netLongTerm: 30000 });
    near(r.at0, 51050 - (40000 - 16600), 'gains at 0% up to $51,050');
    near(r.at15, 30000 - (51050 - 23400), 'rest at 15%');
  });

  test('2027: SALT cap and senior add-on', () => {
    near(fed27({ wages: 530050, medicareWages: 530050, itemized: { saltPaid: 50000 } }).saltCap, 40804 - 0.3 * 20000, 'cap shrinks above $510,050');
    near(fed27({ wages: 50000, medicareWages: 50000, age65: true }).standard, 16600 + 2100, '65+ standard deduction');
  });

  test('2027: full-year projection from a regular paycheck (W-4 planning)', () => {
    const inp = TP.emptyInput();
    inp.taxYear = 2027;
    inp.asOfDate = '2026-12-20';
    Object.assign(inp.employers[0], { name: 'Job', payFrequency: 'biweekly', nextPayDate: '2027-01-08' });
    inp.employers[0].paycheck = { gross: '10000', retirement: '', section125: '', fedWithheld: '2000' };
    const r = TP.project(inp);
    eq(r.employers[0].remaining, 26, '26 biweekly paychecks in 2027');
    near(r.federal.wages, 260000, 'wages');
    near(r.employers[0].ssTax, 192300 * 0.062, 'Social Security stops at the 2027 wage base');
    near(r.payments.withholding, 52000, 'withholding');
    eq(r.fix.estimatedPayment.nextDueDate, '2027-04-15', 'first 2027 estimated payment');
    eq(r.state.provisional !== null, true, 'WA 2027 flagged provisional');
    eq(r.warnings.some((w) => w.includes('hasn\u2019t published its 2027')), true, 'provisional warning shown');
  });

  test('switching the example to 2027 ignores everything dated 2026', () => {
    const inp = TP.exampleInput(); // all 2026 data
    inp.taxYear = 2027;
    inp.retirement = [{ description: 'Conv', kind: 'conversion', date: '2026-12-10', amount: '20000', basis: '', withheld: '1000' }];
    const r = TP.project(inp);
    const e = r.employers[0];
    const pcFed = 8461.54 - 904.17 - 250;
    eq(e.remaining, 26, 'paychecks from Jan 8 to Dec 24, 2027; Dec 2026 dates dropped');
    eq(e.payDates[0], '2027-01-08', 'first 2027 pay date');
    near(e.ytd.fedWages, 0, '2026 paystub YTD ignored');
    near(e.fedWages, 26 * pcFed, 'wages are 2027 paychecks only');
    eq(r.rsu.every((v) => v.source === 'other-year' && !v.counts), true, '2026 vests ignored');
    near(r.sales.longTerm, 0, '2026 sale ignored');
    near(r.federal.retirementIncome, 0, '2026 conversion ignored');
    near(r.payments.withholding, 26 * 1500, 'withholding from 2027 paychecks only');
    eq(r.warnings.filter((w) => /outside 2027|dated 2026-11-27/.test(w)).length >= 4, true, 'each ignored kind is reported');
  });

  test('2026 projection ignores 2027-dated entries', () => {
    const inp = TP.exampleInput();
    inp.rsuVests.push({ employer: 0, date: '2027-02-20', shares: '100', price: '200', withheld: '', rate: '' });
    const base = TP.project(TP.exampleInput());
    const r = TP.project(inp);
    near(r.federal.wages, base.federal.wages, 'a 2027 vest adds nothing to 2026');
    eq(r.rsu[4].source, 'other-year', 'labelled other year');
  });

  test('estimated payments count only inside their year\u2019s payment window', () => {
    const inp = TP.exampleInput();
    inp.taxYear = 2027;
    const base = TP.project(TP.exampleInput());
    inp.estimatedPayments = [{ date: '2026-06-15', amount: '10000' }, { date: '2026-09-15', amount: '10000' }];
    const r = TP.project(inp);
    near(r.payments.estimatedTotal, 0, '2026 payments do not count for 2027');
    eq(r.payments.estimatedPayments.map((x) => x.otherYear), [true, true], 'both flagged other year');
    eq(r.warnings.some((w) => /2 estimated payment\(s\) dated outside 2027/.test(w)), true, 'ignored payments are reported');
    const r26 = TP.project({ ...TP.exampleInput(), estimatedPayments: inp.estimatedPayments });
    near(r26.payments.estimatedTotal, 20000, 'the same payments count for 2026');
    near(r26.balanceDue, base.balanceDue - 20000, 'and lower the 2026 balance');
    eq(r26.warnings.some((w) => /estimated payment/.test(w)), false, 'no warning in 2026');
  });

  test('estimated payments: the January Q4 payment belongs to the year before', () => {
    const pays = [
      { date: '2026-01-15', amount: '1' },    // Q4 2025
      { date: '2026-04-15', amount: '10' },   // Q1 2026
      { date: '2027-01-15', amount: '100' },  // Q4 2026
      { date: '2027-01-16', amount: '1000' }, // after the 2026 Q4 date: 2027
      { date: '2028-01-18', amount: '10000' }, // Q4 2027
      { date: '2028-01-19', amount: '100000' }, // 2028
      { date: '', amount: '1000000' },        // undated: counts in any year
    ];
    const r26 = TP.project({ ...TP.exampleInput(), estimatedPayments: pays });
    near(r26.payments.estimatedTotal, 10 + 100 + 1000000, '2026: Apr 2026 through Jan 15, 2027, plus undated');
    const r27 = TP.project({ ...TP.exampleInput(), taxYear: 2027, estimatedPayments: pays });
    near(r27.payments.estimatedTotal, 1000 + 10000 + 1000000, '2027: after Jan 15, 2027 through Jan 18, 2028, plus undated');
    eq(r27.payments.estimatedPayments[2].otherYear, true, 'Q4 2026 payment made 2027-01-15 is not a 2027 payment');
    eq(TP.estimatedPaymentWindow(2027), { after: '2027-01-15', through: '2028-01-18' }, '2027 window from the 2026 and 2027 due dates');
    eq(TP.estimatedPaymentWindow(2026), { after: '2026-01-15', through: '2027-01-15' }, '2026 window falls back to Jan 15 with no 2025 figures');
  });

  test('a paystub from another year does not hide this year\u2019s vests', () => {
    const inp = TP.emptyInput();
    inp.taxYear = 2027;
    inp.asOfDate = '2027-03-01';
    Object.assign(inp.employers[0], { payFrequency: 'biweekly', nextPayDate: '2027-01-08' });
    inp.employers[0].ytd = { payDate: '2026-12-24', gross: '300000', fedTaxable: '280000', fedWithheld: '60000', ssWages: '', ssTax: '', medicareWages: '', medicareTax: '' };
    inp.employers[0].paycheck = { gross: '10000', retirement: '', section125: '', fedWithheld: '2000' };
    inp.rsuVests = [{ employer: 0, date: '2027-02-20', shares: '100', price: '200', withheld: '', rate: '' }];
    const r = TP.project(inp);
    eq(r.rsu[0].source, 'projected', 'vest is projected, not "already on paystub"');
    near(r.federal.wages, 280000, '26 paychecks + $20,000 vest');
    near(r.payments.withholding, 56400, '26 \u00d7 $2,000 + 22% of the vest');
  });

  test('$1M supplemental warning counts only this year\u2019s vests', () => {
    const inp = TP.exampleInput();
    inp.taxYear = 2027;
    inp.rsuVests.push({ employer: 0, date: '2026-12-01', shares: '5000', price: '250', withheld: '', rate: '' });
    eq(TP.project(inp).warnings.some((w) => /exceed \$1M/.test(w)), false, '2026 vests ignored for 2027');
    inp.rsuVests.push({ employer: 0, date: '2027-12-01', shares: '5000', price: '250', withheld: '', rate: '' });
    eq(TP.project(inp).warnings.some((w) => /exceed \$1M/.test(w)), true, 'a 2027 vest over $1M still warns');
  });

  test('undated entries entered for another year are flagged', () => {
    const inp = TP.exampleInput(); // dataYear 2026
    eq(TP.project(inp).undatedCheck, null, 'no note in the year they were entered for');
    inp.taxYear = 2027;
    const r = TP.project(inp);
    eq(r.undatedCheck && r.undatedCheck.dataYear, 2026, 'last entered for 2026');
    eq(r.undatedCheck && r.undatedCheck.fields, ['prior-year tax and AGI', 'investment account totals', 'deductions'], 'lists the filled-in undated fields');
    const w = r.warnings.filter((x) => x.includes('no date and were last entered for 2026'));
    eq(w.length, 1, 'one warning');
    eq(/check they\u2019re for 2027 \(prior-year tax and AGI: for 2026\)/.test(w[0] || ''), true, 'says which years to check');
    near(r.federal.interest, 3000, 'they still count');
    eq(TP.project({ ...inp, dataYear: 2027 }).undatedCheck, null, 'confirmed for 2027: no note');
    inp.investments.carryoverLongTerm = '500';
    inp.espp.ordinaryIncome = '100';
    eq(TP.project(inp).undatedCheck.fields.length, 5, 'carryovers and ESPP listed when filled in');
    const empty = TP.emptyInput();
    empty.dataYear = 2026;
    empty.taxYear = 2027;
    eq(TP.project(empty).undatedCheck, null, 'nothing filled in: no note');
  });

  test('saves without dataYear: undated entries are taken as entered for the saved year', () => {
    const legacy = TP.exampleInput();
    delete legacy.dataYear;
    eq(TP.migrateInput(legacy).dataYear, 2026, 'backfilled from taxYear');
    eq(TP.project(legacy).undatedCheck, null, 'no note for the year it was saved with');
    const moved = { ...TP.migrateInput(legacy), taxYear: 2027 };
    eq(TP.project(moved).undatedCheck && TP.project(moved).undatedCheck.dataYear, 2026, 'switching year afterwards flags them');
    eq('dataYear' in TP.migrateInput({ employers: [] }), false, 'no taxYear, nothing to backfill');
  });

  test('default tax year', () => {
    const years = TP.availableYears();
    eq(years.includes(2026) && years.includes(2027), true, 'both years loaded');
    const now = new Date().getFullYear();
    eq(TP.defaultTaxYear(), years.includes(now) ? now : years[years.length - 1], 'current year if available, else latest');
  });

  // ---------- Fixes from the codebase review ----------
  test('safe harbor: blank prior-year AGI assumes the 110% rule', () => {
    const inp = TP.exampleInput();
    inp.priorYear = { totalTax: '62000', agi: '' };
    const r = TP.project(inp);
    eq(r.safeHarbor.priorPct, 1.1, '110% when AGI blank');
    near(r.safeHarbor.requiredPrior, 68200, '110% of 62,000');
    eq(r.warnings.some((w) => w.startsWith('Prior-year AGI is blank')), true, 'warning');
    inp.priorYear.agi = '120000';
    const low = TP.project(inp);
    eq(low.safeHarbor.priorPct, 1.0, '100% when AGI entered at or under $150k');
    eq(low.warnings.some((w) => w.startsWith('Prior-year AGI is blank')), false, 'no warning once entered');
  });

  const millionInput = () => {
    const inp = TP.emptyInput();
    inp.taxYear = 2026;
    inp.asOfDate = '2026-06-01';
    Object.assign(inp.employers[0], { name: 'Big Co', payFrequency: 'biweekly', nextPayDate: '' });
    inp.employers[0].ytd = { payDate: '2026-05-31', gross: '100000', fedTaxable: '100000', fedWithheld: '20000', ssWages: '', ssTax: '', medicareWages: '', medicareTax: '' };
    return inp;
  };

  test('supplemental over $1M: 37% applied on the part above $1M', () => {
    const inp = millionInput();
    inp.rsuVests = [{ employer: 0, date: '2026-08-20', shares: '10000', price: '150', withheld: '', rate: '' }];
    near(TP.project(inp).employers[0].future.vestWithheld, 0.22 * 1e6 + 0.37 * 5e5, 'single $1.5M vest');
    inp.rsuVests = [
      { employer: 0, date: '2026-09-20', shares: '4000', price: '150', withheld: '', rate: '' },
      { employer: 0, date: '2026-03-20', shares: '4000', price: '150', withheld: '', rate: '' }, // before paystub: in YTD, still counts toward $1M
    ];
    const r = TP.project(inp);
    near(r.employers[0].future.vestWithheld, 0.22 * 4e5 + 0.37 * 2e5, 'second $600k vest crosses $1M');
    near(r.rsu[1].withheld, 132000, 'first vest all at 22%');
    inp.rsuVests[0].rate = '22';
    near(TP.project(inp).employers[0].future.vestWithheld, 0.22 * 6e5, 'a rate entered is kept');
    inp.rsuVests = [{ employer: 0, date: '2026-10-01', shares: '1000', price: '500', withheld: '', rate: '' }];
    inp.employers[0].bonuses = [{ date: '2026-07-01', amount: '800000', rate: '' }];
    const b = TP.project(inp).employers[0].future;
    near(b.bonusWithheld, 0.22 * 8e5, 'bonus under $1M at 22%');
    near(b.vestWithheld, 0.22 * 2e5 + 0.37 * 3e5, 'later vest crosses $1M after the bonus');
  });

  test('bonus dated on or before the latest paystub is not added twice', () => {
    const base = TP.project(TP.exampleInput());
    const inp = TP.exampleInput(); // paystub 2026-11-27
    inp.employers[0].bonuses = [{ date: '2026-11-15', amount: '50000', rate: '' }];
    const r = TP.project(inp);
    near(r.federal.wages, base.federal.wages, 'already in YTD');
    eq(r.warnings.some((w) => w.includes('already in its year-to-date totals')), true, 'warning');
    inp.employers[0].bonuses = [{ date: '2026-12-15', amount: '50000', rate: '' }];
    near(TP.project(inp).federal.wages, base.federal.wages + 50000, 'later bonus added');
    inp.employers[0].bonuses = [{ date: '', amount: '50000', rate: '' }];
    near(TP.project(inp).federal.wages, base.federal.wages + 50000, 'undated bonus treated as upcoming');
  });

  test('penalty fix uses the $1,000 rule when it is cheaper', () => {
    const inp = TP.emptyInput();
    inp.taxYear = 2026;
    inp.asOfDate = '2026-12-01';
    Object.assign(inp.employers[0], { name: 'Small Co', payFrequency: 'biweekly', nextPayDate: '2026-12-11' });
    inp.employers[0].ytd = { payDate: '2026-11-27', gross: '60000', fedTaxable: '60000', fedWithheld: '3500', ssWages: '', ssTax: '', medicareWages: '', medicareTax: '' };
    inp.employers[0].paycheck = { gross: '2500', retirement: '', section125: '', fedWithheld: '150' };
    const r = TP.project(inp);
    const owed = r.safeHarbor.owedAfterWithholding;
    eq(r.safeHarbor.safe, false, 'not safe yet');
    eq(r.fix.penalty.route, 'minimum', 'takes the $1,000 route');
    near(r.fix.penalty.shortfall, owed - 999, 'brings what is owed to $999');
    eq(r.fix.penalty.shortfall < r.safeHarbor.required - r.payments.total, true, 'cheaper than 90% of this year');
    const ex = TP.project(TP.exampleInput());
    eq(ex.fix.penalty.route, 'safeHarbor', 'example still uses the safe-harbor amount');
    near(ex.fix.penalty.perCheck.amount, 513, 'example fix unchanged');
  });

  test('capital loss carryforward split into short- and long-term', () => {
    const split = (st, lt) => { const r = fed({ wages: 100000, medicareWages: 100000, netShortTerm: st, netLongTerm: lt }); return [r.lossCarryforwardShortTerm, r.lossCarryforwardLongTerm, r.lossCarryforward]; };
    eq(split(-2000, -6000).join(), '0,5000,5000', 'both losses: deduction uses short-term first');
    eq(split(-5000, -4000).join(), '2000,4000,6000', 'both losses, short-term left over');
    eq(split(-10000, 2000).join(), '5000,0,5000', 'short-term loss, long-term gain');
    eq(split(3000, -10000).join(), '0,4000,4000', 'long-term loss, short-term gain');
    eq(split(-1000, -1000).join(), '0,0,0', 'fully deducted');
  });

  test('sale with no acquired date: long-term assumed, with a warning', () => {
    const inp = TP.exampleInput();
    inp.investments.sales = [{ description: 'X', proceeds: '30000', basis: '10000', acquired: '', sold: '2026-03-10', term: 'auto' }];
    const r = TP.project(inp);
    near(r.sales.longTerm, 20000, 'treated as long-term');
    eq(r.warnings.some((w) => w.includes('missing a date acquired or sold')), true, 'warning');
    inp.investments.sales[0].term = 'short';
    eq(TP.project(inp).warnings.some((w) => w.includes('missing a date acquired')), false, 'no warning with a term chosen');
  });

  test('projection: no paychecks left -> no per-check fix, estimated payment suggested', () => {
    const inp = TP.exampleInput();
    inp.employers[0].nextPayDate = '';
    inp.employers[0].paycheck.gross = '';
    const r = TP.project(inp);
    eq(r.fix.breakEven.perCheck, null, 'no per-check amount');
    eq(r.fix.estimatedPayment.nextDueDate, '2027-01-15', 'estimated payment date');
  });

  out.forEach(log);
  log(`${passed} passed, ${failed} failed`);
  root.__testResult = { passed, failed, out };
})(globalThis);
