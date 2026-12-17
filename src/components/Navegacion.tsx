import { CalendarDays, ChartNoAxesCombined, ChartPie, CreditCard, Flag, FlaskConical, House, List, PiggyBank, Plus, Settings, TrendingDown } from 'lucide-react'
import type { Props, Vista } from '../ctx'
import { ES_DEMO } from '../lib/demo'
import { fechaLarga, mesDe } from '../lib/fmt'
import { BotonSimular } from './Analisis'
import { Hoja } from './ui'

const grupos: {titulo:string; items:[Vista,string,typeof House][]}[] = [
  {titulo:'General',items:[['inicio','Inicio',House],['movimientos','Movimientos',List],['presupuesto','Presupuesto',CreditCard],['resumen','Resumen',ChartPie],['info','Info',ChartNoAxesCombined]]},
  {titulo:'Planificación',items:[['ahorro','Ahorro',PiggyBank],['deudas','Deudas',TrendingDown],['plan','Mi plan',Flag]]},
]
export function Marca() {
  return <div className="brand"><svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
    <rect width="40" height="40" rx="12" fill="#007c60"/>
    {[0,1,2].map(n=><rect key={n} x={8.5+8*n} y={20.5-6*n} width="6.1" height={10+6*n} rx="2.7" fill={['#9be9bd','#d3ffda','white'][n]}/>)}
  </svg>Cuentas</div>
}
function ExplicarDemo({ui}:Pick<Props,'ui'>) {
  return <Hoja titulo="Modo demo" onCerrar={ui.cerrar}>
    <div className="tarjeta text-[15px]">Las cuentas de Marta y Luis son ficticias. Los cambios de la demo se reinician al recargar la página. Para guardar tus movimientos o recuperar una copia, entra en «Usar mis datos».</div>
    <a className="btn-verde mt-3" href="?cuentas">Usar mis datos</a>
    <button className="btn-claro mt-2" onClick={ui.cerrar}>Seguir probando</button>
  </Hoja>
}
export function Lateral({d,ui,vista}: Props & {vista:Vista}){
  const ir=(v:Vista)=>{
    if (v!==vista) {ui.setMesVista(mesDe(ui.hoy));ui.buscar('')}
    ui.ir(v)
  }
  return <aside className="sidebar">
    <Marca/>
    <nav aria-label="Menú principal">
      {grupos.map(g=><div key={g.titulo}><h2>{g.titulo}</h2>
        {g.items.map(([id,nombre,Icono])=><button key={id} onClick={()=>ir(id)} aria-current={id===vista?'page':undefined}><Icono size={20}/>{nombre}</button>)}
      </div>)}
      <div><button onClick={()=>ir('ajustes')} aria-current={vista==='ajustes'?'page':undefined}><Settings size={20}/>Ajustes</button></div>
    </nav>
    <div className="side-bottom">
      {ES_DEMO&&<div className="demo-box" data-demo><b><FlaskConical size={17}/> Modo demo</b><p>Datos de ejemplo. Se reinician al recargar.</p><a href="?cuentas">Usar mis datos</a></div>}
      <button className="family" onClick={()=>ui.ir('ajustes')}><span>{d.cfg.personas.slice(0,2).map((p,i)=><i key={i}>{p[0]?.toUpperCase()}</i>)}</span><b>{d.cfg.personas.join(' y ')||'Mi cuenta'}</b></button>
    </div>
  </aside>
}
export function CabeceraInicio({d,ui}:Props){
  const hora=new Date().getHours()
  const quienes=d.cfg.personas.join(' y ')
  return <header className="home-head">
    <div className="headline">
      <h1>{quienes && quienes.length<=30?<><span className="greeting-long">{hora<14?'Buenos días':hora<21?'Buenas tardes':'Buenas noches'}</span><span className="greeting-short">Hola</span>, {quienes}</>:'Nuestras cuentas'}</h1>
      <span><CalendarDays size={16}/>{fechaLarga(ui.hoy)} de {ui.hoy.slice(0,4)}</span>
    </div>
    <div className="head-actions"><BotonSimular d={d} ui={ui}/><button className="primary-add" onClick={()=>ui.mov()}><Plus size={19} strokeWidth={2.5}/>Añadir movimiento</button>
      <button className="mobile-settings" aria-label="Ajustes" onClick={()=>ui.ir('ajustes')}><Settings size={20}/></button>
    </div>
  </header>
}
export function FranjaDemo({ui}:Pick<Props,'ui'>){
  return <button className="mobile-demo" data-demo onClick={()=>ui.hoja(<ExplicarDemo ui={ui}/>)}><FlaskConical size={15}/>Demo · Datos ficticios<b>Usar mis datos</b></button>
}
