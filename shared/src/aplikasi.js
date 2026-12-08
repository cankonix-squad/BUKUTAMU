// Aplikasi staf dan kiosk adalah dua build terpisah pada domain yang sama:
// staf di "/", kiosk di "/kiosk/". Perpindahan antar-aplikasi harus memuat ulang halaman
// (bukan navigasi react-router), karena masing-masing punya bundle sendiri.
import { useEffect } from 'react'

export const URL_STAF = '/'
export const URL_KIOSK = '/kiosk/'

export const pindahAplikasi = (url) => window.location.replace(url)

export function PindahAplikasi({ ke }) {
  useEffect(() => pindahAplikasi(ke), [ke])
  return null
}
