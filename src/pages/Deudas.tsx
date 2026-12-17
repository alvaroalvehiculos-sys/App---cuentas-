import { Plus, TrendingDown } from 'lucide-react'
import { useState } from 'react'
import { Cabecera, Etiqueta, FilaMov, Plegable, TituloTarjeta } from '../components/filas'
import { avisar, Barra, Hoja, HojaForm, Vacio } from '../components/ui'
import { quienUltimo, type Props } from '../ctx'
import { borrarDeuda, guardarDeuda, guardarMov } from '../db'
import { estadoDeudas, ordenDesc, pasoBonito, type EstadoDeuda } from '../lib/calc'
import { aTexto, eur, eurR, fechaCorta, mesCorto, mesDe, mesNombre, moverMes, parseImporte } from '../lib/fmt'
import { finPorDeuda, ritmoDeudas, simularPlan } from '../lib/vista'
import type { Deuda, Mov } from '../types'
import { Tablero, type Pieza } from '../components/Tablero'

export default function Deudas({ d, ui }: Props) {
  const ds = estadoDeudas(d.deudas, d.movs, ui.hoy)
  const fines = d.cfg.calendario?.length ? finPorDeuda(d.cfg, d.deudas, d.movs, ui.hoy) : new Map<string, string>()
  const deCuotas = new Set(d.deudas.flatMap((x) => x.cuotas ?? []))
  const todos = d.movs.filter((m) => m.tipo === 'gasto' && (m.deuda || (m.fijo && deCuotas.has(m.fijo)))).sort(ordenDesc)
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
  // Números de las deudas: lo pagado este mes, este año y desde el principio
  const mes = mesDe(ui.hoy), anio = mes.slice(0, 4)
  const sumar = (l: Mov[]) => l.reduce((t, m) => t + m.importe, 0)
  const reales = todos.filter((m) => !m.noSaldo)
  const ingresos = d.movs.filter((m) => m.tipo === 'ingreso')
  const parte = (v: number, todo: number) => (todo > 0 ? `${Math.round((v / todo) * 100)}% de lo que ha entrado` : 'Sin ingresos apuntados')
  const porMes = new Map<string, number>()
  for (const m of reales) porMes.set(mesDe(m.fecha), (porMes.get(mesDe(m.fecha)) ?? 0) + m.importe)
  const esteMes = porMes.get(mes) ?? 0
  const delAnio = sumar(reales.filter((m) => m.fecha.startsWith(anio)))
  const primero = d.movs.reduce((x, m) => (mesDe(m.fecha) < x ? mesDe(m.fecha) : x), mes)
  const completos: string[] = []
  for (let k = moverMes(mes, -1); k >= primero && completos.length < 3; k = moverMes(k, -1)) completos.push(k)
  const media = completos.length ? completos.reduce((t, k) => t + (porMes.get(k) ?? 0), 0) / completos.length : 0
  const vsMedia = media > 0 ? esteMes - media : null
  const mejor = [...porMes.entries()].sort((x, y) => y[1] - x[1])[0]
  const meses = [5, 4, 3, 2, 1, 0].map((i) => moverMes(mes, -i)).map((m) => ({ m, v: porMes.get(m) ?? 0 }))
  const fin = d.cfg.calendario?.length ? simularPlan(d.cfg, d.deudas, d.movs, ui.hoy) : ritmoDeudas(d.deudas, d.movs, ui.hoy)?.fin ?? null
  const pendientes = ds.lista.filter((x) => x.queda > 0)
  const pTotal = ds.ini ? ds.pagado / ds.ini : 0
  const max = Math.max(...meses.map((x) => x.v), 0)
  const paso = pasoBonito(max / 3), tope = paso * 3 || 1
  const W = 320, H = 150, L = 38, B = 24, T = 8, cw = (W - L) / 6
  const y = (v: number) => T + (H - T - B) * (1 - v / tope)
  const elegir = () =>
    pendientes.length === 1 ? hojaPago(pendientes[0]) : ui.hoja(
      <Hoja titulo="¿Qué deuda habéis pagado?" onCerrar={ui.cerrar}>
        <div className="flex flex-col gap-2" data-elegir-deuda>
          {pendientes.map((x) => (
            <button key={x.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3.5 text-left" onClick={() => hojaPago(x)}>
              <b className="min-w-0 truncate text-[15px]">{x.nombre}</b><span className="num flex-none font-bold text-[#c62828]">{eur(x.queda)}</span>
            </button>
          ))}
        </div>
      </Hoja>,
    )
  let puesto = 0
  const piezas: Pieza[] = [
    { id: "d-total", titulo: "Lo que debéis", desc: "La tarjeta roja con todo lo que queda por pagar.", el: <>
      <div className="rounded-3xl bg-gradient-to-br from-[#d32f2f] to-[#5a0d0d] p-5 text-white" data-deudas-total>
        <div className="flex items-center gap-2 text-[13px] text-[#ffd0cc]"><TrendingDown size={18} />Debéis todavía</div>
        <div className="num mb-2.5 mt-1 text-[40px] font-extrabold leading-none tracking-tight" data-total>{eur(ds.queda)}</div>
        <Barra p={pTotal} color="#ffffff" fondo="#ffffff2e" alto={10} />
        <div className="mt-2 flex justify-between text-xs text-[#ffd0cc]"><span>Quitado <b className="text-white" data-pct-total>{pct(ds.pagado, ds.ini)}%</b> · {eurR(ds.pagado)}</span><span>de {eurR(ds.ini)}</span></div>
        {ds.lista.length > 0 && (ds.queda <= 0.005
          ? <div className="mt-3.5 rounded-2xl bg-white/10 px-3.5 py-3 text-[14.5px] font-bold">¡Cero deudas! Ya no debéis nada.</div>
          : <div className="mt-3.5 rounded-2xl bg-white/10 px-3.5 py-3 text-[14.5px] leading-snug" data-deudas-fin>{ds.siguiente ? <>La siguiente en caer: <b>{ds.siguiente.nombre}</b> (quedan {eurR(ds.siguiente.queda)}).</> : <>Lo que queda baja solo con sus cuotas.</>}{fin && <> A este ritmo, sin deudas en <b>{mesNombre(fin)} de {fin.slice(0, 4)}</b>.</>}</div>)}
      </div>
      </> },
    { id: "d-pagar", titulo: "Apuntar un pago", desc: "El botón para apuntar un pago a una deuda.", el: pendientes.length > 0 ? <button className="btn bg-[#c62828] text-white" onClick={elegir} data-pagar-deuda><Plus size={20} />Apuntar un pago</button> : null },
    { id: "d-lista", titulo: "Las deudas", desc: "Cada deuda con su barra de lo pagado.", el: <>
      {!ds.lista.length && <div className="rounded-[22px] bg-white"><Vacio>No hay deudas apuntadas.</Vacio></div>}
      {ds.lista.map((x) => {
        const hecha = x.queda <= 0
        if (!hecha && !x.auto) puesto++
        return (
          <div key={x.id} className={`flex cursor-pointer flex-col gap-2.5 rounded-[22px] bg-white p-4 ${hecha ? 'opacity-60' : ''}`} onClick={() => hojaPago(x)} data-deuda>
            <div className="flex items-center gap-3">
              <div className={`grid h-[30px] w-[30px] flex-none place-items-center rounded-[10px] text-[13px] font-extrabold ${hecha ? 'bg-sube/15 text-sube' : !x.auto && puesto === 1 ? 'bg-[#c62828] text-white' : 'bg-[#c62828]/10 text-[#c62828]'}`}>{hecha ? '✓' : x.auto ? '↻' : puesto}</div>
              <div className="min-w-0 flex-1"><b className="block text-base">{x.nombre}</b><span className="text-xs text-apagado">{x.nota}</span></div>
              <div className="flex-none text-right"><b className={`num block text-lg font-extrabold tracking-tight ${hecha ? 'text-sube' : 'text-[#c62828]'}`}>{hecha ? 'Saldada' : eur(x.queda)}</b><span className="text-[11px] font-semibold text-apagado">{hecha ? '' : 'pendiente'}</span></div>
            </div>
            <Barra p={x.inicial ? x.pagado / x.inicial : 0} color="#0f9f77" fondo={hecha ? '#e2efe9' : '#f6c9c4'} alto={10} />
            <div className="flex items-center justify-between gap-2 text-xs text-apagado">
              <span><b className={hecha ? 'text-sube' : 'text-tinta2'} data-pct>{pct(x.pagado, x.inicial)}% pagado</b> · {eur(x.pagado)} de {eur(x.inicial)}{fines.has(x.id) && <span data-fin><br />Según el plan, saldada en <b className="text-tinta2">{mesNombre(fines.get(x.id)!)} de {fines.get(x.id)!.slice(0, 4)}</b></span>}</span>
              {hecha || x.auto ? (x.saldaEl && !hecha ? <Etiqueta>Se salda sola el {fechaCorta(x.saldaEl)}</Etiqueta> : null) : <span className="rounded-[9px] bg-[#c62828] px-3 py-1.5 text-xs font-bold text-white">He pagado</span>}
            </div>
          </div>
        )
      })}
      {ds.lista.length > 0 && <p className="nota -mt-1 px-1">En cada barra, lo rojo es lo que todavía debéis y lo verde lo que ya habéis quitado.</p>}
      </> },
    { id: "d-ritmo", titulo: "Pagado mes a mes", desc: "La gráfica de lo pagado cada mes.", el: <>
      <div className="tarjeta" data-ritmo-deudas>
        <TituloTarjeta derecha={esteMes > 0 ? <span className="pildora bg-sube/10 text-sube">Este mes: {eurR(esteMes)}</span> : <span className="pildora bg-[#c62828]/10 text-[#c62828]">Este mes: aún nada</span>}>Pagado mes a mes</TituloTarjeta>
        {!max ? <Vacio>Cuando apuntéis pagos de deudas veréis aquí cuánto quitáis cada mes.</Vacio> : (
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Lo pagado a deudas en los últimos seis meses">
            {[0, 1, 2, 3].map((i) => {
              const v = paso * i, yy = y(v)
              return <g key={i}><line x1={L} x2={W} y1={yy} y2={yy} stroke="#e2eaec" /><text x={L - 6} y={yy + 3.5} textAnchor="end" fontSize="9.5" fill="#8a9ca4">{v >= 1000 ? (v / 1000).toLocaleString('es-ES') + 'k' : v}</text></g>
            })}
            {meses.map((x, i) => {
              const cx = L + cw * i + cw / 2, on = x.m === mes
              return (
                <g key={x.m}>
                  <rect x={cx - 11} y={y(x.v)} width="22" height={H - B - y(x.v)} rx="4" fill="#c62828" opacity={on ? 1 : 0.55} />
                  <text x={cx} y={H - 7} textAnchor="middle" fontSize="10.5" fontWeight={on ? 700 : 500} fill={on ? '#0d2b36' : '#8a9ca4'}>{mesCorto(x.m)}</text>
                </g>
              )
            })}
          </svg>
        )}
        {media > 0 && <p className="mt-2 text-[14px] leading-snug text-tinta2">{completos.length === 1 ? 'El mes pasado quitasteis' : 'De media quitáis'} <b className="num text-tinta">{eurR(media)}{completos.length > 1 ? ' al mes' : ''}</b> de deuda.</p>}
      </div>
      </> },
    { id: "d-datos", titulo: "En números", desc: "Lo pagado este mes, la media y el mejor mes.", el: <>
      <div className="tarjeta" data-deudas-datos>
        <TituloTarjeta>En números</TituloTarjeta>
        <div className="grid grid-cols-2 gap-2">
          <Dato k={`Pagado en ${mesNombre(mes)}`} v={eurR(esteMes)} n={parte(esteMes, sumar(ingresos.filter((m) => mesDe(m.fecha) === mes)))} />
          <Dato k={`Pagado en ${anio}`} v={eurR(delAnio)} n={parte(delAnio, sumar(ingresos.filter((m) => m.fecha.startsWith(anio))))} />
          <Dato k="De media al mes" v={media > 0 ? eurR(media) : '—'} n={vsMedia == null ? 'Hace falta un mes entero' : Math.abs(vsMedia) < 0.5 ? 'Este mes vais igual que la media' : vsMedia >= 0 ? `Este mes vais ${eurR(vsMedia)} por encima` : `Este mes faltan ${eurR(-vsMedia)} para igualarla`} />
          <Dato k="Mejor mes" v={mejor ? eurR(mejor[1]) : '—'} n={mejor ? `${mesNombre(mejor[0])} de ${mejor[0].slice(0, 4)}` : 'Todavía ninguno'} />
        </div>
        <p className="mt-3 text-[14px] leading-snug text-tinta2">Deudas vivas: <b className="num text-tinta">{pendientes.length}</b> de {ds.lista.length}. Ya habéis quitado <b className="num text-tinta">{eurR(ds.pagado)}</b> y quedan <b className="num text-[#c62828]">{eurR(ds.queda)}</b>.</p>
      </div>
      </> },
    { id: "d-movs", titulo: "Últimos pagos", desc: "Lo último que habéis pagado de deudas.", el: <>
      <Plegable id="d-movs" titulo="Últimos pagos de deudas" resumen={todos.length ? `El último: ${eur(todos[0].importe)}` : 'Todavía ninguno'}>
        {todos.length ? todos.slice(0, 30).map((m) => <FilaMov key={m.id} d={d} ui={ui} m={m} conFecha />) : <div className="pb-1.5 pt-1 text-sm text-apagado">Todavía no habéis apuntado pagos.</div>}
      </Plegable>
      </> },
    { id: "d-anadir", titulo: "Añadir otra deuda", desc: "El botón para añadir una deuda nueva.", el: <>
      <button className="btn-claro" onClick={() => ui.hoja(<HojaDeuda d={d} ui={ui} />)}><Plus size={20} />Añadir otra deuda</button>
      </> },
  ]

  return (
    <div className="flex flex-col gap-3.5">
      <Cabecera sobre="Lo que debéis y cuánto queda" titulo="Deudas" />
      <Tablero pagina="deudas" d={d} ui={ui} piezas={piezas} />
      <p className="nota px-1">Toca una deuda para apuntar lo que habéis pagado: se resta de la deuda y del saldo. Los préstamos con cuota fija bajan solos cada vez que marcáis sus cuotas como pagadas en Presupuesto.</p>
    </div>
  )
}

function Dato({ k, v, n }: { k: string; v: string; n: string }) {
  return <div className="rounded-[14px] bg-[#fdecea] px-3 py-2.5"><div className="text-xs font-semibold text-tinta2">{k}</div><b className="num mt-0.5 block text-[20px] font-extrabold tracking-tight text-[#c62828]">{v}</b><div className="text-[11.5px] leading-snug text-tinta2">{n}</div></div>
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
