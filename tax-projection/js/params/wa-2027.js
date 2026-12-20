// Washington State capital gains tax figures for tax year 2027.
// PROVISIONAL: as of Dec 2026 the WA DOR has not published 2027's
// inflation-adjusted amounts. Until it does, the 2026 amounts are reused,
// which slightly overstates the tax. The 7% / 9.9% rates are set by statute.
(function (root) {
  const TP = (root.TaxProj = root.TaxProj || {});
  TP.params = TP.params || { federal: {}, states: {} };
  TP.params.states.WA = TP.params.states.WA || {};

  TP.params.states.WA[2027] = {
    year: 2027,
    provisional: 'Washington hasn\u2019t published its 2027 capital gains deduction yet, so 2026\u2019s $290,000 is used. The real 2027 amount will likely be a little higher, so this may overstate the tax slightly.',
    sources: [
      { label: 'WA DOR: Capital gains tax', url: 'https://dor.wa.gov/taxes-rates/other-taxes/capital-gains-tax' },
      { label: 'WA DOR: yearly amounts table (2027 not yet listed)', url: 'https://dor.wa.gov/node/151401' },
    ],
    standardDeduction: 290000, // provisional: 2026 amount
    rates: [[0, 0.07], [1000000, 0.099]],
    charitable: { threshold: 290000, max: 116000 }, // provisional: 2026 amounts
    // Due with the federal return: Apr 15, 2028 is a Saturday and Apr 17 is
    // Emancipation Day, so the federal (and WA) due date is Apr 18.
    dueDate: '2028-04-18',
  };
})(globalThis);
