import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Cabecera, Plegable, TituloTarjeta } from '../components/filas'
import { avisar, Barra, Hoja, HojaForm, Vacio } from '../components/ui'
import type { Props } from '../ctx'
import { cambiarConfig } from '../db'
import { estadoDeudas, planDeudas, saldoCuenta } from '../lib/calc'
import { aTexto, cap, eurR, mesDe, mesLargo, mesNombre, parseImporte } from '../lib/fmt'
import { mesesEntre, ritmoDeudas, simularPlan } from '../lib/vista'
import type { Hito, MesPlan } from '../types'
import { Tablero, type Pieza } from '../components/Tablero'

export default function Plan({ d, ui }: Props) {
  const { cfg } = d
  const ds = estadoDeudas(d.deudas, d.movs, ui.hoy)
  const pct = ds.ini ? Math.min(1, ds.pagado / ds.ini) : 0
  const mes = mesDe(ui.hoy)
  const hitos = [...cfg.hitos].sort((a, b) => a.m.localeCompare(b.m))
  const hecho = (h: Hito) => { const x = ds.lista.find((y) => y.id === h.d); return h.d && x ? x.queda <= 0.005 : h.m < mes }
  const siguiente = hitos.find((h) => !hecho(h))
  const ahorro = cfg.fijos.filter((f) => cfg.categorias.find((c) => c.n === f.cat)?.rol === 'ahorro').reduce((a, f) => a + f.a, 0)
  const diario = cfg.categorias.filter((c) => c.tipo === 'gasto' && c.d && (c.b ?? 0) > 0)

  const pd = planDeudas(cfg, d.deudas, d.movs, ui.hoy)
  const [todos, setTodos] = useState(false)
  const ritmo = ritmoDeudas(d.deudas, d.movs, ui.hoy)
  const base = simularPlan(cfg, d.deudas, d.movs, ui.hoy)
  const [extra, setExtra] = useState(100)
  const conExtra = base ? simularPlan(cfg, d.deudas, d.movs, ui.hoy, extra) : null
  const gana = base && conExtra ? mesesEntre(conExtra, base) : 0
  const difRitmo = base && ritmo?.fin ? mesesEntre(base, ritmo.fin) : null
  const nMeses = (n: number) => (n === 1 ? '1 mes' : `${n} meses`)
  const cuentaAhorro = cfg.cuentas.find((c) => c.tipo === 'ahorro')
  const ahorroReal = cuentaAhorro ? saldoCuenta(cfg, d.movs, cuentaAhorro.id) : null
  const visibles = pd ? (todos ? pd.meses : pd.meses.filter((m) => m.m >= mes).slice(0, 4)) : []
  const hojaMes = (m?: MesPlan) => ui.hoja(<HojaMesPlan d={d} ui={ui} mesPlan={m} />)

  const hojaMeta = () =>
    ui.hoja(
      <HojaForm
        titulo="La meta"
        campos={[{ k: 't', etiqueta: 'Vuestra meta', tipo: 'texto', ayuda: 'Por ejemplo: «Sin deudas en junio de 2028».' }, { k: 's', etiqueta: 'Y después… (opcional)', tipo: 'texto' }]}
        inicial={{ t: cfg.planTitulo ?? '', s: cfg.planSub ?? '' }}
        onGuardar={async (v) => { await cambiarConfig({ planTitulo: String(v.t).trim() || undefined, planSub: String(v.s).trim() || undefined }); avisar('Meta guardada') }}
        onCerrar={ui.cerrar}
      />,
    )
  const hojaHito = (h?: Hito) =>
    ui.hoja(
      <HojaForm
        titulo={h ? 'Cambiar hito' : 'Nuevo hito'}
        campos={[
          { k: 'm', etiqueta: 'Mes', tipo: 'mes' },
          { k: 't', etiqueta: 'Qué pasa ese mes', tipo: 'texto' },
          { k: 'x', etiqueta: 'Detalle (opcional)', tipo: 'texto' },
          { k: 'd', etiqueta: 'Se cumple al saldar…', tipo: 'select', opciones: [{ v: '', t: 'Nada: se cumple al pasar el mes' }, ...d.deudas.map((x) => ({ v: x.id, t: x.nombre }))] },
        ]}
        inicial={{ m: h?.m ?? mes, t: h?.t ?? '', x: h?.x ?? '', d: h?.d ?? '' }}
        onGuardar={async (v) => {
          if (!/^\d{4}-\d{2}$/.test(String(v.m))) return 'Elige el mes.'
          if (!String(v.t).trim()) return 'Escribe qué pasa ese mes.'
          const n: Hito = { m: String(v.m), t: String(v.t).trim(), x: String(v.x).trim() || undefined, d: String(v.d) || undefined }
          await cambiarConfig((c) => ({ hitos: [...c.hitos.filter((y) => y !== h && !(h && y.m === h.m && y.t === h.t)), n] }))
          avisar('Hito guardado')
        }}
        onBorrar={h ? async () => { await cambiarConfig((c) => ({ hitos: c.hitos.filter((y) => !(y.m === h.m && y.t === h.t)) })) } : undefined}
        textoBorrar="Quitar este hito"
        onCerrar={ui.cerrar}
      />,
    )
  const hojaReglas = () =>
    ui.hoja(
      <HojaForm
        titulo="Las reglas"
        intro="Una regla en cada línea."
        campos={[{ k: 'r', etiqueta: 'Vuestras reglas', tipo: 'area' }]}
        inicial={{ r: cfg.reglas.join('\n') }}
        onGuardar={async (v) => { await cambiarConfig({ reglas: String(v.r).split('\n').map((s) => s.trim()).filter(Boolean) }); avisar('Reglas guardadas') }}
        onCerrar={ui.cerrar}
      />,
    )

  const piezas: Pieza[] = [
    { id: "pl-meta", titulo: "La meta", desc: "La meta del plan y lo que queda por pagar.", el: <>
      <button className="rounded-[22px] bg-gradient-to-br from-tinta to-[#134b5c] p-[18px] text-left text-white" onClick={hojaMeta}>
        <div className="text-[12.5px] font-semibold text-[#9fc0c9]">La meta</div>
        <div className="mb-0.5 mt-1 text-2xl font-extrabold tracking-tight">{cfg.planTitulo || 'Toca para escribir vuestra meta'}</div>
        {cfg.planSub && <div className="text-[13px] text-[#cfe1e5]">{cfg.planSub}</div>}
        <div className="mb-2 mt-3.5 h-2.5 overflow-hidden rounded-md bg-white/10"><i className="block h-full rounded-md bg-[#5be0b5]" style={{ width: `${pct * 100}%` }} /></div>
        <div className="flex justify-between text-[12.5px] text-[#cfe1e5]"><span>Pagado <b className="text-white">{eurR(ds.pagado)}</b></span><span>Queda <b className="text-white">{eurR(ds.queda)}</b></span></div>
      </button>
      </> },
    { id: "pl-mes", titulo: "Este mes según el plan", desc: "Lo que toca pagar este mes según el plan.", el: pd ? (
        <div className="tarjeta" data-estemes>
          <TituloTarjeta derecha={<span className={`pildora ${pd.atrasado ? 'bg-aviso/10 text-aviso' : 'bg-sube/10 text-sube'}`}>{pd.atrasado ? `${eurR(-pd.diferencia)} por detrás` : pd.diferencia > 0.005 ? `${eurR(pd.diferencia)} por delante` : pd.faltaTotal <= 0 && pd.toca.length ? 'Mes cumplido' : 'Al día'}</span>}>{cap(mesNombre(mes))} según el plan</TituloTarjeta>
          {!pd.toca.length && <p className="text-sm leading-snug text-tinta2">{pd.actual?.nota || 'Este mes el plan no tiene pagos de deuda.'}</p>}
          {pd.toca.map((x) => {
            const total = Math.max(x.esteMes, x.falta), hecho = total - x.falta
            return (
              <button key={x.id} className="block w-full border-linea py-2.5 text-left [&+&]:border-t" onClick={() => ui.ir('deudas')}>
                <div className="flex justify-between gap-2 text-[15px] font-semibold"><span>{x.nombre}</span><span className="num whitespace-nowrap">{x.falta > 0 ? `faltan ${eurR(x.falta)}` : <span className="text-sube">Hecho ✓</span>}</span></div>
                <div className="mt-1.5"><Barra p={total ? hecho / total : 1} color="#0f9f77" /></div>
                <div className="mt-1.5 text-xs text-apagado">Este mes tocan {eurR(x.esteMes)}{x.atraso > 0 ? ` + ${eurR(x.atraso)} que quedaron de antes` : ''} · pagado {eurR(hecho)}</div>
              </button>
            )
          })}
          {pd.toca.length > 0 && pd.actual?.nota && <p className="nota mt-2">{pd.actual.nota}</p>}
          {(pd.actual?.sobra != null || pd.actual?.ahorro != null) && (
            <div className="mt-2 flex flex-col gap-1.5 rounded-[14px] bg-[#f2f5f6] px-3 py-2.5 text-[13px] text-tinta2">
              {pd.actual?.sobra != null && <div className="flex justify-between gap-2"><span>Según el plan, este mes sobran</span><b className="text-tinta">{eurR(pd.actual.sobra)}</b></div>}
              {pd.actual?.ahorro != null && <div className="flex justify-between gap-2"><span>Ahorro previsto a fin de mes</span><b className="text-tinta">{eurR(pd.actual.ahorro)}{ahorroReal != null ? ` · hay ${eurR(ahorroReal)}` : ''}</b></div>}
            </div>
          )}
        </div>
      ) : null },
    { id: "pl-ritmo", titulo: "Cómo vais de verdad", desc: "El ritmo real y qué pasa si ponéis más cada mes.", el: (base || (ritmo && ritmo.media > 0)) ? (
        <Plegable id="p-vivo" titulo="Cómo vais de verdad" derecha={difRitmo != null && ritmo!.media > 0 ? <span className={`pildora ${difRitmo > 0 ? 'bg-aviso/10 text-aviso' : 'bg-sube/10 text-sube'}`}>{difRitmo > 0 ? `${nMeses(difRitmo)} más tarde` : difRitmo < 0 ? `${nMeses(-difRitmo)} antes` : 'Como el plan'}</span> : undefined} resumen={ritmo && ritmo.media > 0 ? <>Pagáis unos {eurR(ritmo.media)} al mes{ritmo.fin && ritmo.queda > 0 ? <> · acabáis en {mesNombre(ritmo.fin)} de {ritmo.fin.slice(0, 4)}</> : ''}</> : 'Probad qué pasa si ponéis más cada mes'}>
          {ritmo && ritmo.media > 0 ? (
            <p className="text-[15px] leading-snug text-tinta2" data-ritmo>
              {ritmo.n === 1 ? 'El mes pasado pagasteis' : `En los últimos ${ritmo.n} meses habéis pagado de media`} <b className="num text-tinta">{eurR(ritmo.media)}{ritmo.n > 1 ? ' al mes' : ''}</b> de deuda.
              {ritmo.fin && ritmo.queda > 0 && <> A ese ritmo, acabáis en <b className="text-tinta">{mesNombre(ritmo.fin)} de {ritmo.fin.slice(0, 4)}</b>.</>}
            </p>
          ) : (
            <p className="text-sm leading-snug text-tinta2">Cuando llevéis un mes entero apuntando pagos de deuda, aquí veréis a qué ritmo vais de verdad.</p>
          )}
          {base && (
            <div className="mt-3 border-t border-linea pt-3" data-simula>
              <div className="text-[15px] font-bold">¿Y si ponéis más cada mes?</div>
              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {[50, 100, 200, 300].map((x) => (
                  <button key={x} className={`num min-h-11 rounded-[13px] text-[14.5px] font-bold ${x === extra ? 'bg-tinta text-white' : 'bg-[#eef3f4] text-tinta'}`} aria-pressed={x === extra} onClick={() => setExtra(x)}>+{x} €</button>
                ))}
              </div>
              <div className="mt-3 flex flex-col gap-1.5 rounded-[14px] bg-[#f2f5f6] px-3 py-2.5 text-[13.5px] text-tinta2">
                <div className="flex justify-between gap-2"><span>Con el plan tal cual</span><b className="whitespace-nowrap text-tinta">{mesLargo(base).toLowerCase()}</b></div>
                {conExtra && <div className="flex justify-between gap-2"><span>Con {extra} € más al mes</span><b className="whitespace-nowrap text-tinta">{mesLargo(conExtra).toLowerCase()}</b></div>}
                {conExtra && <div className="border-t border-linea pt-1.5 text-sm">{gana > 0 ? <b className="text-sube">Acabaríais {nMeses(gana)} antes.</b> : 'Con esa cantidad acabaríais el mismo mes.'}</div>}
              </div>
              <p className="nota mt-2">Sigue el mes a mes del plan y manda el dinero de más a la primera deuda de la lista. No cuenta intereses ni los préstamos que bajan solos con su cuota.</p>
            </div>
          )}
        </Plegable>
      ) : null },
    { id: "pl-mesames", titulo: "Mes a mes", desc: "El calendario de pagos de cada mes.", el: <>
      <div className="tarjeta" data-mesames>
        <TituloTarjeta derecha={<button className="enlace flex items-center gap-1" onClick={() => hojaMes()}><Plus size={16} />Añadir mes</button>}>Mes a mes</TituloTarjeta>
        {!pd && <Vacio>Poned aquí el calendario del plan: qué deuda se paga cada mes y cuánto. La app os dirá si vais al día.</Vacio>}
        {visibles.map((m) => (
          <button key={m.m} className="flex w-full items-start gap-3 border-linea py-2.5 text-left [&+&]:border-t" onClick={() => hojaMes(cfg.calendario?.find((c) => c.m === m.m))}>
            <span className={`mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-full text-xs font-extrabold text-white ${m.cumplido ? 'bg-sube' : m.m === mes ? 'border-[3px] border-sube bg-white' : m.pasado ? 'bg-aviso' : 'bg-[#e3eaec]'}`}>{m.cumplido ? '✓' : m.pasado ? '!' : ''}</span>
            <span className="min-w-0 flex-1">
              <span className={`block text-xs font-bold uppercase tracking-wider ${m.m === mes ? 'text-sube' : 'text-apagado'}`}>{mesLargo(m.m)}</span>
              <span className="mt-px block text-[14.5px] font-semibold leading-snug">{m.pagos.length ? m.pagos.map((p) => `${p.nombre} ${eurR(p.a)}`).join(' · ') : m.nota || 'Sin pagos de deuda'}</span>
              <span className="mt-0.5 block text-xs text-apagado">{[m.pagos.length ? `quedarán ${eurR(m.quedaPrevista)}` : null, m.ahorro != null ? `ahorro ${eurR(m.ahorro)}` : null, m.pagos.length && m.nota ? m.nota : null].filter(Boolean).join(' · ')}</span>
            </span>
          </button>
        ))}
        {pd && pd.meses.length > visibles.length && <button className="btn-gris mt-2 !min-h-11" onClick={() => setTodos(true)}>Ver los {pd.meses.length} meses</button>}
        {pd && todos && <button className="btn-gris mt-2 !min-h-11" onClick={() => setTodos(false)}>Ver solo los próximos</button>}
      </div>
      </> },
    { id: "pl-hitos", titulo: "Hitos", desc: "Las metas del camino.", el: <>
      <Plegable id="p-hitos" titulo="Hitos" derecha={<button className="enlace flex items-center gap-1" onClick={() => hojaHito()}><Plus size={16} />Añadir</button>} resumen={siguiente ? <>Lo siguiente: <b className="text-tinta">{siguiente.t}</b> · {mesLargo(siguiente.m).toLowerCase()}</> : hitos.length ? 'Todos cumplidos' : 'Los pasos del plan'}>
        {!hitos.length && <Vacio>Poned aquí los pasos del plan: «en marzo, primera deuda pagada», «en septiembre, colchón de 1.500 €»…</Vacio>}
        <div className="mt-1.5">
          {hitos.map((h, i) => {
            const ok = hecho(h), sig = h === siguiente
            return (
              <button key={h.m + h.t} className="relative flex w-full gap-3 pb-4 text-left last:pb-0.5" onClick={() => hojaHito(h)}>
                {i < hitos.length - 1 && <span className="absolute bottom-0.5 left-[9px] top-[22px] w-0.5 bg-linea" />}
                <span className={`mt-px grid h-5 w-5 flex-none place-items-center rounded-full text-xs font-extrabold text-white ${ok ? 'bg-sube' : sig ? 'border-[3px] border-sube bg-white' : 'bg-[#e3eaec]'}`}>{ok ? '✓' : ''}</span>
                <span>
                  <span className={`block text-xs font-bold uppercase tracking-wider ${sig ? 'text-sube' : 'text-apagado'}`}>{mesLargo(h.m)}</span>
                  <span className={`mt-px block text-[15px] font-bold ${ok ? 'text-tinta2' : ''}`}>{h.t}{sig && <span className="ml-1.5 rounded-full bg-[#e6f5ef] px-2 py-0.5 align-[1px] text-[11px] font-bold text-sube">Lo siguiente</span>}</span>
                  {h.x && <span className="mt-0.5 block text-[13px] leading-snug text-tinta2">{h.x}</span>}
                </span>
              </button>
            )
          })}
        </div>
      </Plegable>
      </> },
    { id: "pl-orden", titulo: "Orden de las deudas", desc: "En qué orden se pagan las deudas.", el: <>
      <Plegable id="p-orden" titulo="Orden de las deudas" derecha={<button className="enlace" onClick={() => ui.ir('deudas')}>Ver deudas</button>} resumen={ds.siguiente ? <>Ahora toca: <b className="text-tinta">{ds.siguiente.nombre}</b></> : `${ds.lista.length} deudas`}>
        {!ds.lista.length && <Vacio>Sin deudas apuntadas.</Vacio>}
        {ds.lista.map((x, i) => (
          <div key={x.id} className="flex items-center justify-between gap-2.5 border-linea py-2.5 text-sm text-tinta2 [&+&]:border-t">
            <span className="flex min-w-0 items-center"><span className="mr-2 grid h-[22px] w-[22px] flex-none place-items-center rounded-[7px] bg-[#e3eaec] text-xs font-extrabold text-tinta">{i + 1}</span><span><span className="font-semibold text-tinta">{x.nombre}</span>{x.nota && <><br /><span className="text-[12.5px]">{x.nota}</span></>}</span></span>
            <b className="whitespace-nowrap text-tinta">{x.queda <= 0.005 ? <span className="text-sube">Pagada ✓</span> : eurR(x.queda)}</b>
          </div>
        ))}
      </Plegable>
      </> },
    { id: "pl-cada", titulo: "Cada mes", desc: "Lo que se aparta y los límites del día a día.", el: <>
      <Plegable id="p-cada" titulo="Cada mes" resumen="Lo que se aparta y los límites del día a día">
        {ahorro > 0 && <Renglon a="Ahorro, lo primero (pagaros a vosotros)" b={eurR(ahorro)} />}
        {diario.map((c) => <Renglon key={c.n} a={c.n} b={eurR(c.b!)} />)}
        <Renglon a="Todo lo que sobre" b={ds.queda > 0 ? 'a deudas' : 'a ahorro'} />
      </Plegable>
      </> },
    { id: "pl-reglas", titulo: "Las reglas", desc: "Las reglas para no salirse del camino.", el: <>
      <Plegable id="p-reglas" titulo="Las reglas" derecha={<button className="enlace" onClick={hojaReglas}>Cambiar</button>} resumen={`${cfg.reglas.length} reglas para no salirse del camino`}>
        <ol>
          {cfg.reglas.map((r, i) => {
            const corte = r.indexOf('. ')
            return (
              <li key={i} className="flex gap-2.5 border-linea py-2 text-sm leading-snug text-tinta2 [&+&]:border-t">
                <span className="grid h-[22px] w-[22px] flex-none place-items-center rounded-[7px] bg-[#e6f5ef] text-xs font-extrabold text-sube">{i + 1}</span>
                <span>{corte > 0 ? <><b className="text-tinta">{r.slice(0, corte + 1)}</b>{r.slice(corte + 1)}</> : <b className="text-tinta">{r}</b>}</span>
              </li>
            )
          })}
        </ol>
      </Plegable>
      </> },
  ]

  return (
    <div className="flex flex-col gap-3.5">
      <Cabecera sobre="Vuestro camino a la libertad financiera" titulo="Plan de saneamiento" />
      <Tablero pagina="plan" d={d} ui={ui} piezas={piezas} />
    </div>
  )
}
const Renglon = (p: { a: string; b: string }) => <div className="flex items-center justify-between gap-2.5 border-linea py-2.5 text-sm text-tinta2 [&+&]:border-t"><span>{p.a}</span><b className="whitespace-nowrap text-tinta">{p.b}</b></div>

function HojaMesPlan({ d, ui, mesPlan }: Props & { mesPlan?: MesPlan }) {
  const [m, setM] = useState(mesPlan?.m ?? mesDe(ui.hoy))
  const [sobra, setSobra] = useState(aTexto(mesPlan?.sobra))
  const [ahorro, setAhorro] = useState(aTexto(mesPlan?.ahorro))
  const [nota, setNota] = useState(mesPlan?.nota ?? '')
  const [pagos, setPagos] = useState<Record<string, string>>(() => Object.fromEntries((mesPlan?.pagos ?? []).map((p) => [p.d, aTexto(p.a)])))
  const [error, setError] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const manuales = d.deudas.filter((x) => !x.cuotas?.length && !x.saldaEl)
  const guardar = async () => {
    if (!/^\d{4}-\d{2}$/.test(m)) return setError('Elige el mes.')
    if (!mesPlan && d.cfg.calendario?.some((c) => c.m === m)) return setError('Ese mes ya está en el plan: tócalo para cambiarlo.')
    const lista = Object.entries(pagos).map(([id, t]) => ({ d: id, a: parseImporte(t) })).filter((p) => p.a > 0)
    const s = parseImporte(sobra), a = parseImporte(ahorro)
    const nuevo: MesPlan = { m, pagos: lista, sobra: isFinite(s) ? s : undefined, ahorro: isFinite(a) ? a : undefined, nota: nota.trim() || undefined }
    await cambiarConfig((c) => ({ calendario: [...(c.calendario ?? []).filter((x) => x.m !== m && x.m !== mesPlan?.m), nuevo] }))
    avisar('Mes guardado')
    ui.cerrar()
  }
  return (
    <Hoja titulo={mesPlan ? mesLargo(mesPlan.m) : 'Nuevo mes del plan'} onCerrar={ui.cerrar}>
      <div className="flex flex-col gap-3">
        <div><label className="etiqueta" htmlFor="pm">Mes</label><input id="pm" type="month" className="campo" value={m} onChange={(e) => setM(e.target.value)} /></div>
        {manuales.length > 0 ? <div className="etiqueta !mb-0">¿Cuánto se paga ese mes a cada deuda? (€)</div> : <p className="nota">Añadid antes las deudas en la pantalla Deudas.</p>}
        {manuales.map((x) => (
          <div key={x.id} className="flex items-center gap-2.5">
            <label className="min-w-0 flex-1 truncate text-sm font-semibold" htmlFor={'pp-' + x.id}>{x.nombre}</label>
            <input id={'pp-' + x.id} className="campo num !w-32 text-right" inputMode="decimal" placeholder="0" value={pagos[x.id] ?? ''} onChange={(e) => setPagos({ ...pagos, [x.id]: e.target.value })} />
          </div>
        ))}
        <div><label className="etiqueta" htmlFor="ps">Lo que sobra ese mes para deudas (€, opcional)</label><input id="ps" className="campo num" inputMode="decimal" value={sobra} onChange={(e) => setSobra(e.target.value)} /></div>
        <div><label className="etiqueta" htmlFor="pa">Ahorro acumulado a fin de mes (€, opcional)</label><input id="pa" className="campo num" inputMode="decimal" value={ahorro} onChange={(e) => setAhorro(e.target.value)} /></div>
        <div><label className="etiqueta" htmlFor="pn">Nota (opcional)</label><input id="pn" className="campo" maxLength={140} value={nota} onChange={(e) => setNota(e.target.value)} /></div>
        <div className="min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
        <button className="btn-oscuro" onClick={guardar}>Guardar</button>
        {mesPlan && <button className="btn-peligro" onClick={async () => { if (!confirmar) return setConfirmar(true); await cambiarConfig((c) => ({ calendario: (c.calendario ?? []).filter((x) => x.m !== mesPlan.m) })); ui.cerrar() }}>{confirmar ? 'Toca otra vez para confirmar' : 'Quitar este mes del plan'}</button>}
      </div>
    </Hoja>
  )
}
