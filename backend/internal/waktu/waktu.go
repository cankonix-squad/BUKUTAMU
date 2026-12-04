// Package waktu menyediakan perhitungan tanggal/jam layanan dalam zona WIB.
// Zona dibuat tetap (+07:00) agar tidak bergantung pada data tzdata di container.
package waktu

import "time"

var WIB = time.FixedZone("WIB", 7*60*60)

// AwalHari mengembalikan pukul 00:00 WIB pada tanggal yang sama dengan t.
func AwalHari(t time.Time) time.Time {
	n := t.In(WIB)
	return time.Date(n.Year(), n.Month(), n.Day(), 0, 0, 0, 0, WIB)
}

// JamHariIni menggabungkan tanggal t dengan jam "HH:MM" pada zona WIB.
func JamHariIni(t time.Time, jam string) (time.Time, error) {
	d, err := time.ParseInLocation("15:04", jam, WIB)
	if err != nil {
		return time.Time{}, err
	}
	n := t.In(WIB)
	return time.Date(n.Year(), n.Month(), n.Day(), d.Hour(), d.Minute(), 0, 0, WIB), nil
}

// BatasKedaluwarsa menentukan batas waktu bagi kunjungan menunggu:
//   - sebelum jam tutup: awal hari ini, sehingga sisa hari sebelumnya dibersihkan;
//   - setelah jam tutup: waktu sekarang, sehingga seluruh antrian hari ini ikut ditutup.
func BatasKedaluwarsa(t time.Time, jamTutup string) (time.Time, error) {
	tutup, err := JamHariIni(t, jamTutup)
	if err != nil {
		return time.Time{}, err
	}
	if t.Before(tutup) {
		return AwalHari(t), nil
	}
	return t, nil
}
