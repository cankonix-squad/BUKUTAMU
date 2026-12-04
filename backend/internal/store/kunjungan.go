package store

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/secure"
)

// ---------- Detail kunjungan ----------

// KunjunganDetail mengambil data kunjungan beserta data tamu lengkap (tanpa masking).
// Pemanggil wajib mencatat akses ini ke audit log.
func (s *Store) KunjunganDetail(ctx context.Context, id int64) (*KunjunganDetail, error) {
	var d KunjunganDetail
	var enc []byte
	var hp, sumberData string
	var tgl *time.Time
	var nik string
	err := s.DB.QueryRow(ctx, `
		SELECT k.id, COALESCE(k.tamu_id, 0),
		       COALESCE(t.nama, k.data_usulan->>'nama', ''),
		       COALESCE(t.nik_enc, k.nik_usulan_enc),
		       COALESCE(t.terverifikasi, (k.data_usulan->>'terverifikasi')::boolean, false),
		       COALESCE(t.no_hp, k.data_usulan->>'no_hp', ''),
		       COALESCE(t.tanggal_lahir, NULLIF(k.data_usulan->>'tanggal_lahir','')::date),
		       k.bidang_id, b.nama, k.pegawai_id, COALESCE(p.nama, k.pegawai_tujuan),
		       k.keperluan, k.instansi_asal, k.foto_path IS NOT NULL,
		       k.status, k.sumber, k.cara_checkin, k.nomor_kartu,
		       k.waktu_daftar, k.waktu_checkin, k.waktu_checkout, k.waktu_verifikasi, k.dipanggil_pada,
		       k.waktu_masuk, k.waktu_keluar,
		       COALESCE(t.tempat_lahir, k.data_usulan->>'tempat_lahir', ''),
		       COALESCE(t.jenis_kelamin, k.data_usulan->>'jenis_kelamin', ''),
		       COALESCE(t.golongan_darah, k.data_usulan->>'golongan_darah', ''),
		       COALESCE(t.alamat, k.data_usulan->>'alamat', ''),
		       COALESCE(t.rt, k.data_usulan->>'rt', ''),
		       COALESCE(t.rw, k.data_usulan->>'rw', ''),
		       COALESCE(t.kelurahan, k.data_usulan->>'kelurahan', ''),
		       COALESCE(t.kecamatan, k.data_usulan->>'kecamatan', ''),
		       COALESCE(t.kabupaten_kota, k.data_usulan->>'kabupaten_kota', ''),
		       COALESCE(t.provinsi, k.data_usulan->>'provinsi', ''),
		       COALESCE(t.agama, k.data_usulan->>'agama', ''),
		       COALESCE(t.status_perkawinan, k.data_usulan->>'status_perkawinan', ''),
		       COALESCE(t.pekerjaan, k.data_usulan->>'pekerjaan', ''),
		       COALESCE(t.kewarganegaraan, k.data_usulan->>'kewarganegaraan', ''),
		       COALESCE(t.sumber_data, k.data_usulan->>'sumber_data', 'usulan')
		FROM kunjungan k
		LEFT JOIN tamu t ON t.id = k.tamu_id
		JOIN bidang b ON b.id = k.bidang_id
		LEFT JOIN pegawai p ON p.id = k.pegawai_id
		WHERE k.id = $1`, id).Scan(
		&d.ID, &d.TamuID, &d.NamaTamu, &enc, &d.Terverifikasi, &hp, &tgl,
		&d.BidangID, &d.NamaBidang, &d.PegawaiID, &d.NamaPegawai, &d.Keperluan, &d.InstansiAsal, &d.AdaFoto,
		&d.Status, &d.Sumber, &d.CaraCheckin, &d.NomorKartu,
		&d.WaktuDaftar, &d.WaktuCheckin, &d.WaktuCheckout, &d.WaktuVerifikasi, &d.DipanggilPada,
		&d.WaktuMasuk, &d.WaktuKeluar,
		&d.Tamu.TempatLahir, &d.Tamu.JenisKelamin, &d.Tamu.GolonganDarah,
		&d.Tamu.Alamat, &d.Tamu.RT, &d.Tamu.RW, &d.Tamu.Kelurahan,
		&d.Tamu.Kecamatan, &d.Tamu.KabupatenKota, &d.Tamu.Provinsi,
		&d.Tamu.Agama, &d.Tamu.StatusPerkawinan, &d.Tamu.Pekerjaan,
		&d.Tamu.Kewarganegaraan, &sumberData)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if nik, err = s.NIK.Decrypt(enc); err != nil {
		return nil, err
	}
	d.NIKMasked = secure.MaskNIK(nik)
	d.NoHPMasked = secure.MaskHP(hp)
	d.Tamu.ID = d.TamuID
	d.Tamu.NIK = nik
	d.Tamu.NIKMasked = d.NIKMasked
	d.Tamu.Nama = d.NamaTamu
	d.Tamu.NoHP = hp
	d.Tamu.Terverifikasi = d.Terverifikasi
	d.Tamu.SumberData = sumberData
	if tgl != nil {
		d.Tamu.TanggalLahir = tgl.Format("2006-01-02")
		d.TanggalLahirMask = secure.MaskTanggalLahir(d.Tamu.TanggalLahir)
	}
	return &d, nil
}

// ---------- Antrian ----------

func (s *Store) PanggilAntrian(ctx context.Context, id int64) error {
	ct, err := s.DB.Exec(ctx, `UPDATE kunjungan SET dipanggil_pada = now() WHERE id=$1 AND status='menunggu'`, id)
	if err != nil {
		return err
	}
	if ct.RowsAffected() == 0 {
		return ErrStatus
	}
	return nil
}

type DataVerifikasi struct {
	Tamu          Tamu
	BidangID      int
	PegawaiID     *int
	PegawaiTujuan *string
	Keperluan     string
	InstansiAsal  *string
}

// VerifikasiKunjungan menyimpan koreksi data tamu dan tujuan, lalu menandai
// kunjungan sudah diverifikasi terhadap KTP asli. NIK tidak dapat diubah.
func (s *Store) VerifikasiKunjungan(ctx context.Context, id int64, oleh int, d DataVerifikasi) error {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var tamuID *int64
	var status string
	var nikUsulan []byte
	var dataUsulan string
	err = tx.QueryRow(ctx, `SELECT tamu_id, status, nik_usulan_enc, COALESCE(data_usulan::text,'')
		FROM kunjungan WHERE id=$1 FOR UPDATE`, id).
		Scan(&tamuID, &status, &nikUsulan, &dataUsulan)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if status != "menunggu" {
		return ErrStatus
	}

	// NIK diambil dari usulan yang tersimpan di server, bukan dari klien.
	var nik string
	if len(nikUsulan) > 0 {
		nik, err = s.NIK.Decrypt(nikUsulan)
	} else if tamuID != nil {
		var enc []byte
		if err = tx.QueryRow(ctx, `SELECT nik_enc FROM tamu WHERE id=$1`, *tamuID).Scan(&enc); err == nil {
			nik, err = s.NIK.Decrypt(enc)
		}
	}
	if err != nil || nik == "" {
		if err == nil {
			err = ErrNotFound
		}
		return err
	}

	var usulan Tamu
	if dataUsulan != "" {
		if err := json.Unmarshal([]byte(dataUsulan), &usulan); err != nil {
			return err
		}
	}
	// Verifikasi kiosk adalah verifikasi KTP asli oleh petugas, bukan Dukcapil.
	// Bila data lama berlabel Dukcapil, label itu turun menjadi manual karena
	// baris tamu sekarang berisi hasil koreksi petugas.
	d.Tamu.NIK = nik
	d.Tamu.Terverifikasi = false
	d.Tamu.SumberData = "manual"
	// NIK/HP/tanggal lahir yang masih tersamar tidak dikirim ulang oleh form;
	// pakai nilai usulan yang tersimpan agar tidak menyimpan teks bertanda bintang.
	if strings.Contains(d.Tamu.NoHP, "*") {
		d.Tamu.NoHP = usulan.NoHP
	}
	if strings.Contains(d.Tamu.TanggalLahir, "*") {
		d.Tamu.TanggalLahir = usulan.TanggalLahir
	}

	newTamuID, err := s.UpsertTamu(ctx, tx, &d.Tamu)
	if err != nil {
		return err
	}

	_, err = tx.Exec(ctx, `UPDATE kunjungan SET
			tamu_id=$2, nik_usulan_enc=NULL, data_usulan=NULL,
			bidang_id=$3, pegawai_id=$4, pegawai_tujuan=$5, keperluan=$6, instansi_asal=$7,
			waktu_verifikasi=now(), diverifikasi_oleh=$8
		WHERE id=$1`,
		id, newTamuID, d.BidangID, d.PegawaiID, d.PegawaiTujuan, d.Keperluan, d.InstansiAsal, oleh)
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *Store) TutupAntrian(ctx context.Context, id int64, status string) error {
	ct, err := s.DB.Exec(ctx, `UPDATE kunjungan SET status=$2 WHERE id=$1 AND status='menunggu'`, id, status)
	if err != nil {
		return err
	}
	if ct.RowsAffected() == 0 {
		return ErrStatus
	}
	return nil
}

// ---------- Check-in / check-out ----------

func (s *Store) CheckinKunjungan(ctx context.Context, id int64, nomorKartu *string, uidHash []byte, cara string) error {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var status string
	var verifikasi *time.Time
	err = tx.QueryRow(ctx, `SELECT status, waktu_verifikasi FROM kunjungan WHERE id=$1 FOR UPDATE`, id).
		Scan(&status, &verifikasi)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if status != "menunggu" {
		return ErrStatus
	}
	if verifikasi == nil {
		return ErrBelumVerifikasi
	}
	if cara == "" {
		cara = "manual"
		if uidHash != nil {
			cara = "tap"
		}
	}
	_, err = tx.Exec(ctx, `UPDATE kunjungan SET
			status='checkin', waktu_checkin=now(), waktu_keluar=NULL,
			cara_checkin=$2, kartu_uid_hash=COALESCE($3, kartu_uid_hash), nomor_kartu=COALESCE($4, nomor_kartu)
		WHERE id=$1`, id, cara, uidHash, nomorKartu)
	if err != nil {
		if IsUniqueViolation(err) {
			return ErrKartuDipakai
		}
		return err
	}
	return tx.Commit(ctx)
}

// CheckoutKunjungan menutup kunjungan. Bila uidHash diisi, UID harus cocok dengan
// UID yang tersimpan; bila belum ada UID tersimpan, check-out tetap boleh.
func (s *Store) CheckoutKunjungan(ctx context.Context, id int64, uidHash []byte) error {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var status string
	var tersimpan []byte
	err = tx.QueryRow(ctx, `SELECT status, kartu_uid_hash FROM kunjungan WHERE id=$1 FOR UPDATE`, id).
		Scan(&status, &tersimpan)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if status != "checkin" {
		return ErrStatus
	}
	if uidHash != nil && tersimpan != nil && !bytes.Equal(uidHash, tersimpan) {
		return ErrUIDTidakCocok
	}
	_, err = tx.Exec(ctx, `UPDATE kunjungan SET
			status='checkout', waktu_checkout=now(), waktu_keluar=now(),
			kartu_uid_hash=COALESCE(kartu_uid_hash, $2)
		WHERE id=$1`, id, uidHash)
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// KunjunganIDByUID mencari satu kunjungan pada status tertentu berdasarkan UID.
func (s *Store) KunjunganIDByUID(ctx context.Context, uidHash []byte, status string, sejak time.Time) (int64, error) {
	rows, err := s.DB.Query(ctx, `SELECT id FROM kunjungan
		WHERE kartu_uid_hash=$1 AND status=$2 AND waktu_daftar >= $3
		ORDER BY waktu_daftar DESC LIMIT 2`, uidHash, status, sejak)
	if err != nil {
		return 0, err
	}
	defer rows.Close()
	var ids []int64
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return 0, err
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}
	switch len(ids) {
	case 0:
		return 0, ErrNotFound
	case 1:
		return ids[0], nil
	default:
		return 0, ErrGanda
	}
}

// KedaluwarsakanAntrian mengubah kunjungan menunggu yang mendaftar sebelum batas
// menjadi kedaluwarsa. Mengembalikan jumlah kunjungan yang berubah.
func (s *Store) KedaluwarsakanAntrian(ctx context.Context, batas time.Time) (int64, error) {
	ct, err := s.DB.Exec(ctx, `UPDATE kunjungan SET status='kedaluwarsa'
		WHERE status='menunggu' AND waktu_daftar < $1`, batas)
	if err != nil {
		return 0, err
	}
	return ct.RowsAffected(), nil
}
