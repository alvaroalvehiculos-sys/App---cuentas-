import { AlertTriangle, ArrowDownRight, ArrowUpRight, BellOff, Check, ChevronRight } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import type { Ui } from '../ctx'
import { cambiarConfig, db, leerConfig } from '../db'
import { estadoFijos, fijosDe, planDeudas, presuDe, presupuestos } from '../lib/calc'
import { catDe } from '../lib/config'
import { ES_DEMO } from '../lib/demo'
import { aTexto, eur, eurR, fechaCorta, mesLargo, mesNombre, moverMes, parseImporte } from '../lib/fmt'
import { cambiosEntre, claveAviso, efecto, infoEconomia, previstoMes, type Aviso } from '../lib/info'
import { mediaCategoria } from '../lib/vista'
import type { Datos } from '../types'
import { avisar, Hoja } from './ui'

/** Con céntimos si es poco dinero (2,50 €), redondeado si es más */
const euro = (n: number) => (n < 10 ? eur(n) : eurR(n))

// ---------------------------------------------------------------------
// Avisos ocultos: cada uno se puede ocultar hasta que acabe el mes
// ---------------------------------------------------------------------
const CLAVE = 'ojo-oculto'
let enMemoria: Record<string, string> = {}
const leerOcultos = (): Record<string, string> => {
  if (ES_DEMO) return enMemoria
  try { return JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Record<string, string> } catch { return {} }
}
export const avisoOculto = (a: Aviso, mes: string) => leerOcultos()[claveAviso(a)] === mes
function ocultar(a: Aviso, mes: string | null) {
  const o = { ...leerOcultos() }
  if (mes) o[claveAviso(a)] = mes
  else delete o[claveAviso(a)]
  if (ES_DEMO) enMemoria = o
  else localStorage.setItem(CLAVE, JSON.stringify(o))
  window.dispatchEvent(new Event('ojo-oculto'))
}

/** Los datos al momento: la hoja se queda abierta y cambia en cuanto se guarda algo */
function useVivos(d: Datos): Datos {
  const cfg = useLiveQuery(async () => (await leerConfig()) ?? null)
  const movs = useLiveQuery(() => db.movs.toArray())
  const deudas = useLiveQuery(() => db.deudas.toArray())
  return useMemo(() => {
    if (!cfg || !movs || !deudas) return d
    const vivos = movs.filter((m) => !m.borrado)
    const traspasos = vivos.filter((m) => m.tipo === 'traspaso')
    return { cfg: { ...cfg, traspasos }, movs: vivos.filter((m) => m.tipo !== 'traspaso'), traspasos, deudas: deudas.filter((x) => !x.borrado).sort((a, b) => a.orden - b.orden) }
  }, [cfg, movs, deudas, d])
}

/** Guarda el presupuesto de una categoría: para todos los meses o solo para uno */
async function guardarPresu(cat: string, b: number, soloMes?: string) {
  await cambiarConfig((c) => ({
    categorias: c.categorias.map((x) => {
      if (x.n !== cat || x.tipo !== 'gasto') return x
      const bm = { ...(x.bm ?? {}) }
      if (soloMes) { bm[soloMes] = b; return { ...x, bm } }
      return { ...x, b, bm: Object.keys(bm).length ? bm : undefined }
    }),
  }))
}

/** Una categoría con su presupuesto, que se cambia ahí mismo */
function FilaPresu({ d, cat, k, soloMes: fijoSolo, conSolo, hoy }: { d: Datos; cat: string; k: string; soloMes?: boolean; /** Casilla para elegir «solo este mes» */ conSolo?: boolean; hoy: string }) {
  const [soloElegido, setSoloElegido] = useState(false)
  const soloMes = fijoSolo || soloElegido
  const c = catDe(d.cfg, cat)
  const p = presupuestos(d.cfg, d.movs, k).find((x) => x.c.n === cat)
  const b = presuDe(c, k)
  const sp = p?.sp ?? 0
  const media = mediaCategoria(d.movs, cat, hoy)
  const sugerido = b > 0 ? b : Math.max(10, Math.ceil(Math.max(sp, media?.media ?? 0) / 10) * 10)
  const [v, setV] = useState(aTexto(sugerido))
  const [hecho, setHecho] = useState(false)
  const n = parseImporte(v)
  const cambia = n >= 0 && Math.abs(n - b) > 0.004
  const guardar = async () => {
    if (!(n >= 0)) return
    await guardarPresu(cat, n, soloMes ? k : undefined)
    avisar(`Presupuesto de ${cat.toLowerCase()}: ${eurR(n)}${soloMes ? ` en ${mesNombre(k)}` : ' al mes'}`)
    setHecho(true); setTimeout(() => setHecho(false), 1800)
  }
  const pct = b > 0 ? sp / b : 0
  return (
    <div className="rounded-[16px] bg-fondo px-3 py-2.5" data-fila-presu={cat}>
      <div className="flex items-baseline justify-between gap-2">
        <b className="min-w-0 truncate text-[14.5px]">{cat}</b>
        <span className="num flex-none text-[13px] text-tinta2">{sp > 0 ? <>gastado <b className={b > 0 && sp > b ? 'text-baja' : 'text-tinta'}>{eurR(sp)}</b></> : 'nada gastado'}{b > 0 ? <> de {eurR(b)}</> : <> · <span className="text-aviso">sin límite</span></>}</span>
      </div>
      {b > 0 && <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full" style={{ width: `${Math.min(100, pct * 100)}%`, background: pct >= 1 ? '#e0533d' : pct >= 0.8 ? '#d98a12' : '#0f9f77' }} /></div>}
      {media && media.media > 0 && <div className="mt-1 text-[12px] text-apagado">De media gastáis {eurR(media.media)} al mes.</div>}
      <div className="mt-2 flex items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl bg-white px-3 py-2">
          <span className="flex-none text-[12.5px] text-apagado">{soloMes ? `Límite en ${mesNombre(k)}` : 'Límite al mes'}</span>
          <input className="num min-w-0 flex-1 bg-transparent text-right text-[16px] font-bold outline-none" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} aria-label={`Presupuesto de ${cat}`} />
          <span className="text-[14px] font-bold">€</span>
        </label>
        <button className={`flex h-[42px] flex-none items-center gap-1 rounded-xl px-3.5 text-[14px] font-bold ${hecho ? 'bg-sube/15 text-sube' : cambia ? 'bg-sube text-white' : 'bg-white text-apagado'}`} disabled={!cambia && !hecho} onClick={guardar} data-guardar-presu={cat}>
          {hecho ? <><Check size={16} strokeWidth={3} /> Hecho</> : b > 0 ? 'Cambiar' : 'Poner'}
        </button>
      </div>
      {conSolo && (
        <label className="mt-2 flex items-center gap-2 px-0.5 text-[13px] text-tinta2">
          <input type="checkbox" className="h-[18px] w-[18px] accent-sube" checked={soloElegido} onChange={(e) => setSoloElegido(e.target.checked)} data-solo-mes />
          Solo para {mesNombre(k)} (los demás meses siguen igual)
        </label>
      )}
    </div>
  )
}

/** Gastos de una categoría en un mes: al tocar uno se puede cambiar (importe, categoría…) */
function ListaGastos({ d, ui, cat, k }: { d: Datos; ui: Ui; cat: string; k: string }) {
  const lista = d.movs.filter((m) => m.tipo === 'gasto' && m.categoria === cat && m.fecha.startsWith(k)).sort((a, b) => b.fecha.localeCompare(a.fecha))
  if (!lista.length) return null
  return (
    <div className="mt-1.5 flex flex-col">
      {lista.slice(0, 6).map((m) => (
        <button key={m.id} className="flex items-center gap-2 border-linea py-2 text-left text-[13.5px] [&+&]:border-t" onClick={() => ui.mov(m)} data-gasto-ojo>
          <span className="min-w-0 flex-1 truncate">{m.concepto || m.categoria}<span className="text-[12px] text-apagado"> · {fechaCorta(m.fecha)}</span></span>
          <b className="num">{eurR(m.importe)}</b>
          <ChevronRight size={16} className="flex-none text-apagado" />
        </button>
      ))}
      {lista.length > 6 && <span className="pt-1 text-[12px] text-apagado">Y {lista.length - 6} más</span>}
    </div>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <div className="flex flex-col gap-2"><b className="px-0.5 text-[13px] uppercase tracking-wide text-apagado">{titulo}</b>{children}</div>
}

function Explica({ nivel, children }: { nivel: 'mal' | 'ojo' | 'bien'; children: React.ReactNode }) {
  const c = nivel === 'mal' ? 'bg-baja/10 text-baja' : nivel === 'ojo' ? 'bg-aviso/10 text-aviso' : 'bg-sube/10 text-sube'
  return (
    <div className={`flex gap-2.5 rounded-[16px] px-3.5 py-3 ${c}`}>
      {nivel === 'bien' ? <Check size={19} className="mt-0.5 flex-none" /> : <AlertTriangle size={19} className="mt-0.5 flex-none" />}
      <div className="text-[14px] leading-snug text-tinta">{children}</div>
    </div>
  )
}

/** La ventana de un aviso: qué pasa, por qué, y lo que se puede tocar para arreglarlo */
export function HojaOjo({ d: d0, ui, aviso }: { d: Datos; ui: Ui; aviso: Aviso }) {
  const d = useVivos(d0)
  const x = infoEconomia(d.cfg, d.deudas, d.movs, ui.hoy)
  const mes = x.mes
  const sigue = x.ojo.some((o) => claveAviso(o) === claveAviso(aviso))
  const [oculto, setOculto] = useState(avisoOculto(aviso, mes))
  const irA = (v: Parameters<Ui['ir']>[0], k?: string) => { if (k) ui.setMesVista(k); ui.cerrar(); ui.ir(v) }
  const titulo = aviso.que === 'cat' ? aviso.cat! : aviso.que === 'sinPresu' ? 'Gastos sin presupuesto' : aviso.que === 'dia' ? 'El día a día' : aviso.que === 'meses' || aviso.que === 'justos' ? 'Meses que no cuadran' : aviso.que === 'plan' ? 'Plan de deudas' : 'Pagos del plan'

  let cuerpo: React.ReactNode = null

  if (aviso.que === 'sinPresu') {
    const cats = presupuestos(d.cfg, d.movs, mes).filter((p) => p.b <= 0 && p.sp > 0 && !p.c.rol)
    cuerpo = (
      <>
        <Explica nivel={cats.length ? 'ojo' : 'bien'}>{cats.length
          ? <>Este mes habéis gastado <b>{eurR(cats.reduce((a, p) => a + p.sp, 0))}</b> en {cats.length === 1 ? 'una categoría que no tiene' : `${cats.length} categorías que no tienen`} límite puesto. Ese dinero no se resta del día a día, así que la app no os avisa si se dispara. <b>Ponedle un límite</b> abajo, o toca el gasto para pasarlo a otra categoría (por ejemplo, a Ocio).</>
          : <>¡Arreglado! Ya no hay gastos en categorías sin límite.</>}</Explica>
        {cats.map((p) => (
          <Seccion key={p.c.n} titulo={p.c.n}>
            <FilaPresu d={d} cat={p.c.n} k={mes} hoy={ui.hoy} />
            <ListaGastos d={d} ui={ui} cat={p.c.n} k={mes} />
          </Seccion>
        ))}
      </>
    )
  } else if (aviso.que === 'cat') {
    const cat = aviso.cat!
    const p = presupuestos(d.cfg, d.movs, mes).find((z) => z.c.n === cat)
    const sp = p?.sp ?? 0, b = p?.b ?? 0
    const proy = x.dia >= 3 ? (sp / x.dia) * x.diasMes : sp
    const quedaDia = x.diasQuedan > 0 ? Math.max(0, b - sp) / x.diasQuedan : 0
    cuerpo = (
      <>
        <Explica nivel={sp > b ? 'mal' : sigue ? 'ojo' : 'bien'}>
          {sp > b
            ? <>Lleváis <b>{eurR(sp)}</b> en {cat.toLowerCase()} y el límite es <b>{eurR(b)}</b>: os habéis pasado <b>{eurR(sp - b)}</b>. Lo que os paséis aquí sale del dinero que sobra a fin de mes.</>
            : sigue
              ? <>Lleváis <b>{eurR(sp)}</b> de <b>{eurR(b)}</b> y quedan {x.diasQuedan} días. A este ritmo acabaríais el mes en unos <b>{eurR(proy)}</b>. Para no pasaros, no gastéis más de <b>{euro(quedaDia)} al día</b> en {cat.toLowerCase()}.</>
              : <>Ahora vais bien: {eurR(sp)} de {eurR(b)}.</>}
        </Explica>
        <Seccion titulo="Si el límite se ha quedado corto, cámbialo">
          <FilaPresu d={d} cat={cat} k={mes} conSolo hoy={ui.hoy} />
        </Seccion>
        <Seccion titulo={`Lo gastado en ${mesNombre(mes)}`}>
          <p className="nota px-0.5">Toca un gasto para cambiarlo o pasarlo a otra categoría.</p>
          <ListaGastos d={d} ui={ui} cat={cat} k={mes} />
        </Seccion>
      </>
    )
  } else if (aviso.que === 'dia') {
    const pres = presupuestos(d.cfg, d.movs, mes).filter((p) => p.b > 0 && !p.c.rol).sort((a, b) => b.p - a.p)
    const pasado = x.diaGastado > x.ahora.dia
    cuerpo = (
      <>
        <Explica nivel={pasado ? 'mal' : sigue ? 'ojo' : 'bien'}>
          {pasado
            ? <>En el día a día lleváis <b>{eurR(x.diaGastado)}</b> y teníais puestos <b>{eurR(x.ahora.dia)}</b>: <b>{eurR(x.diaGastado - x.ahora.dia)}</b> de más. Mirad abajo qué categorías se han pasado.</>
            : sigue && x.ritmo != null
              ? <>Lleváis <b>{eurR(x.diaGastado)}</b> de <b>{eurR(x.ahora.dia)}</b> y vamos por el día {x.dia} de {x.diasMes}. Si seguís igual, acabaríais en unos <b>{eurR(x.ritmo)}</b>. Para llegar bien: <b>{euro(x.porDia)} al día</b> como mucho.</>
              : <>Ahora vais bien en el día a día.</>}
        </Explica>
        <Seccion titulo="Cada categoría">
          {pres.map((p) => <FilaPresu key={p.c.n} d={d} cat={p.c.n} k={mes} hoy={ui.hoy} />)}
        </Seccion>
      </>
    )
  } else if (aviso.que === 'meses' || aviso.que === 'justos') {
    const meses = (aviso.meses ?? []).filter((k) => k >= mes)
    cuerpo = (
      <>
        <Explica nivel={aviso.que === 'meses' ? 'mal' : 'ojo'}>
          {aviso.que === 'meses'
            ? <>Según lo que tenéis puesto (ingresos, gastos fijos, día a día y plan), en {meses.length === 1 ? 'este mes' : 'estos meses'} <b>sale más de lo que entra</b>. Casi siempre es porque deja de entrar algo o empieza un gasto nuevo. Abajo veis por qué, y podéis arreglarlo: bajar el día a día de ese mes, cambiar un gasto fijo o un ingreso.</>
            : <>En {meses.length === 1 ? 'este mes' : 'estos meses'} sobran <b>menos de 100 €</b>: cualquier imprevisto lo pone en negativo. Abajo veis por qué y qué podéis tocar.</>}
        </Explica>
        {meses.map((k) => {
          const p = previstoMes(d.cfg, d.movs, k)
          const ant = k === mes ? moverMes(mes, -1) : mes
          const cambios = cambiosEntre(d.cfg, ant, k).map((c) => ({ c, e: efecto(c) })).filter((z) => z.e !== 0).sort((a, b) => a.e - b.e)
          const fijos = [...fijosDe(d.cfg, k)].sort((a, b) => b.a - a.a).slice(0, 5)
          const queda = p.margen - p.aDeudas
          return (
            <Seccion key={k} titulo={mesLargo(k)}>
              <div className="rounded-[16px] bg-fondo px-3.5 py-3 text-[14px]" data-mes-ojo={k}>
                <div className="flex justify-between"><span className="text-tinta2">Entra</span><b className="num text-sube">+{eurR(p.entra)}</b></div>
                <div className="flex justify-between"><span className="text-tinta2">Gastos fijos</span><b className="num">−{eurR(p.fijos)}</b></div>
                <div className="flex justify-between"><span className="text-tinta2">Día a día</span><b className="num">−{eurR(p.dia)}</b></div>
                {p.aDeudas > 0 && <div className="flex justify-between"><span className="text-tinta2">A deudas (plan)</span><b className="num">−{eurR(p.aDeudas)}</b></div>}
                <div className="mt-1.5 flex justify-between border-t border-linea pt-1.5"><b>{queda >= 0 ? 'Sobran' : 'Faltan'}</b><b className={`num text-[16px] ${queda >= 0 ? 'text-sube' : 'text-baja'}`}>{eurR(Math.abs(queda))}</b></div>
              </div>
              {cambios.length > 0 && (
                <div className="flex flex-col gap-1 px-0.5">
                  <span className="text-[12.5px] font-semibold text-tinta2">Qué cambia respecto a {mesNombre(ant)}:</span>
                  {cambios.slice(0, 5).map(({ c, e }, i) => (
                    <div key={i} className="flex items-center gap-2 text-[13.5px]">
                      {e > 0 ? <ArrowUpRight size={16} className="flex-none text-sube" /> : <ArrowDownRight size={16} className="flex-none text-baja" />}
                      <span className="min-w-0 flex-1">{c.ingreso ? (c.tipo === 'deja' ? `Deja de entrar ${c.n}` : c.tipo === 'entra' ? `Empieza a entrar ${c.n}` : `${c.n}: de ${eurR(c.antes ?? 0)} a ${eurR(c.a)}`) : c.tipo === 'empieza' ? `Empieza ${c.n}` : `Se acaba ${c.n}`}</span>
                      <b className={`num ${e > 0 ? 'text-sube' : 'text-baja'}`}>{e > 0 ? '+' : '−'}{eurR(Math.abs(e))}</b>
                    </div>
                  ))}
                </div>
              )}
              {fijos.length > 0 && <p className="nota px-0.5">Lo que más pesa: {fijos.map((f) => `${f.n} ${eurR(f.a)}`).join(' · ')}.</p>}
              <button className="btn-gris flex items-center justify-center gap-1.5" onClick={() => irA('presupuesto', k)} data-ir-mes={k}>Cambiar ingresos y gastos fijos de {mesNombre(k)} <ChevronRight size={17} /></button>
              <details className="rounded-[16px] bg-white">
                <summary className="cursor-pointer list-none px-0.5 py-1 text-[14px] font-semibold text-petroleo">Bajar el día a día de {mesNombre(k)} ›</summary>
                <div className="mt-2 flex flex-col gap-2">
                  {presupuestos(d.cfg, d.movs, k).filter((z) => z.b > 0 && !z.c.rol).sort((a, b) => b.b - a.b).map((z) => <FilaPresu key={k + z.c.n} d={d} cat={z.c.n} k={k} soloMes hoy={ui.hoy} />)}
                  <p className="nota px-0.5">Esto cambia solo {mesNombre(k)}; los demás meses siguen igual.</p>
                </div>
              </details>
            </Seccion>
          )
        })}
      </>
    )
  } else if (aviso.que === 'plan' || aviso.que === 'pagos') {
    const pd = planDeudas(d.cfg, d.deudas, d.movs, ui.hoy)
    const toca = pd?.toca.filter((t) => t.falta > 0) ?? []
    const fx = estadoFijos(d.cfg, d.movs, mes)
    cuerpo = (
      <>
        <Explica nivel={aviso.que === 'plan' && pd?.atrasado ? 'ojo' : toca.length ? 'ojo' : 'bien'}>
          {aviso.que === 'plan'
            ? pd?.atrasado ? <>Según el plan, a estas alturas deberíais haber pagado <b>{eurR(-pd.diferencia)}</b> más de deudas. No pasa nada: se recupera pagando eso de más cuando se pueda, o cambiando el plan.</> : <>¡Al día con el plan!</>
            : toca.length ? <>Este mes el plan dice que toca pagar esto. Cuando lo paguéis, apuntadlo en Deudas y el aviso se va solo.</> : <>Ya está todo lo del plan de este mes.</>}
        </Explica>
        {toca.length > 0 && (
          <Seccion titulo={`Lo que falta en ${mesNombre(mes)}`}>
            <div className="rounded-[16px] bg-fondo px-3.5 py-2">
              {toca.map((t) => <div key={t.id} className="flex justify-between border-linea py-1.5 text-[14px] [&+&]:border-t"><span>{t.nombre}</span><b className="num">{eurR(t.falta)}</b></div>)}
            </div>
            {fx.pend > 0 && <p className="nota px-0.5">Además faltan {eurR(fx.pend)} de gastos fijos este mes.</p>}
          </Seccion>
        )}
        <button className="btn-verde flex items-center justify-center gap-1.5" onClick={() => irA('deudas')} data-ir-deudas>Apuntar un pago en Deudas <ChevronRight size={17} /></button>
        <button className="btn-gris flex items-center justify-center gap-1.5" onClick={() => irA('plan')}>Ver o cambiar el plan <ChevronRight size={17} /></button>
      </>
    )
  }

  return (
    <Hoja titulo={titulo} onCerrar={ui.cerrar} alta>
      <div className="flex flex-col gap-3.5" data-hoja-ojo={aviso.que}>
        {cuerpo}
        <button
          className="mt-1 flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-[14px] font-semibold text-apagado"
          onClick={() => { const nuevo = !oculto; ocultar(aviso, nuevo ? mes : null); setOculto(nuevo); avisar(nuevo ? 'Aviso oculto hasta el mes que viene' : 'Aviso visible otra vez') }}
          data-ocultar-aviso
        >
          <BellOff size={16} /> {oculto ? 'Volver a enseñar este aviso' : `No avisar de esto hasta ${mesNombre(moverMes(mes, 1))}`}
        </button>
      </div>
    </Hoja>
  )
}
