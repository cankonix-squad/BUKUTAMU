# Panduan Pengguna Buku Tamu Digital

Panduan ini untuk **resepsionis**, **admin**, dan **petugas kiosk**.
Aplikasi dibuka melalui browser di kiosk atau komputer front office.

## 1. Masuk dan keluar

1. Buka alamat aplikasi. Di kiosk, aplikasi terbuka otomatis dalam mode layar penuh.
2. Isi **Username** dan **Password**, lalu sentuh **Masuk**.
3. Setelah 5 kali salah password, akun terkunci sementara selama 15 menit.
4. Sentuh **Keluar** di kanan atas bila meninggalkan kiosk. Sesi juga berakhir saat browser ditutup.

Akun kiosk langsung diarahkan ke layar persetujuan kiosk. Akun admin/resepsionis masuk ke layar siaga.
Bila akun kiosk dibatasi IP oleh admin, login dari alamat lain akan ditolak.

## 2. Layar siaga dan Daftar Langsung (resepsionis/admin)

Menu **Beranda** menampilkan layar siaga (logo, jam, tombol **Mulai Pencatatan Tamu**). Kamera mati
selama layar ini tampil. Sentuh tombol itu atau menu **Daftar Langsung** saat tamu datang.

Form kembali ke layar siaga dan dikosongkan bila:

- kunjungan berhasil disimpan (pesan sukses tampil di layar siaga);
- petugas menyentuh menu **Beranda**;
- form tidak disentuh selama batas diam form (bawaan 2 menit), lalu peringatan 10 detik tidak
  dijawab dengan **Lanjutkan**.

### Langkah 1: identitas tamu

Pilih salah satu cara:

| Cara | Langkah | Hasil |
|---|---|---|
| Ketik NIK | Ketik 16 digit NIK, sentuh **Cari** | Bila tamu pernah berkunjung, data terisi dari kunjungan sebelumnya. **Cocokkan dengan KTP asli** |
| Foto KTP | Sentuh **Foto KTP**, arahkan KTP ke kamera dalam bingkai, sentuh **Potret KTP** (atau **Unggah foto**) | NIK dan data terbaca otomatis. **Cocokkan NIK dengan KTP asli** sebelum dipakai |
| Tap KTP | Sentuh **Tap KTP**, tempelkan KTP-el ke card reader | Data chip aktif setelah SAM Dukcapil terpasang. Sebelum itu, statusnya "menunggu SAM Dukcapil" |

Bila NIK belum pernah tercatat, isi data sesuai KTP secara manual.

> Saat ini aplikasi berjalan **tanpa integrasi Dukcapil**. Setelah PKS Dukcapil aktif, tombol berubah
> menjadi **Cek Dukcapil**: data NIK terdaftar terisi dan terkunci (label *Terverifikasi*), sedangkan
> data yang diisi sendiri berlabel **Manual**.

Kolom **Provinsi**, **Kabupaten/Kota**, **Kecamatan**, dan **Kelurahan/Desa** menampilkan daftar wilayah
resmi Kemendagri. Isi berurutan dari provinsi. **Tempat Lahir** juga menampilkan saran nama kabupaten/kota.
Semua kolom tetap bisa diketik bebas.

### Langkah 2 dan 3: tujuan kunjungan

Pilih **Bidang**, ketik nama **Pegawai yang Dituju** (bebas; nama dari data master muncul sebagai saran),
isi **Instansi/Asal** (opsional) dan **Keperluan**.

### Langkah 4: foto tamu

Minta tamu menghadap kamera, lalu sentuh **Ambil Foto**. Sentuh **Ambil Ulang** bila wajah kurang jelas.

### Langkah 5: kartu visitor dan check-in

1. Tukar KTP asli dengan kartu visitor.
2. Ketik **Nomor Kartu Visitor** (mis. `VISITOR 07`), atau sentuh **Tap KTP** untuk mencatat UID kartu.
3. Nomor kartu yang masih dipakai tamu lain akan ditolak.

### Langkah 6: persetujuan dan simpan

1. Minta tamu membaca pernyataan persetujuan pemrosesan data pribadi, lalu centang kotaknya.
2. Sentuh **Simpan Kunjungan**. Tamu **langsung check-in** tanpa masuk antrian.

## 3. Mode kiosk (tamu mandiri)

Akun berperan **kiosk** hanya bisa membuka layar persetujuan dan form mandiri. Riwayat tamu, data Dukcapil,
dan foto tamu tidak dapat diakses dari akun ini.

1. Layar pertama adalah **layar siaga** ("Selamat Datang"). Tamu menyentuh **Mulai**.
2. Layar berikutnya adalah **persetujuan pemrosesan data pribadi**. Tamu mencentang persetujuan lalu
   menyentuh **Setuju dan Mulai**.
3. Identitas: **Foto KTP** adalah cara utama (tombol paling besar). **Tap KTP** tersedia; bila data chip
   belum bisa dibaca, tamu diarahkan memakai Foto KTP atau mengisi manual.
   Mengetik NIK **tidak** mengambil data dari server.
4. Tamu memilih bidang/pegawai, mengisi keperluan, dan mengambil foto.
5. Setelah **Kirim Data Kunjungan**, tampil "Silakan menunggu panggilan resepsionis". Layar kembali ke
   awal otomatis.
6. Bila layar tidak disentuh selama batas diam kiosk (bawaan 60 detik), muncul peringatan 10 detik;
   bila tidak dilanjutkan, data dikosongkan dan layar kembali ke siaga.
7. Setelah jam tutup layanan, kiosk menampilkan "Layanan Buku Tamu Sudah Tutup" dan menolak
   pendaftaran baru.

Data dari kiosk **belum masuk ke data tamu** sampai resepsionis memverifikasi KTP asli. Data itu
disimpan sebagai usulan pada kunjungan, sehingga tidak dapat menimpa data tamu yang sudah ada.

Kunjungan dari kiosk masuk **Antrian** dengan status **Menunggu**.

## 4. Antrian (resepsionis/admin)

Menu **Antrian** menampilkan tamu kiosk yang menunggu, diperbarui otomatis setiap 10 detik.

1. **Panggil** mencatat waktu panggilan dan tercatat di log audit.
2. **Verifikasi** membuka data usulan kiosk. NIK, No. HP, dan tanggal lahir tampil tersamar; sentuh
   **Lihat** pada kolom yang perlu dibuka (aksi ini tercatat di log audit). Cocokkan dengan **KTP asli**,
   koreksi data bila perlu, lalu **Simpan Verifikasi**. Setelah disimpan, data usulan baru masuk ke
   tabel tamu.
   NIK tidak dapat diubah; bila NIK salah, tolak kunjungan lalu daftarkan ulang lewat **Daftar Langsung**.
3. **Check-in** tersedia setelah verifikasi. Isi nomor kartu visitor atau sentuh **Tap KTP**,
   lalu **Check-in**.
4. **Tolak** wajib menyertakan alasan. **Batal** dipakai bila tamu tidak jadi bertemu (alasan opsional).
5. Tombol **Tap KTP untuk Check-in** di atas dapat dipakai tanpa memilih baris, asalkan tamu sudah
   diverifikasi dan UID KTP-nya pernah tercatat.

Bila tap tidak menemukan data (UID tidak terbaca/tidak cocok), gunakan nomor kartu atau pilih tamu
dari daftar. Fitur tap tidak pernah menjadi satu-satunya jalan.

## 5. Check-out dan daftar kunjungan

Menu **Daftar Kunjungan**.

- Ringkasan menampilkan total kunjungan, menunggu, masih di lokasi (check-in), dan sudah check-out.
- Filter **Dari**/**Sampai**, **Bidang**, **Status**, dan pencarian nama/NIK tersamar/nomor kartu.
- Kolom NIK, No. HP, dan tanggal lahir selalu tersamar. **Detail** juga menampilkan nilai tersamar;
  tombol **Lihat** per kolom membuka nilai penuh dan tercatat di log audit.
- **Detail** menampilkan seluruh data kunjungan; setiap pembukaan detail tercatat `lihat_detail`.
- **Check-out** manual: sentuh tombol pada baris tamu yang masih check-in.
- **Check-out tap**: sentuh **Tap KTP untuk Check-out**, lalu tempelkan KTP. Bila UID tidak cocok,
  gunakan nomor kartu atau cari nama.
- **Foto** menampilkan foto tamu dan tercatat di log audit.
- Status yang mungkin: Menunggu, Check-in, Check-out, Ditolak, Batal, Kedaluwarsa.
- Setelah jam tutup layanan, tamu yang masih **Menunggu** otomatis menjadi **Kedaluwarsa**.

## 6. Menu Admin

Hanya akun berperan **admin** yang melihat menu ini.

| Tab | Kegunaan |
|---|---|
| Pengguna | Tambah akun admin/resepsionis/kiosk, ubah peran, nonaktifkan, reset password. Perubahan peran/status/password langsung mengeluarkan pengguna dari semua perangkat |
| Pengaturan Layanan | Jam tutup layanan, batas diam kiosk, batas diam form resepsionis, daftar IP/CIDR kiosk, dan pembuatan akun kiosk |
| Bidang | Tambah/ubah bidang. Bidang nonaktif tidak muncul di form tamu |
| Pegawai | Tambah/ubah pegawai tujuan per bidang, beserta NIP, jabatan, dan nomor HP |
| Log Audit | Riwayat login, cek NIK, pencatatan, verifikasi, check-in/out, lihat foto/detail, kedaluwarsa, dan perubahan data, dengan filter tanggal, aksi, dan pengguna |
| Identitas Dinas | Nama instansi, daerah, singkatan, alamat, dan logo (PNG/JPEG/WebP, maks. 512 KB) |

**Pengaturan Layanan (bawaan):**

- Jam tutup `16:00` WIB; antrian Menunggu setelah jam ini menjadi Kedaluwarsa.
- Batas diam kiosk 60 detik; batas diam form resepsionis 120 detik.
- Daftar IP kiosk kosong = tidak dibatasi. Isi IP/CIDR dipisah koma atau baris baru.
  Daftar dicek saat login dan pada setiap request kiosk.

## 7. Masalah umum

| Gejala | Penyebab dan solusi |
|---|---|
| Kamera tidak menyala | Izinkan kamera di browser (ikon gembok). Kamera hanya berjalan lewat HTTPS |
| "Agen card reader tidak berjalan" | Jalankan ulang komputer kiosk atau tugas terjadwal *BukuTamu KTP Agent* (lihat panduan instalasi) |
| Foto KTP tidak terbaca | Pastikan KTP rata, terang, dan tidak silau. Isi bagian yang tidak terbaca secara manual |
| Tap KTP tidak menemukan tamu | UID tidak terbaca/berbeda. Gunakan nomor kartu visitor atau cari nama di Daftar Kunjungan |
| "Nomor kartu masih dipakai" | Kartu masih terpasang pada kunjungan yang belum check-out. Check-out kunjungan itu atau pakai kartu lain |
| Login kiosk ditolak | Alamat IP perangkat tidak ada di daftar IP kiosk. Minta admin menambahkan IP tersebut |
| Kiosk menampilkan "Layanan Buku Tamu Sudah Tutup" | Waktu sudah melewati jam tutup layanan. Ubah jam tutup di Pengaturan Layanan bila perlu |
| Data kiosk tidak langsung muncul di data tamu | Normal: data kiosk masih berupa usulan sampai resepsionis memverifikasi KTP asli |
| NIK tamu salah ketik di kiosk | NIK tidak dapat diubah saat verifikasi. Tolak kunjungan itu, lalu daftarkan ulang lewat **Daftar Langsung** dengan NIK yang benar |
| "Sesi berakhir" | Login ulang. Penyebabnya bisa browser ditutup, logout di perangkat lain, atau perubahan akun oleh admin |
| Login diblokir | Tunggu 15 menit, atau minta admin mereset password |
