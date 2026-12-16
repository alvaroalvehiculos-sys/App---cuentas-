import type { Config, Deuda, Mov } from '../types'
import { parseImporte } from './fmt'

/** Lee texto con columnas (copiado de una hoja de cálculo o un CSV) */
export function leerTabla(texto: string): string[][] {
  const t = texto.replace(/\r\n?/g, '\n').trim()
  const primera = t.split('\n')[0] ?? ''
  const cuenta = (c: string) => primera.split(c).length
  const sep = primera.includes('\t') ? '\t' : cuenta('|') > Math.max(cuenta(';'), cuenta(',')) ? '|' : cuenta(';') > cuenta(',') ? ';' : ','
  const filas: string[][] = []
  let fila: string[] = []
  let celda = ''
  let comillas = false
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]
    if (comillas) {
      if (ch === '"' && t[i + 1] === '"') { celda += '"'; i++ }
      else if (ch === '"') comillas = false
      else celda += ch
    } else if (ch === '"' && celda === '') comillas = true
    else if (ch === sep) { fila.push(celda); celda = '' }
    else if (ch === '\n') { fila.push(celda); filas.push(fila); fila = []; celda = '' }
    else celda += ch
  }
  fila.push(celda)
  filas.push(fila)
  return filas.map((f) => f.map((c) => c.trim()))
}

function leerFecha(s: string): string | null {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s)
  if (!m) return null
  return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
}
const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Convierte la lista de movimientos de la app antigua (Fecha, Tipo, Importe, …, Categoría, Concepto, Quién, Cuenta, Nota)
 * en movimientos de esta app. No repite los que ya están.
 */
const dias = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5

/**
 * Con `parecidos`, tampoco trae lo que ya parece apuntado a mano: mismo importe y tipo con tres días o menos de diferencia,
 * o un recibo fijo que ese mes ya figura como pagado. Sirve para volcar un extracto del banco sin duplicar.
 */
export function movimientosPegados(texto: string, cfg: Config, deudas: Deuda[], yaHay: Mov[], parecidos = false): { nuevos: Omit<Mov, 'id' | 'mod'>[]; repetidos: number; malos: number } {
  const filas = leerTabla(texto)
  const cab = filas[0]?.map((c) => c.toLowerCase()) ?? []
  const col = (...ns: string[]) => cab.findIndex((c) => ns.some((n) => c.startsWith(n)))
  const iF = col('fecha'), iT = col('tipo'), iI = col('importe'), iC = col('categor'), iN = col('concepto'), iQ = col('qui'), iP = col('cuenta', 'pago'), iNota = col('nota'), iA = col('destino', 'va a')
  if (iF < 0 || iT < 0 || iI < 0 || iC < 0) throw new Error('No encuentro las columnas Fecha, Tipo, Importe y Categoría. Copia la hoja entera, con la primera fila.')
  const clave = (m: Pick<Mov, 'fecha' | 'tipo' | 'importe' | 'categoria' | 'concepto'>) => [m.fecha, m.tipo, m.importe.toFixed(2), m.categoria, m.concepto].join('|').toLowerCase()
  const vistos = new Map<string, number>()
  for (const m of yaHay) vistos.set(clave(m), (vistos.get(clave(m)) ?? 0) + 1)
  const libres = yaHay.map((m) => ({ m, usado: false }))
  const nuevos: Omit<Mov, 'id' | 'mod'>[] = []
  let repetidos = 0, malos = 0
  filas.slice(1).forEach((f, n) => {
    if (f.every((c) => !c)) return
    const fecha = leerFecha(f[iF] ?? '')
    const importe = Math.abs(parseImporte(f[iI]))
    const traspaso = /^trasp/i.test(f[iT] ?? '')
    if (!fecha || !(importe > 0) || (!f[iC] && !traspaso)) return void malos++
    const tipo = traspaso ? 'traspaso' : /^ingreso/i.test(f[iT] ?? '') ? 'ingreso' : 'gasto'
    const categoria = traspaso ? 'Traspaso' : f[iC]
    const concepto = iN >= 0 ? f[iN] ?? '' : ''
    const m: Omit<Mov, 'id' | 'mod'> = { fecha, tipo, importe, categoria, concepto, quien: iQ >= 0 ? f[iQ] ?? '' : '', pago: 'conjunta', creado: new Date(Date.now() + n).toISOString() }
    const k = clave(m)
    if ((vistos.get(k) ?? 0) > 0) { vistos.set(k, vistos.get(k)! - 1); return void repetidos++ }
    if (parecidos) {
      const igualito = libres.find((x) => !x.usado && x.m.tipo === tipo && Math.abs(x.m.importe - importe) < 0.005 && dias(x.m.fecha, fecha) <= 3)
      if (igualito) { igualito.usado = true; return void repetidos++ }
    }
    const p = iP >= 0 ? f[iP] ?? '' : ''
    if (igual(p, 'efectivo')) m.pago = 'efectivo'
    else if (p && !igual(p, 'conjunta') && !igual(p, 'cuenta')) m.pago = cfg.cuentas.find((c) => igual(c.nombre, p))?.id ?? p
    if (iNota >= 0 && /ya estaba/i.test(f[iNota] ?? '')) m.noSaldo = true
    if (traspaso) {
      // De dónde sale va en «Cuenta» y a dónde llega en «Destino»; lo que no se reconoce es la conjunta
      const sitio = (x: string) => (!x || igual(x, 'conjunta') ? 'conjunta' : cfg.cuentas.find((c) => igual(c.nombre, x))?.id ?? null)
      const de = sitio(p), a = sitio(iA >= 0 ? f[iA] ?? '' : '')
      if (!de || !a || de === a) return void malos++
      m.pago = de
      m.a = a
      nuevos.push(m)
      return
    }
    if (tipo === 'gasto') {
      // «Gastos varios · luz» también cuenta como pago del fijo «Gastos varios»
      const fijo = cfg.fijos.find((x) => x.cat === categoria && (igual(x.n, concepto) || concepto.toLowerCase().startsWith(x.n.toLowerCase() + ' · ')))
      if (fijo) {
        if (parecidos && !fijo.multi && [...yaHay, ...nuevos].some((y) => y.fijo === fijo.id && y.fecha.slice(0, 7) === fecha.slice(0, 7))) return void repetidos++
        m.fijo = fijo.id
      }
      const d = deudas.find((x) => igual('Pago a ' + x.nombre, concepto))
      if (d) m.deuda = d.id
    } else {
      const prev = cfg.ingresos.find((x) => !x.multi && x.cat === categoria && igual(x.n, concepto))
      if (prev) m.prev = prev.id
    }
    nuevos.push(m)
  })
  return { nuevos, repetidos, malos }
}

export function aCSV(movs: Mov[], pago: (p: string) => string): string {
  const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`
  const filas = [...movs].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creado.localeCompare(b.creado)).map((m) =>
    [m.fecha.split('-').reverse().join('/'), m.tipo === 'gasto' ? 'Gasto' : 'Ingreso', m.importe.toFixed(2).replace('.', ','), ((m.tipo === 'gasto' ? -1 : 1) * m.importe).toFixed(2).replace('.', ','), m.categoria, m.concepto, m.quien, pago(m.pago), m.noSaldo ? 'Ya estaba pagado/cobrado al empezar' : ''].map(q).join(';'),
  )
  return '﻿' + ['Fecha;Tipo;Importe (€);Con signo (€);Categoría;Concepto;Quién;Cuenta;Nota', ...filas].join('\r\n')
}
