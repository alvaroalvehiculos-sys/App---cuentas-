import { useState } from 'react'
import { conectar, desconectar, sincronizar, useNube, YaHayCasa } from '../lib/nube'

/** Formulario para conectar este móvil con el otro */
export function FormNube(props: { onHecho: () => void }) {
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [espera, setEspera] = useState(false)
  const [sustituir, setSustituir] = useState(false)
  const ir = async (adoptar: boolean) => {
    setError('')
    setEspera(true)
    try {
      await conectar(email, clave, adoptar)
      props.onHecho()
    } catch (e) {
      if (e instanceof YaHayCasa) setSustituir(true)
      else setError((e as Error).message)
    } finally {
      setEspera(false)
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <div><label className="etiqueta" htmlFor="nu-e">Correo de la casa</label><input id="nu-e" className="campo" type="email" autoCapitalize="none" autoCorrect="off" value={email} onChange={(e) => { setEmail(e.target.value); setSustituir(false) }} /></div>
      <div>
        <label className="etiqueta" htmlFor="nu-c">Clave de la casa</label>
        <input id="nu-c" className="campo" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={clave} onChange={(e) => { setClave(e.target.value); setSustituir(false) }} />
        <p className="nota mt-1.5">La misma en los dos móviles, con mayúsculas y minúsculas tal cual. Con ella se cifran los datos antes de salir del móvil. Apuntadla: si se pierde, no se puede recuperar.</p>
      </div>
      <div className="min-h-[18px] text-center text-[13px] font-medium text-baja" role="alert">{error}</div>
      {sustituir ? (
        <>
          <p className="nota text-center">Ya hay cuentas compartidas con ese correo. Si sigues, <b>lo que hay en este móvil se sustituye</b> por lo compartido.</p>
          <button className="btn-oscuro" disabled={espera} onClick={() => ir(true)}>{espera ? 'Conectando…' : 'Sí, usar lo compartido'}</button>
        </>
      ) : (
        <button className="btn-oscuro" disabled={espera || !email.trim() || !clave} onClick={() => ir(false)}>{espera ? 'Conectando…' : 'Conectar'}</button>
      )}
    </div>
  )
}

/** Estado de la conexión, con sus botones */
export function EstadoNube(props: { onConectar: () => void }) {
  const n = useNube()
  const [seguro, setSeguro] = useState(false)
  if (!n.conectada)
    return (
      <>
        <p className="nota -mt-2">Lo que apunte uno le sale al otro. Los datos viajan cifrados con una clave que solo sabéis vosotros: nadie más puede leerlos.</p>
        <button className="btn-oscuro" onClick={props.onConectar}>Conectar este móvil</button>
      </>
    )
  return (
    <>
      <p className="nota -mt-2" data-nube>
        Conectado como <b>{n.email}</b>. {n.error ? <span className="text-baja">{n.error}</span> : n.trabajando && !n.ultima ? 'Poniéndose al día…' : 'Al día.'}
      </p>
      <button className="btn-gris" onClick={() => void sincronizar()}>Poner al día ahora</button>
      <button className="btn-peligro" onClick={async () => { if (!seguro) return setSeguro(true); await desconectar(); setSeguro(false) }}>{seguro ? 'Toca otra vez para confirmar' : 'Dejar de compartir en este móvil'}</button>
    </>
  )
}
