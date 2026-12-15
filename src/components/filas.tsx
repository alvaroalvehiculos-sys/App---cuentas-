import { ArrowLeftRight, Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { ES_DEMO } from '../lib/demo'
import type { Props } from '../ctx'
import { esConj } from '../lib/calc'
import { nombrePago } from '../lib/config'
import { eur, fechaCorta, mesLargo, moverMes } from '../lib/fmt'
import type { Mov } from '../types'
import { IconoCat } from './ui'

export function FilaMov({ d, ui, m, conFecha }: Props & { m: Mov; conFecha?: boolean }) {
  if (m.tipo === 'traspaso') {
    return (
      <button className="flex w-full items-center gap-3 border-linea py-2.5 text-left [&+&]:border-t" onClick={() => ui.mov(m)} data-traspaso>
        <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[14px] bg-fondo text-tinta2"><ArrowLeftRight size={19} /></span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{nombrePago(d.cfg, m.pago)} → {nombrePago(d.cfg, m.a)}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-apagado"><span>{[conFecha ? fechaCorta(m.fecha) : null, 'Traspaso', m.concepto].filter(Boolean).join(' · ')}</span>{m.noSaldo && <Etiqueta>Hecho</Etiqueta>}</div>
        </div>
        <div className="num whitespace-nowrap text-[15px] font-bold text-tinta2">{eur(m.importe)}</div>
      </button>
    )
  }
  const g = m.tipo === 'gasto'
  const meta = [conFecha ? fechaCorta(m.fecha) : null, m.concepto ? m.categoria : null, m.quien].filter(Boolean).join(' · ')
  return (
    <button className="flex w-full items-center gap-3 border-linea py-2.5 text-left [&+&]:border-t" onClick={() => ui.mov(m)} data-mov>
      <IconoCat cfg={d.cfg} cat={m.categoria} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold">{m.concepto || m.categoria}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-apagado">
          <span>{meta}</span>
          {(!esConj(m.pago) || m.pago === 'efectivo') && <Etiqueta>{nombrePago(d.cfg, m.pago)}</Etiqueta>}
          {m.noSaldo && <Etiqueta>{m.tipo === 'ingreso' ? 'Cobrado' : 'Pagado'}</Etiqueta>}
        </div>
      </div>
      <div className={`num whitespace-nowrap text-[15px] font-bold ${g ? 'text-baja' : 'text-sube'}`}>{g ? '−' : '+'}{eur(m.importe)}</div>
    </button>
  )
}
export const Etiqueta = (p: { children: React.ReactNode }) => (
  <span className="rounded-md bg-aviso/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-aviso">{p.children}</span>
)
export const Hecho = (p: { children: React.ReactNode }) => (
  <span className="flex items-center gap-0.5 text-xs font-bold text-sube"><Check size={14} strokeWidth={3} />{p.children}</span>
)

export function BarraMes({ ui }: Pick<Props, 'ui'>) {
  return (
    <div className="flex items-center justify-between rounded-2xl bg-white p-1.5">
      <button className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-fondo" onClick={() => ui.setMesVista(moverMes(ui.mesVista, -1))} aria-label="Mes anterior"><ChevronLeft size={20} /></button>
      <b className="text-[15px]">{mesLargo(ui.mesVista)}</b>
      <button className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-fondo" onClick={() => ui.setMesVista(moverMes(ui.mesVista, 1))} aria-label="Mes siguiente"><ChevronRight size={20} /></button>
    </div>
  )
}

export function Cabecera(props: { sobre: string; titulo: string; derecha?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <div>
        <div className="text-[13px] font-medium text-apagado">{props.sobre}</div>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight">{props.titulo}</h1>
      </div>
      {props.derecha}
    </div>
  )
}
export function TituloTarjeta(props: { children: React.ReactNode; derecha?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-base font-bold tracking-tight">{props.children}</h2>
      {props.derecha}
    </div>
  )
}
const TONOS = { bien: 'bg-sube/10 text-sube', ojo: 'bg-aviso/10 text-aviso', mal: 'bg-baja/10 text-baja' }
export const Pildora = (p: { tono: keyof typeof TONOS; children: React.ReactNode }) => <span className={`pildora ${TONOS[p.tono]}`}>{p.children}</span>

/** Tarjeta que se abre y se cierra tocando el título. Recuerda cómo la dejaste. */
export function Plegable(props: { id: string; titulo: React.ReactNode; resumen?: React.ReactNode; derecha?: React.ReactNode; abierta?: boolean; children: React.ReactNode }) {
  const [on, setOn] = useState(() => (localStorage.getItem('pl-' + props.id) ?? (props.abierta ? '1' : '0')) === '1')
  const cambiar = () => { if (!ES_DEMO) localStorage.setItem('pl-' + props.id, on ? '0' : '1'); setOn(!on) }
  return (
    <div className="tarjeta" data-plegable={props.id}>
      <div className={`flex items-center justify-between gap-2 ${on ? 'mb-3' : ''}`}>
        <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={cambiar} aria-expanded={on}>
          <span className="min-w-0 flex-1">
            <h2 className="text-base font-bold tracking-tight">{props.titulo}</h2>
            {!on && props.resumen && <span className="mt-0.5 block text-[13px] leading-snug text-tinta2">{props.resumen}</span>}
          </span>
          {!on && <ChevronDown size={20} className="flex-none text-apagado" />}
        </button>
        {on && props.derecha}
        {on && <button className="grid h-8 w-8 flex-none place-items-center rounded-full bg-fondo text-apagado" onClick={cambiar} aria-label="Plegar"><ChevronDown size={18} className="rotate-180" /></button>}
      </div>
      {on && props.children}
    </div>
  )
}
