// Identitas instansi (nama, daerah, logo) yang dapat diubah admin.
// Dimuat sekali lalu dibagikan ke semua komponen; muatUlangIdentitas() dipanggil setelah admin menyimpan.
import { useEffect, useState } from 'react'

const BASE = import.meta.env.VITE_API_URL || ''
// BASE_URL: '/' untuk aplikasi staf, '/kiosk/' untuk aplikasi kiosk.
export const LOGO_BAWAAN = import.meta.env.BASE_URL + 'logo-bandung.svg'
const BAWAAN = { nama_instansi: 'Dinas Sumber Daya Air dan Bina Marga', nama_daerah: 'Kota Bandung', nama_singkat: 'DSDABM', alamat: '', ada_logo: false, dukcapil_aktif: false }

let nilai = BAWAAN
let janji = null
const pendengar = new Set()

function terapkan(i) {
  nilai = { ...BAWAAN, ...i }
  nilai.logo = nilai.ada_logo ? `${BASE}/api/identitas/logo?v=${encodeURIComponent(nilai.diubah_pada || '')}` : LOGO_BAWAAN
  nilai.lengkap = [nilai.nama_instansi, nilai.nama_daerah].filter(Boolean).join(' ')
  document.title = `Buku Tamu ${nilai.nama_singkat || nilai.lengkap}`
  pendengar.forEach((f) => f(nilai))
}
terapkan(BAWAAN)

export function muatUlangIdentitas() {
  janji = fetch(`${BASE}/api/identitas`)
    .then((r) => (r.ok ? r.json() : BAWAAN))
    .catch(() => BAWAAN)
    .then(terapkan)
  return janji
}

export function useIdentitas() {
  const [v, setV] = useState(nilai)
  useEffect(() => {
    pendengar.add(setV)
    if (!janji) muatUlangIdentitas()
    return () => pendengar.delete(setV)
  }, [])
  return v
}

// Bila logo unggahan gagal dimuat, pakai logo bawaan.
export const logoGagal = (e) => { if (!e.currentTarget.src.endsWith(LOGO_BAWAAN)) e.currentTarget.src = LOGO_BAWAAN }
