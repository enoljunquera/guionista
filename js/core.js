// ============================================================
//  Guionista — núcleo: tipos, utilidades, ZIP, almacenamiento
// ============================================================
'use strict';
const G = window.G = {};

// ---------- Tipos de elemento ----------
G.TYPES = {
  scene:      { name: T('Encabezado de escena'), key: '1', next: 'action',   tab: 'action',     stab: 'transition' },
  action:     { name: T('Acción'),               key: '2', next: 'action',   tab: 'character',  stab: 'scene' },
  character:  { name: T('Personaje'),            key: '3', next: 'dialogue', tab: 'transition', stab: 'action' },
  paren:      { name: T('Acotación ( )'),        key: '4', next: 'dialogue', tab: 'dialogue',   stab: 'dialogue' },
  dialogue:   { name: T('Diálogo'),              key: '5', next: 'action',   tab: 'paren',      stab: 'character' },
  transition: { name: T('Transición'),           key: '6', next: 'scene',    tab: 'scene',      stab: 'character' },
  shot:       { name: T('Plano'),                key: '7', next: 'action',   tab: 'action',     stab: 'action' },
  note:       { name: T('Nota (no se imprime)'), key: '8', next: 'action',   tab: 'action',     stab: 'action' },
  chapter:    { name: T('Capítulo'),             key: '9', next: 'sequence', tab: 'sequence',   stab: 'sequence' },
  sequence:   { name: T('Secuencia'),            key: '0', next: 'scene',    tab: 'scene',      stab: 'chapter' },
  general:    { name: 'General',              key: '',  next: 'general',  tab: 'action',     stab: 'action' },
};
G.LEVEL = { chapter: 1, sequence: 2, scene: 3 };       // elementos de estructura
G.isStruct = t => t in G.LEVEL;
G.UPPER = new Set(['scene', 'character', 'transition', 'shot', 'chapter', 'sequence']);

// ---------- Utilidades ----------
G.uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
G.esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
G.xesc = s => G.esc(s).replace(/'/g, '&apos;');
G.$ = (s, r = document) => r.querySelector(s);
G.$$ = (s, r = document) => [...r.querySelectorAll(s)];
G.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
G.htmlToText = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; };

// HTML en línea saneado: solo <b>, <i>, <u> y texto
G.cleanInline = function (node) {
  let out = '';
  const walk = (n, st) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { out += wrap(G.esc(c.nodeValue.replace(/ /g, ' ').replace(/[\r\n]+/g, ' ')), st); continue; }
      if (c.nodeType !== 1) continue;
      const tag = c.tagName, s = { ...st }, css = c.getAttribute('style') || '';
      if (tag === 'B' || tag === 'STRONG' || /font-weight:\s*(bold|[6-9]00)/.test(css)) s.b = 1;
      if (tag === 'I' || tag === 'EM' || /font-style:\s*italic/.test(css)) s.i = 1;
      if (tag === 'U' || /text-decoration[^;]*underline/.test(css)) s.u = 1;
      if (tag === 'BR') continue;
      walk(c, s);
    }
  };
  const wrap = (t, s) => { if (!t) return ''; if (s.u) t = '<u>' + t + '</u>'; if (s.i) t = '<i>' + t + '</i>'; if (s.b) t = '<b>' + t + '</b>'; return t; };
  walk(node, {});
  return out.replace(/<\/b><b>|<\/i><i>|<\/u><u>/g, '');
};
G.sanitizeHTML = h => { const d = document.createElement('div'); d.innerHTML = h; return G.cleanInline(d); };

// Tramos con estilo: [{t, b, i, u}]
G.runs = function (h) {
  const d = document.createElement('div'); d.innerHTML = h;
  const runs = [];
  const walk = (n, st) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { if (c.nodeValue) runs.push({ t: c.nodeValue, ...st }); continue; }
      if (c.nodeType !== 1) continue;
      const s = { ...st };
      if (c.tagName === 'B') s.b = 1; if (c.tagName === 'I') s.i = 1; if (c.tagName === 'U') s.u = 1;
      walk(c, s);
    }
  };
  walk(d, {});
  return runs;
};
G.runsToHTML = runs => runs.map(r => { let t = G.esc(r.t); if (r.u) t = `<u>${t}</u>`; if (r.i) t = `<i>${t}</i>`; if (r.b) t = `<b>${t}</b>`; return t; }).join('');

// Texto del elemento tal como se imprime
G.printText = (el) => {
  let t = G.htmlToText(el.h).trim();
  if (G.UPPER.has(el.t)) t = t.toUpperCase();
  if (el.t === 'paren' && t && !/^\(/.test(t)) t = '(' + t + ')';
  return t;
};
G.printHTML = (el) => {
  let h = el.h.trim();
  if (G.UPPER.has(el.t)) h = G.runsToHTML(G.runs(h).map(r => ({ ...r, t: r.t.toUpperCase() })));
  if (el.t === 'paren' && h && !/^\(/.test(G.htmlToText(h))) h = '(' + h + ')';
  return h;
};

G.isUpperLine = s => { const x = s.replace(/\(.*?\)/g, ''); return /\p{L}/u.test(x) && x === x.toUpperCase(); };
G.wordCount = s => (s.match(/[\p{L}\p{N}'’]+/gu) || []).length;

G.download = function (name, data, mime = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
G.safeName = s => (s || 'guion').replace(/[\\/:*?"<>|]+/g, '').trim() || 'guion';
G.blobToDataURL = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
G.dataURLToBlob = async u => (await fetch(u)).blob();

// Decodificar texto (UTF-8 con alternativa Latin-1 / UTF-16)
G.decodeText = function (buf) {
  const u8 = new Uint8Array(buf);
  if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8);
  if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8);
  const t = new TextDecoder('utf-8').decode(u8);
  if (t.includes('�')) return new TextDecoder('windows-1252').decode(u8);
  return t.replace(/^﻿/, '');
};

// ---------- ZIP (escritura sin compresión + lectura con inflado) ----------
G.zip = {
  crcTable: (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })(),
  crc(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = this.crcTable[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; },
  // files: [{name, data: string|Uint8Array}]
  build(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const name = enc.encode(f.name), crc = this.crc(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const csize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
  },
  async read(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf), out = {};
    let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error(T('No es un archivo ZIP válido'));
    const count = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    const dec = new TextDecoder();
    for (let i = 0; i < count; i++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const lo = dv.getUint32(p + 42, true), name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      const raw = u8.slice(ds, ds + csize);
      out[name] = { method, raw };
      p += 46 + nlen + xlen + clen;
    }
    return {
      names: Object.keys(out),
      async get(name) {
        const f = out[name]; if (!f) return null;
        if (f.method === 0) return f.raw;
        const s = new Blob([f.raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(s).arrayBuffer());
      },
      async text(name) { const d = await this.get(name); return d ? G.decodeText(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)) : null; }
    };
  }
};

// ---------- Almacenamiento (IndexedDB) ----------
G.db = {
  _db: null,
  open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('guionista', 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        db.createObjectStore('projects', { keyPath: 'id' });
        const m = db.createObjectStore('media', { keyPath: 'id' });
        m.createIndex('project', 'projectId');
      };
      r.onsuccess = () => { this._db = r.result; res(this._db); };
      r.onerror = () => rej(r.error);
    });
  },
  async tx(store, mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode), s = t.objectStore(store);
      const r = fn(s);
      t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
      t.onerror = () => rej(t.error);
    });
  },
  put(store, v) { return this.tx(store, 'readwrite', s => s.put(v)); },
  get(store, k) { return this.tx(store, 'readonly', s => s.get(k)); },
  del(store, k) { return this.tx(store, 'readwrite', s => s.delete(k)); },
  all(store) { return this.tx(store, 'readonly', s => s.getAll()); },
  async mediaOf(pid) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const r = db.transaction('media').objectStore('media').index('project').getAll(pid);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  },
};

G.newProject = (title = T('Sin título')) => ({
  id: G.uid(), created: Date.now(), updated: Date.now(),
  meta: { title, episode: '', author: '', basedOn: '', draft: '', date: '', contact: '', logline: '', synopsis: '', cover: '' },
  settings: { paper: 'A4', sceneNumbers: false, contd: true, contdText: LANG === 'en' ? '(CONT’D)' : '(CONT.)', printSequences: false, printChapters: true },
  elements: [{ id: G.uid(), t: 'scene', h: '' }],
  cards: {},       // id de elemento o 'char:NOMBRE' -> {synopsis, notes, color, media:[ids]}
});
