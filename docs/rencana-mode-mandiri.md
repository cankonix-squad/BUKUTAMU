# Rencana dan Implementasi: Dua Jalur Pendaftaran Tamu

Status: **Tahap 1 diimplementasikan** (4 Desember 2026).
Flowchart acuan: https://claude.ai/artifact/WdHd6FaiKj4xSQb8Rm4SWK

## Keputusan yang berlaku

Ada dua jalur pendaftaran:

- **Jalur A (kiosk)**: akun berperan `kiosk` → persetujuan PDP → identitas (Foto KTP utama, Tap KTP,
  manual) → tujuan dan foto → status **Menunggu** → resepsionis panggil → verifikasi KTP asli →
  check-in (tap/nomor kartu) → check-out.
- **Jalur B (meja/daftar langsung)**: resepsionis mengisi form lengkap dan memverifikasi saat itu juga →
  langsung **Check-in** tanpa antrian.

Catatan penting yang berbeda dari rencana awal:

- Kiosk memakai **akun berperan `kiosk`** dengan pembatasan IP, bukan tanpa login.
- Mengetik NIK di kiosk **tidak** mengambil data dari server; isi otomatis hanya dari Foto KTP atau Tap KTP.
- Kartu visitor tetap manual (bukan NFC). Tap KTP memakai UID chip KTP-el, disimpan sebagai HMAC.
- Fitur tap selalu punya jalan keluar manual: nomor kartu visitor atau cari nama.

## Status kunjungan

`Menunggu`, `Check-in`, `Check-out`, `Ditolak`, `Batal`, `Kedaluwarsa`.

Transisi: `Menunggu → Check-in | Ditolak | Batal | Kedaluwarsa`; `Check-in → Check-out`.
Antrian Menunggu otomatis menjadi Kedaluwarsa setelah jam tutup layanan (bawaan 16.00 WIB).

## Implementasi Tahap 1

- Migrasi `006_dua_jalur.sql` dan `007_usulan_kiosk.sql`: peran kiosk, status/sumber/waktu/cara check-in/
  UID hash/nomor kartu/verifikasi/panggilan pada `kunjungan`, tabel `pengaturan_layanan`, serta kolom
  usulan kiosk (`nik_usulan_enc`, `data_usulan`) dengan `tamu_id` nullable.
- Data kiosk hanya disimpan sebagai usulan pada kunjungan; tabel `tamu` baru dibuat/diperbarui setelah
  petugas memverifikasi KTP asli.
- Endpoint kiosk, antrian, verifikasi, tolak/batal, check-in/out (UID atau nomor kartu), Daftar Langsung.
- Masking NIK/HP/tanggal lahir di daftar dan detail; tombol **Lihat** per kolom membuka nilai penuh
  dan dicatat sebagai `lihat_data`.
- Pembatasan IP akun kiosk saat login dan pada setiap request kiosk.
- Kiosk menolak pendaftaran setelah jam tutup; antrian Menunggu hari itu menjadi Kedaluwarsa,
  dan sisa hari sebelumnya dibersihkan pada pagi berikutnya.
- Halaman Kiosk (siaga → persetujuan → form), Antrian, Daftar Langsung, Daftar Kunjungan,
  dan Admin › Pengaturan Layanan (termasuk pembuatan akun kiosk).
- Job kedaluwarsa antrian harian.
- Test integrasi store dengan PostgreSQL di CI (usulan kiosk, transisi status, kartu unik, masking).
- Dokumen: `README.md`, `docs/panduan-pengguna.md`, `docs/skenario-uat.md`.

## Perbaikan lanjutan (belum dikerjakan)

Dari review 4 Desember 2026, sengaja ditunda ke tahap berikutnya:

5. **Bersihkan usulan kiosk saat kunjungan ditolak/batal/kedaluwarsa.** `nik_usulan_enc` dan
   `data_usulan` masih tersimpan sampai retensi. Data itu tidak diperlukan lagi setelah kunjungan
   ditutup. Perlu melonggarkan constraint `kunjungan_tamu_atau_usulan_check` agar kedua kolom boleh
   kosong pada status akhir. **Prioritas PDP**, karena menyangkut minimisasi data.
6. **Audit nilai lama saat verifikasi menimpa tamu yang sudah ada.** Catat nilai sebelum ditimpa agar
   perubahan data identitas dapat ditelusuri.
7. **Ganti penanda `*` dengan patch field eksplisit.** Form verifikasi saat ini mengirim nilai tersamar
   dan server mendeteksi `*` untuk memakai nilai usulan. Semantik patch per field lebih tegas.
8. **Rate limit `POST /api/kunjungan/{id}/lihat`.** Setiap pembukaan kolom sudah diaudit, tetapi belum
   dibatasi lajunya.

## Tahap berikutnya (belum dikerjakan)

- Rekap tutup layanan dan ekspor (ekspor tanpa masking hanya Admin, wajib alasan, dicatat).
- Enkripsi foto KTP dan No. HP (menunggu keputusan).
- Integrasi Dukcapil/SAM (data chip KTP-el).
- Notifikasi ke pegawai yang dituju.
