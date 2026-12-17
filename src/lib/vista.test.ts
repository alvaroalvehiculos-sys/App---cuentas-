import { describe, expect, it } from 'vitest'
import type { Config, Deuda, Mov } from '../types'
import { configInicial } from './config'
import { ponerSaldo } from './calc'
import { historiaAhorro, medias, ritmoAhorro, cierreMes, cuandoToca, mediaCategoria, saldoDiario, deSiempre, finPorDeuda, comparaCategorias, desdeElPrincipio, loQueViene, mesesEntre, resumenAnual, ritmoDeudas, simularPlan } from './vista'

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

describe('como un banco', () => {
  it('dice cuándo toca cada recibo y lo que cae esta semana', () => {
    const c = cfg({ fijos: [{ id: 'alq', n: 'Alquiler', a: 600, cat: 'Alquiler', dia: 12 }, { id: 'luz', n: 'Luz', a: 50, cat: 'Alquiler', dia: 28 }, { id: 'gim', n: 'Gim', a: 30, cat: 'Alquiler', dia: 3 }] })
    const v = loQueViene(c, [], [], '2030-03-10')
    expect(v.semana).toEqual({ sale: 630, entra: 0 })
    expect(cuandoToca(12, 10)).toEqual({ texto: 'en 2 días (día 12)', tarde: false })
    expect(cuandoToca(3, 10)).toEqual({ texto: 'tocaba el día 3', tarde: true })
    expect(cuandoToca(10, 10)?.texto).toBe('hoy')
    expect(cuandoToca(undefined, 10)).toBeNull()
  })
  it('cierra un mes pasado', () => {
    const movs = [
      mov({ fecha: '2030-02-01', tipo: 'ingreso', importe: 1500, categoria: 'Nómina' }), mov({ fecha: '2030-02-02', importe: 600, categoria: 'Alquiler', fijo: 'alq' }),
      mov({ fecha: '2030-02-05', importe: 320 }), mov({ fecha: '2030-02-06', importe: 100, categoria: 'Ahorro' }), mov({ fecha: '2030-02-07', importe: 200, categoria: 'Deudas', deuda: 'a' }),
    ]
    const c = cierreMes(cfg({ calendario: [{ m: '2030-02', pagos: [{ d: 'a', a: 200 }] }] }), [deuda({})], movs, '2030-02')!
    expect(c).toMatchObject({ ingresos: 1500, gastos: 1220, balance: 280, apartado: 100, aDeudas: 200, conPresu: 1, dentro: 0, fijos: { n: 2, pagados: 1 }, plan: { previsto: 200, pagado: 200, cumplido: true } })
    expect(c.pasadas).toEqual([{ cat: 'Compra', por: 20 }])
    expect(cierreMes(cfg(), [], movs, '2030-01')).toBeNull()
    expect(mediaCategoria(movs, 'Compra', '2030-03-10')).toEqual({ media: 320, n: 1 })
  })
  it('saca el saldo de cada día', () => {
    const movs = [mov({ fecha: '2030-03-03', importe: 100 }), mov({ fecha: '2030-03-05', tipo: 'ingreso', importe: 400, categoria: 'Nómina' }), mov({ fecha: '2030-03-08', importe: 50, pago: 'otra' })]
    const s = saldoDiario(cfg(), movs, '2030-03', '2030-03-06')!
    expect(s.puntos.map((x) => x.saldo)).toEqual([1000, 1000, 900, 900, 1300, 1300])
    expect(s.min.saldo).toBe(900)
    expect(s.ultimo.saldo).toBe(1300)
  })
})

describe('ahorro', () => {
  it('saca el ritmo y cuándo se llega al siguiente objetivo', () => {
    const c = cfg({ cuentas: [{ id: 'aho', nombre: 'Ahorro', tipo: 'ahorro', color: '#000' }], saldos: { aho: { saldo: 400, fecha: '2030-01-01' } }, objetivosAhorro: [1000, 5000] })
    const movs = [mov({ fecha: '2030-01-05', importe: 100, categoria: 'Ahorro' }), mov({ fecha: '2030-02-05', importe: 200, categoria: 'Ahorro' })]
    const r = ritmoAhorro(c, movs, '2030-03-10')
    expect(r.total).toBe(700)
    expect(r.media).toBe(150)
    expect(r.siguiente?.o).toBe(1000)
    // faltan 300: 150 este mes y 150 el siguiente
    expect(r.llega).toBe('2030-04')
    // 5.000: faltan 4.300 → 150 este mes y 28 meses más
    expect(r.objetivos.map((x) => x.llega)).toEqual(['2030-04', '2032-07'])
    expect(r.meses.map((x) => x.v)).toEqual([0, 0, 0, 100, 200, 0])
  })
})

describe('medias de varios meses', () => {
  const movs = [
    mov({ fecha: '2030-01-10', importe: 300, categoria: 'Compra' }),
    mov({ fecha: '2030-02-10', importe: 100, categoria: 'Compra' }),
    mov({ fecha: '2030-02-12', importe: 500, categoria: 'Ocio' }),
    mov({ fecha: '2030-02-01', importe: 1500, tipo: 'ingreso', categoria: 'Nómina' }),
    mov({ fecha: '2030-02-03', importe: 999, tipo: 'traspaso', categoria: '' }),
    mov({ fecha: '2030-03-05', importe: 50, categoria: 'Compra' }),
  ]
  it('usa los meses completos anteriores al actual y no cuenta los traspasos', () => {
    const m = medias(movs, '2030-03-10', 2)
    expect([m.n, m.desde, m.hasta]).toEqual([2, '2030-01', '2030-02'])
    expect([m.gasto, m.ingreso, m.balance]).toEqual([450, 750, 300])
    expect(m.cats.map((c) => [c.cat, c.media, c.peor.k])).toEqual([['Ocio', 250, '2030-02'], ['Compra', 200, '2030-01']])
    expect(m.meses.map((x) => [x.k, x.g, x.top[0].cat])).toEqual([['2030-01', 300, 'Compra'], ['2030-02', 600, 'Ocio']])
  })
  it('si se piden más meses de los que hay, usa los que hay', () => {
    const m = medias(movs, '2030-03-10', 12)
    expect([m.n, m.pedidos]).toEqual([2, 12])
  })
  it('si solo hay el mes en curso, usa ese', () => {
    const m = medias([mov({ fecha: '2030-03-05', importe: 50 })], '2030-03-10', 3)
    expect([m.n, m.enCurso, m.gasto]).toEqual([1, true, 50])
  })
})

describe('historia del ahorro', () => {
  const cuentas: Config['cuentas'] = [{ id: 'aho', nombre: 'Ahorro', tipo: 'ahorro', color: '#000' }]
  it('sigue lo ahorrado día a día con las cifras puestas a mano y lo apartado', () => {
    const c = cfg({
      cuentas,
      historialAhorro: [{ c: 'aho', saldo: 150, fecha: '2030-01-03' }],
      saldos: { aho: { saldo: 1000, fecha: '2030-03-01' } },
      objetivosAhorro: [2000],
    })
    const movs = [
      mov({ fecha: '2030-01-20', importe: 200, categoria: 'Ahorro' }),
      mov({ fecha: '2030-03-05', importe: 300, categoria: 'Ahorro' }),
    ]
    const h = historiaAhorro(c, movs, '2030-03-10')
    expect(h.primero).toEqual({ f: '2030-01-03', v: 150 })
    expect(h.valorEn('2030-01-19')).toBe(150)
    expect(h.valorEn('2030-01-20')).toBe(350)
    expect(h.valorEn('2030-03-01')).toBe(1000)
    expect(h.hoy).toBe(1300)
    expect(h.meses.map((m) => [m.m, m.v, m.cambio])).toEqual([['2030-01', 350, 200], ['2030-02', 350, 0], ['2030-03', 1300, 950]])
    // Cuándo se pasó por primera vez cada cifra redonda (150 ya estaba al empezar)
    expect(h.hitos).toEqual([{ o: 250, f: '2030-01-20' }, { o: 500, f: '2030-03-01' }, { o: 750, f: '2030-03-01' }, { o: 1000, f: '2030-03-01' }])
  })
  it('antes de la primera cifra puesta, calcula hacia atrás', () => {
    const c = cfg({ cuentas, saldos: { aho: { saldo: 500, fecha: '2030-03-01' } } })
    const movs = [mov({ fecha: '2030-02-10', importe: 100, categoria: 'Ahorro', noSaldo: true }), mov({ fecha: '2030-02-20', importe: 100, categoria: 'Ahorro', noSaldo: true })]
    const h = historiaAhorro(c, movs, '2030-03-10')
    expect(h.primero).toEqual({ f: '2030-02-10', v: 400 })
    expect(h.valorEn('2030-02-19')).toBe(400)
    expect(h.valorEn('2030-02-20')).toBe(500)
    expect(h.hoy).toBe(500)
  })
  it('al corregir lo ahorrado guarda la cifra anterior y la nueva', () => {
    const c = cfg({ cuentas, saldos: { aho: { saldo: 150, fecha: '2030-01-03' } } })
    const r = ponerSaldo(c, 'aho', 900, '2030-03-01')
    expect(r.saldos?.aho.saldo).toBe(900)
    expect(r.historialAhorro?.map((x) => [x.fecha, x.saldo])).toEqual([['2030-01-03', 150], ['2030-03-01', 900]])
    // Otra vez el mismo día: se queda solo la última
    const r2 = ponerSaldo({ ...c, ...r } as Config, 'aho', 950, '2030-03-01')
    expect(r2.historialAhorro?.map((x) => [x.fecha, x.saldo])).toEqual([['2030-01-03', 150], ['2030-03-01', 950]])
    // En una cuenta que no es de ahorro no se guarda historia
    expect(ponerSaldo(c, 'conjunta', 10, '2030-03-01').historialAhorro).toBeUndefined()
  })
})
