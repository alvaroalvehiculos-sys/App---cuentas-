import { describe, expect, it } from 'vitest'
import type { Mov } from '../types'
import { configInicial } from './config'
import { revisar } from './revisar'

let n = 0
const mov = (p: Partial<Mov>): Mov => ({ id: 'r' + ++n, fecha: '2030-03-10', tipo: 'gasto', importe: 10, categoria: 'Compra', concepto: 'Tienda', quien: '', pago: 'conjunta', creado: new Date(Date.UTC(2030, 2, 10) + n * 60000).toISOString(), mod: 1, ...p })
const cfg = { ...configInicial(), personas: ['Marta', 'Luis'] }

describe('la app se revisa', () => {
  it('encuentra el dinero movido entre cuentas que cuenta dos veces', () => {
    const movs = [
      mov({ importe: 500, concepto: 'Transferencia a Marta Ejemplo', fecha: '2030-03-05' }),
      mov({ importe: 500, tipo: 'ingreso', categoria: 'Otros ingresos', concepto: 'Transferencia de Marta Ejemplo', fecha: '2030-03-06' }),
      mov({ importe: 20, concepto: 'Bar' }), mov({ importe: 20, tipo: 'ingreso', categoria: 'Otros ingresos', concepto: 'Lotería', fecha: '2030-03-11' }),
      mov({ importe: 300, concepto: 'Transferencia a Luis Ejemplo', fecha: '2030-01-05' }),
    ]
    const r = revisar(cfg, movs)
    expect(r.movidos.map((x) => [x.sale.importe, x.entra.concepto])).toEqual([[500, 'Transferencia de Marta Ejemplo']])
    expect(r.sobraMovidos).toBe(500)
    expect(r.sueltos.map((m) => m.importe)).toEqual([300])
  })
  it('encuentra los repetidos y deja uno', () => {
    const movs = [mov({ importe: 45, concepto: 'Súper 123' }), mov({ importe: 45, concepto: 'Súper 456' }), mov({ importe: 45, concepto: 'Súper', fecha: '2030-03-11' })]
    const r = revisar(cfg, movs)
    expect(r.repetidos.map((x) => x.sobran.length)).toEqual([1])
    expect(r.sobraRepetidos).toBe(45)
  })
  it('reconoce cada carga de golpe', () => {
    const t = Date.UTC(2030, 3, 1)
    const carga = Array.from({ length: 6 }, (_, i) => mov({ importe: 10 + i, concepto: 'C' + i, creado: new Date(t + i).toISOString() }))
    const r = revisar(cfg, [mov({ concepto: 'a mano' }), ...carga])
    expect(r.cargas.map((c) => [c.n, c.gastos, c.mayor])).toEqual([[6, 75, 15]])
  })
})
