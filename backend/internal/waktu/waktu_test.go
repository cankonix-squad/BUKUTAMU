package waktu

import (
	"testing"
	"time"
)

func TestAwalHari(t *testing.T) {
	masuk := "2026-12-04T23:30:00+07:00"
	tm, err := parse(masuk)
	if err != nil {
		t.Fatal(err)
	}
	awal := AwalHari(tm)
	if got := awal.Format("2006-01-02 15:04 -07:00"); got != "2026-12-04 00:00 +07:00" {
		t.Fatalf("awal hari = %s", got)
	}
}

func TestJamHariIni(t *testing.T) {
	tm, err := parse("2026-12-04T15:30:00+07:00")
	if err != nil {
		t.Fatal(err)
	}
	tutup, err := JamHariIni(tm, "16:00")
	if err != nil {
		t.Fatal(err)
	}
	if got := tutup.Format("2006-01-02 15:04 -07:00"); got != "2026-12-04 16:00 +07:00" {
		t.Fatalf("jam tutup = %s", got)
	}
	if !tutup.After(tm) {
		t.Fatal("pukul 15:30 seharusnya sebelum jam tutup 16:00")
	}
	if _, err := JamHariIni(tm, "25:00"); err == nil {
		t.Fatal("jam tidak valid harus error")
	}
}

func TestBatasKedaluwarsa(t *testing.T) {
	pagi, _ := parse("2026-12-04T09:00:00+07:00")
	batas, err := BatasKedaluwarsa(pagi, "16:00")
	if err != nil {
		t.Fatal(err)
	}
	if got := batas.Format("2006-01-02 15:04 -07:00"); got != "2026-12-04 00:00 +07:00" {
		t.Fatalf("sebelum jam tutup, batas = %s", got)
	}
	sore, _ := parse("2026-12-04T17:00:00+07:00")
	batas, err = BatasKedaluwarsa(sore, "16:00")
	if err != nil {
		t.Fatal(err)
	}
	if !batas.Equal(sore) {
		t.Fatalf("setelah jam tutup, batas harus waktu sekarang, dapat %s", batas)
	}
}

func parse(s string) (t time.Time, err error) {
	return time.Parse(time.RFC3339, s)
}
