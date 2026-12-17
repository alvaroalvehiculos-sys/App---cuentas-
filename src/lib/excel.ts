// Hoja de Excel de verdad (.xlsx) con los movimientos: ingresos en verde y gastos en rojo claro.
import { strToU8, zipSync } from 'fflate'
import type { Mov } from '../types'

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
const COL = 'ABCDEFGHIJ'
const TITULOS = ['Fecha', 'Tipo', 'Importe (€)', 'Con signo (€)', 'Categoría', 'Concepto', 'Quién', 'Cuenta', 'Nota', 'Destino']
const ANCHOS = [12, 10, 13, 14, 20, 30, 12, 18, 30, 20]

// Estilos: 0 normal · 1 títulos · 2 ingreso (texto) · 3 ingreso (euros) · 4 gasto (texto) · 5 gasto (euros)
const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF0D2B36"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFD9F2E3"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFDE4DF"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFFFFFFF"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
<xf numFmtId="4" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
<xf numFmtId="4" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

export function aExcel(movs: Mov[], pago: (p: string) => string): Uint8Array {
  const textos: string[] = []
  const indice = new Map<string, number>()
  const txt = (s: string) => {
    let i = indice.get(s)
    if (i === undefined) { i = textos.length; textos.push(s); indice.set(s, i) }
    return i
  }
  const celda = (c: number, f: number, v: string | number, estilo: number) =>
    typeof v === 'number' ? `<c r="${COL[c]}${f}" s="${estilo}"><v>${v}</v></c>` : `<c r="${COL[c]}${f}" s="${estilo}" t="s"><v>${txt(v)}</v></c>`
  const filas = [`<row r="1">${TITULOS.map((t, c) => celda(c, 1, t, 1)).join('')}</row>`]
  const orden = [...movs].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creado.localeCompare(b.creado))
  orden.forEach((m, i) => {
    const f = i + 2, ing = m.tipo === 'ingreso', tr = m.tipo === 'traspaso', t = tr ? 0 : ing ? 2 : 4, n = tr ? 0 : ing ? 3 : 5
    const v: [string | number, number][] = [
      [m.fecha.split('-').reverse().join('/'), t], [tr ? 'Traspaso' : ing ? 'Ingreso' : 'Gasto', t], [m.importe, n], [tr ? 0 : ing ? m.importe : -m.importe, n],
      [m.categoria, t], [m.concepto, t], [m.quien, t], [pago(m.pago), t], [m.noSaldo ? 'Ya estaba pagado/cobrado al empezar' : '', t], [tr && m.a ? pago(m.a) : '', t],
    ]
    filas.push(`<row r="${f}">${v.map(([x, s], c) => celda(c, f, x, s)).join('')}</row>`)
  })
  const hoja = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${ANCHOS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${filas.join('')}</sheetData></worksheet>`
  const compartidos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${textos.length}" uniqueCount="${textos.length}">${textos.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join('')}</sst>`
  const cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
  return zipSync({
    '[Content_Types].xml': strToU8(cab + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>'),
    '_rels/.rels': strToU8(cab + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8(cab + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Movimientos" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8(cab + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>'),
    'xl/styles.xml': strToU8(ESTILOS),
    'xl/sharedStrings.xml': strToU8(compartidos),
    'xl/worksheets/sheet1.xml': strToU8(hoja),
  })
}
