// FIRE calculator page: builds the inputs, runs the engine and draws the results.
(function () {
  const FC = window.FireCalc;
  const KEY = 'fire-calculator-v1';
  const LATEST = FC.FIELDS.find((f) => f.id === 'tage').max;
  const $ = (id) => document.getElementById(id);
  const usd = (v) => '$' + Math.round(v).toLocaleString('en-US');
  const mc = FC.compactUSD;
  const trimNum = (v) => String(+(+v).toFixed(3));
  const parseNum = (s) => {
    const n = parseFloat(String(s).replace(/[$,%\s]/g, ''));
    return isFinite(n) ? n : NaN;
  };

  let S = load();

  function load() {
    try { return FC.sanitize(JSON.parse(localStorage.getItem(KEY) || 'null')); }
    catch (e) { return FC.defaults(); }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } }

  // ---------- Inputs ----------
  const showValue = (f, v) => (f.kind === 'usd' ? Math.round(v).toLocaleString('en-US') : trimNum(v));
  const extra = {
    hdown: () => mc((S.hprice * S.hdown) / 100) + ' down, plus ' + mc(S.hprice * FC.CLOSING_COST) + ' closing',
    hown: () => mc((S.hprice * S.hown) / 100) + ' a year',
  };

  function buildControls() {
    const box = $('inputs');
    FC.GROUPS.forEach((g) => {
      const sec = document.createElement('section');
      sec.className = 'grp';
      const head = g.toggle
        ? '<h2><label class="tog"><input type="checkbox" id="' + g.toggle + '">' + g.title + '</label></h2>'
        : '<h2>' + g.title + '</h2>';
      let body = g.fields.map((f) => {
        const wrap = f.kind === 'usd' ? 'money' : f.kind === 'pct' ? 'pct' : 'plain';
        return '<div class="fld">' +
          '<div class="fl"><label for="n_' + f.id + '">' + f.label + '</label>' +
          '<span class="' + wrap + '"><input type="text" inputmode="decimal" autocomplete="off" id="n_' + f.id + '"></span></div>' +
          '<input type="range" id="r_' + f.id + '" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" aria-label="' + f.label + '">' +
          (extra[f.id] ? '<div class="hint" id="h_' + f.id + '"></div>' : '') +
          '</div>';
      }).join('');
      if (g.check) body += '<label class="chk"><input type="checkbox" id="' + g.check.id + '"><span>' + g.check.label + '</span></label>';
      sec.innerHTML = head + '<div class="flds"' + (g.toggle ? ' id="b_' + g.toggle + '"' : '') + '>' + body + '</div>';
      box.appendChild(sec);
    });

    FC.FIELDS.forEach((f) => {
      const range = $('r_' + f.id), text = $('n_' + f.id);
      range.addEventListener('input', () => { set(f, +range.value); text.value = showValue(f, S[f.id]); run(); });
      // While typing, follow along only when the number is in range; tidy up on Enter or leaving the box.
      text.addEventListener('input', () => {
        const v = parseNum(text.value);
        if (isFinite(v) && v >= f.min && v <= f.max) { set(f, v); range.value = S[f.id]; run(); }
      });
      text.addEventListener('change', () => {
        const v = parseNum(text.value);
        if (isFinite(v)) set(f, FC.clampField(f, v));
        writeField(f);
        run();
      });
    });
    Object.keys(FC.SWITCHES).forEach((k) => $(k).addEventListener('change', () => { S[k] = $(k).checked; run(); }));
    $('reset').addEventListener('click', () => { S = FC.defaults(); writeAll(); run(); });
  }

  // Keep the transition at or after your current age.
  function set(f, v) {
    S[f.id] = v;
    if (f.id === 'age' && S.tage < S.age) { S.tage = S.age; writeField(FC.FIELDS.find((x) => x.id === 'tage')); }
    if (f.id === 'tage' && S.tage < S.age) { S.tage = S.age; }
  }
  function writeField(f) {
    $('r_' + f.id).value = S[f.id];
    $('n_' + f.id).value = showValue(f, S[f.id]);
  }
  function writeAll() {
    // Lower the exit-age slider's floor first, or the browser clamps the new value to the old age.
    $('r_tage').min = S.age;
    FC.FIELDS.forEach(writeField);
    Object.keys(FC.SWITCHES).forEach((k) => { $(k).checked = S[k]; });
  }

  // ---------- Results ----------
  function verdict(R) {
    const Te = R.transitionAge, when = Te === S.age ? 'now' : 'at ' + Te;
    if (R.dry !== null && R.dry <= Te) {
      return { bad: true, text: 'The money runs out at age ' + R.dry + ', before you leave full pay. Spending is outrunning income.' };
    }
    if (R.dry !== null) {
      return { bad: true, text: 'Leaving full pay ' + when + ' with ' + mc(R.atTransition) + ' works until age ' + R.dry +
        ', when the investments run out. ' +
        (R.earliest === null ? 'No age up to ' + LATEST + ' holds with these numbers.' : 'The earliest age that holds is ' + R.earliest + '.') };
    }
    let text = 'Leaving full pay ' + when + ' with ' + mc(R.atTransition) + ' holds to ' + FC.END_AGE + '.';
    if (R.low.p < R.atTransition * 0.98) {
      text += R.low.age === FC.END_AGE
        ? ' Investments draw down to ' + mc(R.low.p) + ' by then.'
        : ' Investments dip to ' + mc(R.low.p) + ' at age ' + R.low.age + ', then recover to ' + mc(R.end) + '.';
    } else {
      text += ' Investments keep growing from there.';
    }
    if (R.optional !== null) text += R.optional <= S.age ? ' Work is already fully optional.' : ' Work becomes fully optional at ' + R.optional + '.';
    return { bad: false, text: text };
  }

  function seg(from, to, label, cls, soft) {
    const A = S.age, span = FC.END_AGE - A;
    const a = Math.max(A, Math.min(FC.END_AGE, from)), b = Math.max(A, Math.min(FC.END_AGE, to));
    if (span <= 0 || b <= a) return '';
    return '<div class="seg ' + cls + (soft ? ' soft' : '') + '" style="left:' + ((a - A) / span * 100).toFixed(2) +
      '%;width:' + ((b - a) / span * 100).toFixed(2) + '%" title="' + label + ', ages ' + a + '–' + b + '">' + label + '</div>';
  }
  function drawStrip(Te) {
    let h = '<div class="srow">' + seg(S.age, Te, 'Full pay', 'invest') + seg(Te, FC.END_AGE, 'Lower-paid work', 'invest', true) + '</div>';
    if (S.mOn) h += '<div class="srow">' + seg(S.mage, FC.END_AGE, 'Married', 'marriage') + '</div>';
    if (S.kOn) for (let k = 0; k < S.kn; k++) {
      const b = S.kage + k * S.kgap;
      h += '<div class="srow">' + seg(b, b + S.kyears, 'Child ' + (k + 1), 'kids') + '</div>';
    }
    if (S.hOn) h += '<div class="srow">' + seg(S.hage, S.hage + FC.MORTGAGE_YEARS, 'Mortgage', 'housing') +
      seg(S.hage + FC.MORTGAGE_YEARS, FC.END_AGE, 'Home paid off', 'housing', true) + '</div>';
    const strip = $('strip');
    strip.innerHTML = h;
    strip.style.marginLeft = FC.CHART_PAD.l + 'px';
    strip.style.marginRight = FC.CHART_PAD.r + 'px';
  }

  function drawTable(R) {
    const rows = R.rows.map((r) =>
      '<tr' + (r.age === R.transitionAge ? ' class="mark"' : '') + '><td>' + r.age + '</td><td>' + usd(r.income) + '</td><td>' +
      usd(r.spend) + (r.lump ? '<span class="lump"> + ' + mc(r.lump) + ' home</span>' : '') + '</td><td>' + usd(r.p) + '</td><td>' + usd(r.fi) + '</td></tr>').join('');
    $('yearTable').innerHTML = '<thead><tr><th>Age</th><th>Household pay</th><th>Spending</th><th>Invested (start of year)</th><th>Full FI number</th></tr></thead><tbody>' + rows + '</tbody>';
  }

  let last = null;
  function draw() {
    if (!last) return;
    FC.drawProjection($('pChart'), last.rows, last.transitionAge);
    FC.drawSpending($('cChart'), last.rows);
  }

  function run() {
    const tage = FC.FIELDS.find((f) => f.id === 'tage');
    $('r_tage').min = S.age;
    if (S.tage < S.age) { S.tage = S.age; writeField(tage); }
    ['mOn', 'kOn', 'hOn'].forEach((k) => {
      const b = $('b_' + k);
      b.classList.toggle('off', !S[k]);
      b.querySelectorAll('input').forEach((i) => { i.disabled = !S[k]; });
    });
    Object.keys(extra).forEach((id) => { $('h_' + id).textContent = extra[id](); });

    const R = FC.analyze(S, LATEST);
    last = R;
    const v = verdict(R);
    const ro = $('readout');
    ro.textContent = v.text;
    ro.classList.toggle('bad', v.bad);
    ro.classList.toggle('good', !v.bad);

    $('f-early').textContent = R.earliest === null ? 'None by ' + LATEST : R.earliest <= S.age ? 'Now' : 'Age ' + R.earliest;
    $('f-atlabel').textContent = R.transitionAge === S.age ? 'Invested today' : 'Invested at ' + R.transitionAge;
    $('f-at').textContent = mc(R.atTransition);
    $('f-min').innerHTML = mc(R.low.p) + '<small>at age ' + R.low.age + '</small>';
    $('f-opt').textContent = R.optional === null ? 'Not by ' + FC.END_AGE : R.optional <= S.age ? 'Now' : 'Age ' + R.optional;

    draw();
    drawStrip(R.transitionAge);
    drawTable(R);
    save();
  }

  buildControls();
  writeAll();
  run();
  if (typeof ResizeObserver === 'function') {
    let pending = false;
    new ResizeObserver(() => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; draw(); });
    }).observe($('pChart'));
  } else {
    window.addEventListener('resize', draw);
  }
})();
