import { Download } from 'lucide-react'
import { BarraMes, Cabecera, TituloTarjeta } from '../components/filas'
import { avisar, Vacio } from '../components/ui'
import type { Props } from '../ctx'
import { delMes, pasoBonito, suma } from '../lib/calc'
import { catDe, nombrePago } from '../lib/config'
import { eurR, mesCorto, mesLargo, moverMes } from '../lib/fmt'
import { aExcel } from '../lib/excel'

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
  let off = 0

  // Gastos de cada uno, y cómo va el mes frente al anterior a estas mismas alturas
  const porQuien = cfg.personas.map((p) => ({ p, v: delMes(movs, k).reduce((a, m) => a + (m.tipo === 'gasto' && !m.fijo && m.quien === p ? m.importe : 0), 0) }))
  const totalQuien = porQuien.reduce((a, x) => a + x.v, 0)
  const esEsteMes = k === ui.hoy.slice(0, 7)
  const dia = esEsteMes ? ui.hoy.slice(8) : '31'
  const variable = (mes: string, hasta: string) => delMes(movs, mes).reduce((a, m) => a + (m.tipo === 'gasto' && !m.fijo && !catDe(cfg, m.categoria).fx && !catDe(cfg, m.categoria).rol && m.fecha.slice(8) <= hasta ? m.importe : 0), 0)
  const ahora = variable(k, dia), antes = variable(moverMes(k, -1), dia)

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
                <div key={n} className="flex items-center gap-2 text-[13px]"><i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: color(n) }} /><span className="min-w-0 flex-1 truncate text-tinta2">{n}</span><b className="num">{Math.round((v / total) * 100)}%</b></div>
              ))}
            </div>
          </div>
        )}
      </div>
      {antes > 0 && ahora > 0 && (
        <div className="tarjeta" data-compara>
          <TituloTarjeta>Frente a {mesLargo(moverMes(k, -1)).split(' ')[0]}</TituloTarjeta>
          <p className="text-[15px] leading-snug text-tinta2">
            En el día a día lleváis <b className="num text-tinta">{eurR(ahora)}</b>{esEsteMes ? ' a día ' + Number(dia) : ''}. {mesLargo(moverMes(k, -1)).split(' ')[0].replace(/^./, (c) => c.toUpperCase())} {esEsteMes ? 'a estas alturas iba' : 'fueron'} <b className="num text-tinta">{eurR(antes)}</b>:{' '}
            <b className={ahora <= antes ? 'text-sube' : 'text-baja'}>{ahora <= antes ? eurR(antes - ahora) + ' menos' : eurR(ahora - antes) + ' más'}</b>.
          </p>
        </div>
      )}
      {cfg.personas.length > 1 && totalQuien > 0 && (
        <div className="tarjeta" data-quien>
          <TituloTarjeta>Quién lo ha apuntado</TituloTarjeta>
          <div className="flex h-3 overflow-hidden rounded-full bg-fondo">
            {porQuien.map((x, i) => <i key={x.p} style={{ width: `${(x.v / totalQuien) * 100}%`, background: i ? '#e07a1f' : '#0d5c73' }} />)}
          </div>
          <div className="mt-2.5 flex flex-col gap-1.5">
            {porQuien.map((x, i) => (
              <div key={x.p} className="flex items-center gap-2 text-sm"><i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: i ? '#e07a1f' : '#0d5c73' }} /><span className="flex-1 text-tinta2">{x.p}</span><b className="num">{eurR(x.v)}</b><span className="num w-10 text-right text-apagado">{Math.round((x.v / totalQuien) * 100)}%</span></div>
            ))}
          </div>
          <p className="nota mt-2">Sin contar los gastos fijos.</p>
        </div>
      )}
      <div className="tarjeta">
        <TituloTarjeta>Últimos 6 meses</TituloTarjeta>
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
      </div>
      <button className="btn-oscuro" onClick={() => { if (!movs.length) return avisar('Aún no hay movimientos'); descargar(`Cuentas ${ui.hoy}.xlsx`, aExcel(movs, (p) => nombrePago(cfg, p)), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') }}><Download size={20} />Descargar para Excel</button>
      <p className="nota px-1">Baja todos los movimientos en una hoja de Excel (también se abre con Numbers): los ingresos en verde y los gastos en rojo claro.</p>
    </div>
  )
}
