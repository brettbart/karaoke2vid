# karaoke2vid

Batch-convert karaoke **CDG+MP3 zips** into **MP4 videos with scrolling lyrics**. Point it at a folder, hit **Start**, walk away — it grinds through hundreds or thousands of files, skips what's already done, logs failures, and keeps going.

![karaoke2vid main window](docs/screenshot.png)

Cross-platform (Windows / macOS / Linux), built on Electron, with **ffmpeg bundled** — no separate install, no PATH setup, no terminal.

## Download

| Platform | File | Description |
|---|---|---|
| **Windows** | [karaoke2vid-Setup-0.1.0.exe](https://github.com/brettbart/karaoke2vid/releases/download/v0.1.0/karaoke2vid-Setup-0.1.0.exe) | NSIS installer — run it, follow the wizard |
| **Linux** | [karaoke2vid-0.1.0.AppImage](https://github.com/brettbart/karaoke2vid/releases/download/v0.1.0/karaoke2vid-0.1.0.AppImage) | `chmod +x` it, then run — no install needed |

Checksums (SHA-256):

```
karaoke2vid-Setup-0.1.0.exe   315a247efe5cf694d198a45f6f92e7d7846ec84ecf206461ac42abbf0cddbf8d
karaoke2vid-0.1.0.AppImage    e4ef46c7a1ea395cbdef03409761fc913da36ad22b1b17fb65286597b432aa3b
```

macOS: not yet built — clone the source and run `npm run dist:mac` on a Mac.

## What it does

Karaoke tracks are distributed as `.zip` archives containing a `.cdg` file (the scrolling-lyrics graphics) and an `.mp3` (the audio). karaoke2vid muxes the two into one self-contained `.mp4` with the lyrics rendered as video — playable anywhere.

- **Batch, set-and-forget** — recursively finds every `.zip` (and loose `.cdg`+`.mp3` pair); no file-count limit.
- **Resume** — files whose output already exists are skipped, so a stopped run picks up where it left off.
- **N simultaneous jobs** (1–8) with a live progress bar, ETA, and a per-file error log that never halts the batch.
- **Audio: copy (default) or re-encode** — copy keeps the MP3 bit-exact and fast; re-encode to AAC for maximum player compatibility.
- **Colors** — keep the CDG's original palette, or remap to a custom 2-tone lyric + background color.
- **Resolution up to 4K** — 640×480 through 3840×2160.
- **Sync-safe** — if the CDG graphics end before the audio, the last lyric frame is held so the MP4 matches the full song length.

## Build from source

```bash
npm install
npm start           # run it
npm run dist:win    # Windows .exe (NSIS installer) — build on Windows
npm run dist:mac    # macOS .dmg — build on a Mac
npm run dist:linux  # Linux AppImage — build on Linux
```

Build on the target OS — `electron-builder` emits the installer for the platform it runs on, and `ffmpeg-static`/`ffprobe-static` fetch the matching ffmpeg/ffprobe binary during `npm install` (no Visual Studio or extra toolchain required).

## License

MIT — see [LICENSE](LICENSE).
