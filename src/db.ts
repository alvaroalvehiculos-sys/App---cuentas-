import { IDBFactory, IDBKeyRange as RangoMemoria } from 'fake-indexeddb'
import Dexie, { type Table } from 'dexie'
import { cierreDeMes } from './lib/calc'
import { configInicial } from './lib/config'
import { datosDemo, ES_DEMO, marcarDemo } from './lib/demo'
import { cambiosFijos } from './lib/planArchivo'
import { cifrar, descifrar, estaCifrado } from './lib/seguro'
import type { Config, Deuda, Hito, MesPlan, Mov } from './types'

class Base extends Dexie {
  movs!: Table<Mov, string>
  deudas!: Table<Deuda, string>
  ajustes!: Table<{ clave: string; valor: unknown }, string>
  constructor(temporal = false) {
    super(temporal ? 'cuentas-demo' : 'cuentas2', temporal
      ? { indexedDB: new IDBFactory(), IDBKeyRange: RangoMemoria }
      : undefined)
    this.version(1).stores({ movs: 'id, fecha', deudas: 'id', ajustes: 'clave' })
  }
}
export let db = new Base(ES_DEMO)
export const nuevoId = () => crypto.randomUUID()

export async function leerConfig(): Promise<Config | null> {
  const v = (await db.ajustes.get('config'))?.valor as Config | undefined
  return v ? { ...configInicial(), ...v } : null
}
// ---------- Deshacer: los últimos pasos de esta sesión, del más reciente al más antiguo ----------
interface Paso { texto: string; deshacer: () => Promise<unknown> }
let pasos: Paso[] = []
const oyentes = new Set<() => void>()
const avisarPasos = () => oyentes.forEach((f) => f())
let serie = 0
/** Sube cada vez que se apunta un paso nuevo: sirve para saber si el último aviso tiene algo que deshacer */
export const seriePasos = () => serie
const apuntarPaso = (texto: string, deshacer: Paso['deshacer']) => { serie++; pasos = [...pasos.slice(-29), { texto, deshacer }]; avisarPasos() }
export const olvidarPasos = () => { pasos = []; avisarPasos() }
export const suscribirPasos = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f) } }
export const cuantosPasos = () => pasos.length
/** Deshace el último paso y devuelve qué era, o null si no hay nada */
export async function deshacer(): Promise<string | null> {
  const p = pasos[pasos.length - 1]
  if (!p) return null
  pasos = pasos.slice(0, -1)
  await p.deshacer()
  avisarPasos()
  return p.texto
}
const euros = (n: number) => n.toFixed(2).replace('.', ',') + ' €'

export const guardarConfig = (c: Config) => db.ajustes.put({ clave: 'config', valor: { ...c, traspasos: undefined, mod: Date.now() } })
export async function cambiarConfig(cambio: Partial<Config> | ((c: Config) => Partial<Config>)) {
  const antes = await leerConfig()
  const c = antes ?? configInicial()
  await guardarConfig({ ...c, ...(typeof cambio === 'function' ? cambio(c) : cambio) })
  if (antes) apuntarPaso('el último cambio de ajustes', () => guardarConfig(antes))
}

export type MovNuevo = Omit<Mov, 'id' | 'mod' | 'creado'> & { id?: string; creado?: string }
export async function guardarMov(m: MovNuevo, cfg?: Config): Promise<Mov> {
  const c = cfg ?? (await leerConfig()) ?? configInicial()
  const limpio = Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined && v !== null && v !== false)) as MovNuevo
  // El cierre de mes solo se aplica al apuntar, no al corregir uno que ya se movió
  const final = limpio.id || limpio.fechaReal ? limpio : cierreDeMes(c, limpio)
  const mov: Mov = { ...final, id: final.id ?? nuevoId(), creado: final.creado ?? new Date().toISOString(), mod: Date.now() }
  const antes = final.id ? await db.movs.get(final.id) : undefined
  await db.movs.put(mov)
  const que = `${mov.concepto || mov.categoria} · ${euros(mov.importe)}`
  apuntarPaso(antes ? 'el cambio en ' + que : que, () => (antes ? db.movs.put({ ...antes, mod: Date.now() }) : db.movs.update(mov.id, { borrado: true, mod: Date.now() })))
  return mov
}
/** No se borra de verdad: se marca, para que al sincronizar el otro móvil también lo quite */
export async function borrarMov(id: string) {
  const antes = await db.movs.get(id)
  await db.movs.update(id, { borrado: true, mod: Date.now() })
  if (antes) apuntarPaso(`el borrado de ${antes.concepto || antes.categoria} · ${euros(antes.importe)}`, () => db.movs.put({ ...antes, borrado: undefined, mod: Date.now() }))
}

export async function guardarDeuda(d: Omit<Deuda, 'id' | 'mod'> & { id?: string }) {
  const id = d.id ?? nuevoId()
  const antes = d.id ? await db.deudas.get(d.id) : undefined
  await db.deudas.put({ ...d, id, mod: Date.now() })
  apuntarPaso((antes ? 'el cambio en la deuda ' : 'la deuda ') + d.nombre, () => (antes ? db.deudas.put({ ...antes, mod: Date.now() }) : db.deudas.update(id, { borrado: true, mod: Date.now() })))
}
export async function borrarDeuda(id: string) {
  const antes = await db.deudas.get(id)
  await db.deudas.update(id, { borrado: true, mod: Date.now() })
  if (antes) apuntarPaso('el borrado de la deuda ' + antes.nombre, () => db.deudas.put({ ...antes, borrado: undefined, mod: Date.now() }))
}

export async function exportar(contrasena?: string): Promise<string> {
  const claro = await exportarClaro()
  return contrasena ? cifrar(claro, contrasena) : claro
}
/** Recupera una copia; si está cifrada pide la contraseña */
export async function importarArchivo(texto: string): Promise<'copia' | 'plan'> {
  if (esPlan(texto)) {
    await aplicarPlan(texto)
    return 'plan'
  }
  await importarCopia(texto)
  return 'copia'
}
const esPlan = (texto: string) => { try { const d = JSON.parse(texto); return d?.app === 'cuentas' && d.tipo === 'plan' } catch { return false } }

/**
 * Archivo de «solo el plan»: cambia hitos, títulos, mes a mes, reglas y el orden y la nota de las deudas;
 * si los trae, también gastos fijos y presupuestos (ver cambiosFijos). No toca movimientos, saldos ni lo ya pagado de cada deuda. Solo vale si ya hay datos en el móvil.
 */
export async function aplicarPlan(json: string): Promise<void> {
  olvidarPasos()
  const d = JSON.parse(json)
  const actual = await leerConfig()
  if (!actual) throw new Error('Este archivo solo cambia el plan: primero tiene que haber datos en la app')
  if (d?.app !== 'cuentas' || d.tipo !== 'plan') throw new Error('Eso no es un plan para esta app')
  // Las deudas se pueden nombrar por su id o por su nombre tal como sale en la app
  const todas = (await db.deudas.toArray()).filter((x) => !x.borrado)
  const llano = (t: unknown) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
  const idDe = (ref: unknown): string | undefined => todas.find((x) => x.id === ref)?.id ?? todas.find((x) => llano(x.nombre) === llano(ref))?.id
  const cambio: Partial<Config> = {}
  if (Array.isArray(d.config?.hitos)) cambio.hitos = d.config.hitos.map((h: Hito) => { const { d: ref, ...resto } = h; const id = ref ? idDe(ref) : undefined; return id ? { ...resto, d: id } : resto })
  if (Array.isArray(d.config?.calendario))
    cambio.calendario = d.config.calendario.map((m: MesPlan) => ({ ...m, pagos: (m.pagos ?? []).flatMap((x) => { const id = idDe(x.d); return id ? [{ ...x, d: id }] : [] }) }))
  if (Array.isArray(d.config?.reglas)) cambio.reglas = d.config.reglas
  Object.assign(cambio, cambiosFijos(actual, d.config ?? {}))
  if (!Object.keys(cambio).length && !d.config?.planTitulo && !Array.isArray(d.deudas)) throw new Error('El plan viene vacío')
  for (const k of ['planTitulo', 'planSub'] as const) if (typeof d.config?.[k] === 'string') cambio[k] = d.config[k]
  await db.transaction('rw', db.deudas, db.ajustes, async () => {
    await guardarConfig({ ...actual, ...cambio })
    for (const x of Array.isArray(d.deudas) ? d.deudas : []) {
      const ya = todas.find((t) => t.id === idDe(x.id ?? x.nombre))
      if (!ya) continue
      await db.deudas.put({
        ...ya,
        ...(typeof x.orden === 'number' ? { orden: x.orden } : {}),
        ...(typeof x.nota === 'string' ? { nota: x.nota } : {}),
        mod: Date.now(),
      })
    }
  })
}
async function importarCopia(texto: string): Promise<void> {
  olvidarPasos()
  if (!estaCifrado(texto)) return importar(texto)
  const c = window.prompt('Esta copia está protegida. Escribe su contraseña:')
  if (c == null) throw new Error('No se ha recuperado nada')
  await importar(await descifrar(texto, c))
}
async function exportarClaro(): Promise<string> {
  return JSON.stringify({ app: 'cuentas', version: 2, fecha: new Date().toISOString(), config: await leerConfig(), movs: await db.movs.toArray(), deudas: await db.deudas.toArray() })
}
export async function importar(json: string): Promise<void> {
  let d
  try {
    d = JSON.parse(json)
  } catch {
    throw new Error('El archivo no es una copia de esta app')
  }
  if (d?.app !== 'cuentas' || d.version !== 2 || !d.config || !Array.isArray(d.movs)) throw new Error('El archivo no es una copia de esta app')
  await db.transaction('rw', db.movs, db.deudas, db.ajustes, async () => {
    await Promise.all([db.movs.clear(), db.deudas.clear()])
    await db.movs.bulkPut(d.movs)
    await db.deudas.bulkPut(d.deudas ?? [])
    await guardarConfig({ ...configInicial(), ...d.config })
  })
  // Si este móvil comparte, la copia recuperada pasa a ser lo que ven los dos
  if (!ES_DEMO && localStorage.getItem('nube')) localStorage.setItem('nube-subir', '1')
}

/** Cada vista de ejemplo usa memoria aislada. Nunca vaciamos ni sembramos la base real. */
export async function abrirDemo(): Promise<void> {
  const temporal = new Base(true)
  const d = datosDemo()
  await temporal.transaction('rw', temporal.movs, temporal.deudas, temporal.ajustes, async () => {
    await temporal.movs.bulkPut(d.movs)
    await temporal.deudas.bulkPut(d.deudas)
    await temporal.ajustes.put({ clave: 'config', valor: d.config })
  })
  const anterior = db
  db = temporal
  marcarDemo()
  anterior.close()
}

/** Trae de golpe una tanda de movimientos (de un archivo); se puede deshacer entera */
export async function traerMovs(nuevos: Omit<Mov, 'id' | 'mod'>[]) {
  const ahora = Date.now()
  const lista = nuevos.map((m) => ({ ...m, id: nuevoId(), mod: ahora })) as Mov[]
  await db.movs.bulkPut(lista)
  apuntarPaso(`los ${lista.length} movimientos traídos`, async () => { await db.movs.bulkPut(lista.map((m) => ({ ...m, borrado: true, mod: Date.now() }))) })
}

/** Quita varios movimientos de una vez (por ejemplo, una carga entera); se deshace con un toque */
export async function quitarMovs(ids: string[], que: string) {
  const antes = (await db.movs.bulkGet(ids)).filter((m): m is Mov => !!m && !m.borrado)
  if (!antes.length) return
  await db.movs.bulkPut(antes.map((m) => ({ ...m, borrado: true, mod: Date.now() })))
  apuntarPaso(que, async () => { await db.movs.bulkPut(antes.map((m) => ({ ...m, borrado: undefined, mod: Date.now() }))) })
}
