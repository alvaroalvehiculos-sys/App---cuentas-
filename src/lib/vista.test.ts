import { describe, expect, it } from 'vitest'
import type { Config, Deuda, Mov } from '../types'
import { configInicial } from './config'
import { deSiempre, finPorDeuda, comparaCategorias, desdeElPrincipio, loQueViene, mesesEntre, resumenAnual, ritmoDeudas, simularPlan } from './vista'

let n = 0
const mov = (p: Partial<Mov>): Mov => ({ id: 'v' + ++n, fecha: '2030-03-10', tipo: 'gasto', importe: 10, categoria: 'Compra', concepto: '', quien: 'Uno', pago: 'conjunta', creado: '2030-03-10T10:00:00', mod: 1, ...p })
const deuda = (p: Partial<Deuda>): Deuda => ({ id: 'a', nombre: 'A', inicial: 1000, orden: 1, mod: 1, ...p })
const cfg = (p: Partial<Config> = {}): Config => {
  const c = configInicial()
  return {
    ...c,
    categorias: c.categorias.map((x) => (x.n === 'Compra' ? { ...x, b: 300 } : x)),
    saldoInicial: 1000,
    fechaInicial: '2030-03-01',
    fijos: [{ id: 'alq', n: 'Alquiler', a: 600, cat: 'Alquiler' }, { id: 'luz', n: 'Luz', a: 50, cat: 'Alquiler' }],
    ingresos: [{ id: 'n1', n: 'Nómina', cat: 'Nómina', a: 1500 }],
    ...p,
  }
}

describe('lo que viene', () => {
  it('prevé el saldo de fin de mes con lo que falta por entrar y salir', () => {
    const movs = [mov({ fijo: 'alq', categoria: 'Alquiler', importe: 600, fecha: '2030-03-02' }), mov({ importe: 100 })]
    const v = loQueViene(cfg(), [], movs, '2030-03-10')
    expect(v.saldo).toBe(300)
    expect(v.recibos.map((r) => r.n)).toEqual(['Luz'])
    expect(v.cobros.map((r) => r.a)).toEqual([1500])
    expect(v.diario).toBe(200)
    // 300 + 1500 − 50 − 200
    expect(v.finMes).toBe(1550)
  })
  it('avisa de la categoría que se ha pasado y de la que va camino', () => {
    expect(loQueViene(cfg(), [], [mov({ importe: 320 })], '2030-03-10').avisos[0]).toMatchObject({ cat: 'Compra', tipo: 'pasada', por: 20 })
    const camino = loQueViene(cfg(), [], [mov({ importe: 200 })], '2030-03-10').avisos[0]
    expect(camino).toMatchObject({ cat: 'Compra', tipo: 'camino' })
    expect(camino.por).toBe(320)
    expect(loQueViene(cfg(), [], [mov({ importe: 90 })], '2030-03-10').avisos).toEqual([])
  })
})

describe('plan vivo', () => {
  const deudas = [deuda({ id: 'a', inicial: 1000, orden: 1 }), deuda({ id: 'b', nombre: 'B', inicial: 600, orden: 2 })]
  it('saca el ritmo de los meses completos y cuándo se acabaría', () => {
    const movs = [mov({ fecha: '2030-01-05', deuda: 'a', importe: 100, categoria: 'Deudas' }), mov({ fecha: '2030-02-05', deuda: 'a', importe: 300, categoria: 'Deudas' })]
    const r = ritmoDeudas(deudas, movs, '2030-03-10')!
    expect(r.media).toBe(200)
    expect(r.queda).toBe(1200)
    // este mes 200 y quedan 1000: cinco meses más
    expect(r.fin).toBe('2030-08')
    expect(ritmoDeudas(deudas, [mov({})], '2030-03-10')).toBeNull()
  })
  it('simula el mes a mes y lo que adelanta poner más', () => {
    const calendario = ['2030-03', '2030-04', '2030-05', '2030-06', '2030-07', '2030-08', '2030-09', '2030-10'].map((m, i) => ({ m, pagos: [{ d: i < 5 ? 'a' : 'b', a: 200 }] }))
    const c = cfg({ calendario })
    expect(simularPlan(c, deudas, [], '2030-03-10')).toBe('2030-10')
    // 300 al mes: 1.600 / 300 → sexto mes
    expect(simularPlan(c, deudas, [], '2030-03-10', 100)).toBe('2030-08')
    expect(simularPlan(cfg(), deudas, [], '2030-03-10')).toBeNull()
    expect(simularPlan(cfg(), deudas, [], '2030-03-10', 400)).toBe('2030-06')
    expect(mesesEntre('2030-08', '2030-10')).toBe(2)
    expect([...finPorDeuda(c, deudas, [], '2030-03-10')]).toEqual([['a', '2030-07'], ['b', '2030-10']])
  })
})

describe('resumen', () => {
  const movs = [
    mov({ fecha: '2030-02-08', importe: 50 }), mov({ fecha: '2030-02-20', importe: 70 }),
    mov({ fecha: '2030-03-05', importe: 80 }), mov({ fecha: '2030-03-06', importe: 30, categoria: 'Gasolina' }),
    mov({ fecha: '2030-03-07', importe: 600, categoria: 'Alquiler', fijo: 'alq' }), mov({ fecha: '2030-03-08', tipo: 'ingreso', importe: 1500, categoria: 'Nómina' }),
    mov({ fecha: '2030-03-09', importe: 100, categoria: 'Ahorro' }),
  ]
  it('compara categorías a las mismas alturas del mes', () => {
    const c = comparaCategorias(cfg(), movs, '2030-03', '10')
    expect(c).toEqual([{ cat: 'Compra', ahora: 80, antes: 50, dif: 30 }, { cat: 'Gasolina', ahora: 30, antes: 0, dif: 30 }])
  })
  it('suma el año y lo de siempre', () => {
    const a = resumenAnual(movs, '2030')
    expect(a.ingresos).toBe(1500)
    expect(a.gastos).toBe(930)
    expect(a.meses).toBe(2)
    expect(a.top[0]).toEqual({ cat: 'Alquiler', v: 600 })
    const s = desdeElPrincipio(cfg(), [deuda({})], [...movs, mov({ deuda: 'a', importe: 250, categoria: 'Deudas' })], '2030-03-10')!
    expect(s.meses).toBe(2)
    expect(s.apartado).toBe(100)
    expect(s.deudaPagada).toBe(250)
  })
})

describe('apuntar rápido', () => {
  it('propone lo que se repite, con importe solo si no cambia', () => {
    const movs = [
      mov({ concepto: 'Súper', importe: 40, creado: '1' }), mov({ concepto: 'súper', importe: 55, creado: '2' }), mov({ concepto: 'Súper', importe: 61, creado: '3' }),
      mov({ concepto: 'Gimnasio', categoria: 'Ocio', importe: 30, creado: '4' }), mov({ concepto: 'Gimnasio', categoria: 'Ocio', importe: 30, creado: '5' }),
      mov({ concepto: 'Regalo', importe: 20, creado: '6' }), mov({ concepto: 'Viejo', fecha: '2029-06-01', creado: '7' }), mov({ concepto: 'Viejo', fecha: '2029-06-02', creado: '8' }),
    ]
    expect(deSiempre(movs, '2030-03-10')).toEqual([{ cat: 'Compra', concepto: 'Súper', n: 3, importe: null }, { cat: 'Ocio', concepto: 'Gimnasio', n: 2, importe: 30 }])
  })
})
