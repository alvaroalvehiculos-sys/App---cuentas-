import { expect, it, vi } from 'vitest'
import { modoInicial } from './arranque'
import { abrirDemo, db, guardarMov, leerConfig } from '../db'
const params = (valor: string) => new URLSearchParams(valor)

it('el ejemplo directo prescinde del almacenamiento del navegador',async()=>{
  const leer = vi.fn(async()=>true)
  expect(await modoInicial(params('demo'),true,leer)).toBe('demo')
  expect(leer).not.toHaveBeenCalled()
})

it('mantiene la entrada normal si ya hay una configuración',async()=>{
  expect(await modoInicial(params(''), true, async()=>true)).toBe('cuentas')
  expect(await modoInicial(params(''), true, async()=>false)).toBe('demo')
  expect(await modoInicial(params(''), false, async()=>false)).toBe('cuentas')
})

it('un fallo del visor nunca convierte el acceso explícito a cuentas en una demo',async()=>{
  const bloqueado = async()=> { throw new Error('Almacenamiento denegado') }
  expect(await modoInicial(params('cuentas'),true,bloqueado)).toBe('cuentas')
  expect(await modoInicial(params(''),true,bloqueado)).toBe('demo')
  expect(await modoInicial(params(''),true,()=>new Promise(()=>{}),10)).toBe('demo')
})

it('se puede añadir un gasto temporal y volver al ejemplo sin cambiar las cuentas del dispositivo',async()=>{
  const real = db
  const acceso = vi.spyOn(real.ajustes,'put')
  const limpiar = vi.spyOn(real.movs,'clear')
  await abrirDemo()
  expect((await leerConfig())?.personas).toEqual(['Marta','Luis'])
  const n=await db.movs.count()
  await guardarMov({fecha:'2026-12-17', importe:100, tipo:'gasto', categoria:'Regalos',concepto:'Temporal',quien:'Luis',pago:'conjunta'})
  expect(await db.movs.count()).toBe(n+1)
  await abrirDemo()
  expect(await db.movs.count()).toBe(n)
  expect(acceso).not.toHaveBeenCalled()
  expect(limpiar).not.toHaveBeenCalled()
  db.close()
})
