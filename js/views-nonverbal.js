// Étape 44 — Vue du parcours non verbal (#/non-verbal, route branchée
// par le coordinateur).
//
// Le démarrage passe par ctx.startNonverbal() fourni par le
// coordinateur, qui construit la batterie (buildNonverbalBattery,
// js/nonverbal.js) et lance le moteur avec exemples non notés et
// transitions par type. Si ctx.startNonverbal est absent, le bouton
// est désactivé et la page le dit honnêtement. L'historique affiché
// vient de l'historique d'évaluations (entrées kind/source
// 'nonverbal'), avec liens vers le rapport et le rapport expert ;
// l'analyse par type reste séparée et prudente (voir
// NONVERBAL_WARNING : non verbal ≠ culturellement neutre, aucun QI).

import { esc, icon, figureSVG } from './ui.js';
import { loadProfile, loadHistory } from './storage.js';
import { formatDuration } from './timer.js';
import {
  NONVERBAL_TYPES, NONVERBAL_WARNING, analyzeNonverbal,
} from './nonverbal.js';

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const escNum = (v, fallback = 0) => esc(String(num(v, fallback)));

const shape = (name, opts = {}) => ({ kind: 'shape', shape: name, ...opts });

/* Démonstrations visuelles des 4 types (figures d'exemple, pas des
   exercices notés) : elles montrent le format avant le démarrage,
   comme l'exemple non noté qui ouvre chaque section. */
const DEMOS = {
  matrices: () => figureSVG({
    kind: 'matrix',
    cells: [
      shape('circle'), shape('square'), shape('triangle'),
      shape('square'), shape('triangle'), shape('circle'),
      shape('triangle'), shape('circle'), null,
    ],
  }, 170),
  'analogies-suites': () => `
    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center">
      ${figureSVG({ kind: 'row', items: [shape('arrow'), shape('arrow', { rotation: 90 }), shape('triangle')] }, 190)}
      <span aria-hidden="true" style="font-weight:800">→ ?</span>
    </div>`,
  spatial: () => `
    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center">
      ${figureSVG({
        kind: 'grid', rows: 3, cols: 3,
        marks: { 0: shape('circle'), 1: shape('square'), 3: shape('triangle') },
      }, 110)}
      <span aria-hidden="true" style="font-weight:800">⟳</span>
      ${figureSVG({
        kind: 'grid', rows: 3, cols: 3,
        marks: { 1: shape('triangle'), 2: shape('circle'), 5: shape('square') },
      }, 110)}
    </div>`,
  symboles: () => `
    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center">
      ${figureSVG({
        kind: 'row',
        items: [shape('star'), shape('star'), shape('star', { fill: 'outline' }), shape('star')],
      }, 190)}
    </div>`,
};

function isNonverbalEntry(entry) {
  return Boolean(entry && (entry.kind === 'nonverbal' || entry.source === 'nonverbal'));
}

function fmtDate(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? 'date inconnue' : d.toLocaleString('fr-FR');
}

export function viewNonverbal(container, ctx = {}) {
  const profile = loadProfile();
  const mode = profile.mode;
  const canStart = ctx && typeof ctx.startNonverbal === 'function';
  const history = loadHistory().filter(isNonverbalEntry);
  const scoredPerType = mode === 'child' ? 3 : 4;
  const scoredTotal = scoredPerType * NONVERBAL_TYPES.length;

  container.innerHTML = `
  <h1>Parcours de raisonnement non verbal</h1>
  <p class="lead">Figures, matrices, analogies visuelles, rotations et
  symboles, avec des consignes très courtes et un exemple non noté
  avant chaque type d’exercice. Ce parcours limite la dépendance aux
  connaissances linguistiques : pas de définitions, pas de texte à
  comprendre, pas de problèmes rédigés. Parcours actuel :
  <strong>${mode === 'child' ? 'Enfant' : 'Adulte'}</strong> ·
  ${escNum(scoredTotal)} exercices notés
  (${escNum(scoredPerType)} par type) + ${escNum(NONVERBAL_TYPES.length)} exemples non notés.</p>
  <div class="notice"><strong>Non verbal ne veut pas dire
  culturellement neutre :</strong> ${esc(NONVERBAL_WARNING)}</div>
  ${canStart ? '' : `
  <div class="notice" style="margin-top:16px"><strong>Démarrage pas
  encore branché :</strong> cette page est prête, mais le lancement du
  parcours non verbal n’est pas encore connecté dans cette version.
  Tu peux déjà découvrir les types d’exercices et leurs exemples
  ci-dessous ; le bouton s’activera dès que le branchement sera fait.</div>`}

  <p style="margin-top:18px">
    <button type="button" class="btn" id="btn-start-nonverbal" ${canStart ? '' : 'disabled'}>
      ${icon('play', 18)} Démarrer le parcours non verbal</button>
  </p>

  <h2>Les quatre types d’exercices</h2>
  <p class="lead">Chaque type commence par un exemple non noté, pour
  montrer le format avant les exercices qui comptent. La consigne
  affichée pendant le parcours est volontairement très courte :
  c’est la figure qui porte l’information.</p>
  <div class="grid grid-2">
    ${NONVERBAL_TYPES.map((type) => `
    <article class="card family-card">
      <h3>${esc(type.name)}</h3>
      <div class="stimulus" style="margin:8px 0" aria-hidden="true">
        ${DEMOS[type.id] ? DEMOS[type.id]() : ''}
      </div>
      <p><strong>Consigne courte :</strong> « ${esc(type.shortInstruction)} »</p>
      <p>${esc(type.demo)}</p>
      <div class="meta-row">
        <span class="badge">1 exemple non noté</span>
        <span class="badge">${escNum(scoredPerType)} exercices notés</span>
      </div>
    </article>`).join('')}
  </div>

  <section class="card" style="margin-top:16px">
    <h3 style="margin-top:0">Une analyse séparée, par type</h3>
    <p>Le rapport du parcours analyse les résultats
    <strong>type par type</strong> (matrices, analogies et suites,
    rotation spatiale, symboles) : réussites, pourcentage et temps
    moyen pour chacun, avec des commentaires prudents. Cette analyse
    est séparée de celle des domaines verbaux et numériques : elle ne
    produit ni QI ni score normé, et ne compare pas la personne à une
    population.</p>
    <p class="muted">Comparer deux parcours non verbaux demande la même
    prudence : la familiarité avec les matrices et les puzzles
    augmente avec la pratique, donc une progression peut refléter
    l’entraînement au format autant qu’un changement de raisonnement.
    Les effectifs par type sont faibles (${escNum(scoredPerType)} exercices) :
    un seul exercice fait varier le pourcentage de
    ${escNum(Math.round(100 / scoredPerType))} points.</p>
  </section>

  <h2>Tes parcours non verbaux précédents</h2>
  ${history.length ? history.slice(0, 10).map((entry) => {
    const analysis = analyzeNonverbal(entry);
    return `
    <div class="card" style="margin-bottom:12px">
      <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between">
        <div style="flex:1;min-width:220px">
          <strong>${esc(entry.title || 'Parcours non verbal')}</strong><br>
          <span class="muted">${esc(fmtDate(entry.date))} ·
          ${entry.mode === 'child' ? 'Enfant' : 'Adulte'} ·
          durée ${esc(formatDuration(entry.durationMs))}</span>
        </div>
        <div class="meta-row">
          <span class="badge ${analysis.percent !== null && analysis.percent >= 70 ? 'ok' : 'warn'}">
            ${analysis.total
              ? `${escNum(analysis.correct)}/${escNum(analysis.total)} · ${escNum(analysis.percent)} %`
              : 'Analyse par type indisponible'}</span>
        </div>
      </div>
      ${analysis.total ? `
      <div class="meta-row" style="margin-top:10px">
        ${analysis.byType.map((b) => `
        <span class="badge">${esc(b.name)} : ${b.total ? `${escNum(b.correct)}/${escNum(b.total)}` : '—'}</span>`).join('')}
      </div>` : ''}
      <p style="display:flex;gap:10px;flex-wrap:wrap;margin:14px 0 0">
        <a class="btn small secondary" href="#/rapport/${esc(entry.id)}">Ouvrir le rapport</a>
        <a class="btn small secondary" href="#/rapport-expert/${esc(entry.id)}">Rapport expert</a>
      </p>
    </div>`;
  }).join('') : `
  <div class="card empty"><div class="icon">🧩</div>
    <p><strong>Aucun parcours non verbal pour le moment.</strong><br>
    Démarre un premier parcours ci-dessus : l’exemple non noté de
    chaque type te montrera le format avant de commencer.</p></div>`}
  `;

  const startBtn = container.querySelector('#btn-start-nonverbal');
  if (startBtn && canStart) {
    startBtn.addEventListener('click', () => ctx.startNonverbal());
  }
}
