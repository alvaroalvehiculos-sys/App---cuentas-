import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { datosDemo } from './demo'
import Inicio from '../pages/Inicio'
import type { Props } from '../ctx'

vi.mock('./nube', () => ({ useNube: () => ({ conectada: false }) }))
afterEach(() => vi.unstubAllGlobals())

function inicio(): Props {
  vi.stubGlobal('localStorage', { getItem: () => null })
  const {config, movs, deudas} = datosDemo(new Date(2026,11,17,12))
  return {
    d: { cfg:config, movs, deudas, traspasos:[] },
    ui: { hoy:'2026-12-17', mesVista:'2026-12', ir:vi.fn(), hoja:vi.fn(), cerrar:vi.fn(), mov:vi.fn(), setMesVista:vi.fn(), buscar:vi.fn() }
  }
}

it('muestra en Inicio las cuentas configuradas con su saldo o gasto del mes sin abrir la lista', () => {
  const props = inicio()
  props.d.cfg.cuentas[2].nombre = 'Cuenta de Laura'
  const html = renderToStaticMarkup(createElement(Inicio, props))
  expect(html).toContain('Ahorro. Saldo. 4.100,00 €')
  expect(html).toContain('Visa. Gastado en diciembre. 36,50 €')
  expect(html).toContain('Cuenta de Laura. Saldo. 640,00 €')
})

it('muestra los pagos reales, incluidos los parciales, aunque no haya límites por categoría', () => {
  const props = inicio()
  props.d.cfg.categorias.forEach(c => { c.b=0 })
  const recibo = props.d.movs.find(m => m.fijo==='alq' && m.fecha.startsWith('2026-12'))!
  recibo.importe = 852.5
  const html = renderToStaticMarkup(createElement(Inicio, props))
  expect(html).toContain('data-grupo-fijos')
  expect(html).toContain('1.547,50 €')
  expect(html).toContain('6 de 9 pagados')
  expect(html).toContain('Faltan 245,00 €')
})

it('si no hay cuentas secundarias ni fijos, ofrece configurar recibos sin inventar saldos', () => {
  const props = inicio()
  props.d.cfg.cuentas=[]
  props.d.cfg.fijos=[]
  const html = renderToStaticMarkup(createElement(Inicio, props))
  expect(html).not.toContain('data-cuenta-inicio')
  expect(html).toContain('Configura tus recibos en Presupuesto')
})
