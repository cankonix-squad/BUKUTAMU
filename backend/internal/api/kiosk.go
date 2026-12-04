package api

import (
	"context"
	"net/http"
)

// batasiKiosk memeriksa daftar IP akun kiosk pada setiap request. Peran lain
// langsung diteruskan tanpa membaca pengaturan.
func (s *Server) batasiKiosk(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c := claims(r)
		if c.Peran != Kiosk {
			next.ServeHTTP(w, r)
			return
		}
		izin, err := s.ipKioskDibolehkan(r.Context(), r)
		if err != nil {
			internalErr(w, err)
			return
		}
		if !izin {
			writeErr(w, 403, "akun kiosk tidak diizinkan dari alamat ini")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) ipKioskDibolehkan(ctx context.Context, r *http.Request) (bool, error) {
	p, err := s.Store.Pengaturan(ctx)
	if err != nil {
		return false, err
	}
	daftar, err := ParseIPList(p.IPKioskIzin)
	if err != nil {
		return false, err
	}
	return IPDiizinkan(s.clientIP(r), daftar), nil
}
