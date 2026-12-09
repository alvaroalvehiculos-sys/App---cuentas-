import { useState } from 'react'
import { borrarMov, guardarMov } from '../db'
import { CATEGORIAS } from '../lib/categorias'
import { hoyISO } from '../lib/cuentas'
import type { Ajustes, Movimiento, Quien, Tipo } from '../types'
import { avisar, CampoNumero, Hoja, Segmentos } from './ui'

export const opcionesQuien = (aj: Ajustes): { valor: Quien; texto: string }[] => [
  { valor: 'a', texto: aj.nombres.a || 'Yo' },
  { valor: 'b', texto: aj.nombres.b || 'Pareja' },
  { valor: 'ab', texto: 'Los dos' },
]

/** Elegir categoría: botones grandes con icono, para acertar de un toque */
export function SelectorCategoria({ tipo, valor, onCambio }: { tipo: Tipo; valor: string; onCambio: (id: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {CATEGORIAS.filter((c) => c.tipo === tipo).map((c) => (
        <button
          key={c.id}
          aria-pressed={valor === c.id}
          onClick={() => onCambio(c.id)}
          className={`flex min-h-11 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[13px] font-medium leading-tight transition ${
            valor === c.id ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60' : 'border-stone-300 dark:border-neutral-700'
          }`}
        >
          <span className="text-lg" aria-hidden>{c.icono}</span>
          {c.nombre}
        </button>
      ))}
    </div>
  )
}

/** Apuntar o corregir un gasto o un ingreso */
export default function HojaMovimiento({ ajustes, mov, quien, onCerrar }: { ajustes: Ajustes; mov?: Movimiento; quien: Quien; onCerrar: () => void }) {
  const [tipo, setTipo] = useState<Tipo>(mov?.tipo ?? 'gasto')
  const [importe, setImporte] = useState<number | undefined>(mov?.importe)
  const [cat, setCat] = useState(mov?.categoria ?? '')
  const [fecha, setFecha] = useState(mov?.fecha ?? hoyISO())
  const [nota, setNota] = useState(mov?.nota ?? '')
  const [de, setDe] = useState<Quien>(mov?.quien ?? quien)
  const listo = (importe ?? 0) > 0 && !!cat && !!fecha
  return (
    <Hoja titulo={mov ? 'Corregir apunte' : 'Apuntar'} onCerrar={onCerrar}>
      <Segmentos etiqueta="Tipo" valor={tipo} onCambio={(t) => { setTipo(t); setCat('') }} opciones={[{ valor: 'gasto', texto: 'Gasto' }, { valor: 'ingreso', texto: 'Ingreso' }]} />
      <label className="etiqueta mt-3" htmlFor="importe">¿Cuánto? (€)</label>
      <CampoNumero id="importe" valor={importe} onCambio={setImporte} placeholder="0,00" max={1000000} className="campo !min-h-14 text-2xl font-bold" />
      <span className="etiqueta mt-3">¿En qué?</span>
      <SelectorCategoria tipo={tipo} valor={cat} onCambio={setCat} />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div>
          <label className="etiqueta" htmlFor="fecha">Día</label>
          <input id="fecha" type="date" className="campo" value={fecha} max={hoyISO()} onChange={(e) => setFecha(e.target.value)} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="nota">Nota (opcional)</label>
          <input id="nota" className="campo" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Mercadona, cena…" />
        </div>
      </div>
      <span className="etiqueta mt-3">¿De quién?</span>
      <Segmentos etiqueta="De quién" valor={de} onCambio={setDe} opciones={opcionesQuien(ajustes)} />
      <button
        className="btn-primario mt-4 !min-h-12 w-full text-base"
        disabled={!listo}
        onClick={async () => {
          await guardarMov({ id: mov?.id, tipo, importe: importe!, categoria: cat, fecha, nota: nota.trim() || undefined, quien: de, fijo: mov?.fijo })
          onCerrar()
          avisar(mov ? 'Corregido' : tipo === 'gasto' ? 'Gasto apuntado' : 'Ingreso apuntado')
        }}
      >
        {mov ? 'Guardar cambios' : 'Apuntar'}
      </button>
      {mov && (
        <button className="btn-peligro mt-2 w-full" onClick={async () => { await borrarMov(mov.id); onCerrar(); avisar('Borrado') }}>Borrar este apunte</button>
      )}
    </Hoja>
  )
}
