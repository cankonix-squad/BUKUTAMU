-- Data kiosk disimpan sebagai usulan pada kunjungan, bukan langsung ke tabel tamu.
-- Data baru masuk ke tabel tamu setelah petugas memverifikasi KTP asli.
ALTER TABLE kunjungan ALTER COLUMN tamu_id DROP NOT NULL;

ALTER TABLE kunjungan
    ADD COLUMN IF NOT EXISTS nik_usulan_enc BYTEA,
    ADD COLUMN IF NOT EXISTS data_usulan JSONB;

ALTER TABLE kunjungan ADD CONSTRAINT kunjungan_tamu_atau_usulan_check CHECK (
    tamu_id IS NOT NULL OR (nik_usulan_enc IS NOT NULL AND data_usulan IS NOT NULL)
);
