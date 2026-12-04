// Package api berisi HTTP handler REST untuk aplikasi buku tamu.
package api

import (
	"encoding/json"
	"errors"
	"log"
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/auth"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/dukcapil"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/store"
)

type Server struct {
	Store      *store.Store
	Auth       *auth.Manager
	Dukcapil   dukcapil.Client
	StorageDir string
	CORSOrigin string
	// TrustedProxies: alamat reverse proxy yang boleh mengisi X-Forwarded-For.
	TrustedProxies []*net.IPNet

	loginIP   *loginLimiter
	loginUser *loginLimiter
	// proxyWarn membatasi peringatan salah konfigurasi proxy agar tidak membanjiri log.
	proxyWarn sync.Once
}

const (
	Admin       = "admin"
	Resepsionis = "resepsionis"
	Kiosk       = "kiosk"
)

func (s *Server) Routes() http.Handler {
	s.loginIP = newLoginLimiter(20, 15*time.Minute)
	s.loginUser = newLoginLimiter(5, 15*time.Minute)
	if s.Auth.Check == nil {
		s.Auth.Check = s.cekSesi
	}

	mux := http.NewServeMux()
	semua := s.Auth.Require(Admin, Resepsionis, Kiosk)
	staf := s.Auth.Require(Admin, Resepsionis)
	admin := s.Auth.Require(Admin)
	kiosk := s.Auth.Require(Kiosk)

	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("POST /api/auth/login", s.login)
	mux.HandleFunc("GET /api/identitas", s.getIdentitas)
	mux.HandleFunc("GET /api/identitas/logo", s.logo)
	mux.Handle("PUT /api/identitas", admin(http.HandlerFunc(s.updateIdentitas)))
	mux.Handle("PUT /api/identitas/logo", admin(http.HandlerFunc(s.uploadLogo)))
	mux.Handle("DELETE /api/identitas/logo", admin(http.HandlerFunc(s.hapusLogo)))

	// Semua peran (termasuk kiosk); akun kiosk dibatasi IP pada middleware.
	mux.Handle("POST /api/auth/logout", semua(s.batasiKiosk(http.HandlerFunc(s.logout))))
	mux.Handle("GET /api/me", semua(s.batasiKiosk(http.HandlerFunc(s.me))))
	mux.Handle("GET /api/wilayah", semua(s.batasiKiosk(http.HandlerFunc(s.listWilayah))))
	mux.Handle("GET /api/bidang", semua(s.batasiKiosk(http.HandlerFunc(s.listBidang))))
	mux.Handle("GET /api/pegawai", semua(s.batasiKiosk(http.HandlerFunc(s.listPegawai))))
	mux.Handle("GET /api/pengaturan/umum", semua(s.batasiKiosk(http.HandlerFunc(s.pengaturanUmum))))

	// Hanya staf: tidak pernah menerima data tamu di kiosk.
	mux.Handle("GET /api/nik/{nik}", staf(http.HandlerFunc(s.cekNIK)))
	mux.Handle("POST /api/bidang", admin(http.HandlerFunc(s.createBidang)))
	mux.Handle("POST /api/pegawai", admin(http.HandlerFunc(s.createPegawai)))
	mux.Handle("PUT /api/bidang/{id}", admin(http.HandlerFunc(s.updateBidang)))
	mux.Handle("PUT /api/pegawai/{id}", admin(http.HandlerFunc(s.updatePegawai)))
	mux.Handle("GET /api/pengguna", admin(http.HandlerFunc(s.listPengguna)))
	mux.Handle("POST /api/pengguna", admin(http.HandlerFunc(s.createPengguna)))
	mux.Handle("PUT /api/pengguna/{id}", admin(http.HandlerFunc(s.updatePengguna)))
	mux.Handle("POST /api/pengguna/{id}/password", admin(http.HandlerFunc(s.resetPassword)))
	mux.Handle("GET /api/pengaturan", admin(http.HandlerFunc(s.getPengaturan)))
	mux.Handle("PUT /api/pengaturan", admin(http.HandlerFunc(s.updatePengaturan)))
	mux.Handle("GET /api/audit", admin(http.HandlerFunc(s.listAudit)))
	mux.Handle("GET /api/audit/aksi", admin(http.HandlerFunc(s.listAksiAudit)))

	mux.Handle("GET /api/antrian", staf(http.HandlerFunc(s.listAntrian)))
	mux.Handle("POST /api/antrian/{id}/panggil", staf(http.HandlerFunc(s.panggilAntrian)))
	mux.Handle("POST /api/antrian/{id}/verifikasi", staf(http.HandlerFunc(s.verifikasiAntrian)))
	mux.Handle("POST /api/antrian/{id}/tolak", staf(http.HandlerFunc(s.tolakAntrian)))
	mux.Handle("POST /api/antrian/{id}/batal", staf(http.HandlerFunc(s.batalAntrian)))
	mux.Handle("GET /api/kunjungan", staf(http.HandlerFunc(s.listKunjungan)))
	mux.Handle("POST /api/kunjungan", staf(http.HandlerFunc(s.createKunjungan)))
	mux.Handle("GET /api/kunjungan/{id}", staf(http.HandlerFunc(s.detailKunjungan)))
	mux.Handle("POST /api/kunjungan/{id}/lihat", staf(http.HandlerFunc(s.lihatData)))
	mux.Handle("POST /api/kunjungan/{id}/checkin", staf(http.HandlerFunc(s.checkinKunjungan)))
	mux.Handle("POST /api/kunjungan/{id}/keluar", staf(http.HandlerFunc(s.checkout)))
	mux.Handle("GET /api/kunjungan/{id}/foto", staf(http.HandlerFunc(s.foto)))
	mux.Handle("POST /api/tap/checkin", staf(http.HandlerFunc(s.tapCheckin)))
	mux.Handle("POST /api/tap/checkout", staf(http.HandlerFunc(s.tapCheckout)))

	// Jalur A: tamu mengisi sendiri di kiosk.
	mux.Handle("POST /api/kiosk/kunjungan", kiosk(s.batasiKiosk(http.HandlerFunc(s.createKunjunganKiosk))))

	return s.cors(securityHeaders(mux))
}

func (s *Server) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.CORSOrigin != "" {
			w.Header().Set("Access-Control-Allow-Origin", s.CORSOrigin)
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Cache-Control", "no-store") // data pribadi jangan di-cache
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func internalErr(w http.ResponseWriter, err error) {
	log.Printf("internal error: %v", err)
	writeErr(w, 500, "terjadi kesalahan pada server")
}

func claims(r *http.Request) *auth.Claims {
	c, _ := auth.FromContext(r.Context())
	if c == nil {
		return &auth.Claims{}
	}
	return c
}

func isNotFound(err error) bool { return errors.Is(err, store.ErrNotFound) }
