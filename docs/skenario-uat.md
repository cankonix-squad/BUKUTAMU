# Skenario UAT Buku Tamu Digital

Dipakai pada tahap **4. Uji coba** sebelum BAST. Setiap skenario diberi hasil **Lulus/Gagal** dan paraf penguji.
Integrasi resmi Dukcapil dan pembacaan data chip KTP-el (tahap 5) dicatat terpisah. Selama prasyarat eksternalnya
belum tersedia, keduanya diuji dalam mode uji.

Tahap ini memakai `DUKCAPIL_MODE=off` (tanpa Dukcapil). Skenario Dukcapil baru diuji setelah PKS,
atau di server uji dengan `DUKCAPIL_MODE=mock` memakai NIK `3273010101900001` (BUDI SANTOSO) dan `3273024505950002` (SITI RAHAYU).

Lokasi: __________________  Tanggal: ____ / ____ / 20____

## A. Perangkat kiosk

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| A1 | Nyalakan kiosk | Windows login otomatis, Edge terbuka layar penuh di halaman login aplikasi | | |
| A2 | Sentuh kolom username dan password | Keyboard layar muncul; semua tombol mudah disentuh dengan jari | | |
| A3 | Akses alamat aplikasi | Terbuka lewat **HTTPS** tanpa peringatan sertifikat | | |
| A4 | Login akun kiosk | Langsung tampil layar **Persetujuan Pemrosesan Data Pribadi**; tidak ada menu riwayat/audit | | |
| A5 | Card reader | Status reader tampil di form kiosk; UID terbaca | | |
| A6 | Cabut lalu pasang kembali USB reader, muat ulang halaman | Status berubah sesuai kondisi reader tanpa restart | | |
| A7 | Biarkan form kiosk tanpa sentuhan selama batas diam (bawaan 60 detik) | Muncul peringatan hitung mundur 10 detik; bila dibiarkan, data kosong dan kembali ke persetujuan | | |

## B. Login dan akses per peran

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| B1 | Login resepsionis dengan password benar | Masuk ke layar siaga; menu Admin tidak terlihat | | |
| B2 | Resepsionis membuka `/admin` langsung | Diarahkan kembali ke halaman staf | | |
| B3 | Login admin | Menu Admin terlihat | | |
| B4 | Login kiosk, lalu buka `/kunjungan` atau `/antrian` | Diarahkan ke `/kiosk/`; endpoint riwayat/data tamu menolak (403) | | |
| B5 | Akun kiosk dibatasi IP (daftar IP diisi), login dari IP lain | Login ditolak; tercatat `login_ditolak_ip` di Log Audit | | |
| B5a | Login kiosk dari IP yang diizinkan, lalu buka Log Audit | IP yang tercatat adalah IP perangkat kiosk, bukan IP nginx/Traefik. Bila yang tercatat IP proxy, `TRUSTED_PROXIES` belum memuat subnet internal/proxy | | |
| B6 | Akun kiosk tanpa batasan IP (daftar kosong), login dari jaringan lain | Login berhasil | | |
| B7 | Password salah 5 kali | Login diblokir sementara; tercatat di Log Audit | | |
| B8 | Tutup browser, buka lagi | Harus login ulang | | |
| B9 | Admin menonaktifkan akun resepsionis yang sedang login | Resepsionis langsung keluar saat melakukan aksi berikutnya | | |

## C. Kiosk mandiri

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| C1 | Buka kiosk | Layar pertama **siaga/Selamat Datang**; tombol **Mulai** membuka persetujuan | | |
| C2 | Baca pernyataan persetujuan | Tombol **Setuju dan Mulai** nonaktif sampai kotak persetujuan dicentang | | |
| C3 | Ketik 16 digit NIK milik tamu yang pernah datang, tanpa menekan tombol cari | Tidak ada data yang terisi otomatis; tidak ada panggilan ke server untuk mencari NIK | | |
| C4 | Foto KTP (potret atau unggah) | NIK dan data terbaca di form; tamu dapat mengoreksi | | |
| C5 | Foto KTP saat kiosk tanpa internet publik | OCR tetap berjalan (aset dari server aplikasi) | | |
| C6 | Tap KTP saat data chip belum tersedia | UID terbaca; pesan meminta memakai Foto KTP atau isi manual | | |
| C7 | Pilih bidang, isi keperluan, ambil foto, kirim | Muncul "Silakan menunggu panggilan resepsionis"; data masuk Antrian status **Menunggu** | | |
| C8 | Kirim tanpa foto atau data wajib | Ditolak dengan pesan yang jelas | | |
| C9 | Selesai kirim, diamkan layar | Kembali ke layar siaga otomatis | | |
| C10 | Periksa respons jaringan endpoint `/api/kiosk/kunjungan` | Hanya berisi nomor kunjungan dan waktu daftar; tidak ada data identitas | | |
| C11 | Kirim data kiosk dengan NIK tamu yang sudah ada, isi nama berbeda | Data tamu lama **tidak berubah**; data berbeda hanya tersimpan sebagai usulan pada kunjungan | | |
| C12 | Buka kiosk setelah jam tutup layanan | Tampil "Layanan Buku Tamu Sudah Tutup"; pengiriman ditolak server | | |

## D. Daftar Langsung (meja)

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| D1 | Resepsionis mengisi form lengkap dan menyimpan | Kunjungan langsung berstatus **Check-in**; tidak muncul di Antrian | | |
| D2 | Isi nomor kartu visitor `VISITOR 07`, simpan | Nomor kartu tercatat pada kunjungan | | |
| D3 | Simpan kunjungan kedua dengan nomor kartu yang sama saat kunjungan pertama masih check-in | Ditolak: nomor kartu masih dipakai | | |
| D4 | Tap KTP saat check-in meja | Check-in tercatat dengan cara **tap** | | |
| D5 | Tap KTP tidak tersedia, check-in manual | Check-in tetap berhasil dengan cara **manual** | | |
| D6 | Simpan tanpa persetujuan PDP | Ditolak | | |

## E. Antrian dan verifikasi

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| E1 | Buka Antrian setelah tamu kiosk mengirim data | Tamu muncul, urut kedatangan, NIK tersamar | | |
| E2 | Sentuh **Panggil** | Waktu panggilan tercatat; aksi masuk Log Audit | | |
| E3 | Sentuh **Verifikasi**, cocokkan dengan KTP asli, simpan | Data usulan masuk ke tabel tamu; label Terverifikasi muncul; aksi `verifikasi_tamu` tercatat | | |
| E4 | Periksa NIK/No. HP/tanggal lahir di dialog verifikasi | Tampil tersamar; tombol **Lihat** membuka kolom dan mencatat `lihat_data` | | |
| E5 | Ubah NIK di dialog verifikasi | NIK tidak dapat diubah (hanya baca); bila NIK salah, tolak lalu daftarkan ulang lewat Daftar Langsung | | |
| E6 | Check-in sebelum verifikasi | Ditolak dengan pesan "belum diverifikasi" | | |
| E7 | Check-in dengan nomor kartu | Status menjadi **Check-in**; tamu hilang dari Antrian | | |
| E8 | Check-in dengan tap KTP | Cara check-in tercatat **tap**; UID tidak ditampilkan di UI | | |
| E9 | **Tolak** tanpa alasan | Ditolak; alasan wajib diisi | | |
| E10 | **Tolak** dengan alasan | Status **Ditolak**; alasan tercatat di Log Audit | | |
| E11 | **Batal** | Status **Batal** | | |
| E12 | Tap KTP untuk check-in saat UID tidak ditemukan | Pesan jelas; petugas dapat memakai nomor kartu/daftar | | |

## F. Check-out dan daftar kunjungan

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| F1 | Buka Daftar Kunjungan | Ringkasan total, menunggu, masih di lokasi, dan check-out sesuai data | | |
| F2 | Cari nama, NIK tersamar, atau nomor kartu; filter bidang/status/tanggal | Hasil sesuai filter | | |
| F3 | Kolom NIK, No. HP, tanggal lahir | Selalu tersamar (`3273********0001`, `0812****789`, `**-**-1990`) | | |
| F4 | Sentuh **Detail** | NIK/No. HP/tanggal lahir tersamar; aksi `lihat_detail` tercatat | | |
| F4a | Sentuh **Lihat** pada NIK/No. HP/tanggal lahir | Satu kolom terbuka penuh; aksi `lihat_data` tercatat di Log Audit | | |
| F5 | Check-out manual | Status **Check-out**, waktu keluar tercatat | | |
| F6 | Check-out dengan tap KTP | Berhasil; cara tap tercatat | | |
| F7 | Check-out tap dengan KTP berbeda | Ditolak dengan pesan UID tidak cocok; data tidak berubah | | |
| F8 | Check-out dengan KTP yang belum pernah dicatat UID-nya | Berhasil; UID disimpan untuk pemakaian berikutnya | | |
| F9 | Lihat Foto | Foto tampil; aksi `lihat_foto` tercatat di Log Audit | | |
| F10 | Biarkan antrian melewati jam tutup layanan | Status Menunggu berubah menjadi **Kedaluwarsa** | | |
| F11 | Sisa antrian Menunggu dari kemarin, periksa pagi berikutnya | Sudah menjadi **Kedaluwarsa** tanpa menunggu jam tutup hari ini | | |

## G. Admin dan pengaturan layanan

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| G1 | Tambah dan ubah pengguna; reset password | Berhasil; pengguna terkait keluar dari semua perangkat | | |
| G2 | Admin mencoba menonaktifkan akunnya sendiri | Ditolak | | |
| G3 | Buat akun kiosk dari Pengaturan Layanan | Akun berperan Kiosk muncul di daftar; bisa login ke `/kiosk/` | | |
| G4 | Ubah jam tutup, batas diam kiosk, batas diam form | Tersimpan; perilaku aplikasi mengikuti nilai baru | | |
| G5 | Isi daftar IP kiosk dengan IP perangkat kiosk | Kiosk dari IP tersebut bisa login; IP lain ditolak | | |
| G6 | Kosongkan daftar IP kiosk | Login kiosk dari mana saja diperbolehkan | | |
| G7 | Isi IP/CIDR tidak valid | Ditolak dengan pesan yang jelas | | |
| G7a | Isi IP kiosk yang berada di dalam subnet `TRUSTED_PROXIES` | Ditolak; muncul pesan agar `TRUSTED_PROXIES` dipersempit | | |
| G8 | Tambah bidang dan pegawai; nonaktifkan bidang | Bidang nonaktif tidak muncul di form tamu | | |
| G9 | Identitas Dinas: ubah nama, unggah logo PNG | Halaman login, header, dan pernyataan persetujuan berubah | | |
| G10 | Unggah logo > 512 KB atau berformat SVG | Ditolak dengan pesan | | |
| G11 | Log Audit dengan filter tanggal, aksi, dan pengguna | Catatan sesuai filter; tersedia halaman berikutnya | | |

## H. Keamanan data dan backup

| No | Skenario | Hasil yang diharapkan | Hasil | Paraf |
|---|---|---|---|---|
| H1 | Periksa tabel kunjungan di database | NIK tersimpan terenkripsi, tidak dalam bentuk teks biasa | | |
| H2 | Periksa kolom `kartu_uid_hash` | Berisi hash (BYTEA), bukan UID KTP asli | | |
| H3 | Panggil endpoint daftar kunjungan/antrian dengan akun staf | Tidak ada NIK/No. HP/tanggal lahir penuh di respons | | |
| H3a | Panggil `GET /api/kunjungan/{id}` dengan akun staf | NIK, No. HP, dan tanggal lahir tetap tersamar | | |
| H3b | Panggil `POST /api/kunjungan/{id}/lihat` | Hanya satu kolom yang diminta yang terbuka; `lihat_data` tercatat | | |
| H4 | Panggil endpoint kiosk dari akun resepsionis | Ditolak (403) | | |
| H5 | Panggil endpoint riwayat/NIK dari akun kiosk | Ditolak (403) | | |
| H6 | Jalankan `scripts/backup.sh` | Folder backup berisi `db.dump`, `foto.tar.gz`, dan `SHA256SUMS`; log "selesai" | | |
| H7 | Pulihkan backup ke server uji dengan `scripts/restore.sh` | Data dan foto kembali utuh; NIK terbaca | | |
| H8 | Salinan kunci `.env` | Tersimpan di media terpisah milik Dinas | | |
| H9 | Kirim data kiosk dengan NIK tamu yang sudah ada | Tabel `tamu` tidak berubah; data hanya ada di `nik_usulan_enc` dan `data_usulan` sampai diverifikasi | | |

## Catatan dan tindak lanjut

| No skenario | Temuan | Tindak lanjut | Target |
|---|---|---|---|
| | | | |

Penguji Dinas: ______________________     Penyedia: ______________________
