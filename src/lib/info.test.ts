import { describe, expect, it } from 'vitest'
import type { Config, Mov } from '../types'
import { configInicial } from './config'
import { cambiosEntre, infoEconomia, previstoMes } from './info'

const cfg = (): Config => ({
  ...configInicial(),
  fijos: [
    { id: 'casa', n: 'Casa', a: 1000, cat: 'Casa' },
    { id: 'tele', n: 'Tele', a: 80, cat: 'Plazos', hasta: '2030-01' },
    { id: 'cole', n: 'Cole', a: 250, cat: 'Cole', desde: '2030-03' },
  ],
  ingresos: [{ id: 'nom', n: 'Nómina', cat: 'Nómina', a: 2000 }],
  categorias: [
    { n: 'Casa', tipo: 'gasto', ic: 'house', c: '#000', fx: true },
    { n: 'Plazos', tipo: 'gasto', ic: 'house', c: '#000', fx: true },
    { n: 'Cole', tipo: 'gasto', ic: 'house', c: '#000', fx: true },
    { n: 'Compra', tipo: 'gasto', ic: 'cart', c: '#000', d: true, b: 500 },
    { n: 'Nómina', tipo: 'ingreso', ic: 'wallet', c: '#000', rol: 'nomina' },
  ],
  calendario: [{ m: '2030-01', pagos: [{ d: 'x', a: 300 }] }],
})
const mov = (p: Partial<Mov>): Mov => ({ id: Math.random().toString(), fecha: '2030-01-10', tipo: 'gasto', importe: 0, categoria: 'Compra', concepto: '', quien: 'A', pago: 'conjunta', creado: '2030-01-10T10:00', mod: 0, ...p })

describe('Info', () => {
  it('lo previsto del mes', () => {
    expect(previstoMes(cfg(), [], '2030-01')).toMatchObject({ entra: 2000, fijos: 1080, dia: 500, margen: 420, aDeudas: 300 })
  })
  it('lo que cambia de un mes a otro', () => {
    expect(cambiosEntre(cfg(), '2030-01', '2030-02')).toEqual([{ tipo: 'acaba', n: 'Tele', a: 80 }])
    expect(cambiosEntre(cfg(), '2030-02', '2030-03')).toEqual([{ tipo: 'empieza', n: 'Cole', a: 250 }])
  })
  it('se actualiza con cada gasto apuntado', () => {
    const a = infoEconomia(cfg(), [], [], '2030-01-10')
    const b = infoEconomia(cfg(), [], [mov({ importe: 400 })], '2030-01-10')
    expect(a.diaGastado).toBe(0)
    expect(b.diaGastado).toBe(400)
    expect(b.diaQueda).toBe(100)
    // 100 € para 22 días
    expect(b.porDia).toBeCloseTo(100 / 22, 1)
    expect(b.ritmo).toBe(1240)
    expect(b.ojo.some((o) => o.t.includes('rápido') || o.t.includes('pasaros'))).toBe(true)
    expect(a.cambios.map((c) => c.k)).toEqual(['2030-02', '2030-03'])
  })
})
