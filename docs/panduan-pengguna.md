# Panduan Pengguna Buku Tamu Digital

Panduan ini untuk **resepsionis** (pencatatan tamu) dan **admin** (pengelolaan data dan akun).
Aplikasi dibuka melalui browser di kiosk atau komputer front office.

## 1. Masuk dan keluar

1. Buka alamat aplikasi. Di kiosk, aplikasi terbuka otomatis dalam mode layar penuh.
2. Isi **Username** dan **Password**, lalu sentuh **Masuk**.
3. Setelah 5 kali salah password, akun terkunci sementara selama 15 menit.
4. Sentuh **Keluar** di kanan atas bila meninggalkan kiosk. Sesi juga berakhir saat browser ditutup.

## 2. Mencatat tamu (resepsionis)

Menu **Beranda** dan **Tamu Baru**.

Setelah login, aplikasi menampilkan **layar siaga** (menu **Beranda**) (logo, jam, dan tombol **Mulai Pencatatan Tamu**). Kamera mati selama layar ini tampil.
Sentuh **Mulai Pencatatan Tamu** atau menu **Tamu Baru** saat tamu datang; form terbuka dan kamera menyala.
Aplikasi kembali ke layar siaga dan form dikosongkan bila:

- kunjungan berhasil disimpan (pesan sukses tampil di layar siaga);
- petugas menyentuh menu **Beranda** di header;
- form tidak disentuh selama 2 menit, lalu peringatan 10 detik tidak dijawab dengan **Lanjutkan**.

### Langkah 1: identitas tamu

Pilih salah satu cara:

| Cara | Langkah | Hasil |
|---|---|---|
| Ketik NIK | Ketik 16 digit NIK, sentuh **Cari** | Bila tamu pernah berkunjung, data terisi dari kunjungan sebelumnya. **Cocokkan dengan KTP asli** |
| Foto KTP | Sentuh **Foto KTP**, arahkan KTP ke kamera dalam bingkai, sentuh **Potret KTP** (atau **Unggah foto**) | NIK dan data terbaca otomatis. **Cocokkan NIK dengan KTP asli** sebelum dipakai |
| Tap KTP | Sentuh **Tap KTP**, tempelkan KTP-el ke card reader di panel depan | Aktif setelah SAM Dukcapil terpasang. Sebelum itu, statusnya tertulis "Card reader terhubung; data chip KTP-el menunggu SAM Dukcapil" |

Bila NIK belum pernah tercatat, isi data sesuai KTP secara manual.

> Saat ini aplikasi berjalan **tanpa integrasi Dukcapil**. Setelah PKS Dukcapil aktif, tombol berubah menjadi
> **Cek Dukcapil**: data NIK terdaftar terisi dan terkunci (label *Terverifikasi*), sedangkan data yang diisi
> sendiri berlabel **Manual**.

Kolom **Provinsi**, **Kabupaten/Kota**, **Kecamatan**, dan **Kelurahan/Desa** menampilkan daftar wilayah resmi
Kemendagri. Isi berurutan dari provinsi: daftar kolom berikutnya menyesuaikan pilihan di atasnya.
**Tempat Lahir** menampilkan saran nama kabupaten/kota. Semua kolom ini tetap bisa diketik bebas bila nama di KTP tidak ada di daftar.

### Langkah 2 dan 3: tujuan kunjungan

Pilih **Bidang**, ketik nama **Pegawai yang Dituju** (bebas; nama dari data master muncul sebagai saran), isi **Instansi/Asal** (opsional) dan **Keperluan**.

### Langkah 4: foto tamu

Minta tamu menghadap kamera di atas layar, lalu sentuh **Ambil Foto**.
Sentuh **Ambil Ulang** bila wajah kurang jelas.

### Langkah 5: persetujuan dan simpan

1. Minta tamu membaca pernyataan persetujuan pemrosesan data pribadi, lalu centang kotaknya.
2. Sentuh **Simpan Kunjungan**. Layar kembali ke layar siaga, siap untuk tamu berikutnya.

## 3. Check-out dan daftar kunjungan

Menu **Daftar Kunjungan**.

- Kartu ringkasan di atas menampilkan jumlah kunjungan, tamu yang masih di lokasi, dan tamu yang sudah keluar (ditambah tamu terverifikasi bila Dukcapil aktif).
- Gunakan pencarian (nama, keperluan, bidang), filter **Bidang**, rentang tanggal **Dari**/**Sampai**, dan centang **Masih di lokasi**.
- Saat tamu pulang, sentuh **Check-out** pada barisnya.
- **Lihat Foto** menampilkan foto tamu. Setiap kali foto dilihat, akses itu tercatat di log audit.
- NIK selalu ditampilkan tersamar, misalnya `3273********0001`.

## 4. Menu Admin

Hanya akun berperan **admin** yang melihat menu ini.

| Tab | Kegunaan |
|---|---|
| Pengguna | Tambah akun resepsionis/admin, ubah peran, nonaktifkan, reset password. Akun yang dinonaktifkan langsung keluar dari semua perangkat |
| Bidang | Tambah/ubah bidang. Bidang nonaktif tidak muncul di form tamu |
| Pegawai | Tambah/ubah pegawai tujuan per bidang, beserta NIP, jabatan, dan nomor HP |
| Log Audit | Riwayat login, cek NIK, pencatatan, lihat foto, dan perubahan data, dengan filter tanggal, aksi, dan pengguna |
| Identitas Dinas | Nama instansi, daerah, singkatan, alamat, dan logo (PNG/JPEG/WebP, maks. 512 KB). Perubahan langsung tampil di halaman login, header, dan pernyataan persetujuan |

## 5. Masalah umum

| Gejala | Penyebab dan solusi |
|---|---|
| Kamera tidak menyala | Izinkan kamera di browser (ikon gembok di bilah alamat). Kamera hanya berjalan lewat HTTPS |
| "Agen card reader tidak berjalan" | Jalankan ulang komputer kiosk atau tugas terjadwal *BukuTamu KTP Agent* (lihat panduan instalasi) |
| Foto KTP tidak terbaca | Pastikan KTP rata, terang, dan tidak silau. Isi bagian yang tidak terbaca secara manual |
| "Sesi berakhir" | Login ulang. Penyebabnya bisa browser ditutup, logout di perangkat lain, atau perubahan akun oleh admin |
| Login diblokir | Tunggu 15 menit, atau minta admin mereset password |
