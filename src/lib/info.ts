import type { Config, Deuda, Mov } from '../types'
import { ahorro, estadoDeudas, estadoFijos, estadoIngresos, fijosDe, planDeudas, presupuestos, previstoEn } from './calc'
import { diasDelMes, mesDe, mesLargo, moverMes, r2 } from './fmt'
import { loQueViene, ritmoAhorro } from './vista'

/** Lo previsto de un mes: lo que entra, los fijos, el día a día y lo que va a deudas según el plan */
export function previstoMes(cfg: Config, movs: Mov[], k: string) {
  const ing = estadoIngresos(cfg, movs, k)
  const fx = estadoFijos(cfg, movs, k)
  const pres = presupuestos(cfg, movs, k)
  const dia = r2(pres.reduce((a, x) => a + x.b, 0))
  const fijos = r2(fx.total)
  const entra = r2(ing.total)
  const cal = (cfg.calendario ?? []).find((c) => c.m === k)
  const aDeudas = r2(cal?.pagos.reduce((a, p) => a + p.a, 0) ?? 0)
  return { k, entra, fijos, dia, sale: r2(fijos + dia), margen: r2(entra - fijos - dia), aDeudas, nota: cal?.nota, pagos: cal?.pagos ?? [] }
}

export type Cambio = { tipo: 'empieza' | 'acaba' | 'cambia' | 'entra' | 'deja'; n: string; a: number; antes?: number; ingreso?: boolean }

/** Lo que entra de cada ingreso (por nombre) en un mes */
const ingresosEn = (cfg: Config, k: string) => {
  const m = new Map<string, number>()
  for (const i of cfg.ingresos) { const x = previstoEn(i, k)?.a ?? 0; if (x) m.set(i.n, (m.get(i.n) ?? 0) + x) }
  return m
}

/**
 * Lo que cambia de un mes al siguiente: gastos fijos que empiezan o se acaban e ingresos que cambian.
 * Con `luego` (los meses siguientes) no cuenta los ingresos que vuelven a lo de antes enseguida,
 * como una ayuda que entra un mes sí y otro no: eso no es un cambio, es lo normal.
 */
export function cambiosEntre(cfg: Config, antes: string, k: string, luego: string[] = []): Cambio[] {
  const out: Cambio[] = []
  const a = new Map(fijosDe(cfg, antes).map((f) => [f.id, f]))
  const b = new Map(fijosDe(cfg, k).map((f) => [f.id, f]))
  for (const [id, f] of b) if (!a.has(id) && f.a > 0) out.push({ tipo: 'empieza', n: f.n, a: f.a })
  for (const [id, f] of a) if (!b.has(id) && f.a > 0) out.push({ tipo: 'acaba', n: f.n, a: f.a })
  const ia = ingresosEn(cfg, antes), ib = ingresosEn(cfg, k)
  const siguientes = luego.map((m) => ingresosEn(cfg, m))
  for (const n of new Set([...ia.keys(), ...ib.keys()])) {
    const x = ia.get(n) ?? 0, y = ib.get(n) ?? 0
    if (Math.abs(x - y) < 0.5) continue
    // Vuelve enseguida a lo de antes (o, si ha dejado de entrar, vuelve a entrar): no es un cambio de verdad
    if (siguientes.some((s) => { const z = s.get(n) ?? 0; return Math.abs(z - x) < 0.5 || (y === 0 && z > 0) }) ) continue
    out.push(x === 0 ? { tipo: 'entra', n, a: y, ingreso: true } : y === 0 ? { tipo: 'deja', n, a: x, ingreso: true } : { tipo: 'cambia', n, a: y, antes: x, ingreso: true })
  }
  return out
}

/** Lo que suma o resta al mes un cambio */
export const efecto = (c: Cambio) => (c.ingreso ? (c.tipo === 'deja' ? -c.a : c.tipo === 'entra' ? c.a : c.a - (c.antes ?? 0)) : c.tipo === 'acaba' ? c.a : -c.a)

/** Todo lo que enseña la pestaña Info: se calcula con lo apuntado, así que cambia en cuanto se apunta algo */
/** Un aviso de «Ojo con esto». `que` dice qué ventana abre al tocarlo */
export type Aviso = { que: 'cat' | 'dia' | 'sinPresu' | 'meses' | 'justos' | 'plan' | 'pagos'; cat?: string; meses?: string[]; nivel: 'mal' | 'ojo'; t: string; x: string }
/** Lo que identifica un aviso para poder ocultarlo un mes */
export const claveAviso = (a: Aviso) => a.que + (a.cat ? ':' + a.cat : '') + (a.meses ? ':' + a.meses.join(',') : '')

export function infoEconomia(cfg: Config, deudas: Deuda[], movs: Mov[], hoy: string) {
  const mes = mesDe(hoy)
  const dia = Number(hoy.slice(8))
  const diasMes = diasDelMes(mes)
  const diasQuedan = diasMes - dia + 1

  // ---- Este mes ----
  const ing = estadoIngresos(cfg, movs, mes)
  const fx = estadoFijos(cfg, movs, mes)
  const pres = presupuestos(cfg, movs, mes)
  const ahora = previstoMes(cfg, movs, mes)
  // Todo lo que ha entrado de verdad este mes (lo previsto y lo que no)
  const cobrado = r2(movs.reduce((a, m) => a + (m.tipo === 'ingreso' && m.fecha.startsWith(mes) ? m.importe : 0), 0))
  const fijosPagado = r2(fx.filas.reduce((a, r) => a + r.pagado, 0))
  const diaGastado = r2(pres.reduce((a, x) => a + (x.b > 0 ? x.sp : 0), 0))
  const sinPresu = r2(pres.reduce((a, x) => a + (x.b > 0 || x.c.rol ? 0 : x.sp), 0))
  const diaQueda = r2(ahora.dia - diaGastado)
  const porDia = diasQuedan > 0 && diaQueda > 0 ? r2(diaQueda / diasQuedan) : 0
  // Al ritmo que vais, lo que se habrá gastado en el día a día a fin de mes
  const ritmo = dia >= 3 ? r2((diaGastado / dia) * diasMes) : null

  // ---- A dónde va cada 100 € ----
  const partidas = [
    ...fx.filas.map((r) => ({ n: r.i.n, a: r.i.a, fijo: true })),
    ...pres.filter((x) => x.b > 0).map((x) => ({ n: x.c.n, a: x.b, fijo: false })),
  ].sort((a, b) => b.a - a.a)
  const base = ahora.entra > 0 ? ahora.entra : ahora.sale
  const de100 = partidas.map((p) => ({ ...p, de100: base > 0 ? r2((p.a / base) * 100) : 0 }))

  // ---- Los próximos 12 meses ----
  const meses = Array.from({ length: 13 }, (_, i) => previstoMes(cfg, movs, moverMes(mes, i)))
  const cambios = meses
    .slice(1)
    .map((x, i) => {
      const lista = cambiosEntre(cfg, meses[i].k, x.k, [moverMes(x.k, 1), moverMes(x.k, 2)])
      return { ...x, cambios: lista, efecto: r2(lista.reduce((a, c) => a + efecto(c), 0)) }
    })
    .filter((x) => x.cambios.length > 0)
  // Ingresos que no entran todos los meses (ayudas…): en qué meses entran
  const extrasDe = (k: string) => {
    const normal = ingresosEn(cfg, moverMes(mes, 0))
    return [...ingresosEn(cfg, k).entries()].filter(([n]) => cfg.ingresos.some((i) => i.n === n && (i.soloPorMes || i.porMes || i.sinMes))).map(([n, a]) => ({ n, a, normal: normal.get(n) ?? 0 }))
  }
  const anio = meses.slice(1)
  const enUnAnio = {
    entra: r2(anio.reduce((a, x) => a + x.entra, 0)),
    fijos: r2(anio.reduce((a, x) => a + x.fijos, 0)),
    dia: r2(anio.reduce((a, x) => a + x.dia, 0)),
    margen: r2(anio.reduce((a, x) => a + x.margen, 0)),
    aDeudas: r2(anio.reduce((a, x) => a + x.aDeudas, 0)),
  }
  // Lo que más se paga en un año (gastos fijos, contando cuándo empiezan y acaban)
  const porFijo = new Map<string, number>()
  for (const x of anio) for (const f of fijosDe(cfg, x.k)) porFijo.set(f.n, (porFijo.get(f.n) ?? 0) + f.a)
  const fijosAnio = [...porFijo.entries()].map(([n, a]) => ({ n, a: r2(a) })).sort((a, b) => b.a - a.a)

  // ---- Deudas y ahorro ----
  const ed = estadoDeudas(deudas, movs, hoy)
  const pd = planDeudas(cfg, deudas, movs, hoy)
  const ah = ahorro(cfg, movs)
  const ra = ritmoAhorro(cfg, movs, hoy)
  const lqv = loQueViene(cfg, deudas, movs, hoy)

  // ---- Ojo con esto ----
  const ojo: Aviso[] = []
  for (const a of lqv.avisos.slice(0, 3))
    ojo.push(a.tipo === 'pasada' ? { que: 'cat', cat: a.cat, nivel: 'mal', t: `${a.cat}: os habéis pasado`, x: `${r2(a.por)} € por encima de lo puesto este mes.` } : { que: 'cat', cat: a.cat, nivel: 'ojo', t: `${a.cat}: vais a pasaros`, x: `Al ritmo de este mes, unos ${Math.round(a.por)} € por encima a fin de mes.` })
  if (ahora.dia > 0 && ritmo != null && ritmo > ahora.dia * 1.05 && diaGastado <= ahora.dia)
    ojo.push({ que: 'dia', nivel: 'ojo', t: 'El día a día va rápido', x: `Al ritmo que vais acabaríais el mes en unos ${Math.round(ritmo)} €, y tenéis puestos ${Math.round(ahora.dia)} €.` })
  if (ahora.dia > 0 && diaGastado > ahora.dia + 0.005)
    ojo.push({ que: 'dia', nivel: 'mal', t: 'Día a día pasado de presupuesto', x: `Lleváis ${Math.round(diaGastado)} € de ${Math.round(ahora.dia)} €.` })
  if (sinPresu > 0) ojo.push({ que: 'sinPresu', nivel: 'ojo', t: 'Gastos sin presupuesto', x: `Este mes lleváis ${Math.round(sinPresu)} € en categorías sin presupuesto puesto.` })
  const malos = anio.filter((x) => x.entra > 0 && x.margen < 0)
  if (ahora.entra > 0 && ahora.margen < 0) ojo.push({ que: 'meses', meses: [mes], nivel: 'mal', t: 'Este mes sale más de lo que entra', x: `Faltan ${Math.round(-ahora.margen)} € entre lo previsto que entra y lo que sale.` })
  if (malos.length) ojo.push({ que: 'meses', meses: malos.map((x) => x.k), nivel: 'mal', t: malos.length === 1 ? `Un mes en negativo: ${mesLargo(malos[0].k).toLowerCase()}` : `${malos.length} meses en negativo`, x: `Lo previsto que sale supera a lo que entra en ${malos.map((x) => mesLargo(x.k).toLowerCase()).join(', ')}.` })
  const justos = anio.filter((x) => x.entra > 0 && x.margen >= 0 && x.margen < 100)
  if (justos.length) ojo.push({ que: 'justos', meses: justos.map((x) => x.k), nivel: 'ojo', t: 'Meses muy justos', x: `Sobran menos de 100 € en ${justos.map((x) => mesLargo(x.k).toLowerCase()).join(', ')}.` })
  if (pd?.atrasado) ojo.push({ que: 'plan', nivel: 'ojo', t: 'Plan de deudas con retraso', x: `Vais ${Math.round(-pd.diferencia)} € por detrás de lo previsto.` })
  const deudaMes = pd?.toca.filter((x) => x.falta > 0) ?? []
  if (deudaMes.length) ojo.push({ que: 'pagos', nivel: 'ojo', t: 'Pagos del plan este mes', x: deudaMes.map((x) => `${x.nombre}: ${Math.round(x.falta)} €`).join(' · ') })

  return {
    mes, dia, diasMes, diasQuedan,
    ahora, cobrado, ingPend: r2(ing.pend), fijosPagado, fijosPend: r2(fx.pend), nFijos: fx.filas.length, fijosHechos: fx.pagados,
    diaGastado, diaQueda, porDia, ritmo, sinPresu,
    de100, meses: meses.map((x) => ({ ...x, extras: extrasDe(x.k) })), cambios, enUnAnio, fijosAnio,
    deudas: { queda: r2(ed.queda), ini: r2(ed.ini), pagado: r2(ed.pagado), siguiente: ed.siguiente, fin: pd?.fin ?? null, toca: pd?.toca ?? [] },
    ahorro: { total: ah.total, media: ra.media, previsto: ra.previsto, siguiente: ra.siguiente, llega: ra.llega },
    finMes: lqv.finMes, haySaldo: cfg.saldoInicial != null,
    ojo,
  }
}
export type InfoEconomia = ReturnType<typeof infoEconomia>
