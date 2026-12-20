// Étape 26 — Questions personnalisées : logique pure (testable en Node,
// aucun accès DOM ; seule la persistance passe par js/storage.js).
//
// Une question personnalisée stockée a la forme :
//   { id: 'custom-…', custom: true,
//     prompt, type: 'mcq'|'numeric'|'text',
//     domain (un des 6 de scoring.js), family (une de config.js),
//     level (un de LEVELS), category, subcategory,
//     choices: [{ label }]        (mcq uniquement, sinon []),
//     answer: index (mcq) | nombre (numeric) | 1re réponse acceptée (text),
//     accepted: [chaînes]         (text uniquement, sinon []),
//     tolerance?, unit?           (numeric, optionnels),
//     explanation, recommendedSec,
//     media: null
//          | { kind: 'image', dataUrl: 'data:image/png;base64,…' }
//          | { kind: 'svg', svg: '<svg …>…</svg>' }  (déjà assaini),
//     createdAt, updatedAt }
//
// Sécurité :
//   - les questions officielles ne sont jamais modifiées ici : tout id
//     personnalisé est préfixé « custom- » et rejeté en cas de collision
//     avec un id existant ou officiel (officialIds fourni par l'appelant) ;
//   - un SVG n'est stocké qu'après sanitizeSvg() (liste blanche stricte)
//     et doit de toute façon être rendu via <img src="data:…"> par
//     l'appelant (voir customMediaDataUrl), jamais injecté en innerHTML ;
//   - les images sont des data URL base64 bornées, type et signature
//     vérifiés ; aucun champ libre n'est conservé (liste blanche de clés,
//     dans l'esprit de cleanPlainData de storage.js).
//
// Import : jamais d'écrasement silencieux. Un id en double (dans le
// fichier, déjà présent, ou officiel), absent ou mal formé est
// RÉGÉNÉRÉ (nouveau custom-…) et signalé dans warnings/regenerated ;
// une question invalide est sautée et signalée dans errors/skipped.

import { load, save } from './storage.js';
import { FAMILIES, LEVELS } from './config.js';
import { DOMAINS } from './scoring.js';

export const CUSTOM_STORAGE_KEY = 'customQuestions';
export const MAX_CUSTOM_QUESTIONS = 200;
export const MAX_IMAGE_BYTES = 300 * 1024; // ~300 Ko par image
export const MAX_SVG_BYTES = 100 * 1024;
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024;
export const MAX_PROMPT_CHARS = 1000;
export const MAX_EXPLANATION_CHARS = 4000;
export const CUSTOM_TYPES = ['mcq', 'numeric', 'text'];

const ID_RE = /^custom-[A-Za-z0-9_-]{4,80}$/;
const FAMILY_IDS = new Set(FAMILIES.map((f) => f.id));
const DOMAIN_IDS = new Set(DOMAINS.map((d) => d.id));

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function byteLength(text) {
  try {
    return new TextEncoder().encode(text).length;
  } catch {
    return text.length;
  }
}

function toIdSet(ids) {
  if (!ids) return new Set();
  if (ids instanceof Set) return ids;
  if (Array.isArray(ids)) return new Set(ids);
  return new Set();
}

export function newCustomId() {
  let rand = '';
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      rand = globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 20);
    }
  } catch { /* repli ci-dessous */ }
  if (!rand) {
    rand = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }
  return `custom-${rand}`;
}

/* ---------- Assainissement SVG (liste blanche stricte) ---------- */

const SVG_ELEMENTS = new Map([
  ['svg', 'svg'], ['g', 'g'], ['path', 'path'], ['circle', 'circle'],
  ['rect', 'rect'], ['line', 'line'], ['polyline', 'polyline'],
  ['polygon', 'polygon'], ['ellipse', 'ellipse'], ['text', 'text'],
  ['tspan', 'tspan'], ['defs', 'defs'],
  ['lineargradient', 'linearGradient'], ['radialgradient', 'radialGradient'],
  ['stop', 'stop'], ['title', 'title'], ['desc', 'desc'],
]);
const SVG_DRAWABLE = new Set(['path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'text']);
const SVG_TEXT_HOLDERS = new Set(['text', 'tspan', 'title', 'desc']);

const SVG_ATTRIBUTES = new Set([
  'id', 'transform', 'opacity', 'color', 'visibility', 'display',
  'fill', 'fill-opacity', 'fill-rule', 'clip-rule',
  'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap',
  'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset',
  'stroke-miterlimit',
  'font-family', 'font-size', 'font-weight', 'font-style',
  'letter-spacing', 'text-anchor', 'dominant-baseline',
  'alignment-baseline',
  'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry',
  'width', 'height', 'viewbox', 'preserveaspectratio',
  'points', 'd', 'pathlength', 'dx', 'dy', 'rotate',
  'textlength', 'lengthadjust',
  'gradientunits', 'gradienttransform', 'spreadmethod',
  'fx', 'fy', 'fr', 'offset', 'stop-color', 'stop-opacity',
  'href', 'xlink:href', 'xmlns', 'xmlns:xlink', 'version',
  'role', 'aria-label', 'xml:space', 'style',
]);
// Casse canonique des attributs SVG sensibles à la casse.
const SVG_ATTR_CANONICAL = {
  viewbox: 'viewBox', preserveaspectratio: 'preserveAspectRatio',
  pathlength: 'pathLength', textlength: 'textLength',
  lengthadjust: 'lengthAdjust', gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform', spreadmethod: 'spreadMethod',
};
// Propriétés CSS tolérées dans l'attribut style (valeurs revérifiées).
const SVG_STYLE_PROPERTIES = new Set([
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width',
  'stroke-opacity', 'stroke-linecap', 'stroke-linejoin',
  'stroke-dasharray', 'opacity', 'color', 'font-family', 'font-size',
  'font-weight', 'font-style', 'letter-spacing', 'text-anchor',
  'stop-color', 'stop-opacity', 'visibility', 'display',
]);
const MAX_SVG_ELEMENTS = 2000;
const MAX_SVG_DEPTH = 64;

// Décode les entités sûres ; toute entité nommée inconnue (potentiellement
// définie par un DOCTYPE, déjà rejeté) est retirée et signalée. Le décodage
// a lieu AVANT les contrôles (href="javascript&#58;…" doit être vu tel quel).
function decodeEntities(text, notes) {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/g, (whole, body) => {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    if (Object.prototype.hasOwnProperty.call(named, body)) return named[body];
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X'
        ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      // Caractères de contrôle / hors plage : retirés.
      if (!Number.isFinite(code) || code < 0x20 || code > 0x10ffff ||
          (code >= 0xd800 && code <= 0xdfff)) {
        notes.push('Caractère encodé invalide retiré du SVG.');
        return '';
      }
      return String.fromCodePoint(code);
    }
    notes.push(`Entité inconnue « &${body}; » retirée du SVG.`);
    return '';
  });
}

function escapeSvgText(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escapeSvgAttr(s) {
  return escapeSvgText(s).replace(/"/g, '&quot;');
}

// Valeur d'attribut sûre ? Renvoie la valeur nettoyée ou null (à retirer).
function cleanSvgAttribute(name, rawValue, notes) {
  const value = rawValue.trim();
  const lower = value.toLowerCase();
  if (/javascript:|vbscript:|data\s*:|expression\s*\(|-moz-binding|behavior\s*:/.test(lower)) {
    notes.push(`Attribut « ${name} » retiré : valeur dangereuse.`);
    return null;
  }
  if (value.includes('<') || value.includes('>')) {
    notes.push(`Attribut « ${name} » retiré : chevrons interdits.`);
    return null;
  }
  if (name === 'href' || name === 'xlink:href') {
    // Fragments locaux uniquement (dégradés…), jamais d'URL externe.
    if (!/^#[A-Za-z_][A-Za-z0-9_.-]*$/.test(value)) {
      notes.push(`Attribut « ${name} » retiré : seuls les fragments locaux (#id) sont autorisés.`);
      return null;
    }
    return value;
  }
  if (name === 'id') {
    if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(value)) {
      notes.push('Attribut « id » retiré : identifiant invalide.');
      return null;
    }
    return value;
  }
  if (name === 'style') {
    const kept = [];
    for (const decl of value.split(';')) {
      const idx = decl.indexOf(':');
      if (idx < 0) continue;
      const prop = decl.slice(0, idx).trim().toLowerCase();
      const val = decl.slice(idx + 1).trim();
      if (!SVG_STYLE_PROPERTIES.has(prop)) {
        if (prop) notes.push(`Propriété de style « ${prop} » retirée du SVG.`);
        continue;
      }
      if (/url\s*\(|expression|javascript:|[<>{}]/.test(val.toLowerCase())) {
        notes.push(`Déclaration de style « ${prop} » retirée : valeur dangereuse.`);
        continue;
      }
      kept.push(`${prop}:${val}`);
    }
    return kept.length ? kept.join(';') : null;
  }
  // url(...) toléré uniquement en fragment local : fill="url(#degrade)".
  const urlRefs = lower.match(/url\s*\([^)]*\)/g) || [];
  for (const ref of urlRefs) {
    if (!/^url\(\s*#[A-Za-z_][A-Za-z0-9_.-]*\s*\)$/.test(ref)) {
      notes.push(`Attribut « ${name} » retiré : référence url() externe interdite.`);
      return null;
    }
  }
  if (/url\s*\(/.test(lower) && urlRefs.length === 0) {
    notes.push(`Attribut « ${name} » retiré : référence url() mal formée.`);
    return null;
  }
  return value.slice(0, 2000);
}

// Analyseur SVG minimal, sans DOM : tokenise les balises, construit un
// arbre en ne gardant que la liste blanche, puis re-sérialise en échappant
// tout. Un élément hors liste blanche est retiré AVEC son sous-arbre.
// Renvoie { ok, svg, errors } : ok:true peut coexister avec errors non
// vide (éléments/attributs retirés, à montrer à l'utilisateur) ; ok:false
// = irrécupérable ou vide après nettoyage, svg vaut alors ''.
export function sanitizeSvg(svgText) {
  const errors = [];
  const fail = (message) => ({ ok: false, svg: '', errors: [...errors, message] });
  if (typeof svgText !== 'string' || !svgText.trim()) {
    return { ok: false, svg: '', errors: ['Le SVG est vide.'] };
  }
  if (byteLength(svgText) > MAX_SVG_BYTES) {
    return fail(`SVG trop volumineux : ${Math.round(MAX_SVG_BYTES / 1024)} Ko maximum.`);
  }
  // DOCTYPE/ENTITY : rejet pur et simple (expansion d'entités, XXE…).
  if (/<!DOCTYPE/i.test(svgText) || /<!ENTITY/i.test(svgText)) {
    return fail('DOCTYPE/ENTITY interdits dans un SVG personnalisé : retire la déclaration <!DOCTYPE …> et réessaie.');
  }
  let src = svgText;
  if (/<!\[CDATA\[/.test(src)) {
    src = src.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
    errors.push('Sections CDATA retirées du SVG.');
  }
  src = src.replace(/<!--[\s\S]*?-->/g, ''); // commentaires
  src = src.replace(/<\?[\s\S]*?\?>/g, ''); // prologue XML, instructions

  const root = { name: '#root', attrs: [], children: [] };
  const stack = [root];
  let elementCount = 0;
  let pos = 0;
  const tagRe = /<(\/?)([A-Za-z][A-Za-z0-9:._-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/y;
  const attrRe = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

  while (pos < src.length) {
    const lt = src.indexOf('<', pos);
    const textEnd = lt === -1 ? src.length : lt;
    if (textEnd > pos) {
      const rawText = decodeEntities(src.slice(pos, textEnd), errors);
      const parent = stack[stack.length - 1];
      if (SVG_TEXT_HOLDERS.has(parent.name)) {
        if (rawText) parent.children.push({ text: rawText.slice(0, 2000) });
      } else if (rawText.trim()) {
        errors.push('Texte hors d’un élément <text> retiré du SVG.');
      }
      pos = textEnd;
    }
    if (lt === -1) break;
    tagRe.lastIndex = pos;
    const m = tagRe.exec(src);
    if (!m) {
      // « < » orphelin ou balise illisible : irrécupérable proprement.
      return fail('SVG illisible : balise mal formée. Vérifie le code collé.');
    }
    pos = tagRe.lastIndex;
    const [, closingSlash, rawName, rawAttrs, selfSlash] = m;
    const localName = rawName.includes(':') ? rawName.split(':').pop() : rawName;
    const prefix = rawName.includes(':') ? rawName.split(':')[0].toLowerCase() : '';
    const canonical = (!prefix || prefix === 'svg')
      ? SVG_ELEMENTS.get(localName.toLowerCase()) : undefined;

    if (closingSlash) {
      // Ferme l'élément correspondant s'il est ouvert (sinon ignore).
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].rawName === rawName) { stack.length = i; break; }
      }
      continue;
    }
    elementCount += 1;
    if (elementCount > MAX_SVG_ELEMENTS) {
      return fail(`SVG trop complexe : ${MAX_SVG_ELEMENTS} éléments maximum.`);
    }
    if (!canonical && localName.toLowerCase() === 'a') {
      // Lien : on retire l'enveloppe (et son href) mais on conserve le
      // contenu, qui repasse par la liste blanche élément par élément.
      errors.push('Élément <a> retiré : les liens sont interdits, le contenu dessiné est conservé.');
      continue;
    }
    if (!canonical) {
      errors.push(`Élément <${localName}> retiré : non autorisé dans un SVG personnalisé.`);
      if (!selfSlash) {
        // Saute le sous-arbre entier (script, foreignObject, animate…).
        const closeRe = new RegExp(`</${rawName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*>`, 'g');
        closeRe.lastIndex = pos;
        const cm = closeRe.exec(src);
        pos = cm ? closeRe.lastIndex : src.length;
      }
      continue;
    }
    if (stack.length > MAX_SVG_DEPTH) {
      return fail('SVG trop profondément imbriqué.');
    }
    const attrs = [];
    const seenAttrs = new Set();
    attrRe.lastIndex = 0;
    let am;
    while ((am = attrRe.exec(rawAttrs || '')) !== null) {
      const attrName = am[1].toLowerCase();
      const attrValue = decodeEntities(am[2] ?? am[3] ?? am[4] ?? '', errors);
      if (seenAttrs.has(attrName)) continue;
      seenAttrs.add(attrName);
      if (attrName.startsWith('on')) {
        errors.push(`Attribut « ${attrName} » retiré : les gestionnaires d’événements sont interdits.`);
        continue;
      }
      if (!SVG_ATTRIBUTES.has(attrName)) {
        errors.push(`Attribut « ${attrName} » retiré : non autorisé dans un SVG personnalisé.`);
        continue;
      }
      const cleaned = cleanSvgAttribute(attrName, attrValue, errors);
      if (cleaned === null || cleaned === '') continue;
      attrs.push([SVG_ATTR_CANONICAL[attrName] || attrName, cleaned]);
    }
    const node = { name: canonical, rawName, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!selfSlash) stack.push(node);
  }

  const svgRoots = root.children.filter((c) => c.name === 'svg');
  if (!svgRoots.length) {
    return fail('Aucun élément <svg> trouvé : colle le code complet du SVG.');
  }
  if (svgRoots.length > 1 || root.children.length > 1) {
    errors.push('Contenu hors du premier <svg> retiré.');
  }
  const svgRoot = svgRoots[0];

  let drawable = 0;
  const countDrawable = (node) => {
    if (SVG_DRAWABLE.has(node.name)) drawable += 1;
    node.children.forEach((c) => { if (c.name) countDrawable(c); });
  };
  countDrawable(svgRoot);
  if (!drawable) {
    return fail('SVG vide après nettoyage : aucun élément dessinable (forme ou texte) ne subsiste.');
  }

  // xmlns indispensable pour un rendu via <img data:> ; viewBox synthétisé
  // depuis width/height numériques quand il manque.
  const attrMap = new Map(svgRoot.attrs);
  if (!attrMap.has('xmlns')) svgRoot.attrs.push(['xmlns', 'http://www.w3.org/2000/svg']);
  if (!attrMap.has('viewBox')) {
    const w = parseFloat(attrMap.get('width'));
    const h = parseFloat(attrMap.get('height'));
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      svgRoot.attrs.push(['viewBox', `0 0 ${w} ${h}`]);
    }
  }

  const serialize = (node) => {
    const attrs = node.attrs
      .map(([k, v]) => ` ${k}="${escapeSvgAttr(v)}"`).join('');
    if (!node.children.length) return `<${node.name}${attrs}/>`;
    const inner = node.children
      .map((c) => (c.name ? serialize(c) : escapeSvgText(c.text))).join('');
    return `<${node.name}${attrs}>${inner}</${node.name}>`;
  };
  const svg = serialize(svgRoot);
  if (byteLength(svg) > MAX_SVG_BYTES) {
    return fail(`SVG assaini trop volumineux : ${Math.round(MAX_SVG_BYTES / 1024)} Ko maximum.`);
  }
  return { ok: true, svg, errors };
}

/* ---------- Validation d'une question personnalisée ---------- */

const IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/;

function base64ByteLength(b64) {
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

// Signature binaire cohérente avec le type déclaré (anti-déguisement).
function imageSignatureOk(kind, b64) {
  try {
    if (typeof atob !== 'function') return true;
    const head = atob(b64.slice(0, 24));
    const bytes = [...head].map((c) => c.charCodeAt(0));
    if (kind === 'png') return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    if (kind === 'jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8;
    if (kind === 'gif') return head.startsWith('GIF8');
    if (kind === 'webp') return head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP';
    return false;
  } catch {
    return false;
  }
}

function validateMedia(media, errors) {
  if (media === null || media === undefined) return;
  if (!isPlainObject(media)) {
    errors.push('Média invalide : objet attendu.');
    return;
  }
  if (media.kind === 'image') {
    const m = typeof media.dataUrl === 'string' && media.dataUrl.match(IMAGE_DATA_URL_RE);
    if (!m) {
      errors.push('Image invalide : data URL base64 png, jpeg, webp ou gif attendue.');
      return;
    }
    if (m[2].length % 4 !== 0) {
      errors.push('Image invalide : base64 mal formé.');
      return;
    }
    if (base64ByteLength(m[2]) > MAX_IMAGE_BYTES) {
      errors.push(`Image trop volumineuse : ${Math.round(MAX_IMAGE_BYTES / 1024)} Ko maximum.`);
      return;
    }
    if (!imageSignatureOk(m[1], m[2])) {
      errors.push('Image invalide : le contenu ne correspond pas au type déclaré.');
    }
    return;
  }
  if (media.kind === 'svg') {
    if (typeof media.svg !== 'string' || !media.svg.trim()) {
      errors.push('SVG invalide : code SVG manquant.');
      return;
    }
    const res = sanitizeSvg(media.svg);
    if (!res.ok) errors.push(...res.errors.map((e) => `SVG : ${e}`));
    return;
  }
  errors.push('Média invalide : type « image » ou « svg » attendu.');
}

// existingIds : ids personnalisés déjà présents (EXCLURE l'id de la
// question en cours d'édition). officialIds : ids de la banque officielle.
export function validateCustomQuestion(q, { existingIds = new Set(), officialIds = new Set() } = {}) {
  const errors = [];
  if (!isPlainObject(q)) {
    return { valid: false, errors: ['Question invalide : objet attendu.'] };
  }
  const existing = toIdSet(existingIds);
  const official = toIdSet(officialIds);

  if (typeof q.id !== 'string' || !ID_RE.test(q.id)) {
    errors.push('Identifiant invalide : il doit commencer par « custom- ».');
  } else {
    if (existing.has(q.id)) errors.push(`Identifiant déjà utilisé par une autre question personnalisée : ${q.id}.`);
    if (official.has(q.id)) errors.push(`Identifiant en collision avec une question officielle : ${q.id}.`);
  }

  const prompt = typeof q.prompt === 'string' ? q.prompt.trim() : '';
  if (prompt.length < 5) errors.push('Énoncé trop court : 5 caractères minimum.');
  if (prompt.length > MAX_PROMPT_CHARS) errors.push(`Énoncé trop long : ${MAX_PROMPT_CHARS} caractères maximum.`);

  if (!CUSTOM_TYPES.includes(q.type)) {
    errors.push('Type de question invalide : QCM, numérique ou texte attendu.');
  }
  if (!DOMAIN_IDS.has(q.domain)) {
    errors.push('Domaine cognitif invalide : choisis un des 6 domaines.');
  }
  if (!FAMILY_IDS.has(q.family)) {
    errors.push('Famille invalide : choisis une famille de tests existante.');
  }
  if (!LEVELS.includes(q.level)) {
    errors.push(`Difficulté invalide : ${LEVELS.join(', ')} attendu.`);
  }
  if (q.subcategory !== undefined && q.subcategory !== null &&
      (typeof q.subcategory !== 'string' || q.subcategory.trim().length > 60)) {
    errors.push('Sous-catégorie invalide : 60 caractères maximum.');
  }

  const explanation = typeof q.explanation === 'string' ? q.explanation.trim() : '';
  if (explanation.length < 10) {
    errors.push('Explication obligatoire : 10 caractères minimum (elle sert à apprendre après la réponse).');
  }
  if (explanation.length > MAX_EXPLANATION_CHARS) {
    errors.push(`Explication trop longue : ${MAX_EXPLANATION_CHARS} caractères maximum.`);
  }

  const sec = q.recommendedSec;
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec < 5 || sec > 600) {
    errors.push('Durée recommandée invalide : entre 5 et 600 secondes.');
  }

  if (q.type === 'mcq') {
    const choices = Array.isArray(q.choices) ? q.choices : [];
    if (choices.length < 2 || choices.length > 6) {
      errors.push('QCM : entre 2 et 6 réponses proposées.');
    }
    const labels = choices.map((c) => (isPlainObject(c) && typeof c.label === 'string'
      ? c.label.trim() : ''));
    if (labels.some((l) => !l)) errors.push('QCM : chaque réponse proposée doit être non vide.');
    if (labels.some((l) => l.length > 300)) errors.push('QCM : chaque réponse fait 300 caractères maximum.');
    const seen = new Set();
    for (const l of labels) {
      const key = l.toLowerCase();
      if (l && seen.has(key)) errors.push(`QCM : réponses en double (« ${l} »).`);
      seen.add(key);
    }
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= choices.length) {
      errors.push('QCM : désigne exactement une bonne réponse parmi les réponses proposées.');
    }
  } else if (q.type === 'numeric') {
    if (typeof q.answer !== 'number' || !Number.isFinite(q.answer)) {
      errors.push('Réponse numérique invalide : un nombre fini est attendu (ex. 1250 pour des gourdes).');
    }
    if (q.tolerance !== undefined && q.tolerance !== null &&
        (typeof q.tolerance !== 'number' || !Number.isFinite(q.tolerance) ||
         q.tolerance < 0 || q.tolerance > 1e6)) {
      errors.push('Tolérance numérique invalide : nombre positif attendu.');
    }
    if (q.unit !== undefined && q.unit !== null &&
        (typeof q.unit !== 'string' || q.unit.trim().length > 20)) {
      errors.push('Unité invalide : 20 caractères maximum (ex. « gourdes »).');
    }
  } else if (q.type === 'text') {
    const accepted = Array.isArray(q.accepted) ? q.accepted : [];
    const cleaned = accepted
      .map((a) => (typeof a === 'string' ? a.trim() : ''))
      .filter(Boolean);
    if (cleaned.length < 1) {
      errors.push('Question texte : au moins une réponse acceptée est obligatoire.');
    }
    if (cleaned.length > 10) errors.push('Question texte : 10 réponses acceptées maximum.');
    if (cleaned.some((a) => a.length > 200)) {
      errors.push('Question texte : chaque réponse acceptée fait 200 caractères maximum.');
    }
    const seen = new Set();
    for (const a of cleaned) {
      const key = a.toLowerCase();
      if (seen.has(key)) errors.push(`Question texte : réponse acceptée en double (« ${a} »).`);
      seen.add(key);
    }
  }

  validateMedia(q.media, errors);
  return { valid: errors.length === 0, errors };
}

/* ---------- Normalisation ---------- */

// Objet normalisé sûr (liste blanche de clés, SVG assaini) ou null si la
// question est inexploitable. Un id absent est généré, sauf
// { generateId:false } (relecture du stockage : id absent = entrée écartée).
// Un id présent mais non préfixé custom- rend null (jamais renommé en
// silence ici ; l'import, lui, régénère en le signalant).
export function cleanCustomQuestion(raw, { generateId = true } = {}) {
  if (!isPlainObject(raw)) return null;
  let id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id && generateId) id = newCustomId();
  if (!ID_RE.test(id)) return null;

  const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const type = CUSTOM_TYPES.includes(raw.type) ? raw.type : '';

  let media = null;
  if (isPlainObject(raw.media) && raw.media.kind === 'image' &&
      typeof raw.media.dataUrl === 'string') {
    media = { kind: 'image', dataUrl: raw.media.dataUrl.trim() };
  } else if (isPlainObject(raw.media) && raw.media.kind === 'svg' &&
      typeof raw.media.svg === 'string') {
    const res = sanitizeSvg(raw.media.svg);
    if (!res.ok) return null;
    media = { kind: 'svg', svg: res.svg };
  } else if (raw.media !== null && raw.media !== undefined) {
    return null; // média présent mais inexploitable : ne pas le perdre en silence
  }

  const choices = type === 'mcq' && Array.isArray(raw.choices)
    ? raw.choices.slice(0, 6).map((c) => ({
      label: isPlainObject(c) ? str(c.label, 300) : str(c, 300),
    }))
    : [];
  const accepted = type === 'text' && Array.isArray(raw.accepted)
    ? raw.accepted.map((a) => str(a, 200)).filter(Boolean).slice(0, 10)
    : [];

  let answer = null;
  if (type === 'mcq') answer = Number.isInteger(raw.answer) ? raw.answer : null;
  else if (type === 'numeric') {
    answer = typeof raw.answer === 'number' && Number.isFinite(raw.answer)
      ? raw.answer : null;
  } else if (type === 'text') answer = accepted[0] || '';

  const now = new Date().toISOString();
  const isoOr = (v) => (typeof v === 'string' && Number.isFinite(Date.parse(v))
    ? v.slice(0, 40) : now);
  const sec = typeof raw.recommendedSec === 'number' && Number.isFinite(raw.recommendedSec)
    ? Math.round(raw.recommendedSec) : null;

  const q = {
    id,
    custom: true,
    prompt: str(raw.prompt, MAX_PROMPT_CHARS),
    type,
    domain: str(raw.domain, 50),
    family: str(raw.family, 50),
    level: str(raw.level, 50),
    category: str(raw.category, 60) || 'Personnalisée',
    subcategory: str(raw.subcategory, 60) || 'Personnalisée',
    choices,
    answer,
    accepted,
    explanation: str(raw.explanation, MAX_EXPLANATION_CHARS),
    recommendedSec: sec,
    media,
    createdAt: isoOr(raw.createdAt),
    updatedAt: isoOr(raw.updatedAt),
  };
  if (type === 'numeric') {
    if (typeof raw.tolerance === 'number' && Number.isFinite(raw.tolerance) &&
        raw.tolerance >= 0) q.tolerance = raw.tolerance;
    const unit = str(raw.unit, 20);
    if (unit) q.unit = unit;
  }
  return validateCustomQuestion(q).valid ? q : null;
}

/* ---------- Stockage (clé 'customQuestions') ---------- */

function normalizeStore(raw) {
  const questions = [];
  const seen = new Set();
  const list = isPlainObject(raw) && Array.isArray(raw.questions) ? raw.questions : [];
  for (const item of list) {
    if (questions.length >= MAX_CUSTOM_QUESTIONS) break;
    const q = cleanCustomQuestion(item, { generateId: false });
    if (!q || seen.has(q.id)) continue;
    seen.add(q.id);
    questions.push(q);
  }
  return {
    questions,
    includeInEvaluations: isPlainObject(raw) && raw.includeInEvaluations === true,
  };
}

export function loadCustomStore() {
  return normalizeStore(load(CUSTOM_STORAGE_KEY, null));
}

// Renvoie true si l'écriture a réussi (false = quota plein / bloqué).
export function saveCustomStore(store) {
  return save(CUSTOM_STORAGE_KEY, normalizeStore(store));
}

export function loadCustomQuestions() {
  return loadCustomStore().questions;
}

// Crée ou met à jour (même id = modification). Renvoie
// { ok, question, errors } ; rien n'est écrit si la validation échoue.
export function upsertCustomQuestion(question, { officialIds = new Set() } = {}) {
  const store = loadCustomStore();
  const existingIds = new Set(
    store.questions.map((q) => q.id).filter((id) => !question || id !== question.id));
  const { valid, errors } = validateCustomQuestion(question, { existingIds, officialIds });
  if (!valid) return { ok: false, question: null, errors };
  const clean = cleanCustomQuestion(question, { generateId: false });
  if (!clean) return { ok: false, question: null, errors: ['Question inexploitable après nettoyage.'] };
  const idx = store.questions.findIndex((q) => q.id === clean.id);
  const now = new Date().toISOString();
  if (idx >= 0) {
    clean.createdAt = store.questions[idx].createdAt;
    clean.updatedAt = now;
    store.questions[idx] = clean;
  } else {
    if (store.questions.length >= MAX_CUSTOM_QUESTIONS) {
      return {
        ok: false, question: null,
        errors: [`Limite atteinte : ${MAX_CUSTOM_QUESTIONS} questions personnalisées maximum. Supprime-en une avant d’en ajouter.`],
      };
    }
    clean.createdAt = clean.createdAt || now;
    clean.updatedAt = now;
    store.questions.push(clean);
  }
  if (!saveCustomStore(store)) {
    return { ok: false, question: null, errors: ['Échec d’enregistrement : stockage plein ou bloqué sur cet appareil.'] };
  }
  return { ok: true, question: clean, errors: [] };
}

// Renvoie true si une question a été supprimée et l'écriture a réussi.
export function deleteCustomQuestion(id) {
  const store = loadCustomStore();
  const before = store.questions.length;
  store.questions = store.questions.filter((q) => q.id !== id);
  if (store.questions.length === before) return false;
  return saveCustomStore(store);
}

export function setIncludeCustomInEvaluations(include) {
  const store = loadCustomStore();
  store.includeInEvaluations = include === true;
  return saveCustomStore(store);
}

/* ---------- Export / import JSON ---------- */

export function exportCustomQuestions(questions = loadCustomQuestions()) {
  const clean = (Array.isArray(questions) ? questions : [])
    .map((q) => cleanCustomQuestion(q, { generateId: false }))
    .filter(Boolean)
    .slice(0, MAX_CUSTOM_QUESTIONS);
  return {
    app: 'NOETIQ',
    kind: 'custom-questions',
    version: 1,
    exportedAt: new Date().toISOString(),
    questions: clean,
  };
}

// Analyse un fichier d'import SANS rien écrire. Politique doublons :
// régénération d'un nouvel id (signalée), jamais d'écrasement.
// Renvoie { ok, questions, errors, warnings, skipped, regenerated }.
export function parseCustomImport(text, { existingIds = new Set(), officialIds = new Set() } = {}) {
  const errors = [];
  const warnings = [];
  const regenerated = [];
  let skipped = 0;
  const fail = (message) => ({
    ok: false, questions: [], errors: [...errors, message], warnings, skipped, regenerated,
  });

  if (typeof text !== 'string' || !text.trim()) return fail('Fichier d’import vide.');
  if (byteLength(text) > MAX_IMPORT_BYTES) {
    return fail(`Fichier d’import trop volumineux : ${Math.round(MAX_IMPORT_BYTES / (1024 * 1024))} Mo maximum.`);
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('Fichier illisible : JSON invalide.');
  }
  let list;
  if (Array.isArray(raw)) {
    list = raw; // tableau nu toléré, documenté
  } else if (isPlainObject(raw)) {
    if (raw.app !== undefined && raw.app !== 'NOETIQ') {
      return fail('Ce fichier vient d’une autre application : import refusé.');
    }
    if (raw.kind !== undefined && raw.kind !== 'custom-questions') {
      return fail('Ce fichier n’est pas un export de questions personnalisées NOETIQ : import refusé.');
    }
    if (typeof raw.version === 'number' && raw.version > 1) {
      return fail(`Format d’import v${raw.version} plus récent que cette version de NOETIQ (v1) : mets l’application à jour.`);
    }
    if (!Array.isArray(raw.questions)) {
      return fail('Fichier invalide : liste « questions » introuvable.');
    }
    list = raw.questions;
  } else {
    return fail('Fichier invalide : objet d’export ou tableau de questions attendu.');
  }
  if (!list.length) return fail('Aucune question dans ce fichier.');

  const taken = new Set([...toIdSet(existingIds), ...toIdSet(officialIds)]);
  const capacity = Math.max(0, MAX_CUSTOM_QUESTIONS - toIdSet(existingIds).size);
  const questions = [];

  list.forEach((item, i) => {
    const label = `Question n°${i + 1}`;
    if (!isPlainObject(item)) {
      skipped += 1;
      errors.push(`${label} ignorée : objet attendu.`);
      return;
    }
    if (questions.length >= capacity) {
      skipped += 1;
      errors.push(`${label} ignorée : limite de ${MAX_CUSTOM_QUESTIONS} questions personnalisées atteinte.`);
      return;
    }
    const candidate = { ...item };
    const originalId = typeof candidate.id === 'string' ? candidate.id.trim() : '';
    let regenerate = false;
    if (!originalId || !ID_RE.test(originalId)) {
      regenerate = true;
      warnings.push(`${label} : identifiant absent ou non préfixé « custom- », un nouvel identifiant a été généré.`);
    } else if (taken.has(originalId)) {
      regenerate = true;
      warnings.push(`${label} : identifiant « ${originalId} » déjà utilisé, un nouvel identifiant a été généré (aucun écrasement).`);
    }
    if (regenerate) delete candidate.id;
    const clean = cleanCustomQuestion(candidate);
    if (!clean) {
      skipped += 1;
      const probe = { ...candidate, id: candidate.id || 'custom-sonde' };
      const { errors: why } = validateCustomQuestion(probe);
      errors.push(`${label} ignorée : ${why.length ? why.join(' ') : 'question inexploitable.'}`);
      return;
    }
    if (regenerate) regenerated.push({ from: originalId || null, to: clean.id });
    taken.add(clean.id);
    questions.push(clean);
  });

  if (!questions.length) {
    return {
      ok: false, questions: [],
      errors: [...errors, 'Aucune question importable dans ce fichier.'],
      warnings, skipped, regenerated,
    };
  }
  return { ok: true, questions, errors, warnings, skipped, regenerated };
}

/* ---------- Pont vers le moteur de test ---------- */

// Définition compatible moteur (voir js/questions.js) ou null si invalide.
// Le média est conservé tel quel ; l'appelant le rend via
// customMediaDataUrl() dans un <img>, jamais en HTML inline.
export function customToDefinition(q) {
  const clean = cleanCustomQuestion(q, { generateId: false });
  if (!clean) return null;
  const def = {
    id: clean.id,
    custom: true,
    family: clean.family,
    domain: clean.domain,
    category: clean.category || 'Personnalisée',
    subcategory: clean.subcategory || 'Personnalisée',
    type: clean.type,
    prompt: clean.prompt,
    choices: clean.choices.map((c) => ({ label: c.label })),
    answer: clean.answer,
    accepted: [...clean.accepted],
    explanation: clean.explanation,
    level: clean.level,
    recommendedSec: clean.recommendedSec,
    media: clean.media,
    version: 1,
  };
  if (clean.tolerance !== undefined) def.tolerance = clean.tolerance;
  if (clean.unit) def.unit = clean.unit;
  return def;
}

// URL data: sûre pour <img src> (SVG assaini encodé, image déjà en data:).
export function customMediaDataUrl(media) {
  if (!isPlainObject(media)) return '';
  if (media.kind === 'image' && typeof media.dataUrl === 'string' &&
      IMAGE_DATA_URL_RE.test(media.dataUrl)) {
    return media.dataUrl;
  }
  if (media.kind === 'svg' && typeof media.svg === 'string') {
    const res = sanitizeSvg(media.svg);
    if (res.ok) return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(res.svg)}`;
  }
  return '';
}
