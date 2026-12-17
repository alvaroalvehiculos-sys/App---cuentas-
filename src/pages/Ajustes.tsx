import { ChevronLeft, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { Cabecera, TituloTarjeta } from '../components/filas'
import { EstadoNube, FormNube } from '../components/Nube'
import { avisar, Hoja, HojaForm, Icono, ICONOS } from '../components/ui'
import HojaExtracto from '../components/HojaExtracto'
import HojaRevisar from '../components/HojaRevisar'
import type { Props } from '../ctx'
import { cambiarConfig, db, exportar, importarArchivo, nuevoId, traerMovs } from '../db'
import { hayPin, pinCorrecto, ponerPin, quitarPin } from '../lib/seguro'
import { COLORES, COLORES_CUENTA } from '../lib/config'
import { aTexto, eur, fechaCorta, mesDe, mesNombre, parseImporte } from '../lib/fmt'
import { ES_DEMO } from '../lib/demo'
import { hayNube } from '../lib/nube-config'
import { movimientosPegados } from '../lib/pegar'
import { instruccionesPlan, planPegado, textoDePlan } from '../lib/planArchivo'
import { aplicarPlan } from '../db'
import type { Categoria, Cuenta, Tipo } from '../types'
import { descargar } from './Resumen'

const TIPOS_CUENTA = [
  { v: 'personal', t: 'Cuenta personal (de uno de los dos)' },
  { v: 'ahorro', t: 'Cuenta de ahorro' },
  { v: 'credito', t: 'Tarjeta de crédito (se cobra al mes siguiente)' },
]

export default function Ajustes({ d, ui }: Props) {
  const { cfg } = d
  const mes = mesDe(ui.hoy)
  const archivo = useRef<HTMLInputElement>(null)

  const hojaSaldo = () =>
    ui.hoja(
      <HojaForm
        titulo="Saldo y meta del plan"
        intro="Pon lo que marca el banco ahora mismo. A partir de aquí la app suma lo que entra y resta lo que sale. Lo que ya tengáis apuntado hasta este momento no se vuelve a restar. Si algún día no cuadra con el banco, vuelve a poner aquí el saldo real."
        campos={[
          { k: 's', etiqueta: 'Saldo en la cuenta conjunta (€)', tipo: 'importe' },
          { k: 'f', etiqueta: 'A fecha de', tipo: 'fecha' },
          { k: 'm', etiqueta: `Meta del plan: saldo a final de ${mesNombre(mes)} (€)`, tipo: 'importe', ayuda: 'Con cuánto queréis llegar a fin de mes. Con la meta puesta, la app os dice cuánto podéis gastar cada día. Déjalo vacío si no queréis meta.' },
        ]}
        inicial={{ s: aTexto(cfg.saldoInicial), f: cfg.fechaInicial ?? ui.hoy, m: aTexto(cfg.metas[mes]) }}
        onGuardar={async (v) => {
          const s = parseImporte(v.s)
          if (!isFinite(s)) return 'Escribe el saldo en euros, por ejemplo 693,50.'
          const igual = s === cfg.saldoInicial && (String(v.f) || ui.hoy) === cfg.fechaInicial
          const metas = { ...cfg.metas }
          const m = parseImporte(v.m)
          if (String(v.m).trim() && !isFinite(m)) return 'La meta tiene que ser una cantidad en euros.'
          if (isFinite(m)) metas[mes] = m
          else delete metas[mes]
          const f = String(v.f) || ui.hoy
          // Si es el saldo de hoy, lo apuntado hoy hasta este momento ya va dentro de la cifra
          await cambiarConfig(igual ? { metas } : { saldoInicial: s, fechaInicial: f, saldoMomento: f === ui.hoy ? new Date().toISOString() : undefined, metas })
          avisar('Saldo actualizado')
        }}
        onCerrar={ui.cerrar}
      />,
    )
  const hojaPersonas = () =>
    ui.hoja(
      <HojaForm
        titulo="Quiénes sois"
        intro="Si cambiáis un nombre, los movimientos ya apuntados conservan el nombre antiguo."
        campos={[{ k: 'a', etiqueta: 'Nombre', tipo: 'texto' }, { k: 'b', etiqueta: 'Nombre (opcional)', tipo: 'texto' }]}
        inicial={{ a: cfg.personas[0] ?? '', b: cfg.personas[1] ?? '' }}
        onGuardar={async (v) => {
          const p = [String(v.a).trim(), String(v.b).trim()].filter(Boolean)
          if (!p.length) return 'Pon al menos un nombre.'
          await cambiarConfig({ personas: p })
        }}
        onCerrar={ui.cerrar}
      />,
    )
  const hojaCuenta = (c?: Cuenta) =>
    ui.hoja(
      <HojaForm
        titulo={c ? c.nombre : 'Nueva cuenta'}
        intro={c ? undefined : 'La cuenta conjunta ya está. Añade aquí las demás: una de ahorro, la personal de cada uno, una tarjeta de crédito…'}
        campos={[{ k: 'n', etiqueta: 'Nombre (corto)', tipo: 'texto' }, ...(c ? [] : [{ k: 't', etiqueta: 'Qué es', tipo: 'select' as const, opciones: TIPOS_CUENTA }]), { k: 'col', etiqueta: 'Color', tipo: 'color' as const, opciones: COLORES_CUENTA.map((x) => ({ v: x, t: x })) }]}
        inicial={{ n: c?.nombre ?? '', t: c?.tipo ?? 'personal', col: c?.color ?? COLORES_CUENTA[cfg.cuentas.length % COLORES_CUENTA.length] }}
        onGuardar={async (v) => {
          const n = String(v.n).trim().slice(0, 24)
          if (!n) return 'Ponle un nombre.'
          await cambiarConfig((k) => ({
            cuentas: c ? k.cuentas.map((x) => (x.id === c.id ? { ...x, nombre: n, color: String(v.col) } : x)) : [...k.cuentas, { id: nuevoId().slice(0, 8), nombre: n, tipo: v.t as Cuenta['tipo'], color: String(v.col) }],
          }))
          avisar('Cuenta guardada')
        }}
        onBorrar={c ? async () => { await cambiarConfig((k) => ({ cuentas: k.cuentas.filter((x) => x.id !== c.id) })) } : undefined}
        textoBorrar="Quitar esta cuenta"
        onCerrar={ui.cerrar}
      />,
    )
  const hojaCierre = () =>
    ui.hoja(
      <HojaForm
        titulo="Cierre de mes"
        intro="Si hay recibos que os cobran a final de mes pero son del mes siguiente (un renting, un préstamo), pon desde qué día. Luego marca qué gastos fijos van así, en Presupuesto. Pon 0 para no usarlo."
        campos={[{ k: 'd', etiqueta: 'Día de cierre (0 = no usar)', tipo: 'importe' }]}
        inicial={{ d: String(cfg.diaCierre || 0) }}
        onGuardar={async (v) => {
          const n = Math.round(Number(v.d))
          if (!(n >= 0 && n <= 31)) return 'Pon un día entre 1 y 31, o 0.'
          await cambiarConfig({ diaCierre: n })
        }}
        onCerrar={ui.cerrar}
      />,
    )

  const guardarCopia = () =>
    ui.hoja(
      <HojaForm
        titulo="Guardar copia"
        intro="Ponle una contraseña y el archivo no se podrá leer sin ella, aunque acabe en otras manos. Apuntadla: si se olvida, esa copia no se puede abrir."
        campos={[{ k: 'c', etiqueta: 'Contraseña de la copia', tipo: 'clave' }, { k: 'sin', etiqueta: 'Guardarla sin contraseña (cualquiera que tenga el archivo podrá leerlo)', tipo: 'check' }]}
        inicial={{ c: '', sin: false }}
        textoGuardar="Guardar copia"
        onGuardar={async (v) => {
          const c = String(v.c)
          if (!v.sin && c.length < 6) return 'Pon una contraseña de al menos 6 letras o números.'
          descargar(`Cuentas copia ${ui.hoy}.json`, await exportar(v.sin ? undefined : c), 'application/json')
          if (!ES_DEMO) localStorage.setItem('copia', ui.hoy)
          avisar('Copia guardada')
        }}
        onCerrar={ui.cerrar}
      />,
    )
  const [conPin, setConPin] = useState(hayPin)
  const hojaPin = () => ES_DEMO ? avisar('El PIN se configura fuera de la demo') :
    ui.hoja(
      <HojaForm
        titulo="Bloqueo con PIN"
        intro={conPin ? 'Escribe el PIN actual. Deja el nuevo vacío para quitar el bloqueo.' : 'La app pedirá este PIN al abrirla en este móvil. Cada móvil tiene el suyo. Si se olvida, hay que borrar la app y recuperar una copia.'}
        campos={[...(conPin ? [{ k: 'a', etiqueta: 'PIN actual', tipo: 'pin' as const }] : []), { k: 'n', etiqueta: conPin ? 'PIN nuevo (vacío = quitar)' : 'PIN (4 a 8 números)', tipo: 'pin' }]}
        inicial={{ a: '', n: '' }}
        onGuardar={async (v) => {
          if (conPin && !(await pinCorrecto(String(v.a)))) return 'El PIN actual no es ese.'
          const n = String(v.n).trim()
          if (!n && conPin) { quitarPin(); setConPin(false); avisar('Bloqueo quitado'); return }
          if (!/^\d{4,8}$/.test(n)) return 'El PIN tiene que tener de 4 a 8 números.'
          await ponerPin(n); setConPin(true); avisar('PIN guardado')
        }}
        onCerrar={ui.cerrar}
      />,
    )
  const cargarCopia = async (f: File | undefined) => {
    if (!f) return
    try {
      const texto = await f.text()
      const esPlan = (() => { try { return JSON.parse(texto)?.tipo === 'plan' } catch { return false } })()
      if (!esPlan && !window.confirm('Recuperar la copia reemplazará las cuentas actuales' + (!ES_DEMO && localStorage.getItem('nube') ? ' y los datos compartidos' : '') + '. ¿Continuar?')) return
      const tipo = await importarArchivo(texto)
      avisar(tipo === 'plan' ? 'Plan actualizado. Lo demás no se ha tocado' : 'Copia recuperada')
      ui.ir(tipo === 'plan' ? 'plan' : 'inicio')
    } catch (e) {
      avisar((e as Error).message)
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
      <button className="flex h-[38px] items-center gap-1 self-start rounded-xl bg-white pl-2 pr-3 text-sm font-semibold" onClick={() => ui.ir('inicio')}><ChevronLeft size={20} />Inicio</button>
      <Cabecera sobre="Vuestros datos y cómo funciona la app" titulo="Ajustes" />

      <div className="tarjeta flex flex-col gap-2.5" data-aldia>
        <TituloTarjeta>Poner al día</TituloTarjeta>
        <p className="nota -mt-2">Cuando cambie el plan o queráis cuadrar con el banco. No borra nada de lo apuntado.</p>
        <button className="btn-verde" onClick={() => ui.hoja(<HojaSaldos d={d} ui={ui} />)}>Poner el dinero de cada cuenta</button>
        <button className="btn-oscuro" onClick={() => ui.hoja(<HojaExtracto d={d} ui={ui} />)} data-extracto>Leer extracto del banco</button>
        <button className="btn-oscuro" onClick={() => ui.hoja(<HojaRevisar d={d} ui={ui} />)} data-revisar-abrir>Revisar los datos (¿hay algo raro?)</button>
        <button className="btn-oscuro" onClick={() => ui.hoja(<HojaPlan d={d} ui={ui} />)}>Cargar un plan nuevo</button>
      </div>

      <div className="tarjeta">
        <TituloTarjeta>Lo principal</TituloTarjeta>
        <Fila a="Saldo de partida y meta del mes" b={(cfg.saldoInicial != null && cfg.fechaInicial ? `${eur(cfg.saldoInicial)} el ${fechaCorta(cfg.fechaInicial)}` : 'Saldo sin poner') + (cfg.metas[mes] != null ? ` · meta ${eur(cfg.metas[mes])}` : ' · sin meta')} onClick={hojaSaldo} />
        <Fila a="Quiénes sois" b={cfg.personas.join(' y ') || 'Sin poner'} onClick={hojaPersonas} />
        <Fila a="Bloqueo con PIN" b={conPin ? 'Activado en este móvil' : 'Sin bloqueo: quien abra la app ve todo'} onClick={hojaPin} />
        <Fila a="Cierre de mes" b={cfg.diaCierre ? `Desde el día ${cfg.diaCierre}, lo marcado cuenta para el mes siguiente` : 'No se usa'} onClick={hojaCierre} />
      </div>

      <div className="tarjeta">
        <TituloTarjeta derecha={<button className="enlace flex items-center gap-1" onClick={() => hojaCuenta()}><Plus size={16} />Añadir</button>}>Cuentas y tarjetas</TituloTarjeta>
        <Fila a="Conjunta" b="La principal: su saldo es el de la portada" />
        {cfg.cuentas.map((c) => <Fila key={c.id} a={c.nombre} b={TIPOS_CUENTA.find((t) => t.v === c.tipo)!.t} onClick={() => hojaCuenta(c)} />)}
        <p className="nota mt-2">En Inicio, toca «Cuenta conjunta» para ver y editar los saldos.</p>
      </div>

      <div className="tarjeta">
        <TituloTarjeta derecha={<button className="enlace flex items-center gap-1" onClick={() => ui.hoja(<HojaCategoria d={d} ui={ui} />)}><Plus size={16} />Añadir</button>}>Categorías</TituloTarjeta>
        <div className="grid grid-cols-4 gap-2">
          {cfg.categorias.map((c) => (
            <button key={c.tipo + c.n} className="flex flex-col items-center gap-1 rounded-2xl bg-fondo px-1 py-2.5 text-center text-[11px] font-semibold leading-tight text-tinta2" onClick={() => ui.hoja(<HojaCategoria d={d} ui={ui} cat={c} />)}>
              <Icono ic={c.ic} c={c.c} t={36} />
              <span>{c.n}</span>
            </button>
          ))}
        </div>
        <p className="nota mt-2.5">Los gastos fijos y los ingresos previstos se añaden en <b>Presupuesto</b>; las deudas, en <b>Deudas</b>; los hitos y reglas, en <b>Plan</b>.</p>
      </div>

      {hayNube() && (
        <div className="tarjeta flex flex-col gap-2.5">
          <TituloTarjeta>Compartir entre los dos móviles</TituloTarjeta>
          <EstadoNube onConectar={() => ui.hoja(<Hoja titulo="Conectar este móvil" onCerrar={ui.cerrar}><FormNube onHecho={() => { avisar('Móvil conectado'); ui.cerrar() }} /></Hoja>)} />
        </div>
      )}

      <div className="tarjeta flex flex-col gap-2.5">
        <TituloTarjeta>Copia de seguridad</TituloTarjeta>
        <p className="nota -mt-2">Guardad una copia de vez en cuando (por ejemplo en Archivos o iCloud), mejor con contraseña.</p>
        <button className="btn-oscuro" onClick={guardarCopia}>Guardar copia</button>
        <button className="btn-gris" onClick={() => archivo.current?.click()}>Recuperar copia</button>
        <input ref={archivo} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { void cargarCopia(e.target.files?.[0]); e.target.value = '' }} />
        <button className="btn-gris" onClick={() => ui.hoja(<HojaPegar d={d} ui={ui} />)}>Traer movimientos (extracto del banco o app antigua)</button>
        <p className="nota">Recuperar una copia sustituye todo lo que haya en este móvil.</p>
      </div>
    </div>
  )
}

function Fila(p: { a: string; b: string; onClick?: () => void }) {
  return (
    <button className="flex w-full items-center justify-between gap-3 border-linea py-2.5 text-left [&+&]:border-t" onClick={p.onClick} disabled={!p.onClick}>
      <span><span className="block text-[15px] font-semibold">{p.a}</span><span className="mt-0.5 block text-xs text-apagado">{p.b}</span></span>
      {p.onClick && <span className="enlace flex-none">Cambiar</span>}
    </button>
  )
}

function HojaCategoria({ d, ui, cat }: Props & { cat?: Categoria }) {
  const [n, setN] = useState(cat?.n ?? '')
  const [tipo, setTipo] = useState<Tipo>(cat?.tipo ?? 'gasto')
  const [clase, setClase] = useState(cat?.fx ? 'fx' : cat?.d ? 'd' : 'otro')
  const [ic, setIc] = useState(cat?.ic ?? 'shapes')
  const [c, setC] = useState(cat?.c ?? COLORES[d.cfg.categorias.length % COLORES.length])
  const [sig, setSig] = useState(!!cat?.sig)
  const [error, setError] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const usada = cat ? d.movs.filter((m) => m.categoria === cat.n && m.tipo === cat.tipo).length : 0
  const guardar = async () => {
    const nombre = n.trim().slice(0, 28)
    if (!nombre) return setError('Ponle un nombre.')
    if (d.cfg.categorias.some((x) => x !== cat && x.n.toLowerCase() === nombre.toLowerCase() && !(cat && x.n === cat.n && x.tipo === cat.tipo))) return setError('Ya hay una categoría con ese nombre.')
    const nueva: Categoria = { ...(cat ?? {}), n: nombre, tipo, ic, c, d: tipo === 'gasto' && clase === 'd' ? true : undefined, fx: tipo === 'gasto' && clase === 'fx' ? true : undefined, sig: sig || undefined }
    await db.transaction('rw', db.movs, db.ajustes, async () => {
      await cambiarConfig((k) => ({
        categorias: cat ? k.categorias.map((x) => (x.n === cat.n && x.tipo === cat.tipo ? nueva : x)) : [...k.categorias, nueva],
        fijos: cat && cat.n !== nombre ? k.fijos.map((f) => (f.cat === cat.n ? { ...f, cat: nombre } : f)) : k.fijos,
        ingresos: cat && cat.n !== nombre ? k.ingresos.map((f) => (f.cat === cat.n ? { ...f, cat: nombre } : f)) : k.ingresos,
      }))
      // Al cambiar el nombre, los movimientos ya apuntados lo siguen
      if (cat && cat.n !== nombre) await db.movs.filter((m) => m.categoria === cat.n && m.tipo === cat.tipo).modify({ categoria: nombre, mod: Date.now() })
    })
    avisar('Categoría guardada')
    ui.cerrar()
  }
  return (
    <Hoja titulo={cat ? 'Cambiar categoría' : 'Nueva categoría'} onCerrar={ui.cerrar}>
      <div className="flex flex-col gap-3">
        <div><label className="etiqueta" htmlFor="cn">Nombre</label><input id="cn" className="campo" maxLength={28} value={n} onChange={(e) => setN(e.target.value)} /></div>
        {!cat && <div><label className="etiqueta" htmlFor="ct">Es de</label><select id="ct" className="campo" value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)}><option value="gasto">Gasto</option><option value="ingreso">Ingreso</option></select></div>}
        {tipo === 'gasto' && !cat?.rol && (
          <div>
            <label className="etiqueta" htmlFor="cc">Qué tipo de gasto</label>
            <select id="cc" className="campo" value={clase} onChange={(e) => setClase(e.target.value)}>
              <option value="d">Del día a día (compra, gasolina, ocio…)</option>
              <option value="otro">De vez en cuando</option>
              <option value="fx">Fijo de todos los meses</option>
            </select>
          </div>
        )}
        {tipo === 'gasto' && d.cfg.diaCierre > 0 && (
          <label className="flex items-center gap-2.5 px-0.5 text-sm text-tinta2"><input type="checkbox" className="h-5 w-5 accent-sube" checked={sig} onChange={(e) => setSig(e.target.checked)} />Del día {d.cfg.diaCierre} en adelante cuenta para el mes siguiente</label>
        )}
        <div>
          <div className="etiqueta">Dibujo</div>
          <div className="grid grid-cols-7 gap-1.5">
            {Object.keys(ICONOS).map((k) => <button key={k} aria-label={k} aria-pressed={k === ic} onClick={() => setIc(k)} className={`grid place-items-center rounded-xl py-1 ${k === ic ? 'bg-white ring-2 ring-tinta' : ''}`}><Icono ic={k} c={c} t={34} /></button>)}
          </div>
        </div>
        <div>
          <div className="etiqueta">Color</div>
          <div className="flex flex-wrap gap-2">{COLORES.map((k) => <button key={k} aria-label={'Color ' + k} onClick={() => setC(k)} className={`h-8 w-8 rounded-full ${k === c ? 'ring-2 ring-tinta ring-offset-2 ring-offset-fondo' : ''}`} style={{ background: k }} />)}</div>
        </div>
        <div className="min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
        <button className="btn-oscuro" onClick={guardar}>Guardar</button>
        {cat && !cat.rol && (
          usada ? <p className="nota text-center">Tiene {usada} {usada === 1 ? 'movimiento apuntado' : 'movimientos apuntados'}: se puede cambiar, pero no quitar.</p> : (
            <button className="btn-peligro" onClick={async () => { if (!confirmar) return setConfirmar(true); await cambiarConfig((k) => ({ categorias: k.categorias.filter((x) => !(x.n === cat.n && x.tipo === cat.tipo)) })); ui.cerrar() }}>{confirmar ? 'Toca otra vez para confirmar' : 'Quitar esta categoría'}</button>
          )
        )}
      </div>
    </Hoja>
  )
}

function HojaPegar({ d, ui }: Props) {
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [parecidos, setParecidos] = useState(true)
  const archivo = useRef<HTMLInputElement>(null)
  const leer = (t: string) => movimientosPegados(t, d.cfg, d.deudas, [...d.movs, ...d.traspasos], parecidos)
  let previa: ReturnType<typeof leer> | null = null
  try { previa = texto.trim() ? leer(texto) : null } catch { previa = null }
  const traer = async () => {
    try {
      const r = leer(texto)
      if (!r.nuevos.length) return setError(r.repetidos ? 'Esos movimientos ya estaban todos.' : 'No he encontrado movimientos en lo que has pegado.')
      await traerMovs(r.nuevos)
      avisar(`${r.nuevos.length} movimientos traídos${r.repetidos ? ` (${r.repetidos} ya estaban)` : ''}`)
      ui.cerrar()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <Hoja titulo="Traer movimientos" onCerrar={ui.cerrar}>
      <div className="flex flex-col gap-3">
        <p className="nota">Adjunta el archivo de movimientos (por ejemplo, el de un extracto del banco ya preparado) o pega aquí la lista con su primera fila de títulos. No se repite lo que ya esté.</p>
        <button className="btn-oscuro" onClick={() => archivo.current?.click()}>Adjuntar archivo de movimientos</button>
        <input ref={archivo} type="file" accept=".csv,.txt,text/csv,text/plain" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setTexto(await f.text()); setError('') } }} data-archivo-movs />
        <textarea className="campo py-3 text-[13px]" rows={6} placeholder="O pega aquí" value={texto} onChange={(e) => { setTexto(e.target.value); setError('') }} />
        <label className="flex items-start gap-2.5 px-0.5 text-sm text-tinta2">
          <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-sube" checked={parecidos} onChange={(e) => setParecidos(e.target.checked)} />
          <span>No traer lo que ya parece apuntado (mismo importe en esos días, o un recibo fijo ya marcado como pagado ese mes)</span>
        </label>
        {previa && <div className="rounded-[14px] bg-[#f2f5f6] px-3 py-2.5 text-[13.5px] leading-snug text-tinta2" data-previa>Se van a traer <b className="text-tinta">{previa.nuevos.length}</b> movimientos{previa.nuevos.length ? <> (del {fechaCorta(previa.nuevos.reduce((a, m) => (m.fecha < a ? m.fecha : a), '9999'))} al {fechaCorta(previa.nuevos.reduce((a, m) => (m.fecha > a ? m.fecha : a), ''))})</> : ''}.{previa.repetidos > 0 && <> <b className="text-tinta">{previa.repetidos}</b> ya estaban y se saltan.</>}{previa.malos > 0 && <> {previa.malos} filas no se entienden.</>}{previa.nuevos.some((m) => !m.noSaldo) ? ' Los que no llevan la nota «ya estaba» cambiarán el saldo.' : previa.nuevos.length ? ' No cambian el saldo: van marcados como ya pagados.' : ''}</div>}
        <div className="min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
        <button className="btn-verde" disabled={!texto.trim()} onClick={traer}>Traer movimientos</button>
      </div>
    </Hoja>
  )
}

/** Todas las cuentas en una pantalla: se escribe lo que marca cada una hoy */
function HojaSaldos({ d, ui }: Props) {
  const { cfg } = d
  const cuentas = cfg.cuentas.filter((c) => c.tipo !== 'credito')
  const [v, setV] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const guardar = async () => {
    const ahora = new Date().toISOString()
    const cambio: Partial<typeof cfg> = {}
    const saldos = { ...cfg.saldos }
    let n = 0
    for (const [k, t] of Object.entries(v)) {
      if (!t.trim()) continue
      const x = parseImporte(t)
      if (!isFinite(x)) return setError('Escribe las cantidades en euros, por ejemplo 693,50.')
      // Lo apuntado hoy hasta este momento ya va dentro de la cifra: no se vuelve a restar
      if (k === 'conjunta') Object.assign(cambio, { saldoInicial: x, fechaInicial: ui.hoy, saldoMomento: ahora })
      else saldos[k] = { saldo: x, fecha: ui.hoy, momento: ahora }
      n++
    }
    if (!n) return setError('Escribe al menos una cantidad.')
    await cambiarConfig({ ...cambio, saldos })
    avisar(n === 1 ? 'Saldo actualizado' : `${n} saldos actualizados`)
    ui.cerrar()
  }
  const fila = (k: string, nombre: string, ahora: string) => (
    <div key={k}>
      <label className="etiqueta" htmlFor={`sal-${k}`}>{nombre}</label>
      <input id={`sal-${k}`} className="campo num" inputMode="decimal" placeholder={ahora} value={v[k] ?? ''} onChange={(e) => { setV({ ...v, [k]: e.target.value }); setError('') }} />
    </div>
  )
  return (
    <Hoja titulo="El dinero de cada cuenta" onCerrar={ui.cerrar}>
      <div className="flex flex-col gap-3">
        <p className="nota">Mira el banco y escribe lo que hay ahora mismo en cada una. Deja en blanco las que no quieras tocar. En gris ves lo que tenía apuntado la app.</p>
        {fila('conjunta', 'Cuenta conjunta (€)', cfg.saldoInicial != null ? `Puesto: ${eur(cfg.saldoInicial)}` : 'Sin poner')}
        {cuentas.map((c) => fila(c.id, `${c.nombre} (€)`, cfg.saldos[c.id] ? `Puesto: ${eur(cfg.saldos[c.id].saldo)}` : 'Sin poner'))}
        <div className="min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
        <button className="btn-verde" onClick={guardar}>Guardar</button>
      </div>
    </Hoja>
  )
}

/** Cargar un plan: adjuntando el archivo (o el PDF preparado para la app) o pegando el texto */
function HojaPlan({ d, ui }: Props) {
  const archivo = useRef<HTMLInputElement>(null)
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const cargar = async (json: string) => {
    try {
      await aplicarPlan(json)
      avisar('Plan actualizado. Lo demás no se ha tocado')
      ui.cerrar()
      ui.ir('plan')
    } catch (e) {
      setError(e instanceof SyntaxError ? 'El texto del plan está cortado o mal copiado. Cópialo entero otra vez.' : (e as Error).message)
    }
  }
  return (
    <Hoja titulo="Cargar un plan nuevo" onCerrar={ui.cerrar}>
      <div className="flex flex-col gap-3">
        <p className="nota">Cambia la meta, los hitos, el mes a mes y el orden de las deudas, y si los trae, gastos fijos y presupuestos. No toca movimientos ni saldos.</p>
        <button className="btn-oscuro" onClick={() => archivo.current?.click()}>Adjuntar el archivo del plan</button>
        <input
          ref={archivo} type="file" accept=".json,.pdf,application/json,application/pdf" className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try { await cargar(textoDePlan(new Uint8Array(await f.arrayBuffer()))) } catch (x) { setError((x as Error).message) }
          }}
        />
        <p className="nota">Vale el archivo del plan o el PDF, si viene preparado para la app. O pega aquí el texto del plan:</p>
        <textarea className="campo py-3 text-[13px]" rows={5} placeholder="Pega aquí el texto que empieza por {" value={texto} onChange={(e) => { setTexto(e.target.value); setError('') }} />
        <div className="min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
        <button className="btn-verde" disabled={!texto.trim()} onClick={() => { try { void cargar(planPegado(texto)) } catch (x) { setError((x as Error).message) } }}>Cargar el plan pegado</button>
        <button
          className="btn-claro"
          onClick={async () => {
            try { await navigator.clipboard.writeText(instruccionesPlan(d.deudas)); avisar('Copiado. Pégalo en el chat donde te hacen el plan') } catch { setError('No he podido copiar. Mantén pulsado y copia a mano.') }
          }}
        >
          Copiar las instrucciones para quien me hace el plan
        </button>
      </div>
    </Hoja>
  )
}
