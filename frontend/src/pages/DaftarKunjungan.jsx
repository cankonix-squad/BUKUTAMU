import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '@shared/api'
import { agenKTP } from '@shared/ktp'
import { useIdentitas } from '@shared/identitas'

const hariIni = () => new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD waktu lokal
const jam = (t) => (t ? new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '–')
const waktu = (t) => (t ? new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '–')

const STATUS = {
  menunggu: 'Menunggu', checkin: 'Check-in', checkout: 'Check-out',
  ditolak: 'Ditolak', batal: 'Batal', kedaluwarsa: 'Kedaluwarsa',
}
const PILL = {
  menunggu: 'warn', checkin: 'blue', checkout: 'gray',
  ditolak: 'warn', batal: 'gray', kedaluwarsa: 'gray',
}

export default function DaftarKunjungan() {
  const idt = useIdentitas()
  const [dari, setDari] = useState(hariIni())
  const [sampai, setSampai] = useState(hariIni())
  const [bidangId, setBidangId] = useState('')
  const [status, setStatus] = useState('')
  const [bidang, setBidang] = useState([])
  const [data, setData] = useState([])
  const [err, setErr] = useState('')
  const [pesan, setPesan] = useState(null)
  const [foto, setFoto] = useState(null)
  const [detail, setDetail] = useState(null)
  const [cari, setCari] = useState('')
  const [tapBusy, setTapBusy] = useState(false)

  useEffect(() => { api.bidang().then(setBidang).catch(() => {}) }, [])

  const muat = useCallback(() => {
    setErr('')
    api.kunjungan({ dari, sampai, bidang_id: bidangId || 0, status })
      .then(setData).catch((e) => setErr(e.message))
  }, [dari, sampai, bidangId, status])
  useEffect(() => { muat() }, [muat])

  async function checkout(id) {
    try { await api.checkout(id); muat() } catch (e) { setErr(e.message) }
  }

  async function tapCheckout() {
    setTapBusy(true); setPesan(null)
    try {
      const uid = await agenKTP.uid()
      const r = await api.tapCheckout(uid)
      setPesan({ tipe: 'ok', teks: `Check-out tap berhasil (kunjungan No. ${r.id}).` })
      muat()
    } catch (e) { setPesan({ tipe: 'error', teks: e.message }) }
    finally { setTapBusy(false) }
  }

  async function lihatFoto(id) {
    try { setFoto(URL.createObjectURL(await api.foto(id))) } catch (e) { setErr(e.message) }
  }

  async function bukaDetail(id) {
    try { setDetail(await api.detailKunjungan(id)) } catch (e) { setErr(e.message) }
  }

  function tutupFoto() { URL.revokeObjectURL(foto); setFoto(null) }
  useEffect(() => {
    if (!foto) return
    const h = (e) => { if (e.key === 'Escape') tutupFoto() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase()
    if (!q) return data
    return data.filter((k) => [k.nama_tamu, k.nama_bidang, k.nama_pegawai, k.nik_masked, k.nomor_kartu].some((v) => v && String(v).toLowerCase().includes(q)))
  }, [data, cari])

  const stat = {
    total: data.length,
    menunggu: data.filter((k) => k.status === 'menunggu').length,
    checkin: data.filter((k) => k.status === 'checkin').length,
    checkout: data.filter((k) => k.status === 'checkout').length,
  }

  return (
    <div className="dk">
      <header className="ft-head">
        <div>
          <h1>Daftar Kunjungan</h1>
          <p>Pantau tamu, lihat detail (tercatat), dan check-out dengan tap KTP atau nomor kartu.</p>
        </div>
        <div className="row">
          <button type="button" className="secondary btn-ic" onClick={muat}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.7 6.3A8 8 0 1 0 20 12h-2a6 6 0 1 1-1.8-4.2L13 11h7V4l-2.3 2.3Z" /></svg>
            Muat Ulang
          </button>
          <button type="button" className="btn-ic" onClick={tapCheckout} disabled={tapBusy}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 7a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm3 2v2h4V9H5Zm14.5-1.5 1.4-1.4a9 9 0 0 1 0 11.8l-1.4-1.4a7 7 0 0 0 0-9Zm-2.1 2.1 1.4-1.4a5 5 0 0 1 0 7.6l-1.4-1.4a3 3 0 0 0 0-4.8Z" /></svg>
            {tapBusy ? 'Menunggu KTP…' : 'Tap KTP untuk Check-out'}
          </button>
        </div>
      </header>

      <div className="dk-stats">
        <div className="dk-stat"><span className="lbl">Total Kunjungan</span><b>{stat.total}</b></div>
        <div className="dk-stat gray"><span className="lbl">Menunggu</span><b>{stat.menunggu}</b></div>
        <div className="dk-stat blue"><span className="lbl">Masih di Lokasi</span><b>{stat.checkin}</b></div>
        <div className="dk-stat"><span className="lbl">Sudah Check-out</span><b>{stat.checkout}</b></div>
      </div>

      {pesan && <div className={`alert ${pesan.tipe}`}>{pesan.teks}</div>}
      {err && <div className="alert error">{err}</div>}

      <section className="card dk-card">
        <div className="dk-filters">
          <label className="f dk-search"><span className="f-lbl">Cari</span>
            <span className="dk-search-inp">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10 2a8 8 0 0 1 6.3 12.9l5.4 5.4-1.4 1.4-5.4-5.4A8 8 0 1 1 10 2Zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z" /></svg>
              <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Nama, NIK tersamar, kartu…" />
            </span>
          </label>
          <label className="f"><span className="f-lbl">Dari</span><input type="date" value={dari} onChange={(e) => setDari(e.target.value)} /></label>
          <label className="f"><span className="f-lbl">Sampai</span><input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} /></label>
          <label className="f"><span className="f-lbl">Bidang</span>
            <select value={bidangId} onChange={(e) => setBidangId(e.target.value)}>
              <option value="">Semua bidang</option>
              {bidang.map((b) => <option key={b.id} value={b.id}>{b.nama}</option>)}
            </select>
          </label>
          <label className="f"><span className="f-lbl">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Semua status</option>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>

        <div className="dk-table-wrap">
          <table className="dk-table">
            <thead>
              <tr><th>Tamu</th><th>NIK</th><th>No. HP</th><th>Tgl. Lahir</th><th>Tujuan</th><th>Waktu</th><th>Status</th><th className="r">Aksi</th></tr>
            </thead>
            <tbody>
              {tampil.length === 0 && (
                <tr className="dk-empty"><td colSpan={8}>
                  <svg width="44" height="44" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 3h-4.2A3 3 0 0 0 12 1a3 3 0 0 0-2.8 2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm-7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2ZM7 8h10v2H7V8Zm0 4h10v2H7v-2Zm0 4h7v2H7v-2Z" /></svg>
                  <b>{cari ? 'Tidak ada yang cocok dengan pencarian' : 'Belum ada kunjungan'}</b>
                  <span>{cari ? 'Coba kata kunci lain.' : 'Kunjungan pada rentang tanggal ini akan muncul di sini.'}</span>
                </td></tr>
              )}
              {tampil.map((k) => (
                <tr key={k.id}>
                  <td data-label="Tamu">
                    <div className="dk-guest">
                      <span className="dk-av">{(k.nama_tamu || '?').trim().charAt(0).toUpperCase()}</span>
                      <div>
                        <b>{k.nama_tamu}</b>
                        <div className="row tiny">
                          <span className="pill gray">{k.sumber === 'kiosk' ? 'Kiosk' : 'Meja'}</span>
                          {k.terverifikasi ? <span className="pill ok">Dukcapil</span> : idt.dukcapil_aktif && <span className="pill warn">Manual</span>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td data-label="NIK" className="mono">{k.nik_masked}</td>
                  <td data-label="No. HP" className="mono">{k.no_hp_masked || '–'}</td>
                  <td data-label="Tgl. Lahir" className="mono">{k.tanggal_lahir_masked || '–'}</td>
                  <td data-label="Tujuan"><b className="dk-strong">{k.nama_bidang}</b>{k.nama_pegawai ? <div className="muted">{k.nama_pegawai}</div> : null}{k.nomor_kartu ? <div className="muted">Kartu {k.nomor_kartu}</div> : null}</td>
                  <td data-label="Waktu" className="dk-time">
                    <span><i className="in">Daftar</i>{jam(k.waktu_daftar)}</span>
                    <span><i className="in">Masuk</i>{jam(k.waktu_checkin)}</span>
                    <span><i className="out">Keluar</i>{jam(k.waktu_checkout)}</span>
                  </td>
                  <td data-label="Status">
                    <span className={`pill ${PILL[k.status] || 'gray'}`}>{STATUS[k.status] || k.status}</span>
                    {k.cara_checkin && <div className="muted">{k.cara_checkin === 'tap' ? 'Check-in tap' : 'Check-in manual'}</div>}
                  </td>
                  <td className="r dk-act"><div className="actions">
                    <button className="secondary small" onClick={() => bukaDetail(k.id)}>Detail</button>
                    {k.ada_foto && <button className="secondary small" onClick={() => lihatFoto(k.id)}>Foto</button>}
                    {k.status === 'checkin' && <button className="small" onClick={() => checkout(k.id)}>Check-out</button>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {tampil.length > 0 && <div className="dk-foot">Menampilkan {tampil.length} dari {data.length} kunjungan</div>}
      </section>

      {detail && <DialogDetail d={detail} onTutup={() => setDetail(null)} />}

      {foto && (
        <div className="modal" role="dialog" aria-label="Foto tamu" onClick={tutupFoto}>
          <figure className="modal-box" onClick={(e) => e.stopPropagation()}>
            <img src={foto} alt="Foto tamu" />
            <button type="button" className="secondary" onClick={tutupFoto}>Tutup</button>
          </figure>
        </div>
      )}
    </div>
  )
}

function DialogDetail({ d, onTutup }) {
  const t = d.tamu || {}
  const [terlihat, setTerlihat] = useState({})
  const [err, setErr] = useState('')
  const baris = [
    ['Nama', t.nama], ['Tempat Lahir', t.tempat_lahir],
    ['Jenis Kelamin', t.jenis_kelamin], ['Golongan Darah', t.golongan_darah], ['Agama', t.agama],
    ['Status Perkawinan', t.status_perkawinan], ['Pekerjaan', t.pekerjaan], ['Kewarganegaraan', t.kewarganegaraan],
    ['Alamat', [t.alamat, t.rt && 'RT ' + t.rt, t.rw && 'RW ' + t.rw].filter(Boolean).join(', ')],
    ['Kelurahan', t.kelurahan], ['Kecamatan', t.kecamatan], ['Kabupaten/Kota', t.kabupaten_kota], ['Provinsi', t.provinsi],
    ['Bidang Tujuan', d.nama_bidang], ['Pegawai yang Dituju', d.nama_pegawai], ['Keperluan', d.keperluan],
    ['Instansi/Asal', d.instansi_asal], ['Sumber', d.sumber === 'kiosk' ? 'Kiosk' : 'Meja'],
    ['Status', STATUS[d.status] || d.status], ['Nomor Kartu', d.nomor_kartu], ['Cara Check-in', d.cara_checkin],
    ['Waktu Daftar', waktu(d.waktu_daftar)], ['Waktu Verifikasi', waktu(d.waktu_verifikasi)],
    ['Waktu Check-in', waktu(d.waktu_checkin)], ['Waktu Check-out', waktu(d.waktu_checkout)],
  ]
  const sensitif = [
    ['nik', 'NIK', d.nik_masked],
    ['no_hp', 'No. HP', d.no_hp_masked],
    ['tanggal_lahir', 'Tanggal Lahir', d.tanggal_lahir_masked],
  ]

  async function buka(kolom) {
    setErr('')
    try {
      const r = await api.lihatData(d.id, kolom)
      setTerlihat((x) => ({ ...x, [kolom]: r.nilai || '–' }))
    } catch (e) { setErr(e.message) }
  }

  return (
    <div className="modal" role="dialog" aria-label="Detail kunjungan" onClick={onTutup}>
      <div className="card antrian-verif" onClick={(e) => e.stopPropagation()}>
        <h2>Detail Kunjungan</h2>
        <p className="muted">NIK, No. HP, dan tanggal lahir tetap tersamar. Tombol <b>Lihat</b> membuka satu kolom dan tercatat di Log Audit.</p>
        {err && <div className="alert error">{err}</div>}
        <table className="dk-table">
          <tbody>
            {sensitif.map(([kolom, label, tersamar]) => (
              <tr key={kolom}>
                <th style={{ width: '35%' }}>{label}</th>
                <td className="mono">
                  {terlihat[kolom] || tersamar || '–'}
                  {!terlihat[kolom] && (
                    <button type="button" className="secondary small" style={{ marginLeft: 8 }} onClick={() => buka(kolom)}>Lihat</button>
                  )}
                </td>
              </tr>
            ))}
            {baris.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
              <tr key={k}><th style={{ width: '35%' }}>{k}</th><td>{v}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="row end"><button type="button" className="secondary" onClick={onTutup}>Tutup</button></div>
      </div>
    </div>
  )
}
