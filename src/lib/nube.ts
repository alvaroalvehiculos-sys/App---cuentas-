// Compartir entre los dos móviles.
// Cada dato sale del móvil ya cifrado (AES-GCM) con una clave que se saca de la «clave de la casa».
// El servidor solo guarda texto ilegible: ni quien lo aloja ni nadie más puede leerlo.
import { useSyncExternalStore } from 'react'
import { db } from '../db'
import type { Config, Deuda, Mov } from '../types'
import { NUBE } from './nube-config'
import { ES_DEMO } from './demo'

const K = 'nube'
export const K_SUBIR = 'nube-subir'
interface Sesion { email: string; uid: string; refresh: string; clave: string; disp: string; epoca?: string; visto?: Record<string, number> }
interface Sobre { m: number; d: string }
interface Remoto { meta?: { epoca?: string; revs?: Record<string, number> }; config?: Sobre; movs?: Record<string, Sobre>; deudas?: Record<string, Sobre> }
interface Indice { config: number; movs: Record<string, number>; deudas: Record<string, number> }

export class YaHayCasa extends Error {}
class ErrorNube extends Error {
  codigo: string
  constructor(codigo: string) { super(codigo); this.codigo = codigo }
}

const b64 = (b: ArrayBuffer | Uint8Array) => { let s = ''; for (const x of new Uint8Array(b as ArrayBuffer)) s += String.fromCharCode(x); return btoa(s) }
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

// ---------- estado visible ----------
export interface EstadoNube { conectada: boolean; email?: string; trabajando?: boolean; ultima?: number; error?: string }
const leerSesion = (): Sesion | null => { if (ES_DEMO) return null; try { return JSON.parse(localStorage.getItem(K) ?? 'null') } catch { return null } }
const guardarSesion = (s: Sesion) => { if (!ES_DEMO) localStorage.setItem(K, JSON.stringify(s)) }
let estado: EstadoNube = { conectada: !!leerSesion(), email: leerSesion()?.email }
const oyentes = new Set<() => void>()
function poner(c: Partial<EstadoNube>) { estado = { ...estado, ...c }; oyentes.forEach((f) => f()) }
export const useNube = () => useSyncExternalStore((f) => { oyentes.add(f); return () => oyentes.delete(f) }, () => estado)

// ---------- claves ----------
/** De la clave de la casa salen dos cosas distintas: la llave que cifra (no sale del móvil) y la contraseña de la cuenta */
async function derivar(email: string, clave: string) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode('cuentas-casa:' + email), iterations: 250000, hash: 'SHA-256' }, base, 512))
  return { aes: b64(bits.slice(0, 32)), pass: [...bits.slice(32)].map((x) => x.toString(16).padStart(2, '0')).join('') }
}
const llave = (s: Sesion) => crypto.subtle.importKey('raw', deB64(s.clave) as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt'])
async function cerrar(k: CryptoKey, dato: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(dato))))
  const junto = new Uint8Array(12 + c.length)
  junto.set(iv); junto.set(c, 12)
  return b64(junto)
}
async function abrir<T>(k: CryptoKey, texto: string): Promise<T> {
  const b = deB64(texto)
  try {
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) as BufferSource }, k, b.slice(12) as BufferSource)))
  } catch {
    throw new Error('Los datos compartidos están cifrados con otra clave. Desconecta y vuelve a conectar con la clave buena.')
  }
}

// ---------- red ----------
async function pedir(url: string, init?: RequestInit) {
  let r: Response
  try { r = await fetch(url, init) } catch { throw new ErrorNube('SIN_RED') }
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new ErrorNube(String(j?.error?.message ?? j?.error ?? r.status))
  return j
}
const cuenta = (accion: string, email: string, password: string) =>
  pedir(`${NUBE.auth}/accounts:${accion}?key=${NUBE.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) })

let pase: { token: string; caduca: number; uid: string } | null = null
async function token(s: Sesion): Promise<string> {
  if (pase && pase.uid === s.uid && pase.caduca > Date.now() + 60000) return pase.token
  const j = await pedir(`${NUBE.token}/token?key=${NUBE.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refresh) })
  pase = { token: j.id_token, caduca: Date.now() + Number(j.expires_in) * 1000, uid: s.uid }
  if (j.refresh_token && j.refresh_token !== s.refresh) guardarSesion({ ...(leerSesion() ?? s), refresh: j.refresh_token })
  return pase.token
}
async function bd(s: Sesion, metodo: string, camino: string, cuerpo?: unknown) {
  return pedir(`${NUBE.db}/casas/${s.uid}${camino}.json?auth=${encodeURIComponent(await token(s))}`, { method: metodo, ...(cuerpo === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }) })
}

// ---------- datos de este móvil ----------
const configLocal = async () => (await db.ajustes.get('config'))?.valor as Config | undefined
const INDICE = 'nube-remoto'
const leerIndice = async (): Promise<Indice> => ((await db.ajustes.get(INDICE))?.valor as Indice | undefined) ?? { config: 0, movs: {}, deudas: {} }
const guardarIndice = (i: Indice) => db.ajustes.put({ clave: INDICE, valor: i })
const indiceDe = (r: Remoto): Indice => ({
  config: r.config?.m ?? 0,
  movs: Object.fromEntries(Object.entries(r.movs ?? {}).map(([id, v]) => [id, v.m])),
  deudas: Object.fromEntries(Object.entries(r.deudas ?? {}).map(([id, v]) => [id, v.m])),
})

/** Este móvil manda: lo compartido pasa a ser exactamente lo que hay aquí */
async function subirTodo(s: Sesion, k: CryptoKey) {
  const [cfg, movs, deudas] = [await configLocal(), await db.movs.toArray(), await db.deudas.toArray()]
  if (!cfg) throw new Error('Este móvil todavía no tiene datos que compartir.')
  const epoca = crypto.randomUUID()
  const r: Remoto = { meta: { epoca, revs: { [s.disp]: Date.now() } }, config: { m: cfg.mod, d: await cerrar(k, cfg) }, movs: {}, deudas: {} }
  for (const m of movs) r.movs![m.id] = { m: m.mod, d: await cerrar(k, m) }
  for (const d of deudas) r.deudas![d.id] = { m: d.mod, d: await cerrar(k, d) }
  await bd(s, 'PUT', '', r)
  await guardarIndice(indiceDe(r))
  guardarSesion({ ...s, epoca, visto: r.meta!.revs })
  localStorage.removeItem(K_SUBIR)
}

/** Trae lo compartido. Si `todo`, sustituye lo de este móvil; si no, solo lo que sea más nuevo */
async function bajar(k: CryptoKey, r: Remoto, todo: boolean) {
  const [cfg, movs, deudas] = [await configLocal(), await db.movs.toArray(), await db.deudas.toArray()]
  const mm = new Map(movs.map((m) => [m.id, m.mod]))
  const dd = new Map(deudas.map((d) => [d.id, d.mod]))
  const nuevosM: Mov[] = []
  const nuevasD: Deuda[] = []
  for (const [id, v] of Object.entries(r.movs ?? {})) if (todo || v.m > (mm.get(id) ?? 0)) nuevosM.push(await abrir<Mov>(k, v.d))
  for (const [id, v] of Object.entries(r.deudas ?? {})) if (todo || v.m > (dd.get(id) ?? 0)) nuevasD.push(await abrir<Deuda>(k, v.d))
  const nuevaC = r.config && (todo || r.config.m > (cfg?.mod ?? 0)) ? await abrir<Config>(k, r.config.d) : null
  await db.transaction('rw', db.movs, db.deudas, db.ajustes, async () => {
    if (todo) await Promise.all([db.movs.clear(), db.deudas.clear()])
    if (nuevosM.length) await db.movs.bulkPut(nuevosM)
    if (nuevasD.length) await db.deudas.bulkPut(nuevasD)
    if (nuevaC) await db.ajustes.put({ clave: 'config', valor: nuevaC })
    await guardarIndice(indiceDe(r))
  })
}

async function una() {
  let s = leerSesion()
  if (!s) return
  const k = await llave(s)
  const meta = (await bd(s, 'GET', '/meta')) as Remoto['meta'] | null
  if (!meta?.epoca || localStorage.getItem(K_SUBIR)) return subirTodo(s, k)
  const otros = (v?: Record<string, number>) => JSON.stringify(Object.entries(v ?? {}).filter(([d]) => d !== s!.disp).sort())
  if (meta.epoca !== s.epoca || otros(meta.revs) !== otros(s.visto)) {
    const r = ((await bd(s, 'GET', '')) ?? {}) as Remoto
    if (!r.meta?.epoca) return subirTodo(s, k)
    await bajar(k, r, r.meta.epoca !== s.epoca)
    s = { ...(leerSesion() ?? s), epoca: r.meta.epoca, visto: r.meta.revs }
    guardarSesion(s)
  }
  // Lo que ha cambiado aquí y el otro móvil aún no tiene
  const [ind, cfg, movs, deudas] = [await leerIndice(), await configLocal(), await db.movs.toArray(), await db.deudas.toArray()]
  const parche: Record<string, unknown> = {}
  if (cfg && cfg.mod > ind.config) { parche.config = { m: cfg.mod, d: await cerrar(k, cfg) }; ind.config = cfg.mod }
  for (const m of movs) if (m.mod > (ind.movs[m.id] ?? 0)) { parche['movs/' + m.id] = { m: m.mod, d: await cerrar(k, m) }; ind.movs[m.id] = m.mod }
  for (const d of deudas) if (d.mod > (ind.deudas[d.id] ?? 0)) { parche['deudas/' + d.id] = { m: d.mod, d: await cerrar(k, d) }; ind.deudas[d.id] = d.mod }
  if (!Object.keys(parche).length) return
  parche['meta/revs/' + s.disp] = Date.now()
  await bd(s, 'PATCH', '', parche)
  await guardarIndice(ind)
}

function mensaje(e: unknown): string {
  const c = e instanceof ErrorNube ? e.codigo : ''
  if (c === 'SIN_RED') return 'Sin conexión. Se pondrá al día cuando vuelva internet.'
  if (/TOKEN_EXPIRED|USER_NOT_FOUND|USER_DISABLED|INVALID_REFRESH_TOKEN|INVALID_GRANT/.test(c)) return 'Hay que volver a conectar este móvil (Ajustes).'
  if (/Permission denied|401|403/i.test(c)) return 'El servidor no deja entrar. Revisa las reglas de la base de datos.'
  if (c) return 'No se ha podido poner al día (' + c + ').'
  return (e as Error).message
}

let enCurso: Promise<void> | null = null
let otraVez = false
/** Pone al día este móvil con lo compartido. No hace nada si no está conectado */
export function sincronizar(): Promise<void> {
  if (!leerSesion()) return Promise.resolve()
  if (enCurso) { otraVez = true; return enCurso }
  poner({ trabajando: true })
  enCurso = una()
    .then(() => poner({ trabajando: false, ultima: Date.now(), error: undefined }), (e) => poner({ trabajando: false, error: mensaje(e) }))
    .finally(() => { enCurso = null; if (otraVez) { otraVez = false; void sincronizar() } })
  return enCurso
}

/** Conecta este móvil. `adoptar`: acepta sustituir lo de este móvil por lo ya compartido */
export async function conectar(emailEscrito: string, clave: string, adoptar = false) {
  const email = emailEscrito.trim().toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Escribe un correo válido.')
  if (clave.length < 8) throw new Error('La clave de la casa tiene que tener al menos 8 letras o números.')
  const { aes, pass } = await derivar(email, clave)
  const hayDatos = !!(await configLocal())
  let r
  try {
    r = await cuenta('signInWithPassword', email, pass)
  } catch (e) {
    if (!(e instanceof ErrorNube) || e.codigo === 'SIN_RED') throw new Error(mensaje(e))
    if (/TOO_MANY/.test(e.codigo)) throw new Error('Demasiados intentos. Espera unos minutos y prueba otra vez.')
    if (!hayDatos) throw new Error('No encuentro vuestra casa con ese correo y esa clave. Revisa que estén escritos igual que en el otro móvil.')
    try {
      r = await cuenta('signUp', email, pass)
    } catch (e2) {
      const c = e2 instanceof ErrorNube ? e2.codigo : ''
      if (/EMAIL_EXISTS/.test(c)) throw new Error('Ese correo ya tiene una casa, pero la clave no es esa.')
      if (/INVALID_EMAIL/.test(c)) throw new Error('Escribe un correo válido.')
      if (/OPERATION_NOT_ALLOWED|ADMIN_ONLY/.test(c)) throw new Error('Falta activar el acceso con correo y contraseña en el servidor.')
      throw new Error(mensaje(e2))
    }
  }
  const s: Sesion = { email, uid: r.localId, refresh: r.refreshToken, clave: aes, disp: crypto.randomUUID().slice(0, 8) }
  pase = { token: r.idToken, caduca: Date.now() + Number(r.expiresIn) * 1000, uid: s.uid }
  let meta
  try { meta = (await bd(s, 'GET', '/meta')) as Remoto['meta'] | null } catch (e) { throw new Error(mensaje(e)) }
  if (!meta?.epoca && !hayDatos) throw new Error('Esa casa todavía no tiene datos. Conecta primero el móvil que ya tiene las cuentas.')
  if (meta?.epoca && hayDatos && !adoptar) throw new YaHayCasa()
  guardarSesion(s)
  localStorage.removeItem(K_SUBIR)
  await db.ajustes.delete(INDICE)
  try {
    await una()
  } catch (e) {
    localStorage.removeItem(K)
    throw new Error(mensaje(e))
  }
  poner({ conectada: true, email, ultima: Date.now(), error: undefined })
}

/** Este móvil deja de compartir. Los datos se quedan en él */
export async function desconectar() {
  localStorage.removeItem(K)
  localStorage.removeItem(K_SUBIR)
  pase = null
  await db.ajustes.delete(INDICE)
  poner({ conectada: false, email: undefined, error: undefined, ultima: undefined })
}
