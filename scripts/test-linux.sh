#!/usr/bin/env bash
# Instaluje zbudowany pakiet .deb, uruchamia go pod Xvfb i sprawdza, czy program żyje i założył folder danych.
# Potem to samo z plikiem AppImage. Wymaga sudo (runner GitHuba z Ubuntu).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p test-wynik
deb=$(ls "$PWD"/wydanie/*.deb)
appimage=$(ls "$PWD"/wydanie/*.AppImage)
test "$(dpkg-deb -f "$deb" Architecture)" = amd64
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "$deb" xvfb xauth
pulpit=$(dpkg -L kajet | grep -E '/applications/[^/]+\.desktop$')
grep -q '^Categories=.*Office' "$pulpit"
command -v kajet

sprawdz() { # nazwa, polecenie...
  local nazwa=$1; shift
  local dane log pid zyje=0
  dane=$(mktemp -d)/kajet; log="test-wynik/$nazwa.log"
  KAJET_DANE="$dane" setsid xvfb-run -a "$@" >"$log" 2>&1 &
  pid=$!
  for _ in $(seq 1 40); do
    if [ -d "$dane" ] && [ -n "$(ls -A "$dane")" ]; then zyje=1; break; fi
    kill -0 "$pid" 2>/dev/null || break
    sleep 1
  done
  sleep 6
  if [ "$zyje" != 1 ] || ! kill -0 "$pid" 2>/dev/null; then
    echo "BŁĄD: $nazwa nie wystartował"; cat "$log"; kill -- "-$pid" 2>/dev/null || true; exit 1
  fi
  echo "OK: $nazwa działa, folder danych:"; ls -A "$dane"
  kill -- "-$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
}

sprawdz deb kajet --disable-gpu
chmod +x "$appimage"
sprawdz appimage "$appimage" --appimage-extract-and-run --disable-gpu