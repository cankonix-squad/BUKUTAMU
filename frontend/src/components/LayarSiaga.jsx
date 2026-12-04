import { useEffect, useState } from 'react'
import { logoGagal } from '../identitas'

const fmtJam = (d) => d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
const fmtTgl = (d) => d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

// Layar siaga saat tidak ada tamu yang dilayani: kamera mati, form tidak tampil.
export default function LayarSiaga({ idt, pesan, onMulai }) {
  const [kini, setKini] = useState(new Date())
  const [tampilPesan, setTampilPesan] = useState(pesan)

  useEffect(() => {
    const t = setInterval(() => setKini(new Date()), 15000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    setTampilPesan(pesan)
    if (!pesan) return
    const t = setTimeout(() => setTampilPesan(null), 8000)
    return () => clearTimeout(t)
  }, [pesan])

  return (
    <section className="siaga">
      {tampilPesan && <div className="alert ok siaga-pesan">{tampilPesan}</div>}
      <img className="siaga-logo" src={idt.logo} alt="" onError={logoGagal} />
      <p className="siaga-instansi">{idt.lengkap}</p>
      <h1>Selamat Datang</h1>
      <p className="siaga-sub">Silakan menuju petugas untuk pencatatan kunjungan.</p>
      <button type="button" className="siaga-mulai" onClick={onMulai} autoFocus>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6Zm9 4c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4Z" /></svg>
        Mulai Pencatatan Tamu
      </button>
      <div className="siaga-jam"><b>{fmtJam(kini)}</b><span>{fmtTgl(kini)}</span></div>
      <p className="siaga-catatan">Kamera tidak aktif saat layar ini tampil.</p>
    </section>
  )
}
