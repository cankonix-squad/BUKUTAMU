import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, session } from '@shared/api'
import Kamera from '@shared/components/Kamera'
import ScanKTP from '@shared/components/ScanKTP'
import IsianCari from '@shared/components/IsianCari'
import { agenKTP } from '@shared/ktp'
import { logoGagal, useIdentitas } from '@shared/identitas'
import { useWilayah, cari } from '@shared/wilayah'
import { kosong, identitasFields, alamatKTPFields } from '@shared/formTamuData'

const PERINGATAN_DTK = 10

const Ico = ({ d, size = 20 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>
const I = {
  cam: 'M9 3h6l1.8 2H20a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3.2L9 3Zm3 5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z',
  tap: 'M2 7a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm3 2v2h4V9H5Zm14.5-1.5 1.4-1.4a9 9 0 0 1 0 11.8l-1.4-1.4a7 7 0 0 0 0-9Zm-2.1 2.1 1.4-1.4a5 5 0 0 1 0 7.6l-1.4-1.4a3 3 0 0 0 0-4.8Z',
  check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2Z',
  save: 'M17 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7l-4-4Zm-5 16a3 3 0 1 1 0-6 3 3 0 0 1 0 6Zm3-10H5V5h10v4Z',
  pin: 'M12 2a7 7 0 0 1 7 7c0 5.2-7 13-7 13S5 14.2 5 9a7 7 0 0 1 7-7Zm0 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  id: 'M3 4h18a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm5 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Zm-4 9h8c0-2-1.8-3-4-3s-4 1-4 3Zm10-8v2h6V9h-6Zm0 4v2h4v-2h-4Z',
}

export default function Kiosk() {
  const idt = useIdentitas()
  const nav = useNavigate()
  const [layar, setLayar] = useState('siaga')
  const [setuju, setSetuju] = useState(false)
  const [tamu, setTamu] = useState(kosong)
  const [bidang, setBidang] = useState([])
  const [pegawai, setPegawai] = useState([])
  const [bidangId, setBidangId] = useState('')
  const [pegawaiNama, setPegawaiNama] = useState('')
  const [keperluan, setKeperluan] = useState('')
  const [instansi, setInstansi] = useState('')
  const [foto, setFoto] = useState(null)
  const [kameraKey, setKameraKey] = useState(0)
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
    setLayar('siaga'); setSetuju(false); setTamu(kosong); setBidangId(''); setPegawaiNama('')
    setKeperluan(''); setInstansi(''); setFoto(null); setUid(''); setScan(false); setPesan(null)
    setHasil(null); setHitung(null); setKameraKey((k) => k + 1)
    clearTimeout(diamRef.current)
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    if (tutup && layar !== 'siaga' && layar !== 'selesai') keAwal()
  }, [tutup, layar, keAwal])

  // Hitung waktu diam kiosk: peringatan muncul PERINGATAN_DTK detik sebelum kembali ke layar persetujuan.
  useEffect(() => {
    if (layar !== 'form') return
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

  useEffect(() => {
    if (layar !== 'selesai') return
    const t = setTimeout(keAwal, 20000)
    return () => clearTimeout(t)
  }, [layar, keAwal])

  const set = (k) => (e) => setTamu({ ...tamu, [k]: e.target.value })

  function pakaiKTP(d) {
    setScan(false)
    setTamu((t) => ({ ...t, ...Object.fromEntries(Object.entries(d).filter(([k]) => k in kosong)) }))
    setPesan({ tipe: 'ok', teks: 'Data terbaca dari foto KTP. Periksa dan lengkapi sesuai KTP asli.' })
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
        setPesan({ tipe: 'warn', teks: 'Kartu terbaca, tetapi data chip belum bisa dibaca (menunggu SAM Dukcapil). Silakan gunakan Foto KTP atau isi data manual.' })
      }
    } catch (e) {
      setPesan({ tipe: 'error', teks: e.message })
    } finally {
      setTapping(false)
      agenKTP.status().then(setAgen)
    }
  }

  async function simpan(e) {
    e.preventDefault()
    if (tutup) { setPesan({ tipe: 'error', teks: 'Layanan buku tamu sudah tutup. Silakan datang kembali pada jam layanan.' }); return }
    if (!foto) { setPesan({ tipe: 'error', teks: 'Foto tamu wajib diambil' }); return }
    if (!/^\d{16}$/.test(tamu.nik)) { setPesan({ tipe: 'error', teks: 'NIK harus 16 digit angka' }); return }
    if (!tamu.nama.trim()) { setPesan({ tipe: 'error', teks: 'Nama wajib diisi' }); return }
    if (!bidangId) { setPesan({ tipe: 'error', teks: 'Bidang tujuan wajib dipilih' }); return }
    if (!keperluan.trim()) { setPesan({ tipe: 'error', teks: 'Keperluan wajib diisi' }); return }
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
    <label key={k} className={`f s${span}`}>
      <span className="f-lbl">{label}{k === 'nama' && <i className="req">*</i>}</span>
      {Array.isArray(tipe) ? (
        <select value={tamu[k]} onChange={set(k)}>
          <option value="">Pilih…</option>
          {tipe.map((o) => <option key={o}>{o}</option>)}
        </select>
      ) : saran[k] ? (
        <IsianCari value={tamu[k]} opsi={saran[k]} onBlur={rapikan(k)}
          onChange={(v) => setTamu((t) => ({ ...t, [k]: v }))} placeholder="Ketik untuk mencari…" />
      ) : (
        <input type={tipe === 'date' ? 'date' : 'text'} value={tamu[k]} onChange={set(k)} required={k === 'nama'} />
      )}
    </label>
  )

  if (layar === 'siaga') {
    return (
      <div className="kiosk kiosk-pusat">
        <img className="kiosk-logo" src={idt.logo} onError={logoGagal} alt="" />
        <p className="kiosk-instansi">{idt.lengkap}</p>
        {tutup ? (
          <>
            <h1>Layanan Buku Tamu Sudah Tutup</h1>
            <p className="kiosk-sub">Jam layanan berakhir pukul {jamTutup} WIB. Silakan datang kembali pada jam layanan berikutnya.</p>
          </>
        ) : (
          <>
            <h1>Selamat Datang</h1>
            <p className="kiosk-sub">Sentuh tombol di bawah untuk mencatat kunjungan Anda. Petugas akan memanggil setelah data terkirim.</p>
            <button type="button" className="kiosk-mulai" onClick={() => setLayar('persetujuan')}>Mulai</button>
          </>
        )}
        <button type="button" className="kiosk-keluar" onClick={async () => { await api.logout(); session.clear(); nav('/login') }}>
          Keluar
        </button>
      </div>
    )
  }

  if (layar === 'persetujuan') {
    return (
      <div className="kiosk kiosk-pusat">
        <img className="kiosk-logo" src={idt.logo} onError={logoGagal} alt="" />
        <p className="kiosk-instansi">{idt.lengkap}</p>
        <h1>Buku Tamu Digital</h1>
        <p className="kiosk-sub">Silakan isi data kunjungan Anda pada layar ini. Petugas akan memanggil Anda setelah data terkirim.</p>
        <section className="card kiosk-persetujuan">
          <h2>Persetujuan Pemrosesan Data Pribadi</h2>
          <p>
            Saya menyetujui pengumpulan dan pemrosesan data pribadi saya (NIK, data KTP, nomor HP, dan foto)
            oleh {idt.lengkap} untuk keperluan pencatatan dan keamanan kunjungan, sesuai
            UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi.
          </p>
          <label className="consent">
            <input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} />
            <span>Saya telah membaca dan menyetujui pernyataan di atas.</span>
          </label>
          <div className="row" style={{ marginTop: 16 }}>
            <button type="button" className="secondary kiosk-mulai" onClick={() => setLayar('siaga')}>Kembali</button>
            <button type="button" className="kiosk-mulai" disabled={!setuju} onClick={() => setLayar('form')}>
              Setuju dan Mulai
            </button>
          </div>
        </section>
        <button type="button" className="kiosk-keluar" onClick={async () => { await api.logout(); session.clear(); nav('/login') }}>
          Keluar
        </button>
      </div>
    )
  }

  if (layar === 'selesai') {
    return (
      <div className="kiosk kiosk-pusat">
        <span className="kiosk-sukses"><Ico size={72} d={I.check} /></span>
        <h1>Terima kasih, {hasil?.nama || 'Tamu'}</h1>
        <p className="kiosk-sub">Kunjungan Anda sudah tercatat. Silakan menunggu panggilan resepsionis.</p>
        <p className="muted">Nomor kunjungan {hasil?.id}. Layar akan kembali ke awal otomatis.</p>
        <button type="button" className="kiosk-mulai" onClick={keAwal}>Selesai</button>
      </div>
    )
  }

  return (
    <form className="kiosk kiosk-form" onSubmit={simpan}>
      <header className="kiosk-head">
        <div className="brand-wrap">
          <img className="logo-mark" src={idt.logo} onError={logoGagal} alt={`Logo ${idt.lengkap}`} />
          <div className="brand"><strong>Buku Tamu Digital</strong><span>{idt.lengkap}</span></div>
        </div>
        <button type="button" className="secondary small" onClick={keAwal}>Batal</button>
      </header>

      {pesan && <div className={`alert ${pesan.tipe}`}>{pesan.teks}</div>}

      <div className="ft-layout">
        <div className="ft-main">
          <section className="card ft-card">
            <div className="ft-card-head"><span className="num">1</span><div><h3>Identitas Anda</h3><p>Cara termudah: foto KTP. Data yang terbaca bisa Anda periksa dan perbaiki.</p></div></div>
            <div className="kiosk-identitas">
              <button type="button" className="kiosk-besar" onClick={() => setScan(true)}>
                <Ico size={34} d={I.cam} />
                <b>Foto KTP</b>
                <span>Tempelkan KTP di depan kamera</span>
              </button>
              <button type="button" className="kiosk-besar secondary" onClick={tapKTP} disabled={tapping}>
                <Ico size={34} d={I.tap} />
                <b>{tapping ? 'Menunggu KTP…' : 'Tap KTP'}</b>
                <span>{agen?.siap ? 'Tempelkan KTP ke card reader' : 'Card reader belum siap'}</span>
              </button>
            </div>
            <label className="f">
              <span className="f-lbl">NIK (isi manual bila tidak terbaca)<i className="req">*</i></span>
              <input className="nik" inputMode="numeric" maxLength={16} placeholder="16 digit NIK"
                value={tamu.nik} onChange={(e) => setTamu({ ...tamu, nik: e.target.value.replace(/\D/g, '') })} required />
            </label>
            <div className="ft-sub"><Ico size={16} d={I.id} />Data sesuai KTP</div>
            <div className="g12">
              {identitasFields.map(field)}
              <label className="f s3"><span className="f-lbl">No. HP</span><input type="tel" value={tamu.no_hp} onChange={set('no_hp')} placeholder="08xx" /></label>
            </div>
            <div className="ft-sub"><Ico size={16} d={I.pin} />Alamat sesuai KTP</div>
            <div className="g12">{alamatKTPFields.map(field)}</div>
          </section>

          <section className="card ft-card">
            <div className="ft-card-head"><span className="num">2</span><div><h3>Tujuan Kunjungan</h3><p>Bidang dan pegawai yang akan ditemui.</p></div></div>
            <div className="g12">
              <label className="f s6"><span className="f-lbl">Bidang Tujuan<i className="req">*</i></span>
                <select value={bidangId} onChange={(e) => setBidangId(e.target.value)} required>
                  <option value="">Pilih bidang…</option>
                  {bidang.map((b) => <option key={b.id} value={b.id}>{b.nama}</option>)}
                </select>
              </label>
              <label className="f s6"><span className="f-lbl">Pegawai yang Dituju</span>
                <IsianCari value={pegawaiNama} onChange={setPegawaiNama} maxLength={100}
                  opsi={pegawai.map((p) => ({ nilai: p.nama, ket: p.jabatan }))} placeholder="Ketik nama pegawai (opsional)" />
              </label>
              <label className="f s12"><span className="f-lbl">Instansi/Asal <small>(opsional)</small></span><input value={instansi} onChange={(e) => setInstansi(e.target.value)} placeholder="Contoh: PT Maju Jaya, Kecamatan Coblong, atau pribadi" /></label>
              <label className="f s12"><span className="f-lbl">Keperluan<i className="req">*</i></span><textarea value={keperluan} onChange={(e) => setKeperluan(e.target.value)} rows={3} placeholder="Jelaskan keperluan kunjungan secara singkat" required /></label>
            </div>
          </section>
        </div>

        <aside className="ft-side">
          <section className="card ft-card">
            <div className="ft-card-head"><span className="num">3</span><div><h3>Foto Anda</h3><p>Pastikan wajah terlihat jelas.</p></div></div>
            <Kamera key={kameraKey} onCapture={setFoto} />
          </section>

          <section className="card ft-card">
            <div className="ft-card-head"><span className="num">4</span><div><h3>Kirim Data</h3></div></div>
            <p className="muted">Data akan diterima resepsionis. Anda tidak perlu menunggu di depan layar ini.</p>
            <div className="ft-actions">
              <button className="btn-ic primary-lg" disabled={menyimpan}><Ico d={I.save} />{menyimpan ? 'Mengirim…' : 'Kirim Data Kunjungan'}</button>
            </div>
          </section>
        </aside>
      </div>

      {hitung !== null && (
        <div className="modal" role="alertdialog" aria-live="assertive">
          <div className="modal-box siaga-peringatan">
            <h3>Masih di sini?</h3>
            <p>Layar akan dikosongkan dan kembali ke awal dalam <b>{hitung}</b> detik.</p>
            <div className="ft-actions">
              <button type="button" className="primary-lg" onClick={() => setHitung(null)}>Lanjutkan</button>
              <button type="button" className="secondary" onClick={keAwal}>Mulai ulang</button>
            </div>
          </div>
        </div>
      )}
      {scan && <ScanKTP dukcapil={false} onHasil={pakaiKTP} onTutup={() => setScan(false)} />}
    </form>
  )
}
