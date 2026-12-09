export const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const hoyISO = () => iso(new Date())
export const mesDe = (f: string) => f.slice(0, 7)
export const r2 = (n: number) => Math.round((n || 0) * 100) / 100
export const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

export function moverMes(k: string, d: number): string {
  const [y, m] = k.split('-').map(Number)
  const t = y * 12 + (m - 1) + d
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`
}
export function diasDelMes(k: string): number {
  const [y, m] = k.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}
export function moverDia(f: string, d: number): string {
  const [y, m, dd] = f.split('-').map(Number)
  return iso(new Date(y, m - 1, dd + d))
}
/** "noviembre" */
export const mesNombre = (k: string) => MESES[Number(k.split('-')[1]) - 1] ?? ''
/** "Noviembre 2026" */
export const mesLargo = (k: string) => `${cap(mesNombre(k))} ${k.split('-')[0]}`
/** "nov" */
export const mesCorto = (k: string) => mesNombre(k).slice(0, 3)
/** "23 nov" */
export const fechaCorta = (f: string) => `${Number(f.slice(8))} ${mesCorto(f)}`
export function diaLargo(f: string, hoy = hoyISO()): string {
  if (f === hoy) return 'Hoy'
  if (f === moverDia(hoy, -1)) return 'Ayer'
  const [y, m, d] = f.split('-').map(Number)
  return `${DIAS[new Date(y, m - 1, d).getDay()]}, ${d} de ${MESES[m - 1]}`
}
export function fechaLarga(f: string): string {
  const [y, m, d] = f.split('-').map(Number)
  return `${DIAS[new Date(y, m - 1, d).getDay()]}, ${d} de ${MESES[m - 1]}`
}

function grp(n: number, dec: number): string {
  const neg = n < 0
  const [i, d] = Math.abs(n).toFixed(dec).split('.')
  return (neg ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (d ? ',' + d : '')
}
export const num2 = (n: number) => grp(n || 0, 2)
export const eur = (n: number) => grp(n || 0, 2) + ' €'
export const eurR = (n: number) => grp(Math.round(n || 0), 0) + ' €'
export const eurS = (n: number) => (Math.abs(n) >= 1000 ? eurR(n) : eur(n))

/** Admite "1.750,00 €", "693,5", "1750.5" */
export function parseImporte(s: unknown): number {
  let t = String(s ?? '').trim().replace(/[\s€]/g, '').replace('−', '-')
  if (!t) return NaN
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return isFinite(n) ? r2(n) : NaN
}
export const aTexto = (n: number | undefined) => (n == null || !isFinite(n) ? '' : String(n).replace('.', ','))
