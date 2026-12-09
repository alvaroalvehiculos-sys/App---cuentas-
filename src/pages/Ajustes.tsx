import { useRef, useState } from 'react'
import { avisar, CampoNumero, Segmentos } from '../components/ui'
import { exportar, guardarAjustes, importar } from '../db'
import type { Ajustes as TAjustes, Quien } from '../types'

/** Formulario de datos de la casa; sirve para la bienvenida y para Ajustes */
export function FormularioAjustes({ valor, onCambio }: { valor: TAjustes; onCambio: (a: TAjustes) => void }) {
  const set = (c: Partial<TAjustes>) => onCambio({ ...valor, ...c })
  return (
    <div className="space-y-4">
      <section className="tarjeta space-y-3">
        <h2 className="font-bold">¿Quiénes sois?</h2>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="etiqueta" htmlFor="nombre-a">Tu nombre</label><input id="nombre-a" className="campo" value={valor.nombres.a} onChange={(e) => set({ nombres: { ...valor.nombres, a: e.target.value } })} placeholder="Álvaro" /></div>
          <div><label className="etiqueta" htmlFor="nombre-b">Tu pareja</label><input id="nombre-b" className="campo" value={valor.nombres.b} onChange={(e) => set({ nombres: { ...valor.nombres, b: e.target.value } })} placeholder="Ana" /></div>
        </div>
      </section>
      <section className="tarjeta space-y-3">
        <h2 className="font-bold">Vuestro ahorro</h2>
        <div><label className="etiqueta" htmlFor="inicial">¿Cuánto tenéis ahorrado hoy? (€)</label><CampoNumero id="inicial" valor={valor.ahorroInicial || undefined} onCambio={(n) => set({ ahorroInicial: n ?? 0 })} placeholder="0" max={100000000} /></div>
        <div><label className="etiqueta" htmlFor="obj-mes">¿Cuánto queréis ahorrar cada mes? (€)</label><CampoNumero id="obj-mes" valor={valor.objetivoMes || undefined} onCambio={(n) => set({ objetivoMes: n ?? 0 })} placeholder="300" max={1000000} /></div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="etiqueta" htmlFor="meta-nombre">Una meta (opcional)</label><input id="meta-nombre" className="campo" value={valor.meta?.nombre ?? ''} onChange={(e) => set({ meta: { nombre: e.target.value, importe: valor.meta?.importe ?? 0 } })} placeholder="Colchón, coche…" /></div>
          <div><label className="etiqueta" htmlFor="meta-importe">¿Cuánto? (€)</label><CampoNumero id="meta-importe" valor={valor.meta?.importe || undefined} onCambio={(n) => set({ meta: { nombre: valor.meta?.nombre ?? 'Meta', importe: n ?? 0 } })} placeholder="10000" max={100000000} /></div>
        </div>
      </section>
    </div>
  )
}

export default function Ajustes({ ajustes, quien, onQuien }: { ajustes: TAjustes; quien: Quien; onQuien: (q: Quien) => void }) {
  const [borrador, setBorrador] = useState(ajustes)
  const archivo = useRef<HTMLInputElement>(null)
  const cambiar = (a: TAjustes) => { setBorrador(a); guardarAjustes(a) }
  const guardarCopia = async () => {
    const nombre = `cuentas-${new Date().toISOString().slice(0, 10)}.json`
    const fichero = new File([await exportar()], nombre, { type: 'application/json' })
    if (navigator.canShare?.({ files: [fichero] })) {
      try { await navigator.share({ files: [fichero], title: 'Copia de las cuentas' }); avisar('Copia guardada') } catch { /* cancelado */ }
      return
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(fichero); a.download = nombre; a.click()
    URL.revokeObjectURL(a.href); avisar('Copia descargada')
  }
  return (
    <div className="space-y-4">
      <h1 className="px-1 text-lg font-extrabold">Ajustes</h1>
      <section className="tarjeta space-y-2">
        <h2 className="font-bold">Este móvil es de…</h2>
        <Segmentos etiqueta="De quién es este móvil" valor={quien === 'ab' ? 'a' : quien} onCambio={onQuien} opciones={[{ valor: 'a', texto: borrador.nombres.a || 'Yo' }, { valor: 'b', texto: borrador.nombres.b || 'Pareja' }]} />
        <p className="tenue text-xs">Así lo que apuntes desde aquí sale a tu nombre sin tener que elegirlo cada vez.</p>
      </section>
      <FormularioAjustes valor={borrador} onCambio={cambiar} />
      <section className="tarjeta space-y-2">
        <h2 className="font-bold">Copia de seguridad</h2>
        <p className="tenue text-xs">De momento los datos están solo en este móvil. Guarda una copia de vez en cuando.</p>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-primario" onClick={guardarCopia}>Guardar copia</button>
          <button className="btn-suave" onClick={() => archivo.current?.click()}>Recuperar copia</button>
        </div>
        <input
          ref={archivo} type="file" accept="application/json,.json" className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f || !confirm('Esto sustituye todo lo que hay ahora por lo de la copia. ¿Seguir?')) return
            try { await importar(await f.text()); avisar('Copia recuperada'); location.reload() } catch (err) { alert((err as Error).message) }
          }}
        />
      </section>
      <p className="tenue px-1 text-[11px]">Nuestras cuentas · v1.0 · Los datos no salen de este dispositivo.</p>
    </div>
  )
}
