# Buku Tamu DSDABM Kota Bandung

Aplikasi buku tamu berbasis web untuk Dinas Sumber Daya Air dan Bina Marga Kota Bandung.

- **Backend**: Go (net/http), PostgreSQL (pgx)
- **Frontend**: React + Vite
- **Fitur**: dua jalur pendaftaran (kiosk mandiri dan daftar langsung di meja), antrian resepsionis,
  verifikasi KTP asli, check-in/check-out dengan UID KTP atau nomor kartu visitor, status kunjungan,
  cek NIK ke Dukcapil (adapter; bawaan `off` sampai PKS terbit), pencatatan seluruh elemen data KTP,
  tujuan kunjungan (bidang dan pegawai), foto tamu dari webcam, daftar kunjungan dengan masking,
  log audit, pengaturan layanan (jam tutup, batas diam, IP kiosk), identitas Dinas (nama dan logo)
  yang bisa diatur admin, dan tampilan yang dioptimalkan untuk kiosk layar sentuh.

Dokumen serah terima ada di `docs/`: [panduan pengguna](docs/panduan-pengguna.md),
[panduan instalasi dan backup](docs/panduan-instalasi-backup.md), dan [skenario UAT](docs/skenario-uat.md).

## Alur tamu

Ada dua jalur pendaftaran.

**Jalur A — kiosk mandiri (akun berperan `kiosk`)**

1. Tamu menyetujui pernyataan pemrosesan data pribadi (UU No. 27/2022).
2. Tamu mengisi identitas lewat **Foto KTP** (utama), **Tap KTP**, atau manual. Ketik NIK di kiosk
   tidak mengambil data dari server; isi otomatis hanya dari foto/chip KTP.
3. Tamu memilih bidang/pegawai, mengisi keperluan, dan mengambil foto.
4. Data tersimpan berstatus **Menunggu** dan muncul di halaman **Antrian** resepsionis.
5. Resepsionis memanggil, memverifikasi KTP asli, dan mengoreksi data bila perlu.
6. Setelah verifikasi, resepsionis melakukan **Check-in** dengan tap KTP atau nomor kartu visitor.
7. Saat pulang, resepsionis melakukan **Check-out** (tap KTP, nomor kartu, atau cari nama).

**Jalur B — daftar langsung di meja (resepsionis/admin)**

1. Resepsionis membuka menu **Daftar Langsung** dan mengisi form lengkap.
2. Data diverifikasi saat itu juga; kunjungan langsung **Check-in** tanpa masuk antrian.
3. Cocok dipakai bila kiosk rusak, tamu lansia, atau rombongan.
4. Check-out sama seperti jalur A.

Status kunjungan: `Menunggu`, `Check-in`, `Check-out`, `Ditolak`, `Batal`, `Kedaluwarsa`.
Antrian `Menunggu` otomatis menjadi `Kedaluwarsa` setelah jam tutup layanan.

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

# aplikasi staf (terminal lain)
cd frontend
npm install
npm run dev                  # http://localhost:5173, /api diteruskan ke :8080

# aplikasi kiosk (terminal lain)
cd kiosk
npm install
npm run dev                  # http://localhost:5174/kiosk/, juga bisa dibuka lewat :5173/kiosk/
```

Kamera browser hanya berjalan di `localhost` atau HTTPS. Di server produksi wajib pakai HTTPS.

### Test integrasi store

Test ini menjalankan migrasi dan menguji usulan kiosk, transisi status, kartu unik, kedaluwarsa, dan
masking. Gunakan **database uji kosong**, bukan database produksi:

```bash
cd backend
TEST_DATABASE_URL='postgres://bukutamu:bukutamu@localhost:5432/bukutamu_test?sslmode=disable' \
  go test ./internal/store -run TestStoreIntegration -v
```

CI menjalankan test yang sama dengan service PostgreSQL sementara.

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
frontend/                aplikasi staf, disajikan di "/"
  src/pages/             FormTamu (Daftar Langsung), Antrian, DaftarKunjungan, Admin
  Dockerfile, nginx.conf membangun image nginx berisi aplikasi staf dan kiosk (konteks: root repo)
kiosk/                   aplikasi kiosk layar sentuh, project Vite sendiri, disajikan di "/kiosk/"
  src/pages/Kiosk.jsx    alur pendaftaran mandiri
  src/kiosk.css          gaya khusus kiosk (bebas berbeda dari aplikasi staf)
shared/                  kode yang dipakai kedua aplikasi (diimpor lewat alias @shared)
  src/                   api, ktp (OCR/agen), wilayah, identitas, formTamuData, aplikasi (pindah staf/kiosk)
  src/components/        Kamera (webcam), ScanKTP (OCR), IsianCari, LayarSiaga
  src/pages/Login.jsx    halaman login bersama
  scripts/salin-ocr.mjs  menyalin aset OCR ke public/ocr tiap aplikasi saat dev/build
scripts/
  backup.sh, restore.sh  backup harian database + foto, dan pemulihannya
  build-ktp-agent.sh     build ktp-agent.exe untuk kiosk Windows
  windows/               pemasang ktp-agent di kiosk
docs/                    panduan pengguna, instalasi/backup, skenario UAT
```

## API ringkas

| Metode | Path | Peran |
|---|---|---|
| POST | /api/auth/login | publik (akun kiosk dicek terhadap IP allowlist) |
| POST | /api/auth/logout, GET /api/me | admin, resepsionis, kiosk |
| GET | /api/pengaturan/umum | admin, resepsionis, kiosk |
| GET | /api/identitas, /api/identitas/logo | publik |
| GET | /api/bidang, /api/pegawai?bidang_id=, /api/wilayah | admin, resepsionis, kiosk |
| GET | /api/nik/{nik} | admin, resepsionis |
| POST | /api/kiosk/kunjungan (multipart `data` + `foto`) | kiosk |
| GET | /api/antrian?tanggal=YYYY-MM-DD | admin, resepsionis |
| POST | /api/antrian/{id}/panggil, /verifikasi, /tolak, /batal | admin, resepsionis |
| POST | /api/kunjungan (multipart) — Daftar Langsung | admin, resepsionis |
| GET | /api/kunjungan?dari=&sampai=&bidang_id=&status= | admin, resepsionis |
| GET | /api/kunjungan/{id} — detail dengan NIK/HP/tanggal lahir tersamar | admin, resepsionis |
| POST | /api/kunjungan/{id}/lihat — buka satu kolom sensitif, tercatat audit | admin, resepsionis |
| POST | /api/kunjungan/{id}/checkin, /keluar | admin, resepsionis |
| POST | /api/tap/checkin, /api/tap/checkout | admin, resepsionis |
| GET | /api/kunjungan/{id}/foto | admin, resepsionis |
| POST | /api/bidang, /api/pegawai, /api/pengguna | admin |
| PUT | /api/bidang/{id}, /api/pegawai/{id}, /api/pengguna/{id} | admin |
| GET | /api/pengguna, /api/bidang?semua=1, /api/pegawai?semua=1 | admin |
| GET | /api/pengaturan, PUT /api/pengaturan | admin |
| PUT | /api/identitas (JSON), /api/identitas/logo (multipart `logo`) | admin |
| DELETE | /api/identitas/logo | admin |
| POST | /api/pengguna/{id}/password | admin |
| GET | /api/audit?dari=&sampai=&aksi=&pengguna_id=&limit=&offset=, /api/audit/aksi | admin |

## Peran dan pengaturan layanan

| Peran | Akses |
|---|---|
| `admin` | Semua staf + pengguna, bidang/pegawai, pengaturan layanan, log audit, identitas Dinas |
| `resepsionis` | Kiosk siaga, Daftar Langsung, Antrian, Daftar Kunjungan, check-in/out |
| `kiosk` | Hanya layar siaga, persetujuan, dan form mandiri; tanpa riwayat tamu, data Dukcapil, atau foto |

Admin mengatur di **Admin › Pengaturan Layanan**:

- **Jam tutup layanan** (bawaan `16:00` WIB). Setelah jam ini kiosk menolak pendaftaran baru dan
  kunjungan `Menunggu` hari itu menjadi `Kedaluwarsa`. Sisa antrian dari hari sebelumnya dibersihkan
  mulai pagi berikutnya, tanpa menunggu jam tutup.
- **Batas diam kiosk** (bawaan 60 detik) dan **batas diam form resepsionis** (bawaan 120 detik).
- **IP/CIDR yang diizinkan untuk akun kiosk** (kosong = tidak dibatasi). Daftar dicek saat login dan
  pada setiap request kiosk. Isi IP publik/NAT kiosk bila aplikasi diakses lewat internet; jika kosong,
  siapa pun yang memiliki password kiosk dapat membukanya dari mana saja.

> **Penting untuk pembatasan IP:** aplikasi mengambil IP klien dari `X-Forwarded-For` dengan membaca
> dari kanan dan berhenti di hop pertama yang tidak ada di `TRUSTED_PROXIES`. Ini hanya menjadi batas
> keamanan bila Traefik/nginx menambahkan IP klien asli ke ujung kanan header. Pastikan konfigurasi
> `forwardedHeaders` Traefik tidak meneruskan `X-Forwarded-For` kiriman klien apa adanya. Di produksi,
> backend berada di belakang **dua hop proxy**: nginx pada jaringan internal Compose, lalu Traefik pada
> jaringan `cankonix-proxy`. Isi `TRUSTED_PROXIES` di `shared/.env` dengan **subnet keduanya**, bukan
> rentang IP privat lebar. Periksa di server:
>
> ```bash
> docker network inspect bukutamu_internal --format '{{range .IPAM.Config}}{{.Subnet}}{{end}}'
> docker network inspect cankonix-proxy --format '{{range .IPAM.Config}}{{.Subnet}}{{end}}'
> ```
>
> Contoh: `TRUSTED_PROXIES=127.0.0.1,172.19.0.0/16,172.18.0.0/16`. `docker-compose.prod.yml` menolak
> dijalankan bila `TRUSTED_PROXIES` kosong. Saat server mulai, nilai efektif dicatat di log; bila daftar
> IP kiosk yang tersimpan beririsan dengan `TRUSTED_PROXIES`, muncul peringatan. Aplikasi juga mencatat
> peringatan sekali bila menerima `X-Forwarded-For` dari peer yang tidak terdaftar, karena itu berarti
> IP klien di log audit akan menjadi IP proxy. Aplikasi menolak menyimpan daftar IP kiosk yang beririsan
> dengan `TRUSTED_PROXIES`. Pastikan juga IP LAN kiosk tidak berada di subnet proxy.

Akun kiosk dibuat dari tab yang sama (atau tab **Pengguna** dengan peran Kiosk). Satu akun kiosk dapat
dipakai di beberapa perangkat, tetapi sebaiknya satu akun per lokasi agar pembatasan IP jelas.

Data yang diisi tamu di kiosk disimpan sebagai **usulan pada kunjungan** (`nik_usulan_enc`, `data_usulan`),
bukan langsung ke tabel `tamu`. Tabel `tamu` baru dibuat/diperbarui setelah petugas memverifikasi KTP asli,
sehingga orang di kiosk tidak dapat menimpa data tamu yang sudah tersimpan.

UID chip KTP-el tidak disimpan dalam bentuk asli: server menyimpan HMAC-SHA256 untuk pencocokan tap.
Fitur tap selalu menyediakan jalan keluar manual (nomor kartu atau cari nama) bila UID tidak terbaca
atau tidak cocok.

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

Server memverifikasi ulang NIK ke Dukcapil saat menyimpan lewat **Daftar Langsung**, sehingga status
"terverifikasi" dan data KTP tidak dapat dipalsukan dari browser. Jalur **kiosk tidak memanggil Dukcapil**;
data kiosk diverifikasi petugas terhadap KTP asli. Label verifikasi mengikuti data yang terakhir
disimpan: bila data lama berlabel Dukcapil dikoreksi lewat verifikasi kiosk atau penyimpanan manual,
labelnya turun menjadi **Manual** karena isi baris bukan lagi salinan data Dukcapil.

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
dari aplikasi sendiri (`/ocr/` untuk staf, `/kiosk/ocr/` untuk kiosk; disalin dari `node_modules` saat `npm run dev`/`build`), sehingga kiosk tidak butuh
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
- NIK, No. HP, dan tanggal lahir ditampilkan tersamar di daftar dan detail (`3273********0001`,
  `0812****789`, `**-**-1990`). Di detail, tombol **Lihat** per kolom membuka nilai penuh; setiap
  pembukaan dicatat sebagai `lihat_data`. Membuka detail sendiri dicatat sebagai `lihat_detail`.
- UID chip KTP-el disimpan sebagai HMAC (bukan teks asli); password bcrypt; JWT HS256.
- Persetujuan tamu wajib dicentang sebelum data disimpan. Di kiosk, layar siaga adalah layar pertama,
  lalu persetujuan, baru form.
- Kiosk tidak menerima data tamu dari server: mengetik NIK tidak mengisi otomatis, dan endpoint kiosk
  hanya mengembalikan nomor kunjungan.
- Akses hanya untuk pengguna login, dibatasi per peran; setiap cek NIK, pencatatan, verifikasi, check-in/out,
  lihat foto/detail, dan login dicatat di `audit_log`.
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

1. CI menjalankan `go test` (termasuk test integrasi store dengan PostgreSQL sementara),
   `go vet`, serta lint dan build aplikasi staf (`frontend/`) dan kiosk (`kiosk/`).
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
