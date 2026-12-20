// Washington State: 7% tax on long-term capital gains above the annual
// standard deduction, plus 2.9% on taxable gains over $1M. Not withheld;
// paid with the WA return on the federal due date.
//
// Approximations (v1): starts from current-year long-term gains minus
// long-term losses; ignores federal loss carryovers, exempt assets (real
// estate, retirement accounts) and the family-business deduction.
(function (root) {
  const TP = (root.TaxProj = root.TaxProj || {});
  TP.states = TP.states || {};
  const { num, clamp0, bracketTax } = TP.util;

  TP.states.WA = {
    name: 'Washington',
    compute(ctx, p) {
      const longTermGains = num(ctx.waLongTermGains);
      const charityDeduction = Math.min(p.charitable.max, clamp0(num(ctx.charity) - p.charitable.threshold));
      const taxable = clamp0(longTermGains - p.standardDeduction - charityDeduction);
      const tax = bracketTax(taxable, p.rates);
      return {
        name: 'Washington capital gains tax',
        tax,
        withheld: 0,
        dueDate: p.dueDate,
        provisional: p.provisional || null,
        lines: [
          { label: 'Net long-term capital gains', value: longTermGains },
          { label: 'Standard deduction', value: -Math.min(longTermGains, p.standardDeduction) },
          ...(charityDeduction ? [{ label: 'Charitable deduction', value: -charityDeduction }] : []),
          { label: 'Taxable WA capital gains', value: taxable },
          { label: 'Tax (7%, 9.9% over $1M)', value: tax },
        ],
        notes: [
          'Nothing is withheld for this tax. Set the money aside: it is due with the WA return on ' + p.dueDate + '.',
          'Starting with tax year 2026 you may prepay up to six months before the due date.',
          'Approximation: uses this year’s long-term gains minus long-term losses; exempt assets (e.g. real estate) and loss carryovers are not modeled.',
        ],
      };
    },
  };
})(globalThis);
