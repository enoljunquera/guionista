// ============================================================
//  Guionista — importación / exportación de formatos
// ============================================================
'use strict';
const F = G.formats = {};
const el = (t, h, extra) => ({ id: G.uid(), t, h, ...extra });
const txt = (t, s) => el(t, G.esc(s));

// ------------------------------------------------------------
//  Analizador heurístico de texto plano (pegar, TXT, DOCX, PDF copiado...)
//  También entiende Fountain.
// ------------------------------------------------------------
const SCENE_RE = /^(?:\d+[A-Z]?[.\-)\s]+)?(INT|EXT|INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\/E|E\/I|EST|INT\.?-EXT)[.\s:\-]/i;
const TRANS_RE = /^(FUNDIDO|CORTE|ENCADENADO|FADE|CUT|DISSOLVE|SMASH|MATCH|BARRIDO|TRANSICI[ÓO]N|FIN\b|THE END)/i;

F.parsePlain = function (text, opts = {}) {
  const meta = {};
  let lines = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  // Página de título Fountain
  if (/^(title|título|titulo|credit|author|autor|draft date|contact|source)\s*:/i.test(lines[0] || '')) {
    let i = 0, key = null;
    const map = { title: 'title', 'título': 'title', titulo: 'title', author: 'author', autor: 'author', authors: 'author', 'draft date': 'date', contact: 'contact', source: 'basedOn', draft: 'draft', notes: 'logline' };
    for (; i < lines.length && lines[i].trim() !== ''; i++) {
      const m = lines[i].match(/^([\w ]+?)\s*:\s*(.*)$/u);
      if (m && !/^\s/.test(lines[i])) { key = map[m[1].toLowerCase()]; if (key && m[2]) meta[key] = (meta[key] ? meta[key] + ' ' : '') + m[2].trim(); }
      else if (key) meta[key] = ((meta[key] || '') + ' ' + lines[i].trim()).trim();
    }
    lines = lines.slice(i);
  }
  // ¿Usa sangrías para el formato? (exportaciones de texto, Trelby, PDF copiado con espacios)
  const indented = lines.filter(l => /^ {8,}\S/.test(l)).length;
  const useIndent = opts.indent ?? (indented > 3 && indented > lines.filter(l => l.trim()).length * 0.15);

  const out = [];
  let inDialogue = false, prevBlank = true;
  const fmt = s => fountainInline(G.esc(s));
  const push = (t, s, join) => {
    const last = out[out.length - 1];
    if (join && !opts.paragraphs && last && last.t === t) { last.h += ' ' + fmt(s); return; }
    out.push(el(t, fmt(s)));
  };
  let lastSceneId = null;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], s = raw.trim();
    if (!s) { inDialogue = false; prevBlank = true; continue; }
    const indent = raw.length - raw.trimStart().length;
    const next = (lines[i + 1] || '').trim();
    let m;
    // Notas [[ ]] y comentarios /* */
    if ((m = s.match(/^\[\[(.*)\]\]$/))) { out.push(txt('note', m[1].trim())); prevBlank = false; continue; }
    if (/^\/\*/.test(s)) { while (i < lines.length && !/\*\/\s*$/.test(lines[i])) i++; continue; }
    // Secciones Fountain
    if ((m = s.match(/^(#{1,6})\s*(.+)$/))) { out.push(txt(m[1].length === 1 ? 'chapter' : 'sequence', m[2])); inDialogue = false; prevBlank = false; continue; }
    // Sinopsis Fountain
    if ((m = s.match(/^=(?!==)\s*(.+)$/))) { if (lastSceneId && opts.cards) { const c = opts.cards[lastSceneId] ||= {}; c.synopsis = (c.synopsis ? c.synopsis + '\n' : '') + m[1]; } continue; }
    if (/^={3,}$/.test(s)) continue; // salto de página
    // Encabezado de escena
    if ((s.startsWith('.') && !s.startsWith('..') && /\p{L}/u.test(s[1] || '')) || (SCENE_RE.test(s) && (prevBlank || useIndent || G.isUpperLine(s)))) {
      let h = s.startsWith('.') && !SCENE_RE.test(s) ? s.slice(1) : s;
      let num = '';
      h = h.replace(/\s*#([\w.\-]+)#\s*$/, (_, n) => { num = n; return ''; });
      h = h.replace(/^\d+[A-Z]?[.\-)\s]+(?=(INT|EXT|I\/E|E\/I|EST))/i, '').replace(/\s+\d+[A-Z]?\.?$/, '');
      const e = txt('scene', h); out.push(e); lastSceneId = e.id; inDialogue = false; prevBlank = false; continue;
    }
    if (/^(CAP[ÍI]TULO|EPISODIO|EPISODE|CHAPTER|ACTO|ACT)\b/i.test(s) && G.isUpperLine(s) && s.length < 60) { out.push(txt('chapter', s)); inDialogue = false; prevBlank = false; continue; }
    if (/^SECUENCIA\b/i.test(s) && G.isUpperLine(s) && s.length < 80) { const e = txt('sequence', s); out.push(e); inDialogue = false; prevBlank = false; continue; }
    // Transición
    if ((s.startsWith('>') && !s.endsWith('<')) || (G.isUpperLine(s) && s.length < 45 && (/(TO|A):$/.test(s) || TRANS_RE.test(s)) && (prevBlank || useIndent || (inDialogue && !opts.fountain)))) {
      out.push(txt('transition', s.replace(/^>\s*/, ''))); inDialogue = false; prevBlank = false; continue;
    }
    if (s.startsWith('!')) { push('action', s.slice(1), !prevBlank); inDialogue = false; prevBlank = false; continue; }
    if (s.startsWith('>') && s.endsWith('<')) { push('action', s.slice(1, -1).trim()); prevBlank = false; continue; }
    if (s.startsWith('~')) { push('dialogue', s.slice(1)); prevBlank = false; continue; }

    if (useIndent) {
      if (indent >= 18 && G.isUpperLine(s) && s.length < 50 && !s.startsWith('(')) {
        if (indent >= 34 && /[:.]$/.test(s)) out.push(txt('transition', s));
        else { out.push(txt('character', s.replace(/\s*\^$/, ''))); inDialogue = true; }
        prevBlank = false; continue;
      }
      if (inDialogue && s.startsWith('(') && indent >= 12) { push('paren', s.replace(/^\(|\)$/g, ''), out.at(-1)?.t === 'paren' && !G.htmlToText(out.at(-1).h).endsWith(')')); prevBlank = false; continue; }
      if (inDialogue && indent >= 8) { push('dialogue', s, out.at(-1)?.t === 'dialogue'); prevBlank = false; continue; }
      inDialogue = false;
      push('action', s, !prevBlank && out.at(-1)?.t === 'action');
      prevBlank = false; continue;
    }
    // Personaje (mayúsculas, línea siguiente con texto)
    const charCand = s.replace(/\s*\^$/, '');
    const nameOnly = charCand.replace(/\s*\(.*\)\s*$/, '').replace(/:$/, '').trim();
    if (s.startsWith('@') || (G.isUpperLine(charCand) && charCand.length <= 45 && next && nameOnly && !/[.!?]$/.test(nameOnly)
        && (prevBlank || !inDialogue || nameOnly.length <= 25))) {
      out.push(txt('character', charCand.replace(/^@/, '').replace(/:$/, ''))); inDialogue = true; prevBlank = false; continue;
    }
    // "NOMBRE: diálogo" en una línea
    if (!opts.fountain && (m = s.match(/^([\p{Lu}][\p{Lu}\s.'’\-]{1,30})(\s*\([^)]*\))?\s*:\s+(.+)$/u)) && !inDialogue) {
      out.push(txt('character', (m[1] + (m[2] || '')).trim()));
      out.push(el('dialogue', fmt(m[3]))); inDialogue = true; prevBlank = false; continue;
    }
    // En texto copiado de PDF, una línea más ancha que la columna de diálogo es acción
    if (inDialogue && !prevBlank && !opts.fountain && s.length > 42 && out.at(-1)?.t === 'dialogue') inDialogue = false;
    if (inDialogue) {
      if (s.startsWith('(') ) { const last = out.at(-1); const cont = last?.t === 'paren' && !G.htmlToText(last.h).endsWith(')'); push('paren', cont ? s.replace(/\)$/, '') : s.replace(/^\(/, '').replace(/\)$/, ''), cont); }
      else push('dialogue', s, out.at(-1)?.t === 'dialogue');
      prevBlank = false; continue;
    }
    // Acción: líneas consecutivas se unen (texto ajustado de PDF/correo)
    push('action', s, !prevBlank && out.at(-1)?.t === 'action');
    prevBlank = false;
  }
  // Limpiar paréntesis que quedaron en acotaciones
  for (const e of out) if (e.t === 'paren') e.h = e.h.replace(/^\(|\)$/g, '');
  return { meta, elements: out };
};

function fountainInline(h) {
  return h.replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^\\])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>')
    .replace(/(^|[\s>*])_(?!\s)(.+?)_(?=\s|$|[.,;:!?<*])/g, '$1<u>$2</u>')
    .replace(/\\\*/g, '*');
}

// ------------------------------------------------------------
//  Final Draft (.fdx)
// ------------------------------------------------------------
const FDX_IN = {
  'Scene Heading': 'scene', 'Action': 'action', 'Character': 'character', 'Parenthetical': 'paren',
  'Dialogue': 'dialogue', 'Transition': 'transition', 'Shot': 'shot', 'General': 'general',
  'New Act': 'chapter', 'Act Break': 'chapter', 'Capítulo': 'chapter', 'Secuencia': 'sequence',
  'Cast List': 'action', 'End of Act': 'transition', 'Lyrics': 'dialogue', 'Outline 1': 'chapter', 'Outline 2': 'sequence',
};
const FDX_OUT = { scene: 'Scene Heading', action: 'Action', character: 'Character', paren: 'Parenthetical', dialogue: 'Dialogue', transition: 'Transition', shot: 'Shot', general: 'General', chapter: 'New Act', sequence: 'Secuencia', note: 'General' };

F.importFDX = function (xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error(T('El archivo FDX está dañado'));
  const content = doc.querySelector('FinalDraft > Content') || doc.querySelector('Content');
  const elements = [], cards = {}, meta = {};
  const textOf = p => {
    const runs = [];
    for (const t of p.children) if (t.tagName === 'Text') {
      const st = t.getAttribute('Style') || '';
      runs.push({ t: t.textContent, b: /Bold/.test(st) ? 1 : 0, i: /Italic/.test(st) ? 1 : 0, u: /Underline/.test(st) ? 1 : 0 });
    }
    return G.runsToHTML(runs);
  };
  for (const p of content.querySelectorAll('Paragraph')) {
    if (p.parentElement.closest('SceneProperties, ScriptNote, ScriptNotes, TitlePage, Summary')) continue;
    const type = p.getAttribute('Type') || 'Action';
    let t = FDX_IN[type] || (/act/i.test(type) ? 'chapter' : 'action');
    let h = textOf(p).replace(/\t/g, ' ');
    if (t === 'paren') h = h.replace(/^\(/, '').replace(/\)$/, '');
    if (type === 'General' && /^NOTA: /.test(h)) { t = 'note'; h = h.slice(6); }
    const e = el(t, h);
    const sp = p.querySelector('SceneProperties');
    if (sp) {
      const syn = [...sp.querySelectorAll('Summary Paragraph')].map(x => x.textContent).join('\n');
      const title = sp.getAttribute('Title');
      if (syn || title) cards[e.id] = { synopsis: [title, syn].filter(Boolean).join('\n') };
    }
    elements.push(e);
  }
  // Página de título
  const tp = [...doc.querySelectorAll('TitlePage Paragraph')].map(p => p.textContent.trim()).filter(Boolean);
  if (tp.length) {
    meta.title = tp[0];
    const by = tp.findIndex(x => /^(written by|escrito por|by|de|guion de|guión de)$/i.test(x));
    if (by >= 0 && tp[by + 1]) meta.author = tp[by + 1];
  }
  return { meta, elements, cards };
};

F.exportFDX = function (p) {
  const P = (type, h, inner = '') => {
    const runs = G.runs(h);
    const texts = runs.length ? runs.map(r => {
      const st = [r.b && 'Bold', r.i && 'Italic', r.u && 'Underline'].filter(Boolean).join('+');
      return `<Text${st ? ` Style="${st}"` : ''}>${G.xesc(r.t)}</Text>`;
    }).join('') : '<Text></Text>';
    return `    <Paragraph Type="${type}">${inner}${texts}</Paragraph>\n`;
  };
  let body = '';
  for (const e of p.elements) {
    let h = e.h;
    if (e.t === 'paren') h = G.printHTML(e);
    if (e.t === 'note') h = 'NOTA: ' + h;
    let inner = '';
    const c = p.cards[e.id];
    if (e.t === 'scene' && c?.synopsis) inner = `<SceneProperties Length="" Page="" Title=""><Summary><Paragraph Type="General"><Text>${G.xesc(c.synopsis)}</Text></Paragraph></Summary></SceneProperties>`;
    body += P(FDX_OUT[e.t] || 'Action', h, inner);
  }
  const m = p.meta, tp = [];
  const tpP = (t, align = 'Center') => `      <Paragraph Alignment="${align}" Type="General"><Text>${G.xesc(t)}</Text></Paragraph>\n`;
  if (m.title) {
    for (let i = 0; i < 16; i++) tp.push(tpP(''));
    tp.push(tpP(m.title.toUpperCase()));
    if (m.episode) tp.push(tpP(m.episode));
    tp.push(tpP(''), tpP(T('Escrito por')), tpP(''), tpP(m.author || ''));
    if (m.basedOn) tp.push(tpP(''), tpP(m.basedOn));
    for (let i = 0; i < 12; i++) tp.push(tpP(''));
    for (const l of (m.contact || '').split('\n')) tp.push(tpP(l, 'Left'));
    if (m.draft || m.date) tp.push(tpP([m.draft, m.date].filter(Boolean).join(' — '), 'Left'));
  }
  const es = (type, align = 'Left', l = '1.50', r = '7.50', sb = 12, caps = false) =>
    `    <ElementSettings Type="${type}"><FontSpec Font="Courier Final Draft" Size="12" Style="${caps ? 'AllCaps' : ''}"/><ParagraphSpec Alignment="${align}" FirstIndent="0.00" Leading="Regular" LeftIndent="${l}" RightIndent="${r}" SpaceBefore="${sb}" Spacing="1" StartsNewPage="No"/></ElementSettings>\n`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
  <Content>
${body}  </Content>
  <TitlePage>
    <Content>
${tp.join('')}    </Content>
  </TitlePage>
  <ElementSettings Type="Secuencia"><FontSpec Font="Courier Final Draft" Size="12" Style="Bold+AllCaps"/><ParagraphSpec Alignment="Left" FirstIndent="0.00" Leading="Regular" LeftIndent="1.50" RightIndent="7.50" SpaceBefore="24" Spacing="1" StartsNewPage="No"/></ElementSettings>
${es('New Act', 'Center', '1.50', '7.50', 12, true)}</FinalDraft>
`;
};

// ------------------------------------------------------------
//  Trelby (.trelby)
// ------------------------------------------------------------
const TR_TYPE = { '\\': 'scene', '.': 'action', '_': 'character', ':': 'dialogue', '(': 'paren', '/': 'transition', '=': 'shot', '%': 'note', '@': 'chapter' };
const TR_CHAR = Object.fromEntries(Object.entries(TR_TYPE).map(([k, v]) => [v, k]));
const TR_LB = { '>': ' ', ' ': ' ', '+': ' ', '&': '', '|': ' ', '.': null };

F.importTrelby = function (text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let i = lines.findIndex(l => l.startsWith('#Start-Script'));
  if (i < 0) i = lines.findIndex((l, k) => k > 0 && /^[>&|.][\\._:(\/=%@]/.test(l)) - 1;
  if (i < -1 || !/^#Version/.test(lines[0] || '')) throw new Error(T('No parece un archivo de Trelby'));
  const meta = {};
  // Página de título: xpos,ypos,size,flags,font,reserved,texto
  const ts = lines.slice(0, Math.max(0, i)).filter(l => l.startsWith('#Title-String ')).map(l => {
    const parts = l.slice(14).split(','); const txt = parts.slice(6).join(',').replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
    return { y: parseFloat(parts[1]), size: parseFloat(parts[2]), txt };
  });
  if (ts.length) {
    const big = [...ts].sort((a, b) => b.size - a.size || a.y - b.y)[0];
    meta.title = big.txt.replace(/\n+/g, ' ').trim();
    const by = ts.find(t => /^(by|escrito por|de|guion de|guión de)\b/i.test(t.txt.trim()));
    if (by) meta.author = by.txt.replace(/^(by|escrito por|de|guion de|guión de)\b/i, '').trim();
    const low = ts.filter(t => t.y > 200 && t !== big && t !== by);
    if (low.length) meta.contact = low.map(t => t.txt).join('\n');
  }
  const elements = [];
  let cur = null, buf = '';
  for (i++; i < lines.length; i++) {
    const l = lines[i];
    if (l.length < 2 || l.startsWith('#')) continue;
    let lb = l[0], tc = l[1], t = TR_TYPE[tc] || 'action';
    if (!(lb in TR_LB)) lb = '>';
    if (!cur) cur = t;
    buf += l.slice(2);
    const sep = TR_LB[lb];
    if (sep === null) {
      let h = G.esc(buf.trim());
      if (cur === 'paren') h = h.replace(/^\(/, '').replace(/\)$/, '');
      elements.push(el(cur, h)); cur = null; buf = '';
    } else buf += sep;
  }
  if (cur) elements.push(txt(cur, buf.trim()));
  return { meta, elements };
};

F.exportTrelby = function (p) {
  const W = { scene: 60, action: 60, character: 38, dialogue: 35, paren: 25, transition: 20, shot: 60, note: 55, chapter: 60, sequence: 60, general: 60 };
  const m = p.meta, tesc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
  let out = '﻿#Version 3\n#Begin-Auto-Completion \n#End-Auto-Completion \n#Begin-Config \n#End-Config \n#Begin-Locations \n#End-Locations \n#Begin-Spell-Checker-Dict \n#End-Spell-Checker-Dict \n';
  if (m.title) {
    out += `#Title-String 0.000000,105.000000,24,cb,Courier,,${tesc(m.title.toUpperCase())}\n`;
    let y = 125;
    if (m.episode) { out += `#Title-String 0.000000,${y.toFixed(6)},12,c,Courier,,${tesc(m.episode)}\n`; y += 10; }
    out += `#Title-String 0.000000,${y.toFixed(6)},12,c,Courier,,${tesc(T('Escrito por') + '\n\n' + (m.author || ''))}\n`;
    if (m.basedOn) out += `#Title-String 0.000000,${(y + 25).toFixed(6)},12,c,Courier,,${tesc(m.basedOn)}\n`;
    const foot = [m.contact, [m.draft, m.date].filter(Boolean).join(' - ')].filter(Boolean).join('\n');
    if (foot) out += `#Title-String 15.000000,248.460000,12,,Courier,,${tesc(foot)}\n`;
  }
  out += '#Header-String 1,0,r,,${PAGE}.\n#Header-Empty-Lines 1\n#Start-Script \n';
  for (const e of p.elements) {
    let t = e.t === 'sequence' ? 'chapter' : e.t === 'general' ? 'action' : e.t;
    let s = G.printText(e).replace(/\s+/g, ' ');
    if (!s) continue;
    const tc = TR_CHAR[t] || '.', w = W[e.t] || 60;
    const words = s.split(' '), rows = [];
    let line = '';
    for (const wd of words) { if (line && (line + ' ' + wd).length > w) { rows.push(line); line = wd; } else line = line ? line + ' ' + wd : wd; }
    rows.push(line);
    rows.forEach((r, k) => { out += (k === rows.length - 1 ? '.' : '>') + tc + r + '\n'; });
  }
  return out;
};

// ------------------------------------------------------------
//  Fountain (.fountain)
// ------------------------------------------------------------
F.importFountain = (text, cards = {}) => { const r = F.parsePlain(text, { indent: false, fountain: true, cards }); r.cards = cards; return r; };

const toFountainInline = h => G.runs(h).map(r => { let t = r.t.replace(/\*/g, '\\*'); if (!t.trim()) return t; if (r.u) t = `_${t}_`; if (r.i) t = `*${t}*`; if (r.b) t = `**${t}**`; return t; }).join('');

F.exportFountain = function (p, elements = p.elements, withTitle = true) {
  const m = p.meta, out = [];
  if (withTitle && m.title) {
    out.push('Title: ' + m.title);
    if (m.episode) out.push('Episode: ' + m.episode);
    if (m.author) out.push('Credit: ' + T('Escrito por'), 'Author: ' + m.author);
    if (m.basedOn) out.push('Source: ' + m.basedOn);
    if (m.draft) out.push('Draft: ' + m.draft);
    if (m.date) out.push('Draft date: ' + m.date);
    if (m.contact) out.push('Contact:', ...m.contact.split('\n').map(l => '    ' + l));
    out.push('');
  }
  let prev = null;
  for (const e of elements) {
    const t = G.printText(e), h = toFountainInline(e.t === 'paren' ? G.printHTML(e) : e.h).trim();
    const isUp = G.UPPER.has(e.t) ? h.toUpperCase() : h;
    const dlg = ['paren', 'dialogue'].includes(e.t) && prev && ['character', 'paren', 'dialogue'].includes(prev.t);
    if (!dlg) out.push('');
    switch (e.t) {
      case 'scene': out.push(SCENE_RE.test(t) ? isUp : '.' + isUp); { const c = p.cards[e.id]; if (c?.synopsis) out.push('', ...c.synopsis.split('\n').map(l => '= ' + l)); } break;
      case 'character': out.push(/\p{L}/u.test(t) ? isUp : '@' + isUp); break;
      case 'transition': out.push('> ' + isUp); break;
      case 'chapter': out.push('# ' + t); break;
      case 'sequence': out.push('## ' + t); break;
      case 'note': out.push('[[' + t + ']]'); break;
      case 'shot': out.push(isUp); break;
      case 'action': case 'general': {
        const looksSpecial = SCENE_RE.test(t) || (G.isUpperLine(t) && t.length < 45);
        out.push((looksSpecial ? '!' : '') + h); break;
      }
      default: out.push(h);
    }
    prev = e;
  }
  return out.join('\n').replace(/^\n+/, '') + '\n';
};

// ------------------------------------------------------------
//  Celtx, Fade In (OSF), Highland, DOCX
// ------------------------------------------------------------
F.importCeltx = async function (zip) {
  const map = { sceneheading: 'scene', action: 'action', character: 'character', dialog: 'dialogue', parenthetical: 'paren', transition: 'transition', shot: 'shot', act: 'chapter' };
  for (const n of zip.names.filter(n => /\.html?$/i.test(n))) {
    const html = await zip.text(n);
    if (!/class="?sceneheading/i.test(html)) continue;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const elements = [];
    for (const p of doc.querySelectorAll('p')) {
      const t = map[(p.className || '').toLowerCase()]; if (!t) continue;
      let h = G.cleanInline(p).trim(); if (t === 'paren') h = h.replace(/^\(|\)$/g, '');
      elements.push(el(t, h));
    }
    return { meta: { title: doc.title || '' }, elements };
  }
  throw new Error(T('No se encontró el guion dentro del archivo Celtx'));
};

F.importOSF = function (xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const map = { 'scene heading': 'scene', action: 'action', character: 'character', parenthetical: 'paren', dialogue: 'dialogue', transition: 'transition', shot: 'shot', general: 'general' };
  const elements = [];
  for (const para of doc.querySelectorAll('para')) {
    if (para.closest('titlepage')) continue;
    const st = para.querySelector('style');
    const name = (st && (st.getAttribute('basestylename') || st.getAttribute('basestyle') || st.getAttribute('name')) || 'Action').toLowerCase();
    const runs = [...para.querySelectorAll('text')].map(t => ({ t: t.textContent, b: t.getAttribute('bold') === '1', i: t.getAttribute('italic') === '1', u: t.getAttribute('underline') === '1' }));
    let h = G.runsToHTML(runs); const t = map[name] || 'action';
    if (t === 'paren') h = h.replace(/^\(|\)$/g, '');
    elements.push(el(t, h));
  }
  return { meta: {}, elements };
};

F.importDOCX = async function (zip) {
  const xml = await zip.text('word/document.xml');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const styleMap = { 'scene heading': 'scene', 'sceneheading': 'scene', 'escena': 'scene', action: 'action', 'acción': 'action', character: 'character', personaje: 'character', dialogue: 'dialogue', 'diálogo': 'dialogue', parenthetical: 'paren', transition: 'transition', 'transición': 'transition', shot: 'shot', 'capítulo': 'chapter', secuencia: 'sequence', general: 'action' };
  // nombres de estilos
  const stylesXml = await zip.text('word/styles.xml');
  const sNames = {};
  if (stylesXml) for (const s of new DOMParser().parseFromString(stylesXml, 'application/xml').getElementsByTagNameNS(W, 'style')) {
    const n = s.getElementsByTagNameNS(W, 'name')[0]; if (n) sNames[s.getAttributeNS(W, 'styleId')] = n.getAttributeNS(W, 'val').toLowerCase();
  }
  const paras = [...doc.getElementsByTagNameNS(W, 'p')];
  let styled = 0;
  const items = paras.map(p => {
    let text = '';
    for (const n of p.getElementsByTagNameNS(W, '*')) {
      if (n.localName === 't') text += n.textContent; else if (n.localName === 'tab') text += '    '; else if (n.localName === 'br') text += ' ';
    }
    const ps = p.getElementsByTagNameNS(W, 'pStyle')[0];
    const sname = ps ? (sNames[ps.getAttributeNS(W, 'val')] || ps.getAttributeNS(W, 'val').toLowerCase()) : '';
    const ind = p.getElementsByTagNameNS(W, 'ind')[0];
    const left = ind ? parseInt(ind.getAttributeNS(W, 'left') || ind.getAttributeNS(W, 'start') || '0', 10) : 0;
    const jc = p.getElementsByTagNameNS(W, 'jc')[0]?.getAttributeNS(W, 'val');
    if (styleMap[sname]) styled++;
    return { text, sname, left, jc };
  });
  if (styled > paras.length * 0.3) {
    const first = items.findIndex(x => styleMap[x.sname]);
    const elements = items.slice(first).filter(x => x.text.trim()).map(x => { const t = styleMap[x.sname] || 'action'; let s = x.text.trim(); if (t === 'paren') s = s.replace(/^\(|\)$/g, ''); return txt(t, s); });
    return { meta: {}, elements };
  }
  // Sin estilos: usar sangrías como pista
  const lines = items.map(x => (x.jc === 'right' ? ' '.repeat(40) : ' '.repeat(Math.round(x.left / 144))) + x.text);
  return F.parsePlain(lines.join('\n'), { paragraphs: true });
};

// ------------------------------------------------------------
//  Importación genérica por archivo
// ------------------------------------------------------------
F.importFile = async function (file) {
  const name = file.name.toLowerCase(), buf = await file.arrayBuffer();
  const ext = name.split('.').pop();
  let r;
  if (ext === 'fdx') r = F.importFDX(G.decodeText(buf));
  else if (ext === 'trelby') r = F.importTrelby(G.decodeText(buf));
  else if (ext === 'fountain' || ext === 'spmd') r = F.importFountain(G.decodeText(buf));
  else if (['celtx', 'fadein', 'highland', 'docx', 'zip'].includes(ext)) {
    const zip = await G.zip.read(buf);
    if (zip.names.includes('word/document.xml')) r = await F.importDOCX(zip);
    else if (zip.names.includes('document.xml')) r = F.importOSF(await zip.text('document.xml'));
    else if (zip.names.some(n => /\.(fountain|md)$/i.test(n))) r = F.importFountain(await zip.text(zip.names.find(n => /\.(fountain|md)$/i.test(n))));
    else r = await F.importCeltx(zip);
  }
  else if (ext === 'xml') { const t = G.decodeText(buf); r = /<FinalDraft/.test(t) ? F.importFDX(t) : F.importOSF(t); }
  else if (ext === 'html' || ext === 'htm' || ext === 'doc') {
    const t = G.decodeText(buf);
    const d = new DOMParser().parseFromString(t, 'text/html');
    const typed = d.querySelectorAll('[data-t]');
    if (typed.length) r = { meta: {}, elements: [...typed].map(x => el(x.dataset.t, G.cleanInline(x).replace(/^\(|\)$/g, ''))) };
    else r = F.parsePlain(F.htmlToPlain(d.body));
  }
  else if (ext === 'pdf') throw new Error(T('Para PDF: ábrelo, selecciona todo el texto (Ctrl+A), cópialo y pégalo en Guionista. Se convertirá a formato guion automáticamente.'));
  else r = F.parsePlain(G.decodeText(buf));
  r.cards ||= {};
  r.meta ||= {};
  if (!r.meta.title) r.meta.title = file.name.replace(/\.[^.]+$/, '');
  r.elements = r.elements.filter((e, i, a) => G.htmlToText(e.h).trim() || G.isStruct(e.t));
  if (!r.elements.length) r.elements = [el('scene', '')];
  return r;
};

F.htmlToPlain = function (root) {
  let out = '';
  const block = /^(P|DIV|H[1-6]|LI|TR|BR|BLOCKQUOTE|PRE)$/;
  const walk = n => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) out += c.nodeValue.replace(/\s+/g, ' ');
      else if (c.nodeType === 1) {
        if (/^(STYLE|SCRIPT|HEAD|TITLE)$/.test(c.tagName)) continue;
        if (c.tagName === 'BR') { out += '\n'; continue; }
        const isB = block.test(c.tagName);
        if (isB) out += '\n';
        const ml = parseFloat((c.getAttribute('style') || '').match(/margin-left:\s*([\d.]+)in/)?.[1] || 0);
        if (isB && ml > 0.5) out += ' '.repeat(Math.round(ml * 10));
        walk(c);
        if (isB) out += '\n';
      }
    }
  };
  walk(root);
  return out.replace(/\n{3,}/g, '\n\n');
};

// ------------------------------------------------------------
//  Preparación para imprimir (CONT., numeración, filtrado)
// ------------------------------------------------------------
F.prepare = function (p) {
  const s = p.settings, out = [];
  let lastSpeaker = null, sceneNo = 0;
  for (const e of p.elements) {
    const x = { ...e, text: G.printText(e), html: G.printHTML(e) };
    if (e.t === 'note') continue;
    if (e.t === 'sequence' && !s.printSequences) { lastSpeaker = null; continue; }
    if (e.t === 'chapter' && !s.printChapters) { lastSpeaker = null; continue; }
    if (!x.text && e.t !== 'chapter') continue;
    if (e.t === 'scene') { x.num = ++sceneNo; lastSpeaker = null; }
    if (G.isStruct(e.t)) lastSpeaker = null;
    if (e.t === 'transition') lastSpeaker = null;
    if (e.t === 'character') {
      const name = x.text.replace(/\s*\(.*\)\s*$/, '').trim();
      if (s.contd && name === lastSpeaker && !/\(/.test(x.text)) { x.text += ' ' + s.contdText; x.html += ' ' + G.esc(s.contdText); }
      lastSpeaker = name;
    }
    out.push(x);
  }
  return out;
};

// Medidas de página (pulgadas)
F.page = p => p.settings.paper === 'Letter' ? { w: 8.5, h: 11, css: 'Letter' } : { w: 8.27, h: 11.69, css: 'A4' };

// Estilos de cada tipo (pulgadas desde el margen izquierdo de texto)
F.LAYOUT = {
  scene:      { l: 0,   w: 6,   before: 1, upper: 1, keep: 1 },
  action:     { l: 0,   w: 6,   before: 1 },
  general:    { l: 0,   w: 6,   before: 1 },
  character:  { l: 2.0, w: 3.5, before: 1, upper: 1, keep: 1 },
  paren:      { l: 1.5, w: 2.5, before: 0, keep: 1 },
  dialogue:   { l: 1.0, w: 3.5, before: 0 },
  transition: { l: 0,   w: 6,   before: 1, upper: 1, right: 1 },
  shot:       { l: 0,   w: 6,   before: 1, upper: 1, keep: 1 },
  chapter:    { l: 0,   w: 6,   before: 0, upper: 1, center: 1, bold: 1, underline: 1, pageBreak: 1, after: 1 },
  sequence:   { l: 0,   w: 6,   before: 2, upper: 1, bold: 1, keep: 1 },
};

// ------------------------------------------------------------
//  HTML para imprimir / PDF / DOC
// ------------------------------------------------------------
F.scriptCSS = function (p, forWord = false) {
  const pg = F.page(p), tw = pg.w - 2.5;
  const font = forWord ? "'Courier New', Courier, monospace" : "'Courier Prime', 'Courier New', Courier, monospace";
  let css = `
  @page { size: ${pg.css}; margin: 1in 0.5in 0.9in 0.75in; @top-right { content: counter(page) "."; font-family: ${font}; font-size: 12pt; padding-right: 0.5in; } }
  @page :first { @top-right { content: none; } }
  @page title { counter-increment: page 0; @top-right { content: none; } }
  html, body { margin: 0; padding: 0; background: #fff; color: #000; }
  body { font-family: ${font}; font-size: 12pt; line-height: 12pt; padding: 0 0.5in 0 0.75in; }
  .tp { page: title; height: ${pg.h - 2}in; position: relative; break-after: page; }
  .tp .c { position: absolute; top: 2.6in; left: 0; right: 0; text-align: center; }
  .tp .c p { margin: 0 0 12pt; }
  .tp .t { text-transform: uppercase; font-weight: bold; text-decoration: underline; margin-bottom: 36pt !important; }
  .tp .bl { position: absolute; bottom: 0; left: 0; white-space: pre-wrap; }
  .tp .br { position: absolute; bottom: 0; right: 0; text-align: right; white-space: pre-wrap; }
  p.el { margin: -3pt 0 0; padding-top: 3pt; white-space: pre-wrap; orphans: 2; widows: 2; }
  .blk { break-inside: avoid; }
  .contd-note { display: none; }
  `;
  for (const [t, L] of Object.entries(F.LAYOUT)) {
    css += `p.${t} { margin-left: ${L.l}in; width: ${Math.min(L.w, tw - L.l)}in; ${L.before ? `margin-top: ${12 * L.before - 3}pt;` : ''} ${L.upper ? 'text-transform: uppercase;' : ''} ${L.right ? 'text-align: right;' : ''} ${L.center ? 'text-align: center;' : ''} ${L.bold ? 'font-weight: bold;' : ''} ${L.underline ? 'text-decoration: underline;' : ''} ${L.pageBreak ? 'break-before: page;' : ''} ${L.after ? 'margin-bottom: 12pt;' : ''} }\n`;
  }
  css += `p.chapter.first { break-before: auto; }
  p.scene { position: relative; }
  p.scene .sn { position: absolute; left: -0.7in; }
  p.scene .sn2 { position: absolute; right: -0.45in; }
  `;
  return css;
};

F.titlePageHTML = function (p) {
  const m = p.meta;
  if (!m.title) return '';
  return `<section class="tp"><div class="c">
    <p class="t">${G.esc(m.title)}</p>
    ${m.episode ? `<p>${G.esc(m.episode)}</p>` : ''}
    <p>${T('Escrito por')}</p><p>${G.esc(m.author || '')}</p>
    ${m.basedOn ? `<p style="margin-top:24pt">${G.esc(m.basedOn)}</p>` : ''}
  </div>
  <div class="bl">${G.esc(m.contact || '')}</div>
  <div class="br">${G.esc([m.draft, m.date].filter(Boolean).join('\n'))}</div></section>`;
};

F.scriptBodyHTML = function (p) {
  const items = F.prepare(p);
  let out = '', i = 0, firstChapter = true;
  const P = x => {
    let cls = x.t; if (x.t === 'chapter' && firstChapter && !out) cls += ' first';
    if (x.t === 'chapter') firstChapter = false;
    const num = x.t === 'scene' && p.settings.sceneNumbers ? `<span class="sn">${x.num}</span><span class="sn2">${x.num}</span>` : '';
    return `<p class="el ${cls}" data-t="${x.t}">${num}${x.html || '&nbsp;'}</p>`;
  };
  while (i < items.length) {
    const x = items[i];
    // Bloques que no deben partirse: personaje+diálogo; encabezados con lo siguiente
    if (x.t === 'character') {
      let blk = P(x); i++;
      while (i < items.length && (items[i].t === 'paren' || items[i].t === 'dialogue')) blk += P(items[i++]);
      out += `<div class="blk">${blk}</div>`; continue;
    }
    if (['scene', 'shot', 'sequence'].includes(x.t) && items[i + 1] && !G.isStruct(items[i + 1].t)) {
      let blk = P(x); i++;
      const n = items[i];
      if (n.t === 'character') { blk += P(n); i++; while (i < items.length && (items[i].t === 'paren' || items[i].t === 'dialogue')) blk += P(items[i++]); }
      else if (n.text.length < 500) { blk += P(n); i++; }
      out += `<div class="blk">${blk}</div>`; continue;
    }
    out += P(x); i++;
  }
  return out;
};

F.scriptHTML = function (p, { forWord = false, title = true } = {}) {
  const fontCSS = forWord ? '' : `<style>${window.FONT_CSS || ''}</style>`;
  return `<!DOCTYPE html><html lang="${LANG}"><head><meta charset="utf-8"><title>${G.esc(p.meta.title)}</title>${fontCSS}<style>${F.scriptCSS(p, forWord)}</style></head>
  <body>${title ? F.titlePageHTML(p) : ''}${F.scriptBodyHTML(p)}</body></html>`;
};

// Word (.doc) — HTML que Word abre directamente
F.exportDOC = function (p) {
  const pg = F.page(p);
  const items = F.prepare(p);
  const tw = pg.w - 2.5;
  const st = t => {
    const L = F.LAYOUT[t] || F.LAYOUT.action;
    return `margin:${L.before ? 12 * L.before : 0}pt 0 ${L.after ? 12 : 0}pt ${L.l}in;margin-right:${Math.max(0, tw - L.l - L.w).toFixed(2)}in;${L.right ? 'text-align:right;' : ''}${L.center ? 'text-align:center;' : ''}${L.bold ? 'font-weight:bold;' : ''}${L.underline ? 'text-decoration:underline;' : ''}${L.keep ? 'page-break-after:avoid;' : ''}${L.pageBreak ? 'page-break-before:always;' : ''}`;
  };
  const m = p.meta;
  let body = '';
  if (m.title) {
    body += `<p style="margin-top:3in;text-align:center;font-weight:bold;text-decoration:underline">${G.esc(m.title.toUpperCase())}</p>`;
    if (m.episode) body += `<p style="text-align:center">${G.esc(m.episode)}</p>`;
    body += `<p style="text-align:center;margin-top:24pt">${T('Escrito por')}</p><p style="text-align:center;margin-top:12pt">${G.esc(m.author || '')}</p>`;
    if (m.basedOn) body += `<p style="text-align:center;margin-top:24pt">${G.esc(m.basedOn)}</p>`;
    body += `<p style="margin-top:3in">${G.esc(m.contact || '').replace(/\n/g, '<br>')}</p><p>${G.esc([m.draft, m.date].filter(Boolean).join(' — '))}</p>`;
    body += `<br clear=all style="page-break-before:always">`;
  }
  let first = true;
  for (const x of items) {
    let s = st(x.t);
    if (x.t === 'chapter' && first && !m.title) s = s.replace('page-break-before:always;', '');
    if (x.t === 'chapter') first = false;
    const num = x.t === 'scene' && p.settings.sceneNumbers ? x.num + '. ' : '';
    body += `<p class=MsoNormal style="${s}">${num}${x.html || '&nbsp;'}</p>\n`;
  }
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${G.esc(m.title)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
@page Section1 { size: ${pg.w}in ${pg.h}in; margin: 1in 1in 1in 1.5in; mso-header-margin: .5in; mso-footer-margin: .5in; }
div.Section1 { page: Section1; }
p.MsoNormal, body { font-family: "Courier New"; font-size: 12pt; line-height: 12pt; mso-line-height-rule: exactly; }
p { margin: 0; text-transform: none; }
</style></head><body><div class=Section1>${body}</div></body></html>`;
};

// Word (.docx)
F.exportDOCX = function (p) {
  const pg = F.page(p), tw = Math.round((pg.w - 2.5) * 1440);
  const TW = x => Math.round(x * 1440);
  const items = F.prepare(p);
  const runXML = (h, upper) => G.runs(h).map(r => {
    const t = upper ? r.t.toUpperCase() : r.t;
    return `<w:r><w:rPr>${r.b ? '<w:b/>' : ''}${r.i ? '<w:i/>' : ''}${r.u ? '<w:u w:val="single"/>' : ''}</w:rPr><w:t xml:space="preserve">${G.xesc(t)}</w:t></w:r>`;
  }).join('');
  const STY = { scene: 'SceneHeading', action: 'Action', general: 'Action', character: 'Character', paren: 'Parenthetical', dialogue: 'Dialogue', transition: 'Transition', shot: 'Shot', chapter: 'Chapter', sequence: 'Sequence' };
  const STYNAME = { SceneHeading: 'Scene Heading', Action: 'Action', Character: 'Character', Parenthetical: 'Parenthetical', Dialogue: 'Dialogue', Transition: 'Transition', Shot: 'Shot', Chapter: 'Capítulo', Sequence: 'Secuencia' };
  const para = (L, inner, extra = '', sty = '') => {
    const left = TW(L.l || 0), right = Math.max(0, tw - left - TW(L.w || 6));
    return `<w:p><w:pPr>${sty ? `<w:pStyle w:val="${sty}"/>` : ''}${L.keep ? '<w:keepNext/>' : ''}${L.pageBreak ? '<w:pageBreakBefore/>' : ''}<w:spacing w:before="${240 * (L.before || 0)}" w:after="${L.after ? 240 : 0}" w:line="240" w:lineRule="exact"/><w:ind w:left="${left}" w:right="${right}"/>${L.right ? '<w:jc w:val="right"/>' : L.center ? '<w:jc w:val="center"/>' : ''}${extra}</w:pPr>${inner}</w:p>`;
  };
  let body = '';
  const m = p.meta;
  const run = (t, b) => `<w:r><w:rPr>${b ? '<w:b/><w:u w:val="single"/>' : ''}</w:rPr><w:t xml:space="preserve">${G.xesc(t)}</w:t></w:r>`;
  if (m.title) {
    body += para({ center: 1, before: 0 }, run(m.title.toUpperCase(), 1), '').replace('w:before="0"', 'w:before="4320"');
    if (m.episode) body += para({ center: 1, before: 1 }, run(m.episode));
    body += para({ center: 1, before: 2 }, run(T('Escrito por'))) + para({ center: 1, before: 1 }, run(m.author || ''));
    if (m.basedOn) body += para({ center: 1, before: 2 }, run(m.basedOn));
    const contact = (m.contact || '').split('\n');
    contact.forEach((l, k) => { body += para({ before: 0 }, run(l)).replace('w:before="0"', k === 0 ? 'w:before="5760"' : 'w:before="0"'); });
    if (m.draft || m.date) body += para({ before: 1 }, run([m.draft, m.date].filter(Boolean).join(' — ')));
    body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  }
  let first = true;
  for (const x of items) {
    const L = { ...(F.LAYOUT[x.t] || F.LAYOUT.action) };
    if (x.t === 'chapter') { if (first && !m.title) L.pageBreak = 0; first = false; }
    let inner = runXML(x.html, L.upper);
    if (L.bold || L.underline) inner = inner.replace(/<w:rPr>/g, `<w:rPr>${L.bold ? '<w:b/>' : ''}${L.underline ? '<w:u w:val="single"/>' : ''}`);
    if (x.t === 'scene' && p.settings.sceneNumbers) inner = `<w:r><w:t xml:space="preserve">${x.num}. </w:t></w:r>` + inner;
    body += para(L, inner, '', STY[x.t]);
  }
  const sect = `<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:pgSz w:w="${TW(pg.w)}" w:h="${TW(pg.h)}"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1296" w:left="2160" w:header="720" w:footer="720" w:gutter="0"/>${m.title ? '<w:titlePg/>' : ''}</w:sectPr>`;
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
    { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${G.xesc(m.title)}</dc:title><dc:creator>${G.xesc(m.author)}</dc:creator></cp:coreProperties>` },
    { name: 'word/_rels/document.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>` },
    { name: 'word/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New" w:eastAsia="Courier New"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="exact"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${Object.entries(STYNAME).map(([id, n]) => `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${id}"><w:name w:val="${n}"/><w:basedOn w:val="Normal"/><w:qFormat/></w:style>`).join('')}</w:styles>` },
    { name: 'word/header1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r><w:r><w:t>.</w:t></w:r></w:p></w:hdr>` },
    { name: 'word/document.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}${sect}</w:body></w:document>` },
  ];
  return G.zip.build(files);
};

// Texto plano con sangrías
F.exportTXT = function (p) {
  const items = F.prepare(p), lines = [];
  const m = p.meta;
  if (m.title) {
    lines.push('', '', '', center(m.title.toUpperCase()), '', center(T('Escrito por')), '', center(m.author || ''), '', '');
    if (m.contact) lines.push(...m.contact.split('\n'));
    lines.push('', '\f');
  }
  function center(s) { return ' '.repeat(Math.max(0, Math.floor((60 - s.length) / 2))) + s; }
  const wrap = (s, w) => { const r = []; let l = ''; for (const wd of s.split(/\s+/)) { if (l && (l + ' ' + wd).length > w) { r.push(l); l = wd; } else l = l ? l + ' ' + wd : wd; } r.push(l); return r; };
  for (const x of items) {
    const L = F.LAYOUT[x.t] || F.LAYOUT.action;
    for (let k = 0; k < (L.before || 0); k++) lines.push('');
    let t = x.text; if (x.t === 'scene' && p.settings.sceneNumbers) t = x.num + '. ' + t;
    const ind = Math.round(L.l * 10), w = Math.round(L.w * 10);
    for (const r of wrap(t, w)) lines.push(L.right ? ' '.repeat(Math.max(0, 60 - r.length)) + r : L.center ? center(r) : ' '.repeat(ind) + r);
    if (L.after) lines.push('');
  }
  return lines.join('\r\n') + '\r\n';
};

// Estimación de páginas por elemento
F.paginate = function (elements, paper = 'A4') {
  const LPP = paper === 'Letter' ? 51 : 55, CPL = { scene: 60, action: 60, general: 60, character: 38, paren: 25, dialogue: 35, transition: 60, shot: 60, chapter: 60, sequence: 60, note: 0 };
  let line = 0;
  const pages = [];
  for (const e of elements) {
    const L = F.LAYOUT[e.t];
    if (!L || e.t === 'note') { pages.push(Math.floor(line / LPP) + 1); continue; }
    if (L.pageBreak && line % LPP) line = Math.ceil(line / LPP) * LPP;
    const len = G.htmlToText(e.h).length;
    const n = (L.before || 0) + Math.max(1, Math.ceil(len / CPL[e.t])) + (L.after || 0);
    if (Math.floor(line / LPP) !== Math.floor((line + n) / LPP) && L.keep) line = Math.ceil(line / LPP) * LPP;
    pages.push(Math.floor(line / LPP) + 1);
    line += n;
  }
  return { pages, total: Math.max(1, Math.ceil(line / LPP)) };
};
