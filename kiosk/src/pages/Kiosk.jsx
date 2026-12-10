import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, session } from '@shared/api'
import Kamera from '@shared/components/Kamera'
import ScanKTP from '@shared/components/ScanKTP'
import IsianCari from '@shared/components/IsianCari'
import { agenKTP, kolomTerbaca, MIN_TERBACA } from '@shared/ktp'
import { logoGagal, useIdentitas } from '@shared/identitas'
import { useWilayah, cari } from '@shared/wilayah'
import { kosong, identitasFields, alamatKTPFields } from '@shared/formTamuData'

// Layar kiosk dirancang untuk monitor sentuh kapasitif 22" Full HD 1920x1080 (landscape):
// satu layar penuh tanpa scroll halaman, alur per langkah, target sentuh besar.
const PERINGATAN_DTK = 10

const Ico = ({ d, size = 20 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>
const I = {
  cam: 'M9 3h6l1.8 2H20a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3.2L9 3Zm3 5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z',
  tap: 'M2 7a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm3 2v2h4V9H5Zm14.5-1.5 1.4-1.4a9 9 0 0 1 0 11.8l-1.4-1.4a7 7 0 0 0 0-9Zm-2.1 2.1 1.4-1.4a5 5 0 0 1 0 7.6l-1.4-1.4a3 3 0 0 0 0-4.8Z',
  check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2Z',
  kirim: 'M2 21 23 12 2 3v7l15 2-15 2v7Z',
  kiri: 'M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12l4.6-4.6Z',
  kanan: 'M8.6 16.6 10 18l6-6-6-6-1.4 1.4 4.6 4.6-4.6 4.6Z',
  tangan: 'M13 1.5a1.5 1.5 0 0 0-1.5 1.5v8H10V5a1.5 1.5 0 0 0-3 0v10.2l-2.3-2.3a1.6 1.6 0 0 0-2.3 2.3L8 21a5 5 0 0 0 3.5 1.5H16a5 5 0 0 0 5-5V8a1.5 1.5 0 0 0-3 0v3h-1.5V4a1.5 1.5 0 0 0-3 0v7h-1V3A1.5 1.5 0 0 0 13 1.5Z',
  perisai: 'M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Zm-1.2 14.2-3.5-3.5 1.4-1.4 2.1 2.1 4.9-4.9 1.4 1.4-6.3 6.3Z',
  ulang: 'M17.7 6.3A8 8 0 1 0 20 12h-2a6 6 0 1 1-1.8-4.2L13 11h7V4l-2.3 2.3Z',
}

const LANGKAH = [
  { id: 'identitas', judul: 'Identitas', ket: 'Foto atau tap KTP Anda' },
  { id: 'alamat', judul: 'Alamat', ket: 'Sesuai KTP' },
  { id: 'tujuan', judul: 'Tujuan', ket: 'Bidang dan keperluan' },
  { id: 'foto', judul: 'Foto & Kirim', ket: 'Periksa lalu kirim' },
]

const samarkanNIK = (n) => (n.length === 16 ? `${n.slice(0, 4)} •••• •••• ${n.slice(12)}` : n)

function useJam() {
  const [kini, setKini] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setKini(new Date()), 15000); return () => clearInterval(t) }, [])
  return kini
}

export default function Kiosk() {
  const idt = useIdentitas()
  const nav = useNavigate()
  const kini = useJam()
  const [layar, setLayar] = useState('siaga')
  const [langkah, setLangkah] = useState(0)
  const [setuju, setSetuju] = useState(false)
  const [tamu, setTamu] = useState(kosong)
  const [bidang, setBidang] = useState([])
  const [pegawai, setPegawai] = useState([])
  const [bidangId, setBidangId] = useState('')
  const [pegawaiNama, setPegawaiNama] = useState('')
  const [keperluan, setKeperluan] = useState('')
  const [instansi, setInstansi] = useState('')
  const [foto, setFoto] = useState(null)
  const [scan, setScan] = useState(false)
  const [tapping, setTapping] = useState(false)
  const [agen, setAgen] = useState(null)
  const [uid, setUid] = useState('')
  const [menyimpan, setMenyimpan] = useState(false)
  const [pesan, setPesan] = useState(null)
  const [hasil, setHasil] = useState(null)
  const [batasDiam, setBatasDiam] = useState(60)
  const [jamTutup, setJamTutup] = useState('16:00')
  const [tutup, setTutup] = useState(false)
  const [hitung, setHitung] = useState(null)
  const [selesaiDtk, setSelesaiDtk] = useState(20)
  const diamRef = useRef(null)

  const wil = useWilayah(tamu.provinsi, tamu.kabupaten_kota, tamu.kecamatan)
  const saran = {
    tempat_lahir: wil.lahir, provinsi: wil.prov.map((w) => w.nama), kabupaten_kota: wil.kab.map((w) => w.nama),
    kecamatan: wil.kec.map((w) => w.nama), kelurahan: wil.kel.map((w) => w.nama),
  }
  const rapikan = (k) => () => {
    const daftar = { provinsi: wil.prov, kabupaten_kota: wil.kab, kecamatan: wil.kec, kelurahan: wil.kel }[k]
    const w = daftar && cari(daftar, tamu[k])
    if (w && w.nama !== tamu[k]) setTamu((t) => ({ ...t, [k]: w.nama }))
  }

  // Pratinjau foto yang sudah diambil (Kamera dilepas saat pindah langkah, fotonya tetap disimpan di sini).
  const fotoURL = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto])
  useEffect(() => () => fotoURL && URL.revokeObjectURL(fotoURL), [fotoURL])

  useEffect(() => { agenKTP.status().then(setAgen) }, [])
  useEffect(() => {
    let aktif = true
    const cek = () => api.pengaturanUmum()
      .then((p) => {
        if (!aktif) return
        if (p.batas_diam_kiosk_dtk >= 15) setBatasDiam(p.batas_diam_kiosk_dtk)
        if (p.jam_tutup) setJamTutup(p.jam_tutup)
        setTutup(Boolean(p.tutup))
      })
      .catch(() => {})
    cek()
    const t = setInterval(cek, 30000)
    return () => { aktif = false; clearInterval(t) }
  }, [])
  useEffect(() => { api.bidang().then(setBidang).catch((e) => setPesan({ tipe: 'error', teks: e.message })) }, [])
  useEffect(() => {
    if (!bidangId) { setPegawai([]); return }
    api.pegawai(bidangId).then(setPegawai).catch(() => setPegawai([]))
  }, [bidangId])

  const keAwal = useCallback(() => {
    setLayar('siaga'); setLangkah(0); setSetuju(false); setTamu(kosong); setBidangId(''); setPegawaiNama('')
    setKeperluan(''); setInstansi(''); setFoto(null); setUid(''); setScan(false); setPesan(null)
    setHasil(null); setHitung(null)
    clearTimeout(diamRef.current)
  }, [])

  useEffect(() => {
    if (tutup && layar !== 'siaga' && layar !== 'selesai') keAwal()
  }, [tutup, layar, keAwal])

  // Hitung waktu diam kiosk: peringatan muncul PERINGATAN_DTK detik sebelum kembali ke layar awal.
  useEffect(() => {
    if (layar !== 'form' && layar !== 'persetujuan') return
    const mulaiUlang = () => {
      setHitung(null)
      clearTimeout(diamRef.current)
      diamRef.current = setTimeout(() => setHitung(PERINGATAN_DTK), Math.max(1000, (batasDiam - PERINGATAN_DTK) * 1000))
    }
    const ev = ['pointerdown', 'keydown', 'input', 'wheel']
    ev.forEach((e) => window.addEventListener(e, mulaiUlang, true))
    mulaiUlang()
    return () => { ev.forEach((e) => window.removeEventListener(e, mulaiUlang, true)); clearTimeout(diamRef.current) }
  }, [layar, batasDiam])

  useEffect(() => {
    if (hitung === null) return
    if (hitung <= 0) { keAwal(); return }
    const t = setTimeout(() => setHitung((h) => (h === null ? null : h - 1)), 1000)
    return () => clearTimeout(t)
  }, [hitung, keAwal])

  // Layar terima kasih kembali ke awal otomatis, dengan hitung mundur yang terlihat.
  useEffect(() => {
    if (layar !== 'selesai') return
    setSelesaiDtk(20)
    const t = setInterval(() => setSelesaiDtk((d) => d - 1), 1000)
    return () => clearInterval(t)
  }, [layar])
  useEffect(() => { if (layar === 'selesai' && selesaiDtk <= 0) keAwal() }, [layar, selesaiDtk, keAwal])

  const set = (k) => (e) => setTamu({ ...tamu, [k]: e.target.value })
  const keluar = async () => { await api.logout(); session.clear(); nav('/login') }

  function pakaiKTP(d) {
    setScan(false)
    setTamu((t) => ({ ...t, ...Object.fromEntries(Object.entries(d).filter(([k]) => k in kosong)) }))
    const n = kolomTerbaca(d).length
    setPesan(n >= MIN_TERBACA
      ? { tipe: 'ok', teks: 'Data terbaca dari foto KTP. Periksa dan lengkapi sesuai KTP asli.' }
      : { tipe: 'warn', teks: n ? 'Hanya sebagian data terbaca dari foto KTP. Lengkapi kolom yang masih kosong sesuai KTP asli.' : 'Data KTP tidak terbaca dari foto. Silakan isi data sesuai KTP asli.' })
  }

  async function tapKTP() {
    setTapping(true); setPesan({ tipe: 'info', teks: 'Tempelkan KTP elektronik ke card reader…' })
    try {
      const st = await agenKTP.status()
      if (st.data) {
        const d = await agenKTP.baca()
        setTamu((t) => ({ ...t, ...Object.fromEntries(Object.entries(d).filter(([k]) => k in kosong)) }))
        setPesan({ tipe: 'ok', teks: 'Data KTP terbaca. Periksa dan lengkapi sesuai KTP asli.' })
        try { setUid(await agenKTP.uid()) } catch { /* UID untuk check-in bersifat opsional */ }
      } else {
        setUid(await agenKTP.uid())
        setPesan({ tipe: 'warn', teks: 'Kartu terbaca, tetapi data chip belum bisa dibaca. Silakan gunakan Foto KTP atau isi data manual.' })
      }
    } catch (e) {
      setPesan({ tipe: 'error', teks: e.message })
    } finally {
      setTapping(false)
      agenKTP.status().then(setAgen)
    }
  }

  // Validasi per langkah: kesalahan langsung terlihat di langkah tempat datanya diisi.
  function cekLangkah(i) {
    if (i === 0) {
      if (!/^\d{16}$/.test(tamu.nik)) return 'NIK harus 16 digit angka.'
      if (!tamu.nama.trim()) return 'Nama lengkap wajib diisi.'
    }
    if (i === 2) {
      if (!bidangId) return 'Pilih bidang yang akan dituju.'
      if (!keperluan.trim()) return 'Keperluan kunjungan wajib diisi.'
    }
    if (i === 3 && !foto) return 'Ambil foto Anda terlebih dahulu.'
    return null
  }

  function lanjut() {
    const salah = cekLangkah(langkah)
    if (salah) { setPesan({ tipe: 'error', teks: salah }); return }
    setPesan(null); setLangkah((l) => l + 1)
  }

  function mundur() {
    setPesan(null)
    if (langkah === 0) setLayar('persetujuan')
    else setLangkah((l) => l - 1)
  }

  function keLangkah(i) {
    if (i >= langkah) return // maju hanya lewat tombol Lanjut agar validasi berjalan
    setPesan(null); setLangkah(i)
  }

  async function kirim() {
    if (tutup) { setPesan({ tipe: 'error', teks: 'Layanan buku tamu sudah tutup. Silakan datang kembali pada jam layanan.' }); return }
    for (const i of [0, 2, 3]) {
      const salah = cekLangkah(i)
      if (salah) { setLangkah(i); setPesan({ tipe: 'error', teks: salah }); return }
    }
    setMenyimpan(true); setPesan(null)
    try {
      const r = await api.kunjunganKiosk({
        tamu,
        bidang_id: Number(bidangId),
        pegawai_id: pegawai.find((p) => p.nama.toLowerCase() === pegawaiNama.trim().toLowerCase())?.id ?? null,
        pegawai_tujuan: pegawaiNama.trim(),
        keperluan,
        instansi_asal: instansi || null,
        persetujuan_pdp: true,
        kartu_uid: uid,
      }, foto)
      setHasil({ id: r.id, nama: tamu.nama })
      setLayar('selesai')
    } catch (e) {
      setPesan({ tipe: 'error', teks: e.message })
    } finally {
      setMenyimpan(false)
    }
  }

  const field = ([k, label, tipe, span]) => (
    <label key={k} className={`kx-f s${span}`}>
      <span className="kx-lbl">{label}{k === 'nama' && <i className="req">*</i>}</span>
      {Array.isArray(tipe) ? (
        <select value={tamu[k]} onChange={set(k)}>
          <option value="">Pilih…</option>
          {tipe.map((o) => <option key={o}>{o}</option>)}
        </select>
      ) : saran[k] ? (
        <IsianCari value={tamu[k]} opsi={saran[k]} onBlur={rapikan(k)}
          onChange={(v) => setTamu((t) => ({ ...t, [k]: v }))} placeholder="Ketik untuk mencari…" />
      ) : (
        <input type={tipe === 'date' ? 'date' : 'text'} value={tamu[k]} onChange={set(k)} />
      )}
    </label>
  )

  const tanggal = kini.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const jam = kini.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

  const merek = (
    <div className="kx-merek">
      <img src={idt.logo} onError={logoGagal} alt={`Logo ${idt.lengkap}`} />
      <div><b>{idt.nama_instansi}</b>{idt.nama_daerah && <span>{idt.nama_daerah}</span>}</div>
    </div>
  )

  const peringatanDiam = hitung !== null && (
    <div className="modal kx-modal" role="alertdialog" aria-live="assertive">
      <div className="modal-box kx-diam">
        <span className="kx-diam-n">{hitung}</span>
        <h3>Masih di sini?</h3>
        <p>Layar akan dikosongkan dan kembali ke awal dalam <b>{hitung}</b> detik.</p>
        <div className="kx-diam-aksi">
          <button type="button" className="secondary" onClick={keAwal}>Mulai Ulang</button>
          <button type="button" onClick={() => setHitung(null)}>Lanjutkan Mengisi</button>
        </div>
      </div>
    </div>
  )

  // ---------- Layar awal ----------
  if (layar === 'siaga') {
    return (
      <div className="kx kx-siaga">
        <section className="kx-siaga-kiri">
          {merek}
          <div className="kx-sapa">
            <h1>{tutup ? <>Layanan Sudah <em>Tutup</em></> : <>Selamat <em>Datang</em></>}</h1>
            <div className="kx-garis"><i /><i /></div>
            <p>{tutup
              ? `Jam layanan buku tamu berakhir pukul ${jamTutup} WIB. Silakan datang kembali pada jam layanan berikutnya.`
              : 'Silakan catat kunjungan Anda di layar ini. Petugas resepsionis akan memanggil setelah data terkirim.'}</p>
          </div>
          <div className="kx-waktu"><b>{jam}</b><span>{tanggal}</span></div>
        </section>
        <section className="kx-siaga-kanan">
          {tutup ? (
            <div className="kx-tutup-ic"><Ico size={120} d={I.perisai} /></div>
          ) : (
            <button type="button" className="kx-mulai" onClick={() => setLayar('persetujuan')}>
              <span className="kx-mulai-ic"><Ico size={96} d={I.tangan} /></span>
              <b>Sentuh untuk Mulai</b>
              <span>Pendaftaran tamu ± 2 menit</span>
            </button>
          )}
          <ol className="kx-alur">
            {LANGKAH.map((l, i) => <li key={l.id}><span>{i + 1}</span>{l.judul}</li>)}
          </ol>
          <button type="button" className="kx-keluar" onClick={keluar}>Keluar</button>
        </section>
      </div>
    )
  }

  // ---------- Persetujuan PDP ----------
  if (layar === 'persetujuan') {
    return (
      <div className="kx kx-bingkai">
        <header className="kx-atas">{merek}<div className="kx-atas-judul">Persetujuan Data Pribadi</div><div /></header>
        <main className="kx-isi kx-setuju">
          <div className="kx-setuju-ic"><Ico size={84} d={I.perisai} /></div>
          <h2>Persetujuan Pemrosesan Data Pribadi</h2>
          <p>
            Saya menyetujui pengumpulan dan pemrosesan data pribadi saya (NIK, data KTP, nomor HP, dan foto)
            oleh <b>{idt.lengkap}</b> untuk keperluan pencatatan dan keamanan kunjungan, sesuai
            UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi.
          </p>
          <button type="button" className={`kx-centang ${setuju ? 'on' : ''}`} aria-pressed={setuju} onClick={() => setSetuju((s) => !s)}>
            <span className="kx-kotak">{setuju && <Ico size={40} d={I.check} />}</span>
            Saya telah membaca dan menyetujui pernyataan di atas.
          </button>
        </main>
        <footer className="kx-bawah">
          <button type="button" className="secondary kx-nav" onClick={keAwal}><Ico size={32} d={I.kiri} />Kembali</button>
          <button type="button" className="kx-nav kx-utama" disabled={!setuju} onClick={() => { setLangkah(0); setLayar('form') }}>
            Setuju dan Lanjut<Ico size={32} d={I.kanan} />
          </button>
        </footer>
        {peringatanDiam}
      </div>
    )
  }

  // ---------- Selesai ----------
  if (layar === 'selesai') {
    return (
      <div className="kx kx-selesai">
        <span className="kx-sukses"><Ico size={120} d={I.check} /></span>
        <h1>Terima kasih, {hasil?.nama || 'Tamu'}</h1>
        <p>Kunjungan Anda sudah tercatat. Silakan duduk dan menunggu panggilan resepsionis.</p>
        <div className="kx-nomor"><span>Nomor Kunjungan</span><b>{hasil?.id}</b></div>
        <button type="button" className="kx-nav kx-utama" onClick={keAwal}>Selesai</button>
        <small>Layar kembali ke awal dalam {Math.max(0, selesaiDtk)} detik</small>
      </div>
    )
  }

  // ---------- Form per langkah ----------
  const bidangTerpilih = bidang.find((b) => String(b.id) === String(bidangId))
  const terakhir = langkah === LANGKAH.length - 1

  return (
    <div className="kx kx-bingkai">
      <header className="kx-atas">
        {merek}
        <ol className="kx-langkah">
          {LANGKAH.map((l, i) => (
            <li key={l.id} className={i === langkah ? 'aktif' : i < langkah ? 'lewat' : ''}>
              <button type="button" onClick={() => keLangkah(i)} disabled={i >= langkah}>
                <span className="n">{i < langkah ? <Ico size={26} d={I.check} /> : i + 1}</span>
                <span className="t"><b>{l.judul}</b><small>{l.ket}</small></span>
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="secondary kx-batal" onClick={keAwal}>Batal</button>
      </header>

      <main className="kx-isi">
        {pesan && <div className={`alert kx-pesan ${pesan.tipe}`} role="status">{pesan.teks}</div>}

        {langkah === 0 && (
          <div className="kx-dua">
            <section className="kx-panel kx-panel-ktp">
              <h2>Baca KTP Anda</h2>
              <p className="kx-ket">Cara tercepat: data terisi otomatis dan bisa Anda periksa.</p>
              <button type="button" className="kx-besar" onClick={() => setScan(true)}>
                <Ico size={56} d={I.cam} />
                <span><b>Foto KTP</b><small>Tempelkan KTP di depan kamera</small></span>
              </button>
              <button type="button" className="kx-besar secondary" onClick={tapKTP} disabled={tapping}>
                <Ico size={56} d={I.tap} />
                <span><b>{tapping ? 'Menunggu KTP…' : 'Tap KTP'}</b><small>{agen?.siap ? 'Tempelkan KTP ke card reader' : 'Card reader belum siap'}</small></span>
              </button>
              <label className="kx-f">
                <span className="kx-lbl">NIK <small>(ketik bila tidak terbaca)</small><i className="req">*</i></span>
                <input className="kx-nik" inputMode="numeric" maxLength={16} placeholder="16 digit NIK"
                  value={tamu.nik} onChange={(e) => setTamu({ ...tamu, nik: e.target.value.replace(/\D/g, '') })} />
              </label>
            </section>
            <section className="kx-panel">
              <h2>Data sesuai KTP</h2>
              <div className="g12 kx-grid">
                {identitasFields.map(field)}
                <label className="kx-f s3"><span className="kx-lbl">No. HP</span><input type="tel" inputMode="tel" value={tamu.no_hp} onChange={set('no_hp')} placeholder="08xx" /></label>
              </div>
            </section>
          </div>
        )}

        {langkah === 1 && (
          <section className="kx-panel kx-lebar">
            <h2>Alamat sesuai KTP</h2>
            <p className="kx-ket">Ketik sebagian nama wilayah, lalu pilih dari daftar.</p>
            <div className="g12 kx-grid">{alamatKTPFields.map(field)}</div>
          </section>
        )}

        {langkah === 2 && (
          <div className="kx-dua kx-dua-rata">
            <section className="kx-panel">
              <h2>Bidang Tujuan<i className="req">*</i></h2>
              <div className="kx-bidang" role="radiogroup" aria-label="Bidang tujuan">
                {bidang.map((b) => (
                  <button key={b.id} type="button" role="radio" aria-checked={String(b.id) === String(bidangId)}
                    className={String(b.id) === String(bidangId) ? 'on' : ''}
                    onClick={() => { setBidangId(String(b.id)); setPegawaiNama('') }}>
                    {b.nama}
                  </button>
                ))}
                {bidang.length === 0 && <p className="kx-ket">Daftar bidang belum tersedia.</p>}
              </div>
            </section>
            <section className="kx-panel">
              <h2>Detail Kunjungan</h2>
              <div className="kx-tumpuk">
                <label className="kx-f"><span className="kx-lbl">Pegawai yang dituju <small>(opsional)</small></span>
                  <IsianCari value={pegawaiNama} onChange={setPegawaiNama} maxLength={100}
                    opsi={pegawai.map((p) => ({ nilai: p.nama, ket: p.jabatan }))}
                    placeholder={bidangId ? 'Ketik nama pegawai' : 'Pilih bidang terlebih dahulu'} />
                </label>
                <label className="kx-f"><span className="kx-lbl">Instansi/Asal <small>(opsional)</small></span>
                  <input value={instansi} onChange={(e) => setInstansi(e.target.value)} placeholder="Contoh: PT Maju Jaya, Kecamatan Coblong, atau pribadi" />
                </label>
                <label className="kx-f"><span className="kx-lbl">Keperluan<i className="req">*</i></span>
                  <textarea value={keperluan} onChange={(e) => setKeperluan(e.target.value)} rows={4} placeholder="Jelaskan keperluan kunjungan secara singkat" />
                </label>
              </div>
            </section>
          </div>
        )}

        {langkah === 3 && (
          <div className="kx-dua kx-dua-foto">
            <section className="kx-panel kx-panel-foto">
              <h2>Foto Anda</h2>
              <p className="kx-ket">Lihat ke kamera dan pastikan wajah berada di dalam bingkai.</p>
              {foto ? (
                <div className="kamera">
                  <div className="kam-frame done"><img src={fotoURL} alt="Foto Anda" /><span className="kam-ok">✓ Foto tersimpan</span></div>
                  <button type="button" className="secondary kam-btn" onClick={() => setFoto(null)}><Ico size={26} d={I.ulang} /> Ambil Ulang</button>
                </div>
              ) : <Kamera onCapture={setFoto} />}
            </section>
            <section className="kx-panel">
              <h2>Periksa Data Anda</h2>
              <dl className="kx-ringkas">
                <div><dt>Nama</dt><dd>{tamu.nama || '—'}</dd></div>
                <div><dt>NIK</dt><dd className="mono">{samarkanNIK(tamu.nik) || '—'}</dd></div>
                <div><dt>Bidang tujuan</dt><dd>{bidangTerpilih?.nama || '—'}</dd></div>
                {pegawaiNama.trim() && <div><dt>Pegawai</dt><dd>{pegawaiNama}</dd></div>}
                {instansi.trim() && <div><dt>Instansi/Asal</dt><dd>{instansi}</dd></div>}
                <div><dt>Keperluan</dt><dd>{keperluan || '—'}</dd></div>
              </dl>
              <p className="kx-ket">Data akan diterima resepsionis. Anda tidak perlu menunggu di depan layar ini.</p>
            </section>
          </div>
        )}
      </main>

      <footer className="kx-bawah">
        <button type="button" className="secondary kx-nav" onClick={mundur}><Ico size={32} d={I.kiri} />Kembali</button>
        <span className="kx-hal">Langkah {langkah + 1} dari {LANGKAH.length}</span>
        {terakhir ? (
          <button type="button" className="kx-nav kx-utama" onClick={kirim} disabled={menyimpan}>
            {menyimpan ? 'Mengirim…' : 'Kirim Data Kunjungan'}<Ico size={32} d={I.kirim} />
          </button>
        ) : (
          <button type="button" className="kx-nav kx-utama" onClick={lanjut}>Lanjut<Ico size={32} d={I.kanan} /></button>
        )}
      </footer>

      {peringatanDiam}
      {scan && <ScanKTP dukcapil={false} onHasil={pakaiKTP} onTutup={() => setScan(false)} />}
    </div>
  )
}
