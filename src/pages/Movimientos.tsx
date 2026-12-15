import { Search } from 'lucide-react'
import { useState } from 'react'
import { BarraMes, Cabecera, FilaMov } from '../components/filas'
import { Segmentos, Vacio } from '../components/ui'
import type { Props } from '../ctx'
import { delMes, ordenDesc, signo, suma } from '../lib/calc'
import { nombrePago } from '../lib/config'
import { diaLargo, eur, eurS, mesLargo } from '../lib/fmt'
import type { Mov } from '../types'

export default function Movimientos({ d, ui, q, setQ }: Props & { q: string; setQ: (s: string) => void }) {
  const [filtro, setFiltro] = useState<'todos' | 'gasto' | 'ingreso'>('todos')
  const vm = delMes(d.movs, ui.mesVista)
  const entra = suma(vm, 'ingreso'), sale = suma(vm, 'gasto'), bal = entra - sale
  const t = q.trim().toLowerCase()
  const [todosMeses, setTodosMeses] = useState(false)
  const enTodos = todosMeses && !!t
  const tr = filtro === 'todos' ? (enTodos ? d.traspasos : delMes(d.traspasos, ui.mesVista)) : []
  const lista = [...(enTodos ? d.movs : vm), ...tr]
    .filter((m) => (filtro === 'todos' || m.tipo === filtro) && (!t || `${m.concepto} ${m.categoria} ${m.quien} ${nombrePago(d.cfg, m.pago)} ${m.a ? nombrePago(d.cfg, m.a) : ''}`.toLowerCase().includes(t)))
    .sort(ordenDesc)
    .slice(0, 300)
  const dias = new Map<string, Mov[]>()
  for (const m of lista) dias.set(m.fecha, [...(dias.get(m.fecha) ?? []), m])
  return (
    <div className="flex flex-col gap-3.5">
      <Cabecera sobre="Todo lo que entra y sale" titulo="Movimientos" />
      <BarraMes ui={ui} />
      <div className="grid grid-cols-3 gap-2">
        <Total k="Ingresos" v={eurS(entra)} c="text-sube" />
        <Total k="Gastos" v={eurS(sale)} c="text-baja" />
        <Total k="Balance" v={(bal > 0 ? '+' : '') + eurS(bal)} c={bal >= 0 ? 'text-sube' : 'text-baja'} />
      </div>
      <div className="flex"><Segmentos etiqueta="Filtro" valor={filtro} onCambio={setFiltro} opciones={[{ valor: 'todos', texto: 'Todos' }, { valor: 'gasto', texto: 'Gastos' }, { valor: 'ingreso', texto: 'Ingresos' }]} /></div>
      <label className="flex items-center gap-2 rounded-2xl bg-white px-3.5 text-apagado">
        <Search size={20} />
        <input type="search" className="min-w-0 flex-1 bg-transparent py-3 text-tinta outline-none" placeholder="Buscar por concepto o categoría" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {t && (
        <button className={`-mt-1.5 self-start rounded-full border px-3 py-1.5 text-[13px] font-semibold ${todosMeses ? 'border-tinta bg-tinta text-white' : 'border-linea bg-white text-tinta2'}`} aria-pressed={todosMeses} onClick={() => setTodosMeses(!todosMeses)} data-todosmeses>{todosMeses ? '✓ Buscando en todos los meses' : 'Buscar en todos los meses'}</button>
      )}
      {(t || filtro !== 'todos') && lista.length > 0 && (
        <div className="-mb-1.5 flex justify-between px-1 text-[13px] font-semibold text-tinta2" data-filtrado>
          <span>{lista.length === 1 ? '1 movimiento' : `${lista.length} movimientos`}{t ? ` con «${q.trim()}»` : ''}</span>
          <span className="num">{(() => { const n = lista.reduce((a, m) => a + neto1(m), 0); return (n > 0 ? '+' : '') + eur(n).replace('-', '−') })()}</span>
        </div>
      )}
      {!lista.length ? (
        <div className="rounded-[22px] bg-white px-4 py-1"><Vacio>{vm.length || enTodos ? 'No hay movimientos con ese filtro.' : `No hay movimientos en ${mesLargo(ui.mesVista)}.`}</Vacio></div>
      ) : (
        [...dias.entries()].map(([dia, ms]) => {
          const neto = ms.reduce((a, m) => a + neto1(m), 0)
          return (
            <div key={dia}>
              <div className="flex justify-between px-1 pt-1 text-xs font-semibold text-apagado"><span>{diaLargo(dia, ui.hoy)}{enTodos && dia.slice(0, 4) !== ui.hoy.slice(0, 4) ? ' de ' + dia.slice(0, 4) : ''}</span><span className="num">{neto > 0 ? '+' : ''}{eur(neto)}</span></div>
              <div className="mt-1.5 rounded-[22px] bg-white px-4 py-1">{ms.map((m) => <FilaMov key={m.id} d={d} ui={ui} m={m} />)}</div>
            </div>
          )
        })
      )}
    </div>
  )
}
/** Un traspaso no es ni gasto ni ingreso: no entra en las sumas */
const neto1 = (m: Mov) => (m.tipo === 'traspaso' ? 0 : signo(m))
const Total = (p: { k: string; v: string; c: string }) => (
  <div className="rounded-2xl bg-white p-3"><div className="text-[11px] font-semibold text-apagado">{p.k}</div><div className={`num mt-0.5 whitespace-nowrap text-base font-extrabold tracking-tight ${p.c}`}>{p.v}</div></div>
)
