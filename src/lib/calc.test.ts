import { describe, expect, it } from 'vitest'
import type { Config, Deuda, Mov } from '../types'
import { ahorro, planDeudas, cierreDeMes, debeCredito, estadoDeudas, estadoFijos, estadoIngresos, gastoDeHoy, planMes, saldoConjunta, saldoCuenta, tono, presupuestos } from './calc'
import { configInicial } from './config'
import { diaLargo, eur, moverMes, parseImporte } from './fmt'
import { movimientosPegados } from './pegar'
import { cifrar, descifrar, estaCifrado } from './seguro'

let n = 0
const mov = (p: Partial<Mov>): Mov => ({ id: 'm' + ++n, fecha: '2030-03-10', tipo: 'gasto', importe: 10, categoria: 'Compra', concepto: '', quien: 'Uno', pago: 'conjunta', creado: '2030-03-10T10:00:' + String(n).padStart(2, '0'), mod: 1, ...p })
const cfg = (p: Partial<Config> = {}): Config => ({
  ...configInicial(),
  saldoInicial: 1000,
  fechaInicial: '2030-03-05',
  fijos: [
    { id: 'alq', n: 'Alquiler', a: 600, cat: 'Alquiler' },
    { id: 'p1', n: 'Préstamo coche', a: 100, cat: 'Préstamos', sig: true },
    { id: 'p2', n: 'Préstamo pequeño', a: 30, cat: 'Préstamos', hasta: '2030-02' },
  ],
  ingresos: [
    { id: 'n1', n: 'Nómina Uno', cat: 'Nómina', quien: 'Uno', a: 1500 },
    { id: 'ay', n: 'Ayuda', cat: 'Ayudas', a: 200 },
    { id: 'ay2', n: 'Ayuda grande', cat: 'Ayudas', a: 0, soloPorMes: true, porMes: { '2030-03': { a: 1400 } } },
    { id: 'var', n: 'Variables', cat: 'Variable', a: 500, multi: true },
  ],
  cuentas: [
    { id: 'aho', nombre: 'Ahorro', tipo: 'ahorro', color: '#000' },
    { id: 'rev', nombre: 'Mi banco', tipo: 'personal', color: '#000' },
    { id: 'visa', nombre: 'Visa', tipo: 'credito', color: '#000' },
  ],
  saldos: { aho: { saldo: 150, fecha: '2030-03-05' }, rev: { saldo: 50, fecha: '2030-03-05' } },
  ...p,
})

describe('saldo', () => {
  it('cuenta solo desde el día de partida, sin lo ya pagado ni lo de otras cuentas', () => {
    const movs = [mov({ fecha: '2030-03-01', importe: 600 }), mov({ importe: 40 }), mov({ importe: 25, pago: 'efectivo' }), mov({ importe: 99, pago: 'visa' }), mov({ importe: 70, noSaldo: true }), mov({ tipo: 'ingreso', importe: 200, categoria: 'Ayudas' })]
    expect(saldoConjunta(cfg(), movs)).toBe(1135)
    // Sin saldo de partida cuenta todo lo apuntado, partiendo de cero (aunque salga negativo)
    expect(saldoConjunta(cfg({ saldoInicial: undefined }), movs)).toBe(-465)
  })
  it('lo apuntado el mismo día antes de escribir el saldo no se resta dos veces', () => {
    const c = cfg({ fechaInicial: '2030-03-10', saldoMomento: '2030-03-10T12:00:00.000Z' })
    const antes = mov({ importe: 300, creado: '2030-03-10T09:00:00.000Z' })
    const despues = mov({ importe: 20, creado: '2030-03-10T18:00:00.000Z' })
    const manana = mov({ importe: 5, fecha: '2030-03-11', creado: '2030-03-11T08:00:00.000Z' })
    expect(saldoConjunta(c, [antes, despues, manana])).toBe(975)
    // y los recibos ya marcados siguen figurando como pagados
    const fijo = mov({ importe: 600, categoria: 'Alquiler', fijo: 'alq', creado: '2030-03-10T09:00:00.000Z' })
    expect(saldoConjunta(c, [fijo])).toBe(1000)
    expect(estadoFijos(c, [fijo], '2030-03').pagados).toBe(1)
  })
  it('una cuenta personal sin saldo puesto enseña lo apuntado en ella', () => {
    const c = cfg({ saldos: {} })
    expect(saldoCuenta(c, [], 'rev')).toBeNull()
    expect(saldoCuenta(c, [mov({ pago: 'rev', importe: 20 })], 'rev')).toBe(-20)
  })
  it('la cuenta de ahorro sube con lo apartado y la personal con lo suyo', () => {
    const movs = [mov({ categoria: 'Ahorro', importe: 150 }), mov({ pago: 'rev', importe: 20 }), mov({ pago: 'rev', tipo: 'ingreso', importe: 5, categoria: 'Otros ingresos' })]
    expect(saldoCuenta(cfg(), movs, 'aho')).toBe(300)
    expect(saldoCuenta(cfg(), movs, 'rev')).toBe(35)
    expect(saldoCuenta(cfg(), movs, 'visa')).toBeNull()
  })
})

describe('fijos e ingresos previstos', () => {
  it('reconoce los fijos pagados por id o por nombre, y deja fuera los que ya han terminado', () => {
    const e = estadoFijos(cfg(), [mov({ categoria: 'Alquiler', importe: 600 }), mov({ categoria: 'Préstamos', importe: 100, fijo: 'p1' })], '2030-03')
    expect(e.filas.map((f) => f.i.id)).toEqual(['alq', 'p1'])
    expect(e.pagados).toBe(2)
    expect(e.pend).toBe(0)
    expect(estadoFijos(cfg(), [], '2030-02').total).toBe(730)
  })
  it('una nómina cobrada a medias no cuenta como cobrada hasta que entra el resto', () => {
    const c = cfg()
    const n1 = c.ingresos.find((x) => x.id === 'n1')!
    const parte = mov({ tipo: 'ingreso', categoria: n1.cat, importe: n1.a - 800, prev: 'n1', quien: n1.quien ?? '' })
    let f = estadoIngresos(c, [parte], '2030-03').filas.find((x) => x.i.id === 'n1')!
    expect([f.hecho, f.parcial, f.cobrado]).toEqual([false, true, n1.a - 800])
    f = estadoIngresos(c, [parte, mov({ tipo: 'ingreso', categoria: n1.cat, importe: 800, prev: 'n1' })], '2030-03').filas.find((x) => x.i.id === 'n1')!
    expect([f.hecho, f.parcial, f.cobrado]).toEqual([true, false, n1.a])
    // «Este mes no entra más»: lo previsto de ese mes pasa a ser lo cobrado
    const fin = { ...c, ingresos: c.ingresos.map((x) => (x.id === 'n1' ? { ...x, porMes: { '2030-03': { a: n1.a - 800 } } } : x)) }
    f = estadoIngresos(fin, [parte], '2030-03').filas.find((x) => x.i.id === 'n1')!
    expect([f.hecho, f.parcial]).toEqual([true, false])
  })
  it('empareja cada ingreso con su previsto', () => {
    const movs = [mov({ tipo: 'ingreso', categoria: 'Ayudas', importe: 1400 }), mov({ tipo: 'ingreso', categoria: 'Variable', importe: 120 }), mov({ tipo: 'ingreso', categoria: 'Nómina', importe: 1500, quien: 'Otro' })]
    const e = estadoIngresos(cfg(), movs, '2030-03')
    const de = (id: string) => e.filas.find((f) => f.i.id === id)!
    expect(de('ay').hecho).toBe(false)
    expect(de('ay2').hecho).toBe(true)
    expect(de('n1').hecho).toBe(false)
    expect(de('var').cobrado).toBe(120)
    expect(e.pend).toBe(1500 + 200 + 380)
    expect(estadoIngresos(cfg(), [], '2030-04').filas.map((f) => f.i.id)).toEqual(['n1', 'ay', 'var'])
  })
})

describe('deudas', () => {
  const deudas: Deuda[] = [
    { id: 'd2', nombre: 'Banco', inicial: 1000, orden: 2, cuotas: ['p1'], desde: '2030-03-05', mod: 1 },
    { id: 'd1', nombre: 'Familia', inicial: 500, orden: 1, mod: 1 },
  ]
  it('bajan con los pagos y con las cuotas de sus fijos', () => {
    const e = estadoDeudas(deudas, [mov({ categoria: 'Deudas', deuda: 'd1', importe: 200 }), mov({ categoria: 'Préstamos', fijo: 'p1', importe: 100 }), mov({ fecha: '2030-03-01', categoria: 'Préstamos', fijo: 'p1', importe: 100 })], '2030-03-10')
    expect(e.lista.map((d) => [d.id, d.queda])).toEqual([['d1', 300], ['d2', 900]])
    expect(e.siguiente?.id).toBe('d1')
    expect(e.queda).toBe(1200)
  })
})

describe('fijos en varios pagos', () => {
  it('lo que se paga cada semana cuenta lo pagado y deja pendiente solo el resto', () => {
    const c = cfg()
    c.fijos.push({ id: 'limp', n: 'Limpieza', a: 150, cat: 'Alquiler', multi: true, parte: 37.5 })
    const antes = estadoFijos(c, [], '2030-03')
    const pago = () => mov({ importe: 37.5, categoria: 'Alquiler', fijo: 'limp' })
    const dos = estadoFijos(c, [pago(), pago()], '2030-03')
    expect(dos.pend).toBe(antes.pend - 75)
    expect(dos.pagados).toBe(antes.pagados)
    expect(dos.filas.find((r) => r.i.id === 'limp')).toMatchObject({ pagado: 75, n: 2, hecho: false, falta: 75 })
    // un mes de cinco semanas: se pasa del importe, pero no deja nada pendiente en negativo
    const cinco = estadoFijos(c, [pago(), pago(), pago(), pago(), pago()], '2030-03')
    expect(cinco.filas.find((r) => r.i.id === 'limp')).toMatchObject({ hecho: true, falta: 0 })
    expect(cinco.pend).toBe(antes.pend - 150)
  })
})

describe('ahorro', () => {
  it('compara lo ahorrado con los objetivos', () => {
    // la cuenta de ahorro parte de 150 y se apartan 1.350 más
    const a = ahorro(cfg(), [mov({ categoria: 'Ahorro', importe: 1350 })])
    expect(a.total).toBe(1500)
    expect(a.objetivos.map((x) => [x.o, Math.round(x.p * 100), x.falta])).toEqual([[1000, 100, 0], [5000, 30, 3500], [10000, 15, 8500]])
    expect(ahorro(cfg({ objetivosAhorro: [3000] }), []).objetivos).toEqual([{ o: 3000, p: 0.05, falta: 2850 }])
  })
})

describe('para gastar', () => {
  it('con meta: saldo menos fijos pendientes, nóminas, extras por apartar y la meta', () => {
    // La nómina entra el día 20 y el cierre es el 20: es para el mes que viene
    const c = cfg({ metas: { '2030-03': 100 }, diaCierre: 20 })
    const movs = [mov({ tipo: 'ingreso', categoria: 'Nómina', importe: 1500, fecha: '2030-03-20' }), mov({ tipo: 'ingreso', categoria: 'Ayudas', importe: 200 }), mov({ categoria: 'Deudas', importe: 50 }), mov({ fecha: '2030-03-22', importe: 20 })]
    const p = planMes(c, movs, '2030-03-22')
    // saldo 1000+1500+200-50-20 = 2630; fijos 700; nómina 1500; reservar 150; meta 100
    expect(p.saldo).toBe(2630)
    expect(p.libre).toBe(180)
    expect(p.diasQuedan).toBe(10)
    expect(p.alDia).toBe(18)
    const h = gastoDeHoy(c, movs, '2030-03-22', p)!
    expect(h.g).toBe(20)
    expect(h.limite).toBe(20)
    expect(h.aviso).toBe('Casi al límite')
  })
  it('una nómina cobrada a principios de mes es para gastar ese mes; a final de mes, para el siguiente', () => {
    const c = cfg({ metas: { '2030-03': 100 }, diaCierre: 27 })
    const pronto = planMes(c, [mov({ tipo: 'ingreso', categoria: 'Nómina', importe: 1500, fecha: '2030-03-10' })], '2030-03-10')
    expect(pronto.nominas).toBe(0)
    expect(pronto.libre).toBe(1000 + 1500 - 700 - 100)
    const tarde = planMes(c, [mov({ tipo: 'ingreso', categoria: 'Nómina', importe: 1500, fecha: '2030-03-28' })], '2030-03-28')
    expect(tarde.nominas).toBe(1500)
  })
  it('cualquier gasto que no sea fijo baja lo que queda, tenga o no presupuesto su categoría', () => {
    const c = cfg()
    c.categorias.find((x) => x.n === 'Compra')!.b = 400
    const antes = planMes(c, [], '2030-03-10').libre
    const otra = c.categorias.find((x) => x.tipo === 'gasto' && !x.fx && !x.rol && !x.d)!.n
    expect(planMes(c, [mov({ importe: 30, categoria: otra })], '2030-03-10').libre).toBe(antes - 30)
  })
  it('un mes puede tener su propio límite sin cambiar el de los demás', () => {
    const c = cfg()
    const compra = c.categorias.find((x) => x.n === 'Compra')!
    compra.b = 400
    compra.bm = { '2030-03': 100 }
    expect(presupuestos(c, [], '2030-03').find((x) => x.c.n === 'Compra')!.b).toBe(100)
    expect(presupuestos(c, [], '2030-04').find((x) => x.c.n === 'Compra')!.b).toBe(400)
  })
  it('sin meta: se puede gastar lo que hay en la cuenta menos los recibos que faltan, aunque salga negativo', () => {
    const c = cfg()
    c.categorias.find((x) => x.n === 'Compra')!.b = 400
    const p = planMes(c, [mov({ importe: 100 })], '2030-03-10')
    expect(p.conPlan).toBe(false)
    // saldo 900, recibos pendientes 700
    expect(p.libre).toBe(200)
    expect(p.presuQueda).toBe(300)
    expect(planMes(c, [mov({ importe: 450 })], '2030-03-10').libre).toBe(-150)
    // pagar un recibo no cambia lo que queda para gastar: baja el saldo y baja lo pendiente
    expect(planMes(c, [mov({ importe: 100 }), mov({ importe: 600, categoria: 'Alquiler', fijo: 'alq' })], '2030-03-10').libre).toBe(200)
  })
  it('lo fijo y lo pagado con otra cuenta no cuentan como gasto de hoy', () => {
    const c = cfg({ metas: { '2030-03': 0 } })
    const movs = [mov({ categoria: 'Alquiler', importe: 600, fijo: 'alq' }), mov({ importe: 30, pago: 'visa' }), mov({ importe: 12 })]
    expect(gastoDeHoy(c, movs, '2030-03-10', planMes(c, movs, '2030-03-10'))!.g).toBe(12)
  })
})

describe('cierre de mes', () => {
  it('pasa al día 1 del mes siguiente lo marcado, del día de cierre en adelante', () => {
    const c = cfg({ diaCierre: 27 })
    expect(cierreDeMes(c, mov({ fecha: '2030-12-28', categoria: 'Préstamos', fijo: 'p1' }))).toMatchObject({ fecha: '2031-01-01', fechaReal: '2030-12-28' })
    expect(cierreDeMes(c, mov({ fecha: '2030-12-26', categoria: 'Préstamos', fijo: 'p1' })).fecha).toBe('2030-12-26')
    expect(cierreDeMes(c, mov({ fecha: '2030-12-28', categoria: 'Alquiler', fijo: 'alq' })).fecha).toBe('2030-12-28')
    expect(cierreDeMes(cfg(), mov({ fecha: '2030-12-28', fijo: 'p1' })).fecha).toBe('2030-12-28')
  })
})

describe('utilidades', () => {
  it('importes, fechas y tono', () => {
    expect(parseImporte('1.750,00 €')).toBe(1750)
    expect(parseImporte('693,5')).toBe(693.5)
    expect(parseImporte('60.41')).toBe(60.41)
    expect(parseImporte('1.750')).toBe(1750)
    expect(parseImporte('')).toBeNaN()
    expect(eur(1234.5)).toBe('1.234,50 €')
    expect(moverMes('2030-12', 1)).toBe('2031-01')
    expect(moverMes('2030-01', -1)).toBe('2029-12')
    expect(diaLargo('2030-03-09', '2030-03-10')).toBe('Ayer')
    expect(tono(2).fill).toBe('#d6402b')
  })
  it('lee los movimientos copiados de la app antigua sin repetirlos', () => {
    const texto = 'Fecha\tTipo\tImporte (€)\tCon signo (€)\tCategoría\tConcepto\tQuién\tCuenta\tNota\n01/03/2030\tGasto\t600,00 €\t-600,00 €\tAlquiler\tAlquiler\tUno\tConjunta\tYa estaba pagado/cobrado al empezar\n12/03/2030\tGasto\t1.020,50 €\t-1.020,50 €\tDeudas\tPago a Familia\tUno\tVisa\t\n15/03/2030\tIngreso\t1.500,00 €\t1.500,00 €\tNómina\tNómina Uno\tUno\tConjunta\t'
    const deudas: Deuda[] = [{ id: 'd1', nombre: 'Familia', inicial: 500, orden: 1, mod: 1 }]
    const r = movimientosPegados(texto, cfg(), deudas, [])
    expect(r.nuevos).toHaveLength(3)
    expect(r.nuevos[0]).toMatchObject({ fecha: '2030-03-01', importe: 600, fijo: 'alq', noSaldo: true, pago: 'conjunta' })
    expect(r.nuevos[1]).toMatchObject({ importe: 1020.5, deuda: 'd1', pago: 'visa' })
    expect(r.nuevos[2]).toMatchObject({ tipo: 'ingreso', prev: 'n1' })
    const otra = movimientosPegados(texto, cfg(), deudas, r.nuevos.map((m, i) => ({ ...m, id: 'x' + i, mod: 1 })))
    expect(otra.nuevos).toHaveLength(0)
    expect(otra.repetidos).toBe(3)
  })
  it('la tarjeta parte de la cifra puesta a mano y suma lo de después', () => {
    const c = { ...cfg(), saldos: { visa: { saldo: 900, fecha: '2030-03-10', momento: '2030-03-10T10:00:00.000Z' } } }
    const ms = [mov({ fecha: '2030-03-05', importe: 40, pago: 'visa' }), mov({ fecha: '2030-03-12', importe: 25, pago: 'visa' }), mov({ fecha: '2030-04-02', importe: 60, pago: 'visa' })]
    expect(debeCredito(c, ms, 'visa', '2030-03')).toBe(925)
    expect(debeCredito(c, ms, 'visa', '2030-04')).toBe(60)
    expect(debeCredito(cfg(), ms, 'visa', '2030-03')).toBe(65)
  })
  it('mover dinero entre cuentas no es gasto ni ingreso, pero cambia los saldos', () => {
    const t = (x: Partial<Mov>) => mov({ tipo: 'traspaso', categoria: 'Traspaso', concepto: '', ...x })
    const base = { ...cfg(), saldoInicial: 100, fechaInicial: '2030-03-01', saldos: { rev: { saldo: 500, fecha: '2030-03-01' } } }
    const traspasos = [t({ fecha: '2030-03-05', importe: 300, pago: 'rev', a: 'conjunta' }), t({ fecha: '2030-03-06', importe: 40, pago: 'conjunta', a: 'rev' }), t({ fecha: '2030-03-07', importe: 50, pago: 'conjunta', a: 'visa' }), t({ fecha: '2030-03-08', importe: 999, pago: 'rev', a: 'conjunta', noSaldo: true })]
    const c = { ...base, traspasos }
    expect(saldoConjunta(c, [])).toBe(100 + 300 - 40 - 50)
    expect(saldoCuenta(c, [], 'rev')).toBe(500 - 300 + 40)
    expect(saldoConjunta(base, [])).toBe(100)
    const r = movimientosPegados('Fecha;Tipo;Importe;Categoría;Concepto;Quién;Cuenta;Destino;Nota\n09/03/2030;Traspaso;25;;;;Mi banco;Conjunta;\n09/03/2030;Traspaso;25;;;;Conjunta;Conjunta;', c, [], [])
    expect(r.malos).toBe(1)
    expect(r.nuevos[0]).toMatchObject({ tipo: 'traspaso', pago: 'rev', a: 'conjunta', importe: 25 })
  })
  it('al volcar un extracto no repite lo que ya parece apuntado', () => {
    const ya = [mov({ fecha: '2030-03-09', importe: 88.40, categoria: 'Gastos de casa', concepto: 'Luz' }), mov({ fecha: '2030-03-02', importe: 601, categoria: 'Alquiler', concepto: 'Alquiler', fijo: 'alq' })]
    const texto = 'Fecha;Tipo;Importe;Categoría;Concepto;Quién;Cuenta;Nota\n10/03/2030;Gasto;88,40;Gastos de casa;Eléctrica;;;Ya estaba\n05/03/2030;Gasto;600;Alquiler;Alquiler;;;Ya estaba\n11/03/2030;Gasto;88,40;Compra;Otro súper;;;Ya estaba\n20/03/2030;Gasto;30;Compra;Súper;;;Ya estaba'
    const r = movimientosPegados(texto, cfg(), [], ya, true)
    // el de 88.40 de un día después y el alquiler (ya pagado ese mes) no se traen; el segundo 88.40 sí
    expect(r.repetidos).toBe(2)
    expect(r.nuevos.map((m) => m.concepto)).toEqual(['Otro súper', 'Súper'])
    expect(r.nuevos.every((m) => m.noSaldo)).toBe(true)
    expect(movimientosPegados(texto, cfg(), [], ya).nuevos).toHaveLength(4)
  })
})

describe('plan mes a mes', () => {
  const deudas: Deuda[] = [{ id: 'd1', nombre: 'Familia', inicial: 500, orden: 1, mod: 1 }, { id: 'd2', nombre: 'Amigo', inicial: 400, orden: 2, mod: 1 }]
  const c = cfg({ calendario: [{ m: '2030-02', pagos: [{ d: 'd1', a: 200 }] }, { m: '2030-03', pagos: [{ d: 'd1', a: 300 }, { d: 'd2', a: 100 }], ahorro: 600 }, { m: '2030-04', pagos: [{ d: 'd2', a: 300 }] }] })
  it('dice lo que toca este mes y si vais por detrás', () => {
    const p = planDeudas(c, deudas, [mov({ fecha: '2030-02-20', categoria: 'Deudas', deuda: 'd1', importe: 150 })], '2030-03-10')!
    expect(p.diferencia).toBe(-50)
    expect(p.atrasado).toBe(true)
    expect(p.toca).toEqual([{ id: 'd1', nombre: 'Familia', esteMes: 300, falta: 350, atraso: 50 }, { id: 'd2', nombre: 'Amigo', esteMes: 100, falta: 100, atraso: 0 }])
    expect(p.meses.map((m) => m.cumplido)).toEqual([false, false, false])
    expect(p.meses.map((m) => m.quedaPrevista)).toEqual([700, 300, 0])
    expect(p.fin).toBe('2030-04')
  })
  it('lo pagado de más adelanta el mes siguiente', () => {
    const p = planDeudas(c, deudas, [mov({ fecha: '2030-02-20', categoria: 'Deudas', deuda: 'd1', importe: 500 }), mov({ categoria: 'Deudas', deuda: 'd2', importe: 100 })], '2030-03-10')!
    expect(p.faltaTotal).toBe(0)
    expect(p.diferencia).toBe(400)
    expect(p.meses.map((m) => m.cumplido)).toEqual([true, true, false])
    expect(planDeudas(cfg(), deudas, [], '2030-03-10')).toBeNull()
  })
})

describe('copia cifrada', () => {
  it('solo se abre con su contraseña y no deja nada legible', async () => {
    const c = await cifrar('{"saldo":1234,"nombre":"Familia"}', 'clave larga')
    expect(estaCifrado(c)).toBe(true)
    expect(c).not.toContain('Familia')
    expect(await descifrar(c, 'clave larga')).toBe('{"saldo":1234,"nombre":"Familia"}')
    await expect(descifrar(c, 'otra')).rejects.toThrow('contraseña')
    expect(estaCifrado('{"app":"cuentas"}')).toBe(false)
  })
})
