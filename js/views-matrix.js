// Étape 27 — Atelier matrices (#/matrices, route à brancher dans app.js).
// Génère des matrices 3×3 à la demande (js/matrix-generator.js), laisse
// choisir parmi 4 figures avec correction immédiate, et révèle les règles.
// Entraînement libre : rien n'est enregistré dans l'historique d'évaluations,
// aucun indice psychométrique ni QI. Aucun menu bas : navigation verticale,
// grandes zones tactiles.

import { esc, figureSVG, icon } from './ui.js';
import {
  MATRIX_COMPLEXITIES, MATRIX_LEVELS, generateMatrix, validateMatrix,
} from './matrix-generator.js';

const LETTERS = ['A', 'B', 'C', 'D'];

export function viewMatrixWorkshop(container, ctx = {}) {
  const state = {
    level: MATRIX_LEVELS.includes(ctx.level) ? ctx.level : 'Facile',
    instance: null,
    valid: false,
    selected: null,
    revealed: false,
    generated: 0,
    validated: 0,
    answered: 0,
    correctFirstTry: 0,
    countedThisInstance: false,
  };

  function newMatrix() {
    state.instance = generateMatrix({ level: state.level });
    // Contrôle d'unicité à chaque génération : le compteur « validées »
    // ne monte que si exactement un choix satisfait toutes les règles.
    const check = validateMatrix(state.instance);
    state.valid = check.valid && check.satisfying.length === 1
      && check.satisfying[0] === state.instance.answer;
    state.generated += 1;
    if (state.valid) state.validated += 1;
    state.selected = null;
    state.revealed = false;
    state.countedThisInstance = false;
    render();
  }

  function feedback() {
    if (state.selected === null) {
      return '<p class="muted" role="status">Choisis la figure qui complète la matrice.</p>';
    }
    if (state.selected === state.instance.answer) {
      return `<p role="status"><span class="badge ok">Bonne réponse ✓</span>
        La figure ${LETTERS[state.selected]} respecte ${state.instance.rules.length > 1
          ? 'toutes les règles' : 'la règle'} de la matrice.</p>`;
    }
    return `<p role="status"><span class="badge bad">Pas encore ✗</span>
      La figure ${LETTERS[state.selected]} ne respecte pas ${state.instance.rules.length > 1
        ? 'toutes les règles' : 'la règle'}. Réessaie, ou révèle les règles ci-dessous.</p>`;
  }

  function choiceStyle(index) {
    const base = 'display:flex;flex-direction:column;align-items:center;gap:6px;'
      + 'min-height:120px;padding:12px;border-radius:14px;cursor:pointer;'
      + 'background:var(--surface,#fff);color:inherit;font:inherit;width:100%';
    if (state.revealed && index === state.instance.answer) {
      return `${base};border:3px solid #2e7d32`;
    }
    if (state.selected === index) {
      const ok = index === state.instance.answer;
      return `${base};border:3px solid ${ok ? '#2e7d32' : '#c62828'}`;
    }
    return `${base};border:2px solid var(--border,#dde4ef)`;
  }

  function render() {
    const inst = state.instance;
    const complexity = MATRIX_COMPLEXITIES.find((c) => c.level === state.level);
    container.innerHTML = `
    <h1>Atelier matrices</h1>
    <p class="lead">Des matrices 3×3 générées à la demande : formes, couleurs,
    quantités, positions, rotations et superpositions se combinent selon le niveau.
    Entraînement libre, séparé des évaluations — aucun score, aucun QI.</p>

    <div class="card" style="margin-top:16px">
      <h3 style="margin-top:0">Niveau</h3>
      <div role="radiogroup" aria-label="Niveau de difficulté"
        style="display:flex;flex-wrap:wrap;gap:10px">
        ${MATRIX_LEVELS.map((level) => `
        <button type="button" class="btn ${level === state.level ? '' : 'secondary'}"
          data-matrix-level="${esc(level)}" role="radio"
          aria-checked="${level === state.level}"
          style="min-height:48px;padding:10px 18px">${esc(level)}</button>`).join('')}
      </div>
      <p class="muted">${esc(complexity ? complexity.description : '')}</p>
      <p style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:0">
        <button type="button" class="btn" id="btn-matrix-new" style="min-height:48px">
          ${icon('grid', 18)} Générer une matrice</button>
        <button type="button" class="btn secondary" id="btn-matrix-reveal"
          aria-expanded="${state.revealed}" style="min-height:48px">
          ${state.revealed ? 'Masquer les règles' : 'Révéler les règles et l’explication'}</button>
      </p>
    </div>

    <div class="grid grid-4" style="margin-top:16px">
      <div class="card"><div class="stat-num">${state.generated}</div>
        <p class="muted">Matrices générées (session)</p></div>
      <div class="card"><div class="stat-num">${state.validated}</div>
        <p class="muted">Matrices validées : réponse unique vérifiée</p></div>
      <div class="card"><div class="stat-num">${state.answered}</div>
        <p class="muted">Matrices tentées</p></div>
      <div class="card"><div class="stat-num">${state.correctFirstTry}</div>
        <p class="muted">Réussies du premier coup</p></div>
    </div>

    <div class="card" style="margin-top:16px">
      <p style="margin-top:0">
        <span class="badge">${esc(inst.level)}</span>
        <span class="badge">${inst.rules.length} règle${inst.rules.length > 1 ? 's' : ''} à trouver</span>
        ${state.valid ? '<span class="badge ok">Réponse unique vérifiée ✓</span>' : ''}
      </p>
      <div style="display:flex;justify-content:center">
        ${figureSVG(inst.figure, 330)}
      </div>
      ${feedback()}
      <div role="radiogroup" aria-label="Choix de réponse"
        style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-top:12px">
        ${inst.choices.map((choice, i) => `
        <button type="button" data-matrix-choice="${i}" role="radio"
          aria-checked="${state.selected === i}"
          aria-label="Choix ${LETTERS[i]}" style="${choiceStyle(i)}">
          ${figureSVG(choice.figure, 110)}
          <strong>${LETTERS[i]}${state.revealed && i === inst.answer ? ' ✓' : ''}</strong>
        </button>`).join('')}
      </div>
      ${state.revealed ? `
      <div class="notice" style="margin-top:16px">
        <strong>Règles de cette matrice</strong>
        <ol style="margin:8px 0;padding-left:22px">
          ${inst.rules.map((rule) => `<li>${esc(rule.label)}</li>`).join('')}
        </ol>
        <p style="margin-bottom:0">${esc(inst.explanation)}
        La bonne réponse est la figure <strong>${LETTERS[inst.answer]}</strong>.</p>
      </div>` : ''}
    </div>`;

    container.querySelectorAll('[data-matrix-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.level = btn.dataset.matrixLevel;
        newMatrix();
      });
    });
    container.querySelector('#btn-matrix-new').addEventListener('click', newMatrix);
    container.querySelector('#btn-matrix-reveal').addEventListener('click', () => {
      state.revealed = !state.revealed;
      render();
    });
    container.querySelectorAll('[data-matrix-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const index = Number(btn.dataset.matrixChoice);
        if (!state.countedThisInstance) {
          state.countedThisInstance = true;
          state.answered += 1;
          if (index === state.instance.answer) state.correctFirstTry += 1;
        }
        state.selected = index;
        render();
      });
    });
  }

  newMatrix();
}
