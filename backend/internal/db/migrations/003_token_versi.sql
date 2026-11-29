-- Versi token per pengguna. Dinaikkan saat logout atau saat sesi perlu dicabut,
-- sehingga semua JWT lama milik pengguna itu langsung tidak berlaku.
ALTER TABLE pengguna ADD COLUMN IF NOT EXISTS token_versi INT NOT NULL DEFAULT 0;
