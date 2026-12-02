-- Identitas instansi yang tampil di aplikasi (nama, daerah, alamat, logo).
-- Satu baris saja (id = 1); diubah admin dari menu Admin > Identitas.
CREATE TABLE IF NOT EXISTS identitas (
    id            SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    nama_instansi TEXT NOT NULL,
    nama_daerah   TEXT NOT NULL DEFAULT '',
    nama_singkat  TEXT NOT NULL DEFAULT '',
    alamat        TEXT NOT NULL DEFAULT '',
    logo          BYTEA,
    logo_tipe     TEXT,
    diubah_pada   TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO identitas (id, nama_instansi, nama_daerah, nama_singkat)
VALUES (1, 'Dinas Sumber Daya Air dan Bina Marga', 'Kota Bandung', 'DSDABM')
ON CONFLICT (id) DO NOTHING;
