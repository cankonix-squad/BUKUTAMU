package store

import (
	"context"
	"time"
)

// Identitas adalah identitas instansi yang tampil di aplikasi.
type Identitas struct {
	NamaInstansi string    `json:"nama_instansi"`
	NamaDaerah   string    `json:"nama_daerah"`
	NamaSingkat  string    `json:"nama_singkat"`
	Alamat       string    `json:"alamat"`
	AdaLogo      bool      `json:"ada_logo"`
	DiubahPada   time.Time `json:"diubah_pada"`
}

func (s *Store) GetIdentitas(ctx context.Context) (Identitas, error) {
	var i Identitas
	err := s.DB.QueryRow(ctx, `SELECT nama_instansi, nama_daerah, nama_singkat, alamat, logo IS NOT NULL, diubah_pada
		FROM identitas WHERE id = 1`).Scan(&i.NamaInstansi, &i.NamaDaerah, &i.NamaSingkat, &i.Alamat, &i.AdaLogo, &i.DiubahPada)
	return i, err
}

func (s *Store) UpdateIdentitas(ctx context.Context, i Identitas) error {
	_, err := s.DB.Exec(ctx, `UPDATE identitas SET nama_instansi=$1, nama_daerah=$2, nama_singkat=$3, alamat=$4, diubah_pada=now()
		WHERE id = 1`, i.NamaInstansi, i.NamaDaerah, i.NamaSingkat, i.Alamat)
	return err
}

// Logo mengembalikan isi dan tipe MIME logo; ErrNotFound bila belum diunggah.
func (s *Store) Logo(ctx context.Context) ([]byte, string, time.Time, error) {
	var (
		b    []byte
		tipe *string
		t    time.Time
	)
	err := s.DB.QueryRow(ctx, `SELECT logo, logo_tipe, diubah_pada FROM identitas WHERE id = 1`).Scan(&b, &tipe, &t)
	if err != nil {
		return nil, "", t, err
	}
	if b == nil || tipe == nil {
		return nil, "", t, ErrNotFound
	}
	return b, *tipe, t, nil
}

// SetLogo mengganti logo; data nil menghapus logo (kembali ke logo bawaan).
func (s *Store) SetLogo(ctx context.Context, data []byte, tipe string) error {
	var t *string
	if data != nil {
		t = &tipe
	}
	_, err := s.DB.Exec(ctx, `UPDATE identitas SET logo=$1, logo_tipe=$2, diubah_pada=now() WHERE id = 1`, data, t)
	return err
}
