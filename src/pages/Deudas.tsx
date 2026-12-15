import { ChevronLeft, Plus } from 'lucide-react'
import { useState } from 'react'
import { Cabecera, Etiqueta, FilaMov, TituloTarjeta } from '../components/filas'
import { avisar, Barra, Hoja, HojaForm, Vacio } from '../components/ui'
import { quienUltimo, type Props } from '../ctx'
import { borrarDeuda, guardarDeuda, guardarMov } from '../db'
import { estadoDeudas, ordenDesc, type EstadoDeuda } from '../lib/calc'
import { aTexto, eur, eurR, fechaCorta, mesNombre, parseImporte } from '../lib/fmt'
import { finPorDeuda } from '../lib/vista'
import type { Deuda } from '../types'

export default function Deudas({ d, ui }: Props) {
  const ds = estadoDeudas(d.deudas, d.movs, ui.hoy)
  const fines = d.cfg.calendario?.length ? finPorDeuda(d.cfg, d.deudas, d.movs, ui.hoy) : new Map<string, string>()
  const deCuotas = new Set(d.deudas.flatMap((x) => x.cuotas ?? []))
  const pagos = d.movs.filter((m) => m.tipo === 'gasto' && (m.deuda || (m.fijo && deCuotas.has(m.fijo)))).sort(ordenDesc).slice(0, 8)
  const deudaPara = d.cfg.categorias.find((c) => c.rol === 'deudas')?.n ?? 'Deudas'

  const hojaPago = (x: EstadoDeuda) =>
    ui.hoja(
      <HojaForm
        titulo={x.nombre}
        intro={<>Debéis <b className="text-tinta">{eur(x.queda)}</b> de {eur(x.inicial)}.{x.nota ? ` ${x.nota}.` : ''}{x.cuotas?.length ? ' Baja sola cuando marcáis sus cuotas como pagadas en Presupuesto; si hacéis un pago extra, apuntadlo aquí.' : ''}</>}
        campos={[{ k: 'a', etiqueta: '¿Cuánto habéis pagado? (€)', tipo: 'importe' }, { k: 'ya', etiqueta: 'Ya estaba pagado antes de empezar (no cambia el saldo)', tipo: 'check' }]}
        inicial={{ a: '', ya: false }}
        textoGuardar="Apuntar pago"
        onGuardar={async (v) => {
          const a = parseImporte(v.a)
          if (!(a > 0)) return 'Escribe cuánto habéis pagado.'
          await guardarMov({ fecha: ui.hoy, tipo: 'gasto', importe: a, categoria: deudaPara, concepto: 'Pago a ' + x.nombre, quien: quienUltimo(d), pago: 'conjunta', deuda: x.id, noSaldo: !!v.ya }, d.cfg)
          avisar(x.queda - a > 0 ? 'Apuntado. Quedan ' + eur(x.queda - a) : '¡Deuda saldada!')
        }}
        secundario={{ texto: 'Cambiar los datos de esta deuda', accion: () => ui.hoja(<HojaDeuda d={d} ui={ui} deuda={d.deudas.find((y) => y.id === x.id)} />) }}
        onCerrar={ui.cerrar}
      />,
    )
  let puesto = 0
  return (
    <div className="flex flex-col gap-3.5">
      <button className="flex h-[38px] items-center gap-1 self-start rounded-xl bg-white pl-2 pr-3 text-sm font-semibold" onClick={() => ui.ir('inicio')}><ChevronLeft size={20} />Inicio</button>
      <Cabecera sobre="Lo que debéis y cuánto queda" titulo="Deudas" />
      <div className="rounded-3xl bg-gradient-to-br from-[#123b49] to-tinta p-5 text-white">
        <div className="text-[13px] text-[#b9cdd3]">Pendiente en total</div>
        <div className="num mb-2.5 mt-1 text-4xl font-extrabold tracking-tight" data-total>{eur(ds.queda)}</div>
        <Barra p={ds.ini ? ds.pagado / ds.ini : 0} color="#5be0b5" fondo="#ffffff1f" />
        <div className="mt-2 flex justify-between text-xs text-[#a9c2c9]"><span>Pagado {eurR(ds.pagado)} · <b className="text-white" data-pct-total>{pct(ds.pagado, ds.ini)}%</b></span><span>de {eurR(ds.ini)}</span></div>
      </div>
      {!ds.lista.length && <div className="rounded-[22px] bg-white"><Vacio>No hay deudas apuntadas.</Vacio></div>}
      {ds.lista.map((x) => {
        const hecha = x.queda <= 0
        if (!hecha && !x.auto) puesto++
        return (
          <div key={x.id} className={`flex cursor-pointer flex-col gap-2.5 rounded-[22px] bg-white p-4 ${hecha ? 'opacity-60' : ''}`} onClick={() => hojaPago(x)} data-deuda>
            <div className="flex items-center gap-3">
              <div className={`grid h-[30px] w-[30px] flex-none place-items-center rounded-[10px] text-[13px] font-extrabold ${!hecha && !x.auto && puesto === 1 ? 'bg-tinta text-white' : 'bg-tinta/10'}`}>{hecha ? '✓' : x.auto ? '↻' : puesto}</div>
              <div className="min-w-0 flex-1"><b className="block text-base">{x.nombre}</b><span className="text-xs text-apagado">{x.nota}</span></div>
              <div className="flex-none text-right"><b className={`num block text-lg font-extrabold tracking-tight ${hecha ? 'text-sube' : ''}`}>{hecha ? 'Saldada' : eur(x.queda)}</b><span className="text-[11px] font-semibold text-apagado">{hecha ? '' : 'pendiente'}</span></div>
            </div>
            <Barra p={x.inicial ? x.pagado / x.inicial : 0} color="#0f9f77" />
            <div className="flex items-center justify-between gap-2 text-xs text-apagado">
              <span><b className="text-sube" data-pct>{pct(x.pagado, x.inicial)}% pagado</b> · {eur(x.pagado)} de {eur(x.inicial)}{fines.has(x.id) && <span data-fin><br />Según el plan, saldada en <b className="text-tinta2">{mesNombre(fines.get(x.id)!)} de {fines.get(x.id)!.slice(0, 4)}</b></span>}</span>
              {hecha || x.auto ? (x.saldaEl && !hecha ? <Etiqueta>Se salda sola el {fechaCorta(x.saldaEl)}</Etiqueta> : null) : <span className="rounded-[9px] bg-tinta px-3 py-1.5 text-xs font-bold text-white">He pagado</span>}
            </div>
          </div>
        )
      })}
      <button className="btn-claro" onClick={() => ui.hoja(<HojaDeuda d={d} ui={ui} />)}><Plus size={20} />Añadir otra deuda</button>
      <div className="tarjeta">
        <TituloTarjeta>Últimos pagos de deudas</TituloTarjeta>
        {pagos.length ? pagos.map((m) => <FilaMov key={m.id} d={d} ui={ui} m={m} conFecha />) : <div className="pb-1.5 pt-1 text-sm text-apagado">Todavía no habéis apuntado pagos.</div>}
      </div>
      <p className="nota px-1">Toca una deuda para apuntar lo que habéis pagado: se resta de la deuda y del saldo. Los préstamos con cuota fija bajan solos cada vez que marcáis sus cuotas como pagadas en Presupuesto.</p>
    </div>
  )
}

function HojaDeuda({ d, ui, deuda }: Props & { deuda?: Deuda }) {
  const [nombre, setNombre] = useState(deuda?.nombre ?? '')
  const [inicial, setInicial] = useState(aTexto(deuda?.inicial))
  const [nota, setNota] = useState(deuda?.nota ?? '')
  const [orden, setOrden] = useState(String(deuda?.orden ?? d.deudas.reduce((a, x) => Math.max(a, x.orden), 0) + 1))
  const [cuotas, setCuotas] = useState<string[]>(deuda?.cuotas ?? [])
  const [error, setError] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const guardar = async () => {
    const ini = parseImporte(inicial)
    if (!nombre.trim()) return setError('Escribe a quién se le debe.')
    if (!(ini > 0)) return setError('Escribe cuánto se debe.')
    // Si baja con cuotas y es nueva, cuenta solo las cuotas desde hoy
    await guardarDeuda({ ...(deuda ?? {}), nombre: nombre.trim().slice(0, 40), inicial: ini, nota: nota.trim().slice(0, 80) || undefined, orden: Number(orden) || 99, cuotas: cuotas.length ? cuotas : undefined, desde: deuda?.desde ?? (cuotas.length ? ui.hoy : undefined) })
    avisar(deuda ? 'Deuda guardada' : 'Deuda añadida')
    ui.cerrar()
  }
  return (
    <Hoja titulo={deuda ? 'Cambiar deuda' : 'Nueva deuda'} onCerrar={ui.cerrar}>
      <div className="flex flex-col gap-3">
        <div><label className="etiqueta" htmlFor="dn">¿A quién?</label><input id="dn" className="campo" maxLength={40} value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
        <div><label className="etiqueta" htmlFor="di">{deuda ? 'Deuda total, sin descontar pagos (€)' : '¿Cuánto debéis? (€)'}</label><input id="di" className="campo num" inputMode="decimal" value={inicial} onChange={(e) => setInicial(e.target.value)} /></div>
        <div><label className="etiqueta" htmlFor="dt">Nota (opcional)</label><input id="dt" className="campo" maxLength={80} value={nota} onChange={(e) => setNota(e.target.value)} /></div>
        <div><label className="etiqueta" htmlFor="do">Orden de prioridad (1 = la primera que pagáis)</label><input id="do" className="campo num" inputMode="numeric" value={orden} onChange={(e) => setOrden(e.target.value.replace(/\D/g, ''))} /></div>
        {d.cfg.fijos.length > 0 && (
          <div>
            <div className="etiqueta">¿Baja sola con algún gasto fijo? (cuotas de un préstamo)</div>
            <div className="flex flex-wrap gap-1.5">
              {d.cfg.fijos.map((f) => {
                const on = cuotas.includes(f.id)
                return <button key={f.id} onClick={() => setCuotas(on ? cuotas.filter((x) => x !== f.id) : [...cuotas, f.id])} className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold ${on ? 'border-tinta bg-tinta text-white' : 'border-linea bg-white text-tinta2'}`}>{f.n}</button>
              })}
            </div>
          </div>
        )}
        <div className="min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
        <button className="btn-oscuro" onClick={guardar}>Guardar</button>
        {deuda && <button className="btn-peligro" onClick={async () => { if (!confirmar) return setConfirmar(true); await borrarDeuda(deuda.id); avisar('Deuda quitada'); ui.cerrar() }}>{confirmar ? 'Toca otra vez para confirmar' : 'Quitar esta deuda'}</button>}
      </div>
    </Hoja>
  )
}

/** Porcentaje pagado, sin llegar a 100 hasta que esté saldada del todo */
const pct = (pagado: number, total: number) => (total > 0 ? Math.max(0, Math.min(100, pagado >= total - 0.005 ? 100 : Math.floor((pagado / total) * 100))) : 0)
