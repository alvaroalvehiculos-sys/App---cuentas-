import type { Datos } from '../types'
import type { Ui } from '../ctx'
import { estadoDeudas, presupuestos } from '../lib/calc'
import { catDe } from '../lib/config'
import { diasDelMes, eurR, fechaCorta, mesCorto, mesDe, mesLargo, mesNombre, moverDia, moverMes } from '../lib/fmt'
import { infoEconomia } from '../lib/info'
import { loQueViene } from '../lib/vista'
import { TituloTarjeta } from './filas'
import type { Pieza } from './Tablero'

/**
 * Widgets inspirados en lo que traen las apps de bancos y de presupuesto:
 * neto del mes, comparar con el mes pasado, por categorías, por comercio, patrimonio, libre para gastar,
 * la semana, resumen semanal, la categoría que se dispara y lo previsto a dos meses.
 */
export function widgetsBancos(d: Datos, ui: Ui, k: string): Pieza[] {
  const { cfg, movs, deudas } = d
  const mes = mesDe(ui.hoy)
  const esEste = k === mes
  const dia = Number(ui.hoy.slice(8))
  const x = infoEconomia(cfg, deudas, movs, ui.hoy)
  const lqv = loQueViene(cfg, deudas, movs, ui.hoy)
  const ant = moverMes(k, -1)
  const esDia = (cat: string) => { const c = catDe(cfg, cat); return !c.fx && !c.rol }
  const esAhorro = (cat: string) => catDe(cfg, cat).rol === 'ahorro'
  const sueltos = movs.filter((m) => m.tipo === 'gasto' && !m.fijo && esDia(m.categoria))
  const gastoDia = (f: string) => sueltos.reduce((t, m) => t + (m.fecha === f ? m.importe : 0), 0)
  const limiteDia = x.ahora.dia > 0 ? x.ahora.dia / x.diasMes : 0

  // ---- Neto del mes (entra menos sale, lo apuntado) ----
  const hasta = esEste ? dia : diasDelMes(k)
  const netoDe = (m: string, hastaDia: number) => {
    let e = 0, s = 0
    for (const z of movs) {
      if (!z.fecha.startsWith(m) || Number(z.fecha.slice(8)) > hastaDia) continue
      if (z.tipo === 'ingreso') e += z.importe
      else if (z.tipo === 'gasto' && !esAhorro(z.categoria)) s += z.importe
    }
    return { e, s, n: e - s }
  }
  const nk = netoDe(k, hasta), na = netoDe(ant, Math.min(hasta, diasDelMes(ant)))
  const netoEl = nk.e || nk.s ? (
    <div className="tarjeta" data-w="neto">
      <TituloTarjeta derecha={<span className="text-[12.5px] font-semibold text-apagado">{esEste ? `hasta el día ${dia}` : mesLargo(k)}</span>}>Neto del mes</TituloTarjeta>
      <b className={`num block text-[32px] font-extrabold leading-none ${nk.n >= 0 ? 'text-sube' : 'text-baja'}`}>{nk.n >= 0 ? '+' : '−'}{eurR(Math.abs(nk.n))}</b>
      <div className="mt-2 grid grid-cols-2 gap-2 text-[13px]">
        <div className="rounded-[14px] bg-[#e6f5ef] px-2.5 py-2"><span className="text-tinta2">Entrado</span><b className="num block text-[16px] text-sube">+{eurR(nk.e)}</b></div>
        <div className="rounded-[14px] bg-baja/10 px-2.5 py-2"><span className="text-tinta2">Salido</span><b className="num block text-[16px] text-baja">−{eurR(nk.s)}</b></div>
      </div>
      {(na.e || na.s) ? <p className="mt-2 text-[12.5px] text-tinta2">A estas alturas de {mesNombre(ant)}: <b className="num">{na.n >= 0 ? '+' : '−'}{eurR(Math.abs(na.n))}</b>. {nk.n >= na.n ? <b className="text-sube">Vais {eurR(nk.n - na.n)} mejor.</b> : <b className="text-baja">Vais {eurR(na.n - nk.n)} peor.</b>}</p> : null}
      <p className="nota mt-1">Lo que ha entrado menos lo que ha salido. Lo que va a ahorro no cuenta como salido.</p>
    </div>
  ) : null

  // ---- Carrera: este mes contra el pasado, gasto acumulado ----
  const acum = (m: string, n: number) => { const out: number[] = []; let t = 0; for (let i = 1; i <= n; i++) { t += gastoDia(`${m}-${String(i).padStart(2, '0')}`); out.push(t) } return out }
  const dK = diasDelMes(k)
  const cK = acum(k, hasta), cA = acum(ant, diasDelMes(ant))
  const maxC = Math.max(1, x.ahora.dia, ...cK, ...cA)
  const W = 320, H = 120
  const px = (i: number) => (W * i) / Math.max(1, dK - 1), py = (v: number) => 6 + (H - 12) * (1 - v / maxC)
  const camino = (arr: number[]) => arr.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join(' ')
  const vaK = cK[cK.length - 1] ?? 0, vaA = cA[Math.min(hasta, cA.length) - 1] ?? 0
  const carrera = cK.some((v) => v > 0) || cA.some((v) => v > 0) ? (
    <div className="tarjeta" data-w="carrera">
      <TituloTarjeta>Este mes contra el pasado</TituloTarjeta>
      <svg viewBox={`0 0 ${W} ${H + 14}`} className="block w-full">
        {x.ahora.dia > 0 && esEste && <path d={`M0 ${py(0)} L${W} ${py(x.ahora.dia)}`} stroke="#d98a12" strokeWidth="2" strokeDasharray="5 4" fill="none" />}
        <path d={camino(cA)} fill="none" stroke="#b5c2c6" strokeWidth="2.5" strokeLinejoin="round" />
        <path d={camino(cK)} fill="none" stroke={vaK > vaA ? '#e0533d' : '#0f9f77'} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
        {cK.length > 0 && <circle cx={px(cK.length - 1)} cy={py(vaK)} r="5" fill={vaK > vaA ? '#e0533d' : '#0f9f77'} />}
        <text x="0" y={H + 12} fontSize="10" fill="#8a9ca4">día 1</text>
        <text x={W} y={H + 12} fontSize="10" fill="#8a9ca4" textAnchor="end">día {dK}</text>
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-tinta2">
        <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: vaK > vaA ? '#e0533d' : '#0f9f77' }} />{cap(mesNombre(k))}</span>
        <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-[#b5c2c6]" />{cap(mesNombre(ant))}</span>
        {x.ahora.dia > 0 && esEste && <span><i className="mr-1.5 inline-block h-0.5 w-3 bg-aviso align-middle" />Ritmo del presupuesto</span>}
      </div>
      <p className="mt-1.5 text-[13px] text-tinta2">Día a día gastado hasta el día {hasta}: <b className="num">{eurR(vaK)}</b>{vaA > 0 ? <>, {vaK <= vaA ? <b className="text-sube">{eurR(vaA - vaK)} menos</b> : <b className="text-baja">{eurR(vaK - vaA)} más</b>} que en {mesNombre(ant)} a estas alturas.</> : '.'}</p>
    </div>
  ) : null

  // ---- Por categorías (círculo) ----
  const porCat = new Map<string, number>()
  for (const m of sueltos) if (m.fecha.startsWith(k)) porCat.set(m.categoria, (porCat.get(m.categoria) ?? 0) + m.importe)
  const cats = [...porCat.entries()].sort((p, q) => q[1] - p[1])
  const totCat = cats.reduce((t, z) => t + z[1], 0)
  const COL = ['#0d5c73', '#0f9f77', '#d98a12', '#e0533d', '#7b61c9', '#8a9ca4']
  const trozos = (cats.length > 6 ? [...cats.slice(0, 5), ['Otras', cats.slice(5).reduce((t, z) => t + z[1], 0)] as [string, number]] : cats).map(([n, v], i) => ({ n, v, c: COL[i % COL.length] }))
  const R = 50, C = 2 * Math.PI * R
  let off = 0
  const categorias = totCat > 0 ? (
    <div className="tarjeta" data-w="categorias">
      <TituloTarjeta derecha={<span className="text-[12.5px] font-semibold text-apagado">{mesLargo(k)}</span>}>En qué se va el día a día</TituloTarjeta>
      <div className="flex items-center gap-4">
        <div className="relative h-[120px] w-[120px] flex-none">
          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
            {trozos.map((t) => { const l = (t.v / totCat) * C; const el = <circle key={t.n} cx="60" cy="60" r={R} fill="none" stroke={t.c} strokeWidth="16" strokeDasharray={`${Math.max(0, l - 2)} ${C}`} strokeDashoffset={-off} />; off += l; return el })}
          </svg>
          <span className="absolute inset-0 grid place-items-center text-center"><span><b className="num block text-[16px] font-extrabold">{eurR(totCat)}</b><span className="text-[10.5px] text-apagado">gastado</span></span></span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {trozos.map((t) => <div key={t.n} className="flex items-center gap-2 text-[13px]"><i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: t.c }} /><span className="min-w-0 flex-1 truncate text-tinta2">{t.n}</span><b className="num">{Math.round((t.v / totCat) * 100)}%</b></div>)}
        </div>
      </div>
    </div>
  ) : null

  // ---- Dónde más gastáis (por concepto / comercio) ----
  const porSitio = new Map<string, { n: string; v: number; veces: number }>()
  for (const m of sueltos) {
    if (!m.fecha.startsWith(k)) continue
    const n = (m.concepto || m.categoria).trim()
    const clave = n.toLowerCase()
    const z = porSitio.get(clave) ?? { n, v: 0, veces: 0 }
    z.v += m.importe; z.veces++
    porSitio.set(clave, z)
  }
  const sitios = [...porSitio.values()].sort((p, q) => q.v - p.v).slice(0, 5)
  const maxSitio = Math.max(1, ...sitios.map((s) => s.v))
  const comercios = sitios.length ? (
    <div className="tarjeta" data-w="comercios">
      <TituloTarjeta derecha={<span className="text-[12.5px] font-semibold text-apagado">{mesLargo(k)}</span>}>Dónde más gastáis</TituloTarjeta>
      <div className="flex flex-col gap-2">
        {sitios.map((s) => (
          <div key={s.n}>
            <div className="flex items-baseline justify-between gap-2 text-[13.5px]"><span className="min-w-0 truncate font-semibold">{s.n}</span><span className="flex-none"><span className="text-[12px] text-apagado">{s.veces} {s.veces === 1 ? 'vez' : 'veces'} · </span><b className="num">{eurR(s.v)}</b></span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-fondo"><div className="h-full rounded-full bg-petroleo" style={{ width: `${Math.round((s.v / maxSitio) * 100)}%` }} /></div>
          </div>
        ))}
      </div>
      <p className="nota mt-2">Por el concepto que apuntáis (Mercadona, gasolinera…). Solo el día a día.</p>
    </div>
  ) : null

  // ---- Patrimonio: lo que tenéis menos lo que debéis ----
  const ed = estadoDeudas(deudas, movs, ui.hoy)
  const tienen = x.ahorro.total + (x.haySaldo ? Math.max(0, lqv.saldo) : 0)
  const neto = tienen - ed.queda
  const patrimonio = tienen > 0 || ed.queda > 0 ? (
    <div className="tarjeta" data-w="patrimonio">
      <TituloTarjeta>Lo que tenéis menos lo que debéis</TituloTarjeta>
      <b className={`num block text-[30px] font-extrabold leading-none ${neto >= 0 ? 'text-sube' : 'text-baja'}`}>{neto >= 0 ? '' : '−'}{eurR(Math.abs(neto))}</b>
      <div className="mt-2.5 flex h-3.5 overflow-hidden rounded-full bg-fondo">
        <div className="h-full bg-sube" style={{ width: `${Math.round((tienen / Math.max(1, tienen + ed.queda)) * 100)}%` }} />
        <div className="h-full flex-1 bg-baja/80" />
      </div>
      <div className="mt-2 flex flex-col gap-1 text-[13.5px]">
        <div className="flex justify-between"><span className="text-tinta2">Ahorro</span><b className="num text-sube">{eurR(x.ahorro.total)}</b></div>
        {x.haySaldo && <div className="flex justify-between"><span className="text-tinta2">En la conjunta hoy</span><b className="num text-sube">{eurR(Math.max(0, lqv.saldo))}</b></div>}
        <div className="flex justify-between"><span className="text-tinta2">Deudas</span><b className="num text-baja">−{eurR(ed.queda)}</b></div>
      </div>
      <p className="nota mt-1.5">{neto < 0 ? 'Cada pago de deuda y cada euro ahorrado acercan esto a cero y luego a verde.' : '¡En verde! Tenéis más de lo que debéis.'}</p>
    </div>
  ) : null

  // ---- Libre para gastar (después de recibos y deudas del mes) ----
  const libreHoy = lqv.saldo + lqv.entra - lqv.sale - lqv.aDeudas
  const libre = x.haySaldo ? (
    <div className={`rounded-[22px] p-4 ${libreHoy >= 0 ? 'bg-gradient-to-br from-[#0f9f77] to-[#0d5c73] text-white' : 'bg-baja text-white'}`} data-w="libre">
      <div className="text-[12.5px] font-semibold uppercase tracking-wide text-white/75">Libre para gastar · hasta el día {lqv.diasMes}</div>
      <b className="num mt-1 block text-[34px] font-extrabold leading-none">{libreHoy < 0 ? '−' : ''}{eurR(Math.abs(libreHoy))}</b>
      <div className="mt-2 text-[13px] text-white/85">Conjunta {eurR(lqv.saldo)} + falta por entrar {eurR(lqv.entra)} − recibos {eurR(lqv.sale)}{lqv.aDeudas > 0 ? ` − deudas ${eurR(lqv.aDeudas)}` : ''}</div>
      {libreHoy > 0 && x.diasQuedan > 0 && <div className="mt-1.5 text-[13px] text-white/85">Son unos <b className="text-white">{eurR(libreHoy / x.diasQuedan)} al día</b> hasta fin de mes.</div>}
    </div>
  ) : null

  // ---- Para gastar esta semana ----
  const lunes = moverDia(ui.hoy, -((new Date(ui.hoy + 'T12:00:00').getDay() + 6) % 7))
  const domingo = moverDia(lunes, 6)
  const finSemana = domingo.slice(0, 7) === mes ? domingo : `${mes}-${String(x.diasMes).padStart(2, '0')}`
  const diasSem = Number(finSemana.slice(8)) - dia + 1
  const hoyG = gastoDia(ui.hoy)
  const porDiaDesdeHoy = x.diasQuedan > 0 ? Math.max(0, x.diaQueda + hoyG) / x.diasQuedan : 0
  const semanaPuede = porDiaDesdeHoy * diasSem
  let semanaLleva = 0
  for (let f = lunes; f <= ui.hoy; f = moverDia(f, 1)) semanaLleva += gastoDia(f)
  const quedaSemana = semanaPuede - hoyG
  const semanaEl = x.ahora.dia > 0 ? (
    <div className="tarjeta" data-w="semana-libre">
      <TituloTarjeta derecha={<span className="text-[12.5px] font-semibold text-apagado">hasta el {fechaCorta(finSemana)}</span>}>Para gastar esta semana</TituloTarjeta>
      <b className={`num block text-[32px] font-extrabold leading-none ${quedaSemana > 0 ? 'text-sube' : 'text-baja'}`}>{eurR(Math.max(0, quedaSemana))}</b>
      <p className="mt-1.5 text-[13px] text-tinta2">{quedaSemana > 0 ? <>Podéis gastar esto en el día a día de aquí al domingo sin pasaros del mes. Esta semana lleváis <b className="num text-tinta">{eurR(semanaLleva)}</b>.</> : 'El día a día de este mes ya está gastado: lo mejor es no gastar más esta semana.'}</p>
      <div className="mt-2 flex gap-1">
        {Array.from({ length: 7 }, (_, i) => moverDia(lunes, i)).map((f, i) => (
          <span key={f} className={`grid h-7 flex-1 place-items-center rounded-md text-[11px] font-bold ${f < ui.hoy ? 'bg-fondo text-apagado' : f === ui.hoy ? 'bg-tinta text-white' : f > finSemana ? 'bg-fondo/50 text-apagado/50' : 'bg-[#e6f5ef] text-sube'}`}>{'LMXJVSD'[i]}</span>
        ))}
      </div>
    </div>
  ) : null

  // ---- Resumen de la semana pasada ----
  const lunesP = moverDia(lunes, -7)
  const semP = Array.from({ length: 7 }, (_, i) => moverDia(lunesP, i))
  const semPP = Array.from({ length: 7 }, (_, i) => moverDia(lunesP, i - 7))
  const totP = semP.reduce((t, f) => t + gastoDia(f), 0), totPP = semPP.reduce((t, f) => t + gastoDia(f), 0)
  const enP = sueltos.filter((m) => m.fecha >= lunesP && m.fecha <= semP[6])
  const catP = new Map<string, number>()
  for (const m of enP) catP.set(m.categoria, (catP.get(m.categoria) ?? 0) + m.importe)
  const topCat = [...catP.entries()].sort((p, q) => q[1] - p[1])[0]
  const mayor = [...enP].sort((p, q) => q.importe - p.importe)[0]
  const diasBien = limiteDia > 0 ? semP.filter((f) => gastoDia(f) <= limiteDia + 0.005).length : null
  const resumen = enP.length ? (
    <div className="tarjeta" data-w="resumen-semana">
      <TituloTarjeta derecha={<span className="text-[12.5px] font-semibold text-apagado">{fechaCorta(lunesP)} – {fechaCorta(semP[6])}</span>}>La semana pasada</TituloTarjeta>
      <div className="flex items-baseline justify-between gap-2">
        <b className="num text-[28px] font-extrabold leading-none">{eurR(totP)}</b>
        {totPP > 0 && <span className={`text-[13px] font-semibold ${totP <= totPP ? 'text-sube' : 'text-baja'}`}>{totP <= totPP ? '▼' : '▲'} {eurR(Math.abs(totP - totPP))} que la anterior</span>}
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-[14px] bg-fondo px-1.5 py-2"><div className="text-[11px] font-semibold text-apagado">Más en</div><b className="block truncate text-[13px]">{topCat ? topCat[0] : '—'}</b><span className="num text-[11.5px] text-tinta2">{topCat ? eurR(topCat[1]) : ''}</span></div>
        <div className="rounded-[14px] bg-fondo px-1.5 py-2"><div className="text-[11px] font-semibold text-apagado">El mayor</div><b className="block truncate text-[13px]">{mayor ? mayor.concepto || mayor.categoria : '—'}</b><span className="num text-[11.5px] text-tinta2">{mayor ? eurR(mayor.importe) : ''}</span></div>
        <div className="rounded-[14px] bg-fondo px-1.5 py-2"><div className="text-[11px] font-semibold text-apagado">Días bien</div><b className="block text-[13px]">{diasBien == null ? '—' : `${diasBien} de 7`}</b><span className="text-[11.5px] text-tinta2">sin pasaros</span></div>
      </div>
    </div>
  ) : null

  // ---- La categoría que se dispara ----
  const diasK = esEste ? dia : diasDelMes(k)
  const pres = presupuestos(cfg, movs, k).filter((p) => p.b > 0 && esDia(p.c.n))
  const conProy = pres.map((p) => ({ ...p, proy: esEste && diasK >= 3 ? (p.sp / diasK) * diasDelMes(k) : p.sp })).map((p) => ({ ...p, q: p.proy / p.b }))
  const peor = [...conProy].sort((p, q) => q.q - p.q)[0]
  const alerta = peor && peor.sp > 0 ? (() => {
    const max = Math.max(peor.b, peor.proy, peor.sp) * 1.05
    const color = peor.sp > peor.b ? '#e0533d' : peor.q > 1 ? '#d98a12' : '#0f9f77'
    return (
      <div className="tarjeta" data-w="alerta">
        <TituloTarjeta derecha={<span className="text-[12.5px] font-semibold" style={{ color }}>{peor.sp > peor.b ? 'Pasada' : peor.q > 1 ? 'Ojo' : 'Bien'}</span>}>La categoría a vigilar</TituloTarjeta>
        <div className="flex items-baseline justify-between gap-2"><b className="text-[18px]">{peor.c.n}</b><span className="num text-[14px]"><b>{eurR(peor.sp)}</b> <span className="text-tinta2">de {eurR(peor.b)}</span></span></div>
        <div className="relative mt-2.5 h-4 rounded-full bg-fondo">
          <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(peor.sp / max) * 100}%`, background: color }} />
          {peor.proy > peor.sp && <div className="absolute inset-y-0 rounded-r-full opacity-30" style={{ left: `${(peor.sp / max) * 100}%`, width: `${((peor.proy - peor.sp) / max) * 100}%`, background: color }} />}
          <div className="absolute -inset-y-1 w-0.5 bg-tinta" style={{ left: `${(peor.b / max) * 100}%` }} />
        </div>
        <p className="mt-2 text-[13px] text-tinta2">{peor.sp > peor.b ? <>Ya os habéis pasado <b className="text-baja">{eurR(peor.sp - peor.b)}</b>.</> : esEste && diasK >= 3 ? (peor.q > 1 ? <>Al ritmo de ahora acabará en <b className="num text-aviso">{eurR(peor.proy)}</b>: unos {eurR(peor.proy - peor.b)} de más.</> : <>Es la que más rápido va, pero al ritmo de ahora acaba en <b className="num text-sube">{eurR(peor.proy)}</b>: dentro.</>) : <>Quedan {eurR(peor.b - peor.sp)}.</>} La raya negra es el presupuesto.</p>
      </div>
    )
  })() : null

  // ---- Lo previsto en los dos próximos meses ----
  const dos = x.meses.slice(1, 3)
  const maxDos = Math.max(1, ...dos.flatMap((z) => [z.entra, z.fijos + z.dia + z.aDeudas]))
  const dosMeses = dos.some((z) => z.entra > 0 || z.sale > 0) ? (
    <div className="tarjeta" data-w="dos-meses">
      <TituloTarjeta>Lo que viene en 2 meses</TituloTarjeta>
      <div className="flex flex-col gap-3">
        {dos.map((z) => {
          const queda = z.entra - z.fijos - z.dia - z.aDeudas
          return (
            <div key={z.k}>
              <div className="flex items-baseline justify-between"><b className="text-[14.5px]">{cap(mesLargo(z.k).toLowerCase())}</b><b className={`num text-[14.5px] ${queda >= 0 ? 'text-sube' : 'text-baja'}`}>{queda >= 0 ? 'sobran ' : 'faltan '}{eurR(Math.abs(queda))}</b></div>
              <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-fondo"><div className="h-full rounded-full bg-sube" style={{ width: `${(z.entra / maxDos) * 100}%` }} /></div>
              <div className="mt-1 flex h-2.5 overflow-hidden rounded-full bg-fondo">
                <div className="h-full bg-petroleo" style={{ width: `${(z.fijos / maxDos) * 100}%` }} />
                <div className="h-full bg-aviso" style={{ width: `${(z.dia / maxDos) * 100}%` }} />
                <div className="h-full bg-baja" style={{ width: `${(z.aDeudas / maxDos) * 100}%` }} />
              </div>
              <div className="mt-1 text-[12px] text-tinta2">Entra {eurR(z.entra)} · fijos {eurR(z.fijos)} · día a día {eurR(z.dia)}{z.aDeudas > 0 ? ` · deudas ${eurR(z.aDeudas)}` : ''}</div>
              {z.extras?.length ? <div className="text-[12px] text-apagado">Ese mes entra: {z.extras.map((e) => e.n).join(', ')}</div> : null}
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-tinta2">
        <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-sube" />Entra</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-petroleo" />Fijos</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-aviso" />Día a día</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-baja" />Deudas</span>
      </div>
      <p className="nota mt-1">Según lo que tenéis puesto: {mesCorto(dos[0].k)} y {mesCorto(dos[1]?.k ?? dos[0].k)}.</p>
    </div>
  ) : null

  return [
    { id: 'v-carrera', titulo: 'Este mes contra el pasado', desc: 'Dos líneas con lo gastado en el día a día, día a día, este mes y el anterior.', el: carrera, widget: true },
    { id: 'v-categorias', titulo: 'En qué se va el día a día', desc: 'Un círculo con lo gastado por categorías este mes.', el: categorias, widget: true },
    { id: 'v-dos-meses', titulo: 'Lo que viene en 2 meses', desc: 'Lo que entra y sale los dos próximos meses, en barras. Como los «gastos previstos» de las apps de bancos.', el: dosMeses, widget: true },
    { id: 'w-neto', titulo: 'Neto del mes', desc: 'Lo que ha entrado menos lo que ha salido, comparado con el mes pasado.', el: netoEl, widget: true },
    { id: 'w-libre', titulo: 'Libre para gastar', desc: 'Lo que queda en la conjunta después de recibos y deudas del mes. Como el «seguro para gastar» de las apps de iPhone.', el: libre, widget: true },
    { id: 'w-semana-libre', titulo: 'Para gastar esta semana', desc: 'Cuánto podéis gastar de aquí al domingo sin pasaros del mes.', el: semanaEl, widget: true },
    { id: 'w-resumen-semana', titulo: 'La semana pasada', desc: 'Lo gastado la semana pasada, frente a la anterior, en qué y los días que fueron bien.', el: resumen, widget: true },
    { id: 'w-alerta', titulo: 'La categoría a vigilar', desc: 'La categoría que más rápido va, con lo que gastará a este ritmo.', el: alerta, widget: true },
    { id: 'w-comercios', titulo: 'Dónde más gastáis', desc: 'Los sitios (por concepto) donde más se va el día a día.', el: comercios, widget: true },
    { id: 'w-patrimonio', titulo: 'Lo que tenéis menos lo que debéis', desc: 'Ahorro y conjunta menos deudas, en una cifra. Como el «patrimonio» de las apps de bancos.', el: patrimonio, widget: true },
  ]
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
