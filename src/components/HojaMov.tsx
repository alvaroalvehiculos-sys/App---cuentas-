import { ArrowLeftRight } from 'lucide-react'
import HojaTraspaso from './HojaTraspaso'
import { ChevronDown, ChevronLeft, Copy, Delete } from 'lucide-react'
import { useState } from 'react'
import { type Props } from '../ctx'
import { borrarMov, guardarMov } from '../db'
import { estadoDeudas } from '../lib/calc'
import { catDe } from '../lib/config'
import { eur, fechaCorta, moverDia, r2 } from '../lib/fmt'
import type { Mov, Tipo } from '../types'
import { avisar, Hoja, IconoCat, Segmentos } from './ui'
import { ES_DEMO } from '../lib/demo'
import { deSiempre } from '../lib/vista'

const aTeclado = (n: number) => {
  const [a, b] = String(n).split('.')
  return b ? `${a},${b.padEnd(2, '0').slice(0, 2)}` : a
}

export default function HojaMov({ d, ui, mov, previo }: Props & { mov?: Mov | null; previo?: { tipo?: Tipo; cat?: string; pago?: string; quien?: string; importe?: number } }) {
  const { cfg } = d
  const hoy = ui.hoy
  const [tipo, setTipo] = useState<Tipo>((mov && mov.tipo !== 'traspaso' ? mov.tipo : null) ?? previo?.tipo ?? 'gasto')
  const [cat, setCat] = useState<string | null>(mov?.categoria ?? previo?.cat ?? null)
  const [paso, setPaso] = useState<1 | 2>(mov || previo?.cat ? 2 : 1)
  const [imp, setImp] = useState(() => (mov ? aTeclado(mov.importe) : previo?.importe ? aTeclado(previo.importe) : ''))
  const [concepto, setConcepto] = useState(mov?.concepto ?? '')
  const [fecha, setFecha] = useState(mov?.fecha ?? hoy)
  const [quien, setQuien] = useState(mov?.quien || previo?.quien || (!ES_DEMO && localStorage.getItem('quien')) || cfg.personas[0] || '')
  // En un ingreso puede venir de alguien de fuera (una empresa, una devolución…): «Otro» y se escribe quién
  const deFuera = !!mov && mov.tipo === 'ingreso' && !!mov.quien && !cfg.personas.includes(mov.quien)
  const [otro, setOtro] = useState(deFuera)
  const [otroNombre, setOtroNombre] = useState(deFuera && mov!.quien !== 'Otro' ? mov!.quien : '')
  const esOtro = otro && tipo === 'ingreso'
  const quienOk = esOtro ? otroNombre.trim().slice(0, 40) || 'Otro' : cfg.personas.includes(quien) || !cfg.personas.length ? quien : cfg.personas[0]
  const [pago, setPago] = useState(mov?.pago ?? previo?.pago ?? 'conjunta')
  const [deuda, setDeuda] = useState<string | null>(mov?.deuda ?? null)
  const [error, setError] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [verFijos, setVerFijos] = useState(false)

  // Los fijos se marcan en Presupuesto: aquí van recogidos para que lo de cada día quede a mano
  const cats = cfg.categorias.filter((c) => c.tipo === tipo)
  const aMano = tipo === 'gasto' ? cats.filter((c) => !c.fx) : cats
  const fijas = tipo === 'gasto' ? cats.filter((c) => c.fx) : []
  // Conceptos que ya habéis escrito en esta categoría, el más reciente primero
  const siempre = !mov && !previo?.cat && tipo === 'gasto' ? deSiempre(d.movs, hoy).filter((x) => cfg.categorias.some((c) => c.n === x.cat && c.tipo === 'gasto')) : []
  const repetir = async () => {
    if (!mov) return
    await guardarMov({ fecha: hoy, tipo: mov.tipo, importe: mov.importe, categoria: mov.categoria, concepto: mov.concepto, quien, pago: mov.pago, deuda: mov.deuda }, cfg)
    if (!ES_DEMO) localStorage.setItem('quien', quien)
    avisar(`Repetido hoy: ${eur(mov.importe)}`)
    ui.setMesVista(hoy.slice(0, 7))
    ui.cerrar()
  }
  const usados = cat ? [...new Set([...d.movs].filter((m) => m.categoria === cat && m.tipo === tipo && m.concepto && !m.fijo && !m.prev).sort((a, b) => b.creado.localeCompare(a.creado)).map((m) => m.concepto))].slice(0, 6) : []

  const pagos = [
    { valor: 'conjunta', texto: 'Conjunta' },
    ...cfg.cuentas.filter((c) => c.tipo === 'personal' || (c.tipo === 'credito' && tipo === 'gasto')).map((c) => ({ valor: c.id, texto: c.nombre })),
    ...(tipo === 'gasto' ? [{ valor: 'efectivo', texto: 'Efectivo' }] : []),
  ]
  const pagoOk = pagos.some((p) => p.valor === pago) ? pago : 'conjunta'
  const esDeuda = tipo === 'gasto' && !!cat && catDe(cfg, cat).rol === 'deudas'
  const manuales = estadoDeudas(d.deudas, d.movs, hoy).lista.filter((x) => !x.auto)
  const deudaOk = esDeuda ? deuda ?? manuales.find((x) => x.queda > 0)?.id ?? null : null

  const tecla = (k: string) => {
    setError('')
    setImp((s) => {
      if (k === 'del') return s.slice(0, -1)
      if (k === ',') return s.includes(',') ? s : (s || '0') + ','
      const [e, dec] = s.split(',')
      if (dec !== undefined) return dec.length < 2 ? s + k : s
      return (e || '').length < 6 ? (s === '0' ? '' : s) + k : s
    })
  }
  const guardar = async () => {
    const importe = r2(Number(imp.replace(',', '.')))
    if (!(importe > 0)) return setError('Escribe el importe con el teclado.')
    let texto = concepto.trim().slice(0, 120)
    if (esDeuda && deudaOk && !texto) texto = 'Pago a ' + (d.deudas.find((x) => x.id === deudaOk)?.nombre ?? '')
    await guardarMov({ ...(mov ?? {}), id: mov?.id, creado: mov?.creado, fecha, tipo, importe, categoria: cat!, concepto: texto, quien: quienOk, pago: pagoOk, deuda: deudaOk ?? undefined }, cfg)
    if (!ES_DEMO && !esOtro) localStorage.setItem('quien', quienOk)
    avisar(mov ? 'Cambios guardados' : `${tipo === 'gasto' ? 'Gasto' : 'Ingreso'} de ${eur(importe)} apuntado`)
    ui.setMesVista(fecha.slice(0, 7))
    ui.cerrar()
  }

  const [ent, dec] = (imp || '0').split(',')
  const mostrado = Number(ent || 0).toLocaleString('es-ES').replace(/,/g, '.') + (dec !== undefined ? ',' + dec : '')
  const cual = fecha === hoy ? 'hoy' : fecha === moverDia(hoy, -1) ? 'ayer' : 'otra'

  return (
    <Hoja titulo={paso === 1 ? (mov ? 'Cambiar categoría' : '¿En qué?') : mov ? 'Editar movimiento' : tipo === 'gasto' ? 'Nuevo gasto' : 'Nuevo ingreso'} onCerrar={ui.cerrar} alta>
      {paso === 1 ? (
        <div>
          <div className="flex"><Segmentos etiqueta="Tipo" valor={tipo} onCambio={setTipo} opciones={[{ valor: 'gasto', texto: 'Gasto' }, { valor: 'ingreso', texto: 'Ingreso' }]} /></div>
          {!mov && (
            <button className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl border border-linea bg-white py-2.5 text-[14px] font-semibold text-tinta2 active:scale-[0.98]" onClick={() => ui.hoja(<HojaTraspaso d={d} ui={ui} />)} data-mover>
              <ArrowLeftRight size={17} />Mover dinero entre cuentas
            </button>
          )}
          {siempre.length > 0 && (
            <div className="mt-3.5" data-siempre>
              <div className="text-xs font-semibold text-apagado">Lo de siempre</div>
              <div className="-mx-1 mt-1.5 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
                {siempre.map((x) => (
                  <button key={x.cat + x.concepto} className="flex flex-none items-center gap-2 whitespace-nowrap rounded-2xl bg-white py-1.5 pl-1.5 pr-3 text-[13.5px] font-semibold active:scale-[0.97]" onClick={() => { setCat(x.cat); setConcepto(x.concepto); if (x.importe) setImp(aTeclado(x.importe)); setPaso(2) }}>
                    <IconoCat cfg={cfg} cat={x.cat} t={30} />
                    <span>{x.concepto}{x.importe ? <span className="num font-medium text-apagado"> · {eur(x.importe).replace(',00', '')}</span> : ''}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="mt-3.5 grid grid-cols-4 gap-2.5">
            {[...aMano, ...(verFijos || !aMano.length ? fijas : [])].map((c) => (
              <button key={c.n} className="flex min-h-[94px] flex-col items-center gap-1.5 rounded-2xl bg-white px-1 pb-2.5 pt-3 text-center text-[11.5px] font-semibold leading-tight text-tinta2 active:scale-[0.97]" onClick={() => { setCat(c.n); setPaso(2) }}>
                <IconoCat cfg={cfg} cat={c.n} t={44} />
                <span>{c.n}</span>
              </button>
            ))}
          </div>
          {fijas.length > 0 && aMano.length > 0 && (
            <button className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl py-3 text-[13px] font-bold text-tinta2" onClick={() => setVerFijos(!verFijos)} aria-expanded={verFijos}>
              {verFijos ? 'Ocultar los gastos fijos' : 'Ver también los gastos fijos (alquiler, recibos…)'}<ChevronDown size={16} className={verFijos ? 'rotate-180' : ''} />
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col">
          <button className="flex w-full items-center gap-2.5 rounded-2xl bg-white py-2 pl-2 pr-3 text-left" onClick={() => setPaso(1)}>
            <ChevronLeft size={18} className="text-apagado" />
            <IconoCat cfg={cfg} cat={cat!} t={38} />
            <b className="flex-1 text-[15px]">{cat}</b>
            <span className="text-xs font-semibold text-sube">Cambiar</span>
          </button>
          <div className={`num overflow-hidden whitespace-nowrap pb-1.5 pt-4 text-center text-[46px] font-extrabold tracking-tight ${imp ? (tipo === 'ingreso' ? 'text-sube' : 'text-tinta') : 'text-[#b8c6cb]'}`} data-importe>
            {tipo === 'ingreso' && imp ? '+' : ''}{mostrado}<small className="ml-1 text-[28px] font-bold text-apagado">€</small>
          </div>
          <input className="campo" placeholder="Concepto (opcional): súper, gasolinera…" maxLength={120} value={concepto} onChange={(e) => setConcepto(e.target.value)} />
          {usados.length > 0 && !mov && (
            <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]" data-usados>
              {usados.map((u) => (
                <button key={u} className={`flex-none whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-semibold ${concepto === u ? 'border-tinta bg-tinta text-white' : 'border-linea bg-white text-tinta2'}`} onClick={() => setConcepto(concepto === u ? '' : u)}>{u}</button>
              ))}
            </div>
          )}
          <Fila etiqueta="Fecha">
            <div className="relative flex flex-1">
              <Segmentos etiqueta="Fecha" valor={cual} onCambio={(v) => v !== 'otra' && setFecha(v === 'hoy' ? hoy : moverDia(hoy, -1))} opciones={[{ valor: 'hoy', texto: 'Hoy' }, { valor: 'ayer', texto: 'Ayer' }, { valor: 'otra', texto: cual === 'otra' ? fechaCorta(fecha) : 'Otro día' }]} />
              <input type="date" aria-label="Elegir fecha" className="absolute bottom-0 right-0 top-0 w-1/3 opacity-0" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
            </div>
          </Fila>
          {(cfg.personas.length > 1 || tipo === 'ingreso') && (
            <Fila etiqueta={tipo === 'ingreso' ? 'De quién' : 'Quién'}>
              <Segmentos etiqueta="Quién" valor={esOtro ? '~otro' : quienOk} onCambio={(v) => { if (v === '~otro') setOtro(true); else { setOtro(false); setQuien(v) } }} opciones={[...cfg.personas.map((p) => ({ valor: p, texto: p })), ...(tipo === 'ingreso' ? [{ valor: '~otro', texto: 'Otro' }] : [])]} />
            </Fila>
          )}
          {esOtro && <input className="campo mt-2" value={otroNombre} onChange={(e) => setOtroNombre(e.target.value)} placeholder="¿Quién ha hecho el ingreso? (una empresa, un familiar…)" maxLength={40} aria-label="Quién ha hecho el ingreso" autoFocus data-otro-quien />}
          {pagos.length > 1 && (
            <Fila etiqueta={tipo === 'gasto' ? 'Pago' : 'Entra en'}><Segmentos etiqueta="Pago" valor={pagoOk} onCambio={setPago} opciones={pagos} columnas={Math.min(3, pagos.length)} /></Fila>
          )}
          {esDeuda && manuales.length > 0 && (
            <Fila etiqueta="A quién">
              <div className="flex flex-1 flex-wrap gap-1.5">
                {manuales.map((x) => (
                  <button key={x.id} onClick={() => setDeuda(x.id)} className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold ${deudaOk === x.id ? 'border-tinta bg-tinta text-white' : 'border-linea bg-white text-tinta2'}`}>{x.nombre}</button>
                ))}
              </div>
            </Fila>
          )}
          <div className="mt-3.5 grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'].map((k) => (
              <button key={k} className="grid h-[50px] place-items-center rounded-xl bg-white text-[22px] font-semibold active:bg-[#dfe8ea]" onClick={() => tecla(k)} aria-label={k === 'del' ? 'Borrar' : k}>
                {k === 'del' ? <Delete size={22} /> : k}
              </button>
            ))}
          </div>
          <div className="mt-2 min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
          <div className="mt-2 flex flex-col gap-2">
            <button className="btn-verde" onClick={guardar}>{tipo === 'gasto' ? 'Guardar gasto' : 'Guardar ingreso'}</button>
            {mov && !mov.fijo && !mov.prev && mov.fecha !== hoy && (
              <button className="btn-claro" onClick={repetir} data-repetir><Copy size={18} />Repetirlo hoy</button>
            )}
            {mov && (
              <button className="btn-peligro" onClick={async () => { if (!confirmar) return setConfirmar(true); await borrarMov(mov.id); avisar('Movimiento eliminado'); ui.cerrar() }}>
                {confirmar ? 'Toca otra vez para eliminarlo' : 'Eliminar movimiento'}
              </button>
            )}
          </div>
        </div>
      )}
    </Hoja>
  )
}

function Fila(props: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="mt-2.5 flex items-center gap-2.5">
      <span className="w-[58px] flex-none text-xs font-semibold text-apagado">{props.etiqueta}</span>
      {props.children}
    </div>
  )
}
