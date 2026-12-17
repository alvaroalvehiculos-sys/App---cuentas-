import type { Config, Deuda, Fijo } from '../types'

/** Marca tras la que va el plan (JSON en base64) dentro de un PDF preparado para la app */
export const MARCA_PLAN = 'CUENTAS-PLAN:'

/**
 * Saca el plan de lo que se adjunta o se pega:
 * - un archivo .json de plan,
 * - texto pegado desde un chat (aunque lleve algo alrededor),
 * - o un PDF que traiga los datos dentro, en una línea «%CUENTAS-PLAN:<base64>» al final del archivo.
 * La app no «lee» un PDF cualquiera: no hay forma fiable de entender un documento sin enviarlo a un servicio de fuera.
 */
export function textoDePlan(bytes: Uint8Array): string {
  const esPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46
  if (esPdf) {
    let cola = ''
    for (let i = Math.max(0, bytes.length - 3_000_000); i < bytes.length; i++) cola += String.fromCharCode(bytes[i])
    const i = cola.lastIndexOf(MARCA_PLAN)
    if (i < 0) throw new Error('Este PDF no trae dentro los datos para la app. Pide el plan «preparado para la app de cuentas» o pega el texto del plan.')
    const b64 = (cola.slice(i + MARCA_PLAN.length).match(/^[A-Za-z0-9+/=\s]+/)?.[0] ?? '').replace(/\s/g, '')
    try {
      return new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))
    } catch {
      throw new Error('Los datos del plan que trae el PDF están dañados.')
    }
  }
  return planPegado(new TextDecoder().decode(bytes))
}

/** De un texto pegado, se queda con lo que va entre la primera llave y la última */
export function planPegado(texto: string): string {
  const a = texto.indexOf('{')
  const b = texto.lastIndexOf('}')
  if (a < 0 || b <= a) throw new Error('No encuentro un plan en eso. Tiene que ser el texto que empieza por { y acaba por }.')
  // Las comillas «curvas» que ponen los móviles al copiar se vuelven rectas
  return texto.slice(a, b + 1).replace(/[“”]/g, '"')
}

/** Lo que hay que darle al asistente que prepara el plan para que lo entregue en el formato de la app */
export function instruccionesPlan(deudas: Deuda[]): string {
  return `Prepárame el plan también en el formato de mi app de cuentas. Es un JSON así (solo cambia el plan; no toca movimientos ni saldos):

{"app":"cuentas","tipo":"plan","version":1,
 "config":{
  "planTitulo":"La meta en una frase",
  "planSub":"Una segunda línea, opcional",
  "hitos":[{"m":"2027-03","t":"Título del hito","x":"Detalle, opcional","d":"id de la deuda que queda pagada, opcional"}],
  "calendario":[{"m":"2027-01","sobra":500,"pagos":[{"d":"id de la deuda","a":300}],"ahorro":1200,"nota":"opcional"}],
  "reglas":["opcional: lista de reglas"]},
 "deudas":[{"id":"id de la deuda","orden":1,"nota":"Texto corto, opcional"}]}

"m" es año-mes. "calendario" es el mes a mes: lo que sobra, cuánto va a cada deuda y el ahorro acumulado a fin de mes. Pon todos los meses del plan.
Mis deudas, con el id exacto que tienes que usar:
${deudas.map((d) => `- ${d.id} → ${d.nombre}`).join('\n')}

Dámelo de una de estas dos formas:
1) El JSON en un bloque de texto, para copiarlo y pegarlo en la app.
2) Dentro del propio PDF del plan: al terminar de generar el PDF, añade al final del archivo (después de %%EOF) una línea nueva con
%${MARCA_PLAN}<el JSON en UTF-8 codificado en base64, todo en una línea>
Así adjunto el PDF en la app y se configura solo.`
}

/**
 * Lo que un plan puede cambiar además del plan en sí:
 * - "fijos": gastos fijos por su id. Si ya está, se cambian solo los campos que vienen (null borra el campo);
 *   si no está, se añade (necesita n, a y cat). Con "quitar": true se quita. Los que no vienen no se tocan.
 * - "presupuestos": { "nombre de la categoría": euros al mes } para el día a día.
 * Si un gasto fijo trae una categoría que no existe, se crea como categoría de gastos fijos.
 */
export function cambiosFijos(actual: Config, cfg: { fijos?: unknown; presupuestos?: unknown }): Partial<Config> {
  const cambio: Partial<Config> = {}
  const llano = (t: unknown) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  let categorias = actual.categorias
  if (Array.isArray(cfg.fijos)) {
    let fijos = [...actual.fijos]
    for (const raw of cfg.fijos as Record<string, unknown>[]) {
      const id = typeof raw?.id === 'string' ? raw.id : ''
      if (!id) throw new Error('Cada gasto fijo del plan necesita su "id"')
      const i = fijos.findIndex((f) => f.id === id)
      if (raw.quitar) { if (i >= 0) fijos.splice(i, 1); continue }
      const base: Record<string, unknown> = i >= 0 ? { ...fijos[i] } : { id }
      for (const [k, v] of Object.entries(raw)) {
        if (k === 'quitar' || k === 'id') continue
        if (v === null) delete base[k]
        else base[k] = v
      }
      if (typeof base.n !== 'string' || !base.n.trim() || typeof base.a !== 'number' || !(base.a >= 0) || typeof base.cat !== 'string' || !base.cat.trim())
        throw new Error(`Al gasto fijo «${id}» le falta el nombre, el importe o la categoría`)
      if (!categorias.some((c) => c.tipo === 'gasto' && llano(c.n) === llano(base.cat))) {
        categorias = [...categorias, { n: String(base.cat), tipo: 'gasto', ic: 'receipt', c: '#64748b', fx: true }]
      }
      if (i >= 0) fijos[i] = base as unknown as Fijo
      else fijos = [...fijos, base as unknown as Fijo]
    }
    cambio.fijos = fijos
  }
  if (cfg.presupuestos && typeof cfg.presupuestos === 'object') {
    for (const [n, v] of Object.entries(cfg.presupuestos as Record<string, unknown>)) {
      if (typeof v !== 'number' || !(v >= 0)) throw new Error(`El presupuesto de «${n}» tiene que ser un número de euros`)
      // Primero el nombre exacto; si no, la primera palabra («Ocio y cenas» vale para «Ocio» y al revés)
      const pal = (t: unknown) => llano(t).split(/[^a-zñ0-9]+/)[0]
      let j = categorias.findIndex((c) => c.tipo === 'gasto' && llano(c.n) === llano(n))
      if (j < 0) {
        const parecidas = categorias.flatMap((c, k) => (c.tipo === 'gasto' && pal(c.n) && pal(c.n) === pal(n) ? [k] : []))
        if (parecidas.length === 1) j = parecidas[0]
      }
      if (j < 0) throw new Error(`No hay ninguna categoría «${n}» en la app`)
      categorias = categorias.map((c, k) => (k === j ? { ...c, b: v || undefined } : c))
    }
  }
  if (categorias !== actual.categorias) cambio.categorias = categorias
  return cambio
}
