import { Check, GripVertical, LayoutGrid, Minus, Plus } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ES_DEMO } from '../lib/demo'
import { Hoja } from './ui'

export interface Pieza {
  id: string
  titulo: string
  /** Para la lista de widgets: qué enseña */
  desc: string
  /** null: no hay nada que enseñar ahora (por ejemplo, sin datos) */
  el: ReactNode | null
  /** Un widget nuevo (se añade desde «Widgets») */
  widget?: boolean
}

interface Guardado { orden: string[]; quitados: string[]; puestos: string[] }

function leer(clave: string): Guardado {
  try {
    const g = JSON.parse(localStorage.getItem(clave) ?? '')
    if (g && Array.isArray(g.orden)) return { orden: g.orden, quitados: g.quitados ?? [], puestos: g.puestos ?? [] }
  } catch { /* nada guardado */ }
  return { orden: [], quitados: [], puestos: [] }
}

/** Orden final: lo guardado primero y lo que no estaba, en su sitio de siempre */
export function ordenar(ids: string[], guardado: string[]): string[] {
  const conocidos = guardado.filter((id) => ids.includes(id))
  const nuevos = ids.filter((id) => !conocidos.includes(id))
  const out = [...conocidos]
  for (const id of nuevos) {
    // Detrás del que tenía delante en el orden de siempre
    const i = ids.indexOf(id)
    const previo = [...ids.slice(0, i)].reverse().find((x) => out.includes(x))
    out.splice(previo ? out.indexOf(previo) + 1 : 0, 0, id)
  }
  return out
}

/**
 * Tarjetas que se pueden ordenar y quitar, como la pantalla de inicio del iPhone:
 * se mantiene pulsada una, se arrastra a su sitio y se toca «Hecho». Con «Widgets» se añaden más.
 */
export function Tablero(props: { clave: string; piezas: Pieza[]; arriba?: ReactNode }) {
  const ids = props.piezas.map((p) => p.id)
  const [g, setG] = useState<Guardado>(() => leer(props.clave))
  const [editando, setEditando] = useState(false)
  const [arrastra, setArrastra] = useState<string | null>(null)
  const [galeria, setGaleria] = useState(false)
  const lista = useRef<HTMLDivElement>(null)
  const pulsar = useRef<{ t: number; x: number; y: number; id: string } | null>(null)
  /** Altura del dedo al coger una tarjeta: al pasar a ordenar, su fila se pone justo debajo */
  const dedo = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (!editando || dedo.current == null || !arrastra) return
    const fila = lista.current?.querySelector<HTMLElement>(`[data-fila-tablero="${arrastra}"]`)
    if (fila) { const r = fila.getBoundingClientRect(); window.scrollBy(0, r.top + r.height / 2 - dedo.current) }
    dedo.current = null
  }, [editando, arrastra])
  const orden = ordenar(ids, g.orden)
  const visible = (p: Pieza) => (p.widget ? g.puestos.includes(p.id) : !g.quitados.includes(p.id))
  const por = new Map(props.piezas.map((p) => [p.id, p]))
  const enUso = orden.map((id) => por.get(id)!).filter(visible)

  const guardar = (n: Guardado) => {
    setG(n)
    if (!ES_DEMO) localStorage.setItem(props.clave, JSON.stringify(n))
  }
  const quitar = (p: Pieza) => guardar(p.widget ? { ...g, puestos: g.puestos.filter((x) => x !== p.id) } : { ...g, quitados: [...g.quitados, p.id] })
  const poner = (p: Pieza) => {
    // Lo que se añade sale arriba del todo, para verlo nada más añadirlo
    const n = p.widget ? { ...g, puestos: [...g.puestos, p.id] } : { ...g, quitados: g.quitados.filter((x) => x !== p.id) }
    guardar({ ...n, orden: [p.id, ...orden.filter((x) => x !== p.id)] })
  }

  // Mantener pulsado: a los 0,45 s se pasa a ordenar con esa tarjeta ya cogida
  const alTocar = (id: string) => (e: React.TouchEvent) => {
    const t = e.touches[0]
    const p = { t: window.setTimeout(() => { dedo.current = t.clientY; setEditando(true); setArrastra(id); pulsar.current = null; navigator.vibrate?.(15) }, 450), x: t.clientX, y: t.clientY, id }
    pulsar.current = p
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
      // Si el dedo llega arriba o abajo de la pantalla, se va moviendo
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

  const botones = (
    <div className="grid grid-cols-2 gap-2">
      <button className="flex items-center justify-center gap-1.5 rounded-2xl bg-white py-2.5 text-[14px] font-semibold text-petroleo" onClick={() => setGaleria(true)} data-abrir-widgets><LayoutGrid size={17} /> Widgets</button>
      <button className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-[14px] font-semibold ${editando ? 'bg-sube text-white' : 'bg-white text-petroleo'}`} onClick={() => { setEditando(!editando); setArrastra(null) }} data-ordenar>{editando ? <><Check size={17} /> Hecho</> : <><GripVertical size={17} /> Ordenar</>}</button>
    </div>
  )

  return (
    <>
      {props.arriba}
      {botones}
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
              <span className="min-w-0 flex-1"><b className="block truncate text-[15px]">{p.titulo}</b>{!p.el && <span className="block text-xs text-apagado">Ahora no tiene nada que enseñar</span>}</span>
              {/* Desde el asa se coge al momento; desde el resto de la fila, manteniendo pulsado (así se puede desplazar la lista) */}
              <span className="-my-3.5 -mr-3 grid w-14 flex-none place-items-center self-stretch text-apagado" style={{ touchAction: 'none' }} onTouchStart={(e) => { e.stopPropagation(); setArrastra(p.id) }} data-asa={p.id}><GripVertical size={22} /></span>
            </div>
          ))}
          {!enUso.length && <p className="nota px-1">No hay ninguna tarjeta. Añade alguna desde Widgets.</p>}
        </div>
      ) : (
        enUso.filter((p) => p.el).map((p) => (
          <div key={p.id} data-pieza={p.id} className="select-none" style={{ WebkitTouchCallout: 'none' }} onTouchStart={alTocar(p.id)} onTouchMove={alMover} onTouchEnd={cancelar} onTouchCancel={cancelar} onContextMenu={(e) => e.preventDefault()}>
            {p.el}
          </div>
        ))
      )}
      {galeria && (
        <Hoja titulo="Widgets" onCerrar={() => setGaleria(false)} alta>
          <div className="flex flex-col gap-2.5" data-galeria>
            <p className="nota px-1">Añade los que te sirvan y quita los que no. Luego mantén pulsado cualquiera para cambiarlo de sitio.</p>
            {[...props.piezas].sort((a, b) => Number(!!b.widget) - Number(!!a.widget)).map((p) => {
              const on = visible(p)
              return (
                <div key={p.id} className="flex items-center gap-3 rounded-[18px] bg-white px-3.5 py-3" data-widget={p.id} data-puesto={on ? '1' : '0'}>
                  <span className="min-w-0 flex-1">
                    <b className="block text-[15px]">{p.titulo}{p.widget && <span className="ml-1.5 rounded-full bg-sube/10 px-1.5 py-0.5 text-[10.5px] font-bold text-sube">NUEVO</span>}</b>
                    <span className="block text-[12.5px] leading-snug text-tinta2">{p.desc}</span>
                  </span>
                  <button className={`grid h-9 w-9 flex-none place-items-center rounded-full ${on ? 'bg-baja/10 text-baja' : 'bg-sube text-white'}`} onClick={() => (on ? quitar(p) : poner(p))} aria-label={on ? `Quitar ${p.titulo}` : `Añadir ${p.titulo}`}>{on ? <Minus size={18} strokeWidth={3} /> : <Plus size={18} strokeWidth={3} />}</button>
                </div>
              )
            })}
          </div>
        </Hoja>
      )}
    </>
  )
}
