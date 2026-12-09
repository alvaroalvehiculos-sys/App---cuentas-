import { useState } from 'react'
import HojaMovimiento from '../components/HojaMovimiento'
import { categoria } from '../lib/categorias'
import { consejos, euros, hoyISO, mesDe, nombreMes, resumenMes, sumarMes } from '../lib/cuentas'
import type { Ajustes, Movimiento, Quien } from '../types'

const TONO = {
  bien: 'bg-emerald-100 text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-50',
  ojo: 'bg-amber-100 text-amber-950 dark:bg-amber-950/60 dark:text-amber-50',
  idea: 'bg-sky-100 text-sky-950 dark:bg-sky-950/60 dark:text-sky-50',
}
const ICONO = { bien: '✅', ojo: '⚠️', idea: '💡' }
const diaTexto = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' })

export default function Mes({ movs, ajustes, quien }: { movs: Movimiento[]; ajustes: Ajustes; quien: Quien }) {
  const hoy = hoyISO()
  const [mes, setMes] = useState(mesDe(hoy))
  const [editando, setEditando] = useState<Movimiento | null>(null)
  const r = resumenMes(movs, mes)
  const lista = movs.filter((m) => !m.borrado && mesDe(m.fecha) === mes).sort((x, y) => y.fecha.localeCompare(x.fecha) || y.mod - x.mod)
  const esActual = mes === mesDe(hoy)
  const nombre = (q: Quien) => (q === 'ab' ? 'Los dos' : ajustes.nombres[q] || (q === 'a' ? 'Yo' : 'Pareja'))
  return (
    <div className="space-y-3">
      <header className="flex items-center justify-between gap-2 px-1">
        <button className="btn-suave w-11 !px-0 text-xl" onClick={() => setMes(sumarMes(mes, -1))} aria-label="Mes anterior">‹</button>
        <h1 className="text-lg font-extrabold first-letter:uppercase">{nombreMes(mes)}</h1>
        <button className="btn-suave w-11 !px-0 text-xl" disabled={esActual} onClick={() => setMes(sumarMes(mes, 1))} aria-label="Mes siguiente">›</button>
      </header>

      <section className="tarjeta" aria-label="Resumen del mes">
        <p className="tenue text-xs font-semibold uppercase tracking-wide">{r.ahorro >= 0 ? 'Os queda este mes' : 'Este mes falta'}</p>
        <p className={`text-4xl font-extrabold tabular-nums ${r.ahorro >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{euros(Math.abs(r.ahorro))}</p>
        {ajustes.objetivoMes > 0 && (
          <>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200 dark:bg-neutral-800">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, Math.max(0, (r.ahorro / ajustes.objetivoMes) * 100))}%` }} />
            </div>
            <p className="tenue mt-1 text-xs">Objetivo de ahorro del mes: {euros(ajustes.objetivoMes)}</p>
          </>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-stone-100 p-2 dark:bg-neutral-800">
            <p className="tenue text-[11px] font-semibold uppercase">Entra</p>
            <p className="text-lg font-bold tabular-nums">{euros(r.ingresos)}</p>
          </div>
          <div className="rounded-xl bg-stone-100 p-2 dark:bg-neutral-800">
            <p className="tenue text-[11px] font-semibold uppercase">Sale</p>
            <p className="text-lg font-bold tabular-nums">{euros(r.gastos)}</p>
          </div>
        </div>
      </section>

      {consejos(movs, ajustes, mes, hoy).map((c) => (
        <p key={c.texto} className={`rounded-2xl p-3 text-sm ${TONO[c.tono]}`} role="status"><span aria-hidden>{ICONO[c.tono]} </span>{c.texto}</p>
      ))}

      {r.porCategoria.length > 0 && (
        <section className="tarjeta" aria-label="En qué se va">
          <h2 className="font-bold">En qué se va</h2>
          <p className="tenue text-xs">Necesario: {euros(r.necesario)} · Recortable: {euros(r.recortable)}</p>
          <ul className="mt-2 space-y-2">
            {r.porCategoria.map((c) => {
              const cat = categoria(c.id)
              return (
                <li key={c.id}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span><span aria-hidden>{cat.icono} </span>{cat.nombre}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{euros(c.total)} <span className="tenue text-xs font-normal">{Math.round(c.parte * 100)} %</span></span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-200 dark:bg-neutral-800">
                    <div className={`h-full rounded-full ${cat.necesario ? 'bg-slate-500' : 'bg-amber-500'}`} style={{ width: `${c.parte * 100}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="tenue mt-2 text-[11px]"><span className="inline-block h-2 w-2 rounded-full bg-slate-500" /> necesario · <span className="inline-block h-2 w-2 rounded-full bg-amber-500" /> se puede recortar</p>
        </section>
      )}

      <section className="tarjeta" aria-label="Apuntes del mes">
        <h2 className="font-bold">Apuntes</h2>
        {lista.length === 0 ? (
          <p className="tenue mt-1 text-sm">Todavía no hay nada apuntado este mes. Pulsa el botón + de abajo.</p>
        ) : (
          <ul className="mt-1 divide-y divide-stone-200 dark:divide-neutral-800">
            {lista.map((m) => {
              const cat = categoria(m.categoria)
              return (
                <li key={m.id}>
                  <button className="flex min-h-12 w-full items-center gap-3 py-1.5 text-left" onClick={() => setEditando(m)} aria-label={`Corregir ${cat.nombre}, ${euros(m.importe, true)}`}>
                    <span className="text-xl" aria-hidden>{cat.icono}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{m.nota || cat.nombre}</span>
                      <span className="tenue block text-xs">{diaTexto(m.fecha)} · {nombre(m.quien)}{m.fijo ? ' · fijo' : ''}</span>
                    </span>
                    <span className={`shrink-0 font-bold tabular-nums ${m.tipo === 'ingreso' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>{m.tipo === 'ingreso' ? '+' : '−'}{euros(m.importe, true)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {editando && <HojaMovimiento ajustes={ajustes} mov={editando} quien={quien} onCerrar={() => setEditando(null)} />}
    </div>
  )
}
