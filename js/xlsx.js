// Minimaler .xlsx-Leser ohne Bibliotheken (ZIP via DecompressionStream, XML via DOMParser).
// Liefert { Blattname: [[zelle, zelle, ...], ...] } mit Textwerten.
window.XlsxLite = (() => {
  'use strict';

  async function unzip(buf) {
    const dv = new DataView(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Keine gültige .xlsx-Datei (ZIP-Verzeichnis fehlt).');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const files = {};
    const dec = new TextDecoder();
    for (let k = 0; k < count; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Beschädigtes ZIP-Verzeichnis.');
      const method = dv.getUint16(p + 10, true);
      const csize = dv.getUint32(p + 20, true);
      const nameLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const commLen = dv.getUint16(p + 32, true);
      const lho = dv.getUint32(p + 42, true);
      const name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
      files[name] = { method, csize, lho };
      p += 46 + nameLen + extraLen + commLen;
    }
    return async function readText(name) {
      const f = files[name];
      if (!f) return null;
      const start = f.lho + 30 + dv.getUint16(f.lho + 26, true) + dv.getUint16(f.lho + 28, true);
      const data = new Uint8Array(buf, start, f.csize);
      let out;
      if (f.method === 0) out = data;
      else if (f.method === 8) {
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        out = new Uint8Array(await new Response(stream).arrayBuffer());
      } else throw new Error('Nicht unterstützte ZIP-Kompression: ' + f.method);
      return dec.decode(out);
    };
  }

  const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
  const kids = (el, tag) => Array.from(el.children).filter((c) => c.localName === tag);

  function colIndex(ref) {
    const letters = /^[A-Z]+/.exec(ref)[0];
    let n = 0;
    for (const ch of letters) n = n * 26 + ch.charCodeAt(0) - 64;
    return n - 1;
  }

  async function read(file) {
    const readText = await unzip(await file.arrayBuffer());
    const shared = [];
    const ssText = await readText('xl/sharedStrings.xml');
    if (ssText) {
      for (const si of xml(ssText).getElementsByTagNameNS('*', 'si')) {
        let s = kids(si, 't').map((t) => t.textContent).join('');
        for (const r of kids(si, 'r')) s += kids(r, 't').map((t) => t.textContent).join('');
        shared.push(s);
      }
    }
    const wb = xml(await readText('xl/workbook.xml'));
    const rels = xml(await readText('xl/_rels/workbook.xml.rels'));
    const targets = {};
    for (const r of rels.getElementsByTagNameNS('*', 'Relationship')) targets[r.getAttribute('Id')] = r.getAttribute('Target');
    const RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const sheets = {};
    for (const s of wb.getElementsByTagNameNS('*', 'sheet')) {
      let target = targets[s.getAttributeNS(RNS, 'id')];
      if (!target) continue;
      target = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
      const doc = xml(await readText(target));
      const rows = [];
      for (const row of doc.getElementsByTagNameNS('*', 'row')) {
        const vals = [];
        for (const c of kids(row, 'c')) {
          const i = colIndex(c.getAttribute('r'));
          const t = c.getAttribute('t');
          const v = kids(c, 'v')[0];
          let val = '';
          if (t === 's' && v) val = shared[Number(v.textContent)] ?? '';
          else if (t === 'inlineStr') val = Array.from(c.getElementsByTagNameNS('*', 't')).map((x) => x.textContent).join('');
          else if (v) val = v.textContent;
          while (vals.length <= i) vals.push('');
          vals[i] = val;
        }
        rows.push(vals);
      }
      sheets[s.getAttribute('name')] = rows;
    }
    return sheets;
  }

  return { read };
})();
