import { Check, GripVertical, LayoutGrid, Minus, Plus } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Ui } from '../ctx'
import { ES_DEMO } from '../lib/demo'
import type { Datos } from '../types'
import { Hoja } from './ui'
import { catalogoWidgets } from './Widgets'

export interface Pieza {
  id: string
  titulo: string
  /** Para la lista de widgets: qué enseña */
  desc: string
  /** null: no hay nada que enseñar ahora (por ejemplo, sin datos) */
  el: ReactNode | null
  /** Un widget (se añade desde «Widgets» a la página que se quiera) */
  widget?: boolean
}

export type PaginaId = 'inicio' | 'ahorro' | 'deudas' | 'presupuesto' | 'resumen' | 'info' | 'plan'
export const PAGINAS: { id: PaginaId; texto: string }[] = [
  { id: 'inicio', texto: 'Inicio' },
  { id: 'ahorro', texto: 'Ahorro' },
  { id: 'deudas', texto: 'Deudas' },
  { id: 'presupuesto', texto: 'Presupuesto' },
  { id: 'resumen', texto: 'Resumen' },
  { id: 'info', texto: 'Info' },
  { id: 'plan', texto: 'Plan' },
]

interface Guardado { orden: string[]; quitados: string[]; puestos: string[] }

// Lo de cada página se guarda en este móvil. En el ejemplo, solo mientras está abierto.
const memoria = new Map<PaginaId, Guardado>()
const clave = (p: PaginaId) => 'tablero-' + p
export function leerPagina(p: PaginaId): Guardado {
  const m = memoria.get(p)
  if (m) return m
  let g: Guardado = { orden: [], quitados: [], puestos: [] }
  if (!ES_DEMO) {
    try {
      const x = JSON.parse(localStorage.getItem(clave(p)) ?? '')
      if (x && Array.isArray(x.orden)) g = { orden: x.orden, quitados: x.quitados ?? [], puestos: x.puestos ?? [] }
    } catch { /* nada guardado */ }
  }
  memoria.set(p, g)
  return g
}
function guardarPagina(p: PaginaId, g: Guardado) {
  memoria.set(p, g)
  if (!ES_DEMO) localStorage.setItem(clave(p), JSON.stringify(g))
  window.dispatchEvent(new CustomEvent('tablero', { detail: p }))
}

/** Orden final: lo guardado primero y lo que no estaba, en su sitio de siempre */
export function ordenar(ids: string[], guardado: string[]): string[] {
  const conocidos = guardado.filter((id) => ids.includes(id))
  const nuevos = ids.filter((id) => !conocidos.includes(id))
  const out = [...conocidos]
  for (const id of nuevos) {
    // Detrás de todo lo que en el orden de siempre va antes que él
    const i = ids.indexOf(id)
    const pos = ids.slice(0, i).reduce((m, x) => Math.max(m, out.indexOf(x) + 1), 0)
    out.splice(pos, 0, id)
  }
  return out
}

/** Elementos que ya hacen algo al mantenerlos pulsados o al arrastrar: ahí no se coge la tarjeta */
const PROPIO = '[data-mantener], .touch-none, input, textarea, select, .overflow-x-auto'

/**
 * Las tarjetas de una página, que se pueden ordenar y quitar como la pantalla de inicio del iPhone:
 * se mantiene pulsada una, se arrastra a su sitio y se toca «Hecho». Con «Widgets» se añaden más,
 * eligiendo en qué página va cada uno.
 */
export function Tablero(props: { pagina: PaginaId; d: Datos; ui: Ui; piezas: Pieza[]; k?: string }) {
  const { pagina } = props
  const widgets = catalogoWidgets(props.d, props.ui, props.k ?? props.ui.mesVista)
  const todas = [...props.piezas, ...widgets]
  // Los widgets van delante en el orden de siempre: así, el que se añade sale arriba aunque nunca se haya ordenado la página
  const ids = [...widgets, ...props.piezas].map((p) => p.id)
  const [g, setG] = useState<Guardado>(() => leerPagina(pagina))
  const [editando, setEditando] = useState(false)
  const [arrastra, setArrastra] = useState<string | null>(null)
  const [galeria, setGaleria] = useState(false)
  const lista = useRef<HTMLDivElement>(null)
  const pulsar = useRef<{ t: number; x: number; y: number } | null>(null)
  const dedo = useRef<number | null>(null)

  // Si se pone un widget en esta página desde otra, se ve al momento
  useEffect(() => {
    const oir = (e: Event) => { if ((e as CustomEvent).detail === pagina) setG(leerPagina(pagina)) }
    window.addEventListener('tablero', oir)
    return () => window.removeEventListener('tablero', oir)
  }, [pagina])

  // Al pasar a ordenar, la fila cogida se pone justo debajo del dedo
  useLayoutEffect(() => {
    if (!editando || dedo.current == null || !arrastra) return
    const fila = lista.current?.querySelector<HTMLElement>(`[data-fila-tablero="${arrastra}"]`)
    if (fila) { const r = fila.getBoundingClientRect(); window.scrollBy(0, r.top + r.height / 2 - dedo.current) }
    dedo.current = null
  }, [editando, arrastra])

  const orden = ordenar(ids, g.orden)
  const visible = (p: Pieza) => (p.widget ? g.puestos.includes(p.id) : !g.quitados.includes(p.id))
  const por = new Map(todas.map((p) => [p.id, p]))
  const enUso = orden.map((id) => por.get(id)!).filter(visible)

  const guardar = (n: Guardado) => { setG(n); guardarPagina(pagina, n) }
  const quitar = (p: Pieza) => guardar(p.widget ? { ...g, puestos: g.puestos.filter((x) => x !== p.id) } : { ...g, quitados: [...g.quitados, p.id] })
  const poner = (p: Pieza) => guardar({ ...g, quitados: g.quitados.filter((x) => x !== p.id), orden: [p.id, ...orden.filter((x) => x !== p.id)] })

  /** Pone o quita un widget en cualquier página. Lo que se pone sale arriba del todo */
  const cambiarWidget = (id: string, en: PaginaId) => {
    const actual = en === pagina ? g : leerPagina(en)
    const esta = actual.puestos.includes(id)
    const n: Guardado = esta ? { ...actual, puestos: actual.puestos.filter((x) => x !== id) } : { ...actual, puestos: [...actual.puestos, id], orden: [id, ...actual.orden.filter((x) => x !== id)] }
    if (en === pagina) guardar(n)
    else guardarPagina(en, n)
  }

  // Mantener pulsado: a los 0,45 s se pasa a ordenar con esa tarjeta ya cogida
  const alTocar = (id: string) => (e: React.TouchEvent) => {
    if ((e.target as HTMLElement).closest(PROPIO)) return
    const t = e.touches[0]
    pulsar.current = { t: window.setTimeout(() => { dedo.current = t.clientY; setEditando(true); setArrastra(id); pulsar.current = null; navigator.vibrate?.(15) }, 450), x: t.clientX, y: t.clientY }
  }
  const cancelar = () => { if (pulsar.current) { clearTimeout(pulsar.current.t); pulsar.current = null } }
  const alMover = (e: React.TouchEvent) => {
    const p = pulsar.current, t = e.touches[0]
    if (p && Math.hypot(t.clientX - p.x, t.clientY - p.y) > 10) cancelar()
  }

  // Arrastrando: la tarjeta cogida se coloca según la altura del dedo
  useEffect(() => {
    if (!arrastra) return
    const mover = (e: TouchEvent | PointerEvent) => {
      const y = 'touches' in e ? e.touches[0]?.clientY : e.clientY
      if (y == null || !lista.current) return
      e.preventDefault()
      const filas = [...lista.current.querySelectorAll<HTMLElement>('[data-fila-tablero]')].filter((f) => f.dataset.filaTablero !== arrastra)
      const antes = filas.filter((f) => { const r = f.getBoundingClientRect(); return r.top + r.height / 2 < y }).length
      const visibles = enUso.map((p) => p.id).filter((id) => id !== arrastra)
      const destino = visibles[antes]
      const sin = orden.filter((id) => id !== arrastra)
      const i = destino ? sin.indexOf(destino) : sin.length
      const nuevo = [...sin.slice(0, i), arrastra, ...sin.slice(i)]
      if (nuevo.join() !== orden.join()) guardar({ ...g, orden: nuevo })
      if (y < 90) window.scrollBy(0, -8)
      else if (y > window.innerHeight - 140) window.scrollBy(0, 8)
    }
    const soltar = () => setArrastra(null)
    document.addEventListener('touchmove', mover, { passive: false })
    document.addEventListener('pointermove', mover)
    document.addEventListener('touchend', soltar)
    document.addEventListener('touchcancel', soltar)
    document.addEventListener('pointerup', soltar)
    return () => {
      document.removeEventListener('touchmove', mover)
      document.removeEventListener('pointermove', mover)
      document.removeEventListener('touchend', soltar)
      document.removeEventListener('touchcancel', soltar)
      document.removeEventListener('pointerup', soltar)
    }
  })

  return (
    <>
      <div className="grid grid-cols-2 gap-2" data-botones-tablero={pagina}>
        <button className="flex items-center justify-center gap-1.5 rounded-2xl bg-white py-2.5 text-[14px] font-semibold text-petroleo" onClick={() => setGaleria(true)} data-abrir-widgets><LayoutGrid size={17} /> Widgets</button>
        <button className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-[14px] font-semibold ${editando ? 'bg-sube text-white' : 'bg-white text-petroleo'}`} onClick={() => { setEditando(!editando); setArrastra(null) }} data-ordenar>{editando ? <><Check size={17} /> Hecho</> : <><GripVertical size={17} /> Ordenar</>}</button>
      </div>
      {editando ? (
        <div ref={lista} className="flex select-none flex-col gap-2" style={{ WebkitTouchCallout: 'none' }} data-tablero-editando>
          <p className="nota px-1">Arrastra cada tarjeta a su sitio. Con el botón rojo la quitas; vuelve a ponerla desde <b>Widgets</b>.</p>
          {enUso.map((p) => (
            <div
              key={p.id}
              data-fila-tablero={p.id}
              className={`flex items-center gap-2.5 rounded-[18px] bg-white px-3 py-3.5 transition-transform ${arrastra === p.id ? 'z-10 scale-[1.03] shadow-[0_10px_28px_#0d2b3633] ring-2 ring-sube' : 'animar-temblar'}`}
              onTouchStart={alTocar(p.id)}
              onTouchMove={alMover}
              onTouchEnd={cancelar}
              onTouchCancel={cancelar}
              onPointerDown={(e) => { if (e.pointerType === 'mouse') setArrastra(p.id) }}
            >
              <button className="grid h-7 w-7 flex-none place-items-center rounded-full bg-baja text-white" aria-label={`Quitar ${p.titulo}`} onTouchStart={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onClick={() => quitar(p)} data-quitar-pieza={p.id}><Minus size={16} strokeWidth={3} /></button>
              <span className="min-w-0 flex-1"><b className="block truncate text-[15px]">{p.titulo}</b>{!p.el && <span className="block text-xs text-apagado">Ahora no tiene nada que enseñar</span>}{p.widget && <span className="block text-xs text-sube">Widget</span>}</span>
              <span className="-my-3.5 -mr-3 grid w-14 flex-none place-items-center self-stretch text-apagado" style={{ touchAction: 'none' }} onTouchStart={(e) => { e.stopPropagation(); setArrastra(p.id) }} data-asa={p.id}><GripVertical size={22} /></span>
            </div>
          ))}
          {!enUso.length && <p className="nota px-1">No hay ninguna tarjeta. Añade alguna desde Widgets.</p>}
        </div>
      ) : (
        enUso.filter((p) => p.el).map((p) => (
          <div key={p.id} data-pieza={p.id} className="flex select-none flex-col gap-3.5" style={{ WebkitTouchCallout: 'none' }} onTouchStart={alTocar(p.id)} onTouchMove={alMover} onTouchEnd={cancelar} onTouchCancel={cancelar}>
            {p.el}
          </div>
        ))
      )}
      {galeria && <Galeria pagina={pagina} widgets={widgets} propias={props.piezas.filter((p) => !visible(p))} poner={poner} cambiarWidget={cambiarWidget} onCerrar={() => setGaleria(false)} />}
    </>
  )
}

const nombrePagina = (p: PaginaId) => PAGINAS.find((x) => x.id === p)?.texto ?? p

function Galeria(props: { pagina: PaginaId; widgets: Pieza[]; propias: Pieza[]; poner: (p: Pieza) => void; cambiarWidget: (id: string, en: PaginaId) => void; onCerrar: () => void }) {
  const [, refrescar] = useState(0)
  const [eligiendo, setEligiendo] = useState<string | null>(null)
  useEffect(() => {
    const oir = () => refrescar((n) => n + 1)
    window.addEventListener('tablero', oir)
    return () => window.removeEventListener('tablero', oir)
  }, [])
  const dondeEsta = (id: string) => PAGINAS.filter((p) => leerPagina(p.id).puestos.includes(id)).map((p) => p.id)
  return (
    <Hoja titulo="Widgets" onCerrar={props.onCerrar} alta>
      <div className="flex flex-col gap-3" data-galeria>
        <p className="nota px-1">Así se ven con vuestros números. Toca <b>Añadir</b> y elige en qué página lo quieres (puede ir en varias). Luego mantén pulsado cualquiera para cambiarlo de sitio.</p>
        {props.propias.length > 0 && (
          <div className="rounded-[18px] bg-white px-3.5 py-2" data-quitadas>
            <div className="py-1 text-[13px] font-semibold text-tinta2">Tarjetas quitadas de {nombrePagina(props.pagina)}</div>
            {props.propias.map((p) => (
              <div key={p.id} className="flex items-center gap-2 border-linea py-2 [&+&]:border-t">
                <span className="min-w-0 flex-1"><b className="block text-[14.5px]">{p.titulo}</b><span className="block text-[12px] text-tinta2">{p.desc}</span></span>
                <button className="grid h-9 w-9 flex-none place-items-center rounded-full bg-sube text-white" onClick={() => props.poner(p)} aria-label={`Volver a poner ${p.titulo}`}><Plus size={18} strokeWidth={3} /></button>
              </div>
            ))}
          </div>
        )}
        {/* Primero los más visuales */}
        {[...props.widgets].sort((a, b) => Number(b.id.startsWith('v-')) - Number(a.id.startsWith('v-'))).map((w) => {
          const en = dondeEsta(w.id)
          const abierto = eligiendo === w.id
          return (
            <div key={w.id} className="overflow-hidden rounded-[22px] bg-white" data-widget={w.id} data-puesto={en.includes(props.pagina) ? '1' : '0'}>
              {/* La vista previa: el widget de verdad, más pequeño y sin poder tocarlo */}
              <div className="relative max-h-[210px] overflow-hidden bg-[#e3ebee] px-3 pt-3" aria-hidden inert>
                <div className="pointer-events-none pb-3" style={{ zoom: 0.85 }}>
                  {w.el ?? <div className="tarjeta text-center text-[14px] text-apagado">Saldrá cuando haya datos</div>}
                </div>
                <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#e3ebee] to-transparent" />
              </div>
              <div className="px-3.5 py-3">
                <div className="flex items-start gap-3">
                  <span className="min-w-0 flex-1"><b className="block text-[15.5px]">{w.titulo}</b><span className="block text-[12.5px] leading-snug text-tinta2">{w.desc}</span></span>
                  <button className={`flex-none rounded-full px-3.5 py-2 text-[13.5px] font-bold ${abierto ? 'bg-fondo text-tinta' : 'bg-sube text-white'}`} onClick={() => setEligiendo(abierto ? null : w.id)} data-anadir={w.id}>{abierto ? 'Listo' : en.length ? 'Cambiar' : 'Añadir'}</button>
                </div>
                {en.length > 0 && !abierto && <div className="mt-1.5 text-[12.5px] font-semibold text-sube">Puesto en: {en.map(nombrePagina).join(', ')}</div>}
                {abierto && (
                  <div className="mt-2.5" data-donde={w.id}>
                    <div className="mb-1.5 text-[13px] font-semibold">¿Dónde lo quieres?</div>
                    <div className="flex flex-wrap gap-1.5">
                      {PAGINAS.map((p) => {
                        const on = en.includes(p.id)
                        return (
                          <button key={p.id} className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-[13.5px] font-semibold ${on ? 'border-sube bg-sube text-white' : 'border-linea bg-white text-tinta2'}`} onClick={() => props.cambiarWidget(w.id, p.id)} data-pagina={p.id} aria-pressed={on}>
                            {on && <Check size={14} strokeWidth={3} />}{p.texto}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </Hoja>
  )
}
