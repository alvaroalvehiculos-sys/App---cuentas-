import { Lateral, FranjaDemo, Marca } from './components/Navegacion'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChartPie, CreditCard, Flag, House, Info, List, PiggyBank, Plus, TrendingDown } from 'lucide-react'
import { flushSync } from 'react-dom'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import HojaMov from './components/HojaMov'
import { FormNube } from './components/Nube'
import { Avisos } from './components/ui'
import type { Ui, Vista } from './ctx'
import { db, guardarConfig, importarArchivo, leerConfig } from './db'
import { sincronizar } from './lib/nube'
import { hayNube } from './lib/nube-config'
import { ES_DEMO } from './lib/demo'
import { hayPin, pinCorrecto } from './lib/seguro'
import { configInicial } from './lib/config'
import { hoyISO, mesDe, parseImporte } from './lib/fmt'
import Ahorro from './pages/Ahorro'
import Ajustes from './pages/Ajustes'
import HojaTraspaso from './components/HojaTraspaso'
import Deudas from './pages/Deudas'
import Inicio from './pages/Inicio'
import InfoPagina from './pages/Info'
import Movimientos from './pages/Movimientos'
import Plan from './pages/Plan'
import Presupuesto from './pages/Presupuesto'
import Resumen from './pages/Resumen'
import type { Datos } from './types'

/** «Gastos» reúne movimientos, presupuesto, resumen y las franjas Info y Plan. */
const GASTOS: Vista[] = ['movimientos', 'presupuesto', 'resumen', 'info', 'plan']
const ABAJO: { id: Vista; texto: string; icono: typeof House; de: Vista[] }[] = [
  { id: 'inicio', texto: 'Inicio', icono: House, de: ['inicio', 'ajustes'] },
  { id: 'movimientos', texto: 'Gastos', icono: List, de: GASTOS },
  { id: 'ahorro', texto: 'Ahorro', icono: PiggyBank, de: ['ahorro'] },
  { id: 'deudas', texto: 'Deudas', icono: TrendingDown, de: ['deudas'] },
]
/** Orden de las páginas al deslizar de lado */
const BARRA: { id: Vista; texto: string; icono: typeof House }[] = [
  { id: 'inicio', texto: 'Inicio', icono: House },
  { id: 'ahorro', texto: 'Ahorro', icono: PiggyBank },
  { id: 'deudas', texto: 'Deudas', icono: TrendingDown },
  { id: 'movimientos', texto: 'Movimientos', icono: List },
  { id: 'presupuesto', texto: 'Presupuesto', icono: CreditCard },
  { id: 'resumen', texto: 'Resumen', icono: ChartPie },
  { id: 'info', texto: 'Info', icono: Info },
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
  const [cerrada, setCerrada] = useState(hayPin)
  // Pasar de pestaña deslizando: la de al lado se pinta mientras se arrastra
  const pista = useRef<HTMLDivElement>(null)
  const gesto = useRef<{ x: number; y: number; t: number; modo: 'h' | null; dx: number } | null>(null)
  const [enGastos, setEnGastos] = useState<Vista>('movimientos')
  useEffect(() => { if (GASTOS.includes(vista)) setEnGastos(vista) }, [vista])
  const alturas = useRef<Partial<Record<Vista, number>>>({})
  const destino = useRef(0)
  useLayoutEffect(() => { window.scrollTo(0, destino.current); destino.current = 0 }, [vista])
  const [vecina, setVecina] = useState<{ v: Vista; lado: 1 | -1; top: number } | null>(null)

  // Con PIN: se vuelve a bloquear si la app pasa más de dos minutos en segundo plano
  useEffect(() => {
    let salio = 0
    const ver = () => {
      if (document.hidden) salio = Date.now()
      else if (salio && Date.now() - salio > 120000 && hayPin()) setCerrada(true)
    }
    document.addEventListener('visibilitychange', ver)
    return () => document.removeEventListener('visibilitychange', ver)
  }, [])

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

  // Compartido: se pone al día al abrir, al volver a la app, cada 20 segundos y poco después de cada cambio
  useEffect(() => {
    if (!hayNube()) return
    const ver = () => { if (!document.hidden) void sincronizar() }
    const id = setInterval(ver, 20000)
    document.addEventListener('visibilitychange', ver)
    window.addEventListener('online', ver)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', ver)
      window.removeEventListener('online', ver)
    }
  }, [])
  useEffect(() => {
    if (!hayNube() || !cfg) return
    const id = setTimeout(() => void sincronizar(), 1200)
    return () => clearTimeout(id)
  }, [cfg, movsTodos, deudasTodas])

  // La franja de la hora y la batería toma el color del fondo: oscuro en Inicio (cabecera oscura) y con el PIN
  const oscuro = cerrada
  useLayoutEffect(() => {
    const color = oscuro ? '#0d2b36' : '#f4f7f8'
    document.documentElement.style.backgroundColor = color
    document.body.style.backgroundColor = color
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', color)
  }, [oscuro, cfg])

  const d: Datos | null = useMemo(
    () => (cfg && movsTodos && deudasTodas ? (() => { const vivos = movsTodos.filter((m) => !m.borrado), traspasos = vivos.filter((m) => m.tipo === 'traspaso'); return { cfg: { ...cfg, traspasos }, movs: vivos.filter((m) => m.tipo !== 'traspaso'), traspasos, deudas: deudasTodas.filter((x) => !x.borrado).sort((a, b) => a.orden - b.orden) } })() : null),
    [cfg, movsTodos, deudasTodas],
  )
  if (cerrada) return <Candado onAbrir={() => setCerrada(false)} />
  if (cfg === undefined || !movsTodos || !deudasTodas) return null
  if (cfg === false || !d) return <Bienvenida />

  const ui: Ui = {
    hoy,
    ir: (v) => {
      // Cada pantalla recuerda por dónde ibais: al volver a ella se queda en ese punto. Tocar la que ya está abierta sube arriba.
      alturas.current[vista] = window.scrollY
      destino.current = v === vista ? 0 : alturas.current[v] ?? 0
      setHoja(null)
      if (v === vista) window.scrollTo(0, 0)
      else setVista(v)
    },
    hoja: setHoja,
    cerrar: () => setHoja(null),
    mov: (m, previo) => setHoja(m?.tipo === 'traspaso' ? <HojaTraspaso key={Date.now()} d={d} ui={ui} mov={m} /> : <HojaMov key={Date.now()} d={d} ui={ui} mov={m} previo={previo} />),
    mesVista,
    setMesVista,
    buscar: setQ,
  }
  const pagina = (v: Vista, u: Ui) => {
    const p = { d, ui: u }
    return v === 'inicio' ? <Inicio {...p} /> : v === 'movimientos' ? <Movimientos {...p} q={q} setQ={setQ} /> : v === 'presupuesto' ? <Presupuesto {...p} /> : v === 'resumen' ? <Resumen {...p} /> : v === 'plan' ? <Plan {...p} />
      : v === 'info' ? <InfoPagina {...p} /> : v === 'deudas' ? <Deudas {...p} /> : v === 'ahorro' ? <Ahorro {...p} /> : <Ajustes {...p} />
  }
  const idx = BARRA.findIndex((b) => b.id === vista)
  const alTocar = (e: React.TouchEvent) => {
    gesto.current = null
    if (window.innerWidth >= 960 || idx < 0 || hoja || e.touches.length !== 1) return
    const t = e.touches[0]
    // No en los bordes (ahí manda el gesto de «atrás» del móvil) ni sobre cosas que ya se mueven de lado
    if (t.clientX < 20 || t.clientX > window.innerWidth - 20 || (e.target as HTMLElement).closest('.overflow-x-auto, input, textarea, select, .chart-hit, [data-tablero-editando]')) return
    gesto.current = { x: t.clientX, y: t.clientY, t: Date.now(), modo: null, dx: 0 }
  }
  const alMover = (e: React.TouchEvent) => {
    const g = gesto.current, el = pista.current
    if (!g || !el) return
    // Si se acaba de coger una tarjeta para ordenarla, no se cambia de página
    if (document.querySelector('[data-tablero-editando]')) { gesto.current = null; return }
    let dx = e.touches[0].clientX - g.x
    const dy = e.touches[0].clientY - g.y
    if (!g.modo) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return
      if (Math.abs(dx) < Math.abs(dy) * 1.3) { gesto.current = null; return }
      g.modo = 'h'
    }
    const lado = dx < 0 ? 1 : -1
    const dest = BARRA[idx + lado]
    if (!dest) { dx *= 0.25; if (vecina) setVecina(null) }
    else if (!vecina || vecina.lado !== lado) setVecina({ v: dest.id, lado, top: window.scrollY })
    g.dx = dx
    el.style.transition = 'none'
    el.style.transform = `translateX(${dx}px)`
  }
  const alSoltar = () => {
    const g = gesto.current, el = pista.current
    gesto.current = null
    if (!g || g.modo !== 'h' || !el) return
    const lado = g.dx < 0 ? 1 : -1
    const dest = BARRA[idx + lado]
    const rapido = Math.abs(g.dx) > 40 && Math.abs(g.dx) / Math.max(1, Date.now() - g.t) > 0.5
    const pasa = !!dest && (Math.abs(g.dx) > window.innerWidth * 0.3 || rapido)
    el.style.transition = 'transform .22s ease-out'
    el.style.transform = pasa ? `translateX(${-lado * window.innerWidth}px)` : 'translateX(0)'
    setTimeout(() => {
      flushSync(() => {
        if (pasa) { setVista(dest.id); if (dest.id !== 'inicio') setMesVista(mesDe(hoy)) }
        setVecina(null)
      })
      el.style.transition = 'none'
      el.style.transform = ''
      if (pasa) window.scrollTo(0, 0)
    }, 230)
  }
  return (
    <div className="min-h-dvh bg-fondo shell" data-view={vista}>
      <Lateral d={d} ui={ui} vista={vista}/>
      <main className="overflow-x-clip pb-[calc(env(safe-area-inset-bottom)+104px)]">
        <div className="page-wrap">
          {ES_DEMO && <FranjaDemo ui={ui}/>}
          {GASTOS.includes(vista) && (
            <nav className="mb-3.5 grid grid-cols-3 gap-1 rounded-2xl bg-white p-1" aria-label="Dentro de Gastos" data-subgastos>
              {BARRA.filter((b) => GASTOS.includes(b.id) && b.id !== 'info' && b.id !== 'plan').map((b) => (
                <button key={b.id} aria-current={vista === b.id ? 'page' : undefined} className={`rounded-xl py-2 text-[13.5px] font-semibold ${vista === b.id ? 'bg-tinta text-white' : 'text-tinta2'}`} onClick={() => { setMesVista(mesDe(hoy)); ui.ir(b.id) }}>{b.texto}</button>
              ))}
              <button aria-current={vista === 'info' ? 'page' : undefined} className={`col-span-3 flex items-center justify-center gap-1.5 rounded-xl py-2 text-[13.5px] font-semibold ${vista === 'info' ? 'bg-petroleo text-white' : 'bg-[#e8f1f4] text-petroleo'}`} onClick={() => { setMesVista(mesDe(hoy)); ui.ir('info') }} data-tira-info>
                <Info size={16} strokeWidth={2.4} /> Info
              </button>
              <button aria-current={vista === 'plan' ? 'page' : undefined} className={`col-span-3 flex items-center justify-center gap-1.5 rounded-xl py-2 text-[13.5px] font-semibold ${vista === 'plan' ? 'bg-[#007c60] text-white' : 'bg-[#e6f4ee] text-[#007c60]'}`} onClick={() => { setMesVista(mesDe(hoy)); ui.ir('plan') }} data-tira-plan>
                <Flag size={16} strokeWidth={2.4} /> Mi plan
              </button>
            </nav>
          )}
          <div ref={pista} className="relative" style={{ touchAction: 'pan-y pinch-zoom' }} onTouchStart={alTocar} onTouchMove={alMover} onTouchEnd={alSoltar} onTouchCancel={alSoltar}>
            {pagina(vista, ui)}
            {vecina && (
              <div className="absolute w-full" style={{ top: vecina.top, left: vecina.lado * window.innerWidth }} inert aria-hidden data-vecina={vecina.v}>
                {pagina(vecina.v, { ...ui, mesVista: vecina.v === 'inicio' ? mesVista : mesDe(hoy) })}
              </div>
            )}
          </div>
        </div>
      </main>
      <nav className="bottom-tabs fixed inset-x-0 bottom-0 z-10 border-t border-linea bg-white/95 px-2.5 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur" aria-label="Secciones">
        <div className="mx-auto grid max-w-[560px] grid-cols-5">
          {ABAJO.map((b, i) => {
            const on = b.de.includes(vista)
            return (<Fragment key={b.id}>
              {i === 2 && <button className="dock-add" onClick={()=>ui.mov()} aria-label="Añadir gasto o ingreso"><Plus size={25} strokeWidth={2.5}/></button>}
              <button key={b.id} aria-current={on ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold ${on ? (b.id === 'deudas' ? 'text-[#c62828]' : 'text-tinta') : 'text-apagado'}`} onClick={() => { if (b.id !== 'inicio' && !on) setMesVista(mesDe(hoy)); ui.ir(b.id === 'movimientos' ? enGastos : b.id) }}>
                <b.icono size={22} />
                {b.texto}
              </button>
            </Fragment>)
          })}
        </div>
      </nav>
      {vista !== 'plan' && vista !== 'deudas' && (
        <button className="floating-add fixed bottom-[calc(env(safe-area-inset-bottom)+84px)] right-5 z-20 grid h-16 w-16 place-items-center rounded-full bg-petroleo text-white shadow-[0_8px_20px_#0d2b364d]" onClick={() => ui.mov()} aria-label="Añadir gasto o ingreso">
        <Plus size={28} strokeWidth={2.6} />
      </button>
      )}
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
  const [unir, setUnir] = useState(false)
  const empezar = async () => {
    const personas = [a.trim(), b.trim()].filter(Boolean)
    if (personas.some(n=>n.length>60)) return setError('Usa nombres de hasta 60 caracteres.')
    if (!personas.length) return setError('Pon al menos tu nombre.')
    const s = parseImporte(saldo)
    if (saldo.trim() && !isFinite(s)) return setError('El saldo tiene que ser una cantidad en euros.')
    await guardarConfig({ ...configInicial(), personas, ...(isFinite(s) ? { saldoInicial: s, fechaInicial: hoyISO(), saldoMomento: new Date().toISOString() } : {}) })
  }
  if (unir)
    return (
      <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col gap-4 px-[18px] pb-10 pt-[calc(env(safe-area-inset-top)+28px)]">
        <div>
          <h1 className="text-[28px] font-extrabold tracking-tight">Conectar con el otro móvil</h1>
          <p className="mt-1.5 text-[15px] leading-snug text-tinta2">Escribe el correo y la clave de la casa, los mismos que se pusieron en el otro móvil. Este se llenará con vuestras cuentas.</p>
        </div>
        <FormNube onHecho={() => undefined} />
        <button className="btn-claro" onClick={() => setUnir(false)}>Volver</button>
      </div>
    )
  return (
    <main className="welcome">
      <div className="welcome-box">
        <div className="welcome-view"><Marca/><h1>Nuestras cuentas</h1>
          <p>Organiza los gastos de casa, decide cuánto guardar y sigue vuestras metas mes a mes.</p>
        </div>
        <div className="welcome-form">
        <div><label className="etiqueta" htmlFor="ba">Tu nombre</label><input id="ba" className="campo" value={a} onChange={(e) => setA(e.target.value)} /></div>
        <div><label className="etiqueta" htmlFor="bb">Nombre de tu pareja (opcional)</label><input id="bb" className="campo" value={b} onChange={(e) => setB(e.target.value)} /></div>
        <div><label className="etiqueta" htmlFor="bs">Saldo de hoy en la cuenta conjunta (€)</label><input id="bs" className="campo num" inputMode="decimal" placeholder="Se puede poner luego" value={saldo} onChange={(e) => setSaldo(e.target.value)} /></div>
        {error && <div className="text-center text-sm font-medium text-baja" role="alert">{error}</div>}
        <button className="btn-verde" onClick={empezar}>Empezar</button>
        {hayNube() && <button className="btn-oscuro" onClick={() => setUnir(true)}>Conectar con el otro móvil</button>}
        <button className="btn-claro" onClick={() => archivo.current?.click()}>Recuperar una copia</button>
        <input ref={archivo} type="file" accept=".json,application/json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { await importarArchivo(await f.text()) } catch (x) { setError((x as Error).message) } }} />
        <p className="nota text-center">Los datos se guardan en este navegador. Guarda una copia desde Ajustes antes de cambiar de dispositivo.</p>
        <a className="enlace text-center p-1" href="?demo">Probar con datos de ejemplo</a>
        </div>
      </div>
    </main>
  )
}

function Candado({ onAbrir }: { onAbrir: () => void }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const probar = async (p: string) => {
    if (await pinCorrecto(p)) return onAbrir()
    setError('PIN incorrecto. Prueba otra vez.')
    setPin('')
  }
  const tecla = (k: string) => {
    setError('')
    if (k === 'del') return setPin(pin.slice(0, -1))
    if (pin.length < 8) setPin(pin + k)
  }
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-tinta px-6 text-center text-white">
      <h1 className="text-[28px] font-extrabold tracking-tight">Nuestras cuentas</h1>
      <p className="mt-1.5 text-sm text-[#b9cdd3]">Escribe vuestro PIN para entrar</p>
      <div className="mt-6 flex h-6 items-center gap-3" aria-label={`${pin.length} cifras escritas`}>
        {pin.length ? [...pin].map((_, i) => <i key={i} className="h-3.5 w-3.5 rounded-full bg-white" />) : <span className="text-sm text-[#8fb0b8]">· · · ·</span>}
      </div>
      <div className="mt-2 min-h-5 text-sm text-[#ff9a87]" role="alert">{error}</div>
      <div className="mt-3 grid w-full max-w-[280px] grid-cols-3 gap-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map((k) => (
          <button key={k} aria-label={k === 'del' ? 'Borrar' : k === 'ok' ? 'Entrar' : k} className={`grid h-14 place-items-center rounded-2xl text-xl font-semibold ${k === 'ok' ? 'bg-sube' : 'bg-white/10'}`} onClick={() => (k === 'ok' ? pin && void probar(pin) : tecla(k))}>
            {k === 'del' ? '⌫' : k === 'ok' ? 'Entrar' : k}
          </button>
        ))}
      </div>
    </div>
  )
}
