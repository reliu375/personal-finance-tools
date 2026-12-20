// Washington State capital gains tax figures for tax year 2026.
// Washington has no tax on wages; this is the only state income-type tax in v1.
(function (root) {
  const TP = (root.TaxProj = root.TaxProj || {});
  TP.params = TP.params || { federal: {}, states: {} };
  TP.params.states.WA = TP.params.states.WA || {};

  TP.params.states.WA[2026] = {
    year: 2026,
    sources: [
      { label: 'WA DOR: Capital gains tax', url: 'https://dor.wa.gov/taxes-rates/other-taxes/capital-gains-tax' },
      { label: 'WA DOR: yearly amounts table', url: 'https://dor.wa.gov/node/151401' },
      { label: 'WA DOR: tiered rates special notice (ESSB 5813)', url: 'https://dor.wa.gov/forms-publications/publications-subject/special-notices/new-tiered-rates-washingtons-capital-gains-tax' },
    ],
    standardDeduction: 290000, // per individual, married couple, or domestic partnership
    // [taxable WA capital gains where the rate starts, rate]
    rates: [[0, 0.07], [1000000, 0.099]],
    charitable: { threshold: 290000, max: 116000 },
    dueDate: '2027-04-15',
  };
})(globalThis);
