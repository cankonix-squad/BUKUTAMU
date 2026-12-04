package api

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/store"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/waktu"
)

var statusValid = map[string]bool{
	"menunggu": true, "checkin": true, "checkout": true,
	"ditolak": true, "batal": true, "kedaluwarsa": true,
}

func awalHariWIB(t time.Time) time.Time { return waktu.AwalHari(t) }

// layananTutup: true bila waktu sekarang sudah melewati jam tutup layanan pada hari ini (WIB).
func (s *Server) layananTutup(ctx context.Context) (bool, error) {
	p, err := s.Store.Pengaturan(ctx)
	if err != nil {
		return false, err
	}
	now := time.Now()
	tutup, err := waktu.JamHariIni(now, p.JamTutup)
	if err != nil {
		return false, err
	}
	return !now.Before(tutup), nil
}

// pengaturanUmum hanya memuat nilai yang dibutuhkan form; daftar IP kiosk tetap rahasia.
func (s *Server) pengaturanUmum(w http.ResponseWriter, r *http.Request) {
	p, err := s.Store.Pengaturan(r.Context())
	if err != nil {
		internalErr(w, err)
		return
	}
	tutup := false
	now := time.Now()
	if jt, err := waktu.JamHariIni(now, p.JamTutup); err == nil {
		tutup = !now.Before(jt)
	}
	writeJSON(w, 200, map[string]any{
		"jam_tutup":            p.JamTutup,
		"tutup":                tutup,
		"batas_diam_kiosk_dtk": p.BatasDiamKioskDtk,
		"batas_diam_form_dtk":  p.BatasDiamFormDtk,
	})
}

func (s *Server) getPengaturan(w http.ResponseWriter, r *http.Request) {
	p, err := s.Store.Pengaturan(r.Context())
	if err != nil {
		internalErr(w, err)
		return
	}
	writeJSON(w, 200, p)
}

func (s *Server) updatePengaturan(w http.ResponseWriter, r *http.Request) {
	var in store.PengaturanLayanan
	if err := json.NewDecoder(io.LimitReader(r.Body, 16<<10)).Decode(&in); err != nil {
		writeErr(w, 400, "data pengaturan tidak valid")
		return
	}
	jam, err := time.Parse("15:04", strings.TrimSpace(in.JamTutup))
	if err != nil {
		writeErr(w, 400, "jam tutup harus berformat HH:MM")
		return
	}
	in.JamTutup = fmt.Sprintf("%02d:%02d", jam.Hour(), jam.Minute())
	if in.BatasDiamKioskDtk < 15 || in.BatasDiamKioskDtk > 3600 {
		writeErr(w, 400, "batas diam kiosk harus 15–3600 detik")
		return
	}
	if in.BatasDiamFormDtk < 15 || in.BatasDiamFormDtk > 3600 {
		writeErr(w, 400, "batas diam form harus 15–3600 detik")
		return
	}
	in.IPKioskIzin = strings.TrimSpace(in.IPKioskIzin)
	if len(in.IPKioskIzin) > 2000 {
		writeErr(w, 400, "daftar IP terlalu panjang")
		return
	}
	daftar, err := ParseIPList(in.IPKioskIzin)
	if err != nil {
		writeErr(w, 400, "daftar IP kiosk tidak valid: "+err.Error())
		return
	}
	if AdaTumpangTindih(daftar, s.TrustedProxies) {
		writeErr(w, 400, "IP kiosk tidak boleh berada dalam rentang TRUSTED_PROXIES (proxy); "+
			"persempit TRUSTED_PROXIES ke subnet proxy yang sebenarnya")
		return
	}
	if err := s.Store.UpdatePengaturan(r.Context(), in); err != nil {
		internalErr(w, err)
		return
	}
	s.Store.Audit(r.Context(), claims(r).UserID, "ubah_pengaturan", "pengaturan", "1",
		fmt.Sprintf("jam_tutup=%s kiosk=%d form=%d", in.JamTutup, in.BatasDiamKioskDtk, in.BatasDiamFormDtk), s.clientIP(r))
	writeJSON(w, 200, map[string]bool{"ok": true})
}
