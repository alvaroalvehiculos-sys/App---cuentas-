import { useEffect, useState, type ReactNode } from 'react'

/** Hoja inferior modal */
export function Hoja(props: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  useEffect(() => {
    const previo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previo
    }
  }, [])
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50" onClick={props.onCerrar}>
      <div
        role="dialog"
        aria-label={props.titulo}
        className="animar-subir max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] dark:bg-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold leading-snug">{props.titulo}</h2>
          <button className="btn-suave !min-h-9 !px-3" onClick={props.onCerrar} aria-label="Cerrar">✕</button>
        </div>
        {props.children}
      </div>
    </div>
  )
}

/** Campo numérico que admite estados intermedios (vacío, coma decimal) */
export function CampoNumero(props: {
  valor: number | undefined
  onCambio: (n: number | undefined) => void
  placeholder?: string
  min?: number
  max?: number
  id?: string
  className?: string
}) {
  const [texto, setTexto] = useState(props.valor == null ? '' : String(props.valor))
  useEffect(() => {
    const actual = texto === '' ? undefined : Number(texto.replace(',', '.'))
    if (actual !== props.valor) setTexto(props.valor == null ? '' : String(props.valor))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.valor])
  return (
    <input
      id={props.id}
      className={props.className ?? 'campo'}
      inputMode="decimal"
      placeholder={props.placeholder}
      value={texto}
      onChange={(e) => {
        const t = e.target.value
        if (!/^\d*[.,]?\d*$/.test(t)) return
        setTexto(t)
        if (t === '' || t === '.' || t === ',') return props.onCambio(undefined)
        let n = Number(t.replace(',', '.'))
        if (props.max != null) n = Math.min(props.max, n)
        if (props.min != null && n < props.min) return props.onCambio(undefined)
        props.onCambio(n)
      }}
    />
  )
}

export function avisar(texto: string) {
  window.dispatchEvent(new CustomEvent('aviso', { detail: texto }))
}

export function Avisos() {
  const [texto, setTexto] = useState<string | null>(null)
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>
    const oir = (e: Event) => {
      setTexto((e as CustomEvent<string>).detail)
      clearTimeout(id)
      id = setTimeout(() => setTexto(null), 2200)
    }
    window.addEventListener('aviso', oir)
    return () => {
      window.removeEventListener('aviso', oir)
      clearTimeout(id)
    }
  }, [])
  if (!texto) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4" role="status">
      <div className="animar-subir rounded-full bg-stone-900 px-4 py-2 text-sm font-medium text-white shadow-lg dark:bg-stone-100 dark:text-stone-900">
        {texto}
      </div>
    </div>
  )
}


export function Segmentos<T extends string>(props: {
  opciones: { valor: T; texto: string }[]
  valor: T
  onCambio: (v: T) => void
  etiqueta: string
}) {
  return (
    <div className="flex rounded-xl bg-stone-200/70 p-1 dark:bg-neutral-800" role="group" aria-label={props.etiqueta}>
      {props.opciones.map((o) => (
        <button
          key={o.valor}
          aria-pressed={o.valor === props.valor}
          onClick={() => props.onCambio(o.valor)}
          className={`min-h-9 flex-1 rounded-lg px-2 text-sm font-medium transition ${
            o.valor === props.valor ? 'bg-white shadow-sm dark:bg-neutral-600' : 'tenue'
          }`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  )
}
