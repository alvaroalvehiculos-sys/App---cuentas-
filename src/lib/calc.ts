import type { Categoria, Config, Deuda, Fijo, IngresoPrevisto, Mov } from '../types'
import { catDe } from './config'
import { diasDelMes, mesDe, moverMes, r2 } from './fmt'

export const esConj = (p?: string) => !p || p === 'conjunta' || p === 'efectivo'
export const signo = (m: Mov) => (m.tipo === 'ingreso' ? m.importe : -m.importe)
export const delMes = (movs: Mov[], k: string) => movs.filter((m) => m.fecha.startsWith(k))
export const suma = (movs: Mov[], tipo?: Mov['tipo']) => movs.reduce((a, m) => a + (!tipo || m.tipo === tipo ? m.importe : 0), 0)
export const ordenDesc = (a: Mov, b: Mov) => b.fecha.localeCompare(a.fecha) || b.creado.localeCompare(a.creado)

const conRol = (cfg: Config, rol: Categoria['rol']) => new Set(cfg.categorias.filter((c) => c.rol === rol).map((c) => c.n))

/**
 * ¿Este movimiento cambia un saldo escrito el día `fecha`?
 * No, si es anterior a ese día o si se apuntó ese mismo día antes de escribir el saldo
 * (entonces la cifra del banco ya lo llevaba dentro y se restaría dos veces).
 */
export const cuentaDesde = (m: Mov, fecha?: string, momento?: string) =>
  !m.noSaldo && (!fecha || m.fecha > fecha || (m.fecha === fecha && (!momento || m.creado > momento)))
export const haySaldo = (cfg: Config) => cfg.saldoInicial != null && isFinite(cfg.saldoInicial) && !!cfg.fechaInicial
/** ¿Cuenta para el saldo de la conjunta? Sin saldo de partida cuenta todo lo apuntado, partiendo de cero */
export const enSaldo = (cfg: Config, m: Mov) => (haySaldo(cfg) ? cuentaDesde(m, cfg.fechaInicial, cfg.saldoMomento) : !m.noSaldo)

/** Saldo de la cuenta conjunta: saldo de partida (o cero si aún no se ha puesto) más lo que entra y menos lo que sale */
/** Los traspasos vistos desde la conjunta: lo que sale de ella resta y lo que le llega suma */
export function traspasosConjunta(cfg: Config): Mov[] {
  const r: Mov[] = []
  for (const t of cfg.traspasos ?? []) {
    if (t.pago === 'conjunta' && t.a !== 'conjunta') r.push({ ...t, tipo: 'gasto', pago: 'conjunta' })
    else if (t.a === 'conjunta' && t.pago !== 'conjunta') r.push({ ...t, tipo: 'ingreso', pago: 'conjunta' })
  }
  return r
}

export function saldoConjunta(cfg: Config, movs: Mov[]): number {
  let s = haySaldo(cfg) ? cfg.saldoInicial! : 0
  for (const m of movs) if (esConj(m.pago) && enSaldo(cfg, m)) s += signo(m)
  for (const m of traspasosConjunta(cfg)) if (enSaldo(cfg, m)) s += signo(m)
  return r2(s)
}

export function saldoCuenta(cfg: Config, movs: Mov[], id: string): number | null {
  const c = cfg.cuentas.find((x) => x.id === id)
  const s = cfg.saldos[id]
  if (!c || c.tipo === 'credito') return null
  const ahorro = conRol(cfg, 'ahorro')
  let t = s?.saldo ?? 0
  let toca = !!s
  for (const m of movs) {
    if (!cuentaDesde(m, s?.fecha, s?.momento)) continue
    if (c.tipo === 'ahorro') {
      if (m.tipo === 'gasto' && ahorro.has(m.categoria)) { t += m.importe; toca = true }
    } else if (m.pago === id) { t += signo(m); toca = true }
  }
  for (const m of cfg.traspasos ?? []) {
    if (m.pago === m.a || !cuentaDesde(m, s?.fecha, s?.momento)) continue
    if (m.pago === id) { t -= m.importe; toca = true }
    else if (m.a === id) { t += m.importe; toca = true }
  }
  // Sin saldo puesto y sin nada apuntado en ella, no hay nada que enseñar
  return toca ? r2(t) : null
}

/**
 * Lo que hay que guardar al poner a mano el saldo de una cuenta. En las de ahorro, además, la cifra
 * queda en el historial (una por día y cuenta) para poder ver después cómo ha ido creciendo.
 */
export function ponerSaldo(k: Config, id: string, saldo: number, hoy: string): Partial<Config> {
  const nuevo = { saldo, fecha: hoy, momento: new Date().toISOString() }
  const cambio: Partial<Config> = { saldos: { ...k.saldos, [id]: nuevo } }
  if (k.cuentas.find((c) => c.id === id)?.tipo === 'ahorro') {
    const antes = (k.historialAhorro ?? []).filter((x) => !(x.c === id && x.fecha === hoy))
    // La cifra que había puesta antes también vale como punto de la historia
    const previo = k.saldos[id]
    if (previo && previo.fecha !== hoy && !antes.some((x) => x.c === id && x.fecha === previo.fecha)) antes.push({ c: id, ...previo })
    cambio.historialAhorro = [...antes, { c: id, ...nuevo }].sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-500)
  }
  return cambio
}

export const OBJETIVOS_AHORRO = [1000, 5000, 10000]
/** Lo ahorrado (lo que hay en las cuentas de ahorro, o lo apartado si no hay ninguna) frente a los objetivos */
export function ahorro(cfg: Config, movs: Mov[]) {
  const cuentas = cfg.cuentas.filter((c) => c.tipo === 'ahorro')
  const cat = conRol(cfg, 'ahorro')
  const total = cuentas.length
    ? r2(cuentas.reduce((a, c) => a + (saldoCuenta(cfg, movs, c.id) ?? 0), 0))
    : r2(movs.reduce((a, m) => a + (m.tipo === 'gasto' && !m.noSaldo && cat.has(m.categoria) ? m.importe : 0), 0))
  const objetivos = [...(cfg.objetivosAhorro?.length ? cfg.objetivosAhorro : OBJETIVOS_AHORRO)].sort((a, b) => a - b)
  return { total, sinPoner: cuentas.length > 0 && cuentas.every((c) => !cfg.saldos[c.id]), objetivos: objetivos.map((o) => ({ o, p: o > 0 ? Math.max(0, Math.min(1, total / o)) : 0, falta: Math.max(0, r2(o - total)) })) }
}

/** Lo gastado en el mes con una tarjeta de crédito (se cobra al mes siguiente) */
export const gastoCredito = (movs: Mov[], id: string, k: string) =>
  delMes(movs, k).reduce((a, m) => a + (m.tipo === 'gasto' && m.pago === id ? m.importe : 0), 0)

/**
 * Lo que se lleva gastado con la tarjeta este mes. Si ese mes se ha puesto la cifra a mano (la que dice el banco),
 * parte de ella y suma solo lo apuntado después.
 */
export function debeCredito(cfg: Config, movs: Mov[], id: string, k: string): number {
  const s = cfg.saldos[id]
  if (!s || !s.fecha.startsWith(k)) return r2(gastoCredito(movs, id, k))
  return r2(s.saldo + delMes(movs, k).reduce((a, m) => a + (m.tipo === 'gasto' && m.pago === id && cuentaDesde(m, s.fecha, s.momento) ? m.importe : 0), 0))
}

// ---------- Gastos fijos ----------
export const fijosDe = (cfg: Config, k: string) => cfg.fijos.filter((i) => (!i.desde || k >= i.desde) && (!i.hasta || k <= i.hasta))

function movDelFijo(item: Fijo, lista: Fijo[], gastos: Mov[]): Mov | null {
  const porId = gastos.find((x) => x.fijo === item.id)
  if (porId) return porId
  const iguales = lista.filter((i) => i.cat === item.cat)
  if (iguales.length === 1) return gastos.find((x) => !x.fijo && x.categoria === item.cat) ?? null
  return gastos.find((x) => !x.fijo && x.categoria === item.cat && x.concepto.trim().toLowerCase() === item.n.toLowerCase()) ?? null
}

export function estadoFijos(cfg: Config, movs: Mov[], k: string) {
  const lista = fijosDe(cfg, k)
  const gastos = delMes(movs, k).filter((m) => m.tipo === 'gasto')
  const filas = lista.map((i) => {
    if (i.multi) {
      // Se paga a trozos: cuenta lo que se lleva pagado y falta el resto
      const suyos = gastos.filter((x) => x.fijo === i.id)
      const pagado = r2(suyos.reduce((a, x) => a + x.importe, 0))
      return { i, m: null as Mov | null, pagado, n: suyos.length, hecho: pagado >= i.a - 0.005, falta: Math.max(0, r2(i.a - pagado)) }
    }
    const m = movDelFijo(i, lista, gastos)
    return { i, m, pagado: m ? m.importe : 0, n: m ? 1 : 0, hecho: !!m, falta: m ? 0 : i.a }
  })
  const total = filas.reduce((a, r) => a + r.i.a, 0)
  return { filas, total, pagados: filas.filter((r) => r.hecho).length, pend: r2(filas.reduce((a, r) => a + r.falta, 0)) }
}

// ---------- Ingresos previstos ----------
export function previstoEn(i: IngresoPrevisto, k: string): { a: number; sub?: string } | null {
  if (i.sinMes?.includes(k)) return null
  const p = i.porMes?.[k]
  if (p) return p
  if (i.soloPorMes) return null
  if ((i.desde && k < i.desde) || (i.hasta && k > i.hasta)) return null
  return { a: i.a, sub: i.sub }
}

export function estadoIngresos(cfg: Config, movs: Mov[], k: string) {
  const ing = delMes(movs, k).filter((m) => m.tipo === 'ingreso')
  const usados = new Set<string>()
  const filas = cfg.ingresos.flatMap((def) => {
    const x = previstoEn(def, k)
    if (!x) return []
    const i = { ...def, a: x.a, sub: x.sub }
    if (i.multi) {
      const cobrado = ing.filter((m) => m.categoria === i.cat).reduce((a, m) => a + m.importe, 0)
      return [{ i, cobrado, m: null as Mov | null, ms: [] as Mov[], hecho: cobrado >= i.a, parcial: false }]
    }
    // Puede entrar en dos veces (un anticipo y luego el resto): cuentan todos los cobros apuntados a este ingreso
    const suyos = ing.filter((y) => y.prev === i.id)
    let m: Mov | null = suyos[0] ?? null
    if (!m) {
      const cand = ing.filter((y) => !y.prev && !usados.has(y.id) && y.categoria === i.cat && (!i.quien || y.quien === i.quien))
      // Si hay varios previstos en la misma categoría, el que más se parezca en importe
      m = cand.sort((p, q) => Math.abs(p.importe - i.a) - Math.abs(q.importe - i.a))[0] ?? null
      const otros = cfg.ingresos.filter((o) => o.id !== i.id && o.cat === i.cat && !o.multi && previstoEn(o, k))
      if (m && otros.some((o) => Math.abs(m!.importe - (previstoEn(o, k)?.a ?? 0)) < Math.abs(m!.importe - i.a) && (!o.quien || o.quien === m!.quien))) m = null
    }
    if (m) usados.add(m.id)
    const ms = suyos.length ? suyos : m ? [m] : []
    const cobrado = r2(ms.reduce((a, y) => a + y.importe, 0))
    // Cobrado del todo solo si ha entrado lo previsto (se perdonan unos euros de diferencia)
    const hecho = i.a === 0 || (ms.length > 0 && cobrado >= i.a * 0.98)
    return [{ i, cobrado, m, ms, hecho, parcial: ms.length > 0 && !hecho }]
  })
  const total = filas.reduce((a, r) => a + r.i.a, 0)
  const pend = filas.reduce((a, r) => a + (r.hecho ? 0 : Math.max(0, r.i.a - r.cobrado)), 0)
  return { filas, total, pend, hechos: filas.filter((r) => r.hecho && r.i.a > 0).length, n: filas.filter((r) => r.i.a > 0).length }
}

// ---------- Deudas ----------
export function estadoDeudas(deudas: Deuda[], movs: Mov[], hoy: string) {
  const lista = [...deudas]
    .sort((a, b) => a.orden - b.orden)
    .map((d) => {
      const pagado =
        d.saldaEl && hoy >= d.saldaEl
          ? d.inicial
          : movs.reduce(
              (a, m) =>
                a + (m.tipo === 'gasto' && (!d.desde || m.fecha >= d.desde) && (m.deuda === d.id || (!!m.fijo && !!d.cuotas?.includes(m.fijo))) ? m.importe : 0),
              0,
            )
      return { ...d, pagado, queda: Math.max(0, r2(d.inicial - pagado)), auto: !!(d.cuotas?.length || d.saldaEl) }
    })
  const ini = lista.reduce((a, d) => a + d.inicial, 0)
  const queda = lista.reduce((a, d) => a + d.queda, 0)
  return { lista, ini, queda, pagado: ini - queda, siguiente: lista.find((d) => d.queda > 0 && !d.auto) ?? null }
}
export type EstadoDeuda = ReturnType<typeof estadoDeudas>['lista'][number]

// ---------- Presupuesto por categoría ----------
/** Presupuesto de una categoría en un mes: el de ese mes si lo tiene, o el de siempre */
export const presuDe = (c: Categoria, k: string) => c.bm?.[k] ?? c.b ?? 0
export function presupuestos(cfg: Config, movs: Mov[], k: string) {
  const gastos = delMes(movs, k).filter((m) => m.tipo === 'gasto')
  return cfg.categorias
    .filter((c) => c.tipo === 'gasto' && !c.fx)
    .map((c) => {
      const sp = gastos.reduce((a, m) => a + (m.categoria === c.n ? m.importe : 0), 0)
      const b = presuDe(c, k)
      return { c, sp, b, p: b ? sp / b : 0 }
    })
}

// ---------- Para gastar hasta fin de mes ----------
export function planMes(cfg: Config, movs: Mov[], hoy: string) {
  const mes = mesDe(hoy)
  const diasMes = diasDelMes(mes)
  const diasQuedan = diasMes - Number(hoy.slice(8)) + 1
  const cm = delMes(movs, mes)
  const saldo = saldoConjunta(cfg, movs)
  const fijos = estadoFijos(cfg, movs, mes)
  const meta = typeof cfg.metas[mes] === 'number' ? cfg.metas[mes] : null
  const nomina = conRol(cfg, 'nomina')
  const apartar = new Set([...conRol(cfg, 'ahorro'), ...conRol(cfg, 'deudas')])
  // Dinero que está en la cuenta pero no es para gastar este mes. Aquí manda la fecha, no la hora:
  // aunque se apuntara antes de escribir el saldo, sigue estando dentro de él.
  const desde = (m: Mov) => !m.noSaldo && (!haySaldo(cfg) || m.fecha >= cfg.fechaInicial!)
  // Una nómina es «para el mes que viene» solo si entra a final de mes (desde el día de cierre)
  const finDeMes = (m: Mov) => Number(m.fecha.slice(8)) >= (cfg.diaCierre || 25)
  const cms = cm.filter(desde)
  // Según el plan no son para gastar este mes: las nóminas (pagan el mes siguiente) y
  // los variables, ayudas o extras que aún no se han llevado a deudas o ahorro.
  const nominas = cms.reduce((a, m) => a + (m.tipo === 'ingreso' && nomina.has(m.categoria) && finDeMes(m) ? m.importe : 0), 0)
  const extraEntra = cms.reduce((a, m) => a + (m.tipo === 'ingreso' && !nomina.has(m.categoria) ? m.importe : 0), 0)
  const extraSale = cms.reduce((a, m) => a + (m.tipo === 'gasto' && !m.fijo && apartar.has(m.categoria) ? m.importe : 0), 0)
  const reservar = Math.max(0, extraEntra - extraSale)
  // Recibos del mes que viene ya cobrados (cierre de mes): no cuentan para la meta de este
  const adelantados = movs.reduce((a, m) => a + (m.tipo === 'gasto' && m.fijo && esConj(m.pago) && mesDe(m.fecha) > mes && desde(m) ? m.importe : 0), 0)

  // Todo lo que no es un fijo ni va a deudas o ahorro cuenta: también perros, regalos, «otros»…
  // Así cualquier gasto que se apunte mueve la cifra, tenga o no presupuesto su categoría.
  const fueraDe = new Set(cfg.categorias.filter((c) => c.tipo === 'gasto' && (c.fx || c.rol)).map((c) => c.n))
  const presu = cfg.categorias.reduce((a, c) => a + (c.tipo === 'gasto' && !fueraDe.has(c.n) ? presuDe(c, mes) : 0), 0)
  const gastado = cm.reduce((a, m) => a + (m.tipo === 'gasto' && !m.fijo && !fueraDe.has(m.categoria) ? m.importe : 0), 0)
  const pct = presu ? gastado / presu : 0

  const conPlan = meta != null
  // Lo que quedará en la cuenta cuando se paguen los recibos que faltan (puede ser negativo)
  const trasRecibos = r2(saldo + adelantados - fijos.pend)
  // Lo que de verdad se puede gastar: el dinero que hay, menos los recibos que faltan.
  // Con meta, además se aparta lo que no es para este mes y la propia meta.
  // Puede salir negativo, y se enseña tal cual.
  const libre = conPlan ? r2(trasRecibos - nominas - reservar - meta!) : trasRecibos
  const presuQueda = r2(presu - gastado)
  const alDia = libre > 0 ? libre / diasQuedan : 0
  const estado: 'mal' | 'ojo' | 'bien' = libre < 0 ? 'mal' : libre === 0 || (presu > 0 && pct >= 0.85) ? 'ojo' : 'bien'
  return { presuQueda, mes, diasMes, diasQuedan, saldo, fijos, meta, nominas, reservar, adelantados, presu, gastado, pct, conPlan, libre, trasRecibos, alDia, estado }
}
export type PlanMes = ReturnType<typeof planMes>

/** Tarjeta "Hoy llevas gastado": lo de hoy frente al límite diario */
export function gastoDeHoy(cfg: Config, movs: Mov[], hoy: string, plan: PlanMes) {
  if (!(plan.libre > 0)) return null
  const disp = Math.round(plan.libre)
  if (!(disp > 0)) return null
  const g = movs.reduce((a, m) => {
    if (m.tipo !== 'gasto' || m.fecha !== hoy || m.noSaldo || m.fijo || !esConj(m.pago)) return a
    const c = catDe(cfg, m.categoria)
    return c.fx || c.rol ? a : a + m.importe
  }, 0)
  const limite = Math.max(1, Math.round((disp + g) / plan.diasQuedan))
  const p = g / limite
  return { g, limite, p, queda: limite - g, disp, aviso: p > 1.005 ? 'Te has pasado' : p >= 0.85 ? 'Casi al límite' : p >= 0.6 ? 'Ojo' : 'Vas bien' }
}

/** Verde sin gastar; se va poniendo rojizo al llegar al límite */
export function tono(p: number) {
  if (p > 1.005) return { fill: '#d6402b', track: '#fbe1dc', text: '#b3261e' }
  const x = Math.max(0, Math.min(1, p))
  const h = Math.round(150 - 145 * x)
  return { fill: `hsl(${h},58%,${52 - 6 * x}%)`, track: `hsl(${h},60%,93%)`, text: `hsl(${h},55%,${42 - 2 * x}%)` }
}

/** Cierre de mes: lo marcado como "del mes siguiente" que cae del día de cierre en adelante pasa al día 1 */
export function cierreDeMes<T extends Pick<Mov, 'fecha' | 'categoria' | 'fijo' | 'fechaReal'>>(cfg: Config, m: T): T {
  if (!cfg.diaCierre || Number(m.fecha.slice(8)) < cfg.diaCierre) return m
  const aplica = !!catDe(cfg, m.categoria).sig || !!cfg.fijos.find((f) => f.id === m.fijo)?.sig
  if (!aplica) return m
  return { ...m, fecha: moverMes(mesDe(m.fecha), 1) + '-01', fechaReal: m.fecha }
}

/** Fecha con la que se apunta un fijo o un ingreso del mes que se está viendo */
export function fechaDePago(mesVista: string, hoy: string): string {
  const mes = mesDe(hoy)
  return mesVista === mes ? hoy : mesVista < mes ? `${mesVista}-${String(diasDelMes(mesVista)).padStart(2, '0')}` : `${mesVista}-01`
}

export function pasoBonito(x: number): number {
  if (x <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(x)))
  const n = x / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
}

// ---------- Plan mes a mes: lo previsto frente a lo pagado de verdad ----------
export function planDeudas(cfg: Config, deudas: Deuda[], movs: Mov[], hoy: string) {
  const mes = mesDe(hoy)
  const cal = [...(cfg.calendario ?? [])].sort((a, b) => a.m.localeCompare(b.m))
  if (!cal.length) return null
  const inicio = cal[0].m
  const nombre = (id: string) => deudas.find((d) => d.id === id)?.nombre ?? 'Deuda'
  const real = new Map<string, number>()
  for (const m of movs) if (m.tipo === 'gasto' && m.deuda && m.fecha >= inicio) real.set(m.deuda, (real.get(m.deuda) ?? 0) + m.importe)
  const previsto = (id: string | null, hasta: string) => cal.reduce((a, c) => a + (c.m <= hasta ? c.pagos.reduce((x, p) => x + (!id || p.d === id ? p.a : 0), 0) : 0), 0)
  const ids = new Set(cal.flatMap((c) => c.pagos.map((p) => p.d)))
  const realTotal = [...ids].reduce((a, id) => a + (real.get(id) ?? 0), 0)
  const anterior = moverMes(mes, -1)
  const actual = cal.find((c) => c.m === mes) ?? null
  // Lo que toca este mes por deuda: lo previsto hasta este mes menos lo ya pagado
  const toca = [...ids]
    .map((id) => {
      const esteMes = actual?.pagos.filter((p) => p.d === id).reduce((a, p) => a + p.a, 0) ?? 0
      const falta = Math.max(0, r2(previsto(id, mes) - (real.get(id) ?? 0)))
      return { id, nombre: nombre(id), esteMes, falta, atraso: Math.max(0, r2(falta - esteMes)) }
    })
    .filter((x) => x.esteMes > 0 || x.falta > 0)
  const faltaTotal = toca.reduce((a, x) => a + x.falta, 0)
  const diferencia = r2(realTotal - previsto(null, anterior))
  const totalPrevisto = previsto(null, '9999-12')
  const meses = cal.map((c) => {
    const acum = previsto(null, c.m)
    return { ...c, pagos: c.pagos.map((p) => ({ ...p, nombre: nombre(p.d) })), cumplido: realTotal >= acum - 0.005 && (c.pagos.length > 0 || c.m < mes), pasado: c.m < mes, quedaPrevista: r2(totalPrevisto - acum) }
  })
  return { mes, actual, toca, faltaTotal, diferencia, atrasado: diferencia < -0.005, realTotal, totalPrevisto, meses, fin: [...cal].reverse().find((c) => c.pagos.length)?.m ?? null }
}
