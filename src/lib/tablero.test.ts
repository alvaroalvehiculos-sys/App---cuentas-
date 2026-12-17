import { describe, expect, it } from 'vitest'
import { ordenar } from '../components/Tablero'

describe('ordenar tarjetas', () => {
  const ids = ['v-a', 'v-b', 'i-saldo', 'i-hoy', 'i-grafica', 'i-queda', 'i-ultimos']
  it('una tarjeta nueva de arriba sale arriba aunque haya un widget al final', () => {
    expect(ordenar(ids, ['i-hoy', 'i-queda', 'i-ultimos', 'v-a']).filter((x) => x !== 'v-b')).toEqual(['i-saldo', 'i-hoy', 'i-grafica', 'i-queda', 'i-ultimos', 'v-a'])
  })
  it('respeta el orden que habéis elegido', () => {
    const o = ordenar(ids, ['i-ultimos', 'i-hoy'])
    expect(o.indexOf('i-ultimos')).toBeLessThan(o.indexOf('i-hoy'))
    expect(o).toHaveLength(ids.length)
  })
})
