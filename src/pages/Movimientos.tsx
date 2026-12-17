import { Download, Search, SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { BarraMes, Cabecera, FilaMov } from '../components/filas'
import { Segmentos, Vacio } from '../components/ui'
import type { Props } from '../ctx'
import { signo } from '../lib/calc'
import { nombrePago } from '../lib/config'
import { diaLargo, eur, eurS, mesLargo, parseImporte } from '../lib/fmt'
import { buscarMovimientos, type Filtros } from '../lib/panel'
import { aExcel } from '../lib/excel'
import type { Mov } from '../types'
import { descargar } from './Resumen'

const enBlanco = {cuenta:'',quien:'',categoria:'',desde:'',hasta:''}
const opciones = (lista:string[]) => [...new Set(lista.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'))
const neto1 = (m: Mov) => m.tipo === 'traspaso' ? 0 : signo(m)
const pagina = 60
export default function Movimientos({d,ui,q,setQ}:Props & {q:string;setQ:(s:string)=>void}) {
  const [tipo,cambiarTipo]=useState<Filtros['tipo']>('todos')
  const [extra,cambiar]=useState(enBlanco)
  const [desplegado,mostrar]=useState(false)
  const [todos,ampliar]=useState(false)
  const [vista,ver]=useState({clave:'',n:pagina})
  const min=extra.desde.trim()?parseImporte(extra.desde):undefined
  const max=extra.hasta.trim()?parseImporte(extra.hasta):undefined
  const error=[min,max].some(v=>v!=null&&(!isFinite(v)||v<0))?'Escribe importes válidos en euros, sin signo.':min!=null&&max!=null&&min>max?'El mínimo supera el máximo.':''
  const f={...extra,tipo,texto:q,mes:todos?'':ui.mesVista,minimo:min,maximo:max}
  const {lista,entra,sale,neto,movido}=buscarMovimientos(d,f)
  const clave=JSON.stringify(f)
  const n=vista.clave===clave?vista.n:pagina
  const hayMas=lista.length>n
  const dias=new Map<string,Mov[]>()
  for (const m of lista.slice(0,n)) {
    if (!dias.has(m.fecha)) dias.set(m.fecha,[])
    dias.get(m.fecha)!.push(m)
  }
  const filtros=Object.values(extra).filter(v=>v.trim()).length
  const activo=filtros>0||todos||tipo!=='todos'||!!q.trim()
  const limpiar=()=>{cambiar(enBlanco);cambiarTipo('todos');ampliar(false);setQ('');mostrar(false)}
  const cuentas=opciones(['conjunta','efectivo',...d.cfg.cuentas.map(c=>c.id),...d.movs.map(m=>m.pago),...d.traspasos.flatMap(m=>[m.pago,m.a??''])])
  const personas=opciones([...d.cfg.personas,...d.movs.map(m=>m.quien),...d.traspasos.map(m=>m.quien)])
  const categorias=opciones(d.movs.map(m=>m.categoria))
  const exportar=()=>descargar('Movimientos-'+(todos?'todos':ui.mesVista)+'.xlsx',aExcel(lista,p=>nombrePago(d.cfg,p)),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  return <div className="flex flex-col gap-3.5 ledger">
    <Cabecera sobre="Todo lo que entra y sale" titulo="Movimientos" derecha={<button className="action-secondary" onClick={exportar} disabled={!lista.length||!!error} title="Descargar todos los resultados en Excel"><Download size={18}/> Excel</button>}/>
    {!todos && <BarraMes ui={ui}/>}
    <div className="ledger-filter">
      <div className="search-line">
        <label><Search size={19}/><input aria-label="Buscar movimientos" type="search" placeholder="Buscar…" value={q} onChange={e=>setQ(e.target.value)}/></label>
        <button className="action-secondary" aria-expanded={desplegado} onClick={()=>mostrar(!desplegado)}><SlidersHorizontal size={17}/>Filtros{filtros?' · '+filtros:''}</button>
      </div>
      <Segmentos etiqueta="Tipo de movimiento" valor={tipo} onCambio={cambiarTipo} opciones={[{valor:'todos',texto:'Todos'},{valor:'gasto',texto:'Gastos'},{valor:'ingreso',texto:'Ingresos'},{valor:'traspaso',texto:'Traspasos'}]}/>
      {desplegado && <div className="more-fields">
        <label>Cuenta<select value={extra.cuenta} onChange={e=>cambiar({...extra,cuenta:e.target.value})}><option value="">Todas</option>{cuentas.map(c=><option key={c} value={c}>{nombrePago(d.cfg,c)}</option>)}</select></label>
        <label>Persona<select value={extra.quien} onChange={e=>cambiar({...extra,quien:e.target.value})}><option value="">Todas</option>{personas.map(p=><option key={p}>{p}</option>)}</select></label>
        <label>Categoría<select value={extra.categoria} onChange={e=>cambiar({...extra,categoria:e.target.value})}><option value="">Todas</option>{categorias.map(p=><option key={p}>{p}</option>)}</select></label>
        <label>Mínimo (€)<input inputMode="decimal" placeholder="0,00" value={extra.desde} onChange={e=>cambiar({...extra,desde:e.target.value})}/></label>
        <label>Máximo (€)<input inputMode="decimal" placeholder="Sin límite" value={extra.hasta} onChange={e=>cambiar({...extra,hasta:e.target.value})}/></label>
      </div>}
      <div className="flex justify-between gap-2 text-sm"><label className="flex items-center gap-2 py-1"><input type="checkbox" checked={todos} onChange={e=>ampliar(e.target.checked)} data-todosmeses/>Todos los meses</label>
        {activo && <button className="enlace flex items-center gap-1" onClick={limpiar}><X size={15}/>Limpiar</button>}
      </div>
      {!desplegado&&filtros>0&&<div className="text-sm text-tinta2">{[extra.cuenta?nombrePago(d.cfg,extra.cuenta):'',extra.quien,extra.categoria,extra.desde?'Desde '+extra.desde+' €':'',extra.hasta?'Hasta '+extra.hasta+' €':''].filter(Boolean).join(' · ')}</div>}
    </div>
    {error?<div className="tarjeta text-baja" role="alert">{error}</div>:<>
      <div className="ledger-summary" aria-live="polite">
        <div><span>Ingresos</span><b className="text-sube">{eurS(entra)}</b></div>
        <div><span>Gastos</span><b className="text-baja">{eurS(sale)}</b></div>
        <div><span>Balance</span><b className={neto>=0?'text-sube':'text-baja'}>{neto>0?'+':''}{eurS(neto)}</b></div>
      </div>
      <div className="flex flex-wrap justify-between px-1 text-sm font-medium text-tinta2" data-filtrado>
        <span>{lista.length===1?'1 movimiento':lista.length+' movimientos'}{hayMas?' · '+n+' visibles':''}</span>
        {movido>0 && <span>Traspasos · {eur(movido)}</span>}
        {tipo!=='traspaso'&&<b className="num">Neto {eur(neto)}</b>}
      </div>
      {!lista.length && <div className="rounded-[22px] bg-white px-4 py-1"><Vacio>{activo?'No hay movimientos con esos filtros.':'Sin movimientos en '+mesLargo(ui.mesVista)+'.'}</Vacio></div>}
      {[...dias.entries()].map(([dia,ms])=>{
        const parcial=hayMas&&lista[n].fecha===dia
        const importe=ms.reduce((a,m)=>a+neto1(m),0)
        return <div key={dia}>
          <div className="flex justify-between px-1 pt-1 text-sm font-semibold text-tinta2"><span>{diaLargo(dia,ui.hoy)}{todos&&dia.slice(0,4)!==ui.hoy.slice(0,4)?' de '+dia.slice(0,4):''}</span><span className="num">{parcial?'Parcial · ':''}{importe>0?'+':''}{eur(importe)}</span></div>
          <div className="mt-1.5 rounded-[20px] bg-white px-4 py-1">{ms.map(m=><FilaMov key={m.id} d={d} ui={ui} m={m}/>)}</div>
        </div>
      })}
      {hayMas && <button className="btn-claro" onClick={()=>ver({clave,n:n+pagina})}>Mostrar {Math.min(pagina,lista.length-n)} más</button>}
    </>}
  </div>
}
