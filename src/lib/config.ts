import type { Categoria, Config } from '../types'

const g = (n: string, ic: string, c: string, extra: Partial<Categoria> = {}): Categoria => ({ n, ic, c, tipo: 'gasto', ...extra })
const i = (n: string, ic: string, c: string, extra: Partial<Categoria> = {}): Categoria => ({ n, ic, c, tipo: 'ingreso', ...extra })

/** Categorías de partida: genéricas. Cada casa pone las suyas en Ajustes. */
export const CATEGORIAS_INICIALES: Categoria[] = [
  g('Compra', 'shopping-cart', '#0f9f77', { d: true }),
  g('Gasolina', 'fuel', '#e07a1f', { d: true }),
  g('Ocio y cenas', 'utensils', '#d9468f', { d: true }),
  g('Ropa y peluquería', 'shirt', '#7a5af8', { d: true }),
  g('Mascotas', 'dog', '#a0663a'),
  g('Niños', 'baby', '#1a9fc4'),
  g('Salud', 'heart-pulse', '#e11d48'),
  g('Regalos', 'gift', '#c026d3'),
  g('Deudas', 'handshake', '#b45309', { rol: 'deudas' }),
  g('Otros', 'shapes', '#8a9ca4'),
  g('Alquiler', 'building-2', '#2f6fed', { fx: true }),
  g('Coche', 'car', '#4a6470', { fx: true }),
  g('Gastos de casa', 'zap', '#d9a20f', { fx: true }),
  g('Limpieza', 'sparkles', '#0ea5a4', { fx: true }),
  g('Gimnasio', 'dumbbell', '#e0533d', { fx: true }),
  g('Seguros', 'shield-check', '#3d7a5a', { fx: true }),
  g('Autónomos', 'receipt', '#64748b', { fx: true }),
  g('Suscripciones', 'tv', '#6366f1', { fx: true }),
  g('Préstamos', 'landmark', '#475fa8', { fx: true }),
  g('Plazos', 'smartphone', '#334155', { fx: true }),
  g('Ahorro', 'piggy-bank', '#0f9f77', { fx: true, rol: 'ahorro' }),
  i('Nómina', 'briefcase', '#0f9f77', { rol: 'nomina' }),
  i('Variable', 'car-front', '#2f6fed'),
  i('Ayudas', 'hand-heart', '#1a9fc4'),
  i('Devolución', 'undo-2', '#7a5af8'),
  i('Otros ingresos', 'coins', '#d9a20f'),
]

/**
 * Categorías típicas que se pueden añadir con un toque (sirven sobre todo al leer extractos del banco).
 * «ya» dice cuándo la casa ya tiene una parecida y no hace falta ofrecerla.
 */
export const CATEGORIAS_TIPICAS: { cat: Categoria; ya: RegExp }[] = [
  { cat: g('Bizum enviado', 'smartphone', '#0ea5a4'), ya: /bizum/ },
  { cat: g('Regalo boda', 'gift', '#d9468f'), ya: /boda/ },
  { cat: g('Vacaciones y viajes', 'plane', '#1a9fc4'), ya: /vacacion|viaje/ },
  { cat: g('Transporte', 'bus', '#4a6470'), ya: /transport|taxi|parking/ },
  { cat: g('Compras online', 'shopping-cart', '#e07a1f'), ya: /online|amazon|internet/ },
  { cat: g('Casa y muebles', 'house', '#a0663a'), ya: /mueble|hogar|bricol|decora/ },
  { cat: g('Tecnología', 'smartphone', '#334155'), ya: /tecnolog|electron/ },
  { cat: g('Farmacia', 'pill', '#e11d48'), ya: /farmac|salud|medic/ },
  { cat: g('Formación', 'graduation-cap', '#6366f1'), ya: /formacion|curso|estudi|colegio/ },
  { cat: g('Efectivo del cajero', 'coins', '#d9a20f'), ya: /efectivo|cajero/ },
  { cat: g('Comisiones del banco', 'landmark', '#64748b'), ya: /comision|banco/ },
  { cat: g('Impuestos y multas', 'receipt', '#b45309'), ya: /impuesto|multa|hacienda/ },
  { cat: i('Bizum recibido', 'smartphone', '#0ea5a4'), ya: /bizum/ },
  { cat: i('Intereses', 'landmark', '#475fa8'), ya: /interes/ },
  { cat: i('Ventas', 'coins', '#e07a1f'), ya: /venta|wallapop|vinted/ },
  { cat: i('Regalo recibido', 'gift', '#c026d3'), ya: /regalo/ },
  { cat: i('Hacienda', 'receipt', '#b45309'), ya: /hacienda|renta/ },
]
const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const tipicasQueFaltan = (cfg: Config): Categoria[] =>
  CATEGORIAS_TIPICAS.filter((t) => !cfg.categorias.some((c) => sinTildes(c.n) === sinTildes(t.cat.n) || (c.tipo === t.cat.tipo && t.ya.test(sinTildes(c.n))))).map((t) => t.cat)

export const REGLAS_INICIALES = [
  'Primero, el ahorro. Sale el día que cobráis, como un recibo más.',
  'Las nóminas pagan el mes siguiente. La que entra a final de mes es para el mes que empieza.',
  'Variables y ayudas, a deudas y ahorro. No son para gastar en el día a día.',
  'Dinero inesperado, entero a deuda.',
  'La tarjeta de crédito se paga entera cada mes.',
  'Nunca pedir prestado para pagar otra deuda.',
]

export const COLORES = ['#0f9f77', '#e07a1f', '#d9468f', '#7a5af8', '#a0663a', '#1a9fc4', '#e11d48', '#c026d3', '#b45309', '#2f6fed', '#4a6470', '#d9a20f', '#0ea5a4', '#6366f1', '#475fa8', '#334155']
export const COLORES_CUENTA = ['#f5c26b', '#8fb4ff', '#5fd0b8', '#ff9a87', '#c7a6ff', '#9be08a', '#ff8fc7', '#6fd3f7', '#ffd84d', '#ffb26b', '#b0bec5', '#ffffff']

export function configInicial(): Config {
  return {
    personas: [],
    categorias: CATEGORIAS_INICIALES.map((c) => ({ ...c })),
    fijos: [],
    ingresos: [],
    cuentas: [],
    hitos: [],
    reglas: [...REGLAS_INICIALES],
    diaCierre: 0,
    metas: {},
    saldos: {},
    mod: 0,
  }
}

export function catDe(cfg: Config, n: string): Categoria {
  return cfg.categorias.find((c) => c.n === n) ?? { n, tipo: 'gasto', ic: 'shapes', c: '#8a9ca4' }
}

export function nombrePago(cfg: Config, p: string | undefined): string {
  if (!p || p === 'conjunta') return 'Conjunta'
  if (p === 'efectivo') return 'Efectivo'
  return cfg.cuentas.find((c) => c.id === p)?.nombre ?? p
}
