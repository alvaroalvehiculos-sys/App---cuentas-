import type { Config, Mov } from '../types'
import { leerTabla } from './pegar'

/** Una línea del extracto del banco, ya entendida */
export interface LineaBanco {
  fecha: string
  /** Positivo si entra, negativo si sale */
  importe: number
  texto: string
  /** Lo que la app propone hacer con ella */
  que: Destino
  /** De dónde sale la propuesta: 'regla' (lo dijisteis otra vez), 'fijo', 'antes' (ya apuntado así), 'pista' o null si no lo sabe */
  por: 'regla' | 'fijo' | 'antes' | 'pista' | null
  /** No es de la cuenta corriente sino de su hucha o depósito (por ejemplo, los intereses) */
  hucha?: boolean
}
/** «c:Categoría» (gasto o ingreso según el signo), «t:idCuenta» (traspaso con esa cuenta), «no» (no traer) o '' si aún no se sabe */
export type Destino = string

const limpio = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** Con qué se recuerda un comercio: su texto sin números, fechas ni signos */
export const claveBanco = (s: string) => limpio(s).replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ')

function numero(s: string): number {
  let t = s.replace(/[\s€$£]/g, '').replace('−', '-')
  if (/^\(.*\)$/.test(t)) t = '-' + t.slice(1, -1)
  const c = t.lastIndexOf(','), p = t.lastIndexOf('.')
  if (c >= 0 && p >= 0) t = c > p ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  else if (c >= 0) t = t.replace(',', '.')
  const n = Number(t)
  return isFinite(n) ? Math.round(n * 100) / 100 : NaN
}
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
function fecha(s: string): string | null {
  const t = s.trim()
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(t)
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  m = /^(\d{1,2})\s+([a-zñ]{3})[a-zñ.]*\s+(\d{4})/i.exec(limpio(t))
  const k = m ? MESES.indexOf(m[2]) : -1
  return m && k >= 0 ? `${m[3]}-${String(k + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null
}

/** Archivo sin títulos: la fecha es la primera columna con fechas, el importe la primera con números y la descripción la de más letras */
function adivinarColumnas(filas: string[][]): string[] | null {
  const buenas = filas.filter((f) => f.length >= 3 && f.some((c) => fecha(c)))
  if (!buenas.length) return null
  const ancho = Math.max(...buenas.map((f) => f.length))
  const casi = (ok: (c: string) => boolean) => Array.from({ length: ancho }, (_, i) => buenas.filter((f) => ok(f[i] ?? '')).length >= buenas.length * 0.8)
  const esFecha = casi((c) => !!fecha(c)), esNumero = casi((c) => /\d/.test(c) && !/[a-z]{2}/i.test(c) && isFinite(numero(c)))
  const letras = Array.from({ length: ancho }, (_, i) => buenas.reduce((a, f) => a + (f[i] ?? '').replace(/[^a-zñ]/gi, '').length, 0))
  const iF = esFecha.indexOf(true), iD = letras.indexOf(Math.max(...letras)), iI = esNumero.findIndex((x, i) => x && !esFecha[i] && i !== iD)
  if (iF < 0 || iI < 0 || !letras[iD]) return null
  return Array.from({ length: ancho }, (_, i) => (i === iF ? 'fecha' : i === iD ? 'concepto' : i === iI ? 'importe' : ''))
}

/** Pistas para comercios muy conocidos: la palabra del extracto → la palabra que suele llevar la categoría */
const PISTAS: [RegExp, RegExp][] = [
  [/mercadona|carrefour|lidl|aldi|alcampo|ahorra ?mas|hipercor|supermerc|eroski|consum|\bdia\b|supercor|bonpreu|froiz|gadis/, /compra|super|comida|aliment/],
  [/shell|repsol|cepsa|\bbp\b|galp|petro|gasoliner|ballenoil|plenoil|plenergy/, /gasolin|combust|coche/],
  [/restaur|burger|mcdonald|\bkfc\b|cerveceri|taberna|cafeteri|\bcafe\b|\bbar\b|pizz|kebab|sushi|telepizza|domino|glovo|just eat|uber eats|\bvips\b|foster|goiko|montaditos|llao|starbucks|heladeri|bodega|meson|asador|tapas|gastro|cocina|brasa|grill|churreri|degustacion|karting|cine|bolera|teatro|ticketmaster/, /ocio|cena|restaur|comer fuera/],
  [/air europa|iberia|ryanair|vueling|easyjet|renfe|booking|airbnb|\bhotel|hostal|camping/, /vacacion|viaje/],
  [/uber|cabify|bolt|taxi|parking|aparcamiento|\bemt\b|metro de|peaje|autopista/, /transport|taxi|parking/],
  [/farmacia|clinica dental|dentista|optica/, /salud|farmacia|medic/],
  [/veterinari|kiwoko|tiendanimal|zooplus|piensos|mascota/, /perro|mascota|gato|animal/],
  [/netflix|spotify|hbo|disney|apple\.com|icloud|prime video|youtube|dazn|movistar plus/, /suscrip/],
  [/iberdrola|endesa|naturgy|energy|energia|canal de isabel|aguas de|digi\b|movistar|vodafone|orange|masmovil|o2\b|pepephone/, /casa|suministr|luz|recibo/],
  [/zara|primark|h&m|mango|decathlon|peluquer|barber|pull ?& ?bear|bershka|stradivarius/, /ropa|peluq/],
  [/bizum/, /bizum/],
  [/\bboda\b|lista de boda/, /boda/],
  [/amazon|amzn|aliexpress|temu|shein|\bebay\b|zalando|paypal/, /online|amazon|internet/],
  [/ikea|leroy|bricomart|bricodepot|obramat|bauhaus|maisons|conforama|zara home/, /mueble|hogar|bricol|decora/],
  [/media ?markt|pccomponentes|apple store|\bfnac\b|worten|xiaomi/, /tecnolog|electron/],
  [/cajero|reintegro|\batm\b|retirada de efectivo|cash withdrawal/, /efectivo|cajero/],
  [/comision|mantenimiento de cuenta|cuota tarjeta|\bfee\b/, /comision|banco/],
  [/agencia tributaria|\baeat\b|hacienda|\bdgt\b|multa|ayuntamiento|suma gestion|tasa /, /impuesto|multa|hacienda|renta/],
  [/universidad|academia|udemy|escuela|matricula/, /formacion|curso|estudi|colegio/],
  [/interes/, /interes/],
  [/wallapop|vinted|milanuncios/, /venta|wallapop|vinted/],
  [/juguet|toys/, /nino|hijo|peque/],
  [/gimnasio|fitness|gym/, /gimnas|deporte/],
]

/**
 * Lee el archivo de movimientos que se descarga del banco (CSV) y propone qué hacer con cada línea.
 * Todo se hace en el móvil: el archivo no sale de él.
 */
export function leerExtracto(texto: string, cfg: Config, movs: Mov[]): LineaBanco[] {
  // Algunos bancos ponen unas líneas de título antes de la tabla: se saltan
  const renglones = texto.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  const conTitulos = renglones.findIndex((r) => /fecha|date/i.test(r) && /[;,\t|]/.test(r))
  // Si no hay títulos (algunos .txt), se empieza en la primera línea que parece un movimiento: trozos separados y una fecha
  const sinTitulos = renglones.findIndex((r) => /[;\t|]/.test(r) && r.split(/[;\t|]/).some((c) => fecha(c)))
  const desde = Math.max(0, conTitulos >= 0 ? conTitulos : sinTitulos)
  const filas = leerTabla(renglones.slice(desde).join('\n'))
  // La cabecera es la primera fila que tiene una columna de fecha y otra de dinero
  const iCab = filas.findIndex((f) => f.some((c) => /^(fecha|date|started|completed|f\.)/i.test(limpio(c))) && f.some((c) => /importe|amount|cantidad|saliente|entrante|cargo|abono|debe|haber/.test(limpio(c))))
  const cab = iCab >= 0 ? filas[iCab].map(limpio) : adivinarColumnas(filas)
  if (!cab) throw new Error('No reconozco este archivo. Tiene que ser el de movimientos del banco en formato CSV, Excel de texto o TXT (no PDF).')
  const col = (...ns: RegExp[]) => { for (const n of ns) { const i = cab.findIndex((c) => n.test(c)); if (i >= 0) return i } return -1 }
  const iF = col(/^started/, /^fecha de la trans/, /^fecha oper/, /^fecha$/, /^fecha/, /^date/, /^completed/, /^f\./)
  const iD = col(/^descrip/, /^concepto/, /^description/, /^detalle/, /^movimiento/, /^referencia/)
  const iI = col(/^importe/, /^amount/, /^cantidad/)
  const iSale = col(/saliente/, /^cargo/, /^debe/, /^retirad/, /^money out/, /^paid out/)
  const iEntra = col(/entrante/, /^abono/, /^haber/, /^ingres/, /^money in/, /^paid in/)
  const iEstado = col(/^state/, /^estado/)
  const iProd = col(/^product/)
  if (iF < 0 || iD < 0 || (iI < 0 && iSale < 0 && iEntra < 0)) throw new Error('A este archivo le falta alguna columna: necesito la fecha, la descripción y el importe.')

  const reglas = cfg.reglasBanco ?? {}
  const cats = (signo: number) => cfg.categorias.filter((c) => c.tipo === (signo < 0 ? 'gasto' : 'ingreso'))
  // Lo ya apuntado enseña: un concepto igual va a la misma categoría
  const antes = new Map<string, string>()
  for (const m of [...movs].sort((a, b) => a.creado.localeCompare(b.creado))) if (m.concepto) antes.set(m.tipo + '|' + claveBanco(m.concepto), m.categoria)
  const personas = cfg.personas.map((p) => limpio(p)).filter((p) => p.length > 2)
  const propias = cfg.cuentas.filter((c) => c.tipo === 'personal')
  const ahorros = cfg.cuentas.filter((c) => c.tipo === 'ahorro')

  const lineas: LineaBanco[] = []
  for (const f of filas.slice(iCab + 1)) {
    const fe = fecha(f[iF] ?? '')
    let imp = iI >= 0 ? numero(f[iI] ?? '') : NaN
    if (!isFinite(imp) || (iI < 0)) {
      const s = iSale >= 0 ? Math.abs(numero(f[iSale] ?? '')) : NaN, e = iEntra >= 0 ? Math.abs(numero(f[iEntra] ?? '')) : NaN
      imp = s > 0 ? -s : e > 0 ? e : NaN
    }
    const txt = (f[iD] ?? '').replace(/\s+/g, ' ').trim()
    if (!fe || !isFinite(imp) || imp === 0 || !txt) continue
    if (iEstado >= 0 && /revert|declin|fail|rechaz|pending|pendiente/i.test(f[iEstado] ?? '')) continue
    const k = claveBanco(txt), l = limpio(txt), tipo = imp < 0 ? 'gasto' : 'ingreso'
    const vale = (d: Destino) => d === 'no' || (d.startsWith('t:') && cfg.cuentas.some((c) => c.id === d.slice(2))) || (d.startsWith('c:') && cats(imp).some((c) => c.n === d.slice(2)))
    let que: Destino = '', por: LineaBanco['por'] = null
    const regla = reglas[tipo + '|' + k]
    const fijo = imp < 0 ? cfg.fijos.find((x) => x.n.length > 3 && l.includes(limpio(x.n))) : cfg.ingresos.find((x) => x.n.length > 3 && l.includes(limpio(x.n)))
    const ant = antes.get(tipo + '|' + k)
    // Lo que pasa dentro de la hucha o depósito del banco (su propia entrada, los intereses) no es un movimiento de la cuenta
    const hucha = iProd >= 0 && /depos|saving|ahorr|remunerad|vault|pocket|hucha/.test(limpio(f[iProd] ?? ''))
    if (regla && vale(regla)) { que = regla; por = 'regla' }
    else if (hucha) { que = 'no'; por = 'pista' }
    else if (/cuenta remunerada|savings|vault|hucha|deposito/.test(l) && ahorros.length === 1) { que = 't:' + ahorros[0].id; por = 'pista' }
    else if (fijo && vale('c:' + fijo.cat)) { que = 'c:' + fijo.cat; por = 'fijo' }
    else if (ant && vale('c:' + ant)) { que = 'c:' + ant; por = 'antes' }
    else if (/transfer|traspaso|^pago de |^to |^from /.test(l) && personas.some((p) => l.includes(p))) {
      // Dinero entre vosotros: si solo hay una cuenta personal, es con esa; si hay varias, hay que decir cuál
      const c = propias.find((x) => l.includes(limpio(x.nombre))) ?? (propias.length === 1 ? propias[0] : null)
      if (c) { que = 't:' + c.id; por = 'pista' }
    } else {
      const pista = PISTAS.find(([p]) => p.test(l))
      const c = pista && cats(imp).find((x) => pista[1].test(limpio(x.n)))
      if (c) { que = 'c:' + c.n; por = 'pista' }
    }
    lineas.push({ fecha: fe, importe: imp, texto: txt, que, por, ...(hucha ? { hucha } : {}) })
  }
  if (!lineas.length) throw new Error('No he encontrado movimientos en el archivo.')
  return lineas
}

/** De unas categorías dadas, la que encaja con el texto del banco por las pistas (o nada) */
export function pistaPara(texto: string, importe: number, cats: Config['categorias']): string {
  const l = limpio(texto), tipo = importe < 0 ? 'gasto' : 'ingreso'
  for (const [p, c] of PISTAS) if (p.test(l)) { const x = cats.find((k) => k.tipo === tipo && c.test(limpio(k.n))); if (x) return x.n }
  return ''
}

/** Nombre corto y legible para el concepto */
export const conceptoBanco = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim().slice(0, 40)
  return t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t
}

/** Convierte las líneas ya decididas en la tabla que entiende «Traer movimientos» y apunta lo aprendido */
export function prepararExtracto(lineas: LineaBanco[], cfg: Config, yaPagado: boolean): { tabla: string; reglas: Record<string, string>; sinDecidir: number } {
  const nombre = (id: string) => cfg.cuentas.find((c) => c.id === id)?.nombre ?? ''
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`
  const filas = ['Fecha;Tipo;Importe;Categoría;Concepto;Quién;Cuenta;Destino;Nota']
  const reglas: Record<string, string> = { ...(cfg.reglasBanco ?? {}) }
  let sinDecidir = 0
  for (const l of lineas) {
    if (!l.que) { sinDecidir++; continue }
    reglas[(l.importe < 0 ? 'gasto' : 'ingreso') + '|' + claveBanco(l.texto)] = l.que
    if (l.que === 'no') continue
    const imp = Math.abs(l.importe).toFixed(2).replace('.', ','), f = l.fecha.split('-').reverse().join('/'), nota = yaPagado ? 'Ya estaba (extracto del banco)' : ''
    if (l.que.startsWith('t:')) {
      const c = nombre(l.que.slice(2))
      filas.push([f, 'Traspaso', imp, '', '', '', q(l.importe < 0 ? 'Conjunta' : c), q(l.importe < 0 ? c : 'Conjunta'), nota].join(';'))
    } else filas.push([f, l.importe < 0 ? 'Gasto' : 'Ingreso', imp, q(l.que.slice(2)), q(conceptoBanco(l.texto)), '', '', '', nota].join(';'))
  }
  return { tabla: filas.join('\n'), reglas, sinDecidir }
}
