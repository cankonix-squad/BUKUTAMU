package api

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/dukcapil"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/store"
)

const maxLogo = 512 << 10 // 512 KB

// getIdentitas bersifat publik karena dipakai halaman login.
func (s *Server) getIdentitas(w http.ResponseWriter, r *http.Request) {
	i, err := s.Store.GetIdentitas(r.Context())
	if err != nil {
		internalErr(w, err)
		return
	}
	writeJSON(w, 200, struct {
		store.Identitas
		DukcapilAktif bool `json:"dukcapil_aktif"`
	}{i, dukcapil.Aktif(s.Dukcapil)})
}

func (s *Server) updateIdentitas(w http.ResponseWriter, r *http.Request) {
	var in store.Identitas
	if json.NewDecoder(io.LimitReader(r.Body, 16<<10)).Decode(&in) != nil {
		writeErr(w, 400, "data tidak valid")
		return
	}
	in.NamaInstansi = strings.TrimSpace(in.NamaInstansi)
	in.NamaDaerah = strings.TrimSpace(in.NamaDaerah)
	in.NamaSingkat = strings.TrimSpace(in.NamaSingkat)
	in.Alamat = strings.TrimSpace(in.Alamat)
	if in.NamaInstansi == "" {
		writeErr(w, 400, "nama instansi wajib diisi")
		return
	}
	for _, v := range []struct {
		s   string
		max int
	}{{in.NamaInstansi, 120}, {in.NamaDaerah, 80}, {in.NamaSingkat, 30}, {in.Alamat, 300}} {
		if utf8.RuneCountInString(v.s) > v.max {
			writeErr(w, 400, "isian terlalu panjang")
			return
		}
	}
	if err := s.Store.UpdateIdentitas(r.Context(), in); err != nil {
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "ubah_identitas", "identitas", "1", in.NamaInstansi, s.clientIP(r))
	writeJSON(w, 200, map[string]bool{"ok": true})
}

// logo bersifat publik. Bila belum diunggah, 404 dan frontend memakai logo bawaan.
func (s *Server) logo(w http.ResponseWriter, r *http.Request) {
	b, tipe, t, err := s.Store.Logo(r.Context())
	if isNotFound(err) {
		writeErr(w, 404, "logo belum diunggah")
		return
	}
	if err != nil {
		internalErr(w, err)
		return
	}
	w.Header().Set("Content-Type", tipe)
	w.Header().Set("Cache-Control", "public, max-age=300")
	w.Header().Set("Content-Security-Policy", "default-src 'none'")
	http.ServeContent(w, r, "", t, bytes.NewReader(b))
}

// uploadLogo menerima PNG, JPEG, atau WebP. SVG ditolak karena bisa memuat skrip.
func (s *Server) uploadLogo(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxLogo+(64<<10))
	f, _, err := r.FormFile("logo")
	if err != nil {
		writeErr(w, 400, "file logo wajib diunggah (maks. 512 KB)")
		return
	}
	defer f.Close()
	b, err := io.ReadAll(io.LimitReader(f, maxLogo+1))
	if err != nil || len(b) == 0 || len(b) > maxLogo {
		writeErr(w, 400, "ukuran logo maksimal 512 KB")
		return
	}
	tipe := http.DetectContentType(b)
	switch tipe {
	case "image/png", "image/jpeg", "image/webp":
	default:
		writeErr(w, 400, "format logo harus PNG, JPEG, atau WebP")
		return
	}
	if err := s.Store.SetLogo(r.Context(), b, tipe); err != nil {
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "ubah_logo", "identitas", "1", tipe, s.clientIP(r))
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (s *Server) hapusLogo(w http.ResponseWriter, r *http.Request) {
	if err := s.Store.SetLogo(r.Context(), nil, ""); err != nil {
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "hapus_logo", "identitas", "1", "", s.clientIP(r))
	writeJSON(w, 200, map[string]bool{"ok": true})
}
