// FIRE calculator engine tests. Runs in macOS JavaScriptCore (tests/run.sh) or Node (tests/run-node.js, used in CI).
(function (root) {
  const FC = root.FireCalc;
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

  // A bare plan with no events and no growth, so cash flows are easy to check by hand.
  const bare = (over) => Object.assign(FC.defaults(), {
    mOn: false, kOn: false, hOn: false, crash: false,
    age: 30, port: 0, inc: 50000, grow: 0, spend: 30000, rent: 0,
    tage: 70, newinc: 0, ret: 0, wr: 4, infl: 0,
  }, over || {});

  test('mortgage payment matches the standard amortization formula', () => {
    near(FC.mortgagePayment(560000, 6.5, 30) / 12, 3539.58, '$560k at 6.5%');
    near(FC.mortgagePayment(360000, 0, 30), 12000, 'zero rate: principal / years');
    eq(FC.mortgagePayment(0, 6.5, 30), 0, 'no loan');
  });

  test('balance grows by pay minus spending with no return', () => {
    const rows = FC.simulate(bare(), 70).rows;
    eq(rows[0].age, 30, 'starts at current age');
    eq(rows[rows.length - 1].age, FC.END_AGE, 'ends at 90');
    near(rows[1].p, 20000, 'one year of savings');
    near(rows[10].p, 200000, 'ten years of savings');
  });

  test('real return compounds on the start-of-year balance before cash flows', () => {
    const rows = FC.simulate(bare({ port: 100000, ret: 5, inc: 0, spend: 0 }), 70).rows;
    near(rows[1].p, 105000, 'one year');
    near(rows[2].p, 110250, 'two years');
  });

  test('pay growth applies only before the transition', () => {
    const rows = FC.simulate(bare({ grow: 10, tage: 32, newinc: 20000 }), 32).rows;
    near(rows[0].income, 50000, 'year 1');
    near(rows[1].income, 55000, 'year 2');
    near(rows[2].income, 20000, 'after transition: flat lower pay');
    near(rows[5].income, 20000, 'still flat');
  });

  test('money running out is reported the year it goes negative', () => {
    const res = FC.simulate(bare({ port: 25000, inc: 0, spend: 10000 }), 30);
    eq(res.dry, 33, 'runs out at 33 (25k -> 15k -> 5k -> -5k)');
    near(res.rows[3].p, 0, 'balance floored at zero');
  });

  test('transition before current age means leaving now', () => {
    const res = FC.simulate(bare({ newinc: 1000 }), 20);
    eq(res.transitionAge, 30, 'clamped to current age');
    near(res.rows[0].income, 1000, 'lower pay from the first year');
  });

  test('crash takes 35% in the transition year only', () => {
    const res = FC.simulate(bare({ port: 100000, inc: 0, spend: 0, crash: true }), 31);
    near(res.rows[1].p, 100000, 'before the transition');
    near(res.rows[2].p, 65000, 'after the crash year');
    near(res.rows[3].p, 65000, 'no further drops');
  });

  test('marriage adds partner pay and spending from the marriage age', () => {
    const rows = FC.simulate(bare({ mOn: true, mage: 32, minc: 40000, mspend: 15000 }), 70).rows;
    near(rows[1].income, 50000, 'single at 31');
    near(rows[2].income, 90000, 'married at 32');
    near(rows[2].spend, 45000, 'spending at 32');
    near(rows[2].partner, 15000, 'partner category');
  });

  test('children overlap and stop after the support years', () => {
    const S = bare({ kOn: true, kn: 2, kage: 32, kgap: 3, kyears: 18, kcost: 10000 });
    eq(FC.childrenAt(S, 31), 0, 'before the first');
    eq(FC.childrenAt(S, 32), 1, 'first born');
    eq(FC.childrenAt(S, 35), 2, 'second born');
    eq(FC.childrenAt(S, 50), 1, 'first done at 50');
    eq(FC.childrenAt(S, 53), 0, 'both done at 53');
    const rows = FC.simulate(S, 70).rows;
    near(rows[5].kidCost, 20000, 'two children at 35');
    eq(FC.childrenAt(Object.assign({}, S, { kOn: false }), 35), 0, 'switch off');
  });

  test('home purchase: down payment plus closing, mortgage, ownership costs, payoff', () => {
    const S = bare({ hOn: true, hage: 31, hprice: 500000, hdown: 20, hrate: 6, hown: 1, rent: 20000,
      port: 200000, inc: 0, spend: 0 });
    const res = FC.simulate(S, 70), rows = res.rows;
    const pay = FC.mortgagePayment(400000, 6, 30);
    near(rows[0].housing, 20000, 'renting before purchase');
    near(rows[1].lump, 110000, '20% down + 2% closing');
    near(rows[1].housing, 5000 + pay, 'ownership cost + mortgage, no inflation');
    near(rows[2].p, 200000 - 20000 - 110000 - (5000 + pay), 'balance after purchase year');
    near(rows[31].housing, 5000, 'mortgage paid off after 30 years');
  });

  test('inflation shrinks the fixed mortgage payment in real terms', () => {
    const S = bare({ hOn: true, hage: 30, hprice: 500000, hdown: 20, hrate: 6, hown: 0, infl: 3, port: 1e6 });
    const rows = FC.simulate(S, 70).rows;
    const pay = FC.mortgagePayment(400000, 6, 30);
    near(rows[0].housing, pay, 'first year at face value');
    near(rows[10].housing, pay / Math.pow(1.03, 10), 'ten years in');
  });

  test('FI number is that year\'s spending divided by the withdrawal rate', () => {
    const rows = FC.simulate(bare({ spend: 40000, wr: 4 }), 70).rows;
    near(rows[0].fi, 1000000, '40k / 4%');
  });

  test('earliest transition is the first age that lasts to 90', () => {
    const S = FC.defaults();
    const e = FC.earliestTransition(S, 70);
    eq(e !== null, true, 'defaults have an answer');
    eq(FC.simulate(S, e).dry, null, 'earliest holds');
    if (e > S.age) eq(FC.simulate(S, e - 1).dry !== null, true, 'a year earlier fails');
  });

  test('earliest transition never goes past the latest allowed age', () => {
    const S = bare({ inc: 30000, spend: 40000 });
    eq(FC.earliestTransition(S, 70), null, 'spending always beats pay');
  });

  test('work is optional right away with a large balance', () => {
    const S = bare({ port: 5000000, ret: 4, spend: 40000 });
    const rows = FC.simulate(S, 70).rows;
    eq(FC.optionalAge(S, rows), 30, 'already optional');
  });

  test('optional age needs the FI number and money lasting to 90 with no pay', () => {
    const S = bare({ port: 0, inc: 100000, spend: 40000, ret: 0, wr: 4 });
    const rows = FC.simulate(S, 70).rows;
    const age = FC.optionalAge(S, rows);
    // FI number is $1M; with no return, $40k a year from the optional age to 90 also has to fit.
    const row = rows.find((x) => x.age === age);
    eq(row.p >= 1000000, true, 'balance at or above the FI number');
    eq(row.p >= 40000 * (FC.END_AGE - age), true, 'covers every year to 90');
  });

  test('analyze reports the transition balance and the low point after it', () => {
    const S = bare({ port: 100000, tage: 35, newinc: 0, inc: 50000, spend: 30000 });
    const r = FC.analyze(S, 70);
    near(r.atTransition, 200000, '100k + 5 years of 20k');
    eq(r.transitionAge, 35, 'transition age');
    eq(r.dry, 42, 'runs out at 42 (200k at 35, 30k a year: 20k left at 41)');
    near(r.low.p, 0, 'lowest point is zero');
  });

  test('sanitize clamps, drops junk, and keeps the transition at or after current age', () => {
    const s = FC.sanitize({ age: 45, tage: 30, port: -5, inc: 'lots', wr: 99, mOn: false, extra: 1 });
    eq(s.age, 45, 'age kept');
    eq(s.tage, 45, 'transition moved up to current age');
    eq(s.port, 0, 'negative clamped to min');
    eq(s.inc, FC.defaults().inc, 'non-number falls back to default');
    eq(s.wr, 5, 'clamped to max');
    eq(s.mOn, false, 'switch kept');
    eq('extra' in s, false, 'unknown key dropped');
    eq(FC.sanitize(null).age, FC.defaults().age, 'null gives defaults');
    near(FC.sanitize({ inc: 123456 }).inc, 123456, 'exact typed amounts are not snapped to the step');
  });

  test('every default is inside its bounds', () => {
    FC.FIELDS.forEach((f) => eq(f.def >= f.min && f.def <= f.max, true, f.id + ' default in range'));
  });

  out.forEach(log);
  log(`${passed} passed, ${failed} failed`);
  root.__testResult = { passed: passed, failed: failed };
})(typeof globalThis !== 'undefined' ? globalThis : this);
