// Klien API sederhana. Token disimpan di sessionStorage (hilang saat tab ditutup).
const BASE = import.meta.env.VITE_API_URL || ''

export const session = {
  get: () => JSON.parse(sessionStorage.getItem('sesi') || 'null'),
  set: (s) => sessionStorage.setItem('sesi', JSON.stringify(s)),
  clear: () => sessionStorage.removeItem('sesi'),
}

async function request(path, opts = {}) {
  const s = session.get()
  const headers = { ...(opts.headers || {}) }
  if (s?.token) headers.Authorization = `Bearer ${s.token}`
  const res = await fetch(BASE + path, { ...opts, headers })
  if (res.status === 401 && path !== '/api/auth/login') {
    session.clear()
    window.location.href = import.meta.env.BASE_URL + 'login'
    throw new Error('Sesi berakhir, silakan login kembali')
  }
  const ctype = res.headers.get('content-type') || ''
  const body = ctype.includes('application/json') ? await res.json() : await res.blob()
  return { ok: res.ok, status: res.status, body }
}

function json(method, path, data) {
  return request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  })
}

async function must(p) {
  const r = await p
  if (!r.ok) throw new Error(r.body?.error || `Gagal (${r.status})`)
  return r.body
}

export const api = {
  login: (username, password) => must(json('POST', '/api/auth/login', { username, password })),
  logout: () => json('POST', '/api/auth/logout').catch(() => {}),
  cekNIK: (nik) => request(`/api/nik/${nik}`),
  bidang: () => must(request('/api/bidang')),
  wilayah: (params) => must(request('/api/wilayah?' + new URLSearchParams(params))),
  pegawai: (bidangId) => must(request(`/api/pegawai?bidang_id=${bidangId || 0}`)),
  kunjungan: (params) => must(request('/api/kunjungan?' + new URLSearchParams(params))),
  detailKunjungan: (id) => must(request(`/api/kunjungan/${id}`)),
  lihatData: (id, kolom) => must(json('POST', `/api/kunjungan/${id}/lihat`, { kolom })),
  checkout: (id, data) => must(json('POST', `/api/kunjungan/${id}/keluar`, data)),
  checkin: (id, data) => must(json('POST', `/api/kunjungan/${id}/checkin`, data)),
  foto: (id) => must(request(`/api/kunjungan/${id}/foto`)),
  antrian: (params) => must(request('/api/antrian?' + new URLSearchParams(params))),
  panggil: (id) => must(json('POST', `/api/antrian/${id}/panggil`)),
  verifikasi: (id, data) => must(json('POST', `/api/antrian/${id}/verifikasi`, data)),
  tolak: (id, alasan) => must(json('POST', `/api/antrian/${id}/tolak`, { alasan })),
  batal: (id, alasan) => must(json('POST', `/api/antrian/${id}/batal`, { alasan })),
  tapCheckin: (uid) => must(json('POST', '/api/tap/checkin', { kartu_uid: uid })),
  tapCheckout: (uid) => must(json('POST', '/api/tap/checkout', { kartu_uid: uid })),
  pengaturanUmum: () => must(request('/api/pengaturan/umum')),
  pengaturan: () => must(request('/api/pengaturan')),
  ubahPengaturan: (d) => must(json('PUT', '/api/pengaturan', d)),
  // ---- admin ----
  semuaBidang: () => must(request('/api/bidang?semua=1')),
  tambahBidang: (d) => must(json('POST', '/api/bidang', d)),
  ubahBidang: (id, d) => must(json('PUT', `/api/bidang/${id}`, d)),
  semuaPegawai: () => must(request('/api/pegawai?semua=1')),
  tambahPegawai: (d) => must(json('POST', '/api/pegawai', d)),
  ubahPegawai: (id, d) => must(json('PUT', `/api/pegawai/${id}`, d)),
  pengguna: () => must(request('/api/pengguna')),
  tambahPengguna: (d) => must(json('POST', '/api/pengguna', d)),
  ubahPengguna: (id, d) => must(json('PUT', `/api/pengguna/${id}`, d)),
  resetPassword: (id, password) => must(json('POST', `/api/pengguna/${id}/password`, { password })),
  audit: (params) => must(request('/api/audit?' + new URLSearchParams(params))),
  aksiAudit: () => must(request('/api/audit/aksi')),
  identitas: () => must(request('/api/identitas')),
  ubahIdentitas: (d) => must(json('PUT', '/api/identitas', d)),
  unggahLogo: (file) => {
    const fd = new FormData()
    fd.append('logo', file)
    return must(request('/api/identitas/logo', { method: 'PUT', body: fd }))
  },
  hapusLogo: () => must(json('DELETE', '/api/identitas/logo')),
  catatKunjungan: (data, fotoBlob) => {
    const fd = new FormData()
    fd.append('data', JSON.stringify(data))
    if (fotoBlob) fd.append('foto', fotoBlob, 'foto.jpg')
    return must(request('/api/kunjungan', { method: 'POST', body: fd }))
  },
  kunjunganKiosk: (data, fotoBlob) => {
    const fd = new FormData()
    fd.append('data', JSON.stringify(data))
    if (fotoBlob) fd.append('foto', fotoBlob, 'foto.jpg')
    return must(request('/api/kiosk/kunjungan', { method: 'POST', body: fd }))
  },
}
