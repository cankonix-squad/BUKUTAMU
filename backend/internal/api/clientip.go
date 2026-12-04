package api

import (
	"fmt"
	"log"
	"net"
	"net/http"
	"strings"
)

// ParseTrustedProxies membaca daftar CIDR/IP dipisah koma, mis. "127.0.0.1,172.16.0.0/12".
func ParseTrustedProxies(s string) ([]*net.IPNet, error) {
	out, err := ParseIPList(s)
	if err != nil {
		return nil, fmt.Errorf("TRUSTED_PROXIES: %w", err)
	}
	return out, nil
}

// ParseIPList membaca daftar IP/CIDR yang dipisah koma, spasi, atau baris baru.
func ParseIPList(s string) ([]*net.IPNet, error) {
	var out []*net.IPNet
	for _, part := range strings.FieldsFunc(s, func(r rune) bool {
		return r == ',' || r == '\n' || r == '\r' || r == '\t' || r == ' '
	}) {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		if !strings.Contains(part, "/") {
			if ip := net.ParseIP(part); ip != nil && ip.To4() != nil {
				part += "/32"
			} else {
				part += "/128"
			}
		}
		_, n, err := net.ParseCIDR(part)
		if err != nil {
			return nil, fmt.Errorf("%q bukan IP/CIDR yang valid", part)
		}
		out = append(out, n)
	}
	return out, nil
}

// IPDiizinkan: daftar kosong berarti tidak dibatasi.
func IPDiizinkan(ip string, daftar []*net.IPNet) bool {
	if len(daftar) == 0 {
		return true
	}
	parsed := net.ParseIP(ip)
	if parsed == nil {
		return false
	}
	for _, n := range daftar {
		if n.Contains(parsed) {
			return true
		}
	}
	return false
}

// AdaTumpangTindih: true bila dua daftar jaringan beririsan. Blok CIDR selalu
// bersarang atau terpisah, sehingga cukup memeriksa alamat dasar masing-masing.
func AdaTumpangTindih(a, b []*net.IPNet) bool {
	for _, x := range a {
		for _, y := range b {
			if x.Contains(y.IP) || y.Contains(x.IP) {
				return true
			}
		}
	}
	return false
}

func (s *Server) trusted(ip net.IP) bool {
	for _, n := range s.TrustedProxies {
		if n.Contains(ip) {
			return true
		}
	}
	return false
}

// clientIP mengembalikan IP asli klien. X-Forwarded-For hanya dipercaya bila
// koneksi datang dari proxy tepercaya; daftar dibaca dari kanan dan IP pertama
// yang bukan proxy tepercaya dianggap IP klien, sehingga nilai palsu yang
// disisipkan klien di sebelah kiri diabaikan.
func (s *Server) clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	remote := net.ParseIP(host)
	if remote == nil || !s.trusted(remote) {
		// Peer yang mengirim X-Forwarded-For tetapi tidak terdaftar hampir pasti
		// berarti TRUSTED_PROXIES salah isi: IP klien akan tercatat sebagai IP
		// proxy. Beri tanda sekali agar salah konfigurasi tidak diam-diam.
		if r.Header.Get("X-Forwarded-For") != "" {
			s.proxyWarn.Do(func() {
				log.Printf("PERINGATAN: request dari %s membawa X-Forwarded-For, tetapi alamat itu "+
					"tidak ada di TRUSTED_PROXIES. IP klien di log audit akan tercatat sebagai %s. "+
					"Periksa TRUSTED_PROXIES (subnet jaringan internal dan subnet proxy).", host, host)
			})
		}
		return host
	}
	peer := host
	hops := strings.Split(r.Header.Get("X-Forwarded-For"), ",")
	ditemukan := false
	for i := len(hops) - 1; i >= 0; i-- {
		ip := net.ParseIP(strings.TrimSpace(hops[i]))
		if ip == nil {
			break
		}
		if !s.trusted(ip) {
			return ip.String()
		}
		host = ip.String()
		ditemukan = true
	}
	if ditemukan {
		// Seluruh hop tepercaya. Jangan memakai header yang tidak memuat IP klien
		// yang bisa dibedakan dari proxy: kembalikan peer langsung agar IP palsu
		// di dalam rentang proxy tidak diterima sebagai klien.
		return peer
	}
	return host
}
