// Étape 47 — Vue « Évaluations cognitives »
// (route #/evaluations-cognitives, branchée par le parent).
//
// Page honnête et documentaire : elle distingue ce que NOETIQ fait
// réellement (évaluations expérimentales originales, entraînement,
// matrices originales sans conversion en QI) de ce qu’il ne fait
// pas (aucun QI clinique, aucun WAIS / WISC / Raven officiel, aucun
// item copié). Les instruments non intégrés n’ont qu’une fiche
// descriptive expliquant pourquoi, avec orientation vers un
// psychologue qualifié pour un bilan réel.
//
// Données : js/instruments.js (registre gelé). Onglets nommés via
// tabsHTML / bindTabs de js/ui.js. Tout texte passe par esc().

import { esc, icon, tabsHTML, bindTabs } from './ui.js';
import {
  INSTRUMENTS, RESULT_CATEGORIES, RESULT_TYPE_DISTINCTION,
  CATEGORY_LABELS, LEGAL_CLASSES,
} from './instruments.js';
import { TEST_BANK, TEST_BANK_FIELDS, testBankSummary } from './test-bank.js';

const CATEGORY_ORDER = [
  'psychometrique-autorise',
  'experimental-noetiq',
  'entrainement',
  'sans-conversion-qi',
  'documentaire-non-integre',
];

const CATEGORY_INTROS = {
  'psychometrique-autorise':
    'Les tests psychométriques officiels (WAIS, WISC, Raven…) sont ' +
    'sous licence et réservés aux professionnels qualifiés. Aucun ' +
    'instrument de cette catégorie n’est intégré à NOETIQ : leurs ' +
    'fiches descriptives se trouvent dans l’onglet « Documentaire — ' +
    'non intégré », et un bilan réel passe par un psychologue qualifié.',
  'experimental-noetiq':
    'Les évaluations originales NOETIQ : un indice expérimental de ' +
    '0 à 100, sans norme validée et sans équivalence avec un QI clinique.',
  'entrainement':
    'S’exercer et suivre sa propre progression, ou jouer à un défi ' +
    'externe : entraînement et divertissement, aucune qualification.',
  'sans-conversion-qi':
    'Des scores bruts qui ne se convertissent pas en QI et ne se ' +
    'comparent à aucune norme.',
  'documentaire-non-integre':
    'Fiches descriptives seulement : ces instruments ne sont pas ' +
    'intégrés à NOETIQ (licence, usage académique ou accès sur ' +
    'demande), aucun de leurs items n’est repris ici.',
};

function field(label, value) {
  if (!value) return '';
  return `<p style="margin:6px 0"><strong>${esc(label)} :</strong> ${esc(value)}</p>`;
}

function internalLink(url, label, primary = false) {
  if (typeof url !== 'string' || !url.startsWith('#/')) return '';
  return `<a class="btn small${primary ? '' : ' secondary'}" href="${esc(url)}">${esc(label || url)}</a>`;
}

function externalLink(inst) {
  const url = inst.externalUrl;
  if (typeof url !== 'string' || !url.startsWith('https://')) return '';
  const note = inst.id === 'mensa-iq-challenge'
    ? `<p class="muted" style="margin:8px 0 0">Lien externe, à titre ` +
      `d’entraînement et de divertissement : ce défi ne qualifie pas ` +
      `pour Mensa et ne remplace pas un test officiel.</p>`
    : '';
  return `<p style="margin:12px 0 0"><a class="btn small secondary" ` +
    `href="${esc(url)}" target="_blank" rel="noopener noreferrer">` +
    `${esc(inst.externalLabel || 'Site externe')} ↗</a></p>${note}`;
}

function instrumentCard(inst) {
  const categoryLabel = CATEGORY_LABELS[inst.category] || inst.category;
  const legalLabel = LEGAL_CLASSES[inst.legalClass] || '';
  const links = Array.isArray(inst.internalLinks) && inst.internalLinks.length
    ? inst.internalLinks.map((l, i) => internalLink(l.url, l.label, i === 0)).join(' ')
    : internalLink(inst.internalUrl, inst.internalLabel, true);
  return `
  <article class="card">
    <div class="meta-row" style="margin-bottom:10px">
      <span class="badge">${esc(categoryLabel)}</span>
      <span class="badge warn" title="${esc(legalLabel)}">Classe juridique ${esc(inst.legalClass)}</span>
      <span class="badge ${inst.integrated ? 'ok' : 'bad'}">${inst.integrated ? 'Intégré à NOETIQ' : 'Non intégré'}</span>
    </div>
    <h3 style="margin-top:0">${esc(inst.name)}</h3>
    ${field('Origine', inst.origin)}
    ${field('Capacités', (inst.abilities || []).join(' · '))}
    ${field('Âges', inst.ages)}
    ${field('Durée', inst.duration)}
    ${field('Statut de validation', inst.validationStatus)}
    ${field('Conditions', inst.conditions)}
    ${field('Type de résultat', inst.resultType)}
    ${field('Classe juridique', `${inst.legalClass} — ${legalLabel}`)}
    ${inst.attribution ? field('Attribution', inst.attribution) : ''}
    ${inst.referral ? `<div class="notice" style="margin-top:12px"><strong>${esc(inst.referral)}</strong></div>` : ''}
    ${links ? `<p style="margin:14px 0 0;display:flex;flex-wrap:wrap;gap:8px">${links}</p>` : ''}
    ${externalLink(inst)}
  </article>`;
}

function categoryPanel(category) {
  const instruments = INSTRUMENTS.filter((i) => i.category === category);
  const result = RESULT_CATEGORIES[category];
  const notation = result ? `
    <div class="card" style="margin-bottom:16px">
      <h3 style="margin-top:0">Notation et affichage</h3>
      ${field('Notation', result.notation)}
      ${field('Affichage', result.display)}
      ${field('Dans NOETIQ', result.inNoetiq)}
    </div>` : '';
  const cards = instruments.length
    ? `<div class="grid grid-2">${instruments.map(instrumentCard).join('')}</div>`
    : `<div class="card empty"><p>Aucun instrument de cette catégorie ` +
      `n’est intégré à NOETIQ, et NOETIQ n’affiche aucun résultat de ` +
      `ce type.</p><p><strong>Pour un bilan réel : psychologue ` +
      `qualifié.</strong></p></div>`;
  return `
    <p class="lead">${esc(CATEGORY_INTROS[category] || '')}</p>
    ${notation}
    ${cards}`;
}

function resultsPanel() {
  const distinctions = RESULT_TYPE_DISTINCTION.map((r) => `
    <article class="card">
      <h3 style="margin-top:0">${esc(r.label)}</h3>
      <p style="margin:0">${esc(r.definition)}</p>
    </article>`).join('');
  const categories = Object.values(RESULT_CATEGORIES).map((c) => `
    <article class="card">
      <h3 style="margin-top:0">${esc(c.label)}</h3>
      ${field('Notation', c.notation)}
      ${field('Affichage', c.display)}
      ${field('Dans NOETIQ', c.inNoetiq)}
    </article>`).join('');
  return `
    <p class="lead">Trois choses différentes, à ne jamais confondre :</p>
    <div class="grid grid-3">${distinctions}</div>
    <h3>Les quatre catégories de résultats</h3>
    <div class="grid grid-2">${categories}</div>
    <p class="muted">La catégorie « Documentaire — non intégré » ne
    produit aucun résultat dans NOETIQ : elle ne contient que des
    fiches descriptives.</p>`;
}

/* Étape 52 — Banque de véritables tests : inventaire documenté et
   structuré (js/test-bank.js, pendant BANQUE-TESTS.md). Aucun item,
   aucune norme protégés : chaque fiche dit ce qui est détenu,
   autorisé ou interdit, et si l'intégration immédiate est possible. */
function bankCard(entry) {
  const fields = TEST_BANK_FIELDS
    .filter(([key]) => key !== 'officialName')
    .map(([key, label]) => {
      const value = key === 'integrableNow'
        ? (entry.integrableNow ? 'Oui' : 'Non')
        : entry[key];
      return field(label, value);
    }).join('');
  const links = [
    entry.internalUrl ? internalLink(entry.internalUrl, entry.internalLabel, true) : '',
    entry.externalUrl && entry.externalUrl.startsWith('https://')
      ? `<a class="btn small secondary" href="${esc(entry.externalUrl)}" target="_blank" rel="noopener noreferrer">${esc(entry.externalLabel || 'Site externe')} ↗</a>`
      : '',
  ].filter(Boolean).join(' ');
  return `
  <article class="card">
    <div class="meta-row" style="margin-bottom:10px">
      <span class="badge warn" title="${esc(LEGAL_CLASSES[entry.legalClass] || '')}">Classe juridique ${esc(entry.legalClass)}</span>
      <span class="badge ${entry.integratedInNoetiq ? 'ok' : 'bad'}">${entry.integratedInNoetiq ? 'Intégré (original NOETIQ)' : 'Non intégré'}</span>
      <span class="badge ${entry.integrableNow ? 'ok' : 'bad'}">${entry.integrableNow ? 'Intégrable immédiatement' : 'Non intégrable immédiatement'}</span>
    </div>
    <h3 style="margin-top:0">${esc(entry.officialName)}</h3>
    ${fields}
    ${links ? `<p style="margin:14px 0 0;display:flex;flex-wrap:wrap;gap:8px">${links}</p>` : ''}
  </article>`;
}

function bankPanel() {
  const summary = testBankSummary();
  return `
    <p class="lead">Inventaire documenté des véritables instruments :
    ${esc(summary.total)} fiches, dont ${esc(summary.integrated)} intégrées
    (contenu original NOETIQ uniquement) et ${esc(summary.documentaryOnly)}
    documentaires seulement. Aucun item ni aucune norme protégés ne sont
    détenus ici : WAIS/WISC/Raven (Pearson) interdits sans licence et
    professionnel qualifié, Mensa en lien externe seulement, ICAR
    académique uniquement, MaRs-IB et Hagen sans confirmation = aucun
    item. NOETIQ ne prétend pas détenir les items Sandia (non récupérés) :
    les matrices jouables sont originales et étiquetées expérimentales.</p>
    <div class="notice"><strong>Tu possèdes un questionnaire ou tu es
    autorisé à l’utiliser ?</strong> Importe-le localement (JSON, CSV, PDF,
    DOCX, image), corrige-le et valide-le : un QI n’y sera calculé que par
    une table normative officielle autorisée importée avec lui.
    <p style="margin:10px 0 0"><a class="btn small" href="#/importer">Importer un questionnaire</a></p></div>
    <div class="grid grid-2">${TEST_BANK.map(bankCard).join('')}</div>`;
}

export function viewCognitiveEvaluations(container, ctx = {}) {
  void ctx;
  const tabs = [
    { id: 'resultats', label: 'Comprendre les résultats', html: resultsPanel() },
    { id: 'banque-de-tests', label: 'Banque de tests', html: bankPanel() },
    ...CATEGORY_ORDER.map((category) => ({
      id: category,
      label: CATEGORY_LABELS[category] || category,
      html: categoryPanel(category),
    })),
  ];

  container.innerHTML = `
  <h1>${icon('brain', 28)} Évaluations cognitives</h1>
  <p class="lead">Ce que NOETIQ propose réellement, et ce qu’il ne
  propose pas. NOETIQ ne produit <strong>aucun QI clinique</strong> :
  pas de WAIS, de WISC ni de Raven officiel ici, aucun item ni aucune
  norme copiés. Les évaluations NOETIQ sont des exercices originaux
  donnant un <strong>indice expérimental de 0 à 100</strong> (pas un
  QI), l’entraînement sert à s’exercer, et les matrices originales
  NOETIQ donnent un score brut sans conversion en QI. Les autres
  instruments ci-dessous sont documentés honnêtement, avec la raison
  pour laquelle ils ne sont pas intégrés.</p>

  <div class="notice"><strong>À retenir :</strong> un indice
  expérimental NOETIQ ou un score d’entraînement ne vaut ni bilan
  psychologique, ni QI validé, ni qualification à une société comme
  Mensa.</div>

  ${tabsHTML('instruments', 'Catégories d’évaluations cognitives', tabs)}

  <section class="card" style="margin-top:20px">
    <h2 style="margin-top:0">Pour un bilan réel : psychologue qualifié</h2>
    <p>Si tu as besoin d’une évaluation reconnue — bilan cognitif,
    orientation scolaire ou professionnelle, démarche médicale ou
    administrative — adresse-toi à un <strong>psychologue
    qualifié</strong>, seul habilité à administrer et interpréter les
    tests psychométriques officiels (WAIS, WISC, Raven…) sous licence,
    avec leurs normes. NOETIQ peut t’aider à t’entraîner et à observer
    ta progression, mais ne remplace pas ce bilan.</p>
    <p style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:0">
      <a class="btn small" href="#/tests">Tests NOETIQ (expérimentaux)</a>
      <a class="btn small secondary" href="#/matrices">Atelier matrices</a>
      <a class="btn small secondary" href="#/non-verbal">Raisonnement non verbal</a>
      <a class="btn small secondary" href="#/entrainement">Entraînement</a>
      <a class="btn small secondary" href="#/importer">Importer un questionnaire (local)</a>
      <a class="btn small secondary" href="#/tests-authentiques">Tests authentiques</a>
      <a class="btn small secondary" href="#/comparaison-instruments">Comparer entre instruments</a>
    </p>
  </section>`;

  bindTabs(container);
}
