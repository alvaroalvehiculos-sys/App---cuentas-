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
  fija?: boolean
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
      // Una vez: la conjunta y la gráfica de Inicio se habían quedado al final; se vuelven a colocar en su sitio
      if (p === 'inicio' && !localStorage.getItem('tablero-inicio-v2')) {
        g = { ...g, orden: g.orden.filter((id) => id !== 'i-saldo' && id !== 'i-grafica') }
        localStorage.setItem('tablero-inicio-v2', '1')
        localStorage.setItem(clave(p), JSON.stringify(g))
      }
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
    // Delante de lo primero que en el orden de siempre va detrás de él (así una tarjeta nueva de arriba sale arriba);
    // si no hay nada detrás, al final de lo que va antes
    const i = ids.indexOf(id)
    const sig = ids.slice(i + 1).map((x) => out.indexOf(x)).filter((n) => n >= 0)
    const pos = sig.length ? Math.min(...sig) : ids.slice(0, i).reduce((m, x) => Math.max(m, out.indexOf(x) + 1), 0)
    out.splice(pos, 0, id)
  }
  return out
}

/** Elementos que ya hacen algo al mantenerlos pulsados o al arrastrar: ahí no se coge la tarjeta */
const PROPIO = '[data-mantener], .touch-none, input, textarea, select, .overflow-x-auto'

/**
 * Las tarjetas de una página, que se mueven como los iconos del iPhone: se mantiene pulsada una,
 * se levanta, y se arrastra por la misma página; las demás se apartan para hacerle sitio.
 * Con «Widgets» se añaden más, eligiendo en qué página va cada uno.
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
  const nodos = useRef(new Map<string, HTMLDivElement>())
  const pulsar = useRef<{ t: number; x: number; y: number } | null>(null)
  /** Dónde está el dedo, a qué altura de la tarjeta se cogió y dónde estaban las tarjetas antes de moverse */
  const dedoY = useRef(0)
  const agarre = useRef(0)
  const entrando = useRef(false)
  const antes = useRef<Map<string, number> | null>(null)

  useEffect(() => {
    const oir = (e: Event) => { if ((e as CustomEvent).detail === pagina) setG(leerPagina(pagina)) }
    window.addEventListener('tablero', oir)
    return () => window.removeEventListener('tablero', oir)
  }, [pagina])

  const orden = ordenar(ids, g.orden)
  const visible = (p: Pieza) => p.fija || (p.widget ? g.puestos.includes(p.id) : !g.quitados.includes(p.id))
  const por = new Map(todas.map((p) => [p.id, p]))
  const enUso = orden.map((id) => por.get(id)!).filter(visible)
  const mostradas = enUso.filter((p) => editando || p.el)

  const guardar = (n: Guardado) => { setG(n); guardarPagina(pagina, n) }
  const quitar = (p: Pieza) => guardar(p.widget ? { ...g, puestos: g.puestos.filter((x) => x !== p.id) } : { ...g, quitados: [...g.quitados, p.id] })
  const poner = (p: Pieza) => guardar({ ...g, quitados: g.quitados.filter((x) => x !== p.id), orden: [p.id, ...orden.filter((x) => x !== p.id)] })
  const cambiarWidget = (id: string, en: PaginaId) => {
    const actual = en === pagina ? g : leerPagina(en)
    const esta = actual.puestos.includes(id)
    const n: Guardado = esta ? { ...actual, puestos: actual.puestos.filter((x) => x !== id) } : { ...actual, puestos: [...actual.puestos, id], orden: [id, ...actual.orden.filter((x) => x !== id)] }
    if (en === pagina) guardar(n)
    else guardarPagina(en, n)
  }

  /** Altura en pantalla de una tarjeta sin contar lo que se esté moviendo */
  const arriba = (el: HTMLElement) => (lista.current?.getBoundingClientRect().top ?? 0) + el.offsetTop
  /** Coloca la tarjeta cogida justo debajo del dedo */
  const colocar = () => {
    const el = arrastra ? nodos.current.get(arrastra) : null
    if (!el) return
    el.style.transition = 'none'
    el.style.transform = `translateY(${dedoY.current - agarre.current - arriba(el)}px) scale(1.03)`
  }

  // Después de cada cambio: las tarjetas que se han apartado se deslizan a su sitio y la cogida sigue al dedo
  useLayoutEffect(() => {
    if (entrando.current && arrastra) {
      // Recién cogida: la página se desplaza para que la tarjeta quede bajo el dedo
      entrando.current = false
      const el = nodos.current.get(arrastra)
      if (el) {
        agarre.current = Math.min(agarre.current, el.offsetHeight - 24)
        window.scrollBy(0, arriba(el) - (dedoY.current - agarre.current))
      }
    }
    const previas = antes.current
    antes.current = null
    if (previas) {
      for (const [id, el] of nodos.current) {
        if (id === arrastra || !el.isConnected) continue
        const d = (previas.get(id) ?? arriba(el)) - arriba(el)
        if (!d) continue
        el.style.transition = 'none'
        el.style.transform = `translateY(${d}px)`
        void el.offsetHeight
        el.style.transition = 'transform .2s ease'
        el.style.transform = ''
      }
    }
    colocar()
  })

  const mover = (y: number) => {
    if (!arrastra) return
    dedoY.current = y
    colocar()
    const el = nodos.current.get(arrastra)
    if (!el) return
    const centro = y - agarre.current + el.offsetHeight / 2
    const otras = mostradas.filter((p) => p.id !== arrastra)
    const n = otras.filter((p) => { const o = nodos.current.get(p.id); return o && arriba(o) + o.offsetHeight / 2 < centro }).length
    const destino = otras[n]?.id
    const sin = orden.filter((id) => id !== arrastra)
    const i = destino ? sin.indexOf(destino) : sin.length
    const nuevo = [...sin.slice(0, i), arrastra, ...sin.slice(i)]
    if (nuevo.join() === orden.join()) return
    antes.current = new Map([...nodos.current].filter(([, o]) => o.isConnected).map(([id, o]) => [id, arriba(o)]))
    guardar({ ...g, orden: nuevo })
  }
  const moverRef = useRef(mover)
  moverRef.current = mover

  // Arrastrando: el dedo manda; cerca del borde de arriba o de abajo la página se va desplazando sola
  useEffect(() => {
    if (!arrastra) return
    let vivo = true
    const alMover = (e: TouchEvent) => { const y = e.touches[0]?.clientY; if (y == null) return; e.preventDefault(); moverRef.current(y) }
    const alSoltar = () => {
      const el = nodos.current.get(arrastra)
      if (el) { el.style.transition = 'transform .2s ease'; el.style.transform = '' }
      setArrastra(null)
    }
    const bucle = () => {
      if (!vivo) return
      const y = dedoY.current
      const v = y < 110 ? -Math.ceil((110 - y) / 8) : y > window.innerHeight - 160 ? Math.ceil((y - window.innerHeight + 160) / 8) : 0
      if (v) { window.scrollBy(0, v); moverRef.current(y) }
      requestAnimationFrame(bucle)
    }
    requestAnimationFrame(bucle)
    document.addEventListener('touchmove', alMover, { passive: false })
    document.addEventListener('touchend', alSoltar)
    document.addEventListener('touchcancel', alSoltar)
    return () => {
      vivo = false
      document.removeEventListener('touchmove', alMover)
      document.removeEventListener('touchend', alSoltar)
      document.removeEventListener('touchcancel', alSoltar)
    }
  }, [arrastra])

  // Mantener pulsado (0,45 s; ya ordenando, basta con un momento) para coger una tarjeta
  const alTocar = (id: string) => (e: React.TouchEvent) => {
    if (!editando && (e.target as HTMLElement).closest(PROPIO)) return
    if ((e.target as HTMLElement).closest('[data-quitar-pieza]')) return
    const t = e.touches[0]
    const el = nodos.current.get(id)
    pulsar.current = {
      t: window.setTimeout(() => {
        pulsar.current = null
        dedoY.current = t.clientY
        agarre.current = el ? t.clientY - el.getBoundingClientRect().top : 40
        if (!editando) entrando.current = true
        setEditando(true)
        setArrastra(id)
        navigator.vibrate?.(15)
      }, editando ? 180 : 450),
      x: t.clientX,
      y: t.clientY,
    }
  }
  const cancelar = () => { if (pulsar.current) { clearTimeout(pulsar.current.t); pulsar.current = null } }
  const alMoverDedo = (e: React.TouchEvent) => {
    const p = pulsar.current, t = e.touches[0]
    if (p && Math.hypot(t.clientX - p.x, t.clientY - p.y) > 8) cancelar()
  }
  const desplazar = (indice:number,paso:number) => {
    const actual = mostradas[indice], vecina = mostradas[indice+paso]
    if (!actual || !vecina) return
    const nuevo = [...orden]
    const origen = nuevo.indexOf(actual.id), destino = nuevo.indexOf(vecina.id)
    nuevo[origen]=vecina.id
    nuevo[destino]=actual.id
    guardar({...g,orden:nuevo})
    requestAnimationFrame(()=>nodos.current.get(actual.id)?.scrollIntoView({block:'nearest'}))
  }
  const terminar = () => { setEditando(false); setArrastra(null) }

  return (
    <>
      {editando && <p className="nota -mb-1 px-1" data-aviso-ordenar>Usa Subir y Bajar o mantén pulsada una tarjeta para moverla. El botón rojo la oculta.</p>}
      <div ref={lista} data-tablero={pagina} className="relative flex select-none flex-col gap-3.5" style={{ WebkitTouchCallout: 'none' }} data-tablero-editando={editando ? '' : undefined}>
        {mostradas.map((p,indice) => {
          const cogida = arrastra === p.id
          return (
            <div
              key={p.id}
              ref={(el) => { if (el) nodos.current.set(p.id, el); else nodos.current.delete(p.id) }}
              data-pieza={p.id}
              className={`relative ${cogida ? 'z-30' : ''}`}
              onTouchStart={alTocar(p.id)}
              onTouchMove={alMoverDedo}
              onTouchEnd={cancelar}
              onTouchCancel={cancelar}
              onContextMenu={editando ? (e) => e.preventDefault() : undefined}
            >
              {editando && <div className="order-tools" data-quitar-pieza="">
                <b>{p.titulo}</b>
                <button disabled={!indice} aria-label={'Subir '+p.titulo} onClick={()=>desplazar(indice,-1)}>Subir</button>
                <button disabled={indice===mostradas.length-1} aria-label={'Bajar '+p.titulo} onClick={()=>desplazar(indice,1)}>Bajar</button>
              </div>}
              {/* La misma estructura con y sin ordenar: si cambiara, el dedo perdería la tarjeta al cogerla */}
              <div className={`relative ${editando ? (cogida ? 'rounded-[22px] shadow-[0_18px_40px_#0d2b3659]' : 'animar-temblar') : ''}`}>
                <div inert={editando} className={editando ? 'pointer-events-none relative max-h-[230px] overflow-hidden rounded-[22px]' : 'relative'}>
                  <div className="flex flex-col gap-3.5">{p.el ?? <div className="tarjeta text-[14px] text-apagado"><b className="text-tinta">{p.titulo}</b> · ahora no tiene nada que enseñar</div>}</div>
                  {editando && <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-fondo to-transparent" />}
                </div>
                {editando && !p.fija && <button className="absolute -left-1.5 -top-1.5 z-10 grid h-8 w-8 place-items-center rounded-full bg-baja text-white shadow-md" aria-label={`Quitar ${p.titulo}`} onClick={() => quitar(p)} data-quitar-pieza={p.id}><Minus size={18} strokeWidth={3} /></button>}
              </div>
            </div>
          )
        })}
        {editando && !mostradas.length && <p className="nota px-1">No hay ninguna tarjeta. Añade alguna desde Widgets.</p>}
      </div>
      <div className="mt-1 grid grid-cols-2 gap-2" data-botones-tablero={pagina}>
        <button className="flex items-center justify-center gap-1.5 rounded-2xl bg-white py-2.5 text-[14px] font-semibold text-petroleo" onClick={() => setGaleria(true)} data-abrir-widgets><LayoutGrid size={17} /> Widgets</button>
        <button className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-[14px] font-semibold ${editando ? 'bg-sube text-white' : 'bg-white text-petroleo'}`} onClick={() => (editando ? terminar() : setEditando(true))} data-ordenar>{editando ? <><Check size={17} /> Hecho</> : <><GripVertical size={17} /> Ordenar</>}</button>
      </div>
      {editando && (
        <button className="fixed bottom-[calc(env(safe-area-inset-bottom)+86px)] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-sube px-6 py-3 text-[15px] font-bold text-white shadow-[0_8px_20px_#0f9f7766]" onClick={terminar} data-hecho-flotante><Check size={18} strokeWidth={3} /> Hecho</button>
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
