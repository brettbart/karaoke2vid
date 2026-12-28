# karaoke2vid

Batch-convert karaoke **CDG+MP3 zips** into **MP4 videos with scrolling lyrics**.
Point it at a folder, hit Start, walk away — it grinds through hundreds or
thousands of files, skips what's already done, logs failures, and keeps going.

Cross-platform (Windows / macOS / Linux), built on Electron, with **ffmpeg
bundled** — no separate install needed.

## Run from source

```bash
npm install
npm start
```

## Build installers

```bash
npm run dist:win     # Windows .exe (NSIS installer)
npm run dist:mac     # macOS .dmg
npm run dist:linux   # Linux AppImage
```

Build on the target OS (or a VM) — `electron-builder` produces the installer for
the platform it runs on, and `ffmpeg-static`/`ffprobe-static` fetch the matching
binary during `npm install`.

## How it works

- Scans the input folder recursively for `.zip` (and loose `.cdg`+`.mp3` pairs).
- For each: extracts, finds the `.cdg` + `.mp3`, and runs ffmpeg to render the CDG
  lyrics graphics + mux the audio into one MP4.
- Output is a 4:3 1280×960 MP4 by default (configurable in the UI).
- **Audio**: copy the MP3 as-is (`-c:a copy`, fast + lossless, the default) or re-encode to AAC.
- **Colors**: keep the CDG's original palette, or remap to a custom 2-tone lyric + background color.
- **Resume**: files whose output `.mp4` already exists are skipped, so a stopped
  run picks up where it left off.
- **N simultaneous jobs** (1–8), progress bar + ETA + running error log.
- If the CDG graphics end before the audio, the last lyric frame is held so the
  MP4 matches the full song length.

## License

MIT — see LICENSE.
