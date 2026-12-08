import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import './kiosk.css'
import './layar.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename="/kiosk">
      <App />
    </BrowserRouter>
  </StrictMode>,
)
