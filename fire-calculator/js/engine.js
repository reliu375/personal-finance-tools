// FIRE calculator engine: a year-by-year projection in today's dollars. No DOM access here.
//
// Each year, starting balance -> (minus a home down payment) -> (35% drop if the crash switch
// is on and this is the year you leave full pay) -> grows at the real return -> plus that
// year's take-home pay -> minus that year's spending. If the balance goes below zero the
// money has run out; the balance is floored at zero and the projection continues.
(function (root) {
  const FC = (root.FireCalc = root.FireCalc || {});

  const END_AGE = 90;            // the plan has to last to this age
  const CLOSING_COST = 0.02;     // share of the home price, paid with the down payment
  const MORTGAGE_YEARS = 30;
  const CRASH_KEEP = 0.65;       // a 35% fall
  FC.END_AGE = END_AGE;
  FC.CLOSING_COST = CLOSING_COST;
  FC.MORTGAGE_YEARS = MORTGAGE_YEARS;

  // Yearly payment on a fixed-rate loan (12 monthly payments).
  FC.mortgagePayment = function (loan, annualRatePct, years) {
    if (!(loan > 0)) return 0;
    const n = years * 12, i = annualRatePct / 100 / 12;
    const monthly = i === 0 ? loan / n : (loan * i) / (1 - Math.pow(1 + i, -n));
    return monthly * 12;
  };

  // How many children you're supporting at a given age.
  FC.childrenAt = function (S, age) {
    if (!S.kOn) return 0;
    let n = 0;
    for (let k = 0; k < S.kn; k++) {
      const born = S.kage + k * S.kgap;
      if (age >= born && age < born + S.kyears) n++;
    }
    return n;
  };

  // Project the plan with you leaving full pay at age T (or now, if T is before your age).
  // rows[j] describes the year you turn rows[j].age: p is the balance at the start of that year.
  FC.simulate = function (S, T) {
    const A = S.age, Te = Math.max(T, A);
    const r = S.ret / 100, g = S.grow / 100, wr = S.wr / 100, infl = S.infl / 100;
    const mortgage = S.hOn ? FC.mortgagePayment(S.hprice * (1 - S.hdown / 100), S.hrate, MORTGAGE_YEARS) : 0;
    const downPayment = S.hprice * (S.hdown / 100 + CLOSING_COST);
    let p = S.port, dry = null;
    const rows = [];
    for (let a = A; a <= END_AGE; a++) {
      const married = S.mOn && a >= S.mage;
      const kids = FC.childrenAt(S, a);
      let housing = S.rent;
      if (S.hOn && a >= S.hage) {
        const yrs = a - S.hage;
        // A fixed nominal payment shrinks in today's dollars as prices rise.
        housing = (S.hprice * S.hown) / 100 + (yrs < MORTGAGE_YEARS ? mortgage / Math.pow(1 + infl, yrs) : 0);
      }
      const partner = married ? S.mspend : 0;
      const kidCost = kids * S.kcost;
      const spend = S.spend + partner + kidCost + housing;
      const pay = a < Te ? S.inc * Math.pow(1 + g, a - A) : S.newinc;
      const income = pay + (married ? S.minc : 0);
      const lump = S.hOn && a === S.hage ? downPayment : 0;
      rows.push({ age: a, p: p, spend: spend, base: S.spend, partner: partner, kidCost: kidCost,
        housing: housing, kids: kids, income: income, fi: spend / wr, lump: lump });
      if (a === END_AGE) break;
      p -= lump;
      if (a === Te && S.crash) p *= CRASH_KEEP;
      p = p * (1 + r) + income - spend;
      if (p < 0) { if (dry === null) dry = a + 1; p = 0; }
    }
    return { rows: rows, dry: dry, transitionAge: Te };
  };

  // Earliest age you could leave full pay and still have money left at 90, searching up to
  // the latest age the transition input allows. null if none holds.
  FC.earliestTransition = function (S, latest) {
    const last = latest == null ? 70 : latest;
    for (let T = S.age; T <= last; T++) {
      if (FC.simulate(S, T).dry === null) return T;
    }
    return null;
  };

  // First age at which work is fully optional: the balance covers that year's spending at the
  // withdrawal rate, AND would last to 90 with no paychecks from then on (home purchase still
  // paid for). null if never.
  FC.optionalAge = function (S, rows) {
    const r = S.ret / 100;
    for (let j = 0; j < rows.length; j++) {
      if (rows[j].p < rows[j].fi) continue;
      let q = rows[j].p, ok = true;
      for (let k = j; k < rows.length - 1; k++) {
        q = (q - rows[k].lump) * (1 + r) - rows[k].spend;
        if (q < 0) { ok = false; break; }
      }
      if (ok) return rows[j].age;
    }
    return null;
  };

  // Everything the page shows for a plan.
  FC.analyze = function (S, latestTransition) {
    const sim = FC.simulate(S, S.tage);
    const rows = sim.rows, Te = sim.transitionAge;
    const atTransition = rows.find((x) => x.age === Te).p;
    let low = null;
    rows.forEach((x) => { if (x.age >= Te && (low === null || x.p < low.p)) low = x; });
    return {
      rows: rows,
      transitionAge: Te,
      dry: sim.dry,
      atTransition: atTransition,
      low: { age: low.age, p: low.p },
      end: rows[rows.length - 1].p,
      earliest: FC.earliestTransition(S, latestTransition),
      optional: FC.optionalAge(S, rows),
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
