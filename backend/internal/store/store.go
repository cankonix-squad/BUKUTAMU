// Package store berisi akses database untuk tamu, kunjungan, master data, dan audit.
package store

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/secure"
)

type Store struct {
	DB  *pgxpool.Pool
	NIK *secure.NIKCipher
}

type Bidang struct {
	ID    int    `json:"id"`
	Nama  string `json:"nama"`
	Aktif bool   `json:"aktif"`
}

type Pegawai struct {
	ID       int     `json:"id"`
	BidangID int     `json:"bidang_id"`
	NIP      *string `json:"nip"`
	Nama     string  `json:"nama"`
	Jabatan  *string `json:"jabatan"`
	NoHP     *string `json:"no_hp,omitempty"` // hanya diisi untuk tampilan admin
	Aktif    bool    `json:"aktif"`
}

type Pengguna struct {
	ID           int
	Username     string
	Nama         string
	PasswordHash string
	Peran        string
	TokenVersi   int
}

// Tamu = data KTP + kontak. NIK berisi nilai asli (hanya di memori).
type Tamu struct {
	ID               int64  `json:"id"`
	NIK              string `json:"nik,omitempty"`
	NIKMasked        string `json:"nik_masked"`
	Nama             string `json:"nama"`
	TempatLahir      string `json:"tempat_lahir"`
	TanggalLahir     string `json:"tanggal_lahir"`
	JenisKelamin     string `json:"jenis_kelamin"`
	GolonganDarah    string `json:"golongan_darah"`
	Alamat           string `json:"alamat"`
	RT               string `json:"rt"`
	RW               string `json:"rw"`
	Kelurahan        string `json:"kelurahan"`
	Kecamatan        string `json:"kecamatan"`
	KabupatenKota    string `json:"kabupaten_kota"`
	Provinsi         string `json:"provinsi"`
	Agama            string `json:"agama"`
	StatusPerkawinan string `json:"status_perkawinan"`
	Pekerjaan        string `json:"pekerjaan"`
	Kewarganegaraan  string `json:"kewarganegaraan"`
	NoHP             string `json:"no_hp"`
	Terverifikasi    bool   `json:"terverifikasi"`
	SumberData       string `json:"sumber_data"`
}

type Kunjungan struct {
	ID               int64      `json:"id"`
	TamuID           int64      `json:"tamu_id"`
	NamaTamu         string     `json:"nama_tamu"`
	NIKMasked        string     `json:"nik_masked"`
	NoHPMasked       string     `json:"no_hp_masked"`
	TanggalLahirMask string     `json:"tanggal_lahir_masked"`
	Terverifikasi    bool       `json:"terverifikasi"`
	BidangID         int        `json:"bidang_id"`
	NamaBidang       string     `json:"nama_bidang"`
	PegawaiID        *int       `json:"pegawai_id"`
	NamaPegawai      *string    `json:"nama_pegawai"`
	Keperluan        string     `json:"keperluan"`
	InstansiAsal     *string    `json:"instansi_asal"`
	AdaFoto          bool       `json:"ada_foto"`
	Status           string     `json:"status"`
	Sumber           string     `json:"sumber"`
	CaraCheckin      *string    `json:"cara_checkin"`
	NomorKartu       *string    `json:"nomor_kartu"`
	WaktuDaftar      time.Time  `json:"waktu_daftar"`
	WaktuCheckin     *time.Time `json:"waktu_checkin"`
	WaktuCheckout    *time.Time `json:"waktu_checkout"`
	WaktuVerifikasi  *time.Time `json:"waktu_verifikasi"`
	DipanggilPada    *time.Time `json:"dipanggil_pada"`
	WaktuMasuk       time.Time  `json:"waktu_masuk"`  // kompatibilitas
	WaktuKeluar      *time.Time `json:"waktu_keluar"` // kompatibilitas
}

// KunjunganDetail memuat data tamu lengkap untuk verifikasi petugas. Aksesnya
// dicatat di audit log karena berisi NIK dan No. HP tanpa penyamaran.
type KunjunganDetail struct {
	Kunjungan
	Tamu Tamu `json:"tamu"`
}

var (
	ErrNotFound        = errors.New("data tidak ditemukan")
	ErrStatus          = errors.New("status kunjungan tidak sesuai")
	ErrBelumVerifikasi = errors.New("kunjungan belum diverifikasi petugas")
	ErrKartuDipakai    = errors.New("nomor kartu masih dipakai kunjungan aktif")
	ErrUIDTidakCocok   = errors.New("UID KTP tidak cocok dengan kunjungan")
	ErrGanda           = errors.New("lebih dari satu kunjungan cocok; gunakan pencarian manual")
)

// ---------- Pengguna ----------

func (s *Store) PenggunaByUsername(ctx context.Context, username string) (*Pengguna, error) {
	p := &Pengguna{}
	err := s.DB.QueryRow(ctx, `SELECT id, username, nama, password_hash, peran, token_versi FROM pengguna WHERE username=$1 AND aktif`, username).
		Scan(&p.ID, &p.Username, &p.Nama, &p.PasswordHash, &p.Peran, &p.TokenVersi)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return p, err
}

// SesiPengguna mengembalikan peran dan versi token pengguna aktif.
// ErrNotFound berarti pengguna tidak ada atau sudah dinonaktifkan.
func (s *Store) SesiPengguna(ctx context.Context, id int) (peran string, tokenVersi int, err error) {
	err = s.DB.QueryRow(ctx, `SELECT peran, token_versi FROM pengguna WHERE id=$1 AND aktif`, id).Scan(&peran, &tokenVersi)
	if errors.Is(err, pgx.ErrNoRows) {
		err = ErrNotFound
	}
	return
}

// CabutSesi membuat semua token pengguna yang sudah terbit tidak berlaku lagi.
func (s *Store) CabutSesi(ctx context.Context, id int) error {
	_, err := s.DB.Exec(ctx, `UPDATE pengguna SET token_versi = token_versi + 1 WHERE id=$1`, id)
	return err
}

func (s *Store) CountPengguna(ctx context.Context) (int, error) {
	var n int
	err := s.DB.QueryRow(ctx, `SELECT count(*) FROM pengguna`).Scan(&n)
	return n, err
}

func (s *Store) CreatePengguna(ctx context.Context, username, nama, hash, peran string) error {
	_, err := s.DB.Exec(ctx, `INSERT INTO pengguna (username, nama, password_hash, peran) VALUES ($1,$2,$3,$4)`, username, nama, hash, peran)
	return err
}

// ---------- Master data ----------

func (s *Store) ListBidang(ctx context.Context, hanyaAktif bool) ([]Bidang, error) {
	rows, err := s.DB.Query(ctx, `SELECT id, nama, aktif FROM bidang WHERE ($1 = false OR aktif) ORDER BY nama`, hanyaAktif)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Bidang, error) {
		var b Bidang
		return b, r.Scan(&b.ID, &b.Nama, &b.Aktif)
	})
}

func (s *Store) CreateBidang(ctx context.Context, nama string) (int, error) {
	var id int
	err := s.DB.QueryRow(ctx, `INSERT INTO bidang (nama) VALUES ($1) RETURNING id`, nama).Scan(&id)
	return id, err
}

// ListPegawai mengembalikan pegawai aktif. semua=true (khusus admin) juga
// menyertakan pegawai nonaktif dan nomor HP.
func (s *Store) ListPegawai(ctx context.Context, bidangID int, semua bool) ([]Pegawai, error) {
	rows, err := s.DB.Query(ctx, `SELECT id, bidang_id, nip, nama, jabatan, CASE WHEN $2 THEN no_hp END, aktif FROM pegawai
		WHERE ($2 OR aktif) AND ($1 = 0 OR bidang_id = $1) ORDER BY nama`, bidangID, semua)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Pegawai, error) {
		var p Pegawai
		return p, r.Scan(&p.ID, &p.BidangID, &p.NIP, &p.Nama, &p.Jabatan, &p.NoHP, &p.Aktif)
	})
}

func (s *Store) CreatePegawai(ctx context.Context, p Pegawai) (int, error) {
	var id int
	err := s.DB.QueryRow(ctx, `INSERT INTO pegawai (bidang_id, nip, nama, jabatan, no_hp) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
		p.BidangID, p.NIP, p.Nama, p.Jabatan, p.NoHP).Scan(&id)
	return id, err
}

// ---------- Tamu ----------

func nullDate(s string) any {
	if s == "" {
		return nil
	}
	return s
}

// UpsertTamu menyimpan/memperbarui data tamu berdasarkan NIK (via hash).
//
// Label verifikasi selalu mengikuti sumber data yang terakhir disimpan. Bila
// pembaruan datang dari jalur manual (mis. koreksi petugas saat verifikasi
// kiosk), label Dukcapil lama tidak dipertahankan karena isi baris sekarang
// bukan lagi salinan data Dukcapil.
func (s *Store) UpsertTamu(ctx context.Context, tx pgx.Tx, t *Tamu) (int64, error) {
	enc, err := s.NIK.Encrypt(t.NIK)
	if err != nil {
		return 0, err
	}
	var verifiedAt any
	if t.Terverifikasi {
		verifiedAt = time.Now()
	}
	var id int64
	err = tx.QueryRow(ctx, `
		INSERT INTO tamu (nik_hash, nik_enc, nama, tempat_lahir, tanggal_lahir, jenis_kelamin, golongan_darah,
			alamat, rt, rw, kelurahan, kecamatan, kabupaten_kota, provinsi, agama, status_perkawinan,
			pekerjaan, kewarganegaraan, no_hp, terverifikasi, sumber_data, diverifikasi_pada)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
		ON CONFLICT (nik_hash) DO UPDATE SET
			nik_enc=EXCLUDED.nik_enc, nama=EXCLUDED.nama, tempat_lahir=EXCLUDED.tempat_lahir,
			tanggal_lahir=EXCLUDED.tanggal_lahir, jenis_kelamin=EXCLUDED.jenis_kelamin,
			golongan_darah=EXCLUDED.golongan_darah, alamat=EXCLUDED.alamat, rt=EXCLUDED.rt, rw=EXCLUDED.rw,
			kelurahan=EXCLUDED.kelurahan, kecamatan=EXCLUDED.kecamatan, kabupaten_kota=EXCLUDED.kabupaten_kota,
			provinsi=EXCLUDED.provinsi, agama=EXCLUDED.agama, status_perkawinan=EXCLUDED.status_perkawinan,
			pekerjaan=EXCLUDED.pekerjaan, kewarganegaraan=EXCLUDED.kewarganegaraan, no_hp=EXCLUDED.no_hp,
			terverifikasi=EXCLUDED.terverifikasi,
			sumber_data=EXCLUDED.sumber_data,
			diverifikasi_pada=EXCLUDED.diverifikasi_pada,
			diperbarui_pada=now()
		RETURNING id`,
		s.NIK.Hash(t.NIK), enc, t.Nama, t.TempatLahir, nullDate(t.TanggalLahir), t.JenisKelamin, t.GolonganDarah,
		t.Alamat, t.RT, t.RW, t.Kelurahan, t.Kecamatan, t.KabupatenKota, t.Provinsi, t.Agama, t.StatusPerkawinan,
		t.Pekerjaan, t.Kewarganegaraan, t.NoHP, t.Terverifikasi, t.SumberData, verifiedAt,
	).Scan(&id)
	return id, err
}

// TamuByNIK mencari tamu yang pernah berkunjung (untuk mengisi otomatis No. HP dsb).
func (s *Store) TamuByNIK(ctx context.Context, nik string) (*Tamu, error) {
	t := &Tamu{}
	var tgl *time.Time
	err := s.DB.QueryRow(ctx, `SELECT id, nama, COALESCE(tempat_lahir,''), tanggal_lahir, COALESCE(jenis_kelamin,''),
		COALESCE(golongan_darah,''), COALESCE(alamat,''), COALESCE(rt,''), COALESCE(rw,''), COALESCE(kelurahan,''),
		COALESCE(kecamatan,''), COALESCE(kabupaten_kota,''), COALESCE(provinsi,''), COALESCE(agama,''),
		COALESCE(status_perkawinan,''), COALESCE(pekerjaan,''), COALESCE(kewarganegaraan,''), COALESCE(no_hp,''),
		terverifikasi, sumber_data FROM tamu WHERE nik_hash=$1`, s.NIK.Hash(nik)).
		Scan(&t.ID, &t.Nama, &t.TempatLahir, &tgl, &t.JenisKelamin, &t.GolonganDarah, &t.Alamat, &t.RT, &t.RW,
			&t.Kelurahan, &t.Kecamatan, &t.KabupatenKota, &t.Provinsi, &t.Agama, &t.StatusPerkawinan,
			&t.Pekerjaan, &t.Kewarganegaraan, &t.NoHP, &t.Terverifikasi, &t.SumberData)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if tgl != nil {
		t.TanggalLahir = tgl.Format("2006-01-02")
	}
	t.NIK = nik
	t.NIKMasked = secure.MaskNIK(nik)
	return t, nil
}

// ---------- Kunjungan ----------

type KunjunganBaru struct {
	BidangID         int
	PegawaiID        *int
	PegawaiTujuan    *string
	Keperluan        string
	InstansiAsal     *string
	FotoPath         *string
	PersetujuanPDP   bool
	DicatatOleh      int
	Sumber           string
	Status           string
	WaktuDaftar      time.Time
	WaktuCheckin     *time.Time
	CaraCheckin      *string
	NomorKartu       *string
	KartuUIDHash     []byte
	WaktuVerifikasi  *time.Time
	DiverifikasiOleh *int
}

func (s *Store) CreateKunjungan(ctx context.Context, t *Tamu, k KunjunganBaru) (int64, error) {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx)
	tamuID, err := s.UpsertTamu(ctx, tx, t)
	if err != nil {
		return 0, err
	}
	if k.WaktuDaftar.IsZero() {
		k.WaktuDaftar = time.Now()
	}
	if k.Sumber == "" {
		k.Sumber = "meja"
	}
	if k.Status == "" {
		k.Status = "checkin"
	}
	var id int64
	err = tx.QueryRow(ctx, `INSERT INTO kunjungan
		(tamu_id, bidang_id, pegawai_id, pegawai_tujuan, keperluan, instansi_asal, foto_path, persetujuan_pdp, dicatat_oleh,
		 status, sumber, waktu_daftar, waktu_checkin, cara_checkin, nomor_kartu, kartu_uid_hash,
		 waktu_verifikasi, diverifikasi_oleh, waktu_masuk)
		VALUES ($1,$2,$3,$9,$4,$5,$6,$7,$8,$10,$11,$12,$13,$14,$15,$16,$17,$18,$12)
		RETURNING id`,
		tamuID, k.BidangID, k.PegawaiID, k.Keperluan, k.InstansiAsal, k.FotoPath, k.PersetujuanPDP, k.DicatatOleh,
		k.PegawaiTujuan, k.Status, k.Sumber, k.WaktuDaftar, k.WaktuCheckin, k.CaraCheckin, k.NomorKartu,
		k.KartuUIDHash, k.WaktuVerifikasi, k.DiverifikasiOleh).Scan(&id)
	if err != nil {
		return 0, err
	}
	return id, tx.Commit(ctx)
}

// CreateKunjunganKiosk menyimpan kunjungan mandiri tanpa menyentuh tabel tamu.
// Data identitas disimpan sebagai usulan pada kunjungan, lalu dipromosikan ke
// tabel tamu hanya setelah petugas memverifikasi KTP asli.
func (s *Store) CreateKunjunganKiosk(ctx context.Context, t *Tamu, k KunjunganBaru) (int64, error) {
	enc, err := s.NIK.Encrypt(t.NIK)
	if err != nil {
		return 0, err
	}
	usulan := *t
	usulan.NIK, usulan.NIKMasked = "", ""
	data, err := json.Marshal(usulan)
	if err != nil {
		return 0, err
	}
	if k.WaktuDaftar.IsZero() {
		k.WaktuDaftar = time.Now()
	}
	var id int64
	err = s.DB.QueryRow(ctx, `INSERT INTO kunjungan
		(bidang_id, pegawai_id, pegawai_tujuan, keperluan, instansi_asal, foto_path, persetujuan_pdp, dicatat_oleh,
		 status, sumber, waktu_daftar, kartu_uid_hash, nik_usulan_enc, data_usulan, waktu_masuk)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'menunggu','kiosk',$9,$10,$11,$12::jsonb,$9)
		RETURNING id`,
		k.BidangID, k.PegawaiID, k.PegawaiTujuan, k.Keperluan, k.InstansiAsal, k.FotoPath, k.PersetujuanPDP,
		k.DicatatOleh, k.WaktuDaftar, k.KartuUIDHash, enc, string(data)).Scan(&id)
	return id, err
}

type FilterKunjungan struct {
	Dari, Sampai time.Time
	BidangID     int
	Status       string // kosong = semua
	HanyaAktif   bool   // status check-in
	UrutLama     bool   // untuk antrian: yang mendaftar lebih dulu di atas
}

func (s *Store) ListKunjungan(ctx context.Context, f FilterKunjungan) ([]Kunjungan, error) {
	order := "ORDER BY k.waktu_daftar DESC"
	if f.UrutLama {
		order = "ORDER BY k.waktu_daftar ASC"
	}
	rows, err := s.DB.Query(ctx, `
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
		       k.waktu_masuk, k.waktu_keluar
		FROM kunjungan k
		LEFT JOIN tamu t ON t.id = k.tamu_id
		JOIN bidang b ON b.id = k.bidang_id
		LEFT JOIN pegawai p ON p.id = k.pegawai_id
		WHERE k.waktu_daftar >= $1 AND k.waktu_daftar < $2
		  AND ($3 = 0 OR k.bidang_id = $3)
		  AND (NOT $4 OR k.status = 'checkin')
		  AND ($5 = '' OR k.status = $5)
		`+order, f.Dari, f.Sampai, f.BidangID, f.HanyaAktif, f.Status)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Kunjungan
	for rows.Next() {
		var k Kunjungan
		var enc []byte
		var hp string
		var tgl *time.Time
		if err := rows.Scan(&k.ID, &k.TamuID, &k.NamaTamu, &enc, &k.Terverifikasi, &hp, &tgl,
			&k.BidangID, &k.NamaBidang, &k.PegawaiID, &k.NamaPegawai, &k.Keperluan, &k.InstansiAsal, &k.AdaFoto,
			&k.Status, &k.Sumber, &k.CaraCheckin, &k.NomorKartu,
			&k.WaktuDaftar, &k.WaktuCheckin, &k.WaktuCheckout, &k.WaktuVerifikasi, &k.DipanggilPada,
			&k.WaktuMasuk, &k.WaktuKeluar); err != nil {
			return nil, err
		}
		if nik, err := s.NIK.Decrypt(enc); err == nil {
			k.NIKMasked = secure.MaskNIK(nik)
		}
		k.NoHPMasked = secure.MaskHP(hp)
		if tgl != nil {
			k.TanggalLahirMask = secure.MaskTanggalLahir(tgl.Format("2006-01-02"))
		}
		out = append(out, k)
	}
	return out, rows.Err()
}

// Antrian mengembalikan kunjungan kiosk yang menunggu dipanggil, urut kedatangan.
func (s *Store) Antrian(ctx context.Context, dari, sampai time.Time) ([]Kunjungan, error) {
	return s.ListKunjungan(ctx, FilterKunjungan{Dari: dari, Sampai: sampai, Status: "menunggu", UrutLama: true})
}

func (s *Store) FotoPath(ctx context.Context, id int64) (string, error) {
	var p *string
	err := s.DB.QueryRow(ctx, `SELECT foto_path FROM kunjungan WHERE id=$1`, id).Scan(&p)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && p == nil) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", err
	}
	return *p, nil
}

// HapusKedaluwarsa menghapus kunjungan yang melewati masa retensi beserta tamu yang tidak lagi
// memiliki kunjungan. Mengembalikan path foto yang perlu dihapus dari disk.
func (s *Store) HapusKedaluwarsa(ctx context.Context, sebelum time.Time) ([]string, error) {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	rows, err := tx.Query(ctx, `DELETE FROM kunjungan WHERE waktu_masuk < $1 RETURNING foto_path`, sebelum)
	if err != nil {
		return nil, err
	}
	var paths []string
	for rows.Next() {
		var p *string
		if err := rows.Scan(&p); err != nil {
			rows.Close()
			return nil, err
		}
		if p != nil {
			paths = append(paths, *p)
		}
	}
	rows.Close()
	if _, err := tx.Exec(ctx, `DELETE FROM tamu t WHERE NOT EXISTS (SELECT 1 FROM kunjungan k WHERE k.tamu_id = t.id)`); err != nil {
		return nil, err
	}
	return paths, tx.Commit(ctx)
}

// ---------- Audit ----------

func (s *Store) Audit(ctx context.Context, penggunaID int, aksi, objek, objekID, ket, ip string) {
	var uid any
	if penggunaID > 0 {
		uid = penggunaID
	}
	_, _ = s.DB.Exec(ctx, `INSERT INTO audit_log (pengguna_id, aksi, objek, objek_id, keterangan, ip) VALUES ($1,$2,$3,$4,$5,$6)`,
		uid, aksi, objek, objekID, ket, ip)
}
