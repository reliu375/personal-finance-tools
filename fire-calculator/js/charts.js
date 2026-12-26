// Small SVG charts for the FIRE calculator, so the page loads nothing from other sites.
// Colors come from CSS classes (see css/styles.css), so light and dark mode need no redraw.
(function (root) {
  const FC = (root.FireCalc = root.FireCalc || {});
  const NS = 'http://www.w3.org/2000/svg';
  const PAD = { l: 62, r: 14, t: 10, b: 34 };
  FC.CHART_PAD = PAD;

  const compact = (v) => {
    const a = Math.abs(v), s = v < 0 ? '-' : '';
    if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M';
    if (a >= 1e3) return s + '$' + Math.round(a / 1e3) + 'k';
    return s + '$' + Math.round(a);
  };
  FC.compactUSD = compact;

  // Round a step up to 1, 2, 2.5 or 5 times a power of ten.
  function niceStep(raw) {
    if (!(raw > 0)) return 1;
    const e = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / e;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
  }

  function el(name, attrs, parent) {
    const n = document.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach((k) => n.setAttribute(k, attrs[k]));
    if (parent) parent.appendChild(n);
    return n;
  }
  const f1 = (v) => (Math.round(v * 10) / 10).toString();

  // Draws the frame (grid, axes, labels) and returns scales. x is age, y starts at zero.
  function frame(box, xMin, xMax, yMax) {
    const W = Math.max(240, box.clientWidth), H = Math.max(160, box.clientHeight);
    box.querySelectorAll('svg').forEach((n) => n.remove());
    const svg = el('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' });
    box.insertBefore(svg, box.firstChild);
    const step = niceStep(yMax / 4);
    const top = Math.max(step, Math.ceil(yMax / step) * step);
    const pw = W - PAD.l - PAD.r, ph = H - PAD.t - PAD.b;
    const x = (a) => PAD.l + ((a - xMin) / Math.max(1, xMax - xMin)) * pw;
    const y = (v) => PAD.t + ph - (Math.max(0, v) / top) * ph;

    const grid = el('g', { class: 'grid' }, svg);
    for (let v = 0; v <= top + step / 2; v += step) {
      el('line', { x1: PAD.l, x2: W - PAD.r, y1: f1(y(v)), y2: f1(y(v)) }, grid);
      const t = el('text', { x: PAD.l - 8, y: f1(y(v)), class: 'tick', 'text-anchor': 'end', 'dominant-baseline': 'middle' }, svg);
      t.textContent = compact(v);
    }
    const span = xMax - xMin, xs = span <= 24 ? 2 : span <= 50 ? 5 : 10;
    for (let a = Math.ceil(xMin / xs) * xs; a <= xMax; a += xs) {
      const t = el('text', { x: f1(x(a)), y: H - PAD.b + 16, class: 'tick', 'text-anchor': 'middle' }, svg);
      t.textContent = a;
    }
    const lab = el('text', { x: PAD.l + pw / 2, y: H - 3, class: 'tick axis-title', 'text-anchor': 'middle' }, svg);
    lab.textContent = 'Age';
    return { svg: svg, x: x, y: y, W: W, H: H, pw: pw, ph: ph };
  }

  // A line through points at each age.
  const linePath = (F, pts) => pts.map((p, i) => (i ? 'L' : 'M') + f1(F.x(p.x)) + ' ' + f1(F.y(p.y))).join('');
  // A step line: each value holds for the year from its age to the next.
  function stepPath(F, pts) {
    let d = '';
    pts.forEach((p, i) => {
      const y = f1(F.y(p.y));
      d += (i ? 'V' + y : 'M' + f1(F.x(p.x)) + ' ' + y) + 'H' + f1(F.x(p.x + 1));
    });
    return d;
  }
  // Area between a stepped top and a stepped bottom.
  function stepBand(F, xs, lo, hi) {
    let d = '';
    xs.forEach((a, i) => {
      const y = f1(F.y(hi[i]));
      d += (i ? 'V' + y : 'M' + f1(F.x(a)) + ' ' + y) + 'H' + f1(F.x(a + 1));
    });
    for (let i = xs.length - 1; i >= 0; i--) d += 'V' + f1(F.y(lo[i])) + 'H' + f1(F.x(xs[i]));
    return d + 'Z';
  }

  // Hover and touch: a guide line and a tooltip for the age under the pointer.
  function hover(box, F, xMin, xMax, snap, describe) {
    let tip = box.querySelector('.tip');
    if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; box.appendChild(tip); }
    tip.hidden = true;
    const guide = el('line', { class: 'guide', y1: PAD.t, y2: F.H - PAD.b, x1: 0, x2: 0, visibility: 'hidden' }, F.svg);
    const hit = el('rect', { x: PAD.l, y: PAD.t, width: F.pw, height: F.ph, fill: 'transparent' }, F.svg);
    function show(ev) {
      const r = F.svg.getBoundingClientRect();
      const px = ev.clientX - r.left;
      const raw = xMin + ((px - PAD.l) / F.pw) * (xMax - xMin);
      const age = Math.max(xMin, Math.min(snap === 'floor' ? xMax - 1 : xMax, snap === 'floor' ? Math.floor(raw) : Math.round(raw)));
      const gx = snap === 'floor' ? F.x(age + 0.5) : F.x(age);
      guide.setAttribute('x1', f1(gx)); guide.setAttribute('x2', f1(gx)); guide.setAttribute('visibility', 'visible');
      tip.innerHTML = describe(age);
      tip.hidden = false;
      const tw = tip.offsetWidth;
      tip.style.left = Math.round(gx + 12 + tw > F.W ? gx - 12 - tw : gx + 12) + 'px';
      tip.style.top = PAD.t + 'px';
    }
    function hide() { guide.setAttribute('visibility', 'hidden'); tip.hidden = true; }
    hit.addEventListener('pointermove', show);
    hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', hide);
  }

  const swatch = (cls, label, value) =>
    '<div><i class="sw ' + cls + '"></i>' + label + '<b>' + compact(value) + '</b></div>';

  // Investments over time, the full FI number, and a dot where you leave full pay.
  FC.drawProjection = function (box, rows, transitionAge) {
    const xMin = rows[0].age, xMax = rows[rows.length - 1].age;
    const yMax = rows.reduce((m, r) => Math.max(m, r.p, r.fi), 1);
    const F = frame(box, xMin, xMax, yMax);
    const pts = rows.map((r) => ({ x: r.age, y: r.p }));
    const base = f1(F.y(0));
    el('path', { class: 'area invest', d: linePath(F, pts) + 'L' + f1(F.x(xMax)) + ' ' + base + 'L' + f1(F.x(xMin)) + ' ' + base + 'Z' }, F.svg);
    el('path', { class: 'line fi', d: stepPath(F, rows.slice(0, -1).map((r) => ({ x: r.age, y: r.fi }))) }, F.svg);
    el('path', { class: 'line invest', d: linePath(F, pts) }, F.svg);
    const t = rows.find((r) => r.age === transitionAge);
    if (t) el('circle', { class: 'marker', cx: f1(F.x(t.age)), cy: f1(F.y(t.p)), r: 6 }, F.svg);
    hover(box, F, xMin, xMax, 'round', (age) => {
      const r = rows[age - xMin];
      return '<div class="tip-h">Age ' + age + (age === transitionAge ? ' · you leave full pay' : '') + '</div>' +
        swatch('invest', 'Investments', r.p) + swatch('fi', 'Full FI number', r.fi);
    });
    return F;
  };

  // Yearly spending by category, stacked, against household take-home pay.
  FC.SPEND_LAYERS = [
    { key: 'base', label: 'Everyday', cls: 'base' },
    { key: 'partner', label: 'Marriage', cls: 'marriage' },
    { key: 'kidCost', label: 'Children', cls: 'kids' },
    { key: 'housing', label: 'Housing', cls: 'housing' },
  ];
  FC.drawSpending = function (box, rows) {
    const yrs = rows.slice(0, -1); // each value covers one year, so the last age has no bar
    const xMin = rows[0].age, xMax = rows[rows.length - 1].age;
    const yMax = yrs.reduce((m, r) => Math.max(m, r.spend, r.income), 1);
    const F = frame(box, xMin, xMax, yMax);
    const xs = yrs.map((r) => r.age);
    let lo = yrs.map(() => 0);
    FC.SPEND_LAYERS.forEach((L) => {
      const hi = yrs.map((r, i) => lo[i] + r[L.key]);
      if (hi.some((v, i) => v > lo[i])) el('path', { class: 'band ' + L.cls, d: stepBand(F, xs, lo, hi) }, F.svg);
      lo = hi;
    });
    el('path', { class: 'line income', d: stepPath(F, yrs.map((r) => ({ x: r.age, y: r.income }))) }, F.svg);
    hover(box, F, xMin, xMax, 'floor', (age) => {
      const r = rows[age - xMin];
      let h = '<div class="tip-h">Age ' + age + '</div>';
      FC.SPEND_LAYERS.forEach((L) => { if (r[L.key] > 0) h += swatch(L.cls, L.label, r[L.key]); });
      return h + '<div class="tip-sum">Total spending<b>' + compact(r.spend) + '</b></div>' + swatch('income', 'Household pay', r.income);
    });
    return F;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
