// Federal tax figures for tax year 2026 (returns filed in 2027).
// Each figure is keyed by filing status where it varies. Only "single" is
// exposed in the UI today; mfj/hoh values are included where verified so that
// adding those statuses later is a data change, not a code change.
(function (root) {
  const TP = (root.TaxProj = root.TaxProj || {});
  TP.params = TP.params || { federal: {}, states: {} };

  TP.params.federal[2026] = {
    year: 2026,
    supportedStatuses: ['single'],
    sources: [
      { label: 'IRS IR-2025-103 / Rev. Proc. 2025-32 (brackets, standard deduction)', url: 'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill' },
      { label: 'Tax Foundation 2026 tables (capital gains, 65+ deduction)', url: 'https://taxfoundation.org/data/all/federal/2026-tax-brackets/' },
      { label: 'IRS: OBBB provisions for individuals (senior, tips, overtime)', url: 'https://www.irs.gov/newsroom/working-families-tax-cuts-individuals-and-workers' },
      { label: 'SSA 2026 wage base', url: 'https://www.ssa.gov/oact/cola/cbb.html' },
      { label: 'SALT cap 2026 (IRC 164(b)(7))', url: 'https://kiplinger.com/taxes/salt-deduction-gets-an-update-for-2026-taxes' },
    ],

    // [taxable income where the rate starts, rate]
    brackets: {
      single: [[0, 0.10], [12400, 0.12], [50400, 0.22], [105700, 0.24], [201775, 0.32], [256225, 0.35], [640600, 0.37]],
      mfj: [[0, 0.10], [24800, 0.12], [100800, 0.22], [211400, 0.24], [403550, 0.32], [512450, 0.35], [768700, 0.37]],
      hoh: [[0, 0.10], [17700, 0.12], [67450, 0.22], [105700, 0.24], [201750, 0.32], [256200, 0.35], [640600, 0.37]],
    },

    standardDeduction: { single: 16100, mfj: 32200, mfs: 16100, hoh: 24150 },
    // Additional standard deduction per person age 65+
    additionalStdDeduction65: { single: 2050, hoh: 2050, mfj: 1650, mfs: 1650 },

    // Qualified dividends / long-term gains: 0% up to zeroMax, 15% up to fifteenMax, 20% above (taxable income)
    ltcg: {
      single: { zeroMax: 49450, fifteenMax: 545500 },
      mfj: { zeroMax: 98900, fifteenMax: 613700 },
      hoh: { zeroMax: 66200, fifteenMax: 579600 },
    },

    capitalLossLimit: { single: 3000, mfj: 3000, hoh: 3000, mfs: 1500 },

    socialSecurity: { rate: 0.062, wageBase: 184500 },
    medicare: {
      rate: 0.0145,
      additionalRate: 0.009,
      employerWithholdingThreshold: 200000, // employers withhold 0.9% above this, per employer, regardless of status
      additionalThreshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 }, // not inflation-indexed
    },
    niit: { rate: 0.038, threshold: { single: 200000, mfj: 250000, mfs: 125000, hoh: 200000 } }, // not indexed

    supplementalWithholding: { rate: 0.22, over1MRate: 0.37, threshold: 1000000 },

    salt: {
      cap: { default: 40400, mfs: 20200 },
      phaseDownStart: { default: 505000, mfs: 252500 },
      phaseDownRate: 0.30,
      floor: { default: 10000, mfs: 5000 },
    },

    charitable: {
      itemizedAgiFloorPct: 0.005, // itemizers deduct only gifts above 0.5% of AGI (new for 2026)
      nonItemizerMax: { single: 1000, hoh: 1000, mfs: 1000, mfj: 2000 }, // cash gifts, standard-deduction filers
    },

    // Itemized deductions for 37%-bracket filers are reduced by 2/37 (caps their value at 35%)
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

    estimatedTaxDueDates: ['2026-04-15', '2026-06-15', '2026-09-15', '2027-01-15'],
  };
})(globalThis);
