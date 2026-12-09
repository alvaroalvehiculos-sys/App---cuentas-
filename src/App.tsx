import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import HojaMovimiento from './components/HojaMovimiento'
import { avisar, Avisos } from './components/ui'
import { AJUSTES_INICIALES, apuntarFijos, db, guardarAjustes, leerAjustes } from './db'
import Ahorro from './pages/Ahorro'
import Ajustes, { FormularioAjustes } from './pages/Ajustes'
import Fijos from './pages/Fijos'
import Mes from './pages/Mes'
import type { Ajustes as TAjustes, Quien } from './types'

type Pestana = 'mes' | 'ahorro' | 'fijos' | 'ajustes'
const BARRA: { id: Pestana; texto: string; icono: string }[] = [
  { id: 'mes', texto: 'Mes', icono: '📅' },
  { id: 'ahorro', texto: 'Ahorro', icono: '🐷' },
  { id: 'fijos', texto: 'Fijos', icono: '🔁' },
  { id: 'ajustes', texto: 'Ajustes', icono: '⚙️' },
]

export default function App() {
  const ajustes = useLiveQuery(async () => (await leerAjustes()) ?? false)
  const movs = useLiveQuery(() => db.movs.toArray()) ?? []
  const fijos = useLiveQuery(() => db.fijos.toArray()) ?? []
  const [pestana, setPestana] = useState<Pestana>('mes')
  const [apuntando, setApuntando] = useState(false)
  const [quien, setQuien] = useState<Quien>(() => (localStorage.getItem('quien') as Quien) || 'a')
  const elegirQuien = (q: Quien) => { localStorage.setItem('quien', q); setQuien(q) }

  // Al abrir (y cuando cambian los fijos): apuntar lo que ya toca este mes
  const nFijos = fijos.length
  useEffect(() => {
    if (!ajustes) return
    apuntarFijos().then((n) => n > 0 && avisar(n === 1 ? 'He apuntado 1 fijo de este mes' : `He apuntado ${n} fijos de este mes`))
  }, [ajustes === false || ajustes === undefined, nFijos]) // eslint-disable-line react-hooks/exhaustive-deps

  if (ajustes === undefined) return null
  if (ajustes === false) return <Bienvenida />
  return (
    <div className="mx-auto min-h-dvh max-w-md px-3 pb-32 pt-[calc(0.75rem+env(safe-area-inset-top))]">
      {pestana === 'mes' && <Mes movs={movs} ajustes={ajustes} quien={quien} />}
      {pestana === 'ahorro' && <Ahorro movs={movs} ajustes={ajustes} />}
      {pestana === 'fijos' && <Fijos fijos={fijos} ajustes={ajustes} quien={quien} />}
      {pestana === 'ajustes' && <Ajustes ajustes={ajustes} quien={quien} onQuien={elegirQuien} />}

      {(pestana === 'mes' || pestana === 'ahorro') && (
        <button
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-1/2 z-20 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full bg-emerald-600 text-4xl font-light text-white shadow-lg active:scale-95"
          onClick={() => setApuntando(true)}
          aria-label="Apuntar un gasto o un ingreso"
        >
          +
        </button>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-neutral-800 dark:bg-neutral-900/95" aria-label="Secciones">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {BARRA.map((b) => (
            <button key={b.id} aria-current={pestana === b.id ? 'page' : undefined} onClick={() => setPestana(b.id)} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${pestana === b.id ? 'text-emerald-700 dark:text-emerald-400' : 'tenue'}`}>
              <span className="text-lg" aria-hidden>{b.icono}</span>
              {b.texto}
            </button>
          ))}
        </div>
      </nav>
      {apuntando && <HojaMovimiento ajustes={ajustes} quien={quien} onCerrar={() => setApuntando(false)} />}
      <Avisos />
    </div>
  )
}

function Bienvenida() {
  const [a, setA] = useState<TAjustes>(AJUSTES_INICIALES)
  const listo = a.nombres.a.trim() !== ''
  return (
    <div className="mx-auto min-h-dvh max-w-md px-3 pb-10 pt-[calc(1.5rem+env(safe-area-inset-top))]">
      <header className="mb-5 px-1">
        <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">Nuestras cuentas</p>
        <h1 className="text-2xl font-extrabold leading-tight">Vamos a poner orden en el dinero de casa</h1>
        <p className="tenue mt-1 text-sm">Tres datos para empezar. Todo se puede cambiar luego en Ajustes y se queda en este móvil.</p>
      </header>
      <FormularioAjustes valor={a} onCambio={setA} />
      <button className="btn-primario mt-5 !min-h-14 w-full text-base" disabled={!listo} onClick={() => guardarAjustes(a)}>Empezar</button>
      {!listo && <p className="tenue mt-2 text-center text-xs">Pon al menos tu nombre para continuar.</p>}
    </div>
  )
}
