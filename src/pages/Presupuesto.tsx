import { CalendarPlus, Check, ChevronDown, Pencil, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { BarraMes, Cabecera, Etiqueta, Hecho, HojaLista, Pildora, TituloTarjeta } from '../components/filas'
import { avisar, Barra, Hoja, HojaForm, IconoCat, Vacio, type Valores } from '../components/ui'
import { quienUltimo, type Props } from '../ctx'
import { useLiveQuery } from 'dexie-react-hooks'
import { cambiarConfig, db, guardarMov, nuevoId } from '../db'
import { delMes, estadoFijos, estadoIngresos, fechaDePago, presuDe, presupuestos, previstoEn, suma, tono } from '../lib/calc'
import { aTexto, cap, eur, eurR, eurS, fechaCorta, mesNombre, moverMes, parseImporte, r2 } from '../lib/fmt'
import { mediaCategoria } from '../lib/vista'
import type { Categoria, Fijo, IngresoPrevisto } from '../types'
import { Tablero, type Pieza } from '../components/Tablero'

/** '' → sin día; número del 1 al 31; null si no vale */
const leerDia = (x: unknown): number | undefined | null => {
  const t = String(x ?? '').trim()
  if (!t) return undefined
  const n = Number(t)
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null
}

export default function Presupuesto({ d, ui }: Props) {
  const { cfg, movs } = d
  const k = ui.mesVista
  const ing = estadoIngresos(cfg, movs, k)
  const fx = estadoFijos(cfg, movs, k)
  const pres = presupuestos(cfg, movs, k).filter((x) => x.b > 0 || x.sp > 0).sort((a, b) => Number(b.b > 0) - Number(a.b > 0) || b.p - a.p || b.sp - a.sp)
  const gastado = suma(delMes(movs, k), 'gasto')
  const ingresado = suma(delMes(movs, k), 'ingreso')
  // Lo cobrado que no corresponde a ningún ingreso previsto (un Bizum, una devolución…)
  const otrosIng = Math.max(0, ingresado - ing.filas.reduce((a, r) => a + r.cobrado, 0))
  const previsto = fx.total + pres.reduce((a, x) => a + x.b, 0)
  const tp = previsto ? gastado / previsto : 0
  const fecha = fechaDePago(k, ui.hoy)
  // Lo del mes que viene que ya está pagado por adelantado
  const sig = moverMes(k, 1)
  const yaSig = new Set(k === ui.hoy.slice(0, 7) ? estadoFijos(cfg, movs, sig).filas.filter((r) => r.pagado > 0).map((r) => r.i.id) : [])
  const catsFijas = cfg.categorias.filter((c) => c.tipo === 'gasto' && c.fx)
  const catsIng = cfg.categorias.filter((c) => c.tipo === 'ingreso')

  const pagarFijo = async (i: Fijo, importe: number, noSaldo: boolean, detalle = '', cuando = fecha) => {
    // Pagado por adelantado: cuenta para el mes siguiente (día 1), pero se guarda el día real en que se pagó
    const adelantado = cuando.slice(0, 7) > ui.hoy.slice(0, 7) && k <= ui.hoy.slice(0, 7)
    await guardarMov({ fecha: cuando, ...(adelantado ? { fechaReal: ui.hoy } : {}), tipo: 'gasto', importe, categoria: i.cat, concepto: detalle ? `${i.n} · ${detalle}` : i.n, quien: quienUltimo(d), pago: 'conjunta', fijo: i.id, noSaldo }, cfg)
    avisar(i.n + (noSaldo ? ' marcado como ya pagado' : (i.multi ? ': pago de ' : ' pagado: ') + eur(importe)))
  }
  const hojaPagarFijo = (i: Fijo, falta = i.a, cuando = fecha) =>
    ui.hoja(
      <HojaForm
        titulo={cuando === fecha ? i.n : `${i.n} · ${mesNombre(cuando.slice(0, 7))}`}
        intro={i.multi
          ? <>{cuando !== fecha && <b className="text-tinta">Contará para {mesNombre(cuando.slice(0, 7))}. </b>}{i.sub || i.cat}. Unos {eur(i.a)} al mes, en varios pagos{i.parte ? ' de ' + eur(i.parte) : ''}.{' '}
              {(() => {
                const ya = delMes(movs, cuando.slice(0, 7)).filter((m) => m.tipo === 'gasto' && m.fijo === i.id)
                return ya.length ? <>Ya apuntado en {mesNombre(cuando.slice(0, 7))}: <b className="text-tinta">{ya.map((m) => `${m.concepto.includes(' · ') ? m.concepto.split(' · ').slice(1).join(' · ') : fechaCorta(m.fechaReal ?? m.fecha)} ${eur(m.importe)}`).join(', ')}</b>. </> : null
              })()}
              {falta > 0 ? `Quedan ${eur(falta)} de lo previsto.` : `Ya se ha llegado a lo previsto; lo que apuntes de más también cuenta.`}</>
          : <>{cuando !== fecha && <b className="text-tinta">Contará para {mesNombre(cuando.slice(0, 7))}. </b>}{i.sub || i.cat}. Gasto fijo de {eur(i.a)} al mes.</>}
        campos={[
          ...(i.multi ? [{ k: 'q', etiqueta: 'De qué es este pago (opcional): luz, agua…', tipo: 'texto' as const }] : []),
          { k: 'a', etiqueta: i.multi ? 'Importe de este pago (€)' : 'Importe de este mes (€)', tipo: 'importe' },
          ...(i.multi ? [] : [{ k: 'siempre', etiqueta: 'Usar este importe todos los meses', tipo: 'check' as const }]),
          { k: 'ya', etiqueta: 'Ya estaba pagado antes de empezar (no cambia el saldo)', tipo: 'check' },
        ]}
        inicial={{ a: cuando !== fecha ? aTexto(i.multi ? i.parte ?? (falta > 0 ? r2(falta) : undefined) : i.a) : i.multi ? aTexto(i.parte) : aTexto(i.a), siempre: false, ya: false, q: '' }}
        textoGuardar="Apuntar pago"
        onGuardar={async (v) => {
          const a = parseImporte(v.a)
          if (!(a > 0)) return 'Escribe el importe en euros.'
          if (v.siempre && a !== i.a) await cambiarConfig((c) => ({ fijos: c.fijos.map((f) => (f.id === i.id ? { ...f, a } : f)) }))
          await pagarFijo(i, a, !!v.ya, String(v.q ?? '').trim().slice(0, 40), cuando)
        }}
        secundario={{ texto: `Cambiar los ${eur(i.a)} previstos, o quitarlo`, accion: () => hojaFijo(i) }}
        lapiz={() => hojaFijo(i)}
        onCerrar={cuando === fecha ? ui.cerrar : abrirSiguiente}
      />,
    )
  const hojaFijo = (i?: Fijo) =>
    ui.hoja(
      <HojaForm
        key={'fijo' + (i?.id ?? '')}
        titulo={i ? 'Cambiar gasto fijo' : 'Nuevo gasto fijo'}
        campos={[
          { k: 'n', etiqueta: 'Nombre', tipo: 'texto' },
          { k: 'a', etiqueta: 'Importe al mes (€)', tipo: 'importe' },
          { k: 'cat', etiqueta: 'Categoría', tipo: 'select', opciones: catsFijas.map((c) => ({ v: c.n, t: c.n })) },
          { k: 'dia', etiqueta: 'Día del mes en que suele cobrarse (opcional)', tipo: 'texto' as const, ayuda: 'Del 1 al 31. Con esto, Inicio os avisa de lo que cae esta semana.' },
          { k: 'sub', etiqueta: 'Nota (opcional)', tipo: 'texto' },
          { k: 'desde', etiqueta: 'Primer mes (vacío = ya se paga)', tipo: 'mes' },
          { k: 'hasta', etiqueta: 'Último mes (vacío = sin fin)', tipo: 'mes' },
          { k: 'multi', etiqueta: 'Se paga en varios pagos durante el mes (cada semana, por ejemplo)', tipo: 'check' },
          { k: 'parte', etiqueta: 'Si es así y siempre es igual, importe de cada pago (€)', tipo: 'importe', ayuda: 'Déjalo vacío si cada pago es distinto (luz, agua, internet…): lo escribirás al apuntarlo.' },
          ...(cfg.diaCierre ? [{ k: 'sig', etiqueta: `Si se cobra del día ${cfg.diaCierre} en adelante, cuenta para el mes siguiente`, tipo: 'check' as const }] : []),
        ]}
        inicial={{ n: i?.n ?? '', a: aTexto(i?.a), cat: i?.cat ?? catsFijas[0]?.n ?? '', sub: i?.sub ?? '', desde: i?.desde ?? '', hasta: i?.hasta ?? '', sig: !!i?.sig, multi: !!i?.multi, parte: aTexto(i?.parte), dia: i?.dia ? String(i.dia) : '' }}
        onGuardar={async (v) => {
          const a = parseImporte(v.a), n = String(v.n).trim()
          if (!n) return 'Ponle un nombre.'
          if (!(a > 0)) return 'Escribe el importe en euros.'
          const parte = parseImporte(v.parte)
          if (v.multi && String(v.parte).trim() && !(parte > 0)) return 'El importe de cada pago tiene que ser una cantidad en euros.'
          const dia = leerDia(v.dia)
          if (dia === null) return 'El día tiene que ser un número del 1 al 31.'
          const f: Fijo = { id: i?.id ?? nuevoId(), n, a, cat: String(v.cat), dia, sub: String(v.sub).trim() || undefined, desde: String(v.desde) || undefined, hasta: String(v.hasta) || undefined, sig: !!v.sig || undefined, multi: !!v.multi || undefined, parte: v.multi && parte > 0 ? parte : undefined }
          await cambiarConfig((c) => ({ fijos: i ? c.fijos.map((x) => (x.id === i.id ? f : x)) : [...c.fijos, f] }))
          avisar('Gasto fijo guardado')
        }}
        onBorrar={i ? async () => { await cambiarConfig((c) => ({ fijos: c.fijos.filter((x) => x.id !== i.id) })); avisar('Gasto fijo quitado') } : undefined}
        textoBorrar="Quitar este gasto fijo"
        onCerrar={ui.cerrar}
      />,
    )
  const hojaCobrar = (i: IngresoPrevisto, cobrado = 0) =>
    ui.hoja(
      <HojaForm
        titulo={i.n}
        intro={cobrado > 0 ? <>Ya ha entrado <b className="text-tinta">{eur(cobrado)}</b> de los {eur(i.a)} previstos. Faltan <b className="text-tinta">{eur(i.a - cobrado)}</b>. Apunta aquí el resto cuando entre. Si escribes menos, seguirá a medias.</> : <>{i.sub ? i.sub + '. ' : ''}Previsto: {eur(i.a)}. Si entra menos (un anticipo), escribe lo que ha entrado: quedará a medias hasta que apuntes el resto.</>}
        campos={[
          { k: 'a', etiqueta: cobrado > 0 ? 'Importe que entra ahora (€)' : 'Importe que ha entrado (€)', tipo: 'importe' },
          { k: 'ya', etiqueta: 'Ya estaba cobrado antes de empezar (no cambia el saldo)', tipo: 'check' },
          ...(cobrado > 0 ? [{ k: 'fin', etiqueta: `Este mes no va a entrar más: darlo por cobrado con ${eur(cobrado)}`, tipo: 'check' as const }] : []),
        ]}
        inicial={{ a: aTexto(r2(i.a - cobrado)), ya: false, fin: false }}
        textoGuardar="Apuntar cobro"
        onGuardar={async (v) => {
          if (v.fin) {
            // Solo este mes: lo previsto pasa a ser lo que entró
            await cambiarConfig((c) => ({ ingresos: c.ingresos.map((x) => (x.id === i.id ? { ...x, porMes: { ...(x.porMes ?? {}), [k]: { a: cobrado, sub: i.sub } } } : x)) }))
            avisar(i.n + ' dado por cobrado')
            return
          }
          const a = parseImporte(v.a)
          if (!(a > 0)) return 'Escribe el importe en euros.'
          await guardarMov({ fecha, tipo: 'ingreso', importe: a, categoria: i.cat, concepto: i.n, quien: i.quien || quienUltimo(d), pago: 'conjunta', prev: i.id, noSaldo: !!v.ya }, cfg)
          avisar(i.n + (v.ya ? ' marcado como ya cobrado' : ' cobrado: ' + eur(a)))
        }}
        secundario={{ texto: 'Cambiar lo previsto, o quitarlo', accion: () => hojaIngreso(cfg.ingresos.find((x) => x.id === i.id)) }}
        lapiz={() => hojaIngreso(cfg.ingresos.find((x) => x.id === i.id))}
        onCerrar={ui.cerrar}
      />,
    )
  const hojaIngreso = (i?: IngresoPrevisto) => {
    // Un ingreso puede tener un importe propio en meses concretos (viene así del plan): ese manda sobre el general.
    // Por eso aquí se enseña y se cambia el importe que de verdad cuenta en el mes que se está viendo.
    const propio = i?.porMes?.[k]
    const otros = Object.keys(i?.porMes ?? {}).filter((m) => m !== k).sort()
    const enVista = i ? previstoEn(i, k)?.a ?? i.a : undefined
    ui.hoja(
      <HojaForm
        key={'ing' + (i?.id ?? '')}
        titulo={i ? 'Cambiar ingreso previsto' : 'Nuevo ingreso previsto'}
        intro={i && (propio || otros.length > 0) ? <>
          {propio && <>{cap(mesNombre(k))} tiene un importe propio: <b className="text-tinta">{eur(propio.a)}</b> (el general es {eur(i.a)}). </>}
          {otros.length > 0 && <>Otros meses con importe propio: {otros.slice(0, 6).map((m) => `${mesNombre(m).slice(0, 3)} ${m.slice(2, 4)} ${eurR(i.porMes![m].a)}`).join(', ')}{otros.length > 6 ? '…' : ''}.</>}
        </> : undefined}
        campos={[
          { k: 'n', etiqueta: 'Nombre', tipo: 'texto' },
          { k: 'a', etiqueta: i ? `Importe de ${mesNombre(k)} (€)` : 'Importe al mes (€)', tipo: 'importe' },
          { k: 'solo', etiqueta: i ? `Solo para ${mesNombre(k)} (los demás meses siguen como estaban)` : `Solo entra en ${mesNombre(k)} (un ingreso extra, de una vez)`, tipo: 'check' as const },
          ...(otros.length ? [{ k: 'todos', etiqueta: `Poner este importe en todos los meses (quita el importe propio de ${otros.length === 1 ? 'otro mes' : `otros ${otros.length} meses`})`, tipo: 'check' as const }] : []),
          { k: 'cat', etiqueta: 'Categoría', tipo: 'select', opciones: catsIng.map((c) => ({ v: c.n, t: c.n })) },
          { k: 'quien', etiqueta: 'De quién', tipo: 'select', opciones: [{ v: '', t: 'De los dos' }, ...cfg.personas.map((p) => ({ v: p, t: p }))] },
          { k: 'dia', etiqueta: 'Día del mes en que suele entrar (opcional)', tipo: 'texto' as const, ayuda: 'Del 1 al 31. Con esto, Inicio os avisa de lo que cae esta semana.' },
          { k: 'sub', etiqueta: 'Nota (opcional)', tipo: 'texto' },
          { k: 'multi', etiqueta: 'Entra en varios pagos sueltos durante el mes', tipo: 'check' },
          { k: 'desde', etiqueta: 'Primer mes (vacío = ya entra)', tipo: 'mes' },
          { k: 'hasta', etiqueta: 'Último mes (vacío = sin fin)', tipo: 'mes' },
        ]}
        inicial={{ n: i?.n ?? '', a: aTexto(enVista), solo: !!propio || !!i?.soloPorMes, todos: false, cat: i?.cat ?? catsIng[0]?.n ?? '', quien: i?.quien ?? '', sub: i?.sub ?? '', multi: !!i?.multi, desde: i?.desde ?? '', hasta: i?.hasta ?? '', dia: i?.dia ? String(i.dia) : '' }}
        onGuardar={async (v: Valores) => {
          const a = parseImporte(v.a), n = String(v.n).trim()
          if (!n) return 'Ponle un nombre.'
          if (!(a >= 0)) return 'Escribe el importe en euros.'
          const dia = leerDia(v.dia)
          if (dia === null) return 'El día tiene que ser un número del 1 al 31.'
          if (v.solo && v.todos) return 'Elige una de las dos casillas: solo este mes o todos los meses.'
          // Solo este mes → importe propio del mes. Si no, es el importe general, y el propio de este mes deja de mandar
          const porMes = v.todos ? {} : { ...(i?.porMes ?? {}) }
          if (v.solo) porMes[k] = { a, sub: propio?.sub ?? i?.sub }
          else delete porMes[k]
          const f: IngresoPrevisto = { ...(i ?? {}), id: i?.id ?? nuevoId(), n, a: v.solo && i ? i.a : a, porMes: Object.keys(porMes).length ? porMes : undefined, soloPorMes: (!i || i.soloPorMes) && Object.keys(porMes).length && v.solo ? true : undefined, cat: String(v.cat), dia, quien: String(v.quien) || undefined, sub: String(v.sub).trim() || undefined, multi: !!v.multi || undefined, desde: String(v.desde) || undefined, hasta: String(v.hasta) || undefined }
          await cambiarConfig((c) => ({ ingresos: i ? c.ingresos.map((x) => (x.id === i.id ? f : x)) : [...c.ingresos, f] }))
          avisar('Ingreso previsto guardado')
        }}
        onBorrar={i ? async () => { await cambiarConfig((c) => ({ ingresos: c.ingresos.filter((x) => x.id !== i.id) })); avisar('Ingreso previsto quitado') } : undefined}
        textoBorrar="Quitar este ingreso previsto"
        onCerrar={ui.cerrar}
      />,
    )
  }
  const hojaPresupuesto = (c: Categoria) =>
    ui.hoja(
      <HojaForm
        titulo={c.n}
        intro={<>¿Cuánto queréis gastar como máximo al mes en {c.n.toLowerCase()}? Pon 0 si no queréis límite.{(() => { const m = mediaCategoria(movs, c.n, ui.hoy); return m && m.media > 0 ? <> De media gastáis <b className="text-tinta">{eurR(m.media)} al mes</b> ({m.n === 1 ? 'el mes pasado' : `últimos ${m.n} meses`}).</> : null })()}{c.bm?.[k] != null && <> Ahora {mesNombre(k)} tiene un límite propio; el de los demás meses es {eurR(c.b ?? 0)}.</>}</>}
        campos={[{ k: 'b', etiqueta: 'Presupuesto (€)', tipo: 'importe' }, { k: 'solo', etiqueta: `Solo para ${mesNombre(k)} (los demás meses siguen como estaban)`, tipo: 'check' }]}
        inicial={{ b: aTexto(presuDe(c, k)), solo: c.bm?.[k] != null }}
        onGuardar={async (v) => {
          const b = parseImporte(v.b)
          if (!(b >= 0)) return 'Escribe una cantidad en euros.'
          await cambiarConfig((k2) => ({
            categorias: k2.categorias.map((x) => {
              if (x.n !== c.n || x.tipo !== 'gasto') return x
              const bm = { ...(x.bm ?? {}) }
              delete bm[k]
              if (v.solo) bm[k] = b
              return { ...x, b: v.solo ? x.b : b, bm: Object.keys(bm).length ? bm : undefined }
            }),
          }))
          avisar(`Presupuesto de ${c.n.toLowerCase()} guardado`)
        }}
        onCerrar={ui.cerrar}
      />,
    )
  // Día a día: el nombre enseña en qué y dónde se ha ido; el dibujo cambia el presupuesto
  const infoCat = (x: (typeof pres)[number]) =>
    ui.hoja(
      <HojaLista
        d={d} ui={ui} titulo={x.c.n} mes={k} porSitio filtro={(m) => m.tipo === 'gasto' && m.categoria === x.c.n} accion={() => hojaPresupuesto(x.c)}
        nota={x.b > 0 ? <>Presupuesto: <b className="text-tinta">{eurR(x.b)}</b>. {x.b - x.sp >= 0 ? <>Quedan <b className="text-sube">{eurR(x.b - x.sp)}</b>.</> : <>Os habéis pasado <b className="text-baja">{eurR(x.sp - x.b)}</b>.</>}</> : 'Sin presupuesto puesto. Toca el lápiz para ponerle un límite.'}
      />,
    )
  // Siempre la versión más reciente (con los últimos movimientos), aunque la hoja se abriera antes
  const pagarRef = useRef(hojaPagarFijo)
  pagarRef.current = hojaPagarFijo
  // Mantener pulsado un ingreso: quitarlo (solo de este mes o para siempre)
  const pulso = useRef<{ t: ReturnType<typeof setTimeout> | null; largo: boolean; x: number; y: number }>({ t: null, largo: false, x: 0, y: 0 })
  const soltar = () => { if (pulso.current.t) clearTimeout(pulso.current.t); pulso.current.t = null }
  const alMantener = (accion: () => void) => ({
    'data-mantener': true,
    onPointerDown: (e: React.PointerEvent) => { soltar(); pulso.current.largo = false; pulso.current.x = e.clientX; pulso.current.y = e.clientY; pulso.current.t = setTimeout(() => { pulso.current.largo = true; navigator.vibrate?.(15); accion() }, 550) },
    onPointerMove: (e: React.PointerEvent) => { if (Math.abs(e.clientX - pulso.current.x) + Math.abs(e.clientY - pulso.current.y) > 12) soltar() },
    onPointerUp: soltar, onPointerLeave: soltar, onPointerCancel: soltar,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  })
  const hojaQuitarIngreso = (i: IngresoPrevisto) => {
    const quitar = async (siempre: boolean) => {
      await cambiarConfig((c) => ({ ingresos: siempre ? c.ingresos.filter((x) => x.id !== i.id) : c.ingresos.map((x) => (x.id === i.id ? { ...x, sinMes: [...new Set([...(x.sinMes ?? []), k])] } : x)) }))
      avisar(siempre ? `${i.n} quitado` : `${i.n} quitado de ${mesNombre(k)}`)
      ui.cerrar()
    }
    ui.hoja(
      <Hoja titulo="Quitar ingreso previsto" onCerrar={ui.cerrar}>
        <div className="flex flex-col gap-2.5" data-quitar-ingreso>
          <p className="nota"><b className="text-tinta">{i.n}</b> · {eur(i.a)} previstos. No se borra ningún cobro ya apuntado: solo deja de salir aquí como previsto. Se puede deshacer.</p>
          <button className="btn-peligro" onClick={() => quitar(true)}>Eliminar para siempre</button>
          <button className="btn-gris" onClick={() => quitar(false)}>Quitar solo de {mesNombre(k)}</button>
          <button className="btn-claro" onClick={ui.cerrar}>No quitar nada</button>
        </div>
      </Hoja>,
    )
  }
  // La lista de gastos del mes que viene; al apuntar uno se vuelve a ella para seguir con el siguiente
  const abrirSiguiente = () => ui.hoja(<HojaSiguiente key={Date.now()} d={d} ui={ui} mes={sig} abrir={(i, falta) => pagarRef.current(i, falta, sig + '-01')} />)
  type FilaFijo = (typeof fx.filas)[number]
  // El dibujo: apuntar un pago o cambiar el gasto fijo. Uno ya pagado del todo solo se puede cambiar
  const editarFijo = (r: FilaFijo) => (r.hecho && !r.i.multi ? hojaFijo(r.i) : hojaPagarFijo(r.i, r.falta))
  // El nombre: lo pagado ese mes y cómo ha ido los anteriores
  const infoFijo = (r: FilaFijo) =>
    ui.hoja(
      <HojaLista
        d={d} ui={ui} titulo={r.i.n} mes={k} filtro={(m) => m.tipo === 'gasto' && m.fijo === r.i.id} accion={() => editarFijo(r)}
        nota={<>Previsto al mes: <b className="text-tinta">{eur(r.i.a)}</b>. {r.hecho ? (r.pagado > r.i.a + 0.009 ? `Se han pagado ${eur(r.pagado - r.i.a)} de más.` : 'Pagado.') : r.pagado > 0 ? <>Faltan <b className="text-aviso">{eur(r.falta)}</b>.</> : 'Aún sin pagar este mes.'}</>}
      />,
    )
  const [verPagados, setVerPagados] = useState(false)
  const pendientes = fx.filas.filter((r) => !r.hecho).sort((a, b) => b.i.a - a.i.a)
  const pagados = fx.filas.filter((r) => r.hecho).sort((a, b) => b.i.a - a.i.a)
  const sinPresu = cfg.categorias.filter((c) => c.tipo === 'gasto' && !c.fx && !c.rol && !pres.some((x) => x.c.n === c.n))

  const piezas: Pieza[] = [
    { id: "p-total", titulo: "Total del mes", desc: "Lo que entra, lo que sale y lo que queda este mes.", el: <>
      <div className="tarjeta" data-total-mes>
        <TituloTarjeta derecha={<Pildora tono={tp > 1.005 ? 'mal' : 'bien'}>{Math.round(tp * 100)}% gastado</Pildora>}>Total del mes</TituloTarjeta>
        <div data-total-ingresado>
          <div className="flex items-baseline justify-between gap-2">
            <div><div className="text-xs font-semibold text-apagado">Ingresado</div><div className="num text-[26px] font-extrabold leading-tight tracking-tight text-sube">{eurS(ingresado)}</div></div>
            <div className="num text-sm font-semibold text-apagado">de {eurR(ing.total)} previstos</div>
          </div>
          <div className="mt-1.5"><Barra p={ing.total ? ingresado / ing.total : ingresado ? 1 : 0} color="#0f9f77" alto={10} /></div>
        </div>
        <div className="mt-3.5" data-total-gastado>
          <div className="flex items-baseline justify-between gap-2">
            <div><div className="text-xs font-semibold text-apagado">Gastado</div><div className={`num text-[26px] font-extrabold leading-tight tracking-tight ${tp > 1.005 ? 'text-baja' : ''}`}>{eurS(gastado)}</div></div>
            <div className="num text-sm font-semibold text-apagado">de {eurR(previsto)} previstos</div>
          </div>
          <div className="mt-1.5"><Barra p={tp} color="#e0533d" alto={10} /></div>
        </div>
        <div className="nota pt-2.5">
          {ingresado - gastado >= 0 ? `Ha entrado ${eurR(ingresado - gastado)} más de lo gastado.` : `Se ha gastado ${eurR(gastado - ingresado)} más de lo que ha entrado.`}{' '}
          {previsto - gastado >= 0 ? `Quedan ${eurR(previsto - gastado)} del presupuesto de ${mesNombre(k)}.` : `Vais ${eurR(gastado - previsto)} por encima del presupuesto.`}
        </div>
      </div>
      </> },
    { id: "p-ingresos", titulo: "Ingresos", desc: "Los ingresos previstos y si ya han entrado.", el: <>
      <div className="tarjeta" data-ingresos>
        <TituloTarjeta derecha={ing.n > 0 && <Pildora tono={ing.pend > 0 ? 'ojo' : 'bien'}>{ing.hechos} de {ing.n} cobrados</Pildora>}>Ingresos previstos</TituloTarjeta>
        {ing.filas.length > 0 && <div className="nota pb-1">{(() => { const c = ingresado - otrosIng, f = ing.total - c; return f > 0.5 ? `Ha entrado ${eurR(c)} de los ${eurR(ing.total)} previstos. Faltan ${eurR(f)}.` : `Ha entrado todo lo previsto: ${eurR(c)}.` })()}</div>}
        {!ing.filas.length && <Vacio>Apuntad aquí lo que entra cada mes (nóminas, ayudas…) para marcarlo como cobrado con un toque.</Vacio>}
        {ing.filas.map((r) => {
          const i = r.i, cero = i.a === 0
          // A la derecha, lo que ha entrado de verdad: verde si está entero, naranja si va a medias y gris (0 €) si aún nada
          const dif = r.cobrado - i.a, pct = i.a ? Math.round((r.cobrado / i.a) * 100) : 0
          const cuando = r.m ? (r.m.noSaldo ? 'Ya estaba cobrado' : 'Cobrado el ' + fechaCorta(r.m.fecha)) : ''
          const estado = cero ? 'nada' : r.hecho ? 'entero' : r.cobrado > 0 ? 'medias' : 'nada'
          const sub = cero ? i.sub || i.cat
            : estado === 'entero' ? (i.multi ? `Completo · ${eur(r.cobrado)} de ${eurR(i.a)}` : dif > 0.009 ? <>{cuando} · <b className="text-sube">{eur(dif)} más</b> de los {eurR(i.a)} previstos</> : cuando)
            : estado === 'medias' ? <><b className="text-aviso">{pct}% cobrado</b> · {eur(r.cobrado)} de {eurR(i.a)} · faltan {eur(i.a - r.cobrado)}</>
            : <><b>0% cobrado</b> · 0 € de {eurR(i.a)} previstos{i.sub ? <><br />{i.sub}</> : ''}</>
          const cifra = cero ? '0 €' : estado === 'nada' ? '0 €' : '+' + (Math.abs(r.cobrado - Math.round(r.cobrado)) > 0.009 ? eur(r.cobrado) : eurR(r.cobrado))
          const colorCifra = estado === 'entero' && !cero ? 'text-sube' : estado === 'medias' ? 'text-aviso' : 'text-apagado'
          return (
            <div key={i.id} className="flex cursor-pointer items-center gap-3 border-linea py-2.5 [&+&]:border-t" style={{ WebkitTouchCallout: 'none', userSelect: 'none', WebkitUserSelect: 'none' }} {...alMantener(() => hojaQuitarIngreso(cfg.ingresos.find((x) => x.id === i.id) ?? i))} onClick={() => { if (pulso.current.largo) { pulso.current.largo = false; return } if (r.parcial) hojaCobrar(i, r.cobrado); else if (r.m) ui.mov(r.m); else if (i.multi) ui.mov(null, { tipo: 'ingreso', cat: i.cat }); else hojaCobrar(i) }} data-fila-ingreso={r.parcial ? 'parcial' : r.hecho ? 'hecho' : 'pendiente'}>
              <IconoCat cfg={cfg} cat={i.cat} />
              <div className="min-w-0 flex-1"><div className="flex items-center gap-1.5"><span className={`min-w-0 truncate text-[15px] font-semibold ${r.hecho ? 'text-apagado' : ''}`}>{i.n}</span><button className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-[#f2f5f6] text-tinta2" onClick={(e) => { e.stopPropagation(); hojaIngreso(cfg.ingresos.find((x) => x.id === i.id)) }} aria-label={'Cambiar lo previsto de ' + i.n} data-lapiz-ingreso><Pencil size={14} /></button></div><div className="mt-0.5 text-xs leading-snug text-apagado">{sub}</div>{estado === 'medias' && <div className="mt-1.5"><Barra p={r.cobrado / i.a} color="#d9a20f" alto={6} /></div>}</div>
              <div className="flex flex-none flex-col items-end gap-1">
                <div className={`num whitespace-nowrap text-[15px] font-bold ${colorCifra}`} data-cifra-ingreso={estado}>{cifra}</div>
                {i.multi ? (r.hecho ? <Hecho>Completo</Hecho> : <BotonFila verde>Apuntar</BotonFila>) : cero ? <Etiqueta>No entra</Etiqueta> : r.parcial ? <BotonFila>Apuntar el resto</BotonFila> : r.m ? <Hecho>Cobrado</Hecho> : <BotonFila verde>Marcar cobrado</BotonFila>}
              </div>
            </div>
          )
        })}
        {ing.filas.length > 0 && (
          <div className="mt-1 rounded-[14px] bg-[#f2f5f6] px-3.5 py-3" data-suma-ingresos>
            <div className="flex items-baseline justify-between gap-2"><b className="text-[15px]">Total cobrado</b><b className="num text-[19px] font-extrabold text-sube">{eur(ingresado)}</b></div>
            <div className="mt-1.5 flex justify-between gap-2 text-[13px] text-tinta2"><span>Previsto para {mesNombre(k)}</span><b className="num text-tinta">{eur(ing.total)}</b></div>
            {otrosIng > 0.005 && <div className="mt-0.5 flex justify-between gap-2 text-[13px] text-tinta2"><span>De eso, fuera de lo previsto</span><b className="num text-tinta">{eur(otrosIng)}</b></div>}
            {(() => { const f = ing.total - (ingresado - otrosIng); return <div className="mt-0.5 flex justify-between gap-2 text-[13px] text-tinta2"><span>{f > 0.005 ? 'Falta por entrar' : f < -0.005 ? 'Ha entrado de más' : 'Todo lo previsto ha entrado'}</span>{Math.abs(f) > 0.005 && <b className={`num ${f > 0 ? 'text-aviso' : 'text-sube'}`}>{eur(Math.abs(f))}</b>}</div> })()}
          </div>
        )}
        <button className="btn-gris mt-2 !min-h-11" onClick={() => hojaIngreso()}><Plus size={18} />Añadir ingreso previsto</button>
        {ing.filas.length > 0 && <p className="nota mt-2">Mantén pulsado un ingreso para quitarlo.</p>}
      </div>
      </> },
    { id: "p-fijos", titulo: "Gastos fijos", desc: "Los recibos del mes y si están pagados.", el: <>
      <div className="tarjeta" data-fijos>
        <TituloTarjeta derecha={fx.filas.length > 0 && <Pildora tono={fx.pend > 0 ? 'ojo' : 'bien'}>{fx.pagados} de {fx.filas.length} pagados</Pildora>}>Gastos fijos</TituloTarjeta>
        {fx.filas.length > 0 && <>
          <Barra p={fx.total ? (fx.total - fx.pend) / fx.total : 0} color={tono(0).fill} fondo={tono(0).track} />
          <div className="nota pb-1 pt-2">{fx.pend > 0 ? `Faltan ${eur(fx.pend)} de ${eur(fx.total)} por pagar.` : `Todos pagados: ${eur(fx.total)}.`}</div>
        </>}
        {!fx.filas.length && <Vacio>Apuntad aquí lo que se paga todos los meses (alquiler, luz, seguros…).</Vacio>}
        {pagados.length > 0 && pendientes.length > 0 && (
          <button className="mt-1 flex w-full items-center justify-between rounded-xl bg-fondo px-3 py-2.5 text-[13px] font-bold text-tinta2" onClick={() => setVerPagados(!verPagados)} aria-expanded={verPagados}>
            <span>Ya pagados: {pagados.length} · {eurR(pagados.reduce((a, r) => a + r.pagado, 0))}</span>
            <ChevronDown size={18} className={verPagados ? 'rotate-180' : ''} />
          </button>
        )}
        {[...pendientes, ...(verPagados || !pendientes.length ? pagados : [])].map((r) => (
          <div key={r.i.id} className="flex cursor-pointer items-center gap-2.5 border-linea py-2 [&+&]:border-t" onClick={() => infoFijo(r)} data-fila-fijo>
            <button className="flex-none rounded-[12px] active:opacity-60" onClick={(e) => { e.stopPropagation(); editarFijo(r) }} aria-label={'Editar o apuntar: ' + r.i.n} data-icono-fijo><IconoCat cfg={cfg} cat={r.i.cat} t={36} /></button>
            <div className="min-w-0 flex-1">
              <div className={`truncate text-[15px] font-semibold ${r.hecho ? 'text-apagado' : ''}`}>{r.i.n}</div>
              {yaSig.has(r.i.id) && <div className="text-[11px] font-semibold text-sube" data-ya-siguiente>✓ El de {mesNombre(sig)} ya está pagado</div>}
              <div className="truncate text-xs text-apagado">
                {r.i.multi
                  ? r.n ? `Pagado ${eur(r.pagado)} de ${eur(r.i.a)} · ${r.n} ${r.n === 1 ? 'pago' : 'pagos'}` : `En varios pagos${r.i.parte ? ' de ' + eur(r.i.parte) : ''}`
                  : r.m ? (r.m.noSaldo ? 'Ya estaba pagado' : 'Pagado el ' + fechaCorta(r.m.fechaReal ?? r.m.fecha)) + (Math.abs(r.m.importe - r.i.a) > 0.009 ? ' · ' + eur(r.m.importe) : '') : [r.i.dia && k === ui.hoy.slice(0, 7) ? 'Día ' + r.i.dia : null, r.i.sub || r.i.cat].filter(Boolean).join(' · ')}
              </div>
            </div>
            <div className={`num flex-none whitespace-nowrap text-right text-[15px] font-bold ${r.hecho ? 'text-apagado' : ''}`}>{r.i.multi && !r.hecho && r.n ? <>{eur(r.falta)}<div className="text-[10px] font-semibold text-apagado">faltan</div></> : eur(r.i.a)}</div>
            {r.hecho
              ? <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-sube text-white" aria-label="Pagado"><Check size={20} strokeWidth={3} /></span>
              : r.i.multi
                ? <button className="grid h-10 w-10 flex-none place-items-center rounded-full border-2 border-[#c4d0d4] bg-white text-tinta2 active:bg-sube active:text-white" aria-label={'Apuntar un pago: ' + r.i.n} onClick={(e) => { e.stopPropagation(); hojaPagarFijo(r.i, r.falta) }}><Plus size={20} strokeWidth={3} /></button>
                : <button className="grid h-10 w-10 flex-none place-items-center rounded-full border-2 border-[#c4d0d4] bg-white text-[#c4d0d4] active:bg-sube active:text-white" aria-label={'Marcar pagado: ' + r.i.n} onClick={(e) => { e.stopPropagation(); void pagarFijo(r.i, r.i.a, false) }}><Check size={20} strokeWidth={3} /></button>}
          </div>
        ))}
        {fx.filas.length > 0 && (
          <div className="mt-1 rounded-[14px] bg-[#f2f5f6] px-3.5 py-3" data-suma-fijos>
            <div className="flex items-baseline justify-between gap-2"><b className="text-[15px]">Total gastos fijos</b><b className="num text-[19px] font-extrabold" data-total-fijos>{eur(fx.total)}</b></div>
            <div className="mt-0.5 text-[13px] text-tinta2">{fx.filas.length === 1 ? '1 gasto fijo' : `${fx.filas.length} gastos fijos`} en {mesNombre(k)}{ing.total > 0 && <> · son el <b className="num text-tinta">{Math.round((fx.total / ing.total) * 100)}%</b> de lo que entra</>}</div>
            <div className="mt-2 flex justify-between gap-2 border-t border-linea pt-2 text-[13px] text-tinta2"><span>Ya pagado</span><b className="num text-sube">{eur(r2(fx.total - fx.pend))}</b></div>
            <div className="mt-0.5 flex justify-between gap-2 text-[13px] text-tinta2"><span>{fx.pend > 0.005 ? 'Falta por pagar' : 'Todo pagado'}</span>{fx.pend > 0.005 && <b className="num text-aviso">{eur(fx.pend)}</b>}</div>
          </div>
        )}
        <button className="btn-gris mt-2 !min-h-11" onClick={() => hojaFijo()}><Plus size={18} />Añadir gasto fijo</button>
        {k === ui.hoy.slice(0, 7) && fx.filas.length > 0 && <button className="btn-gris mt-2 !min-h-11" onClick={abrirSiguiente} data-mes-siguiente><CalendarPlus size={18} />Pagar ya un gasto de {mesNombre(sig)}</button>}
      </div>
      </> },
    { id: "p-diaadia", titulo: "Día a día", desc: "El presupuesto de cada categoría y lo gastado.", el: <>
      <div className="tarjeta" data-diaadia>
        <TituloTarjeta>Día a día</TituloTarjeta>
        {pres.map((x) => {
          const t = tono(x.p)
          return (
            <div key={x.c.n} role="button" tabIndex={0} className="flex w-full cursor-pointer items-center gap-3 border-linea py-2.5 text-left [&+&]:border-t" onClick={() => infoCat(x)} data-fila-dia>
              <button className="flex-none rounded-[14px] active:opacity-60" onClick={(e) => { e.stopPropagation(); hojaPresupuesto(x.c) }} aria-label={'Cambiar el presupuesto de ' + x.c.n} data-icono-dia><IconoCat cfg={cfg} cat={x.c.n} /></button>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-sm font-semibold"><span>{x.c.n}</span><span className="num whitespace-nowrap">{eurR(x.sp)}{x.b > 0 && <span className="font-medium text-apagado"> / {eurR(x.b)}</span>}</span></div>
                {x.c.bm?.[k] != null && <div className="mt-0.5 text-[11px] font-semibold text-petroleo">Límite solo de {mesNombre(k)}</div>}
                {x.b > 0 && <div className="mt-[7px]"><Barra p={x.p} color={t.fill} fondo={t.track} alto={7} minimo /></div>}
                <div className="mt-1.5 flex justify-between text-xs text-apagado"><span style={x.b > 0 ? { color: t.text } : undefined}>{!x.b ? 'Sin límite · toca el dibujo para ponerlo' : x.b - x.sp >= 0 ? 'Quedan ' + eurR(x.b - x.sp) : 'Pasado en ' + eurR(x.sp - x.b)}</span><span>{x.b > 0 ? Math.round(x.p * 100) + '%' : ''}</span></div>
              </div>
            </div>
          )
        })}
        {sinPresu.length > 0 && (
          <div className="mt-2 border-t border-linea pt-3">
            <div className="nota mb-2">Sin presupuesto todavía. Toca una para ponérselo:</div>
            <div className="flex flex-wrap gap-1.5">{sinPresu.map((c) => <button key={c.n} className="rounded-full border border-linea bg-white px-3 py-1.5 text-[13px] font-semibold text-tinta2" onClick={() => hojaPresupuesto(c)}>{c.n}</button>)}</div>
          </div>
        )}
        {(() => {
          // Día a día: lo gastado frente a lo que tenéis puesto de presupuesto
          const pv = pres.reduce((a, x) => a + x.b, 0), gv = pres.reduce((a, x) => a + x.sp, 0)
          if (!pv && !gv) return null
          const pasa = pv > 0 && gv > pv + 0.005
          return (
            <div className={`mt-2 rounded-[14px] px-3.5 py-3 ${pasa ? 'bg-baja/10' : 'bg-[#e6f5ef]'}`} data-suma-variables={pasa ? 'pasa' : 'bien'}>
              <div className="flex items-baseline justify-between gap-2"><b className="text-[15px]">Total día a día</b><b className={`num text-[19px] font-extrabold ${pasa ? 'text-baja' : 'text-sube'}`}>{eur(gv)}</b></div>
              <div className="mt-0.5 flex justify-between gap-2 text-[13px] text-tinta2"><span>Presupuesto puesto</span><b className="num text-tinta">{eur(pv)}</b></div>
              {pv > 0 && <div className="mt-0.5 flex justify-between gap-2 text-[13px] text-tinta2"><span>{pasa ? 'Os habéis pasado' : 'Queda por gastar'}</span><b className={`num ${pasa ? 'text-baja' : 'text-sube'}`}>{eur(Math.abs(pv - gv))}</b></div>}
            </div>
          )
        })()}
      </div>
      </> },
    { id: "p-todo", titulo: "Fijos + día a día", desc: "El total previsto, lo gastado y lo que sobra o falta.", el: (fx.filas.length > 0 || pres.some((x) => x.b > 0)) ? (() => {
        // Fijos + día a día: lo previsto, lo que va saliendo y lo que entra
        const pv = pres.reduce((a, x) => a + x.b, 0)
        const prevTotal = fx.total + pv
        const fijosReal = fx.filas.reduce((a, r) => a + r.pagado, 0)
        const varReal = pres.reduce((a, x) => a + x.sp, 0)
        const real = fijosReal + varReal
        const pasa = real > prevTotal + 0.005
        const margen = ing.total - prevTotal
        return (
          <div className={`rounded-[22px] p-4 ${pasa ? 'bg-baja/10' : 'bg-[#e6f5ef]'}`} data-total-todo={pasa ? 'pasa' : 'bien'}>
            <div className="flex items-baseline justify-between gap-2"><b className="text-base">Fijos + día a día</b><b className={`num text-[22px] font-extrabold tracking-tight ${pasa ? 'text-baja' : 'text-sube'}`} data-total-real>{eur(real)}</b></div>
            <div className="mt-0.5 text-right text-[12.5px] text-tinta2">gastado de <b className="num text-tinta">{eur(prevTotal)}</b> previstos</div>
            <div className="mt-2"><Barra p={prevTotal ? real / prevTotal : 0} color={pasa ? '#e0533d' : '#0f9f77'} fondo="#ffffffb3" alto={10} /></div>
            <div className="mt-3 flex flex-col gap-1 text-[13.5px] text-tinta2">
              <div className="flex justify-between gap-2"><span>Gastos fijos</span><span className="num"><b className="text-tinta">{eurR(fijosReal)}</b> de {eurR(fx.total)}</span></div>
              <div className="flex justify-between gap-2"><span>Día a día</span><span className={`num ${pv > 0 && varReal > pv + 0.005 ? 'text-baja' : ''}`}><b className={pv > 0 && varReal > pv + 0.005 ? 'text-baja' : 'text-tinta'}>{eurR(varReal)}</b> de {eurR(pv)}</span></div>
            </div>
            {ing.total > 0 && (
              <div className="mt-3 border-t border-black/10 pt-3 text-[13.5px] text-tinta2" data-margen={margen >= 0 ? 'sobra' : 'falta'}>
                <div className="flex justify-between gap-2"><span>Previsto que entre</span><b className="num text-tinta">{eurR(ing.total)}</b></div>
                <div className="flex justify-between gap-2"><span>Previsto que salga</span><b className="num text-tinta">{eurR(prevTotal)}</b></div>
                <div className="mt-1 flex justify-between gap-2 text-[14.5px]"><b className="text-tinta">{margen >= 0 ? 'Sobra si se cumple' : 'Falta si se cumple'}</b><b className={`num ${margen >= 0 ? 'text-sube' : 'text-baja'}`}>{margen >= 0 ? '+' : '−'}{eurR(Math.abs(margen))}</b></div>
              </div>
            )}
          </div>
        )
      })() : null },
  ]

  return (
    <div className="flex flex-col gap-3.5">
      <Cabecera sobre="Lo previsto frente a lo gastado" titulo="Presupuesto" />
      <BarraMes ui={ui} />
      <Tablero pagina="presupuesto" d={d} ui={ui} piezas={piezas} k={k} />
      <p className="nota px-1">Cuando os cobren un fijo, toca su <b>círculo</b> y queda apuntado. En fijos y en día a día, toca el <b>nombre</b> para ver la información del mes y el <b>dibujo</b> para editar o apuntar.</p>
    </div>
  )
}

function BotonFila(p: { children: React.ReactNode; verde?: boolean; onClick?: (e: React.MouseEvent) => void }) {
  return <button className={`rounded-[9px] px-3 py-1.5 text-xs font-bold text-white ${p.verde ? 'bg-sube' : 'bg-tinta'}`} onClick={p.onClick}>{p.children}</button>
}

/** Pagar hoy un gasto fijo que es del mes siguiente: se apunta con fecha del día 1 de ese mes y baja el saldo ya */
function HojaSiguiente({ d, ui, mes, abrir }: Props & { mes: string; abrir: (i: Fijo, falta: number) => void }) {
  // Lee los movimientos en vivo: al volver de apuntar uno, ya sale marcado
  const vivos = useLiveQuery(() => db.movs.toArray(), [])
  const movs = vivos ? vivos.filter((m) => !m.borrado && m.tipo !== 'traspaso') : d.movs
  const filas = estadoFijos(d.cfg, movs, mes).filas.sort((a, b) => Number(a.hecho) - Number(b.hecho) || b.i.a - a.i.a)
  return (
    <Hoja titulo={`Gastos de ${mesNombre(mes)}`} onCerrar={ui.cerrar} alta>
      <div className="flex flex-col gap-3" data-hoja-siguiente>
        <p className="nota">Para lo que os cobran a final de mes pero es del mes que viene. Toca uno, escribe lo que has pagado y queda con fecha <b>1 de {mesNombre(mes)}</b>: cuenta para {mesNombre(mes)} y no para este mes. El saldo baja ya, porque el dinero ya ha salido.</p>
        <div className="rounded-[18px] bg-white px-3.5 py-1">
          {filas.map((r) => (
            <button key={r.i.id} className="flex w-full items-center gap-2.5 border-linea py-2.5 text-left [&+&]:border-t" onClick={() => abrir(r.i, r.hecho ? 0 : r.falta)} data-fila-siguiente={r.hecho ? 'hecho' : r.pagado > 0 ? 'medias' : 'nada'}>
              <IconoCat cfg={d.cfg} cat={r.i.cat} t={36} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-[15px] font-semibold ${r.hecho ? 'text-apagado' : ''}`}>{r.i.n}</span>
                <span className={`block truncate text-xs ${r.pagado > 0 && !r.hecho ? 'font-semibold text-aviso' : 'text-apagado'}`}>{r.hecho ? `Ya pagado para ${mesNombre(mes)}${Math.abs(r.pagado - r.i.a) > 0.009 ? ' · ' + eur(r.pagado) : ''}` : r.pagado > 0 ? `Pagado ${eur(r.pagado)} de ${eur(r.i.a)} · faltan ${eur(r.falta)}` : r.i.sub || r.i.cat}</span>
              </span>
              <span className={`num flex-none whitespace-nowrap text-[15px] font-bold ${r.hecho ? 'text-apagado' : ''}`}>{eur(r.i.a)}</span>
              {r.hecho
                ? <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-sube text-white" aria-label="Pagado"><Check size={20} strokeWidth={3} /></span>
                : <span className={`grid h-10 w-10 flex-none place-items-center rounded-full border-2 bg-white ${r.pagado > 0 ? 'border-aviso text-aviso' : 'border-[#c4d0d4] text-[#c4d0d4]'}`}>{r.pagado > 0 ? <Plus size={20} strokeWidth={3} /> : <Check size={20} strokeWidth={3} />}</span>}
            </button>
          ))}
        </div>
      </div>
    </Hoja>
  )
}
