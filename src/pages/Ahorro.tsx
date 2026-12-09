import { ahorroTotal, euros, hoyISO, mesDe, nombreMes, resumenMes, ultimosMeses } from '../lib/cuentas'
import type { Ajustes, Movimiento } from '../types'

export default function Ahorro({ movs, ajustes }: { movs: Movimiento[]; ajustes: Ajustes }) {
  const mes = mesDe(hoyISO())
  const total = ahorroTotal(movs, ajustes)
  const meses = ultimosMeses(mes, 6).map((m) => resumenMes(movs, m))
  const conDatos = meses.filter((m) => m.ingresos > 0 || m.gastos > 0)
  const media = conDatos.length ? conDatos.reduce((s, m) => s + m.ahorro, 0) / conDatos.length : 0
  const tope = Math.max(1, ...meses.map((m) => Math.abs(m.ahorro)))
  const meta = ajustes.meta
  return (
    <div className="space-y-3">
      <h1 className="px-1 text-lg font-extrabold">Ahorro</h1>
      <section className="tarjeta" aria-label="Total ahorrado">
        <p className="tenue text-xs font-semibold uppercase tracking-wide">Lleváis ahorrado</p>
        <p className="text-4xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">{euros(total)}</p>
        <p className="tenue mt-1 text-xs">Lo que teníais al empezar ({euros(ajustes.ahorroInicial)}) más lo que ha sobrado cada mes.</p>
        {meta && meta.importe > 0 && (
          <div className="mt-3">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">{meta.nombre}</span>
              <span className="tenue tabular-nums">{Math.min(100, Math.max(0, Math.round((total / meta.importe) * 100)))} % de {euros(meta.importe)}</span>
            </div>
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-stone-200 dark:bg-neutral-800">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, Math.max(0, (total / meta.importe) * 100))}%` }} />
            </div>
            {total < meta.importe && <p className="tenue mt-1 text-xs">Faltan {euros(Math.round(meta.importe - total))}{media > 0 ? ` · al ritmo actual, unos ${Math.ceil((meta.importe - total) / media)} meses` : ''}.</p>}
          </div>
        )}
      </section>

      <section className="tarjeta" aria-label="Ahorro por meses">
        <h2 className="font-bold">Mes a mes</h2>
        <p className="tenue text-xs">Lo que ha sobrado (verde) o faltado (rojo) en los últimos 6 meses. Media: {euros(Math.round(media))} al mes.</p>
        <div className="mt-3 flex h-36 items-end gap-2" role="img" aria-label={meses.map((m) => `${nombreMes(m.mes)}: ${euros(m.ahorro)}`).join('; ')}>
          {meses.map((m) => (
            <div key={m.mes} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] font-semibold tabular-nums">{m.ingresos || m.gastos ? euros(Math.round(m.ahorro)) : '–'}</span>
              <div className={`w-full rounded-t-md ${m.ahorro >= 0 ? 'bg-emerald-500' : 'bg-red-500'}`} style={{ height: `${Math.max(2, (Math.abs(m.ahorro) / tope) * 70)}%` }} />
              <span className="tenue text-[11px] capitalize">{nombreMes(m.mes, true)}</span>
            </div>
          ))}
        </div>
        {ajustes.objetivoMes > 0 && <p className="tenue mt-2 text-xs">Vuestro objetivo es ahorrar {euros(ajustes.objetivoMes)} al mes. Lo habéis cumplido {conDatos.filter((m) => m.ahorro >= ajustes.objetivoMes).length} de {conDatos.length} meses con datos.</p>}
      </section>
    </div>
  )
}
