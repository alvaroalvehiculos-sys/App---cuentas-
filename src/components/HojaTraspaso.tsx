import type { Props } from '../ctx'
import { borrarMov, guardarMov } from '../db'
import { gastoCredito } from '../lib/calc'
import { nombrePago } from '../lib/config'
import { ES_DEMO } from '../lib/demo'
import { aTexto, eur, mesDe, moverMes, parseImporte } from '../lib/fmt'
import type { Mov } from '../types'
import { avisar, HojaForm } from './ui'

/** Mover dinero entre vuestras cuentas: baja una, sube la otra y no cuenta como gasto ni como ingreso */
export default function HojaTraspaso({ d, ui, mov, previo }: Props & { mov?: Mov | null; previo?: { de?: string; a?: string } }) {
  const { cfg } = d
  const sitios = [{ v: 'conjunta', t: 'Conjunta' }, ...cfg.cuentas.filter((c) => c.tipo !== 'credito').map((c) => ({ v: c.id, t: c.nombre }))]
  const tarjetas = cfg.cuentas.filter((c) => c.tipo === 'credito')
  const destinos = [...sitios, ...tarjetas.map((c) => ({ v: c.id, t: `Pagar ${c.nombre} (cuando la cobran)` }))]
  const quien = (!ES_DEMO && localStorage.getItem('quien')) || cfg.personas[0] || ''
  const de = mov?.pago ?? previo?.de ?? cfg.cuentas.find((c) => c.tipo === 'personal')?.id ?? 'conjunta'
  const a = mov?.a ?? previo?.a ?? (de === 'conjunta' ? sitios[1]?.v ?? 'conjunta' : 'conjunta')
  const tarjeta = tarjetas.find((c) => c.id === a)
  return (
    <HojaForm
      titulo={mov ? 'Editar traspaso' : 'Mover dinero'}
      intro="Para pasar dinero de una cuenta vuestra a otra. Baja una, sube la otra y no cuenta ni como gasto ni como ingreso."
      campos={[
        { k: 'de', etiqueta: 'Sale de', tipo: 'select', opciones: sitios },
        { k: 'a', etiqueta: 'Va a', tipo: 'select', opciones: destinos },
        { k: 'imp', etiqueta: 'Cuánto (€)', tipo: 'importe' },
        { k: 'fecha', etiqueta: 'Día', tipo: 'fecha' },
        { k: 'nota', etiqueta: 'Nota (si quieres)', tipo: 'texto' },
      ]}
      inicial={{ de, a, imp: mov ? aTexto(mov.importe) : tarjeta && !mov ? aTexto(gastoCredito(d.movs, tarjeta.id, moverMes(mesDe(ui.hoy), -1)) || undefined) : '', fecha: mov?.fecha ?? ui.hoy, nota: mov?.concepto ?? '' }}
      textoGuardar={mov ? 'Guardar' : 'Mover dinero'}
      onGuardar={async (v) => {
        const imp = parseImporte(String(v.imp))
        if (!isFinite(imp) || imp <= 0) return 'Escribe cuánto dinero se mueve.'
        if (v.de === v.a) return 'Elige dos cuentas distintas.'
        if (!v.fecha) return 'Elige el día.'
        await guardarMov({ id: mov?.id, creado: mov?.creado, fecha: String(v.fecha), tipo: 'traspaso', importe: imp, categoria: 'Traspaso', concepto: String(v.nota ?? '').trim(), quien: mov?.quien ?? quien, pago: String(v.de), a: String(v.a), noSaldo: mov?.noSaldo }, cfg)
        if (!ES_DEMO && !mov) localStorage.setItem('quien', quien)
        avisar(mov ? 'Cambios guardados' : `${eur(imp)} de ${nombrePago(cfg, String(v.de))} a ${nombrePago(cfg, String(v.a))}`)
      }}
      onBorrar={mov ? async () => { await borrarMov(mov.id); avisar('Traspaso borrado') } : undefined}
      textoBorrar="Borrar traspaso"
      onCerrar={ui.cerrar}
    />
  )
}
