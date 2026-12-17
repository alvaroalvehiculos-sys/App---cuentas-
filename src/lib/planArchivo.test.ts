import { describe, expect, it } from 'vitest'
import type { Config } from '../types'
import { configInicial } from './config'
import { cambiosFijos } from './planArchivo'

const base = (): Config => ({
  ...configInicial(),
  fijos: [
    { id: 'seguro', n: 'Seguro A', a: 71, cat: 'Seguros' },
    { id: 'extra', n: 'Extra', a: 200, cat: 'Ahorro', desde: '2030-10' },
    { id: 'tv', n: 'TV', a: 80, cat: 'Plazos', hasta: '2030-01' },
  ],
  categorias: [
    { n: 'Seguros', tipo: 'gasto', ic: 'shield', c: '#000', fx: true },
    { n: 'Ahorro', tipo: 'gasto', ic: 'piggy-bank', c: '#000', fx: true, rol: 'ahorro' },
    { n: 'Plazos', tipo: 'gasto', ic: 'smartphone', c: '#000', fx: true },
    { n: 'Ropa y peluquería', tipo: 'gasto', ic: 'shirt', c: '#000', d: true },
  ],
})

describe('plan con gastos fijos y presupuestos', () => {
  it('cambia, añade, quita y borra campos sin tocar los demás', () => {
    const r = cambiosFijos(base(), {
      fijos: [
        { id: 'seguro', n: 'Seguro B' },
        { id: 'extra', quitar: true },
        { id: 'tv', hasta: null, a: 90 },
        { id: 'cole', n: 'Colegio', a: 250, cat: 'Colegio', desde: '2031-09' },
      ],
      presupuestos: { 'ropa y peluqueria': 200 },
    })
    expect(r.fijos).toEqual([
      { id: 'seguro', n: 'Seguro B', a: 71, cat: 'Seguros' },
      { id: 'tv', n: 'TV', a: 90, cat: 'Plazos' },
      { id: 'cole', n: 'Colegio', a: 250, cat: 'Colegio', desde: '2031-09' },
    ])
    // La categoría nueva se crea como de gastos fijos
    expect(r.categorias?.find((c) => c.n === 'Colegio')).toMatchObject({ tipo: 'gasto', fx: true })
    expect(r.categorias?.find((c) => c.n === 'Ropa y peluquería')?.b).toBe(200)
  })
  it('el presupuesto vale con el nombre corto o el largo de la categoría', () => {
    expect(cambiosFijos(base(), { presupuestos: { Ropa: 150 } }).categorias?.find((c) => c.n === 'Ropa y peluquería')?.b).toBe(150)
  })
  it('sin fijos ni presupuestos no cambia nada', () => {
    expect(cambiosFijos(base(), {})).toEqual({})
  })
  it('avisa si falta algo', () => {
    expect(() => cambiosFijos(base(), { fijos: [{ id: 'nuevo', n: 'Nuevo' }] })).toThrow(/le falta/)
    expect(() => cambiosFijos(base(), { presupuestos: { Inventada: 10 } })).toThrow(/No hay ninguna categoría/)
  })
})
