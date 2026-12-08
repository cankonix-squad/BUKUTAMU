# CLAUDE.md

Buku tamu digital DSDABM Kota Bandung. Detail fitur, API, dan deploy ada di `README.md`; dokumen serah terima di `docs/`.

## Struktur

- `backend/` — Go (net/http) + PostgreSQL (pgx). Migrasi SQL di `internal/db/migrations/` berjalan otomatis saat server start.
- `frontend/` — aplikasi **staf** (admin/resepsionis), React + Vite, disajikan di `/`.
- `kiosk/` — aplikasi **kiosk** layar sentuh, project Vite terpisah, disajikan di `/kiosk/` (`base: '/kiosk/'`, router `basename="/kiosk"`).
- `shared/src/` — kode bersama kedua aplikasi, diimpor lewat alias `@shared/...` (api, ktp/OCR, wilayah, identitas, formTamuData, komponen Kamera/ScanKTP/IsianCari/LayarSiaga, halaman Login).

## Aturan penting

- Logika bersama (validasi NIK, parsing KTP, panggilan API) taruh di `shared/`, jangan disalin ke `frontend/` dan `kiosk/`.
- Kode di `shared/` tidak boleh memakai path absolut: pakai `import.meta.env.BASE_URL` (`/` di staf, `/kiosk/` di kiosk) untuk aset publik, `ocr/`, dan redirect login.
- Pindah antar-aplikasi (staf ↔ kiosk) harus muat ulang halaman lewat `shared/src/aplikasi.js`, bukan navigasi react-router.
- Paket npm yang diimpor `shared/` harus ada di `package.json` kedua aplikasi dan tercantum di `resolve.dedupe` pada kedua `vite.config.js`.
- CSS terpisah per aplikasi: `frontend/src/index.css` dan `kiosk/src/kiosk.css` + `kiosk/src/layar.css`. Komponen bersama distyle oleh masing-masing aplikasi.
- UI kiosk dirancang untuk monitor sentuh kapasitif 22" 1920×1080 landscape: satu layar tanpa scroll, ukuran dalam `rem` (1rem = 20px di 1920px), target sentuh ≥ ~64px, tanpa ketergantungan hover.
- Image Docker frontend dibangun dari root repo (`docker build -f frontend/Dockerfile .`) dan berisi kedua aplikasi; nginx mengarahkan `/kiosk/` ke `kiosk/index.html`.
- Teks UI, pesan commit, dan dokumentasi memakai Bahasa Indonesia.

## Menjalankan dan memeriksa

```bash
# backend (butuh PostgreSQL; isi .env dari .env.example)
cd backend && set -a && source ../.env && set +a && go run ./cmd/server   # :8080, ADDR=:8081 untuk port lain

# frontend staf dan kiosk (terminal terpisah); API_URL bila backend bukan :8080
cd frontend && API_URL=http://localhost:8080 npm run dev   # :5173, /kiosk/ diteruskan ke :5174
cd kiosk    && API_URL=http://localhost:8080 npm run dev   # :5174/kiosk/

# pemeriksaan sebelum commit
cd backend && go test ./... && go vet ./...
cd frontend && npm run lint && npm run build
cd kiosk && npm run lint && npm run build
```

`DUKCAPIL_MODE=mock` memakai data fiktif; NIK contoh ada di README. Test integrasi store butuh `TEST_DATABASE_URL` ke database uji kosong.
