// ============================================================
//  Guionista — dossier (PDF / HTML con referencias visuales)
// ============================================================
'use strict';
G.dossier = {
  defaults: {
    cover: true, logline: true, synopsis: true, characters: true, structure: true,
    sceneSynopsis: true, sceneNotes: false, refs: true, sceneText: false,
    onlyWithContent: false, imgSize: 'm', embedVideos: false, accent: '#c8102e', paper: 'A4',
  },

  // Árbol capítulo → secuencia → escena
  tree(p) {
    const root = { kind: 'root', children: [] };
    let ch = null, sq = null, sc = null, num = 0;
    const box = () => sq || ch || root;
    for (const e of p.elements) {
      if (e.t === 'chapter') { ch = { kind: 'chapter', e, children: [] }; root.children.push(ch); sq = null; sc = null; }
      else if (e.t === 'sequence') { sq = { kind: 'sequence', e, children: [] }; (ch || root).children.push(sq); sc = null; }
      else if (e.t === 'scene') { sc = { kind: 'scene', e, num: ++num, body: [] }; box().children.push(sc); }
      else if (sc) sc.body.push(e);
    }
    return root;
  },

  characters(p) {
    const m = new Map();
    let scene = null;
    for (const e of p.elements) {
      if (e.t === 'scene') scene = e.id;
      if (e.t === 'character') {
        const n = G.htmlToText(e.h).toUpperCase().replace(/\s*\(.*$/, '').trim();
        if (!n) continue;
        const c = m.get(n) || { name: n, lines: 0, scenes: new Set() };
        c.lines++; if (scene) c.scenes.add(scene); m.set(n, c);
      }
    }
    return [...m.values()].sort((a, b) => b.lines - a.lines);
  },

  async build(p, media, o, mode = 'preview') {
    o = { ...this.defaults, ...o };
    const esc = G.esc, nl = s => esc(s).replace(/\n/g, '<br>');
    const cards = p.cards || {};
    const srcOf = async rec => {
      if (!rec) return '';
      if (rec.kind === 'link') return rec.thumb || '';
      if (rec.kind === 'video') return rec.thumb || '';
      if (mode === 'file') return rec.blob ? await G.blobToDataURL(rec.blob) : rec.thumb;
      return rec._url || (rec._url = URL.createObjectURL(rec.blob));
    };
    const mediaHTML = async ids => {
      const items = [];
      for (const id of ids || []) {
        const r = media.get(id); if (!r) continue;
        const cap = r.caption ? `<figcaption>${esc(r.caption)}</figcaption>` : '';
        if (r.kind === 'image') items.push(`<figure><img src="${await srcOf(r)}" alt="">${cap}</figure>`);
        else if (r.kind === 'video') {
          if (mode === 'file' && o.embedVideos && r.blob) items.push(`<figure><video controls preload="metadata" poster="${r.thumb || ''}" src="${await G.blobToDataURL(r.blob)}"></video>${cap}</figure>`);
          else items.push(`<figure class="vid"><div class="vt" style="background-image:url('${r.thumb || ''}')"><span>▶</span></div><figcaption>${r.caption ? esc(r.caption) + ' · ' : ''}<em>${T('Vídeo:')} ${esc(r.name || '')}</em></figcaption></figure>`);
        } else if (r.kind === 'link') {
          items.push(`<figure class="vid"><a href="${esc(r.url)}" target="_blank"><div class="vt" style="background-image:url('${r.thumb || ''}')"><span>▶</span></div></a><figcaption>${r.caption ? esc(r.caption) + ' · ' : ''}<a href="${esc(r.url)}" target="_blank">${esc(r.url.replace(/^https?:\/\//, '').slice(0, 60))}</a></figcaption></figure>`);
        }
      }
      return items.length ? `<div class="refs ${o.imgSize}">${items.join('')}</div>` : '';
    };
    const hasContent = id => { const c = cards[id]; return c && (c.synopsis || c.notes || (c.media && c.media.length)); };

    let body = '';
    const m = p.meta;
    // Portada
    if (o.cover) {
      const cover = m.cover ? await srcOf(media.get(m.cover)) : '';
      body += `<section class="cover ${cover ? 'img' : ''}" ${cover ? `style="background-image:url('${cover}')"` : ''}>
        <div class="cv"><div class="kick">${esc(m.episode || 'Dossier')}</div><h1>${esc(m.title || T('Sin título'))}</h1>
        ${m.author ? `<div class="by">${T('Escrito por')} ${esc(m.author)}</div>` : ''}
        ${m.basedOn ? `<div class="based">${esc(m.basedOn)}</div>` : ''}</div>
        <div class="cf">${nl([m.contact, [m.draft, m.date].filter(Boolean).join(' · ')].filter(Boolean).join('\n'))}</div></section>`;
    }
    // Logline + sinopsis
    if ((o.logline && m.logline) || (o.synopsis && m.synopsis)) {
      body += `<section class="pg">`;
      if (o.logline && m.logline) body += `<h2>Logline</h2><p class="logline">${nl(m.logline)}</p>`;
      if (o.synopsis && m.synopsis) body += `<h2>${T('Sinopsis')}</h2><div class="syn">${m.synopsis.split(/\n{2,}/).map(x => `<p>${nl(x)}</p>`).join('')}</div>`;
      body += `</section>`;
    }
    // Personajes
    if (o.characters) {
      const chars = this.characters(p).filter(c => !o.onlyWithContent || hasContent('char:' + c.name));
      if (chars.length) {
        body += `<section class="pg"><h2>${T('Personajes')}</h2><div class="chars">`;
        for (const c of chars) {
          const cc = cards['char:' + c.name] || {};
          const ph = cc.media?.[0] ? await srcOf(media.get(cc.media[0])) : '';
          body += `<div class="chr">${ph ? `<div class="ph" style="background-image:url('${ph}')"></div>` : `<div class="ph none">${esc(c.name[0])}</div>`}
            <div><h3>${esc(c.name)}</h3>${cc.notes ? `<p>${nl(cc.notes)}</p>` : ''}<div class="st">${T('{0} intervenciones · {1} escenas', c.lines, c.scenes.size)}</div>
            ${cc.media?.length > 1 ? await mediaHTML(cc.media.slice(1)) : ''}</div></div>`;
        }
        body += `</div></section>`;
      }
    }
    // Estructura
    if (o.structure) {
      const t = this.tree(p);
      const card = id => cards[id] || {};
      const sceneHTML = async s => {
        const c = card(s.e.id);
        if (o.onlyWithContent && !hasContent(s.e.id)) return '';
        let h = `<article class="scene" style="--cc:${c.color || 'transparent'}"><h4><span class="n">${s.num}</span>${esc(G.printText(s.e) || T('ESCENA SIN TÍTULO'))}</h4>`;
        if (o.sceneSynopsis && c.synopsis) h += `<p class="ssyn">${nl(c.synopsis)}</p>`;
        if (o.sceneNotes && c.notes) h += `<p class="snote">${nl(c.notes)}</p>`;
        if (o.refs) h += await mediaHTML(c.media);
        if (o.sceneText && s.body.length) {
          h += `<div class="stext">${s.body.filter(e => e.t !== 'note').map(e => `<p class="${e.t}">${G.printHTML(e)}</p>`).join('')}</div>`;
        }
        return h + `</article>`;
      };
      const groupHTML = async (g, lvl) => {
        let h = '';
        for (const x of g.children) {
          if (x.kind === 'scene') h += await sceneHTML(x);
          else {
            const c = card(x.e.id);
            const inner = await groupHTML(x, lvl + 1);
            const head = `<${x.kind === 'chapter' ? 'h2' : 'h3'} class="${x.kind}">${esc(G.printText(x.e) || (x.kind === 'chapter' ? T('Capítulo') : T('Secuencia')))}</${x.kind === 'chapter' ? 'h2' : 'h3'}>`;
            const extra = (c.synopsis ? `<p class="gsyn">${nl(c.synopsis)}</p>` : '') + (o.sceneNotes && c.notes ? `<p class="snote">${nl(c.notes)}</p>` : '') + (o.refs ? await mediaHTML(c.media) : '');
            if (o.onlyWithContent && !inner && !extra) continue;
            h += `<div class="grp ${x.kind}">${head}${extra}${inner}</div>`;
          }
        }
        return h;
      };
      const all = await groupHTML(t, 0);
      if (all) body += `<section class="pg struct">${t.children.some(x => x.kind === 'chapter') ? '' : `<h2>${T('Escenas')}</h2>`}${all}</section>`;
    }

    const pg = o.paper === 'Letter' ? 'Letter' : 'A4';
    const css = `
${window.FONT_CSS || ''}
@page { size: ${pg}; margin: 16mm 16mm 18mm; @bottom-right { content: counter(page); font: 9pt Georgia, serif; color: #888; } }
@page :first { margin: 0; @bottom-right { content: none; } }
:root { --ac: ${o.accent}; }
* { box-sizing: border-box; }
body { margin: 0; font: 10.5pt/1.55 "Segoe UI", system-ui, sans-serif; color: #222; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
@media screen { body { background: #8a8780; padding: 24px 0; } section { background: #fff; width: ${pg === 'A4' ? '210mm' : '8.5in'}; margin: 0 auto 24px; padding: 16mm; box-shadow: 0 6px 30px rgba(0,0,0,.3); } section.cover { padding: 0; } }
h1, h2, h3 { font-family: Georgia, "Times New Roman", serif; font-weight: normal; }
h2 { font-size: 22pt; color: var(--ac); margin: 0 0 10pt; border-bottom: 1px solid #ddd; padding-bottom: 6pt; }
section.pg { break-before: page; }
section.cover { height: ${pg === 'A4' ? '297mm' : '11in'}; position: relative; background: #111 center/cover; color: #fff; display: flex; flex-direction: column; justify-content: flex-end; break-after: page; overflow: hidden; }
section.cover:not(.img) { background: linear-gradient(160deg, #1a1a1a, #3a1018); }
section.cover::before { content: ""; position: absolute; inset: 0; background: linear-gradient(transparent 35%, rgba(0,0,0,.85)); }
.cv { position: relative; padding: 0 18mm 30mm; }
.cv .kick { text-transform: uppercase; letter-spacing: 3px; font-size: 10pt; color: var(--ac); font-weight: 700; filter: brightness(1.4); }
.cv h1 { font-size: 48pt; line-height: 1.05; margin: 8pt 0 12pt; }
.cv .by { font-size: 13pt; opacity: .9; } .cv .based { font-size: 11pt; opacity: .75; margin-top: 4pt; font-style: italic; }
.cf { position: relative; padding: 0 18mm 12mm; font-size: 9pt; opacity: .7; }
.logline { font-family: Georgia, serif; font-size: 15pt; line-height: 1.45; font-style: italic; border-left: 4px solid var(--ac); padding-left: 14pt; margin: 0 0 24pt; }
.syn p { margin: 0 0 9pt; text-align: justify; }
.chars { display: grid; grid-template-columns: 1fr 1fr; gap: 14pt; }
.chr { display: flex; gap: 12pt; break-inside: avoid; }
.chr .ph { width: 70pt; height: 70pt; border-radius: 50%; background: #ddd center/cover; flex: none; }
.chr .ph.none { display: flex; align-items: center; justify-content: center; font: 26pt Georgia, serif; color: #fff; background: var(--ac); }
.chr h3 { margin: 4pt 0 3pt; font-family: "Courier Prime", monospace; font-weight: bold; font-size: 12pt; }
.chr p { margin: 0 0 4pt; font-size: 10pt; }
.chr .st { font-size: 8.5pt; color: #888; }
.grp.chapter { break-before: page; } .struct > .grp.chapter:first-child { break-before: auto; }
h3.sequence { font-size: 14pt; color: #333; margin: 18pt 0 8pt; text-transform: uppercase; letter-spacing: 1px; border-left: 4px solid var(--ac); padding-left: 8pt; }
.gsyn { color: #444; font-style: italic; margin: 0 0 10pt; }
article.scene { break-inside: avoid; margin: 0 0 14pt; padding: 8pt 0 8pt 12pt; border-left: 4px solid var(--cc); }
article.scene h4 { font: bold 11pt "Courier Prime", "Courier New", monospace; text-transform: uppercase; margin: 0 0 4pt; }
article.scene h4 .n { display: inline-block; min-width: 26pt; color: var(--ac); }
.ssyn { margin: 0 0 6pt; } .snote { margin: 0 0 6pt; color: #6b5a00; background: #fff8d6; padding: 4pt 7pt; border-radius: 3pt; font-size: 9.5pt; }
.refs { display: grid; gap: 7pt; margin-top: 6pt; }
.refs.s { grid-template-columns: repeat(4, 1fr); } .refs.m { grid-template-columns: repeat(3, 1fr); } .refs.l { grid-template-columns: repeat(2, 1fr); } .refs.xl { grid-template-columns: 1fr; }
figure { margin: 0; break-inside: avoid; }
figure img, figure video, .vt { width: 100%; aspect-ratio: 16/10; object-fit: cover; display: block; border-radius: 3pt; background: #111 center/cover; }
.refs.xl figure img { aspect-ratio: auto; max-height: 200mm; object-fit: contain; }
.vt { position: relative; } .vt span { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #fff; font-size: 22pt; text-shadow: 0 2px 8px #000; }
figcaption { font-size: 8.5pt; color: #555; margin-top: 3pt; line-height: 1.35; } figcaption a { color: var(--ac); }
.stext { font: 9.5pt/1.25 "Courier Prime", "Courier New", monospace; margin: 8pt 0 0; padding: 8pt 10pt; background: #fafafa; border: 1px solid #eee; }
.stext p { margin: 0 0 6pt; } .stext .character { margin: 6pt 0 0 30%; text-transform: uppercase; } .stext .dialogue { margin: 0 15% 6pt 15%; } .stext .paren { margin: 0 25% 0 25%; } .stext .transition { text-align: right; text-transform: uppercase; } .stext .character + .dialogue, .stext .paren + .dialogue { margin-top: 0; }
`;
    return `<!DOCTYPE html><html lang="${LANG}"><head><meta charset="utf-8"><title>${esc(m.title || 'Dossier')} — Dossier</title><style>${css}</style></head><body>${body || `<section class="pg"><p>${T('El dossier está vacío. Activa alguna sección o añade sinopsis y referencias a tus escenas.')}</p></section>`}</body></html>`;
  },
};
