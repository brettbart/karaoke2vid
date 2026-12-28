// Linux AppImages mount read-only, so Chromium's setuid sandbox helper can't be
// setuid-root there and Chromium aborts at startup ("SUID sandbox helper ... not
// configured correctly"). This MUST be set before require('electron') — the setuid
// check runs during Chromium's C++ init, before main.js's appendSwitch can take effect.
if (process.platform === 'linux') {
  process.env.ELECTRON_DISABLE_SANDBOX = '1';
}

const fs = require('fs');
const path = require('path');
const os = require('os');

// Packaged GUI apps show no console on Windows, so any startup error vanishes.
// Log it to a file so it's diagnosable.
const LOGFILE = path.join(os.homedir(), '.karaoke2vid-error.log');
function log(msg) {
  try { fs.appendFileSync(LOGFILE, `${new Date().toISOString()} ${msg}\n`); } catch (e) { /* ignore */ }
}
process.on('uncaughtException', (err) => log(`UNCAUGHT: ${err && err.stack ? err.stack : err}`));
process.on('unhandledRejection', (r) => log(`UNHANDLED_REJECTION: ${r && r.stack ? r.stack : r}`));
log('=== karaoke2vid main.js started ===');

const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const { init, scan, convert, outNameFor } = require('./converter');

// No 3D/video rendering here — hardware acceleration only invites GPU crashes
// (especially inside VMs), so disable it.
app.disableHardwareAcceleration();

// Belt-and-suspenders on top of the env var above (harmless elsewhere).
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('no-sandbox');
  app.commandLine.appendSwitch('disable-setuid-sandbox');
}

let win = null;
let running = false;
let cancelFlag = false;

function createWindow() {
  win = new BrowserWindow({
    width: 920,
    height: 700,
    title: 'karaoke2vid',
    backgroundColor: '#16181d',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.webContents.on('did-fail-load', (_e, code, desc) => log(`DID_FAIL_LOAD: ${code} ${desc}`));
  win.loadFile('index.html');
  log('window created, loading index.html');
}

app.whenReady().then(() => {
  log('app ready');
  try {
    init();
    log('init() ok');
  } catch (err) {
    log(`INIT FAILED: ${err.message}`);
    dialog.showErrorBox('karaoke2vid', `ffmpeg/ffprobe failed to load:\n${err.message}`);
  }
  // No menu bar on Windows/Linux (keep the app menu on macOS for copy/paste/quit).
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('pick-dir', async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openDirectory'],
    defaultPath: app.getPath('downloads'),
  });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.on('start', async (_e, cfg) => {
  if (running) return;
  running = true;
  cancelFlag = false;

  const { inputDir, outputDir, parallelism, width, height, audioMode, colors } = cfg;
  const send = (channel, data) => {
    if (win && !win.isDestroyed()) win.webContents.send(channel, data);
  };

  try {
    fs.mkdirSync(outputDir, { recursive: true });

    // Scan + resume: skip files whose output already exists (non-zero size).
    let queue = scan(inputDir).map((j) => ({ ...j, outName: outNameFor(j) }));
    let skipped = 0;
    queue = queue.filter((j) => {
      const out = path.join(outputDir, j.outName);
      if (fs.existsSync(out) && fs.statSync(out).size > 0) {
        skipped++;
        return false;
      }
      return true;
    });

    const total = queue.length + skipped;
    let done = 0;
    let failed = 0;
    let currentName = '';
    const recent = []; // completion wall-times for ETA

    send('progress', { total, done, failed, skipped, current: '', eta: null, running: true });

    // Worker pool over a shared index.
    let idx = 0;
    let active = 0;
    await new Promise((resolve) => {
      const pump = () => {
        while (active < parallelism && idx < queue.length && !cancelFlag) {
          const job = queue[idx++];
          currentName = job.name;
          active++;
          convert(job, outputDir, { width, height, audioMode, colors }).then((r) => {
            active--;
            recent.push(Date.now());
            if (recent.length > 30) recent.shift();
            if (r.status === 'done') done++;
            else {
              failed++;
              send('error', { name: job.outName, error: r.error });
            }
            const remaining = queue.length - idx - active;
            let eta = null;
            if (recent.length >= 2) {
              const avg = (recent[recent.length - 1] - recent[0]) / (recent.length - 1) / 1000;
              eta = avg * remaining;
            }
            send('progress', { total, done, failed, skipped, current: currentName, eta, running: true });
            pump();
          });
        }
        if (active === 0 && (idx >= queue.length || cancelFlag)) resolve();
      };
      pump();
    });

    send('done', { total, done, failed, skipped, cancelled: cancelFlag });
  } catch (err) {
    send('error', { name: '', error: err.message });
    send('done', { total: 0, done: 0, failed: 0, skipped: 0, cancelled: false });
  } finally {
    running = false;
  }
});

ipcMain.on('cancel', () => {
  cancelFlag = true;
});
