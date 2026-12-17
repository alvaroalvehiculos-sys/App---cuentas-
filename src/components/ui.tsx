import {
  Baby, Briefcase, Building2, Bus, CalendarCheck, Car, CarFront, Cat, Coins, Dog, Dumbbell, Fuel, Gift, GraduationCap, HandHeart, Handshake, HeartPulse, House,
  Landmark, Pencil, PiggyBank, Pill, Plane, Receipt, Scissors, Shapes, ShieldCheck, Shirt, ShoppingCart, Smartphone, Sparkles, Tv, Undo2, Utensils, Wifi, Zap, X, createLucideIcon, type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { deshacer, seriePasos } from '../db'
import { catDe } from '../lib/config'
import type { Config } from '../types'

// Dibujos propios, con el mismo trazo que los demás
// Un dedo con la uña pintada y el pincel
const Unas = createLucideIcon('unas', [
  ['path', { d: 'M4 22V12a5 5 0 0 1 10 0v10', key: 'a' }],
  ['path', { d: 'M7 16.500V12a2 2 0 0 1 4 0v4.500z', fill: 'currentColor', key: 'b' }],
  ['path', { d: 'M21.500 2.500l-3 3', key: 'c' }],
  ['path', { d: 'M17.300 4.300l2.400 2.400-6.200 4.800z', fill: 'currentColor', key: 'd' }],
])
// Una cara con barba frondosa
const Barba = createLucideIcon('barba', [
  ['path', { d: 'M6 9V8a6 6 0 0 1 12 0v1', key: 'a' }],
  ['path', { d: 'M5.300 8.500c-1.800.6-2.800 2.300-2.800 4.500 0 1.500.5 2.500 1 3.500 0 1.700.9 2.800 2.200 3.300.9 1.300 2 2 3.300 2 .9.700 1.900.700 3 .700s2.100 0 3-.700c1.300 0 2.400-.700 3.300-2 1.300-.5 2.200-1.600 2.200-3.300.5-1 1-2 1-3.500 0-2.200-1-3.900-2.800-4.500-.5 1.700-1.900 2.800-3.700 2.800-.8 0-1.500.2-2 .7-.5-.5-1.200-.7-2-.7-1.800 0-3.200-1.100-3.700-2.800zM9.300 14.300h5.400a2.700 1.700 0 0 1-5.400 0z', fill: 'currentColor', stroke: 'none', fillRule: 'evenodd', key: 'b' }],
  ['path', { d: 'M10 6.500h.01M14 6.500h.01', key: 'c' }],
])

export const ICONOS: Record<string, LucideIcon> = {
  'shopping-cart': ShoppingCart, fuel: Fuel, utensils: Utensils, shirt: Shirt, dog: Dog, cat: Cat, baby: Baby, 'heart-pulse': HeartPulse, pill: Pill, gift: Gift,
  handshake: Handshake, shapes: Shapes, 'building-2': Building2, house: House, car: Car, bus: Bus, plane: Plane, zap: Zap, wifi: Wifi, sparkles: Sparkles, dumbbell: Dumbbell,
  'shield-check': ShieldCheck, receipt: Receipt, tv: Tv, landmark: Landmark, smartphone: Smartphone, 'piggy-bank': PiggyBank, 'graduation-cap': GraduationCap,
  briefcase: Briefcase, 'car-front': CarFront, 'hand-heart': HandHeart, 'undo-2': Undo2, coins: Coins, 'calendar-check': CalendarCheck,
  tijeras: Scissors, unas: Unas, barba: Barba,
}

export function Icono(props: { ic: string; c: string; t?: number }) {
  const I = ICONOS[props.ic] ?? Shapes
  const t = props.t ?? 42
  return (
    <span className="grid flex-none place-items-center rounded-[14px]" style={{ width: t, height: t, background: props.c + '1f', color: props.c }}>
      <I size={Math.round(t * 0.48)} strokeWidth={2} />
    </span>
  )
}
export function IconoCat(props: { cfg: Config; cat: string; t?: number }) {
  const c = catDe(props.cfg, props.cat)
  return <Icono ic={c.ic} c={c.c} t={props.t} />
}

/** Hoja inferior modal */
export function Hoja(props: { titulo: string; onCerrar: () => void; children: ReactNode; alta?: boolean; /** Botón a la izquierda del título (por ejemplo, el lápiz de editar) */ accion?: ReactNode }) {
  const hoja = useRef<HTMLDivElement>(null)
  const cerrar = useRef(props.onCerrar)
  cerrar.current = props.onCerrar
  useEffect(() => {
    const origen = document.activeElement as HTMLElement | null
    const modal = hoja.current
    if (!modal) return
    const tecla = (e: KeyboardEvent) => {
      if (document.querySelectorAll('[role=dialog]').item(document.querySelectorAll('[role=dialog]').length - 1) !== modal) return
      if (e.key === 'Escape') { e.preventDefault(); cerrar.current(); return }
      if (e.key !== 'Tab') return
      const focos = Array.from(modal.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input:not(:disabled),select,textarea,[tabindex="0"]')).filter(elemento => elemento.getClientRects().length)
      const primero = focos[0], ultimo = focos.at(-1)
      if (e.shiftKey && (document.activeElement===primero || document.activeElement===modal)) { e.preventDefault(); ultimo?.focus() }
      else if (!e.shiftKey && document.activeElement===ultimo) { e.preventDefault(); primero?.focus() }
    }
    if (!modal.contains(document.activeElement)) modal.focus({ preventScroll:true })
    document.addEventListener('keydown',tecla)
    const previo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown',tecla)
      document.body.style.overflow = previo
      origen?.focus({preventScroll:true})
    }
  }, [])
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-tinta/35" onClick={props.onCerrar}>
      <div
        role="dialog" ref={hoja} tabIndex={-1} aria-modal="true"
        aria-label={props.titulo}
        className={`animar-subir flex w-full max-w-[560px] flex-col overflow-y-auto rounded-t-[26px] bg-fondo px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] ${props.alta ? 'h-[calc(100dvh-env(safe-area-inset-top)-24px)]' : 'max-h-[92dvh]'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center gap-2.5 bg-fondo pb-2.5 pt-3.5">
          {props.accion ?? <span className="w-[38px]" />}
          <h3 className="flex-1 text-center text-[17px] font-bold">{props.titulo}</h3>
          <button className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-white" onClick={props.onCerrar} aria-label="Cerrar"><X size={20} /></button>
        </div>
        {props.children}
      </div>
    </div>
  )
}

export function avisar(texto: string) {
  window.dispatchEvent(new CustomEvent('aviso', { detail: texto }))
}
/** Aviso de abajo. Si lo último que se ha hecho se puede deshacer, trae una flecha para volver atrás; a los pocos segundos se va solo. */
export function Avisos() {
  const [aviso, setAviso] = useState<{ texto: string; atras: boolean } | null>(null)
  const vista = useRef(seriePasos())
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>
    const oir = (e: Event) => {
      const atras = seriePasos() !== vista.current
      vista.current = seriePasos()
      setAviso({ texto: (e as CustomEvent<string>).detail, atras })
      clearTimeout(id)
      id = setTimeout(() => setAviso(null), atras ? 6000 : 2400)
    }
    window.addEventListener('aviso', oir)
    return () => {
      window.removeEventListener('aviso', oir)
      clearTimeout(id)
    }
  }, [])
  if (!aviso) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+160px)] z-50 flex justify-center px-4" role="status">
      <div className="animar-subir flex items-center gap-2.5 rounded-2xl bg-tinta py-2 pl-4 pr-2 text-sm font-semibold text-white shadow-lg">
        <span className="py-0.5 pr-2">✓ {aviso.texto}</span>
        {aviso.atras && (
          <button className="pointer-events-auto flex h-9 flex-none items-center gap-1.5 rounded-xl bg-white/15 px-3 text-[13px] font-bold" onClick={async () => { const t = await deshacer(); if (t) avisar('Deshecho: ' + t) }} aria-label="Deshacer" data-deshacer>
            <Undo2 size={17} strokeWidth={2.6} />Deshacer
          </button>
        )}
      </div>
    </div>
  )
}

export function Segmentos<T extends string>(props: { opciones: { valor: T; texto: string }[]; valor: T; onCambio: (v: T) => void; etiqueta: string; columnas?: number }) {
  return (
    <div
      className="grid flex-1 gap-1 rounded-[14px] bg-[#e3eaec] p-1"
      style={{ gridTemplateColumns: `repeat(${props.columnas ?? props.opciones.length}, minmax(0, 1fr))` }}
      role="group"
      aria-label={props.etiqueta}
    >
      {props.opciones.map((o) => (
        <button
          key={o.valor}
          aria-pressed={o.valor === props.valor}
          onClick={() => props.onCambio(o.valor)}
          className={`min-h-9 truncate rounded-[11px] px-1.5 text-[13.5px] font-semibold ${o.valor === props.valor ? 'bg-white text-tinta shadow-sm' : 'text-tinta2'}`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  )
}

export function Vacio(props: { children: ReactNode }) {
  return <div className="px-2 py-6 text-center text-sm leading-normal text-apagado">{props.children}</div>
}

export function Barra(props: { p: number; color: string; fondo?: string; alto?: number; minimo?: boolean }) {
  const ancho = Math.max(props.minimo && props.p > 0 ? 3 : 0, Math.min(100, props.p * 100))
  return (
    <div className="overflow-hidden rounded-md" style={{ height: props.alto ?? 8, background: props.fondo ?? '#eef3f4' }}>
      <i className="block h-full rounded-md" style={{ width: ancho + '%', background: props.color }} />
    </div>
  )
}

// ---------- Formulario genérico en una hoja ----------
export interface CampoDef {
  k: string
  etiqueta: string
  tipo: 'clave' | 'pin' | 'texto' | 'importe' | 'mes' | 'fecha' | 'check' | 'select' | 'area' | 'color'
  opciones?: { v: string; t: string }[]
  ayuda?: string
}
export type Valores = Record<string, string | boolean>

export function HojaForm(props: {
  titulo: string
  intro?: ReactNode
  campos: CampoDef[]
  inicial: Valores
  textoGuardar?: string
  onGuardar: (v: Valores) => string | void | Promise<string | void>
  onBorrar?: () => void | Promise<void>
  textoBorrar?: string
  /** Botón secundario que no cierra la hoja (por ejemplo, abrir otra) */
  secundario?: { texto: string; accion: () => void }
  /** Lápiz arriba a la izquierda: abre la edición de lo que se está viendo */
  lapiz?: () => void
  onCerrar: () => void
}) {
  const [v, setV] = useState<Valores>(props.inicial)
  const [error, setError] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const pon = (k: string, x: string | boolean) => setV((a) => ({ ...a, [k]: x }))
  return (
    <Hoja titulo={props.titulo} onCerrar={props.onCerrar} accion={props.lapiz ? <button className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-white" onClick={props.lapiz} aria-label="Editar" data-editar><Pencil size={18} /></button> : undefined}>
      <div className="flex flex-col gap-3">
        {props.intro && <p className="nota">{props.intro}</p>}
        {props.campos.map((c) =>
          c.tipo === 'check' ? (
            <label key={c.k} className="flex items-center gap-2.5 px-0.5 text-sm text-tinta2">
              <input type="checkbox" className="h-5 w-5 accent-sube" checked={!!v[c.k]} onChange={(e) => pon(c.k, e.target.checked)} />
              {c.etiqueta}
            </label>
          ) : (
            <div key={c.k}>
              <label className="etiqueta" htmlFor={'f-' + c.k}>{c.etiqueta}</label>
              {c.tipo === 'color' ? (
                <div className="flex flex-wrap gap-2.5 pt-0.5" role="radiogroup" aria-label={c.etiqueta}>
                  {(c.opciones ?? []).map((o) => <button key={o.v} type="button" role="radio" aria-checked={v[c.k] === o.v} aria-label={'Color ' + o.t} onClick={() => pon(c.k, o.v)} className={`h-9 w-9 rounded-full border border-black/10 ${v[c.k] === o.v ? 'ring-2 ring-tinta ring-offset-2 ring-offset-fondo' : ''}`} style={{ background: o.v }} />)}
                </div>
              ) : c.tipo === 'select' ? (
                <select id={'f-' + c.k} className="campo" value={String(v[c.k] ?? '')} onChange={(e) => pon(c.k, e.target.value)}>
                  {c.opciones!.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
                </select>
              ) : c.tipo === 'area' ? (
                <textarea id={'f-' + c.k} className="campo py-3" rows={7} value={String(v[c.k] ?? '')} onChange={(e) => pon(c.k, e.target.value)} />
              ) : (
                <input
                  id={'f-' + c.k}
                  className="campo num"
                  type={c.tipo === 'clave'||c.tipo === 'pin'?'password':c.tipo === 'mes' ? 'month' : c.tipo === 'fecha' ? 'date' : 'text'}
                  inputMode={c.tipo === 'pin'?'numeric':c.tipo === 'importe' ? 'decimal' : undefined}
                  value={String(v[c.k] ?? '')}
                  onChange={(e) => pon(c.k, e.target.value)}
                />
              )}
              {c.ayuda && <p className="nota mt-1">{c.ayuda}</p>}
            </div>
          ),
        )}
        <div className="min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
        <button
          className="btn-oscuro"
          onClick={async () => {
            const e = await props.onGuardar(v)
            if (e) setError(e)
            else props.onCerrar()
          }}
        >
          {props.textoGuardar ?? 'Guardar'}
        </button>
        {props.secundario && <button className="btn-claro" onClick={props.secundario.accion}>{props.secundario.texto}</button>}
        {props.onBorrar && (
          <button
            className="btn-peligro"
            onClick={async () => {
              if (!confirmar) return setConfirmar(true)
              await props.onBorrar!()
              props.onCerrar()
            }}
          >
            {confirmar ? 'Toca otra vez para confirmar' : props.textoBorrar ?? 'Eliminar'}
          </button>
        )}
      </div>
    </Hoja>
  )
}
