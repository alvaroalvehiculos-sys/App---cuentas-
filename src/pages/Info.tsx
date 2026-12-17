import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, ChevronRight, Info as InfoIcono } from 'lucide-react'
import { useEffect, useState } from 'react'
import { avisoOculto, HojaOjo } from '../components/HojaOjo'
import { Cabecera, TituloTarjeta } from '../components/filas'
import { Barra } from '../components/ui'
import type { Props } from '../ctx'
import { eurR, mesCorto, mesLargo } from '../lib/fmt'
import { infoEconomia, type InfoEconomia } from '../lib/info'
import { Tablero, type Pieza } from '../components/Tablero'

const COLORES = ['#0d5c73', '#0f9f77', '#d98a12', '#7c5cc4', '#e0533d', '#2f8fd8', '#8a9ca4']
const mas = (n: number) => (n >= 0 ? '+' : '−') + eurR(Math.abs(n))

/** Pestaña Info: la economía de casa en números. Se calcula con lo apuntado, así que cambia al momento */
export default function Info({ d, ui }: Props) {
  const x = infoEconomia(d.cfg, d.deudas, d.movs, ui.hoy)
  const piezas: Pieza[] = [
    { id: 'n-cabeza', titulo: 'El mes en una frase', desc: 'Lo que cobráis, lo que se va y lo que sobra.', el: <Cabeza x={x} /> },
    { id: 'n-mes', titulo: 'Cómo va el mes', desc: 'Lo que ha entrado, los fijos pagados y el día a día.', el: <ComoVa x={x} /> },
    { id: 'n-ojo', titulo: 'Ojo con esto', desc: 'Los avisos importantes.', el: <Ojo x={x} d={d} ui={ui} /> },
    { id: 'n-100', titulo: 'Cada 100 € que entran', desc: 'A dónde va cada 100 € que entran.', el: x.de100.length ? <Cada100 x={x} /> : null },
    { id: 'n-12', titulo: 'Lo que sobra cada mes', desc: 'Gráfica de los próximos 12 meses.', el: x.meses.some((a) => a.entra > 0 || a.sale > 0) ? <DoceMeses x={x} /> : null },
    { id: 'n-cambios', titulo: 'Lo que cambia', desc: 'Gastos e ingresos que empiezan o se acaban en los próximos meses.', el: x.cambios.length ? <Cambios x={x} /> : null },
    { id: 'n-anio', titulo: 'En los próximos 12 meses', desc: 'Lo que entrará y saldrá en un año.', el: x.enUnAnio.entra > 0 || x.enUnAnio.fijos > 0 ? <EnUnAnio x={x} /> : null },
    { id: 'n-deudas-ahorro', titulo: 'Deudas y ahorro', desc: 'Lo que queda por pagar y lo ahorrado.', el: <DeudasAhorro x={x} /> },
  ]
  return (
    <div className="flex flex-col gap-3.5" data-info>
      <Cabecera titulo="Info" sobre="Previsión y evolución de las cuentas" />
      <Tablero pagina="info" d={d} ui={ui} piezas={piezas} />
      <p className="nota flex items-start gap-1.5 px-1"><InfoIcono size={15} className="mt-0.5 flex-none" /> Todo sale de lo que tenéis puesto en la app (ingresos, gastos fijos, presupuestos y plan) y de lo apuntado. Cada gasto que apuntéis cambia estos números al momento.</p>
    </div>
  )
}

function Fila(p: { t: React.ReactNode; v: React.ReactNode; fuerte?: boolean; color?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${p.fuerte ? 'text-[15px]' : 'text-[13.5px] text-tinta2'}`}>
      <span className="min-w-0">{p.t}</span>
      <b className={`num whitespace-nowrap ${p.color ?? 'text-tinta'}`}>{p.v}</b>
    </div>
  )
}

function Cabeza({ x }: { x: InfoEconomia }) {
  const a = x.ahora
  const libre = a.margen - a.aDeudas
  return (
    <div className="rounded-[22px] bg-gradient-to-br from-[#0d5c73] to-[#0d2b36] p-4 text-white" data-info-cabeza>
      <div className="text-[12.5px] font-semibold uppercase tracking-wide text-white/70">{mesLargo(x.mes)} · día {x.dia} de {x.diasMes}</div>
      <div className="mt-1 text-[15px] text-white/85">Cobráis <b className="num text-white">{eurR(a.entra)}</b> y se os van <b className="num text-white">{eurR(a.sale)}</b></div>
      <div className="mt-2 flex items-baseline gap-2">
        <b className={`num text-[34px] font-extrabold leading-none tracking-tight ${a.margen >= 0 ? 'text-[#7ee2c0]' : 'text-[#ff9b8a]'}`} data-info-margen>{mas(a.margen)}</b>
        <span className="text-[13px] text-white/75">{a.margen >= 0 ? 'sobran al mes si se cumple' : 'faltan al mes si se cumple'}</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[['Gastos fijos', a.fijos], ['Día a día', a.dia], ['A deudas', a.aDeudas]].map(([t, v]) => (
          <div key={t as string} className="rounded-xl bg-white/10 px-1.5 py-2">
            <div className="num text-[15.5px] font-bold">{eurR(v as number)}</div>
            <div className="text-[11px] text-white/70">{t}</div>
          </div>
        ))}
      </div>
      {a.entra > 0 && (
        <div className="mt-3 text-[13px] text-white/80">
          De cada 100 € que entran, <b className="text-white">{Math.round((a.fijos / a.entra) * 100)} €</b> son fijos y <b className="text-white">{Math.round((a.dia / a.entra) * 100)} €</b> día a día.
          {a.aDeudas > 0 && <> Este mes el plan lleva <b className="text-white">{eurR(a.aDeudas)}</b> a deudas{libre < 0 ? <>: para eso hace falta tirar de ayudas, variables o ahorro (<b className="text-[#ff9b8a]">{eurR(-libre)}</b> más de lo que sobra).</> : <> y aún quedan <b className="text-white">{eurR(libre)}</b>.</>}</>}
        </div>
      )}
    </div>
  )
}

function ComoVa({ x }: { x: InfoEconomia }) {
  const a = x.ahora
  const pasa = a.dia > 0 && x.diaGastado > a.dia + 0.005
  return (
    <div className="tarjeta" data-info-mes>
      <TituloTarjeta derecha={<span className="text-[12.5px] font-semibold text-apagado">Quedan {x.diasQuedan} días</span>}>Cómo va el mes</TituloTarjeta>
      <div className="mb-3"><Barra p={x.dia / x.diasMes} color="#8a9ca4" alto={6} /><div className="mt-1 text-[11.5px] text-apagado">Lleváis el {Math.round((x.dia / x.diasMes) * 100)}% del mes</div></div>
      <div className="flex flex-col gap-3">
        <Linea t="Ha entrado" v={x.cobrado} de={a.entra} color="#0f9f77" extra={x.ingPend > 0 ? `Falta por entrar ${eurR(x.ingPend)}` : 'Ya ha entrado todo lo previsto'} />
        <Linea t="Gastos fijos pagados" v={x.fijosPagado} de={a.fijos} color="#0d5c73" extra={`${x.fijosHechos} de ${x.nFijos} pagados · faltan ${eurR(x.fijosPend)}`} />
        <Linea t="Día a día" v={x.diaGastado} de={a.dia} color={pasa ? '#e0533d' : '#d98a12'} extra={pasa ? `Os habéis pasado ${eurR(x.diaGastado - a.dia)}` : `Quedan ${eurR(x.diaQueda)}`} />
      </div>
      {x.porDia > 0 && (
        <div className="mt-3 rounded-[14px] bg-[#e6f5ef] px-3.5 py-3" data-info-pordia>
          <div className="text-[13px] text-tinta2">Para no pasaros en el día a día podéis gastar</div>
          <div className="num text-[24px] font-extrabold text-sube">{eurR(x.porDia)} <span className="text-[14px] font-semibold text-tinta2">al día</span></div>
          <div className="text-[12.5px] text-tinta2">{eurR(x.diaQueda)} para {x.diasQuedan} días.</div>
        </div>
      )}
      {x.ritmo != null && a.dia > 0 && x.diaGastado > 0 && (
        <p className="mt-2.5 text-[13px] text-tinta2" data-info-ritmo>
          Al ritmo que vais, el día a día acabará el mes en <b className={x.ritmo > a.dia ? 'text-baja' : 'text-sube'}>{eurR(x.ritmo)}</b> ({x.ritmo > a.dia ? `${eurR(x.ritmo - a.dia)} por encima` : `${eurR(a.dia - x.ritmo)} por debajo`} de lo puesto).
        </p>
      )}
    </div>
  )
}

function Linea(p: { t: string; v: number; de: number; color: string; extra: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[14px]"><span className="font-semibold">{p.t}</span><span className="num text-tinta2"><b className="text-tinta">{eurR(p.v)}</b> de {eurR(p.de)}</span></div>
      <div className="mt-1"><Barra p={p.de > 0 ? p.v / p.de : 0} color={p.color} alto={8} /></div>
      <div className="mt-0.5 text-[12px] text-apagado">{p.extra}</div>
    </div>
  )
}

function Ojo({ x, d, ui }: { x: InfoEconomia } & Props) {
  const [, refrescar] = useState(0)
  const [verOcultos, setVerOcultos] = useState(false)
  useEffect(() => { const f = () => refrescar((n) => n + 1); window.addEventListener('ojo-oculto', f); return () => window.removeEventListener('ojo-oculto', f) }, [])
  const ocultos = x.ojo.filter((o) => avisoOculto(o, x.mes))
  const lista = verOcultos ? x.ojo : x.ojo.filter((o) => !avisoOculto(o, x.mes))
  if (!lista.length)
    return (
      <div className="flex items-center gap-2.5 rounded-[18px] bg-[#e6f5ef] px-4 py-3 text-[14px]" data-info-ojo="nada">
        <CheckCircle2 size={22} className="flex-none text-sube" /> <span className="flex-1"><b>Todo en orden.</b> Nada raro en lo que viene.</span>
        {ocultos.length > 0 && <button className="flex-none text-[12.5px] font-semibold text-petroleo" onClick={() => setVerOcultos(true)}>{ocultos.length} {ocultos.length === 1 ? 'oculto' : 'ocultos'}</button>}
      </div>
    )
  return (
    <div className="tarjeta" data-info-ojo={lista.length}>
      <TituloTarjeta derecha={ocultos.length > 0 ? <button className="text-[12.5px] font-semibold text-petroleo" onClick={() => setVerOcultos((v) => !v)}>{verOcultos ? 'Esconder ocultos' : `${ocultos.length} ${ocultos.length === 1 ? 'oculto' : 'ocultos'}`}</button> : undefined}>Ojo con esto</TituloTarjeta>
      <div className="flex flex-col gap-2">
        {lista.map((o, i) => (
          <button key={i} className={`flex w-full gap-2.5 rounded-[14px] px-3 py-2.5 text-left active:scale-[0.99] ${o.nivel === 'mal' ? 'bg-baja/10' : 'bg-aviso/10'} ${avisoOculto(o, x.mes) ? 'opacity-50' : ''}`} onClick={() => ui.hoja(<HojaOjo key={Date.now()} d={d} ui={ui} aviso={o} />)} data-aviso={o.que}>
            <AlertTriangle size={18} className={`mt-0.5 flex-none ${o.nivel === 'mal' ? 'text-baja' : 'text-aviso'}`} />
            <div className="min-w-0 flex-1"><b className="block text-[14px]">{o.t}</b><span className="text-[13px] text-tinta2">{o.x}</span></div>
            <ChevronRight size={18} className="mt-0.5 flex-none self-center text-apagado" />
          </button>
        ))}
      </div>
      <p className="nota mt-2">Toca un aviso para ver qué pasa y arreglarlo.</p>
    </div>
  )
}

function Cada100({ x }: { x: InfoEconomia }) {
  const [todas, setTodas] = useState(false)
  if (!x.de100.length) return null
  const top = x.de100.slice(0, 6)
  const resto = x.de100.slice(6).reduce((a, p) => a + p.de100, 0)
  const trozos = [...top.map((p, i) => ({ n: p.n, v: p.de100, c: COLORES[i] })), ...(resto > 0 ? [{ n: 'Lo demás', v: resto, c: COLORES[6] }] : [])]
  const sobra = Math.max(0, 100 - trozos.reduce((a, t) => a + t.v, 0))
  const lista = todas ? x.de100 : top
  return (
    <div className="tarjeta" data-info-100>
      <TituloTarjeta>A dónde van cada 100 € que entran</TituloTarjeta>
      <div className="flex h-5 overflow-hidden rounded-full bg-fondo">
        {trozos.map((t) => <div key={t.n} style={{ width: `${Math.min(100, t.v)}%`, background: t.c }} title={t.n} />)}
      </div>
      {sobra > 0 && <div className="mt-1 text-right text-[12px] text-sube">Quedan libres {Math.round(sobra)} € de cada 100 €</div>}
      <div className="mt-3 flex flex-col gap-1.5">
        {lista.map((p, i) => (
          <div key={p.n + i} className="flex items-center gap-2 text-[14px]">
            <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: COLORES[Math.min(i, 6)] }} />
            <span className="min-w-0 flex-1 truncate">{p.n}<span className="text-[12px] text-apagado"> · {p.fijo ? 'fijo' : 'día a día'} · {eurR(p.a)}</span></span>
            <b className="num">{p.de100.toFixed(0)} €</b>
          </div>
        ))}
      </div>
      {x.de100.length > 6 && <button className="enlace mt-2" onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver las ${x.de100.length}`}</button>}
    </div>
  )
}

function DoceMeses({ x }: { x: InfoEconomia }) {
  const [sel, setSel] = useState(0)
  const m = x.meses
  if (!m.some((a) => a.entra > 0 || a.sale > 0)) return null
  const max = Math.max(1, ...m.map((a) => Math.abs(a.margen)))
  const W = 340, H = 150, ancho = W / m.length
  const hayNeg = m.some((a) => a.margen < 0), hayPos = m.some((a) => a.margen > 0)
  // El cero abajo si todo es positivo, arriba si todo es negativo, y en medio si hay de los dos
  const mid = hayNeg && hayPos ? H / 2 : hayNeg ? 8 : H
  const s = m[Math.min(sel, m.length - 1)]
  return (
    <div className="tarjeta" data-info-12>
      <TituloTarjeta>Lo que sobra cada mes</TituloTarjeta>
      <p className="nota -mt-1 mb-2">Lo que entra menos fijos y día a día, de este mes a dentro de un año. Toca un mes.</p>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full" data-info-grafica>
        <line x1={0} x2={W} y1={mid} y2={mid} stroke="#d5dee1" />
        {m.map((a, i) => {
          const h = (Math.abs(a.margen) / max) * (hayNeg && hayPos ? mid - 8 : H - 16)
          const y = a.margen >= 0 ? mid - h : mid
          return (
            <g key={a.k} onClick={() => setSel(i)} style={{ cursor: 'pointer' }} data-mes={a.k}>
              <rect x={i * ancho} y={0} width={ancho} height={H + 18} fill="transparent" />
              <rect x={i * ancho + 3} y={y} width={ancho - 6} height={Math.max(2, h)} rx={3} fill={a.margen >= 0 ? '#0f9f77' : '#e0533d'} opacity={i === sel ? 1 : 0.45} />
              <text x={i * ancho + ancho / 2} y={H + 13} fontSize={9.5} textAnchor="middle" fill={i === sel ? '#0d2b36' : '#8a9ca4'} fontWeight={i === sel ? 700 : 500}>{mesCorto(a.k)}</text>
            </g>
          )
        })}
      </svg>
      <div className="mt-2 rounded-[14px] bg-fondo px-3.5 py-3" data-info-sel>
        <b className="text-[14.5px]">{mesLargo(s.k)}</b>
        <div className="mt-1 flex flex-col gap-0.5">
          <Fila t="Entra" v={eurR(s.entra)} />
          <Fila t="Gastos fijos" v={'−' + eurR(s.fijos)} />
          <Fila t="Día a día" v={'−' + eurR(s.dia)} />
          <Fila t={s.margen >= 0 ? 'Sobra' : 'Falta'} v={mas(s.margen)} fuerte color={s.margen >= 0 ? 'text-sube' : 'text-baja'} />
          {s.aDeudas > 0 && <Fila t="El plan lleva a deudas" v={eurR(s.aDeudas)} />}
        </div>
        {s.extras.length > 0 && <div className="mt-1.5 text-[12.5px] text-tinta2">Ese mes entra: {s.extras.map((e) => `${e.n} (${eurR(e.a)})`).join(', ')}</div>}
        {s.nota && <div className="mt-1.5 text-[12.5px] text-tinta2">{s.nota}</div>}
      </div>
    </div>
  )
}

function Cambios({ x }: { x: InfoEconomia }) {
  if (!x.cambios.length) return null
  return (
    <div className="tarjeta" data-info-cambios>
      <TituloTarjeta>Lo que cambia en los próximos meses</TituloTarjeta>
      <div className="flex flex-col">
        {x.cambios.map((c) => {
          const dif = c.efecto
          return (
            <div key={c.k} className="border-linea py-3 first:pt-0 [&+&]:border-t" data-cambio={c.k}>
              <div className="flex items-baseline justify-between gap-2">
                <b className="text-[14.5px]">Desde {mesLargo(c.k).toLowerCase()}</b>
                <span className={`num text-[13px] font-bold ${dif >= 0 ? 'text-sube' : 'text-baja'}`}>{mas(dif)} al mes</span>
              </div>
              <div className="mt-1.5 flex flex-col gap-1">
                {c.cambios.map((y, i) => {
                  const bueno = y.ingreso ? y.tipo === 'entra' || (y.tipo === 'cambia' && y.a > (y.antes ?? 0)) : y.tipo === 'acaba'
                  const texto = y.ingreso
                    ? y.tipo === 'entra' ? `Empieza a entrar ${y.n}` : y.tipo === 'deja' ? `Deja de entrar ${y.n}` : `${y.n}: de ${eurR(y.antes ?? 0)} a ${eurR(y.a)}`
                    : y.tipo === 'empieza' ? `Empieza ${y.n}` : `Se acaba ${y.n}`
                  const v = y.tipo === 'cambia' ? y.a - (y.antes ?? 0) : y.a
                  return (
                    <div key={i} className="flex items-center gap-2 text-[13.5px]">
                      {bueno ? <ArrowUpRight size={16} className="flex-none text-sube" /> : <ArrowDownRight size={16} className="flex-none text-baja" />}
                      <span className="min-w-0 flex-1">{texto}</span>
                      <b className={`num ${bueno ? 'text-sube' : 'text-baja'}`}>{bueno ? '+' : '−'}{eurR(Math.abs(v))}</b>
                    </div>
                  )
                })}
              </div>
              <div className="mt-1.5 text-[12.5px] text-tinta2">Desde ese mes se os van <b className="text-tinta">{eurR(c.sale)}</b> al mes en fijos y día a día.</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function EnUnAnio({ x }: { x: InfoEconomia }) {
  const a = x.enUnAnio
  if (!(a.entra > 0 || a.fijos > 0)) return null
  const top = x.fijosAnio.slice(0, 5)
  const max = Math.max(1, ...top.map((f) => f.a))
  return (
    <div className="tarjeta" data-info-anio>
      <TituloTarjeta>En los próximos 12 meses</TituloTarjeta>
      <div className="flex flex-col gap-1">
        <Fila t="Entrará" v={eurR(a.entra)} />
        <Fila t="Gastos fijos" v={'−' + eurR(a.fijos)} />
        <Fila t="Día a día" v={'−' + eurR(a.dia)} />
        <Fila t={a.margen >= 0 ? 'Sobrará' : 'Faltará'} v={mas(a.margen)} fuerte color={a.margen >= 0 ? 'text-sube' : 'text-baja'} />
        {a.aDeudas > 0 && <Fila t="Según el plan, a deudas" v={eurR(a.aDeudas)} />}
      </div>
      {top.length > 0 && (
        <div className="mt-3.5 border-t border-linea pt-3">
          <div className="mb-2 text-[13px] font-semibold text-tinta2">Lo que más pagáis en un año</div>
          <div className="flex flex-col gap-2">
            {top.map((f, i) => (
              <div key={f.n}>
                <div className="flex justify-between text-[13.5px]"><span>{f.n}</span><b className="num">{eurR(f.a)}</b></div>
                <div className="mt-0.5"><Barra p={f.a / max} color={COLORES[i]} alto={6} /></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function DeudasAhorro({ x }: { x: InfoEconomia }) {
  const dd = x.deudas
  const ah = x.ahorro
  const p = dd.ini > 0 ? dd.pagado / dd.ini : 0
  return (
    <div className="grid grid-cols-2 gap-3" data-info-deudas-ahorro>
      <div className="rounded-[20px] bg-[#fdecea] p-3.5">
        <div className="text-[12px] font-semibold text-[#9b1c1c]">Deudas</div>
        <div className="num text-[21px] font-extrabold text-[#c62828]">{eurR(dd.queda)}</div>
        <div className="text-[12px] text-tinta2">por pagar · {Math.round(p * 100)}% quitado</div>
        <div className="mt-1.5"><Barra p={p} color="#0f9f77" fondo="#f6c9c3" alto={6} /></div>
        {dd.siguiente && <div className="mt-2 text-[12px] text-tinta2">Ahora toca: <b className="text-tinta">{dd.siguiente.nombre}</b></div>}
        {dd.fin && <div className="text-[12px] text-tinta2">Fin según el plan: <b className="text-tinta">{mesLargo(dd.fin).toLowerCase()}</b></div>}
      </div>
      <div className="rounded-[20px] bg-[#e6f5ef] p-3.5">
        <div className="text-[12px] font-semibold text-sube">Ahorro</div>
        <div className="num text-[21px] font-extrabold text-sube">{eurR(ah.total)}</div>
        <div className="text-[12px] text-tinta2">{ah.media > 0 ? `apartáis unos ${eurR(ah.media)} al mes` : 'aún sin ritmo de ahorro'}</div>
        {ah.siguiente && <div className="mt-2 text-[12px] text-tinta2">Próximo objetivo: <b className="text-tinta">{eurR(ah.siguiente.o)}</b>{ah.llega ? <> hacia {mesLargo(ah.llega).toLowerCase()}</> : null}</div>}
        {ah.previsto != null && <div className="text-[12px] text-tinta2">El plan dice a fin de mes: <b className="text-tinta">{eurR(ah.previsto)}</b></div>}
      </div>
    </div>
  )
}
