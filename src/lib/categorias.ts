import type { Categoria } from '../types'

export const CATEGORIAS: Categoria[] = [
  { id: 'casa', nombre: 'Casa (hipoteca o alquiler)', icono: '🏠', tipo: 'gasto', necesario: true },
  { id: 'suministros', nombre: 'Luz, agua, gas e internet', icono: '💡', tipo: 'gasto', necesario: true },
  { id: 'super', nombre: 'Supermercado', icono: '🛒', tipo: 'gasto', necesario: true },
  { id: 'coche', nombre: 'Coche y gasolina', icono: '⛽', tipo: 'gasto', necesario: true },
  { id: 'seguros', nombre: 'Seguros e impuestos', icono: '📄', tipo: 'gasto', necesario: true },
  { id: 'salud', nombre: 'Salud y farmacia', icono: '💊', tipo: 'gasto', necesario: true },
  { id: 'hijos', nombre: 'Niños y colegio', icono: '🧒', tipo: 'gasto', necesario: true },
  { id: 'fuera', nombre: 'Bares y restaurantes', icono: '🍽️', tipo: 'gasto' },
  { id: 'ocio', nombre: 'Ocio y viajes', icono: '🎉', tipo: 'gasto' },
  { id: 'ropa', nombre: 'Ropa y compras', icono: '🛍️', tipo: 'gasto' },
  { id: 'suscripciones', nombre: 'Suscripciones', icono: '📺', tipo: 'gasto' },
  { id: 'deporte', nombre: 'Gimnasio y suplementos', icono: '🏋️', tipo: 'gasto' },
  { id: 'regalos', nombre: 'Regalos', icono: '🎁', tipo: 'gasto' },
  { id: 'otros', nombre: 'Otros gastos', icono: '📦', tipo: 'gasto' },
  { id: 'nomina', nombre: 'Nómina', icono: '💼', tipo: 'ingreso' },
  { id: 'facturas', nombre: 'Facturación del trabajo', icono: '🧾', tipo: 'ingreso' },
  { id: 'extra', nombre: 'Ingreso extra', icono: '➕', tipo: 'ingreso' },
]

const POR_ID = new Map(CATEGORIAS.map((c) => [c.id, c]))
export const categoria = (id: string): Categoria => POR_ID.get(id) ?? { id, nombre: id, icono: '📦', tipo: 'gasto' }
