import { Check, PiggyBank, Plus } from 'lucide-react'
import { Cabecera, FilaMov, Plegable, TituloTarjeta } from '../components/filas'
import { avisar, Barra, HojaForm, Vacio } from '../components/ui'
import type { Props } from '../ctx'
import type { Mov } from '../types'
import { cambiarConfig } from '../db'
import { ordenDesc, pasoBonito, saldoCuenta } from '../lib/calc'
import { aTexto, eur, eurR, mesCorto, mesDe, mesNombre, parseImporte } from '../lib/fmt'
import { mesesEntre, ritmoAhorro } from '../lib/vista'

export default function Ahorro({ d, ui }: Props) {
  const { cfg, movs } = d
  const a = ritmoAhorro(cfg, movs, ui.hoy)
  const mes = mesDe(ui.hoy)
  const catAhorro = cfg.categorias.find((c) => c.rol === 'ahorro')?.n ?? 'Ahorro'
  const cuenta = cfg.cuentas.find((c) => c.tipo === 'ahorro')
  const suyos = movs.filter((m) => m.tipo === 'gasto' && m.categoria === catAhorro).sort(ordenDesc)
  // Números del ahorro: este mes, este año y desde el principio, con su parte de lo que ha entrado
  const anio = mes.slice(0, 4)
  const sumar = (l: Mov[]) => l.reduce((t, m) => t + m.importe, 0)
  const reales = suyos.filter((m) => !m.noSaldo)
  const ingresos = movs.filter((m) => m.tipo === 'ingreso')
  const pct = (parte: number, todo: number) => (todo > 0 ? `${Math.round((parte / todo) * 100)}% de lo que ha entrado` : 'Sin ingresos apuntados')
  const delAnio = sumar(reales.filter((m) => m.fecha.startsWith(anio))), ingAnio = sumar(ingresos.filter((m) => m.fecha.startsWith(anio)))
  const ingMes = sumar(ingresos.filter((m) => mesDe(m.fecha) === mes))
  const siempre = sumar(reales)
  const porMes = new Map<string, number>()
  for (const m of reales) porMes.set(mesDe(m.fecha), (porMes.get(mesDe(m.fecha)) ?? 0) + m.importe)
  const mejor = [...porMes.entries()].sort((x, y) => y[1] - x[1])[0]
  const porQuien = new Map<string, number>()
  for (const m of reales) porQuien.set(m.quien || 'Sin nombre', (porQuien.get(m.quien || 'Sin nombre') ?? 0) + m.importe)
  const quienes = [...porQuien.entries()].sort((x, y) => y[1] - x[1])
  const vsMedia = a.media > 0 ? a.esteMes - a.media : null
  const ultimo = a.objetivos[a.objetivos.length - 1]
  const pTotal = ultimo ? Math.min(1, a.total / ultimo.o) : 0

  const hojaObjetivos = () =>
    ui.hoja(
      <HojaForm
        titulo="Objetivos de ahorro"
        intro="Escribe las cantidades a las que queréis llegar, separadas por espacios. Por ejemplo: 1000 5000 10000."
        campos={[{ k: 'o', etiqueta: 'Objetivos (€)', tipo: 'texto' }]}
        inicial={{ o: a.objetivos.map((x) => x.o).join(' ') }}
        onGuardar={async (v) => {
          const lista = String(v.o).split(/[\s;/]+/).filter(Boolean).map((t) => parseImporte(t.replace(/\.(?=\d{3}\b)/g, '')))
          if (!lista.length || lista.some((n) => !(n > 0))) return 'Escribe cantidades en euros separadas por espacios, por ejemplo: 1000 5000 10000.'
          await cambiarConfig({ objetivosAhorro: [...new Set(lista)].sort((x, y) => x - y).slice(0, 6) })
          avisar('Objetivos guardados')
        }}
        onCerrar={ui.cerrar}
      />,
    )
  const hojaSaldo = () =>
    cuenta && ui.hoja(
      <HojaForm
        titulo="Lo que hay ahorrado"
        intro="Pon lo que hay hoy en la cuenta de ahorro. Desde ahí, cada vez que apartéis dinero la app lo suma sola."
        campos={[{ k: 's', etiqueta: 'Ahorrado hoy (€)', tipo: 'importe' }]}
        inicial={{ s: aTexto(saldoCuenta(cfg, movs, cuenta.id) ?? undefined) }}
        onGuardar={async (v) => {
          const s = parseImporte(v.s)
          if (!isFinite(s)) return 'Escribe la cantidad en euros.'
          await cambiarConfig((k) => ({ saldos: { ...k.saldos, [cuenta.id]: { saldo: s, fecha: ui.hoy, momento: new Date().toISOString() } } }))
          avisar('Ahorro actualizado')
        }}
        onCerrar={ui.cerrar}
      />,
    )

  const max = Math.max(...a.meses.map((x) => x.v), 0)
  const paso = pasoBonito(max / 3), tope = paso * 3 || 1
  const W = 320, H = 150, L = 38, B = 24, T = 8, cw = (W - L) / 6
  const y = (v: number) => T + (H - T - B) * (1 - v / tope)

  return (
    <div className="flex flex-col gap-3.5">
      <Cabecera sobre="Lo que vais guardando" titulo="Ahorro" />
      <div className="rounded-3xl bg-gradient-to-br from-[#0b6b52] to-[#0d2b36] p-5 text-white" data-ahorro-total>
        <div className="flex items-center gap-2 text-[13px] text-[#bfe6d8]"><PiggyBank size={18} />Ahorrado</div>
        <div className="num mb-2.5 mt-1 text-[40px] font-extrabold leading-none tracking-tight">{eur(a.total)}</div>
        {ultimo && <>
          <Barra p={pTotal} color="#5be0b5" fondo="#ffffff1f" alto={10} />
          <div className="mt-2 flex justify-between text-xs text-[#bfe6d8]"><span>{Math.floor(pTotal * 100)}% del objetivo grande</span><span>{eurR(ultimo.o)}</span></div>
        </>}
        {a.siguiente
          ? <div className="mt-3.5 rounded-2xl bg-white/10 px-3.5 py-3 text-[14.5px] leading-snug">Os faltan <b>{eurR(a.siguiente.falta)}</b> para los {eurR(a.siguiente.o)}.{a.llega && <> A vuestro ritmo, llegáis en <b>{mesNombre(a.llega)} de {a.llega.slice(0, 4)}</b>.</>}</div>
          : <div className="mt-3.5 rounded-2xl bg-white/10 px-3.5 py-3 text-[14.5px] font-bold">¡Todos los objetivos conseguidos!</div>}
      </div>
      <button className="btn-verde" onClick={() => ui.mov(null, { tipo: 'gasto', cat: catAhorro })} data-apartar><Plus size={20} />Apartar dinero</button>

      <div className="tarjeta" data-objetivos>
        <TituloTarjeta derecha={<button className="enlace" onClick={hojaObjetivos}>Cambiar</button>}>Objetivos</TituloTarjeta>
        <div className="flex flex-col gap-3.5">
          {a.objetivos.map((x) => (
            <div key={x.o}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <b className="num flex items-center gap-1.5">{x.p >= 1 && <span className="grid h-5 w-5 place-items-center rounded-full bg-sube text-white"><Check size={13} strokeWidth={3.5} /></span>}{eurR(x.o)}</b>
                <span className={`num font-bold ${x.p >= 1 ? 'text-sube' : 'text-tinta2'}`}>{x.p >= 1 ? 'Conseguido' : `${x.p > 0 && x.p < 0.01 ? '<1' : Math.floor(x.p * 100)}% · faltan ${eurR(x.falta)}`}</span>
              </div>
              <div className="mt-1.5"><Barra p={x.p} color="#0f9f77" fondo="#e2efe9" alto={10} /></div>
              {x.p < 1 && x.llega && <div className="mt-1 text-xs text-apagado">A vuestro ritmo, en <b className="text-tinta2">{mesNombre(x.llega)} de {x.llega.slice(0, 4)}</b> ({mesesEntre(mes, x.llega) <= 0 ? 'este mes' : mesesEntre(mes, x.llega) === 1 ? 'en 1 mes' : mesesEntre(mes, x.llega) < 24 ? `en ${mesesEntre(mes, x.llega)} meses` : `en unos ${Math.round(mesesEntre(mes, x.llega) / 12)} años`})</div>}
            </div>
          ))}
        </div>
      </div>

      <div className="tarjeta" data-ritmo-ahorro>
        <TituloTarjeta derecha={a.esteMes > 0 ? <span className="pildora bg-sube/10 text-sube">Este mes: {eurR(a.esteMes)}</span> : <span className="pildora bg-aviso/10 text-aviso">Este mes: aún nada</span>}>Mes a mes</TituloTarjeta>
        {!max ? <Vacio>Cuando apartéis dinero (categoría {catAhorro}) veréis aquí cuánto guardáis cada mes.</Vacio> : (
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Lo apartado para ahorro en los últimos seis meses">
            {[0, 1, 2, 3].map((i) => {
              const v = paso * i, yy = y(v)
              return <g key={i}><line x1={L} x2={W} y1={yy} y2={yy} stroke="#e2eaec" /><text x={L - 6} y={yy + 3.5} textAnchor="end" fontSize="9.5" fill="#8a9ca4">{v >= 1000 ? (v / 1000).toLocaleString('es-ES') + 'k' : v}</text></g>
            })}
            {a.meses.map((x, i) => {
              const cx = L + cw * i + cw / 2, on = x.m === mes
              return (
                <g key={x.m}>
                  <rect x={cx - 11} y={y(x.v)} width="22" height={H - B - y(x.v)} rx="4" fill="#0f9f77" opacity={on ? 1 : 0.55} />
                  <text x={cx} y={H - 7} textAnchor="middle" fontSize="10.5" fontWeight={on ? 700 : 500} fill={on ? '#0d2b36' : '#8a9ca4'}>{mesCorto(x.m)}</text>
                </g>
              )
            })}
          </svg>
        )}
        {a.media > 0 && <p className="mt-2 text-[14px] leading-snug text-tinta2">{a.n === 1 ? 'El mes pasado apartasteis' : `De media apartáis`} <b className="num text-tinta">{eurR(a.media)}{a.n > 1 ? ' al mes' : ''}</b>.</p>}
        {a.previsto != null && <p className="mt-1.5 text-[14px] leading-snug text-tinta2">Según el plan, a final de {mesNombre(mes)} deberíais tener <b className="num text-tinta">{eurR(a.previsto)}</b>: {a.total >= a.previsto - 0.005 ? <b className="text-sube">ya estáis ahí ✓</b> : <b className="text-aviso">faltan {eurR(a.previsto - a.total)}</b>}.</p>}
      </div>

      <div className="tarjeta" data-ahorro-datos>
        <TituloTarjeta>En números</TituloTarjeta>
        <div className="grid grid-cols-2 gap-2">
          <Dato k={`En ${mesNombre(mes)}`} v={eurR(a.esteMes)} n={pct(a.esteMes, ingMes)} />
          <Dato k={`En ${anio}`} v={eurR(delAnio)} n={pct(delAnio, ingAnio)} />
          <Dato k="De media al mes" v={a.media > 0 ? eurR(a.media) : '—'} n={vsMedia == null ? 'Hace falta un mes entero' : Math.abs(vsMedia) < 0.5 ? 'Este mes vais igual que la media' : vsMedia >= 0 ? `Este mes vais ${eurR(vsMedia)} por encima` : `Este mes faltan ${eurR(-vsMedia)} para igualarla`} />
          <Dato k="Mejor mes" v={mejor ? eurR(mejor[1]) : '—'} n={mejor ? `${mesNombre(mejor[0])} de ${mejor[0].slice(0, 4)}` : 'Todavía ninguno'} />
        </div>
        <p className="mt-3 text-[14px] leading-snug text-tinta2">Desde que apuntáis habéis apartado <b className="num text-tinta">{eurR(siempre)}</b> en {reales.length === 1 ? '1 vez' : `${reales.length} veces`}.</p>
        {quienes.length > 0 && siempre > 0 && (
          <div className="mt-3 flex flex-col gap-2.5 border-t border-linea pt-3" data-ahorro-quien>
            <div className="text-xs font-semibold text-apagado">Quién lo ha apartado</div>
            {quienes.map(([q, v]) => (
              <div key={q}>
                <div className="flex items-baseline justify-between gap-2 text-sm"><b className="truncate">{q}</b><span className="num font-bold text-tinta2">{eurR(v)} · {Math.round((v / siempre) * 100)}%</span></div>
                <div className="mt-1"><Barra p={v / siempre} color="#0f9f77" fondo="#e2efe9" alto={8} /></div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Plegable id="a-movs" titulo="Últimas aportaciones" resumen={suyos.length ? `La última: ${eur(suyos[0].importe)}` : 'Todavía ninguna'}>
        {suyos.length ? suyos.slice(0, 30).map((m) => <FilaMov key={m.id} d={d} ui={ui} m={m} conFecha />) : <div className="pb-1.5 pt-1 text-sm text-apagado">Todavía no habéis apartado nada.</div>}
      </Plegable>
      {cuenta && <button className="btn-claro" onClick={hojaSaldo}>Corregir lo que hay ahorrado</button>}
      <p className="nota px-1">{a.sinPoner ? 'Pon primero lo que hay hoy en la cuenta de ahorro con el botón de arriba. Después sube solo cada vez que apartáis dinero.' : 'Sube solo cada vez que apartáis dinero: con el botón verde o marcando el ahorro como pagado en Presupuesto.'}</p>
    </div>
  )
}

function Dato({ k, v, n }: { k: string; v: string; n: string }) {
  return <div className="rounded-[14px] bg-[#e6f5ef] px-3 py-2.5"><div className="text-xs font-semibold text-tinta2">{k}</div><b className="num mt-0.5 block text-[20px] font-extrabold tracking-tight text-sube">{v}</b><div className="text-[11.5px] leading-snug text-tinta2">{n}</div></div>
}
