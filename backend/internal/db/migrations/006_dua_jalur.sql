-- Dua jalur pendaftaran tamu:
--   Jalur A (kiosk): tamu mengisi sendiri -> status menunggu -> diverifikasi petugas -> check-in.
--   Jalur B (meja): resepsionis mengisi form lengkap -> langsung check-in tanpa antrian.

ALTER TABLE pengguna DROP CONSTRAINT IF EXISTS pengguna_peran_check;
ALTER TABLE pengguna ADD CONSTRAINT pengguna_peran_check
    CHECK (peran IN ('admin', 'resepsionis', 'kiosk'));

ALTER TABLE kunjungan
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'checkin',
    ADD COLUMN IF NOT EXISTS sumber TEXT NOT NULL DEFAULT 'meja',
    ADD COLUMN IF NOT EXISTS waktu_daftar TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS waktu_checkin TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS waktu_checkout TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS cara_checkin TEXT,
    ADD COLUMN IF NOT EXISTS kartu_uid_hash BYTEA,
    ADD COLUMN IF NOT EXISTS nomor_kartu TEXT,
    ADD COLUMN IF NOT EXISTS waktu_verifikasi TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS diverifikasi_oleh INT REFERENCES pengguna(id),
    ADD COLUMN IF NOT EXISTS dipanggil_pada TIMESTAMPTZ;

-- Data lama dibuat lewat meja dan langsung tercatat sebagai check-in/check-out.
UPDATE kunjungan SET
    status = CASE WHEN waktu_keluar IS NULL THEN 'checkin' ELSE 'checkout' END,
    sumber = 'meja',
    waktu_daftar = waktu_masuk,
    waktu_checkin = waktu_masuk,
    waktu_checkout = waktu_keluar,
    waktu_verifikasi = waktu_masuk,
    diverifikasi_oleh = dicatat_oleh;

ALTER TABLE kunjungan ADD CONSTRAINT kunjungan_status_check
    CHECK (status IN ('menunggu', 'checkin', 'checkout', 'ditolak', 'batal', 'kedaluwarsa'));
ALTER TABLE kunjungan ADD CONSTRAINT kunjungan_sumber_check
    CHECK (sumber IN ('kiosk', 'meja'));
ALTER TABLE kunjungan ADD CONSTRAINT kunjungan_cara_checkin_check
    CHECK (cara_checkin IS NULL OR cara_checkin IN ('tap', 'manual'));

CREATE INDEX IF NOT EXISTS idx_kunjungan_status ON kunjungan(status, waktu_daftar);
CREATE INDEX IF NOT EXISTS idx_kunjungan_uid ON kunjungan(kartu_uid_hash)
    WHERE kartu_uid_hash IS NOT NULL;
-- Satu nomor kartu visitor hanya boleh dipakai satu kunjungan yang masih check-in.
CREATE UNIQUE INDEX IF NOT EXISTS idx_kunjungan_kartu_aktif ON kunjungan(nomor_kartu)
    WHERE status = 'checkin' AND nomor_kartu IS NOT NULL;

-- Pengaturan layanan (satu baris, id = 1), diubah admin dari menu Pengaturan Layanan.
CREATE TABLE IF NOT EXISTS pengaturan_layanan (
    id                   SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    jam_tutup            TEXT NOT NULL DEFAULT '16:00',
    batas_diam_kiosk_dtk INT NOT NULL DEFAULT 60 CHECK (batas_diam_kiosk_dtk BETWEEN 15 AND 3600),
    batas_diam_form_dtk  INT NOT NULL DEFAULT 120 CHECK (batas_diam_form_dtk BETWEEN 15 AND 3600),
    ip_kiosk_izin        TEXT NOT NULL DEFAULT '',
    diubah_pada          TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO pengaturan_layanan (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
