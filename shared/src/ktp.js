// Pembacaan identitas KTP: lewat agen card reader (tap) atau OCR foto KTP.

const AGENT = import.meta.env?.VITE_KTP_AGENT_URL || 'http://127.0.0.1:7788'

export const agenKTP = {
  async status() {
    try {
      const r = await fetch(`${AGENT}/status`, { signal: AbortSignal.timeout(1500) })
      return r.ok ? await r.json() : { siap: false, pesan: `Agen KTP error (${r.status})` }
    } catch {
      return { siap: false, pesan: 'Agen card reader tidak berjalan di komputer ini' }
    }
  },
  async baca() {
    let r
    try {
      r = await fetch(`${AGENT}/baca`, { method: 'POST', signal: AbortSignal.timeout(25000) })
    } catch {
      throw new Error('Agen card reader tidak berjalan di komputer ini. Jalankan ktp-agent lalu coba lagi.')
    }
    const body = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(body.error || `Gagal membaca KTP (${r.status})`)
    return body
  },
  // uid membaca UID chip KTP-el saja (tanpa data demografi). Dipakai untuk mencatat
  // check-in/check-out dan tetap berfungsi sebelum SAM Dukcapil tersedia.
  async uid() {
    let r
    try {
      r = await fetch(`${AGENT}/uid`, { method: 'POST', signal: AbortSignal.timeout(25000) })
    } catch {
      throw new Error('Agen card reader tidak berjalan di komputer ini. Jalankan ktp-agent lalu coba lagi.')
    }
    const body = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(body.error || `Gagal membaca UID KTP (${r.status})`)
    if (!body.uid) throw new Error('UID KTP tidak terbaca. Coba tempelkan ulang kartu.')
    return body.uid
  },
}

// ---------- OCR ----------

let workerP = null
// Penerima progres saat ini. Disimpan di luar worker agar modal yang dibuka ulang tetap menerima progres.
let progres = null
const TAHAP = {
  'loading tesseract core': 'Memuat mesin OCR…',
  'initializing tesseract': 'Menyiapkan mesin OCR…',
  'loading language traineddata': 'Memuat data bahasa…',
  'initializing api': 'Menyiapkan mesin OCR…',
}

// siapkanOCR memuat mesin OCR lebih awal (dipanggil saat modal Foto KTP dibuka).
// Pemuatan pertama mengunduh sekitar 7 MB; berikutnya diambil dari cache browser.
export function siapkanOCR() {
  return worker().catch(() => {})
}

async function worker() {
  if (!workerP) {
    workerP = import('tesseract.js').then(({ createWorker }) =>
      createWorker('ind', 1, {
        // Semua aset OCR disajikan dari server aplikasi sendiri (public/ocr tiap aplikasi), bukan CDN.
        workerPath: new URL(import.meta.env.BASE_URL + 'ocr/worker.min.js', location.href).href,
        corePath: new URL(import.meta.env.BASE_URL + 'ocr/', location.href).href,
        langPath: new URL(import.meta.env.BASE_URL + 'ocr', location.href).href,
        logger: (m) => {
          if (m.status === 'recognizing text') progres?.({ teks: 'Membaca KTP…', nilai: m.progress })
          else if (TAHAP[m.status]) progres?.({ teks: TAHAP[m.status], nilai: m.progress || 0 })
        },
      }))
    // Gagal memuat (mis. jaringan putus): jangan simpan kegagalan, agar percobaan berikutnya memuat ulang.
    workerP.catch(() => { workerP = null })
  }
  return workerP
}

const ukuran = (src) => ({ w: src.videoWidth || src.naturalWidth || src.width, h: src.videoHeight || src.naturalHeight || src.height })

// kotakKartu mencari letak kartu KTP pada foto dari warna latarnya (biru muda keabu-abuan):
// hitung piksel berwarna kartu per baris dan kolom, lalu ambil rentang terpanjang yang cukup padat.
// Hasil dalam koordinat gambar yang diperiksa, atau null bila kartu tidak ditemukan.
export function kotakKartu(p, W, H) {
  const kol = new Float32Array(W), bar = new Float32Array(H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, r = p[i], g = p[i + 1], b = p[i + 2]
    if (g + b > 150 && b - r > 8 && g - r > 8 && Math.abs(b - g) < 30) { kol[x]++; bar[y]++ }
  }
  const rentang = (arr, len) => {
    let mx = 0
    for (let i = 0; i < len; i++) mx = Math.max(mx, arr[i])
    if (!mx) return null
    const celahMaks = Math.max(1, Math.round(len * 0.02))
    let best = null, mulai = -1, akhir = -1
    for (let i = 0; i <= len; i++) {
      if (i < len && arr[i] >= mx * 0.1) { if (mulai < 0) mulai = i; akhir = i }
      else if (mulai >= 0 && (i >= len || i - akhir > celahMaks)) {
        if (!best || akhir - mulai > best[1] - best[0]) best = [mulai, akhir]
        mulai = -1
      }
    }
    return best
  }
  const rx = rentang(kol, W), ry = rentang(bar, H)
  if (!rx || !ry) return null
  const w = rx[1] - rx[0], h = ry[1] - ry[0]
  if (w < W * 0.3 || h < H * 0.2) return null
  const x = Math.max(0, rx[0] - w * 0.04), y = Math.max(0, ry[0] - h * 0.04)
  return { x, y, w: Math.min(W - x, w * 1.08), h: Math.min(H - y, h * 1.08) }
}

// siapkan memotong foto ke area kartu (bila ditemukan), memperbesar, dan mengubahnya ke abu-abu.
// Penajaman kontras sengaja tidak dipakai: pada uji coba justru merusak angka NIK.
function siapkan(src, potong = true) {
  const { w: sw, h: sh } = ukuran(src)
  let k = { x: 0, y: 0, w: sw, h: sh }
  if (potong) {
    const kw = 320, kh = Math.max(1, Math.round((sh / sw) * kw))
    const kc = document.createElement('canvas')
    kc.width = kw; kc.height = kh
    const kg = kc.getContext('2d', { willReadFrequently: true })
    kg.drawImage(src, 0, 0, kw, kh)
    const b = kotakKartu(kg.getImageData(0, 0, kw, kh).data, kw, kh)
    if (b) { const f = sw / kw; k = { x: b.x * f, y: b.y * f, w: b.w * f, h: b.h * f } }
  }
  const w = 1600, h = Math.round((k.h / k.w) * w)
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(src, k.x, k.y, k.w, k.h, 0, 0, w, h)
  const img = g.getImageData(0, 0, w, h), p = img.data
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]
  g.putImageData(img, 0, 0)
  return c
}

// onProgress({teks, nilai}) menerima tahap dan progres 0..1.
export async function ocrKTP(sumber, onProgress) {
  progres = onProgress
  try {
    onProgress?.({ teks: 'Memuat mesin OCR…', nilai: 0 })
    let w
    try {
      w = await worker()
    } catch {
      throw new Error('Mesin OCR gagal dimuat. Periksa koneksi ke server lalu coba lagi.')
    }
    let { data } = await w.recognize(siapkan(sumber))
    let hasil = uraiKTP(data.text)
    if (!hasil.nik) { // pemotongan bisa meleset: coba sekali lagi dengan seluruh foto
      onProgress?.({ teks: 'Mencoba ulang…', nilai: 0 })
      const ulang = await w.recognize(siapkan(sumber, false))
      const h2 = uraiKTP(ulang.data.text)
      if (h2.nik || Object.keys(h2).length > Object.keys(hasil).length) { data = ulang.data; hasil = h2 }
    }
    return { teks: data.text, ...hasil, peringatan: cekNIK(hasil) }
  } finally {
    if (progres === onProgress) progres = null
  }
}

const digit = (s) => s.replace(/[Oo]/g, '0').replace(/[Il|!]/g, '1').replace(/[S]/g, '5').replace(/[B]/g, '8').replace(/\D/g, '')
// bersih merapikan nilai: buang tanda di depan, lalu buang sisa coretan di ujung baris. Isi KTP selalu
// huruf kapital, jadi potongan yang memuat huruf kecil, hanya simbol, atau satu huruf dianggap derau OCR.
const bersih = (s) => {
  const t = (s || '').replace(/^[\s:;.\-=—|_~]+/, '').replace(/\s+/g, ' ').trim().split(' ')
  const derau = (w) => /[a-z]/.test(w) || !/[A-Z0-9]/.test(w) || /^[A-Z]$/.test(w)
  while (t.length > 1 && derau(t[t.length - 1])) t.pop()
  return t.join(' ').replace(/[\s:;,\-—|]+$/, '').toUpperCase()
}

// cekNIK membandingkan tanggal lahir di NIK (digit 7-12, tanggal +40 untuk perempuan) dengan
// tanggal lahir yang terbaca. Bila berbeda, salah satunya salah baca dan petugas perlu mencocokkan.
export function cekNIK(d) {
  if (!d.nik || !d.tanggal_lahir) return ''
  let dd = Number(d.nik.slice(6, 8))
  const mm = d.nik.slice(8, 10), yy = d.nik.slice(10, 12)
  if (dd > 40) dd -= 40
  const [Y, M, D] = d.tanggal_lahir.split('-')
  return Number(D) === dd && M === mm && Y.slice(2) === yy ? ''
    : 'Tanggal lahir pada NIK tidak sama dengan tanggal lahir yang terbaca. Cocokkan NIK dan tanggal lahir dengan KTP asli.'
}

const PILIHAN = {
  agama: ['ISLAM', 'KRISTEN', 'KATHOLIK', 'HINDU', 'BUDHA', 'KHONGHUCU'],
  status_perkawinan: ['BELUM KAWIN', 'CERAI HIDUP', 'CERAI MATI', 'KAWIN'],
}
const cocok = (v, opsi) => opsi.find((o) => v.replace(/\s/g, '').includes(o.replace(/\s/g, ''))) || ''

// Mengurai teks hasil OCR KTP menjadi field form. Field yang tidak terbaca dikosongkan.
export function uraiKTP(teks) {
  const baris = teks.split('\n').map((b) => b.trim()).filter(Boolean)
  const ambil = (re) => { for (const b of baris) { const m = b.match(re); if (m) return bersih(m[1]) } return '' }
  const d = {}

  // NIK: cari 16 digit setelah label NIK, atau deret 16 digit mana pun.
  const lNik = baris.find((b) => /N\s*[I1l]\s*K/i.test(b))
  const kand = [lNik && digit(lNik.replace(/^.*?N\s*[I1l]\s*K/i, '')), ...baris.map(digit)]
  d.nik = kand.find((k) => k && k.length === 16) || ''

  const prov = ambil(/PROVINSI\s+(.+)/i); if (prov) d.provinsi = prov
  const kota = ambil(/^((?:KOTA|KABUPATEN)\s+.+)/i); if (kota) d.kabupaten_kota = kota
  d.nama = ambil(/^Nama\s*[:;]?\s*(.+)/i)

  const ttl = ambil(/Tempat.*?Lahir\s*[:;]?\s*(.+)/i)
  if (ttl) {
    const m = ttl.match(/^(.*?)[,.\s]+(\d{2})[-\s./]?(\d{2})[-\s./]?(\d{4})/)
    if (m) { d.tempat_lahir = m[1].replace(/,$/, '').trim(); d.tanggal_lahir = `${m[4]}-${m[3]}-${m[2]}` }
    else d.tempat_lahir = ttl.split(',')[0]
  }
  const jk = (baris.find((b) => /Jenis\s*Kelamin/i.test(b)) || '').toUpperCase()
  if (/PEREMPUAN/.test(jk)) d.jenis_kelamin = 'PEREMPUAN'
  else if (/LAKI/.test(jk)) d.jenis_kelamin = 'LAKI-LAKI'
  const gd = jk.match(/DARAH\s*[:;]?\s*(AB|A|B|O|-)/)
  if (gd) d.golongan_darah = gd[1]

  d.alamat = ambil(/^Alamat\s*[:;]?\s*(.+)/i)
  const rtrw = ambil(/RT\s*\/?\s*RW\s*[:;]?\s*(.+)/i).match(/(\d{1,3})\s*\/\s*(\d{1,3})/)
  if (rtrw) { d.rt = rtrw[1].padStart(3, '0'); d.rw = rtrw[2].padStart(3, '0') }
  // Label "Kel/Desa" sering terbaca "Ke/Desa", "KeV/Desa", atau "KelDesa".
  d.kelurahan = ambil(/^K[ec][lIV1|]?\s*[/\\|]?\s*D[ec]sa\s*[-—]*\s*[:;]?\s*(.+)/i).replace(/^(KELURAHAN|DESA)\s+/, '')
  d.kecamatan = ambil(/Kecamatan\s*[:;]?\s*(.+)/i)
  d.agama = cocok(ambil(/Agama\s*[:;]?\s*(.+)/i), PILIHAN.agama)
  d.status_perkawinan = cocok(ambil(/Status\s*Perkawinan\s*[:;]?\s*(.+)/i), PILIHAN.status_perkawinan)
  d.pekerjaan = ambil(/Pekerjaan\s*[:;]?\s*(.+)/i)
  const wn = ambil(/Kewarganegaraan\s*[:;]?\s*(.+)/i)
  if (wn) d.kewarganegaraan = /WNA/.test(wn) ? 'WNA' : 'WNI'

  return Object.fromEntries(Object.entries(d).filter(([, v]) => v))
}

// Label kolom hasil bacaan KTP, dipakai untuk memberi tahu kolom apa saja yang terbaca.
export const LABEL_KTP = {
  nama: 'Nama', tempat_lahir: 'Tempat Lahir', tanggal_lahir: 'Tanggal Lahir', jenis_kelamin: 'Jenis Kelamin',
  golongan_darah: 'Gol. Darah', agama: 'Agama', status_perkawinan: 'Status Perkawinan', pekerjaan: 'Pekerjaan',
  kewarganegaraan: 'Kewarganegaraan', provinsi: 'Provinsi', kabupaten_kota: 'Kota/Kabupaten', alamat: 'Alamat',
  rt: 'RT', rw: 'RW', kelurahan: 'Kelurahan', kecamatan: 'Kecamatan',
}

// kolomTerbaca mengembalikan label kolom (selain NIK) yang berhasil dibaca dari KTP.
export const kolomTerbaca = (d) => Object.keys(LABEL_KTP).filter((k) => d?.[k]).map((k) => LABEL_KTP[k])

// Di bawah batas ini hasil bacaan dianggap kurang: tamu disarankan foto ulang.
export const MIN_TERBACA = 4
