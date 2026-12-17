import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource-variable/dm-sans'
import './index.css'
import './panel.css'
import { modoInicial } from './lib/arranque'
import { abrirDemo, leerConfig } from './db'
import App from './App'

const panel = document.getElementById('root')!
function fallo() {
  const espera = document.getElementById('espera')
  if (espera) espera.classList.add('fallo')
}

async function iniciar() {
  const modo = await modoInicial(
    new URLSearchParams(location.search),
    import.meta.env.VITE_PASEO === '1',
    async () => !!(await leerConfig()),
  )
  if (modo === 'demo') await abrirDemo()
  createRoot(panel, { onUncaughtError: fallo }).render(<StrictMode><App /></StrictMode>)

  // El ejemplo no necesita caché de aplicación ni permisos de almacenamiento.
  if (modo === 'cuentas') {
    try { registerSW({ immediate: false }) } catch { /* El navegador no admite instalación. */ }
    try { void navigator.storage?.persist?.().catch(() => {}) } catch { /* Persistencia opcional. */ }
  }
}

void iniciar().catch(fallo)
