# Panduan Instalasi dan Backup

Sistem terdiri dari dua bagian:

- **Server** (milik Dinas): Docker Compose dengan PostgreSQL, backend Go, dan frontend nginx, di belakang HTTPS.
- **Kiosk**: mini PC Windows 11 Pro dengan layar sentuh 22 inci, webcam, dan reader ACS ACR1281U-C8. Kiosk hanya menjalankan browser dan program `ktp-agent`.

## A. Server

### A.1 Prasyarat

- Linux 64-bit dengan Docker Engine dan plugin Compose, minimal 2 vCPU, RAM 2 GB, dan disk 20 GB.
- Domain internal/publik Dinas dengan sertifikat HTTPS (reverse proxy seperti Traefik, Caddy, atau nginx).
  Kamera browser **tidak berjalan tanpa HTTPS**.
- Untuk Dukcapil resmi: IP server terdaftar di PKS.

### A.2 Pemasangan

```bash
git clone <repo> /opt/bukutamu && cd /opt/bukutamu
cp .env.example .env
openssl rand -hex 32   # jalankan 3x: isi JWT_SECRET, NIK_ENC_KEY, NIK_HASH_KEY
# isi juga ADMIN_PASSWORD (minimal 8 karakter), RETENTION_DAYS (bawaan 365)
docker compose up -d --build
```

Arahkan reverse proxy HTTPS ke port 8000. Bila proxy berjalan di jaringan Docker lain,
isi `TRUSTED_PROXIES` agar IP klien di log audit benar. Untuk produksi dengan nginx di dalam Compose
dan Traefik di jaringan luar, isi subnet jaringan internal Compose **dan** subnet proxy:

```bash
docker network inspect bukutamu_internal --format '{{range .IPAM.Config}}{{.Subnet}}{{end}}'
docker network inspect cankonix-proxy --format '{{range .IPAM.Config}}{{.Subnet}}{{end}}'
# contoh: TRUSTED_PROXIES=127.0.0.1,172.19.0.0/16,172.18.0.0/16
```

`docker-compose.prod.yml` menolak dijalankan bila `TRUSTED_PROXIES` kosong. Jangan memakai rentang
privat lebar yang bisa memuat IP LAN kiosk; server akan mencatat peringatan bila daftar IP kiosk
beririsan dengan nilai ini. Untuk server produksi Cankonix, gunakan `docker-compose.prod.yml` dan
CI/CD (lihat README).

### A.3 Konfigurasi awal (lewat aplikasi)

1. Login `admin` dengan `ADMIN_PASSWORD`, lalu segera buat akun admin pribadi.
2. **Admin > Identitas Dinas**: isi nama instansi, daerah, alamat, dan unggah logo.
3. **Admin > Bidang** dan **Pegawai**: masukkan data master dari Dinas.
4. **Admin > Pengguna**: buat akun untuk setiap resepsionis.

### A.4 Kunci enkripsi (WAJIB)

`NIK_ENC_KEY` dan `NIK_HASH_KEY` di `.env` mengenkripsi NIK. Bila kunci hilang, NIK tidak bisa dibaca lagi,
termasuk NIK di backup. Cetak atau simpan salinan `.env` di media terenkripsi milik Dinas,
terpisah dari server dan dari folder backup.

## B. Backup dan pemulihan

### B.1 Backup harian otomatis

`scripts/backup.sh` mencadangkan database (`pg_dump`, lalu diverifikasi) dan seluruh foto tamu.
Hasilnya disimpan di satu folder bertanggal yang berisi `db.dump`, `foto.tar.gz`, dan `SHA256SUMS`.
Backup yang lebih lama dari `BACKUP_KEEP_DAYS` (bawaan 14 hari) dihapus otomatis.

Sesuaikan nama kontainer dan volume dengan `docker ps` dan `docker volume ls`:

| Variabel | Compose produksi | Compose biasa (`docker-compose.yml` di folder `bukutamu`) |
|---|---|---|
| `DB_CONTAINER` | `bukutamu-db-1` | `bukutamu-db-1` |
| `FOTO_VOLUME` | `bukutamu_foto` | `bukutamu_foto` |
| `BACKUP_DIR` | `/root/cankonix-node/apps/bukutamu/backups/harian` | mis. `/srv/backup/bukutamu` |

Pasang jadwal harian pukul 01.30 (`crontab -e` sebagai root):

```cron
30 1 * * * BACKUP_DIR=/srv/backup/bukutamu /opt/bukutamu/scripts/backup.sh >> /var/log/bukutamu-backup.log 2>&1
```

**Salinan di luar server** (sangat disarankan): isi `BACKUP_REMOTE=user@host:/folder`.
Skrip mengirim backup dengan `rsync` melalui SSH berbasis kunci, misalnya ke NAS Dinas.

Pada server produksi dengan CI/CD, setiap deploy juga membuat dump database di `backups/`.
Hanya 10 dump terbaru yang disimpan. Dump ini pelengkap, bukan pengganti backup harian.
Salin `scripts/backup.sh` dan `scripts/restore.sh` ke server (mis. `/root/cankonix-node/apps/bukutamu/bin/`),
karena paket rilis hanya membawa skrip deploy.

### B.2 Memeriksa backup

```bash
tail -n 20 /var/log/bukutamu-backup.log      # harus diakhiri "selesai: ..."
ls -lt /srv/backup/bukutamu | head
```

Lakukan **uji pemulihan** minimal sekali tiap 3 bulan di server uji.

### B.3 Pemulihan

```bash
scripts/restore.sh /srv/backup/bukutamu/20261202-013000
```

Skrip ini:

1. Memeriksa checksum.
2. Meminta konfirmasi `PULIHKAN`.
3. Menghentikan backend.
4. Menimpa database dan foto.
5. Menjalankan backend kembali.

Server tujuan harus memakai `NIK_ENC_KEY` dan `NIK_HASH_KEY` yang sama dengan saat backup dibuat.

## C. Kiosk (Windows 11)

### C.0 Spesifikasi card reader

| Item | Spesifikasi |
|---|---|
| Model | ACS ACR1281U-C8 (RFID smart card reader) |
| Interface | USB 2.0 Full Speed |
| Frekuensi | 13,56 MHz |
| Catu daya | 5 V DC melalui USB, 200 mA |
| Kecepatan smart card | Hingga 848 kbps |
| Standar | ISO 14443 Type A dan Type B |

Kesesuaian dengan aplikasi:

- Reader dikenali Windows sebagai reader PC/SC dan dipakai `ktp-agent` mode `pcsc`.
  Agen memilih antarmuka contactless yang namanya memuat `PICC`.
- KTP-el memakai ISO 14443 **Type B**, sehingga chip KTP terdeteksi dan nomor chip (UID) dapat dibaca.
  Kartu visitor RFID MIFARE (**Type A**) juga didukung bila kelak dipakai.
- Data kependudukan di chip KTP-el (NIK, nama, alamat) **tidak dapat dibaca tanpa SAM Dukcapil** di slot SAM reader,
  beserta PKS dan SDK resmi (lihat C.3). Sebelum itu, pencatatan memakai ketik NIK atau Foto KTP.

### C.1 Browser mode kiosk

1. Buat akun Windows lokal khusus kiosk (bukan administrator) dan aktifkan login otomatis.
2. Pengaturan layar: resolusi 1920×1080, skala **100%**.
3. Buat shortcut di folder Startup (`shell:startup`) dengan target:

   ```
   "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --kiosk https://bukutamu.dinas.go.id/kiosk/ --edge-kiosk-type=fullscreen --no-first-run
   ```

   Sebagai alternatif, gunakan **Settings > Accounts > Other users > Set up a kiosk** (Assigned Access).
4. Buka alamat aplikasi sekali dalam mode normal dan izinkan **kamera** untuk situs tersebut
   (atau atur kebijakan Edge `VideoCaptureAllowedUrls`).
5. Keyboard layar: **Settings > Time & language > Typing > Touch keyboard**, aktifkan
   "Show the touch keyboard when there's no keyboard attached". Kolom NIK menampilkan papan angka.

Tampilan aplikasi otomatis menyesuaikan perangkat sentuh dengan tombol dan kolom isian yang lebih besar
dan tanpa efek hover. OCR foto KTP dimuat dari server aplikasi sendiri, sehingga kiosk tidak membutuhkan internet publik.

### C.2 Agen card reader (`ktp-agent`)

Di komputer pengembang (butuh Go):

```bash
scripts/build-ktp-agent.sh        # hasil: dist/ktp-agent-windows/
```

Salin folder `dist/ktp-agent-windows` ke kiosk, lalu jalankan PowerShell **sebagai Administrator** di folder itu:

```powershell
powershell -ExecutionPolicy Bypass -File install-ktp-agent.ps1 -Origin https://bukutamu.dinas.go.id
```

Pemasang ini:

- menyalin agen ke `C:\Program Files\BukuTamu`;
- mengaktifkan layanan Smart Card Windows;
- menulis konfigurasi `ktp-agent.env`;
- mendaftarkan tugas terjadwal **BukuTamu KTP Agent** yang berjalan saat login dan dimulai ulang bila berhenti.

Log agen ada di `C:\Program Files\BukuTamu\ktp-agent.log`.

Pemeriksaan: di form tamu, status di sebelah tombol Tap KTP harus menunjukkan
"Card reader terhubung; data chip KTP-el menunggu SAM Dukcapil" (titik abu-abu). Status ini wajar sebelum SAM tersedia.
Bila tertulis "card reader tidak terhubung", periksa kabel USB dan driver ACR1281U dari situs ACS.

Opsi `install-ktp-agent.ps1`: `-Mode mock` (uji tanpa reader) dan `-Reader <potongan nama reader>`
(bawaan `PICC`, antarmuka contactless ACR1281U).

### C.3 Setelah SAM dan PKS Dukcapil tersedia

1. Pasang SAM di slot SAM ACR1281U-C8, lalu implementasikan `bacaDemografi` di `backend/cmd/ktp-agent/pcsc.go`
   memakai SDK resmi. Build ulang dan pasang ulang agen. Tombol **Tap KTP** aktif otomatis.
2. Sesuaikan `backend/internal/dukcapil/http.go` dengan spesifikasi layanan, lalu set `DUKCAPIL_MODE=http`
   dan variabel `DUKCAPIL_*` di `.env`.
