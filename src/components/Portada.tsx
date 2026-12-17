import { useState, type ReactNode } from 'react'
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, CalendarDays, ChevronDown, ChevronRight, CreditCard, Eye, EyeOff, Landmark, PiggyBank, Settings2, Wallet } from 'lucide-react'
import type { Props } from '../ctx'
import type { Cuenta } from '../types'
import { debeCredito, delMes, esConj, haySaldo, saldoCuenta, suma, type gastoDeHoy, type PlanMes } from '../lib/calc'
import { cap, eur, eurR, mesNombre, mesCorto, moverMes, num2 } from '../lib/fmt'
import { Hoja } from './ui'
import HojaTraspaso from './HojaTraspaso'
import { BotonSimular } from './Analisis'

export function Saldo({d,ui,plan,abrir,conjunta}:Props & {plan:PlanMes; abrir:(c:Cuenta)=>void; conjunta:()=>void}) {
  const [visible,mostrar]=useState(true)
  const {cfg,movs}=d
  const mes=plan.mes
  const lista=delMes(movs,mes).filter(m=>esConj(m.pago))
  const partes=num2(plan.saldo).split(',')
  // El importe de una tarjeta es el gasto del mes. No se suma a los saldos.
  const secundarias = cfg.cuentas.map(c => {
    const cred = c.tipo === 'credito'
    const valor = cred ? debeCredito(cfg, movs, c.id, mes) : saldoCuenta(cfg, movs, c.id)
    const Icono = cred ? CreditCard : c.tipo === 'ahorro' ? PiggyBank : Wallet
    const etiqueta = cred ? 'Gastado en ' + mesNombre(mes) : 'Saldo'
    return { c, cred, valor, Icono, etiqueta }
  })
  const cuentas=()=>ui.hoja(<Hoja titulo="Mis cuentas" onCerrar={ui.cerrar}>
    <div className="account-list">
      <button onClick={conjunta}><i><Landmark size={21}/></i><span>Cuenta conjunta<small>{haySaldo(cfg)?'Saldo actual':'Añadir saldo inicial'}</small></span><b>{eur(plan.saldo)}</b><ChevronRight size={17}/></button>
      {secundarias.map(({c,cred,valor,Icono}) => (
        <button key={c.id} data-cuenta onClick={()=>abrir(c)}><i style={{background:c.color+'40'}}><Icono size={21}/></i><span>{c.nombre}<small>{cred?'Cargo en '+mesCorto(moverMes(mes,1)):valor==null?'Añadir saldo':c.tipo==='ahorro'?'Ahorro':'Personal'}</small></span><b>{valor==null?'—':eur(valor)}</b><ChevronRight size={17}/></button>
      ))}
    </div>
    {cfg.cuentas.length>0&&<button className="btn-verde mt-3" onClick={()=>ui.hoja(<HojaTraspaso d={d} ui={ui}/>)}><ArrowLeftRight size={18}/> Traspasar dinero</button>}
    <button className="btn-claro mt-2" onClick={()=>ui.ir('ajustes')}><Settings2 size={18}/> Gestionar cuentas</button>
  </Hoja>)
  return <section className="balance-stack" aria-label="Saldos y tarjetas">
    <div className="balance-art">
      <div className="account-top">
        <button onClick={visible?cuentas:()=>mostrar(true)} aria-label={visible?'Cuenta conjunta, ver todas las cuentas':'Mostrar saldos de las cuentas'}><Wallet size={19}/> Cuenta conjunta <ChevronDown size={16}/></button>
        <button className="hide-amount" onClick={()=>mostrar(!visible)} aria-label={visible?'Ocultar saldo':'Mostrar saldo'}>{visible?<Eye size={19}/>:<EyeOff size={19}/>}</button>
      </div>
      <button className="amount" data-conjunta onClick={visible?conjunta:()=>mostrar(true)} aria-label={visible?'Ver saldo de la conjunta, '+eur(plan.saldo):'Mostrar saldo de la conjunta'}>
        <strong data-saldo className={partes[0].length>7?'long':''}>{visible?<>{partes[0]}<small>,{partes[1]} €</small></>:'••••••'}</strong>
        {!haySaldo(cfg)&&<span>Indicar saldo inicial</span>}
      </button>
      <div className="flows">
        <div><i><ArrowDownLeft size={19} strokeWidth={2.5}/></i><span>Ingresos · {cap(mesCorto(mes))}<b>{visible?eur(suma(lista,'ingreso')):'••••'}</b></span></div>
        <div><i><ArrowUpRight size={19} strokeWidth={2.5}/></i><span>Gastos · {cap(mesCorto(mes))}<b>{visible?eur(suma(lista,'gasto')):'••••'}</b></span></div>
      </div>
    </div>
    {secundarias.length > 0 && (() => {
      // Ahorro siempre arriba y a lo ancho; las demás se reparten sin dejar huecos
      const iGrande = secundarias.findIndex(x => x.c.tipo === 'ahorro')
      const grande = iGrande >= 0 ? secundarias[iGrande] : null
      const resto = secundarias.filter((_, i) => i !== iGrande)
      // Cada persona en su columna (sus cuentas una encima de otra); las que no son de nadie, en otra
      const sinTilde = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      const deQuien = (nombre: string) => cfg.personas.findIndex(p => p.trim() && new RegExp(`\\b${sinTilde(p.trim()).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(sinTilde(nombre)))
      const columnas: (typeof secundarias)[] = []
      cfg.personas.forEach((_, i) => { const suyas = resto.filter(x => deQuien(x.c.nombre) === i); if (suyas.length) columnas.push(suyas) })
      const otras = resto.filter(x => deQuien(x.c.nombre) < 0)
      if (otras.length) columnas.push(otras)
      const ficha = ({c,cred,valor,Icono,etiqueta}: (typeof secundarias)[number], esGrande = false) => {
        const nombre = c.tipo === 'personal' ? c.nombre.replace(/^Cuenta de /i, '') || c.nombre : c.nombre
        const importe = valor == null ? 'Añadir saldo' : eur(valor)
        return <button key={c.id} data-cuenta-inicio={c.tipo} data-grande={esGrande ? '' : undefined}
          style={{ background: `color-mix(in srgb, ${c.color} 16%, white)` }}
          onClick={visible ? () => abrir(c) : () => mostrar(true)}
          aria-label={visible ? `${c.nombre}. ${etiqueta}. ${importe}` : 'Mostrar saldo de ' + c.nombre}>
          <span><Icono size={esGrande ? 18 : 16} aria-hidden="true" style={{ color: c.color }}/>{nombre}{cred && ' · ' + mesCorto(mes)}</span>
          <b className={visible && importe.length > 11 && !esGrande ? 'largo' : ''}>{visible ? importe : '••••'}</b>
        </button>
      }
      return (
        <div className="cuentas-vista">
          {grande && ficha(grande, true)}
          {columnas.length > 0 && <div className="cuentas-columnas">
            {columnas.map((col, i) => <div key={i} className="cuentas-columna">{col.map(x => ficha(x))}</div>)}
          </div>}
        </div>
      )
    })()}
  </section>
}

export function Hoy({d,ui,plan,g,detalle}: Props & {plan:PlanMes;g:ReturnType<typeof gastoDeHoy>;detalle:ReactNode}) {
  const negativo=plan.libre<0 || (g!=null&&g.queda<0)
  const estado=negativo?'red':!g || g.p>=.6?'amber':'green'
  const p=g ? Math.min(1,g.p) : 0
  const ver=()=>ui.hoja(<Hoja titulo="Disponible hasta fin de mes" onCerrar={ui.cerrar}>{detalle}
    <div className="mt-3"><BotonSimular d={d} ui={ui}/></div></Hoja>)
  return <section className={'panel today-card '+estado} data-hoy>
    <div className="panel-head"><h2>{!g?'Margen del mes':negativo?'Exceso de hoy':'Disponible hoy'}</h2><span className="status">{g?.aviso??(negativo?'Falta saldo':'Sin margen')}</span></div>
    <button className="daily-body" onClick={ver}>
      <div className="gauge">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" stroke="var(--track)" />
          {p>0&&<circle cx="60" cy="60" r="52" pathLength="100" stroke="var(--accent)" strokeDasharray={p*100+' 100'} strokeLinecap="round" transform="rotate(-90 60 60)"/>}
        </svg>
        {g ? <span><b>{Math.round(g.p*100)}%</b>gastado</span>:<Wallet size={32}/>}
      </div>
      <div className="daily-data"><strong>{eur(Math.abs(g?g.queda:plan.libre))}</strong>
        <span>{g?<>{eur(g.g)} de {eurR(g.limite)} gastados</>:negativo?'Faltan para cubrir el mes':'Sin saldo disponible'}</span>
      </div>
    </button>
    <button className="daily-footer" onClick={ver}><CalendarDays size={17}/><span>{plan.diasQuedan===1?'Último día de '+mesNombre(plan.mes):plan.diasQuedan+' días para fin de mes'}</span><b>Ver cálculo</b><ChevronRight size={16}/></button>
  </section>
}
