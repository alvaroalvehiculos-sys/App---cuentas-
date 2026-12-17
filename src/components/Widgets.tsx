import { useState } from 'react'
import type { Datos } from '../types'
import type { Ui } from '../ctx'
import { estadoIngresos, presupuestos } from '../lib/calc'
import { catDe } from '../lib/config'
import { diasDelMes, eurR, fechaCorta, mesDe, mesLargo, mesNombre, moverMes } from '../lib/fmt'
import { infoEconomia } from '../lib/info'
import { loQueViene } from '../lib/vista'
import { TituloTarjeta } from './filas'
import { Barra } from './ui'
import type { Pieza } from './Tablero'

const semaforo = (p: number) => (p >= 1 ? '#e0533d' : p >= 0.8 ? '#d98a12' : '#0f9f77')

/** Widgets que se pueden añadir a Resumen. Todos se calculan con lo apuntado: cambian al momento */
export function widgetsResumen(d: Datos, ui: Ui, k: string): Pieza[] {
  const { cfg, movs, deudas } = d
  const mes = mesDe(ui.hoy)
  const esEste = k === mes
  const x = infoEconomia(cfg, deudas, movs, ui.hoy)
  const esDia = (cat: string) => { const c = catDe(cfg, cat); return !c.fx && !c.rol }
  const gastosDia = movs.filter((m) => m.tipo === 'gasto' && !m.fijo && esDia(m.categoria))

  // ---- Hoy ----
  const hoyG = gastosDia.filter((m) => m.fecha === ui.hoy).reduce((a, m) => a + m.importe, 0)
  const limite = x.diasQuedan > 0 ? Math.max(0, (x.diaQueda + hoyG) / x.diasQuedan) : 0
  const hoy = (
    <div className="tarjeta" data-w="hoy">
      <TituloTarjeta derecha={<span className="text-[12.5px] font-semibold text-apagado">{fechaCorta(ui.hoy)}</span>}>Hoy</TituloTarjeta>
      <div className="flex items-baseline justify-between gap-2">
        <b className={`num text-[32px] font-extrabold leading-none ${limite > 0 && hoyG > limite ? 'text-baja' : 'text-tinta'}`}>{eurR(hoyG)}</b>
        <span className="text-[13px] text-tinta2">de <b className="num text-tinta">{eurR(limite)}</b> para hoy</span>
      </div>
      <div className="mt-2"><Barra p={limite > 0 ? hoyG / limite : hoyG > 0 ? 1 : 0} color={semaforo(limite > 0 ? hoyG / limite : 1)} alto={10} /></div>
      <p className="mt-1.5 text-[12.5px] text-tinta2">{limite <= 0 ? 'El día a día de este mes ya está gastado.' : hoyG > limite ? `Hoy os habéis pasado ${eurR(hoyG - limite)}: mañana tocará menos.` : `Os quedan ${eurR(limite - hoyG)} hoy sin salir del presupuesto.`}</p>
    </div>
  )

  // ---- Contador de deudas ----
  const dd = x.deudas
  const pd = dd.ini > 0 ? dd.pagado / dd.ini : 0
  const contador = dd.ini > 0 ? (
    <div className="rounded-[22px] bg-gradient-to-br from-[#d32f2f] to-[#5a0d0d] p-4 text-white" data-w="deudas">
      <div className="text-[12.5px] font-semibold uppercase tracking-wide text-white/75">Contador de deudas</div>
      <b className="num mt-1 block text-[34px] font-extrabold leading-none">{eurR(dd.queda)}</b>
      <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[#7ee2c0]" style={{ width: `${Math.round(pd * 100)}%` }} /></div>
      <div className="mt-1.5 flex justify-between text-[12.5px] text-white/80"><span>{Math.round(pd * 100)}% quitado</span><span>{eurR(dd.pagado)} pagados</span></div>
      {dd.siguiente && <div className="mt-2 text-[13px] text-white/85">Ahora toca: <b className="text-white">{dd.siguiente.nombre}</b> · quedan {eurR(dd.siguiente.queda)}</div>}
    </div>
  ) : null

  // ---- Próximo cobro ----
  const ing = estadoIngresos(cfg, movs, mes)
  const dia = Number(ui.hoy.slice(8))
  const pendientes = ing.filas.filter((r) => !r.hecho && r.i.a > 0).map((r) => ({ n: r.i.n, a: Math.max(0, r.i.a - r.cobrado), dia: r.i.dia })).sort((a, b) => (a.dia ?? 99) - (b.dia ?? 99))
  const prox = pendientes[0]
  const cobro = (
    <div className="tarjeta" data-w="cobro">
      <TituloTarjeta>Próximo cobro</TituloTarjeta>
      {!prox ? <p className="text-[14px] text-tinta2">Este mes ya ha entrado todo lo previsto.</p> : (
        <>
          <div className="flex items-baseline gap-2"><b className="num text-[30px] font-extrabold leading-none text-sube">{prox.dia != null ? (prox.dia - dia <= 0 ? 'Hoy' : prox.dia - dia === 1 ? 'Mañana' : `${prox.dia - dia} días`) : eurR(prox.a)}</b>{prox.dia != null && prox.dia - dia > 1 && <span className="text-[13px] text-tinta2">para cobrar</span>}</div>
          <div className="mt-1 text-[14px]"><b>{prox.n}</b> · <span className="num">{eurR(prox.a)}</span>{prox.dia != null && <span className="text-tinta2"> · día {prox.dia}</span>}</div>
          {pendientes.length > 1 && <div className="mt-2 border-t border-linea pt-2 text-[12.5px] text-tinta2">Luego: {pendientes.slice(1, 4).map((p) => `${p.n} (${eurR(p.a)})`).join(', ')}</div>}
          {prox.dia == null && <p className="nota mt-1.5">Pon el día de cobro en Presupuesto para ver la cuenta atrás.</p>}
        </>
      )}
    </div>
  )

  // ---- Próximos recibos ----
  const lqv = loQueViene(cfg, deudas, movs, ui.hoy)
  const recibos = [...lqv.recibos].sort((a, b) => (a.dia ?? 99) - (b.dia ?? 99))
  const recibosEl = (
    <div className="tarjeta" data-w="recibos">
      <TituloTarjeta derecha={<b className="num text-[14px] text-baja">{eurR(lqv.sale)}</b>}>Recibos que faltan</TituloTarjeta>
      {!recibos.length ? <p className="text-[14px] text-tinta2">Todos los gastos fijos de {mesNombre(mes)} están pagados.</p> : (
        <div className="flex flex-col">
          {recibos.slice(0, 6).map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 border-linea py-1.5 text-[14px] [&+&]:border-t">
              <span className="min-w-0 truncate">{r.n}{r.dia != null && <span className="text-[12px] text-apagado"> · día {r.dia}</span>}</span>
              <b className="num">{eurR(r.a)}</b>
            </div>
          ))}
          {recibos.length > 6 && <div className="pt-1.5 text-[12.5px] text-apagado">Y {recibos.length - 6} más</div>}
        </div>
      )}
    </div>
  )

  // ---- Semáforo del día a día ----
  const pres = presupuestos(cfg, movs, k).filter((p) => p.b > 0).sort((a, b) => b.p - a.p)
  const semaforoEl = pres.length ? (
    <div className="tarjeta" data-w="semaforo">
      <TituloTarjeta>Semáforo del día a día</TituloTarjeta>
      <div className="grid grid-cols-2 gap-2">
        {pres.map((p) => (
          <div key={p.c.n} className="rounded-[14px] bg-fondo px-2.5 py-2">
            <div className="flex items-center gap-1.5"><i className="h-3 w-3 flex-none rounded-full" style={{ background: semaforo(p.p) }} /><span className="min-w-0 truncate text-[13px] font-semibold">{p.c.n}</span></div>
            <div className="num mt-0.5 text-[12.5px] text-tinta2"><b className="text-tinta">{eurR(p.sp)}</b> de {eurR(p.b)}</div>
          </div>
        ))}
      </div>
      <p className="nota mt-2">Verde: vais bien. Naranja: por encima del 80%. Rojo: pasado.</p>
    </div>
  ) : null

  // ---- Calendario de gastos ----
  const calendario = <Calendario d={d} ui={ui} k={k} />

  // ---- Los gastos más grandes ----
  const grandes = movs.filter((m) => m.tipo === 'gasto' && !m.fijo && m.fecha.startsWith(k)).sort((a, b) => b.importe - a.importe).slice(0, 3)
  const grandesEl = (
    <div className="tarjeta" data-w="grandes">
      <TituloTarjeta>Los 3 gastos más grandes</TituloTarjeta>
      {!grandes.length ? <p className="text-[14px] text-tinta2">Sin gastos sueltos en {mesLargo(k).toLowerCase()}.</p> : grandes.map((m, i) => (
        <button key={m.id} className="flex w-full items-center gap-2.5 border-linea py-2 text-left [&+&]:border-t" onClick={() => ui.mov(m)}>
          <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-fondo text-[13px] font-bold">{i + 1}</span>
          <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{m.concepto || m.categoria}</b><span className="block text-[12px] text-apagado">{m.categoria} · {fechaCorta(m.fecha)}</span></span>
          <b className="num text-[15px]">{eurR(m.importe)}</b>
        </button>
      ))}
    </div>
  )

  // ---- Media al día ----
  const diasK = esEste ? dia : diasDelMes(k)
  const gk = gastosDia.filter((m) => m.fecha.startsWith(k)).reduce((a, m) => a + m.importe, 0)
  const ant = moverMes(k, -1)
  const ga = gastosDia.filter((m) => m.fecha.startsWith(ant)).reduce((a, m) => a + m.importe, 0)
  const mediaK = diasK ? gk / diasK : 0, mediaA = ga / diasDelMes(ant)
  const mediaEl = (
    <div className="tarjeta" data-w="media">
      <TituloTarjeta>Media al día</TituloTarjeta>
      <div className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-[14px] bg-fondo py-2.5"><div className="text-[11.5px] font-semibold text-apagado">{cap(mesNombre(k))}</div><b className="num block text-[22px] font-extrabold">{eurR(mediaK)}</b><div className="text-[11px] text-apagado">al día</div></div>
        <div className="rounded-[14px] bg-fondo py-2.5"><div className="text-[11.5px] font-semibold text-apagado">{cap(mesNombre(ant))}</div><b className="num block text-[22px] font-extrabold text-tinta2">{ga ? eurR(mediaA) : '—'}</b><div className="text-[11px] text-apagado">al día</div></div>
      </div>
      {ga > 0 && gk > 0 && <p className="mt-2 text-[13px] text-tinta2">{mediaK <= mediaA ? <>Gastáis <b className="text-sube">{eurR(mediaA - mediaK)} menos al día</b> que en {mesNombre(ant)}.</> : <>Gastáis <b className="text-baja">{eurR(mediaK - mediaA)} más al día</b> que en {mesNombre(ant)}.</>} Solo el día a día, sin fijos.</p>}
    </div>
  )

  // ---- Lo que sobra este mes ----
  const a = x.ahora
  const sobraEl = a.entra > 0 ? (
    <div className={`rounded-[22px] p-4 ${a.margen >= 0 ? 'bg-[#e6f5ef]' : 'bg-baja/10'}`} data-w="sobra">
      <div className="text-[13px] font-semibold text-tinta2">Si se cumple lo previsto, en {mesNombre(mes)}</div>
      <b className={`num block text-[30px] font-extrabold ${a.margen >= 0 ? 'text-sube' : 'text-baja'}`}>{a.margen >= 0 ? 'sobran ' : 'faltan '}{eurR(Math.abs(a.margen))}</b>
      <div className="text-[13px] text-tinta2">Entra {eurR(a.entra)} · fijos {eurR(a.fijos)} · día a día {eurR(a.dia)}{a.aDeudas > 0 ? ` · el plan lleva ${eurR(a.aDeudas)} a deudas` : ''}</div>
    </div>
  ) : null

  // ---- Cómo acabará la cuenta ----
  const finEl = x.haySaldo ? (
    <div className="tarjeta" data-w="finmes">
      <TituloTarjeta>Cómo acabará la conjunta</TituloTarjeta>
      <div className="flex items-baseline justify-between gap-2"><span className="text-[13.5px] text-tinta2">Hoy hay</span><b className="num text-[16px]">{eurR(lqv.saldo)}</b></div>
      <div className="flex items-baseline justify-between gap-2"><span className="text-[13.5px] text-tinta2">Falta por entrar</span><b className="num text-sube">+{eurR(lqv.entra)}</b></div>
      <div className="flex items-baseline justify-between gap-2"><span className="text-[13.5px] text-tinta2">Recibos, deudas y día a día que faltan</span><b className="num text-baja">−{eurR(lqv.sale + lqv.aDeudas + lqv.diario)}</b></div>
      <div className="mt-1.5 flex items-baseline justify-between gap-2 border-t border-linea pt-1.5"><b className="text-[15px]">El día {lqv.diasMes}</b><b className={`num text-[20px] font-extrabold ${lqv.finMes >= 0 ? 'text-sube' : 'text-baja'}`}>{lqv.finMes < 0 ? '−' : ''}{eurR(Math.abs(lqv.finMes))}</b></div>
    </div>
  ) : null

  // ---- Próximo hito ----
  // El primero que queda: los de deuda, hasta que esa deuda se paga; los demás, hasta que pasa su mes
  const hito = [...cfg.hitos].sort((p, q) => p.m.localeCompare(q.m)).find((h) => (h.d && deudas.some((z) => z.id === h.d) ? !hechaDeuda(d, h.d) : h.m >= mes))
  const hitoEl = hito ? (
    <div className="rounded-[22px] bg-gradient-to-br from-[#0d5c73] to-[#0d2b36] p-4 text-white" data-w="hito">
      <div className="text-[12.5px] font-semibold uppercase tracking-wide text-white/70">Próximo hito · {mesLargo(hito.m).toLowerCase()}</div>
      <b className="mt-1 block text-[20px] leading-tight">{hito.t}</b>
      {hito.x && <p className="mt-1 text-[13px] text-white/80">{hito.x}</p>}
      <p className="mt-2 text-[12.5px] text-white/70">{faltan(mes, hito.m)}</p>
    </div>
  ) : null

  // ---- Objetivo de ahorro ----
  const ah = x.ahorro
  const obj = ah.siguiente
  const R = 42, C = 2 * Math.PI * R
  const anillo = obj ? (
    <div className="tarjeta flex items-center gap-4" data-w="anillo">
      <div className="relative h-[110px] w-[110px] flex-none">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90"><circle cx="50" cy="50" r={R} fill="none" stroke="#e6f5ef" strokeWidth="12" /><circle cx="50" cy="50" r={R} fill="none" stroke="#0f9f77" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(obj.p * C).toFixed(1)} ${C.toFixed(1)}`} /></svg>
        <b className="absolute inset-0 grid place-items-center text-[20px] font-extrabold text-sube">{Math.round(obj.p * 100)}%</b>
      </div>
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-tinta2">Objetivo de ahorro</div>
        <b className="num block text-[22px] font-extrabold">{eurR(ah.total)} <span className="text-[14px] font-semibold text-apagado">de {eurR(obj.o)}</span></b>
        <div className="text-[13px] text-tinta2">Faltan {eurR(obj.falta)}{ah.llega ? ` · hacia ${mesLargo(ah.llega).toLowerCase()}` : ''}</div>
      </div>
    </div>
  ) : null

  return [
    { id: 'w-hoy', titulo: 'Hoy', desc: 'Lo gastado hoy en el día a día y lo que podéis gastar hoy sin pasaros.', el: hoy, widget: true },
    { id: 'w-deudas', titulo: 'Contador de deudas', desc: 'En rojo y en grande: lo que queda por pagar y el porcentaje ya quitado.', el: contador, widget: true },
    { id: 'w-cobro', titulo: 'Próximo cobro', desc: 'Cuenta atrás para el próximo ingreso previsto y cuánto es.', el: cobro, widget: true },
    { id: 'w-recibos', titulo: 'Recibos que faltan', desc: 'Los gastos fijos del mes que aún no se han pagado.', el: recibosEl, widget: true },
    { id: 'w-semaforo', titulo: 'Semáforo del día a día', desc: 'Cada categoría en verde, naranja o rojo según lo gastado.', el: semaforoEl, widget: true },
    { id: 'w-calendario', titulo: 'Calendario de gastos', desc: 'Cada día del mes coloreado según lo que se gastó. Toca un día para verlo.', el: calendario, widget: true },
    { id: 'w-grandes', titulo: 'Los 3 gastos más grandes', desc: 'Los gastos sueltos más grandes del mes.', el: grandesEl, widget: true },
    { id: 'w-media', titulo: 'Media al día', desc: 'Lo que gastáis de media al día frente al mes anterior.', el: mediaEl, widget: true },
    { id: 'w-sobra', titulo: 'Lo que sobra este mes', desc: 'Lo que entra menos fijos y día a día, en una cifra.', el: sobraEl, widget: true },
    { id: 'w-finmes', titulo: 'Cómo acabará la conjunta', desc: 'Lo que quedará en la cuenta a fin de mes si todo va según lo previsto.', el: finEl, widget: true },
    { id: 'w-hito', titulo: 'Próximo hito del plan', desc: 'La siguiente meta del plan de deudas y cuánto falta.', el: hitoEl, widget: true },
    { id: 'w-anillo', titulo: 'Objetivo de ahorro', desc: 'Un anillo con lo que lleváis del siguiente objetivo de ahorro.', el: anillo, widget: true },
  ]
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

function hechaDeuda(d: Datos, id: string): boolean {
  const deuda = d.deudas.find((z) => z.id === id)
  if (!deuda) return false
  const pagado = d.movs.reduce((a, m) => a + (m.tipo === 'gasto' && (m.deuda === id || (!!m.fijo && !!deuda.cuotas?.includes(m.fijo))) ? m.importe : 0), 0)
  return pagado >= deuda.inicial - 0.005
}

function faltan(desde: string, hasta: string): string {
  const [a, b] = desde.split('-').map(Number), [c, e] = hasta.split('-').map(Number)
  const n = (c - a) * 12 + (e - b)
  return n <= 0 ? 'Es este mes' : n === 1 ? 'Falta 1 mes' : `Faltan ${n} meses`
}

function Calendario({ d, ui, k }: { d: Datos; ui: Ui; k: string }) {
  const [sel, setSel] = useState<number | null>(null)
  const dias = diasDelMes(k)
  const por = new Array(dias + 1).fill(0) as number[]
  for (const m of d.movs) if (m.tipo === 'gasto' && !m.fijo && m.fecha.startsWith(k) && !catDe(d.cfg, m.categoria).fx && !catDe(d.cfg, m.categoria).rol) por[Number(m.fecha.slice(8))] += m.importe
  const max = Math.max(1, ...por)
  const primero = (new Date(`${k}-01T12:00:00`).getDay() + 6) % 7
  const hoyN = k === mesDe(ui.hoy) ? Number(ui.hoy.slice(8)) : 99
  const sinGastar = por.slice(1, Math.min(dias, hoyN) + 1).filter((v) => v === 0).length
  return (
    <div className="tarjeta" data-w="calendario">
      <TituloTarjeta derecha={<span className="text-[12.5px] font-semibold text-apagado">{mesLargo(k)}</span>}>Calendario de gastos</TituloTarjeta>
      <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-semibold text-apagado">{['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((t) => <span key={t}>{t}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: primero }, (_, i) => <span key={'v' + i} />)}
        {Array.from({ length: dias }, (_, i) => {
          const n = i + 1, v = por[n], f = v / max
          const futuro = n > hoyN
          return (
            <button key={n} onClick={() => setSel(sel === n ? null : n)} className={`aspect-square rounded-[8px] text-[12px] font-semibold ${sel === n ? 'ring-2 ring-tinta' : ''}`} style={{ background: futuro ? '#f2f5f6' : v ? `rgba(224,83,61,${0.15 + f * 0.85})` : '#e6f5ef', color: futuro ? '#b5c2c6' : f > 0.55 ? '#fff' : '#0d2b36' }} data-dia={n}>{n}</button>
          )
        })}
      </div>
      <p className="mt-2 text-[13px] text-tinta2" data-cal-texto>{sel ? <>El {sel} de {mesNombre(k)}: <b className="text-tinta">{eurR(por[sel])}</b> en el día a día.</> : <>{sinGastar} {sinGastar === 1 ? 'día' : 'días'} sin gastar nada (en verde). Cuanto más rojo, más gasto. Toca un día.</>}</p>
    </div>
  )
}
