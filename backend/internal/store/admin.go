package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

// ---------- Kelola pengguna ----------

type PenggunaInfo struct {
	ID         int       `json:"id"`
	Username   string    `json:"username"`
	Nama       string    `json:"nama"`
	Peran      string    `json:"peran"`
	Aktif      bool      `json:"aktif"`
	DibuatPada time.Time `json:"dibuat_pada"`
}

func (s *Store) ListPengguna(ctx context.Context) ([]PenggunaInfo, error) {
	rows, err := s.DB.Query(ctx, `SELECT id, username, nama, peran, aktif, dibuat_pada FROM pengguna ORDER BY aktif DESC, nama`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (PenggunaInfo, error) {
		var p PenggunaInfo
		return p, r.Scan(&p.ID, &p.Username, &p.Nama, &p.Peran, &p.Aktif, &p.DibuatPada)
	})
}

// UpdatePengguna mengubah nama, peran, dan status. Bila peran atau status
// berubah, semua sesi pengguna itu dicabut.
func (s *Store) UpdatePengguna(ctx context.Context, id int, nama, peran string, aktif bool) error {
	ct, err := s.DB.Exec(ctx, `UPDATE pengguna SET nama=$2, peran=$3, aktif=$4,
		token_versi = token_versi + CASE WHEN peran IS DISTINCT FROM $3 OR aktif IS DISTINCT FROM $4 THEN 1 ELSE 0 END
		WHERE id=$1`, id, nama, peran, aktif)
	if err == nil && ct.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}

// SetPassword mengganti password dan mencabut semua sesi pengguna.
func (s *Store) SetPassword(ctx context.Context, id int, hash string) error {
	ct, err := s.DB.Exec(ctx, `UPDATE pengguna SET password_hash=$2, token_versi = token_versi + 1 WHERE id=$1`, id, hash)
	if err == nil && ct.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}

// ---------- Kelola bidang & pegawai ----------

func (s *Store) UpdateBidang(ctx context.Context, id int, nama string, aktif bool) error {
	ct, err := s.DB.Exec(ctx, `UPDATE bidang SET nama=$2, aktif=$3 WHERE id=$1`, id, nama, aktif)
	if err == nil && ct.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}

func (s *Store) UpdatePegawai(ctx context.Context, p Pegawai) error {
	ct, err := s.DB.Exec(ctx, `UPDATE pegawai SET bidang_id=$2, nip=$3, nama=$4, jabatan=$5, no_hp=$6, aktif=$7 WHERE id=$1`,
		p.ID, p.BidangID, p.NIP, p.Nama, p.Jabatan, p.NoHP, p.Aktif)
	if err == nil && ct.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}

// ---------- Log audit ----------

type AuditEntry struct {
	ID         int64     `json:"id"`
	PenggunaID *int      `json:"pengguna_id"`
	Username   *string   `json:"username"`
	Aksi       string    `json:"aksi"`
	Objek      *string   `json:"objek"`
	ObjekID    *string   `json:"objek_id"`
	Keterangan *string   `json:"keterangan"`
	IP         *string   `json:"ip"`
	Waktu      time.Time `json:"waktu"`
}

type FilterAudit struct {
	Dari, Sampai time.Time
	Aksi         string // kosong = semua
	PenggunaID   int    // 0 = semua
	Limit        int
	Offset       int
}

func (s *Store) ListAudit(ctx context.Context, f FilterAudit) ([]AuditEntry, int, error) {
	const where = `WHERE a.waktu >= $1 AND a.waktu < $2 AND ($3 = '' OR a.aksi = $3) AND ($4 = 0 OR a.pengguna_id = $4)`
	var total int
	if err := s.DB.QueryRow(ctx, `SELECT count(*) FROM audit_log a `+where, f.Dari, f.Sampai, f.Aksi, f.PenggunaID).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := s.DB.Query(ctx, `SELECT a.id, a.pengguna_id, p.username, a.aksi, a.objek, a.objek_id, a.keterangan, a.ip, a.waktu
		FROM audit_log a LEFT JOIN pengguna p ON p.id = a.pengguna_id `+where+`
		ORDER BY a.waktu DESC, a.id DESC LIMIT $5 OFFSET $6`, f.Dari, f.Sampai, f.Aksi, f.PenggunaID, f.Limit, f.Offset)
	if err != nil {
		return nil, 0, err
	}
	out, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (AuditEntry, error) {
		var e AuditEntry
		return e, r.Scan(&e.ID, &e.PenggunaID, &e.Username, &e.Aksi, &e.Objek, &e.ObjekID, &e.Keterangan, &e.IP, &e.Waktu)
	})
	return out, total, err
}

// AksiAudit mengembalikan jenis aksi yang pernah tercatat (untuk filter).
func (s *Store) AksiAudit(ctx context.Context) ([]string, error) {
	rows, err := s.DB.Query(ctx, `SELECT DISTINCT aksi FROM audit_log ORDER BY aksi`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// IsUniqueViolation: true bila error berasal dari pelanggaran UNIQUE.
func IsUniqueViolation(err error) bool {
	var pe interface{ SQLState() string }
	return errors.As(err, &pe) && pe.SQLState() == "23505"
}
