const $ = (id) => document.getElementById(id);

const log = $('log');
function addLog(msg, cls) {
  const div = document.createElement('div');
  div.className = cls || 'muted';
  div.textContent = msg;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
}

function fmtEta(sec) {
  if (sec == null) return '–';
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

$('pickInput').addEventListener('click', async () => {
  const d = await window.api.pickDir();
  if (d) $('input').value = d;
});
$('pickOutput').addEventListener('click', async () => {
  const d = await window.api.pickDir();
  if (d) $('output').value = d;
});

$('colormode').addEventListener('change', () => {
  $('colorpickers').style.display = $('colormode').value === 'custom' ? '' : 'none';
});

$('start').addEventListener('click', () => {
  const inputDir = $('input').value.trim();
  const outputDir = $('output').value.trim();
  if (!inputDir || !outputDir) {
    addLog('Pick an input and output folder first.', 'err');
    return;
  }
  const [width, height] = $('res').value.split('x').map(Number);
  const parallelism = Number($('par').value);
  const audioMode = $('audio').value;
  const colors =
    $('colormode').value === 'custom'
      ? { mode: 'custom', lyric: $('lyriccolor').value, background: $('bgcolor').value }
      : { mode: 'original' };

  log.innerHTML = '';
  addLog(`Starting: ${inputDir}`, 'muted');
  addLog(`Output: ${outputDir}`, 'muted');
  $('start').disabled = true;
  $('cancel').disabled = false;
  window.api.start({ inputDir, outputDir, parallelism, width, height, audioMode, colors });
});

$('cancel').addEventListener('click', () => window.api.cancel());

window.api.onProgress((d) => {
  const { total, done, failed, skipped, current, eta } = d;
  $('total').textContent = total;
  $('done').textContent = done;
  $('failed').textContent = failed;
  $('skipped').textContent = skipped;
  $('remaining').textContent = Math.max(0, total - done - failed - skipped);
  $('eta').textContent = fmtEta(eta);
  $('current').textContent = current ? `Converting: ${current}` : '\u00a0';
  const pct = total ? Math.round(((done + failed + skipped) / total) * 100) : 0;
  $('bar').style.width = pct + '%';
});

window.api.onError((d) => {
  addLog(`FAILED ${d.name}: ${d.error}`, 'err');
});

window.api.onDone((d) => {
  $('start').disabled = false;
  $('cancel').disabled = true;
  $('current').textContent = '\u00a0';
  addLog(
    `Done. ${d.done} converted, ${d.failed} failed, ${d.skipped} skipped${d.cancelled ? ' (cancelled)' : ''}.`,
    d.failed ? 'err' : 'done'
  );
});
