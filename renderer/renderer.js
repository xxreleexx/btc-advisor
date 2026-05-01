const api = window.btcAdvisor;

let currentConfig = {};
let checking = false;

// ── Formatters ────────────────────────────────────────────────────────────────
function fmtUSD(n) {
  return n.toLocaleString('en-US', { style:'currency', currency:'USD', maximumFractionDigits:0 });
}
function fmtPct(n) {
  return (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
}
function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString('en-US', { hour:'2-digit', minute:'2-digit' });
}

function rsiLabel(v) {
  if (v < 30) return 'Oversold';
  if (v < 45) return 'Below Mid';
  if (v < 55) return 'Neutral';
  if (v < 70) return 'Above Mid';
  return 'Overbought';
}
function rsiClass(v) {
  if (v < 35) return 'oversold';
  if (v > 65) return 'overbought';
  return 'neutral';
}

// ── Dashboard update ──────────────────────────────────────────────────────────
function render({ data, signal }) {
  if (!data) return;

  // Price
  document.getElementById('btcPrice').textContent    = fmtUSD(data.price);
  document.getElementById('lastUpdated').textContent = `Last updated: ${fmtTime(data.timestamp)}`;

  // 24h
  const c24 = document.getElementById('change24h');
  c24.textContent = fmtPct(data.change24h);
  c24.className   = 'metric-value ' + (data.change24h >= 0 ? 'positive' : 'negative');
  document.getElementById('change24hSub').textContent = data.change24h < 0 ? 'Dip' : 'Rise';

  // 7d
  const c7 = document.getElementById('change7d');
  c7.textContent = fmtPct(data.change7d);
  c7.className   = 'metric-value ' + (data.change7d >= 0 ? 'positive' : 'negative');
  document.getElementById('change7dSub').textContent = data.change7d < 0 ? 'Pullback' : 'Growth';

  // RSI
  if (data.rsi != null) {
    const rsiEl = document.getElementById('rsiValue');
    rsiEl.textContent = data.rsi.toFixed(1);
    rsiEl.className   = 'metric-value ' + rsiClass(data.rsi);
    document.getElementById('rsiSub').textContent = rsiLabel(data.rsi);
  }

  // Fear & Greed
  document.getElementById('fngFill').style.width    = `${data.fearGreed}%`;
  document.getElementById('fngNum').textContent     = `${data.fearGreed}/100`;
  const fngLabelEl = document.getElementById('fngLabel');
  fngLabelEl.textContent = data.fearGreedLabel;
  fngLabelEl.style.color = data.fearGreed < 25 ? 'var(--red)'
                         : data.fearGreed < 45 ? 'var(--yellow)'
                         : data.fearGreed < 75 ? 'var(--green)'
                         : '#238636';

  // Signal
  if (signal) {
    const cssKey = signal.signal.toLowerCase().replace(' ', '-');
    const sec    = document.getElementById('signalSection');
    sec.className = `card signal-section ${cssKey}`;

    const badge = document.getElementById('signalBadge');
    badge.textContent = signal.signal;
    badge.className   = `signal-badge ${cssKey}`;

    const dcaStr = signal.amount > 0 ? ` · DCA: $${signal.amount}` : '';
    document.getElementById('signalMeta').textContent =
      `Score: ${signal.score} / ${signal.maxScore}${dcaStr}`;

    const list = document.getElementById('factorList');
    list.innerHTML = '';
    const items = signal.factors.length
      ? signal.factors
      : ['No strong buy conditions at this time'];
    items.forEach(f => {
      const li = document.createElement('li');
      li.textContent = f;
      list.appendChild(li);
    });
  }

  // Highlight today in buy-day grid
  const today = new Date().getDay();
  document.querySelectorAll('.day').forEach(el => {
    el.classList.toggle('today', parseInt(el.dataset.day) === today);
  });
}

// ── Config ────────────────────────────────────────────────────────────────────
function applyConfig(cfg) {
  currentConfig = cfg;
  document.getElementById('baseAmount').value   = cfg.baseAmount;
  document.getElementById('strongAmount').value = cfg.strongAmount;
  document.getElementById('autoStart').checked  = cfg.autoStart;
}

// ── Boot ──────────────────────────────────────────────────────────────────────
async function init() {
  const [cfg, snapshot] = await Promise.all([api.getConfig(), api.getMarketData()]);
  applyConfig(cfg);
  if (snapshot.data) render(snapshot);

  // Live updates pushed from main process
  api.onMarketUpdate(payload => render(payload));
}

// ── Events ────────────────────────────────────────────────────────────────────
document.getElementById('btnBinance').addEventListener('click', () => api.openBinance());

document.getElementById('btnCheck').addEventListener('click', async () => {
  if (checking) return;
  checking = true;
  const btn = document.getElementById('btnCheck');
  btn.textContent = 'Checking…';
  btn.disabled    = true;
  try {
    const result = await api.checkNow();
    if (result.data) render(result);
  } finally {
    checking = false;
    btn.textContent = 'Check Now';
    btn.disabled    = false;
  }
});

document.getElementById('btnSave').addEventListener('click', async () => {
  const cfg = {
    baseAmount:   parseInt(document.getElementById('baseAmount').value,   10) || 300,
    strongAmount: parseInt(document.getElementById('strongAmount').value, 10) || 550,
    autoStart:    document.getElementById('autoStart').checked,
  };
  await api.updateConfig(cfg);
  currentConfig = cfg;
  const btn = document.getElementById('btnSave');
  btn.textContent = 'Saved ✓';
  setTimeout(() => { btn.textContent = 'Save Settings'; }, 2000);
});

document.getElementById('autoStart').addEventListener('change', async () => {
  const cfg = { ...currentConfig, autoStart: document.getElementById('autoStart').checked };
  await api.updateConfig(cfg);
  currentConfig = cfg;
});

init();
