import type { Config, Datos, Mov } from '../types'
import { ordenDesc, suma, type PlanMes } from './calc'
import { nombrePago } from './config'
import { diasDelMes, mesDe, moverMes, r2 } from './fmt'
import type { loQueViene } from './vista'

export function gastoVariable(cfg: Config, m: Mov) {
  return m.tipo === 'gasto' && !m.fijo && !cfg.categorias.some(c => c.tipo === 'gasto' && c.n === m.categoria && (c.fx || c.rol))
}

/** Gastos acumulados al cierre de cada día. No se inventan días futuros ni el día 31 de un mes corto. */
export function seriesGasto(d: Datos, hoy: string, todo: boolean) {
  const mes = mesDe(hoy), ant = moverMes(mes, -1), dia = Number(hoy.slice(8))
  const serie = (k: string, n: number) => {
    const dias = Array<number>(n).fill(0)
    for (const m of d.movs) {
      if (m.borrado || mesDe(m.fecha) !== k || !(todo ? m.tipo === 'gasto' : gastoVariable(d.cfg, m))) continue
      const i = Number(m.fecha.slice(8)) - 1
      if (i >= 0 && i < n) dias[i] += Math.round(m.importe * 100)
    }
    let total = 0
    return dias.map(x => (total += x) / 100)
  }
  const actual = serie(mes, dia)
  const anterior = serie(ant, Math.min(dia, diasDelMes(ant)))
  const comparable = anterior.at(-1)! > 0 && anterior.length === actual.length
  const cambio = comparable ? (actual.at(-1)! / anterior.at(-1)! - 1) * 100 : null
  return { actual, anterior, cambio, mes, ant, dia }
}

/** El extra se suma a lo ya previsto. El margen diario nunca anticipa cobros futuros. */
export function simular(plan: PlanMes, previsto: ReturnType<typeof loQueViene>, importe: number, diario: boolean, cobros: boolean) {
  const coste = r2(importe * (diario ? plan.diasQuedan : 1))
  const libre = r2(plan.libre - coste)
  const cierreBase = r2(previsto.finMes - (cobros ? 0 : previsto.entra))
  const cierre = r2(cierreBase - coste)
  return { coste, libre, alDia: r2(Math.max(0, libre) / plan.diasQuedan), cierreBase, cierre, diferencia: r2(cierre - (plan.meta ?? 0)) }
}

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export interface Filtros {
  texto: string
  mes: string
  tipo: 'todos' | Mov['tipo']
  cuenta: string
  quien: string
  categoria: string
  minimo?: number
  maximo?: number
}
export function buscarMovimientos(d: Datos, f: Filtros) {
  const t = normalizar(f.texto)
  const lista = [...d.movs, ...d.traspasos].filter(m => {
    if (m.borrado || (f.mes && !m.fecha.startsWith(f.mes)) || (f.tipo !== 'todos' && m.tipo !== f.tipo)) return false
    if (f.cuenta && (m.pago || 'conjunta') !== f.cuenta && m.a !== f.cuenta) return false
    if ((f.quien && f.quien !== m.quien) || (f.categoria && m.categoria !== f.categoria)) return false
    if ((f.minimo != null && m.importe < f.minimo) || (f.maximo != null && m.importe > f.maximo)) return false
    return !t || normalizar([m.concepto, m.categoria, m.quien, nombrePago(d.cfg,m.pago), m.a && nombrePago(d.cfg,m.a)].join(' ')).includes(t)
  }).sort(ordenDesc)
  const entra = r2(suma(lista, 'ingreso')), sale = r2(suma(lista, 'gasto'))
  return { lista, entra, sale, neto: r2(entra - sale), movido: r2(suma(lista, 'traspaso')) }
}
