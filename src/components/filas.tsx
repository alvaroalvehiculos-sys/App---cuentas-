import { ArrowLeftRight, Check, ChevronDown, Pencil, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { ES_DEMO } from '../lib/demo'
import type { Props } from '../ctx'
import { delMes, esConj, ordenDesc, presupuestos } from '../lib/calc'
import { nombrePago } from '../lib/config'
import { cap, eur, eurR, fechaCorta, fechaLarga, mesCorto, mesDe, mesLargo, mesNombre, moverMes } from '../lib/fmt'
import type { Mov } from '../types'
import { Hoja, IconoCat } from './ui'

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
    <button className="flex w-full items-center gap-3 border-linea py-2.5 text-left [&+&]:border-t" onClick={() => ui.hoja(<HojaDetalle key={m.id} d={d} ui={ui} m={m} />)} data-mov>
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
  const [on, setOn] = useState(() => ((ES_DEMO ? null : localStorage.getItem('pl-' + props.id)) ?? (props.abierta ? '1' : '0')) === '1')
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

/** Al tocar un movimiento: qué es y cómo va ese gasto este mes y los anteriores. Se edita con el lápiz */
export function HojaDetalle({ d, ui, m }: Props & { m: Mov }) {
  const [largo, setLargo] = useState(false)
  const g = m.tipo === 'gasto'
  const mes = mesDe(m.fecha)
  const suyos = d.movs.filter((x) => x.tipo === m.tipo && x.categoria === m.categoria)
  const delMesSuyo = delMes(suyos, mes).sort(ordenDesc)
  const total = delMesSuyo.reduce((a, x) => a + x.importe, 0)
  const pre = g ? presupuestos(d.cfg, d.movs, mes).find((x) => x.c.n === m.categoria) : null
  // Los mismos gastos con este concepto (por ejemplo, todas las veces del mismo súper)
  const igual = m.concepto.trim() ? suyos.filter((x) => x.concepto.trim().toLowerCase() === m.concepto.trim().toLowerCase()) : []
  const igualMes = delMes(igual, mes)
  const meses = Array.from({ length: largo ? 12 : 6 }, (_, i) => moverMes(mes, -i)).map((k) => ({ k, t: delMes(suyos, k).reduce((a, x) => a + x.importe, 0), n: delMes(suyos, k).length }))
  const conDatos = meses.filter((x) => x.n > 0)
  const max = Math.max(1, ...meses.map((x) => x.t))
  const media = conDatos.length ? conDatos.reduce((a, x) => a + x.t, 0) / conDatos.length : 0
  const pago = !esConj(m.pago) || m.pago === 'efectivo' ? nombrePago(d.cfg, m.pago) : 'Conjunta'
  return (
    <Hoja titulo={g ? 'Gasto' : 'Ingreso'} onCerrar={ui.cerrar} alta accion={<button className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-white" onClick={() => ui.mov(m)} aria-label="Editar" data-editar><Pencil size={18} /></button>}>
      <div className="flex flex-col gap-3" data-detalle>
        <div className="rounded-[18px] bg-white px-4 py-3.5">
          <div className="flex items-center gap-3">
            <IconoCat cfg={d.cfg} cat={m.categoria} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[16px] font-bold">{m.concepto || m.categoria}</div>
              <div className="mt-0.5 text-xs text-apagado">{[m.categoria, cap(fechaLarga(m.fechaReal ?? m.fecha))].join(' · ')}</div>
            </div>
            <div className={`num whitespace-nowrap text-[19px] font-extrabold ${g ? 'text-baja' : 'text-sube'}`}>{g ? '−' : '+'}{eur(m.importe)}</div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 border-t border-linea pt-2.5 text-[13px] text-tinta2">
            {m.quien && <span>{g ? 'Lo apuntó' : 'De'} <b className="text-tinta">{m.quien}</b></span>}
            <span>{g ? 'Pagado con' : 'Entró en'} <b className="text-tinta">{pago}</b></span>
            {m.noSaldo && <span>No movió el saldo</span>}
          </div>
        </div>

        <div className="rounded-[18px] bg-white px-4 py-3.5" data-detalle-mes>
          <div className="text-xs font-semibold text-apagado">{m.categoria} en {mesNombre(mes)}</div>
          <div className="num mt-0.5 text-[24px] font-extrabold tracking-tight">{eur(total)}</div>
          <div className="mt-0.5 text-[13px] text-tinta2">
            {delMesSuyo.length === 1 ? 'Es el único del mes' : `${delMesSuyo.length} ${g ? 'gastos' : 'ingresos'} · este es el ${Math.round((m.importe / (total || 1)) * 100)}%`}
            {pre && pre.b > 0 && (pre.sp > pre.b ? ` · os habéis pasado ${eurR(pre.sp - pre.b)} del presupuesto` : ` · quedan ${eurR(pre.b - pre.sp)} de ${eurR(pre.b)}`)}
          </div>
          {igual.length > 1 && <div className="mt-1.5 text-[13px] text-tinta2">«{m.concepto}»: <b className="text-tinta">{igualMes.length} {igualMes.length === 1 ? 'vez' : 'veces'}</b> este mes ({eur(igualMes.reduce((a, x) => a + x.importe, 0))}) y {igual.length} en total ({eur(igual.reduce((a, x) => a + x.importe, 0))}).</div>}
        </div>

        <div className="rounded-[18px] bg-white px-4 py-3.5" data-detalle-meses>
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-apagado">Mes a mes</div>
            <button className="enlace text-[13px]" onClick={() => setLargo(!largo)}>{largo ? 'Ver 6 meses' : 'Ver 12 meses'}</button>
          </div>
          <div className="mt-2 flex flex-col gap-1.5">
            {meses.map((x) => (
              <div key={x.k} className="flex items-center gap-2 text-[13px]">
                <span className="w-[52px] flex-none text-tinta2">{cap(mesCorto(x.k))}{x.k.slice(0, 4) !== mes.slice(0, 4) ? ' ' + x.k.slice(2, 4) : ''}</span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-fondo"><i className={`block h-full rounded-full ${x.k === mes ? (g ? 'bg-baja' : 'bg-sube') : 'bg-tinta/30'}`} style={{ width: (x.t / max) * 100 + '%' }} /></span>
                <span className="num w-[78px] flex-none text-right font-semibold">{x.n ? eur(x.t) : '—'}</span>
              </div>
            ))}
          </div>
          {conDatos.length > 1 && <div className="mt-2 text-[13px] text-tinta2">De media, <b className="text-tinta">{eur(media)}</b> al mes en los {conDatos.length} meses con datos.</div>}
        </div>

        {delMesSuyo.length > 1 && (
          <div className="rounded-[18px] bg-white px-4 py-1" data-detalle-lista>
            <div className="pt-2.5 text-xs font-semibold text-apagado">Todo lo de {m.categoria} en {mesNombre(mes)}</div>
            {delMesSuyo.map((x) => <FilaMov key={x.id} d={d} ui={ui} m={x} conFecha />)}
          </div>
        )}
      </div>
    </Hoja>
  )
}

/**
 * Hoja de información de un grupo de movimientos (una categoría, lo que entró, lo que salió, lo de una persona…):
 * el total del mes, cómo ha ido mes a mes y la lista. Se abre encima, así al cerrarla se sigue donde se estaba.
 */
export function HojaLista({ d, ui, titulo, filtro, mes, porCategoria, porSitio, nota, accion }: Props & { titulo: string; filtro: (m: Mov) => boolean; mes: string; porCategoria?: boolean; /** Desglose por sitio (el concepto): en qué tiendas o cosas se ha ido */ porSitio?: boolean; /** Una línea más bajo el total (por ejemplo, lo previsto) */ nota?: React.ReactNode; /** Lápiz arriba a la izquierda */ accion?: () => void }) {
  const [largo, setLargo] = useState(false)
  const [todos, setTodos] = useState(false)
  const suyos = d.movs.filter(filtro)
  const delMesSuyo = delMes(suyos, mes).sort(ordenDesc)
  const total = (l: Mov[]) => l.reduce((a, x) => a + (x.tipo === 'ingreso' ? x.importe : -x.importe), 0)
  const t = total(delMesSuyo)
  const pinta = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + eur(Math.abs(v))
  const meses = Array.from({ length: largo ? 12 : 6 }, (_, i) => moverMes(mes, -i)).map((k) => ({ k, t: total(delMes(suyos, k)), n: delMes(suyos, k).length }))
  const conDatos = meses.filter((x) => x.n > 0)
  const max = Math.max(1, ...meses.map((x) => Math.abs(x.t)))
  const media = conDatos.length ? conDatos.reduce((a, x) => a + x.t, 0) / conDatos.length : 0
  const cats = new Map<string, { v: number; tipo: Mov['tipo'] }>()
  if (porCategoria) for (const m of delMesSuyo) cats.set(m.tipo + '|' + m.categoria, { v: (cats.get(m.tipo + '|' + m.categoria)?.v ?? 0) + m.importe, tipo: m.tipo })
  const listaCats = [...cats.entries()].map(([k, x]) => ({ cat: k.split('|')[1], ...x })).sort((a, b) => b.v - a.v)
  const maxCat = Math.max(1, ...listaCats.map((x) => x.v))
  const lista = todos ? delMesSuyo : delMesSuyo.slice(0, 15)
  // Dónde: se juntan los movimientos con el mismo concepto (sin mirar mayúsculas, tildes ni números sueltos)
  const [masSitios, setMasSitios] = useState(false)
  const claveSitio = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim()
  const sitios = new Map<string, { n: string; v: number; veces: number }>()
  if (porSitio) for (const m of delMesSuyo) {
    const nombre = m.concepto.trim() || 'Sin apuntar dónde', kk = claveSitio(nombre) || nombre
    const x = sitios.get(kk) ?? { n: nombre, v: 0, veces: 0 }
    x.v += m.importe; x.veces++
    sitios.set(kk, x)
  }
  const listaSitios = [...sitios.values()].sort((a, b) => b.v - a.v)
  const maxSitio = Math.max(1, ...listaSitios.map((x) => x.v))
  const totalSitios = listaSitios.reduce((a, x) => a + x.v, 0) || 1
  return (
    <Hoja titulo={titulo} onCerrar={ui.cerrar} alta accion={accion && <button className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-white" onClick={accion} aria-label="Editar" data-editar><Pencil size={18} /></button>}>
      <div className="flex flex-col gap-3" data-hoja-lista>
        <div className="rounded-[18px] bg-white px-4 py-3.5" data-lista-total>
          <div className="text-xs font-semibold text-apagado">{cap(mesLargo(mes))}</div>
          <div className={`num mt-0.5 text-[28px] font-extrabold tracking-tight ${t > 0 ? 'text-sube' : t < 0 ? 'text-baja' : ''}`}>{pinta(t)}</div>
          <div className="mt-0.5 text-[13px] text-tinta2">
            {delMesSuyo.length === 0 ? 'Nada apuntado este mes.' : delMesSuyo.length === 1 ? 'Un solo movimiento.' : `${delMesSuyo.length} movimientos.`}
            {conDatos.length > 1 && Math.abs(media) > 0 && <> {Math.abs(t) > Math.abs(media) * 1.05 ? `${eurR(Math.abs(t) - Math.abs(media))} más que` : Math.abs(t) < Math.abs(media) * 0.95 ? `${eurR(Math.abs(media) - Math.abs(t))} menos que` : 'Más o menos como'} un mes normal ({eurR(Math.abs(media))}).</>}
          </div>
          {nota && <div className="mt-2 border-t border-linea pt-2 text-[13px] leading-snug text-tinta2" data-lista-nota>{nota}</div>}
        </div>

        {listaCats.length > 1 && (
          <div className="rounded-[18px] bg-white px-4 py-3" data-lista-cats>
            <div className="text-xs font-semibold text-apagado">Por categorías · toca una para verla</div>
            <div className="mt-1 flex flex-col">
              {listaCats.map((x) => (
                <button key={x.tipo + x.cat} className="flex w-full items-center gap-2.5 border-linea py-2 text-left [&+&]:border-t" onClick={() => ui.hoja(<HojaLista key={x.cat} d={d} ui={ui} titulo={x.cat} mes={mes} filtro={(m) => m.tipo === x.tipo && m.categoria === x.cat} />)}>
                  <IconoCat cfg={d.cfg} cat={x.cat} t={30} />
                  <span className="min-w-0 flex-1"><span className="flex items-baseline justify-between gap-2"><span className="truncate text-[14px] font-semibold">{x.cat}</span><b className={`num whitespace-nowrap text-[14px] ${x.tipo === 'ingreso' ? 'text-sube' : ''}`}>{eur(x.v)}</b></span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-fondo"><i className={`block h-full rounded-full ${x.tipo === 'ingreso' ? 'bg-sube' : 'bg-baja'}`} style={{ width: (x.v / maxCat) * 100 + '%' }} /></span></span>
                </button>
              ))}
            </div>
          </div>
        )}

        {listaSitios.length > 0 && (
          <div className="rounded-[18px] bg-white px-4 py-3" data-lista-sitios>
            <div className="text-xs font-semibold text-apagado">Dónde se ha ido en {mesNombre(mes)}</div>
            <div className="mt-1 flex flex-col">
              {(masSitios ? listaSitios : listaSitios.slice(0, 8)).map((x) => (
                <div key={x.n} className="border-linea py-2 [&+&]:border-t" data-sitio>
                  <div className="flex items-baseline justify-between gap-2"><span className="min-w-0 truncate text-[14px] font-semibold">{x.n}</span><b className="num whitespace-nowrap text-[14px]">{eur(x.v)}</b></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-fondo"><i className="block h-full rounded-full bg-baja" style={{ width: (x.v / maxSitio) * 100 + '%' }} /></div>
                  <div className="mt-1 flex justify-between text-xs text-apagado"><span>{x.veces === 1 ? '1 vez' : `${x.veces} veces`}{x.veces > 1 ? ` · ${eur(x.v / x.veces)} de media` : ''}</span><span>{Math.round((x.v / totalSitios) * 100)}%</span></div>
                </div>
              ))}
            </div>
            {listaSitios.length > 8 && <button className="mt-1 w-full rounded-[12px] bg-[#f2f5f6] py-2.5 text-[13.5px] font-semibold text-tinta2" onClick={() => setMasSitios(!masSitios)}>{masSitios ? 'Ver menos' : `Ver los ${listaSitios.length} sitios`}</button>}
          </div>
        )}

        <div className="rounded-[18px] bg-white px-4 py-3.5" data-lista-meses>
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-apagado">Mes a mes</div>
            <button className="enlace text-[13px]" onClick={() => setLargo(!largo)}>{largo ? 'Ver 6 meses' : 'Ver 12 meses'}</button>
          </div>
          <div className="mt-2 flex flex-col gap-1.5">
            {meses.map((x) => (
              <div key={x.k} className="flex items-center gap-2 text-[13px]">
                <span className="w-[52px] flex-none text-tinta2">{cap(mesCorto(x.k))}{x.k.slice(0, 4) !== mes.slice(0, 4) ? ' ' + x.k.slice(2, 4) : ''}</span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-fondo"><i className={`block h-full rounded-full ${x.k !== mes ? 'bg-tinta/30' : x.t >= 0 ? 'bg-sube' : 'bg-baja'}`} style={{ width: (Math.abs(x.t) / max) * 100 + '%' }} /></span>
                <span className="num w-[84px] flex-none text-right font-semibold">{x.n ? pinta(x.t) : '—'}</span>
              </div>
            ))}
          </div>
        </div>

        {delMesSuyo.length > 0 && (
          <div className="rounded-[18px] bg-white px-4 py-2" data-lista-movs>
            <div className="pt-1.5 text-xs font-semibold text-apagado">Los de {mesNombre(mes)}, del último al primero</div>
            {lista.map((x) => <FilaMov key={x.id} d={d} ui={ui} m={x} conFecha />)}
            {delMesSuyo.length > 15 && <button className="my-1.5 w-full rounded-[12px] bg-[#f2f5f6] py-2.5 text-[13.5px] font-semibold text-tinta2" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver los ${delMesSuyo.length}`}</button>}
          </div>
        )}
      </div>
    </Hoja>
  )
}
