# Skenario UAT Buku Tamu Digital

Dipakai pada tahap **4. Uji coba** sebelum BAST. Setiap skenario diberi hasil **Lulus/Gagal** dan paraf penguji.
Integrasi resmi Dukcapil dan pembacaan chip KTP-el (tahap 5) dicatat terpisah. Selama prasyarat eksternalnya
belum tersedia, keduanya diuji dalam mode uji.

Tahap ini memakai `DUKCAPIL_MODE=off` (tanpa Dukcapil). Skenario Dukcapil (C9 dan C10) baru diuji setelah PKS,
atau di server uji dengan `DUKCAPIL_MODE=mock` memakai NIK `3273010101900001` (BUDI SANTOSO) dan `3273024505950002` (SITI RAHAYU).

Lokasi: __________________  Tanggal: ____ / ____ / 20____

## A. Perangkat kiosk

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| A1 | Nyalakan kiosk | Windows login otomatis, Edge terbuka layar penuh di halaman login aplikasi | | |
| A2 | Sentuh kolom username dan password | Keyboard layar muncul; semua tombol mudah disentuh dengan jari | | |
| A3 | Akses alamat aplikasi | Terbuka lewat **HTTPS** tanpa peringatan sertifikat | | |
| A4 | Webcam | Setelah login tampil layar siaga dan lampu webcam mati; setelah **Mulai Pencatatan Tamu**, gambar kamera tampil di kartu Foto Tamu | | |
| A7 | Biarkan form tanpa sentuhan 2 menit | Muncul peringatan hitung mundur 10 detik; **Lanjutkan** mempertahankan isi form; bila dibiarkan, form kosong dan kembali ke layar siaga dengan kamera mati | | |
| A5 | Card reader | Status: "Card reader terhubung" (mode resmi) atau "Card reader siap (mode uji)" | | |
| A6 | Cabut lalu pasang kembali USB reader, muat ulang halaman | Status berubah sesuai kondisi reader tanpa restart | | |

## B. Login dan akses per peran

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| B1 | Login resepsionis dengan password benar | Masuk ke Tamu Baru; menu Admin tidak terlihat | | |
| B2 | Resepsionis membuka `/admin` langsung | Diarahkan kembali ke Tamu Baru | | |
| B3 | Login admin | Menu Admin terlihat | | |
| B4 | Password salah 5 kali | Login diblokir sementara; tercatat di Log Audit | | |
| B5 | Tutup browser, buka lagi | Harus login ulang | | |
| B6 | Admin menonaktifkan akun resepsionis yang sedang login | Resepsionis langsung keluar saat melakukan aksi berikutnya | | |

## C. Pencatatan tamu

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| C1 | Ketik NIK baru, sentuh Cari | Pesan "NIK belum pernah tercatat"; data diisi manual | | |
| C2 | Ketik NIK tamu yang pernah berkunjung, sentuh Cari | Data dan No. HP terisi dari kunjungan sebelumnya dan masih bisa diubah | | |
| C3 | Foto KTP (potret atau unggah) | NIK dan data terbaca; petugas bisa mengoreksi sebelum dipakai | | |
| C4 | Foto KTP saat kiosk tanpa internet publik | OCR tetap berjalan (aset dari server aplikasi) | | |
| C5 | Tap KTP (mode uji agen) | Data KTP terisi ke form | | |
| C6 | Pilih bidang, ketik nama pegawai | Saran nama hanya dari bidang tersebut; nama di luar data master tetap bisa disimpan dan tampil di Daftar Kunjungan | | |
| C7 | Simpan tanpa foto atau tanpa persetujuan | Ditolak dengan pesan yang jelas | | |
| C8 | Simpan lengkap | Tersimpan; kembali ke layar siaga dengan pesan sukses; muncul di Daftar Kunjungan | | |
| C9 | *(setelah PKS / mode mock)* Ketik NIK terdaftar, Cek Dukcapil | Data KTP terisi dan terkunci, label Terverifikasi | | |
| C10 | *(setelah PKS / mode mock)* Ketik NIK tidak terdaftar | Pesan tidak ditemukan; disimpan berlabel Manual | | |
| C11 | Ketik provinsi "jawa barat", lalu pilih kabupaten/kota, kecamatan, dan kelurahan | Setiap daftar hanya berisi wilayah di bawah pilihan sebelumnya; nama dirapikan ke penulisan baku | | |

## D. Daftar kunjungan dan check-out

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| D1 | Buka Daftar Kunjungan | Ringkasan total, masih di lokasi, dan sudah check-out sesuai data | | |
| D2 | Cari nama; filter bidang dan tanggal | Hasil sesuai filter | | |
| D3 | Centang "Masih di lokasi" | Hanya tamu yang belum check-out | | |
| D4 | Check-out | Waktu keluar tercatat; tamu hilang dari "Masih di lokasi" | | |
| D5 | Lihat Foto | Foto tampil; aksi tercatat di Log Audit | | |
| D6 | Kolom NIK | Selalu tersamar (`3273********0001`) | | |

## E. Admin

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| E1 | Tambah dan ubah pengguna; reset password | Berhasil; pengguna terkait keluar dari semua perangkat | | |
| E2 | Admin mencoba menonaktifkan akunnya sendiri | Ditolak | | |
| E3 | Tambah bidang dan pegawai; nonaktifkan bidang | Bidang nonaktif tidak muncul di form tamu | | |
| E4 | Identitas Dinas: ubah nama, unggah logo PNG | Halaman login, header, dan pernyataan persetujuan berubah | | |
| E5 | Unggah logo > 512 KB atau berformat SVG | Ditolak dengan pesan | | |
| E6 | Log Audit dengan filter tanggal, aksi, dan pengguna | Catatan sesuai filter; tersedia halaman berikutnya | | |

## F. Keamanan data dan backup

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| F1 | Periksa tabel kunjungan di database | NIK tersimpan terenkripsi, tidak dalam bentuk teks biasa | | |
| F2 | Jalankan `scripts/backup.sh` | Folder backup berisi `db.dump`, `foto.tar.gz`, dan `SHA256SUMS`; log "selesai" | | |
| F3 | Pulihkan backup ke server uji dengan `scripts/restore.sh` | Data dan foto kembali utuh; NIK terbaca | | |
| F4 | Jadwal cron backup | Terpasang dan berjalan pada hari berikutnya | | |
| F5 | Salinan kunci `.env` | Tersimpan di media terpisah milik Dinas | | |

## Catatan dan tindak lanjut

| No skenario | Temuan | Tindak lanjut | Target |
|---|---|---|---|
| | | | |

Penguji Dinas: ______________________     Penyedia: ______________________
