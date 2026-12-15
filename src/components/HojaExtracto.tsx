import { useMemo, useRef, useState } from 'react'
import type { Props } from '../ctx'
import { cambiarConfig, traerMovs } from '../db'
import { claveBanco, conceptoBanco, leerExtracto, prepararExtracto, type LineaBanco } from '../lib/extracto'
import { eur, fechaCorta } from '../lib/fmt'
import { movimientosPegados } from '../lib/pegar'
import { avisar, Hoja } from './ui'

/** Leer el archivo de movimientos del banco: la app propone dónde va cada uno y solo pregunta lo que no sabe */
export default function HojaExtracto({ d, ui }: Props) {
  const { cfg } = d
  const [lineas, setLineas] = useState<LineaBanco[] | null>(null)
  // Un archivo ya preparado (con su columna de Tipo y Categoría) se trae tal cual, sin preguntar nada
  const [preparado, setPreparado] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [yaPagado, setYaPagado] = useState(true)
  const [verTodo, setVerTodo] = useState(false)
  const archivo = useRef<HTMLInputElement>(null)

  // Las líneas del mismo comercio se deciden de una vez
  const grupos = useMemo(() => {
    const g = new Map<string, { k: string; texto: string; n: number; total: number; que: string; sabia: boolean; fechas: string[] }>()
    for (const l of lineas ?? []) {
      const k = (l.importe < 0 ? 'g|' : 'i|') + claveBanco(l.texto)
      const x = g.get(k) ?? { k, texto: conceptoBanco(l.texto), n: 0, total: 0, que: l.que, sabia: !!l.por, fechas: [] }
      x.n++; x.total += l.importe; x.fechas.push(l.fecha)
      g.set(k, x)
    }
    return [...g.values()]
  }, [lineas])
  const decidir = (k: string, que: string) => setLineas((ls) => (ls ?? []).map((l) => ((l.importe < 0 ? 'g|' : 'i|') + claveBanco(l.texto) === k ? { ...l, que } : l)))
  const dudas = grupos.filter((g) => !g.sabia), sabidas = grupos.filter((g) => g.sabia)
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
        <optgroup label="No es gasto ni ingreso: dinero movido">
          {cfg.cuentas.filter((c) => c.tipo !== 'credito').map((c) => <option key={c.id} value={'t:' + c.id}>{gasto ? 'Pasado a ' : 'Traído de '}{c.nombre}</option>)}
        </optgroup>
      )}
      <option value="no">No traerlo</option>
    </>
  )
  const fila = (g: (typeof grupos)[number]) => (
    <div key={g.k} className="border-linea py-2.5 [&+&]:border-t" data-linea>
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0 truncate text-[14.5px] font-semibold">{g.texto}</div>
        <div className={`num flex-none text-[14.5px] font-bold ${g.total < 0 ? 'text-baja' : 'text-sube'}`}>{g.total > 0 ? '+' : '−'}{eur(Math.abs(g.total))}</div>
      </div>
      <div className="mt-0.5 text-xs text-apagado">{g.n > 1 ? `${g.n} veces` : fechaCorta(g.fechas[0])}</div>
      <select className={`campo mt-1.5 py-2.5 text-[14px] ${g.que ? '' : 'border-aviso text-aviso'}`} value={g.que} onChange={(e) => decidir(g.k, e.target.value)} aria-label={'Dónde va ' + g.texto}>{opciones(g.total < 0)}</select>
    </div>
  )
  return (
    <Hoja titulo="Leer extracto del banco" onCerrar={ui.cerrar} alta>
      <div className="flex flex-col gap-3">
        {preparado && previa ? (
          <>
            <div className="rounded-[14px] bg-[#f2f5f6] px-3 py-2.5 text-[13.5px] leading-snug text-tinta2" data-resumen-extracto>
              Es un archivo ya preparado. Se van a traer <b className="text-tinta">{previa.nuevos.length}</b> movimientos.
              {previa.repetidos > 0 && <> <b className="text-tinta">{previa.repetidos}</b> ya estaban apuntados y se saltan.</>}
              {previa.malos > 0 && <> <b className="text-aviso">{previa.malos}</b> filas no se entienden (por ejemplo, una cuenta con otro nombre) y no se traen.</>}
              {previa.nuevos.length > 0 && (previa.nuevos.some((m) => !m.noSaldo) ? ' Algunos cambiarán el saldo.' : ' No cambian ningún saldo.')}
            </div>
            <button className="btn-verde" disabled={!previa.nuevos.length} onClick={traer}>{previa.nuevos.length ? `Traer ${previa.nuevos.length} movimientos` : 'No hay nada nuevo que traer'}</button>
            <button className="btn-claro" onClick={() => { setPreparado(null); setError('') }}>Elegir otro archivo</button>
          </>
        ) : !lineas ? (
          <>
            <p className="nota">En la app de vuestro banco, descargad los movimientos en formato <b>Excel o CSV</b> (no PDF) y adjuntad aquí el archivo. La app lo lee dentro del móvil: no sale a ningún sitio.</p>
            <p className="nota">Pone cada gasto en su categoría, os pregunta solo los que no conoce y se acuerda para la próxima vez. Lo que ya esté apuntado no se repite.</p>
            <button className="btn-verde" onClick={() => archivo.current?.click()}>Adjuntar el archivo del banco</button>
          </>
        ) : (
          <>
            <div className="rounded-[14px] bg-[#f2f5f6] px-3 py-2.5 text-[13.5px] leading-snug text-tinta2" data-resumen-extracto>
              He leído <b className="text-tinta">{lineas.length}</b> movimientos (del {fechaCorta(lineas.reduce((a, l) => (l.fecha < a ? l.fecha : a), '9999'))} al {fechaCorta(lineas.reduce((a, l) => (l.fecha > a ? l.fecha : a), ''))}).
              {' '}Se van a traer <b className="text-tinta">{previa?.nuevos.length ?? 0}</b>.
              {(previa?.repetidos ?? 0) > 0 && <> <b className="text-tinta">{previa!.repetidos}</b> ya estaban apuntados y se saltan.</>}
              {prep!.sinDecidir > 0 && <> Quedan <b className="text-aviso">{prep!.sinDecidir}</b> sin decidir: si no eliges, no se traen.</>}
            </div>
            {dudas.length > 0 && (
              <div className="rounded-[18px] bg-white px-3.5 py-1" data-dudas>
                <div className="pt-2.5 text-xs font-bold uppercase tracking-wide text-apagado">No los conozco: ¿dónde van?</div>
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
            <button className="btn-claro" onClick={() => { setLineas(null); setError('') }}>Elegir otro archivo</button>
          </>
        )}
        <input ref={archivo} type="file" accept=".csv,.txt,text/csv,text/plain,application/vnd.ms-excel" className="hidden" data-archivo-banco onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = ''
          if (!f) return
          try {
            const t = await f.text()
            const cab = (t.replace(/^\uFEFF/, '').split(/\r?\n/)[0] ?? '').toLowerCase()
            if (/(^|[;,\t])"?tipo/.test(cab) && /categor/.test(cab)) { movimientosPegados(t, cfg, d.deudas, [], true); setPreparado(t); setLineas(null) }
            else { setLineas(leerExtracto(t, cfg, d.movs)); setPreparado(null) }
            setError('')
          } catch (x) { setError((x as Error).message) }
        }} />
        <div className="min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
      </div>
    </Hoja>
  )
}
