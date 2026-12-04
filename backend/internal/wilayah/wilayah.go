// Package wilayah menyediakan daftar kode dan nama wilayah administrasi
// (provinsi, kabupaten/kota, kecamatan, kelurahan/desa) sesuai
// Kepmendagri No 300.2.2-2138 Tahun 2025, yang juga dipakai pada KTP-el.
//
// Sumber: github.com/cahyadsn/wilayah (lisensi MIT), nama diubah ke huruf kapital
// seperti pada KTP. Data dimuat ke memori saat pertama dipakai.
package wilayah

import (
	"bufio"
	"bytes"
	"compress/gzip"
	_ "embed"
	"sort"
	"strings"
	"sync"
)

//go:embed wilayah.tsv.gz
var dataGz []byte

type Wilayah struct {
	Kode string `json:"kode"`
	Nama string `json:"nama"`
}

var (
	sekali sync.Once
	anak   map[string][]Wilayah // kode induk ("" untuk provinsi) -> wilayah di bawahnya
	lahir  []string
)

func muat() {
	anak = make(map[string][]Wilayah, 8000)
	zr, err := gzip.NewReader(bytes.NewReader(dataGz))
	if err != nil {
		panic("wilayah: " + err.Error())
	}
	sc := bufio.NewScanner(zr)
	set := map[string]bool{}
	for sc.Scan() {
		kode, nama, ok := strings.Cut(sc.Text(), "\t")
		if !ok {
			continue
		}
		induk := ""
		if i := strings.LastIndexByte(kode, '.'); i >= 0 {
			induk = kode[:i]
		}
		anak[induk] = append(anak[induk], Wilayah{kode, nama})
		if strings.Count(kode, ".") == 1 {
			// Tempat lahir di KTP biasanya ditulis tanpa "KABUPATEN"/"KOTA".
			n := strings.TrimPrefix(strings.TrimPrefix(nama, "KABUPATEN "), "KOTA ")
			set[n] = true
		}
	}
	if err := sc.Err(); err != nil {
		panic("wilayah: " + err.Error())
	}
	for n := range set {
		lahir = append(lahir, n)
	}
	sort.Strings(lahir)
}

// Anak mengembalikan wilayah tepat satu tingkat di bawah induk ("" = daftar provinsi).
func Anak(induk string) []Wilayah {
	sekali.Do(muat)
	return anak[induk]
}

// TempatLahir mengembalikan nama kabupaten/kota tanpa awalan, untuk saran tempat lahir.
func TempatLahir() []string {
	sekali.Do(muat)
	return lahir
}
