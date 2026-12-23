// ============================================================
//  Guionista — idiomas (español / inglés)
//  Los textos se escriben en español en el código con T('…') y aquí
//  está su traducción al inglés. Para añadir un texto nuevo: usa T('…')
//  y añade la línea correspondiente en EN.
// ============================================================
'use strict';
(function () {
  let saved = null;
  try { saved = localStorage.getItem('guionista.lang'); } catch { }
  const LANG = saved === 'en' || saved === 'es' ? saved
    : ((navigator.language || 'es').toLowerCase().startsWith('es') ? 'es' : 'en');

  const EN = {
    // ---------- barra superior y menús ----------
    'Archivo': 'File',
    'Nuevo proyecto': 'New project',
    'Mis proyectos…': 'My projects…',
    'Abrir / importar archivo…': 'Open / import file…',
    'Guardar proyecto (.guion)': 'Save project (.guion)',
    'Guardar como…': 'Save as…',
    'Página de título y datos…': 'Title page & details…',
    'Ajustes del documento…': 'Document settings…',
    'Exportar': 'Export',
    'PDF (imprimir)': 'PDF (print)',
    'Texto (.txt)': 'Text (.txt)',
    'Dossier (PDF / HTML)…': 'Dossier (PDF / HTML)…',
    'Herramientas': 'Tools',
    'Buscar y reemplazar': 'Find and replace',
    'Ir a escena…': 'Go to scene…',
    'Informe de personajes': 'Character report',
    'Informe de escenas': 'Scene report',
    'Informe de localizaciones': 'Location report',
    'Modo concentración': 'Focus mode',
    'Tema claro / oscuro': 'Light / dark theme',
    'Ayuda': 'Help',
    'Atajos de teclado': 'Keyboard shortcuts',
    'Guion': 'Script',
    'Tarjetas': 'Cards',
    'Tipo de elemento (Alt+número)': 'Element type (Alt+number)',
    'Negrita (Ctrl+B)': 'Bold (Ctrl+B)',
    'Cursiva (Ctrl+I)': 'Italic (Ctrl+I)',
    'Subrayado (Ctrl+U)': 'Underline (Ctrl+U)',
    'Deshacer (Ctrl+Z)': 'Undo (Ctrl+Z)',
    'Rehacer (Ctrl+Y)': 'Redo (Ctrl+Y)',
    'Buscar (Ctrl+F)': 'Find (Ctrl+F)',
    'Estructura': 'Structure',
    'Nuevo capítulo': 'New chapter',
    'Nueva secuencia': 'New sequence',
    'Nueva escena': 'New scene',
    '+ Cap': '+ Ch',
    '+ Sec': '+ Seq',
    '+ Esc': '+ Sc',
    'Filtrar escenas…': 'Filter scenes…',
    'Buscar': 'Find',
    'Reemplazar por': 'Replace with',
    'Reemplazar': 'Replace',
    'Todo': 'All',
    'Vista previa del dossier': 'Dossier preview',
    'Ficha': 'Details',
    'Invítame a un café': 'Buy me a coffee',
    '☕ Invítame a un café': '☕ Buy me a coffee',
    'Si Guionista te resulta útil, invítame a un café': 'If Guionista is useful to you, buy me a coffee',

    // ---------- tipos de elemento ----------
    'Encabezado de escena': 'Scene heading',
    'Acción': 'Action',
    'Personaje': 'Character',
    'Acotación ( )': 'Parenthetical ( )',
    'Diálogo': 'Dialogue',
    'Transición': 'Transition',
    'Plano': 'Shot',
    'Nota (no se imprime)': 'Note (not printed)',
    'Capítulo': 'Chapter',
    'Secuencia': 'Sequence',

    // ---------- estado, árbol y ficha ----------
    'No se pudo abrir el almacenamiento del navegador: {0}': 'Could not open the browser storage: {0}',
    'Sin título': 'Untitled',
    'Error al guardar: {0}': 'Error while saving: {0}',
    'Coloca el cursor en una escena para añadirle referencias': 'Place the cursor in a scene to add references to it',
    'Ir a la escena número:': 'Go to scene number:',
    'No existe la escena {0}': 'Scene {0} does not exist',
    'Página {0} de {1}': 'Page {0} of {1}',
    '{0} escenas · {1} palabras · ≈{2} págs.': '{0} scenes · {1} words · ≈{2} pp.',
    'Autoguardado {0}': 'Autosaved {0}',
    ' · sin guardar en archivo (Ctrl+S)': ' · not saved to a file (Ctrl+S)',
    ' · archivo al día ✓': ' · file up to date ✓',
    'pág. {0}': 'p. {0}',
    'Escena sin encabezado': 'Scene without heading',
    'Capítulo sin título': 'Untitled chapter',
    'Secuencia sin título': 'Untitled sequence',
    'Referencias': 'References',
    'Aún no hay escenas.<br>Escribe un encabezado (INT./EXT.) o usa los botones de arriba para crear capítulos, secuencias y escenas.':
      'No scenes yet.<br>Type a scene heading (INT./EXT.) or use the buttons above to create chapters, sequences and scenes.',
    'Coloca el cursor dentro de una escena, secuencia o capítulo para ver su ficha: sinopsis, notas, color e imágenes o vídeos de referencia.':
      'Place the cursor inside a scene, sequence or chapter to see its details: synopsis, notes, color and reference images or videos.',
    '(sin título)': '(untitled)',
    'Sin color': 'No color',
    'Sinopsis': 'Synopsis',
    '¿Qué pasa en esta escena?': 'What happens in this scene?',
    '¿Qué pasa en esta secuencia?': 'What happens in this sequence?',
    '¿Qué pasa en esta parte?': 'What happens in this part?',
    'Notas': 'Notes',
    'Ideas, producción, música, casting…': 'Ideas, production, music, casting…',
    'Referencias visuales': 'Visual references',
    'Copia una imagen (en el navegador, el Explorador o una captura) y pulsa Ctrl+V con el ratón encima':
      'Copy an image (from the browser, the file explorer or a screenshot) and press Ctrl+V with the pointer over here',
    'Arrastra aquí imágenes o vídeos,<br>o cópialos y pégalos con <b>Ctrl+V</b><br>': 'Drag images or videos here,<br>or copy and paste them with <b>Ctrl+V</b><br>',
    '+ Imagen / vídeo': '+ Image / video',
    '📋 Pegar': '📋 Paste',
    '+ Enlace (YouTube, Vimeo…)': '+ Link (YouTube, Vimeo…)',
    'VÍDEO': 'VIDEO',
    'ENLACE': 'LINK',
    'Pie de foto…': 'Caption…',
    'Quitar': 'Remove',
    '¿Quitar esta referencia?': 'Remove this reference?',
    '"{0}" ocupa {1} MB. Los vídeos grandes hacen pesado el proyecto. ¿Añadir igualmente?': '"{0}" is {1} MB. Large videos make the project heavy. Add it anyway?',
    'No se pudo guardar {0}: {1}': 'Could not save {0}: {1}',
    '{0} referencia(s) añadida(s)': '{0} reference(s) added',
    'Pega el enlace (YouTube, Vimeo, Instagram, Pinterest…):': 'Paste the link (YouTube, Vimeo, Instagram, Pinterest…):',

    // ---------- pegar ----------
    'No hay ninguna imagen copiada: copia una (clic derecho → «Copiar imagen») y vuelve a pulsar Ctrl+V': 'No image copied: copy one (right-click → “Copy image”) and press Ctrl+V again',
    'Pasa el ratón por la portada o por la foto de un personaje y pulsa Ctrl+V': 'Hover over the cover or a character photo and press Ctrl+V',
    'Coloca el cursor en una escena (o selecciona su tarjeta) para pegarle la imagen': 'Place the cursor in a scene (or select its card) to paste the image into it',
    'Chrome no dejó leer el portapapeles: pasa el ratón por encima del recuadro y pulsa Ctrl+V': 'The browser did not allow reading the clipboard: hover over the box and press Ctrl+V',
    'No hay ninguna imagen copiada. (Si copiaste un archivo en el Explorador, pasa el ratón por el recuadro y pulsa Ctrl+V)': 'No image copied. (If you copied a file in the file explorer, hover over the box and press Ctrl+V)',
    '{0} archivos pegados': '{0} files pasted',
    'Vídeo pegado': 'Video pasted',
    'Imagen pegada': 'Image pasted',
    '{0} en «{1}»': '{0} into “{1}”',
    'sin título': 'untitled',
    'la escena': 'the scene',
    'Imagen de portada pegada': 'Cover image pasted',
    'Foto del personaje pegada': 'Character photo pasted',
    'Pegada': 'Pasted',
    'No se pudo traer esa imagen. Prueba con clic derecho sobre ella → «Copiar imagen»': 'Could not fetch that image. Try right-clicking it → “Copy image”',
    'Imagen añadida como enlace (la web no deja guardar una copia)': 'Image added as a link (the website does not allow saving a copy)',
    'Enlace añadido': 'Link added',

    // ---------- tarjetas ----------
    '{0} pal.': '{0} w.',
    'No hay escenas todavía.': 'No scenes yet.',

    // ---------- dossier ----------
    'Contenido': 'Content',
    'Portada': 'Cover',
    'Sinopsis general': 'Overall synopsis',
    'Personajes': 'Characters',
    'Capítulos, secuencias y escenas': 'Chapters, sequences and scenes',
    'En cada escena': 'In each scene',
    'Imágenes y vídeos de referencia': 'Reference images and videos',
    'Texto del guion': 'Script text',
    'Solo elementos con sinopsis o referencias': 'Only items with a synopsis or references',
    'Diseño': 'Design',
    'Tamaño de imágenes': 'Image size',
    'Pequeñas (4 por fila)': 'Small (4 per row)',
    'Medianas (3 por fila)': 'Medium (3 per row)',
    'Grandes (2 por fila)': 'Large (2 per row)',
    'Página completa': 'Full page',
    'Papel': 'Paper',
    'Incrustar vídeos en el HTML (archivo más pesado)': 'Embed videos in the HTML (heavier file)',
    'Copia una imagen y pulsa Ctrl+V con el ratón encima': 'Copy an image and press Ctrl+V with the pointer over here',
    'Imagen de portada': 'Cover image',
    'Sin imagen de portada': 'No cover image',
    '(o pégala con Ctrl+V)': '(or paste it with Ctrl+V)',
    'Elegir imagen…': 'Choose image…',
    'Título, logline y sinopsis se editan en': 'Title, logline and synopsis are edited in',
    'Página de título y datos': 'Title page & details',
    'Foto del personaje: clic para elegir un archivo, o copia una imagen y pulsa Ctrl+V con el ratón encima': 'Character photo: click to choose a file, or copy an image and press Ctrl+V with the pointer over here',
    '{0} intervenciones · {1} escenas': '{0} lines · {1} scenes',
    'Descripción, edad, arco…': 'Description, age, arc…',
    'Los personajes aparecen aquí automáticamente al escribir diálogos.': 'Characters appear here automatically as you write dialogue.',
    'Exportar PDF': 'Export PDF',
    'Exportar HTML': 'Export HTML',
    'Preparando el dossier…': 'Preparing the dossier…',
    'Generando HTML…': 'Generating HTML…',
    'Vídeo:': 'Video:',
    'ESCENA SIN TÍTULO': 'UNTITLED SCENE',
    'Escenas': 'Scenes',
    'El dossier está vacío. Activa alguna sección o añade sinopsis y referencias a tus escenas.': 'The dossier is empty. Turn on a section or add synopses and references to your scenes.',

    // ---------- archivos ----------
    'En el diálogo elige «Guardar como PDF» y desactiva «Encabezados y pies de página».': 'In the print dialog choose “Save as PDF” and turn off “Headers and footers”.',
    'Guiones': 'Scripts',
    'No es un proyecto de Guionista': 'This is not a Guionista project',
    'Proyecto abierto: {0}': 'Project opened: {0}',
    'Importado «{0}»: {1} escenas, {2} elementos.': 'Imported “{0}”: {1} scenes, {2} elements.',
    'No se pudo abrir «{0}».': 'Could not open “{0}”.',
    'Guardando…': 'Saving…',
    'Guardado en {0}': 'Saved to {0}',
    'Descargado {0}': 'Downloaded {0}',
    'Proyecto de Guionista': 'Guionista project',
    'Título del nuevo proyecto:': 'Title of the new project:',
    'No es un archivo ZIP válido': 'This is not a valid ZIP file',
    'El archivo FDX está dañado': 'The FDX file is damaged',
    'No parece un archivo de Trelby': 'This does not look like a Trelby file',
    'No se encontró el guion dentro del archivo Celtx': 'No script was found inside the Celtx file',
    'Para PDF: ábrelo, selecciona todo el texto (Ctrl+A), cópialo y pégalo en Guionista. Se convertirá a formato guion automáticamente.':
      'For PDF: open it, select all the text (Ctrl+A), copy it and paste it into Guionista. It will be converted to screenplay format automatically.',
    'Escrito por': 'Written by',

    // ---------- proyectos ----------
    'Mis proyectos': 'My projects',
    '+ Nuevo proyecto': '+ New project',
    '{0} escenas': '{0} scenes',
    'Abrir': 'Open',
    'Duplicar': 'Duplicate',
    'Borrar': 'Delete',
    'Los proyectos se guardan automáticamente en este navegador. Para tener copia de seguridad o pasarlos a otro ordenador usa <b>Archivo › Guardar proyecto (.guion)</b>: incluye texto, fichas, imágenes y vídeos.':
      'Projects are saved automatically in this browser. To keep a backup or move them to another device use <b>File › Save project (.guion)</b>: it includes text, details, images and videos.',
    ' (copia)': ' (copy)',
    '¿Borrar definitivamente este proyecto y todas sus referencias?': 'Permanently delete this project and all its references?',

    // ---------- página de título ----------
    'Página de título y datos del proyecto': 'Title page & project details',
    'Título': 'Title',
    'Episodio / subtítulo': 'Episode / subtitle',
    'Capítulo 1 — «Piloto»': 'Episode 1 — “Pilot”',
    'Basado en': 'Based on',
    'Basado en la novela de…': 'Based on the novel by…',
    'Versión': 'Draft',
    'Primer borrador': 'First draft',
    'Fecha': 'Date',
    'Contacto (esquina inferior)': 'Contact (bottom corner)',
    'Nombre\nTeléfono\nemail': 'Name\nPhone\nemail',
    'Logline (para el dossier)': 'Logline (for the dossier)',
    'Sinopsis general (para el dossier)': 'Overall synopsis (for the dossier)',
    'Hecho': 'Done',

    // ---------- ajustes ----------
    'Ajustes del documento': 'Document settings',
    'Tamaño de papel': 'Paper size',
    'A4 (Europa)': 'A4 (Europe)',
    'Carta / Letter (EE. UU.)': 'Letter (US)',
    'Numerar escenas al imprimir / exportar': 'Number scenes when printing / exporting',
    'Añadir automáticamente (CONT.) cuando un personaje sigue hablando tras una acción': 'Automatically add (CONT’D) when a character keeps talking after an action',
    'Texto de continuación': 'Continuation text',
    'Imprimir los títulos de capítulo (cada capítulo empieza en página nueva)': 'Print chapter titles (each chapter starts on a new page)',
    'Imprimir los títulos de secuencia': 'Print sequence titles',
    'Las notas nunca se imprimen. Los capítulos y secuencias siempre aparecen en el panel de estructura, las tarjetas y el dossier.':
      'Notes are never printed. Chapters and sequences always appear in the structure panel, the cards and the dossier.',

    // ---------- informes ----------
    'Intervenciones': 'Lines',
    'Palabras': 'Words',
    'Primera escena': 'First scene',
    'Nº': 'No.',
    'Encabezado': 'Heading',
    'Pág.': 'Page',
    'Localización': 'Location',
    'Momentos': 'Times of day',
    'Localizaciones': 'Locations',
    'Copiar tabla': 'Copy table',
    'Tabla copiada: pégala en Excel o Google Sheets': 'Table copied: paste it into Excel or Google Sheets',

    // ---------- buscar ----------
    '{0} coincidencia': '{0} match',
    '{0} coincidencias': '{0} matches',
    'Sin resultados': 'No results',
    '{0} reemplazo': '{0} replacement',
    '{0} reemplazos': '{0} replacements',

    // ---------- ayuda ----------
    'Nuevo elemento (el tipo siguiente lógico: Personaje → Diálogo → Acción…). En un elemento vacío, cambia de tipo.':
      'New element (the next logical type: Character → Dialogue → Action…). On an empty element, it changes the type.',
    'Cambia el tipo del elemento. Al final de una Acción crea un Personaje; tras un Personaje o Diálogo, una Acotación.':
      'Changes the element type. At the end of an Action it creates a Character; after a Character or Dialogue, a Parenthetical.',
    'Mayús+Tab': 'Shift+Tab',
    'Cambia el tipo hacia atrás.': 'Changes the type backwards.',
    '1 Escena · 2 Acción · 3 Personaje · 4 Acotación · 5 Diálogo · 6 Transición · 7 Plano · 8 Nota · 9 Capítulo · 0 Secuencia':
      '1 Scene · 2 Action · 3 Character · 4 Parenthetical · 5 Dialogue · 6 Transition · 7 Shot · 8 Note · 9 Chapter · 0 Sequence',
    'Escribir «int. » o «ext. » al principio de una acción la convierte en encabezado de escena.':
      'Typing “int. ” or “ext. ” at the start of an action turns it into a scene heading.',
    'En un diálogo vacío crea una acotación. Los paréntesis se ponen solos.':
      'On an empty dialogue it creates a parenthetical. The parentheses are added automatically.',
    'Elegir en el autocompletado de personajes, localizaciones, momentos del día y transiciones. Esc lo cierra.':
      'Pick from the autocomplete for characters, locations, times of day and transitions. Esc closes it.',
    'Negrita, cursiva, subrayado.': 'Bold, italic, underline.',
    'Deshacer / rehacer.': 'Undo / redo.',
    'Copiar y pegar de cualquier sitio (Word, PDF, web, Final Draft, correo): el texto se convierte a formato guion automáticamente.':
      'Copy and paste from anywhere (Word, PDF, web, Final Draft, email): the text is converted to screenplay format automatically.',
    'Buscar / reemplazar.': 'Find / replace.',
    'Ir a una escena por número.': 'Go to a scene by number.',
    'Guardar el proyecto completo (.guion) en tu ordenador.': 'Save the complete project (.guion) to your device.',
    'Abrir .guion o importar FDX, Trelby, Fountain, Celtx, Fade In, Highland, DOCX, TXT…': 'Open .guion or import FDX, Trelby, Fountain, Celtx, Fade In, Highland, DOCX, TXT…',
    'Exportar a PDF.': 'Export to PDF.',
    'Modo concentración (oculta los paneles).': 'Focus mode (hides the panels).',
    'Ctrl+V (imagen)': 'Ctrl+V (image)',
    'Copia una imagen en el navegador (clic derecho → «Copiar imagen»), un archivo en el Explorador o una captura (Win+Mayús+S) y pégala: va a las referencias de la escena donde está el cursor, o al recuadro que tengas bajo el ratón (referencias, portada, foto de personaje).':
      'Copy an image in the browser (right-click → “Copy image”), a file in the file explorer or a screenshot and paste it: it goes to the references of the scene where the cursor is, or to the box under the pointer (references, cover, character photo).',
    'Arrastrar': 'Drag',
    'En el panel de estructura o en las tarjetas, arrastra escenas, secuencias o capítulos para reordenarlos.':
      'In the structure panel or the cards, drag scenes, sequences or chapters to reorder them.',
  };

  // T('texto en español', arg0, arg1…): devuelve el texto en el idioma activo
  function T(s, ...a) {
    let r = LANG === 'en' && Object.prototype.hasOwnProperty.call(EN, s) ? EN[s] : s;
    if (a.length) r = r.replace(/\{(\d+)\}/g, (m, i) => (a[i] ?? ''));
    return r;
  }

  // Traduce los textos fijos de index.html (menús, botones, títulos y marcadores de posición)
  function apply(root) {
    document.documentElement.lang = LANG;
    if (LANG !== 'en') return;
    const tr = s => { const k = (s || '').trim(); return k && Object.prototype.hasOwnProperty.call(EN, k) ? s.replace(k, () => EN[k]) : s; };
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; let n;
    while ((n = w.nextNode())) nodes.push(n);
    for (const t of nodes) {
      if (t.parentElement && t.parentElement.closest('#script, [contenteditable], script, style')) continue;
      t.nodeValue = tr(t.nodeValue);
    }
    root.querySelectorAll('[title], [placeholder], [aria-label]').forEach(el => {
      for (const at of ['title', 'placeholder', 'aria-label']) if (el.hasAttribute(at)) el.setAttribute(at, tr(el.getAttribute(at)));
    });
    // N / K / S (negrita, cursiva, subrayado) → B / I / U
    const fmt = { bold: 'B', italic: 'I', underline: 'U' };
    for (const k in fmt) { const b = root.querySelector(`[data-fmt="${k}"] > *`); if (b) b.textContent = fmt[k]; }
  }

  window.LANG = LANG;
  window.T = T;
  window.I18N = { lang: LANG, EN, T, apply };
})();

// ---------- paneles (v4) ----------
Object.assign(I18N.EN, {
  'Ocultar estructura': 'Hide structure',
  'Ocultar ficha': 'Hide details',
  'Mostrar estructura': 'Show structure',
  'Mostrar ficha': 'Show details',
  '☰ Estructura': '☰ Structure',
  'Ficha ☰': 'Details ☰',
  'Mostrar / ocultar estructura': 'Show / hide structure',
  'Mostrar / ocultar ficha': 'Show / hide details',
  '✕ Salir de concentración': '✕ Exit focus mode',
});
