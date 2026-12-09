import { describe, expect, it } from 'vitest'
import type { Ajustes, Fijo, Movimiento } from '../types'
import { ahorroTotal, consejos, euros, fijosPendientes, nombreMes, resumenMes, sumarMes, ultimosMeses } from './cuentas'

let n = 0
const mov = (tipo: Movimiento['tipo'], importe: number, categoria: string, fecha: string, extra: Partial<Movimiento> = {}): Movimiento =>
  ({ id: String(++n), tipo, importe, categoria, fecha, quien: 'a', mod: 1, ...extra })
const AJ: Ajustes = { nombres: { a: 'A', b: 'B' }, ahorroInicial: 1000, objetivoMes: 300 }

describe('cuentas', () => {
  const movs = [
    mov('ingreso', 2000, 'nomina', '2026-12-01'),
    mov('gasto', 700, 'casa', '2026-12-02'),
    mov('gasto', 300, 'super', '2026-12-05'),
    mov('gasto', 400, 'fuera', '2026-12-06'),
    mov('gasto', 999, 'ocio', '2026-12-07', { borrado: true }),
    mov('ingreso', 2000, 'nomina', '2026-11-01'),
    mov('gasto', 1500, 'casa', '2026-11-03'),
    mov('gasto', 100, 'fuera', '2026-11-10'),
  ]
  it('resumen del mes: totales, ahorro, tasa y reparto, sin contar lo borrado', () => {
    const r = resumenMes(movs, '2026-12')
    expect(r).toMatchObject({ ingresos: 2000, gastos: 1400, ahorro: 600, necesario: 1000, recortable: 400 })
    expect(r.tasa).toBeCloseTo(0.3)
    expect(r.porCategoria.map((c) => c.id)).toEqual(['casa', 'fuera', 'super'])
    expect(r.porCategoria[0].parte).toBeCloseTo(0.5)
    expect(resumenMes(movs, '2026-10').tasa).toBeNull()
  })
  it('ahorro total: lo que había más lo que sobra cada mes', () => {
    expect(ahorroTotal(movs, AJ)).toBe(2000)
    expect(ahorroTotal(movs, AJ, '2026-11')).toBe(1400)
  })
  it('meses', () => {
    expect(sumarMes('2026-12', 1)).toBe('2027-01')
    expect(sumarMes('2027-01', -1)).toBe('2026-12')
    expect(ultimosMeses('2027-01', 3)).toEqual(['2026-11', '2026-12', '2027-01'])
    expect(nombreMes('2026-12')).toBe('diciembre de 2026')
    expect(euros(1234.5)).toMatch(/1\.?235 €/)
  })
  it('fijos: uno por mes, solo cuando llega su día y sin repetir', () => {
    const f = (id: string, dia: number, activo = true): Fijo => ({ id, nombre: id, tipo: 'gasto', importe: 50, categoria: 'suscripciones', dia, quien: 'ab', activo, mod: 1 })
    const fijos = [f('luz', 5), f('gim', 20), f('viejo', 1, false)]
    expect(fijosPendientes(fijos, [], '2026-12-10').map((m) => m.fijo)).toEqual(['luz@2026-12'])
    expect(fijosPendientes(fijos, [mov('gasto', 50, 'suscripciones', '2026-12-05', { fijo: 'luz@2026-12' })], '2026-12-10')).toEqual([])
    expect(fijosPendientes(fijos, [mov('gasto', 50, 'suscripciones', '2026-12-05', { fijo: 'luz@2026-12', borrado: true })], '2026-12-25').map((m) => m.fijo)).toEqual(['gim@2026-12'])
    expect(fijosPendientes(fijos, [], '2026-12-25')[0].fecha).toBe('2026-12-05')
  })
  it('consejos: ritmo de ahorro, categoría que se dispara y meta', () => {
    const c = consejos(movs, { ...AJ, meta: { nombre: 'Colchón', importe: 5000 } }, '2026-12', '2026-12-15')
    expect(c[0]).toMatchObject({ tono: 'bien' })
    expect(c.some((x) => x.tono === 'ojo' && x.texto.includes('Bares'))).toBe(true)
    expect(c.some((x) => x.texto.includes('Colchón') && x.texto.includes('meses'))).toBe(true)
    expect(consejos([], AJ, '2026-12', '2026-12-15')).toHaveLength(1)
    const rojo = consejos([mov('ingreso', 1000, 'nomina', '2027-01-01'), mov('gasto', 1200, 'casa', '2027-01-02')], AJ, '2027-01', '2027-01-10')
    expect(rojo[0].texto).toMatch(/sale más de lo que entra/)
  })
})
