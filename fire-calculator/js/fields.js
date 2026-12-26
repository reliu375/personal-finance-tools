// Inputs for the FIRE calculator: bounds, defaults and labels. No DOM access here.
// Every amount is in today's dollars. Defaults are generic placeholders, not anyone's real figures.
(function (root) {
  const FC = (root.FireCalc = root.FireCalc || {});

  // kind: 'age' | 'count' | 'usd' | 'pct' (pct values are whole percents, e.g. 4 = 4%).
  FC.GROUPS = [
    { title: 'You today', fields: [
      { id: 'age', label: 'Current age', min: 20, max: 60, step: 1, def: 30, kind: 'age' },
      { id: 'port', label: 'Invested today', min: 0, max: 5000000, step: 5000, def: 50000, kind: 'usd' },
      { id: 'inc', label: 'Take-home pay per year', min: 0, max: 500000, step: 1000, def: 90000, kind: 'usd' },
      { id: 'grow', label: 'Pay growth above inflation', min: 0, max: 8, step: 0.5, def: 2, kind: 'pct' },
      { id: 'spend', label: 'Everyday spending, including giving', min: 0, max: 200000, step: 1000, def: 30000, kind: 'usd' },
      { id: 'rent', label: 'Rent per year', min: 0, max: 90000, step: 500, def: 24000, kind: 'usd' },
    ] },
    { title: 'The transition', fields: [
      { id: 'tage', label: 'Age you leave full pay', min: 20, max: 70, step: 1, def: 45, kind: 'age' },
      { id: 'newinc', label: 'Take-home pay afterwards', min: 0, max: 200000, step: 1000, def: 40000, kind: 'usd' },
    ] },
    { title: 'Marriage', toggle: 'mOn', fields: [
      { id: 'mage', label: 'Your age at marriage', min: 20, max: 60, step: 1, def: 32, kind: 'age' },
      { id: 'minc', label: "Partner's take-home pay", min: 0, max: 300000, step: 1000, def: 50000, kind: 'usd' },
      { id: 'mspend', label: 'Added household spending', min: 0, max: 100000, step: 1000, def: 15000, kind: 'usd' },
    ] },
    { title: 'Children', toggle: 'kOn', fields: [
      { id: 'kn', label: 'Number of children', min: 1, max: 5, step: 1, def: 2, kind: 'count' },
      { id: 'kage', label: 'Your age at the first', min: 20, max: 55, step: 1, def: 34, kind: 'age' },
      { id: 'kgap', label: 'Years between children', min: 1, max: 6, step: 1, def: 2, kind: 'count' },
      { id: 'kcost', label: 'Cost per child per year', min: 0, max: 60000, step: 1000, def: 18000, kind: 'usd' },
      { id: 'kyears', label: 'Years of support per child', min: 18, max: 25, step: 1, def: 18, kind: 'count' },
    ] },
    { title: 'Home purchase', toggle: 'hOn', fields: [
      { id: 'hage', label: 'Your age at purchase', min: 20, max: 65, step: 1, def: 35, kind: 'age' },
      { id: 'hprice', label: 'Price', min: 100000, max: 3000000, step: 10000, def: 700000, kind: 'usd' },
      { id: 'hdown', label: 'Down payment', min: 0, max: 100, step: 1, def: 20, kind: 'pct' },
      { id: 'hrate', label: 'Mortgage rate, 30-year fixed', min: 0, max: 10, step: 0.125, def: 6.5, kind: 'pct' },
      { id: 'hown', label: 'Tax, insurance and upkeep per year', min: 0, max: 4, step: 0.1, def: 1.5, kind: 'pct' },
    ] },
    { title: 'Assumptions', check: { id: 'crash', label: 'Markets fall 35% the year you leave full pay' }, fields: [
      { id: 'ret', label: 'Investment return above inflation', min: 0, max: 9, step: 0.5, def: 5, kind: 'pct' },
      { id: 'wr', label: 'Withdrawal rate', min: 2.5, max: 5, step: 0.25, def: 4, kind: 'pct' },
      { id: 'infl', label: 'Inflation (shrinks a fixed mortgage)', min: 0, max: 6, step: 0.5, def: 2.5, kind: 'pct' },
    ] },
  ];

  FC.FIELDS = FC.GROUPS.reduce((all, g) => all.concat(g.fields), []);
  FC.SWITCHES = { mOn: true, kOn: true, hOn: true, crash: false };

  FC.defaults = function () {
    const d = Object.assign({}, FC.SWITCHES);
    FC.FIELDS.forEach((f) => { d[f.id] = f.def; });
    return d;
  };

  // Clamp one field to its bounds. Values typed into the number boxes are not snapped to the
  // slider step, so exact figures (e.g. $123,456) are kept.
  FC.clampField = function (f, v) {
    v = Number(v);
    if (!isFinite(v)) return f.def;
    return Math.min(f.max, Math.max(f.min, v));
  };

  // Build a valid plan from anything (saved JSON, partial objects): unknown keys are dropped,
  // bad numbers fall back to defaults, and you can't leave full pay before your current age.
  FC.sanitize = function (input) {
    const s = FC.defaults();
    if (input && typeof input === 'object') {
      FC.FIELDS.forEach((f) => {
        const v = input[f.id];
        if (typeof v === 'number' && isFinite(v)) s[f.id] = FC.clampField(f, v);
      });
      Object.keys(FC.SWITCHES).forEach((k) => { if (typeof input[k] === 'boolean') s[k] = input[k]; });
    }
    if (s.tage < s.age) s.tage = s.age;
    return s;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
