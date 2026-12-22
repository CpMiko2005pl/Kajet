#!/usr/bin/env bash
# Kopiuje Kajet.app z obrazu dmg tak jak użytkownik, uruchamia i sprawdza, czy program żyje i założył folder danych.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p test-wynik
dmg=$(ls wydanie/*.dmg | head -n 1)
work=$(mktemp -d)
mnt="$work/mnt"
hdiutil attach "$dmg" -nobrowse -readonly -mountpoint "$mnt"
trap 'hdiutil detach "$mnt" -quiet || true' EXIT
test -L "$mnt/Applications"
cp -R "$mnt/Kajet.app" "$work/"
hdiutil detach "$mnt" -quiet
trap - EXIT
app="$work/Kajet.app"
codesign --verify --deep --strict "$app"
/usr/libexec/PlistBuddy -c 'Print :NSMicrophoneUsageDescription' "$app/Contents/Info.plist"
test "$(lipo -archs "$app/Contents/MacOS/Kajet")" = "$(uname -m)"

dane="$work/dane"
log=test-wynik/kajet.log
KAJET_DANE="$dane" "$app/Contents/MacOS/Kajet" >"$log" 2>&1 &
pid=$!
gotowe=0
for _ in $(seq 1 60); do
  if [ -d "$dane" ] && [ -n "$(ls -A "$dane")" ]; then gotowe=1; break; fi
  kill -0 "$pid" 2>/dev/null || break
  sleep 1
done
sleep 6
screencapture -x "test-wynik/kajet-mac-$(uname -m).png" || true
if [ "$gotowe" != 1 ] || ! kill -0 "$pid" 2>/dev/null; then
  echo 'BŁĄD: Kajet nie wystartował'; cat "$log"; kill "$pid" 2>/dev/null || true; exit 1
fi
echo 'OK: Kajet działa, folder danych:'; ls -A "$dane"
kill "$pid"
wait "$pid" 2>/dev/null || true