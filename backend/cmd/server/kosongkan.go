package main

import (
	"context"
	"log"
	"os"
	"path/filepath"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/store"
)

// kodeKosongkan menandai pengosongan data produksi yang diminta pada 4 Desember 2026.
// Berjalan sekali per database (dicatat di tabel pembersihan). File ini dihapus lagi
// setelah dijalankan agar tidak ikut ke instalasi baru.
const kodeKosongkan = "kosongkan-2026-12-04"

// kosongkanSekali menghapus semua kunjungan, tamu, foto, log audit, bidang, pegawai,
// dan pengguna selain akun admin awal. Identitas Dinas tidak diubah.
func kosongkanSekali(ctx context.Context, st *store.Store, adminUsername, storageDir string) error {
	tx, err := st.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `CREATE TABLE IF NOT EXISTS pembersihan (kode TEXT PRIMARY KEY, waktu TIMESTAMPTZ NOT NULL DEFAULT now())`); err != nil {
		return err
	}
	tag, err := tx.Exec(ctx, `INSERT INTO pembersihan (kode) VALUES ($1) ON CONFLICT DO NOTHING`, kodeKosongkan)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return nil // sudah pernah dijalankan
	}
	var adminID int
	if err := tx.QueryRow(ctx, `SELECT id FROM pengguna WHERE username = $1`, adminUsername).Scan(&adminID); err != nil {
		log.Printf("kosongkan: akun %q tidak ditemukan, pengosongan dibatalkan", adminUsername)
		return err
	}
	if _, err := tx.Exec(ctx, `TRUNCATE kunjungan, tamu, audit_log, pegawai, bidang RESTART IDENTITY`); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM pengguna WHERE id <> $1`, adminID); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	// Foto tamu: kosongkan isi folder penyimpanan, foldernya tetap.
	isi, _ := os.ReadDir(storageDir)
	for _, e := range isi {
		if err := os.RemoveAll(filepath.Join(storageDir, e.Name())); err != nil {
			log.Printf("kosongkan: gagal menghapus %s: %v", e.Name(), err)
		}
	}
	log.Printf("kosongkan: data dikosongkan (%s); tersisa akun %q", kodeKosongkan, adminUsername)
	return nil
}
