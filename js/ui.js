// Utilitaires d'interface : échappement, icônes SVG, rendu de figures SVG depuis JSON.

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ICON_PATHS = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M9.5 19.5v-5h5v5"/>',
  tests: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="m8 9 1.6 1.6L13 7.2"/><path d="M15.5 9H17"/><path d="m8 15 1.6 1.6L13 13.2"/><path d="M15.5 15H17"/>',
  chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-8"/><path d="M21 20H3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.4-3.6 4.2-5 7.5-5s6.1 1.4 7.5 5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><path d="M16.5 13.8a1.9 1.9 0 1 1 1.2 2.6c-.6.3-1.2.7-1.2 1.6"/><circle cx="16.5" cy="20" r=".6" fill="currentColor"/>',
  sigma: '<path d="M18 5H8l6.5 7L8 19h10"/>',
  book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.7A1.7 1.7 0 0 0 5 19.7Z"/><path d="M5 18.5V4.5"/><path d="M9 7.5h6"/>',
  brain: '<path d="M9.5 4.5A3.5 3.5 0 0 0 6 8c-1.7.6-2.5 2-2.5 3.5 0 1.2.6 2.2 1.5 2.9V17a3 3 0 0 0 3 3c.8 0 1.5-.3 2-.8V5.3c-.2-.5-.3-.8-.5-.8Z"/><path d="M14.5 4.5A3.5 3.5 0 0 1 18 8c1.7.6 2.5 2 2.5 3.5 0 1.2-.6 2.2-1.5 2.9V17a3 3 0 0 1-3 3c-.8 0-1.5-.3-2-.8V5.3c.2-.5.3-.8.5-.8Z"/>',
  bolt: '<path d="M13 2.5 4.5 13.5H11L9.5 21.5 18.5 10H12Z"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="2"/>',
  puzzle: '<path d="M9 4h4a2.5 2.5 0 1 1 5 0h2v5h-2a2.5 2.5 0 1 0 0 5h2v6H9v-2a2.5 2.5 0 1 0-5 0H4V9h5Z" transform="scale(.92) translate(1 1)"/>',
  play: '<path d="M7 4.5v15l13-7.5Z"/>',
  analysis: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-8"/><path d="M21 20H3"/><circle cx="16" cy="7" r="3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  stats: '<path d="M4 20V12"/><path d="M10 20V6"/><path d="M16 20v-5"/><path d="M21 20H3"/><path d="m4 9 6-4 5 3 6-5"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8Z"/>',
};

export function icon(name, size = 24) {
  const paths = ICON_PATHS[name] || ICON_PATHS.info;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

/* Toast éphémère (correction QA) : durée limitée proportionnelle au
   message (2,6 à 4,5 s), fermeture au clic et au changement de page
   (hideToast appelé par le routeur). Un toast émis juste avant une
   navigation déclenchée par l'action elle-même (ex. « Session
   sauvegardée » puis retour à la liste) reste visible le temps de le
   lire sur la page d'arrivée, mais ne survit pas à la navigation
   suivante : hideToast ne conserve que les toasts de moins de 600 ms. */
let toastTimer = null;
let toastShownAt = 0;
export const TOAST_NAV_GRACE_MS = 600;

export function hideToast({ keepFresh = false } = {}) {
  const el = typeof document !== 'undefined'
    ? document.getElementById('toast') : null;
  if (keepFresh && toastShownAt &&
      Date.now() - toastShownAt < TOAST_NAV_GRACE_MS) return false;
  clearTimeout(toastTimer);
  toastTimer = null;
  toastShownAt = 0;
  if (el) el.classList.remove('show');
  return true;
}

export function toast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.title = 'Cliquer pour fermer';
  el.classList.add('show');
  toastShownAt = Date.now();
  if (!el.dataset.dismissBound) {
    el.dataset.dismissBound = '1';
    el.addEventListener('click', () => hideToast());
  }
  clearTimeout(toastTimer);
  const duration = Math.min(4500,
    Math.max(2600, 1800 + String(message).length * 22));
  toastTimer = setTimeout(() => hideToast(), duration);
}

/* Tableaux larges sur petit écran (correction QA) : le défilement
   horizontal existait (.table-wrap) mais rien ne le signalait. Après
   chaque rendu, les tableaux qui dépassent reçoivent un indice
   visible « faire défiler », un accès clavier (tabindex) et un
   libellé. Idempotent : réappeler ne duplique pas l'indice. */
export function enhanceTables(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return 0;
  let enhanced = 0;
  root.querySelectorAll('.table-wrap').forEach((wrap) => {
    const table = wrap.querySelector('table');
    if (!table) return;
    wrap.setAttribute('tabindex', '0');
    wrap.setAttribute('role', 'region');
    if (!wrap.getAttribute('aria-label')) {
      wrap.setAttribute('aria-label',
        'Tableau : faire défiler horizontalement si nécessaire');
    }
    const overflows = wrap.scrollWidth > wrap.clientWidth + 4;
    wrap.classList.toggle('is-scrollable', overflows);
    let hint = wrap.previousElementSibling;
    if (!hint || !hint.classList.contains('table-scroll-hint')) {
      hint = null;
      if (overflows && wrap.parentNode &&
          typeof document !== 'undefined') {
        hint = document.createElement('p');
        hint.className = 'table-scroll-hint';
        hint.textContent = '⇔ Tableau large : fais-le défiler horizontalement pour voir toutes les colonnes.';
        wrap.parentNode.insertBefore(hint, wrap);
      }
    }
    if (hint) hint.hidden = !overflows;
    if (overflows) enhanced += 1;
  });
  return enhanced;
}

/* ---------- Figures SVG depuis JSON ----------
   Spécification d'une figure :
   { kind:'shape', shape:'circle|square|triangle|diamond|pentagon|hexagon|star|cross|arrow|heart',
     fill:'solid|outline|half|dots', rotation:degrés, count:n, size:0..1, color:'#...' }
   { kind:'row', items:[figure, ...] }
   { kind:'matrix', cells:[figure|null x9] }  (null = case « ? »)
   { kind:'grid', rows, cols, marks:{index: figure} }
   { kind:'cube', top:'#hex', left:'#hex', right:'#hex', label:'texte?' }
*/

function polygonPoints(cx, cy, r, sides, rotationDeg = -90) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = ((rotationDeg + (360 / sides) * i) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function starPoints(cx, cy, r, points = 5) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = ((-90 + (180 / points) * i) * Math.PI) / 180;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

// Étape 23 : une couleur de figure vient parfois de données stockées
// ou importées ; seule une couleur hexadécimale est acceptée dans un
// attribut SVG (sinon défaut), pour empêcher toute injection d'attribut.
const HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;
function safeColor(value, fallback) {
  return typeof value === 'string' && HEX_COLOR.test(value) ? value : fallback;
}
function safeNumber(value, fallback, min, max) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

function shapeElement(fig, cx, cy, r) {
  const color = safeColor(fig.color, '#1b3a63');
  const fillMode = fig.fill || 'solid';
  const fill = fillMode === 'solid' ? color : fillMode === 'half' ? color : 'none';
  const fillOpacity = fillMode === 'half' ? ' fill-opacity="0.35"' : '';
  const stroke = `stroke="${color}" stroke-width="3"`;
  const rotation = safeNumber(fig.rotation, 0, -360, 360);
  const rot = rotation ? ` transform="rotate(${rotation} ${cx} ${cy})"` : '';
  let el = '';
  switch (fig.shape) {
    case 'circle':
      el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${fillOpacity} ${stroke}/>`;
      break;
    case 'square':
      el = `<rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" rx="4" fill="${fill}"${fillOpacity} ${stroke}/>`;
      break;
    case 'triangle':
      el = `<polygon points="${polygonPoints(cx, cy, r * 1.15, 3)}" fill="${fill}"${fillOpacity} ${stroke} stroke-linejoin="round"/>`;
      break;
    case 'diamond':
      el = `<polygon points="${cx},${cy - r * 1.2} ${cx + r * 0.85},${cy} ${cx},${cy + r * 1.2} ${cx - r * 0.85},${cy}" fill="${fill}"${fillOpacity} ${stroke} stroke-linejoin="round"/>`;
      break;
    case 'pentagon':
      el = `<polygon points="${polygonPoints(cx, cy, r * 1.1, 5)}" fill="${fill}"${fillOpacity} ${stroke} stroke-linejoin="round"/>`;
      break;
    case 'hexagon':
      el = `<polygon points="${polygonPoints(cx, cy, r * 1.1, 6, 0)}" fill="${fill}"${fillOpacity} ${stroke} stroke-linejoin="round"/>`;
      break;
    case 'star':
      el = `<polygon points="${starPoints(cx, cy, r * 1.15, safeNumber(fig.points, 5, 3, 12))}" fill="${fill}"${fillOpacity} ${stroke} stroke-linejoin="round"/>`;
      break;
    case 'cross': {
      const t = r * 0.38;
      el = `<path d="M ${cx - t} ${cy - r} h ${2 * t} v ${r - t} h ${r - t} v ${2 * t} h ${-(r - t)} v ${r - t} h ${-2 * t} v ${-(r - t)} h ${-(r - t)} v ${-2 * t} h ${r - t} Z" fill="${fill}"${fillOpacity} ${stroke} stroke-linejoin="round"/>`;
      break;
    }
    case 'arrow':
      el = `<path d="M ${cx - r} ${cy - r * 0.35} h ${r * 1.1} v ${-r * 0.55} L ${cx + r * 1.15} ${cy} L ${cx + r * 0.1} ${cy + r * 0.9} v ${-r * 0.55} h ${-r * 1.1} Z" fill="${fill}"${fillOpacity} ${stroke} stroke-linejoin="round"/>`;
      break;
    case 'heart':
      el = `<path d="M ${cx} ${cy + r} C ${cx - r * 1.5} ${cy} ${cx - r * 0.9} ${cy - r * 1.1} ${cx} ${cy - r * 0.35} C ${cx + r * 0.9} ${cy - r * 1.1} ${cx + r * 1.5} ${cy} ${cx} ${cy + r} Z" fill="${fill}"${fillOpacity} ${stroke} stroke-linejoin="round"/>`;
      break;
    case 'bar':
      el = `<rect x="${cx - r * 0.28}" y="${cy - r}" width="${r * 0.56}" height="${2 * r}" rx="4" fill="${fill}"${fillOpacity} ${stroke}/>`;
      break;
    default:
      el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${stroke}/>`;
  }
  if (fillMode === 'dots') {
    el += `<circle cx="${cx}" cy="${cy}" r="${r * 0.22}" fill="${color}"/>`;
  }
  return rot ? `<g${rot}>${el}</g>` : el;
}

/* Étape 27 : cellule composite (superposition d'éléments, matrices).
   items : formes avec slot optionnel 0..3 (mini-quadrillage 2x2) ;
   sans slot, l'élément est centré. Tout reste dans la boîte. */
function compositeGroup(fig, cx, cy, box) {
  const items = Array.isArray(fig.items) ? fig.items.slice(0, 12) : [];
  return items.map((item) => {
    const slot = Number.isInteger(item.slot) ? item.slot : null;
    if (slot === null || slot < 0 || slot > 3) {
      return shapeGroup(item, cx, cy, box * 0.92);
    }
    const col = slot % 2;
    const row = Math.floor(slot / 2);
    const cell = box / 2;
    return shapeGroup(item, cx - box / 2 + cell * (col + 0.5),
      cy - box / 2 + cell * (row + 0.5), cell * 0.92);
  }).join('');
}

function shapeGroup(fig, cx, cy, box) {
  const count = Math.round(safeNumber(fig.count, 1, 1, 25));
  // 0.30 (et non 0.34) : certaines formes dépassent r (cœur 1,5r,
  // flèche/diamant 1,2r) ; le contenu doit rester dans la boîte.
  const baseR = box * 0.3 * safeNumber(fig.size, 1, 0.2, 1.5);
  if (count === 1) return shapeElement(fig, cx, cy, baseR);
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const cellW = box / cols;
  const cellH = box / rows;
  const r = Math.min(cellW, cellH) * 0.34 * safeNumber(fig.size, 1, 0.2, 1.5);
  let out = '';
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = cx - box / 2 + cellW * (col + 0.5);
    const y = cy - box / 2 + cellH * (row + 0.5);
    out += shapeElement(fig, x, y, r);
  }
  return out;
}

export function figureSVG(fig, size = 160) {
  if (!fig) return '';
  const vb = 200;
  let inner = '';
  if (fig.kind === 'row') {
    const items = fig.items || [];
    const n = Math.max(1, items.length);
    const cell = vb / n;
    const h = cell; // hauteur du viewBox = une cellule
    // Le centre vertical doit être h/2 (et non vb/2) : sinon le contenu
    // est dessiné hors du viewBox et la rangée est invisible.
    inner = items.map((item, i) => shapeGroup(item, cell * (i + 0.5), h / 2, cell * 0.92)).join('');
    return `<svg width="${size}" height="${Math.round(size / n)}" viewBox="0 0 ${vb} ${h}" style="max-width:100%;height:auto;display:block" role="img" aria-label="Figure">${inner}</svg>`;
  }
  if (fig.kind === 'matrix') {
    const cells = fig.cells || [];
    const cell = vb / 3;
    inner = cells.map((c, i) => {
      const x = cell * (i % 3);
      const y = cell * Math.floor(i / 3);
      const frame = `<rect x="${x + 3}" y="${y + 3}" width="${cell - 6}" height="${cell - 6}" rx="8" fill="#fbfcfe" stroke="#dde4ef" stroke-width="2"/>`;
      if (!c) {
        return `${frame}<text x="${x + cell / 2}" y="${y + cell / 2 + 14}" text-anchor="middle" font-size="40" font-weight="800" fill="#2563eb">?</text>`;
      }
      return frame + (c.kind === 'composite'
        ? compositeGroup(c, x + cell / 2, y + cell / 2, cell * 0.84)
        : shapeGroup(c, x + cell / 2, y + cell / 2, cell * 0.8));
    }).join('');
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${vb} ${vb}" style="max-width:100%;height:auto;display:block" role="img" aria-label="Matrice de figures">${inner}</svg>`;
  }
  if (fig.kind === 'grid') {
    const rows = Math.round(safeNumber(fig.rows, 3, 1, 10));
    const cols = Math.round(safeNumber(fig.cols, 3, 1, 10));
    const cellW = vb / cols;
    const cellH = vb / rows;
    let out = '';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        out += `<rect x="${c * cellW + 3}" y="${r * cellH + 3}" width="${cellW - 6}" height="${cellH - 6}" rx="8" fill="#fbfcfe" stroke="#dde4ef" stroke-width="2"/>`;
        const mark = (fig.marks || {})[idx];
        if (mark) out += shapeGroup(mark, c * cellW + cellW / 2, r * cellH + cellH / 2, Math.min(cellW, cellH) * 0.8);
      }
    }
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${vb} ${vb}" style="max-width:100%;height:auto;display:block" role="img" aria-label="Grille">${out}</svg>`;
  }

  if (fig.kind === 'cube') {
    // Cube isométrique : trois faces visibles (dessus, gauche, droite),
    // entièrement contenu dans le viewBox 200x200.
    const top = safeColor(fig.top, '#8db4f5');
    const left = safeColor(fig.left, '#2563eb');
    const right = safeColor(fig.right, '#10243e');
    const cx = 100; const cy = 100; const w = 62; const h = 36; const d = 72;
    inner = `
      <polygon points="${cx},${cy - d} ${cx + w},${cy - d + h} ${cx},${cy - d + 2 * h} ${cx - w},${cy - d + h}" fill="${top}" stroke="#10243e" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="${cx - w},${cy - d + h} ${cx},${cy - d + 2 * h} ${cx},${cy + d} ${cx - w},${cy + d - h}" fill="${left}" stroke="#10243e" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="${cx},${cy - d + 2 * h} ${cx + w},${cy - d + h} ${cx + w},${cy + d - h} ${cx},${cy + d}" fill="${right}" stroke="#10243e" stroke-width="3" stroke-linejoin="round"/>
      ${fig.label ? `<text x="${cx}" y="${cy + d + 22}" text-anchor="middle" font-size="17" font-weight="700" fill="#10243e">${esc(fig.label)}</text>` : ''}`;
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${vb} ${vb}" style="max-width:100%;height:auto;display:block" role="img" aria-label="Cube en trois dimensions">${inner}</svg>`;
  }
  if (fig.kind === 'composite') {
    inner = compositeGroup(fig, vb / 2, vb / 2, vb * 0.86);
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${vb} ${vb}" style="max-width:100%;height:auto;display:block" role="img" aria-label="Figure composée">${inner}</svg>`;
  }
  // kind 'shape' (défaut)
  inner = shapeGroup(fig, vb / 2, vb / 2, vb * 0.86);
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${vb} ${vb}" style="max-width:100%;height:auto;display:block" role="img" aria-label="Figure">${inner}</svg>`;
}

/* ---------- Onglets nommés (accessibilité statistiques) ----------
   Au lieu de défiler une longue page, chaque statistique vit dans
   son propre onglet portant son nom : on clique, on voit.
   - tabsHTML(prefix, label, tabs) : HTML pur (testable sans DOM).
     tabs = [{ id, label, html }] ; le 1er panneau est visible,
     les autres portent l'attribut hidden.
   - bindTabs(root) : branche clic + clavier (flèches ←/→, Home,
     End, activation automatique, tabindex itinérant) sur tous les
     groupes [data-tabs] présents sous root. Sans risque si absent.
   - Impression : voir css/style.css (@media print) — la barre
     d'onglets disparaît et TOUS les panneaux s'affichent, donc
     rien n'est perdu sur papier / PDF navigateur. */
export function tabsHTML(prefix, label, tabs) {
  const safePrefix = String(prefix || 'tabs').replace(/[^a-zA-Z0-9_-]/g, '-');
  const list = (tabs || []).filter((t) => t && t.id && t.label);
  if (!list.length) return '';
  const buttons = list.map((t, i) => `
      <button type="button" class="tab-btn${i === 0 ? ' active' : ''}" role="tab"
        id="${safePrefix}-tab-${esc(t.id)}" data-tab="${esc(t.id)}"
        aria-selected="${i === 0 ? 'true' : 'false'}"
        aria-controls="${safePrefix}-panel-${esc(t.id)}"
        tabindex="${i === 0 ? '0' : '-1'}">${esc(t.label)}</button>`).join('');
  const panels = list.map((t, i) => `
    <section class="tab-panel" role="tabpanel" tabindex="0"
      id="${safePrefix}-panel-${esc(t.id)}" data-panel="${esc(t.id)}"
      aria-labelledby="${safePrefix}-tab-${esc(t.id)}"${i === 0 ? '' : ' hidden'}>
      ${t.html || ''}
    </section>`).join('');
  return `<div class="tabs" data-tabs>
    <div class="tabs-bar" role="tablist" aria-label="${esc(label || 'Sections')}">${buttons}
    </div>${panels}
  </div>`;
}

export function bindTabs(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  root.querySelectorAll('[data-tabs]').forEach((group) => {
    if (group.dataset.tabsBound) return;
    group.dataset.tabsBound = '1';
    const tabs = [...group.querySelectorAll('[role="tab"]')];
    const panels = [...group.querySelectorAll('[role="tabpanel"]')];
    const activate = (tab, focus = false) => {
      tabs.forEach((t) => {
        const selected = t === tab;
        t.setAttribute('aria-selected', selected ? 'true' : 'false');
        t.tabIndex = selected ? 0 : -1;
        t.classList.toggle('active', selected);
      });
      panels.forEach((p) => { p.hidden = p.dataset.panel !== tab.dataset.tab; });
      if (focus) tab.focus();
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => activate(tab));
      tab.addEventListener('keydown', (event) => {
        let next = null;
        if (event.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
        else if (event.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (event.key === 'Home') next = tabs[0];
        else if (event.key === 'End') next = tabs[tabs.length - 1];
        if (next) { event.preventDefault(); activate(next, true); }
      });
    });
  });
}
