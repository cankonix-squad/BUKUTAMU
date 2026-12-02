#!/usr/bin/env sh
# Membangun ktp-agent.exe untuk kiosk Windows 11 (64-bit) beserta skrip pemasangnya.
# -H=windowsgui: berjalan tanpa jendela konsol; log ditulis ke KTP_AGENT_LOG.
set -eu
cd "$(dirname "$0")/.."
out=dist/ktp-agent-windows
mkdir -p "$out"
(cd backend && GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H=windowsgui" -o "../$out/ktp-agent.exe" ./cmd/ktp-agent)
cp scripts/windows/install-ktp-agent.ps1 "$out/"
echo "Hasil: $out (salin folder ini ke kiosk)"
