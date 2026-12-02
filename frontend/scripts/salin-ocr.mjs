// Menyalin worker, core WASM, dan data bahasa Indonesia tesseract.js ke public/ocr
// agar OCR foto KTP berjalan tanpa internet (tidak mengunduh dari CDN).
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const nm = fileURLToPath(new URL('../node_modules/', import.meta.url))
const tujuan = fileURLToPath(new URL('../public/ocr/', import.meta.url))
mkdirSync(tujuan, { recursive: true })

const salin = (dari, nama) => copyFileSync(join(nm, dari), join(tujuan, nama))
salin('tesseract.js/dist/worker.min.js', 'worker.min.js')
for (const f of readdirSync(join(nm, 'tesseract.js-core'))) {
  if (/^tesseract-core(-simd)?-lstm\.(js|wasm|wasm\.js)$/.test(f)) salin(join('tesseract.js-core', f), f)
}
salin('@tesseract.js-data/ind/4.0.0/ind.traineddata.gz', 'ind.traineddata.gz')
console.log('Aset OCR disalin ke public/ocr')
