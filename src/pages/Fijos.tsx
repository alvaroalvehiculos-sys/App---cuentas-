import { useState } from 'react'
import { opcionesQuien, SelectorCategoria } from '../components/HojaMovimiento'
import { avisar, CampoNumero, Hoja, Segmentos } from '../components/ui'
import { borrarFijo, guardarFijo } from '../db'
import { categoria } from '../lib/categorias'
import { euros } from '../lib/cuentas'
import type { Ajustes, Fijo, Quien, Tipo } from '../types'

export default function Fijos({ fijos, ajustes, quien }: { fijos: Fijo[]; ajustes: Ajustes; quien: Quien }) {
  const [editando, setEditando] = useState<Fijo | 'nuevo' | null>(null)
  const vivos = fijos.filter((f) => !f.borrado).sort((x, y) => x.dia - y.dia)
  const total = (t: Tipo) => vivos.filter((f) => f.activo && f.tipo === t).reduce((s, f) => s + f.importe, 0)
  return (
    <div className="space-y-3">
      <h1 className="px-1 text-lg font-extrabold">Fijos del mes</h1>
      <p className="tenue px-1 text-sm">Lo que se repite cada mes (hipoteca, luz, nómina, gimnasio…). Se apunta solo cuando llega su día.</p>
      <section className="tarjeta">
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-stone-100 p-2 dark:bg-neutral-800"><p className="tenue text-[11px] font-semibold uppercase">Entra fijo</p><p className="text-lg font-bold tabular-nums">{euros(total('ingreso'))}</p></div>
          <div className="rounded-xl bg-stone-100 p-2 dark:bg-neutral-800"><p className="tenue text-[11px] font-semibold uppercase">Sale fijo</p><p className="text-lg font-bold tabular-nums">{euros(total('gasto'))}</p></div>
        </div>
        {vivos.length === 0 ? (
          <p className="tenue mt-3 text-sm">Aún no hay ninguno. Empieza por la nómina y la hipoteca o el alquiler.</p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-200 dark:divide-neutral-800">
            {vivos.map((f) => (
              <li key={f.id}>
                <button className={`flex min-h-12 w-full items-center gap-3 py-1.5 text-left ${f.activo ? '' : 'opacity-50'}`} onClick={() => setEditando(f)}>
                  <span className="text-xl" aria-hidden>{categoria(f.categoria).icono}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{f.nombre}</span>
                    <span className="tenue block text-xs">Día {f.dia} de cada mes{f.activo ? '' : ' · en pausa'}</span>
                  </span>
                  <span className={`shrink-0 font-bold tabular-nums ${f.tipo === 'ingreso' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>{f.tipo === 'ingreso' ? '+' : '−'}{euros(f.importe, true)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button className="btn-primario mt-3 w-full" onClick={() => setEditando('nuevo')}>+ Añadir un fijo</button>
      </section>
      {editando && <HojaFijo fijo={editando === 'nuevo' ? undefined : editando} ajustes={ajustes} quien={quien} onCerrar={() => setEditando(null)} />}
    </div>
  )
}

function HojaFijo({ fijo, ajustes, quien, onCerrar }: { fijo?: Fijo; ajustes: Ajustes; quien: Quien; onCerrar: () => void }) {
  const [tipo, setTipo] = useState<Tipo>(fijo?.tipo ?? 'gasto')
  const [nombre, setNombre] = useState(fijo?.nombre ?? '')
  const [importe, setImporte] = useState<number | undefined>(fijo?.importe)
  const [cat, setCat] = useState(fijo?.categoria ?? '')
  const [dia, setDia] = useState<number | undefined>(fijo?.dia ?? 1)
  const [de, setDe] = useState<Quien>(fijo?.quien ?? quien)
  const [activo, setActivo] = useState(fijo?.activo ?? true)
  const listo = nombre.trim() && (importe ?? 0) > 0 && cat && (dia ?? 0) >= 1 && (dia ?? 0) <= 28
  return (
    <Hoja titulo={fijo ? 'Cambiar fijo' : 'Nuevo fijo'} onCerrar={onCerrar}>
      <Segmentos etiqueta="Tipo" valor={tipo} onCambio={(t) => { setTipo(t); setCat('') }} opciones={[{ valor: 'gasto', texto: 'Gasto' }, { valor: 'ingreso', texto: 'Ingreso' }]} />
      <label className="etiqueta mt-3" htmlFor="fijo-nombre">Nombre</label>
      <input id="fijo-nombre" className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Hipoteca, nómina, gimnasio…" />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div><label className="etiqueta" htmlFor="fijo-importe">Importe (€)</label><CampoNumero id="fijo-importe" valor={importe} onCambio={setImporte} placeholder="0,00" max={1000000} /></div>
        <div><label className="etiqueta" htmlFor="fijo-dia">Día del mes (1–28)</label><CampoNumero id="fijo-dia" valor={dia} onCambio={setDia} max={28} /></div>
      </div>
      <span className="etiqueta mt-3">Categoría</span>
      <SelectorCategoria tipo={tipo} valor={cat} onCambio={setCat} />
      <span className="etiqueta mt-3">¿De quién?</span>
      <Segmentos etiqueta="De quién" valor={de} onCambio={setDe} opciones={opcionesQuien(ajustes)} />
      {fijo && (
        <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={activo} onChange={(e) => setActivo(e.target.checked)} /> Activo (si lo desmarcas, deja de apuntarse)</label>
      )}
      <button
        className="btn-primario mt-4 w-full"
        disabled={!listo}
        onClick={async () => {
          await guardarFijo({ id: fijo?.id, nombre: nombre.trim(), tipo, importe: importe!, categoria: cat, dia: Math.round(dia!), quien: de, activo })
          onCerrar()
          avisar('Fijo guardado')
        }}
      >
        Guardar
      </button>
      {fijo && <button className="btn-peligro mt-2 w-full" onClick={async () => { await borrarFijo(fijo.id); onCerrar(); avisar('Fijo borrado. Lo ya apuntado se queda') }}>Borrar este fijo</button>}
    </Hoja>
  )
}
