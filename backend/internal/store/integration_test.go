package store_test

import (
	"bytes"
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/auth"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/db"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/secure"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/store"
	"github.com/dsdabm-bandung/buku-tamu/backend/internal/waktu"
)

// TestStoreIntegration membutuhkan database uji kosong. Jalankan dengan:
//
//	TEST_DATABASE_URL=postgres://bukutamu:bukutamu@localhost:5432/bukutamu_test?sslmode=disable go test ./...
func TestStoreIntegration(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL tidak diisi; test integrasi store dilewati")
	}
	ctx := context.Background()
	pool, err := db.Connect(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := db.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `TRUNCATE kunjungan, tamu, pengguna, bidang, pegawai RESTART IDENTITY CASCADE`); err != nil {
		t.Fatal(err)
	}

	key := bytes.Repeat([]byte{7}, 32)
	cipher, err := secure.NewNIKCipher(key, key)
	if err != nil {
		t.Fatal(err)
	}
	st := &store.Store{DB: pool, NIK: cipher}

	hash, err := auth.HashPassword("rahasia123")
	if err != nil {
		t.Fatal(err)
	}
	if err := st.CreatePengguna(ctx, "kiosk-uji", "Kiosk Uji", hash, "kiosk"); err != nil {
		t.Fatal(err)
	}
	if err := st.CreatePengguna(ctx, "resep-uji", "Resepsionis Uji", hash, "resepsionis"); err != nil {
		t.Fatal(err)
	}
	kiosk, err := st.PenggunaByUsername(ctx, "kiosk-uji")
	if err != nil {
		t.Fatal(err)
	}
	resep, err := st.PenggunaByUsername(ctx, "resep-uji")
	if err != nil {
		t.Fatal(err)
	}
	bidangID, err := st.CreateBidang(ctx, "Bidang Uji")
	if err != nil {
		t.Fatal(err)
	}

	now := time.Now()
	tamu := func(nik, nama string) *store.Tamu {
		return &store.Tamu{NIK: nik, Nama: nama, NoHP: "08123456789", TanggalLahir: "1990-01-15", SumberData: "manual"}
	}

	t.Run("kiosk tidak menimpa data tamu sampai diverifikasi", func(t *testing.T) {
		nik := "3273010101900001"
		if _, err := st.CreateKunjungan(ctx, tamu(nik, "NAMA ASLI"), store.KunjunganBaru{
			BidangID: bidangID, Keperluan: "uji", PersetujuanPDP: true, DicatatOleh: resep.ID,
			Sumber: "meja", Status: "checkin", WaktuDaftar: now, WaktuCheckin: &now,
			WaktuVerifikasi: &now, DiverifikasiOleh: &resep.ID,
		}); err != nil {
			t.Fatal(err)
		}

		id, err := st.CreateKunjunganKiosk(ctx, tamu(nik, "NAMA PALSU"), store.KunjunganBaru{
			BidangID: bidangID, Keperluan: "uji kiosk", PersetujuanPDP: true, DicatatOleh: kiosk.ID,
			WaktuDaftar: now,
		})
		if err != nil {
			t.Fatal(err)
		}
		lama, err := st.TamuByNIK(ctx, nik)
		if err != nil {
			t.Fatal(err)
		}
		if lama.Nama != "NAMA ASLI" {
			t.Fatalf("data tamu tertimpa kiosk: %q", lama.Nama)
		}
		d, err := st.KunjunganDetail(ctx, id)
		if err != nil {
			t.Fatal(err)
		}
		if d.Tamu.Nama != "NAMA PALSU" || d.Tamu.NIK != nik {
			t.Fatalf("usulan kiosk tidak terbaca: %+v", d.Tamu)
		}
		if err := st.CheckinKunjungan(ctx, id, nil, nil, "manual"); !errors.Is(err, store.ErrBelumVerifikasi) {
			t.Fatalf("check-in sebelum verifikasi = %v, mau ErrBelumVerifikasi", err)
		}

		if err := st.VerifikasiKunjungan(ctx, id, resep.ID, store.DataVerifikasi{
			Tamu:     store.Tamu{Nama: "NAMA PALSU", NoHP: "08123456789", TanggalLahir: "1990-01-15"},
			BidangID: bidangID, Keperluan: "uji kiosk",
		}); err != nil {
			t.Fatal(err)
		}
		baru, err := st.TamuByNIK(ctx, nik)
		if err != nil {
			t.Fatal(err)
		}
		if baru.Nama != "NAMA PALSU" {
			t.Fatalf("usulan tidak dipromosikan setelah verifikasi: %q", baru.Nama)
		}
		var adaTamu, adaUsulan bool
		if err := pool.QueryRow(ctx, `SELECT tamu_id IS NOT NULL, data_usulan IS NOT NULL FROM kunjungan WHERE id=$1`, id).
			Scan(&adaTamu, &adaUsulan); err != nil {
			t.Fatal(err)
		}
		if !adaTamu || adaUsulan {
			t.Fatalf("setelah verifikasi tamu_id=%t data_usulan=%t", adaTamu, adaUsulan)
		}

		if err := st.CheckinKunjungan(ctx, id, nil, nil, "manual"); err != nil {
			t.Fatal(err)
		}
		if err := st.CheckoutKunjungan(ctx, id, nil); err != nil {
			t.Fatal(err)
		}
		if err := st.CheckoutKunjungan(ctx, id, nil); !errors.Is(err, store.ErrStatus) {
			t.Fatalf("checkout kedua = %v, mau ErrStatus", err)
		}
	})

	t.Run("nomor kartu aktif tidak boleh ganda", func(t *testing.T) {
		nik1, nik2 := "3273010101900002", "3273010101900003"
		kartu := "VISITOR 99"
		pertama, err := st.CreateKunjungan(ctx, tamu(nik1, "KARTU SATU"), store.KunjunganBaru{
			BidangID: bidangID, Keperluan: "uji", PersetujuanPDP: true, DicatatOleh: resep.ID,
			Sumber: "meja", Status: "checkin", WaktuDaftar: now, WaktuCheckin: &now,
			WaktuVerifikasi: &now, DiverifikasiOleh: &resep.ID, NomorKartu: &kartu,
		})
		if err != nil {
			t.Fatal(err)
		}
		_, err = st.CreateKunjungan(ctx, tamu(nik2, "KARTU DUA"), store.KunjunganBaru{
			BidangID: bidangID, Keperluan: "uji", PersetujuanPDP: true, DicatatOleh: resep.ID,
			Sumber: "meja", Status: "checkin", WaktuDaftar: now, WaktuCheckin: &now,
			WaktuVerifikasi: &now, DiverifikasiOleh: &resep.ID, NomorKartu: &kartu,
		})
		if !store.IsUniqueViolation(err) {
			t.Fatalf("kartu ganda = %v, mau unique violation", err)
		}
		if err := st.CheckoutKunjungan(ctx, pertama, nil); err != nil {
			t.Fatal(err)
		}
		if _, err := st.CreateKunjungan(ctx, tamu(nik2, "KARTU DUA"), store.KunjunganBaru{
			BidangID: bidangID, Keperluan: "uji", PersetujuanPDP: true, DicatatOleh: resep.ID,
			Sumber: "meja", Status: "checkin", WaktuDaftar: now, WaktuCheckin: &now,
			WaktuVerifikasi: &now, DiverifikasiOleh: &resep.ID, NomorKartu: &kartu,
		}); err != nil {
			t.Fatalf("kartu seharusnya bebas setelah check-out: %v", err)
		}
	})

	t.Run("kedaluwarsa memakai batas hari yang benar", func(t *testing.T) {
		nik := "3273010101900004"
		kemarin := waktu.AwalHari(now).Add(-2 * time.Hour)
		id, err := st.CreateKunjunganKiosk(ctx, tamu(nik, "KIOSK KEMARIN"), store.KunjunganBaru{
			BidangID: bidangID, Keperluan: "uji", PersetujuanPDP: true, DicatatOleh: kiosk.ID,
			WaktuDaftar: kemarin,
		})
		if err != nil {
			t.Fatal(err)
		}
		batas, err := waktu.BatasKedaluwarsa(now, "16:00")
		if err != nil {
			t.Fatal(err)
		}
		n, err := st.KedaluwarsakanAntrian(ctx, batas)
		if err != nil {
			t.Fatal(err)
		}
		if n < 1 {
			t.Fatalf("tidak ada antrian kedaluwarsa (batas %s)", batas)
		}
		var status string
		if err := pool.QueryRow(ctx, `SELECT status FROM kunjungan WHERE id=$1`, id).Scan(&status); err != nil {
			t.Fatal(err)
		}
		if status != "kedaluwarsa" {
			t.Fatalf("status = %q, mau kedaluwarsa", status)
		}
	})

	t.Run("koreksi manual menurunkan label Dukcapil", func(t *testing.T) {
		nik := "3273010101900005"
		dukcapil := &store.Tamu{
			NIK: nik, Nama: "NAMA DUKCAPIL", NoHP: "08123456789", TanggalLahir: "1990-01-15",
			Terverifikasi: true, SumberData: "dukcapil",
		}
		if _, err := st.CreateKunjungan(ctx, dukcapil, store.KunjunganBaru{
			BidangID: bidangID, Keperluan: "uji", PersetujuanPDP: true, DicatatOleh: resep.ID,
			Sumber: "meja", Status: "checkin", WaktuDaftar: now, WaktuCheckin: &now,
			WaktuVerifikasi: &now, DiverifikasiOleh: &resep.ID,
		}); err != nil {
			t.Fatal(err)
		}
		awal, err := st.TamuByNIK(ctx, nik)
		if err != nil {
			t.Fatal(err)
		}
		if !awal.Terverifikasi || awal.SumberData != "dukcapil" {
			t.Fatalf("data awal harus berlabel Dukcapil: %+v", awal)
		}

		id, err := st.CreateKunjunganKiosk(ctx, tamu(nik, "NAMA KOREKSI"), store.KunjunganBaru{
			BidangID: bidangID, Keperluan: "uji kiosk", PersetujuanPDP: true, DicatatOleh: kiosk.ID,
			WaktuDaftar: now,
		})
		if err != nil {
			t.Fatal(err)
		}
		if err := st.VerifikasiKunjungan(ctx, id, resep.ID, store.DataVerifikasi{
			Tamu:     store.Tamu{Nama: "NAMA KOREKSI", NoHP: "08123456789", TanggalLahir: "1990-01-15"},
			BidangID: bidangID, Keperluan: "uji kiosk",
		}); err != nil {
			t.Fatal(err)
		}
		koreksi, err := st.TamuByNIK(ctx, nik)
		if err != nil {
			t.Fatal(err)
		}
		if koreksi.Nama != "NAMA KOREKSI" {
			t.Fatalf("koreksi tidak tersimpan: %q", koreksi.Nama)
		}
		if koreksi.Terverifikasi || koreksi.SumberData != "manual" {
			t.Fatalf("label Dukcapil menempel pada data hasil koreksi: %+v", koreksi)
		}
	})

	t.Run("daftar kunjungan memakai masking", func(t *testing.T) {
		dari, sampai := waktu.AwalHari(now), waktu.AwalHari(now).AddDate(0, 0, 1)
		ks, err := st.ListKunjungan(ctx, store.FilterKunjungan{Dari: dari, Sampai: sampai})
		if err != nil {
			t.Fatal(err)
		}
		if len(ks) == 0 {
			t.Fatal("daftar kosong")
		}
		for _, k := range ks {
			if k.NIKMasked == "" || k.NIKMasked == "3273010101900001" {
				t.Fatalf("NIK tidak tersamar: %q", k.NIKMasked)
			}
			if k.NoHPMasked == "08123456789" {
				t.Fatal("No. HP tidak tersamar")
			}
		}
	})
}
