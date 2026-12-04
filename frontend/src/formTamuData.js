// Data dan susunan field identitas KTP yang dipakai bersama oleh form meja dan kiosk.
export const kosong = {
  nik: '', nama: '', tempat_lahir: '', tanggal_lahir: '', jenis_kelamin: '', golongan_darah: '',
  alamat: '', rt: '', rw: '', kelurahan: '', kecamatan: '', kabupaten_kota: '', provinsi: '',
  agama: '', status_perkawinan: '', pekerjaan: '', kewarganegaraan: 'WNI', no_hp: '',
}

// Field KTP: [key, label, tipe/opsi, lebar kolom dari 12]
export const identitasFields = [
  ['nama', 'Nama Lengkap', null, 6],
  ['tempat_lahir', 'Tempat Lahir', null, 3],
  ['tanggal_lahir', 'Tanggal Lahir', 'date', 3],
  ['jenis_kelamin', 'Jenis Kelamin', ['LAKI-LAKI', 'PEREMPUAN'], 3],
  ['golongan_darah', 'Golongan Darah', ['A', 'B', 'AB', 'O', '-'], 3],
  ['agama', 'Agama', ['ISLAM', 'KRISTEN', 'KATHOLIK', 'HINDU', 'BUDHA', 'KHONGHUCU', 'KEPERCAYAAN TERHADAP TUHAN YME'], 3],
  ['status_perkawinan', 'Status Perkawinan', ['BELUM KAWIN', 'KAWIN', 'CERAI HIDUP', 'CERAI MATI'], 3],
  ['pekerjaan', 'Pekerjaan', null, 6],
  ['kewarganegaraan', 'Kewarganegaraan', ['WNI', 'WNA'], 3],
]

export const alamatKTPFields = [
  ['alamat', 'Alamat', null, 8],
  ['rt', 'RT', null, 2],
  ['rw', 'RW', null, 2],
  ['provinsi', 'Provinsi', null, 6],
  ['kabupaten_kota', 'Kabupaten/Kota', null, 6],
  ['kecamatan', 'Kecamatan', null, 6],
  ['kelurahan', 'Kelurahan/Desa', null, 6],
]
