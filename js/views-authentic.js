// Étape 55 — Vue « Tests authentiques » (route #/tests-authentiques).
//
// Page principale listant les instruments par catégories (onglets
// nommés, mobile : barre d'onglets défilante, cartes pleine largeur).
// Trois origines visiblement étiquetées, jamais mélangées :
// originaux NOETIQ expérimentaux (liens vers les flux existants),
// questionnaires importés validés de l'utilisateur (lien vers leur
// passation dédiée), fiches documentaires non intégrées avec la
// raison. Aucun faux test officiel. Tout texte passe par esc().

import { esc, icon, tabsHTML, bindTabs } from './ui.js';
import { buildAuthenticCatalog } from './authentic-tests.js';
import { loadImportedStore } from './questionnaire-import.js';
import { loadProfile } from './storage.js';

function field(label, value) {
  if (value === null || value === undefined || value === '') return '';
  return `<p style="margin:6px 0"><strong>${esc(label)} :</strong> ${esc(value)}</p>`;
}

function originBadgeClass(entry) {
  if (entry.originKind === 'noetiq-original') return 'ok';
  if (entry.originKind === 'importe') return 'warn';
  return 'bad';
}

function entryCard(entry) {
  const internal = entry.href && entry.href.startsWith('#/')
    ? `<a class="btn small" href="${esc(entry.href)}">${esc(entry.linkLabel || 'Ouvrir')}</a>`
    : '';
  const external = entry.externalUrl && entry.externalUrl.startsWith('https://')
    ? `<a class="btn small secondary" href="${esc(entry.externalUrl)}" target="_blank" rel="noopener noreferrer">${esc(entry.externalLabel || 'Site externe')} ↗</a>`
    : '';
  return `
  <article class="card authentic-card">
    <div class="meta-row" style="margin-bottom:10px">
      <span class="badge ${originBadgeClass(entry)}">${esc(entry.originLabel)}</span>
      <span class="badge warn" title="${esc(entry.legalLabel)}">${esc(entry.legalLabel)}</span>
      <span class="badge ${entry.integrated ? 'ok' : 'bad'}">${entry.integrated ? 'Passable ici' : 'Non intégré'}</span>
    </div>
    <h3 style="margin-top:0">${esc(entry.name)}</h3>
    ${field('Organisme d’origine', entry.organism)}
    <p style="margin:6px 0">${esc(entry.description)}</p>
    ${field('Domaines évalués', (entry.domains || []).join(' · '))}
    ${field('Nombre d’exercices', entry.exerciseCount)}
    ${field('Durée', entry.duration)}
    ${field('Tranche d’âge', entry.ages)}
    ${field('Type de résultat disponible', entry.resultType)}
    ${field('Statut scientifique', entry.scientificStatus)}
    ${entry.whyNotIntegrated
      ? `<div class="notice" style="margin-top:12px"><strong>${esc(entry.whyNotIntegrated)}</strong></div>`
      : ''}
    ${internal || external
      ? `<p style="margin:14px 0 0;display:flex;flex-wrap:wrap;gap:8px">${internal}${external}</p>`
      : ''}
  </article>`;
}

export function viewAuthenticTests(container, ctx = {}) {
  void ctx;
  const profile = loadProfile();
  const store = loadImportedStore();
  const catalog = buildAuthenticCatalog({
    mode: profile.mode,
    importedQuestionnaires: store.questionnaires,
  });
  const drafts = store.questionnaires.filter((q) => q.status !== 'valide').length;

  const tabs = catalog.categories.map((cat) => ({
    id: cat.id,
    label: `${cat.label} (${cat.entries.length})`,
    html: `
      <p class="lead">${esc(cat.intro)}</p>
      ${cat.entries.length
        ? `<div class="grid grid-2">${cat.entries.map(entryCard).join('')}</div>`
        : '<div class="card empty"><p>Aucun instrument dans cette catégorie pour l’instant.</p></div>'}`,
  }));

  container.innerHTML = `
  <h1>${icon('tests', 28)} Tests authentiques</h1>
  <p class="lead">Tous les instruments connus de NOETIQ, par catégorie,
  avec leur origine affichée sur chaque fiche. Trois origines à ne
  jamais confondre : les <strong>exercices originaux NOETIQ</strong>
  (expérimentaux, indice 0-100, pas un QI), les
  <strong>questionnaires importés par toi</strong> et validés
  localement (droits déclarés, non vérifiés par NOETIQ), et les
  <strong>fiches documentaires</strong> des grands instruments
  (WAIS, WISC, Raven, Mensa, ICAR, Sandia, MaRs-IB, Hagen) qui ne
  sont <strong>pas intégrés</strong> — chaque fiche dit pourquoi.
  Aucun faux test officiel, aucun item ni aucune norme protégés,
  tout est gratuit.</p>

  <div class="notice"><strong>${esc(catalog.counts.noetiq)} tests originaux NOETIQ</strong>
  passables ici · <strong>${esc(catalog.counts.imported)} questionnaire(s) importé(s) validé(s)</strong>
  sur cet appareil${drafts ? ` (${esc(drafts)} brouillon(s) non listé(s) : un brouillon n’est pas passable)` : ''}
  · <strong>${esc(catalog.counts.documentary)} fiches documentaires non intégrées</strong>.
  Les questionnaires importés ne sont jamais mélangés aux exercices
  originaux NOETIQ.
  <p style="margin:10px 0 0;display:flex;flex-wrap:wrap;gap:8px">
    <a class="btn small" href="#/importer">Importer un questionnaire (local)</a>
    <a class="btn small secondary" href="#/comparaison-instruments">Comparer les résultats entre instruments</a>
    <a class="btn small secondary" href="#/evaluations-cognitives">Évaluations cognitives et banque de tests</a>
  </p></div>

  ${tabsHTML('tests-authentiques', 'Catégories de tests authentiques', tabs)}

  <section class="card" style="margin-top:20px">
    <h2 style="margin-top:0">Pour un bilan réel : psychologue qualifié</h2>
    <p>Les batteries officielles (WAIS, WISC, Raven…) sont sous licence
    et réservées aux professionnels qualifiés : NOETIQ ne les
    reproduit pas et ne produit aucun QI clinique. Le défi Mensa est
    proposé en lien externe d’entraînement uniquement (il ne qualifie
    pas pour Mensa). Pour une évaluation reconnue, adresse-toi à un
    <strong>psychologue qualifié</strong>.</p>
  </section>`;

  bindTabs(container);
}
