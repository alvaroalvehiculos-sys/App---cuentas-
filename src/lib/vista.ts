import type { Config, Deuda, Mov } from '../types'
import { catDe } from './config'
import { ahorro, cuentaDesde, delMes, enSaldo, esConj, estadoDeudas, estadoFijos, estadoIngresos, haySaldo, planDeudas, planMes, presupuestos, saldoConjunta, signo, traspasosConjunta } from './calc'
import { diasDelMes, mesDe, moverMes, pad, r2 } from './fmt'

// ---------- Lo que viene: lo que falta por pasar este mes y cómo quedará la cuenta ----------
export function loQueViene(cfg: Config, deudas: Deuda[], movs: Mov[], hoy: string) {
  const plan = planMes(cfg, movs, hoy)
  const mes = plan.mes
  const ing = estadoIngresos(cfg, movs, mes)
  const pd = planDeudas(cfg, deudas, movs, hoy)
  const recibos = plan.fijos.filas.filter((r) => r.falta > 0.005).map((r) => ({ id: r.i.id, n: r.i.n, cat: r.i.cat, a: r.falta, dia: r.i.dia })).sort((a, b) => b.a - a.a)
  const cobros = ing.filas.filter((r) => !r.hecho && r.i.a > 0).map((r) => ({ id: r.i.id, n: r.i.n, cat: r.i.cat, a: Math.max(0, r2(r.i.a - r.cobrado)), dia: r.i.dia })).filter((r) => r.a > 0).sort((a, b) => b.a - a.a)
  const entra = r2(cobros.reduce((a, x) => a + x.a, 0))
  const sale = r2(recibos.reduce((a, x) => a + x.a, 0))
  const aDeudas = r2(pd?.faltaTotal ?? 0)
  const diario = plan.presu > 0 ? Math.max(0, plan.presuQueda) : 0
  // Saldo de la conjunta el último día si entra y sale todo lo previsto y se gasta lo que queda de presupuesto
  const finMes = r2(plan.saldo + entra - sale - aDeudas - diario)

  // Categorías que ya se han pasado o que, al ritmo que llevan, se pasarán
  const dia = Number(hoy.slice(8))
  // Lo que cae de aquí a siete días (o tocaba ya y sigue sin apuntar), si se ha puesto el día de cobro
  const pronto = (x: { dia?: number }) => x.dia != null && x.dia <= dia + 7
  const semana = { sale: r2(recibos.filter(pronto).reduce((a, x) => a + x.a, 0)), entra: r2(cobros.filter(pronto).reduce((a, x) => a + x.a, 0)) }
  const avisos = presupuestos(cfg, movs, mes)
    .filter((x) => x.b > 0)
    .flatMap((x): { cat: string; tipo: 'pasada' | 'camino'; por: number }[] => {
      if (x.sp > x.b + 0.005) return [{ cat: x.c.n, tipo: 'pasada', por: r2(x.sp - x.b) }]
      const proy = (x.sp / dia) * plan.diasMes
      if (dia >= 5 && dia < plan.diasMes && x.sp >= x.b * 0.4 && proy > x.b * 1.1) return [{ cat: x.c.n, tipo: 'camino', por: r2(proy - x.b) }]
      return []
    })
    .sort((a, b) => (a.tipo === b.tipo ? b.por - a.por : a.tipo === 'pasada' ? -1 : 1))
  return { mes, saldo: plan.saldo, diasMes: plan.diasMes, recibos, cobros, entra, sale, aDeudas, diario, finMes, meta: plan.meta, avisos, semana, hoyDia: dia, hay: recibos.length + cobros.length > 0 || aDeudas > 0 || diario > 0 }
}

// ---------- Plan vivo: ritmo real y «¿y si ponemos más?» ----------
/** Lo pagado de verdad cada mes a las deudas que no bajan solas, en los últimos meses completos */
export function ritmoDeudas(deudas: Deuda[], movs: Mov[], hoy: string) {
  const mes = mesDe(hoy)
  const ds = estadoDeudas(deudas, movs, hoy)
  const manuales = ds.lista.filter((d) => !d.auto)
  const ids = new Set(manuales.map((d) => d.id))
  const queda = r2(manuales.reduce((a, d) => a + d.queda, 0))
  if (!manuales.length || !movs.length) return null
  const porMes = new Map<string, number>()
  for (const m of movs) if (m.tipo === 'gasto' && m.deuda && ids.has(m.deuda)) porMes.set(mesDe(m.fecha), (porMes.get(mesDe(m.fecha)) ?? 0) + m.importe)
  const primero = movs.reduce((a, m) => (mesDe(m.fecha) < a ? mesDe(m.fecha) : a), mes)
  const completos: string[] = []
  for (let k = moverMes(mes, -1); k >= primero && completos.length < 3; k = moverMes(k, -1)) completos.push(k)
  if (!completos.length) return null
  const media = r2(completos.reduce((a, k) => a + (porMes.get(k) ?? 0), 0) / completos.length)
  const esteMes = porMes.get(mes) ?? 0
  let fin: string | null = null
  if (queda <= 0.005) fin = mes
  else if (media > 0) {
    const resto = queda - Math.max(0, media - esteMes)
    fin = resto <= 0.005 ? mes : moverMes(mes, Math.ceil(resto / media))
  }
  return { media, n: completos.length, queda, esteMes, fin }
}

/** Diferencia en meses entre dos claves «2027-03» */
export const mesesEntre = (a: string, b: string) => {
  const n = (k: string) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7))
  return n(b) - n(a)
}

/**
 * ¿Cuándo se acaban las deudas del plan si cada mes se paga lo que dice el mes a mes y, además, `extra`?
 * Lo que sobra de una deuda ya saldada pasa a la siguiente por orden. No cuenta intereses.
 */
export const simularPlan = (cfg: Config, deudas: Deuda[], movs: Mov[], hoy: string, extra = 0): string | null => simular(cfg, deudas, movs, hoy, extra).fin
/** Mes en que el plan deja saldada cada deuda (las que no bajan solas) */
export const finPorDeuda = (cfg: Config, deudas: Deuda[], movs: Mov[], hoy: string) => simular(cfg, deudas, movs, hoy, 0).porDeuda

function simular(cfg: Config, deudas: Deuda[], movs: Mov[], hoy: string, extra: number): { fin: string | null; porDeuda: Map<string, string> } {
  const porDeuda = new Map<string, string>()
  const mes = mesDe(hoy)
  const ds = estadoDeudas(deudas, movs, hoy)
  const orden = ds.lista.filter((d) => !d.auto && d.queda > 0.005)
  if (!orden.length) return { fin: null, porDeuda }
  const resto = new Map(orden.map((d) => [d.id, d.queda]))
  const pd = planDeudas(cfg, deudas, movs, hoy)
  const cal = new Map((cfg.calendario ?? []).map((c) => [c.m, c.pagos]))
  const ultimo = [...cal.keys()].sort().pop() ?? ''
  const conPagos = [...(cfg.calendario ?? [])].sort((a, b) => a.m.localeCompare(b.m)).filter((c) => c.pagos.length)
  // Cuando el mes a mes se acaba (o no lo hay), se sigue con lo del último mes con pagos o con el ritmo real
  const seguir = conPagos.length ? conPagos[conPagos.length - 1].pagos.reduce((a, p) => a + p.a, 0) : ritmoDeudas(deudas, movs, hoy)?.media ?? 0
  const total = () => [...resto.values()].reduce((a, v) => a + v, 0)
  for (let i = 0; i < 600; i++) {
    const k = moverMes(mes, i)
    let bolsa = Math.max(0, extra)
    const pagos = i === 0 && pd ? pd.toca.map((x) => ({ d: x.id, a: x.falta })) : k <= ultimo ? cal.get(k) ?? [] : null
    if (pagos) {
      for (const p of pagos) {
        const r = resto.get(p.d) ?? 0, paga = Math.min(p.a, r)
        if (r) resto.set(p.d, r - paga)
        bolsa += p.a - paga
      }
    } else bolsa += seguir
    for (const d of orden) {
      const r = resto.get(d.id)!, paga = Math.min(bolsa, r)
      resto.set(d.id, r - paga)
      bolsa -= paga
    }
    for (const d of orden) if (!porDeuda.has(d.id) && resto.get(d.id)! <= 0.005) porDeuda.set(d.id, k)
    if (total() <= 0.005) return { fin: k, porDeuda }
    if (k >= ultimo && seguir + extra <= 0) return { fin: null, porDeuda }
  }
  return { fin: null, porDeuda }
}

// ---------- Resumen: categorías frente al mes anterior, el año y desde el principio ----------
const esVariable = (cfg: Config, m: Mov) => m.tipo === 'gasto' && !m.fijo && !catDe(cfg, m.categoria).fx && !catDe(cfg, m.categoria).rol

/** Gasto del día a día por categoría hasta el día `hasta` («31» = mes entero), frente al mes anterior a esas alturas */
export function comparaCategorias(cfg: Config, movs: Mov[], k: string, hasta: string) {
  const por = (mes: string) => {
    const t = new Map<string, number>()
    for (const m of delMes(movs, mes)) if (esVariable(cfg, m) && m.fecha.slice(8) <= hasta) t.set(m.categoria, (t.get(m.categoria) ?? 0) + m.importe)
    return t
  }
  const a = por(k), b = por(moverMes(k, -1))
  return [...new Set([...a.keys(), ...b.keys()])]
    .map((cat) => ({ cat, ahora: r2(a.get(cat) ?? 0), antes: r2(b.get(cat) ?? 0), dif: r2((a.get(cat) ?? 0) - (b.get(cat) ?? 0)) }))
    .sort((x, y) => Math.max(y.ahora, y.antes) - Math.max(x.ahora, x.antes))
}

/** Lo que va de año: entra, sale y en qué se va más */
export function resumenAnual(movs: Mov[], anio: string) {
  const suyos = movs.filter((m) => m.fecha.startsWith(anio))
  const por = new Map<string, number>()
  let ingresos = 0, gastos = 0
  for (const m of suyos) {
    if (m.tipo === 'ingreso') ingresos += m.importe
    else { gastos += m.importe; por.set(m.categoria, (por.get(m.categoria) ?? 0) + m.importe) }
  }
  const meses = new Set(suyos.map((m) => mesDe(m.fecha))).size
  return { ingresos: r2(ingresos), gastos: r2(gastos), meses, top: [...por.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([cat, v]) => ({ cat, v: r2(v) })) }
}

/** Desde el primer apunte: deuda quitada, dinero apartado para ahorro y meses apuntando */
export function desdeElPrincipio(cfg: Config, deudas: Deuda[], movs: Mov[], hoy: string) {
  if (!movs.length) return null
  const ds = estadoDeudas(deudas, movs, hoy)
  const cat = new Set(cfg.categorias.filter((c) => c.rol === 'ahorro').map((c) => c.n))
  const apartado = r2(movs.reduce((a, m) => a + (m.tipo === 'gasto' && !m.noSaldo && cat.has(m.categoria) ? m.importe : 0), 0))
  const primero = movs.reduce((a, m) => (m.fecha < a ? m.fecha : a), hoy)
  return { primero, meses: mesesEntre(mesDe(primero), mesDe(hoy)) + 1, deudaPagada: r2(ds.pagado), deudaIni: ds.ini, apartado }
}

// ---------- Apuntar rápido: lo que más se repite ----------
/** Gastos que se repiten (misma categoría y concepto) en los últimos cuatro meses. El importe solo se propone si siempre es el mismo. */
export function deSiempre(movs: Mov[], hoy: string, max = 6) {
  const desde = moverMes(mesDe(hoy), -4) + hoy.slice(7)
  const g = new Map<string, { cat: string; concepto: string; n: number; ultimo: string; importes: number[] }>()
  for (const m of [...movs].sort((a, b) => a.creado.localeCompare(b.creado))) {
    if (m.tipo !== 'gasto' || m.fijo || m.prev || m.deuda || !m.concepto.trim() || m.fecha < desde) continue
    const k = m.categoria + '|' + m.concepto.trim().toLowerCase()
    const x = g.get(k) ?? { cat: m.categoria, concepto: m.concepto.trim(), n: 0, ultimo: '', importes: [] }
    x.n++
    x.ultimo = m.creado
    x.concepto = m.concepto.trim()
    x.importes.push(m.importe)
    g.set(k, x)
  }
  return [...g.values()]
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.n - a.n || b.ultimo.localeCompare(a.ultimo))
    .slice(0, max)
    .map((x) => ({ cat: x.cat, concepto: x.concepto, n: x.n, importe: x.importes.every((i) => i === x.importes[0]) ? x.importes[0] : null }))
}

/** «hoy», «mañana», «en 3 días», «día 20» o «tocaba el día 5» */
export function cuandoToca(dia: number | undefined, hoyDia: number): { texto: string; tarde: boolean } | null {
  if (dia == null) return null
  const n = dia - hoyDia
  if (n < 0) return { texto: `tocaba el día ${dia}`, tarde: true }
  return { texto: n === 0 ? 'hoy' : n === 1 ? 'mañana' : n <= 7 ? `en ${n} días (día ${dia})` : `día ${dia}`, tarde: false }
}

// ---------- Cierre de un mes ya pasado ----------
export function cierreMes(cfg: Config, deudas: Deuda[], movs: Mov[], k: string) {
  const suyos = delMes(movs, k)
  if (!suyos.length) return null
  const rolDe = (m: Mov) => catDe(cfg, m.categoria).rol
  let ingresos = 0, gastos = 0, apartado = 0, aDeudas = 0
  const cuotas = new Set(deudas.flatMap((d) => d.cuotas ?? []))
  for (const m of suyos) {
    if (m.tipo === 'ingreso') { ingresos += m.importe; continue }
    gastos += m.importe
    if (rolDe(m) === 'ahorro') apartado += m.importe
    if (m.deuda || (m.fijo && cuotas.has(m.fijo))) aDeudas += m.importe
  }
  const pres = presupuestos(cfg, movs, k).filter((x) => x.b > 0)
  const pasadas = pres.filter((x) => x.sp > x.b + 0.005).map((x) => ({ cat: x.c.n, por: r2(x.sp - x.b) })).sort((a, b) => b.por - a.por)
  const fx = estadoFijos(cfg, movs, k)
  const plan = (cfg.calendario ?? []).find((c) => c.m === k)
  const previsto = plan ? r2(plan.pagos.reduce((a, p) => a + p.a, 0)) : null
  const ids = new Set(plan?.pagos.map((p) => p.d) ?? [])
  const pagadoPlan = r2(suyos.reduce((a, m) => a + (m.tipo === 'gasto' && m.deuda && ids.has(m.deuda) ? m.importe : 0), 0))
  return {
    ingresos: r2(ingresos), gastos: r2(gastos), balance: r2(ingresos - gastos), apartado: r2(apartado), aDeudas: r2(aDeudas),
    conPresu: pres.length, dentro: pres.length - pasadas.length, pasadas,
    fijos: { n: fx.filas.length, pagados: fx.pagados },
    plan: previsto != null && previsto > 0 ? { previsto, pagado: pagadoPlan, cumplido: pagadoPlan >= previsto - 0.005 } : null,
  }
}

/** Media mensual de una categoría en los últimos meses completos con algo apuntado (hasta tres) */
export function mediaCategoria(movs: Mov[], cat: string, hoy: string) {
  const mes = mesDe(hoy)
  const primero = movs.reduce((a, m) => (mesDe(m.fecha) < a ? mesDe(m.fecha) : a), mes)
  const meses: string[] = []
  for (let k = moverMes(mes, -1); k >= primero && meses.length < 3; k = moverMes(k, -1)) meses.push(k)
  if (!meses.length) return null
  const total = movs.reduce((a, m) => a + (m.tipo === 'gasto' && m.categoria === cat && meses.includes(mesDe(m.fecha)) ? m.importe : 0), 0)
  return { media: r2(total / meses.length), n: meses.length }
}

/** Saldo de la conjunta al acabar cada día del mes (hasta hoy, si es el mes en curso) */
export function saldoDiario(cfg: Config, movs: Mov[], k: string, hoy: string) {
  if (k > mesDe(hoy)) return null
  const real = (m: Mov) => m.fechaReal ?? m.fecha
  const cuentan = [...movs.filter((m) => esConj(m.pago)), ...traspasosConjunta(cfg)].filter((m) => enSaldo(cfg, m))
  const ahora = saldoConjunta(cfg, movs)
  const ultimo = k === mesDe(hoy) ? Number(hoy.slice(8)) : diasDelMes(k)
  const desde = haySaldo(cfg) ? cfg.fechaInicial! : cuentan.reduce((a, m) => (real(m) < a ? real(m) : a), hoy)
  const puntos: { dia: number; saldo: number }[] = []
  for (let d = 1; d <= ultimo; d++) {
    const f = `${k}-${pad(d)}`
    if (f < desde) continue
    puntos.push({ dia: d, saldo: r2(ahora - cuentan.reduce((a, m) => a + (real(m) > f ? signo(m) : 0), 0)) })
  }
  if (puntos.length < 2) return null
  const min = puntos.reduce((a, x) => (x.saldo < a.saldo ? x : a)), max = puntos.reduce((a, x) => (x.saldo > a.saldo ? x : a))
  return { puntos, min, max, primero: puntos[0], ultimo: puntos[puntos.length - 1] }
}

// ---------- Ahorro: lo apartado cada mes, el ritmo y cuándo se llega al siguiente objetivo ----------
export function ritmoAhorro(cfg: Config, movs: Mov[], hoy: string) {
  const mes = mesDe(hoy)
  const cat = new Set(cfg.categorias.filter((c) => c.rol === 'ahorro').map((c) => c.n))
  const por = new Map<string, number>()
  for (const m of movs) if (m.tipo === 'gasto' && !m.noSaldo && cat.has(m.categoria)) por.set(mesDe(m.fecha), (por.get(mesDe(m.fecha)) ?? 0) + m.importe)
  const meses = [5, 4, 3, 2, 1, 0].map((i) => moverMes(mes, -i)).map((m) => ({ m, v: r2(por.get(m) ?? 0) }))
  const primero = movs.reduce((a, m) => (mesDe(m.fecha) < a ? mesDe(m.fecha) : a), mes)
  const completos: string[] = []
  for (let k = moverMes(mes, -1); k >= primero && completos.length < 3; k = moverMes(k, -1)) completos.push(k)
  const media = completos.length ? r2(completos.reduce((a, k) => a + (por.get(k) ?? 0), 0) / completos.length) : 0
  const a = ahorro(cfg, movs)
  const siguiente = a.objetivos.find((x) => x.p < 1) ?? null
  // Lo que falta, contando con que este mes se aparta lo de siempre si aún no se ha hecho
  const esteMes = por.get(mes) ?? 0
  const cuando = (falta: number): string | null => {
    if (falta <= 0.005 || !(media > 0)) return null
    const resto = falta - Math.max(0, media - esteMes)
    return resto <= 0.005 ? mes : moverMes(mes, Math.ceil(resto / media))
  }
  const llega = siguiente ? cuando(siguiente.falta) : null
  // Cada objetivo con el mes en que se alcanzaría al ritmo actual
  const objetivos = a.objetivos.map((x) => ({ ...x, llega: cuando(x.falta) }))
  const previsto = (cfg.calendario ?? []).find((c) => c.m === mes)?.ahorro ?? null
  return { ...a, objetivos, meses, media, n: completos.length, esteMes: r2(esteMes), siguiente, llega, previsto }
}

/** Medias de los últimos n meses completos (sin contar el mes en curso): en qué se va el dinero y qué meses fueron más caros */
export function medias(movs: Mov[], hoy: string, n: number) {
  const este = mesDe(hoy)
  const primero = movs.reduce((a, m) => (m.fecha < a ? m.fecha : a), hoy).slice(0, 7)
  let lista = Array.from({ length: n }, (_, i) => moverMes(este, i - n)).filter((k) => k >= primero)
  const enCurso = !lista.length
  if (enCurso) lista = [este]
  const cats = new Map<string, { total: number; por: Map<string, number> }>()
  const meses = lista.map((k) => {
    const por = new Map<string, number>()
    let g = 0, i = 0
    for (const m of delMes(movs, k)) {
      if (m.tipo === 'ingreso') i += m.importe
      else if (m.tipo === 'gasto') {
        g += m.importe
        por.set(m.categoria, (por.get(m.categoria) ?? 0) + m.importe)
        const c = cats.get(m.categoria) ?? { total: 0, por: new Map<string, number>() }
        c.total += m.importe
        c.por.set(k, (c.por.get(k) ?? 0) + m.importe)
        cats.set(m.categoria, c)
      }
    }
    return { k, g: r2(g), i: r2(i), top: [...por.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cat, v]) => ({ cat, v: r2(v) })) }
  })
  const nm = meses.length
  const g = meses.reduce((a, x) => a + x.g, 0), i = meses.reduce((a, x) => a + x.i, 0)
  return {
    pedidos: n, n: nm, enCurso, desde: lista[0], hasta: lista[nm - 1],
    gasto: r2(g / nm), ingreso: r2(i / nm), balance: r2((i - g) / nm), totalGasto: r2(g),
    meses,
    cats: [...cats.entries()].sort((a, b) => b[1].total - a[1].total).map(([cat, c]) => {
      const peor = [...c.por.entries()].sort((a, b) => b[1] - a[1])[0]
      return { cat, total: r2(c.total), media: r2(c.total / nm), p: g ? c.total / g : 0, peor: { k: peor[0], v: r2(peor[1]) } }
    }),
  }
}

const HITOS = [100, 250, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7500, 10000, 12500, 15000, 20000, 25000, 30000, 40000, 50000, 60000, 75000, 100000, 150000, 200000]

/**
 * Cómo ha ido creciendo el ahorro: lo que había al final de cada día en que cambió algo, desde lo primero
 * apuntado hasta hoy. Parte de las cifras puestas a mano (el historial y la de ahora) y suma o resta lo
 * apartado y lo movido entre cuentas. Antes de la primera cifra puesta a mano se calcula hacia atrás.
 */
export function historiaAhorro(cfg: Config, movs: Mov[], hoy: string) {
  const cuentas = cfg.cuentas.filter((c) => c.tipo === 'ahorro')
  const cat = new Set(cfg.categorias.filter((c) => c.rol === 'ahorro').map((c) => c.n))
  type Paso = { fecha: string; creado: string; noSaldo?: boolean; v: number }
  const apartados: Paso[] = movs.filter((m) => m.tipo === 'gasto' && cat.has(m.categoria)).map((m) => ({ fecha: m.fecha, creado: m.creado, noSaldo: m.noSaldo, v: m.importe }))
  const fechas = new Set<string>(apartados.filter((m) => m.fecha <= hoy).map((m) => m.fecha))
  const curvas: ((d: string) => number)[] = []
  if (!cuentas.length) {
    curvas.push((d) => apartados.reduce((a, m) => a + (!m.noSaldo && m.fecha <= d ? m.v : 0), 0))
  } else for (const c of cuentas) {
    const pasos: Paso[] = [...apartados]
    for (const t of cfg.traspasos ?? []) {
      if (t.pago === t.a) continue
      if (t.pago === c.id) pasos.push({ fecha: t.fecha, creado: t.creado, noSaldo: t.noSaldo, v: -t.importe })
      else if (t.a === c.id) pasos.push({ fecha: t.fecha, creado: t.creado, noSaldo: t.noSaldo, v: t.importe })
    }
    for (const p of pasos) if (p.fecha <= hoy) fechas.add(p.fecha)
    const fotos = [...(cfg.historialAhorro ?? []).filter((x) => x.c === c.id), ...(cfg.saldos[c.id] ? [cfg.saldos[c.id]] : [])]
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.momento ?? '').localeCompare(b.momento ?? ''))
    // Una por día: la última que se puso
    const unicas = fotos.filter((x, i) => fotos[i + 1]?.fecha !== x.fecha)
    for (const f of unicas) if (f.fecha <= hoy) fechas.add(f.fecha)
    const como = (m: Paso) => ({ fecha: m.fecha, creado: m.creado, noSaldo: m.noSaldo }) as Mov
    curvas.push((d) => {
      let foto: (typeof unicas)[number] | undefined
      for (const f of unicas) if (f.fecha <= d) foto = f
      if (foto) { const f = foto; return f.saldo + pasos.reduce((a, m) => a + (m.fecha <= d && cuentaDesde(como(m), f.fecha, f.momento) ? m.v : 0), 0) }
      const prim = unicas[0]
      if (prim) return Math.max(0, prim.saldo - pasos.reduce((a, m) => a + (m.fecha > d && !cuentaDesde(como(m), prim.fecha, prim.momento) ? m.v : 0), 0))
      return pasos.reduce((a, m) => a + (!m.noSaldo && m.fecha <= d ? m.v : 0), 0)
    })
  }
  fechas.add(hoy)
  const puntos = [...fechas].sort().map((f) => ({ f, v: r2(curvas.reduce((a, c) => a + c(f), 0)) }))
  // Quita los días en que no cambió nada (salvo el primero y hoy)
  const limpios = puntos.filter((p, i) => i === 0 || i === puntos.length - 1 || p.v !== puntos[i - 1].v)
  const valorEn = (d: string) => { let v = 0; for (const p of limpios) if (p.f <= d) v = p.v; return v }
  const primero = limpios[0]
  // Al final de cada mes (el mes en curso, hoy)
  const meses: { m: string; v: number; cambio: number }[] = []
  if (primero) {
    for (let k = mesDe(primero.f); k <= mesDe(hoy); k = moverMes(k, 1)) {
      const v = k === mesDe(hoy) ? valorEn(hoy) : valorEn(`${k}-31`)
      meses.push({ m: k, v, cambio: r2(v - (meses.length ? meses[meses.length - 1].v : primero.v)) })
    }
  }
  // Cuándo se pasó por primera vez cada cifra redonda (solo las que se cruzaron después de empezar)
  const marcas = [...new Set([...HITOS, ...(cfg.objetivosAhorro ?? [])])].sort((a, b) => a - b)
  const hitos: { o: number; f: string }[] = []
  if (primero) for (const o of marcas) {
    if (primero.v >= o) continue
    const p = limpios.find((x) => x.v >= o)
    if (p) hitos.push({ o, f: p.f })
  }
  return { puntos: limpios, meses, hitos, primero: primero ?? null, hoy: valorEn(hoy), valorEn }
}
