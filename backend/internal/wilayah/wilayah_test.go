package wilayah

import "testing"

func TestData(t *testing.T) {
	if n := len(Anak("")); n != 38 {
		t.Fatalf("provinsi = %d, mau 38", n)
	}
	var bdg string
	for _, w := range Anak("32") {
		if w.Nama == "KOTA BANDUNG" {
			bdg = w.Kode
		}
	}
	if bdg != "32.73" {
		t.Fatalf("KOTA BANDUNG = %q", bdg)
	}
	if len(Anak("32.73.02")) == 0 || len(TempatLahir()) < 400 {
		t.Fatal("data kelurahan atau tempat lahir kosong")
	}
}
