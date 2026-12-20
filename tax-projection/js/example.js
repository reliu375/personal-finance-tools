// A made-up example household, used by the "Load example" button and the tests.
(function (root) {
  const TP = (root.TaxProj = root.TaxProj || {});
  TP.exampleInput = () => ({
    version: 1,
    taxYear: 2026,
    dataYear: 2026,
    filingStatus: 'single',
    state: 'WA',
    asOfDate: '2026-12-07',
    age65: false,
    priorYear: { totalTax: '62000', agi: '270000' },
    employers: [{
      name: 'Example Co',
      payFrequency: 'biweekly',
      nextPayDate: '2026-12-11',
      remainingOverride: '',
      ytd: {
        payDate: '2026-11-27',
        gross: '303077', fedTaxable: '275377', fedWithheld: '58000',
        ssWages: '184500', ssTax: '11439', medicareWages: '297077', medicareTax: '5181.31',
      },
      paycheck: { gross: '8461.54', retirement: '904.17', section125: '250', fedWithheld: '1500' },
      bonuses: [],
    }],
    rsuVests: [
      { employer: 0, date: '2026-02-20', shares: '120', price: '200', withheld: '', rate: '22' },
      { employer: 0, date: '2026-05-20', shares: '120', price: '210', withheld: '', rate: '22' },
      { employer: 0, date: '2026-08-20', shares: '120', price: '205', withheld: '', rate: '22' },
      { employer: 0, date: '2026-11-20', shares: '120', price: '218.3333', withheld: '', rate: '22' },
    ],
    espp: { ordinaryIncome: '', onPaystub: true },
    investments: {
      accounts: [
        { name: 'Brokerage', interest: '400', ordinaryDividends: '6000', qualifiedDividends: '5000', shortTermGains: '', longTermGains: '' },
        { name: 'High-yield savings', interest: '2600', ordinaryDividends: '', qualifiedDividends: '', shortTermGains: '', longTermGains: '' },
      ],
      carryoverShortTerm: '', carryoverLongTerm: '',
      sales: [{ description: 'RSU shares (2024 vest)', proceeds: '30000', basis: '18000', acquired: '2024-08-20', sold: '2026-03-10', term: 'auto' }],
    },
    estimatedPayments: [],
    deductions: { saltPaid: '', mortgageInterest: '', charity: '2000', overtime: '', tips: '' },
  });
})(globalThis);
