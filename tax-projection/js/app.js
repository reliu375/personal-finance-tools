// UI: renders the input forms, keeps state in localStorage, and redraws the
// results panel on every change. All tax math lives in js/engine/.
(function () {
  const TP = window.TaxProj;
  const STORAGE_KEY = 'taxProjection.v1';
  const form = document.getElementById('inputs');
  const resultsEl = document.getElementById('results');

  // ---------- State ----------
  function deepMerge(base, over) {
    if (Array.isArray(base)) return Array.isArray(over) ? over : base;
    if (base && typeof base === 'object') {
      const out = { ...base };
      if (over && typeof over === 'object') for (const k of Object.keys(over)) out[k] = k in base ? deepMerge(base[k], over[k]) : over[k];
      return out;
    }
    return over === undefined ? base : over;
  }
  function normalize(raw) {
    const s = deepMerge(TP.emptyInput(), TP.migrateInput(raw) || {});
    s.employers = (s.employers || []).map((e) => deepMerge(TP.newEmployer(), e));
    if (!s.employers.length) s.employers = [TP.newEmployer()];
    s.investments.accounts = (s.investments.accounts || []).map((a) => deepMerge(TP.newAccount(), a));
    // A saved or imported year with no tax figures loaded falls back to the default year.
    s.taxYear = Number(s.taxYear);
    if (!TP.availableYears().includes(s.taxYear)) s.taxYear = TP.defaultTaxYear();
    s.dataYear = Number(s.dataYear) || s.taxYear;
    return s;
  }
  function load() {
    try { return normalize(JSON.parse(localStorage.getItem(STORAGE_KEY))); } catch { return normalize(null); }
  }
  let state = load();
  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {} };

  const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  function setPath(obj, path, value) {
    const keys = path.split('.');
    let o = obj;
    for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
    o[keys[keys.length - 1]] = value;
  }

  // ---------- Formatting ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const money = (x) => usd0.format(Math.round(x || 0) === 0 ? 0 : x);
  const signed = (x) => (x < 0 ? '−' + money(-x) : money(x));
  const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
  const niceDate = (s) => {
    const d = TP.util.parseDate(s);
    return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
  };

  // ---------- Field builders ----------
  function field(label, path, opts = {}) {
    const type = opts.type || 'money';
    const val = getPath(state, path);
    const help = opts.help ? `<span class="help">${opts.help}</span>` : '';
    if (type === 'check') {
      return `<label class="field check"><input type="checkbox" data-path="${path}" ${val ? 'checked' : ''}><span class="label">${label}</span></label>`;
    }
    return `<label class="field"><span class="label">${label}</span>${control(path, type, val, opts)}${help}</label>`;
  }
  function control(path, type, val, opts = {}) {
    const v = esc(val ?? '');
    const ph = opts.placeholder ? ` placeholder="${esc(opts.placeholder)}"` : '';
    const aria = opts.aria ? ` aria-label="${esc(opts.aria)}"` : '';
    switch (type) {
      case 'money': return `<span class="money"><input type="text" inputmode="decimal" data-path="${path}" value="${v}"${ph}${aria}></span>`;
      case 'pct': return `<span class="pct"><input type="text" inputmode="decimal" data-path="${path}" value="${v}"${ph}${aria}></span>`;
      case 'int': return `<input type="text" inputmode="numeric" data-path="${path}" value="${v}"${ph}${aria}>`;
      case 'date': return `<input type="date" data-path="${path}" value="${v}"${aria}>`;
      case 'text': return `<input type="text" data-path="${path}" value="${v}"${ph}${aria}>`;
      case 'select': return `<select data-path="${path}" data-kind="${opts.kind || ''}"${aria}>${opts.options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(val) ? 'selected' : ''} ${o.disabled ? 'disabled' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
    }
    return '';
  }
  const section = (id, title, hint, body, open = true) =>
    `<details class="section" id="sec-${id}" ${open ? 'open' : ''}><summary><span>${title}</span><span class="hint">${hint || ''}</span></summary><div class="section-body">${body}</div></details>`;
  const removeBtn = (action, args, label = 'Remove') =>
    `<button type="button" class="icon" data-action="${action}" data-args="${args}" title="${label}" aria-label="${label}">✕</button>`;

  // ---------- Sections ----------
  function renderProfile() {
    const years = Object.keys(TP.params.federal).map((y) => ({ value: y, label: y }));
    const statuses = [
      { value: 'single', label: 'Single' },
      { value: 'mfj', label: 'Married filing jointly (coming later)', disabled: true },
      { value: 'hoh', label: 'Head of household (coming later)', disabled: true },
    ];
    const states = [{ value: 'WA', label: 'Washington' }, { value: '', label: 'No state tax' }];
    return section('profile', 'Profile', '', `
      <div class="grid">
        <label class="field"><span class="label">Tax year</span>${control('taxYear', 'select', state.taxYear, { options: years, kind: 'number' })}</label>
        <label class="field"><span class="label">Filing status</span>${control('filingStatus', 'select', state.filingStatus, { options: statuses })}</label>
        <label class="field"><span class="label">State of residence</span>${control('state', 'select', state.state, { options: states })}</label>
        ${field('As of', 'asOfDate', { type: 'date', help: 'Blank = today. Used for the next estimated-payment date.' })}
        ${field('Prior-year total tax', 'priorYear.totalTax', { help: 'Last year’s Form 1040, line 24' })}
        ${field('Prior-year AGI', 'priorYear.agi', { help: 'Form 1040, line 11. Over $150k → 110% safe harbor' })}
        ${field('Age 65 or older', 'age65', { type: 'check' })}
      </div>`);
  }

  function renderEquitySource(e, i) {
    const p = `employers.${i}`;
    return `<div class="sub-card equity">
      <div class="sub-card-head">
        <span class="tag">Equity only #${i + 1}</span>
        ${control(`${p}.name`, 'text', e.name, { placeholder: 'e.g. Former Co RSUs', aria: 'Equity source name' })}
        ${state.employers.length > 1 ? removeBtn('remove-employer', i, 'Remove equity source') : ''}
      </div>
      <p class="intro">Equity from a company that isn't paying you a salary this year, such as RSUs still vesting from a former employer. There's no paystub, so <strong>every vest you assign to this source counts</strong>, past and future. Its withholding is the rate or $ withheld you enter on each vest. Social Security and Medicare are assumed withheld at the normal rates.</p>
      <div class="live" data-live="equity-${i}"></div>
      <button type="button" class="link" data-action="add-vest-for" data-args="${i}">+ Add a vest from this source</button>
    </div>`;
  }

  function renderEmployer(e, i) {
    if (e.kind === 'equity') return renderEquitySource(e, i);
    const p = `employers.${i}`;
    const freq = [
      { value: 'weekly', label: 'Weekly' }, { value: 'biweekly', label: 'Every 2 weeks' },
      { value: 'semimonthly', label: 'Twice a month' }, { value: 'monthly', label: 'Monthly' },
    ];
    const bonuses = e.bonuses.length
      ? `<div class="scroll-x"><table class="rows"><thead><tr><th>Pay date</th><th>Amount</th><th>Withholding rate</th><th></th></tr></thead><tbody>
        ${e.bonuses.map((b, j) => `<tr>
          <td>${control(`${p}.bonuses.${j}.date`, 'date', b.date, { aria: 'Bonus date' })}</td>
          <td>${control(`${p}.bonuses.${j}.amount`, 'money', b.amount, { aria: 'Bonus amount' })}</td>
          <td>${control(`${p}.bonuses.${j}.rate`, 'pct', b.rate, { placeholder: '22', aria: 'Bonus withholding rate' })}</td>
          <td>${removeBtn('remove-bonus', `${i},${j}`, 'Remove bonus')}</td></tr>`).join('')}
        </tbody></table></div>`
      : `<p class="empty">No upcoming bonuses.</p>`;
    return `<div class="sub-card">
      <div class="sub-card-head">
        <span class="tag">W-2 #${i + 1}</span>
        ${control(`${p}.name`, 'text', e.name, { placeholder: 'Employer name', aria: 'Employer name' })}
        ${state.employers.length > 1 ? removeBtn('remove-employer', i, 'Remove employer') : ''}
      </div>
      <h4>Pay schedule</h4>
      <div class="grid">
        <label class="field"><span class="label">Pay frequency</span>${control(`${p}.payFrequency`, 'select', e.payFrequency, { options: freq })}</label>
        ${field('Next pay date', `${p}.nextPayDate`, { type: 'date', help: 'The first paycheck after your latest paystub' })}
        ${field('Paychecks left (override)', `${p}.remainingOverride`, { type: 'int', placeholder: 'auto', help: 'Leave blank to count from the schedule' })}
      </div>
      <div class="live" data-live="paydates-${i}"></div>
      <h4>Latest paystub — year to date</h4>
      <div class="grid">
        ${field('Paystub date', `${p}.ytd.payDate`, { type: 'date' })}
        ${field('Gross pay YTD', `${p}.ytd.gross`)}
        ${field('Federal taxable wages YTD', `${p}.ytd.fedTaxable`, { help: 'Gross minus 401(k) and other pre-tax deductions' })}
        ${field('Federal income tax withheld YTD', `${p}.ytd.fedWithheld`)}
        ${field('Social Security wages YTD', `${p}.ytd.ssWages`, { help: 'a.k.a. OASDI wages' })}
        ${field('Social Security tax YTD', `${p}.ytd.ssTax`)}
        ${field('Medicare wages YTD', `${p}.ytd.medicareWages`)}
        ${field('Medicare tax YTD', `${p}.ytd.medicareTax`)}
      </div>
      <h4>A regular paycheck</h4>
      <div class="grid">
        ${field('Gross pay', `${p}.paycheck.gross`)}
        ${field('401(k) / 403(b) pre-tax', `${p}.paycheck.retirement`, { help: 'Traditional (not Roth) contributions' })}
        ${field('Health / HSA / FSA pre-tax', `${p}.paycheck.section125`, { help: 'Section 125 deductions; also skip FICA' })}
        ${field('Federal income tax withheld', `${p}.paycheck.fedWithheld`)}
      </div>
      <h4>Upcoming bonuses (not yet paid)</h4>
      ${bonuses}
      <button type="button" class="link" data-action="add-bonus" data-args="${i}">+ Add bonus</button>
    </div>`;
  }

  function renderEmployers() {
    const n = state.employers.length;
    return section('employers', 'W-2 wages', `${n} source${n === 1 ? '' : 's'}`, `
      <p class="intro">Add one entry per W-2: each job you've had this year, including one you've left. Enter year-to-date totals from that job's most recent paystub, plus one ordinary paycheck if it's still paying you. RSU vests and bonuses already paid are part of the YTD totals.</p>
      ${state.employers.map(renderEmployer).join('')}
      <div class="add-row">
        <button type="button" class="add" data-action="add-employer">+ Add another W-2 job</button>
        <button type="button" class="add" data-action="add-equity">+ Add equity-only source (no paystub)</button>
      </div>`);
  }

  function renderVests() {
    const empOpts = state.employers.map((e, i) => ({ value: i, label: e.name || (e.kind === 'equity' ? `Equity source ${i + 1}` : `Employer ${i + 1}`) }));
    const rows = state.rsuVests.length
      ? `<div class="scroll-x"><table class="rows"><thead><tr>
          ${state.employers.length > 1 ? '<th>Employer</th>' : ''}<th>Vest date</th><th>Shares</th><th>Price at vest</th><th>Withholding rate</th><th>Or $ withheld</th><th>Counts toward</th><th></th>
        </tr></thead><tbody>
        ${state.rsuVests.map((v, j) => `<tr>
          ${state.employers.length > 1 ? `<td>${control(`rsuVests.${j}.employer`, 'select', v.employer, { options: empOpts, kind: 'number', aria: 'Employer' })}</td>` : ''}
          <td>${control(`rsuVests.${j}.date`, 'date', v.date, { aria: 'Vest date' })}</td>
          <td>${control(`rsuVests.${j}.shares`, 'int', v.shares, { aria: 'Shares vested' })}</td>
          <td>${control(`rsuVests.${j}.price`, 'money', v.price, { aria: 'Price at vest' })}</td>
          <td>${control(`rsuVests.${j}.rate`, 'pct', v.rate, { placeholder: '22', aria: 'Withholding rate' })}</td>
          <td>${control(`rsuVests.${j}.withheld`, 'money', v.withheld, { placeholder: 'optional', aria: 'Dollars withheld' })}</td>
          <td class="vest-status" data-live="vest-${j}"></td>
          <td>${removeBtn('remove-vest', j, 'Remove vest')}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="intro"><strong>Projected</strong> vests (after your latest paystub) add to your income and withholding, so their rate or $ withheld changes your balance.
        <strong>Already on paystub</strong> vests are already in your paystub’s YTD totals, so their withholding is only used for the RSU withholding check. To change your balance for those, edit the paystub’s “Federal income tax withheld YTD” instead.</p>`
      : `<p class="empty">No vests yet.</p>`;
    return section('rsu', 'RSU vests', 'Past and upcoming', `
      <p class="intro">List every vest this year. Vests on or before your latest paystub are already in its YTD totals; later vests are projected, using an estimated price.</p>
      ${rows}
      <button type="button" class="link" data-action="add-vest">+ Add vest</button>`);
  }

  function renderEspp() {
    return section('espp', 'ESPP', '', `
      <div class="grid">
        ${field('Ordinary income from ESPP sales', 'espp.ordinaryIncome', { help: 'The discount taxed as wages this year' })}
        ${field('Already included on my paystub / W-2', 'espp.onPaystub', { type: 'check' })}
      </div>`, !!state.espp.ordinaryIncome);
  }

  function renderInvestments() {
    const termOpts = [{ value: 'auto', label: 'Auto (by dates)' }, { value: 'short', label: 'Short-term' }, { value: 'long', label: 'Long-term' }];
    const sales = state.investments.sales.length
      ? `<div class="scroll-x"><table class="rows"><thead><tr><th>Description</th><th>Proceeds</th><th>Adjusted basis</th><th>Acquired</th><th>Sold</th><th>Term</th><th></th></tr></thead><tbody>
        ${state.investments.sales.map((s, j) => `<tr>
          <td>${control(`investments.sales.${j}.description`, 'text', s.description, { placeholder: 'e.g. 50 sh ACME', aria: 'Description' })}</td>
          <td>${control(`investments.sales.${j}.proceeds`, 'money', s.proceeds, { aria: 'Proceeds' })}</td>
          <td>${control(`investments.sales.${j}.basis`, 'money', s.basis, { aria: 'Adjusted basis' })}</td>
          <td>${control(`investments.sales.${j}.acquired`, 'date', s.acquired, { aria: 'Date acquired' })}</td>
          <td>${control(`investments.sales.${j}.sold`, 'date', s.sold, { aria: 'Date sold' })}</td>
          <td>${control(`investments.sales.${j}.term`, 'select', s.term, { options: termOpts, aria: 'Term' })}</td>
          <td>${removeBtn('remove-sale', j, 'Remove sale')}</td></tr>`).join('')}
        </tbody></table></div>`
      : `<p class="empty">No individual sales listed.</p>`;
    const accounts = state.investments.accounts.map((a, i) => {
      const p = `investments.accounts.${i}`;
      return `<div class="sub-card">
        <div class="sub-card-head">
          <span class="tag">Account #${i + 1}</span>
          ${control(`${p}.name`, 'text', a.name, { placeholder: 'e.g. Fidelity brokerage, Ally savings', aria: 'Account name' })}
          ${removeBtn('remove-account', i, 'Remove account')}
        </div>
        <div class="grid">
          ${field('Taxable interest', `${p}.interest`, { help: '1099-INT box 1' })}
          ${field('Ordinary dividends', `${p}.ordinaryDividends`, { help: '1099-DIV box 1a (total)' })}
          ${field('Qualified dividends', `${p}.qualifiedDividends`, { help: '1099-DIV box 1b (part of 1a)' })}
          ${field('Net short-term gain/loss', `${p}.shortTermGains`, { help: 'Sales not listed below; losses negative' })}
          ${field('Net long-term gain/loss', `${p}.longTermGains`, { help: 'Incl. capital-gain distributions (1099-DIV 2a)' })}
        </div>
      </div>`;
    }).join('');
    const n = state.investments.accounts.length;
    return section('investments', 'Investment income', `${n} account${n === 1 ? '' : 's'}`, `
      <p class="intro">Add one entry per account that pays interest or dividends or has sales: brokerages, bank savings, CDs, Treasury accounts. Year-to-date figures are fine; add an estimate for December if you expect more. Leave out tax-advantaged accounts (401(k), IRA, HSA).</p>
      ${accounts || '<p class="empty">No accounts yet.</p>'}
      <button type="button" class="add" data-action="add-account">+ Add investment account</button>
      <h4>Loss carryover from last year</h4>
      <div class="grid">
        ${field('Short-term loss carryover', 'investments.carryoverShortTerm', { help: 'From last year’s Schedule D, as a positive number' })}
        ${field('Long-term loss carryover', 'investments.carryoverLongTerm')}
      </div>
      <h4>Individual sales</h4>
      <p class="intro">For RSU shares, the adjusted basis is the value at vest. Brokers often show $0, which would double-tax that income.</p>
      ${sales}
      <button type="button" class="link" data-action="add-sale">+ Add sale</button>`);
  }

  function renderRetirement() {
    const kinds = [{ value: 'conversion', label: 'Roth conversion' }, { value: 'distribution', label: 'Other distribution' }];
    const rows = state.retirement.length
      ? `<div class="scroll-x"><table class="rows"><thead><tr><th>Description</th><th>Type</th><th>Date</th><th>Amount</th><th>After-tax basis</th><th>Federal tax withheld</th><th>Taxable</th><th></th></tr></thead><tbody>
        ${state.retirement.map((x, j) => `<tr>
          <td>${control(`retirement.${j}.description`, 'text', x.description, { placeholder: 'e.g. Trad IRA → Roth', aria: 'Description' })}</td>
          <td>${control(`retirement.${j}.kind`, 'select', x.kind, { options: kinds, aria: 'Type' })}</td>
          <td>${control(`retirement.${j}.date`, 'date', x.date, { aria: 'Date' })}</td>
          <td>${control(`retirement.${j}.amount`, 'money', x.amount, { aria: 'Amount converted or distributed' })}</td>
          <td>${control(`retirement.${j}.basis`, 'money', x.basis, { placeholder: '0', aria: 'After-tax basis' })}</td>
          <td>${control(`retirement.${j}.withheld`, 'money', x.withheld, { placeholder: '0', aria: 'Federal tax withheld' })}</td>
          <td class="num" data-live="ret-${j}"></td>
          <td>${removeBtn('remove-ret', j, 'Remove')}</td></tr>`).join('')}
        </tbody></table></div>`
      : `<p class="empty">None this year.</p>`;
    return section('retirement', 'Roth conversions & retirement distributions', 'IRA / 401(k), Form 1099-R', `
      <p class="intro">Enter each Roth conversion (traditional IRA → Roth IRA, or an in-plan 401(k) Roth conversion) and any other taxable IRA or 401(k) withdrawal, past or planned. Include ones you plan for later this year.</p>
      ${rows}
      <button type="button" class="add" data-action="add-ret">+ Add Roth conversion or distribution</button>
      <ul class="plain" style="margin-top:10px">
        <li><strong>Amount</strong> is the total converted or withdrawn (1099-R box 1).</li>
        <li><strong>After-tax basis</strong> is money that was already taxed, so it isn’t taxed again: e.g. the $7,000 nondeductible contribution in a backdoor Roth, or the after-tax contributions in a mega-backdoor 401(k) conversion. Only earnings and pre-tax money are taxable. For IRAs, the pro-rata rule applies if you hold other pre-tax IRA money: Form 8606 works out the nontaxable part.</li>
        <li>Conversions are taxed as ordinary income, with no Social Security or Medicare tax and no 10% early-withdrawal penalty. Washington doesn’t tax them.</li>
        <li>Other distributions before age 59½ may owe a 10% penalty, which isn’t modeled here.</li>
      </ul>`, state.retirement.length > 0);
  }

  function renderPaymentsAndDeductions() {
    const est = state.estimatedPayments.length
      ? `<div class="scroll-x"><table class="rows"><thead><tr><th>Date paid</th><th>Amount</th><th>Counts toward</th><th></th></tr></thead><tbody>
        ${state.estimatedPayments.map((x, j) => `<tr>
          <td>${control(`estimatedPayments.${j}.date`, 'date', x.date, { aria: 'Payment date' })}</td>
          <td>${control(`estimatedPayments.${j}.amount`, 'money', x.amount, { aria: 'Payment amount' })}</td>
          <td class="vest-status" data-live="est-${j}"></td>
          <td>${removeBtn('remove-est', j, 'Remove payment')}</td></tr>`).join('')}
        </tbody></table></div>`
      : `<p class="empty">None.</p>`;
    return section('payments', 'Estimated payments', 'Federal 1040-ES payments for this year', `
        <p class="intro" data-live="est-window"></p>
        ${est}
        <button type="button" class="link" data-action="add-est">+ Add payment</button>`, state.estimatedPayments.length > 0)
      + section('deductions', 'Deductions', 'Standard vs. itemized is picked for you', `
      <div class="grid">
        ${field('State & local taxes paid', 'deductions.saltPaid', { help: 'Property tax, sales tax, WA capital gains tax paid this year' })}
        ${field('Mortgage interest', 'deductions.mortgageInterest', { help: 'Form 1098' })}
        ${field('Charitable gifts', 'deductions.charity')}
        ${field('Qualified overtime premium', 'deductions.overtime', { help: 'The “half” in time-and-a-half' })}
        ${field('Qualified tips', 'deductions.tips')}
      </div>`, false);
  }

  function renderInputs() {
    const openIds = new Set([...form.querySelectorAll('details.section[open]')].map((d) => d.id));
    const hadSections = form.children.length > 0;
    form.innerHTML = renderProfile() + renderEmployers() + renderVests() + renderInvestments() + renderRetirement() + renderEspp() + renderPaymentsAndDeductions();
    if (hadSections) form.querySelectorAll('details.section').forEach((d) => { d.open = openIds.has(d.id); });
  }

  // ---------- Results ----------
  function renderResults() {
    let r;
    try { r = TP.project(state); } catch (err) {
      resultsEl.innerHTML = `<div class="card"><p class="warn">Could not calculate: ${esc(err.message)}</p></div>`;
      return;
    }
    // Live pay-date lines under each employer
    r.employers.forEach((e, i) => {
      const el = form.querySelector(`[data-live="paydates-${i}"]`);
      if (!el) return;
      if (state.employers[i].remainingOverride !== '') el.textContent = `${e.remaining} paycheck${e.remaining === 1 ? '' : 's'} left in ${r.year} (override).`;
      else el.textContent = e.remaining ? `${e.remaining} paycheck${e.remaining === 1 ? '' : 's'} left in ${r.year}: ${e.payDates.map(niceDate).join(', ')}` : `No paychecks left in ${r.year} on this schedule.`;
    });

    // Live status on each vest row: does it count toward the balance?
    r.rsu.forEach((v, j) => {
      const el = form.querySelector(`[data-live="vest-${j}"]`);
      if (!el) return;
      el.innerHTML = v.source === 'other-year'
        ? `<span class="badge muted" title="Dated outside ${r.year}: not part of this projection">Other year (ignored)</span>`
        : v.source === 'equity'
        ? `<span class="badge warnb" title="Equity-only source: adds ${money(v.value)} of wages and ${money(v.withheld)} of withholding">Counts (no paystub)</span>`
        : v.future
        ? `<span class="badge warnb" title="After your latest paystub: adds ${money(v.value)} of wages and ${money(v.withheld)} of withholding">Projected</span>`
        : `<span class="badge muted" title="On or before your latest paystub: already in the YTD totals">Already on paystub</span>`;
    });
    r.retirement.forEach((x, j) => {
      const el = form.querySelector(`[data-live="ret-${j}"]`);
      if (el) el.textContent = x.otherYear ? 'Other year' : money(x.taxable);
    });
    r.payments.estimatedPayments.forEach((x, j) => {
      const el = form.querySelector(`[data-live="est-${j}"]`);
      if (!el) return;
      el.innerHTML = x.otherYear
        ? `<span class="badge muted" title="Outside the ${r.year} payment window: not part of this projection">Other year</span>`
        : `<span class="badge good" title="Counts as a ${r.year} estimated payment">${r.year}</span>`;
    });
    const estWindow = form.querySelector('[data-live="est-window"]');
    if (estWindow) {
      const w = TP.estimatedPaymentWindow(r.year);
      estWindow.textContent = `Payments made after ${niceDate(w.after)} through ${niceDate(w.through)} (the due date for the 4th quarter of ${r.year}) count toward ${r.year}. Undated payments count too; others are left out.`;
    }
    // Summary line on each equity-only source
    r.employers.forEach((e, i) => {
      if (e.kind !== 'equity') return;
      const el = form.querySelector(`[data-live="equity-${i}"]`);
      if (!el) return;
      const nv = r.rsu.filter((v) => v.employerIndex === i && v.counts).length;
      el.textContent = nv
        ? `${nv} vest${nv === 1 ? '' : 's'} assigned: ${money(e.fedWages)} of wages, ${money(e.fedWithheld)} federal tax withheld.`
        : 'No vests assigned yet. Add them here or in the RSU vests section, choosing this source as the employer.';
    });

    const f = r.federal;
    const owe = r.balanceDue > 0.5;
    const refund = r.balanceDue < -0.5;
    const headline = `<div class="card headline ${owe ? 'bad' : 'good'}">
      <div class="kicker">${r.year} federal — projected at year end</div>
      <div class="big">${owe ? money(r.balanceDue) : refund ? money(-r.balanceDue) : '$0'}</div>
      <div>${owe ? 'You’re on track to <strong>owe</strong> when you file.' : refund ? 'You’re on track for a <strong>refund</strong>.' : 'You’re on track to break even.'}</div>
    </div>`;

    const summary = `<div class="card"><h3>Summary</h3><dl class="kv">
      <dt>Projected total tax</dt><dd>${money(f.totalTax)}</dd>
      <dt>Projected withholding</dt><dd>${money(r.payments.withholding)}</dd>
      ${r.payments.additionalMedicareWithheld ? `<dt>Additional Medicare withheld</dt><dd>${money(r.payments.additionalMedicareWithheld)}</dd>` : ''}
      ${r.payments.excessSocialSecurity ? `<dt>Excess Social Security credit</dt><dd>${money(r.payments.excessSocialSecurity)}</dd>` : ''}
      ${r.payments.estimatedTotal ? `<dt>Estimated payments</dt><dd>${money(r.payments.estimatedTotal)}</dd>` : ''}
      <dt class="total">${owe ? 'Balance due' : 'Refund'}</dt><dd class="total">${money(Math.abs(r.balanceDue))}</dd>
    </dl>
    <p class="note">Effective rate ${pct(r.effectiveRate)} of AGI · marginal rate on extra wages ${pct(r.marginal.total)}</p></div>`;

    // Safe harbor & fix
    const sh = r.safeHarbor;
    const shText = sh.requiredPrior === null
      ? `90% of this year’s tax (${money(sh.requiredCurrent)})`
      : `the smaller of 90% of this year’s tax (${money(sh.requiredCurrent)}) and ${Math.round(sh.priorPct * 100)}% of last year’s (${money(sh.requiredPrior)})`;
    const actionLine = (title, t) => {
      if (t.shortfall <= 0) return '';
      if (!t.perCheck) return `<div class="action"><div class="what">${title}</div><div class="amt">${money(t.shortfall)}</div><div class="what">No paychecks left in ${r.year} to withhold from — see the estimated payment option.</div></div>`;
      const pc = t.perCheck;
      return `<div class="action"><div class="what">${title}</div>
        <div class="amt">+${money(pc.amount)} per paycheck</div>
        <div class="what">Extra withholding on each of your ${pc.paychecks} remaining ${esc(pc.employer)} paycheck${pc.paychecks === 1 ? '' : 's'} (W-4 Step 4(c)) — ${money(t.shortfall)} total.</div>
        ${pc.fits ? '' : `<p class="warn">That’s more than the roughly ${money(pc.net)} take-home on each paycheck. Withhold what you can and pay the rest as an estimated payment.</p>`}
      </div>`;
    };
    const estDue = r.fix.estimatedPayment.nextDueDate;
    let fixCard;
    if (!owe) {
      fixCard = `<div class="card"><h3>What to do</h3><p>Nothing needed — your withholding covers your projected tax${refund ? ` with about ${money(-r.balanceDue)} to spare` : ''}.</p>
        ${refund && r.balanceDue < -2000 ? `<p class="note">A large refund means you over-withheld. You could lower withholding next year with a new W-4.</p>` : ''}</div>`;
    } else {
      fixCard = `<div class="card"><h3>What to do</h3>
        <p>Penalty safe harbor: ${sh.safe ? '<span class="badge good">Met</span>' : '<span class="badge bad">Not met</span>'}</p>
        <p class="note">To avoid an underpayment penalty, pay at least ${shText}${sh.underMinimum ? ', or owe less than $1,000 after withholding' : ''}.</p>
        ${actionLine('To avoid a penalty', r.fix.penalty)}
        ${r.fix.penalty.route === 'minimum' ? `<p class="note">This amount brings what you’d owe after withholding under $1,000, which avoids the penalty for less than reaching the safe-harbor amount. Only withholding counts for this, not estimated payments.</p>` : ''}
        ${actionLine('To break even (owe nothing)', r.fix.breakEven)}
        <p class="note"><strong>Why withholding beats an estimated payment late in the year:</strong> withholding counts as if it were paid evenly all year, so a December increase covers earlier quarters too. An estimated payment counts only from the day you pay it. Tax withheld from an IRA distribution or Roth conversion counts the same way as paycheck withholding, which helps if you have no paychecks left. Under age 59\u00bd, though, the withheld part of a conversion is treated as an early withdrawal.</p>
        ${estDue ? `<p class="note">Alternative: pay by ${niceDate(estDue)} with Form 1040-ES or IRS Direct Pay. It may not avoid a penalty for earlier quarters if you were behind then.</p>` : ''}
        <p class="note">If you raise withholding on your W-4 now, set it back in January so next year isn’t over-withheld.</p>
      </div>`;
    }

    // State
    const st = r.state;
    const stateCard = st ? `<div class="card"><h3>${esc(st.name)}</h3>
      ${st.provisional ? `<p class="warn">Provisional: ${esc(st.provisional)}</p>` : ''}
      <dl class="kv">${st.lines.map((l) => `<dt>${esc(l.label)}</dt><dd>${signed(l.value)}</dd>`).join('')}</dl>
      ${st.tax > 0 ? `<p class="warn">Set aside ${money(st.tax)} — due ${niceDate(st.dueDate)}. Nothing is withheld for this tax.</p>` : `<p class="note">No Washington tax projected. Washington has no tax on wages; it only taxes long-term capital gains above ${money(TP.params.states.WA[r.year]?.standardDeduction || 0)}.</p>`}
      <details class="more"><summary>Notes</summary><ul class="plain">${st.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>
    </div>` : '';

    // RSU check
    const rsuRows = r.rsu.filter((v) => v.source !== 'other-year');
    const rsuCard = rsuRows.length ? `<div class="card"><h3>RSU withholding check</h3>
      <div class="scroll-x"><table class="rsu"><thead><tr><th>Vest</th><th>Value</th><th>Withheld</th><th>At ${pct(r.marginal.incomeTax, 0)}</th><th>Short</th></tr></thead><tbody>
      ${rsuRows.map((v) => `<tr><td>${niceDate(v.date) || '—'}${v.counts ? ` <span class="badge warnb" title="Counts toward your balance">${v.source === 'equity' ? 'eq.' : 'proj.'}</span>` : ''}</td><td>${money(v.value)}</td><td>${money(v.withheld)} <span class="note">(${pct(v.withheldRate, 0)})</span></td><td>${money(v.taxAtMarginal)}</td><td class="${v.shortfall > 0 ? 'pos' : 'neg'}">${signed(v.shortfall)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="note">Employers withhold a flat ${pct(TP.params.federal[r.year].supplementalWithholding.rate, 0)} on vests. At your ${pct(r.marginal.incomeTax, 0)} marginal rate, each vest leaves a gap. Total: ${signed(rsuRows.reduce((a, v) => a + v.shortfall, 0))}.</p>
      <p class="note">This check is for information: the gap from vests already on your paystub is already reflected in the balance above, through your YTD withholding.</p>
    </div>` : '';

    // Breakdown
    const row = (label, v, cls = '') => `<dt class="${cls}">${label}</dt><dd class="${cls}">${signed(v)}</dd>`;
    const breakdown = `<div class="card"><h3>Breakdown</h3><dl class="kv">
      ${row('Wages', f.wages)}
      ${r.employers.length > 1 ? r.employers.map((e) => row(esc(e.label), e.fedWages, 'indent')).join('') : ''}
      ${f.interest ? row('Interest', f.interest) : ''}
      ${f.ordinaryDividends ? row('Dividends', f.ordinaryDividends) : ''}
      ${r.accounts.length > 1 && (f.interest || f.ordinaryDividends) ? r.accounts.filter((a) => a.interest || a.ordinaryDividends).map((a) => row(`${esc(a.label)}: interest + dividends`, a.interest + a.ordinaryDividends, 'indent')).join('') : ''}
      ${f.capitalGainIncluded ? row('Capital gains (net)', f.capitalGainIncluded) : ''}
      ${f.retirementIncome ? row('Roth conversions & retirement distributions (taxable)', f.retirementIncome) : ''}
      ${row('Adjusted gross income', f.agi, 'total')}
      ${row(f.useItemized ? 'Itemized deductions' : 'Standard deduction', -f.deduction)}
      ${f.charityForStandard ? row('Charitable (non-itemizer)', -f.charityForStandard) : ''}
      ${f.senior ? row('Senior deduction', -f.senior) : ''}
      ${f.overtime ? row('Overtime deduction', -f.overtime) : ''}
      ${f.tips ? row('Tips deduction', -f.tips) : ''}
      ${row('Taxable income', f.taxableIncome, 'total')}
      ${row(`Tax on ordinary income (top bracket ${pct(f.ordinaryBracketRate, 0)})`, f.ordinaryTax)}
      ${f.preferential ? row('Tax on qualified dividends & LT gains', f.preferentialTax) : ''}
      ${f.additionalMedicare ? row('Additional Medicare Tax (0.9%)', f.additionalMedicare) : ''}
      ${f.niit ? row('Net Investment Income Tax (3.8%)', f.niit) : ''}
      ${row('Total federal tax', f.totalTax, 'total')}
    </dl>
    ${f.lossCarryforward ? `<p class="note">Capital loss carried forward to next year: ${money(f.lossCarryforward)} (short-term ${money(f.lossCarryforwardShortTerm)}, long-term ${money(f.lossCarryforwardLongTerm)}). Enter these as next year’s carryovers.</p>` : ''}
    ${f.useItemized && f.itemizedReduction ? `<p class="note">Itemized deductions reduced by ${money(f.itemizedReduction)} (the 2/37 limit for the 37% bracket).</p>` : ''}
    <details class="more"><summary>Where the withholding comes from</summary><dl class="kv">
      ${r.employers.map((e) => e.kind === 'equity' ? `
        <dt>${esc(e.label)}: withheld on vests</dt><dd>${money(e.fedWithheld)}</dd>` : `
        <dt>${esc(e.label)}: withheld YTD</dt><dd>${money(e.ytd.fedWithheld)}</dd>
        <dt class="indent">+ ${e.remaining} regular paycheck${e.remaining === 1 ? '' : 's'}</dt><dd>${money(e.future.regularWithheld)}</dd>
        ${e.future.bonusWithheld ? `<dt class="indent">+ upcoming bonuses</dt><dd>${money(e.future.bonusWithheld)}</dd>` : ''}
        ${e.future.vestWithheld ? `<dt class="indent">+ upcoming RSU vests</dt><dd>${money(e.future.vestWithheld)}</dd>` : ''}`).join('')}
      ${r.retirementWithheld ? `<dt>Roth conversions & distributions</dt><dd>${money(r.retirementWithheld)}</dd>` : ''}
    </dl></details>
    </div>`;

    const confirmYear = r.undatedCheck
      ? `<button type="button" class="link" data-action="confirm-data-year">These are for ${r.year} — hide this note</button>`
      : '';
    const warnings = r.warnings.length ? `<div class="card"><h3>Check these</h3>${r.warnings.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}${confirmYear}</div>` : '';
    const sources = [...TP.params.federal[r.year].sources, ...((TP.params.states[state.state] || {})[r.year]?.sources || [])];
    const assumptions = `<div class="card"><h3>Assumptions</h3><ul class="plain">${r.assumptions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
      <details class="more"><summary>Sources for the tax figures</summary><ul class="plain">${sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a></li>`).join('')}</ul></details></div>`;

    resultsEl.innerHTML = headline + fixCard + summary + stateCard + rsuCard + breakdown + warnings + assumptions;
  }

  // ---------- Events ----------
  // Entries with no date of their own; see dataYear in TP.emptyInput.
  const UNDATED_PATH = /^(priorYear|espp|deductions)\.|^investments\.(accounts\.\d+\.(?!name$)|carryover)/;
  let pending = null;
  const scheduleResults = () => { clearTimeout(pending); pending = setTimeout(renderResults, 120); };

  form.addEventListener('input', (ev) => {
    const el = ev.target;
    const path = el.dataset && el.dataset.path;
    if (!path) return;
    let value = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.kind === 'number') value = Number(value);
    setPath(state, path, value);
    // Editing an undated entry with a year selected means it's now for that year.
    if (UNDATED_PATH.test(path)) state.dataYear = Number(state.taxYear);
    save();
    scheduleResults();
  });
  // Employer names label the vest table's employer selector: refresh it once the name is done.
  form.addEventListener('change', (ev) => {
    const path = ev.target.dataset && ev.target.dataset.path;
    if (path && /^employers\.\d+\.name$/.test(path) && state.employers.length > 1) renderInputs();
  });

  const actions = {
    'add-employer': () => state.employers.push(TP.newEmployer()),
    'add-equity': () => state.employers.push(TP.newEmployer('equity')),
    'add-vest-for': (i) => {
      const v = TP.newVest();
      v.employer = i;
      state.rsuVests.push(v);
      const sec = form.querySelector('#sec-rsu');
      if (sec) sec.open = true;
    },
    'remove-employer': (i) => {
      state.employers.splice(i, 1);
      state.rsuVests = state.rsuVests.filter((v) => Number(v.employer) !== i).map((v) => ({ ...v, employer: Number(v.employer) > i ? Number(v.employer) - 1 : Number(v.employer) }));
    },
    'add-bonus': (i) => state.employers[i].bonuses.push(TP.newBonus()),
    'remove-bonus': (i, j) => state.employers[i].bonuses.splice(j, 1),
    'add-vest': () => {
      const last = state.rsuVests[state.rsuVests.length - 1];
      const v = TP.newVest();
      if (last) { v.employer = last.employer; v.shares = last.shares; v.rate = last.rate; }
      state.rsuVests.push(v);
    },
    'remove-vest': (j) => state.rsuVests.splice(j, 1),
    'add-ret': () => state.retirement.push(TP.newRetirement()),
    'remove-ret': (j) => state.retirement.splice(j, 1),
    'add-account': () => state.investments.accounts.push(TP.newAccount()),
    'remove-account': (i) => state.investments.accounts.splice(i, 1),
    'add-sale': () => state.investments.sales.push(TP.newSale()),
    'remove-sale': (j) => state.investments.sales.splice(j, 1),
    'add-est': () => state.estimatedPayments.push(TP.newEstimatedPayment()),
    'remove-est': (j) => state.estimatedPayments.splice(j, 1),
    'confirm-data-year': () => { state.dataYear = Number(state.taxYear); },
    'load-example': () => {
      if (hasData() && !confirm('Replace what you’ve entered with the example?')) return false;
      state = normalize(TP.exampleInput());
    },
    reset: () => {
      if (!confirm('Clear everything you’ve entered? Export first if you want a copy.')) return false;
      state = normalize(null);
    },
    export: () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `tax-projection-${state.taxYear}-${TP.todayStr()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return false;
    },
    import: () => { document.getElementById('import-file').click(); return false; },
  };
  function hasData() { return JSON.stringify(state) !== JSON.stringify(normalize(null)); }

  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const fn = actions[btn.dataset.action];
    if (!fn) return;
    const args = (btn.dataset.args ?? '').split(',').filter((s) => s !== '').map(Number);
    if (fn(...args) === false) return;
    save();
    renderInputs();
    renderResults();
  });

  document.getElementById('import-file').addEventListener('change', async (ev) => {
    const file = ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || typeof data !== 'object' || !data.employers) throw new Error('This doesn’t look like a tax projection export.');
      state = normalize(data);
      save();
      renderInputs();
      renderResults();
    } catch (err) {
      alert(`Could not import: ${err.message}`);
    }
  });

  renderInputs();
  renderResults();
})();
