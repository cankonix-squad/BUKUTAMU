package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/auth"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/dukcapil"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/secure"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/store"
)

// ---------- Auth ----------

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	var in struct{ Username, Password string }
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeErr(w, 400, "format permintaan tidak valid")
		return
	}
	ip := s.clientIP(r)
	userKey := strings.ToLower(strings.TrimSpace(in.Username))
	if sisa := max(s.loginIP.Blocked(ip), s.loginUser.Blocked(userKey)); sisa > 0 {
		menit := int(sisa.Minutes()) + 1
		w.Header().Set("Retry-After", strconv.Itoa(int(sisa.Seconds())+1))
		s.Store.Audit(r.Context(), 0, "login_diblokir", "pengguna", in.Username, "", ip)
		writeErr(w, 429, fmt.Sprintf("terlalu banyak percobaan login gagal, coba lagi dalam %d menit", menit))
		return
	}
	p, err := s.Store.PenggunaByUsername(r.Context(), in.Username)
	if err != nil || !auth.CheckPassword(p.PasswordHash, in.Password) {
		s.loginIP.Fail(ip)
		s.loginUser.Fail(userKey)
		s.Store.Audit(r.Context(), 0, "login_gagal", "pengguna", in.Username, "", ip)
		writeErr(w, 401, "username atau password salah")
		return
	}
	if p.Peran == Kiosk {
		izin, err := s.ipKioskDibolehkan(r.Context(), r)
		if err != nil {
			internalErr(w, err)
			return
		}
		if !izin {
			s.Store.Audit(r.Context(), 0, "login_ditolak_ip", "pengguna", in.Username, "akun kiosk", ip)
			writeErr(w, 403, "akun kiosk tidak diizinkan dari alamat ini")
			return
		}
	}
	s.loginUser.Reset(userKey)
	tok, err := s.Auth.Issue(p.ID, p.Nama, p.Peran, p.TokenVersi)
	if err != nil {
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), p.ID, "login", "pengguna", p.Username, "", ip)
	writeJSON(w, 200, map[string]any{"token": tok, "username": p.Username, "nama": p.Nama, "peran": p.Peran})
}

// logout mencabut semua token milik pengguna (semua perangkat ikut keluar).
func (s *Server) logout(w http.ResponseWriter, r *http.Request) {
	c := claims(r)
	if err := s.Store.CabutSesi(r.Context(), c.UserID); err != nil {
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), c.UserID, "logout", "pengguna", "", "", s.clientIP(r))
	w.WriteHeader(http.StatusNoContent)
}

// cekSesi dipakai middleware auth: pengguna harus masih aktif dan versi token cocok.
func (s *Server) cekSesi(ctx context.Context, uid, versi int) (string, error) {
	peran, tv, err := s.Store.SesiPengguna(ctx, uid)
	if err != nil {
		return "", err
	}
	if tv != versi {
		return "", errors.New("token sudah dicabut")
	}
	return peran, nil
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	c := claims(r)
	writeJSON(w, 200, map[string]any{"id": c.UserID, "nama": c.Nama, "peran": c.Peran})
}

// createPengguna (khusus admin) menambah akun admin/resepsionis.
func (s *Server) createPengguna(w http.ResponseWriter, r *http.Request) {
	var in struct{ Username, Nama, Password, Peran string }
	if json.NewDecoder(r.Body).Decode(&in) != nil || in.Username == "" || in.Nama == "" {
		writeErr(w, 400, "username dan nama wajib diisi")
		return
	}
	if len(in.Password) < 8 {
		writeErr(w, 400, "password minimal 8 karakter")
		return
	}
	if in.Peran != Admin && in.Peran != Resepsionis && in.Peran != Kiosk {
		writeErr(w, 400, "peran harus admin, resepsionis, atau kiosk")
		return
	}
	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		internalErr(w, err)
		return
	}
	if err := s.Store.CreatePengguna(r.Context(), in.Username, in.Nama, hash, in.Peran); err != nil {
		writeErr(w, 409, "username sudah dipakai")
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "tambah_pengguna", "pengguna", in.Username, in.Peran, s.clientIP(r))
	writeJSON(w, 201, map[string]bool{"ok": true})
}

// ---------- NIK / Dukcapil ----------

// cekNIK memverifikasi NIK ke Dukcapil, lalu melengkapi No. HP dari kunjungan sebelumnya bila ada.
func (s *Server) cekNIK(w http.ResponseWriter, r *http.Request) {
	nik := r.PathValue("nik")
	if !secure.ValidNIK(nik) {
		writeErr(w, 400, "NIK harus 16 digit angka")
		return
	}
	c := claims(r)
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	defer cancel()

	p, err := s.Dukcapil.CekNIK(ctx, nik)
	s.Store.Audit(r.Context(), c.UserID, "cek_nik", "tamu", secure.MaskNIK(nik), errString(err), s.clientIP(r))

	var noHP string
	if lama, e := s.Store.TamuByNIK(r.Context(), nik); e == nil {
		noHP = lama.NoHP
	}
	switch {
	case err == nil:
		writeJSON(w, 200, map[string]any{"terverifikasi": true, "sumber": "dukcapil", "data": p, "no_hp": noHP})
	case errors.Is(err, dukcapil.ErrDisabled):
		// Tanpa Dukcapil: isi dari kunjungan sebelumnya bila tamu pernah datang.
		if lama, e := s.Store.TamuByNIK(r.Context(), nik); e == nil {
			writeJSON(w, 200, map[string]any{"terverifikasi": false, "sumber": "riwayat", "data": lama, "no_hp": lama.NoHP,
				"peringatan": "Tamu pernah berkunjung. Data diambil dari kunjungan sebelumnya; cocokkan dengan KTP asli"})
			return
		}
		writeJSON(w, 404, map[string]any{"terverifikasi": false, "error": "NIK belum pernah tercatat"})
	case errors.Is(err, dukcapil.ErrNotFound):
		writeJSON(w, 404, map[string]any{"terverifikasi": false, "error": err.Error()})
	default:
		// Dukcapil tidak bisa dihubungi: tawarkan data kunjungan sebelumnya bila ada
		if lama, e := s.Store.TamuByNIK(r.Context(), nik); e == nil {
			writeJSON(w, 200, map[string]any{"terverifikasi": lama.Terverifikasi, "sumber": "riwayat", "data": lama, "no_hp": lama.NoHP,
				"peringatan": "Layanan Dukcapil tidak tersedia, data diambil dari kunjungan sebelumnya"})
			return
		}
		writeJSON(w, 503, map[string]any{"terverifikasi": false, "error": "Layanan Dukcapil tidak tersedia, silakan isi data secara manual"})
	}
}

func errString(err error) string {
	if err == nil {
		return "ok"
	}
	return err.Error()
}

// ---------- Master data ----------

func (s *Server) listBidang(w http.ResponseWriter, r *http.Request) {
	bs, err := s.Store.ListBidang(r.Context(), r.URL.Query().Get("semua") != "1")
	if err != nil {
		internalErr(w, err)
		return
	}
	writeJSON(w, 200, bs)
}

func (s *Server) createBidang(w http.ResponseWriter, r *http.Request) {
	var in struct{ Nama string }
	if json.NewDecoder(r.Body).Decode(&in) != nil || strings.TrimSpace(in.Nama) == "" {
		writeErr(w, 400, "nama bidang wajib diisi")
		return
	}
	id, err := s.Store.CreateBidang(r.Context(), strings.TrimSpace(in.Nama))
	if store.IsUniqueViolation(err) {
		writeErr(w, 409, "nama bidang sudah dipakai")
		return
	}
	if err != nil {
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "tambah_bidang", "bidang", strconv.Itoa(id), in.Nama, s.clientIP(r))
	writeJSON(w, 201, map[string]int{"id": id})
}

func (s *Server) listPegawai(w http.ResponseWriter, r *http.Request) {
	bid, _ := strconv.Atoi(r.URL.Query().Get("bidang_id"))
	semua := r.URL.Query().Get("semua") == "1" && claims(r).Peran == Admin
	ps, err := s.Store.ListPegawai(r.Context(), bid, semua)
	if err != nil {
		internalErr(w, err)
		return
	}
	writeJSON(w, 200, ps)
}

func (s *Server) createPegawai(w http.ResponseWriter, r *http.Request) {
	var p store.Pegawai
	if json.NewDecoder(r.Body).Decode(&p) != nil || p.BidangID == 0 || strings.TrimSpace(p.Nama) == "" {
		writeErr(w, 400, "bidang_id dan nama wajib diisi")
		return
	}
	p.Nama = strings.TrimSpace(p.Nama)
	p.NIP, p.Jabatan, p.NoHP = trimPtr(p.NIP), trimPtr(p.Jabatan), trimPtr(p.NoHP)
	id, err := s.Store.CreatePegawai(r.Context(), p)
	if err != nil {
		writeErr(w, 400, "data pegawai tidak valid (periksa bidang)")
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "tambah_pegawai", "pegawai", strconv.Itoa(id), p.Nama, s.clientIP(r))
	writeJSON(w, 201, map[string]int{"id": id})
}

// ---------- Kunjungan ----------

const maxFoto = 5 << 20 // 5 MB

// createKunjungan menerima multipart/form-data untuk Jalur B (meja): data tamu
// sudah diverifikasi petugas, sehingga kunjungan langsung berstatus check-in.
//   - field "data": JSON {tamu:{...data KTP...}, bidang_id, pegawai_id, keperluan, instansi_asal,
//     persetujuan_pdp, nomor_kartu, kartu_uid}
//   - field "foto": file gambar JPEG/PNG
func (s *Server) createKunjungan(w http.ResponseWriter, r *http.Request) {
	s.simpanKunjungan(w, r, false)
}

// createKunjunganKiosk menerima data yang diisi tamu sendiri. Kunjungan masuk
// antrian berstatus menunggu dan belum diverifikasi.
func (s *Server) createKunjunganKiosk(w http.ResponseWriter, r *http.Request) {
	tutup, err := s.layananTutup(r.Context())
	if err != nil {
		internalErr(w, err)
		return
	}
	if tutup {
		writeErr(w, 403, "layanan buku tamu sudah tutup; silakan datang kembali pada jam layanan")
		return
	}
	s.simpanKunjungan(w, r, true)
}

func (s *Server) simpanKunjungan(w http.ResponseWriter, r *http.Request, kiosk bool) {
	r.Body = http.MaxBytesReader(w, r.Body, maxFoto+1<<20)
	if err := r.ParseMultipartForm(maxFoto); err != nil {
		writeErr(w, 400, "form tidak valid atau foto terlalu besar (maks 5 MB)")
		return
	}
	var in struct {
		Tamu           store.Tamu `json:"tamu"`
		BidangID       int        `json:"bidang_id"`
		PegawaiID      *int       `json:"pegawai_id"`
		PegawaiTujuan  string     `json:"pegawai_tujuan"`
		Keperluan      string     `json:"keperluan"`
		InstansiAsal   *string    `json:"instansi_asal"`
		PersetujuanPDP bool       `json:"persetujuan_pdp"`
		NomorKartu     string     `json:"nomor_kartu"`
		KartuUID       string     `json:"kartu_uid"`
	}
	if err := json.Unmarshal([]byte(r.FormValue("data")), &in); err != nil {
		writeErr(w, 400, "data kunjungan tidak valid")
		return
	}
	t := &in.Tamu
	switch {
	case !secure.ValidNIK(t.NIK):
		writeErr(w, 400, "NIK harus 16 digit angka")
		return
	case strings.TrimSpace(t.Nama) == "":
		writeErr(w, 400, "nama wajib diisi")
		return
	case in.BidangID == 0:
		writeErr(w, 400, "bidang tujuan wajib dipilih")
		return
	case strings.TrimSpace(in.Keperluan) == "":
		writeErr(w, 400, "keperluan wajib diisi")
		return
	case !in.PersetujuanPDP:
		writeErr(w, 400, "tamu harus menyetujui pemrosesan data pribadi")
		return
	}

	// Status verifikasi ditentukan server, bukan klien. Jalur kiosk tidak memanggil
	// Dukcapil: identitas baru diverifikasi petugas terhadap KTP asli saat verifikasi.
	t.Terverifikasi, t.SumberData = false, "manual"
	if !kiosk {
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		if p, err := s.Dukcapil.CekNIK(ctx, t.NIK); err == nil {
			applyDukcapil(t, p)
		}
		cancel()
	}

	var fotoPath *string
	if f, hdr, err := r.FormFile("foto"); err == nil {
		defer f.Close()
		p, err := s.simpanFoto(f, hdr.Header.Get("Content-Type"))
		if err != nil {
			writeErr(w, 400, err.Error())
			return
		}
		fotoPath = &p
	}

	var tujuan *string
	if v := strings.TrimSpace(in.PegawaiTujuan); v != "" && in.PegawaiID == nil {
		if utf8.RuneCountInString(v) > 100 {
			writeErr(w, 400, "nama pegawai yang dituju maksimal 100 karakter")
			return
		}
		tujuan = &v
	}
	nomorKartu := strings.TrimSpace(in.NomorKartu)
	if utf8.RuneCountInString(nomorKartu) > 40 {
		writeErr(w, 400, "nomor kartu maksimal 40 karakter")
		return
	}
	var nomorPtr *string
	if nomorKartu != "" {
		nomorPtr = &nomorKartu
	}
	var uidHash []byte
	if strings.TrimSpace(in.KartuUID) != "" {
		uidHash = s.Store.NIK.HashUID(in.KartuUID)
	}

	c := claims(r)
	now := time.Now()
	k := store.KunjunganBaru{
		BidangID: in.BidangID, PegawaiID: in.PegawaiID, PegawaiTujuan: tujuan,
		Keperluan: strings.TrimSpace(in.Keperluan), InstansiAsal: in.InstansiAsal,
		FotoPath: fotoPath, PersetujuanPDP: in.PersetujuanPDP, DicatatOleh: c.UserID,
		WaktuDaftar: now, KartuUIDHash: uidHash,
	}
	if kiosk {
		k.Sumber, k.Status = "kiosk", "menunggu"
	} else {
		k.Sumber, k.Status = "meja", "checkin"
		k.WaktuCheckin, k.WaktuVerifikasi = &now, &now
		k.DiverifikasiOleh = &c.UserID
		k.NomorKartu = nomorPtr
		if uidHash != nil {
			k.CaraCheckin = ptr("tap")
		} else {
			k.CaraCheckin = ptr("manual")
		}
	}
	var id int64
	var err error
	if kiosk {
		id, err = s.Store.CreateKunjunganKiosk(r.Context(), t, k)
	} else {
		id, err = s.Store.CreateKunjungan(r.Context(), t, k)
	}
	if err != nil {
		if fotoPath != nil {
			os.Remove(filepath.Join(s.StorageDir, *fotoPath))
		}
		if store.IsUniqueViolation(err) {
			writeErr(w, 409, store.ErrKartuDipakai.Error())
			return
		}
		internalErr(w, err)
		return
	}
	jalur := "meja"
	if kiosk {
		jalur = "kiosk"
	}
	s.Store.Audit(r.Context(), c.UserID, "catat_kunjungan", "kunjungan", fmt.Sprint(id), "sumber="+jalur, s.clientIP(r))
	if kiosk {
		writeJSON(w, 201, map[string]any{"id": id, "waktu_daftar": now})
		return
	}
	writeJSON(w, 201, map[string]any{"id": id, "terverifikasi": t.Terverifikasi, "status": "checkin"})
}

func ptr[T any](v T) *T { return &v }

// applyDukcapil menimpa data KTP dengan data resmi Dukcapil agar tidak bisa dimanipulasi.
func applyDukcapil(t *store.Tamu, p *dukcapil.Penduduk) {
	t.Nama, t.TempatLahir, t.TanggalLahir = p.Nama, p.TempatLahir, p.TanggalLahir
	t.JenisKelamin, t.GolonganDarah, t.Alamat = p.JenisKelamin, p.GolonganDarah, p.Alamat
	t.RT, t.RW, t.Kelurahan, t.Kecamatan = p.RT, p.RW, p.Kelurahan, p.Kecamatan
	t.KabupatenKota, t.Provinsi, t.Agama = p.KabupatenKota, p.Provinsi, p.Agama
	t.StatusPerkawinan, t.Pekerjaan, t.Kewarganegaraan = p.StatusPerkawinan, p.Pekerjaan, p.Kewarganegaraan
	t.Terverifikasi, t.SumberData = true, "dukcapil"
}

func (s *Server) simpanFoto(f io.Reader, ctype string) (string, error) {
	head := make([]byte, 512)
	n, _ := io.ReadFull(f, head)
	head = head[:n]
	var ext string
	switch http.DetectContentType(head) {
	case "image/jpeg":
		ext = ".jpg"
	case "image/png":
		ext = ".png"
	default:
		return "", errors.New("foto harus berformat JPEG atau PNG")
	}
	sub := time.Now().Format("2006/01")
	dir := filepath.Join(s.StorageDir, sub)
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return "", err
	}
	rel := filepath.Join(sub, uuid.NewString()+ext)
	out, err := os.OpenFile(filepath.Join(s.StorageDir, rel), os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0o640)
	if err != nil {
		return "", err
	}
	defer out.Close()
	if _, err := out.Write(head); err != nil {
		return "", err
	}
	if _, err := io.Copy(out, io.LimitReader(f, maxFoto)); err != nil {
		return "", err
	}
	return rel, nil
}

func (s *Server) listKunjungan(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	dari, sampai := rentangTanggal(q)
	bid, _ := strconv.Atoi(q.Get("bidang_id"))
	status := strings.TrimSpace(q.Get("status"))
	if status != "" && !statusValid[status] {
		writeErr(w, 400, "status kunjungan tidak valid")
		return
	}
	ks, err := s.Store.ListKunjungan(r.Context(), store.FilterKunjungan{
		Dari: dari, Sampai: sampai, BidangID: bid, Status: status, HanyaAktif: q.Get("aktif") == "1",
	})
	if err != nil {
		internalErr(w, err)
		return
	}
	if ks == nil {
		ks = []store.Kunjungan{}
	}
	writeJSON(w, 200, ks)
}

func (s *Server) detailKunjungan(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, 400, "id tidak valid")
		return
	}
	d, err := s.Store.KunjunganDetail(r.Context(), id)
	if isNotFound(err) {
		writeErr(w, 404, "kunjungan tidak ditemukan")
		return
	}
	if err != nil {
		internalErr(w, err)
		return
	}
	c := claims(r)
	s.Store.Audit(r.Context(), c.UserID, "lihat_detail", "kunjungan", fmt.Sprint(id), d.NIKMasked, s.clientIP(r))
	sembunyikanDetail(d)
	writeJSON(w, 200, d)
}

// sembunyikanDetail menjaga NIK, No. HP, dan tanggal lahir tetap tersamar saat
// detail dibuka. Nilai penuh hanya diberikan lewat endpoint lihat per kolom.
func sembunyikanDetail(d *store.KunjunganDetail) {
	d.Tamu.NIK = d.NIKMasked
	d.Tamu.NoHP = d.NoHPMasked
	d.Tamu.TanggalLahir = d.TanggalLahirMask
}

func (s *Server) lihatData(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, 400, "id tidak valid")
		return
	}
	var in struct {
		Kolom string `json:"kolom"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<10)).Decode(&in); err != nil {
		writeErr(w, 400, "permintaan tidak valid")
		return
	}
	d, err := s.Store.KunjunganDetail(r.Context(), id)
	if isNotFound(err) {
		writeErr(w, 404, "kunjungan tidak ditemukan")
		return
	}
	if err != nil {
		internalErr(w, err)
		return
	}
	var nilai string
	switch in.Kolom {
	case "nik":
		nilai = d.Tamu.NIK
	case "no_hp":
		nilai = d.Tamu.NoHP
	case "tanggal_lahir":
		nilai = d.Tamu.TanggalLahir
	default:
		writeErr(w, 400, "kolom harus nik, no_hp, atau tanggal_lahir")
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "lihat_data", "kunjungan", fmt.Sprint(id),
		"kolom="+in.Kolom+" "+d.NIKMasked, s.clientIP(r))
	writeJSON(w, 200, map[string]string{"kolom": in.Kolom, "nilai": nilai})
}

func (s *Server) checkinKunjungan(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, 400, "id tidak valid")
		return
	}
	var in struct {
		NomorKartu string `json:"nomor_kartu"`
		KartuUID   string `json:"kartu_uid"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 4<<10)).Decode(&in)
	nomor := strings.TrimSpace(in.NomorKartu)
	var nomorPtr *string
	if nomor != "" {
		if utf8.RuneCountInString(nomor) > 40 {
			writeErr(w, 400, "nomor kartu maksimal 40 karakter")
			return
		}
		nomorPtr = &nomor
	}
	var uidHash []byte
	if strings.TrimSpace(in.KartuUID) != "" {
		uidHash = s.Store.NIK.HashUID(in.KartuUID)
	}
	cara := "manual"
	if uidHash != nil {
		cara = "tap"
	}
	err = s.Store.CheckinKunjungan(r.Context(), id, nomorPtr, uidHash, cara)
	switch {
	case isNotFound(err):
		writeErr(w, 404, "kunjungan tidak ditemukan")
		return
	case errors.Is(err, store.ErrBelumVerifikasi):
		writeErr(w, 409, "kunjungan belum diverifikasi petugas")
		return
	case errors.Is(err, store.ErrKartuDipakai):
		writeErr(w, 409, store.ErrKartuDipakai.Error())
		return
	case errors.Is(err, store.ErrStatus):
		writeErr(w, 409, "kunjungan tidak dalam status menunggu")
		return
	case err != nil:
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "checkin", "kunjungan", fmt.Sprint(id), "cara="+cara, s.clientIP(r))
	writeJSON(w, 200, map[string]any{"ok": true, "status": "checkin", "cara_checkin": cara})
}

func (s *Server) checkout(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, 400, "id tidak valid")
		return
	}
	var in struct {
		KartuUID string `json:"kartu_uid"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 4<<10)).Decode(&in)
	var uidHash []byte
	cara := "manual"
	if strings.TrimSpace(in.KartuUID) != "" {
		uidHash = s.Store.NIK.HashUID(in.KartuUID)
		cara = "tap"
	}
	err = s.Store.CheckoutKunjungan(r.Context(), id, uidHash)
	switch {
	case isNotFound(err):
		writeErr(w, 404, "kunjungan tidak ditemukan")
		return
	case errors.Is(err, store.ErrUIDTidakCocok):
		writeErr(w, 409, "UID KTP tidak cocok dengan kunjungan ini; gunakan nomor kartu atau cari nama")
		return
	case errors.Is(err, store.ErrStatus):
		writeErr(w, 404, "kunjungan tidak ditemukan atau belum check-in")
		return
	case err != nil:
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "checkout", "kunjungan", fmt.Sprint(id), "cara="+cara, s.clientIP(r))
	writeJSON(w, 200, map[string]any{"ok": true, "status": "checkout"})
}

func (s *Server) tapCheckin(w http.ResponseWriter, r *http.Request) {
	uidHash, ok := s.bacaUID(w, r)
	if !ok {
		return
	}
	id, err := s.Store.KunjunganIDByUID(r.Context(), uidHash, "menunggu", awalHariWIB(time.Now()))
	switch {
	case isNotFound(err):
		writeErr(w, 404, "tidak ada tamu menunggu dengan KTP ini; gunakan nomor kartu atau pilih dari antrian")
		return
	case errors.Is(err, store.ErrGanda):
		writeErr(w, 409, store.ErrGanda.Error())
		return
	case err != nil:
		internalErr(w, err)
		return
	}
	err = s.Store.CheckinKunjungan(r.Context(), id, nil, uidHash, "tap")
	switch {
	case errors.Is(err, store.ErrBelumVerifikasi):
		writeErr(w, 409, "tamu belum diverifikasi petugas; buka antrian dan verifikasi KTP asli lebih dulu")
		return
	case errors.Is(err, store.ErrStatus):
		writeErr(w, 409, "kunjungan tidak dalam status menunggu")
		return
	case err != nil:
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "checkin", "kunjungan", fmt.Sprint(id), "cara=tap", s.clientIP(r))
	writeJSON(w, 200, map[string]any{"ok": true, "id": id, "status": "checkin"})
}

func (s *Server) tapCheckout(w http.ResponseWriter, r *http.Request) {
	uidHash, ok := s.bacaUID(w, r)
	if !ok {
		return
	}
	id, err := s.Store.KunjunganIDByUID(r.Context(), uidHash, "checkin", awalHariWIB(time.Now()).AddDate(0, 0, -7))
	switch {
	case isNotFound(err):
		writeErr(w, 404, "tidak ada tamu check-in dengan KTP ini; gunakan nomor kartu atau cari nama")
		return
	case errors.Is(err, store.ErrGanda):
		writeErr(w, 409, store.ErrGanda.Error())
		return
	case err != nil:
		internalErr(w, err)
		return
	}
	if err := s.Store.CheckoutKunjungan(r.Context(), id, uidHash); err != nil {
		if errors.Is(err, store.ErrStatus) {
			writeErr(w, 409, "kunjungan sudah check-out")
			return
		}
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "checkout", "kunjungan", fmt.Sprint(id), "cara=tap", s.clientIP(r))
	writeJSON(w, 200, map[string]any{"ok": true, "id": id, "status": "checkout"})
}

func (s *Server) bacaUID(w http.ResponseWriter, r *http.Request) ([]byte, bool) {
	var in struct {
		KartuUID string `json:"kartu_uid"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<10)).Decode(&in); err != nil || strings.TrimSpace(in.KartuUID) == "" {
		writeErr(w, 400, "UID KTP wajib dikirim")
		return nil, false
	}
	return s.Store.NIK.HashUID(in.KartuUID), true
}

func (s *Server) foto(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeErr(w, 400, "id tidak valid")
		return
	}
	rel, err := s.Store.FotoPath(r.Context(), id)
	if err != nil {
		if isNotFound(err) {
			writeErr(w, 404, "foto tidak ada")
			return
		}
		internalErr(w, err)
		return
	}
	full := filepath.Join(s.StorageDir, filepath.Clean("/"+rel))
	s.Store.Audit(r.Context(), claims(r).UserID, "lihat_foto", "kunjungan", fmt.Sprint(id), "", s.clientIP(r))
	w.Header().Set("Cache-Control", "private, no-store")
	http.ServeFile(w, r, full)
}
