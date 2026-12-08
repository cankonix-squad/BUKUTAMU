import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { session } from '@shared/api'
import Login from '@shared/pages/Login'
import { PindahAplikasi, URL_STAF, pindahAplikasi } from '@shared/aplikasi'
import Kiosk from './pages/Kiosk'

// Aplikasi ini hanya untuk akun berperan kiosk. Akun staf dipindah ke aplikasi staf.
function KioskOnly({ children }) {
  const s = session.get()
  if (!s) return <Navigate to="/login" replace />
  if (s.peran !== 'kiosk') return <PindahAplikasi ke={URL_STAF} />
  return children
}

function HalamanLogin() {
  const nav = useNavigate()
  return <Login onMasuk={(s) => (s.peran === 'kiosk' ? nav('/') : pindahAplikasi(URL_STAF))} />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<HalamanLogin />} />
      <Route path="/" element={<KioskOnly><Kiosk /></KioskOnly>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
