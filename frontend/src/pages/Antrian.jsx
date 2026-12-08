import { useCallback, useEffect, useState } from 'react'
import { api } from '@shared/api'
import IsianCari from '@shared/components/IsianCari'
import { agenKTP } from '@shared/ktp'
import { useWilayah } from '@shared/wilayah'
import { identitasFields, alamatKTPFields } from '@shared/formTamuData'

const hariIni = () => new Date().toLocaleDateString('sv-SE')
const jam = (t) => (t ? new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '–')

export default function Antrian() {
  const [data, setData] = useState([])
  const [err, setErr] = useState('')
  const [pesan, setPesan] = useState(null)
  const [sibuk, setSibuk] = useState(false)
  const [verif, setVerif] = useState(null)
  const [checkin, setCheckin] = useState(null)
  const [tutup, setTutup] = useState(null)

  const muat = useCallback(() => {
    api.antrian({ tanggal: hariIni() })
      .then((d) => { setData(d); setErr('') })
      .catch((e) => setErr(e.message))
  }, [])

  useEffect(() => {
    muat()
    const t = setInterval(muat, 10000)
    return () => clearInterval(t)
  }, [muat])

  async function panggil(id) {
    try { await api.panggil(id); muat() } catch (e) { setErr(e.message) }
  }

  async function bukaVerifikasi(item) {
    setErr(''); setPesan(null)
    try {
      const d = await api.detailKunjungan(item.id)
      setVerif(d)
    } catch (e) { setErr(e.message) }
  }

  async function tapCheckin() {
    setSibuk(true); setPesan(null)
    try {
      const uid = await agenKTP.uid()
      const r = await api.tapCheckin(uid)
      setPesan({ tipe: 'ok', teks: `Check-in tap berhasil (kunjungan No. ${r.id}).` })
      muat()
    } catch (e) { setPesan({ tipe: 'error', teks: e.message }) }
    finally { setSibuk(false) }
  }

  return (
    <div className="dk">
      <header className="ft-head">
        <div>
          <h1>Antrian Tamu</h1>
          <p>Tamu dari kiosk menunggu panggilan. Panggil, verifikasi KTP asli, lalu check-in.</p>
        </div>
        <div className="row">
          <button type="button" className="secondary btn-ic" onClick={muat}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.7 6.3A8 8 0 1 0 20 12h-2a6 6 0 1 1-1.8-4.2L13 11h7V4l-2.3 2.3Z" /></svg>
            Muat Ulang
          </button>
          <button type="button" className="btn-ic" onClick={tapCheckin} disabled={sibuk}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 7a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm3 2v2h4V9H5Zm14.5-1.5 1.4-1.4a9 9 0 0 1 0 11.8l-1.4-1.4a7 7 0 0 0 0-9Zm-2.1 2.1 1.4-1.4a5 5 0 0 1 0 7.6l-1.4-1.4a3 3 0 0 0 0-4.8Z" /></svg>
            {sibuk ? 'Menunggu KTP…' : 'Tap KTP untuk Check-in'}
          </button>
        </div>
      </header>

      {err && <div className="alert error">{err}</div>}
      {pesan && <div className={`alert ${pesan.tipe}`}>{pesan.teks}</div>}

      <div className="dk-stats tiga">
        <div className="dk-stat"><span className="lbl">Menunggu</span><b>{data.length}</b></div>
        <div className="dk-stat blue"><span className="lbl">Sudah Diverifikasi</span><b>{data.filter((k) => k.waktu_verifikasi).length}</b></div>
        <div className="dk-stat gray"><span className="lbl">Sudah Dipanggil</span><b>{data.filter((k) => k.dipanggil_pada).length}</b></div>
      </div>

      <section className="card dk-card">
        <div className="dk-table-wrap">
          <table className="dk-table">
            <thead>
              <tr><th>No</th><th>Tamu</th><th>Tujuan</th><th>Keperluan</th><th>Daftar</th><th>Panggilan</th><th className="r">Aksi</th></tr>
            </thead>
            <tbody>
              {data.length === 0 && (
                <tr className="dk-empty"><td colSpan={7}>
                  <b>Tidak ada tamu menunggu</b>
                  <span>Antrian kiosk hari ini akan muncul di sini secara otomatis.</span>
                </td></tr>
              )}
              {data.map((k, i) => (
                <tr key={k.id}>
                  <td data-label="No" className="mono">{i + 1}</td>
                  <td data-label="Tamu">
                    <div className="dk-guest">
                      <span className="dk-av">{(k.nama_tamu || '?').trim().charAt(0).toUpperCase()}</span>
                      <div>
                        <b>{k.nama_tamu}</b>
                        <div className="muted mono">{k.nik_masked}</div>
                        <div className="row tiny">
                          <span className="pill gray">{k.sumber === 'kiosk' ? 'Kiosk' : 'Meja'}</span>
                          {k.waktu_verifikasi && <span className="pill ok">Terverifikasi</span>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td data-label="Tujuan"><b className="dk-strong">{k.nama_bidang}</b>{k.nama_pegawai ? <div className="muted">{k.nama_pegawai}</div> : null}</td>
                  <td data-label="Keperluan" className="dk-need">{k.keperluan}</td>
                  <td data-label="Daftar" className="dk-time">{jam(k.waktu_daftar)}</td>
                  <td data-label="Panggilan" className="dk-time">{jam(k.dipanggil_pada)}</td>
                  <td className="r dk-act"><div className="actions">
                    <button className="secondary small" onClick={() => panggil(k.id)}>{k.dipanggil_pada ? 'Panggil Lagi' : 'Panggil'}</button>
                    <button className="secondary small" onClick={() => bukaVerifikasi(k)}>Verifikasi</button>
                    {k.waktu_verifikasi && <button className="small" onClick={() => setCheckin(k)}>Check-in</button>}
                    <button className="secondary small" onClick={() => setTutup({ item: k, aksi: 'tolak' })}>Tolak</button>
                    <button className="secondary small" onClick={() => setTutup({ item: k, aksi: 'batal' })}>Batal</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.length > 0 && <div className="dk-foot">{data.length} tamu menunggu · diperbarui otomatis setiap 10 detik</div>}
      </section>

      {verif && (
        <DialogVerifikasi detail={verif} onTutup={() => setVerif(null)}
          onSelesai={() => { const item = { id: verif.id, nama_tamu: verif.nama_tamu, nik_masked: verif.nik_masked }; setVerif(null); setCheckin(item); muat() }} />
      )}
      {checkin && (
        <DialogCheckin item={checkin} onTutup={() => setCheckin(null)}
          onSelesai={() => { setCheckin(null); setPesan({ tipe: 'ok', teks: 'Check-in berhasil.' }); muat() }} />
      )}
      {tutup && (
        <DialogTutup item={tutup.item} aksi={tutup.aksi} onTutup={() => setTutup(null)}
          onSelesai={() => { setTutup(null); setPesan({ tipe: 'ok', teks: tutup.aksi === 'tolak' ? 'Kunjungan ditolak.' : 'Kunjungan dibatalkan.' }); muat() }} />
      )}
    </div>
  )
}

function DialogVerifikasi({ detail, onTutup, onSelesai }) {
  const [tamu, setTamu] = useState(detail.tamu)
  const [bidang, setBidang] = useState([])
  const [pegawai, setPegawai] = useState([])
  const [bidangId, setBidangId] = useState(String(detail.bidang_id))
  const [pegawaiNama, setPegawaiNama] = useState(detail.nama_pegawai || '')
  const [keperluan, setKeperluan] = useState(detail.keperluan)
  const [instansi, setInstansi] = useState(detail.instansi_asal || '')
  const [err, setErr] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const [terlihat, setTerlihat] = useState({})
  const wil = useWilayah(tamu.provinsi, tamu.kabupaten_kota, tamu.kecamatan)

  useEffect(() => { api.bidang().then(setBidang).catch(() => {}) }, [])
  useEffect(() => {
    if (!bidangId) { setPegawai([]); return }
    api.pegawai(bidangId).then(setPegawai).catch(() => setPegawai([]))
  }, [bidangId])

  async function buka(kolom) {
    setErr('')
    try {
      const r = await api.lihatData(detail.id, kolom)
      setTerlihat((x) => ({ ...x, [kolom]: r.nilai || '–' }))
      // HP dan tanggal lahir yang dibuka boleh diedit; NIK tidak diubah.
      if (kolom === 'no_hp' || kolom === 'tanggal_lahir') {
        setTamu((t) => ({ ...t, [kolom]: r.nilai || '' }))
      }
    } catch (x) { setErr(x.message) }
  }

  const saran = {
    tempat_lahir: wil.lahir, provinsi: wil.prov.map((w) => w.nama), kabupaten_kota: wil.kab.map((w) => w.nama),
    kecamatan: wil.kec.map((w) => w.nama), kelurahan: wil.kel.map((w) => w.nama),
  }
  const set = (k) => (e) => setTamu({ ...tamu, [k]: e.target.value })

  async function simpan(e) {
    e.preventDefault()
    setSibuk(true); setErr('')
    try {
      const cocok = pegawai.find((p) => p.nama.toLowerCase() === pegawaiNama.trim().toLowerCase())
      await api.verifikasi(detail.id, {
        tamu,
        bidang_id: Number(bidangId),
        pegawai_id: cocok?.id ?? null,
        pegawai_tujuan: pegawaiNama.trim(),
        keperluan,
        instansi_asal: instansi || null,
      })
      onSelesai()
    } catch (x) { setErr(x.message) } finally { setSibuk(false) }
  }

  const field = ([k, label, tipe, span]) => (
    <label key={k} className={`f s${span}`}>
      <span className="f-lbl">
        {label}
        {k === 'tanggal_lahir' && !terlihat.tanggal_lahir && (
          <button type="button" className="secondary small" style={{ marginLeft: 8 }} onClick={() => buka('tanggal_lahir')}>Lihat</button>
        )}
      </span>
      {k === 'tanggal_lahir' ? (
        <input value={tamu[k]} onChange={set(k)} placeholder="YYYY-MM-DD" />
      ) : Array.isArray(tipe) ? (
        <select value={tamu[k]} onChange={set(k)}>
          <option value="">Pilih…</option>
          {tipe.map((o) => <option key={o}>{o}</option>)}
        </select>
      ) : saran[k] ? (
        <IsianCari value={tamu[k]} opsi={saran[k]} onChange={(v) => setTamu((t) => ({ ...t, [k]: v }))} placeholder="Ketik untuk mencari…" />
      ) : (
        <input type={tipe === 'date' ? 'date' : 'text'} value={tamu[k]} onChange={set(k)} />
      )}
    </label>
  )

  return (
    <div className="modal" role="dialog" aria-label="Verifikasi tamu" onClick={onTutup}>
      <form className="card antrian-verif" onClick={(e) => e.stopPropagation()} onSubmit={simpan}>
        <h2>Verifikasi Tamu</h2>
        <p className="muted">Cocokkan data dengan KTP asli. NIK, No. HP, dan tanggal lahir tersamar; tombol <b>Lihat</b> membuka nilainya dan tercatat di Log Audit.</p>
        {err && <div className="alert error">{err}</div>}
        <div className="g12">
          <label className="f s6">
            <span className="f-lbl">NIK (tidak dapat diubah)
              {!terlihat.nik && <button type="button" className="secondary small" style={{ marginLeft: 8 }} onClick={() => buka('nik')}>Lihat</button>}
            </span>
            <input className="nik" value={terlihat.nik || tamu.nik} readOnly />
          </label>
          <label className="f s6"><span className="f-lbl">Keperluan</span><input value={keperluan} onChange={(e) => setKeperluan(e.target.value)} /></label>
          <label className="f s6"><span className="f-lbl">Bidang Tujuan</span>
            <select value={bidangId} onChange={(e) => setBidangId(e.target.value)}>
              {bidang.map((b) => <option key={b.id} value={b.id}>{b.nama}</option>)}
            </select>
          </label>
          <label className="f s6"><span className="f-lbl">Pegawai yang Dituju</span>
            <IsianCari value={pegawaiNama} onChange={setPegawaiNama} maxLength={100}
              opsi={pegawai.map((p) => ({ nilai: p.nama, ket: p.jabatan }))} placeholder="Ketik nama pegawai" />
          </label>
          {identitasFields.map(field)}
          <label className="f s3">
            <span className="f-lbl">No. HP
              {!terlihat.no_hp && <button type="button" className="secondary small" style={{ marginLeft: 8 }} onClick={() => buka('no_hp')}>Lihat</button>}
            </span>
            <input type="tel" value={tamu.no_hp} onChange={set('no_hp')} />
          </label>
          {alamatKTPFields.map(field)}
          <label className="f s12"><span className="f-lbl">Instansi/Asal</span><input value={instansi} onChange={(e) => setInstansi(e.target.value)} /></label>
        </div>
        <div className="row end">
          <button type="button" className="secondary" onClick={onTutup}>Batal</button>
          <button type="submit" disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Simpan Verifikasi'}</button>
        </div>
      </form>
    </div>
  )
}

function DialogCheckin({ item, onTutup, onSelesai }) {
  const [nomor, setNomor] = useState('')
  const [uid, setUid] = useState('')
  const [err, setErr] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const [tapping, setTapping] = useState(false)

  async function tap() {
    setTapping(true); setErr('')
    try { setUid(await agenKTP.uid()) } catch (e) { setErr(e.message) } finally { setTapping(false) }
  }

  async function simpan(e) {
    e.preventDefault()
    setSibuk(true); setErr('')
    try {
      await api.checkin(item.id, { nomor_kartu: nomor.trim(), kartu_uid: uid })
      onSelesai()
    } catch (x) { setErr(x.message) } finally { setSibuk(false) }
  }

  return (
    <div className="modal" role="dialog" aria-label="Check-in tamu" onClick={onTutup}>
      <form className="card antrian-dialog" onClick={(e) => e.stopPropagation()} onSubmit={simpan}>
        <h2>Check-in: {item.nama_tamu}</h2>
        {item.nik_masked && <p className="muted mono">{item.nik_masked}</p>}
        {err && <div className="alert error">{err}</div>}
        <label className="f"><span className="f-lbl">Nomor Kartu Visitor (opsional)</span>
          <input value={nomor} onChange={(e) => setNomor(e.target.value)} maxLength={40} placeholder="Contoh: VISITOR 07" autoFocus />
        </label>
        <div className="row">
          <button type="button" className="secondary" onClick={tap} disabled={tapping}>{tapping ? 'Menunggu KTP…' : 'Tap KTP'}</button>
          {uid ? <span className="pill ok">UID terbaca</span> : <span className="muted">atau check-in manual</span>}
        </div>
        <p className="muted">Nomor kartu yang masih dipakai tamu lain akan ditolak.</p>
        <div className="row end">
          <button type="button" className="secondary" onClick={onTutup}>Batal</button>
          <button type="submit" disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Check-in'}</button>
        </div>
      </form>
    </div>
  )
}

function DialogTutup({ item, aksi, onTutup, onSelesai }) {
  const [alasan, setAlasan] = useState('')
  const [err, setErr] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const tolak = aksi === 'tolak'

  async function simpan(e) {
    e.preventDefault()
    setSibuk(true); setErr('')
    try {
      if (tolak) await api.tolak(item.id, alasan)
      else await api.batal(item.id, alasan)
      onSelesai()
    } catch (x) { setErr(x.message) } finally { setSibuk(false) }
  }

  return (
    <div className="modal" role="dialog" aria-label={tolak ? 'Tolak kunjungan' : 'Batalkan kunjungan'} onClick={onTutup}>
      <form className="card antrian-dialog" onClick={(e) => e.stopPropagation()} onSubmit={simpan}>
        <h2>{tolak ? 'Tolak' : 'Batalkan'} kunjungan: {item.nama_tamu}</h2>
        {err && <div className="alert error">{err}</div>}
        <label className="f"><span className="f-lbl">Alasan {tolak ? '(wajib)' : '(opsional)'}</span>
          <textarea rows={3} value={alasan} onChange={(e) => setAlasan(e.target.value)} required={tolak} autoFocus />
        </label>
        <div className="row end">
          <button type="button" className="secondary" onClick={onTutup}>Batal</button>
          <button type="submit" disabled={sibuk}>{sibuk ? 'Menyimpan…' : tolak ? 'Tolak Kunjungan' : 'Batalkan Kunjungan'}</button>
        </div>
      </form>
    </div>
  )
}
