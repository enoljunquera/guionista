// ============================================================
//  Guionista — aplicación (interfaz, proyectos, paneles)
// ============================================================
'use strict';
const { $, $$, esc } = G;
const F2 = G.formats;
const COLORS = ['', '#e74c3c', '#e67e22', '#f1c40f', '#2ecc71', '#1abc9c', '#3498db', '#9b59b6', '#e84393', '#7f8c8d'];

const A = G.app = {
  p: null, media: new Map(), fileHandle: null, curStruct: null, view: 'script', pages: [], total: 1,
  savedAt: 0, fileDirty: false, mediaTarget: null,
  dOpts: JSON.parse(localStorage.getItem('guionista.dossier') || 'null') || { ...G.dossier.defaults },

  async start() {
    I18N.apply(document.body);
    $('#script').lang = LANG;
    $$('.langs button').forEach(b => b.classList.toggle('on', b.dataset.cmd === 'lang:' + LANG));
    if (localStorage.getItem('guionista.theme') === 'dark') document.body.classList.add('dark');
    const st = document.createElement('style'); st.textContent = window.FONT_CSS || ''; document.head.appendChild(st);
    E.init($('#script'));
    E.onChange = s => this.onChange(s);
    E.onCurrent = el => this.onCurrent(el);
    this.wireUI();
    // cargar último proyecto
    let p = null;
    try {
      const last = localStorage.getItem('guionista.last');
      if (last) p = await G.db.get('projects', last);
      if (!p) { const all = await G.db.all('projects'); p = all.sort((a, b) => b.updated - a.updated)[0]; }
    } catch (e) { console.error(e); this.toast(T('No se pudo abrir el almacenamiento del navegador: {0}', e.message)); }
    if (!p) { p = this.sample(); await this.saveDB(p); }
    await this.load(p);
  },

  // ---------------- proyecto ----------------
  async load(p, media) {
    for (const r of this.media.values()) if (r._url) URL.revokeObjectURL(r._url);
    this.p = p;
    p.cards ||= {}; p.settings = { ...G.newProject().settings, ...p.settings }; p.meta = { ...G.newProject().meta, ...p.meta };
    this.media = new Map();
    for (const r of media || await G.db.mediaOf(p.id).catch(() => [])) this.media.set(r.id, r);
    localStorage.setItem('guionista.last', p.id);
    this.fileHandle = null; this.fileDirty = false;
    E.load(p.elements);
    $('#page').classList.toggle('letter', p.settings.paper === 'Letter');
    document.title = (p.meta.title || T('Sin título')) + ' — Guionista';
    this.curStruct = null;
    this.refresh();
    const first = E.root.firstElementChild;
    E.root.focus(); E.setCaret(first, E.text(first).length);
    if (this.view !== 'script') this.setView(this.view);
  },
  async saveDB(p = this.p) {
    p.updated = Date.now();
    await G.db.put('projects', JSON.parse(JSON.stringify(p)));
    this.savedAt = Date.now(); this.status();
  },
  saveSoon: G.debounce(() => A.saveDB().catch(e => A.toast(T('Error al guardar: {0}', e.message))), 800),
  touch() { this.fileDirty = true; this.saveSoon(); this.status(); },

  onChange(struct) {
    this.p.elements = E.serialize();
    this.touch();
    this.refreshSoon();
  },
  refreshSoon: G.debounce(() => A.refresh(), 250),
  refresh() {
    const pg = F2.paginate(this.p.elements, this.p.settings.paper); this.pages = pg.pages; this.total = pg.total;
    this.renderTree(); this.pageMarks(); this.status();
    if (this.view === 'cards') this.renderCards();
    if (this.view === 'dossier') this.dossierPreviewSoon();
    const c = E.cur(); if (c) this.onCurrent(c, true);
  },

  onCurrent(el, force) {
    $('#typeSel').value = el.dataset.t;
    this.typeLabel(el);
    const s = E.structOf(el);
    const id = s ? s.dataset.id : null;
    if (id !== this.curStruct || force) {
      const changed = id !== this.curStruct;
      this.curStruct = id;
      $$('#tree .ti.cur').forEach(x => x.classList.remove('cur'));
      if (id) { const ti = $(`#tree .ti[data-id="${CSS.escape(id)}"]`); if (ti) { ti.classList.add('cur'); if (changed) ti.scrollIntoView({ block: 'nearest' }); } }
      if (changed) this.renderCard();
    }
    this.statusType(el);
  },

  // ---------------- interfaz ----------------
  wireUI() {
    // selector de tipo
    $('#typeSel').innerHTML = Object.entries(G.TYPES).map(([k, v]) => `<option value="${k}">${v.name}${v.key ? '  (Alt+' + v.key + ')' : ''}</option>`).join('');
    $('#typeSel').onchange = e => { const el = E.cur() || E._cur || E.root.lastElementChild; E.root.focus(); E.setCaret(el, E.text(el).length); E.setType(el, e.target.value); };
    $$('[data-fmt]').forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => { E.history.push('struct'); document.execCommand(b.dataset.fmt); E.changed(); }; });
    $('#zoomSel').onchange = e => { $('#page').style.zoom = e.target.value; this.pageMarks(); };
    // menús
    document.addEventListener('click', e => {
      const btn = e.target.closest('.menu > button');
      const open = $('.menu.open');
      if (btn) { const m = btn.parentElement; const was = m.classList.contains('open'); open?.classList.remove('open'); if (!was) m.classList.add('open'); return; }
      open?.classList.remove('open');
      const c = e.target.closest('[data-cmd]'); if (c) { e.preventDefault(); this.cmd(c.dataset.cmd); }
    });
    $$('.menus .menu').forEach(m => m.addEventListener('mouseenter', () => { const o = $('.menu.open'); if (o && o !== m) { o.classList.remove('open'); m.classList.add('open'); } }));
    $$('.views button').forEach(b => b.onclick = () => this.setView(b.dataset.view));
    // atajos globales
    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (mod && k === 's') { e.preventDefault(); this.cmd(e.shiftKey ? 'saveAs' : 'save'); }
      else if (mod && k === 'o') { e.preventDefault(); this.cmd('open'); }
      else if (mod && k === 'p') { e.preventDefault(); this.cmd('exportPDF'); }
      else if (mod && k === 'f') { e.preventDefault(); this.cmd('find'); }
      else if (mod && k === 'h') { e.preventDefault(); this.cmd('find'); $('#replIn').focus(); }
      else if (mod && k === 'g') { e.preventDefault(); this.cmd('gotoScene'); }
      else if (e.key === 'F10') { e.preventDefault(); this.cmd('focus'); }
      else if (e.key === 'Escape') { if (!$('#lightbox').hidden) $('#lightbox').hidden = true; else if (!$('#modal').hidden) this.closeModal(); else if (!$('#findBar').hidden && !G.ac.open) this.closeFind(); }
    });
    $('#mClose').onclick = () => this.closeModal();
    $('#modal').onmousedown = e => { if (e.target.id === 'modal') this.closeModal(); };
    $('#lightbox').onclick = e => { if (e.target.tagName !== 'VIDEO') $('#lightbox').hidden = true; };
    // archivos
    $('#fileOpen').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await this.openFile(f); };
    $('#fileMedia').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) await this.addMediaFiles(fs, this.mediaTarget); };
    // soltar archivos en la ventana
    window.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
    window.addEventListener('drop', e => {
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      const f = e.dataTransfer.files[0];
      if (/^(image|video)\//.test(f.type)) { const id = this.curStruct; if (id) this.addMediaFiles([...e.dataTransfer.files], { card: id }); else this.toast(T('Coloca el cursor en una escena para añadirle referencias')); }
      else this.openFile(f);
    });
    // pegar imágenes o vídeos copiados (del navegador, del Explorador, capturas de pantalla…)
    document.addEventListener('mouseover', e => { this.hoverZone = e.target.closest?.('[data-paste]') || null; });
    document.documentElement.addEventListener('mouseleave', () => { this.hoverZone = null; });
    document.addEventListener('paste', e => { if (!e.defaultPrevented && this.pasteMedia(e.clipboardData, e.target)) e.preventDefault(); });
    // árbol
    $('#navFilter').oninput = () => this.renderTree();
    this.wireTree();
    this.wireFind();
    window.addEventListener('beforeunload', () => { if (this.p) { this.p.elements = E.serialize(); G.db.put('projects', JSON.parse(JSON.stringify(this.p))); } });
    window.addEventListener('resize', G.debounce(() => this.pageMarks(), 200));
  },

  cmd(c) {
    const [name, arg] = c.split(':');
    const fn = this.cmds[name];
    if (fn) fn.call(this, arg); else console.warn('cmd?', c);
  },

  cmds: {
    newProject() { this.newProject(); },
    projects() { this.projectsModal(); },
    open() { this.pickOpen(); },
    save() { this.saveFile(false); },
    saveAs() { this.saveFile(true); },
    titlePage() { this.titleModal(); },
    settings() { this.settingsModal(); },
    undo() { E.root.focus(); E.undo(); },
    redo() { E.root.focus(); E.redo(); },
    find() { $('#findBar').hidden = false; const s = getSelection().toString(); if (s && !s.includes('\n')) $('#findIn').value = s; $('#findIn').focus(); $('#findIn').select(); },
    gotoScene() {
      const n = prompt(T('Ir a la escena número:')); if (!n) return;
      const sc = E.els().filter(x => x.dataset.t === 'scene')[parseInt(n, 10) - 1];
      if (sc) { this.setView('script'); E.gotoId(sc.dataset.id); } else this.toast(T('No existe la escena {0}', n));
    },
    report(kind) { this.reportModal(kind); },
    focus() { document.body.classList.toggle('focus'); this.pageMarks(); },
    theme() { document.body.classList.toggle('dark'); localStorage.setItem('guionista.theme', document.body.classList.contains('dark') ? 'dark' : 'light'); },
    help() { this.helpModal(); },
    async lang(l) {
      if (!l || l === LANG) return;
      try { localStorage.setItem('guionista.lang', l); } catch { }
      try { this.p.elements = E.serialize(); await this.saveDB(); } catch (e) { console.error(e); }
      location.reload();
    },
    dossier() { this.setView('dossier'); },
    addChapter() { this.insertStruct('chapter'); },
    addSequence() { this.insertStruct('sequence'); },
    addScene() { this.insertStruct('scene'); },
    exportPDF() { this.exportScriptPDF(); },
    exportFDX() { G.download(this.fname('fdx'), F2.exportFDX(this.p), 'application/xml'); },
    exportDOCX() { G.download(this.fname('docx'), F2.exportDOCX(this.p)); },
    exportDOC() { G.download(this.fname('doc'), '﻿' + F2.exportDOC(this.p), 'application/msword'); },
    exportTrelby() { G.download(this.fname('trelby'), F2.exportTrelby(this.p), 'text/plain;charset=utf-8'); },
    exportFountain() { G.download(this.fname('fountain'), F2.exportFountain(this.p), 'text/plain;charset=utf-8'); },
    exportTXT() { G.download(this.fname('txt'), '﻿' + F2.exportTXT(this.p), 'text/plain;charset=utf-8'); },
  },
  fname(ext) { return G.safeName(this.p.meta.title) + '.' + ext; },

  insertStruct(t) {
    this.setView('script');
    E.root.focus();
    let el = E.cur() || E._cur || E.root.lastElementChild;
    E.history.push('struct');
    let d;
    if (!E.text(el).trim()) { E.setType(el, t, true); d = el; }
    else { d = E.mk(t); el.after(d); }
    E.setCaret(d, 0, true); E.changed(true); G.ac.update();
  },

  setView(v) {
    this.view = v;
    document.body.classList.toggle('v-dossier', v === 'dossier');
    $$('.views button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    $$('.view').forEach(x => x.classList.toggle('on', x.id === 'view-' + v));
    $('#findBar').hidden = true;
    if (v === 'cards') this.renderCards();
    if (v === 'dossier') this.renderDossier();
    if (v === 'script') { this.pageMarks(); E.root.focus({ preventScroll: true }); }
  },

  // ---------------- estado ----------------
  statusType(el) {
    $('#stType').textContent = el ? G.TYPES[el.dataset.t].name : '';
    if (el) { const i = E.els().indexOf(el); $('#stPage').textContent = T('Página {0} de {1}', this.pages[i] || 1, this.total); }
  },
  status() {
    if (!this.p) return;
    const els = this.p.elements;
    const scenes = els.filter(e => e.t === 'scene').length;
    const words = els.reduce((a, e) => a + (e.t === 'note' ? 0 : G.wordCount(G.htmlToText(e.h))), 0);
    $('#stCount').textContent = T('{0} escenas · {1} palabras · ≈{2} págs.', scenes, words.toLocaleString(LANG), this.total);
    const t = this.savedAt ? new Date(this.savedAt).toLocaleTimeString(LANG, { hour: '2-digit', minute: '2-digit' }) : '';
    $('#stSave').textContent = (t ? T('Autoguardado {0}', t) : '') + (this.fileDirty ? T(' · sin guardar en archivo (Ctrl+S)') : this.fileHandle ? T(' · archivo al día ✓') : '');
  },
  pageMarks() {
    const box = $('#marks'); if (!box || this.view !== 'script') return;
    const els = E.els(); let h = '', prev = 1;
    els.forEach((el, i) => {
      const pg = this.pages[i] || prev;
      if (pg !== prev && i > 0) h += `<div class="pm" style="top:${el.offsetTop - 4}px"><span>${T('pág. {0}', pg)}</span></div>`;
      prev = pg;
    });
    box.innerHTML = h + '<div class="tlabel" id="tlabel"></div>';
    const c = E.cur(); if (c) this.typeLabel(c);
  },
  typeLabel(el) {
    const l = $('#tlabel'); if (!l) return;
    l.textContent = G.TYPES[el.dataset.t].name.replace(/ \(.*\)/, '');
    l.style.top = (el.offsetTop + (parseFloat(getComputedStyle(el).marginTop) ? 0 : 0) + 3) + 'px';
  },
  toast(msg, ms = 3500) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), ms); },

  // ---------------- árbol de estructura ----------------
  renderTree() {
    const f = $('#navFilter').value.trim().toLowerCase();
    const els = this.p.elements; let num = 0, html = '';
    els.forEach((e, i) => {
      if (!G.isStruct(e.t)) return;
      if (e.t === 'scene') num++;
      const txt = G.printText(e) || ({ scene: T('Escena sin encabezado'), chapter: T('Capítulo sin título'), sequence: T('Secuencia sin título') })[e.t];
      const c = this.p.cards[e.id] || {};
      if (f && !(txt + ' ' + (c.synopsis || '')).toLowerCase().includes(f)) return;
      html += `<div class="ti ${e.t} ${e.id === this.curStruct ? 'cur' : ''}" draggable="true" data-id="${e.id}">
        ${e.t === 'scene' ? `<span class="n">${num}</span><span class="dot" style="background:${c.color || 'transparent'}"></span>` : ''}
        <div class="tx"><div class="h">${esc(txt)}</div>${c.synopsis ? `<div class="s">${esc(c.synopsis)}</div>` : ''}</div>
        ${c.media?.length ? `<span class="clip" title="${T('Referencias')}">▣${c.media.length}</span>` : ''}<span class="pg">${this.pages[i] || ''}</span></div>`;
    });
    $('#tree').innerHTML = html ? html + '<div class="tree-end"></div>' : `<div class="empty">${T('Aún no hay escenas.<br>Escribe un encabezado (INT./EXT.) o usa los botones de arriba para crear capítulos, secuencias y escenas.')}</div>`;
  },
  wireTree() {
    const tree = $('#tree');
    tree.onclick = e => { const ti = e.target.closest('.ti'); if (ti) { this.setView('script'); E.gotoId(ti.dataset.id); } };
    this.wireDnD(tree, '.ti, .tree-end');
  },
  wireDnD(box, sel) {
    let dragId = null;
    box.addEventListener('dragstart', e => { const it = e.target.closest('[data-id]'); if (!it) return; dragId = it.dataset.id; it.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-move', dragId); });
    box.addEventListener('dragend', () => { dragId = null; $$('.dragging, .drop-before', box).forEach(x => x.classList.remove('dragging', 'drop-before')); });
    box.addEventListener('dragover', e => {
      if (!dragId) return; const t = e.target.closest(sel); if (!t) return;
      e.preventDefault(); $$('.drop-before', box).forEach(x => x !== t && x.classList.remove('drop-before')); t.classList.add('drop-before');
    });
    box.addEventListener('drop', e => {
      if (!dragId) return; const t = e.target.closest(sel); if (!t) return;
      e.preventDefault(); e.stopPropagation();
      E.moveBlock(dragId, t.dataset.id || null);
      dragId = null;
    });
  },

  // ---------------- ficha (panel derecho) ----------------
  renderCard(id = this.curStruct) {
    const box = $('#card');
    const e = id && this.p.elements.find(x => x.id === id);
    if (!e) { box.innerHTML = `<div class="empty">${T('Coloca el cursor dentro de una escena, secuencia o capítulo para ver su ficha: sinopsis, notas, color e imágenes o vídeos de referencia.')}</div>`; return; }
    const c = this.p.cards[id] || {};
    box.innerHTML = `
      <div class="kind">${G.TYPES[e.t].name}</div>
      <div class="hd" style="--cc:${c.color || 'var(--line)'}">${esc(G.printText(e) || T('(sin título)'))}</div>
      <label class="f">Color</label>
      <div class="colors">${COLORS.map(col => `<button data-col="${col}" class="${(c.color || '') === col ? 'on' : ''}" style="background:${col || 'var(--paper)'}" title="${col || T('Sin color')}">${col ? '' : '⦸'}</button>`).join('')}</div>
      <label class="f">${T('Sinopsis')}</label>
      <textarea id="cSyn" rows="4" placeholder="${e.t === 'scene' ? T('¿Qué pasa en esta escena?') : e.t === 'sequence' ? T('¿Qué pasa en esta secuencia?') : T('¿Qué pasa en esta parte?')}">${esc(c.synopsis || '')}</textarea>
      <label class="f">${T('Notas')}</label>
      <textarea id="cNotes" rows="3" placeholder="${T('Ideas, producción, música, casting…')}">${esc(c.notes || '')}</textarea>
      <label class="f">${T('Referencias visuales')}</label>
      <div class="drop" id="cDrop" tabindex="0" data-paste="card:${esc(id)}" title="${T('Copia una imagen (en el navegador, el Explorador o una captura) y pulsa Ctrl+V con el ratón encima')}">${T('Arrastra aquí imágenes o vídeos,<br>o cópialos y pégalos con <b>Ctrl+V</b><br>')}
        <button id="cAdd">${T('+ Imagen / vídeo')}</button><button id="cPaste">${T('📋 Pegar')}</button><button id="cLink">${T('+ Enlace (YouTube, Vimeo…)')}</button></div>
      <div class="gallery" id="cGal"></div>`;
    const card = () => (this.p.cards[id] ||= {});
    $$('.colors button', box).forEach(b => b.onclick = () => { card().color = b.dataset.col; this.touch(); this.renderCard(id); this.renderTree(); });
    const upd = G.debounce(() => this.renderTree(), 400);
    $('#cSyn').oninput = ev => { card().synopsis = ev.target.value; this.touch(); upd(); };
    $('#cNotes').oninput = ev => { card().notes = ev.target.value; this.touch(); };
    $('#cAdd').onclick = () => { this.mediaTarget = { card: id }; $('#fileMedia').click(); };
    $('#cLink').onclick = () => this.addLink(id);
    $('#cPaste').onclick = () => this.pasteButton({ card: id });
    const drop = $('#cDrop');
    drop.ondragover = ev => { ev.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = ev => { ev.preventDefault(); ev.stopPropagation(); drop.classList.remove('over'); const fs = [...ev.dataTransfer.files].filter(f => /^(image|video)\//.test(f.type)); if (fs.length) this.addMediaFiles(fs, { card: id }); else { const u = ev.dataTransfer.getData('text/uri-list') || ev.dataTransfer.getData('text/plain'); if (/^https?:/.test(u)) this.addLink(id, u); } };
    this.renderGallery($('#cGal'), id);
  },
  renderGallery(gal, id) {
    const c = this.p.cards[id] || {};
    gal.innerHTML = (c.media || []).map(mid => {
      const r = this.media.get(mid); if (!r) return '';
      const bg = r.kind === 'image' ? this.url(r) : r.thumb || '';
      return `<div class="gi" draggable="true" data-mid="${mid}"><div class="th" style="background-image:url('${bg}')">${r.kind !== 'image' ? '▶' : ''}</div>
        ${r.kind !== 'image' ? `<span class="badge">${r.kind === 'video' ? T('VÍDEO') : T('ENLACE')}</span>` : ''}
        <input value="${esc(r.caption || '')}" placeholder="${T('Pie de foto…')}"><button class="x" title="${T('Quitar')}">✕</button></div>`;
    }).join('');
    let dragM = null;
    $$('.gi', gal).forEach(gi => {
      const mid = gi.dataset.mid, r = this.media.get(mid);
      gi.querySelector('.th').onclick = () => this.view1(r);
      gi.querySelector('input').oninput = G.debounce(ev => { r.caption = ev.target.value; this.putMedia(r); this.dossierPreviewSoon(); }, 400);
      gi.querySelector('.x').onclick = async () => {
        if (!confirm(T('¿Quitar esta referencia?'))) return;
        c.media = c.media.filter(x => x !== mid); this.touch();
        if (!this.isMediaUsed(mid)) { await G.db.del('media', mid); this.media.delete(mid); }
        this.renderGallery(gal, id); this.renderTree();
      };
      gi.ondragstart = ev => { dragM = mid; gi.classList.add('dragging'); ev.stopPropagation(); };
      gi.ondragend = () => gi.classList.remove('dragging');
      gi.ondragover = ev => { if (dragM) ev.preventDefault(); };
      gi.ondrop = ev => { if (!dragM) return; ev.preventDefault(); ev.stopPropagation(); const a = c.media.indexOf(dragM); c.media.splice(a, 1); c.media.splice(c.media.indexOf(mid) + (a <= c.media.indexOf(mid) ? 1 : 0), 0, dragM); dragM = null; this.touch(); this.renderGallery(gal, id); };
    });
  },
  url(r) { if (r.kind === 'link') return r.thumb || ''; if (!r.blob) return r.thumb || ''; return r._url ||= URL.createObjectURL(r.blob); },
  putMedia(r) { const { _url, ...clean } = r; return G.db.put('media', clean); },
  isMediaUsed(mid) { return this.p.meta.cover === mid || Object.values(this.p.cards).some(c => c.media?.includes(mid)); },
  view1(r) {
    const lb = $('#lightbox');
    if (r.kind === 'link') { window.open(r.url, '_blank'); return; }
    lb.innerHTML = (r.kind === 'video' ? `<video src="${this.url(r)}" controls autoplay></video>` : `<img src="${this.url(r)}" alt="">`) + `<div class="cap">${esc(r.caption || r.name || '')}</div>`;
    lb.hidden = false;
  },
  async addMediaFiles(files, target) {
    if (!target) return;
    let n = 0;
    for (const f of files) {
      if (!/^(image|video)\//.test(f.type)) continue;
      const kind = f.type.startsWith('video') ? 'video' : 'image';
      if (f.size > 300 * 1024 * 1024 && !confirm(T('"{0}" ocupa {1} MB. Los vídeos grandes hacen pesado el proyecto. ¿Añadir igualmente?', f.name, (f.size / 1048576).toFixed(0)))) continue;
      const r = { id: G.uid(), projectId: this.p.id, name: f.name, mime: f.type, kind, blob: f, caption: '', created: Date.now() };
      r.thumb = kind === 'video' ? await this.videoThumb(f) : '';
      try { await this.putMedia(r); } catch (e) { this.toast(T('No se pudo guardar {0}: {1}', f.name, e.message)); continue; }
      this.media.set(r.id, r); n++;
      if (target.card) { const c = (this.p.cards[target.card] ||= {}); (c.media ||= []).push(r.id); }
      if (target.photo) { const c = (this.p.cards[target.photo] ||= {}); c.media ||= []; c.media.unshift(r.id); }
      if (target.cover) { this.p.meta.cover = r.id; }
      if (target.photo || target.cover) break;
    }
    this.touch();
    if (target.card) { if (target.card === this.curStruct) this.renderCard(); this.renderTree(); if (this.view === 'cards') this.renderCards(); this.toast(T('{0} referencia(s) añadida(s)', n)); }
    if (this.view === 'dossier') this.renderDossier();
    return n;
  },
  async addLink(cardId, url, thumb) {
    url = url || prompt(T('Pega el enlace (YouTube, Vimeo, Instagram, Pinterest…):'));
    if (!url || !/^https?:\/\//.test(url.trim())) return;
    url = url.trim();
    const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
    const isImg = /\.(jpe?g|png|gif|webp)(\?|$)/i.test(url);
    const r = { id: G.uid(), projectId: this.p.id, kind: 'link', url, name: url, caption: '', created: Date.now(), thumb: thumb || (yt ? `https://img.youtube.com/vi/${yt[1]}/hqdefault.jpg` : isImg ? url : '') };
    await this.putMedia(r); this.media.set(r.id, r);
    const c = (this.p.cards[cardId] ||= {}); (c.media ||= []).push(r.id);
    this.touch(); if (cardId === this.curStruct) this.renderCard(); this.renderTree();
  },
  videoThumb(file) {
    return new Promise(res => {
      const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true;
      const u = URL.createObjectURL(file); let done = false;
      const fin = d => { if (done) return; done = true; URL.revokeObjectURL(u); res(d); };
      v.onloadeddata = () => { v.currentTime = Math.min(1.5, (v.duration || 3) / 3); };
      v.onseeked = () => {
        try {
          const w = Math.min(640, v.videoWidth || 640), h = Math.round(w * (v.videoHeight || 360) / (v.videoWidth || 640));
          const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(v, 0, 0, w, h); fin(cv.toDataURL('image/jpeg', .82));
        } catch { fin(''); }
      };
      v.onerror = () => fin('');
      setTimeout(() => fin(''), 10000);
      v.src = u;
    });
  },

  // ---------------- pegar desde el portapapeles ----------------
  // Se llama en cada Ctrl+V. Devuelve true si se ocupa del pegado (imagen/vídeo) y false si debe
  // seguir el pegado normal de texto. El destino es, por orden: el recuadro que tiene el foco o está
  // bajo el ratón (referencias, portada, foto de personaje) y, si no, la escena donde está el cursor.
  pasteMedia(cd, el) {
    if (!cd || !this.p) return false;
    const files = this.clipFiles(cd);
    const text = (cd.getData('text/plain') || '').trim();
    const url = /^(https?:\/\/|data:image\/)\S+$/.test(text) ? text : '';
    if (this.hoverZone && !this.hoverZone.isConnected) this.hoverZone = null;
    const zone = el?.closest?.('[data-paste]') || this.hoverZone;
    const inText = !!el?.closest?.('input, textarea, select, [contenteditable], #script');
    if (inText && text && !(files.length && url)) return false;   // pegar texto: como siempre
    if (!zone && !$('#modal').hidden) return false;
    let target = zone ? this.zoneTarget(zone) : null;
    if (!files.length) {
      if (!zone) return false;
      const img = this.htmlImg(cd.getData('text/html'));
      if (url || img) { this.pasteURL(url || img, !!img && !url, target); return true; }
      if (!inText) this.toast(T('No hay ninguna imagen copiada: copia una (clic derecho → «Copiar imagen») y vuelve a pulsar Ctrl+V'));
      return !inText;
    }
    if (!target && this.view !== 'dossier' && this.curStruct) target = { card: this.curStruct };
    if (!target) {
      this.toast(this.view === 'dossier' ? T('Pasa el ratón por la portada o por la foto de un personaje y pulsa Ctrl+V')
        : T('Coloca el cursor en una escena (o selecciona su tarjeta) para pegarle la imagen'));
      return true;
    }
    this.pasteFiles(files, target);
    return true;
  },
  // botón «📋 Pegar»: lee el portapapeles sin necesidad de Ctrl+V
  async pasteButton(target) {
    let items;
    try { items = await navigator.clipboard.read(); }
    catch { return this.toast(T('Chrome no dejó leer el portapapeles: pasa el ratón por encima del recuadro y pulsa Ctrl+V')); }
    const files = [];
    let txt = '', html = '';
    for (const it of items) {
      const t = it.types.find(x => x.startsWith('image/'));
      if (t) files.push(new File([await it.getType(t)], 'image.' + t.split('/')[1], { type: t }));
      if (it.types.includes('text/plain')) txt = (await (await it.getType('text/plain')).text()).trim();
      if (it.types.includes('text/html')) html = await (await it.getType('text/html')).text();
    }
    if (files.length) return this.pasteFiles(files, target);
    const url = /^https?:\/\/\S+$/.test(txt) ? txt : '', img = this.htmlImg(html);
    if (url || img) return this.pasteURL(url || img, !!img && !url, target);
    this.toast(T('No hay ninguna imagen copiada. (Si copiaste un archivo en el Explorador, pasa el ratón por el recuadro y pulsa Ctrl+V)'), 6000);
  },
  clipFiles(cd) {
    const ok = f => f && /^(image|video)\//.test(f.type);
    let fs = [...(cd.files || [])].filter(ok);
    if (!fs.length) fs = [...(cd.items || [])].filter(it => it.kind === 'file').map(it => it.getAsFile()).filter(ok);
    return fs;
  },
  zoneTarget(z) {
    const v = z.dataset.paste, i = v.indexOf(':');
    return i < 0 ? { [v]: 1 } : { [v.slice(0, i)]: v.slice(i + 1) };
  },
  htmlImg(html) {
    if (!html) return '';
    const s = new DOMParser().parseFromString(html, 'text/html').querySelector('img[src]')?.getAttribute('src') || '';
    return /^(https?:\/\/|data:image\/)/.test(s) ? s : '';
  },
  async pasteFiles(files, target) {
    files = await Promise.all(files.map(f => this.prepClip(f)));
    const n = await this.addMediaFiles(files, target);
    if (!n) return;
    if (target.card) {
      const e = this.p.elements.find(x => x.id === target.card);
      const what = n > 1 ? T('{0} archivos pegados', n) : files[0].type.startsWith('video') ? T('Vídeo pegado') : T('Imagen pegada');
      this.toast(T('{0} en «{1}»', what, e ? G.printText(e) || T('sin título') : T('la escena')));
    } else this.toast(target.cover ? T('Imagen de portada pegada') : T('Foto del personaje pegada'));
  },
  // Las imágenes copiadas del navegador o de una captura llegan como «image.png» sin comprimir:
  // se les pone nombre y, si pesan mucho, se pasan a WebP para no engordar el proyecto.
  async prepClip(f) {
    if (f.name && !/^image\.\w+$/i.test(f.name)) return f;   // archivo de verdad (copiado en el Explorador)
    let blob = f, type = f.type;
    if (/^image\/(png|bmp)$/.test(type) && f.size > 1.5e6) {
      try {
        const bmp = await createImageBitmap(f);
        const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
        cv.getContext('2d').drawImage(bmp, 0, 0); bmp.close?.();
        const w = await new Promise(r => cv.toBlob(r, 'image/webp', .9));
        if (w && w.size < f.size * .7) { blob = w; type = 'image/webp'; }
      } catch { }
    }
    return new File([blob], this.clipName(type), { type });
  },
  clipName(type) {
    const d = new Date(), z = n => String(n).padStart(2, '0');
    const ext = ((type || '').split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/\W.*$/, '');
    return `${T('Pegada')} ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}.${ext}`;
  },
  // pegar una dirección: si es una imagen se intenta traer al proyecto; si no se puede, queda como enlace
  async pasteURL(src, fromImg, target) {
    const isImgURL = /^data:image\/|\.(jpe?g|png|gif|webp|avif|bmp)(\?|#|$)/i.test(src);
    if (fromImg || isImgURL) {
      try {
        const r = await fetch(src), b = r.ok ? await r.blob() : null;
        if (b && /^image\//.test(b.type)) {
          const nm = src.startsWith('data:') ? '' : decodeURIComponent(src.split(/[?#]/)[0].split('/').pop() || '').slice(0, 80);
          return this.pasteFiles([new File([b], nm || this.clipName(b.type), { type: b.type })], target);
        }
      } catch { }   // el servidor no deja descargarla desde aquí
    }
    if (!target.card || !/^https?:/.test(src)) return this.toast(T('No se pudo traer esa imagen. Prueba con clic derecho sobre ella → «Copiar imagen»'), 6000);
    const looksImg = await new Promise(r => { const im = new Image(); im.onload = () => r(true); im.onerror = () => r(false); setTimeout(() => r(false), 8000); im.src = src; });
    await this.addLink(target.card, src, looksImg ? src : '');
    this.toast(looksImg ? T('Imagen añadida como enlace (la web no deja guardar una copia)') : T('Enlace añadido'));
  },

  // ---------------- tarjetas ----------------
  renderCards() {
    const t = G.dossier.tree(this.p), box = $('#cards');
    const card = s => {
      const c = this.p.cards[s.e.id] || {};
      const img = (c.media || []).map(id => this.media.get(id)).find(Boolean);
      const words = s.body.reduce((a, e) => a + G.wordCount(G.htmlToText(e.h)), 0);
      const chars = [...new Set(s.body.filter(e => e.t === 'character').map(e => G.htmlToText(e.h).toUpperCase().replace(/\s*\(.*$/, '').trim()))].filter(Boolean);
      return `<div class="ic ${s.e.id === this.curStruct ? 'sel' : ''}" draggable="true" data-id="${s.e.id}" style="--cc:${c.color || 'var(--line)'}">
        <div class="h"><span class="n">${s.num}</span>${esc(G.printText(s.e) || T('Escena sin encabezado'))}</div>
        ${img ? `<div class="im" style="background-image:url('${img.kind === 'image' ? this.url(img) : img.thumb || ''}')"></div>` : ''}
        <div class="s">${esc(c.synopsis || '')}</div>
        <div class="ft"><span>${esc(chars.slice(0, 4).join(', '))}${chars.length > 4 ? '…' : ''}</span><span>${c.media?.length ? '▣' + c.media.length + ' · ' : ''}${T('{0} pal.', words)}</span></div></div>`;
    };
    const group = g => {
      let h = '', scenes = [];
      const flush = () => { if (scenes.length) h += `<div class="cgrid">${scenes.join('')}</div>`; scenes = []; };
      for (const x of g.children) {
        if (x.kind === 'scene') scenes.push(card(x));
        else {
          flush();
          const c = this.p.cards[x.e.id] || {};
          h += `<div class="${x.kind === 'chapter' ? 'cg-ch' : 'cg-sq'}" data-id="${x.e.id}" draggable="true">${esc(G.printText(x.e) || (x.kind === 'chapter' ? T('Capítulo') : T('Secuencia')))}${c.synopsis ? `<div style="font:italic 12px var(--font-ui);text-transform:none;color:var(--muted);font-weight:400">${esc(c.synopsis)}</div>` : ''}</div>` + group(x);
        }
      }
      flush(); return h;
    };
    const html = group(t);
    box.innerHTML = html ? html + '<div class="tree-end" style="height:60px"></div>' : `<div class="empty">${T('No hay escenas todavía.')}</div>`;
    if (!box._wired) {
      box._wired = true;
      box.onclick = e => {
        const ic = e.target.closest('[data-id]'); if (!ic) return;
        this.curStruct = ic.dataset.id; $$('.ic.sel', box).forEach(x => x.classList.remove('sel')); ic.classList.add('sel'); this.renderCard(ic.dataset.id);
      };
      box.ondblclick = e => { const ic = e.target.closest('[data-id]'); if (ic) { this.setView('script'); E.gotoId(ic.dataset.id); } };
      this.wireDnD(box, '.ic, .cg-ch, .cg-sq, .tree-end');
    }
  },

  // ---------------- dossier ----------------
  renderDossier() {
    const o = this.dOpts, p = this.p;
    const ck = (k, label) => `<label class="ck"><input type="checkbox" data-o="${k}" ${o[k] ? 'checked' : ''}> ${T(label)}</label>`;
    const cover = p.meta.cover && this.media.get(p.meta.cover);
    const chars = G.dossier.characters(p);
    $('#dossierCfg').innerHTML = `
      <h3>${T('Contenido')}</h3>
      ${ck('cover', 'Portada')}${ck('logline', 'Logline')}${ck('synopsis', 'Sinopsis general')}${ck('characters', 'Personajes')}${ck('structure', 'Capítulos, secuencias y escenas')}
      <h3>${T('En cada escena')}</h3>
      ${ck('sceneSynopsis', 'Sinopsis')}${ck('sceneNotes', 'Notas')}${ck('refs', 'Imágenes y vídeos de referencia')}${ck('sceneText', 'Texto del guion')}${ck('onlyWithContent', 'Solo elementos con sinopsis o referencias')}
      <h3>${T('Diseño')}</h3>
      <div class="fld"><span>${T('Tamaño de imágenes')}</span><select data-o="imgSize"><option value="s">${T('Pequeñas (4 por fila)')}</option><option value="m">${T('Medianas (3 por fila)')}</option><option value="l">${T('Grandes (2 por fila)')}</option><option value="xl">${T('Página completa')}</option></select></div>
      <div class="row2"><div class="fld"><span>Color</span><input type="color" data-o="accent" value="${o.accent}"></div>
      <div class="fld"><span>${T('Papel')}</span><select data-o="paper"><option>A4</option><option>Letter</option></select></div></div>
      ${ck('embedVideos', 'Incrustar vídeos en el HTML (archivo más pesado)')}
      <h3>${T('Portada')}</h3>
      <div class="drop" id="dCover" tabindex="0" data-paste="cover" title="${T('Copia una imagen y pulsa Ctrl+V con el ratón encima')}" style="${cover ? `background:url('${this.url(cover)}') center/cover;color:#fff;text-shadow:0 1px 3px #000` : ''}">${cover ? T('Imagen de portada') : T('Sin imagen de portada')}<br><small>${T('(o pégala con Ctrl+V)')}</small><br><button id="dCoverBtn">${T('Elegir imagen…')}</button><button id="dCoverPaste">${T('📋 Pegar')}</button>${cover ? `<button id="dCoverDel">${T('Quitar')}</button>` : ''}</div>
      <p style="color:var(--muted);font-size:12px">${T('Título, logline y sinopsis se editan en')} <a href="#" data-cmd="titlePage">${T('Página de título y datos')}</a>.</p>
      <h3>${T('Personajes')} (${chars.length})</h3>
      <div id="dChars">${chars.map(c => {
        const cc = p.cards['char:' + c.name] || {}, ph = cc.media?.[0] && this.media.get(cc.media[0]);
        return `<div class="chr" data-n="${esc(c.name)}"><div class="top"><div class="ph2" tabindex="0" data-paste="photo:char:${esc(c.name)}" title="${T('Foto del personaje: clic para elegir un archivo, o copia una imagen y pulsa Ctrl+V con el ratón encima')}" style="${ph ? `background-image:url('${this.url(ph)}')` : ''}">${ph ? '' : '+'}</div><div>${esc(c.name)}<div class="meta">${T('{0} intervenciones · {1} escenas', c.lines, c.scenes.size)}</div></div></div>
          <textarea rows="2" placeholder="${T('Descripción, edad, arco…')}">${esc(cc.notes || '')}</textarea></div>`;
      }).join('') || `<div class="empty">${T('Los personajes aparecen aquí automáticamente al escribir diálogos.')}</div>`}</div>
      <div class="btns"><button class="btn pri" id="dPDF">${T('Exportar PDF')}</button><button class="btn" id="dHTML">${T('Exportar HTML')}</button></div>`;
    $$('[data-o]', $('#dossierCfg')).forEach(inp => {
      if (inp.tagName === 'SELECT') inp.value = o[inp.dataset.o];
      inp.onchange = inp.oninput = () => { o[inp.dataset.o] = inp.type === 'checkbox' ? inp.checked : inp.value; localStorage.setItem('guionista.dossier', JSON.stringify(o)); this.dossierPreviewSoon(); };
    });
    $('#dCoverBtn').onclick = () => { this.mediaTarget = { cover: 1 }; $('#fileMedia').click(); };
    $('#dCoverPaste').onclick = () => this.pasteButton({ cover: 1 });
    if ($('#dCoverDel')) $('#dCoverDel').onclick = () => { p.meta.cover = ''; this.touch(); this.renderDossier(); };
    $$('#dChars .chr').forEach(d => {
      const key = 'char:' + d.dataset.n;
      d.querySelector('textarea').oninput = ev => { (p.cards[key] ||= {}).notes = ev.target.value; this.touch(); this.dossierPreviewSoon(); };
      d.querySelector('.ph2').onclick = () => { this.mediaTarget = { photo: key }; $('#fileMedia').click(); };
    });
    $('#dPDF').onclick = async () => { this.toast(T('Preparando el dossier…')); this.printHTML(await G.dossier.build(p, this.media, o, 'print'), (p.meta.title || 'Dossier') + ' - Dossier'); };
    $('#dHTML').onclick = async () => { this.toast(T('Generando HTML…')); G.download(G.safeName(p.meta.title) + ' - Dossier.html', await G.dossier.build(p, this.media, o, 'file'), 'text/html'); };
    this.dossierPreview();
  },
  dossierPreviewSoon: G.debounce(() => A.dossierPreview(), 500),
  async dossierPreview() {
    if (this.view !== 'dossier') return;
    const f = $('#dossierFrame'), y = f.contentWindow?.scrollY || 0;
    f.srcdoc = await G.dossier.build(this.p, this.media, this.dOpts, 'preview');
    f.onload = () => {
      const d = f.contentDocument, sec = d.querySelector('section');
      if (sec) d.documentElement.style.zoom = Math.min(1, (f.clientWidth - 40) / sec.offsetWidth).toFixed(3);
      f.contentWindow.scrollTo(0, y);
    };
  },

  // ---------------- imprimir / PDF ----------------
  printHTML(html, title) {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(f);
    f.onload = async () => {
      const w = f.contentWindow, d = f.contentDocument;
      d.title = G.safeName(title);
      try { await d.fonts.ready; } catch { }
      await Promise.all([...d.images].map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; })));
      const oldTitle = document.title; document.title = G.safeName(title);
      setTimeout(() => {
        w.focus(); w.print();
        document.title = oldTitle;
        setTimeout(() => f.remove(), 2000);
      }, 150);
    };
    f.srcdoc = html;
  },
  exportScriptPDF() {
    this.p.elements = E.serialize();
    this.toast(T('En el diálogo elige «Guardar como PDF» y desactiva «Encabezados y pies de página».'), 6000);
    this.printHTML(F2.scriptHTML(this.p), this.p.meta.title || T('Guion'));
  },

  // ---------------- archivos ----------------
  async pickOpen() {
    if (window.showOpenFilePicker) {
      try {
        const [h] = await showOpenFilePicker({ types: [{ description: T('Guiones'), accept: { 'application/octet-stream': ['.guion', '.fdx', '.trelby', '.fountain', '.spmd', '.txt', '.celtx', '.fadein', '.highland', '.docx', '.xml', '.html', '.htm', '.doc', '.json'] } }], excludeAcceptAllOption: false });
        const f = await h.getFile();
        await this.openFile(f, /\.guion$/i.test(f.name) ? h : null);
      } catch (e) { if (e.name !== 'AbortError') $('#fileOpen').click(); }
    } else $('#fileOpen').click();
  },
  async openFile(file, handle) {
    try {
      if (/\.(guion|json)$/i.test(file.name)) {
        const data = JSON.parse(await file.text());
        if (data.format !== 'guionista') throw new Error(T('No es un proyecto de Guionista'));
        await this.loadGuion(data);
        this.fileHandle = handle || null; this.fileDirty = false; this.status();
        this.toast(T('Proyecto abierto: {0}', this.p.meta.title || file.name));
        return;
      }
      const r = await F2.importFile(file);
      const p = G.newProject(r.meta.title);
      Object.assign(p.meta, Object.fromEntries(Object.entries(r.meta).filter(([, v]) => v)));
      p.elements = r.elements; p.cards = r.cards || {};
      await this.saveDB(p);
      await this.load(p);
      this.fileDirty = true; this.status();
      const sc = p.elements.filter(e => e.t === 'scene').length;
      this.toast(T('Importado «{0}»: {1} escenas, {2} elementos.', file.name, sc, p.elements.length));
    } catch (e) { console.error(e); alert(T('No se pudo abrir «{0}».', file.name) + '\n\n' + e.message); }
  },
  async loadGuion(data) {
    const p = data.project;
    const old = await G.db.mediaOf(p.id).catch(() => []);
    for (const r of old) await G.db.del('media', r.id);
    const list = [];
    for (const m of data.media || []) {
      const r = { ...m, projectId: p.id };
      if (m.data) { r.blob = await G.dataURLToBlob(m.data); delete r.data; }
      await this.putMedia(r); list.push(r);
    }
    await this.saveDB(p);
    await this.load(p, list);
  },
  async buildGuion() {
    const p = this.p; p.elements = E.serialize();
    const ids = new Set(p.elements.map(e => e.id));
    for (const k of Object.keys(p.cards)) if (!k.startsWith('char:') && !ids.has(k)) delete p.cards[k];
    const used = new Set([p.meta.cover, ...Object.values(p.cards).flatMap(c => c.media || [])].filter(Boolean));
    const media = [];
    for (const id of used) {
      const r = this.media.get(id); if (!r) continue;
      const { _url, blob, ...rest } = r;
      media.push({ ...rest, data: blob ? await G.blobToDataURL(blob) : undefined });
    }
    return JSON.stringify({ format: 'guionista', version: 1, saved: new Date().toISOString(), project: p, media });
  },
  async saveFile(as) {
    try {
      this.toast(T('Guardando…'), 1500);
      const data = await this.buildGuion();
      if (window.showSaveFilePicker) {
        if (!this.fileHandle || as) this.fileHandle = await showSaveFilePicker({ suggestedName: this.fname('guion'), types: [{ description: T('Proyecto de Guionista'), accept: { 'application/json': ['.guion'] } }] });
        const w = await this.fileHandle.createWritable(); await w.write(data); await w.close();
        this.toast(T('Guardado en {0}', this.fileHandle.name));
      } else { G.download(this.fname('guion'), data, 'application/json'); this.toast(T('Descargado {0}', this.fname('guion'))); }
      this.fileDirty = false; await this.saveDB();
    } catch (e) {
      if (e.name === 'AbortError') return;
      console.error(e); G.download(this.fname('guion'), await this.buildGuion(), 'application/json'); this.fileDirty = false;
    }
    this.status();
  },
  async newProject() {
    const t = prompt(T('Título del nuevo proyecto:'), T('Sin título')); if (t === null) return;
    const p = G.newProject(t || T('Sin título'));
    await this.saveDB(p); await this.load(p);
  },

  // ---------------- modales ----------------
  modal(title, html, wide) {
    $('#mTitle').textContent = title; $('#mBody').innerHTML = html;
    $('#modal .box').style.width = wide ? 'min(980px, 96vw)' : '';
    $('#modal').hidden = false;
    return $('#mBody');
  },
  closeModal() { $('#modal').hidden = true; if (this.view === 'script') E.root.focus({ preventScroll: true }); },

  async projectsModal() {
    const all = (await G.db.all('projects')).sort((a, b) => b.updated - a.updated);
    const b = this.modal(T('Mis proyectos'), `
      <div style="display:flex;gap:8px;margin-bottom:12px"><button class="btn pri" id="pNew">${T('+ Nuevo proyecto')}</button><button class="btn" id="pImp">${T('Abrir / importar archivo…')}</button></div>
      <div class="plist">${all.map(p => `<div class="pr ${p.id === this.p.id ? 'cur' : ''}" data-id="${p.id}"><span class="t">${esc(p.meta?.title || T('Sin título'))}</span>
        <span class="d">${T('{0} escenas', (p.elements || []).filter(e => e.t === 'scene').length)} · ${new Date(p.updated).toLocaleString(LANG)}</span>
        <button class="btn" data-a="open">${T('Abrir')}</button><button class="btn" data-a="dup">${T('Duplicar')}</button><button class="btn" data-a="del">${T('Borrar')}</button></div>`).join('')}</div>
      <p style="color:var(--muted);font-size:12px;margin-top:14px">${T('Los proyectos se guardan automáticamente en este navegador. Para tener copia de seguridad o pasarlos a otro ordenador usa <b>Archivo › Guardar proyecto (.guion)</b>: incluye texto, fichas, imágenes y vídeos.')}</p>`);
    $('#pNew').onclick = () => { this.closeModal(); this.newProject(); };
    $('#pImp').onclick = () => { this.closeModal(); this.pickOpen(); };
    b.querySelectorAll('.pr').forEach(row => {
      const id = row.dataset.id;
      row.querySelector('.t').onclick = row.querySelector('[data-a=open]').onclick = async () => { this.closeModal(); await this.load(await G.db.get('projects', id)); };
      row.querySelector('[data-a=dup]').onclick = async () => {
        const src = await G.db.get('projects', id), media = await G.db.mediaOf(id);
        const p = JSON.parse(JSON.stringify(src)); p.id = G.uid(); p.meta.title += T(' (copia)');
        const map = {};
        for (const r of media) { const n = { ...r, id: G.uid(), projectId: p.id }; map[r.id] = n.id; await this.putMedia(n); }
        for (const c of Object.values(p.cards)) if (c.media) c.media = c.media.map(m => map[m] || m);
        if (p.meta.cover) p.meta.cover = map[p.meta.cover] || '';
        await this.saveDB(p); this.projectsModal();
      };
      row.querySelector('[data-a=del]').onclick = async () => {
        if (!confirm(T('¿Borrar definitivamente este proyecto y todas sus referencias?'))) return;
        for (const r of await G.db.mediaOf(id)) await G.db.del('media', r.id);
        await G.db.del('projects', id);
        if (id === this.p.id) { const rest = (await G.db.all('projects')).sort((a, b) => b.updated - a.updated); const p = rest[0] || G.newProject(); await this.saveDB(p); await this.load(p); }
        this.projectsModal();
      };
    });
  },

  titleModal() {
    const m = this.p.meta;
    const f = (k, label, ph = '') => `<label class="fld"><span>${T(label)}</span><input data-k="${k}" value="${esc(m[k] || '')}" placeholder="${ph && T(ph)}"></label>`;
    const t = (k, label, rows, ph = '') => `<label class="fld"><span>${T(label)}</span><textarea data-k="${k}" rows="${rows}" placeholder="${ph && T(ph)}">${esc(m[k] || '')}</textarea></label>`;
    const b = this.modal(T('Página de título y datos del proyecto'), `
      ${f('title', 'Título')}
      <div class="row2">${f('episode', 'Episodio / subtítulo', 'Capítulo 1 — «Piloto»')}${f('author', 'Escrito por')}</div>
      <div class="row2">${f('basedOn', 'Basado en', 'Basado en la novela de…')}${f('draft', 'Versión', 'Primer borrador')}</div>
      <div class="row2">${f('date', 'Fecha')}<div></div></div>
      ${t('contact', 'Contacto (esquina inferior)', 3, 'Nombre\nTeléfono\nemail')}
      ${t('logline', 'Logline (para el dossier)', 2)}
      ${t('synopsis', 'Sinopsis general (para el dossier)', 7)}
      <div style="text-align:right"><button class="btn pri" id="tOk">${T('Hecho')}</button></div>`);
    b.querySelectorAll('[data-k]').forEach(i => i.oninput = () => { m[i.dataset.k] = i.value; this.touch(); if (i.dataset.k === 'title') document.title = i.value + ' — Guionista'; });
    $('#tOk').onclick = () => { this.closeModal(); if (this.view === 'dossier') this.renderDossier(); };
  },

  settingsModal() {
    const s = this.p.settings;
    const b = this.modal(T('Ajustes del documento'), `
      <label class="fld"><span>${T('Tamaño de papel')}</span><select data-s="paper"><option value="A4">${T('A4 (Europa)')}</option><option value="Letter">${T('Carta / Letter (EE. UU.)')}</option></select></label>
      <label class="ck" style="display:flex;gap:8px;margin:8px 0"><input type="checkbox" data-s="sceneNumbers"> ${T('Numerar escenas al imprimir / exportar')}</label>
      <label class="ck" style="display:flex;gap:8px;margin:8px 0"><input type="checkbox" data-s="contd"> ${T('Añadir automáticamente (CONT.) cuando un personaje sigue hablando tras una acción')}</label>
      <label class="fld"><span>${T('Texto de continuación')}</span><input data-s="contdText"></label>
      <label class="ck" style="display:flex;gap:8px;margin:8px 0"><input type="checkbox" data-s="printChapters"> ${T('Imprimir los títulos de capítulo (cada capítulo empieza en página nueva)')}</label>
      <label class="ck" style="display:flex;gap:8px;margin:8px 0"><input type="checkbox" data-s="printSequences"> ${T('Imprimir los títulos de secuencia')}</label>
      <p style="color:var(--muted);font-size:12px">${T('Las notas nunca se imprimen. Los capítulos y secuencias siempre aparecen en el panel de estructura, las tarjetas y el dossier.')}</p>
      <div style="text-align:right"><button class="btn pri" id="sOk">${T('Hecho')}</button></div>`);
    b.querySelectorAll('[data-s]').forEach(i => {
      const k = i.dataset.s;
      if (i.type === 'checkbox') i.checked = !!s[k]; else i.value = s[k] ?? '';
      i.onchange = i.oninput = () => { s[k] = i.type === 'checkbox' ? i.checked : i.value; this.touch(); $('#page').classList.toggle('letter', s.paper === 'Letter'); this.refresh(); };
    });
    $('#sOk').onclick = () => this.closeModal();
  },

  reportModal(kind = 'chars') {
    this.p.elements = E.serialize();
    const els = this.p.elements; const pages = F2.paginate(els, this.p.settings.paper).pages;
    let rows = [], cols = [];
    if (kind === 'chars') {
      cols = ['Personaje', 'Intervenciones', 'Palabras', 'Escenas', 'Primera escena'].map(x => T(x));
      const m = new Map(); let sc = 0, cur = null;
      els.forEach(e => {
        if (e.t === 'scene') sc++;
        if (e.t === 'character') { const n = G.printText(e).replace(/\s*\(.*$/, '').trim(); if (!n) { cur = null; return; } cur = m.get(n) || { n, l: 0, w: 0, s: new Set(), f: sc }; cur.l++; cur.s.add(sc); m.set(n, cur); }
        else if (e.t === 'dialogue' && cur) cur.w += G.wordCount(G.htmlToText(e.h));
        else if (!['paren', 'dialogue'].includes(e.t)) cur = null;
      });
      rows = [...m.values()].sort((a, b) => b.l - a.l).map(c => [c.n, c.l, c.w, c.s.size, c.f]);
    } else if (kind === 'scenes') {
      cols = ['Nº', 'Encabezado', 'Pág.', 'Personajes', 'Sinopsis'].map(x => T(x));
      let n = 0, cur = null;
      els.forEach((e, i) => {
        if (e.t === 'scene') { cur = [++n, G.printText(e), pages[i], new Set(), this.p.cards[e.id]?.synopsis || '']; rows.push(cur); }
        else if (e.t === 'character' && cur) cur[3].add(G.printText(e).replace(/\s*\(.*$/, '').trim());
      });
      rows.forEach(r => r[3] = [...r[3]].join(', '));
    } else {
      cols = ['Localización', 'Escenas', 'INT/EXT', 'Momentos'].map(x => T(x));
      const m = new Map();
      els.filter(e => e.t === 'scene').forEach(e => {
        const t = G.printText(e), mm = t.match(/^((?:INT|EXT|I\/E|E\/I|EST)[^\s]*)\s+(.*)$/);
        const pre = mm ? mm[1].replace(/\.$/, '') : '—', parts = (mm ? mm[2] : t).split(/\s+[-–—]\s+/);
        const loc = parts[0] || '—', c = m.get(loc) || { loc, n: 0, ie: new Set(), tm: new Set() };
        c.n++; c.ie.add(pre); if (parts[1]) c.tm.add(parts.slice(1).join(' - ')); m.set(loc, c);
      });
      rows = [...m.values()].sort((a, b) => b.n - a.n).map(c => [c.loc, c.n, [...c.ie].join(', '), [...c.tm].join(', ')]);
    }
    const titles = { chars: T('Informe de personajes'), scenes: T('Informe de escenas'), locs: T('Informe de localizaciones') };
    const draw = () => `<table class="rep"><thead><tr>${cols.map((c, i) => `<th data-i="${i}">${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(v => `<td class="${typeof v === 'number' ? 'num' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const b = this.modal(titles[kind], `<div style="display:flex;gap:6px;margin-bottom:10px">
      <button class="btn" data-r="chars">${T('Personajes')}</button><button class="btn" data-r="scenes">${T('Escenas')}</button><button class="btn" data-r="locs">${T('Localizaciones')}</button>
      <span style="flex:1"></span><button class="btn" id="rCopy">${T('Copiar tabla')}</button></div><div id="rT">${draw()}</div>`, true);
    b.querySelectorAll('[data-r]').forEach(x => x.onclick = () => this.reportModal(x.dataset.r));
    let dir = 1;
    b.onclick = e => { const th = e.target.closest('th'); if (!th) return; const i = +th.dataset.i; dir = -dir; rows.sort((a, c) => (typeof a[i] === 'number' ? a[i] - c[i] : String(a[i]).localeCompare(String(c[i]), LANG)) * dir); $('#rT').innerHTML = draw(); };
    $('#rCopy').onclick = () => { navigator.clipboard.writeText([cols, ...rows].map(r => r.join('\t')).join('\n')); this.toast(T('Tabla copiada: pégala en Excel o Google Sheets')); };
  },

  helpModal() {
    const k = [
      ['Enter', 'Nuevo elemento (el tipo siguiente lógico: Personaje → Diálogo → Acción…). En un elemento vacío, cambia de tipo.'],
      ['Tab', 'Cambia el tipo del elemento. Al final de una Acción crea un Personaje; tras un Personaje o Diálogo, una Acotación.'],
      ['Mayús+Tab', 'Cambia el tipo hacia atrás.'],
      ['Alt+1 … Alt+0', '1 Escena · 2 Acción · 3 Personaje · 4 Acotación · 5 Diálogo · 6 Transición · 7 Plano · 8 Nota · 9 Capítulo · 0 Secuencia'],
      ['int. / ext.', 'Escribir «int. » o «ext. » al principio de una acción la convierte en encabezado de escena.'],
      ['(', 'En un diálogo vacío crea una acotación. Los paréntesis se ponen solos.'],
      ['↑ ↓ Enter', 'Elegir en el autocompletado de personajes, localizaciones, momentos del día y transiciones. Esc lo cierra.'],
      ['Ctrl+B / I / U', 'Negrita, cursiva, subrayado.'],
      ['Ctrl+Z / Ctrl+Y', 'Deshacer / rehacer.'],
      ['Ctrl+C / Ctrl+V', 'Copiar y pegar de cualquier sitio (Word, PDF, web, Final Draft, correo): el texto se convierte a formato guion automáticamente.'],
      ['Ctrl+F / Ctrl+H', 'Buscar / reemplazar.'],
      ['Ctrl+G', 'Ir a una escena por número.'],
      ['Ctrl+S', 'Guardar el proyecto completo (.guion) en tu ordenador.'],
      ['Ctrl+O', 'Abrir .guion o importar FDX, Trelby, Fountain, Celtx, Fade In, Highland, DOCX, TXT…'],
      ['Ctrl+P', 'Exportar a PDF.'],
      ['F10', 'Modo concentración (oculta los paneles).'],
      ['Ctrl+V (imagen)', 'Copia una imagen en el navegador (clic derecho → «Copiar imagen»), un archivo en el Explorador o una captura (Win+Mayús+S) y pégala: va a las referencias de la escena donde está el cursor, o al recuadro que tengas bajo el ratón (referencias, portada, foto de personaje).'],
      ['Arrastrar', 'En el panel de estructura o en las tarjetas, arrastra escenas, secuencias o capítulos para reordenarlos.'],
    ];
    this.modal(T('Atajos de teclado'), `<table class="keys">${k.map(r => `<tr><td>${T(r[0])}</td><td>${T(r[1])}</td></tr>`).join('')}</table>`);
  },

  // ---------------- buscar / reemplazar ----------------
  wireFind() {
    $('#findIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); this.find(e.shiftKey ? -1 : 1); } };
    $('#replIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); this.replaceOne(); } };
    $('#findIn').oninput = () => this.findCount();
    $('#findNext').onclick = () => this.find(1);
    $('#findPrev').onclick = () => this.find(-1);
    $('#replOne').onclick = () => this.replaceOne();
    $('#replAll').onclick = () => this.replaceAll();
    $('#findClose').onclick = () => this.closeFind();
  },
  closeFind() { $('#findBar').hidden = true; E.root.focus(); },
  norm(s) { return $('#findCase').checked ? s : s.toLowerCase(); },
  findCount() {
    const q = this.norm($('#findIn').value); if (!q) { $('#findInfo').textContent = ''; return 0; }
    let n = 0; for (const el of E.els()) { const t = this.norm(E.text(el)); let i = -1; while ((i = t.indexOf(q, i + 1)) >= 0) n++; }
    $('#findInfo').textContent = n ? T(n > 1 ? '{0} coincidencias' : '{0} coincidencia', n) : T('Sin resultados');
    return n;
  },
  find(dir) {
    if (this.view !== 'script') this.setView('script');
    const q = this.norm($('#findIn').value); if (!q) return false;
    const els = E.els(); const s = getSelection();
    let start = E.cur(), off = 0;
    if (start && s.rangeCount && E.root.contains(s.anchorNode)) {
      off = E.caretOff(start) + (dir > 0 && !s.isCollapsed ? s.toString().length : 0);
    } else { start = dir > 0 ? els[0] : els[els.length - 1]; off = dir > 0 ? 0 : Infinity; }
    let i = els.indexOf(start);
    for (let k = 0; k <= els.length; k++) {
      const el = els[(i + els.length) % els.length], t = this.norm(E.text(el));
      let idx;
      if (dir > 0) idx = t.indexOf(q, k === 0 ? off : 0);
      else idx = k === 0 ? (off - 1 >= 0 ? t.lastIndexOf(q, off - 1) : -1) : t.lastIndexOf(q);
      if (idx >= 0) { this.selectText(el, idx, idx + q.length); this.findCount(); return true; }
      i += dir;
    }
    this.findCount(); return false;
  },
  selectText(el, a, b) {
    const pos = x => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n, r = x; while ((n = w.nextNode())) { if (r <= n.length) return [n, r]; r -= n.length; } return [el, 0]; };
    const [n1, o1] = pos(a), [n2, o2] = pos(b);
    const r = document.createRange(); r.setStart(n1, o1); r.setEnd(n2, o2);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    el.scrollIntoView({ block: 'center' });
  },
  replaceOne() {
    const q = $('#findIn').value, s = getSelection();
    if (q && s.rangeCount && E.root.contains(s.anchorNode) && this.norm(s.toString()) === this.norm(q)) {
      const r = s.getRangeAt(0); E.root.focus(); s.removeAllRanges(); s.addRange(r);
      E.history.push('struct'); document.execCommand('insertText', false, $('#replIn').value);
      E.changed(true);
    }
    this.find(1); $('#replIn').focus();
  },
  replaceAll() {
    const q = $('#findIn').value, rep = $('#replIn').value; if (!q) return;
    E.history.push('struct');
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $('#findCase').checked ? 'g' : 'gi');
    let n = 0;
    for (const el of E.els()) {
      if (!re.test(E.text(el))) { re.lastIndex = 0; continue; }
      re.lastIndex = 0;
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let t;
      const nodes = []; while ((t = w.nextNode())) nodes.push(t);
      for (const tn of nodes) tn.nodeValue = tn.nodeValue.replace(re, () => { n++; return rep; });
      // coincidencias partidas entre formatos
      if (re.test(E.text(el))) { re.lastIndex = 0; el.innerHTML = G.esc(E.text(el).replace(re, () => { n++; return rep; })); }
      re.lastIndex = 0;
      E.fixEmpty(el);
    }
    E.changed(true);
    $('#findInfo').textContent = T(n !== 1 ? '{0} reemplazos' : '{0} reemplazo', n);
  },

  // ---------------- proyecto de ejemplo ----------------
  sample() {
    if (LANG === 'en') return this.sampleEN();
    const p = G.newProject('El regreso (ejemplo)');
    Object.assign(p.meta, { author: 'Tu nombre', episode: 'Capítulo 1 — «La estación»', draft: 'Primer borrador', logline: 'Diez años después de desaparecer, Lucía vuelve a su pueblo para encontrar a un hermano que no quiere ser encontrado.', synopsis: 'Escribe aquí la sinopsis general. Aparecerá en el dossier junto con la logline, los personajes y las escenas con sus referencias visuales.' });
    const L = [
      ['chapter', 'Capítulo 1 - La estación'],
      ['sequence', 'Secuencia 1 - La llegada'],
      ['scene', 'INT. ESTACIÓN DE TREN - NOCHE', 'Lucía llega en el último tren. El jefe de estación le dice que su hermano ya no vive aquí.', '#3498db'],
      ['action', 'El andén está vacío. Un reloj marca las 3:12. LUCÍA (30), abrigo empapado, baja del último vagón con una maleta pequeña.'],
      ['character', 'LUCÍA'], ['paren', 'para sí misma'], ['dialogue', 'Diez años y sigue oliendo igual.'],
      ['action', 'Un JEFE DE ESTACIÓN (60) se acerca arrastrando los pies.'],
      ['character', 'JEFE DE ESTACIÓN'], ['dialogue', '¿Busca a alguien, señorita?'],
      ['character', 'LUCÍA'], ['dialogue', 'A mi hermano. Pero creo que ya no vive aquí.'],
      ['transition', 'CORTE A:'],
      ['scene', 'EXT. CALLE MAYOR - NOCHE', 'Lucía cruza el pueblo dormido bajo la lluvia.', '#3498db'],
      ['action', 'Lucía camina bajo la lluvia. Las persianas de todas las tiendas están bajadas, salvo una: la del bar <i>El Faro</i>.'],
      ['sequence', 'Secuencia 2 - El bar'],
      ['scene', 'INT. BAR EL FARO - NOCHE', 'El reencuentro con Marcos, el amigo de la infancia.', '#e67e22'],
      ['action', 'Humo, una tragaperras parpadeando. Detrás de la barra, MARCOS (35) seca vasos sin mirar.'],
      ['character', 'LUCÍA'], ['dialogue', 'Hola, Marcos.'],
      ['action', 'Marcos se queda quieto. El vaso se le resbala y se rompe contra el suelo.'],
      ['character', 'MARCOS'], ['dialogue', 'Te dimos por muerta.'],
      ['note', 'Revisar: ¿Marcos la reconoce enseguida o tarda un momento?'],
    ];
    p.elements = L.map(([t, h, syn, col]) => {
      const e = { id: G.uid(), t, h: t === 'action' && h.includes('<i>') ? h : G.esc(h) };
      if (syn) p.cards[e.id] = { synopsis: syn, color: col };
      return e;
    });
    return p;
  },
  sampleEN() {
    const p = G.newProject('The Return (example)');
    Object.assign(p.meta, { author: 'Your name', episode: 'Episode 1 — “The Station”', draft: 'First draft', logline: 'Ten years after disappearing, Lucía returns to her hometown to find a brother who does not want to be found.', synopsis: 'Write the overall synopsis here. It will appear in the dossier along with the logline, the characters and the scenes with their visual references.' });
    const L = [
      ['chapter', 'Chapter 1 - The Station'],
      ['sequence', 'Sequence 1 - The Arrival'],
      ['scene', 'INT. TRAIN STATION - NIGHT', 'Lucía arrives on the last train. The stationmaster tells her that her brother no longer lives here.', '#3498db'],
      ['action', 'The platform is empty. A clock reads 3:12. LUCÍA (30), soaked coat, steps off the last carriage with a small suitcase.'],
      ['character', 'LUCÍA'], ['paren', 'to herself'], ['dialogue', 'Ten years and it still smells the same.'],
      ['action', 'A STATIONMASTER (60) shuffles over.'],
      ['character', 'STATIONMASTER'], ['dialogue', 'Looking for someone, miss?'],
      ['character', 'LUCÍA'], ['dialogue', 'My brother. But I don’t think he lives here anymore.'],
      ['transition', 'CUT TO:'],
      ['scene', 'EXT. MAIN STREET - NIGHT', 'Lucía crosses the sleeping town in the rain.', '#3498db'],
      ['action', 'Lucía walks in the rain. Every shop has its shutters down, except one: the <i>El Faro</i> bar.'],
      ['sequence', 'Sequence 2 - The Bar'],
      ['scene', 'INT. EL FARO BAR - NIGHT', 'The reunion with Marcos, her childhood friend.', '#e67e22'],
      ['action', 'Smoke, a blinking slot machine. Behind the bar, MARCOS (35) dries glasses without looking up.'],
      ['character', 'LUCÍA'], ['dialogue', 'Hi, Marcos.'],
      ['action', 'Marcos freezes. The glass slips from his hand and shatters on the floor.'],
      ['character', 'MARCOS'], ['dialogue', 'We thought you were dead.'],
      ['note', 'Check: does Marcos recognize her right away, or does it take him a moment?'],
    ];
    p.elements = L.map(([t, h, syn, col]) => {
      const e = { id: G.uid(), t, h: t === 'action' && h.includes('<i>') ? h : G.esc(h) };
      if (syn) p.cards[e.id] = { synopsis: syn, color: col };
      return e;
    });
    return p;
  },
};

A.start();

// ---------------- mostrar / ocultar paneles ----------------
// «Estructura» (izquierda) y «Ficha» (derecha) se ocultan por separado; se recuerda en este dispositivo.
Object.assign(A.cmds, {
  panel(which) {
    const cls = which === 'nav' ? 'hide-nav' : 'hide-side';
    document.body.classList.toggle(cls);
    try { localStorage.setItem('guionista.' + cls, document.body.classList.contains(cls) ? '1' : ''); } catch { }
    this.pageMarks();
  },
});
for (const cls of ['hide-nav', 'hide-side']) { try { if (localStorage.getItem('guionista.' + cls)) document.body.classList.add(cls); } catch { } }
