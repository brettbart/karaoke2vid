// Core conversion: karaoke zip (.mp3+.cdg) or loose .cdg/.mp3 pair -> MP4 with lyrics.
// Pure Node (no Electron imports) so it can be tested standalone.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const AdmZip = require('adm-zip');

let ffmpegPath, ffprobePath;

function init() {
  ffmpegPath = require('ffmpeg-static');
  ffprobePath = require('ffprobe-static').path;
  // In a packaged Electron app, native binaries are unpacked from the asar into
  // app.asar.unpacked/, but ffmpeg-static/ffprobe-static resolve __dirname inside
  // app.asar itself, which child_process.spawn cannot execute. Rewrite the path.
  const unpack = (p) => (p && p.includes('app.asar') ? p.replace('app.asar', 'app.asar.unpacked') : p);
  ffmpegPath = unpack(ffmpegPath);
  ffprobePath = unpack(ffprobePath);
  if (!ffmpegPath || !ffprobePath || !fs.existsSync(ffmpegPath) || !fs.existsSync(ffprobePath)) {
    throw new Error('ffmpeg/ffprobe binaries missing:\n  ' + ffmpegPath + '\n  ' + ffprobePath);
  }
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args);
    let stderr = '';
    p.stderr.on('data', (d) => {
      stderr += d.toString();
      if (stderr.length > 8192) stderr = stderr.slice(-8192);
    });
    p.on('error', reject);
    p.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim().slice(-1500) || `exit code ${code}`));
    });
  });
}

function ffprobeDuration(file) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffprobePath, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
    let out = '';
    p.stdout.on('data', (d) => (out += d.toString()));
    p.on('error', reject);
    p.on('close', (code) => {
      if (code === 0) resolve(parseFloat(out.trim()));
      else reject(new Error('ffprobe failed to read duration'));
    });
  });
}

function findFirst(dir, ext) {
  const lower = ext.toLowerCase();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) {
        const r = walk(full);
        if (r) return r;
      } else if (e.name.toLowerCase().endsWith(lower)) {
        return full;
      }
    }
    return null;
  };
  return walk(dir);
}

// Recursively find all .zip and .cdg inputs under a directory.
function scan(inputDir) {
  const jobs = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.toLowerCase().endsWith('.zip')) {
        jobs.push({ kind: 'zip', name: e.name, zip: full });
      } else if (e.name.toLowerCase().endsWith('.cdg')) {
        jobs.push({ kind: 'cdg', name: e.name, cdg: full });
      }
    }
  };
  walk(inputDir);
  return jobs;
}

function outNameFor(job) {
  return path.parse(job.name).name + '.mp4';
}

// "#rrggbb" -> [r,g,b]; null if invalid.
function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Optional 2-tone remap: grayscale, then luma > 128 -> lyric color, else background.
// Returns a filter-chain fragment (no leading/trailing comma) or ''.
function colorChain(colors) {
  if (!colors || colors.mode !== 'custom') return '';
  const lyric = hexToRgb(colors.lyric);
  const bg = hexToRgb(colors.background);
  if (!lyric || !bg) return '';
  const [lyR, lyG, lyB] = lyric;
  const [bgR, bgG, bgB] = bg;
  return (
    `format=gray,format=rgb24,` +
    `lutrgb=r='if(lt(val,128),${bgR},${lyR})':g='if(lt(val,128),${bgG},${lyG})':b='if(lt(val,128),${bgB},${lyB})'`
  );
}

async function convert(job, outDir, opts = {}) {
  const W = opts.width || 1280;
  const H = opts.height || 960;
  const FPS = opts.fps || 25;
  const audioMode = opts.audioMode === 'aac' ? 'aac' : 'copy'; // default: copy (no re-encode)
  const color = colorChain(opts.colors);
  const outPath = path.join(outDir, outNameFor(job));
  fs.mkdirSync(outDir, { recursive: true });

  let cdg, mp3, tmpDir = null;
  try {
    if (job.kind === 'zip') {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'k2v-'));
      new AdmZip(job.zip).extractAllTo(tmpDir, true);
      cdg = findFirst(tmpDir, '.cdg');
      mp3 = findFirst(tmpDir, '.mp3');
    } else {
      cdg = job.cdg;
      mp3 = path.join(path.dirname(job.cdg), path.parse(job.cdg).name + '.mp3');
    }
    if (!cdg || !fs.existsSync(cdg)) throw new Error('no .cdg file found');
    if (!mp3 || !fs.existsSync(mp3)) throw new Error('no .mp3 file found');

    const dMp3 = await ffprobeDuration(mp3);
    const dCdg = fs.statSync(cdg).size / 7200; // 300 packets/s x 24 bytes
    const base = `scale=${W}:${H}:flags=lanczos,fps=${FPS}`;
    const chain = color ? `${base},${color}` : base;
    const audio = ['-c:a', audioMode];

    if (dCdg >= dMp3 - 0.5) {
      // graphics run (near-)full song length -> cut to the audio
      await run(ffmpegPath, [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-i', cdg, '-i', mp3,
        '-filter_complex', `[0:v]${chain},format=yuv420p[v]`,
        '-map', '[v]', '-map', '1:a',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', ...audio,
        '-shortest', outPath,
      ]);
    } else {
      // graphics end early -> hold the last lyric frame for the rest of the song
      const pad = (dMp3 - dCdg).toFixed(3);
      await run(ffmpegPath, [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-i', cdg, '-i', mp3,
        '-filter_complex', `[0:v]${chain},tpad=stop_mode=clone:stop_duration=${pad},format=yuv420p[v]`,
        '-map', '[v]', '-map', '1:a',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', ...audio,
        '-t', String(dMp3), outPath,
      ]);
    }
    return { status: 'done', out: outPath };
  } catch (err) {
    return { status: 'failed', error: err.message };
  } finally {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

module.exports = { init, scan, convert, outNameFor };
