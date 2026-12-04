package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

// PengaturanLayanan disimpan satu baris di database (id = 1).
type PengaturanLayanan struct {
	JamTutup          string `json:"jam_tutup"`
	BatasDiamKioskDtk int    `json:"batas_diam_kiosk_dtk"`
	BatasDiamFormDtk  int    `json:"batas_diam_form_dtk"`
	IPKioskIzin       string `json:"ip_kiosk_izin"`
}

func DefaultPengaturan() PengaturanLayanan {
	return PengaturanLayanan{
		JamTutup:          "16:00",
		BatasDiamKioskDtk: 60,
		BatasDiamFormDtk:  120,
	}
}

func (s *Store) Pengaturan(ctx context.Context) (*PengaturanLayanan, error) {
	var p PengaturanLayanan
	err := s.DB.QueryRow(ctx, `SELECT jam_tutup, batas_diam_kiosk_dtk, batas_diam_form_dtk, ip_kiosk_izin
		FROM pengaturan_layanan WHERE id=1`).
		Scan(&p.JamTutup, &p.BatasDiamKioskDtk, &p.BatasDiamFormDtk, &p.IPKioskIzin)
	if errors.Is(err, pgx.ErrNoRows) {
		d := DefaultPengaturan()
		return &d, nil
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (s *Store) UpdatePengaturan(ctx context.Context, p PengaturanLayanan) error {
	_, err := s.DB.Exec(ctx, `INSERT INTO pengaturan_layanan
			(id, jam_tutup, batas_diam_kiosk_dtk, batas_diam_form_dtk, ip_kiosk_izin, diubah_pada)
		VALUES (1,$1,$2,$3,$4,now())
		ON CONFLICT (id) DO UPDATE SET
			jam_tutup=EXCLUDED.jam_tutup,
			batas_diam_kiosk_dtk=EXCLUDED.batas_diam_kiosk_dtk,
			batas_diam_form_dtk=EXCLUDED.batas_diam_form_dtk,
			ip_kiosk_izin=EXCLUDED.ip_kiosk_izin,
			diubah_pada=now()`,
		p.JamTutup, p.BatasDiamKioskDtk, p.BatasDiamFormDtk, p.IPKioskIzin)
	return err
}
