import { Plus } from 'lucide-react'
import { Cabecera, TituloTarjeta } from '../components/filas'
import { avisar, HojaForm, Vacio } from '../components/ui'
import type { Props } from '../ctx'
import { cambiarConfig } from '../db'
import { estadoDeudas } from '../lib/calc'
import { eurR, mesDe, mesLargo } from '../lib/fmt'
import type { Hito } from '../types'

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

  return (
    <div className="flex flex-col gap-3.5">
      <Cabecera sobre="Vuestro camino a la libertad financiera" titulo="Plan de saneamiento" />
      <button className="rounded-[22px] bg-gradient-to-br from-tinta to-[#134b5c] p-[18px] text-left text-white" onClick={hojaMeta}>
        <div className="text-[12.5px] font-semibold text-[#9fc0c9]">La meta</div>
        <div className="mb-0.5 mt-1 text-2xl font-extrabold tracking-tight">{cfg.planTitulo || 'Toca para escribir vuestra meta'}</div>
        {cfg.planSub && <div className="text-[13px] text-[#cfe1e5]">{cfg.planSub}</div>}
        <div className="mb-2 mt-3.5 h-2.5 overflow-hidden rounded-md bg-white/10"><i className="block h-full rounded-md bg-[#5be0b5]" style={{ width: `${pct * 100}%` }} /></div>
        <div className="flex justify-between text-[12.5px] text-[#cfe1e5]"><span>Pagado <b className="text-white">{eurR(ds.pagado)}</b></span><span>Queda <b className="text-white">{eurR(ds.queda)}</b></span></div>
      </button>

      <div className="tarjeta">
        <TituloTarjeta derecha={<button className="enlace flex items-center gap-1" onClick={() => hojaHito()}><Plus size={16} />Añadir</button>}>Hitos</TituloTarjeta>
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
      </div>

      <div className="tarjeta">
        <TituloTarjeta derecha={<button className="enlace" onClick={() => ui.ir('deudas')}>Ver deudas</button>}>Orden de las deudas</TituloTarjeta>
        {!ds.lista.length && <Vacio>Sin deudas apuntadas.</Vacio>}
        {ds.lista.map((x, i) => (
          <div key={x.id} className="flex items-center justify-between gap-2.5 border-linea py-2.5 text-sm text-tinta2 [&+&]:border-t">
            <span className="flex min-w-0 items-center"><span className="mr-2 grid h-[22px] w-[22px] flex-none place-items-center rounded-[7px] bg-[#e3eaec] text-xs font-extrabold text-tinta">{i + 1}</span><span><span className="font-semibold text-tinta">{x.nombre}</span>{x.nota && <><br /><span className="text-[12.5px]">{x.nota}</span></>}</span></span>
            <b className="whitespace-nowrap text-tinta">{x.queda <= 0.005 ? <span className="text-sube">Pagada ✓</span> : eurR(x.queda)}</b>
          </div>
        ))}
      </div>

      <div className="tarjeta">
        <TituloTarjeta>Cada mes</TituloTarjeta>
        {ahorro > 0 && <Renglon a="Ahorro, lo primero (pagaros a vosotros)" b={eurR(ahorro)} />}
        {diario.map((c) => <Renglon key={c.n} a={c.n} b={eurR(c.b!)} />)}
        <Renglon a="Todo lo que sobre" b={ds.queda > 0 ? 'a deudas' : 'a ahorro'} />
      </div>

      <div className="tarjeta">
        <TituloTarjeta derecha={<button className="enlace" onClick={hojaReglas}>Cambiar</button>}>Las reglas</TituloTarjeta>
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
      </div>
    </div>
  )
}
const Renglon = (p: { a: string; b: string }) => <div className="flex items-center justify-between gap-2.5 border-linea py-2.5 text-sm text-tinta2 [&+&]:border-t"><span>{p.a}</span><b className="whitespace-nowrap text-tinta">{p.b}</b></div>
