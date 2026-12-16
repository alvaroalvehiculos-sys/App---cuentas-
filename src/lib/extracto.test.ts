import { describe, expect, it } from 'vitest'
import { configInicial } from './config'
import { claveBanco, leerExtracto, pistaPara, prepararExtracto } from './extracto'
import { tipicasQueFaltan } from './config'
import { movimientosPegados } from './pegar'
import type { Config, Mov } from '../types'

const cfg = (): Config => ({
  ...configInicial(),
  personas: ['Uno', 'Otra'],
  categorias: [
    { n: 'Compra', tipo: 'gasto', ic: 'carro', c: '#000' }, { n: 'Gasolina', tipo: 'gasto', ic: 'carro', c: '#000' }, { n: 'Ocio y cenas', tipo: 'gasto', ic: 'carro', c: '#000' },
    { n: 'Suscripciones', tipo: 'gasto', ic: 'carro', c: '#000', fx: true }, { n: 'Otros', tipo: 'gasto', ic: 'carro', c: '#000' }, { n: 'Nómina', tipo: 'ingreso', ic: 'carro', c: '#000' },
  ] as Config['categorias'],
  fijos: [{ id: 'tele', n: 'Teleflix', cat: 'Suscripciones', a: 9 }] as Config['fijos'],
  cuentas: [{ id: 'mia', nombre: 'Mi banco', tipo: 'personal', color: '#000' }],
})
const INGLES = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2030-03-02 10:11:12,2030-03-03 08:00:00,Mercadona,-45.05,0.00,EUR,COMPLETED,954.95
CARD_PAYMENT,Current,2030-03-04 10:11:12,2030-03-05 08:00:00,Shell,-60.00,0.00,EUR,COMPLETED,894.95
CARD_PAYMENT,Current,2030-03-05 10:11:12,2030-03-05 08:00:00,Teleflix.com,-9.00,0.00,EUR,COMPLETED,885.95
TRANSFER,Current,2030-03-06 10:11:12,2030-03-06 08:00:00,Transfer from UNO APELLIDO,"1,500.00",0.00,EUR,COMPLETED,2385.95
CARD_PAYMENT,Current,2030-03-07 10:11:12,2030-03-07 08:00:00,Tienda Rara 123,-12.30,0.00,EUR,COMPLETED,2373.65
CARD_PAYMENT,Current,2030-03-08 10:11:12,,Tienda Rara 987,-7.70,0.00,EUR,REVERTED,2373.65`

describe('extracto del banco', () => {
  it('lee el archivo y propone dónde va cada línea', () => {
    const l = leerExtracto(INGLES, cfg(), [])
    expect(l.map((x) => [x.fecha, x.importe, x.que, x.por])).toEqual([
      ['2030-03-02', -45.05, 'c:Compra', 'pista'],
      ['2030-03-04', -60, 'c:Gasolina', 'pista'],
      ['2030-03-05', -9, 'c:Suscripciones', 'fijo'],
      ['2030-03-06', 1500, 't:mia', 'pista'],
      ['2030-03-07', -12.3, '', null],
    ])
  })
  it('entiende el formato español con columnas de entrada y salida', () => {
    const t = 'Extracto de cuenta\n\nFecha de la transacción;Fecha valor;Descripción;Dinero saliente;Dinero entrante;Saldo\n7 nov 2030;8 nov 2030;Restaurante Uno;34,00€;;1.166,27€\n18 nov 2030;18 nov 2030;Devolución tienda;;19,00€;1.185,27€'
    const l = leerExtracto(t, cfg(), [])
    expect(l.map((x) => [x.fecha, x.importe, x.que])).toEqual([['2030-11-07', -34, 'c:Ocio y cenas'], ['2030-11-18', 19, '']])
  })
  it('aprende de lo que se le dice y de lo ya apuntado, y no repite', () => {
    const c = cfg()
    const l = leerExtracto(INGLES, c, [])
    l[4].que = 'c:Otros'
    const p = prepararExtracto(l, c, true)
    expect(p.sinDecidir).toBe(0)
    expect(p.reglas['gasto|' + claveBanco('Tienda Rara 555')]).toBe('c:Otros')
    const r = movimientosPegados(p.tabla, c, [], [], true)
    expect(r.nuevos.map((m) => [m.tipo, m.categoria, m.importe, m.noSaldo, m.fijo ?? m.a ?? ''])).toEqual([
      ['gasto', 'Compra', 45.05, true, ''], ['gasto', 'Gasolina', 60, true, ''], ['gasto', 'Suscripciones', 9, true, ''], ['traspaso', 'Traspaso', 1500, true, 'conjunta'], ['gasto', 'Otros', 12.3, true, ''],
    ])
    // La próxima vez ya sabe dónde va la tienda rara, y lo ya traído no se repite
    const c2 = { ...c, reglasBanco: p.reglas }
    const ya = r.nuevos.map((m, i) => ({ ...m, id: 'x' + i, mod: 1 })) as Mov[]
    const l2 = leerExtracto(INGLES, c2, ya)
    expect(l2[4]).toMatchObject({ que: 'c:Otros', por: 'regla' })
    const r2 = movimientosPegados(prepararExtracto(l2, c2, true).tabla, c2, [], ya, true)
    expect(r2.nuevos).toHaveLength(0)
    expect(r2.repetidos).toBe(5)
  })
  it('lo de la hucha del banco se deja fuera y lo enviado a ella es un traspaso al ahorro', () => {
    const c = { ...cfg(), cuentas: [...cfg().cuentas, { id: 'aho', nombre: 'Ahorro', tipo: 'ahorro' as const, color: '#000' }] }
    const t = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
TRANSFER,Current,2030-03-06 10:00:00,2030-03-06 10:00:00,A EUR Cuenta Remunerada,-150.00,0.00,EUR,COMPLETED,10.00
TRANSFER,Deposit,2030-03-06 10:00:00,2030-03-06 10:00:00,A EUR Cuenta Remunerada,150.00,0.00,EUR,COMPLETED,150.00
INTEREST,Deposit,2030-03-08 10:00:00,2030-03-08 10:00:00,Interés neto pagado a Cuenta Remunerada,0.01,0.00,EUR,COMPLETED,150.01`
    const l = leerExtracto(t, c, [])
    expect(l.map((x) => [x.importe, x.que, !!x.hucha])).toEqual([[-150, 't:aho', false], [150, 'no', true], [0.01, 'no', true]])
    const r = movimientosPegados(prepararExtracto(l, c, true).tabla, c, [], [], true)
    expect(r.nuevos.map((m) => [m.tipo, m.pago, m.a, m.importe])).toEqual([['traspaso', 'conjunta', 'aho', 150]])
  })
  it('las categorías típicas se ofrecen solo si faltan, y al tenerlas recogen lo suyo', () => {
    const c = cfg()
    const faltan = tipicasQueFaltan(c).map((x) => x.n)
    expect(faltan).toContain('Bizum enviado')
    expect(faltan).toContain('Bizum recibido')
    expect(tipicasQueFaltan(configInicial()).map((x) => x.n)).not.toContain('Farmacia') // ya hay «Salud»
    const con = { ...c, categorias: [...c.categorias, ...tipicasQueFaltan(c)] }
    expect(tipicasQueFaltan(con)).toEqual([])
    const t = `Fecha;Concepto;Importe
03/03/2030;BIZUM A PERSONA INVENTADA;-20,00
04/03/2030;BIZUM DE PERSONA INVENTADA;15,00
05/03/2030;AMAZON EU SARL;-31,50
06/03/2030;REINTEGRO CAJERO 1234;-50,00`
    expect(leerExtracto(t, con, []).map((x) => x.que)).toEqual(['c:Bizum enviado', 'c:Bizum recibido', 'c:Compras online', 'c:Efectivo del cajero'])
    expect(pistaPara('BIZUM A ALGUIEN', -5, con.categorias)).toBe('Bizum enviado')
  })
  it('lee un .txt sin títulos, separado por barras', () => {
    const t = `Cuenta inventada 0000
03/03/2030|COMPRA TARJ. MERCADONA|03/03/2030|-45,05|954,95|ref|
04/03/2030|NOMINA EMPRESA INVENTADA|04/03/2030|1.500,00|2.454,95|ref|`
    expect(leerExtracto(t, cfg(), []).map((x) => [x.fecha, x.importe, x.texto])).toEqual([['2030-03-03', -45.05, 'COMPRA TARJ. MERCADONA'], ['2030-03-04', 1500, 'NOMINA EMPRESA INVENTADA']])
  })
  it('un archivo que no es del banco da un aviso claro', () => {
    expect(() => leerExtracto('hola\nqué tal', cfg(), [])).toThrow(/No reconozco/)
  })
})
