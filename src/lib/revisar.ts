import type { Config, Mov } from '../types'
import { claveBanco } from './extracto'
import { r2 } from './fmt'

const limpio = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const dias = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5
const MOVIDO = /transfer|traspaso|recarga|top.?up|^to |^from |^pago de |enviado a|recibido de/

export interface Carga { cuando: string; ids: string[]; n: number; desde: string; hasta: string; gastos: number; ingresos: number; traspasos: number; mayor: number }

/**
 * La app se mira a sí misma: busca en lo apuntado lo que suele inflar las cifras.
 * No cambia nada: solo devuelve lo que ha encontrado.
 */
export function revisar(cfg: Config, movs: Mov[], traspasos: Mov[] = []) {
  const gi = movs.filter((m) => m.tipo !== 'traspaso')
  const gastos = gi.filter((m) => m.tipo === 'gasto'), ingresos = gi.filter((m) => m.tipo === 'ingreso')
  const total = (l: Mov[]) => r2(l.reduce((a, m) => a + m.importe, 0))

  // 1. Cargas: lo que entró de golpe (un extracto) se reconoce porque se apuntó todo en el mismo instante
  const orden = [...movs, ...traspasos].sort((a, b) => a.creado.localeCompare(b.creado))
  const cargas: Carga[] = []
  let grupo: Mov[] = []
  const cierra = () => {
    if (grupo.length >= 3) {
      const g = grupo.filter((m) => m.tipo === 'gasto'), i = grupo.filter((m) => m.tipo === 'ingreso'), f = grupo.map((m) => m.fecha).sort()
      cargas.push({ cuando: grupo[0].creado, ids: grupo.map((m) => m.id), n: grupo.length, desde: f[0], hasta: f[f.length - 1], gastos: total(g), ingresos: total(i), traspasos: grupo.length - g.length - i.length, mayor: Math.max(...grupo.map((m) => m.importe)) })
    }
    grupo = []
  }
  for (const m of orden) {
    if (grupo.length && Date.parse(m.creado) - Date.parse(grupo[grupo.length - 1].creado) > 3000) cierra()
    grupo.push(m)
  }
  cierra()
  cargas.reverse()

  // 2. Repetidos: mismo día, mismo importe y mismo texto
  const vistos = new Map<string, Mov[]>()
  for (const m of gi) {
    const k = [m.fecha, m.tipo, m.importe.toFixed(2), claveBanco(m.concepto || m.categoria)].join('|')
    vistos.set(k, [...(vistos.get(k) ?? []), m])
  }
  const repetidos = [...vistos.values()].filter((l) => l.length > 1).map((l) => ({ uno: l[0], sobran: l.slice(1) })).sort((a, b) => b.uno.importe * b.sobran.length - a.uno.importe * a.sobran.length)
  const yaSobra = new Set(repetidos.flatMap((x) => x.sobran.map((m) => m.id)))

  // 3. Dinero movido entre cuentas que cuenta dos veces: sale de una como gasto y entra en otra como ingreso, mismo importe y pocos días
  const personas = cfg.personas.map(limpio).filter((p) => p.length > 2)
  const suena = (m: Mov) => { const t = limpio(m.concepto); return MOVIDO.test(t) || personas.some((p) => t.includes(p)) || cfg.cuentas.some((c) => c.nombre.length > 3 && t.includes(limpio(c.nombre))) }
  const libres = ingresos.filter((m) => !yaSobra.has(m.id)).map((m) => ({ m, usado: false }))
  const movidos: { sale: Mov; entra: Mov }[] = []
  for (const g of [...gastos].filter((m) => !yaSobra.has(m.id) && !m.fijo && !m.deuda).sort((a, b) => b.importe - a.importe)) {
    const c = libres.filter((x) => !x.usado && !x.m.prev && Math.abs(x.m.importe - g.importe) < 0.005 && dias(x.m.fecha, g.fecha) <= 3 && (suena(g) || suena(x.m) || g.importe >= 100))
      .sort((a, b) => dias(a.m.fecha, g.fecha) - dias(b.m.fecha, g.fecha))[0]
    if (c) { c.usado = true; movidos.push({ sale: g, entra: c.m }) }
  }
  const enPareja = new Set(movidos.flatMap((x) => [x.sale.id, x.entra.id]))
  // …y los que por el texto parecen dinero entre vosotros aunque no tengan pareja
  const sueltos = gi.filter((m) => !enPareja.has(m.id) && !yaSobra.has(m.id) && !m.fijo && !m.prev && !m.deuda && (() => { const t = limpio(m.concepto); return MOVIDO.test(t) && personas.some((p) => t.includes(p)) })()).sort((a, b) => b.importe - a.importe)

  // 4. Los importes más grandes: si hay un error de lectura, suele estar aquí
  const grandes = [...gi].sort((a, b) => b.importe - a.importe).slice(0, 8)

  const meses = new Set(gi.map((m) => m.fecha.slice(0, 7))).size
  return {
    n: gi.length, meses, gastos: total(gastos), ingresos: total(ingresos),
    cargas, repetidos, movidos, sueltos, grandes,
    sobraRepetidos: r2(repetidos.reduce((a, x) => a + x.uno.importe * x.sobran.length, 0)),
    sobraMovidos: r2(movidos.reduce((a, x) => a + x.sale.importe, 0)),
  }
}
