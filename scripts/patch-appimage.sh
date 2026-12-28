#!/bin/bash
# Fixes the Linux AppImage so it launches WITHOUT --no-sandbox.
# Electron AppImages mount read-only, so chrome-sandbox can't be setuid-root and
# Chromium aborts at startup ("SUID sandbox helper ... not configured correctly").
# app.commandLine.appendSwitch / process.env in main.js are too late — the setuid
# check runs in Chromium's C++ init before main.js loads. The fix is to inject
# ELECTRON_DISABLE_SANDBOX=1 into the AppRun BEFORE the binary is exec'd, then repack.
set -e
cd "$(dirname "$0")/.."
APPIMG="dist/karaoke2vid-0.1.0.AppImage"
[ -f "$APPIMG" ] || { echo "no $APPIMG — run 'npm run dist:linux' first"; exit 1; }

TOOL="$(command -v appimagetool || true)"
if [ -z "$TOOL" ]; then
  TOOL="/tmp/appimagetool.AppImage"
  [ -f "$TOOL" ] || curl -sL -o "$TOOL" "https://github.com/AppImage/AppImageKit/releases/download/continuous/appimagetool-x86_64.AppImage"
  chmod +x "$TOOL"
  RUN="$TOOL --appimage-extract-and-run"
else
  RUN="$TOOL"
fi

cd dist
rm -rf squashfs-root
./karaoke2vid-0.1.0.AppImage --appimage-extract >/dev/null 2>&1
if ! grep -q ELECTRON_DISABLE_SANDBOX squashfs-root/AppRun; then
  sed -i 's|^BIN="$APPDIR/karaoke2vid"$|BIN="$APPDIR/karaoke2vid"\n\nexport ELECTRON_DISABLE_SANDBOX=1|' squashfs-root/AppRun
fi
ARCH=x86_64 $RUN squashfs-root karaoke2vid-0.1.0.AppImage
rm -rf squashfs-root
echo "done: dist/karaoke2vid-0.1.0.AppImage (launches without --no-sandbox)"
