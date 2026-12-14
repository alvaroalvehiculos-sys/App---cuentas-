import Dexie, { type Table } from 'dexie'
import { cierreDeMes } from './lib/calc'
import { configInicial } from './lib/config'
import { datosDemo, ES_DEMO } from './lib/demo'
import { cifrar, descifrar, estaCifrado } from './lib/seguro'
import type { Config, Deuda, Mov } from './types'

class Base extends Dexie {
  movs!: Table<Mov, string>
  deudas!: Table<Deuda, string>
  ajustes!: Table<{ clave: string; valor: unknown }, string>
  constructor() {
    // El ejemplo («?demo») vive en una base de datos aparte: nunca toca los datos de verdad
    super(ES_DEMO ? 'cuentas-demo' : 'cuentas2')
    this.version(1).stores({ movs: 'id, fecha', deudas: 'id', ajustes: 'clave' })
  }
}
export const db = new Base()
export const nuevoId = () => crypto.randomUUID()

export async function leerConfig(): Promise<Config | null> {
  const v = (await db.ajustes.get('config'))?.valor as Config | undefined
  return v ? { ...configInicial(), ...v } : null
}
export const guardarConfig = (c: Config) => db.ajustes.put({ clave: 'config', valor: { ...c, mod: Date.now() } })
export async function cambiarConfig(cambio: Partial<Config> | ((c: Config) => Partial<Config>)) {
  const c = (await leerConfig()) ?? configInicial()
  await guardarConfig({ ...c, ...(typeof cambio === 'function' ? cambio(c) : cambio) })
}

export type MovNuevo = Omit<Mov, 'id' | 'mod' | 'creado'> & { id?: string; creado?: string }
export async function guardarMov(m: MovNuevo, cfg?: Config): Promise<Mov> {
  const c = cfg ?? (await leerConfig()) ?? configInicial()
  const limpio = Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined && v !== null && v !== false)) as MovNuevo
  // El cierre de mes solo se aplica al apuntar, no al corregir uno que ya se movió
  const final = limpio.id || limpio.fechaReal ? limpio : cierreDeMes(c, limpio)
  const mov: Mov = { ...final, id: final.id ?? nuevoId(), creado: final.creado ?? new Date().toISOString(), mod: Date.now() }
  await db.movs.put(mov)
  return mov
}
/** No se borra de verdad: se marca, para que al sincronizar el otro móvil también lo quite */
export const borrarMov = (id: string) => db.movs.update(id, { borrado: true, mod: Date.now() })

export const guardarDeuda = (d: Omit<Deuda, 'id' | 'mod'> & { id?: string }) => db.deudas.put({ ...d, id: d.id ?? nuevoId(), mod: Date.now() })
export const borrarDeuda = (id: string) => db.deudas.update(id, { borrado: true, mod: Date.now() })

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
 * Archivo de «solo el plan»: cambia hitos, títulos, mes a mes, reglas y el orden y la nota de las deudas.
 * No toca movimientos, saldos, gastos fijos ni lo ya pagado de cada deuda. Solo vale si ya hay datos en el móvil.
 */
export async function aplicarPlan(json: string): Promise<void> {
  const d = JSON.parse(json)
  const actual = await leerConfig()
  if (!actual) throw new Error('Este archivo solo cambia el plan: primero tiene que haber datos en la app')
  const cambio: Partial<Config> = {}
  for (const k of ['hitos', 'calendario', 'reglas'] as const) if (Array.isArray(d.config?.[k])) cambio[k] = d.config[k]
  for (const k of ['planTitulo', 'planSub'] as const) if (typeof d.config?.[k] === 'string') cambio[k] = d.config[k]
  await db.transaction('rw', db.deudas, db.ajustes, async () => {
    await guardarConfig({ ...actual, ...cambio })
    for (const x of Array.isArray(d.deudas) ? d.deudas : []) {
      const ya = await db.deudas.get(String(x.id))
      if (!ya || ya.borrado) continue
      await db.deudas.put({
        ...ya,
        ...(typeof x.orden === 'number' ? { orden: x.orden } : {}),
        ...(typeof x.nota === 'string' ? { nota: x.nota } : {}),
        ...(typeof x.nombre === 'string' ? { nombre: x.nombre } : {}),
        mod: Date.now(),
      })
    }
  })
}
async function importarCopia(texto: string): Promise<void> {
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

/** Rellena el ejemplo desde cero con las cifras inventadas (solo con «?demo») */
export async function sembrarDemo(): Promise<void> {
  if (!ES_DEMO) return
  const d = datosDemo()
  await db.transaction('rw', db.movs, db.deudas, db.ajustes, async () => {
    await Promise.all([db.movs.clear(), db.deudas.clear(), db.ajustes.clear()])
    await db.movs.bulkPut(d.movs)
    await db.deudas.bulkPut(d.deudas)
    await db.ajustes.put({ clave: 'config', valor: d.config })
  })
}
