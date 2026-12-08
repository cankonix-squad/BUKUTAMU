import { useCallback, useEffect, useState } from 'react'
import { api, session } from '@shared/api'
import { logoGagal, muatUlangIdentitas, useIdentitas } from '@shared/identitas'

const IcMata = (buka) => buka
  ? <path d="M12 5C6.5 5 2.7 9.4 1.5 12c1.2 2.6 5 7 10.5 7s9.3-4.4 10.5-7C21.3 9.4 17.5 5 12 5Zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8Z" />
  : <path d="M2.3 3.7 3.7 2.3l18 18-1.4 1.4-3.3-3.3A11 11 0 0 1 12 19C6.5 19 2.7 14.6 1.5 12a14 14 0 0 1 4-4.9L2.3 3.7ZM12 5c5.5 0 9.3 4.4 10.5 7a14 14 0 0 1-2.9 3.9l-3.7-3.7A4 4 0 0 0 11.8 8L9.2 5.4C10.1 5.1 11 5 12 5Zm-3.9 5.5a4 4 0 0 0 5.4 5.4l-5.4-5.4Z" />

function InputPassword(props) {
  const [lihat, setLihat] = useState(false)
  return (
    <span className="pw-wrap">
      <input {...props} type={lihat ? 'text' : 'password'} />
      <button type="button" className="pw-mata" onClick={() => setLihat(!lihat)} aria-label={lihat ? 'Sembunyikan password' : 'Tampilkan password'} title={lihat ? 'Sembunyikan password' : 'Tampilkan password'}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{IcMata(lihat)}</svg>
      </button>
    </span>
  )
}


const hariIni = () => new Date().toLocaleDateString('sv-SE')
const mingguLalu = () => { const d = new Date(); d.setDate(d.getDate() - 6); return d.toLocaleDateString('sv-SE') }
const waktu = (t) => new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

const TABS = [
  ['pengguna', 'Pengguna'],
  ['layanan', 'Pengaturan Layanan'],
  ['bidang', 'Bidang'],
  ['pegawai', 'Pegawai'],
  ['audit', 'Log Audit'],
  ['identitas', 'Identitas Dinas'],
]

const LABEL_PERAN = { admin: 'Admin', resepsionis: 'Resepsionis', kiosk: 'Kiosk' }

export default function Admin() {
  const [tab, setTab] = useState('pengguna')
  return (
    <div className="dk adm">
      <header className="ft-head">
        <div>
          <h1>Admin</h1>
          <p>Kelola akun petugas/kiosk, bidang, pegawai, pengaturan layanan, identitas Dinas, dan periksa log akses data pribadi.</p>
        </div>
      </header>
      <div className="adm-tabs" role="tablist">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k}
            className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'pengguna' && <TabPengguna />}
      {tab === 'layanan' && <TabLayanan />}
      {tab === 'bidang' && <TabBidang />}
      {tab === 'pegawai' && <TabPegawai />}
      {tab === 'audit' && <TabAudit />}
      {tab === 'identitas' && <TabIdentitas />}
    </div>
  )
}

// ---------- komponen bantu ----------

function useMuat(fn) {
  const [data, setData] = useState([])
  const [err, setErr] = useState('')
  const muat = useCallback(() => fn().then((d) => { setData(d || []); setErr('') }).catch((e) => setErr(e.message)), [fn])
  useEffect(() => { muat() }, [muat])
  return [data, err, muat, setErr]
}

function Dialog({ judul, onTutup, onSimpan, children }) {
  const [sibuk, setSibuk] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onTutup() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onTutup])
  async function submit(e) {
    e.preventDefault()
    setSibuk(true); setErr('')
    try { await onSimpan(); onTutup() } catch (x) { setErr(x.message) } finally { setSibuk(false) }
  }
  return (
    <div className="modal" role="dialog" aria-label={judul} onClick={onTutup}>
      <form className="card adm-dialog" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{judul}</h2>
        {err && <div className="alert error">{err}</div>}
        <div className="adm-form">{children}</div>
        <div className="row end">
          <button type="button" className="secondary" onClick={onTutup}>Batal</button>
          <button type="submit" disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Simpan'}</button>
        </div>
      </form>
    </div>
  )
}

function Field({ label, children }) {
  return <label className="f"><span className="f-lbl">{label}</span>{children}</label>
}

function Status({ aktif }) {
  return aktif ? <span className="pill ok">Aktif</span> : <span className="pill gray">Nonaktif</span>
}

function Toolbar({ children, onTambah, label }) {
  return (
    <div className="adm-bar">
      <div className="row">{children}</div>
      {onTambah && <button type="button" onClick={onTambah}>+ {label}</button>}
    </div>
  )
}

// ---------- Pengguna ----------

function TabPengguna() {
  const [data, err, muat] = useMuat(api.pengguna)
  const [form, setForm] = useState(null) // {mode:'tambah'|'ubah'|'password', ...}
  const saya = session.get()
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const tutup = useCallback(() => setForm(null), [])

  async function simpan() {
    if (form.mode === 'tambah') await api.tambahPengguna({ username: form.username, nama: form.nama, password: form.password, peran: form.peran })
    else if (form.mode === 'ubah') await api.ubahPengguna(form.id, { nama: form.nama, peran: form.peran, aktif: form.aktif })
    else await api.resetPassword(form.id, form.password)
    muat()
  }

  return (
    <section className="card dk-card">
      <Toolbar label="Tambah Pengguna" onTambah={() => setForm({ mode: 'tambah', username: '', nama: '', password: '', peran: 'resepsionis' })} />
      {err && <div className="alert error">{err}</div>}
      <div className="dk-table-wrap">
        <table className="dk-table">
          <thead><tr><th>Nama</th><th>Username</th><th>Peran</th><th>Status</th><th>Dibuat</th><th className="r">Aksi</th></tr></thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.id}>
                <td data-label="Nama"><b>{p.nama}</b>{p.username === saya?.username && <span className="muted"> (Anda)</span>}</td>
                <td data-label="Username" className="mono">{p.username}</td>
                <td data-label="Peran">{LABEL_PERAN[p.peran] || p.peran}</td>
                <td data-label="Status"><Status aktif={p.aktif} /></td>
                <td data-label="Dibuat" className="muted">{waktu(p.dibuat_pada)}</td>
                <td className="r dk-act"><div className="actions">
                  <button className="secondary small" onClick={() => setForm({ mode: 'ubah', ...p })}>Ubah</button>
                  <button className="secondary small" onClick={() => setForm({ mode: 'password', id: p.id, nama: p.nama, password: '' })}>Reset Password</button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form && (
        <Dialog onTutup={tutup} onSimpan={simpan}
          judul={form.mode === 'tambah' ? 'Tambah Pengguna' : form.mode === 'ubah' ? 'Ubah Pengguna' : `Reset Password: ${form.nama}`}>
          {form.mode === 'tambah' && <Field label="Username"><input required value={form.username} onChange={set('username')} autoComplete="off" /></Field>}
          {form.mode !== 'password' && <Field label="Nama"><input required value={form.nama} onChange={set('nama')} /></Field>}
          {form.mode !== 'ubah' && (
            <Field label={form.mode === 'tambah' ? 'Password (min. 8 karakter)' : 'Password baru (min. 8 karakter)'}>
              <InputPassword required minLength={8} value={form.password} onChange={set('password')} autoComplete="new-password" />
            </Field>
          )}
          {form.mode !== 'password' && (
            <Field label="Peran">
              <select value={form.peran} onChange={set('peran')}>
                <option value="resepsionis">Resepsionis</option>
                <option value="kiosk">Kiosk (layar mandiri)</option>
                <option value="admin">Admin</option>
              </select>
            </Field>
          )}
          {form.mode === 'ubah' && <label className="inline"><input type="checkbox" checked={form.aktif} onChange={set('aktif')} /> Akun aktif</label>}
          {form.mode !== 'tambah' && <p className="muted">Menyimpan perubahan peran, status, atau password akan mengeluarkan pengguna ini dari semua perangkat.</p>}
        </Dialog>
      )}
    </section>
  )
}

// ---------- Pengaturan Layanan ----------

function TabLayanan() {
  const [p, setP] = useState(null)
  const [pesan, setPesan] = useState(null)
  const [sibuk, setSibuk] = useState(false)
  const [pengguna, setPengguna] = useState([])
  const [akun, setAkun] = useState({ username: '', nama: '', password: '' })
  const [errAkun, setErrAkun] = useState('')

  const muatPengguna = useCallback(() => {
    api.pengguna().then(setPengguna).catch(() => {})
  }, [])

  useEffect(() => {
    api.pengaturan().then(setP).catch((e) => setPesan({ tipe: 'error', teks: e.message }))
    muatPengguna()
  }, [muatPengguna])

  const set = (k) => (e) => setP({ ...p, [k]: e.target.value })

  async function simpan(e) {
    e.preventDefault()
    setSibuk(true); setPesan(null)
    try {
      await api.ubahPengaturan({
        jam_tutup: p.jam_tutup,
        batas_diam_kiosk_dtk: Number(p.batas_diam_kiosk_dtk),
        batas_diam_form_dtk: Number(p.batas_diam_form_dtk),
        ip_kiosk_izin: p.ip_kiosk_izin,
      })
      setPesan({ tipe: 'ok', teks: 'Pengaturan layanan disimpan.' })
    } catch (x) { setPesan({ tipe: 'error', teks: x.message }) }
    finally { setSibuk(false) }
  }

  async function tambahAkun(e) {
    e.preventDefault()
    setErrAkun('')
    try {
      await api.tambahPengguna({ ...akun, peran: 'kiosk' })
      setAkun({ username: '', nama: '', password: '' })
      setPesan({ tipe: 'ok', teks: 'Akun kiosk dibuat.' })
      muatPengguna()
    } catch (x) { setErrAkun(x.message) }
  }

  const kiosk = pengguna.filter((u) => u.peran === 'kiosk')
  if (!p) return <section className="card dk-card">{pesan ? <div className={`alert ${pesan.tipe}`}>{pesan.teks}</div> : 'Memuat…'}</section>

  return (
    <>
      <section className="card ft-card">
        <h2>Pengaturan Layanan</h2>
        {pesan && <div className={`alert ${pesan.tipe}`}>{pesan.teks}</div>}
        <form className="g12" onSubmit={simpan}>
          <Field label="Jam tutup layanan (WIB)">
            <input type="time" value={p.jam_tutup} onChange={set('jam_tutup')} required />
          </Field>
          <Field label="Batas diam kiosk (detik)">
            <input type="number" min={15} max={3600} value={p.batas_diam_kiosk_dtk} onChange={set('batas_diam_kiosk_dtk')} required />
          </Field>
          <Field label="Batas diam form resepsionis (detik)">
            <input type="number" min={15} max={3600} value={p.batas_diam_form_dtk} onChange={set('batas_diam_form_dtk')} required />
          </Field>
          <label className="f s12">
            <span className="f-lbl">IP/CIDR yang diizinkan untuk akun kiosk</span>
            <textarea rows={3} value={p.ip_kiosk_izin} onChange={set('ip_kiosk_izin')}
              placeholder="Contoh: 10.10.1.50 atau 10.10.1.0/24 (pisahkan dengan koma atau baris baru)" />
            <small className="muted">Kosong berarti tidak dibatasi. Isi dengan IP publik kiosk bila aplikasi diakses lewat internet.</small>
          </label>
          <p className="muted s12">Setelah jam tutup, kunjungan berstatus Menunggu otomatis menjadi Kedaluwarsa.</p>
          <div className="row s12"><button type="submit" disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Simpan Pengaturan'}</button></div>
        </form>
      </section>

      <section className="card dk-card ak-card">
        <div className="ak-head">
          <h2>Akun Kiosk</h2>
          <p className="muted">Akun kiosk hanya bisa membuka layar persetujuan dan form mandiri. Riwayat tamu dan data Dukcapil tidak dapat diakses.</p>
        </div>
        {errAkun && <div className="alert error">{errAkun}</div>}
        <div className="dk-table-wrap">
          <table className="dk-table">
            <thead><tr><th>Nama</th><th>Username</th><th>Status</th><th>Dibuat</th></tr></thead>
            <tbody>
              {kiosk.length === 0 && <tr className="dk-empty"><td colSpan={4}><b>Belum ada akun kiosk</b><span>Buat akun di bawah.</span></td></tr>}
              {kiosk.map((u) => (
                <tr key={u.id}>
                  <td data-label="Nama"><b>{u.nama}</b></td>
                  <td data-label="Username" className="mono">{u.username}</td>
                  <td data-label="Status"><Status aktif={u.aktif} /></td>
                  <td data-label="Dibuat" className="muted">{waktu(u.dibuat_pada)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form className="ak-tambah" onSubmit={tambahAkun}>
          <div className="ft-sub">Tambah akun kiosk</div>
          <div className="g12">
            <label className="f s3"><span className="f-lbl">Username</span><input required value={akun.username} onChange={(e) => setAkun({ ...akun, username: e.target.value })} placeholder="kiosk-lobi" autoComplete="off" /></label>
            <label className="f s6"><span className="f-lbl">Nama lokasi/akun</span><input required value={akun.nama} onChange={(e) => setAkun({ ...akun, nama: e.target.value })} placeholder="Kiosk Lobi Utama" /></label>
            <label className="f s3"><span className="f-lbl">Password (min. 8 karakter)</span><InputPassword required minLength={8} value={akun.password} onChange={(e) => setAkun({ ...akun, password: e.target.value })} autoComplete="new-password" /></label>
          </div>
          <div className="ak-aksi">
            <p className="muted">Ubah status atau reset password akun kiosk lewat tab Pengguna.</p>
            <button type="submit">+ Tambah Akun Kiosk</button>
          </div>
        </form>
      </section>
    </>
  )
}

// ---------- Bidang ----------

function TabBidang() {
  const [data, err, muat] = useMuat(api.semuaBidang)
  const [form, setForm] = useState(null)
  const tutup = useCallback(() => setForm(null), [])

  async function simpan() {
    if (form.id) await api.ubahBidang(form.id, { nama: form.nama, aktif: form.aktif })
    else await api.tambahBidang({ nama: form.nama })
    muat()
  }

  return (
    <section className="card dk-card">
      <Toolbar label="Tambah Bidang" onTambah={() => setForm({ nama: '', aktif: true })} />
      {err && <div className="alert error">{err}</div>}
      <div className="dk-table-wrap">
        <table className="dk-table">
          <thead><tr><th>Nama Bidang</th><th>Status</th><th className="r">Aksi</th></tr></thead>
          <tbody>
            {data.map((b) => (
              <tr key={b.id}>
                <td data-label="Nama"><b>{b.nama}</b></td>
                <td data-label="Status"><Status aktif={b.aktif} /></td>
                <td className="r dk-act"><div className="actions">
                  <button className="secondary small" onClick={() => setForm({ ...b })}>Ubah</button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {form && (
        <Dialog judul={form.id ? 'Ubah Bidang' : 'Tambah Bidang'} onTutup={tutup} onSimpan={simpan}>
          <Field label="Nama bidang"><input required value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} /></Field>
          {form.id && <label className="inline"><input type="checkbox" checked={form.aktif} onChange={(e) => setForm({ ...form, aktif: e.target.checked })} /> Aktif (muncul di form tamu)</label>}
        </Dialog>
      )}
    </section>
  )
}

// ---------- Pegawai ----------

function TabPegawai() {
  const [data, err, muat] = useMuat(api.semuaPegawai)
  const [bidang] = useMuat(api.semuaBidang)
  const [filter, setFilter] = useState('')
  const [form, setForm] = useState(null)
  const tutup = useCallback(() => setForm(null), [])
  const namaBidang = (id) => bidang.find((b) => b.id === id)?.nama || '–'
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const tampil = filter ? data.filter((p) => String(p.bidang_id) === filter) : data

  async function simpan() {
    const d = { bidang_id: Number(form.bidang_id), nip: form.nip || null, nama: form.nama, jabatan: form.jabatan || null, no_hp: form.no_hp || null, aktif: form.aktif }
    if (form.id) await api.ubahPegawai(form.id, d)
    else await api.tambahPegawai(d)
    muat()
  }

  return (
    <section className="card dk-card">
      <Toolbar label="Tambah Pegawai" onTambah={() => setForm({ bidang_id: filter || bidang.find((b) => b.aktif)?.id || '', nip: '', nama: '', jabatan: '', no_hp: '', aktif: true })}>
        <Field label="Bidang">
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Semua bidang</option>
            {bidang.map((b) => <option key={b.id} value={b.id}>{b.nama}</option>)}
          </select>
        </Field>
      </Toolbar>
      {err && <div className="alert error">{err}</div>}
      <div className="dk-table-wrap">
        <table className="dk-table">
          <thead><tr><th>Nama</th><th>NIP</th><th>Bidang</th><th>Jabatan</th><th>No. HP</th><th>Status</th><th className="r">Aksi</th></tr></thead>
          <tbody>
            {tampil.length === 0 && <tr className="dk-empty"><td colSpan={7}><b>Belum ada pegawai</b></td></tr>}
            {tampil.map((p) => (
              <tr key={p.id}>
                <td data-label="Nama"><b>{p.nama}</b></td>
                <td data-label="NIP" className="mono">{p.nip || '–'}</td>
                <td data-label="Bidang">{namaBidang(p.bidang_id)}</td>
                <td data-label="Jabatan">{p.jabatan || '–'}</td>
                <td data-label="No. HP" className="mono">{p.no_hp || '–'}</td>
                <td data-label="Status"><Status aktif={p.aktif} /></td>
                <td className="r dk-act"><div className="actions">
                  <button className="secondary small" onClick={() => setForm({ ...p, nip: p.nip || '', jabatan: p.jabatan || '', no_hp: p.no_hp || '' })}>Ubah</button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {form && (
        <Dialog judul={form.id ? 'Ubah Pegawai' : 'Tambah Pegawai'} onTutup={tutup} onSimpan={simpan}>
          <Field label="Bidang">
            <select required value={form.bidang_id} onChange={set('bidang_id')}>
              <option value="" disabled>Pilih bidang</option>
              {bidang.filter((b) => b.aktif || b.id === form.bidang_id).map((b) => <option key={b.id} value={b.id}>{b.nama}</option>)}
            </select>
          </Field>
          <Field label="Nama"><input required value={form.nama} onChange={set('nama')} /></Field>
          <Field label="NIP"><input value={form.nip} onChange={set('nip')} inputMode="numeric" /></Field>
          <Field label="Jabatan"><input value={form.jabatan} onChange={set('jabatan')} /></Field>
          <Field label="No. HP (untuk notifikasi)"><input value={form.no_hp} onChange={set('no_hp')} inputMode="tel" /></Field>
          {form.id && <label className="inline"><input type="checkbox" checked={form.aktif} onChange={set('aktif')} /> Aktif (bisa dipilih sebagai tujuan)</label>}
        </Dialog>
      )}
    </section>
  )
}

// ---------- Log audit ----------

const LABEL_AKSI = {
  login: 'Login', login_gagal: 'Login gagal', login_diblokir: 'Login diblokir', login_ditolak_ip: 'Login kiosk ditolak (IP)',
  logout: 'Logout', cek_nik: 'Cek NIK', catat_kunjungan: 'Catat kunjungan', checkout: 'Check-out', checkin: 'Check-in',
  lihat_foto: 'Lihat foto', lihat_detail: 'Lihat detail', lihat_data: 'Lihat data sensitif', panggil_antrian: 'Panggil antrian',
  verifikasi_tamu: 'Verifikasi tamu', ditolak_kunjungan: 'Tolak kunjungan', batal_kunjungan: 'Batalkan kunjungan',
  kedaluwarsa: 'Antrian kedaluwarsa', ubah_pengaturan: 'Ubah pengaturan layanan',
  tambah_pengguna: 'Tambah pengguna', ubah_pengguna: 'Ubah pengguna', reset_password: 'Reset password',
  tambah_bidang: 'Tambah bidang', ubah_bidang: 'Ubah bidang', tambah_pegawai: 'Tambah pegawai', ubah_pegawai: 'Ubah pegawai',
}
const BAHAYA = new Set(['login_gagal', 'login_diblokir', 'login_ditolak_ip', 'reset_password', 'ubah_pengguna', 'lihat_detail'])
const PER_HALAMAN = 50

function TabAudit() {
  const [dari, setDari] = useState(mingguLalu())
  const [sampai, setSampai] = useState(hariIni())
  const [aksi, setAksi] = useState('')
  const [uid, setUid] = useState('')
  const [hal, setHal] = useState(0)
  const [res, setRes] = useState({ data: [], total: 0 })
  const [err, setErr] = useState('')
  const [daftarAksi] = useMuat(api.aksiAudit)
  const [pengguna] = useMuat(api.pengguna)

  useEffect(() => {
    let batal = false
    api.audit({ dari, sampai, aksi, pengguna_id: uid || 0, limit: PER_HALAMAN, offset: hal * PER_HALAMAN })
      .then((r) => { if (!batal) { setRes(r); setErr('') } })
      .catch((e) => { if (!batal) setErr(e.message) })
    return () => { batal = true }
  }, [dari, sampai, aksi, uid, hal])

  const ganti = (setter) => (e) => { setter(e.target.value); setHal(0) }
  const jumlahHal = Math.max(1, Math.ceil(res.total / PER_HALAMAN))

  return (
    <section className="card dk-card">
      <div className="dk-filters">
        <Field label="Dari"><input type="date" value={dari} onChange={ganti(setDari)} /></Field>
        <Field label="Sampai"><input type="date" value={sampai} onChange={ganti(setSampai)} /></Field>
        <Field label="Aksi">
          <select value={aksi} onChange={ganti(setAksi)}>
            <option value="">Semua aksi</option>
            {daftarAksi.map((a) => <option key={a} value={a}>{LABEL_AKSI[a] || a}</option>)}
          </select>
        </Field>
        <Field label="Pengguna">
          <select value={uid} onChange={ganti(setUid)}>
            <option value="">Semua pengguna</option>
            {pengguna.map((p) => <option key={p.id} value={p.id}>{p.nama} ({p.username})</option>)}
          </select>
        </Field>
      </div>
      {err && <div className="alert error">{err}</div>}
      <div className="dk-table-wrap">
        <table className="dk-table">
          <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Objek</th><th>Keterangan</th><th>IP</th></tr></thead>
          <tbody>
            {res.data.length === 0 && <tr className="dk-empty"><td colSpan={6}><b>Tidak ada catatan</b><span>Ubah rentang tanggal atau filter.</span></td></tr>}
            {res.data.map((e) => (
              <tr key={e.id}>
                <td data-label="Waktu" className="muted">{waktu(e.waktu)}</td>
                <td data-label="Pengguna">{e.username || <span className="muted">–</span>}</td>
                <td data-label="Aksi"><span className={`pill ${BAHAYA.has(e.aksi) ? 'warn' : 'gray'}`}>{LABEL_AKSI[e.aksi] || e.aksi}</span></td>
                <td data-label="Objek" className="mono">{[e.objek, e.objek_id].filter(Boolean).join(' ') || '–'}</td>
                <td data-label="Keterangan">{e.keterangan || '–'}</td>
                <td data-label="IP" className="mono">{e.ip || '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="dk-foot adm-pager">
        <span>{res.total} catatan · halaman {hal + 1} dari {jumlahHal}</span>
        <div className="row">
          <button type="button" className="secondary small" disabled={hal === 0} onClick={() => setHal(hal - 1)}>‹ Sebelumnya</button>
          <button type="button" className="secondary small" disabled={hal + 1 >= jumlahHal} onClick={() => setHal(hal + 1)}>Berikutnya ›</button>
        </div>
      </div>
    </section>
  )
}

// ---------- Identitas Dinas ----------

function TabIdentitas() {
  const idt = useIdentitas()
  const [form, setForm] = useState(null)
  const [pesan, setPesan] = useState(null) // {tipe, teks}
  const [sibuk, setSibuk] = useState(false)
  const data = form || idt
  const set = (k) => (e) => setForm({ ...data, [k]: e.target.value })

  async function jalankan(fn, sukses, bersihkanForm = false) {
    setSibuk(true); setPesan(null)
    try { await fn(); await muatUlangIdentitas(); if (bersihkanForm) setForm(null); setPesan({ tipe: 'ok', teks: sukses }) }
    catch (x) { setPesan({ tipe: 'error', teks: x.message }) }
    finally { setSibuk(false) }
  }
  function simpan(e) {
    e.preventDefault()
    const { nama_instansi, nama_daerah, nama_singkat, alamat } = data
    jalankan(() => api.ubahIdentitas({ nama_instansi, nama_daerah, nama_singkat, alamat }), 'Identitas Dinas disimpan.', true)
  }
  function pilihLogo(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (f.size > 512 * 1024) { setPesan({ tipe: 'error', teks: 'Ukuran logo maksimal 512 KB.' }); return }
    jalankan(() => api.unggahLogo(f), 'Logo diperbarui.')
  }

  return (
    <section className="card ft-card">
      {pesan && <div className={`alert ${pesan.tipe}`}>{pesan.teks}</div>}
      <form className="adm-idt" onSubmit={simpan}>
        <div className="adm-form">
          <Field label="Nama instansi"><input required maxLength={120} value={data.nama_instansi} onChange={set('nama_instansi')} placeholder="Dinas Sumber Daya Air dan Bina Marga" /></Field>
          <Field label="Daerah"><input maxLength={80} value={data.nama_daerah} onChange={set('nama_daerah')} placeholder="Kota Bandung" /></Field>
          <Field label="Singkatan (judul tab browser)"><input maxLength={30} value={data.nama_singkat} onChange={set('nama_singkat')} placeholder="DSDABM" /></Field>
          <Field label="Alamat (opsional)"><textarea maxLength={300} value={data.alamat} onChange={set('alamat')} /></Field>
          <p className="muted">Nama instansi dan daerah tampil di halaman login, header aplikasi, dan pernyataan persetujuan tamu.</p>
          <div className="row"><button type="submit" disabled={sibuk || !form}>{sibuk ? 'Menyimpan…' : 'Simpan Identitas'}</button>
            {form && <button type="button" className="secondary" onClick={() => setForm(null)}>Batal</button>}</div>
        </div>
        <div className="adm-logo">
          <span className="f-lbl">Logo</span>
          <div className="adm-logo-box"><img src={idt.logo} onError={logoGagal} alt="Logo saat ini" /></div>
          <p className="muted">PNG, JPEG, atau WebP, maks. 512 KB. Disarankan latar transparan.</p>
          <label className={`scan-up adm-up ${sibuk ? 'off' : ''}`}>
            Unggah Logo
            <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={sibuk} onChange={pilihLogo} />
          </label>
          {idt.ada_logo && <button type="button" className="secondary" disabled={sibuk}
            onClick={() => jalankan(api.hapusLogo, 'Logo dikembalikan ke bawaan.')}>Pakai Logo Bawaan</button>}
        </div>
      </form>
    </section>
  )
}
