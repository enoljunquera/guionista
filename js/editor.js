// ============================================================
//  Guionista — editor de guion (contenteditable)
// ============================================================
'use strict';
const E = G.editor = {
  root: null,
  onChange: () => {},
  onCurrent: () => {},
  _cur: null,

  init(root) {
    this.root = root;
    root.addEventListener('keydown', e => this.onKey(e));
    root.addEventListener('beforeinput', e => this.onBeforeInput(e));
    root.addEventListener('input', () => this.onInput());
    root.addEventListener('paste', e => this.onPaste(e));
    root.addEventListener('copy', e => this.onCopy(e, false));
    root.addEventListener('cut', e => this.onCopy(e, true));
    root.addEventListener('dragstart', e => e.preventDefault());
    root.addEventListener('drop', e => { if (!e.dataTransfer.files.length) e.preventDefault(); });
    root.addEventListener('blur', () => setTimeout(() => AC.hide(), 150));
    document.addEventListener('selectionchange', () => {
      const c = this.cur();
      if (c !== this._cur) { this._cur = c; if (c) this.onCurrent(c); AC.hide(); }
    });
    AC.init();
  },

  // ---------- render / serializar ----------
  mk(t, h = '', id = G.uid()) {
    const d = document.createElement('div');
    d.className = 'el ' + t; d.dataset.t = t; d.dataset.id = id;
    d.innerHTML = h || '<br>';
    return d;
  },
  load(elements) {
    const frag = document.createDocumentFragment();
    for (const e of elements) frag.appendChild(this.mk(e.t, e.h, e.id));
    this.root.replaceChildren(frag);
    if (!this.root.children.length) this.root.appendChild(this.mk('scene'));
    this.history.reset();
  },
  serialize() {
    return [...this.root.children].map(d => ({ id: d.dataset.id, t: d.dataset.t, h: G.cleanInline(d) }));
  },
  els() { return [...this.root.children]; },
  byId(id) { return this.root.querySelector(`[data-id="${CSS.escape(id)}"]`); },

  // ---------- cursor ----------
  cur() {
    const s = getSelection(); if (!s.rangeCount) return null;
    let n = s.anchorNode;
    if (!n || !this.root.contains(n)) return null;
    if (n === this.root) return this.root.children[Math.min(s.anchorOffset, this.root.children.length - 1)] || null;
    while (n && n.parentNode !== this.root) n = n.parentNode;
    return n && n.classList?.contains('el') ? n : null;
  },
  caretOff(el) {
    const s = getSelection(); if (!s.rangeCount) return 0;
    const r = s.getRangeAt(0), x = document.createRange();
    x.selectNodeContents(el);
    try { x.setEnd(r.startContainer, r.startOffset); } catch { return 0; }
    return x.toString().length;
  },
  setCaret(el, off = 0, scroll = false) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n, last = null, rem = off, node = null, o = 0;
    while ((n = w.nextNode())) { last = n; if (rem <= n.length) { node = n; o = rem; break; } rem -= n.length; }
    const r = document.createRange();
    if (node) r.setStart(node, o); else if (last) r.setStart(last, last.length); else r.setStart(el, 0);
    r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    if (scroll) el.scrollIntoView({ block: 'center' });
    this._cur = el; this.onCurrent(el);
  },
  caretPos() { const el = this.cur(); return el ? { i: this.els().indexOf(el), o: this.caretOff(el) } : null; },
  restorePos(p) { if (!p) return; const el = this.root.children[Math.min(p.i, this.root.children.length - 1)]; if (el) this.setCaret(el, p.o); },
  text(el) { return el.textContent.replace(/ /g, ' '); },
  fixEmpty(el) { if (!el.textContent) el.innerHTML = '<br>'; else el.querySelectorAll('br').forEach(b => b.remove()); },

  // ---------- historial ----------
  history: {
    stack: [], redo: [], lastKind: '', lastT: 0,
    reset() { this.stack = []; this.redo = []; this.lastKind = ''; },
    snap() { return { html: E.root.innerHTML, pos: E.caretPos() }; },
    push(kind = 'struct') {
      const now = Date.now();
      if (kind === this.lastKind && (kind === 'type' || kind === 'del') && now - this.lastT < 1200) { this.lastT = now; return; }
      this.stack.push(this.snap()); if (this.stack.length > 300) this.stack.shift();
      this.redo = []; this.lastKind = kind; this.lastT = now;
    },
    undo() { if (!this.stack.length) return; this.redo.push(this.snap()); this.apply(this.stack.pop()); },
    redoIt() { if (!this.redo.length) return; this.stack.push(this.snap()); this.apply(this.redo.pop()); },
    apply(s) { E.root.innerHTML = s.html; E.restorePos(s.pos); this.lastKind = ''; E.changed(true); },
  },
  undo() { this.history.undo(); },
  redo() { this.history.redoIt(); },

  changed: (() => { let t; return function (struct) { clearTimeout(t); t = setTimeout(() => E.onChange(struct), struct ? 50 : 350); }; })(),

  // ---------- operaciones ----------
  setType(el, t, keepUndo) {
    if (!el || !G.TYPES[t]) return;
    if (!keepUndo) this.history.push('struct');
    const off = this.caretOff(el);
    el.dataset.t = t; el.className = 'el ' + t;
    let removed = 0;
    if (t === 'paren') {
      const tx = this.text(el);
      if (/^\s*\(/.test(tx) || /\)\s*$/.test(tx)) { const inner = tx.trim().replace(/^\(/, '').replace(/\)$/, ''); removed = 1; el.textContent = inner; this.fixEmpty(el); }
    }
    if (this.cur() === el || document.activeElement === this.root) this.setCaret(el, Math.max(0, off - removed));
    this.onCurrent(el);
    this.changed(true);
  },
  insertAfter(ref, t, h = '') { const d = this.mk(t, h); ref.after(d); return d; },

  splitAtCaret(el) {
    const s = getSelection(), r = s.getRangeAt(0), tail = document.createRange();
    tail.setStart(r.startContainer, r.startOffset); tail.setEnd(el, el.childNodes.length);
    const frag = tail.extractContents();
    const d = this.mk(el.dataset.t); d.replaceChildren(frag);
    el.after(d); this.fixEmpty(el); this.fixEmpty(d);
    return d;
  },

  enter() {
    this.history.push('struct');
    this.deleteSelection();
    const el = this.cur(); if (!el) return;
    const t = el.dataset.t, text = this.text(el);
    if (!text.trim()) {
      const map = { action: 'scene', scene: 'action', character: 'action', dialogue: 'action', paren: 'dialogue', transition: 'scene', shot: 'action', note: 'action', chapter: 'scene', sequence: 'scene', general: 'action' };
      this.setType(el, map[t] || 'action', true); return;
    }
    const off = this.caretOff(el);
    let d;
    if (off === 0) { d = this.mk(t); el.before(d); this.setCaret(el, 0); }
    else if (off >= text.replace(/\s+$/, '').length) {
      d = this.insertAfter(el, G.TYPES[t].next);
      if (off < text.length) this.splitAtCaret(el).remove();
      this.setCaret(d, 0);
      d.scrollIntoView({ block: 'nearest' });
    } else { d = this.splitAtCaret(el); this.setCaret(d, 0); }
    this.changed(true);
    AC.update();
  },

  tab(shift) {
    const el = this.cur(); if (!el) return;
    const t = el.dataset.t, text = this.text(el).trim();
    if (shift) { this.setType(el, G.TYPES[t].stab); AC.update(); return; }
    const atEnd = this.caretOff(el) >= this.text(el).replace(/\s+$/, '').length;
    const newAfter = { action: 'character', character: 'paren', dialogue: 'paren', paren: 'dialogue' };
    if (text && atEnd && newAfter[t]) {
      this.history.push('struct');
      const d = this.insertAfter(el, newAfter[t]); this.setCaret(d, 0); this.changed(true);
    } else this.setType(el, G.TYPES[t].tab);
    AC.update();
  },

  crosses(r) {
    const a = this.elOf(r.startContainer), b = this.elOf(r.endContainer);
    return a !== b || !a;
  },
  elOf(n) { if (n === this.root) return null; while (n && n.parentNode !== this.root) n = n.parentNode; return n; },

  // Borra la selección (aunque abarque varios elementos) y deja el cursor
  deleteSelection() {
    const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return false;
    const r = s.getRangeAt(0);
    if (!this.root.contains(r.commonAncestorContainer) && r.commonAncestorContainer !== this.root) return false;
    let a = this.elOf(r.startContainer), b = this.elOf(r.endContainer);
    if (r.startContainer === this.root) a = this.root.children[r.startOffset] || null;
    const aOff = a ? (r.startContainer === this.root ? 0 : this.caretOff(a)) : 0;
    r.deleteContents();
    if (a && b && a !== b && a.isConnected && b.isConnected) {
      while (b.firstChild) a.appendChild(b.firstChild);
      b.remove();
    }
    if (!this.root.children.length) { const d = this.mk('action'); this.root.appendChild(d); a = d; }
    // limpiar nodos sueltos
    this.normalize(true);
    if (!a || !a.isConnected) a = this.root.children[0];
    this.fixEmpty(a);
    this.setCaret(a, aOff);
    return true;
  },

  backspace(e) {
    const s = getSelection();
    if (!s.isCollapsed) return;
    const el = this.cur(); if (!el) return;
    if (this.caretOff(el) !== 0) return;
    e.preventDefault();
    const prev = el.previousElementSibling;
    if (!prev) { if (!this.text(el)) this.setType(el, 'scene'); return; }
    this.history.push('struct');
    if (!this.text(el).length) { el.remove(); this.setCaret(prev, this.text(prev).length); }
    else if (!this.text(prev).trim()) { prev.remove(); this.setCaret(el, 0); }
    else {
      const off = this.text(prev).length;
      prev.querySelectorAll('br').forEach(b => b.remove());
      while (el.firstChild) prev.appendChild(el.firstChild);
      el.remove(); this.fixEmpty(prev); this.setCaret(prev, off);
    }
    this.changed(true);
  },
  del(e) {
    const s = getSelection();
    if (!s.isCollapsed) return;
    const el = this.cur(); if (!el) return;
    if (this.caretOff(el) < this.text(el).length) return;
    e.preventDefault();
    const next = el.nextElementSibling; if (!next) return;
    this.history.push('struct');
    if (!this.text(el).length) { el.remove(); this.setCaret(next, 0); }
    else {
      const off = this.text(el).length;
      el.querySelectorAll('br').forEach(b => b.remove());
      while (next.firstChild) el.appendChild(next.firstChild);
      next.remove(); this.fixEmpty(el); this.setCaret(el, off);
    }
    this.changed(true);
  },

  // ---------- eventos ----------
  onKey(e) {
    const k = e.key, mod = e.ctrlKey || e.metaKey;
    if (AC.open && AC.key(e)) return;
    if (mod && !e.altKey && (k === 'z' || k === 'Z')) { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
    if (mod && (k === 'y' || k === 'Y')) { e.preventDefault(); this.redo(); return; }
    if (e.altKey && !mod && /^Digit\d$/.test(e.code)) {
      const d = e.code.slice(5);
      const t = Object.keys(G.TYPES).find(x => G.TYPES[x].key === d);
      if (t) { e.preventDefault(); this.setType(this.cur(), t); AC.update(); }
      return;
    }
    if (k === 'Enter' && !mod) { e.preventDefault(); this.enter(); return; }
    if (k === 'Tab' && !mod && !e.altKey) { e.preventDefault(); this.tab(e.shiftKey); return; }
    if (k === 'Backspace' && !mod) return this.backspace(e);
    if (k === 'Delete' && !mod) return this.del(e);
    if (k === 'Escape') AC.hide();
  },

  onBeforeInput(e) {
    const t = e.inputType;
    if (t === 'historyUndo') { e.preventDefault(); this.undo(); return; }
    if (t === 'historyRedo') { e.preventDefault(); this.redo(); return; }
    if (t === 'insertParagraph' || t === 'insertLineBreak') { e.preventDefault(); this.enter(); return; }
    if (t === 'insertFromPaste' || t === 'insertFromDrop') return;
    this.history.push(t.startsWith('insert') ? 'type' : t.startsWith('delete') ? 'del' : 'struct');
    const s = getSelection();
    if (s.rangeCount && !s.isCollapsed && this.crosses(s.getRangeAt(0)) && (t.startsWith('insert') || t.startsWith('delete'))) {
      e.preventDefault();
      this.deleteSelection();
      if (e.data) document.execCommand('insertText', false, e.data);
      this.changed(true); return;
    }
    if (t === 'insertText' && e.data) {
      const el = this.cur(); if (!el) return;
      const et = el.dataset.t, off = this.caretOff(el), tx = this.text(el);
      if (e.data === '(' && et === 'dialogue' && !tx.trim()) { e.preventDefault(); this.setType(el, 'paren', true); return; }
      if (et === 'paren' && ((e.data === '(' && off === 0) || (e.data === ')' && off >= tx.length))) { e.preventDefault(); return; }
    }
  },

  onInput() {
    const el = this.cur();
    // Chrome a veces crea nodos fuera de los elementos o añade estilos al fusionar
    if (this.root.childNodes.length !== this.root.children.length || (el && el.querySelector('span,font,div,p,[style]')) || [...this.root.children].some(c => !c.classList.contains('el'))) this.normalize();
    if (el) {
      const t = el.dataset.t, tx = this.text(el);
      // INT./EXT. escrito en acción → encabezado de escena
      if ((t === 'action' || t === 'general') && /^(INT|EXT|INT\.?\/EXT|EXT\.?\/INT|I\/E)\.\s$/i.test(tx)) this.setType(el, 'scene', true);
    }
    AC.update();
    this.changed(false);
  },

  normalize(silent) {
    const pos = this.caretPos();
    let changed = false;
    const ids = new Set();
    for (const n of [...this.root.childNodes]) {
      if (n.nodeType === 3) {
        if (n.nodeValue.trim()) { const d = this.mk('action'); d.textContent = n.nodeValue; n.replaceWith(d); } else n.remove();
        changed = true; continue;
      }
      if (n.nodeType !== 1) { n.remove(); continue; }
      if (!n.classList.contains('el') || n.tagName !== 'DIV') {
        if (n.tagName === 'BR') { n.remove(); changed = true; continue; }
        const d = this.mk(n.dataset?.t && G.TYPES[n.dataset.t] ? n.dataset.t : 'action');
        d.innerHTML = G.cleanInline(n) || '<br>'; n.replaceWith(d); changed = true; continue;
      }
      if (!G.TYPES[n.dataset.t]) { n.dataset.t = 'action'; changed = true; }
      if (n.className !== 'el ' + n.dataset.t) n.className = 'el ' + n.dataset.t;
      if (!n.dataset.id || ids.has(n.dataset.id)) n.dataset.id = G.uid();
      ids.add(n.dataset.id);
      if (n.hasAttribute('style')) n.removeAttribute('style');
      if (n.querySelector('span,font,div,p,[style],a,img')) {
        // bloques anidados → dividir en elementos
        const blocks = n.querySelectorAll(':scope > div, :scope > p');
        if (blocks.length) {
          const parts = [];
          let buf = document.createElement('div');
          for (const c of [...n.childNodes]) { if (c.nodeType === 1 && /^(DIV|P)$/.test(c.tagName)) { if (buf.textContent) parts.push(buf); parts.push(c); buf = document.createElement('div'); } else buf.appendChild(c); }
          if (buf.textContent) parts.push(buf);
          const made = parts.map((p, k) => this.mk(k === 0 ? n.dataset.t : 'action', G.cleanInline(p)));
          if (!made.length) made.push(this.mk(n.dataset.t));
          made[0].dataset.id = n.dataset.id;
          n.replaceWith(...made);
        } else n.innerHTML = G.cleanInline(n) || '<br>';
        changed = true;
      }
    }
    if (!this.root.children.length) { this.root.appendChild(this.mk('scene')); changed = true; }
    if (changed && !silent) this.restorePos(pos);
    return changed;
  },

  // ---------- portapapeles ----------
  selectedElements() {
    const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return null;
    const r = s.getRangeAt(0);
    if (!this.crosses(r)) return null;
    const frag = r.cloneContents();
    const out = [];
    for (const n of frag.childNodes) {
      if (n.nodeType === 1 && n.dataset?.t) out.push({ t: n.dataset.t, h: G.cleanInline(n) });
      else if (n.textContent.trim()) out.push({ t: 'action', h: G.esc(n.textContent) });
    }
    // Si la selección empieza dentro de un elemento, el primer trozo no trae el tipo
    if (out.length && r.startContainer !== this.root) out[0].t = this.elOf(r.startContainer)?.dataset.t || out[0].t;
    return out;
  },
  onCopy(e, cut) {
    const els = this.selectedElements();
    if (!els) {
      if (cut) this.history.push('struct');
      return;   // copia nativa dentro de un elemento
    }
    e.preventDefault();
    const proj = { meta: {}, cards: {} };
    e.clipboardData.setData('text/plain', G.formats.exportFountain(proj, els, false).trim());
    e.clipboardData.setData('text/html', els.map(x => `<p>${x.t === 'paren' ? '(' + x.h + ')' : x.h}</p>`).join(''));
    e.clipboardData.setData('text/x-guion', JSON.stringify(els));
    if (cut) { this.history.push('struct'); this.deleteSelection(); this.changed(true); }
  },
  onPaste(e) {
    e.preventDefault();
    const cd = e.clipboardData;
    if (G.app.pasteMedia(cd, e.target)) return;   // una imagen o vídeo copiado va a las referencias de la escena
    let els = null;
    const g = cd.getData('text/x-guion');
    if (g) { try { els = JSON.parse(g); } catch { } }
    if (!els) {
      let plain = cd.getData('text/plain');
      const html = cd.getData('text/html');
      if (html && (!plain || /margin-left|mso-/i.test(html))) {
        const d = new DOMParser().parseFromString(html, 'text/html');
        const p2 = G.formats.htmlToPlain(d.body);
        if (p2.trim()) plain = p2;
      }
      plain = (plain || '').replace(/\r\n?/g, '\n');
      if (!plain.trim()) return;
      const lines = plain.trim().split('\n');
      if (lines.length === 1) { this.history.push('struct'); document.execCommand('insertText', false, lines[0].replace(/\t/g, ' ')); return; }
      els = G.formats.parsePlain(plain).elements;
    }
    this.insertElements(els.map(x => ({ t: x.t, h: x.h })));
  },
  insertElements(els) {
    if (!els.length) return;
    this.history.push('struct');
    this.deleteSelection();
    let el = this.cur();
    if (!el) { el = this.root.lastElementChild; this.setCaret(el, this.text(el).length); }
    if (els.length === 1) {
      const d = document.createElement('div'); d.innerHTML = els[0].h;
      const r = getSelection().getRangeAt(0); const frag = document.createDocumentFragment();
      let last; while (d.firstChild) { last = d.firstChild; frag.appendChild(last); }
      el.querySelectorAll('br').forEach(b => b.remove());
      r.insertNode(frag);
      if (last) { r.setStartAfter(last); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      this.fixEmpty(el); this.changed(true); return;
    }
    const nodes = els.map(x => this.mk(x.t, x.h));
    const off = this.caretOff(el), len = this.text(el).length;
    if (!this.text(el).trim()) el.replaceWith(...nodes);
    else if (off >= len) el.after(...nodes);
    else if (off === 0) el.before(...nodes);
    else { const tail = this.splitAtCaret(el); el.after(...nodes); tail.dataset.t = tail.dataset.t; }
    const last = nodes[nodes.length - 1];
    this.setCaret(last, this.text(last).length, true);
    this.changed(true);
  },

  // ---------- estructura ----------
  blockOf(id) {
    const start = this.byId(id); if (!start) return [];
    const lvl = G.LEVEL[start.dataset.t] || 4;
    const out = [start];
    let n = start.nextElementSibling;
    while (n) { const l = G.LEVEL[n.dataset.t]; if (l && l <= lvl) break; out.push(n); n = n.nextElementSibling; }
    return out;
  },
  moveBlock(id, beforeId) {
    const blk = this.blockOf(id); if (!blk.length) return;
    const target = beforeId ? this.byId(beforeId) : null;
    if (target && blk.includes(target)) return;
    this.history.push('struct');
    if (target) target.before(...blk); else this.root.append(...blk);
    blk[0].scrollIntoView({ block: 'center' });
    this.changed(true);
  },
  gotoId(id) {
    const el = this.byId(id); if (!el) return;
    this.root.focus({ preventScroll: true });
    this.setCaret(el, 0, true);
    el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 900);
  },
  // Elemento de estructura que contiene al elemento dado
  structOf(el, maxLevel = 3) {
    let n = el;
    while (n) { const l = G.LEVEL[n.dataset.t]; if (l && l <= maxLevel) return n; n = n.previousElementSibling; }
    return null;
  },

  // ---------- autocompletado: datos ----------
  characters() {
    const m = new Map();
    for (const d of this.root.querySelectorAll('.el.character')) {
      if (d === this._cur) continue;
      const n = this.text(d).toUpperCase().replace(/\s*\(.*$/, '').trim();
      if (n) m.set(n, (m.get(n) || 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  },
  sceneParts() {
    const locs = new Map(), times = new Set();
    for (const d of this.root.querySelectorAll('.el.scene')) {
      if (d === this._cur) continue;
      const t = this.text(d).toUpperCase().trim();
      const m = t.match(/^((?:INT|EXT|I\/E|E\/I|EST)[^\s]*)\s+(.*)$/);
      if (!m) continue;
      const parts = m[2].split(/\s+[-–—]\s+/);
      if (parts[0]) locs.set(parts[0], (locs.get(parts[0]) || 0) + 1);
      if (parts.length > 1) times.add(parts.slice(1).join(' - '));
    }
    return { locs: [...locs.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]), times: [...times] };
  },
};

// ============================================================
//  Autocompletado (SmartType)
// ============================================================
const AC = G.ac = {
  box: null, open: false, items: [], idx: -1, apply: null,
  PREFIX: ['INT. ', 'EXT. ', 'INT./EXT. ', 'EXT./INT. '],
  TIMES: LANG === 'en' ? ['DAY', 'NIGHT', 'DAWN', 'DUSK', 'CONTINUOUS', 'LATER', 'MOMENTS LATER', 'SAME TIME']
    : ['DÍA', 'NOCHE', 'AMANECER', 'ATARDECER', 'CONTINUO', 'MÁS TARDE', 'MOMENTOS DESPUÉS', 'MISMO MOMENTO'],
  TRANS: LANG === 'en' ? ['CUT TO:', 'SMASH CUT TO:', 'FADE TO:', 'FADE TO BLACK.', 'FADE IN:', 'DISSOLVE TO:', 'MATCH CUT TO:', 'THE END.']
    : ['CORTE A:', 'CORTE DIRECTO A:', 'FUNDIDO A:', 'FUNDIDO A NEGRO.', 'FUNDIDO DESDE NEGRO:', 'ENCADENADO A:', 'CORTE EN CONTINUIDAD:', 'FIN.'],
  EXT: LANG === 'en' ? ['V.O.', 'O.S.', 'O.C.', 'CONT’D', 'FILTERED'] : ['V.O.', 'O.S.', 'OFF', 'CONT.', 'V.O. TELÉFONO'],
  init() {
    this.box = document.createElement('div'); this.box.className = 'ac'; document.body.appendChild(this.box);
    this.box.addEventListener('mousedown', e => {
      e.preventDefault();
      const li = e.target.closest('[data-i]'); if (li) { this.idx = +li.dataset.i; this.accept(); }
    });
  },
  hide() { this.open = false; this.box.style.display = 'none'; },
  update() {
    const el = E.cur();
    if (!el || document.activeElement !== E.root) return this.hide();
    const t = el.dataset.t, raw = E.text(el), tx = raw.toUpperCase();
    if (E.caretOff(el) < raw.length || !getSelection().isCollapsed) return this.hide();
    let list = [], apply = null, autoSel = tx.trim().length > 0;
    if (t === 'character') {
      const open = tx.lastIndexOf('(');
      if (open >= 0 && !tx.includes(')', open)) {
        const part = tx.slice(open + 1).trim(), base = raw.slice(0, open).trim();
        list = this.EXT.filter(x => x.startsWith(part) && x !== part);
        apply = v => base + ' (' + v + ')';
        autoSel = true;
      } else {
        const p = tx.trim();
        list = E.characters().filter(n => n.startsWith(p) && n !== p).slice(0, 12);
        apply = v => v;
      }
    } else if (t === 'scene') {
      const m = tx.match(/^((?:INT|EXT|I\/E|E\/I|EST)[^\s]*\s+)(.*)$/);
      if (!m) {
        list = this.PREFIX.filter(x => x.startsWith(tx) && x !== tx);
        apply = v => v; autoSel = tx.length > 0;
      } else {
        const rest = m[2], dash = rest.search(/\s[-–—]\s?(?!.*\s[-–—]\s?)/);
        const { locs, times } = E.sceneParts();
        if (dash < 0) {
          const p = rest.trim();
          list = locs.filter(l => l.startsWith(p) && l !== p).slice(0, 12);
          apply = v => m[1] + v + ' - ';
          autoSel = p.length > 0;
        } else {
          const p = rest.slice(dash).replace(/^\s[-–—]\s?/, '').trim();
          const all = [...new Set([...this.TIMES, ...times])];
          list = all.filter(x => x.startsWith(p) && x !== p);
          apply = v => m[1] + rest.slice(0, dash).trim() + ' - ' + v;
          autoSel = p.length > 0;
        }
      }
    } else if (t === 'transition') {
      const p = tx.trim();
      list = this.TRANS.filter(x => x.startsWith(p) && x !== p);
      apply = v => v;
    }
    if (!list.length) return this.hide();
    this.items = list; this.apply = apply; this.idx = autoSel ? 0 : -1; this.el = el;
    this.render();
    // posición
    const s = getSelection(); let rect = s.rangeCount ? s.getRangeAt(0).getBoundingClientRect() : null;
    if (!rect || (!rect.left && !rect.top)) rect = el.getBoundingClientRect();
    this.box.style.left = Math.min(rect.left, innerWidth - 260) + 'px';
    const below = rect.bottom + 4, h = Math.min(list.length, 8) * 28 + 8;
    this.box.style.top = (below + h > innerHeight ? rect.top - h - 4 : below) + 'px';
    this.box.style.display = 'block'; this.open = true;
  },
  render() {
    this.box.innerHTML = this.items.map((x, i) => `<div data-i="${i}" class="${i === this.idx ? 'sel' : ''}">${G.esc(x)}</div>`).join('');
    this.box.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  },
  key(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); this.idx = (this.idx + 1) % this.items.length; this.render(); return true; }
    if (e.key === 'ArrowUp') { e.preventDefault(); this.idx = this.idx <= 0 ? this.items.length - 1 : this.idx - 1; this.render(); return true; }
    if (e.key === 'Escape') { e.preventDefault(); this.hide(); return true; }
    if ((e.key === 'Enter' || e.key === 'Tab') && this.idx >= 0 && !e.shiftKey) { e.preventDefault(); this.accept(); return true; }
    return false;
  },
  accept() {
    const el = this.el, v = this.items[this.idx];
    if (!el || v == null) return;
    E.history.push('struct');
    el.textContent = this.apply(v);
    E.setCaret(el, E.text(el).length);
    this.hide();
    E.changed(false);
    setTimeout(() => this.update(), 0);
  },
};
