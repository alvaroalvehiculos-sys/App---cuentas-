import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, expect, it, vi } from 'vitest'
import { db, exportar, importarArchivo, leerConfig } from '../db'
import { debeCredito, estadoFijos, saldoCuenta, saldoConjunta } from './calc'
import { datosDemo } from './demo'
import type { Mov } from '../types'

// Solo se usa IndexedDB en memoria. Se crea primero la base con el esquema de la app anterior.
const dia = new Date(2026, 11, 17, 12)
afterEach(async () => {
  vi.unstubAllGlobals()
  await db.delete()
})

it('abre cuentas2 v1 con los saldos, movimientos, traspasos y deudas existentes', async () => {
  const antes = new Dexie('cuentas2')
  antes.version(1).stores({ movs: 'id, fecha', deudas: 'id', ajustes: 'clave' })
  const { config, movs, deudas } = datosDemo(dia)
  const traspaso: Mov = {
    id: 'mover', fecha: '2026-12-15', tipo: 'traspaso', importe: 50, categoria: '',
    concepto: 'Reserva', pago: 'cm', a: 'cah', quien: 'Marta', creado: dia.toISOString(), mod: 2,
  }
  await antes.table('movs').bulkPut([...movs, traspaso])
  await antes.table('deudas').bulkPut(deudas)
  await antes.table('ajustes').put({ clave: 'config', valor: config })
  antes.close()

  await db.open()
  expect(db.name).toBe('cuentas2')
  expect(db.verno).toBe(1)
  const cfg = await leerConfig()
  expect(cfg).toEqual(config)
  const registros = await db.movs.toArray()
  expect(registros).toHaveLength(movs.length+1)
  expect(registros).toEqual(expect.arrayContaining([...movs, traspaso]))
  expect(await db.deudas.toArray()).toEqual(expect.arrayContaining(deudas))
  const cuentas = { ...cfg!, traspasos: registros.filter(m => m.tipo === 'traspaso') }
  const gastosIngresos = registros.filter(m => m.tipo !== 'traspaso')
  expect(saldoConjunta(cuentas, gastosIngresos)).toBe(saldoConjunta(config, movs))
  expect(saldoCuenta(cuentas, gastosIngresos, 'cah')).toBe(4150)
  expect(saldoCuenta(cuentas, gastosIngresos, 'cm')).toBe(590)
  expect(debeCredito(cuentas, gastosIngresos, 'visa', '2026-12')).toBe(36.5)
  const pagos = estadoFijos(cuentas, gastosIngresos, '2026-12')
  expect(pagos.pagados).toBe(6)
  expect(pagos.pend).toBe(245)
  expect(pagos.filas.reduce((s, f) => s + f.pagado, 0)).toBe(1545)
  expect(await db.ajustes.get('config')).toEqual({ clave:'config', valor:config })
})

it('recupera copias v2 y mantiene las marcas de borrado y el formato de exportación', async () => {
  await db.open()
  vi.stubGlobal('localStorage', { getItem: () => null })
  const datos = datosDemo(dia)
  datos.movs[0].borrado = true
  const texto = JSON.stringify({ app: 'cuentas', version: 2, fecha: dia.toISOString(), ...datos })
  expect(await importarArchivo(texto)).toBe('copia')
  const copia = JSON.parse(await exportar())
  expect(copia.app).toBe('cuentas')
  expect(copia.version).toBe(2)
  expect(copia.movs).toHaveLength(datos.movs.length)
  expect(copia.movs).toEqual(expect.arrayContaining(datos.movs))
  expect(copia.deudas).toEqual(expect.arrayContaining(datos.deudas))
  expect(copia.config.cuentas).toEqual(datos.config.cuentas)
  expect(copia.config.saldos).toEqual(datos.config.saldos)
})
