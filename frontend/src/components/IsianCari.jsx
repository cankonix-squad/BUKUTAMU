import { useMemo, useRef, useState } from 'react'

const MAKS = 80

// IsianCari: kolom teks dengan daftar saran yang bisa dicari (cocok di bagian mana pun dari nama).
// Nilai tetap bebas: daftar hanya membantu. opsi berupa string atau {nilai, ket}.
export default function IsianCari({ value, onChange, onBlur, opsi = [], placeholder, readOnly, maxLength, kosong = 'Tidak ada di daftar, teks yang diketik tetap dipakai' }) {
  const [buka, setBuka] = useState(false)
  const [aktif, setAktif] = useState(0)
  const daftarRef = useRef(null)

  const semua = useMemo(() => opsi.map((o) => (typeof o === 'string' ? { nilai: o } : o)), [opsi])
  const hasil = useMemo(() => {
    const q = String(value || '').toUpperCase().trim()
    // Saat nilai sudah persis salah satu opsi, tampilkan semua agar mudah diganti.
    if (!q || semua.some((o) => o.nilai.toUpperCase() === q)) return semua.slice(0, MAKS)
    const awal = [], tengah = []
    for (const o of semua) {
      const i = o.nilai.toUpperCase().indexOf(q)
      if (i === 0) awal.push(o); else if (i > 0) tengah.push(o)
      if (awal.length >= MAKS) break
    }
    return awal.concat(tengah).slice(0, MAKS)
  }, [semua, value])

  const pilih = (o) => { onChange(o.nilai); setBuka(false) }
  const geser = (i) => {
    setAktif(i)
    daftarRef.current?.children[i]?.scrollIntoView({ block: 'nearest' })
  }

  function tombol(e) {
    if (!semua.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!buka) setBuka(true); else geser(Math.min(aktif + 1, hasil.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); geser(Math.max(aktif - 1, 0)) }
    else if (e.key === 'Enter' && buka && hasil[aktif]) { e.preventDefault(); pilih(hasil[aktif]) }
    else if (e.key === 'Escape') setBuka(false)
  }

  const tampil = buka && !readOnly && semua.length > 0
  return (
    <div className={`ic ${tampil ? 'buka' : ''}`}>
      <input value={value} title={value || undefined} maxLength={maxLength} placeholder={placeholder} readOnly={readOnly} autoComplete="off"
        role="combobox" aria-expanded={tampil} aria-autocomplete="list"
        onChange={(e) => { onChange(e.target.value); setBuka(true); setAktif(0) }}
        onFocus={() => { setBuka(true); setAktif(0) }}
        onBlur={(e) => { setBuka(false); onBlur?.(e) }}
        onKeyDown={tombol} />
      {semua.length > 0 && !readOnly && <span className="ic-panah" aria-hidden="true">▾</span>}
      {tampil && (
        <ul className="ic-daftar" role="listbox" ref={daftarRef}>
          {hasil.length ? hasil.map((o, i) => (
            <li key={o.nilai + i} role="option" aria-selected={i === aktif} className={i === aktif ? 'aktif' : ''}
              onMouseDown={(e) => { e.preventDefault(); pilih(o) }} onMouseEnter={() => setAktif(i)}>
              <span>{o.nilai}</span>{o.ket && <small>{o.ket}</small>}
            </li>
          )) : <li className="ic-kosong">{kosong}</li>}
        </ul>
      )}
    </div>
  )
}
