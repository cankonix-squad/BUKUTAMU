package api

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/auth"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/store"
)

func TestLoginLimiter(t *testing.T) {
	now := time.Unix(0, 0)
	l := newLoginLimiter(3, time.Minute)
	l.now = func() time.Time { return now }
	for i := 0; i < 3; i++ {
		if l.Blocked("a") > 0 {
			t.Fatalf("diblokir terlalu cepat pada percobaan %d", i)
		}
		l.Fail("a")
	}
	if l.Blocked("a") == 0 {
		t.Fatal("harus diblokir setelah 3 gagal")
	}
	if l.Blocked("b") > 0 {
		t.Fatal("kunci lain tidak boleh ikut diblokir")
	}
	now = now.Add(time.Minute)
	if l.Blocked("a") > 0 {
		t.Fatal("blokir harus selesai setelah window")
	}
	l.Fail("a")
	l.Reset("a")
	if l.Blocked("a") > 0 {
		t.Fatal("reset harus menghapus hitungan")
	}
}

func TestClientIP(t *testing.T) {
	proxies, err := ParseTrustedProxies("127.0.0.1, 10.0.0.0/8")
	if err != nil {
		t.Fatal(err)
	}
	s := &Server{TrustedProxies: proxies}
	cases := []struct{ remote, xff, want string }{
		{"203.0.113.5:1234", "1.2.3.4", "203.0.113.5"},              // bukan proxy: XFF diabaikan
		{"127.0.0.1:1234", "198.51.100.7", "198.51.100.7"},          // lewat proxy
		{"127.0.0.1:1234", "6.6.6.6, 198.51.100.7", "198.51.100.7"}, // nilai palsu di kiri diabaikan
		{"127.0.0.1:1234", "198.51.100.7, 10.1.1.1", "198.51.100.7"},
		{"127.0.0.1:1234", "", "127.0.0.1"},
		{"127.0.0.1:1234", "bukan-ip", "127.0.0.1"},
	}
	for _, c := range cases {
		r := httptest.NewRequest("GET", "/", nil)
		r.RemoteAddr = c.remote
		if c.xff != "" {
			r.Header.Set("X-Forwarded-For", c.xff)
		}
		if got := s.clientIP(r); got != c.want {
			t.Errorf("remote=%s xff=%q: dapat %s, harus %s", c.remote, c.xff, got, c.want)
		}
	}
	if _, err := ParseTrustedProxies("x.y"); err == nil {
		t.Error("CIDR tidak valid harus error")
	}
}

func TestClientIPAllTrustedHops(t *testing.T) {
	proxies, err := ParseTrustedProxies("127.0.0.1,172.16.0.0/12")
	if err != nil {
		t.Fatal(err)
	}
	s := &Server{TrustedProxies: proxies}
	r := httptest.NewRequest("GET", "/", nil)
	r.RemoteAddr = "127.0.0.1:1234"
	r.Header.Set("X-Forwarded-For", "172.18.0.9, 172.18.0.2")
	if got := s.clientIP(r); got != "127.0.0.1" {
		t.Fatalf("rantai yang seluruhnya proxy harus mengembalikan peer, dapat %s", got)
	}
}

func TestParseIPList(t *testing.T) {
	daftar, err := ParseIPList("192.168.1.10\n10.0.0.0/8, ::1")
	if err != nil {
		t.Fatal(err)
	}
	if !IPDiizinkan("192.168.1.10", daftar) || !IPDiizinkan("10.2.3.4", daftar) || !IPDiizinkan("::1", daftar) {
		t.Fatal("IP yang diizinkan tidak dikenali")
	}
	if IPDiizinkan("192.168.1.11", daftar) {
		t.Fatal("IP di luar daftar tidak boleh diizinkan")
	}
	if !IPDiizinkan("203.0.113.9", nil) {
		t.Fatal("daftar kosong berarti tidak dibatasi")
	}
	if _, err := ParseIPList("bukan-ip"); err == nil {
		t.Fatal("IP tidak valid harus error")
	}
}

func TestAdaTumpangTindih(t *testing.T) {
	proxy, _ := ParseIPList("172.18.0.0/16")
	kioskDalam, _ := ParseIPList("172.18.5.10")
	kioskLuar, _ := ParseIPList("10.10.1.50")
	if !AdaTumpangTindih(proxy, kioskDalam) {
		t.Fatal("IP kiosk di dalam subnet proxy harus terdeteksi")
	}
	if AdaTumpangTindih(proxy, kioskLuar) {
		t.Fatal("IP kiosk di luar subnet proxy tidak boleh dianggap tumpang tindih")
	}
	if AdaTumpangTindih(nil, kioskDalam) {
		t.Fatal("daftar proxy kosong tidak boleh tumpang tindih")
	}
}

func TestSembunyikanDetail(t *testing.T) {
	d := &store.KunjunganDetail{}
	d.Tamu.NIK = "3273010101900001"
	d.Tamu.NoHP = "08123456789"
	d.Tamu.TanggalLahir = "1990-01-15"
	d.Tamu.Nama = "BUDI SANTOSO"
	d.NIKMasked = "3273********0001"
	d.NoHPMasked = "0812****789"
	d.TanggalLahirMask = "**-**-1990"
	sembunyikanDetail(d)
	if d.Tamu.NIK != d.NIKMasked || d.Tamu.NoHP != d.NoHPMasked || d.Tamu.TanggalLahir != d.TanggalLahirMask {
		t.Fatal("detail harus mengirim NIK, HP, dan tanggal lahir tersamar")
	}
	if d.Tamu.Nama != "BUDI SANTOSO" {
		t.Fatal("kolom yang tidak sensitif tidak boleh berubah")
	}
}

func TestRoleGuards(t *testing.T) {
	secret := []byte("01234567890123456789012345678901")
	m := auth.NewManager(secret)
	peran := map[int]string{10: "kiosk", 11: "resepsionis", 12: "admin"}
	tok := map[string]string{}
	for id, p := range peran {
		v, err := m.Issue(id, p, p, 1)
		if err != nil {
			t.Fatal(err)
		}
		tok[p] = v
	}
	s := &Server{Auth: m}
	s.Auth.Check = func(_ context.Context, uid, _ int) (string, error) { return peran[uid], nil }
	h := s.Routes()

	panggil := func(metode, path, peran string) int {
		r := httptest.NewRequest(metode, path, nil)
		if peran != "" {
			r.Header.Set("Authorization", "Bearer "+tok[peran])
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w.Code
	}

	kasus := []struct {
		metode, path, peran string
		mau                 int
	}{
		{"GET", "/api/kunjungan", "", http.StatusUnauthorized},
		{"GET", "/api/kunjungan", "kiosk", http.StatusForbidden},
		{"POST", "/api/kunjungan/1/lihat", "kiosk", http.StatusForbidden},
		{"GET", "/api/nik/3273010101900001", "kiosk", http.StatusForbidden},
		{"GET", "/api/audit", "kiosk", http.StatusForbidden},
		{"GET", "/api/pengguna", "kiosk", http.StatusForbidden},
		{"GET", "/api/pengaturan", "kiosk", http.StatusForbidden},
		{"GET", "/api/pengaturan", "resepsionis", http.StatusForbidden},
		{"PUT", "/api/pengaturan", "resepsionis", http.StatusForbidden},
		{"POST", "/api/antrian/1/panggil", "kiosk", http.StatusForbidden},
		{"POST", "/api/kiosk/kunjungan", "resepsionis", http.StatusForbidden},
		{"GET", "/api/me", "admin", http.StatusOK},
		{"GET", "/api/me", "resepsionis", http.StatusOK},
	}
	for _, k := range kasus {
		if got := panggil(k.metode, k.path, k.peran); got != k.mau {
			t.Errorf("%s %s sebagai %q = %d, mau %d", k.metode, k.path, k.peran, got, k.mau)
		}
	}
}
