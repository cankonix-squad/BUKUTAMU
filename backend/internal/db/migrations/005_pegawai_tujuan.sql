-- Nama pegawai yang dituju sebagai teks bebas, untuk pegawai yang belum ada di data master.
ALTER TABLE kunjungan ADD COLUMN IF NOT EXISTS pegawai_tujuan TEXT;
