import { Check, Download, PiggyBank } from 'lucide-react'
import { BarraMes, Cabecera, Plegable, TituloTarjeta } from '../components/filas'
import { avisar, Barra, HojaForm, IconoCat, Vacio } from '../components/ui'
import type { Props } from '../ctx'
import { cambiarConfig } from '../db'
import { ahorro, delMes, pasoBonito, suma } from '../lib/calc'
import { catDe, nombrePago } from '../lib/config'
import { eur, eurR, fechaCorta, mesCorto, mesLargo, mesNombre, moverMes, parseImporte } from '../lib/fmt'
import { aExcel } from '../lib/excel'
import { cierreMes, comparaCategorias, desdeElPrincipio, resumenAnual, saldoDiario } from '../lib/vista'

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

export default function Resumen({ d, ui }: Props) {
  const { cfg, movs } = d
  const k = ui.mesVista
  const por = new Map<string, number>()
  for (const m of delMes(movs, k)) if (m.tipo === 'gasto') por.set(m.categoria, (por.get(m.categoria) ?? 0) + m.importe)
  let items = [...por.entries()].sort((a, b) => b[1] - a[1])
  const total = items.reduce((a, x) => a + x[1], 0)
  if (items.length > 6) items = [...items.slice(0, 5), ['Resto', items.slice(5).reduce((a, x) => a + x[1], 0)]]
  const color = (n: string) => (n === 'Resto' ? '#c4d0d4' : catDe(cfg, n).c)
  const R = 54, C = 2 * Math.PI * R
  const verCat = (n: string) => { if (n === 'Resto') return; ui.buscar(n); ui.ir('movimientos') }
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
  const hojaObjetivos = () =>
    ui.hoja(
      <HojaForm
        titulo="Objetivos de ahorro"
        intro="Escribe las cantidades a las que queréis llegar, separadas por espacios. Por ejemplo: 1000 5000 10000."
        campos={[{ k: 'o', etiqueta: 'Objetivos (€)', tipo: 'texto' }]}
        inicial={{ o: ah.objetivos.map((x) => x.o).join(' ') }}
        onGuardar={async (v) => {
          const lista = String(v.o).split(/[\s;/]+/).filter(Boolean).map((t) => parseImporte(t.replace(/\.(?=\d{3}\b)/g, '')))
          if (!lista.length || lista.some((n) => !(n > 0))) return 'Escribe cantidades en euros separadas por espacios, por ejemplo: 1000 5000 10000.'
          await cambiarConfig({ objetivosAhorro: [...new Set(lista)].sort((a, b) => a - b).slice(0, 6) })
          avisar('Objetivos guardados')
        }}
        onCerrar={ui.cerrar}
      />,
    )

  const meses = [5, 4, 3, 2, 1, 0].map((i) => moverMes(k, -i))
  const datos = meses.map((m) => ({ m, i: suma(delMes(movs, m), 'ingreso'), g: suma(delMes(movs, m), 'gasto') }))
  const max = Math.max(...datos.map((x) => Math.max(x.i, x.g)), 0)
  const paso = pasoBonito(max / 3), tope = paso * 3
  const W = 320, H = 170, L = 38, B = 24, T = 8, cw = (W - L) / 6, bw = Math.min(14, cw / 3.2)
  const y = (v: number) => T + (H - T - B) * (1 - v / tope)

  return (
    <div className="flex flex-col gap-3.5">
      <Cabecera sobre="Cómo va el mes y los anteriores" titulo="Resumen" />
      <BarraMes ui={ui} />
      {cierre && (
        <div className="tarjeta" data-cierre>
          <TituloTarjeta derecha={<span className={`pildora ${cierre.balance >= 0 ? 'bg-sube/10 text-sube' : 'bg-baja/10 text-baja'}`}>{cierre.balance >= 0 ? 'Mes en positivo' : 'Mes en negativo'}</span>}>Así fue {mesNombre(k)}</TituloTarjeta>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5"><div className="text-[11.5px] font-semibold text-apagado">Entró</div><b className="num block text-[15px] text-sube">{eurR(cierre.ingresos)}</b></div>
            <div className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5"><div className="text-[11.5px] font-semibold text-apagado">Salió</div><b className="num block text-[15px] text-baja">{eurR(cierre.gastos)}</b></div>
            <div className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5"><div className="text-[11.5px] font-semibold text-apagado">Balance</div><b className="num block text-[15px]">{eurR(cierre.balance).replace('-', '−')}</b></div>
          </div>
          <ul className="mt-3 flex flex-col gap-2 text-[14px] leading-snug text-tinta2">
            {cierre.aDeudas > 0 && <Punto ok>Quitasteis <b className="text-tinta">{eurR(cierre.aDeudas)}</b> de deuda.</Punto>}
            {cierre.apartado > 0 && <Punto ok>Apartasteis <b className="text-tinta">{eurR(cierre.apartado)}</b> para ahorro.</Punto>}
            {cierre.plan && <Punto ok={cierre.plan.cumplido}>{cierre.plan.cumplido ? <>Plan cumplido: tocaban {eurR(cierre.plan.previsto)} a deudas y se pagaron.</> : <>El plan pedía {eurR(cierre.plan.previsto)} a deudas y se pagaron <b className="text-tinta">{eurR(cierre.plan.pagado)}</b>.</>}</Punto>}
            {cierre.conPresu > 0 && <Punto ok={!cierre.pasadas.length}>{cierre.pasadas.length ? <>Os pasasteis en {cierre.pasadas.slice(0, 3).map((x) => `${x.cat.toLowerCase()} (${eurR(x.por)})`).join(', ')}{cierre.pasadas.length > 3 ? '…' : ''}.</> : <>Ninguna categoría se pasó del presupuesto.</>}</Punto>}
            {cierre.fijos.n > 0 && <Punto ok={cierre.fijos.pagados === cierre.fijos.n}>{cierre.fijos.pagados === cierre.fijos.n ? 'Todos los gastos fijos pagados.' : `Gastos fijos: ${cierre.fijos.pagados} de ${cierre.fijos.n} marcados como pagados.`}</Punto>}
          </ul>
        </div>
      )}
      {sd && (() => {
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
      })()}
      <div className="tarjeta">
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
              <div className="absolute inset-0 grid place-items-center text-center"><div><b className="num block text-[19px] font-extrabold tracking-tight">{eurR(total)}</b><span className="text-[11px] font-semibold text-apagado">gastado</span></div></div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              {items.map(([n, v]) => (
                <button key={n} className="flex items-center gap-2 text-left text-[13px]" onClick={() => verCat(n)}><i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: color(n) }} /><span className="min-w-0 flex-1 truncate text-tinta2">{n}</span><b className="num">{Math.round((v / total) * 100)}%</b></button>
              ))}
            </div>
          </div>
        )}
      </div>
      {antes > 0 && ahora > 0 && (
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
      )}
      {cfg.personas.length > 1 && totalQuien > 0 && (
        <Plegable id="r-quien" titulo="Quién lo ha apuntado" resumen={porQuien.map((x) => `${x.p} ${Math.round((x.v / totalQuien) * 100)}%`).join(' · ')}>
          <div className="flex h-3 overflow-hidden rounded-full bg-fondo">
            {porQuien.map((x, i) => <i key={x.p} style={{ width: `${(x.v / totalQuien) * 100}%`, background: i ? '#e07a1f' : '#0d5c73' }} />)}
          </div>
          <div className="mt-2.5 flex flex-col gap-1.5">
            {porQuien.map((x, i) => (
              <div key={x.p} className="flex items-center gap-2 text-sm"><i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: i ? '#e07a1f' : '#0d5c73' }} /><span className="flex-1 text-tinta2">{x.p}</span><b className="num">{eurR(x.v)}</b><span className="num w-10 text-right text-apagado">{Math.round((x.v / totalQuien) * 100)}%</span></div>
            ))}
          </div>
          <p className="nota mt-2">Sin contar los gastos fijos.</p>
        </Plegable>
      )}
      <Plegable id="r-meses" titulo="Últimos 6 meses" resumen="Ingresos y gastos, mes a mes">
        {!max ? <Vacio>Cuando apuntéis movimientos veréis aquí la evolución.</Vacio> : (
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Ingresos y gastos de los últimos seis meses">
            {[0, 1, 2, 3].map((i) => {
              const v = paso * i, yy = y(v)
              return <g key={i}><line x1={L} x2={W} y1={yy} y2={yy} stroke="#e2eaec" /><text x={L - 6} y={yy + 3.5} textAnchor="end" fontSize="9.5" fill="#8a9ca4">{v >= 1000 ? (v / 1000).toLocaleString('es-ES') + 'k' : v}</text></g>
            })}
            {datos.map((x, ix) => {
              const cx = L + cw * ix + cw / 2, on = x.m === k
              return (
                <g key={x.m}>
                  <rect x={cx - bw - 1.5} y={y(x.i)} width={bw} height={H - B - y(x.i)} rx="3" fill="#0f9f77" opacity={on ? 1 : 0.55} />
                  <rect x={cx + 1.5} y={y(x.g)} width={bw} height={H - B - y(x.g)} rx="3" fill="#e0533d" opacity={on ? 1 : 0.55} />
                  <text x={cx} y={H - 7} textAnchor="middle" fontSize="10.5" fontWeight={on ? 700 : 500} fill={on ? '#0d2b36' : '#8a9ca4'}>{mesCorto(x.m)}</text>
                </g>
              )
            })}
          </svg>
        )}
        <div className="mt-2 flex gap-3.5 text-xs text-tinta2"><span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px] bg-sube" />Ingresos</span><span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px] bg-baja" />Gastos</span></div>
      </Plegable>
      {anual.meses > 1 && (
        <Plegable id="r-anual" titulo={`Lo que va de ${anio}`} resumen={<>Ha entrado {eurR(anual.ingresos)} y ha salido {eurR(anual.gastos)}</>}>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5"><div className="text-[11.5px] font-semibold text-apagado">Ha entrado</div><b className="num block text-[15px] text-sube">{eurR(anual.ingresos)}</b></div>
            <div className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5"><div className="text-[11.5px] font-semibold text-apagado">Ha salido</div><b className="num block text-[15px] text-baja">{eurR(anual.gastos)}</b></div>
            <div className="rounded-[14px] bg-[#f2f5f6] px-1.5 py-2.5"><div className="text-[11.5px] font-semibold text-apagado">Balance</div><b className="num block text-[15px]">{eurR(anual.ingresos - anual.gastos).replace('-', '−')}</b></div>
          </div>
          <div className="mt-3.5 text-[13px] font-semibold text-apagado">En qué se os va más</div>
          <div className="mt-2 flex flex-col gap-2.5">
            {anual.top.map((x) => (
              <div key={x.cat}>
                <div className="flex items-baseline justify-between gap-2 text-sm"><span className="truncate font-semibold">{x.cat}</span><b className="num whitespace-nowrap">{eurR(x.v)} <span className="font-medium text-apagado">· {eurR(x.v / anual.meses)}/mes</span></b></div>
                <div className="mt-1"><Barra p={anual.top[0].v ? x.v / anual.top[0].v : 0} color={catDe(cfg, x.cat).c} alto={8} /></div>
              </div>
            ))}
          </div>
          <p className="nota mt-2.5">Cuenta los {anual.meses} meses de {anio} que tenéis apuntados.</p>
        </Plegable>
      )}
      {desde && (desde.deudaPagada > 0 || desde.apartado > 0) && (
        <Plegable id="r-desde" titulo="Desde que empezasteis" resumen={<>Deuda quitada {eurR(desde.deudaPagada)} · ahorro {eurR(desde.apartado)}</>}>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-[14px] bg-[#e6f5ef] px-3 py-3"><div className="text-xs font-semibold text-tinta2">Deuda quitada</div><b className="num mt-0.5 block text-[22px] font-extrabold tracking-tight text-sube">{eurR(desde.deudaPagada)}</b>{desde.deudaIni > 0 && <div className="text-xs text-tinta2">el {Math.round((desde.deudaPagada / desde.deudaIni) * 100)}% del total</div>}</div>
            <div className="rounded-[14px] bg-[#e6f5ef] px-3 py-3"><div className="text-xs font-semibold text-tinta2">Apartado para ahorro</div><b className="num mt-0.5 block text-[22px] font-extrabold tracking-tight text-sube">{eurR(desde.apartado)}</b><div className="text-xs text-tinta2">apuntado en Ahorro</div></div>
          </div>
          <p className="nota mt-2.5">Lleváis {desde.meses === 1 ? '1 mes' : `${desde.meses} meses`} apuntando, desde el {fechaCorta(desde.primero)} de {desde.primero.slice(0, 4)}.</p>
        </Plegable>
      )}
      <div className="tarjeta" data-ahorro>
        <TituloTarjeta derecha={<button className="enlace" onClick={hojaObjetivos}>Cambiar objetivos</button>}>Ahorro</TituloTarjeta>
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 flex-none place-items-center rounded-2xl bg-sube/10 text-sube"><PiggyBank size={26} /></span>
          <div className="min-w-0">
            <div className="num text-[28px] font-extrabold leading-none tracking-tight">{eur(ah.total)}</div>
            <div className="mt-1 text-[13px] text-tinta2">{siguiente ? <>ahorrados · faltan <b className="text-tinta">{eurR(siguiente.falta)}</b> para los {eurR(siguiente.o)}</> : 'ahorrados · ¡todos los objetivos conseguidos!'}</div>
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-3.5">
          {ah.objetivos.map((x) => (
            <div key={x.o}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <b className="num flex items-center gap-1.5">{x.p >= 1 && <span className="grid h-5 w-5 place-items-center rounded-full bg-sube text-white"><Check size={13} strokeWidth={3.5} /></span>}{eurR(x.o)}</b>
                <span className={`num font-bold ${x.p >= 1 ? 'text-sube' : 'text-tinta2'}`}>{x.p >= 1 ? 'Conseguido' : (x.p > 0 && x.p < 0.01 ? '<1' : Math.floor(x.p * 100)) + '%'}</span>
              </div>
              <div className="mt-1.5"><Barra p={x.p} color="#0f9f77" fondo="#e2efe9" alto={10} /></div>
            </div>
          ))}
        </div>
        <p className="nota mt-3">{ah.sinPoner ? 'Pon lo que hay hoy en la cuenta de ahorro tocándola en Inicio. Después, cada vez que apuntéis un gasto en la categoría Ahorro, sube solo.' : 'Es lo que hay en la cuenta de ahorro. Sube solo cada vez que apuntáis un gasto en la categoría Ahorro.'}</p>
      </div>
      <button className="btn-oscuro" onClick={() => { if (!movs.length) return avisar('Aún no hay movimientos'); descargar(`Cuentas ${ui.hoy}.xlsx`, aExcel(movs, (p) => nombrePago(cfg, p)), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') }}><Download size={20} />Descargar para Excel</button>
      <p className="nota px-1">Baja todos los movimientos en una hoja de Excel (también se abre con Numbers): los ingresos en verde y los gastos en rojo claro.</p>
    </div>
  )
}

function Punto(p: { ok?: boolean; children: React.ReactNode }) {
  return <li className="flex gap-2"><span className={`mt-0.5 grid h-[18px] w-[18px] flex-none place-items-center rounded-full text-[11px] font-extrabold text-white ${p.ok ? 'bg-sube' : 'bg-aviso'}`}>{p.ok ? '✓' : '!'}</span><span>{p.children}</span></li>
}
