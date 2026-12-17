import { configInicial } from './config'
import type { Config, Deuda, MesPlan, Mov } from '../types'

/**
 * Ejemplo para enseñar la app: se abre añadiendo «?demo» al enlace. Usa una base de datos aparte
 * (no toca los datos de verdad de ese móvil), con una pareja y unas cifras inventadas, y se
 * vuelve a rellenar cada vez que se abre. En el ejemplo no hay ni compartir ni PIN.
 */
export let ES_DEMO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo')

export function marcarDemo() { ES_DEMO = true }

const p2 = (n: number) => String(n).padStart(2, '0')
const mes = (base: Date, mas: number) => {
  const d = new Date(base.getFullYear(), base.getMonth() + mas, 1)
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`
}

export function datosDemo(ahora = new Date()): { config: Config; movs: Mov[]; deudas: Deuda[] } {
  const k = mes(ahora, 0)
  const ant = mes(ahora, -1)
  const hoyDia = ahora.getDate()
  const base = configInicial()
  const presu: Record<string, number> = { Compra: 450, Gasolina: 120, 'Ocio y cenas': 150, 'Ropa y peluquería': 60 }

  // El plan: lo que sobra cada mes (500 €) va primero a la tarjeta, luego al hermano y después al ahorro
  const MESES = 40
  const calendario: MesPlan[] = []
  let tarjeta = 1400 // ya se pagaron 500 € el mes pasado
  let hermano = 2500
  let ahorro = 3800
  let mesTarjeta = 0, mesHermano = 0, mes10 = 0
  for (let i = 0; i < MESES; i++) {
    const pagos: MesPlan['pagos'] = []
    let libre = 500
    if (tarjeta > 0) { const a = Math.min(libre, tarjeta); pagos.push({ d: 'tarjeta', a }); tarjeta -= a; libre -= a; if (tarjeta === 0) mesTarjeta = i }
    if (libre > 0 && hermano > 0) { const a = Math.min(libre, hermano); pagos.push({ d: 'hermano', a }); hermano -= a; libre -= a; if (hermano === 0) mesHermano = i }
    ahorro += 300 + libre
    if (!mes10 && ahorro >= 10000) mes10 = i
    calendario.push({
      m: mes(ahora, i), sobra: 500, pagos, ahorro,
      ...(i === mesTarjeta && tarjeta === 0 && pagos.some((x) => x.d === 'tarjeta') ? { nota: 'Tarjeta a cero' } : {}),
      ...(i === mesHermano && hermano === 0 && pagos.some((x) => x.d === 'hermano') ? { nota: 'Hermano pagado: desde ahora todo va al ahorro' } : {}),
    })
    if (ahorro >= 30000) break
  }
  const fin = calendario.length - 1
  const nombreMes = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })

  const config: Config = {
    ...base,
    personas: ['Marta', 'Luis'],
    categorias: base.categorias.map((c) => (presu[c.n] ? { ...c, b: presu[c.n] } : c)),
    fijos: [
      { id: 'alq', n: 'Alquiler', a: 850, cat: 'Alquiler', dia: 1 },
      { id: 'casa', n: 'Luz, agua e internet', a: 140, cat: 'Gastos de casa', dia: 20 },
      { id: 'seg', n: 'Seguro del coche', a: 45, cat: 'Seguros', dia: 18 },
      { id: 'gim', n: 'Gimnasio', a: 60, cat: 'Gimnasio' },
      { id: 'sus', n: 'Plataformas', a: 25, cat: 'Suscripciones', dia: 12 },
      { id: 'pc', n: 'Préstamo del coche', a: 210, cat: 'Préstamos', sub: 'Baja sola la deuda del coche' },
      { id: 'mov', n: 'Móvil a plazos', a: 40, cat: 'Plazos' },
      { id: 'lim', n: 'Limpieza', a: 120, cat: 'Limpieza', sub: 'Cada semana', multi: true, parte: 30 },
      { id: 'aho', n: 'Ahorro', a: 300, cat: 'Ahorro', sub: 'Págate a ti primero' },
    ],
    ingresos: [
      { id: 'n1', n: 'Nómina Marta', cat: 'Nómina', quien: 'Marta', a: 1900, sub: 'A final de mes', dia: 28 },
      { id: 'n2', n: 'Nómina Luis', cat: 'Nómina', quien: 'Luis', a: 1750, sub: 'A final de mes', dia: 28 },
      { id: 'var', n: 'Comisiones de Luis', cat: 'Variable', quien: 'Luis', a: 250, sub: 'Van a deudas y ahorro' },
    ],
    cuentas: [
      { id: 'cah', nombre: 'Ahorro', tipo: 'ahorro', color: '#f5c26b' },
      { id: 'visa', nombre: 'Visa', tipo: 'credito', color: '#ff9a87' },
      { id: 'cm', nombre: 'Cuenta de Marta', tipo: 'personal', color: '#8fb4ff' },
    ],
    hitos: [
      { m: ant, t: 'Empezamos el plan' },
      { m: mes(ahora, mesTarjeta), t: 'Tarjeta a cero', x: '1.900 €', d: 'tarjeta' },
      { m: mes(ahora, mesHermano), t: 'Hermano pagado', x: '2.500 €', d: 'hermano' },
      { m: mes(ahora, mes10), t: '10.000 € ahorrados' },
      { m: mes(ahora, fin), t: '30.000 € ahorrados' },
    ],
    calendario,
    planTitulo: `30.000 € ahorrados en ${nombreMes(mes(ahora, fin))}`,
    planSub: `Sin tarjeta ni deudas con la familia en ${nombreMes(mes(ahora, mesHermano))}`,
    diaCierre: 0,
    saldoInicial: 3920,
    fechaInicial: `${k}-01`,
    metas: {},
    objetivosAhorro: [5000, 15000, 30000],
    saldos: { cah: { saldo: 3800, fecha: `${k}-01` }, cm: { saldo: 640, fecha: `${k}-01` } },
    // Lo que había en el ahorro otras veces que lo pusieron a mano: se ve en «Cómo ha crecido»
    historialAhorro: ([[-16, 150], [-14, 420], [-12, 780], [-10, 1250], [-8, 1900], [-6, 2350], [-4, 2900], [-2, 3350]] as const)
      .map(([i, v]) => ({ c: 'cah', saldo: v, fecha: `${mes(ahora, i)}-0${(i % 3) + 4}` })),
    mod: 1,
  }

  const deudas: Deuda[] = [
    { id: 'tarjeta', nombre: 'Tarjeta de crédito', inicial: 1900, nota: 'La más cara: es la primera', orden: 1, desde: `${ant}-01`, mod: 1 },
    { id: 'hermano', nombre: 'Hermano de Luis', inicial: 2500, nota: 'Sin intereses', orden: 2, desde: `${ant}-01`, mod: 1 },
    { id: 'coche', nombre: 'Préstamo del coche', inicial: 6800, nota: 'Baja sola con la cuota de cada mes', orden: 3, cuotas: ['pc'], desde: `${ant}-01`, mod: 1 },
    { id: 'movil', nombre: 'Móvil a plazos', inicial: 1200, orden: 4, cuotas: ['mov'], desde: `${ant}-01`, mod: 1 },
  ]

  let n = 0
  const movs: Mov[] = []
  const mov = (m: string, dia: number, x: Partial<Mov> & Pick<Mov, 'importe' | 'categoria'>) => {
    const fecha = `${m}-${p2(dia)}`
    movs.push({ id: `demo-${++n}`, fecha, tipo: 'gasto', concepto: '', quien: n % 2 ? 'Marta' : 'Luis', pago: 'conjunta', creado: `${fecha}T10:00:00.000Z`, mod: 1, ...x })
  }
  const fijo = (m: string, dia: number, id: string, importe?: number, concepto?: string) => {
    const f = config.fijos.find((x) => x.id === id)!
    mov(m, dia, { importe: importe ?? f.a, categoria: f.cat, concepto: concepto ?? f.n, fijo: id })
  }
  // Mes pasado: todo pagado, 500 € a la tarjeta y las nóminas a final de mes
  for (const id of ['alq', 'aho', 'pc', 'gim', 'casa', 'seg', 'sus', 'mov']) fijo(ant, id === 'alq' || id === 'aho' ? 1 : 5, id)
  for (let s = 1; s <= 4; s++) fijo(ant, s * 6, 'lim', 30, `Limpieza · semana ${s}`)
  mov(ant, 3, { importe: 500, categoria: 'Deudas', concepto: 'Tarjeta de crédito', deuda: 'tarjeta' })
  const gastosAnt: [number, number, string, string][] = [
    [2, 82.4, 'Compra', 'Súper'], [6, 48, 'Gasolina', ''], [8, 61.3, 'Compra', 'Súper'], [10, 42, 'Ocio y cenas', 'Cena con amigos'],
    [13, 74.9, 'Compra', 'Súper'], [15, 35, 'Ropa y peluquería', 'Peluquería'], [17, 55, 'Gasolina', ''], [19, 68.2, 'Compra', 'Súper'],
    [21, 38.5, 'Ocio y cenas', 'Cine y cena'], [24, 91.6, 'Compra', 'Compra grande'], [26, 24, 'Salud', 'Farmacia'], [27, 45, 'Regalos', 'Cumpleaños'],
  ]
  for (const [d, importe, categoria, concepto] of gastosAnt) mov(ant, d, { importe, categoria, concepto })
  mov(ant, 28, { tipo: 'ingreso', importe: 1900, categoria: 'Nómina', concepto: 'Nómina Marta', quien: 'Marta', prev: 'n1' })
  mov(ant, 28, { tipo: 'ingreso', importe: 1750, categoria: 'Nómina', concepto: 'Nómina Luis', quien: 'Luis', prev: 'n2' })
  mov(ant, 20, { tipo: 'ingreso', importe: 250, categoria: 'Variable', concepto: 'Comisiones de Luis', quien: 'Luis', prev: 'var' })

  // Este mes, hasta hoy
  const hasta = (dia: number) => Math.max(1, Math.min(hoyDia, dia))
  fijo(k, 1, 'alq')
  fijo(k, 1, 'aho')
  if (hoyDia >= 3) fijo(k, 3, 'pc')
  if (hoyDia >= 5) { fijo(k, 5, 'gim'); fijo(k, 5, 'mov') }
  for (let s = 1; s <= 4; s++) if (hoyDia >= s * 6) fijo(k, s * 6, 'lim', 30, `Limpieza · semana ${s}`)
  const gastos: [number, number, string, string][] = [
    [2, 76.3, 'Compra', 'Súper'], [4, 50, 'Gasolina', ''], [6, 32.5, 'Ocio y cenas', 'Cena'], [8, 58.9, 'Compra', 'Súper'],
    [10, 18, 'Salud', 'Farmacia'], [12, 64.2, 'Compra', 'Súper'], [14, 29, 'Ropa y peluquería', 'Camiseta'], [16, 45, 'Gasolina', ''],
    [18, 71.4, 'Compra', 'Súper'], [20, 40, 'Ocio y cenas', 'Cena'], [23, 83.7, 'Compra', 'Compra grande'], [26, 22, 'Mascotas', 'Pienso'],
  ]
  for (const [d, importe, categoria, concepto] of gastos) if (d <= hoyDia) mov(k, hasta(d), { importe, categoria, concepto })
  if (hoyDia >= 9) mov(k, 9, { importe: 36.5, categoria: 'Ocio y cenas', concepto: 'Cena (con la Visa)', pago: 'visa' })
  mov(k, hasta(11), { tipo: 'ingreso', importe: 250, categoria: 'Variable', concepto: 'Comisiones', quien: 'Luis', prev: 'var' })
  mov(k, hoyDia, { importe: 38.6, categoria: 'Compra', concepto: 'Supermercado', quien: 'Marta', creado: ahora.toISOString() })
  if (hoyDia >= 12) fijo(k, 12, 'sus')
  return { config, movs, deudas }
}
