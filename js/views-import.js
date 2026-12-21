// Étape 53 — Vue « Importer un questionnaire » (route #/importer,
// et #/importer/<id> depuis « Tests authentiques », étape 55 :
// ouverture directe de la présentation/passation du questionnaire
// validé ; familiarisation par questions d'exemple non notées si le
// questionnaire en déclare, sinon écran de consignes).
//
// Questionnaires que l'utilisateur possède ou est autorisé à
// utiliser : import JSON/CSV strict, PDF/DOCX best-effort honnête,
// images comme illustrations (pas d'OCR), aperçu, correction
// manuelle, validation avant publication locale (brouillon → validé),
// passation dédiée simple (une question à la fois, progression,
// chronomètre, sauvegarde/reprise), résultats selon l'étape 54
// (brut/pondéré toujours ; QI uniquement par table normative
// importée complète, sinon refus expliqué).
//
// Stockage local uniquement, jamais synchronisé (dit dans l'UI).
// Étiquette visible « questionnaire importé par l'utilisateur »,
// distincte des exercices NOETIQ. Tout texte passe par esc().

import { esc, icon, toast, tabsHTML, bindTabs } from './ui.js';
import {
  IMPORTED_LABEL, JSON_SCHEMA_EXAMPLE, CSV_COLUMNS, CSV_EXAMPLE,
  SYNTHETIC_TABLE_EXAMPLE, MAX_IMPORT_FILE_BYTES, MAX_IMAGE_BYTES,
  parseQuestionnaireJSON, parseQuestionnaireCSV, parseExtractedText,
  extractDocxText, extractPdfText, validateQuestionnaire, canPublish,
  validateImageDataUrl, loadImportedStore, upsertImportedQuestionnaire,
  deleteImportedQuestionnaire, setImportedStatus, saveImportedSession,
  recordImportedResult, newImportedId,
} from './questionnaire-import.js';
import {
  computeImportedScores, convertWithImportedTable, SCORE_LEVELS,
} from './scoring-engine.js';

const TEXTAREA_STYLE = 'width:100%;min-height:88px;padding:12px 14px;border:2px solid var(--line);'
  + 'border-radius:var(--radius);font:inherit;background:var(--input-bg);color:var(--ink);box-sizing:border-box';
const PRE_STYLE = 'white-space:pre-wrap;word-break:break-word;background:var(--input-bg);'
  + 'border:2px solid var(--line);border-radius:var(--radius);padding:12px;overflow:auto';

function formatBytes(size) {
  if (typeof size !== 'number' || !Number.isFinite(size)) return 'taille inconnue';
  if (size < 1024) return `${size} o`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} Ko`;
  return `${(size / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

function issuesHTML(issues) {
  if (!issues || !issues.length) return '';
  const blocking = issues.filter((i) => i.severity === 'bloquant');
  const warnings = issues.filter((i) => i.severity !== 'bloquant');
  const list = (items, title) => items.length ? `
    <h3>${esc(title)} (${items.length})</h3>
    <ul>${items.map((i) => `<li>${i.path ? `<code>${esc(i.path)}</code> — ` : ''}${esc(i.message)}</li>`).join('')}</ul>` : '';
  return `<div class="notice" role="status">
    ${list(blocking, 'À corriger avant publication locale')}
    ${list(warnings, 'Avertissements (non bloquants)')}
  </div>`;
}

function rightsWarningHTML() {
  return `<div class="notice"><strong>Droits d’auteur — à lire avant tout import.</strong>
  N’importe que des documents que tu possèdes ou que tu es autorisé à
  utiliser (tes propres questionnaires, documents sous licence libre,
  ou autorisation écrite du titulaire). Les tests protégés (WAIS, WISC,
  Raven, Mensa, ICAR…) ne doivent pas être copiés ici sans licence :
  NOETIQ ne vérifie pas tes droits, la responsabilité t’incombe. La
  source et la licence/droits déclarés sont obligatoires et conservés
  avec le questionnaire. Tout reste <strong>local à cet appareil</strong> :
  les questionnaires importés ne sont pas synchronisés avec ton compte.</div>`;
}

export function viewImport(container, ctx = {}) {
  let screen = 'liste'; // liste | editeur | intro | passation | resultat
  let draft = null; // questionnaire en cours d'édition
  let draftIssues = [];
  let importIssues = [];
  let confirmDeleteId = null;
  let play = null; // { questionnaire, index, answers, ageYears, startedAt, elapsedSec }
  let lastResult = null; // { questionnaire, scores, conversion, answers }
  let timerId = null;

  const $ = (sel) => container.querySelector(sel);
  const $$ = (sel) => [...container.querySelectorAll(sel)];

  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }

  /* ---------------- Liste + import + formats ---------------- */

  function questionnaireCard(q, store) {
    const results = store.results.filter((r) => r.questionnaireId === q.id);
    const last = results[0];
    const session = store.session && store.session.questionnaireId === q.id
      ? store.session : null;
    const meta = q.metadata;
    return `<article class="card">
      <div class="meta-row" style="margin-bottom:10px">
        <span class="badge warn">${esc(IMPORTED_LABEL)}</span>
        <span class="badge ${q.status === 'valide' ? 'ok' : 'bad'}">${q.status === 'valide' ? 'Validé (publication locale)' : 'Brouillon'}</span>
        ${q.normativeTable ? '<span class="badge">Table normative jointe</span>' : '<span class="badge">Sans table normative : pas de QI</span>'}
      </div>
      <h3 style="margin-top:0">${esc(meta.name || '(sans nom — à compléter)')}</h3>
      <p style="margin:6px 0"><strong>Auteur / organisme :</strong> ${esc(meta.author || 'non renseigné')}
      · <strong>Version :</strong> ${esc(meta.version || 'non renseignée')}
      · <strong>Questions :</strong> ${q.questions.length}
      ${meta.durationMin ? `· <strong>Durée annoncée :</strong> ${esc(meta.durationMin)} min` : ''}</p>
      <p style="margin:6px 0"><strong>Source déclarée :</strong> ${esc(meta.source || 'non renseignée')}<br>
      <strong>Licence / droits déclarés :</strong> ${esc(meta.licence || 'non renseignés')}</p>
      ${q.originalDocument && q.originalDocument.fileName ? `<p class="muted" style="margin:6px 0">Document original : ${esc(q.originalDocument.fileName)}
        (${esc(formatBytes(q.originalDocument.size))}, importé le ${esc((q.originalDocument.importedAt || '').slice(0, 10))}) —
        ${q.originalDocument.storedContent ? 'contenu texte conservé localement' : 'référence seule conservée (contenu non stocké)'}.</p>` : ''}
      ${session ? `<p class="notice">Passation en cours sauvegardée (question ${session.index + 1}/${q.questions.length}) : tu peux la reprendre.</p>` : ''}
      ${last ? `<p class="muted" style="margin:6px 0">Dernière passation : ${esc((last.date || '').slice(0, 10))} —
        score brut ${esc(last.scores?.correct ?? '?')}/${esc(last.scores?.total ?? '?')}
        ${last.conversion && last.conversion.ok ? `· QI selon table importée : ${esc(last.conversion.iq)}` : '· aucun QI (pas de table complète)'}.</p>` : ''}
      <p style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:0">
        <button type="button" class="btn small" data-edit="${esc(q.id)}">Aperçu / corriger</button>
        ${q.status === 'valide'
          ? `<button type="button" class="btn small secondary" data-play="${esc(q.id)}">${session ? 'Reprendre la passation' : 'Passer le questionnaire'}</button>`
          : `<button type="button" class="btn small secondary" data-validate="${esc(q.id)}">Valider (publication locale)</button>`}
        ${q.status === 'valide' ? `<button type="button" class="btn small secondary" data-unvalidate="${esc(q.id)}">Repasser en brouillon</button>` : ''}
        ${confirmDeleteId === q.id
          ? `<button type="button" class="btn small" data-delete-confirm="${esc(q.id)}">Confirmer la suppression</button>`
          : `<button type="button" class="btn small secondary" data-delete="${esc(q.id)}">Supprimer</button>`}
      </p>
    </article>`;
  }

  function listPanel(store) {
    if (!store.questionnaires.length) {
      return `<div class="card empty"><p>Aucun questionnaire importé sur cet appareil pour l’instant.</p>
      <p class="muted">Utilise l’onglet « Importer » : JSON et CSV sont analysés strictement,
      PDF et DOCX en extraction best-effort, ou crée un questionnaire manuellement.</p></div>`;
    }
    return `<div class="grid grid-2">${store.questionnaires.map((q) => questionnaireCard(q, store)).join('')}</div>
    <p class="muted">Stockage local uniquement : ces questionnaires, leurs résultats et la
    passation en cours vivent sur cet appareil et ne sont pas synchronisés avec ton compte
    (le format de synchronisation existant ne les couvre pas, pour ne pas risquer de casser
    les comptes). « Tout effacer » dans la Gestion des données les supprime aussi.</p>`;
  }

  function importPanel() {
    return `
    ${rightsWarningHTML()}
    ${issuesHTML(importIssues)}
    <div class="card">
      <h3 style="margin-top:0">1. Déclare tes droits</h3>
      <label style="display:flex;gap:10px;align-items:flex-start">
        <input type="checkbox" id="imp-rights" style="width:22px;height:22px;margin-top:2px">
        <span>Je possède ce document ou je suis autorisé à l’utiliser, et je déclarerai sa
        source et sa licence/droits dans les métadonnées (obligatoires avant validation).</span>
      </label>
    </div>
    <div class="card">
      <h3 style="margin-top:0">2. Choisis un fichier</h3>
      <p><strong>JSON / CSV</strong> : analyse et validation strictes, erreurs précises.
      <strong>DOCX</strong> : extraction du texte des paragraphes (best-effort).
      <strong>PDF</strong> : extraction simple des chaînes texte (best-effort, aucun OCR :
      un PDF scanné ne donnera aucun texte). <strong>Image</strong> (PNG/JPEG/WebP/GIF,
      ${Math.round(MAX_IMAGE_BYTES / 1024)} Ko max) : illustration rattachée à une question,
      sans OCR. Taille maximale du fichier : ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} Mo.
      Après import : aperçu, données manquantes signalées, correction manuelle, puis
      validation avant publication locale.</p>
      <label class="field"><span>Fichier à importer (.json, .csv, .pdf, .docx, image)</span>
        <input type="file" id="imp-file" accept=".json,.csv,.pdf,.docx,image/png,image/jpeg,image/webp,image/gif,application/json,text/csv,application/pdf"></label>
      <p class="muted" id="imp-file-status" role="status"></p>
    </div>
    <div class="card">
      <h3 style="margin-top:0">Ou colle un contenu JSON / CSV</h3>
      <label class="field"><span>Format du contenu collé</span>
        <select id="imp-paste-format">
          <option value="json">JSON</option>
          <option value="csv">CSV</option>
        </select></label>
      <label class="field"><span>Contenu</span>
        <textarea id="imp-paste" style="${TEXTAREA_STYLE};min-height:160px" placeholder="Colle ici le JSON ou le CSV de ton questionnaire…"></textarea></label>
      <p><button type="button" class="btn" id="imp-paste-btn">Analyser le contenu collé</button></p>
    </div>
    <div class="card">
      <h3 style="margin-top:0">Ou crée un questionnaire manuellement</h3>
      <p class="muted">Saisie guidée : métadonnées (source et droits obligatoires), questions,
      choix, bonnes réponses, barème, table normative optionnelle. C’est aussi la voie fiable
      quand un PDF/DOCX ne donne pas de texte exploitable.</p>
      <p><button type="button" class="btn secondary" id="imp-manual">Créer manuellement</button></p>
    </div>`;
  }

  function formatsPanel() {
    return `
    <p class="lead">Formats acceptés, documentés ici même. Rien n’est inventé à ta place :
    une réponse, un barème ou une table manquants sont signalés et bloquent la publication
    locale tant qu’ils ne sont pas complétés.</p>
    <div class="card">
      <h3 style="margin-top:0">JSON (recommandé, seul format avec table normative)</h3>
      <p>Métadonnées obligatoires : <code>name</code>, <code>author</code>, <code>version</code>,
      <code>source</code>, <code>licence</code> (droits). Optionnelles : <code>ageMin</code>,
      <code>ageMax</code>, <code>durationMin</code>, <code>instructions</code>, <code>language</code>.
      Chaque question : <code>prompt</code> (énoncé), <code>choices</code> (au moins 2),
      <code>answer</code> (index à partir de 0, ou texte exact du bon choix),
      <code>explanation</code>, <code>domain</code>, <code>points</code> optionnel,
      <code>image</code> optionnelle (data URL PNG/JPEG/WebP/GIF, ${Math.round(MAX_IMAGE_BYTES / 1024)} Ko max).
      Barème : <code>scoring.pointsPerCorrect</code>, <code>pointsPerWrong</code>,
      <code>pointsPerBlank</code>. Familiarisation optionnelle :
      <code>practiceQuestions</code> (questions d’exemple au même format,
      présentées avant la passation, jamais notées ni comptées ; sans
      elles, l’écran de consignes sert de familiarisation).</p>
      <pre style="${PRE_STYLE}">${esc(JSON.stringify(JSON_SCHEMA_EXAMPLE, null, 2))}</pre>
      <h3>Table normative optionnelle (<code>normativeTable</code>)</h3>
      <p>Uniquement une table <strong>officielle autorisée</strong> que tu es en droit d’utiliser,
      correspondant à la <strong>version</strong> du questionnaire. Champs indispensables :
      <code>version</code>, <code>source</code>, <code>normativePopulation</code> (population
      d’étalonnage), <code>conversionDescription</code>, <code>scoreBasis</code>
      (<code>"brut"</code> ou <code>"pondere"</code>), <code>iqScale</code> {<code>mean</code>,
      <code>sd</code>}, et <code>ageBrackets</code> : tranches {<code>id</code>, <code>label</code>,
      <code>minAge</code>, <code>maxAge</code>, <code>rows</code>}. Chaque ligne :
      <code>rawMin</code>, <code>rawMax</code>, <code>iq</code>, et si la table les fournit
      <code>percentile</code>, <code>standardized</code>, <code>ciLow</code>/<code>ciHigh</code>.
      Indices par domaine optionnels : <code>domainRows</code> {domaine: lignes avec
      <code>index</code>}. Intervalle de confiance : bornes par ligne, ou
      <code>sem</code> + <code>confidenceLevel</code> (90/95/99) fournis par la table.
      Hors bornes : refus, sauf <code>outOfRange: "borne-documentee"</code> déclaré par la table.
      Sans table complète : score brut et pondéré seulement, aucun QI, aucune formule de remplacement.</p>
      <p><strong>Exemple de forme — table synthétique de démonstration, aucune vraie norme :</strong></p>
      <pre style="${PRE_STYLE}">${esc(JSON.stringify(SYNTHETIC_TABLE_EXAMPLE, null, 2))}</pre>
    </div>
    <div class="card">
      <h3 style="margin-top:0">CSV (questions et barème, sans table normative)</h3>
      <p>Colonnes : ${CSV_COLUMNS.map((c) => `<code>${esc(c)}</code>`).join(' · ')}
      (choix3, choix4 et suivants optionnels, jusqu’à choix8 ; délimiteur <code>;</code> ou
      <code>,</code> détecté ; guillemets acceptés). <code>reponse</code> = numéro du choix
      <strong>à partir de 1</strong>, ou texte exact du bon choix. Métadonnées en lignes
      <code># cle=valeur</code> avant l’en-tête : <code>nom</code>, <code>auteur</code>,
      <code>version</code>, <code>source</code>, <code>licence</code>, <code>duree_min</code>,
      <code>age_min</code>, <code>age_max</code>, <code>consignes</code>,
      <code>points_bonne</code>, <code>points_fausse</code>, <code>points_blanc</code>.
      Erreurs signalées ligne par ligne. Sans table normative : aucun QI possible depuis un CSV.</p>
      <pre style="${PRE_STYLE}">${esc(CSV_EXAMPLE)}</pre>
    </div>
    <div class="card">
      <h3 style="margin-top:0">PDF, DOCX, images : limites honnêtes</h3>
      <ul>
        <li><strong>DOCX</strong> : texte des paragraphes extrait localement (zip + XML).
        Images, tableaux complexes et mise en forme non repris.</li>
        <li><strong>PDF</strong> : chaînes texte des flux extraites simplement (décompression
        Flate si possible). PDF scanné = aucun texte ; <strong>aucun OCR</strong> n’est prétendu.
        Ordre de lecture et accents parfois approximatifs.</li>
        <li><strong>Images</strong> : illustrations rattachées à une question (data URL bornée),
        jamais lues automatiquement.</li>
        <li>Dans tous les cas : aperçu, correction manuelle question par question, données
        manquantes signalées, validation avant publication locale. La référence du document
        original (nom, taille, date) est conservée ; son contenu texte seulement s’il est
        raisonnablement petit, sinon référence seule.</li>
      </ul>
      <h3>Les niveaux de score (étape 54)</h3>
      ${SCORE_LEVELS.map((l) => `<p style="margin:6px 0"><strong>${esc(l.label)} :</strong> ${esc(l.definition)}</p>`).join('')}
    </div>`;
  }

  function renderList() {
    stopTimer();
    screen = 'liste';
    const store = loadImportedStore();
    container.innerHTML = `
    <h1>${icon('book', 28)} Importer un questionnaire</h1>
    <p class="lead">Importe un questionnaire que tu possèdes ou que tu es autorisé à
    utiliser, corrige-le, valide-le localement, puis passe-le ici. Ces questionnaires sont
    étiquetés « ${esc(IMPORTED_LABEL.toLowerCase())} » et restent distincts des exercices
    NOETIQ : leur score brut et pondéré sont toujours affichés, et un QI n’est calculé que
    si une table normative officielle autorisée complète est importée avec eux — sinon refus
    expliqué, jamais de formule arbitraire.</p>
    ${tabsHTML('import', 'Questionnaires importés', [
      { id: 'mes-questionnaires', label: 'Mes questionnaires', html: listPanel(store) },
      { id: 'importer', label: 'Importer', html: importPanel() },
      { id: 'formats', label: 'Formats JSON / CSV', html: formatsPanel() },
    ])}
    <p style="margin-top:16px;display:flex;flex-wrap:wrap;gap:8px">
      <a class="btn small secondary" href="#/tests-authentiques">Tests authentiques</a>
      <a class="btn small secondary" href="#/comparaison-instruments">Comparer entre instruments</a>
      <a class="btn small secondary" href="#/evaluations-cognitives">Banque de tests et instruments</a>
      <a class="btn small secondary" href="#/editeur">Éditeur d’exercices NOETIQ</a>
      <a class="btn small secondary" href="#/apropos">À propos / outils avancés</a>
    </p>`;
    bindTabs(container);
    bindList(store);
  }

  function bindList(store) {
    $$('[data-edit]').forEach((btn) => btn.addEventListener('click', () => {
      const q = store.questionnaires.find((x) => x.id === btn.dataset.edit);
      if (q) openEditor(JSON.parse(JSON.stringify(q)), []);
    }));
    $$('[data-play]').forEach((btn) => btn.addEventListener('click', () => {
      const q = store.questionnaires.find((x) => x.id === btn.dataset.play);
      if (q) openIntro(q);
    }));
    $$('[data-validate]').forEach((btn) => btn.addEventListener('click', () => {
      const res = setImportedStatus(btn.dataset.validate, 'valide');
      if (res.ok) { toast('Questionnaire validé (publication locale).'); renderList(); }
      else {
        const q = loadImportedStore().questionnaires.find((x) => x.id === btn.dataset.validate);
        toast(res.error || 'Validation impossible.');
        if (q) openEditor(JSON.parse(JSON.stringify(q)), res.issues || []);
      }
    }));
    $$('[data-unvalidate]').forEach((btn) => btn.addEventListener('click', () => {
      setImportedStatus(btn.dataset.unvalidate, 'brouillon');
      toast('Repassé en brouillon.');
      renderList();
    }));
    $$('[data-delete]').forEach((btn) => btn.addEventListener('click', () => {
      confirmDeleteId = btn.dataset.delete;
      renderList();
    }));
    $$('[data-delete-confirm]').forEach((btn) => btn.addEventListener('click', () => {
      deleteImportedQuestionnaire(btn.dataset.deleteConfirm);
      confirmDeleteId = null;
      toast('Questionnaire importé supprimé de cet appareil.');
      renderList();
    }));

    const rightsOk = () => {
      const box = $('#imp-rights');
      if (box && box.checked) return true;
      toast('Coche d’abord la déclaration de droits : n’importe que ce que tu possèdes ou es autorisé à utiliser.');
      return false;
    };
    const fileInput = $('#imp-file');
    if (fileInput) fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      if (!rightsOk()) { fileInput.value = ''; return; }
      await importFile(file);
    });
    const pasteBtn = $('#imp-paste-btn');
    if (pasteBtn) pasteBtn.addEventListener('click', () => {
      if (!rightsOk()) return;
      const format = $('#imp-paste-format').value;
      const text = $('#imp-paste').value;
      const parsed = format === 'csv' ? parseQuestionnaireCSV(text) : parseQuestionnaireJSON(text);
      finishImport(parsed, {
        fileName: `contenu collé (${format.toUpperCase()})`,
        size: text.length, type: format, contentText: text,
      });
    });
    const manualBtn = $('#imp-manual');
    if (manualBtn) manualBtn.addEventListener('click', () => {
      if (!rightsOk()) return;
      const { questionnaire, issues } = validateQuestionnaire({
        format: 'noetiq-questionnaire',
        metadata: {}, scoring: {},
        questions: [{ prompt: '', choices: ['', ''], answer: null, explanation: '', domain: '' }],
      });
      questionnaire.rightsDeclaredAt = new Date().toISOString();
      openEditor(questionnaire, issues);
    });
  }

  function finishImport(parsed, docRef) {
    if (!parsed || !parsed.questionnaire) {
      importIssues = (parsed && parsed.issues) || [];
      renderList();
      toast('Import impossible : voir les erreurs dans l’onglet Importer.');
      return;
    }
    const q = parsed.questionnaire;
    q.rightsDeclaredAt = new Date().toISOString();
    q.originalDocument = {
      fileName: docRef.fileName || '',
      size: docRef.size ?? null,
      type: docRef.type || '',
      importedAt: new Date().toISOString(),
      storedContent: Boolean(docRef.contentText),
      contentText: docRef.contentText || null,
    };
    if (docRef.extractedText) q.extractedText = docRef.extractedText;
    importIssues = [];
    openEditor(q, parsed.issues || []);
    toast('Questionnaire importé en brouillon : relis, complète les manques, puis valide.');
  }

  async function importFile(file) {
    const status = $('#imp-file-status');
    const setStatus = (msg) => { if (status) status.textContent = msg; };
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      importIssues = [{
        severity: 'bloquant', path: '',
        message: `Fichier trop volumineux (${formatBytes(file.size)}, maximum ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} Mo).`,
      }];
      renderList();
      return;
    }
    const name = file.name || 'document';
    const lower = name.toLowerCase();
    try {
      if (lower.endsWith('.json') || file.type === 'application/json') {
        const text = await file.text();
        finishImport(parseQuestionnaireJSON(text), {
          fileName: name, size: file.size, type: file.type || 'json',
          contentText: text.length <= 200 * 1024 ? text : null,
        });
      } else if (lower.endsWith('.csv') || file.type === 'text/csv') {
        const text = await file.text();
        finishImport(parseQuestionnaireCSV(text), {
          fileName: name, size: file.size, type: file.type || 'csv',
          contentText: text.length <= 200 * 1024 ? text : null,
        });
      } else if (lower.endsWith('.docx')) {
        setStatus('Extraction du texte DOCX en cours…');
        const extracted = await extractDocxText(await file.arrayBuffer());
        draftFromExtracted(extracted, name, file);
      } else if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        setStatus('Extraction du texte PDF en cours (best-effort, sans OCR)…');
        const extracted = await extractPdfText(await file.arrayBuffer());
        draftFromExtracted(extracted, name, file);
      } else if (file.type && file.type.startsWith('image/')) {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const check = validateImageDataUrl(dataUrl);
        if (!check.ok) {
          importIssues = [{ severity: 'bloquant', path: '', message: check.error }];
          renderList();
          return;
        }
        const { questionnaire, issues } = validateQuestionnaire({
          format: 'noetiq-questionnaire', metadata: {}, scoring: {},
          questions: [{
            prompt: '', choices: ['', ''], answer: null,
            explanation: '', domain: '', image: dataUrl,
          }],
        });
        finishImport({ questionnaire, issues: [
          { severity: 'avertissement', path: '', message: 'Image importée comme illustration rattachée à la question 1, sans OCR : écris l’énoncé, les choix et la bonne réponse manuellement.' },
          ...issues,
        ] }, { fileName: name, size: file.size, type: file.type });
      } else {
        importIssues = [{
          severity: 'bloquant', path: '',
          message: `Format non reconnu (« ${name} ») : JSON, CSV, PDF, DOCX ou image attendus.`,
        }];
        renderList();
      }
    } catch (err) {
      importIssues = [{
        severity: 'bloquant', path: '',
        message: `Lecture du fichier impossible (${err && err.message ? err.message : 'erreur'}) : réessaie ou utilise la saisie manuelle guidée.`,
      }];
      renderList();
    }
  }

  function draftFromExtracted(extracted, name, file) {
    const parsedText = extracted.text
      ? parseExtractedText(extracted.text)
      : { questions: [], warnings: [] };
    const questions = parsedText.questions.length
      ? parsedText.questions
      : [{ prompt: '', choices: ['', ''], answer: null, explanation: '', domain: '' }];
    const { questionnaire, issues } = validateQuestionnaire({
      format: 'noetiq-questionnaire', metadata: {}, scoring: {}, questions,
    });
    const extra = [];
    if (extracted.error) {
      extra.push({ severity: 'avertissement', path: '', message: extracted.error });
    }
    for (const warning of [...(extracted.warnings || []), ...parsedText.warnings]) {
      extra.push({ severity: 'avertissement', path: '', message });
    }
    finishImport({ questionnaire, issues: [...extra, ...issues] }, {
      fileName: name, size: file.size, type: file.type || '',
      extractedText: extracted.text || null,
    });
  }

  /* ---------------- Éditeur de validation ---------------- */

  function openEditor(questionnaire, issues) {
    stopTimer();
    screen = 'editeur';
    draft = questionnaire;
    draftIssues = issues || [];
    renderEditor();
  }

  function readEditor() {
    if (!draft || !$('#ed-name')) return;
    const val = (sel) => ($(sel) ? $(sel).value : '');
    const num = (sel) => {
      const v = val(sel).trim().replace(',', '.');
      return v === '' ? null : Number(v);
    };
    draft.metadata = {
      name: val('#ed-name').trim(),
      author: val('#ed-author').trim(),
      version: val('#ed-version').trim(),
      source: val('#ed-source').trim(),
      licence: val('#ed-licence').trim(),
      ageMin: num('#ed-age-min'),
      ageMax: num('#ed-age-max'),
      durationMin: num('#ed-duration'),
      instructions: val('#ed-instructions').trim(),
      language: draft.metadata.language || 'fr',
    };
    draft.scoring = {
      pointsPerCorrect: num('#ed-ppc') ?? 1,
      pointsPerWrong: num('#ed-ppw') ?? 0,
      pointsPerBlank: num('#ed-ppb') ?? 0,
    };
    draft.questions = draft.questions.map((q, i) => {
      const choices = $$(`.ed-choice-${i}`).map((input) => input.value);
      const checked = container.querySelector(`input[name="ed-answer-${i}"]:checked`);
      return {
        prompt: val(`#ed-prompt-${i}`).trim(),
        choices: choices.length ? choices : q.choices,
        answer: checked ? Number(checked.value) : null,
        explanation: val(`#ed-expl-${i}`).trim(),
        domain: val(`#ed-domain-${i}`).trim(),
        points: num(`#ed-points-${i}`),
        image: q.image || null,
      };
    });
    const tableText = val('#ed-norm-table').trim();
    draft._normTableText = tableText;
    if (!tableText) {
      draft.normativeTable = null;
    } else {
      try {
        draft.normativeTable = JSON.parse(tableText);
        draft._normTableError = null;
      } catch (err) {
        draft._normTableError = `Table normative : JSON illisible (${err && err.message ? err.message : 'erreur'}). Corrige-la ou vide le champ (sans table : aucun QI).`;
      }
    }
  }

  function saveDraft({ validate = false } = {}) {
    readEditor();
    if (draft._normTableError) {
      draftIssues = [{ severity: 'bloquant', path: 'normativeTable', message: draft._normTableError }];
      renderEditor();
      return null;
    }
    const { _normTableText, _normTableError, ...toSave } = draft;
    void _normTableText; void _normTableError;
    const res = upsertImportedQuestionnaire(toSave);
    if (!res.ok) {
      toast(res.error || 'Enregistrement impossible.');
      draftIssues = res.issues || [];
      renderEditor();
      return null;
    }
    draft = res.questionnaire;
    draftIssues = res.issues || [];
    if (res.error) toast(res.error);
    if (validate) {
      const check = canPublish(draft);
      if (!check.ok) {
        draftIssues = check.issues;
        toast('Publication locale bloquée : champs indispensables manquants ou invalides (voir la liste).');
        renderEditor();
        return draft;
      }
      const statusRes = setImportedStatus(draft.id, 'valide');
      if (statusRes.ok) {
        draft = statusRes.questionnaire;
        toast('Questionnaire validé (publication locale) : il peut être passé.');
      } else {
        toast(statusRes.error || 'Validation impossible.');
      }
    } else {
      toast('Brouillon enregistré sur cet appareil.');
    }
    renderEditor();
    return draft;
  }

  function questionEditorHTML(q, i) {
    const letters = 'ABCDEFGH';
    return `<article class="card">
      <h3 style="margin-top:0">Question ${i + 1}</h3>
      ${q.image && validateImageDataUrl(q.image).ok
        ? `<p><img src="${esc(q.image)}" alt="Illustration de la question ${i + 1}" style="max-width:100%;height:auto;border-radius:var(--radius)"></p>
           <p><button type="button" class="btn small secondary" data-remove-image="${i}">Retirer l’image</button></p>`
        : `<label class="field"><span>Illustration (image, ${Math.round(MAX_IMAGE_BYTES / 1024)} Ko max, sans OCR)</span>
             <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-image-for="${i}"></label>`}
      <label class="field"><span>Énoncé</span>
        <textarea id="ed-prompt-${i}" style="${TEXTAREA_STYLE}">${esc(q.prompt)}</textarea></label>
      ${q.choices.map((choice, j) => `
      <div style="display:flex;gap:8px;align-items:center;margin:6px 0">
        <label style="display:flex;gap:6px;align-items:center;min-height:44px">
          <input type="radio" name="ed-answer-${i}" value="${j}" ${q.answer === j ? 'checked' : ''} style="width:20px;height:20px">
          <span>Bonne réponse ${esc(letters[j] || String(j + 1))}</span>
        </label>
        <input type="text" class="ed-choice-${i}" value="${esc(choice)}" aria-label="Choix ${j + 1} de la question ${i + 1}" style="flex:1;min-height:44px">
        ${q.choices.length > 2 ? `<button type="button" class="btn small secondary" data-remove-choice="${i}:${j}">Retirer</button>` : ''}
      </div>`).join('')}
      <p><button type="button" class="btn small secondary" data-add-choice="${i}">Ajouter un choix</button></p>
      <label class="field"><span>Explication (corrigé)</span>
        <textarea id="ed-expl-${i}" style="${TEXTAREA_STYLE}">${esc(q.explanation)}</textarea></label>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <label class="field" style="flex:1;min-width:160px"><span>Domaine</span>
          <input type="text" id="ed-domain-${i}" value="${esc(q.domain)}"></label>
        <label class="field" style="flex:1;min-width:120px"><span>Points (vide = barème général)</span>
          <input type="number" id="ed-points-${i}" step="any" min="0" value="${q.points ?? ''}"></label>
      </div>
      <p style="margin-bottom:0"><button type="button" class="btn small secondary" data-remove-question="${i}">Supprimer cette question</button></p>
    </article>`;
  }

  function renderEditor() {
    const q = draft;
    const meta = q.metadata;
    const tableText = q._normTableText !== undefined
      ? q._normTableText
      : (q.normativeTable ? JSON.stringify(q.normativeTable, null, 2) : '');
    container.innerHTML = `
    <h1>${icon('edit', 28)} Aperçu et correction</h1>
    <p class="lead"><span class="badge warn">${esc(IMPORTED_LABEL)}</span>
    <span class="badge ${q.status === 'valide' ? 'ok' : 'bad'}">${q.status === 'valide' ? 'Validé (publication locale)' : 'Brouillon'}</span>
    Relis chaque question et chaque réponse, complète les données manquantes signalées,
    puis valide. Toute modification d’un questionnaire validé le repasse en brouillon.</p>
    ${rightsWarningHTML()}
    ${issuesHTML(draftIssues)}
    ${q.originalDocument && q.originalDocument.fileName ? `<p class="muted">Document original : ${esc(q.originalDocument.fileName)}
      (${esc(formatBytes(q.originalDocument.size))}, ${esc((q.originalDocument.importedAt || '').slice(0, 10))}) —
      ${q.originalDocument.storedContent ? 'contenu texte conservé localement' : 'référence seule'}.
      ${q.rightsDeclaredAt ? `Droits déclarés le ${esc(q.rightsDeclaredAt.slice(0, 10))}.` : ''}</p>` : ''}
    ${q.extractedText ? `<details class="card"><summary><strong>Texte extrait du document (best-effort, à relire)</strong></summary>
      <pre style="${PRE_STYLE}">${esc(q.extractedText)}</pre>
      <p><button type="button" class="btn small secondary" id="ed-reparse">Re-découper ce texte en questions</button></p>
      <p class="muted">Attention : re-découper remplace les questions actuelles du brouillon.</p></details>` : ''}
    <section class="card">
      <h2 style="margin-top:0">Métadonnées (source et droits obligatoires)</h2>
      <label class="field"><span>Nom du questionnaire *</span><input type="text" id="ed-name" value="${esc(meta.name)}"></label>
      <label class="field"><span>Auteur / organisme *</span><input type="text" id="ed-author" value="${esc(meta.author)}"></label>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <label class="field" style="flex:1;min-width:140px"><span>Version *</span><input type="text" id="ed-version" value="${esc(meta.version)}"></label>
        <label class="field" style="flex:1;min-width:140px"><span>Durée annoncée (minutes)</span><input type="number" id="ed-duration" min="1" max="600" value="${meta.durationMin ?? ''}"></label>
        <label class="field" style="flex:1;min-width:120px"><span>Âge minimum</span><input type="number" id="ed-age-min" min="0" max="120" value="${meta.ageMin ?? ''}"></label>
        <label class="field" style="flex:1;min-width:120px"><span>Âge maximum</span><input type="number" id="ed-age-max" min="0" max="120" value="${meta.ageMax ?? ''}"></label>
      </div>
      <label class="field"><span>Source du document *</span><input type="text" id="ed-source" value="${esc(meta.source)}"></label>
      <label class="field"><span>Licence / droits d’utilisation déclarés *</span><input type="text" id="ed-licence" value="${esc(meta.licence)}"></label>
      <label class="field"><span>Consignes de passation</span>
        <textarea id="ed-instructions" style="${TEXTAREA_STYLE}">${esc(meta.instructions)}</textarea></label>
      <h3>Barème</h3>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <label class="field" style="flex:1;min-width:140px"><span>Points par bonne réponse</span><input type="number" id="ed-ppc" step="any" value="${esc(q.scoring.pointsPerCorrect)}"></label>
        <label class="field" style="flex:1;min-width:140px"><span>Points par mauvaise réponse</span><input type="number" id="ed-ppw" step="any" value="${esc(q.scoring.pointsPerWrong)}"></label>
        <label class="field" style="flex:1;min-width:140px"><span>Points sans réponse</span><input type="number" id="ed-ppb" step="any" value="${esc(q.scoring.pointsPerBlank)}"></label>
      </div>
      <h3>Table normative (optionnelle, JSON)</h3>
      <p class="muted">Uniquement une table officielle autorisée correspondant à la version
      ci-dessus (voir l’onglet Formats pour le schéma). Vide = aucun QI possible, score brut
      et pondéré seulement. Une table incomplète ou incohérente bloque la validation.</p>
      <label class="field"><span>Table normative JSON</span>
        <textarea id="ed-norm-table" style="${TEXTAREA_STYLE};min-height:140px" placeholder="Laisse vide si tu n’as pas de table officielle autorisée.">${esc(tableText)}</textarea></label>
    </section>
    ${(q.practiceQuestions || []).length
      ? `<p class="notice">Familiarisation : ${esc(q.practiceQuestions.length)} question(s) d’exemple déclarée(s) dans le fichier importé (<code>practiceQuestions</code>), présentées avant la passation et jamais notées. Elles sont conservées telles quelles par cet éditeur.</p>`
      : ''}
    <h2>Questions (${q.questions.length})</h2>
    ${q.questions.map(questionEditorHTML).join('')}
    <p><button type="button" class="btn secondary" id="ed-add-question">Ajouter une question</button></p>
    <p style="display:flex;flex-wrap:wrap;gap:8px">
      <button type="button" class="btn" id="ed-save">Enregistrer le brouillon</button>
      <button type="button" class="btn" id="ed-validate">Valider (publication locale)</button>
      ${q.status === 'valide' ? '<button type="button" class="btn secondary" id="ed-play">Passer le questionnaire</button>' : ''}
      <button type="button" class="btn secondary" id="ed-back">Retour à la liste</button>
    </p>`;
    bindEditor();
  }

  function bindEditor() {
    $('#ed-save').addEventListener('click', () => saveDraft());
    $('#ed-validate').addEventListener('click', () => saveDraft({ validate: true }));
    $('#ed-back').addEventListener('click', renderList);
    const playBtn = $('#ed-play');
    if (playBtn) playBtn.addEventListener('click', () => openIntro(draft));
    $('#ed-add-question').addEventListener('click', () => {
      readEditor();
      draft.questions.push({ prompt: '', choices: ['', ''], answer: null, explanation: '', domain: '', points: null, image: null });
      renderEditor();
    });
    $$('[data-add-choice]').forEach((btn) => btn.addEventListener('click', () => {
      readEditor();
      draft.questions[Number(btn.dataset.addChoice)].choices.push('');
      renderEditor();
    }));
    $$('[data-remove-choice]').forEach((btn) => btn.addEventListener('click', () => {
      readEditor();
      const [qi, ci] = btn.dataset.removeChoice.split(':').map(Number);
      const question = draft.questions[qi];
      question.choices.splice(ci, 1);
      if (question.answer === ci) question.answer = null;
      else if (question.answer !== null && question.answer > ci) question.answer -= 1;
      renderEditor();
    }));
    $$('[data-remove-question]').forEach((btn) => btn.addEventListener('click', () => {
      readEditor();
      draft.questions.splice(Number(btn.dataset.removeQuestion), 1);
      if (!draft.questions.length) {
        draft.questions.push({ prompt: '', choices: ['', ''], answer: null, explanation: '', domain: '', points: null, image: null });
      }
      renderEditor();
    }));
    $$('[data-remove-image]').forEach((btn) => btn.addEventListener('click', () => {
      readEditor();
      draft.questions[Number(btn.dataset.removeImage)].image = null;
      renderEditor();
    }));
    $$('[data-image-for]').forEach((input) => input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      const check = validateImageDataUrl(dataUrl);
      readEditor();
      if (!check.ok) {
        draftIssues = [{ severity: 'bloquant', path: '', message: check.error }];
      } else {
        draft.questions[Number(input.dataset.imageFor)].image = dataUrl;
        draftIssues = [];
        toast('Illustration rattachée (sans OCR). Pense à enregistrer.');
      }
      renderEditor();
    }));
    const reparse = $('#ed-reparse');
    if (reparse) reparse.addEventListener('click', () => {
      readEditor();
      const parsed = parseExtractedText(draft.extractedText || '');
      if (parsed.questions.length) draft.questions = parsed.questions;
      draftIssues = parsed.warnings.map((message) => ({ severity: 'avertissement', path: '', message }));
      renderEditor();
    });
  }

  /* ---------------- Passation dédiée ---------------- */

  function openIntro(questionnaire) {
    stopTimer();
    screen = 'intro';
    const store = loadImportedStore();
    const session = store.session && store.session.questionnaireId === questionnaire.id
      ? store.session : null;
    const meta = questionnaire.metadata;
    container.innerHTML = `
    <h1>${icon('tests', 28)} ${esc(meta.name || 'Questionnaire importé')}</h1>
    <p><span class="badge warn">${esc(IMPORTED_LABEL)}</span>
    <span class="badge">${esc(questionnaire.questions.length)} questions</span>
    ${meta.durationMin ? `<span class="badge">Durée annoncée : ${esc(meta.durationMin)} min</span>` : ''}
    ${questionnaire.normativeTable ? '<span class="badge">Table normative jointe</span>' : '<span class="badge">Sans table normative : pas de QI</span>'}</p>
    <div class="card">
      <p style="margin-top:0"><strong>Auteur / organisme :</strong> ${esc(meta.author)} ·
      <strong>Version :</strong> ${esc(meta.version)}<br>
      <strong>Source déclarée :</strong> ${esc(meta.source)}<br>
      <strong>Licence / droits déclarés :</strong> ${esc(meta.licence)}</p>
      ${meta.instructions ? `<h3>Consignes</h3><p>${esc(meta.instructions)}</p>`
        : '<h3>Consignes</h3><p>Aucune consigne déclarée dans ce questionnaire : réponds à chaque question en choisissant une réponse, puis passe à la suivante.</p>'}
      <h3>Familiarisation</h3>
      <p>${(questionnaire.practiceQuestions || []).length
        ? `Ce questionnaire déclare ${esc(questionnaire.practiceQuestions.length)} question(s) d’exemple : elles te seront présentées avant de commencer, avec la bonne réponse expliquée. Elles ne sont <strong>jamais notées</strong> et ne comptent pas dans le résultat.`
        : 'Ce questionnaire ne déclare aucune question d’exemple : cet écran de consignes sert de familiarisation. La première question affichée après « Commencer » sera déjà notée.'}</p>
      <p class="muted">Passation simple, une question à la fois, progression et chronomètre
      affichés${meta.durationMin ? `, conforme à la durée déclarée de ${esc(meta.durationMin)} minutes (à expiration, la passation se termine et le résultat est calculé avec les réponses données)` : ' (durée non déclarée : temps écoulé affiché, sans limite imposée)'},
      réponses sauvegardées sur cet appareil au fur et à mesure (reprise possible).
      Résultat : score brut et pondéré toujours ; QI uniquement si la table normative importée
      est complète et correspond à la version et à la tranche d’âge — sinon refus expliqué.</p>
      <label class="field"><span>Ton âge en années (nécessaire uniquement pour la conversion par tranche d’âge, si une table est jointe)</span>
        <input type="number" id="play-age" min="0" max="120" step="any"
          value="${session && session.ageYears !== null ? esc(session.ageYears) : ''}"></label>
      ${session ? `<p class="notice">Passation en cours sauvegardée : question ${session.index + 1}/${questionnaire.questions.length}.
        Reprendre conserve tes réponses ; recommencer les efface.</p>` : ''}
      <p style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:0">
        ${session ? '<button type="button" class="btn" id="play-resume">Reprendre</button>' : ''}
        <button type="button" class="btn ${session ? 'secondary' : ''}" id="play-start">${session ? 'Recommencer' : 'Commencer'}</button>
        <button type="button" class="btn secondary" id="play-back">Retour à la liste</button>
        <a class="btn secondary" href="#/tests-authentiques">Tests authentiques</a>
      </p>
    </div>`;
    const ageValue = () => {
      const v = $('#play-age').value.trim().replace(',', '.');
      return v === '' ? null : Number(v);
    };
    $('#play-back').addEventListener('click', renderList);
    $('#play-start').addEventListener('click', () => {
      const ageYears = ageValue();
      const begin = () => {
        play = {
          questionnaire,
          index: 0,
          answers: Array(questionnaire.questions.length).fill(null),
          ageYears,
          startedAt: new Date().toISOString(),
          elapsedSec: 0,
        };
        persistSession();
        renderPlay();
      };
      // Familiarisation (étape 55) : exemples non notés déclarés par
      // le questionnaire, avant toute question notée.
      if ((questionnaire.practiceQuestions || []).length) {
        renderPractice(questionnaire, 0, null, begin);
      } else {
        begin();
      }
    });
    const resume = $('#play-resume');
    if (resume) resume.addEventListener('click', () => {
      const answers = Array(questionnaire.questions.length).fill(null);
      (session.answers || []).forEach((a, i) => { if (i < answers.length) answers[i] = a; });
      play = {
        questionnaire,
        index: Math.min(session.index, questionnaire.questions.length - 1),
        answers,
        ageYears: ageValue() !== null ? ageValue() : session.ageYears,
        startedAt: session.startedAt || new Date().toISOString(),
        elapsedSec: session.elapsedSec || 0,
      };
      renderPlay();
    });
  }

  /* Familiarisation (étape 55) : question d'exemple déclarée par le
     questionnaire, réponse libre puis bonne réponse expliquée.
     Jamais notée, jamais sauvegardée, hors chronomètre. */
  function renderPractice(questionnaire, index, chosen, onDone) {
    stopTimer();
    screen = 'familiarisation';
    const examples = questionnaire.practiceQuestions || [];
    const question = examples[index];
    const letters = 'ABCDEFGH';
    if (!question) { onDone(); return; }
    container.innerHTML = `
    <h1>Familiarisation — ${esc(questionnaire.metadata.name || 'Questionnaire importé')}</h1>
    <p><span class="badge warn">${esc(IMPORTED_LABEL)}</span>
    <span class="badge ok">Exemple ${index + 1}/${examples.length} — non noté</span></p>
    <article class="card">
      ${question.domain ? `<p class="muted" style="margin-top:0">Domaine : ${esc(question.domain)}</p>` : ''}
      ${question.image && validateImageDataUrl(question.image).ok
        ? `<p><img src="${esc(question.image)}" alt="Illustration de la question d’exemple" style="max-width:100%;height:auto;border-radius:var(--radius)"></p>` : ''}
      <h2 style="margin-top:0">${esc(question.prompt)}</h2>
      <div class="choices">
      ${question.choices.map((choice, j) => `
        <button type="button" class="choice ${chosen === j ? 'selected' : ''}"
          data-practice-choice="${j}" aria-pressed="${chosen === j ? 'true' : 'false'}"
          ${chosen !== null ? 'disabled' : ''}>
          <strong>${esc(letters[j] || String(j + 1))}.</strong> ${esc(choice)}
        </button>`).join('')}
      </div>
      ${chosen !== null ? `<div class="notice" style="margin-top:14px" role="status">
        <strong>${chosen === question.answer ? 'Bonne réponse.' : 'Ce n’est pas la bonne réponse.'}</strong>
        Bonne réponse : ${esc(letters[question.answer] || '')}. ${esc(question.choices[question.answer] || '')}
        ${question.explanation ? `<br>${esc(question.explanation)}` : ''}
        <br><span class="muted">Exemple de familiarisation : cette réponse ne compte pas dans ton résultat.</span>
      </div>` : '<p class="muted">Choisis une réponse pour voir la correction de cet exemple.</p>'}
    </article>
    <p style="display:flex;flex-wrap:wrap;gap:8px">
      ${chosen !== null
        ? `<button type="button" class="btn" id="practice-next">${index < examples.length - 1 ? 'Exemple suivant' : 'Commencer la passation notée'}</button>`
        : ''}
      <button type="button" class="btn secondary" id="practice-skip">Passer la familiarisation</button>
      <button type="button" class="btn secondary" id="practice-back">Retour à la présentation</button>
    </p>`;
    $$('[data-practice-choice]').forEach((btn) => btn.addEventListener('click', () => {
      renderPractice(questionnaire, index, Number(btn.dataset.practiceChoice), onDone);
    }));
    const next = $('#practice-next');
    if (next) next.addEventListener('click', () => {
      if (index < examples.length - 1) renderPractice(questionnaire, index + 1, null, onDone);
      else onDone();
    });
    $('#practice-skip').addEventListener('click', onDone);
    $('#practice-back').addEventListener('click', () => openIntro(questionnaire));
  }

  function persistSession() {
    if (!play) return;
    saveImportedSession({
      questionnaireId: play.questionnaire.id,
      index: play.index,
      answers: play.answers,
      ageYears: play.ageYears,
      startedAt: play.startedAt,
      elapsedSec: play.elapsedSec,
    });
  }

  function clockText() {
    const total = play.questionnaire.questions.length;
    const answered = play.answers.filter((a) => a !== null).length;
    const fmt = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    const limit = play.questionnaire.metadata.durationMin;
    if (limit) {
      // Chronomètre conforme à la durée déclarée : compte à rebours,
      // expiration = fin de passation (voir minuteur de renderPlay).
      const remaining = Math.max(0, Math.round(limit * 60) - play.elapsedSec);
      return `Question ${play.index + 1}/${total} · ${answered} réponse(s) · temps restant ${fmt(remaining)} sur ${limit} min déclarées`;
    }
    return `Question ${play.index + 1}/${total} · ${answered} réponse(s) · temps écoulé ${fmt(play.elapsedSec)} (durée non déclarée, sans limite)`;
  }

  function renderPlay() {
    screen = 'passation';
    const q = play.questionnaire;
    const question = q.questions[play.index];
    const letters = 'ABCDEFGH';
    container.innerHTML = `
    <h1>${esc(q.metadata.name || 'Questionnaire importé')}</h1>
    <p><span class="badge warn">${esc(IMPORTED_LABEL)}</span></p>
    <p class="muted" id="play-clock" role="status">${esc(clockText())}</p>
    <div class="progress" aria-hidden="true"><div style="width:${Math.round(((play.index + 1) / q.questions.length) * 100)}%"></div></div>
    <article class="card">
      ${question.domain ? `<p class="muted" style="margin-top:0">Domaine : ${esc(question.domain)}</p>` : ''}
      ${question.image && validateImageDataUrl(question.image).ok
        ? `<p><img src="${esc(question.image)}" alt="Illustration de la question" style="max-width:100%;height:auto;border-radius:var(--radius)"></p>` : ''}
      <h2 style="margin-top:0">${esc(question.prompt)}</h2>
      <div class="choices">
      ${question.choices.map((choice, j) => `
        <button type="button" class="choice ${play.answers[play.index] === j ? 'selected' : ''}"
          data-choice="${j}" aria-pressed="${play.answers[play.index] === j ? 'true' : 'false'}">
          <strong>${esc(letters[j] || String(j + 1))}.</strong> ${esc(choice)}
        </button>`).join('')}
      </div>
    </article>
    <p style="display:flex;flex-wrap:wrap;gap:8px">
      <button type="button" class="btn secondary" id="play-prev" ${play.index === 0 ? 'disabled' : ''}>Précédente</button>
      ${play.index < q.questions.length - 1
        ? '<button type="button" class="btn" id="play-next">Suivante</button>'
        : ''}
      <button type="button" class="btn ${play.index < q.questions.length - 1 ? 'secondary' : ''}" id="play-finish">Terminer et voir le résultat</button>
      <button type="button" class="btn secondary" id="play-quit">Quitter (sauvegardé)</button>
    </p>`;
    $$('[data-choice]').forEach((btn) => btn.addEventListener('click', () => {
      play.answers[play.index] = Number(btn.dataset.choice);
      persistSession();
      renderPlay();
    }));
    const prev = $('#play-prev');
    if (prev) prev.addEventListener('click', () => {
      play.index = Math.max(0, play.index - 1);
      persistSession();
      renderPlay();
    });
    const next = $('#play-next');
    if (next) next.addEventListener('click', () => {
      play.index = Math.min(q.questions.length - 1, play.index + 1);
      persistSession();
      renderPlay();
    });
    const finish = $('#play-finish');
    if (finish) finish.addEventListener('click', finishPlay);
    $('#play-quit').addEventListener('click', () => {
      persistSession();
      toast('Passation sauvegardée sur cet appareil : tu pourras la reprendre.');
      renderList();
    });
    stopTimer();
    timerId = setInterval(() => {
      if (!document.contains(container) || screen !== 'passation') {
        stopTimer();
        return;
      }
      play.elapsedSec += 1;
      const clock = $('#play-clock');
      if (clock) clock.textContent = clockText();
      if (play.elapsedSec % 15 === 0) persistSession();
      const limitMin = play.questionnaire.metadata.durationMin;
      if (limitMin && play.elapsedSec >= Math.round(limitMin * 60)) {
        toast('Durée déclarée écoulée : passation terminée, résultat calculé avec les réponses données.');
        finishPlay();
      }
    }, 1000);
  }

  function finishPlay() {
    stopTimer();
    const q = play.questionnaire;
    const scores = computeImportedScores(q, play.answers);
    const conversion = convertWithImportedTable({
      questionnaire: q,
      scores,
      ageYears: play.ageYears,
      date: new Date().toISOString(),
    });
    const result = {
      id: `resultat-${newImportedId().slice('importe-'.length)}`,
      questionnaireId: q.id,
      date: conversion.date,
      ageYears: play.ageYears,
      scores: {
        correct: scores.correct, wrong: scores.wrong, blank: scores.blank,
        total: scores.total, percent: scores.percent,
        weighted: scores.weighted, weightedMax: scores.weightedMax,
        byDomain: scores.byDomain,
      },
      conversion,
    };
    const saved = recordImportedResult(result);
    if (!saved.ok && saved.error) toast(saved.error);
    lastResult = { questionnaire: q, scores, conversion, answers: [...play.answers], ageYears: play.ageYears };
    play = null;
    renderResult();
  }

  /* ---------------- Résultat (étape 54) ---------------- */

  function conversionHTML(conversion) {
    if (!conversion.ok) {
      return `<div class="notice"><strong>Aucun QI calculé.</strong>
      ${conversion.reasons.map((r) => `<br>• ${esc(r)}`).join('')}
      <br>${esc(conversion.disclaimer)}</div>`;
    }
    const p = conversion.provenance;
    return `<div class="card">
      <h3 style="margin-top:0">${esc(conversion.status)}</h3>
      <p style="font-size:1.6em;margin:8px 0"><strong>QI : ${esc(conversion.iq)}</strong>
      <span class="muted">(échelle déclarée par la table : moyenne ${esc(p.iqScale.mean)}, écart-type ${esc(p.iqScale.sd)})</span></p>
      ${conversion.confidenceInterval
        ? `<p style="margin:6px 0"><strong>Intervalle de confiance${conversion.confidenceInterval.level ? ` (${esc(conversion.confidenceInterval.level)} %)` : ''} :</strong>
           ${esc(conversion.confidenceInterval.low)} – ${esc(conversion.confidenceInterval.high)}
           <span class="muted">(${esc(conversion.confidenceInterval.method)})</span></p>`
        : `<p style="margin:6px 0"><strong>Intervalle de confiance :</strong> non fourni. <span class="muted">${esc(conversion.confidenceIntervalReason || '')}</span></p>`}
      ${conversion.percentile !== null
        ? `<p style="margin:6px 0"><strong>Percentile :</strong> ${esc(String(conversion.percentile).replace('.', ','))}</p>`
        : `<p style="margin:6px 0"><strong>Percentile :</strong> non fourni. <span class="muted">${esc(conversion.percentileReason || '')}</span></p>`}
      ${conversion.standardized !== null
        ? `<p style="margin:6px 0"><strong>Score standardisé :</strong> ${esc(conversion.standardized)}</p>`
        : `<p style="margin:6px 0"><strong>Score standardisé :</strong> non fourni distinctement. <span class="muted">${esc(conversion.standardizedReason || '')}</span></p>`}
      ${conversion.domainIndices
        ? `<h4>Indices par domaine (table importée)</h4>
           ${Object.entries(conversion.domainIndices).map(([domain, d]) => `<p style="margin:6px 0"><strong>${esc(domain)} :</strong> ${d.index !== null ? esc(d.index) : 'non calculé'}${d.percentile !== null && d.percentile !== undefined ? ` · percentile ${esc(String(d.percentile).replace('.', ','))}` : ''}${d.reason ? ` <span class="muted">(${esc(d.reason)})</span>` : ''}</p>`).join('')}`
        : `<p style="margin:6px 0"><strong>Indices par domaine :</strong> <span class="muted">${esc(conversion.domainIndicesReason || 'non fournis par la table.')}</span></p>`}
      ${conversion.bounded ? `<p class="notice">${esc(conversion.boundedNote)}</p>` : ''}
      <h4>Provenance de la conversion</h4>
      <p style="margin:6px 0">Score utilisé : ${esc(conversion.scoreUsed.basis)} = ${esc(conversion.scoreUsed.value)} ·
      Tranche d’âge : ${esc(conversion.ageBracket.label)} (${esc(conversion.ageBracket.minAge)}-${esc(conversion.ageBracket.maxAge)} ans) ·
      Version : ${esc(p.version)} · Date : ${esc(conversion.date.slice(0, 10))}<br>
      Source de la table : ${esc(p.source)}<br>
      Population normative déclarée : ${esc(p.normativePopulation)}<br>
      Conversion documentée : ${esc(p.conversionDescription)}<br>
      Licence / droits déclarés : ${esc(p.licence)}</p>
      <p class="muted">${esc(conversion.disclaimer)}</p>
    </div>`;
  }

  function renderResult() {
    stopTimer();
    screen = 'resultat';
    const { questionnaire: q, scores, conversion, answers } = lastResult;
    const letters = 'ABCDEFGH';
    container.innerHTML = `
    <h1>Résultat — ${esc(q.metadata.name || 'Questionnaire importé')}</h1>
    <p><span class="badge warn">${esc(IMPORTED_LABEL)}</span>
    <span class="badge">${esc(conversion.status)}</span></p>
    <div class="card">
      <h3 style="margin-top:0">Scores observés (jamais un QI à eux seuls)</h3>
      <p style="margin:6px 0"><strong>Score brut :</strong> ${esc(scores.correct)}/${esc(scores.total)}
      bonnes réponses (${esc(String(scores.percent).replace('.', ','))} %) ·
      ${esc(scores.wrong)} mauvaise(s) · ${esc(scores.blank)} sans réponse</p>
      <p style="margin:6px 0"><strong>Score pondéré (barème du questionnaire) :</strong>
      ${esc(String(scores.weighted).replace('.', ','))} / ${esc(String(scores.weightedMax).replace('.', ','))}</p>
      ${Object.values(scores.byDomain).map((d) => `<p style="margin:6px 0"><strong>${esc(d.domain)} :</strong>
        brut ${esc(d.correct)}/${esc(d.total)} · pondéré ${esc(String(d.weighted).replace('.', ','))}/${esc(String(d.weightedMax).replace('.', ','))}</p>`).join('')}
      <p class="muted">Date : ${esc(conversion.date.slice(0, 10))} · Version du questionnaire :
      ${esc(q.metadata.version)}${lastResult.ageYears !== null ? ` · Âge renseigné : ${esc(lastResult.ageYears)} ans` : ' · Âge non renseigné'}</p>
    </div>
    ${conversionHTML(conversion)}
    ${!conversion.ok && q.normativeTable ? `<div class="card">
      <h3 style="margin-top:0">Recalculer avec un âge</h3>
      <p class="muted">Si le refus vient de l’âge ou de la tranche, renseigne l’âge en années
      et recalcule depuis la même table importée (aucune autre formule n’est utilisée).</p>
      <label class="field"><span>Âge en années</span>
        <input type="number" id="result-age" min="0" max="120" step="any" value="${lastResult.ageYears ?? ''}"></label>
      <p><button type="button" class="btn secondary" id="result-recalc">Recalculer selon la table</button></p>
    </div>` : ''}
    <h2>Corrigé</h2>
    ${q.questions.map((question, i) => {
      const detail = scores.details[i];
      const given = answers[i];
      return `<article class="card">
        <p style="margin-top:0"><strong>Question ${i + 1}</strong>${question.domain ? ` · ${esc(question.domain)}` : ''}
        — ${detail.blank ? 'sans réponse' : (detail.correct ? 'bonne réponse' : 'mauvaise réponse')}</p>
        <p>${esc(question.prompt)}</p>
        <p style="margin:6px 0">Ta réponse : ${given === null || given === undefined ? '—' : `${esc(letters[given] || String(given + 1))}. ${esc(question.choices[given] || '')}`}<br>
        Bonne réponse : ${esc(letters[question.answer] || '')}. ${esc(question.choices[question.answer] || '')}</p>
        ${question.explanation ? `<p class="muted" style="margin:6px 0">${esc(question.explanation)}</p>` : ''}
      </article>`;
    }).join('')}
    <p style="display:flex;flex-wrap:wrap;gap:8px">
      <button type="button" class="btn" id="result-back">Retour aux questionnaires importés</button>
      <a class="btn secondary" href="#/comparaison-instruments">Comparer entre instruments</a>
      <a class="btn secondary" href="#/tests-authentiques">Tests authentiques</a>
      <a class="btn secondary" href="#/evaluations-cognitives">Banque de tests et instruments</a>
    </p>`;
    $('#result-back').addEventListener('click', renderList);
    const recalc = $('#result-recalc');
    if (recalc) recalc.addEventListener('click', () => {
      const v = $('#result-age').value.trim().replace(',', '.');
      lastResult.ageYears = v === '' ? null : Number(v);
      lastResult.conversion = convertWithImportedTable({
        questionnaire: q, scores, ageYears: lastResult.ageYears,
        date: conversion.date,
      });
      renderResult();
    });
  }

  // Étape 55 : lien direct depuis « Tests authentiques » vers la
  // présentation/passation d'un questionnaire VALIDÉ. Brouillon ou
  // id inconnu : liste honnête, jamais de passation forcée.
  if (ctx && ctx.playId) {
    const target = loadImportedStore().questionnaires
      .find((q) => q.id === ctx.playId);
    if (target && target.status === 'valide') {
      openIntro(target);
      return;
    }
    renderList();
    toast(target
      ? 'Ce questionnaire importé est encore en brouillon : valide-le (publication locale) avant de le passer.'
      : 'Questionnaire importé introuvable sur cet appareil.');
    return;
  }
  renderList();
}
