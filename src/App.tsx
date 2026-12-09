import { useLiveQuery } from 'dexie-react-hooks'
import { ChartPie, CreditCard, Flag, House, List, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import HojaMov from './components/HojaMov'
import { Avisos } from './components/ui'
import type { Ui, Vista } from './ctx'
import { db, guardarConfig, importar, leerConfig } from './db'
import { configInicial } from './lib/config'
import { hoyISO, mesDe, parseImporte } from './lib/fmt'
import Ajustes from './pages/Ajustes'
import Deudas from './pages/Deudas'
import Inicio from './pages/Inicio'
import Movimientos from './pages/Movimientos'
import Plan from './pages/Plan'
import Presupuesto from './pages/Presupuesto'
import Resumen from './pages/Resumen'
import type { Datos } from './types'

const BARRA: { id: Vista; texto: string; icono: typeof House }[] = [
  { id: 'inicio', texto: 'Inicio', icono: House },
  { id: 'movimientos', texto: 'Movimientos', icono: List },
  { id: 'presupuesto', texto: 'Presupuesto', icono: CreditCard },
  { id: 'resumen', texto: 'Resumen', icono: ChartPie },
  { id: 'plan', texto: 'Plan', icono: Flag },
]

export default function App() {
  const cfg = useLiveQuery(async () => (await leerConfig()) ?? false)
  const movsTodos = useLiveQuery(() => db.movs.toArray())
  const deudasTodas = useLiveQuery(() => db.deudas.toArray())
  const [vista, setVista] = useState<Vista>('inicio')
  const [hoy, setHoy] = useState(hoyISO)
  const [mesVista, setMesVista] = useState(() => mesDe(hoyISO()))
  const [hoja, setHoja] = useState<ReactNode | null>(null)
  const [q, setQ] = useState('')
  const cuerpo = useRef<HTMLElement>(null)

  // Al cambiar de día o volver a la app, se recalcula solo
  useEffect(() => {
    const mirar = () => {
      const h = hoyISO()
      setHoy((antes) => {
        if (antes !== h) setMesVista(mesDe(h))
        return h
      })
    }
    const id = setInterval(mirar, 60000)
    document.addEventListener('visibilitychange', mirar)
    window.addEventListener('focus', mirar)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', mirar)
      window.removeEventListener('focus', mirar)
    }
  }, [])

  const d: Datos | null = useMemo(
    () => (cfg && movsTodos && deudasTodas ? { cfg, movs: movsTodos.filter((m) => !m.borrado), deudas: deudasTodas.filter((x) => !x.borrado).sort((a, b) => a.orden - b.orden) } : null),
    [cfg, movsTodos, deudasTodas],
  )
  if (cfg === undefined || !movsTodos || !deudasTodas) return null
  if (cfg === false || !d) return <Bienvenida />

  const ui: Ui = {
    hoy,
    ir: (v) => {
      setVista(v)
      setHoja(null)
      cuerpo.current?.scrollTo(0, 0)
    },
    hoja: setHoja,
    cerrar: () => setHoja(null),
    mov: (m, previo) => setHoja(<HojaMov key={Date.now()} d={d} ui={ui} mov={m} previo={previo} />),
    mesVista,
    setMesVista,
    buscar: setQ,
  }
  const p = { d, ui }
  return (
    <div className="flex h-dvh flex-col">
      <main ref={cuerpo} className="flex-1 overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+104px)] pt-[calc(env(safe-area-inset-top)+14px)]">
        <div className="mx-auto max-w-[560px] px-[18px]">
          {vista === 'inicio' && <Inicio {...p} />}
          {vista === 'movimientos' && <Movimientos {...p} q={q} setQ={setQ} />}
          {vista === 'presupuesto' && <Presupuesto {...p} />}
          {vista === 'resumen' && <Resumen {...p} />}
          {vista === 'plan' && <Plan {...p} />}
          {vista === 'deudas' && <Deudas {...p} />}
          {vista === 'ajustes' && <Ajustes {...p} />}
        </div>
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-linea bg-white/95 px-2.5 pb-[calc(env(safe-area-inset-bottom)+6px)] pt-1.5 backdrop-blur" aria-label="Secciones">
        <div className="mx-auto grid max-w-[560px] grid-cols-5">
          {BARRA.map((b) => {
            const on = b.id === vista || (b.id === 'inicio' && (vista === 'deudas' || vista === 'ajustes'))
            return (
              <button key={b.id} aria-current={on ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold ${on ? 'text-tinta' : 'text-apagado'}`} onClick={() => { if (b.id !== 'inicio') setMesVista(mesDe(hoy)); ui.ir(b.id) }}>
                <b.icono size={22} />
                {b.texto}
              </button>
            )
          })}
        </div>
      </nav>
      <button className="fixed bottom-[calc(env(safe-area-inset-bottom)+84px)] right-5 z-20 grid h-16 w-16 place-items-center rounded-full bg-petroleo text-white shadow-[0_8px_20px_#0d2b364d]" onClick={() => ui.mov()} aria-label="Añadir gasto o ingreso">
        <Plus size={28} strokeWidth={2.6} />
      </button>
      {hoja}
      <Avisos />
    </div>
  )
}

function Bienvenida() {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [saldo, setSaldo] = useState('')
  const [error, setError] = useState('')
  const archivo = useRef<HTMLInputElement>(null)
  const empezar = async () => {
    const personas = [a.trim(), b.trim()].filter(Boolean)
    if (!personas.length) return setError('Pon al menos tu nombre.')
    const s = parseImporte(saldo)
    if (saldo.trim() && !isFinite(s)) return setError('El saldo tiene que ser una cantidad en euros.')
    await guardarConfig({ ...configInicial(), personas, ...(isFinite(s) ? { saldoInicial: s, fechaInicial: hoyISO() } : {}) })
  }
  return (
    <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col gap-4 px-[18px] pb-10 pt-[calc(env(safe-area-inset-top)+28px)]">
      <div>
        <h1 className="text-[28px] font-extrabold tracking-tight">Nuestras cuentas</h1>
        <p className="mt-1.5 text-[15px] leading-snug text-tinta2">Lo que entra, lo que sale, lo que queda para gastar hoy y el camino para quitaros las deudas.</p>
      </div>
      <div className="tarjeta flex flex-col gap-3 !bg-white/0 !p-0">
        <div><label className="etiqueta" htmlFor="ba">Tu nombre</label><input id="ba" className="campo" value={a} onChange={(e) => setA(e.target.value)} /></div>
        <div><label className="etiqueta" htmlFor="bb">El de tu pareja (opcional)</label><input id="bb" className="campo" value={b} onChange={(e) => setB(e.target.value)} /></div>
        <div><label className="etiqueta" htmlFor="bs">Saldo de hoy en la cuenta conjunta (€)</label><input id="bs" className="campo num" inputMode="decimal" placeholder="Se puede poner luego" value={saldo} onChange={(e) => setSaldo(e.target.value)} /></div>
        <div className="min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
        <button className="btn-verde" onClick={empezar}>Empezar</button>
        <button className="btn-claro" onClick={() => archivo.current?.click()}>Ya tengo una copia: recuperarla</button>
        <input ref={archivo} type="file" accept=".json,application/json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { await importar(await f.text()) } catch (x) { setError((x as Error).message) } }} />
      </div>
      <p className="nota">Los datos se guardan solo en este móvil. Nadie más los ve.</p>
    </div>
  )
}
