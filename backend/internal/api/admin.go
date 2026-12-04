package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/auth"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/store"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/waktu"
)

func pathID(w http.ResponseWriter, r *http.Request) (int, bool) {
	id, err := strconv.Atoi(r.PathValue("id"))
	if err != nil || id <= 0 {
		writeErr(w, 400, "id tidak valid")
		return 0, false
	}
	return id, true
}

// rentangTanggal membaca ?dari=YYYY-MM-DD&sampai=YYYY-MM-DD (inklusif); bawaan hari ini (WIB).
func rentangTanggal(q url.Values) (time.Time, time.Time) {
	loc := waktu.WIB
	now := time.Now().In(loc)
	dari := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, loc)
	sampai := dari.AddDate(0, 0, 1)
	if d, err := time.ParseInLocation("2006-01-02", q.Get("dari"), loc); err == nil {
		dari = d
	}
	if d, err := time.ParseInLocation("2006-01-02", q.Get("sampai"), loc); err == nil {
		sampai = d.AddDate(0, 0, 1)
	}
	return dari, sampai
}

func trimPtr(p *string) *string {
	if p == nil {
		return nil
	}
	v := strings.TrimSpace(*p)
	if v == "" {
		return nil
	}
	return &v
}

// ---------- Pengguna ----------

func (s *Server) listPengguna(w http.ResponseWriter, r *http.Request) {
	ps, err := s.Store.ListPengguna(r.Context())
	if err != nil {
		internalErr(w, err)
		return
	}
	writeJSON(w, 200, ps)
}

func (s *Server) updatePengguna(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in struct {
		Nama  string `json:"nama"`
		Peran string `json:"peran"`
		Aktif bool   `json:"aktif"`
	}
	if json.NewDecoder(r.Body).Decode(&in) != nil || strings.TrimSpace(in.Nama) == "" {
		writeErr(w, 400, "nama wajib diisi")
		return
	}
	if in.Peran != Admin && in.Peran != Resepsionis && in.Peran != Kiosk {
		writeErr(w, 400, "peran harus admin, resepsionis, atau kiosk")
		return
	}
	c := claims(r)
	// Cegah admin mengunci dirinya sendiri (dan berpotensi tidak ada admin tersisa).
	if id == c.UserID && (!in.Aktif || in.Peran != Admin) {
		writeErr(w, 400, "tidak bisa menonaktifkan atau menurunkan peran akun sendiri")
		return
	}
	err := s.Store.UpdatePengguna(r.Context(), id, strings.TrimSpace(in.Nama), in.Peran, in.Aktif)
	if isNotFound(err) {
		writeErr(w, 404, "pengguna tidak ditemukan")
		return
	}
	if err != nil {
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), c.UserID, "ubah_pengguna", "pengguna", strconv.Itoa(id),
		fmt.Sprintf("peran=%s aktif=%t", in.Peran, in.Aktif), s.clientIP(r))
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (s *Server) resetPassword(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in struct {
		Password string `json:"password"`
	}
	if json.NewDecoder(r.Body).Decode(&in) != nil || len(in.Password) < 8 {
		writeErr(w, 400, "password minimal 8 karakter")
		return
	}
	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		internalErr(w, err)
		return
	}
	err = s.Store.SetPassword(r.Context(), id, hash)
	if isNotFound(err) {
		writeErr(w, 404, "pengguna tidak ditemukan")
		return
	}
	if err != nil {
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "reset_password", "pengguna", strconv.Itoa(id), "", s.clientIP(r))
	writeJSON(w, 200, map[string]bool{"ok": true})
}

// ---------- Bidang & pegawai ----------

func (s *Server) updateBidang(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in struct {
		Nama  string `json:"nama"`
		Aktif bool   `json:"aktif"`
	}
	if json.NewDecoder(r.Body).Decode(&in) != nil || strings.TrimSpace(in.Nama) == "" {
		writeErr(w, 400, "nama bidang wajib diisi")
		return
	}
	err := s.Store.UpdateBidang(r.Context(), id, strings.TrimSpace(in.Nama), in.Aktif)
	switch {
	case isNotFound(err):
		writeErr(w, 404, "bidang tidak ditemukan")
	case store.IsUniqueViolation(err):
		writeErr(w, 409, "nama bidang sudah dipakai")
	case err != nil:
		internalErr(w, err)
	default:
		s.Store.Audit(r.Context(), claims(r).UserID, "ubah_bidang", "bidang", strconv.Itoa(id), in.Nama, s.clientIP(r))
		writeJSON(w, 200, map[string]bool{"ok": true})
	}
}

func (s *Server) updatePegawai(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var p store.Pegawai
	if json.NewDecoder(r.Body).Decode(&p) != nil || p.BidangID == 0 || strings.TrimSpace(p.Nama) == "" {
		writeErr(w, 400, "bidang_id dan nama wajib diisi")
		return
	}
	p.ID = id
	p.Nama = strings.TrimSpace(p.Nama)
	p.NIP, p.Jabatan, p.NoHP = trimPtr(p.NIP), trimPtr(p.Jabatan), trimPtr(p.NoHP)
	err := s.Store.UpdatePegawai(r.Context(), p)
	if isNotFound(err) {
		writeErr(w, 404, "pegawai tidak ditemukan")
		return
	}
	if err != nil {
		writeErr(w, 400, "data pegawai tidak valid (periksa bidang)")
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "ubah_pegawai", "pegawai", strconv.Itoa(id), p.Nama, s.clientIP(r))
	writeJSON(w, 200, map[string]bool{"ok": true})
}

// ---------- Log audit ----------

func (s *Server) listAudit(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	dari, sampai := rentangTanggal(q)
	limit, _ := strconv.Atoi(q.Get("limit"))
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	offset, _ := strconv.Atoi(q.Get("offset"))
	if offset < 0 {
		offset = 0
	}
	uid, _ := strconv.Atoi(q.Get("pengguna_id"))
	es, total, err := s.Store.ListAudit(r.Context(), store.FilterAudit{
		Dari: dari, Sampai: sampai, Aksi: q.Get("aksi"), PenggunaID: uid, Limit: limit, Offset: offset,
	})
	if err != nil {
		internalErr(w, err)
		return
	}
	if es == nil {
		es = []store.AuditEntry{}
	}
	writeJSON(w, 200, map[string]any{"data": es, "total": total, "limit": limit, "offset": offset})
}

func (s *Server) listAksiAudit(w http.ResponseWriter, r *http.Request) {
	as, err := s.Store.AksiAudit(r.Context())
	if err != nil {
		internalErr(w, err)
		return
	}
	writeJSON(w, 200, as)
}
