(function(){

  // Since sql/127 amounts are stored in Kenyan shillings (app_config
  // 'currency' = 'KES', sql/126): they're shown as they are, the USD/KES
  // switch hides itself and rate() is 1, so code that turns an amount into
  // shillings (M-Pesa) leaves it alone. Before that, amounts were US
  // dollars and this module only changed how they're shown. A USD/KES switch sits wherever money is shown (Shop,
  // Billing, Reports, Users, the coach dashboard, sign-up); any of them
  // flips every amount rendered through BNB_CURRENCY.html() to its Kenyan
  // shilling
  // equivalent. The rate comes from open.er-api.com once a day (no key,
  // no user data sent), cached in localStorage; if that fails it keeps the
  // last good rate, or DEFAULT_RATE if it has never had one.
  const MODE_KEY = 'bnb-currency-v1';
  const RATE_KEY = 'bnb-kes-rate-v1';
  const RATE_URL = 'https://open.er-api.com/v6/latest/USD';
  const DEFAULT_RATE = 129;
  const DAY_MS = 24 * 60 * 60 * 1000;

  function read(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  function write(k, v){ try { localStorage.setItem(k, v); } catch(e){} }

  let mode = read(MODE_KEY) === 'KES' ? 'KES' : 'USD';
  // What amounts are stored in; cached so the first paint is right.
  const BASE_KEY = 'bnb-currency-base';
  let base = read(BASE_KEY) === 'KES' ? 'KES' : 'USD';
  let rate = DEFAULT_RATE, rateAt = 0;
  try {
    const c = JSON.parse(read(RATE_KEY) || 'null');
    if (c && c.rate > 0){ rate = c.rate; rateAt = c.at || 0; }
  } catch(e){}

  // What's actually shown: always USD while Admin > Switchboard has the
  // switch turned off (js/bells-n-barz-features.js).
  function shown(){
    if (base === 'KES') return 'KES';
    return (window.BNB_FEATURES && !window.BNB_FEATURES.on('currency-switch')) ? 'USD' : mode;
  }

  // Plain text, for textContent / summaries. opts.short drops a trailing
  // ".00" on dollar amounts (the Shop's style). Shillings are always whole.
  function format(usd, opts){
    const n = Number(usd) || 0;
    const sign = n < 0 ? '-' : '';
    if (base === 'KES') return sign + 'KSh ' + Math.round(Math.abs(n)).toLocaleString('en-US');
    if (shown() === 'KES') return sign + 'KSh ' + Math.round(Math.abs(n) * rate).toLocaleString('en-US');
    let s = Math.abs(n).toFixed(2);
    if (opts && opts.short) s = s.replace(/\.00$/, '');
    return sign + '$' + s;
  }
  // Dollars always, plus the shilling figure when KES is on — for staff
  // forms where the amount typed in is in USD.
  function formatUsd(usd){
    const n = Number(usd) || 0;
    if (base === 'KES') return format(n);
    const d = (n < 0 ? '-' : '') + '$' + Math.abs(n).toFixed(2);
    return shown() === 'KES' ? d + ' (≈ ' + format(n) + ')' : d;
  }
  // HTML, for innerHTML. Tagged with the dollar amount so a currency
  // switch can re-label it in place without the owning module re-rendering.
  function html(usd, opts){
    const n = Number(usd) || 0;
    return '<span data-usd="' + n + '"' + (opts && opts.short ? ' data-usd-short="1"' : '') + '>' + format(n, opts) + '</span>';
  }

  function rateLabel(){
    const when = rateAt ? ' (updated ' + new Date(rateAt).toLocaleDateString(undefined, { day:'numeric', month:'short' }) + ')' : ' (approximate)';
    return '1 USD ≈ ' + rate.toFixed(2) + ' KES' + when;
  }

  // The switch's markup, for screens that render it from JS. Static ones
  // in the page use the same markup; all of them stay in step.
  function switchHtml(extraClass){
    const btn = c => '<button type="button" data-cur="' + c + '"' + (c === mode ? ' class="active" aria-pressed="true"' : ' aria-pressed="false"') + '>' + c + '</button>';
    return '<div class="cur-switch' + (extraClass ? ' ' + extraClass : '') + '" data-feature="currency-switch" role="group" aria-label="Show prices in" title="' +
      ('Prices are in US dollars. ' + rateLabel()).replace(/"/g, '&quot;') + '">' + btn('USD') + btn('KES') + '</div>';
  }

  function refresh(){
    document.documentElement.classList.toggle('bnb-ksh', base === 'KES');
    // Labels that name the currency an amount is typed in ("Amount (USD)").
    document.querySelectorAll('[data-cur-label]').forEach(el => { el.textContent = el.dataset.curLabel.replace('{cur}', base === 'KES' ? 'KSh' : 'USD'); });
    document.querySelectorAll('[data-reg-fee]').forEach(el => { el.textContent = base === 'KES' ? 'KSh 50' : format(0.5); });
    document.querySelectorAll('[data-usd]').forEach(el => {
      el.textContent = format(el.dataset.usd, { short: el.dataset.usdShort === '1' });
    });
    document.querySelectorAll('.cur-switch button[data-cur]').forEach(b => {
      const on = b.dataset.cur === mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.querySelectorAll('.cur-switch').forEach(sw => { sw.title = 'Prices are in US dollars. ' + rateLabel(); });
    // For amounts shown as plain text (open panels, order totals).
    document.dispatchEvent(new CustomEvent('bnb-currency-change', { detail: { mode: shown(), rate } }));
  }

  function setMode(m){
    mode = m === 'KES' ? 'KES' : 'USD';
    write(MODE_KEY, mode);
    refresh();
  }

  // The stored currency, from app_config (sql/126).
  async function fetchBase(){
    if (typeof bnbClient === 'undefined') return;
    try {
      const { data, error } = await bnbClient.from('app_config').select('value').eq('key', 'currency').maybeSingle();
      if (error || !data) return;   // not set up yet, or offline: keep what we had
      const b = data.value === 'KES' ? 'KES' : 'USD';
      if (b !== base){ base = b; write(BASE_KEY, b); refresh(); }
    } catch(e){ /* offline: keep the cached one */ }
  }

  async function fetchRate(){
    if (base === 'KES') return;
    if (rateAt && Date.now() - rateAt < DAY_MS) return;
    try {
      const res = await fetch(RATE_URL);
      const data = await res.json();
      const kes = data && data.result === 'success' && data.rates && Number(data.rates.KES);
      if (!(kes > 0)) return;
      rate = kes;
      rateAt = Date.now();
      write(RATE_KEY, JSON.stringify({ rate, at: rateAt }));
      refresh();
    } catch(e){
      console.warn('KES rate fetch failed — using ' + rate, e);
    }
  }

  window.BNB_CURRENCY = {
    format, formatUsd, html, setMode, switchHtml,
    mode(){ return shown(); },
    rate(){ return base === 'KES' ? 1 : rate; },
    base(){ return base; }
  };

  // One listener for every switch, including ones rendered later.
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.cur-switch button[data-cur]');
    if (b) setMode(b.dataset.cur);
  });
  document.addEventListener('bnb-features-change', refresh);
  refresh();
  fetchBase().then(fetchRate);
})();
