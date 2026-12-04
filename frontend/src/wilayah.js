// Daftar wilayah resmi (Kepmendagri) untuk saran isian alamat dan tempat lahir.
// Isian tetap teks bebas: daftar hanya membantu memilih nama baku.
import { useEffect, useState } from 'react'
import { api } from './api'

const cache = new Map()
function ambil(key, fn) {
  if (!cache.has(key)) cache.set(key, fn().catch((e) => { cache.delete(key); throw e }))
  return cache.get(key)
}
const anak = (induk) => ambil(`w:${induk}`, () => api.wilayah({ induk }))
const lahir = () => ambil('lahir', () => api.wilayah({ tingkat: 'lahir' }))

// Menyamakan penulisan: huruf kapital, spasi tunggal, tanpa awalan "PROVINSI", "KAB." menjadi "KABUPATEN".
export function baku(s) {
  return String(s || '').toUpperCase().replace(/\s+/g, ' ').trim()
    .replace(/^PROV(INSI|\.)?\s+/, '').replace(/^KAB\.?\s+/, 'KABUPATEN ')
}

// cari mencocokkan nama ketikan dengan daftar. Untuk kabupaten/kota, "BANDUNG" juga cocok
// dengan "KOTA BANDUNG" atau "KABUPATEN BANDUNG" bila hanya satu yang ada.
export function cari(daftar, nama) {
  const n = baku(nama)
  if (!n) return null
  const persis = daftar.find((w) => w.nama === n)
  if (persis) return persis
  const akhir = daftar.filter((w) => w.nama.replace(/^(KABUPATEN|KOTA) /, '') === n)
  return akhir.length === 1 ? akhir[0] : null
}

// useWilayah mengikuti isian provinsi -> kabupaten/kota -> kecamatan dan memuat daftar
// tingkat berikutnya setiap kali nama di atasnya cocok dengan daftar.
export function useWilayah(provinsi, kabupaten, kecamatan) {
  const [d, setD] = useState({ prov: [], kab: [], kec: [], kel: [], lahir: [] })
  const set = (k, v) => setD((x) => (x[k] === v ? x : { ...x, [k]: v }))

  useEffect(() => {
    anak('').then((v) => set('prov', v)).catch(() => {})
    lahir().then((v) => set('lahir', v)).catch(() => {})
  }, [])
  const p = cari(d.prov, provinsi)
  useEffect(() => { p ? anak(p.kode).then((v) => set('kab', v)).catch(() => {}) : set('kab', []) }, [p?.kode])
  const k = cari(d.kab, kabupaten)
  useEffect(() => { k ? anak(k.kode).then((v) => set('kec', v)).catch(() => {}) : set('kec', []) }, [k?.kode])
  const c = cari(d.kec, kecamatan)
  useEffect(() => { c ? anak(c.kode).then((v) => set('kel', v)).catch(() => {}) : set('kel', []) }, [c?.kode])
  return d
}
