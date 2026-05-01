const {
  app, BrowserWindow, Tray, Menu, Notification,
  ipcMain, shell,
} = require('electron');
const path  = require('path');
const cron  = require('node-cron');
const fs    = require('fs');

const { fetchAllData } = require('./src/btcService');
const { scoreSignal  } = require('./src/signalEngine');

// Single-instance lock
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

// ── State ────────────────────────────────────────────────────────────────────
let tray           = null;
let dashboardWin   = null;
let latestData     = null;
let latestSignal   = null;
let isChecking     = false;

// ── Persistent paths (lazy — only valid after app ready) ─────────────────────
function configPath() { return path.join(app.getPath('userData'), 'config.json'); }
function statePath()  { return path.join(app.getPath('userData'), 'state.json');  }

function loadConfig() {
  try { return JSON.parse(fs.readFileSync(configPath(), 'utf8')); }
  catch { return { baseAmount: 300, strongAmount: 550, autoStart: true }; }
}

function saveConfig(cfg) {
  fs.writeFileSync(configPath(), JSON.stringify(cfg, null, 2));
  try { app.setLoginItemSettings({ openAtLogin: cfg.autoStart }); } catch {}
}

function hasNotifiedToday() {
  try {
    const { lastNotificationDate } = JSON.parse(fs.readFileSync(statePath(), 'utf8'));
    if (!lastNotificationDate) return false;
    return new Date(lastNotificationDate).toDateString() === new Date().toDateString();
  } catch { return false; }
}

function markNotifiedToday() {
  fs.writeFileSync(statePath(), JSON.stringify({ lastNotificationDate: new Date().toISOString() }));
}

// ── Dashboard window ─────────────────────────────────────────────────────────
function createDashboard() {
  dashboardWin = new BrowserWindow({
    width: 500, height: 720,
    minWidth: 440, minHeight: 600,
    title: 'BTC Advisor',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    backgroundColor: '#0d1117',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    show: false,
  });

  dashboardWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  dashboardWin.once('ready-to-show', () => dashboardWin.show());
  dashboardWin.on('closed', () => { dashboardWin = null; });

  // Open external links in the system browser, not Electron
  dashboardWin.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

function showDashboard() {
  if (dashboardWin && !dashboardWin.isDestroyed()) {
    dashboardWin.focus();
  } else {
    createDashboard();
  }
}

// ── Market check ─────────────────────────────────────────────────────────────
async function performCheck() {
  if (isChecking) return;
  isChecking = true;

  try {
    const cfg    = loadConfig();
    const data   = await fetchAllData();
    const signal = scoreSignal(data, cfg);

    latestData   = data;
    latestSignal = signal;

    const priceStr = data.price.toLocaleString('en-US', {
      style: 'currency', currency: 'USD', maximumFractionDigits: 0,
    });
    tray.setToolTip(`BTC Advisor\n${priceStr}  ·  ${signal.signal}`);

    if (signal.signal !== 'HOLD' && !hasNotifiedToday()) {
      sendNotification(data, signal, cfg);
      markNotifiedToday();
    }

    if (dashboardWin && !dashboardWin.isDestroyed()) {
      dashboardWin.webContents.send('market-update', { data, signal });
    }
  } catch (err) {
    console.error('[BTC Advisor] check failed:', err.message);
    tray.setToolTip('BTC Advisor\nData unavailable — will retry next hour');
  } finally {
    isChecking = false;
  }
}

function sendNotification(data, signal, cfg) {
  const amount   = signal.signal === 'STRONG BUY' ? cfg.strongAmount : cfg.baseAmount;
  const priceStr = data.price.toLocaleString('en-US', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0,
  });
  const topFactors = signal.factors.slice(0, 2).join(' · ');

  const n = new Notification({
    title: `₿ BTC ${signal.signal}`,
    body:  `${priceStr}  ·  RSI ${data.rsi?.toFixed(1) ?? 'N/A'}  ·  F&G ${data.fearGreed}\nConsider DCA: $${amount}\n${topFactors}`,
    icon:  path.join(__dirname, 'assets', 'icon.png'),
    urgency: 'normal',
  });

  n.on('click', () => shell.openExternal('https://www.binance.com/en/trade/BTC_USDT'));
  n.show();
}

// ── Tray ─────────────────────────────────────────────────────────────────────
function buildTrayMenu() {
  const cfg = loadConfig();
  return Menu.buildFromTemplate([
    { label: 'Show Dashboard', click: showDashboard },
    { label: 'Check Now',      click: () => performCheck() },
    { type: 'separator' },
    {
      label: 'Auto-start with Windows',
      type:  'checkbox',
      checked: cfg.autoStart,
      click(item) {
        const c = loadConfig();
        c.autoStart = item.checked;
        saveConfig(c);
      },
    },
    { type: 'separator' },
    { label: 'Quit BTC Advisor', click: () => app.quit() },
  ]);
}

function createTray() {
  tray = new Tray(path.join(__dirname, 'assets', 'icon.png'));
  tray.setToolTip('BTC Advisor · Starting…');
  tray.setContextMenu(buildTrayMenu());
  tray.on('double-click', showDashboard);

  // Rebuild menu on right-click so the checkbox reflects current config
  tray.on('right-click', () => tray.setContextMenu(buildTrayMenu()));
}

// ── IPC handlers ─────────────────────────────────────────────────────────────
ipcMain.handle('get-market-data', () => ({ data: latestData, signal: latestSignal }));
ipcMain.handle('get-config',      ()      => loadConfig());
ipcMain.handle('update-config',   (_, c)  => { saveConfig(c); return { ok: true }; });
ipcMain.handle('open-binance',    ()      => shell.openExternal('https://www.binance.com/en/trade/BTC_USDT'));
ipcMain.handle('check-now',       async () => {
  await performCheck();
  return { data: latestData, signal: latestSignal };
});

// ── App lifecycle ─────────────────────────────────────────────────────────────
app.setAppUserModelId('com.btcadvisor.app'); // required for Windows toast notifications

app.whenReady().then(async () => {
  const cfg = loadConfig();
  try { app.setLoginItemSettings({ openAtLogin: cfg.autoStart }); } catch {}

  createTray();
  await performCheck();

  // Check at the top of every hour
  cron.schedule('0 * * * *', performCheck);
});

// Bring dashboard to front if a second instance is launched
app.on('second-instance', showDashboard);

// Keep running in the tray when all windows are closed
app.on('window-all-closed', () => { /* intentional no-op */ });
