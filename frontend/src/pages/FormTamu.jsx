import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api } from '@shared/api'
import Kamera from '@shared/components/Kamera'
import ScanKTP from '@shared/components/ScanKTP'
import IsianCari from '@shared/components/IsianCari'
import LayarSiaga from '@shared/components/LayarSiaga'
import { agenKTP } from '@shared/ktp'
import { useIdentitas } from '@shared/identitas'
import { useWilayah, cari } from '@shared/wilayah'
import { kosong, identitasFields, alamatKTPFields } from '@shared/formTamuData'

const I = {
  search: 'M10 2a8 8 0 0 1 6.3 12.9l5.4 5.4-1.4 1.4-5.4-5.4A8 8 0 1 1 10 2Zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z',
  id: 'M3 4h18a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm5 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Zm-4 9h8c0-2-1.8-3-4-3s-4 1-4 3Zm10-8v2h6V9h-6Zm0 4v2h4v-2h-4Z',
  pin: 'M12 2a7 7 0 0 1 7 7c0 5.2-7 13-7 13S5 14.2 5 9a7 7 0 0 1 7-7Zm0 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  cam: 'M9 3h6l1.8 2H20a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3.2L9 3Zm3 5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z',
  check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2Z',
  save: 'M17 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7l-4-4Zm-5 16a3 3 0 1 1 0-6 3 3 0 0 1 0 6Zm3-10H5V5h10v4Z',
  reset: 'M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8Z',
  tap: 'M2 7a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm3 2v2h4V9H5Zm14.5-1.5 1.4-1.4a9 9 0 0 1 0 11.8l-1.4-1.4a7 7 0 0 0 0-9Zm-2.1 2.1 1.4-1.4a5 5 0 0 1 0 7.6l-1.4-1.4a3 3 0 0 0 0-4.8Z',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 15h-2v-6h2v6Zm0-8h-2V7h2v2Z',
}
// Form dibiarkan tanpa sentuhan selama batas diam (pengaturan), lalu hitung mundur PERINGATAN_DTK
// sebelum kembali ke layar siaga.
const PERINGATAN_DTK = 10

const Ico = ({ d, size = 20 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>

export default function FormTamu() {
  const idt = useIdentitas()
  const dc = idt.dukcapil_aktif
  const [tamu, setTamu] = useState(kosong)
  const [status, setStatus] = useState(null) // {tipe, pesan}
  const [terverifikasi, setTerverifikasi] = useState(false)
  const [mengecek, setMengecek] = useState(false)
  const [bidang, setBidang] = useState([])
  const [pegawai, setPegawai] = useState([])
  const [bidangId, setBidangId] = useState('')
  const [pegawaiNama, setPegawaiNama] = useState('')
  const [keperluan, setKeperluan] = useState('')
  const [instansi, setInstansi] = useState('')
  const [foto, setFoto] = useState(null)
  const [setuju, setSetuju] = useState(false)
  const [menyimpan, setMenyimpan] = useState(false)
  const [kameraKey, setKameraKey] = useState(0)
  const [scan, setScan] = useState(false)
  const [tapping, setTapping] = useState(false)
  const [agen, setAgen] = useState(null)
  const [nomorKartu, setNomorKartu] = useState('')
  const [uid, setUid] = useState('')
  const [batasDiam, setBatasDiam] = useState(120)
  // Layar siaga = Beranda (/), form = Tamu Baru (/tamu); menu di header mengikuti alamat ini.
  const lokasi = useLocation(), pindah = useNavigate()
  const siaga = lokasi.pathname !== '/tamu'
  const [pesanSiaga, setPesanSiaga] = useState(null)
  const [hitung, setHitung] = useState(null) // detik tersisa sebelum kembali ke layar siaga
  const diamRef = useRef(null)
  const wil = useWilayah(tamu.provinsi, tamu.kabupaten_kota, tamu.kecamatan)
  // Saran per kolom; kolom lain tanpa daftar.
  const saran = {
    tempat_lahir: wil.lahir, provinsi: wil.prov.map((w) => w.nama), kabupaten_kota: wil.kab.map((w) => w.nama),
    kecamatan: wil.kec.map((w) => w.nama), kelurahan: wil.kel.map((w) => w.nama),
  }
  // Nama yang cocok dengan daftar (mis. "Bandung", "PROV. JAWA BARAT") dirapikan ke nama baku saat kolom ditinggalkan.
  const rapikan = (k) => () => {
    const daftar = { provinsi: wil.prov, kabupaten_kota: wil.kab, kecamatan: wil.kec, kelurahan: wil.kel }[k]
    const w = daftar && cari(daftar, tamu[k])
    if (w && w.nama !== tamu[k]) setTamu((t) => ({ ...t, [k]: w.nama }))
  }

  useEffect(() => { agenKTP.status().then(setAgen) }, [])
  useEffect(() => {
    api.pengaturanUmum()
      .then((p) => { if (p.batas_diam_form_dtk >= 15) setBatasDiam(p.batas_diam_form_dtk) })
      .catch(() => {})
  }, [])

  useEffect(() => { api.bidang().then(setBidang).catch((e) => setStatus({ tipe: 'error', pesan: e.message })) }, [])
  useEffect(() => {
    if (!bidangId) { setPegawai([]); return }
    api.pegawai(bidangId).then(setPegawai).catch(() => setPegawai([]))
  }, [bidangId])

  const set = (k) => (e) => setTamu({ ...tamu, [k]: e.target.value })

  // nikArg dan cadangan dipakai saat NIK berasal dari tap/foto KTP: cadangan mengisi form
  // bila NIK tidak ditemukan di Dukcapil, agar petugas tidak mengetik ulang.
  async function cekNIK(nikArg, cadangan) {
    const nik = typeof nikArg === 'string' ? nikArg : tamu.nik
    if (!/^\d{16}$/.test(nik)) {
      setStatus({ tipe: 'error', pesan: 'NIK harus 16 digit angka' })
      return
    }
    setMengecek(true); setStatus(null)
    try {
      const r = await api.cekNIK(nik)
      if (r.ok) {
        const d = r.body.data
        setTamu({ ...kosong, ...Object.fromEntries(Object.entries(d).filter(([k]) => k in kosong)), nik, no_hp: r.body.no_hp || '' })
        setTerverifikasi(r.body.terverifikasi)
        setStatus(r.body.peringatan
          ? { tipe: 'warn', pesan: r.body.peringatan }
          : { tipe: 'ok', pesan: 'NIK terverifikasi Dukcapil. Data KTP terisi otomatis.' })
      } else {
        setTerverifikasi(false)
        if (cadangan) setTamu({ ...kosong, ...Object.fromEntries(Object.entries(cadangan).filter(([k]) => k in kosong)), nik })
        setStatus({ tipe: 'warn', pesan: cadangan
          ? `${r.body.error || 'NIK tidak ditemukan'}. Data diisi dari pembacaan KTP; periksa dan lengkapi sesuai KTP asli.`
          : `${r.body.error || 'NIK tidak ditemukan'}. Silakan isi data sesuai KTP secara manual.` })
        if (!dc && r.status === 404 && !cadangan) setTamu({ ...kosong, nik })
      }
    } catch (e) {
      setStatus({ tipe: 'error', pesan: e.message })
    } finally {
      setMengecek(false)
    }
  }

  function pakaiKTP(d) {
    setScan(false)
    setTamu({ ...tamu, nik: d.nik }); setTerverifikasi(false)
    cekNIK(d.nik, d)
  }

  async function tapKTP() {
    setTapping(true); setStatus({ tipe: 'info', pesan: 'Tempelkan KTP elektronik ke card reader…' })
    try {
      pakaiKTP(await agenKTP.baca())
    } catch (e) {
      setStatus({ tipe: 'error', pesan: e.message })
    } finally {
      setTapping(false)
      agenKTP.status().then(setAgen)
    }
  }

  // tapUID mencatat UID kartu untuk check-in; data KTP tidak perlu dibaca ulang.
  async function tapUID() {
    setTapping(true); setStatus({ tipe: 'info', pesan: 'Tempelkan KTP elektronik untuk mencatat kartu check-in…' })
    try {
      setUid(await agenKTP.uid())
      setStatus({ tipe: 'ok', pesan: 'UID KTP terbaca. Check-in akan dicatat sebagai tap.' })
    } catch (e) {
      setStatus({ tipe: 'error', pesan: e.message })
    } finally {
      setTapping(false)
      agenKTP.status().then(setAgen)
    }
  }

  function reset() {
    setTamu(kosong); setTerverifikasi(false); setBidangId(''); setPegawaiNama(''); setKeperluan(''); setInstansi('')
    setFoto(null); setSetuju(false); setNomorKartu(''); setUid(''); setKameraKey((k) => k + 1)
  }

  // keSiaga mengosongkan form dan menutupnya; kamera ikut mati karena komponennya dilepas.
  function keSiaga(pesan = null) {
    reset(); setScan(false); setStatus(null); setHitung(null)
    setPesanSiaga(pesan); pindah('/')
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    if (siaga) { reset(); setScan(false); setStatus(null); setHitung(null) }
  }, [siaga])

  // Penghitung waktu diam: setiap sentuhan/ketikan memulai ulang hitungan.
  useEffect(() => {
    if (siaga) return
    const mulaiUlang = () => {
      setHitung(null)
      clearTimeout(diamRef.current)
      diamRef.current = setTimeout(() => setHitung(PERINGATAN_DTK), Math.max(1000, (batasDiam - PERINGATAN_DTK) * 1000))
    }
    const ev = ['pointerdown', 'keydown', 'input', 'wheel']
    ev.forEach((e) => window.addEventListener(e, mulaiUlang, true))
    mulaiUlang()
    return () => { ev.forEach((e) => window.removeEventListener(e, mulaiUlang, true)); clearTimeout(diamRef.current) }
  }, [siaga, batasDiam])
  useEffect(() => {
    if (hitung === null) return
    if (hitung <= 0) { keSiaga(); return }
    const t = setTimeout(() => setHitung((h) => (h === null ? null : h - 1)), 1000)
    return () => clearTimeout(t)
  }, [hitung])

  async function simpan(e) {
    e.preventDefault()
    if (!foto) { setStatus({ tipe: 'error', pesan: 'Foto tamu wajib diambil' }); return }
    setMenyimpan(true); setStatus(null)
    try {
      const r = await api.catatKunjungan({
        tamu,
        bidang_id: Number(bidangId),
        // Nama yang cocok persis dengan data master disimpan sebagai pegawai_id; selain itu teks bebas.
        pegawai_id: pegawai.find((p) => p.nama.toLowerCase() === pegawaiNama.trim().toLowerCase())?.id ?? null,
        pegawai_tujuan: pegawaiNama.trim(),
        keperluan,
        instansi_asal: instansi || null,
        persetujuan_pdp: setuju,
        nomor_kartu: nomorKartu.trim(),
        kartu_uid: uid,
      }, foto)
      keSiaga(`Kunjungan ${tamu.nama} tercatat dan langsung check-in (No. ${r.id})${r.terverifikasi || !dc ? '' : ' — data belum terverifikasi Dukcapil'}.`)
    } catch (e) {
      setStatus({ tipe: 'error', pesan: e.message })
    } finally {
      setMenyimpan(false)
    }
  }

  const field = ([k, label, tipe, span]) => (
    <label key={k} className={`f s${span}`}>
      <span className="f-lbl">{label}{k === 'nama' && <i className="req">*</i>}</span>
      {Array.isArray(tipe) ? (
        <select value={tamu[k]} onChange={set(k)} disabled={terverifikasi}>
          <option value="">Pilih…</option>
          {tipe.map((o) => <option key={o}>{o}</option>)}
        </select>
      ) : saran[k] ? (
        <IsianCari value={tamu[k]} opsi={saran[k]} readOnly={terverifikasi} onBlur={rapikan(k)}
          onChange={(v) => setTamu((t) => ({ ...t, [k]: v }))} placeholder="Ketik untuk mencari…" />
      ) : (
        <input type={tipe === 'date' ? 'date' : 'text'} value={tamu[k]} onChange={set(k)}
          readOnly={terverifikasi} required={k === 'nama'} />
      )}
    </label>
  )

  if (siaga) return <LayarSiaga idt={idt} pesan={pesanSiaga} onMulai={() => { setPesanSiaga(null); pindah('/tamu') }} />

  return (
    <form className="ft" onSubmit={simpan}>
      <header className="ft-head">
        <div>
          <h1>Daftar Langsung Tamu</h1>
          <p>{dc ? 'Cek NIK tamu ke Dukcapil, lengkapi tujuan kunjungan, verifikasi KTP asli, lalu simpan. Tamu langsung check-in.' : 'Isi data tamu sesuai KTP asli, lengkapi tujuan kunjungan, lalu simpan. Tamu langsung check-in tanpa antrian.'}</p>
        </div>
        {dc && <span className={`ft-chip ${terverifikasi ? 'ok' : ''}`}>
          <Ico size={16} d={terverifikasi ? I.check : I.info} />
          {terverifikasi ? 'Data terverifikasi Dukcapil' : 'Belum diverifikasi'}
        </span>}
      </header>

      {status && <div className={`alert ${status.tipe}`}>{status.pesan}</div>}

      <div className="ft-layout">
        <div className="ft-main">
          <section className="card ft-card">
            <div className="ft-card-head"><span className="num">1</span><div><h3>Nomor Induk Kependudukan</h3><p>{dc ? 'Masukkan 16 digit NIK sesuai KTP, lalu tekan Cek Dukcapil.' : 'Masukkan 16 digit NIK sesuai KTP, lalu tekan Cari. Data tamu yang pernah datang terisi otomatis.'}</p></div></div>
            <div className="nik-bar">
              <div className="nik-inp">
                <Ico d={I.search} />
                <input className="nik" inputMode="numeric" maxLength={16} placeholder="Masukkan 16 digit NIK"
                  value={tamu.nik} onChange={(e) => { setTamu({ ...tamu, nik: e.target.value.replace(/\D/g, '') }); setTerverifikasi(false) }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); cekNIK() } }} required />
                <span className="nik-count">{tamu.nik.length}/16</span>
              </div>
              <button type="button" className="btn-ic" onClick={cekNIK} disabled={mengecek}><Ico d={I.id} />{mengecek ? 'Mengecek…' : dc ? 'Cek Dukcapil' : 'Cari'}</button>
            </div>
            <div className="ktp-alt">
              <span>Atau baca langsung dari KTP:</span>
              <button type="button" className="secondary btn-ic" onClick={tapKTP} disabled={tapping || mengecek || !agen?.siap}
                title={agen?.siap ? 'Baca chip e-KTP dengan card reader' : agen?.pesan}><Ico size={18} d={I.tap} />{tapping ? 'Menunggu KTP…' : 'Tap KTP'}</button>
              <button type="button" className="secondary btn-ic" onClick={() => setScan(true)} disabled={mengecek}><Ico size={18} d={I.cam} />Foto KTP</button>
              {agen && <small className={`agen ${agen.siap ? 'on' : ''}`}>{agen.siap ? `Card reader siap${agen.mode === 'mock' ? ' (mode uji)' : ''}`
                : agen.terhubung ? `Card reader terhubung; ${agen.pesan || 'data chip belum bisa dibaca'}` : agen.pesan}</small>}
            </div>
          </section>

          <section className="card ft-card">
            <div className="ft-card-head"><span className="num">2</span><div><h3>Data KTP</h3><p>{terverifikasi ? 'Terisi otomatis dari Dukcapil dan dikunci.' : 'Isi sesuai KTP bila NIK tidak ditemukan.'}</p></div></div>
            <div className="ft-sub"><Ico size={16} d={I.id} />Identitas</div>
            <div className="g12">
              {identitasFields.map(field)}
              <label className="f s3"><span className="f-lbl">No. HP</span><input type="tel" value={tamu.no_hp} onChange={set('no_hp')} placeholder="08xx" /></label>
            </div>
            <div className="ft-sub"><Ico size={16} d={I.pin} />Alamat sesuai KTP</div>
            <div className="g12">{alamatKTPFields.map(field)}</div>
          </section>

          <section className="card ft-card">
            <div className="ft-card-head"><span className="num">3</span><div><h3>Tujuan Kunjungan</h3><p>Bidang dan pegawai yang akan ditemui.</p></div></div>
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
            <div className="ft-card-head"><span className="num">4</span><div><h3>Foto Tamu</h3><p>Pastikan wajah terlihat jelas.</p></div></div>
            <Kamera key={kameraKey} onCapture={setFoto} />
          </section>

          <section className="card ft-card">
            <div className="ft-card-head"><span className="num">5</span><div><h3>Kartu Visitor &amp; Check-in</h3><p>Tukar KTP asli dengan kartu visitor. Boleh tap KTP atau ketik nomor kartu.</p></div></div>
            <div className="g12">
              <label className="f s6"><span className="f-lbl">Nomor Kartu Visitor</span>
                <input value={nomorKartu} onChange={(e) => setNomorKartu(e.target.value)} maxLength={40} placeholder="Contoh: VISITOR 07" />
              </label>
              <div className="f s6">
                <span className="f-lbl">Check-in dengan Tap KTP</span>
                <div className="row">
                  <button type="button" className="secondary btn-ic" onClick={tapUID} disabled={tapping}>
                    <Ico size={18} d={I.tap} />{tapping ? 'Menunggu KTP…' : 'Tap KTP'}
                  </button>
                  {uid ? <span className="pill ok">UID terbaca</span> : <span className="muted">Opsional</span>}
                </div>
              </div>
            </div>
            <p className="muted">Tanpa tap, check-in dicatat manual. Nomor kartu yang masih dipakai tamu lain akan ditolak.</p>
          </section>

          <section className="card ft-card">
            <div className="ft-card-head"><span className="num">6</span><div><h3>Persetujuan &amp; Simpan</h3></div></div>
            <label className="consent">
              <input type="checkbox" checked={setuju} onChange={(e) => setSetuju(e.target.checked)} required />
              <span>
                Saya menyetujui pengumpulan dan pemrosesan data pribadi saya (NIK, data KTP, dan foto) oleh
                {idt.lengkap} untuk keperluan pencatatan dan keamanan kunjungan,
                sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi.
              </span>
            </label>
            <div className="ft-actions">
              <button className="btn-ic primary-lg" disabled={menyimpan}><Ico d={I.save} />{menyimpan ? 'Menyimpan…' : 'Simpan Kunjungan'}</button>
              <button type="button" className="secondary btn-ic" onClick={reset}><Ico d={I.reset} />Bersihkan Form</button>
            </div>
          </section>
        </aside>
      </div>
      {hitung !== null && (
        <div className="modal" role="alertdialog" aria-live="assertive">
          <div className="modal-box siaga-peringatan">
            <h3>Masih melayani tamu?</h3>
            <p>Form tidak disentuh selama {Math.round(batasDiam / 60)} menit. Data akan dikosongkan dan layar kembali ke awal dalam <b>{hitung}</b> detik.</p>
            <div className="ft-actions">
              <button type="button" className="primary-lg" onClick={() => setHitung(null)}>Lanjutkan</button>
              <button type="button" className="secondary" onClick={() => keSiaga()}>Kembali ke layar awal</button>
            </div>
          </div>
        </div>
      )}
      {scan && <ScanKTP dukcapil={dc} onHasil={pakaiKTP} onTutup={() => setScan(false)} />}
    </form>
  )
}
