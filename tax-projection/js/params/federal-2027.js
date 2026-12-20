// Federal tax figures for tax year 2027 (returns filed in 2028).
// Rule for this file: where sources disagree, the IRS's own figure wins.
// Figures the IRS release doesn't list come from the sources named beside them.
(function (root) {
  const TP = (root.TaxProj = root.TaxProj || {});
  TP.params = TP.params || { federal: {}, states: {} };

  TP.params.federal[2027] = {
    year: 2027,
    supportedStatuses: ['single'],
    sources: [
      { label: 'IRS IR-2026-133 / Rev. Proc. 2026-35 (single & MFJ brackets, standard deductions)', url: 'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2027-taxpayers-continue-to-benefit-from-the-working-families-tax-cuts' },
      { label: 'Tax Foundation 2027 tables, citing Rev. Proc. 2026-35 (HoH brackets, capital gains, 65+ deduction)', url: 'https://taxfoundation.org/data/all/federal/2027-tax-brackets/' },
      { label: 'SSA 2027 wage base ($192,300)', url: 'https://www.ssa.gov/oact/cola/cbb.html' },
      { label: 'SALT cap: IRC 164(b)(7), +1% a year through 2029', url: 'https://farmlaw.ces.ncsu.edu/news/how-the-new-salt-cap-affects-income-taxes/' },
      { label: 'IRS: OBBB provisions for individuals (senior, tips, overtime; fixed amounts)', url: 'https://www.irs.gov/newsroom/working-families-tax-cuts-individuals-and-workers' },
    ],

    // [taxable income where the rate starts, rate]
    brackets: {
      single: [[0, 0.10], [12800, 0.12], [52025, 0.22], [109125, 0.24], [208325, 0.32], [264550, 0.35], [661375, 0.37]], // IRS
      mfj: [[0, 0.10], [25600, 0.12], [104050, 0.22], [218250, 0.24], [416650, 0.32], [529100, 0.35], [793650, 0.37]], // IRS
      hoh: [[0, 0.10], [18250, 0.12], [69650, 0.22], [109100, 0.24], [208300, 0.32], [264550, 0.35], [661350, 0.37]], // Tax Foundation (not in IRS release)
    },

    // IRS; HoH $24,925 per IRS (Thomson Reuters' $24,900 estimate conflicts and is not used)
    standardDeduction: { single: 16600, mfj: 33200, mfs: 16600, hoh: 24925 },
    additionalStdDeduction65: { single: 2100, hoh: 2100, mfj: 1700, mfs: 1700 }, // Tax Foundation / Thomson Reuters

    ltcg: { // Tax Foundation, citing Rev. Proc. 2026-35
      single: { zeroMax: 51050, fifteenMax: 563200 },
      mfj: { zeroMax: 102100, fifteenMax: 633600 },
      hoh: { zeroMax: 68350, fifteenMax: 598400 },
    },

    // ----- Fixed by statute (not inflation-indexed): same as 2026 -----
    capitalLossLimit: { single: 3000, mfj: 3000, hoh: 3000, mfs: 1500 },
    socialSecurity: { rate: 0.062, wageBase: 192300 },
    medicare: {
      rate: 0.0145,
      additionalRate: 0.009,
      employerWithholdingThreshold: 200000,
      additionalThreshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 },
    },
    niit: { rate: 0.038, threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 } },
    supplementalWithholding: { rate: 0.22, over1MRate: 0.37, threshold: 1000000 },

    salt: { // statutory schedule: 1% a year above 2026
      cap: { default: 40804, mfs: 20402 },
      phaseDownStart: { default: 510050, mfs: 255025 },
      phaseDownRate: 0.30,
      floor: { default: 10000, mfs: 5000 },
    },

    charitable: {
      itemizedAgiFloorPct: 0.005,
      nonItemizerMax: { single: 1000, hoh: 1000, mfs: 1000, mfj: 2000 },
    },
    itemizedLimitation: { fraction: 2 / 37 },

    seniorDeduction: { amount: 6000, phaseOutStart: { single: 75000, hoh: 75000, mfj: 150000 }, rate: 0.06 },
    overtimeDeduction: { max: { single: 12500, hoh: 12500, mfj: 25000 }, phaseOutStart: { single: 150000, hoh: 150000, mfj: 300000 }, rate: 0.10 },
    tipsDeduction: { max: { single: 25000, hoh: 25000, mfj: 25000 }, phaseOutStart: { single: 150000, hoh: 150000, mfj: 300000 }, rate: 0.10 },

    safeHarbor: {
      currentYearPct: 0.90,
      priorYearPct: 1.00,
      highIncomePriorYearPct: 1.10,
      highIncomeAgi: { default: 150000, mfs: 75000 },
      minimumBalanceDue: 1000,
    },

    // Computed from the calendar: Jan 15, 2028 is a Saturday and Jan 17 is
    // MLK Day, so Q4 moves to Jan 18. Check against the 2027 Form 1040-ES.
    estimatedTaxDueDates: ['2027-04-15', '2027-06-15', '2027-09-15', '2028-01-18'],
  };
})(globalThis);
