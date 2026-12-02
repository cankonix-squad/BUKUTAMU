# Memasang ktp-agent di komputer kiosk (Windows 11) agar berjalan otomatis saat login.
# Jalankan di PowerShell sebagai Administrator, dari folder yang berisi ktp-agent.exe:
#   powershell -ExecutionPolicy Bypass -File install-ktp-agent.ps1 -Origin https://bukutamu.contoh.go.id
param(
  [Parameter(Mandatory = $true)][string]$Origin,       # alamat aplikasi Buku Tamu (tanpa garis miring di akhir)
  [ValidateSet('pcsc', 'mock')][string]$Mode = 'pcsc',
  [string]$Reader = 'PICC',                            # potongan nama reader (ACR1281U: antarmuka PICC)
  [string]$Folder = "$env:ProgramFiles\BukuTamu"
)
$ErrorActionPreference = 'Stop'

New-Item -ItemType Directory -Force -Path $Folder | Out-Null
Copy-Item -Force (Join-Path $PSScriptRoot 'ktp-agent.exe') (Join-Path $Folder 'ktp-agent.exe')

# Layanan Smart Card Windows harus berjalan otomatis.
Set-Service -Name SCardSvr -StartupType Automatic
Start-Service -Name SCardSvr -ErrorAction SilentlyContinue

# Konfigurasi dibaca agen dari ktp-agent.env di folder yang sama.
@(
  "KTP_AGENT_MODE=$Mode"
  "KTP_AGENT_READER=$Reader"
  "KTP_AGENT_ORIGIN=$Origin"
  "KTP_AGENT_LOG=$Folder\ktp-agent.log"
) | Set-Content -Encoding ASCII (Join-Path $Folder 'ktp-agent.env')

# Dijalankan sebagai tugas terjadwal saat pengguna login (bukan service), karena
# layanan Smart Card paling andal diakses dari sesi pengguna.
$aksi = New-ScheduledTaskAction -Execute (Join-Path $Folder 'ktp-agent.exe') -WorkingDirectory $Folder
$pemicu = New-ScheduledTaskTrigger -AtLogOn
$atur = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -Hidden
Register-ScheduledTask -TaskName 'BukuTamu KTP Agent' -Action $aksi -Trigger $pemicu -Settings $atur `
  -RunLevel Limited -Force | Out-Null
Start-ScheduledTask -TaskName 'BukuTamu KTP Agent'

Start-Sleep -Seconds 2
try {
  $st = Invoke-RestMethod -Uri 'http://127.0.0.1:7788/status' -Headers @{ Origin = $Origin }
  Write-Host "ktp-agent berjalan: mode=$($st.mode) terhubung=$($st.terhubung) reader=$($st.reader) $($st.pesan)"
} catch {
  Write-Warning "ktp-agent belum merespons: $_"
}
