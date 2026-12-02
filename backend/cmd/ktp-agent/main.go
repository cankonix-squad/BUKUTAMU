// ktp-agent berjalan di komputer resepsionis dan menjembatani card reader e-KTP
// dengan aplikasi web Buku Tamu. Agen hanya mendengarkan di 127.0.0.1, sehingga
// tidak bisa diakses dari komputer lain.
//
// Mode:
//
//	mock  : mensimulasikan tap KTP dengan data fiktif (untuk uji coba).
//	pcsc  : memakai reader PC/SC (mis. ACS ACR1281U-C8). Mendeteksi reader dan
//	        membaca UID kartu. Data chip KTP-el butuh SAM dari Ditjen Dukcapil
//	        dan SDK reader (lihat pcsc.go).
//
// Variabel lingkungan:
//
//	KTP_AGENT_ADDR   alamat dengar (bawaan 127.0.0.1:7788)
//	KTP_AGENT_MODE   mock | pcsc (bawaan mock)
//	KTP_AGENT_READER potongan nama reader yang dipakai pada mode pcsc
//	                 (bawaan PICC, antarmuka contactless ACR1281U)
//	KTP_AGENT_ORIGIN origin aplikasi web yang diizinkan, pisahkan dengan koma
//	                 (bawaan http://localhost:5173,http://localhost:8000)
//	KTP_AGENT_LOG    file log (opsional; dipakai saat berjalan tanpa jendela di Windows)
//
// Variabel juga dapat ditulis sebagai baris KUNCI=NILAI di file ktp-agent.env
// yang terletak satu folder dengan program. Variabel lingkungan tetap diutamakan.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// DataKTP memakai nama field yang sama dengan form tamu di frontend.
type DataKTP struct {
	NIK              string `json:"nik"`
	Nama             string `json:"nama"`
	TempatLahir      string `json:"tempat_lahir"`
	TanggalLahir     string `json:"tanggal_lahir"`
	JenisKelamin     string `json:"jenis_kelamin"`
	GolonganDarah    string `json:"golongan_darah"`
	Alamat           string `json:"alamat"`
	RT               string `json:"rt"`
	RW               string `json:"rw"`
	Kelurahan        string `json:"kelurahan"`
	Kecamatan        string `json:"kecamatan"`
	KabupatenKota    string `json:"kabupaten_kota"`
	Provinsi         string `json:"provinsi"`
	Agama            string `json:"agama"`
	StatusPerkawinan string `json:"status_perkawinan"`
	Pekerjaan        string `json:"pekerjaan"`
	Kewarganegaraan  string `json:"kewarganegaraan"`
}

// Status kesiapan reader. Siap berarti data KTP bisa dibaca (tombol Tap KTP aktif).
type Status struct {
	Mode      string `json:"mode"`
	Siap      bool   `json:"siap"`
	Terhubung bool   `json:"terhubung"`
	Reader    string `json:"reader,omitempty"`
	UID       bool   `json:"uid"`  // bisa membaca UID kartu
	Data      bool   `json:"data"` // bisa membaca data demografi KTP-el
	Pesan     string `json:"pesan,omitempty"`
}

type Reader interface {
	Nama() string
	Status() Status
	// Baca menunggu kartu ditempel sampai ctx habis, lalu membaca data KTP.
	Baca(ctx context.Context) (*DataKTP, error)
	// UID menunggu kartu ditempel lalu mengembalikan UID kartu (hex).
	UID(ctx context.Context) (string, error)
}

// mockReader bergantian mengembalikan dua penduduk fiktif yang juga ada di
// adapter Dukcapil mock, sehingga alur tap -> cek Dukcapil bisa diuji penuh.
type mockReader struct {
	mu sync.Mutex
	n  int
}

var contoh = []DataKTP{
	{NIK: "3273010101900001", Nama: "BUDI SANTOSO", TempatLahir: "BANDUNG", TanggalLahir: "1990-01-01",
		JenisKelamin: "LAKI-LAKI", GolonganDarah: "O", Alamat: "JL. CONTOH NO. 1", RT: "001", RW: "002",
		Kelurahan: "CITARUM", Kecamatan: "BANDUNG WETAN", KabupatenKota: "KOTA BANDUNG", Provinsi: "JAWA BARAT",
		Agama: "ISLAM", StatusPerkawinan: "KAWIN", Pekerjaan: "KARYAWAN SWASTA", Kewarganegaraan: "WNI"},
	{NIK: "3273024505950002", Nama: "SITI RAHAYU", TempatLahir: "GARUT", TanggalLahir: "1995-05-05",
		JenisKelamin: "PEREMPUAN", GolonganDarah: "A", Alamat: "JL. PERCOBAAN NO. 22", RT: "003", RW: "005",
		Kelurahan: "LEBAKSIUH", Kecamatan: "COBLONG", KabupatenKota: "KOTA BANDUNG", Provinsi: "JAWA BARAT",
		Agama: "ISLAM", StatusPerkawinan: "BELUM KAWIN", Pekerjaan: "PELAJAR/MAHASISWA", Kewarganegaraan: "WNI"},
}

func (*mockReader) Nama() string { return "mock" }
func (*mockReader) Status() Status {
	return Status{Reader: "Reader simulasi", UID: true, Data: true}
}

func tunggu(ctx context.Context) error {
	select {
	case <-time.After(1500 * time.Millisecond): // simulasi menunggu kartu ditempel
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (m *mockReader) UID(ctx context.Context) (string, error) {
	if err := tunggu(ctx); err != nil {
		return "", err
	}
	return "04A1B2C3D4E5F6", nil
}

func (m *mockReader) Baca(ctx context.Context) (*DataKTP, error) {
	if err := tunggu(ctx); err != nil {
		return nil, err
	}
	m.mu.Lock()
	d := contoh[m.n%len(contoh)]
	m.n++
	m.mu.Unlock()
	return &d, nil
}

func main() {
	muatEnvFile()
	if f := os.Getenv("KTP_AGENT_LOG"); f != "" {
		if lf, err := os.OpenFile(f, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644); err == nil {
			log.SetOutput(lf)
		}
	}
	addr := env("KTP_AGENT_ADDR", "127.0.0.1:7788")
	if host, _, err := net.SplitHostPort(addr); err != nil || !(host == "127.0.0.1" || host == "localhost" || host == "::1") {
		log.Fatalf("KTP_AGENT_ADDR harus alamat loopback (127.0.0.1), bukan %q", addr)
	}
	origins := map[string]bool{}
	for _, o := range strings.Split(env("KTP_AGENT_ORIGIN", "http://localhost:5173,http://localhost:8000"), ",") {
		origins[strings.TrimSpace(o)] = true
	}

	var rd Reader
	switch mode := env("KTP_AGENT_MODE", "mock"); mode {
	case "mock":
		rd = &mockReader{}
	case "pcsc":
		rd = newPCSC(env("KTP_AGENT_READER", "PICC"))
	default:
		log.Fatalf("KTP_AGENT_MODE tidak dikenal: %s", mode)
	}

	var sibuk sync.Mutex // satu reader hanya bisa melayani satu pembacaan
	mux := http.NewServeMux()
	mux.HandleFunc("GET /status", func(w http.ResponseWriter, r *http.Request) {
		st := rd.Status()
		st.Mode = rd.Nama()
		st.Terhubung = st.Reader != ""
		st.Siap = st.Terhubung && st.Data
		tulis(w, http.StatusOK, st)
	})
	// baca menjalankan satu pembacaan dengan batas waktu 20 detik.
	baca := func(w http.ResponseWriter, r *http.Request, fn func(context.Context) (any, error)) {
		if !sibuk.TryLock() {
			tulis(w, http.StatusConflict, map[string]string{"error": "reader sedang dipakai"})
			return
		}
		defer sibuk.Unlock()
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()
		d, err := fn(ctx)
		switch {
		case errors.Is(err, context.DeadlineExceeded):
			tulis(w, http.StatusRequestTimeout, map[string]string{"error": "tidak ada kartu yang ditempel"})
		case err != nil:
			tulis(w, http.StatusServiceUnavailable, map[string]string{"error": err.Error()})
		default:
			tulis(w, http.StatusOK, d)
		}
	}
	mux.HandleFunc("POST /baca", func(w http.ResponseWriter, r *http.Request) {
		baca(w, r, func(c context.Context) (any, error) { return rd.Baca(c) })
	})
	mux.HandleFunc("POST /uid", func(w http.ResponseWriter, r *http.Request) {
		baca(w, r, func(c context.Context) (any, error) {
			uid, err := rd.UID(c)
			return map[string]string{"uid": uid}, err
		})
	})

	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		o := r.Header.Get("Origin")
		if !origins[o] {
			http.Error(w, "origin tidak diizinkan", http.StatusForbidden)
			return
		}
		w.Header().Set("Access-Control-Allow-Origin", o)
		w.Header().Set("Vary", "Origin")
		if r.Method == http.MethodOptions {
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			// Chrome meminta izin khusus agar halaman web boleh memanggil localhost.
			w.Header().Set("Access-Control-Allow-Private-Network", "true")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		mux.ServeHTTP(w, r)
	})

	log.Printf("ktp-agent mode=%s mendengarkan di http://%s", rd.Nama(), addr)
	srv := &http.Server{Addr: addr, Handler: h, ReadHeaderTimeout: 5 * time.Second}
	log.Fatal(srv.ListenAndServe())
}

func tulis(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

// muatEnvFile membaca ktp-agent.env di folder program, bila ada.
func muatEnvFile() {
	exe, err := os.Executable()
	if err != nil {
		return
	}
	b, err := os.ReadFile(filepath.Join(filepath.Dir(exe), "ktp-agent.env"))
	if err != nil {
		return
	}
	for _, baris := range strings.Split(string(b), "\n") {
		baris = strings.TrimSpace(baris)
		k, v, ok := strings.Cut(baris, "=")
		if !ok || strings.HasPrefix(baris, "#") {
			continue
		}
		if k = strings.TrimSpace(k); os.Getenv(k) == "" {
			os.Setenv(k, strings.TrimSpace(v))
		}
	}
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
