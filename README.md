# Buku Tamu DSDABM Kota Bandung

Aplikasi buku tamu berbasis web untuk Dinas Sumber Daya Air dan Bina Marga Kota Bandung.

- **Backend**: Go (net/http), PostgreSQL (pgx)
- **Frontend**: React + Vite
- **Fitur**: cek NIK ke Dukcapil (adapter; bawaan `off` sampai PKS terbit), pencatatan seluruh elemen data KTP,
  tujuan kunjungan (bidang dan pegawai), foto tamu dari webcam, check-out, daftar kunjungan, log audit,
  identitas Dinas (nama dan logo) yang bisa diatur admin, dan tampilan yang dioptimalkan untuk kiosk layar sentuh.

Dokumen serah terima ada di `docs/`: [panduan pengguna](docs/panduan-pengguna.md),
[panduan instalasi dan backup](docs/panduan-instalasi-backup.md), dan [skenario UAT](docs/skenario-uat.md).

## Alur tamu

1. Resepsionis login, lalu mengetik NIK tamu dan menekan **Cek Dukcapil**.
2. Bila NIK ditemukan, data KTP terisi otomatis dan dikunci (terverifikasi).
   Bila tidak ditemukan atau layanan Dukcapil mati, data diisi manual dan ditandai "manual".
3. Pilih bidang dan pegawai tujuan, isi keperluan.
4. Ambil foto tamu dari webcam.
5. Tamu menyetujui pernyataan pemrosesan data pribadi, lalu **Simpan Kunjungan**.
6. Saat tamu pulang, tekan **Check-out** di menu Daftar Kunjungan.

## Menjalankan dengan Docker (paling mudah)

```bash
cp .env.example .env
# isi JWT_SECRET, NIK_ENC_KEY, NIK_HASH_KEY (openssl rand -hex 32) dan ADMIN_PASSWORD
docker compose up -d --build
```

Buka http://localhost:8000 dan login dengan `admin` / ADMIN_PASSWORD.

## Menjalankan untuk pengembangan

Butuh Go 1.26+, Node.js 20+, dan PostgreSQL 14+.

```bash
# database (atau pakai: docker compose up -d db)
createuser -P bukutamu       # password: bukutamu
createdb -O bukutamu bukutamu

# backend
cd backend
set -a; source ../.env; set +a
go run ./cmd/server          # http://localhost:8080, migrasi berjalan otomatis

# frontend (terminal lain)
cd frontend
npm install
npm run dev                  # http://localhost:5173, /api diteruskan ke :8080
```

Kamera browser hanya berjalan di `localhost` atau HTTPS. Di server produksi wajib pakai HTTPS.

### NIK contoh (`DUKCAPIL_MODE=mock`, hanya untuk uji)

| NIK | Nama |
|---|---|
| 3273010101900001 | BUDI SANTOSO |
| 3273024505950002 | SITI RAHAYU |

NIK lain akan dianggap "tidak ditemukan" sehingga bisa dipakai menguji input manual.

## Struktur

```
backend/
  cmd/server/            entry point, admin awal, job retensi
  internal/api/          HTTP handler REST
  internal/auth/         JWT + bcrypt, pembatasan per peran
  internal/db/           koneksi + migrasi SQL (migrations/*.sql)
  internal/dukcapil/     adapter Dukcapil: mock.go (fiktif), http.go (kerangka layanan resmi)
  internal/secure/       enkripsi NIK (AES-256-GCM), blind index (HMAC), penyamaran
  internal/store/        query database
frontend/
  src/pages/             Login, FormTamu, DaftarKunjungan, Admin
  src/components/        Kamera (webcam), ScanKTP (OCR)
  scripts/salin-ocr.mjs  menyalin aset OCR ke public/ocr saat dev/build
scripts/
  backup.sh, restore.sh  backup harian database + foto, dan pemulihannya
  build-ktp-agent.sh     build ktp-agent.exe untuk kiosk Windows
  windows/               pemasang ktp-agent di kiosk
docs/                    panduan pengguna, instalasi/backup, skenario UAT
```

## API ringkas

| Metode | Path | Peran |
|---|---|---|
| POST | /api/auth/login | publik |
| POST | /api/auth/logout | admin, resepsionis |
| GET | /api/nik/{nik} | admin, resepsionis |
| GET | /api/bidang, /api/pegawai?bidang_id= | admin, resepsionis |
| POST | /api/bidang, /api/pegawai, /api/pengguna | admin |
| PUT | /api/bidang/{id}, /api/pegawai/{id}, /api/pengguna/{id} | admin |
| GET | /api/pengguna, /api/bidang?semua=1, /api/pegawai?semua=1 | admin |
| GET | /api/identitas, /api/identitas/logo | publik |
| PUT | /api/identitas (JSON), /api/identitas/logo (multipart `logo`) | admin |
| DELETE | /api/identitas/logo | admin |
| POST | /api/pengguna/{id}/password | admin |
| GET | /api/audit?dari=&sampai=&aksi=&pengguna_id=&limit=&offset=, /api/audit/aksi | admin |
| GET | /api/kunjungan?dari=&sampai=&bidang_id=&aktif=1 | admin, resepsionis |
| POST | /api/kunjungan (multipart: `data` JSON + `foto`) | admin, resepsionis |
| POST | /api/kunjungan/{id}/keluar | admin, resepsionis |
| GET | /api/kunjungan/{id}/foto | admin, resepsionis |

## Integrasi Dukcapil

Akses data kependudukan memerlukan **Perjanjian Kerja Sama (PKS)** pemanfaatan data kependudukan
dengan Ditjen Dukcapil Kemendagri (pengajuan biasanya melalui Disdukcapil Kota Bandung).
Mode `DUKCAPIL_MODE`:

| Mode | Perilaku |
|---|---|
| `off` (bawaan) | Tanpa Dukcapil. Tombol **Cari** mengisi data dari kunjungan sebelumnya bila tamu pernah datang; selain itu data diisi manual atau dari foto KTP. Label verifikasi disembunyikan |
| `mock` | Data fiktif untuk uji/demo. **Jangan dipakai di produksi** |
| `http` | Layanan resmi |

Setelah PKS terbit dan spesifikasi teknis diterima:

1. Sesuaikan `backend/internal/dukcapil/http.go` (format request/response saat ini masih placeholder).
2. Set `DUKCAPIL_MODE=http` dan isi `DUKCAPIL_URL`, `DUKCAPIL_USER`, `DUKCAPIL_PASSWORD`, `DUKCAPIL_IP`.

Server selalu memverifikasi ulang NIK ke Dukcapil saat menyimpan, sehingga status "terverifikasi"
dan data KTP tidak dapat dipalsukan dari browser.

## Data wilayah

Saran isian alamat dan tempat lahir memakai kode wilayah Kepmendagri No 300.2.2-2138 Tahun 2025
dari [cahyadsn/wilayah](https://github.com/cahyadsn/wilayah) (MIT), disimpan di
`backend/internal/wilayah/wilayah.tsv.gz` dan dibenamkan ke binary (`GET /api/wilayah`).
Untuk memperbarui, ganti file tersebut dengan format `kode<TAB>NAMA` per baris.

## Baca KTP: tap e-KTP dan foto KTP

Selain mengetik NIK, petugas bisa membaca identitas langsung dari KTP. NIK hasil bacaan tetap dicek ke Dukcapil;
kolom lain hasil bacaan hanya dipakai bila NIK tidak ditemukan.

**Foto KTP (OCR).** Tombol *Foto KTP* memotret KTP dengan webcam atau menerima unggahan foto, lalu membacanya
dengan tesseract.js di browser. Foto KTP tidak dikirim ke server. Worker, WASM, dan data bahasa `ind` disajikan
dari aplikasi sendiri (`/ocr/`, disalin dari `node_modules` saat `npm run dev`/`build`), sehingga kiosk tidak butuh
internet publik. Petugas wajib mencocokkan NIK hasil bacaan dengan KTP asli.

**Tap KTP (card reader).** Browser tidak bisa membaca chip e-KTP, jadi tombol *Tap KTP* memanggil program
`ktp-agent` yang berjalan di komputer resepsionis dan hanya mendengarkan di `127.0.0.1:7788`.

```bash
cd backend
go run ./cmd/ktp-agent        # mode mock: setiap tap mengembalikan data fiktif bergantian
```

| Variabel | Bawaan | Keterangan |
|---|---|---|
| `KTP_AGENT_MODE` | `mock` | `mock` atau `pcsc` (reader PC/SC, mis. ACR1281U-C8) |
| `KTP_AGENT_READER` | `PICC` | Potongan nama reader yang dipakai pada mode `pcsc` |
| `KTP_AGENT_LOG` | – | File log (dipakai saat berjalan tanpa jendela di Windows) |
| `KTP_AGENT_ADDR` | `127.0.0.1:7788` | Harus alamat loopback |
| `KTP_AGENT_ORIGIN` | `http://localhost:5173,http://localhost:8000` | Origin aplikasi yang diizinkan; isi domain produksi |
| `VITE_KTP_AGENT_URL` (frontend) | `http://127.0.0.1:7788` | Alamat agen |

Variabel juga bisa ditulis di `ktp-agent.env` di folder program. Endpoint agen: `GET /status`,
`POST /baca` (data KTP), dan `POST /uid` (UID kartu KTP-el/RFID).

Mode `pcsc` (build Windows/macOS) sudah bisa mendeteksi reader, menunggu kartu, dan membaca UID kartu.
Membaca data chip e-KTP membutuhkan **SAM** dari Ditjen Dukcapil (ajukan bersama PKS). Selama SAM belum ada,
tombol Tap KTP nonaktif dan status menampilkan "Card reader terhubung; data chip KTP-el menunggu SAM Dukcapil".
Setelah SAM tersedia, implementasikan `bacaDemografi` di `backend/cmd/ktp-agent/pcsc.go` memakai SDK vendor.
Build untuk kiosk: `scripts/build-ktp-agent.sh`. Cara pasang ada di [panduan instalasi](docs/panduan-instalasi-backup.md#c2-agen-card-reader-ktp-agent).

## Pelindungan data pribadi (UU No. 27/2022)

- NIK disimpan terenkripsi AES-256-GCM; pencarian memakai HMAC sehingga NIK asli tidak tersimpan polos.
- NIK ditampilkan tersamar (`3273********0001`) di daftar kunjungan.
- Persetujuan tamu wajib dicentang sebelum data disimpan.
- Akses hanya untuk pengguna login, dibatasi per peran; setiap cek NIK, pencatatan, lihat foto, dan login dicatat di `audit_log`.
- Login dibatasi: 5 kali gagal per username atau 20 kali per IP dalam 15 menit akan diblokir sementara (HTTP 429).
- Logout mencabut token di server (semua perangkat pengguna ikut keluar). Pengguna yang dinonaktifkan langsung kehilangan akses.
- IP di log audit diambil dari `X-Forwarded-For` hanya bila request datang dari proxy di `TRUSTED_PROXIES`.
- Foto disimpan di server sendiri (volume `foto`), tidak di layanan cloud publik.
- Data kunjungan dan foto dihapus otomatis setelah `RETENTION_DAYS` hari.
- Simpan cadangan `NIK_ENC_KEY` dan `NIK_HASH_KEY` di tempat aman; jika hilang, data NIK tidak bisa dipulihkan.

## Rencana berikutnya

- Notifikasi ke pegawai yang dituju (WhatsApp/email)
- Laporan/rekap kunjungan dan ekspor Excel
- Pembacaan data chip e-KTP (`bacaDemografi`) setelah SAM tersedia

## CI/CD produksi

Push atau merge ke `main` otomatis menjalankan GitHub Actions **CI and Production**.
Pull request hanya menjalankan pemeriksaan; deploy manual tersedia melalui **Run workflow** pada branch `main`.

1. CI menjalankan `go test`, `go vet`, lint frontend, dan build frontend.
2. Runner membangun dua Docker image dengan tag SHA commit, lalu mengirim release melalui SSH yang memverifikasi host key.
3. VPS menyimpan release di `/root/cankonix-node/apps/bukutamu/releases/<SHA>`, membuat dump database sebelum update, lalu menjalankan Compose produksi.
4. Deploy dianggap berhasil setelah container sehat dan HTTPS `/api/health` serta halaman utama merespons sukses.

URL: https://bukutamu.cankonix.com. Workflow: `.github/workflows/production.yml`.
Secrets GitHub: `PROD_SSH_KEY`, `PROD_KNOWN_HOSTS`. Key khusus dibatasi melalui forced SSH command dan forwarding dimatikan.
Konfigurasi rahasia ada di VPS: `shared/.env` (mode 600); tidak dikirim dari repository.
Akun awal: `admin`; password awal tersimpan sebagai `ADMIN_PASSWORD` di file tersebut.
Dukcapil: `DUKCAPIL_MODE=off` diset di `docker-compose.prod.yml` (menimpa `shared/.env`). Ubah di sana saat integrasi resmi aktif.

Database dan foto memakai volume tetap `bukutamu_pgdata` dan `bukutamu_foto`.
Jangan menjalankan `docker compose down -v`. Cadangkan `shared/.env`, database, dan volume foto ke lokasi terpisah.
Dump sebelum deploy ada di `backups/` (10 terbaru disimpan). Backup harian database dan foto, beserta salinan
offsite, memakai `scripts/backup.sh` lewat cron (lihat [panduan backup](docs/panduan-instalasi-backup.md#b-backup-dan-pemulihan)).

Jika update gagal, script mencoba mengembalikan image aplikasi sebelumnya. Database tidak di-rollback otomatis;
migrasi wajib kompatibel dengan versi aplikasi sebelumnya. Pemulihan dump memerlukan tindakan operator.
Untuk rollback manual ke release tersimpan (termasuk compose-nya):

```bash
cd /root/cankonix-node/apps/bukutamu
SHA=<sha-release-sebelumnya>
RELEASE_SHA="$SHA" docker compose --env-file shared/.env -f "releases/$SHA/docker-compose.prod.yml" up -d --wait
printf '%s\n' "$SHA" > current-sha
```

Deploy diserialkan oleh concurrency GitHub dan `flock` di VPS. Pergantian container dapat menyebabkan jeda singkat.
