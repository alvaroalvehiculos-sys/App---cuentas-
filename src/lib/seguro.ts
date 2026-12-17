import { ES_DEMO } from './demo'
// Cifrado de la copia de seguridad (AES-GCM con clave sacada de la contraseña) y bloqueo con PIN.
// El tamaño de una copia puede superar el máximo de argumentos de una llamada.
function b64(b: ArrayBuffer | Uint8Array) {
  const bytes = b instanceof Uint8Array ? b : new Uint8Array(b)
  let binario = ''
  for (let i=0; i<bytes.length; i+=8192) binario += String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(binario)
}
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const VUELTAS = 250000

async function clave(contrasena: string, sal: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(contrasena), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal as BufferSource, iterations: VUELTAS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function cifrar(texto: string, contrasena: string): Promise<string> {
  const sal = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await clave(contrasena, sal), new TextEncoder().encode(texto))
  return JSON.stringify({ app: 'cuentas', cifrado: 1, sal: b64(sal), iv: b64(iv), datos: b64(datos) })
}

export function estaCifrado(json: string): boolean {
  try {
    return JSON.parse(json)?.cifrado === 1
  } catch {
    return false
  }
}

export async function descifrar(json: string, contrasena: string): Promise<string> {
  const d = JSON.parse(json)
  try {
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(d.iv) as BufferSource }, await clave(contrasena, deB64(d.sal)), deB64(d.datos) as BufferSource)
    return new TextDecoder().decode(claro)
  } catch {
    throw new Error('La contraseña no es la de esta copia')
  }
}

// ---------- PIN de este móvil ----------
const K = 'pin'
async function huella(pin: string, sal: string): Promise<string> {
  return b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sal + ':' + pin)))
}
export const hayPin = () => !ES_DEMO && !!localStorage.getItem(K)
export async function ponerPin(pin: string) {
  if (ES_DEMO) throw new Error('En el ejemplo no se puede poner PIN')
  const sal = b64(crypto.getRandomValues(new Uint8Array(12)))
  localStorage.setItem(K, sal + '.' + (await huella(pin, sal)))
}
export const quitarPin = () => localStorage.removeItem(K)
export async function pinCorrecto(pin: string): Promise<boolean> {
  const [sal, h] = (localStorage.getItem(K) ?? '').split('.')
  return !!sal && (await huella(pin, sal)) === h
}
