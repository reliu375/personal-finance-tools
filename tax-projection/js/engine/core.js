// Shared helpers for the tax engine. No DOM access here.
(function (root) {
  const TP = (root.TaxProj = root.TaxProj || {});

  const num = (v) => {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    const n = parseFloat(String(v).replace(/[$,\s]/g, ''));
    return isFinite(n) ? n : 0;
  };
  const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + num(f(x)), 0);
  const clamp0 = (x) => Math.max(0, x);
  const round2 = (x) => Math.round(x * 100) / 100;

  // Pick a value keyed by filing status, falling back to "default" then "single".
  const byStatus = (obj, status) => {
    if (obj === null || typeof obj !== 'object') return obj;
    if (status in obj) return obj[status];
    if ('default' in obj) return obj.default;
    return obj.single;
  };

  // ---- Dates (all as UTC midnight to avoid time-zone drift) ----
  const parseDate = (s) => {
    if (!s) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  };
  const fmtDate = (d) => d.toISOString().slice(0, 10);
  const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const addMonthsClamped = (d, n, day) => {
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + n;
    const yy = y + Math.floor(m / 12);
    const mm = ((m % 12) + 12) % 12;
    return new Date(Date.UTC(yy, mm, Math.min(day, daysInMonth(yy, mm))));
  };

  // Pay dates from `next` (inclusive) through `end` (inclusive).
  // semimonthly: two days a month inferred from the next pay date
  // (e.g. 15th and last day; or 1st and 16th).
  function payDatesThrough(nextStr, frequency, endStr) {
    const next = parseDate(nextStr);
    const end = parseDate(endStr);
    if (!next || !end || next > end) return [];
    const out = [];
    if (frequency === 'weekly' || frequency === 'biweekly') {
      const step = frequency === 'weekly' ? 7 : 14;
      for (let d = next; d <= end; d = addDays(d, step)) out.push(fmtDate(d));
    } else if (frequency === 'monthly') {
      const day = next.getUTCDate();
      for (let i = 0; ; i++) {
        const d = addMonthsClamped(next, i, day);
        if (d > end) break;
        out.push(fmtDate(d));
      }
    } else if (frequency === 'semimonthly') {
      const nd = next.getUTCDate();
      const isEom = nd === daysInMonth(next.getUTCFullYear(), next.getUTCMonth());
      // Two pay days per month: [early, late]; late of 31 means "last day".
      let early, late;
      if (isEom || nd === 15) { early = 15; late = 31; }
      else if (nd > 15) { early = nd - 15; late = nd; }
      else { early = nd; late = nd + 15; }
      for (let i = 0; ; i++) {
        const base = addMonthsClamped(next, i, 1);
        if (base > end) break;
        for (const day of [early, late]) {
          const d = addMonthsClamped(base, 0, day);
          if (d >= next && d <= end) out.push(fmtDate(d));
        }
      }
    }
    return out;
  }

  // Bracket tax: brackets = [[start, rate], ...] ascending.
  function bracketTax(income, brackets) {
    let tax = 0;
    for (let i = 0; i < brackets.length; i++) {
      const [start, rate] = brackets[i];
      const end = i + 1 < brackets.length ? brackets[i + 1][0] : Infinity;
      if (income <= start) break;
      tax += (Math.min(income, end) - start) * rate;
    }
    return tax;
  }
  function bracketRate(income, brackets) {
    let r = brackets[0][1];
    for (const [start, rate] of brackets) if (income > start) r = rate;
    return r;
  }

  // Held more than one year => long-term.
  function isLongTerm(acquiredStr, soldStr) {
    const a = parseDate(acquiredStr);
    const s = parseDate(soldStr);
    if (!a || !s) return null;
    const anniversary = addMonthsClamped(a, 12, a.getUTCDate());
    return s > anniversary;
  }

  TP.util = { num, sum, clamp0, round2, byStatus, parseDate, fmtDate, payDatesThrough, bracketTax, bracketRate, isLongTerm };
})(globalThis);
