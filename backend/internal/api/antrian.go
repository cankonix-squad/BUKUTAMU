package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/store"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/waktu"
)

func pathID64(w http.ResponseWriter, r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		writeErr(w, 400, "id tidak valid")
		return 0, false
	}
	return id, true
}

func (s *Server) listAntrian(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	var dari, sampai time.Time
	if t, err := time.ParseInLocation("2006-01-02", q.Get("tanggal"), waktu.WIB); err == nil {
		dari, sampai = t, t.AddDate(0, 0, 1)
	} else {
		dari, sampai = rentangTanggal(q)
	}
	ks, err := s.Store.Antrian(r.Context(), dari, sampai)
	if err != nil {
		internalErr(w, err)
		return
	}
	if ks == nil {
		ks = []store.Kunjungan{}
	}
	writeJSON(w, 200, ks)
}

func (s *Server) panggilAntrian(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID64(w, r)
	if !ok {
		return
	}
	if err := s.Store.PanggilAntrian(r.Context(), id); err != nil {
		if errors.Is(err, store.ErrStatus) {
			writeErr(w, 409, "kunjungan tidak dalam status menunggu")
			return
		}
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "panggil_antrian", "kunjungan", fmt.Sprint(id), "", s.clientIP(r))
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (s *Server) verifikasiAntrian(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID64(w, r)
	if !ok {
		return
	}
	var in struct {
		Tamu          store.Tamu `json:"tamu"`
		BidangID      int        `json:"bidang_id"`
		PegawaiID     *int       `json:"pegawai_id"`
		PegawaiTujuan string     `json:"pegawai_tujuan"`
		Keperluan     string     `json:"keperluan"`
		InstansiAsal  *string    `json:"instansi_asal"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&in); err != nil {
		writeErr(w, 400, "data verifikasi tidak valid")
		return
	}
	in.Tamu.Nama = strings.TrimSpace(in.Tamu.Nama)
	in.Keperluan = strings.TrimSpace(in.Keperluan)
	if in.Tamu.Nama == "" {
		writeErr(w, 400, "nama wajib diisi")
		return
	}
	if in.BidangID == 0 {
		writeErr(w, 400, "bidang tujuan wajib dipilih")
		return
	}
	if in.Keperluan == "" {
		writeErr(w, 400, "keperluan wajib diisi")
		return
	}
	var tujuan *string
	if v := strings.TrimSpace(in.PegawaiTujuan); v != "" && in.PegawaiID == nil {
		if utf8.RuneCountInString(v) > 100 {
			writeErr(w, 400, "nama pegawai yang dituju maksimal 100 karakter")
			return
		}
		tujuan = &v
	}
	err := s.Store.VerifikasiKunjungan(r.Context(), id, claims(r).UserID, store.DataVerifikasi{
		Tamu: in.Tamu, BidangID: in.BidangID, PegawaiID: in.PegawaiID,
		PegawaiTujuan: tujuan, Keperluan: in.Keperluan, InstansiAsal: in.InstansiAsal,
	})
	switch {
	case isNotFound(err):
		writeErr(w, 404, "kunjungan tidak ditemukan")
		return
	case errors.Is(err, store.ErrStatus):
		writeErr(w, 409, "kunjungan tidak dalam status menunggu")
		return
	case err != nil:
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "verifikasi_tamu", "kunjungan", fmt.Sprint(id), "verifikasi KTP asli", s.clientIP(r))
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (s *Server) tolakAntrian(w http.ResponseWriter, r *http.Request) {
	s.tutupAntrian(w, r, "ditolak", true)
}

func (s *Server) batalAntrian(w http.ResponseWriter, r *http.Request) {
	s.tutupAntrian(w, r, "batal", false)
}

func (s *Server) tutupAntrian(w http.ResponseWriter, r *http.Request, status string, alasanWajib bool) {
	id, ok := pathID64(w, r)
	if !ok {
		return
	}
	var in struct {
		Alasan string `json:"alasan"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 8<<10)).Decode(&in)
	in.Alasan = strings.TrimSpace(in.Alasan)
	if alasanWajib && in.Alasan == "" {
		writeErr(w, 400, "alasan wajib diisi")
		return
	}
	if utf8.RuneCountInString(in.Alasan) > 300 {
		writeErr(w, 400, "alasan maksimal 300 karakter")
		return
	}
	if err := s.Store.TutupAntrian(r.Context(), id, status); err != nil {
		if errors.Is(err, store.ErrStatus) {
			writeErr(w, 409, "kunjungan tidak dalam status menunggu")
			return
		}
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, status+"_kunjungan", "kunjungan", fmt.Sprint(id), in.Alasan, s.clientIP(r))
	writeJSON(w, 200, map[string]any{"ok": true, "status": status})
}
