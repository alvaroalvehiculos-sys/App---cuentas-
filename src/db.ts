import Dexie, { type Table } from 'dexie'
import { fijosPendientes, hoyISO } from './lib/cuentas'
import type { Ajustes, Fijo, Movimiento } from './types'

class Base extends Dexie {
  movs!: Table<Movimiento, string>
  fijos!: Table<Fijo, string>
  ajustes!: Table<{ clave: string; valor: unknown }, string>
  constructor() {
    super('cuentas')
    this.version(1).stores({ movs: 'id, fecha, fijo', fijos: 'id', ajustes: 'clave' })
  }
}
export const db = new Base()

export const AJUSTES_INICIALES: Ajustes = { nombres: { a: '', b: '' }, ahorroInicial: 0, objetivoMes: 0 }
const nuevoId = () => crypto.randomUUID()

export async function leerAjustes(): Promise<Ajustes | null> {
  return ((await db.ajustes.get('ajustes'))?.valor as Ajustes | undefined) ?? null
}
export const guardarAjustes = (a: Ajustes) => db.ajustes.put({ clave: 'ajustes', valor: a })

export const guardarMov = (m: Omit<Movimiento, 'id' | 'mod'> & { id?: string }) => db.movs.put({ ...m, id: m.id ?? nuevoId(), mod: Date.now() })
/** No se borra de verdad: se marca, para que al sincronizar el otro móvil también lo quite */
export const borrarMov = (id: string) => db.movs.update(id, { borrado: true, mod: Date.now() })
export const guardarFijo = (f: Omit<Fijo, 'id' | 'mod'> & { id?: string }) => db.fijos.put({ ...f, id: f.id ?? nuevoId(), mod: Date.now() })
export const borrarFijo = (id: string) => db.fijos.update(id, { borrado: true, mod: Date.now() })

/** Apunta los gastos e ingresos fijos que ya tocan este mes. Devuelve cuántos ha apuntado. */
export async function apuntarFijos(hoy = hoyISO()): Promise<number> {
  return db.transaction('rw', db.movs, db.fijos, async () => {
    const pendientes = fijosPendientes(await db.fijos.toArray(), await db.movs.toArray(), hoy)
    for (const m of pendientes) await guardarMov(m)
    return pendientes.length
  })
}

export async function exportar(): Promise<string> {
  return JSON.stringify({ app: 'cuentas', version: 1, fecha: new Date().toISOString(), movs: await db.movs.toArray(), fijos: await db.fijos.toArray(), ajustes: await leerAjustes() })
}
export async function importar(json: string): Promise<void> {
  const d = JSON.parse(json)
  if (d?.app !== 'cuentas' || !Array.isArray(d.movs)) throw new Error('El archivo no es una copia de esta app')
  await db.transaction('rw', db.movs, db.fijos, db.ajustes, async () => {
    await Promise.all([db.movs.clear(), db.fijos.clear()])
    await db.movs.bulkPut(d.movs)
    await db.fijos.bulkPut(d.fijos ?? [])
    if (d.ajustes) await guardarAjustes(d.ajustes)
  })
}
