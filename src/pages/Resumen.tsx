import { useState } from 'react'
import { Download, PiggyBank } from 'lucide-react'
import { BarraMes, Cabecera, HojaLista, Plegable, TituloTarjeta } from '../components/filas'
import { Tablero, type Pieza } from '../components/Tablero'
import { widgetsResumen } from '../components/Widgets'
import type { Mov } from '../types'
import { avisar, Barra, IconoCat, Segmentos, Vacio } from '../components/ui'
import type { Props } from '../ctx'
import { ahorro, delMes, pasoBonito, suma } from '../lib/calc'
import { catDe, nombrePago } from '../lib/config'
import { eur, eurR, fechaCorta, mesCorto, mesLargo, mesNombre, moverMes } from '../lib/fmt'
import { aExcel } from '../lib/excel'
import { cierreMes, comparaCategorias, medias, desdeElPrincipio, resumenAnual, saldoDiario } from '../lib/vista'

export function descargar(nombre: string, texto: string | Uint8Array, tipo: string) {
  const url = URL.createObjectURL(new Blob([texto as BlobPart], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

let modoGuardado: 'mes' | 'medias' = 'mes'
let mesesGuardados = '6'

export default function Resumen(p: Props) {
  const [modo, setModo] = useState(modoGuardado)
  const selector = <div className="flex" data-modo-resumen><Segmentos etiqueta="Qué ver" valor={modo} onCambio={(v) => { modoGuardado = v; setModo(v) }} opciones={[{ valor: 'mes', texto: 'Mes a mes' }, { valor: 'medias', texto: 'Medias' }]} /></div>
  return modo === 'mes' ? <Mes {...p} selector={selector} /> : <Medias {...p} selector={selector} verMes={(k) => { p.ui.setMesVista(k); modoGuardado = 'mes'; setModo('mes'); window.scrollTo(0, 0) }} />
}

function Medias({ d, ui, selector, verMes }: Props & { selector: React.ReactNode; verMes: (k: string) => void }) {
  const { cfg, movs } = d
  const [n, setN] = useState(mesesGuardados)
  const [todas, setTodas] = useState(false)
  const [abierto, setAbierto] = useState('')
  const m = medias(movs, ui.hoy, Number(n))
  const verCat = (c: string) => ui.hoja(<HojaLista d={d} ui={ui} titulo={c} mes={m.hasta} filtro={(x) => x.tipo === 'gasto' && x.categoria === c} />)
  const cats = todas ? m.cats : m.cats.slice(0, 6)
  const orden = [...m.meses].sort((a, b) => b.g - a.g)
  const maxMes = orden[0]?.g ?? 0
  const caja = 'rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5'
  return (
    <div className="flex flex-col gap-3.5">
      <Cabecera sobre="Lo normal en vuestra casa" titulo="Resumen" />
      {selector}
      <div className="flex" data-meses-media><Segmentos etiqueta="Cuántos meses" valor={n} onCambio={(v) => { mesesGuardados = v; setN(v) }} opciones={['3', '6', '9', '12'].map((x) => ({ valor: x, texto: `${x} meses` }))} /></div>
      {!m.totalGasto && !m.ingreso ? <div className="tarjeta"><Vacio>Aún no hay movimientos para sacar medias.</Vacio></div> : (
        <>
          <div className="tarjeta" data-media>
            <TituloTarjeta>Un mes normal</TituloTarjeta>
            <div className="text-center"><b className="num block text-[38px] font-extrabold leading-none tracking-tight text-baja" data-media-gasto>{eurR(m.gasto)}</b><span className="mt-1 block text-[13px] font-semibold text-apagado">gastáis de media al mes</span></div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className={caja}><div className="text-[11.5px] font-semibold text-apagado">Entra de media</div><b className="num block text-[15px] text-sube">{eurR(m.ingreso)}</b></div>
              <div className={caja}><div className="text-[11.5px] font-semibold text-apagado">{m.balance >= 0 ? 'Sobra al mes' : 'Falta al mes'}</div><b className={`num block text-[15px] ${m.balance >= 0 ? '' : 'text-baja'}`}>{eurR(Math.abs(m.balance))}</b></div>
            </div>
            <p className="nota mt-2.5" data-media-nota>{m.enCurso ? 'Solo hay datos del mes en curso; aún no hay un mes entero.' : m.n === 1 ? `Solo cuenta ${mesLargo(m.desde)}.` : `Cuenta ${m.n} meses enteros: de ${mesNombre(m.desde)} a ${mesNombre(m.hasta)} de ${m.hasta.slice(0, 4)}.`}{!m.enCurso && m.n < m.pedidos ? ` No hay más meses apuntados.` : ''}{!m.enCurso ? ' El mes en curso no entra porque no ha acabado.' : ''}</p>
          </div>
          <div className="tarjeta" data-media-cats>
            <TituloTarjeta>En qué se va, de media al mes</TituloTarjeta>
            <div className="flex flex-col">
              {cats.map((x) => (
                <button key={x.cat} className="flex w-full items-center gap-2.5 border-linea py-2.5 text-left [&+&]:border-t" onClick={() => verCat(x.cat)} data-media-cat>
                  <IconoCat cfg={cfg} cat={x.cat} t={34} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2"><span className="truncate text-[14.5px] font-semibold">{x.cat}</span><b className="num whitespace-nowrap text-[14.5px]">{eurR(x.media)}<span className="font-medium text-apagado"> · {Math.round(x.p * 100)}%</span></b></span>
                    <span className="mt-1 block"><Barra p={m.cats[0].total ? x.total / m.cats[0].total : 0} color={catDe(cfg, x.cat).c} alto={7} /></span>
                    {m.n > 1 && <span className="num mt-1 block text-xs text-apagado">El mes más alto: {mesNombre(x.peor.k)}, {eurR(x.peor.v)}</span>}
                  </span>
                </button>
              ))}
            </div>
            {m.cats.length > 6 && <button className="mt-2 w-full rounded-[12px] bg-[#f2f5f6] py-2.5 text-[13.5px] font-semibold text-tinta2" onClick={() => setTodas(!todas)} data-media-todas>{todas ? 'Ver menos' : `Ver las ${m.cats.length} categorías`}</button>}
          </div>
          {m.n > 1 && (
            <div className="tarjeta" data-media-meses>
              <TituloTarjeta>Los meses, del más caro al más barato</TituloTarjeta>
              <div className="flex flex-col">
                {orden.map((x, ix) => {
                  const dif = x.g - m.gasto
                  return (
                    <div key={x.k} className="border-linea py-2.5 [&+&]:border-t" data-media-mes>
                      <button className="block w-full text-left" onClick={() => setAbierto(abierto === x.k ? '' : x.k)}>
                        <span className="flex items-baseline justify-between gap-2"><span className="text-[14.5px] font-semibold">{ix + 1}. {mesLargo(x.k)}</span><b className="num whitespace-nowrap text-[14.5px]">{eurR(x.g)}</b></span>
                        <span className="mt-1 block"><Barra p={maxMes ? x.g / maxMes : 0} color={dif > 0 ? '#e0533d' : '#0f9f77'} alto={7} /></span>
                        <span className="mt-1 flex justify-between gap-2 text-xs text-apagado"><span className="min-w-0 truncate">{x.top.length ? 'Sobre todo ' + x.top.map((t) => t.cat.toLowerCase()).slice(0, 2).join(' y ') : 'Sin gastos'}</span><span className={`num whitespace-nowrap font-semibold ${Math.abs(dif) < 1 ? '' : dif > 0 ? 'text-baja' : 'text-sube'}`}>{Math.abs(dif) < 1 ? 'en la media' : `${dif > 0 ? '▲' : '▼'} ${eurR(Math.abs(dif))}`}</span></span>
                      </button>
                      {abierto === x.k && (
                        <div className="mt-2 rounded-[12px] bg-[#f2f5f6] px-3 py-2 text-[13px]" data-media-mes-abierto>
                          {x.top.map((t) => <div key={t.cat} className="flex justify-between gap-2 py-0.5"><span className="truncate text-tinta2">{t.cat}</span><b className="num">{eurR(t.v)}</b></div>)}
                          <div className="flex justify-between gap-2 border-t border-linea py-0.5 pt-1.5 mt-1"><span className="text-tinta2">Entró ese mes</span><b className="num text-sube">{eurR(x.i)}</b></div>
                          <button className="mt-1.5 w-full rounded-[10px] bg-white py-2 font-semibold text-tinta" onClick={() => verMes(x.k)}>Ver {mesNombre(x.k)} entero</button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              <p className="nota mt-2">La flecha dice cuánto por encima (▲) o por debajo (▼) de la media. Toca un mes para ver en qué se fue.</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Mes({ d, ui, selector }: Props & { selector: React.ReactNode }) {
  const { cfg, movs } = d
  const k = ui.mesVista
  const por = new Map<string, number>()
  for (const m of delMes(movs, k)) if (m.tipo === 'gasto') por.set(m.categoria, (por.get(m.categoria) ?? 0) + m.importe)
  let items = [...por.entries()].sort((a, b) => b[1] - a[1])
  const total = items.reduce((a, x) => a + x[1], 0)
  if (items.length > 6) items = [...items.slice(0, 5), ['Resto', items.slice(5).reduce((a, x) => a + x[1], 0)]]
  const color = (n: string) => (n === 'Resto' ? '#c4d0d4' : catDe(cfg, n).c)
  const R = 54, C = 2 * Math.PI * R
  const info = (titulo: string, filtro: (m: Mov) => boolean, porCategoria = false) => ui.hoja(<HojaLista d={d} ui={ui} titulo={titulo} mes={k} filtro={filtro} porCategoria={porCategoria} />)
  const grandes = new Set(items.slice(0, 5).map((x) => x[0]))
  const verCat = (n: string) => (n === 'Resto' ? info('El resto de gastos', (m) => m.tipo === 'gasto' && !grandes.has(m.categoria), true) : info(n, (m) => m.tipo === 'gasto' && m.categoria === n))
  let off = 0

  // Gastos de cada uno, y cómo va el mes frente al anterior a estas mismas alturas
  const porQuien = cfg.personas.map((p) => ({ p, v: delMes(movs, k).reduce((a, m) => a + (m.tipo === 'gasto' && !m.fijo && m.quien === p ? m.importe : 0), 0) }))
  const totalQuien = porQuien.reduce((a, x) => a + x.v, 0)
  const esEsteMes = k === ui.hoy.slice(0, 7)
  const dia = esEsteMes ? ui.hoy.slice(8) : '31'
  const variable = (mes: string, hasta: string) => delMes(movs, mes).reduce((a, m) => a + (m.tipo === 'gasto' && !m.fijo && !catDe(cfg, m.categoria).fx && !catDe(cfg, m.categoria).rol && m.fecha.slice(8) <= hasta ? m.importe : 0), 0)
  const ahora = variable(k, dia), antes = variable(moverMes(k, -1), dia)
  const cierre = !esEsteMes && k < ui.hoy.slice(0, 7) ? cierreMes(cfg, d.deudas, movs, k) : null
  const sd = saldoDiario(cfg, movs, k, ui.hoy)
  const cats = comparaCategorias(cfg, movs, k, dia).slice(0, 6)
  const anio = k.slice(0, 4)
  const anual = resumenAnual(movs, anio)
  const desde = desdeElPrincipio(cfg, d.deudas, movs, ui.hoy)

  const ah = ahorro(cfg, movs)
  const siguiente = ah.objetivos.find((x) => x.p < 1)
  const meses = [5, 4, 3, 2, 1, 0].map((i) => moverMes(k, -i))
  const datos = meses.map((m) => ({ m, i: suma(delMes(movs, m), 'ingreso'), g: suma(delMes(movs, m), 'gasto') }))
  const max = Math.max(...datos.map((x) => Math.max(x.i, x.g)), 0)
  const paso = pasoBonito(max / 3), tope = paso * 3
  const W = 320, H = 170, L = 38, B = 24, T = 8, cw = (W - L) / 6, bw = Math.min(14, cw / 3.2)
  const y = (v: number) => T + (H - T - B) * (1 - v / tope)

  const piezas: Pieza[] = [
    { id: 'r-cierre', titulo: 'Así fue el mes', desc: 'Lo que entró, lo que salió y si se cumplió el plan. Sale en los meses ya acabados.', el: cierre ? (
        <div className="tarjeta" data-cierre>
          <TituloTarjeta derecha={<span className={`pildora ${cierre.balance >= 0 ? 'bg-sube/10 text-sube' : 'bg-baja/10 text-baja'}`}>{cierre.balance >= 0 ? 'Mes en positivo' : 'Mes en negativo'}</span>}>Así fue {mesNombre(k)}</TituloTarjeta>
          <div className="grid grid-cols-3 gap-2 text-center">
            <button className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5" onClick={() => info('Lo que entró', (m) => m.tipo === 'ingreso', true)} data-entro><div className="text-[11.5px] font-semibold text-apagado">Entró</div><b className="num block text-[15px] text-sube">{eurR(cierre.ingresos)}</b></button>
            <button className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5" onClick={() => info('Lo que salió', (m) => m.tipo === 'gasto', true)} data-salio><div className="text-[11.5px] font-semibold text-apagado">Salió</div><b className="num block text-[15px] text-baja">{eurR(cierre.gastos)}</b></button>
            <button className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5" onClick={() => info('Balance del mes', () => true, true)} data-balance><div className="text-[11.5px] font-semibold text-apagado">Balance</div><b className="num block text-[15px]">{eurR(cierre.balance).replace('-', '−')}</b></button>
          </div>
          <ul className="mt-3 flex flex-col gap-2 text-[14px] leading-snug text-tinta2">
            {cierre.aDeudas > 0 && <Punto ok>Quitasteis <b className="text-tinta">{eurR(cierre.aDeudas)}</b> de deuda.</Punto>}
            {cierre.apartado > 0 && <Punto ok>Apartasteis <b className="text-tinta">{eurR(cierre.apartado)}</b> para ahorro.</Punto>}
            {cierre.plan && <Punto ok={cierre.plan.cumplido}>{cierre.plan.cumplido ? <>Plan cumplido: tocaban {eurR(cierre.plan.previsto)} a deudas y se pagaron.</> : <>El plan pedía {eurR(cierre.plan.previsto)} a deudas y se pagaron <b className="text-tinta">{eurR(cierre.plan.pagado)}</b>.</>}</Punto>}
            {cierre.conPresu > 0 && <Punto ok={!cierre.pasadas.length}>{cierre.pasadas.length ? <>Os pasasteis en {cierre.pasadas.slice(0, 3).map((x) => `${x.cat.toLowerCase()} (${eurR(x.por)})`).join(', ')}{cierre.pasadas.length > 3 ? '…' : ''}.</> : <>Ninguna categoría se pasó del presupuesto.</>}</Punto>}
            {cierre.fijos.n > 0 && <Punto ok={cierre.fijos.pagados === cierre.fijos.n}>{cierre.fijos.pagados === cierre.fijos.n ? 'Todos los gastos fijos pagados.' : `Gastos fijos: ${cierre.fijos.pagados} de ${cierre.fijos.n} marcados como pagados.`}</Punto>}
          </ul>
        </div>
      ) : null },
    { id: 'r-saldo', titulo: 'La conjunta, día a día', desc: 'Gráfica de lo que había en la cuenta conjunta cada día del mes.', el: sd ? (() => {
        const W2 = 320, H2 = 120, P = 6
        const lo = Math.min(sd.min.saldo, 0), hi = Math.max(sd.max.saldo, lo + 1)
        const n = sd.puntos.length
        const px = (i: number) => P + ((W2 - 2 * P) * i) / (n - 1)
        const py = (v: number) => P + (H2 - 2 * P) * (1 - (v - lo) / (hi - lo))
        const linea = sd.puntos.map((x, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(x.saldo).toFixed(1)}`).join(' ')
        const dif = sd.ultimo.saldo - sd.primero.saldo
        return (
          <Plegable id="r-saldo" titulo="La conjunta, día a día" resumen={<>{esEsteMes ? 'Ahora' : 'Acabó en'} {eurR(sd.ultimo.saldo)} · {dif >= 0 ? '+' : '−'}{eurR(Math.abs(dif))} en el mes</>}>
            <svg viewBox={`0 0 ${W2} ${H2}`} className="block h-auto w-full" role="img" aria-label="Saldo de la cuenta conjunta cada día del mes">
              {lo < 0 && <line x1={P} x2={W2 - P} y1={py(0)} y2={py(0)} stroke="#e0533d" strokeDasharray="3 3" strokeOpacity="0.6" />}
              <path d={`${linea} L${px(n - 1).toFixed(1)} ${H2 - P} L${px(0).toFixed(1)} ${H2 - P} Z`} fill="#0d5c73" fillOpacity="0.09" />
              <path d={linea} fill="none" stroke="#0d5c73" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              <circle cx={px(n - 1)} cy={py(sd.ultimo.saldo)} r="4.5" fill="#0d5c73" stroke="#fff" strokeWidth="2" />
            </svg>
            <div className="mt-1 flex justify-between text-[11.5px] font-semibold text-apagado"><span>día {sd.primero.dia}</span><span>día {sd.ultimo.dia}</span></div>
            <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
              <div><div className="text-[11.5px] font-semibold text-apagado">{esEsteMes ? 'Ahora' : 'Acabó en'}</div><b className="num block text-[15px]">{eurR(sd.ultimo.saldo)}</b></div>
              <div><div className="text-[11.5px] font-semibold text-apagado">Lo más alto</div><b className="num block text-[15px]">{eurR(sd.max.saldo)}</b><div className="text-[11px] text-apagado">día {sd.max.dia}</div></div>
              <div><div className="text-[11.5px] font-semibold text-apagado">Lo más bajo</div><b className={`num block text-[15px] ${sd.min.saldo < 0 ? 'text-baja' : ''}`}>{eurR(sd.min.saldo).replace('-', '−')}</b><div className="text-[11px] text-apagado">día {sd.min.dia}</div></div>
            </div>
          </Plegable>
        )
      })() : null },
    { id: 'r-dinero', titulo: 'En qué se va el dinero', desc: 'El círculo de colores con lo que más se lleva el mes.', el: <div className="tarjeta">
        <TituloTarjeta>En qué se va el dinero</TituloTarjeta>
        {!total ? <Vacio>Sin gastos en {mesLargo(k)}.</Vacio> : (
          <div className="flex items-center gap-4">
            <div className="relative h-[150px] w-[150px] flex-none">
              <svg viewBox="0 0 140 140" className="h-[150px] w-[150px] -rotate-90">
                <circle cx="70" cy="70" r={R} fill="none" stroke="#eef3f4" strokeWidth="18" />
                {items.map(([n, v]) => {
                  const len = (v / total) * C
                  const el = <circle key={n} cx="70" cy="70" r={R} fill="none" stroke={color(n)} strokeWidth="18" strokeDasharray={`${Math.max(0, len - 2).toFixed(2)} ${C.toFixed(2)}`} strokeDashoffset={(-off).toFixed(2)} />
                  off += len
                  return el
                })}
              </svg>
              <button className="absolute inset-0 grid place-items-center text-center" onClick={() => info('Lo que salió', (m) => m.tipo === 'gasto', true)} data-gastado><span><b className="num block text-[19px] font-extrabold tracking-tight">{eurR(total)}</b><span className="text-[11px] font-semibold text-apagado">gastado</span></span></button>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              {items.map(([n, v]) => (
                <button key={n} className="flex items-center gap-2 py-0.5 text-left text-[13px]" onClick={() => verCat(n)} data-leyenda><i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: color(n) }} /><span className="min-w-0 flex-1 truncate text-tinta2">{n}</span><b className="num">{Math.round((v / total) * 100)}%</b></button>
              ))}
            </div>
          </div>
        )}
      </div> },
    { id: 'r-compara', titulo: 'Frente al mes anterior', desc: 'El día a día de este mes comparado con el anterior a estas alturas.', el: antes > 0 ? ahora > 0 && (
        <Plegable id="r-compara" titulo={`Frente a ${mesNombre(moverMes(k, -1))}`} resumen={<>En el día a día, <b className={ahora <= antes ? 'text-sube' : 'text-baja'}>{ahora <= antes ? eurR(antes - ahora) + ' menos' : eurR(ahora - antes) + ' más'}</b>{esEsteMes ? ' a estas alturas' : ''}.</>}>
          <p className="text-[15px] leading-snug text-tinta2">
            En el día a día lleváis <b className="num text-tinta">{eurR(ahora)}</b>{esEsteMes ? ' a día ' + Number(dia) : ''}. {mesLargo(moverMes(k, -1)).split(' ')[0].replace(/^./, (c) => c.toUpperCase())} {esEsteMes ? 'a estas alturas iba' : 'fueron'} <b className="num text-tinta">{eurR(antes)}</b>:{' '}
            <b className={ahora <= antes ? 'text-sube' : 'text-baja'}>{ahora <= antes ? eurR(antes - ahora) + ' menos' : eurR(ahora - antes) + ' más'}</b>.
          </p>
          <div className="mt-2.5 border-t border-linea pt-1" data-cats>
            {cats.map((x) => (
              <button key={x.cat} className="flex w-full items-center gap-2.5 border-linea py-2 text-left [&+&]:border-t" onClick={() => verCat(x.cat)}>
                <IconoCat cfg={cfg} cat={x.cat} t={32} />
                <span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-semibold">{x.cat}</span><span className="num block text-xs text-apagado">{eurR(x.ahora)} · antes {eurR(x.antes)}</span></span>
                <b className={`num whitespace-nowrap text-[13.5px] ${Math.abs(x.dif) < 0.5 ? 'text-apagado' : x.dif > 0 ? 'text-baja' : 'text-sube'}`}>{Math.abs(x.dif) < 0.5 ? 'igual' : (x.dif > 0 ? '▲ ' : '▼ ') + eurR(Math.abs(x.dif))}</b>
              </button>
            ))}
          </div>
        </Plegable>
      ) : null },
    { id: 'r-quien', titulo: 'Quién lo ha apuntado', desc: 'Qué parte del día a día ha apuntado cada uno.', el: cfg.personas.length > 1 ? totalQuien > 0 && (
        <Plegable id="r-quien" titulo="Quién lo ha apuntado" resumen={porQuien.map((x) => `${x.p} ${Math.round((x.v / totalQuien) * 100)}%`).join(' · ')}>
          <div className="flex h-3 overflow-hidden rounded-full bg-fondo">
            {porQuien.map((x, i) => <i key={x.p} style={{ width: `${(x.v / totalQuien) * 100}%`, background: i ? '#e07a1f' : '#0d5c73' }} />)}
          </div>
          <div className="mt-2.5 flex flex-col gap-1.5">
            {porQuien.map((x, i) => (
              <button key={x.p} className="flex items-center gap-2 py-1 text-left text-sm" onClick={() => info('Lo que apuntó ' + x.p, (m) => m.tipo === 'gasto' && !m.fijo && m.quien === x.p, true)}><i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: i ? '#e07a1f' : '#0d5c73' }} /><span className="flex-1 text-tinta2">{x.p}</span><b className="num">{eurR(x.v)}</b><span className="num w-10 text-right text-apagado">{Math.round((x.v / totalQuien) * 100)}%</span></button>
            ))}
          </div>
          <p className="nota mt-2">Sin contar los gastos fijos.</p>
        </Plegable>
      ) : null },
    { id: 'r-meses', titulo: 'Últimos 6 meses', desc: 'Barras de ingresos y gastos de los últimos seis meses.', el: <Plegable id="r-meses" titulo="Últimos 6 meses" resumen="Ingresos y gastos, mes a mes">
        {!max ? <Vacio>Cuando apuntéis movimientos veréis aquí la evolución.</Vacio> : (
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Ingresos y gastos de los últimos seis meses">
            {[0, 1, 2, 3].map((i) => {
              const v = paso * i, yy = y(v)
              return <g key={i}><line x1={L} x2={W} y1={yy} y2={yy} stroke="#e2eaec" /><text x={L - 6} y={yy + 3.5} textAnchor="end" fontSize="9.5" fill="#8a9ca4">{v >= 1000 ? (v / 1000).toLocaleString('es-ES') + 'k' : v}</text></g>
            })}
            {datos.map((x, ix) => {
              const cx = L + cw * ix + cw / 2, on = x.m === k
              return (
                <g key={x.m} onClick={() => ui.setMesVista(x.m)} style={{ cursor: 'pointer' }} data-barra-mes>
                  <rect x={cx - cw / 2} y={0} width={cw} height={H} fill="transparent" />
                  <rect x={cx - bw - 1.5} y={y(x.i)} width={bw} height={H - B - y(x.i)} rx="3" fill="#0f9f77" opacity={on ? 1 : 0.55} />
                  <rect x={cx + 1.5} y={y(x.g)} width={bw} height={H - B - y(x.g)} rx="3" fill="#e0533d" opacity={on ? 1 : 0.55} />
                  <text x={cx} y={H - 7} textAnchor="middle" fontSize="10.5" fontWeight={on ? 700 : 500} fill={on ? '#0d2b36' : '#8a9ca4'}>{mesCorto(x.m)}</text>
                </g>
              )
            })}
          </svg>
        )}
        <div className="mt-2 flex gap-3.5 text-xs text-tinta2"><span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px] bg-sube" />Ingresos</span><span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px] bg-baja" />Gastos</span></div>
      </Plegable> },
    { id: 'r-anual', titulo: 'Lo que va de año', desc: 'Lo que ha entrado y salido este año y en qué se va más.', el: anual.meses > 1 ? (
        <Plegable id="r-anual" titulo={`Lo que va de ${anio}`} resumen={<>Ha entrado {eurR(anual.ingresos)} y ha salido {eurR(anual.gastos)}</>}>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5"><div className="text-[11.5px] font-semibold text-apagado">Ha entrado</div><b className="num block text-[15px] text-sube">{eurR(anual.ingresos)}</b></div>
            <div className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5"><div className="text-[11.5px] font-semibold text-apagado">Ha salido</div><b className="num block text-[15px] text-baja">{eurR(anual.gastos)}</b></div>
            <div className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5"><div className="text-[11.5px] font-semibold text-apagado">Balance</div><b className="num block text-[15px]">{eurR(anual.ingresos - anual.gastos).replace('-', '−')}</b></div>
          </div>
          <div className="mt-3.5 text-[13px] font-semibold text-apagado">En qué se os va más</div>
          <div className="mt-2 flex flex-col gap-2.5">
            {anual.top.map((x) => (
              <button key={x.cat} className="block w-full text-left" onClick={() => verCat(x.cat)}>
                <div className="flex items-baseline justify-between gap-2 text-sm"><span className="truncate font-semibold">{x.cat}</span><b className="num whitespace-nowrap">{eurR(x.v)} <span className="font-medium text-apagado">· {eurR(x.v / anual.meses)}/mes</span></b></div>
                <div className="mt-1"><Barra p={anual.top[0].v ? x.v / anual.top[0].v : 0} color={catDe(cfg, x.cat).c} alto={8} /></div>
              </button>
            ))}
          </div>
          <p className="nota mt-2.5">Cuenta los {anual.meses} meses de {anio} que tenéis apuntados.</p>
        </Plegable>
      ) : null },
    { id: 'r-desde', titulo: 'Desde que empezasteis', desc: 'Deuda quitada y ahorro apartado desde el principio.', el: desde ? (desde.deudaPagada > 0 || desde.apartado > 0) && (
        <Plegable id="r-desde" titulo="Desde que empezasteis" resumen={<>Deuda quitada {eurR(desde.deudaPagada)} · ahorro {eurR(desde.apartado)}</>}>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-[14px] bg-[#e6f5ef] px-3 py-3"><div className="text-xs font-semibold text-tinta2">Deuda quitada</div><b className="num mt-0.5 block text-[22px] font-extrabold tracking-tight text-sube">{eurR(desde.deudaPagada)}</b>{desde.deudaIni > 0 && <div className="text-xs text-tinta2">el {Math.round((desde.deudaPagada / desde.deudaIni) * 100)}% del total</div>}</div>
            <div className="rounded-[14px] bg-[#e6f5ef] px-3 py-3"><div className="text-xs font-semibold text-tinta2">Apartado para ahorro</div><b className="num mt-0.5 block text-[22px] font-extrabold tracking-tight text-sube">{eurR(desde.apartado)}</b><div className="text-xs text-tinta2">apuntado en Ahorro</div></div>
          </div>
          <p className="nota mt-2.5">Lleváis {desde.meses === 1 ? '1 mes' : `${desde.meses} meses`} apuntando, desde el {fechaCorta(desde.primero)} de {desde.primero.slice(0, 4)}.</p>
        </Plegable>
      ) : null },
    { id: 'r-ahorro', titulo: 'Ahorro', desc: 'Lo ahorrado y lo que falta para el siguiente objetivo.', el: <button className="flex items-center gap-3 rounded-[22px] bg-white p-4 text-left" onClick={() => ui.ir('ahorro')} data-ahorro>
        <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-sube/10 text-sube"><PiggyBank size={24} /></span>
        <span className="min-w-0 flex-1"><b className="block text-[15px]">Ahorro: <span className="num">{eur(ah.total)}</span></b><span className="block text-[13px] text-tinta2">{siguiente ? `Faltan ${eurR(siguiente.falta)} para los ${eurR(siguiente.o)}` : '¡Objetivos conseguidos!'} · ver más</span></span>
      </button> },
    ...widgetsResumen(d, ui, k),
  ]

  return (
    <div className="flex flex-col gap-3.5">
      <Cabecera sobre="Cómo va el mes y los anteriores" titulo="Resumen" />
      {selector}
      <BarraMes ui={ui} />
      <Tablero clave="tablero-resumen" piezas={piezas} />
      <button className="btn-oscuro" onClick={() => { if (!movs.length) return avisar('Aún no hay movimientos'); descargar(`Cuentas ${ui.hoy}.xlsx`, aExcel(movs, (p) => nombrePago(cfg, p)), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') }}><Download size={20} />Descargar para Excel</button>
      <p className="nota px-1">Baja todos los movimientos en una hoja de Excel (también se abre con Numbers): los ingresos en verde y los gastos en rojo claro.</p>
    </div>
  )
}

function Punto(p: { ok?: boolean; children: React.ReactNode }) {
  return <li className="flex gap-2"><span className={`mt-0.5 grid h-[18px] w-[18px] flex-none place-items-center rounded-full text-[11px] font-extrabold text-white ${p.ok ? 'bg-sube' : 'bg-aviso'}`}>{p.ok ? '✓' : '!'}</span><span>{p.children}</span></li>
}
