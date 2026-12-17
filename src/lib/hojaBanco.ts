/** Conserva la fecha de calendario de Excel y las columnas vacías. */
export function tablaExcel(filas: unknown[][]): string {
  const celda = (valor: unknown) => {
    if (valor instanceof Date) return valor.toISOString().slice(0,10)
    if (typeof valor === 'number') return String(valor).replace('.', ',')
    const t = String(valor ?? '').replace(/[\r\n\t]+/g,' ').trim()
    return t.includes('"') ? '"' + t.replace(/"/g,'""') + '"' : t
  }
  return filas.filter(f=>f.some(c=>c!=null && c!=='')).map(f=>f.map(celda).join('\t')).join('\n')
}

export async function leerHoja(f:File, hoja=1) {
  const bytes = await f.arrayBuffer()
  const cab = new Uint8Array(bytes,0,Math.min(2,bytes.byteLength))
  if (/\.xlsx$/i.test(f.name) || (cab[0]===80 && cab[1]===75)) {
    const {default: leer, readSheetNames} = await import('read-excel-file')
    try {
      const nombres = await readSheetNames(bytes)
      const texto = tablaExcel(await leer(bytes,{sheet:hoja}))
      return {texto, nombres}
    } catch {
      throw new Error('No puedo leer este Excel. Guarda una copia sin contraseña en formato .xlsx o CSV.')
    }
  }
  if (cab[0]===208 && cab[1]===207) throw new Error('Archivo de Excel antiguo o protegido. Guárdalo como .xlsx sin contraseña o como CSV.')
  let texto = new TextDecoder('utf-8').decode(bytes)
  if (texto.includes('\uFFFD')) texto = new TextDecoder('windows-1252').decode(bytes)
  return {texto, nombres:[]}
}
