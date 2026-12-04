# Rencana: Mode Tamu Mandiri (belum dikerjakan)

Status: **ditunda**, disimpan sebagai rencana (4 Desember 2026).
Flowchart acuan: https://claude.ai/artifact/WdHd6FaiKj4xSQb8Rm4SWK

## Alur yang disepakati

**Di kiosk (tamu, tanpa login)**
1. Persetujuan pemrosesan data pribadi.
2. Identitas: Ketik NIK, Tap KTP (aktif setelah SAM Dukcapil ada), atau Foto KTP (OCR).
   Bila gagal terbaca, tamu mengisi data diri manual. Data disimpan berstatus *Belum diverifikasi*.
3. Tujuan kunjungan (bidang, pegawai, keperluan).
4. Foto tamu.
5. Simpan, lalu kunjungan masuk antrian berstatus **Menunggu**.

**Di meja resepsionis**
6. Panggil tamu dari antrian.
7. Verifikasi dengan KTP asli dan Dukcapil (sesuai, atau perbaiki/**Ditolak**).
8. Konfirmasi ke pegawai yang dituju (bisa **Batal**).
9. Tukar KTP dengan kartu visitor: resepsionis memilih atau mengetik nomor kartu (mis. VISITOR 07), lalu status menjadi **Check-in**.
10. Tamu menukar kartu visitor dengan KTP: resepsionis mengetik nomor kartu, lalu status menjadi **Check-out**.
11. Rekap akhir layanan: cocokkan KTP yang masih dipegang dengan tamu yang belum check-out.

Kartu visitor untuk saat ini bernomor manual, **tanpa NFC/RFID dan tanpa reader**. RFID bisa ditambahkan nanti.

## Pekerjaan aplikasi yang dibutuhkan

- Mode kiosk tanpa login, dengan pembatasan akses (hanya membuat kunjungan, tanpa melihat data lain).
- Halaman **Antrian** untuk resepsionis.
- Status kunjungan: Menunggu, Check-in, Check-out, Ditolak, Batal, Kedaluwarsa (antrian lewat hari).
- Master nomor kartu visitor dan pencatatan kartu per kunjungan (kartu tidak boleh dipakai dua kunjungan aktif).
- Rekap akhir layanan.
- Pembaruan panduan pengguna, panduan instalasi, dan skenario UAT.

## Catatan

- Alur di proposal Cankonix menyebut kiosk dioperasikan resepsionis. Proposal perlu diselaraskan dengan alur mandiri ini.
- Perlu dicek apakah ada surat edaran Dukcapil yang melarang menahan KTP-el.
