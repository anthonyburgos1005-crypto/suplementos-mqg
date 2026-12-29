/* Suplementos MQG — archivos de Excel (.xlsx) con formato y gráficos, hechos en el navegador y sin librerías.
   MQGExcel.build([{ name, cols:[anchos], rows:[{ h, c:[celdas] }], merges, freeze, filter, charts }]) → Blob
   celda: { v, s:'estilo' } (v: texto, número o Date; f: fórmula) · gráfico: { title, type:'bar'|'col', cat, val, cats, vals, fmt, at:[col, fila, col, fila] } */
(function () {
  const x = (s) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const col = (n) => { let s = ''; for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  // Excel guarda las fechas como días desde 1900; se escriben en hora de Perú
  const serial = (d) => (d.getTime() - 5 * 36e5) / 864e5 + 25569;

  // ---------- estilos ----------
  const FONTS = { base: '<sz val="11"/><color rgb="FF1A1A1C"/><name val="Calibri"/>', bold: '<b/><sz val="11"/><color rgb="FF1A1A1C"/><name val="Calibri"/>', title: '<b/><sz val="18"/><color rgb="FF1A1A1C"/><name val="Calibri"/>',
    sub: '<sz val="11"/><color rgb="FF6B6B70"/><name val="Calibri"/>', head: '<b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/>', big: '<b/><sz val="16"/><color rgb="FF1A1A1C"/><name val="Calibri"/>',
    ok: '<b/><sz val="11"/><color rgb="FF1B7F4B"/><name val="Calibri"/>', warn: '<b/><sz val="11"/><color rgb="FF9A6200"/><name val="Calibri"/>', bad: '<b/><sz val="11"/><color rgb="FFB3361E"/><name val="Calibri"/>' };
  const FILLS = { none: '<patternFill patternType="none"/>', gray: '<patternFill patternType="gray125"/>', head: '<patternFill patternType="solid"><fgColor rgb="FF1A1A1C"/></patternFill>', soft: '<patternFill patternType="solid"><fgColor rgb="FFFFF4D6"/></patternFill>' };
  const line = (c) => '<left/><right/><top/><bottom style="thin"><color rgb="' + c + '"/></bottom><diagonal/>';
  const BORDERS = { none: '<left/><right/><top/><bottom/><diagonal/>', row: line('FFE3E3E6'), gold: '<left/><right/><top/><bottom style="medium"><color rgb="FFFFC21A"/></bottom><diagonal/>' };
  const FMT = { gen: 0, int: 3, money: 164, date: 165, time: 166, phone: 167, dni: 168, pct: 169, day: 170 };
  const NUMFMT = { 164: '"S/" #,##0.00', 165: 'dd/mm/yyyy h:mm AM/PM', 166: 'h:mm AM/PM', 167: '000 000 000', 168: '00000000', 169: '0%', 170: 'dd/mm/yyyy' };
  const S = { def: {}, title: { font: 'title' }, sub: { font: 'sub' }, h: { font: 'head', fill: 'head', wrap: 1, al: 'left', ind: 1 }, hr: { font: 'head', fill: 'head', al: 'right', wrap: 1 }, sec: { font: 'bold', border: 'gold' },
    kl: { font: 'sub', fill: 'soft', al: 'left', ind: 1 }, kv: { font: 'big', fill: 'soft', al: 'left' }, kvm: { font: 'big', fill: 'soft', fmt: 'money', al: 'left' },
    t: { border: 'row', wrap: 1, al: 'left', ind: 1 }, b: { font: 'bold', border: 'row', wrap: 1, al: 'left', ind: 1 }, n: { border: 'row', fmt: 'int', al: 'right' }, m: { border: 'row', fmt: 'money', al: 'right' }, mb: { font: 'bold', border: 'row', fmt: 'money', al: 'right' },
    p: { border: 'row', fmt: 'pct', al: 'right' }, d: { border: 'row', fmt: 'date', al: 'left', ind: 1 }, day: { border: 'row', fmt: 'day', al: 'left', ind: 1 }, hr1: { border: 'row', fmt: 'time', al: 'left', ind: 1 }, tel: { border: 'row', fmt: 'phone', al: 'left', ind: 1 }, dni: { border: 'row', fmt: 'dni', al: 'left', ind: 1 },
    ok: { font: 'ok', border: 'row', al: 'left', ind: 1 }, warn: { font: 'warn', border: 'row', al: 'left', ind: 1 }, bad: { font: 'bad', border: 'row', al: 'left', ind: 1 },
    tt: { font: 'bold', fill: 'soft', al: 'left', ind: 1 }, tn: { font: 'bold', fill: 'soft', fmt: 'int', al: 'right' }, tm: { font: 'bold', fill: 'soft', fmt: 'money', al: 'right' } };
  const SK = Object.keys(S), ix = (o, k) => Object.keys(o).indexOf(k);
  const styles = () => HEAD + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="' + Object.keys(NUMFMT).length + '">' + Object.keys(NUMFMT).map((k) => '<numFmt numFmtId="' + k + '" formatCode="' + x(NUMFMT[k]) + '"/>').join('') + '</numFmts>' +
    '<fonts count="' + Object.keys(FONTS).length + '">' + Object.values(FONTS).map((f) => '<font>' + f + '</font>').join('') + '</fonts>' +
    '<fills count="' + Object.keys(FILLS).length + '">' + Object.values(FILLS).map((f) => '<fill>' + f + '</fill>').join('') + '</fills>' +
    '<borders count="' + Object.keys(BORDERS).length + '">' + Object.values(BORDERS).map((b) => '<border>' + b + '</border>').join('') + '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + SK.length + '">' +
    SK.map((k) => { const s = S[k]; return '<xf numFmtId="' + FMT[s.fmt || 'gen'] + '" fontId="' + ix(FONTS, s.font || 'base') + '" fillId="' + ix(FILLS, s.fill || 'none') + '" borderId="' + ix(BORDERS, s.border || 'none') + '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"' + (s.al ? ' horizontal="' + s.al + '"' : '') + (s.ind ? ' indent="1"' : '') + (s.wrap ? ' wrapText="1"' : '') + '/></xf>'; }).join('') +
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  // ---------- hoja ----------
  function sheet(s, i) {
    const last = Math.max.apply(null, s.rows.map((r) => (r.c || []).length).concat(1));
    const cell = (c, r, k) => {
      if (c == null) return ''; const o = typeof c === 'object' && !(c instanceof Date) ? c : { v: c }, ref = col(k) + (r + 1), st = ' s="' + Math.max(0, SK.indexOf(o.s || 'def')) + '"';
      const v = o.v instanceof Date ? (isNaN(o.v) ? '' : serial(o.v)) : o.v;
      if (o.f) return '<c r="' + ref + '"' + st + '><f>' + x(o.f) + '</f><v>' + Number(v || 0) + '</v></c>';
      if (v === '' || v == null) return '<c r="' + ref + '"' + st + '/>';
      return typeof v === 'number' && isFinite(v) ? '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>' : '<c r="' + ref + '"' + st + ' t="inlineStr"><is><t xml:space="preserve">' + x(String(v).slice(0, 32000)) + '</t></is></c>';
    };
    return HEAD + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      '<sheetViews><sheetView showGridLines="0" workbookViewId="0"' + (i ? '' : ' tabSelected="1"') + '>' + (s.freeze ? '<pane ySplit="' + s.freeze + '" topLeftCell="A' + (s.freeze + 1) + '" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18" customHeight="1"/>' +
      '<cols>' + s.cols.map((w, k) => '<col min="' + (k + 1) + '" max="' + (k + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>' +
      s.rows.map((r, n) => '<row r="' + (n + 1) + '"' + (r.h ? ' ht="' + r.h + '" customHeight="1"' : '') + '>' + (r.c || []).map((c, k) => cell(c, n, k)).join('') + '</row>').join('') + '</sheetData>' +
      (s.filter ? '<autoFilter ref="' + s.filter + '"/>' : '') + (s.merges && s.merges.length ? '<mergeCells count="' + s.merges.length + '">' + s.merges.map((m) => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>' : '') +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
      '<ignoredErrors><ignoredError sqref="A1:' + col(last - 1) + Math.max(1, s.rows.length) + '" numberStoredAsText="1"/></ignoredErrors>' +
      (s.charts && s.charts.length ? '<drawing r:id="rId1"/>' : '') + '</worksheet>';
  }

  // ---------- gráfico: una sola serie, un solo color, valor escrito en cada barra ----------
  function chart(c) {
    const code = c.fmt === 'money' ? '"S/" #,##0' : '#,##0', tx = (sz, b, rgb) => '<a:defRPr sz="' + sz + '" b="' + b + '"><a:solidFill><a:srgbClr val="' + rgb + '"/></a:solidFill></a:defRPr>';
    const bar = c.type === 'bar', txPr = '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>' + tx(900, 0, '4A4A4F') + '</a:pPr><a:endParaRPr lang="es-PE"/></a:p></c:txPr>', none = '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>';
    const few = c.cats.length <= 12;   // con muchas columnas, los montos se leen en el eje
    return HEAD + '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart>' +
      '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr>' + tx(1200, 1, '1A1A1C') + '</a:pPr><a:r><a:rPr lang="es-PE" sz="1200" b="1"><a:solidFill><a:srgbClr val="1A1A1C"/></a:solidFill></a:rPr><a:t>' + x(c.title) + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>' +
      '<c:plotArea><c:layout/><c:barChart><c:barDir val="' + (bar ? 'bar' : 'col') + '"/><c:grouping val="clustered"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>' + x(c.title) + '</c:v></c:tx><c:spPr><a:solidFill><a:srgbClr val="C27C00"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>' +
      (few ? '<c:dLbls><c:numFmt formatCode="' + x(code) + '" sourceLinked="0"/>' + none + txPr + '<c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>' : '') +
      '<c:cat><c:strRef><c:f>' + x(c.cat) + '</c:f><c:strCache><c:ptCount val="' + c.cats.length + '"/>' + c.cats.map((v, k) => '<c:pt idx="' + k + '"><c:v>' + x(v) + '</c:v></c:pt>').join('') + '</c:strCache></c:strRef></c:cat>' +
      '<c:val><c:numRef><c:f>' + x(c.val) + '</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="' + c.vals.length + '"/>' + c.vals.map((v, k) => '<c:pt idx="' + k + '"><c:v>' + v + '</c:v></c:pt>').join('') + '</c:numCache></c:numRef></c:val></c:ser>' +
      '<c:gapWidth val="' + (c.cats.length <= 3 ? 220 : 70) + '"/><c:axId val="111"/><c:axId val="222"/></c:barChart>' +
      '<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="' + (bar ? 'maxMin' : 'minMax') + '"/></c:scaling><c:delete val="0"/><c:axPos val="' + (bar ? 'l' : 'b') + '"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="C9C9CE"/></a:solidFill></a:ln></c:spPr>' + txPr + '<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="1"/></c:catAx>' +
      '<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="' + (few ? 1 : 0) + '"/><c:axPos val="' + (bar ? 't' : 'l') + '"/>' + (few ? '' : '<c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E6E6E9"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>') + '<c:numFmt formatCode="' + x(code) + '" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>' + txPr + '<c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>' +
      '<c:spPr><a:noFill/></c:spPr></c:plotArea><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="E3E3E6"/></a:solidFill></a:ln></c:spPr></c:chartSpace>';
  }
  const drawing = (list) => HEAD + '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    list.map((c, k) => { const p = (t, a, b) => '<xdr:' + t + '><xdr:col>' + a + '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + b + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:' + t + '>';
      return '<xdr:twoCellAnchor>' + p('from', c.at[0], c.at[1]) + p('to', c.at[2], c.at[3]) + '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="' + (k + 2) + '" name="Gráfico ' + (k + 1) + '" descr="' + x(c.title) + '"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId' + (k + 1) + '"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>'; }).join('') + '</xdr:wsDr>';

  // ---------- zip sin compresión ----------
  const T = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
    const rec = (n, list) => { const d = new DataView(new ArrayBuffer(n)); let p = 0; list.forEach(([size, v]) => { if (size === 2) d.setUint16(p, v, true); else d.setUint32(p, v, true); p += size; }); return new Uint8Array(d.buffer); };
    Object.keys(files).forEach((name) => {
      const nm = enc.encode(name), b = enc.encode(files[name]), c = crc(b), meta = [[2, 20], [2, 2048], [2, 0], [2, 0], [2, 33], [4, c], [4, b.length], [4, b.length], [2, nm.length], [2, 0]];
      parts.push(rec(30, [[4, 0x04034b50]].concat(meta)), nm, b);
      dir.push(rec(46, [[4, 0x02014b50], [2, 20]].concat(meta, [[2, 0], [2, 0], [2, 0], [4, 0], [4, off]])), nm); off += 30 + nm.length + b.length;
    });
    const size = dir.reduce((s, b) => s + b.length, 0), n = Object.keys(files).length;
    return new Blob(parts.concat(dir, [rec(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, n], [2, n], [4, size], [4, off], [2, 0]])]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function build(sheets) {
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PK = 'http://schemas.openxmlformats.org/package/2006/relationships', CT = 'application/vnd.openxmlformats-officedocument.';
    const f = {}, types = []; let nc = 0;
    const rels = (list) => HEAD + '<Relationships xmlns="' + PK + '">' + list.map(([t, to], k) => '<Relationship Id="rId' + (k + 1) + '" Type="' + REL + '/' + t + '" Target="' + to + '"/>').join('') + '</Relationships>';
    const type = (p, t) => types.push('<Override PartName="/' + p + '" ContentType="' + CT + t + '+xml"/>');
    f['[Content_Types].xml'] = ''; f['_rels/.rels'] = rels([['officeDocument', 'xl/workbook.xml']]);
    f['xl/workbook.xml'] = HEAD + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets>' + sheets.map((s, i) => '<sheet name="' + x(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets>' +
      (sheets.some((s) => s.filter) ? '<definedNames>' + sheets.map((s, i) => (s.filter ? '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + x(s.name) + '\'!' + s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2') + '</definedName>' : '')).join('') + '</definedNames>' : '') + '<calcPr calcId="0" fullCalcOnLoad="1"/></workbook>';
    f['xl/_rels/workbook.xml.rels'] = rels(sheets.map((s, i) => ['worksheet', 'worksheets/sheet' + (i + 1) + '.xml']).concat([['styles', 'styles.xml']]));
    f['xl/styles.xml'] = styles(); type('xl/workbook.xml', 'spreadsheetml.sheet.main'); type('xl/styles.xml', 'spreadsheetml.styles');
    sheets.forEach((s, i) => {
      const n = i + 1; f['xl/worksheets/sheet' + n + '.xml'] = sheet(s, i); type('xl/worksheets/sheet' + n + '.xml', 'spreadsheetml.worksheet');
      if (!s.charts || !s.charts.length) return;
      f['xl/worksheets/_rels/sheet' + n + '.xml.rels'] = rels([['drawing', '../drawings/drawing' + n + '.xml']]);
      f['xl/drawings/drawing' + n + '.xml'] = drawing(s.charts); type('xl/drawings/drawing' + n + '.xml', 'drawing');
      const cr = s.charts.map((c) => { const p = 'chart' + (++nc) + '.xml'; f['xl/charts/' + p] = chart(c); type('xl/charts/' + p, 'drawingml.chart'); return ['chart', '../charts/' + p]; });
      f['xl/drawings/_rels/drawing' + n + '.xml.rels'] = rels(cr);
    });
    f['[Content_Types].xml'] = HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + types.join('') + '</Types>';
    return zip(f);
  }
  window.MQGExcel = { build, col };
})();
