// Étape 26 — Vue éditeur d'exercices personnalisés (route à brancher
// par le coordinateur, ex. #/editeur).
//
// ctx.officialIds (Set ou tableau, optionnel) : ids de la banque
// officielle, pour refuser toute collision. Son absence est tolérée
// (les ids personnalisés sont de toute façon préfixés « custom- »).
//
// Sécurité d'affichage : tout texte utilisateur passe par esc() ; un
// média (image ou SVG assaini) n'est rendu que via <img src="data:…">,
// jamais injecté en HTML. Les questions officielles et les résultats
// historiques ne sont ni affichés ni modifiables ici.

import { esc, toast } from './ui.js';
import { FAMILIES, LEVELS } from './config.js';
import { DOMAINS } from './scoring.js';
import { layoutClass, layoutForQuestion, QUESTION_LAYOUTS } from './ergonomics.js';
import {
  MAX_CUSTOM_QUESTIONS, MAX_IMAGE_BYTES, MAX_SVG_BYTES, MAX_IMPORT_BYTES,
  sanitizeSvg, validateCustomQuestion, newCustomId,
  loadCustomStore, saveCustomStore, upsertCustomQuestion,
  deleteCustomQuestion, setIncludeCustomInEvaluations,
  exportCustomQuestions, parseCustomImport, customMediaDataUrl,
} from './custom-questions.js';

const TYPE_LABELS = { mcq: 'QCM (choix multiples)', numeric: 'Réponse numérique', text: 'Réponse texte' };
const TEXTAREA_STYLE = 'width:100%;min-height:88px;padding:12px 14px;border:2px solid var(--line);'
  + 'border-radius:var(--radius);font:inherit;background:var(--input-bg);color:var(--ink);box-sizing:border-box';
const FILE_STYLE = 'display:block;width:100%;min-height:44px;padding:10px 0;font:inherit';
const ROW_STYLE = 'display:flex;gap:10px;flex-wrap:wrap;align-items:center';

function domainName(id) {
  const d = DOMAINS.find((x) => x.id === id);
  return d ? d.name : id;
}
function familyName(id) {
  const f = FAMILIES.find((x) => x.id === id);
  return f ? f.name : id;
}

function blankDraft() {
  return {
    id: '', prompt: '', type: 'mcq', domain: 'logic', family: 'reasoning',
    level: 'Facile', subcategory: '', recommendedSec: 45, explanation: '',
    choices: ['', ''], answer: 0,
    numericAnswer: '', tolerance: '', unit: '', acceptedText: '',
    media: null, svgText: '',
  };
}

function draftFromQuestion(q) {
  const d = blankDraft();
  d.id = q.id;
  d.prompt = q.prompt;
  d.type = q.type;
  d.domain = q.domain;
  d.family = q.family;
  d.level = q.level;
  d.subcategory = q.subcategory === 'Personnalisée' ? '' : (q.subcategory || '');
  d.recommendedSec = q.recommendedSec;
  d.explanation = q.explanation;
  if (q.type === 'mcq') {
    d.choices = q.choices.map((c) => c.label);
    d.answer = q.answer;
  } else if (q.type === 'numeric') {
    d.numericAnswer = String(q.answer);
    d.tolerance = q.tolerance !== undefined ? String(q.tolerance) : '';
    d.unit = q.unit || '';
  } else if (q.type === 'text') {
    d.acceptedText = (q.accepted || []).join('\n');
  }
  d.media = q.media || null;
  d.svgText = q.media && q.media.kind === 'svg' ? q.media.svg : '';
  return d;
}

export function viewEditor(container, ctx = {}) {
  const officialIds = ctx && ctx.officialIds ? ctx.officialIds : new Set();
  let draft = blankDraft();
  let editingId = null;
  let confirmDeleteId = null;
  let formErrors = [];
  let mediaMessages = [];
  let importReport = null;

  const $ = (sel) => container.querySelector(sel);
  const $$ = (sel) => [...container.querySelectorAll(sel)];

  function draftToQuestion() {
    const q = {
      id: draft.id || newCustomId(),
      prompt: draft.prompt.trim(),
      type: draft.type,
      domain: draft.domain,
      family: draft.family,
      level: draft.level,
      subcategory: draft.subcategory.trim(),
      explanation: draft.explanation.trim(),
      recommendedSec: Number(draft.recommendedSec),
      media: draft.media,
    };
    if (draft.type === 'mcq') {
      q.choices = draft.choices.map((label) => ({ label: label.trim() }));
      q.answer = draft.answer;
    } else if (draft.type === 'numeric') {
      const raw = String(draft.numericAnswer).trim().replace(/\s/g, '').replace(',', '.');
      q.answer = raw === '' ? NaN : Number(raw);
      const tol = String(draft.tolerance).trim().replace(',', '.');
      if (tol !== '') q.tolerance = Number(tol);
      if (draft.unit.trim()) q.unit = draft.unit.trim();
    } else {
      q.accepted = draft.acceptedText.split('\n').map((s) => s.trim()).filter(Boolean);
      q.answer = q.accepted[0] || '';
    }
    return q;
  }

  // Relit le formulaire dans le brouillon (avant re-rendu ou validation).
  function readForm() {
    if (!$('#ed-prompt')) return;
    draft.prompt = $('#ed-prompt').value;
    draft.type = $('#ed-type').value;
    draft.domain = $('#ed-domain').value;
    draft.family = $('#ed-family').value;
    draft.level = $('#ed-level').value;
    draft.subcategory = $('#ed-subcategory').value;
    draft.recommendedSec = $('#ed-sec').value;
    draft.explanation = $('#ed-explanation').value;
    const choiceInputs = $$('.ed-choice');
    if (choiceInputs.length) draft.choices = choiceInputs.map((i) => i.value);
    const checked = container.querySelector('input[name="ed-correct"]:checked');
    if (checked) draft.answer = Number(checked.value);
    if ($('#ed-numeric')) draft.numericAnswer = $('#ed-numeric').value;
    if ($('#ed-tolerance')) draft.tolerance = $('#ed-tolerance').value;
    if ($('#ed-unit')) draft.unit = $('#ed-unit').value;
    if ($('#ed-accepted')) draft.acceptedText = $('#ed-accepted').value;
    if ($('#ed-svg')) draft.svgText = $('#ed-svg').value;
  }

  function mediaImgHTML(media, alt) {
    const url = customMediaDataUrl(media);
    if (!url) return '';
    return `<img src="${esc(url)}" alt="${esc(alt)}" `
      + 'style="max-width:100%;max-height:320px;display:block;margin:10px auto;border-radius:8px">';
  }

  function previewHTML() {
    const q = draftToQuestion();
    let answerZone = '';
    if (q.type === 'mcq') {
      answerZone = '<div class="choices">' + q.choices.map((c, i) => `
        <div class="choice" aria-hidden="true">
          <span class="letter">${String.fromCharCode(65 + i)}</span>
          <span>${esc(c.label || `Réponse ${i + 1} (vide)`)}</span>
        </div>`).join('') + '</div>';
    } else if (q.type === 'numeric') {
      answerZone = `<p class="muted">Réponse numérique à saisir${q.unit ? ` (en ${esc(q.unit)})` : ''}.</p>`;
    } else {
      answerZone = '<p class="muted">Réponse texte libre à saisir.</p>';
    }
    const correct = q.type === 'mcq'
      ? (q.choices[q.answer] ? q.choices[q.answer].label : '—')
      : q.type === 'numeric'
        ? `${Number.isFinite(q.answer) ? q.answer : '—'}${q.unit ? ` ${q.unit}` : ''}`
        : (q.accepted.join(' / ') || '—');
    const layout = QUESTION_LAYOUTS.find((l) => l.id === layoutForQuestion(q));
    return `
    <section class="${esc(layoutClass(q))}">
      <p class="question-prompt">${esc(q.prompt || 'Énoncé de la question…')}</p>
      ${mediaImgHTML(q.media, 'Illustration de la question')}
      ${answerZone}
      <p class="muted" style="border-top:1px solid var(--line);padding-top:10px">
        <strong>Visible uniquement dans l’éditeur —</strong>
        bonne réponse : ${esc(correct)}<br>
        Explication : ${esc(q.explanation || '—')}<br>
        ${esc(domainName(q.domain))} · ${esc(familyName(q.family))} · ${esc(q.level)} ·
        ${esc(String(q.recommendedSec || '—'))} s recommandées ·
        disposition d’épreuve : ${esc(layout ? layout.name : 'Textuelle')}</p>
    </section>`;
  }

  // Étape 45 : prévisualisation avant publication, en double largeur
  // simulée (téléphone ≈ 360 px et ordinateur pleine largeur), avec
  // la disposition ergonomique réelle de la question. Rien n'est
  // enregistré ni publié tant que le bouton d'enregistrement n'a pas
  // été utilisé : l'aperçu ne fait que relire le brouillon.
  function previewSectionHTML() {
    return `
      <div class="notice" style="margin:0 0 14px">
        <strong>Prévisualisation avant publication —</strong>
        voici comment la question s’affichera pendant un test, en
        largeur téléphone simulée et en pleine largeur (ordinateur).
        <strong>Rien n’est publié ni enregistré</strong> tant que tu
        n’as pas cliqué sur le bouton d’enregistrement ci-dessous.
      </div>
      <div class="editor-preview-grid">
        <figure class="editor-preview-frame editor-preview-phone">
          <figcaption>Téléphone (largeur simulée ≈ 360 px)</figcaption>
          <div class="editor-preview-screen">${previewHTML()}</div>
        </figure>
        <figure class="editor-preview-frame editor-preview-desktop">
          <figcaption>Ordinateur / tablette (pleine largeur)</figcaption>
          <div class="editor-preview-screen" aria-hidden="true">${previewHTML()}</div>
        </figure>
      </div>`;
  }

  function errorListHTML(title, messages) {
    if (!messages.length) return '';
    return `<div class="notice" role="alert" style="margin:12px 0">
      <strong>${esc(title)}</strong>
      <ul style="margin:8px 0 0;padding-left:1.2em">
        ${messages.map((m) => `<li>${esc(m)}</li>`).join('')}
      </ul></div>`;
  }

  function formHTML() {
    const options = (items, current) => items.map(([value, label]) =>
      `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`).join('');
    const typeSection = draft.type === 'mcq' ? `
      <fieldset style="border:1px solid var(--line);border-radius:var(--radius);padding:12px;margin:14px 0">
        <legend style="font-weight:700;color:var(--navy);padding:0 6px">
          Réponses proposées (2 à 6) — coche la bonne réponse</legend>
        ${draft.choices.map((label, i) => `
          <div style="${ROW_STYLE};margin:8px 0">
            <label style="display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer">
              <input type="radio" name="ed-correct" value="${i}"${draft.answer === i ? ' checked' : ''}
                style="width:24px;height:24px" aria-label="Bonne réponse : choix ${i + 1}">
              <strong>${String.fromCharCode(65 + i)}</strong>
            </label>
            <input type="text" class="ed-choice" value="${esc(label)}" maxlength="300"
              placeholder="Réponse ${i + 1}" aria-label="Texte de la réponse ${i + 1}"
              style="flex:1;min-width:160px">
            <button type="button" class="btn small secondary ed-remove-choice" data-index="${i}"
              ${draft.choices.length <= 2 ? 'disabled' : ''}>Retirer</button>
          </div>`).join('')}
        <button type="button" class="btn small secondary" id="ed-add-choice"
          ${draft.choices.length >= 6 ? 'disabled' : ''}>+ Ajouter une réponse</button>
      </fieldset>`
      : draft.type === 'numeric' ? `
      <div class="grid grid-3">
        <label class="field"><span>Bonne réponse (nombre)</span>
          <input type="text" inputmode="decimal" id="ed-numeric" value="${esc(draft.numericAnswer)}"
            placeholder="Ex. : 1250"></label>
        <label class="field"><span>Tolérance (optionnel)</span>
          <input type="text" inputmode="decimal" id="ed-tolerance" value="${esc(draft.tolerance)}"
            placeholder="Ex. : 0,5"></label>
        <label class="field"><span>Unité (optionnel)</span>
          <input type="text" id="ed-unit" value="${esc(draft.unit)}" maxlength="20"
            placeholder="Ex. : gourdes"></label>
      </div>`
      : `
      <label class="field"><span>Réponses acceptées (une par ligne)</span>
        <textarea id="ed-accepted" style="${TEXTAREA_STYLE}"
          placeholder="Une réponse acceptée par ligne, ex. :&#10;Port-au-Prince&#10;Port au Prince">${esc(draft.acceptedText)}</textarea></label>`;

    return `
    <section class="card" id="ed-form-card" style="margin-top:16px">
      <h2 style="margin-top:0">${editingId ? 'Modifier la question' : 'Nouvelle question personnalisée'}</h2>
      ${errorListHTML('À corriger avant enregistrement :', formErrors)}
      <label class="field"><span>Énoncé (5 à 1000 caractères)</span>
        <textarea id="ed-prompt" maxlength="1000" style="${TEXTAREA_STYLE}"
          placeholder="Ex. : Manouchka achète 3 mangues à 50 gourdes pièce et paie avec 500 gourdes. Combien lui rend-on ?">${esc(draft.prompt)}</textarea></label>
      <div class="grid grid-3">
        <label class="field"><span>Type</span>
          <select id="ed-type">${options(Object.entries(TYPE_LABELS), draft.type)}</select></label>
        <label class="field"><span>Domaine cognitif</span>
          <select id="ed-domain">${options(DOMAINS.map((d) => [d.id, d.name]), draft.domain)}</select></label>
        <label class="field"><span>Famille de tests</span>
          <select id="ed-family">${options(FAMILIES.map((f) => [f.id, f.name]), draft.family)}</select></label>
        <label class="field"><span>Difficulté</span>
          <select id="ed-level">${options(LEVELS.map((l) => [l, l]), draft.level)}</select></label>
        <label class="field"><span>Sous-catégorie (optionnel)</span>
          <input type="text" id="ed-subcategory" value="${esc(draft.subcategory)}" maxlength="60"
            placeholder="Personnalisée"></label>
        <label class="field"><span>Durée recommandée (secondes, 5 à 600)</span>
          <input type="number" id="ed-sec" min="5" max="600" step="1"
            value="${esc(String(draft.recommendedSec))}"></label>
      </div>
      ${typeSection}
      <label class="field"><span>Explication (obligatoire, 10 caractères minimum)</span>
        <textarea id="ed-explanation" maxlength="4000" style="${TEXTAREA_STYLE}"
          placeholder="Pourquoi cette réponse est la bonne : elle s’affiche après la réponse pour apprendre.">${esc(draft.explanation)}</textarea></label>

      <fieldset style="border:1px solid var(--line);border-radius:var(--radius);padding:12px;margin:14px 0">
        <legend style="font-weight:700;color:var(--navy);padding:0 6px">Illustration (optionnel)</legend>
        ${errorListHTML('Illustration :', mediaMessages)}
        ${draft.media ? `
          ${mediaImgHTML(draft.media, 'Aperçu de l’illustration choisie')}
          <p class="muted">Illustration actuelle : ${draft.media.kind === 'svg' ? 'SVG assaini' : 'image'}.
            <button type="button" class="btn small secondary" id="ed-remove-media">Retirer l’illustration</button></p>`
          : '<p class="muted">Aucune illustration pour le moment.</p>'}
        <label class="field"><span>Image depuis l’appareil (png, jpeg, webp ou gif — ${Math.round(MAX_IMAGE_BYTES / 1024)} Ko maximum)</span>
          <input type="file" id="ed-image-file" accept="image/png,image/jpeg,image/webp,image/gif"
            style="${FILE_STYLE}"></label>
        <label class="field"><span>Ou code SVG collé (${Math.round(MAX_SVG_BYTES / 1024)} Ko maximum, assaini strictement : scripts, liens externes et événements retirés)</span>
          <textarea id="ed-svg" style="${TEXTAREA_STYLE};font-family:monospace;font-size:.85em"
            placeholder="&lt;svg viewBox=&quot;0 0 100 100&quot;&gt;…&lt;/svg&gt;">${esc(draft.svgText)}</textarea></label>
        <div style="${ROW_STYLE}">
          <button type="button" class="btn small secondary" id="ed-apply-svg">Assainir et utiliser ce SVG</button>
          <label style="display:flex;align-items:center;gap:8px;min-height:44px">
            <span>ou fichier .svg :</span>
            <input type="file" id="ed-svg-file" accept=".svg,image/svg+xml" style="min-height:44px">
          </label>
        </div>
      </fieldset>

      <h3>Prévisualisation avant publication (aperçu fidèle, comme pendant un test)</h3>
      <div class="card" id="ed-preview" style="background:var(--surface-soft)">${previewSectionHTML()}</div>

      <p style="${ROW_STYLE};margin-top:16px">
        <button type="button" class="btn" id="ed-save">
          ${editingId ? 'Enregistrer les modifications' : 'Ajouter la question'}</button>
        ${editingId ? '<button type="button" class="btn secondary" id="ed-cancel">Annuler la modification</button>' : ''}
      </p>
    </section>`;
  }

  function listHTML(store) {
    if (!store.questions.length) {
      return `<section class="card empty" style="margin-top:16px">
        <h2 style="margin-top:0">Tes questions personnalisées</h2>
        <p class="muted">Aucune pour le moment. Crée la première avec le formulaire ci-dessous,
        ou importe un fichier JSON exporté depuis NOETIQ.</p></section>`;
    }
    return `<section class="card" style="margin-top:16px">
      <h2 style="margin-top:0">Tes questions personnalisées (${store.questions.length} / ${MAX_CUSTOM_QUESTIONS})</h2>
      ${store.questions.map((q) => `
        <article style="border-top:1px solid var(--line);padding:14px 0">
          <p style="margin:0 0 6px"><strong>${esc(q.prompt)}</strong></p>
          <p class="meta-row" style="margin:0 0 8px">
            <span class="badge">${esc(TYPE_LABELS[q.type] || q.type)}</span>
            <span class="badge">${esc(domainName(q.domain))}</span>
            <span class="badge">${esc(q.level)}</span>
            ${q.media ? `<span class="badge">${q.media.kind === 'svg' ? 'SVG' : 'Image'}</span>` : ''}
          </p>
          ${q.media ? mediaImgHTML(q.media, 'Illustration de la question') : ''}
          <p style="${ROW_STYLE};margin:0">
            <button type="button" class="btn small secondary ed-edit" data-id="${esc(q.id)}">Modifier</button>
            ${confirmDeleteId === q.id ? `
              <button type="button" class="btn small danger ed-delete-confirm" data-id="${esc(q.id)}">
                Confirmer la suppression définitive</button>
              <button type="button" class="btn small secondary ed-delete-cancel">Garder</button>`
              : `<button type="button" class="btn small secondary ed-delete" data-id="${esc(q.id)}">Supprimer</button>`}
          </p>
        </article>`).join('')}
    </section>`;
  }

  function render() {
    const store = loadCustomStore();
    container.innerHTML = `
      <h1>Éditeur d’exercices</h1>
      <p class="lead">Crée tes propres exercices (énoncé, réponses, explication,
      illustration éventuelle), puis choisis de les inclure ou non dans les
      évaluations. Tout reste sur cet appareil.</p>
      <div class="notice"><strong>Important :</strong> les questions officielles
      de NOETIQ et tes résultats historiques ne sont pas modifiables ici — cet
      éditeur ne touche qu’à tes questions personnalisées. Elles ne changent
      ni les normes ni l’indice expérimental (qui n’est pas un QI).</div>

      <section class="card" style="margin-top:16px">
        <label class="switch-row" for="ed-include">
          <span><strong>Inclure dans les évaluations</strong><br>
          <span class="muted">Tes questions pourront alors apparaître pendant les
          tests et évaluations.</span></span>
          <input type="checkbox" id="ed-include"${store.includeInEvaluations ? ' checked' : ''}>
        </label>
        <p class="muted" style="margin-bottom:0"><strong>Avertissement comparabilité :</strong>
        avec des questions personnalisées, deux passations ne contiennent plus
        exactement les mêmes exercices : les scores (indice expérimental 0-100)
        ne sont plus strictement comparables entre elles, ni avec ceux obtenus
        sans questions personnalisées.</p>
      </section>

      <section class="card" style="margin-top:16px">
        <h2 style="margin-top:0">Importer / exporter (JSON)</h2>
        <p class="muted">Exporte tes ${store.questions.length} question(s) dans un fichier
        JSON, ou importe un fichier exporté depuis NOETIQ
        (${Math.round(MAX_IMPORT_BYTES / (1024 * 1024))} Mo maximum). En cas
        d’identifiant déjà utilisé, un nouvel identifiant est généré : aucune
        question existante n’est écrasée.</p>
        ${importReport ? errorListHTML(importReport.title, importReport.messages) : ''}
        <div style="${ROW_STYLE}">
          <button type="button" class="btn secondary" id="ed-export"
            ${store.questions.length ? '' : 'disabled'}>Exporter en JSON</button>
          <label style="display:flex;align-items:center;gap:8px;min-height:44px">
            <span>Importer un fichier :</span>
            <input type="file" id="ed-import-file" accept=".json,application/json" style="min-height:44px">
          </label>
        </div>
      </section>

      ${listHTML(store)}
      ${formHTML()}`;
    bind(store);
  }

  function refreshPreview() {
    readForm();
    const el = $('#ed-preview');
    if (el) el.innerHTML = previewSectionHTML();
  }

  function applySvgText(text) {
    const res = sanitizeSvg(text);
    mediaMessages = res.errors;
    if (res.ok) {
      draft.media = { kind: 'svg', svg: res.svg };
      draft.svgText = res.svg;
      if (!mediaMessages.length) mediaMessages = ['SVG accepté tel quel.'];
      else mediaMessages = [...mediaMessages, 'Le SVG nettoyé ci-dessus est celui qui sera enregistré.'];
      toast('SVG assaini et ajouté à la question.');
    } else {
      toast('SVG refusé : voir les erreurs affichées.');
    }
    render();
  }

  function readFileText(file, onText, onError) {
    if (file && typeof file.text === 'function') {
      file.text().then(onText, onError);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onText(String(reader.result || ''));
    reader.onerror = onError;
    reader.readAsText(file);
  }

  function bind(store) {
    $('#ed-include').addEventListener('change', (e) => {
      if (setIncludeCustomInEvaluations(e.target.checked)) {
        toast(e.target.checked
          ? 'Questions personnalisées incluses dans les évaluations.'
          : 'Questions personnalisées retirées des évaluations.');
      } else {
        e.target.checked = !e.target.checked;
        toast('Échec d’enregistrement : stockage plein ou bloqué.');
      }
    });

    $('#ed-export').addEventListener('click', () => {
      const blob = new Blob(
        [JSON.stringify(exportCustomQuestions(loadCustomStore().questions), null, 2)],
        { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'noetiq-questions-personnalisees.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Export JSON téléchargé.');
    });

    $('#ed-import-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (file.size > MAX_IMPORT_BYTES) {
        importReport = {
          title: 'Import refusé :',
          messages: [`Fichier trop volumineux : ${Math.round(MAX_IMPORT_BYTES / (1024 * 1024))} Mo maximum.`],
        };
        render();
        return;
      }
      readFileText(file, (text) => {
        const current = loadCustomStore();
        const res = parseCustomImport(text, {
          existingIds: new Set(current.questions.map((q) => q.id)),
          officialIds,
        });
        const messages = [...res.warnings, ...res.errors];
        if (res.ok) {
          current.questions.push(...res.questions);
          if (saveCustomStore(current)) {
            messages.unshift(`${res.questions.length} question(s) importée(s)` +
              `${res.skipped ? `, ${res.skipped} ignorée(s)` : ''}` +
              `${res.regenerated.length ? `, ${res.regenerated.length} identifiant(s) régénéré(s)` : ''}.`);
            importReport = { title: 'Résultat de l’import :', messages };
            toast('Import terminé.');
          } else {
            importReport = {
              title: 'Import non enregistré :',
              messages: ['Échec d’enregistrement : stockage plein ou bloqué sur cet appareil.'],
            };
          }
        } else {
          importReport = { title: 'Import refusé :', messages };
        }
        render();
      }, () => {
        importReport = { title: 'Import refusé :', messages: ['Lecture du fichier impossible.'] };
        render();
      });
    });

    $$('.ed-edit').forEach((btn) => btn.addEventListener('click', () => {
      const q = store.questions.find((x) => x.id === btn.dataset.id);
      if (!q) return;
      editingId = q.id;
      draft = draftFromQuestion(q);
      formErrors = [];
      mediaMessages = [];
      confirmDeleteId = null;
      render();
      const card = $('#ed-form-card');
      if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth' });
    }));

    $$('.ed-delete').forEach((btn) => btn.addEventListener('click', () => {
      confirmDeleteId = btn.dataset.id;
      render();
    }));
    const cancelDelete = $('.ed-delete-cancel');
    if (cancelDelete) cancelDelete.addEventListener('click', () => {
      confirmDeleteId = null;
      render();
    });
    const confirmDelete = $('.ed-delete-confirm');
    if (confirmDelete) confirmDelete.addEventListener('click', () => {
      const id = confirmDelete.dataset.id;
      if (deleteCustomQuestion(id)) {
        toast('Question personnalisée supprimée.');
        if (editingId === id) { editingId = null; draft = blankDraft(); }
      } else {
        toast('Suppression impossible : stockage plein ou bloqué.');
      }
      confirmDeleteId = null;
      render();
    });

    // Aperçu en direct + sections dépendantes du type.
    ['#ed-prompt', '#ed-explanation', '#ed-subcategory', '#ed-sec',
      '#ed-numeric', '#ed-tolerance', '#ed-unit', '#ed-accepted',
    ].forEach((sel) => {
      const el = $(sel);
      if (el) el.addEventListener('input', refreshPreview);
    });
    $$('.ed-choice').forEach((el) => el.addEventListener('input', refreshPreview));
    $$('input[name="ed-correct"]').forEach((el) =>
      el.addEventListener('change', refreshPreview));
    ['#ed-domain', '#ed-family', '#ed-level'].forEach((sel) => {
      const el = $(sel);
      if (el) el.addEventListener('change', refreshPreview);
    });
    $('#ed-type').addEventListener('change', () => { readForm(); render(); });

    const addChoice = $('#ed-add-choice');
    if (addChoice) addChoice.addEventListener('click', () => {
      readForm();
      if (draft.choices.length < 6) draft.choices.push('');
      render();
    });
    $$('.ed-remove-choice').forEach((btn) => btn.addEventListener('click', () => {
      readForm();
      const idx = Number(btn.dataset.index);
      if (draft.choices.length > 2) {
        draft.choices.splice(idx, 1);
        if (draft.answer === idx) draft.answer = 0;
        else if (draft.answer > idx) draft.answer -= 1;
      }
      render();
    }));

    const removeMedia = $('#ed-remove-media');
    if (removeMedia) removeMedia.addEventListener('click', () => {
      readForm();
      draft.media = null;
      draft.svgText = '';
      mediaMessages = [];
      render();
    });

    $('#ed-image-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      readForm();
      if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
        mediaMessages = ['Image refusée : png, jpeg, webp ou gif uniquement (pas de SVG ici, utilise la zone SVG).'];
        render();
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        mediaMessages = [`Image trop volumineuse : ${Math.round(MAX_IMAGE_BYTES / 1024)} Ko maximum ` +
          `(ce fichier fait ${Math.round(file.size / 1024)} Ko). Réduis-la avant de réessayer.`];
        render();
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        draft.media = { kind: 'image', dataUrl: String(reader.result || '') };
        const { valid, errors } = validateCustomQuestion(
          { ...draftToQuestion(), id: 'custom-sonde', prompt: 'Sonde média',
            explanation: 'Sonde de validation du média.', recommendedSec: 45,
            type: 'text', accepted: ['sonde'] });
        if (valid) {
          mediaMessages = ['Image ajoutée à la question.'];
          toast('Image ajoutée.');
        } else {
          draft.media = null;
          mediaMessages = errors;
          toast('Image refusée : voir les erreurs affichées.');
        }
        render();
      };
      reader.onerror = () => {
        mediaMessages = ['Lecture de l’image impossible.'];
        render();
      };
      reader.readAsDataURL(file);
    });

    $('#ed-apply-svg').addEventListener('click', () => {
      readForm();
      applySvgText(draft.svgText);
    });
    $('#ed-svg-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      readForm();
      if (file.size > MAX_SVG_BYTES) {
        mediaMessages = [`Fichier SVG trop volumineux : ${Math.round(MAX_SVG_BYTES / 1024)} Ko maximum.`];
        render();
        return;
      }
      readFileText(file, (text) => applySvgText(text), () => {
        mediaMessages = ['Lecture du fichier SVG impossible.'];
        render();
      });
    });

    const cancel = $('#ed-cancel');
    if (cancel) cancel.addEventListener('click', () => {
      editingId = null;
      draft = blankDraft();
      formErrors = [];
      mediaMessages = [];
      render();
    });

    $('#ed-save').addEventListener('click', () => {
      readForm();
      if (!draft.id) draft.id = newCustomId();
      const q = draftToQuestion();
      const current = loadCustomStore();
      const existingIds = new Set(
        current.questions.map((x) => x.id).filter((id) => id !== q.id));
      const { valid, errors } = validateCustomQuestion(q, { existingIds, officialIds });
      if (!valid) {
        formErrors = errors;
        render();
        toast('Question non enregistrée : corrige les erreurs listées.');
        return;
      }
      const res = upsertCustomQuestion(q, { officialIds });
      if (!res.ok) {
        formErrors = res.errors;
        render();
        return;
      }
      toast(editingId ? 'Question modifiée.' : 'Question personnalisée ajoutée.');
      editingId = null;
      draft = blankDraft();
      formErrors = [];
      mediaMessages = [];
      importReport = null;
      render();
    });
  }

  render();
}
