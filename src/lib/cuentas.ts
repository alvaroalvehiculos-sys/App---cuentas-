import type { Ajustes, Fijo, Movimiento } from '../types'
import { categoria } from './categorias'

export const mesDe = (fecha: string) => fecha.slice(0, 7)
export const hoyISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Mes anterior o siguiente: sumarMes('2026-12', 1) → '2027-01' */
export function sumarMes(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const nombreMes = (mes: string, corto = false) => {
  const [a, m] = mes.split('-').map(Number)
  return corto ? MESES[m - 1].slice(0, 3) : `${MESES[m - 1]} de ${a}`
}

export const euros = (n: number, decimales = false) =>
  `${n.toLocaleString('es-ES', { minimumFractionDigits: decimales ? 2 : 0, maximumFractionDigits: decimales ? 2 : 0 })} €`

const vivos = <T extends { borrado?: boolean }>(xs: T[]) => xs.filter((x) => !x.borrado)

export interface ResumenMes {
  mes: string
  ingresos: number
  gastos: number
  /** Lo que queda: ingresos − gastos */
  ahorro: number
  /** Parte de los ingresos que se ahorra (0–1); null si no hay ingresos */
  tasa: number | null
  porCategoria: { id: string; total: number; parte: number }[]
  necesario: number
  recortable: number
}

export function resumenMes(movs: Movimiento[], mes: string): ResumenMes {
  const delMes = vivos(movs).filter((m) => mesDe(m.fecha) === mes)
  const suma = (xs: Movimiento[]) => Math.round(xs.reduce((s, m) => s + m.importe, 0) * 100) / 100
  const gastos = delMes.filter((m) => m.tipo === 'gasto')
  const totalGastos = suma(gastos)
  const ingresos = suma(delMes.filter((m) => m.tipo === 'ingreso'))
  const cats = new Map<string, number>()
  for (const g of gastos) cats.set(g.categoria, (cats.get(g.categoria) ?? 0) + g.importe)
  const porCategoria = [...cats].map(([id, total]) => ({ id, total: Math.round(total * 100) / 100, parte: totalGastos ? total / totalGastos : 0 })).sort((x, y) => y.total - x.total)
  const necesario = suma(gastos.filter((g) => categoria(g.categoria).necesario))
  return {
    mes, ingresos, gastos: totalGastos, ahorro: Math.round((ingresos - totalGastos) * 100) / 100,
    tasa: ingresos > 0 ? (ingresos - totalGastos) / ingresos : null,
    porCategoria, necesario, recortable: Math.round((totalGastos - necesario) * 100) / 100,
  }
}

/** Total ahorrado: lo que había al empezar más lo que ha sobrado (o faltado) cada mes, hasta ese mes incluido */
export function ahorroTotal(movs: Movimiento[], ajustes: Pick<Ajustes, 'ahorroInicial'>, hastaMes?: string): number {
  const t = vivos(movs).filter((m) => !hastaMes || mesDe(m.fecha) <= hastaMes).reduce((s, m) => s + (m.tipo === 'ingreso' ? m.importe : -m.importe), 0)
  return Math.round((ajustes.ahorroInicial + t) * 100) / 100
}

/** Los últimos n meses, del más antiguo al más reciente */
export const ultimosMeses = (mes: string, n: number) => Array.from({ length: n }, (_, i) => sumarMes(mes, i - n + 1))

/**
 * Movimientos que tocan por los gastos e ingresos fijos y aún no están apuntados:
 * uno por fijo y mes, desde el mes dado, en cuanto llega su día.
 */
export function fijosPendientes(fijos: Fijo[], movs: Movimiento[], hoy: string): Omit<Movimiento, 'id' | 'mod'>[] {
  const mes = mesDe(hoy)
  const dia = Number(hoy.slice(8, 10))
  const hechos = new Set(movs.map((m) => m.fijo).filter(Boolean))
  return vivos(fijos)
    .filter((f) => f.activo && f.dia <= dia && !hechos.has(`${f.id}@${mes}`))
    .map((f) => ({
      tipo: f.tipo, importe: f.importe, categoria: f.categoria, quien: f.quien, nota: f.nombre,
      fecha: `${mes}-${String(f.dia).padStart(2, '0')}`, fijo: `${f.id}@${mes}`,
    }))
}

export interface Consejo {
  tono: 'bien' | 'ojo' | 'idea'
  texto: string
}

/** Consejos en cristiano a partir de los números de este mes y de los anteriores */
export function consejos(movs: Movimiento[], ajustes: Ajustes, mes: string, hoy: string): Consejo[] {
  const r = resumenMes(movs, mes)
  const previos = [1, 2, 3].map((n) => resumenMes(movs, sumarMes(mes, -n))).filter((x) => x.gastos > 0 || x.ingresos > 0)
  const out: Consejo[] = []
  if (r.ingresos === 0 && r.gastos === 0) return [{ tono: 'idea', texto: 'Apunta el primer gasto o ingreso del mes y aquí verás cómo vais.' }]

  if (r.tasa != null) {
    const pct = Math.round(r.tasa * 100)
    if (r.tasa >= 0.2) out.push({ tono: 'bien', texto: `Estáis ahorrando el ${pct} % de lo que entra. Por encima del 20 % es muy buen ritmo.` })
    else if (r.tasa >= 0.1) out.push({ tono: 'idea', texto: `Ahorráis el ${pct} % de lo que entra. Está bien; el objetivo clásico es llegar al 20 %.` })
    else if (r.tasa >= 0) out.push({ tono: 'ojo', texto: `Solo se queda el ${pct} % de lo que entra. Mirad abajo qué categoría se puede recortar.` })
    else out.push({ tono: 'ojo', texto: `Este mes sale más de lo que entra: ${euros(-r.ahorro)} de más. Se está tirando de ahorros.` })
  }

  if (ajustes.objetivoMes > 0 && mes === mesDe(hoy)) {
    const falta = ajustes.objetivoMes - r.ahorro
    const [a, m] = mes.split('-').map(Number)
    const quedan = new Date(a, m, 0).getDate() - Number(hoy.slice(8, 10)) + 1
    if (falta <= 0) out.push({ tono: 'bien', texto: `Objetivo del mes cumplido: lleváis ${euros(r.ahorro)} de ${euros(ajustes.objetivoMes)}.` })
    else if (r.ingresos > 0) out.push({ tono: 'idea', texto: `Para ahorrar ${euros(ajustes.objetivoMes)} este mes os podéis gastar ${euros(Math.max(0, Math.floor((r.ahorro - ajustes.objetivoMes) / Math.max(1, quedan))))} al día en los ${quedan} días que quedan.` })
  }

  // Categoría recortable que más ha subido frente a la media de los meses anteriores
  if (previos.length) {
    const subidas = r.porCategoria
      .filter((c) => !categoria(c.id).necesario)
      .map((c) => {
        const media = previos.reduce((s, p) => s + (p.porCategoria.find((x) => x.id === c.id)?.total ?? 0), 0) / previos.length
        return { ...c, media, sube: c.total - media }
      })
      .filter((c) => c.sube > 30 && c.total > c.media * 1.25)
      .sort((x, y) => y.sube - x.sube)
    if (subidas[0]) out.push({ tono: 'ojo', texto: `${categoria(subidas[0].id).nombre}: ${euros(subidas[0].total)} este mes, cuando lo normal son ${euros(Math.round(subidas[0].media))}. Es donde más se ha ido de más.` })
  }

  if (r.gastos > 0) {
    const top = r.porCategoria.find((c) => !categoria(c.id).necesario)
    if (top && top.parte >= 0.15) out.push({ tono: 'idea', texto: `${categoria(top.id).nombre} es el ${Math.round(top.parte * 100)} % del gasto (${euros(top.total)}). Recortar ahí un 20 % son ${euros(Math.round(top.total * 0.2))} más al mes.` })
    if (r.ingresos > 0 && r.necesario / r.ingresos > 0.6) out.push({ tono: 'ojo', texto: `Los gastos necesarios (casa, luz, comida, coche…) se llevan el ${Math.round((r.necesario / r.ingresos) * 100)} % de lo que entra. Por encima del 60 % queda poco margen: toca revisar seguros, tarifas y suscripciones.` })
  }

  if (ajustes.meta && ajustes.meta.importe > 0) {
    const total = ahorroTotal(movs, ajustes)
    const falta = ajustes.meta.importe - total
    const ritmo = [r, ...previos].reduce((s, x) => s + x.ahorro, 0) / (previos.length + 1)
    if (falta <= 0) out.push({ tono: 'bien', texto: `Meta «${ajustes.meta.nombre}» conseguida: tenéis ${euros(total)}.` })
    else if (ritmo > 0) out.push({ tono: 'idea', texto: `Para «${ajustes.meta.nombre}» faltan ${euros(Math.round(falta))}. Al ritmo actual (${euros(Math.round(ritmo))} al mes) llegáis en unos ${Math.ceil(falta / ritmo)} meses.` })
  }
  return out
}
