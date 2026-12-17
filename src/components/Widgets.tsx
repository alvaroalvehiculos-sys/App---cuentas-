import { useState } from 'react'
import type { Datos } from '../types'
import type { Ui } from '../ctx'
import { estadoDeudas, estadoIngresos, planDeudas, presupuestos, suma, delMes } from '../lib/calc'
import { catDe } from '../lib/config'
import { diasDelMes, eurR, fechaCorta, mesCorto, mesDe, mesLargo, mesNombre, moverDia, moverMes } from '../lib/fmt'
import { infoEconomia } from '../lib/info'
import { loQueViene } from '../lib/vista'
import { TituloTarjeta } from './filas'
import { Barra } from './ui'
import type { Pieza } from './Tablero'
import { widgetsBancos } from './Widgets2'

const semaforo = (p: number) => (p >= 1 ? '#e0533d' : p >= 0.8 ? '#d98a12' : '#0f9f77')

/** Todos los widgets que se pueden poner en cualquier página. Se calculan con lo apuntado: cambian al momento */
export function catalogoWidgets(d: Datos, ui: Ui, k: string): Pieza[] {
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
    ...visuales(d, ui, k),
    ...widgetsBancos(d, ui, k),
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

// =====================================================================
// Widgets visuales: lo mismo, pero en dibujo
// =====================================================================
function visuales(d: Datos, ui: Ui, k: string): Pieza[] {
  const { cfg, movs, deudas } = d
  const mes = mesDe(ui.hoy)
  const x = infoEconomia(cfg, deudas, movs, ui.hoy)
  const a = x.ahora
  const esDia = (cat: string) => { const c = catDe(cfg, cat); return !c.fx && !c.rol }
  const gastoDia = (f: string) => movs.reduce((t, m) => t + (m.tipo === 'gasto' && !m.fijo && m.fecha === f && esDia(m.categoria) ? m.importe : 0), 0)

  // ---- Termómetro del día a día ----
  const pT = a.dia > 0 ? x.diaGastado / a.dia : 0
  const colorT = semaforo(pT)
  const termometro = a.dia > 0 ? (
    <div className="tarjeta flex items-center gap-5" data-w="termometro">
      <svg viewBox="0 0 60 170" className="h-[170px] w-[60px] flex-none">
        <rect x="20" y="6" width="20" height="130" rx="10" fill="#eef3f4" />
        <rect x="24" y={10 + 122 * (1 - Math.min(1, pT))} width="12" height={122 * Math.min(1, pT) + 8} rx="6" fill={colorT} />
        <circle cx="30" cy="146" r="18" fill={colorT} />
        {[0.25, 0.5, 0.75, 1].map((t) => <line key={t} x1="42" x2="50" y1={10 + 122 * (1 - t)} y2={10 + 122 * (1 - t)} stroke="#b5c2c6" strokeWidth="2" />)}
      </svg>
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-tinta2">Termómetro del día a día</div>
        <b className="num block text-[34px] font-extrabold leading-tight" style={{ color: colorT }}>{Math.round(pT * 100)}%</b>
        <div className="text-[13.5px] text-tinta2"><b className="num text-tinta">{eurR(x.diaGastado)}</b> de {eurR(a.dia)}</div>
        <div className="mt-1 text-[12.5px] text-apagado">{pT >= 1 ? 'Al rojo: presupuesto pasado.' : pT >= 0.8 ? 'Calentándose: queda poco.' : 'Fresquito: vais bien.'} Lleváis el {Math.round((x.dia / x.diasMes) * 100)}% del mes.</div>
      </div>
    </div>
  ) : null

  // ---- Velocímetro: a qué ritmo vais ----
  const ritmoP = a.dia > 0 ? (x.ritmo ?? x.diaGastado) / a.dia : 0
  const ang = Math.min(1.5, ritmoP) / 1.5 * 180
  const aguja = (deg: number) => { const r = (Math.PI * (180 - deg)) / 180; return [100 + 70 * Math.cos(r), 100 - 70 * Math.sin(r)] }
  const arco = (d0: number, d1: number, c: string) => { const [x0, y0] = aguja(d0), [x1, y1] = aguja(d1); return <path d={`M${x0} ${y0} A70 70 0 0 1 ${x1} ${y1}`} stroke={c} strokeWidth="16" fill="none" /> }
  const [ax, ay] = aguja(ang)
  const velocimetro = a.dia > 0 ? (
    <div className="tarjeta" data-w="velocimetro">
      <TituloTarjeta>Velocímetro del gasto</TituloTarjeta>
      <svg viewBox="0 0 200 115" className="mx-auto block w-[230px]">
        {arco(0, 96, '#0f9f77')}{arco(96, 120, '#d98a12')}{arco(120, 180, '#e0533d')}
        <line x1="100" y1="100" x2={ax} y2={ay} stroke="#0d2b36" strokeWidth="5" strokeLinecap="round" />
        <circle cx="100" cy="100" r="8" fill="#0d2b36" />
      </svg>
      <p className="mt-1 text-center text-[14px] text-tinta2">{x.ritmo == null ? 'Aún es pronto para saber el ritmo.' : <>Al ritmo de ahora acabaréis el mes en <b className="num" style={{ color: semaforo(ritmoP) }}>{eurR(x.ritmo)}</b> de {eurR(a.dia)}</>}</p>
    </div>
  ) : null

  // ---- Dónde va el sueldo: cascada ----
  const libre = a.entra - a.fijos - a.dia - a.aDeudas
  const tramos = [
    { n: 'Fijos', v: a.fijos, c: '#0d5c73' },
    { n: 'Día a día', v: a.dia, c: '#d98a12' },
    ...(a.aDeudas > 0 ? [{ n: 'Deudas', v: a.aDeudas, c: '#c62828' }] : []),
    { n: libre >= 0 ? 'Libre' : 'Falta', v: Math.abs(libre), c: libre >= 0 ? '#0f9f77' : '#e0533d' },
  ]
  const tope = Math.max(a.entra, a.fijos + a.dia + a.aDeudas, 1)
  let acum = 0
  const cascada = a.entra > 0 ? (
    <div className="tarjeta" data-w="cascada">
      <TituloTarjeta>Dónde va lo que entra</TituloTarjeta>
      <div className="flex h-[150px] items-end gap-2">
        <Columna alto={a.entra / tope} desde={0} color="#0f9f77" n="Entra" v={a.entra} />
        {tramos.map((t) => {
          const esLibre = t.n === 'Libre' || t.n === 'Falta'
          const desde = esLibre ? (t.n === 'Libre' ? 0 : a.entra / tope) : (a.entra - acum - t.v) / tope
          if (!esLibre) acum += t.v
          return <Columna key={t.n} alto={t.v / tope} desde={Math.max(0, desde)} color={t.c} n={t.n} v={t.v} />
        })}
      </div>
      <p className="mt-2 text-[12.5px] text-tinta2">Cada columna baja de lo que entra hasta lo que queda {libre >= 0 ? 'libre' : 'en negativo'}.</p>
    </div>
  ) : null

  // ---- Montaña de deuda: cómo baja según el plan ----
  const pd = planDeudas(cfg, deudas, movs, ui.hoy)
  const ed = estadoDeudas(deudas, movs, ui.hoy)
  const montana = pd && pd.meses.length > 1 ? (() => {
    const pts = [{ m: moverMes(pd.meses[0].m, -1), v: pd.totalPrevisto }, ...pd.meses.map((z) => ({ m: z.m, v: z.quedaPrevista }))]
    const W = 320, H = 120, max = Math.max(1, pts[0].v)
    const px = (i: number) => (W * i) / (pts.length - 1), py = (v: number) => 8 + (H - 16) * (1 - v / max)
    const linea = pts.map((z, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(z.v).toFixed(1)}`).join(' ')
    const iHoy = Math.max(0, pts.findIndex((z) => z.m >= mes))
    return (
      <div className="tarjeta" data-w="montana">
        <TituloTarjeta derecha={<b className="num text-[14px] text-baja">{eurR(ed.queda)}</b>}>La montaña de deuda</TituloTarjeta>
        <svg viewBox={`0 0 ${W} ${H + 16}`} className="block w-full">
          <defs><linearGradient id="gm" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#e0533d" stopOpacity="0.55" /><stop offset="1" stopColor="#e0533d" stopOpacity="0.05" /></linearGradient></defs>
          <path d={`${linea} L${W} ${H} L0 ${H} Z`} fill="url(#gm)" />
          <path d={linea} fill="none" stroke="#c62828" strokeWidth="2.5" strokeLinejoin="round" />
          <line x1={px(iHoy)} x2={px(iHoy)} y1="0" y2={H} stroke="#0d2b36" strokeDasharray="3 3" />
          <text x={Math.min(W - 24, px(iHoy) + 4)} y="12" fontSize="10" fontWeight="700" fill="#0d2b36">hoy</text>
          <text x="0" y={H + 13} fontSize="10" fill="#8a9ca4">{mesCorto(pts[0].m)} {pts[0].m.slice(2, 4)}</text>
          <text x={W} y={H + 13} fontSize="10" fill="#8a9ca4" textAnchor="end">{mesCorto(pts[pts.length - 1].m)} {pts[pts.length - 1].m.slice(2, 4)} · 0 €</text>
        </svg>
        <p className="mt-1 text-[12.5px] text-tinta2">Así baja la deuda si se cumple el plan, mes a mes, hasta llegar a cero.</p>
      </div>
    )
  })() : null

  // ---- Barras de cada deuda ----
  const barras = ed.lista.length ? (
    <div className="tarjeta" data-w="barras-deudas">
      <TituloTarjeta>Cada deuda, de un vistazo</TituloTarjeta>
      <div className="flex flex-col gap-2.5">
        {ed.lista.map((z) => {
          const p = z.inicial > 0 ? z.pagado / z.inicial : 0
          return (
            <div key={z.id}>
              <div className="flex justify-between text-[13px]"><span className={`truncate font-semibold ${z.queda <= 0 ? 'text-sube' : ''}`}>{z.queda <= 0 ? '✓ ' : ''}{z.nombre}</span><b className="num">{z.queda <= 0 ? 'Pagada' : eurR(z.queda)}</b></div>
              <div className="mt-1 flex h-3 overflow-hidden rounded-full bg-[#f6c9c3]"><div className="h-full rounded-full bg-sube" style={{ width: `${Math.round(p * 100)}%` }} /></div>
            </div>
          )
        })}
      </div>
    </div>
  ) : null

  // ---- Bote del ahorro ----
  const ah = x.ahorro
  const meta = ah.siguiente?.o ?? Math.max(1000, ah.total)
  const pB = Math.min(1, ah.total / meta)
  const bote = (
    <div className="tarjeta flex items-center gap-4" data-w="bote">
      <svg viewBox="0 0 100 130" className="h-[140px] w-[108px] flex-none">
        <defs><clipPath id="cb"><path d="M22 28 h56 v8 c10 6 14 16 14 30 v44 c0 10 -6 16 -16 16 h-52 c-10 0 -16 -6 -16 -16 v-44 c0 -14 4 -24 14 -30z" /></clipPath></defs>
        <rect x="26" y="14" width="48" height="12" rx="4" fill="#0d5c73" />
        <path d="M22 28 h56 v8 c10 6 14 16 14 30 v44 c0 10 -6 16 -16 16 h-52 c-10 0 -16 -6 -16 -16 v-44 c0 -14 4 -24 14 -30z" fill="#e6f5ef" stroke="#0f9f77" strokeWidth="3" />
        <g clipPath="url(#cb)">
          <rect x="0" y={126 - 90 * pB} width="100" height={90 * pB + 4} fill="#0f9f77" />
          {pB > 0.05 && [20, 40, 60, 80].map((cx, i) => <circle key={cx} cx={cx} cy={126 - 90 * pB + 8 + (i % 2) * 6} r="5" fill="#f2c94c" stroke="#d9a520" />)}
        </g>
      </svg>
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-tinta2">El bote del ahorro</div>
        <b className="num block text-[28px] font-extrabold leading-tight text-sube">{eurR(ah.total)}</b>
        <div className="text-[13px] text-tinta2">{Math.round(pB * 100)}% del bote de {eurR(meta)}</div>
        {ah.media > 0 && <div className="mt-1 text-[12.5px] text-apagado">Al ritmo de {eurR(ah.media)} al mes{ah.llega ? `, lleno hacia ${mesLargo(ah.llega).toLowerCase()}` : ''}.</div>}
      </div>
    </div>
  )

  // ---- Racha de días sin pasaros ----
  const limiteDia = a.dia > 0 ? a.dia / x.diasMes : 0
  const ultimos = Array.from({ length: 14 }, (_, i) => moverDia(ui.hoy, i - 13))
  const ok = (f: string) => gastoDia(f) <= limiteDia + 0.005
  let racha = 0
  for (let i = 0; i < 120; i++) { const f = moverDia(ui.hoy, -i); if (!movs.some((m) => m.fecha <= f)) break; if (ok(f)) racha++; else break }
  const rachaEl = limiteDia > 0 ? (
    <div className="rounded-[22px] bg-gradient-to-br from-[#ffb547] to-[#e0533d] p-4 text-white" data-w="racha">
      <div className="flex items-center gap-3">
        <span className="text-[44px] leading-none">🔥</span>
        <div><b className="num block text-[32px] font-extrabold leading-none">{racha} {racha === 1 ? 'día' : 'días'}</b><span className="text-[13px] text-white/90">seguidos sin pasar de {eurR(limiteDia)} al día</span></div>
      </div>
      <div className="mt-3 flex justify-between gap-1">
        {ultimos.map((f) => <span key={f} className={`grid h-6 flex-1 place-items-center rounded-md text-[10px] font-bold ${ok(f) ? 'bg-white text-[#e0533d]' : 'bg-black/20 text-white/80'}`}>{Number(f.slice(8))}</span>)}
      </div>
      <p className="mt-1.5 text-[11.5px] text-white/85">Los últimos 14 días: en blanco, los que no os pasasteis.</p>
    </div>
  ) : null

  // ---- Seis meses en línea ----
  const seis = [5, 4, 3, 2, 1, 0].map((i) => moverMes(k, -i)).map((m) => ({ m, i: suma(delMes(movs, m), 'ingreso'), g: suma(delMes(movs, m), 'gasto') }))
  const max6 = Math.max(1, ...seis.flatMap((z) => [z.i, z.g]))
  const lineaDe = (key: 'i' | 'g') => seis.map((z, i) => `${i ? 'L' : 'M'}${(20 + i * 56).toFixed(0)} ${(10 + 100 * (1 - z[key] / max6)).toFixed(1)}`).join(' ')
  const seisEl = seis.some((z) => z.i || z.g) ? (
    <div className="tarjeta" data-w="lineas">
      <TituloTarjeta>Entra y sale, 6 meses</TituloTarjeta>
      <svg viewBox="0 0 320 130" className="block w-full">
        <path d={lineaDe('i')} fill="none" stroke="#0f9f77" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        <path d={lineaDe('g')} fill="none" stroke="#e0533d" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {seis.map((z, i) => <g key={z.m}><circle cx={20 + i * 56} cy={10 + 100 * (1 - z.i / max6)} r="4" fill="#0f9f77" /><circle cx={20 + i * 56} cy={10 + 100 * (1 - z.g / max6)} r="4" fill="#e0533d" /><text x={20 + i * 56} y="127" fontSize="10" textAnchor="middle" fill="#8a9ca4">{mesCorto(z.m)}</text></g>)}
      </svg>
      <div className="mt-1 flex gap-3.5 text-xs text-tinta2"><span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-sube" />Entra</span><span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-baja" />Sale</span></div>
    </div>
  ) : null

  // ---- El año en colores ----
  const anio = mes.slice(0, 4)
  const mesesAnio = Array.from({ length: 12 }, (_, i) => `${anio}-${String(i + 1).padStart(2, '0')}`).map((m) => ({ m, b: suma(delMes(movs, m), 'ingreso') - suma(delMes(movs, m), 'gasto'), hay: delMes(movs, m).length > 0 }))
  const anioEl = (
    <div className="tarjeta" data-w="anio">
      <TituloTarjeta>{anio} en colores</TituloTarjeta>
      <div className="grid grid-cols-6 gap-2">
        {mesesAnio.map((z) => {
          const futuro = z.m > mes
          return (
            <div key={z.m} className="flex flex-col items-center gap-1">
              <span className={`grid h-11 w-11 place-items-center rounded-full text-[11px] font-bold ${futuro || !z.hay ? 'bg-fondo text-apagado' : z.b >= 0 ? 'bg-sube text-white' : 'bg-baja text-white'} ${z.m === mes ? 'ring-2 ring-tinta ring-offset-2' : ''}`}>{futuro || !z.hay ? '' : (z.b >= 0 ? '+' : '−') + (Math.abs(z.b) >= 1000 ? Math.round(Math.abs(z.b) / 100) / 10 + 'k' : Math.round(Math.abs(z.b)))}</span>
              <span className="text-[10.5px] font-semibold text-apagado">{mesCorto(z.m)}</span>
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-[12.5px] text-tinta2">Verde: entró más de lo que salió. Rojo: al revés. Gris: sin datos o aún no ha llegado.</p>
    </div>
  )

  // ---- Cuenta atrás para no deber nada ----
  const fin = pd?.fin ?? null
  const finDia = fin ? `${fin}-${String(diasDelMes(fin)).padStart(2, '0')}` : null
  const dias = finDia ? Math.max(0, Math.round((new Date(finDia + 'T12:00:00').getTime() - new Date(ui.hoy + 'T12:00:00').getTime()) / 86400000)) : 0
  const pPlan = pd && pd.totalPrevisto > 0 ? Math.min(1, pd.realTotal / pd.totalPrevisto) : 0
  const cuenta = fin ? (
    <div className="rounded-[22px] bg-tinta p-4 text-white" data-w="cuenta-atras">
      <div className="text-[12.5px] font-semibold uppercase tracking-wide text-white/70">Cuenta atrás · sin deudas</div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        {[[Math.floor(dias / 365), 'años'], [Math.floor((dias % 365) / 30), 'meses'], [dias % 365 % 30, 'días']].map(([v, t]) => (
          <div key={t as string} className="rounded-xl bg-white/10 py-2"><b className="num block text-[30px] font-extrabold leading-none">{v}</b><span className="text-[11.5px] text-white/70">{t}</span></div>
        ))}
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-[#7ee2c0]" style={{ width: `${Math.round(pPlan * 100)}%` }} /></div>
      <div className="mt-1.5 flex justify-between text-[12px] text-white/75"><span>{Math.round(pPlan * 100)}% del plan hecho</span><span>{mesLargo(fin).toLowerCase()}</span></div>
    </div>
  ) : null

  // ---- Donut del mes ----
  const trozos = [{ n: 'Fijos', v: a.fijos, c: '#0d5c73' }, { n: 'Día a día', v: a.dia, c: '#d98a12' }, { n: 'Deudas', v: a.aDeudas, c: '#c62828' }, { n: 'Libre', v: Math.max(0, libre), c: '#0f9f77' }].filter((t) => t.v > 0)
  const totD = trozos.reduce((t, z) => t + z.v, 0)
  const R = 50, C = 2 * Math.PI * R
  let off = 0
  const donut = a.entra > 0 ? (
    <div className="tarjeta flex items-center gap-4" data-w="donut">
      <div className="relative h-[130px] w-[130px] flex-none">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          {trozos.map((t) => { const l = (t.v / totD) * C; const el = <circle key={t.n} cx="60" cy="60" r={R} fill="none" stroke={t.c} strokeWidth="16" strokeDasharray={`${Math.max(0, l - 2)} ${C}`} strokeDashoffset={-off} />; off += l; return el })}
        </svg>
        <span className="absolute inset-0 grid place-items-center text-center"><span><b className="num block text-[17px] font-extrabold">{eurR(a.entra)}</b><span className="text-[10.5px] text-apagado">entra</span></span></span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="text-[13px] font-semibold text-tinta2">El mes en un círculo</div>
        {trozos.map((t) => <div key={t.n} className="flex items-center gap-2 text-[13px]"><i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: t.c }} /><span className="flex-1 text-tinta2">{t.n}</span><b className="num">{Math.round((t.v / totD) * 100)}%</b></div>)}
      </div>
    </div>
  ) : null

  // ---- La semana ----
  const lunes = moverDia(ui.hoy, -((new Date(ui.hoy + 'T12:00:00').getDay() + 6) % 7))
  const semana = Array.from({ length: 7 }, (_, i) => moverDia(lunes, i)).map((f) => ({ f, v: gastoDia(f) }))
  const maxS = Math.max(1, limiteDia, ...semana.map((z) => z.v))
  const semanaEl = (
    <div className="tarjeta" data-w="semana">
      <TituloTarjeta derecha={<b className="num text-[14px]">{eurR(semana.reduce((t, z) => t + z.v, 0))}</b>}>Esta semana</TituloTarjeta>
      <div className="relative flex h-[120px] items-end gap-2">
        {limiteDia > 0 && <div className="absolute inset-x-0 border-t-2 border-dashed border-aviso/70" style={{ bottom: `${(limiteDia / maxS) * 100}%` }} />}
        {semana.map((z, i) => (
          <div key={z.f} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="num text-[10px] font-semibold text-tinta2">{z.v ? Math.round(z.v) : ''}</span>
            <div className="w-full rounded-t-md" style={{ height: `${Math.max(2, (z.v / maxS) * 92)}%`, background: z.f > ui.hoy ? '#eef3f4' : z.v > limiteDia && limiteDia > 0 ? '#e0533d' : '#0f9f77', opacity: z.f === ui.hoy ? 1 : 0.75 }} />
            <span className={`text-[11px] font-semibold ${z.f === ui.hoy ? 'text-tinta' : 'text-apagado'}`}>{'LMXJVSD'[i]}</span>
          </div>
        ))}
      </div>
      {limiteDia > 0 && <p className="mt-1.5 text-[12px] text-tinta2">La raya naranja: {eurR(limiteDia)} al día, lo que da el presupuesto del día a día.</p>}
    </div>
  )

  return [
    { id: 'v-termometro', titulo: 'Termómetro del día a día', desc: 'Sube y se pone rojo según gastáis el presupuesto del mes.', el: termometro, widget: true },
    { id: 'v-velocimetro', titulo: 'Velocímetro del gasto', desc: 'Una aguja que dice si vais despacio (verde) o demasiado rápido (rojo).', el: velocimetro, widget: true },
    { id: 'v-cascada', titulo: 'Dónde va lo que entra', desc: 'Columnas que bajan desde lo que entra: fijos, día a día, deudas y lo que queda.', el: cascada, widget: true },
    { id: 'v-donut', titulo: 'El mes en un círculo', desc: 'Lo que entra repartido: fijos, día a día, deudas y libre.', el: donut, widget: true },
    { id: 'v-semana', titulo: 'Esta semana', desc: 'Barras de lunes a domingo con lo gastado cada día y el límite diario.', el: semanaEl, widget: true },
    { id: 'v-racha', titulo: 'Racha sin pasaros', desc: 'Días seguidos sin pasar del gasto diario, con fuego 🔥.', el: rachaEl, widget: true },
    { id: 'v-montana', titulo: 'La montaña de deuda', desc: 'Cómo baja la deuda mes a mes si se cumple el plan.', el: montana, widget: true },
    { id: 'v-barras-deudas', titulo: 'Cada deuda, de un vistazo', desc: 'Una barra por deuda: lo pagado en verde.', el: barras, widget: true },
    { id: 'v-cuenta-atras', titulo: 'Cuenta atrás sin deudas', desc: 'Años, meses y días que faltan para no deber nada.', el: cuenta, widget: true },
    { id: 'v-bote', titulo: 'El bote del ahorro', desc: 'Un bote que se llena de monedas hasta el siguiente objetivo.', el: bote, widget: true },
    { id: 'v-lineas', titulo: 'Entra y sale, 6 meses', desc: 'Dos líneas: lo que entra y lo que sale en los últimos seis meses.', el: seisEl, widget: true },
    { id: 'v-anio', titulo: 'El año en colores', desc: 'Un círculo por mes: verde si entró más de lo que salió, rojo si no.', el: anioEl, widget: true },
  ]
}

function Columna(p: { alto: number; desde: number; color: string; n: string; v: number }) {
  return (
    <div className="flex h-full flex-1 flex-col items-center">
      <div className="relative w-full flex-1">
        <div className="absolute inset-x-0 rounded-md" style={{ bottom: `${p.desde * 100}%`, height: `${Math.max(1.5, p.alto * 100)}%`, background: p.color }} />
      </div>
      <span className="num mt-1 text-[10.5px] font-bold">{eurR(p.v)}</span>
      <span className="text-[10.5px] text-apagado">{p.n}</span>
    </div>
  )
}
