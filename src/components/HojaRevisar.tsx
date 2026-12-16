import { ChevronDown, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Props } from '../ctx'
import { cambiarConfig, quitarMovs } from '../db'
import { eur, eurR, fechaCorta } from '../lib/fmt'
import { revisar } from '../lib/revisar'
import type { Mov } from '../types'
import { avisar, Hoja } from './ui'

/** La app se revisa: enseña lo que puede estar inflando las cifras y deja quitarlo */
export default function HojaRevisar({ d, ui }: Props) {
  // La hoja recibe los datos de cuando se abrió: lo que se quita aquí se descuenta a mano
  const [fuera, setFuera] = useState<Set<string>>(new Set())
  const [seguro, setSeguro] = useState('')
  const [ver, setVer] = useState('')
  const r = useMemo(() => revisar(d.cfg, d.movs.filter((m) => !fuera.has(m.id)), d.traspasos.filter((m) => !fuera.has(m.id))), [d, fuera])
  const quitar = async (clave: string, ids: string[], que: string) => {
    if (seguro !== clave) return setSeguro(clave)
    await quitarMovs(ids, que)
    setFuera((f) => new Set([...f, ...ids]))
    setSeguro('')
    avisar(ids.length === 1 ? 'Un movimiento quitado' : `${ids.length} movimientos quitados`)
  }
  const boton = (clave: string, ids: string[], texto: string, que: string) => (
    <button className={`mt-2 w-full rounded-[12px] py-2.5 text-[13.5px] font-semibold ${seguro === clave ? 'bg-baja text-white' : 'bg-baja/10 text-baja'}`} onClick={() => quitar(clave, ids, que)} data-quitar={clave}>{seguro === clave ? 'Toca otra vez para confirmar' : texto}</button>
  )
  const linea = (m: Mov, extra?: string) => (
    <div key={m.id} className="flex items-baseline justify-between gap-2 py-1 text-[13px]">
      <span className="min-w-0 flex-1 truncate text-tinta2">{fechaCorta(m.fecha)} {m.fecha.slice(2, 4)} · {m.concepto || m.categoria}{extra ? ` · ${extra}` : ''}</span>
      <b className={`num whitespace-nowrap ${m.tipo === 'ingreso' ? 'text-sube' : 'text-baja'}`}>{m.tipo === 'ingreso' ? '+' : '−'}{eur(m.importe)}</b>
    </div>
  )
  const caja = 'rounded-[18px] bg-white px-3.5 py-3'
  const titulo = (t: string, ok: boolean, sub: string) => (
    <div>
      <div className="flex items-center gap-2"><span className={`grid h-5 w-5 flex-none place-items-center rounded-full text-[12px] font-extrabold text-white ${ok ? 'bg-sube' : 'bg-aviso'}`}>{ok ? '✓' : '!'}</span><b className="text-[15px]">{t}</b></div>
      <p className="mt-1 text-[13px] leading-snug text-tinta2">{sub}</p>
    </div>
  )
  const [olvidado, setOlvidado] = useState(false)
  const reglas = olvidado ? 0 : Object.keys(d.cfg.reglasBanco ?? {}).length
  const olvidar = async () => {
    if (seguro !== 'reglas') return setSeguro('reglas')
    await cambiarConfig({ reglasBanco: {} })
    setOlvidado(true); setSeguro('')
    avisar('Olvidado: la próxima vez preguntará de nuevo')
  }
  const hora = (iso: string) => new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const nada = !r.repetidos.length && !r.movidos.length && !r.sueltos.length

  return (
    <Hoja titulo="Revisar los datos" onCerrar={ui.cerrar} alta>
      <div className="flex flex-col gap-3" data-revisar>
        <div className="rounded-[14px] bg-[#f2f5f6] px-3 py-2.5 text-[13.5px] leading-snug text-tinta2" data-revisar-resumen>
          Hay <b className="text-tinta">{r.n}</b> movimientos en {r.meses} {r.meses === 1 ? 'mes' : 'meses'}: gastos <b className="text-baja">{eurR(r.gastos)}</b> e ingresos <b className="text-sube">{eurR(r.ingresos)}</b>.
          {nada ? ' No he encontrado nada raro.' : <> Puede que sobren unos <b className="text-tinta">{eurR(r.sobraRepetidos + r.sobraMovidos)}</b> en gastos.</>} Aquí no se cambia nada hasta que toques un botón rojo, y todo se puede deshacer.
        </div>

        <div className={caja} data-rev-movidos>
          {titulo('Dinero movido entre cuentas', !r.movidos.length, r.movidos.length ? `${r.movidos.length === 1 ? 'Una vez' : r.movidos.length + ' veces'} sale un importe como gasto y entra el mismo como ingreso con pocos días de diferencia. Suele ser dinero vuestro que pasa de una cuenta a otra: cuenta dos veces y no es gasto ni ingreso. Suman ${eurR(r.sobraMovidos)}.` : 'No veo importes iguales que salgan de una cuenta y entren en otra.')}
          {r.movidos.length > 0 && (
            <>
              <button className="enlace mt-1.5 text-[13px]" onClick={() => setVer(ver === 'mov' ? '' : 'mov')}>{ver === 'mov' ? 'Ocultar' : 'Ver cuáles son'}</button>
              {ver === 'mov' && <div className="mt-1 max-h-[260px] overflow-y-auto rounded-[12px] bg-[#f2f5f6] px-3 py-1.5">{r.movidos.map((x) => <div key={x.sale.id} className="border-linea py-1 [&+&]:border-t">{linea(x.sale)}{linea(x.entra)}</div>)}</div>}
              {boton('mov', r.movidos.flatMap((x) => [x.sale.id, x.entra.id]), r.movidos.length === 1 ? 'Quitar ese gasto y ese ingreso' : `Quitar las ${r.movidos.length} parejas de gasto e ingreso`, 'quitar el dinero movido entre cuentas')}
            </>
          )}
        </div>

        {r.sueltos.length > 0 && (
          <div className={caja} data-rev-sueltos>
            {titulo('Transferencias a vuestro nombre', false, `${r.sueltos.length} movimientos llevan vuestro nombre y palabras como «transferencia». Si son dinero entre vuestras cuentas, sobran. Suman ${eurR(r.sueltos.reduce((a, m) => a + m.importe, 0))}.`)}
            <button className="enlace mt-1.5 text-[13px]" onClick={() => setVer(ver === 'sue' ? '' : 'sue')}>{ver === 'sue' ? 'Ocultar' : 'Ver cuáles son'}</button>
            {ver === 'sue' && <div className="mt-1 max-h-[260px] overflow-y-auto rounded-[12px] bg-[#f2f5f6] px-3 py-1.5">{r.sueltos.map((m) => linea(m))}</div>}
            {boton('sue', r.sueltos.map((m) => m.id), `Quitar esos ${r.sueltos.length}`, 'quitar las transferencias a vuestro nombre')}
          </div>
        )}

        <div className={caja} data-rev-repetidos>
          {titulo('Movimientos repetidos', !r.repetidos.length, r.repetidos.length ? `${r.repetidos.length === 1 ? 'Un movimiento está apuntado' : r.repetidos.length + ' movimientos están apuntados'} más de una vez (mismo día, mismo importe y mismo texto). Sobran ${eurR(r.sobraRepetidos)}.` : 'No hay ninguno apuntado dos veces.')}
          {r.repetidos.length > 0 && (
            <>
              <button className="enlace mt-1.5 text-[13px]" onClick={() => setVer(ver === 'rep' ? '' : 'rep')}>{ver === 'rep' ? 'Ocultar' : 'Ver cuáles son'}</button>
              {ver === 'rep' && <div className="mt-1 max-h-[260px] overflow-y-auto rounded-[12px] bg-[#f2f5f6] px-3 py-1.5">{r.repetidos.map((x) => linea(x.uno, `${x.sobran.length + 1} veces`))}</div>}
              {boton('rep', r.repetidos.flatMap((x) => x.sobran.map((m) => m.id)), 'Dejar solo uno de cada', 'quitar los repetidos')}
            </>
          )}
        </div>

        <div className={caja} data-rev-grandes>
          {titulo('Los importes más grandes', true, 'Si algún extracto se leyó mal, se nota aquí: un importe que no os suena o que parece el saldo de la cuenta en vez de un gasto. Toca uno para verlo o corregirlo.')}
          <div className="mt-1.5">{r.grandes.map((m) => <button key={m.id} className="block w-full text-left" onClick={() => ui.mov(m)}>{linea(m, m.categoria)}</button>)}</div>
        </div>

        <div className={caja} data-rev-cargas>
          <button className="flex w-full items-center gap-2 text-left" onClick={() => setVer(ver === 'cargas' ? '' : 'cargas')} aria-expanded={ver === 'cargas'} data-cargas-abrir>
            <span className="min-w-0 flex-1"><b className="block text-[15px]">Extractos subidos ({r.cargas.length})</b><span className="block text-[13px] leading-snug text-tinta2">{r.cargas.length ? 'Toca para verlos. Cada uno se puede borrar entero con la papelera.' : 'No hay ningún extracto subido.'}</span></span>
            {r.cargas.length > 0 && <ChevronDown size={22} className={`flex-none text-apagado transition-transform ${ver === 'cargas' ? 'rotate-180' : ''}`} />}
          </button>
          {ver === 'cargas' && r.cargas.map((c) => {
            const k = 'c' + c.cuando
            return (
              <div key={c.cuando} className="mt-2 flex items-center gap-2.5 rounded-[12px] bg-[#f2f5f6] px-3 py-2.5 text-[13px] leading-snug text-tinta2" data-carga>
                <span className="min-w-0 flex-1">
                  <b className="block text-tinta">Subido el {hora(c.cuando)}</b>
                  {c.n} movimientos, del {fechaCorta(c.desde)} {c.desde.slice(2, 4)} al {fechaCorta(c.hasta)} {c.hasta.slice(2, 4)}.<br />
                  Gastos <b className="text-baja">{eurR(c.gastos)}</b> · ingresos <b className="text-sube">{eurR(c.ingresos)}</b>{c.traspasos ? ` · ${c.traspasos} de dinero movido` : ''}
                </span>
                <button className={`grid h-11 flex-none place-items-center rounded-[12px] font-semibold ${seguro === k ? 'bg-baja px-3 text-[13px] text-white' : 'w-11 bg-baja/10 text-baja'}`} onClick={() => quitar(k, c.ids, `borrar el extracto de ${c.n} movimientos`)} aria-label="Borrar este extracto entero" data-quitar={k}>{seguro === k ? '¿Borrar?' : <Trash2 size={20} />}</button>
              </div>
            )
          })}
        </div>
        {reglas > 0 && (
          <div className={caja} data-rev-reglas>
            {titulo('Lo que la app aprendió de los extractos', true, `Recuerda dónde pusisteis ${reglas} comercios para no volver a preguntar. Si entonces elegisteis mal (por ejemplo, una transferencia como gasto), lo repetirá. Podéis hacer que lo olvide; no borra ningún movimiento.`)}
            <button className={`mt-2 w-full rounded-[12px] py-2.5 text-[13.5px] font-semibold ${seguro === 'reglas' ? 'bg-baja text-white' : 'bg-baja/10 text-baja'}`} onClick={olvidar} data-olvidar>{seguro === 'reglas' ? 'Toca otra vez para confirmar' : 'Olvidar lo aprendido'}</button>
          </div>
        )}
      </div>
    </Hoja>
  )
}
