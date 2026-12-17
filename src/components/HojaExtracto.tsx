import { leerHoja } from '../lib/hojaBanco'
import { useMemo, useRef, useState } from 'react'
import type { Props } from '../ctx'
import { cambiarConfig, traerMovs } from '../db'
import { claveBanco, leerExtracto, pistaPara, prepararExtracto, type LineaBanco } from '../lib/extracto'
import { tipicasQueFaltan } from '../lib/config'
import type { Categoria } from '../types'
import { eur, fechaCorta } from '../lib/fmt'
import { movimientosPegados } from '../lib/pegar'
import { avisar, Hoja } from './ui'

/** Leer el archivo de movimientos del banco: la app propone dónde va cada uno y solo pregunta lo que no sabe */
export default function HojaExtracto({ d, ui }: Props) {
  // La hoja recibe los datos de cuando se abrió: las categorías añadidas aquí se suman a mano
  const [extra, setExtra] = useState<Categoria[]>([])
  const cfg = useMemo(() => ({ ...d.cfg, categorias: [...d.cfg.categorias, ...extra.filter((c) => !d.cfg.categorias.some((x) => x.n === c.n))] }), [d.cfg, extra])
  const [lineas, setLineas] = useState<LineaBanco[] | null>(null)
  // Un archivo ya preparado (con su columna de Tipo y Categoría) se trae tal cual, sin preguntar nada
  const [preparado, setPreparado] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [yaPagado, setYaPagado] = useState(true)
  const [verTodo, setVerTodo] = useState(false)
  const [abierto, setAbierto] = useState<string | null>(null)
  const archivo = useRef<HTMLInputElement>(null)

  const [libro, guardarLibro] = useState<{f:File; nombres:string[]; hoja:number}|null>(null)
  const [leyendo, ocupar] = useState(false)
  const abrirArchivo = async (f:File, hoja=1) => {
    ocupar(true)
    setLineas(null)
    setPreparado(null)
    setAbierto(null)
    setError('')
    try {
      const {texto:t, nombres} = await leerHoja(f,hoja)
      guardarLibro(nombres.length>1 ? {f,nombres,hoja} : null)
      const cab = (t.replace(/^\uFEFF/, '').split(/\r?\n/)[0] ?? '').toLowerCase()
      if (/(^|[;,\t])"?tipo/.test(cab) && /categor/.test(cab)) {
        movimientosPegados(t,cfg,d.deudas,[],true)
        setPreparado(t)
      } else setLineas(leerExtracto(t,cfg,d.movs))
    } catch (x) { setError((x as Error).message) }
    finally { ocupar(false) }
  }

  // Las líneas del mismo comercio se deciden de una vez
  const grupos = useMemo(() => {
    const g = new Map<string, { k: string; texto: string; n: number; total: number; que: string; sabia: boolean; hucha: boolean; fechas: string[]; uno: { f: string; i: number }[] }>()
    for (const l of lineas ?? []) {
      const k = (l.importe < 0 ? 'g|' : 'i|') + claveBanco(l.texto)
      const x = g.get(k) ?? { k, texto: l.texto.replace(/\s+/g, ' ').trim(), n: 0, total: 0, que: l.que, sabia: !!l.por, hucha: !!l.hucha, fechas: [], uno: [] }
      x.n++; x.total += l.importe; x.fechas.push(l.fecha); x.uno.push({ f: l.fecha, i: l.importe })
      g.set(k, x)
    }
    return [...g.values()]
  }, [lineas])
  const decidir = (k: string, que: string) => setLineas((ls) => (ls ?? []).map((l) => ((l.importe < 0 ? 'g|' : 'i|') + claveBanco(l.texto) === k ? { ...l, que } : l)))
  // Primero lo de más dinero: es donde más importa acertar
  const dudas = grupos.filter((g) => !g.sabia).sort((a, b) => Math.abs(b.total) - Math.abs(a.total)), sabidas = grupos.filter((g) => g.sabia)
  const porDecidir = dudas.filter((g) => !g.que && g.total < 0)
  const todosA = (que: string) => { const ks = new Set(porDecidir.map((g) => g.k)); setLineas((ls) => (ls ?? []).map((l) => (ks.has((l.importe < 0 ? 'g|' : 'i|') + claveBanco(l.texto)) ? { ...l, que } : l))) }
  // Categorías típicas que aún no tenéis: al añadir una, las líneas sin decidir que encajan se colocan solas
  const faltan = tipicasQueFaltan(cfg)
  const anadir = async (c: Categoria) => {
    await cambiarConfig((k) => (k.categorias.some((x) => x.n === c.n) ? {} : { categorias: [...k.categorias, { ...c }] }))
    setExtra((e) => [...e, c])
    const toca = (l: LineaBanco) => !l.que && !!pistaPara(l.texto, l.importe, [c])
    const n = (lineas ?? []).filter(toca).length
    setLineas((ls) => ls && ls.map((l) => (toca(l) ? { ...l, que: 'c:' + c.n } : l)))
    avisar(lineas ? `«${c.n}» añadida${n ? ` · ${n} movimientos colocados` : ''}` : `«${c.n}» añadida`)
  }
  const tipicas = faltan.length > 0 && (
    <div className="rounded-[14px] bg-[#f2f5f6] px-3 py-2.5" data-tipicas>
      <b className="block text-[13.5px] text-tinta">Categorías típicas que no tenéis</b>
      <span className="mt-0.5 block text-[12.5px] leading-snug text-apagado">Toca las que queráis añadir. La app pondrá en ellas lo que encaje del extracto.</span>
      {(['gasto', 'ingreso'] as const).map((t) => faltan.some((c) => c.tipo === t) && (
        <div key={t} className="mt-2">
          <span className="text-[11.5px] font-bold uppercase tracking-wide text-apagado">{t === 'gasto' ? 'Gastos' : 'Ingresos'}</span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {faltan.filter((c) => c.tipo === t).map((c) => <button key={c.n} className="rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold text-tinta" onClick={() => anadir(c)} data-tipica>+ {c.n}</button>)}
          </div>
        </div>
      ))}
    </div>
  )
  const prep = lineas ? prepararExtracto(lineas, cfg, yaPagado) : null
  let previa: ReturnType<typeof movimientosPegados> | null = null
  try { previa = preparado ?? prep ? movimientosPegados(preparado ?? prep!.tabla, cfg, d.deudas, [...d.movs, ...d.traspasos], true) : null } catch { previa = null }

  const traer = async () => {
    if (!previa) return
    if (prep) await cambiarConfig({ reglasBanco: prep.reglas })
    if (previa.nuevos.length) await traerMovs(previa.nuevos)
    avisar(`${previa.nuevos.length} movimientos traídos${previa.repetidos ? ` · ${previa.repetidos} ya estaban` : ''}`)
    ui.cerrar()
  }
  const opciones = (gasto: boolean) => (
    <>
      <option value="">— Elige dónde va —</option>
      <optgroup label={gasto ? 'Es un gasto de' : 'Es un ingreso de'}>
        {cfg.categorias.filter((c) => c.tipo === (gasto ? 'gasto' : 'ingreso')).map((c) => <option key={c.n} value={'c:' + c.n}>{c.n}</option>)}
      </optgroup>
      {cfg.cuentas.some((c) => c.tipo !== 'credito') && (
        <optgroup label={gasto ? 'No es un gasto: es dinero nuestro que pasé a…' : 'No es un ingreso: es dinero nuestro que vino de…'}>
          {cfg.cuentas.filter((c) => c.tipo !== 'credito').map((c) => <option key={c.id} value={'t:' + c.id}>{gasto ? 'Lo pasé a ' : 'Vino de '}{c.nombre}</option>)}
        </optgroup>
      )}
      <option value="no">No traerlo (dejarlo fuera)</option>
    </>
  )
  const fila = (g: (typeof grupos)[number]) => {
    const f = [...g.fechas].sort()
    return (
      <div key={g.k} className="border-linea py-3 [&+&]:border-t" data-linea>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 break-words text-[14.5px] font-semibold leading-snug">{g.texto}</div>
          <div className={`num flex-none text-[14.5px] font-bold ${g.total < 0 ? 'text-baja' : 'text-sube'}`}>{g.total > 0 ? '+' : '−'}{eur(Math.abs(g.total))}</div>
        </div>
        <div className="mt-1 text-[12.5px] leading-snug text-tinta2">
          <b className={g.total < 0 ? 'text-baja' : 'text-sube'}>{g.hucha ? 'Dentro de la hucha del banco' : g.total < 0 ? 'Salió de la cuenta' : 'Entró en la cuenta'}</b>
          {g.n > 1 ? <> · {g.n} veces, del {fechaCorta(f[0])} al {fechaCorta(f[f.length - 1])} · <button className="enlace" onClick={() => setAbierto(abierto === g.k ? null : g.k)}>{abierto === g.k ? 'ocultar' : 'ver cada una'}</button></> : <> · el {fechaCorta(f[0])}</>}
        </div>
        {abierto === g.k && (
          <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-0.5 rounded-xl bg-fondo px-3 py-2 text-[12.5px] text-tinta2" data-cada>
            {[...g.uno].sort((a, b) => b.f.localeCompare(a.f)).map((u, n) => <div key={n} className="flex justify-between"><span>{fechaCorta(u.f)}</span><span className="num font-semibold">{eur(Math.abs(u.i))}</span></div>)}
          </div>
        )}
        <select className={`campo mt-2 py-2.5 text-[14px] ${g.que ? '' : 'border-aviso text-aviso'}`} value={g.que} onChange={(e) => decidir(g.k, e.target.value)} aria-label={'Dónde va ' + g.texto}>{opciones(g.total < 0)}</select>
      </div>
    )
  }
  return (
    <Hoja titulo="Leer extracto del banco" onCerrar={ui.cerrar} alta>
      <div className="flex flex-col gap-3">
        {leyendo && <p role="status">Leyendo el archivo…</p>}
        {libro && <label className="text-sm font-bold">Hoja del Excel<select className="campo mt-1" disabled={leyendo} value={libro.hoja} onChange={e=>void abrirArchivo(libro.f,Number(e.target.value))}>{libro.nombres.map((x,i)=><option key={i} value={i+1}>{x}</option>)}</select></label>}
        {preparado && previa ? (
          <>
            <div className="rounded-[14px] bg-[#f2f5f6] px-3 py-2.5 text-[13.5px] leading-snug text-tinta2" data-resumen-extracto>
              Es un archivo ya preparado. Se van a traer <b className="text-tinta">{previa.nuevos.length}</b> movimientos.
              {previa.repetidos > 0 && <> <b className="text-tinta">{previa.repetidos}</b> ya estaban apuntados y se saltan.</>}
              {previa.malos > 0 && <> <b className="text-aviso">{previa.malos}</b> filas no se entienden (por ejemplo, una cuenta con otro nombre) y no se traen.</>}
              {previa.nuevos.length > 0 && (previa.nuevos.some((m) => !m.noSaldo) ? ' Algunos cambiarán el saldo.' : ' No cambian ningún saldo.')}
            </div>
            <button className="btn-verde" disabled={!previa.nuevos.length} onClick={traer}>{previa.nuevos.length ? `Traer ${previa.nuevos.length} movimientos` : 'No hay nada nuevo que traer'}</button>
            <button className="btn-claro" onClick={() => { guardarLibro(null); setPreparado(null); setError('') }}>Elegir otro archivo</button>
          </>
        ) : !lineas ? (
          <>
            <p className="nota">En la app de vuestro banco, descargad los movimientos en formato <b>Excel (.xlsx) o CSV</b> (no PDF) y adjuntad aquí el archivo. La app lo procesa en este dispositivo.</p>
            <p className="nota">Pone cada gasto en su categoría, os pregunta solo los que no conoce y se acuerda para la próxima vez. Lo que ya esté apuntado no se repite.</p>
            {tipicas}
            <button className="btn-verde" disabled={leyendo} onClick={() => archivo.current?.click()}>Adjuntar el archivo del banco</button>
          </>
        ) : (
          <>
            <div className="rounded-[14px] bg-[#f2f5f6] px-3 py-2.5 text-[13.5px] leading-snug text-tinta2" data-resumen-extracto>
              He leído <b className="text-tinta">{lineas.length}</b> movimientos (del {fechaCorta(lineas.reduce((a, l) => (l.fecha < a ? l.fecha : a), '9999'))} al {fechaCorta(lineas.reduce((a, l) => (l.fecha > a ? l.fecha : a), ''))}).
              {' '}Se van a traer <b className="text-tinta">{previa?.nuevos.length ?? 0}</b>.
              {(previa?.repetidos ?? 0) > 0 && <> <b className="text-tinta">{previa!.repetidos}</b> ya estaban apuntados y se saltan.</>}
              {prep!.sinDecidir > 0 && <> Quedan <b className="text-aviso">{prep!.sinDecidir}</b> sin decidir: si no eliges, no se traen.</>}
            </div>
            {tipicas}
            {dudas.length > 0 && (
              <div className="rounded-[18px] bg-white px-3.5 py-1" data-dudas>
                <div className="pt-2.5 text-xs font-bold uppercase tracking-wide text-apagado">No los conozco: ¿dónde van?</div>
                <p className="nota mt-1">Van de más a menos dinero. Cada uno dice si salió o entró en la cuenta del extracto. Elige la categoría, o di que es dinero vuestro movido entre cuentas.</p>
                {porDecidir.length > 3 && (
                  <div className="mt-2 rounded-xl bg-fondo px-3 py-2.5" data-todos>
                    <div className="text-[13px] font-semibold">Atajo: poner de golpe los {porDecidir.length} gastos que quedan sin decidir en…</div>
                    <select className="campo mt-1.5 py-2.5 text-[14px]" value="" onChange={(e) => e.target.value && todosA(e.target.value)} aria-label="Poner todos los gastos que quedan en">
                      <option value="">— Elige una categoría —</option>
                      {cfg.categorias.filter((c) => c.tipo === 'gasto').map((c) => <option key={c.n} value={'c:' + c.n}>{c.n}</option>)}
                      <option value="no">No traer ninguno de esos</option>
                    </select>
                    <div className="nota mt-1">Decide antes los que te importen; el resto puedes mandarlo a «Otros» y cambiarlo luego uno a uno.</div>
                  </div>
                )}
                {dudas.map(fila)}
              </div>
            )}
            {sabidas.length > 0 && (
              <div className="rounded-[18px] bg-white px-3.5 py-1" data-sabidas>
                <button className="flex w-full items-center justify-between py-2.5 text-left text-[14px] font-semibold" onClick={() => setVerTodo(!verTodo)} aria-expanded={verTodo}>
                  <span>{sabidas.reduce((a, g) => a + g.n, 0)} ya sé dónde van</span><span className="enlace">{verTodo ? 'Ocultar' : 'Revisar'}</span>
                </button>
                {verTodo && sabidas.map(fila)}
              </div>
            )}
            <label className="flex items-start gap-2.5 px-0.5 text-sm text-tinta2">
              <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-sube" checked={yaPagado} onChange={(e) => setYaPagado(e.target.checked)} />
              <span>Ya están dentro del saldo que tengo puesto en la app (no lo mueven). Quítalo solo si el saldo de la app es de antes de estos movimientos.</span>
            </label>
            <button className="btn-verde" disabled={!previa || (!previa.nuevos.length && !dudas.length)} onClick={traer}>{previa?.nuevos.length ? `Traer ${previa.nuevos.length} movimientos` : 'Guardar lo aprendido'}</button>
            <button className="btn-claro" onClick={() => { guardarLibro(null); setLineas(null); setError('') }}>Elegir otro archivo</button>
          </>
        )}
        <input ref={archivo} type="file" accept=".xlsx,.csv,.txt,text/csv,text/plain,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" data-archivo-banco onChange={e=>{
          const f=e.target.files?.[0]
          e.target.value=''
          if (f) { guardarLibro(null); void abrirArchivo(f) }
        }}/>
        <div className="min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
      </div>
    </Hoja>
  )
}
