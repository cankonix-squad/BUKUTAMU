package api

import (
	"net/http/httptest"
	"testing"
	"time"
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
