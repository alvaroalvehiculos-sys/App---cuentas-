import { useId, useState } from 'react'
import { Calculator, ChartNoAxesCombined, CircleHelp } from 'lucide-react'
import type { Props } from '../ctx'
import { planMes } from '../lib/calc'
import { cap, eur, eurR, mesNombre, parseImporte } from '../lib/fmt'
import { seriesGasto, simular } from '../lib/panel'
import { loQueViene } from '../lib/vista'
import { Hoja, Segmentos } from './ui'

export function Simulador({ d, ui }: Props) {
  const [texto, cambiar] = useState('100')
  const [modo, elegir] = useState<'una' | 'diario'>('una')
  const [cobros, contar] = useState(true)
  const p = planMes(d.cfg, d.movs, ui.hoy)
  const v = loQueViene(d.cfg, d.deudas, d.movs, ui.hoy)
  const importe = parseImporte(texto)
  const valido = importe > 0 && importe < 1000000
  const diario = modo === 'diario'
  const x = simular(p, v, valido ? importe : 0, diario, cobros)
  return <Hoja titulo="Simular un gasto" onCerrar={ui.cerrar}>
    <div className="simulator">
      <p>Prueba un gasto extra en la cuenta conjunta, aparte del presupuesto que queda. Nada se guarda al simular.</p>
      <Segmentos etiqueta="Frecuencia" opciones={[{valor:'una',texto:'Una vez'},{valor:'diario',texto:'Cada día'}]} valor={modo} onCambio={elegir}/>
      <div className="tarjeta">
        <label htmlFor="sim-cantidad">{diario ? 'Importe al día, desde hoy incluido' : 'Importe de la compra'}</label>
        <div className="cash-input"><input inputMode="decimal" id="sim-cantidad" value={texto} onFocus={e=>e.target.select()} onChange={e=>cambiar(e.target.value)}/> €</div>
        <div className="suggestions">{(diario ? [3,5,10,20] : [50,100,250,500]).map(i=><button key={i} aria-pressed={i===importe} onClick={()=>cambiar(String(i))}>{i} €</button>)}</div>
        {v.entra>0 && <label className="sim-check"><input type="checkbox" checked={cobros} onChange={e=>contar(e.target.checked)}/>Contar los {eur(v.entra)} pendientes de cobro al estimar el cierre</label>}
      </div>
      {!valido ? <div role="alert">Escribe una cantidad entre 0,01 € y 999.999,99 €.</div> :
        <section className="tarjeta simulation-result" aria-live="polite">
          <div><span>Coste extra {diario && 'en '+p.diasQuedan+' días'}</span><b>{eur(x.coste)}</b></div>
          <div><span>Margen tras recibos{p.conPlan ? ' y reservas' : ''}</span><b className={x.libre<0?'text-baja':''}>{eur(x.libre)}</b></div>
          <div><span>Disponible por día</span><b>{eur(x.alDia)}</b></div>
          <div><span>Cierre sin el extra</span><b>{eur(x.cierreBase)}</b></div>
          <div><span>Cierre estimado con el extra</span><strong className={x.cierre<0?'text-baja':'text-sube'}>{eur(x.cierre)}</strong></div>
          <p>{x.libre<0 ? 'Faltarían '+eur(-x.libre)+' con el saldo actual, antes de nuevos cobros. ' : ''}{p.meta!=null ? (x.diferencia>=0?'Superarías la meta en ':'Te quedarías por debajo de la meta en ')+eur(Math.abs(x.diferencia))+'. ' : ''}El cierre descuenta recibos, pagos del plan y presupuesto pendiente. El margen diario solo usa lo que ya hay en la cuenta.</p>
        </section>}
      {!diario && <button className="btn-verde" disabled={!valido} onClick={()=>ui.mov(null,{tipo:'gasto',importe,pago:'conjunta'})}>Preparar gasto de {valido?eur(importe):'…'}</button>}
      <button className="btn-claro" onClick={ui.cerrar}>Cerrar sin guardar</button>
    </div>
  </Hoja>
}

export function BotonSimular({d,ui}:Props) {
  return <button className="action-secondary" onClick={()=>ui.hoja(<Simulador d={d} ui={ui}/>)}><Calculator size={18}/><span>Simular gasto</span></button>
}

// Curva monótona entre acumulados. Los controles no sobrepasan los extremos reales.
function linea(serie: number[], x: (n:number)=>number, y:(v:number)=>number) {
  return serie.map((v,i)=> {
    if (!i) return 'M0 '+y(v)
    const paso = (x(i)-x(i-1))*.42
    return 'C'+(x(i-1)+paso)+' '+y(serie[i-1])+' '+(x(i)-paso)+' '+y(v)+' '+x(i)+' '+y(v)
  }).join(' ')
}

export function Evolucion({d,ui}:Props) {
  const [modo,cambiar] = useState<'variable'|'todo'>('variable')
  const [foco,poner] = useState<number|null>(null)
  const id = useId()
  const s = seriesGasto(d,ui.hoy,modo==='todo')
  const actual = s.actual.at(-1)!
  const comparar = s.anterior.at(-1)!>0
  const n = Math.max(s.dia-1,1)
  const maximo = Math.max(1,actual,s.anterior.at(-1)!)
  const escala = 10 ** (Math.floor(Math.log10(maximo))-1)
  const paso = Math.ceil(maximo/(4*escala))*escala
  const x = (i:number)=>600*i/n
  const y = (v:number)=>160-40*v/paso
  const path = linea(s.actual,x,y)
  const pos = foco==null ? s.dia-1 : Math.min(s.dia-1, Math.max(0,foco))
  const marcas = Array.from(new Set(Array.from({length:6},(_,i)=>Math.round(i*(s.dia-1)/5))))
  const nombre = cap(mesNombre(s.mes)), otro = cap(mesNombre(s.ant))
  const ayuda = () => ui.hoja(<Hoja titulo="Evolución del gasto" onCerrar={ui.cerrar}>
    <div className="tarjeta text-sm space-y-3">
      <p>Las líneas comparan el gasto acumulado desde el día 1 hasta hoy con los mismos días del mes pasado. Si ese mes fue más corto, su línea termina el último día real.</p>
      <p><b>Día a día</b> incluye los gastos variables de todas las cuentas y tarjetas. Excluye gastos fijos, deudas y ahorro.</p>
      <p><b>Total</b> incluye todas las salidas registradas como gasto. Los traspasos se excluyen en ambos casos.</p>
      <p>Pulsa sobre un día de la gráfica para ver las cantidades exactas.</p>
      <button className="btn-verde" onClick={()=>{ui.setMesVista(s.mes);ui.ir('resumen')}}>Ver resumen mensual</button>
    </div></Hoja>)
  return <section className="panel trend">
    <div className="panel-head"><h2>Evolución del gasto <button className="help-dot" onClick={ayuda} aria-label="Cómo se calcula el gasto"><CircleHelp size={16}/></button></h2>
      <div className="mode-tabs" role="group" aria-label="Gastos incluidos">
        {(['variable','todo'] as const).map(m=><button key={m} aria-pressed={m===modo} onClick={()=>{cambiar(m);poner(null)}}>{m==='variable'?'Día a día':'Total'}</button>)}
      </div>
    </div>
    <div className="trend-total"><strong>{eur(actual)}</strong>{s.cambio!=null && <span className={s.cambio>0?'more':'less'}>{s.cambio>0?'+':''}{Number(s.cambio.toFixed(1)).toLocaleString('es-ES')} %</span>}</div>
    {!actual && !comparar ? <div className="panel-empty"><ChartNoAxesCombined size={33}/><p>Aquí verás cómo evoluciona el gasto cada día.</p><button className="enlace" onClick={()=>ui.mov()}>Añadir gasto</button></div> :
    <>
      <div className="chart-key"><span>{nombre}</span>{comparar && <span>{otro}</span>}</div>
      <div className="chart-box" style={{marginLeft: paso*4>=1000?60:43}}>
        {[4,3,2,1,0].map(v=><div key={v} className="grid-line" style={{top:(4-v)*25+'%'}}><span>{!Number.isInteger(paso) && v ? (paso*v).toLocaleString('es-ES')+' €' : eurR(paso*v)}</span></div>)}
        {marcas.map(i=><span className="tick" key={i} style={{left:x(i)/6+'%'}}>{i+1}</span>)}
        <svg aria-hidden="true" viewBox="0 0 600 160" preserveAspectRatio="none">
          <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#10b887" stopOpacity=".29"/><stop offset="100%" stopColor="#10b887" stopOpacity=".015"/></linearGradient></defs>
          <path d={path+'L'+x(s.dia-1)+' 160 L0 160Z'} fill={'url(#'+id+')'} />
          {comparar && <path d={linea(s.anterior,x,y)} className="previous"/>}
          <path d={path} className="now"/>
        </svg>
        <div className="chart-hit" role="slider" tabIndex={0} aria-label="Gasto acumulado por día" aria-valuemin={1} aria-valuemax={s.dia} aria-valuenow={pos+1} aria-valuetext={'Día '+(pos+1)+', '+eur(s.actual[pos])} data-mantener
          onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();poner(Math.max(0,Math.min(s.dia-1,pos+(e.key==='ArrowLeft'?-1:1))))}else if(e.key==='Escape')poner(null)}}
          onBlur={()=>poner(null)} onPointerLeave={e=>{if(e.pointerType==='mouse')poner(null)}}
          onPointerDown={e=>{const b=e.currentTarget.getBoundingClientRect();poner(Math.round((e.clientX-b.left)/b.width*n))}}
          onPointerMove={e=>{const b=e.currentTarget.getBoundingClientRect();poner(Math.round((e.clientX-b.left)/b.width*n))}}>
          {foco!=null && <div className="guide" style={{left:x(pos)/6+'%'}}/>}
          <i className="marker" style={{left:x(pos)/6+'%',top:y(s.actual[pos])/1.6+'%'}}/>
          {foco!=null && <div className="tip" style={{left:'clamp(74px,'+x(pos)/6+'%, 100% - 74px)'}}>
            <b>Día {pos+1}</b><span>{nombre} · {eur(s.actual[pos])}</span>{comparar && s.anterior[pos]!=null && <span>{otro} · {eur(s.anterior[pos])}</span>}
          </div>}
        </div>
      </div>
    </>}
  </section>
}
