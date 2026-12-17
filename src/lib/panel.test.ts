import { describe, expect, it, vi } from 'vitest'
import { DOMParser } from '@xmldom/xmldom'
import type { Datos, Mov } from '../types'
import { seriesGasto, simular, buscarMovimientos, type Filtros } from './panel'
import { configInicial, nombrePago } from './config'
import { aExcel } from './excel'
import { leerHoja, tablaExcel } from './hojaBanco'
import { leerExtracto } from './extracto'
import { movimientosPegados } from './pegar'
import { planMes } from './calc'
import { loQueViene } from './vista'
import { cifrar, descifrar } from './seguro'
import { datosDemo } from './demo'

function mov(p:Partial<Mov>={}):Mov {
  return {id:'m',fecha:'2026-03-02',importe:5,tipo:'gasto',categoria:'Compra',pago:'conjunta',concepto:'Súper',quien:'Eva',mod:1,creado:'2026-03-02T03:00:00Z',...p}
}
const datos=(movs:Mov[]=[],traspasos:Mov[]=[]):Datos=>({cfg:{...configInicial(),cuentas:[{id:'p',tipo:'personal',nombre:'Personal',color:'#abcdef'}]},movs,traspasos,deudas:[]})
const base:Filtros={tipo:'todos',texto:'',mes:'',cuenta:'',categoria:'',quien:''}
const tr=mov({tipo:'traspaso',importe:80,categoria:'Traspaso',a:'p',concepto:'Ajuste'})
describe('panel familiar',()=>{
  it('solo compara hasta el mismo día y excluye gastos fijos, ahorro y traspasos del día a día',()=>{
    const d=datos([mov(),mov({fecha:'2026-02-02',importe:10}),mov({fecha:'2026-02-03'}),mov({fecha:'2026-03-03'}),mov({tipo:'ingreso'}),mov({categoria:'Ahorro'}),mov({fijo:'alquiler'}),mov({categoria:'Deudas'})],[tr])
    expect(seriesGasto(d,'2026-03-02',false)).toMatchObject({actual:[0,5],anterior:[0,10],cambio:-50})
    expect(seriesGasto(d,'2026-03-02',true).actual).toEqual([0,20])
  })
  it('reconoce el 29 de febrero y no inventa la variación de períodos de distinta longitud',()=>{
    const d=datos([mov({fecha:'2024-02-29'})])
    const datosMes=seriesGasto(d,'2024-03-31',true)
    expect(datosMes.anterior).toHaveLength(29)
    expect(datosMes.cambio).toBeNull()
  })
  it('suma todo el histórico, incluidos los resultados posteriores al número 300',()=>{
    const d=datos(Array.from({length:400},(_,i)=>mov({id:String(i),importe:0.1})))
    const r=buscarMovimientos(d,{...base,texto:'super',quien:'Eva',minimo:.1,maximo:.1})
    expect(r.lista).toHaveLength(400)
    expect(r.neto).toBe(-40)
  })
  it('admite filtros simultáneos y los traspasos tienen neto cero en ambas cuentas',()=>{
    const d=datos([mov(),mov({tipo:'ingreso',importe:55}),mov({importe:99,borrado:true})],[tr])
    expect(buscarMovimientos(d,base)).toMatchObject({sale:5,entra:55,neto:50,movido:80})
    for(const cuenta of ['conjunta','p']) expect(buscarMovimientos(d,{...base,cuenta,tipo:'traspaso'})).toMatchObject({neto:0,movido:80})
    expect(buscarMovimientos(d,{...base,mes:'2026-02'}).lista).toHaveLength(0)
    expect(buscarMovimientos(d,{...base,minimo:10,maximo:60,categoria:'Compra',quien:'Eva'}).neto).toBe(55)
  })
  it('reproduce el día a día del presupuesto de la demo',()=>{
    const hoy='2026-12-17'
    const {config:cfg,movs,deudas}=datosDemo(new Date(2026,11,17))
    expect(seriesGasto({cfg,movs,deudas,traspasos:[]},hoy,false).actual.at(-1)).toBeCloseTo(planMes(cfg,movs,hoy).gastado)
  })
  it('simula una vez o cada día incluido hoy sin guardar ni anticipar cobros',()=>{
    const cfg={...configInicial(),saldoInicial:100,fechaInicial:'2026-03-01',ingresos:[{id:'s',n:'Sueldo',a:40,cat:'Nómina'}]}
    const p=planMes(cfg,[],'2026-03-30'),v=loQueViene(cfg,[],[],'2026-03-30')
    expect(simular(p,v,75,false,true)).toMatchObject({coste:75,libre:25,cierre:65,alDia:12.5})
    expect(simular(p,v,75,true,false)).toMatchObject({coste:150,libre:-50,cierre:-50,alDia:0})
    expect(p.saldo).toBe(100)
  })
  it('no cuenta dos días al simular el último día del mes',()=>{
    const d=datos(),hoy='2026-04-30'
    const p=planMes(d.cfg,[],hoy),v=loQueViene(d.cfg,[],[],hoy)
    expect(simular(p,v,1.15,true,true).coste).toBe(1.15)
  })
  it('procesa una copia cifrada de más de medio mega',async()=>{
    const datos='Compra y nómina de José. '.repeat(23000)
    expect(await descifrar(await cifrar(datos,'prueba-local'),'prueba-local')).toBe(datos)
  })
})
describe('archivos bancarios',()=>{
  it('convierte fechas y comas de Excel sin saltos de día ni de columna',()=>{
    const t=tablaExcel([['Fecha','Concepto','Importe'],[new Date('2026-03-08T00:00:00Z'),'Café "Central"',-1.25]])
    expect(leerExtracto(t,configInicial(),[])[0]).toMatchObject({texto:'Café "Central"',importe:-1.25,fecha:'2026-03-08'})
  })
  it('abre el xlsx generado conservando el destino y el tipo de un traspaso',async()=>{
    vi.stubGlobal('DOMParser',DOMParser)
    try{
      const d=datos([mov({importe:1234.56})],[tr])
      const bytes=aExcel([...d.movs,...d.traspasos],p=>nombrePago(d.cfg,p))
      const x=await leerHoja(new File([new Uint8Array(bytes)],'cuentas.xlsx'))
      const resultado=movimientosPegados(x.texto,d.cfg,[],[])
      expect(resultado.malos).toBe(0)
      expect(resultado.nuevos).toHaveLength(2)
      expect(resultado.nuevos[0].importe).toBe(1234.56)
      expect(resultado.nuevos[1]).toMatchObject({tipo:'traspaso',pago:'conjunta',a:'p',importe:80})
    } finally {vi.unstubAllGlobals()}
  })
  it('lee CSV local y detecta un xlsx no válido antes de importar',async()=>{
    const t='Fecha;Concepto;Importe\n09/03/2026;Tienda;-2,13'
    expect((await leerHoja(new File([t],'prueba.csv'))).texto).toBe(t)
    await expect(leerHoja(new File(['nada'],'prueba.xlsx'))).rejects.toThrow('No puedo leer este Excel')
  })
})
