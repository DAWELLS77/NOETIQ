// Moteur de test : une question à la fois, timers, sauvegarde de session,
// reprise, confirmation de fin. Gère tous les types de questions.
import { esc, figureSVG, toast } from './ui.js';
import { Countdown, formatClock } from './timer.js';
import { summarize, describeAnswer, describeCorrect, domainOf, checkAnswer, DOMAINS } from './scoring.js';
import {
  saveSession, clearSession, addHistoryEntry, loadProfile, recordQuestionUsage,
  lastStorageError,
} from './storage.js';
import {
  loadSettings, accessibilitySnapshot, accessibilityDifferences,
} from './settings.js';
import { instantiate, adaptiveStep, ITEM_BANK_VERSION } from './questions.js';
import { classifyError } from './analysis.js';
import { SCORING_VERSION } from './psychometrics.js';
import { LEVELS, difficultyModeConfig } from './config.js';

export class TestEngine {
  /* Options ajoutées aux étapes 19-20 (rétrocompatibles, défauts = comportement historique) :
     - training: true → série d'entraînement : feedback immédiat après chaque
       exercice, AUCUNE entrée dans l'historique d'évaluations, aucun indice
       psychométrique, aucune sauvegarde de session reprenable ; onFinish
       reçoit un résumé d'entraînement (voir finish()).
     - entryMeta: objet fusionné dans l'entrée d'historique (ex. session
       examinateur : { source:'examiner', participantPseudonym,
       examinerSessionId }) ; les champs du moteur restent prioritaires. */
  constructor({ container, testId, title, kind, mode, questions, timeLimitMin, allowBack,
    session = null, onFinish, onExit, difficultyMode = 'standard', reserve = [],
    sectionStarts = [], practiceCount = 0, evaluation = null,
    training = false, entryMeta = null }) {
    this.training = Boolean(training);
    this.entryMeta = session ? (session.entryMeta || entryMeta) : entryMeta;
    this.feedback = null; // entraînement : correction affichée pour la question courante
    this.container = container;
    this.testId = testId;
    this.title = title;
    this.kind = kind;
    this.mode = mode;
    this.allowBack = allowBack;
    this.onFinish = onFinish;
    this.onExit = onExit;
    this.profile = loadProfile();
    this.settings = loadSettings();
    // Étape 21 : réglages d'accessibilité figés au début de la
    // passation, écrits dans l'entrée d'historique (comparabilité).
    // Reprise : instantané d'origine conservé, changement signalé.
    this.accessibility = (session && session.accessibility)
      ? session.accessibility : accessibilitySnapshot(this.settings);
    if (session && session.accessibility) {
      const diff = accessibilityDifferences(session.accessibility,
        accessibilitySnapshot(this.settings));
      if (!diff.known || diff.differences.length) {
        this.accessibility = { ...session.accessibility, resumedWithDifferentSettings: true };
      }
    }
    this.difficultyMode = session ? (session.difficultyMode || 'standard') : difficultyMode;
    this.reserve = [...reserve];
    this.sectionStarts = session ? (session.sectionStarts || []) : sectionStarts;
    this.practiceCount = session ? (session.practiceCount || 0) : practiceCount;
    this.evaluation = session ? (session.evaluation || null) : evaluation;
    this.transition = null;
    this.introPending = Boolean(this.evaluation && !session);
    this.evaluatedIndices = new Set(session ? (session.evaluatedIndices || []) : []);
    this.difficultyHistory = session ? (session.difficultyHistory || []) : [];
    this.adaptiveState = session ? (session.adaptiveState || {}) : {};
    // Étape 34 : horodatages du rappel différé (présentation/rappel),
    // persistés pour survivre à une interruption/reprise.
    this.deferredTimes = session ? (session.deferredTimes || {}) : {};

    // Instances figées pour toute la session : copie profonde gelée,
    // la séquence affichée et la réponse attendue ne peuvent pas diverger
    // entre rendus ni après reprise.
    const freezeQuestions = (qs) => JSON.parse(JSON.stringify(qs)).map((q) => Object.freeze(q));
    if (session) {
      this.questions = freezeQuestions(session.questions);
      this.answers = session.answers;
      this.responseMs = session.responseMs;
      this.index = Math.min(session.index || 0, this.questions.length - 1);
      this.remainingSec = session.remainingSec;
      this.startedAt = session.startedAt || Date.now();
    } else {
      this.questions = freezeQuestions(questions);
      this.answers = Array(questions.length).fill(null);
      this.responseMs = Array(questions.length).fill(null);
      this.index = 0;
      this.remainingSec = Math.round(timeLimitMin * 60);
      this.startedAt = Date.now();
    }
    this.locked = new Set();
    // Phase d'affichage dès la première question si c'est une question
    // mémoire non répondue (avant : 'answer' d'office, séquence jamais
    // montrée quand le test commençait par de la mémoire).
    this.phase = this.needsShowPhase(this.questions[this.index]) &&
      this.answers[this.index] === null ? 'show' : 'answer';
    this.questionShownAt = null;
    this.showTimeout = null;
    this.perQuestionTimer = null;
    this.finished = false;
    this.advancing = false;
    this.autoAdvancedAt = -10000;

    this.timer = new Countdown(
      this.remainingSec,
      (sec) => {
        this.remainingSec = sec;
        const el = this.container.querySelector('#total-timer');
        if (el) {
          el.textContent = `${sec <= 60 ? '⚠ ' : ''}⏱ ${formatClock(sec)}`;
          el.classList.toggle('low', sec <= 60);
        }
      },
      () => {
        toast(this.training ? 'Temps écoulé : fin de la série d’entraînement.' : 'Temps écoulé : fin du test.');
        this.finish(true);
      },
    );
  }

  start() {
    this.bindKeyboard();
    if (this.introPending) {
      this.renderIntro();
      this.persist();
      return;
    }
    if (this.index >= this.practiceCount) this.timer.start();
    this.render();
    this.persist();
  }

  /* Phase d'accueil formelle (étape 15) : instructions standardisées,
     conditions de passation, entraînement non noté annoncé. Le
     chronomètre ne démarre qu'à l'entrée dans les exercices. */
  renderIntro() {
    const child = this.mode === 'child';
    this.container.innerHTML = `
    <section class="card formal-intro">
      <p class="badge">${esc(this.evaluation.name)}</p>
      <h1>${esc(this.title)}</h1>
      <p class="lead">${this.settings.simpleLanguage
        ? 'Bienvenue. Tu vas répondre à des exercices. Un exercice à la fois. Tu peux faire des pauses entre les parties. Fais de ton mieux, tranquillement.'
        : child
          ? 'Bienvenue ! Tu vas faire des petits exercices de réflexion, de mémoire et de rapidité. Il n’y a pas de mauvaise note : fais de ton mieux, tranquillement.'
          : 'Bienvenue dans cette évaluation d’entraînement. Elle couvre les six domaines cognitifs, avec des transitions guidées et des pauses facultatives entre les domaines.'}</p>
      <h3>Conditions de passation</h3>
      <ul>
        <li>Installe-toi au calme, sans aide extérieure, pour un résultat représentatif.</li>
        <li>Commence par ${this.practiceCount} exercice(s) d’entraînement <strong>non notés</strong> pour te familiariser avec les consignes.</li>
        <li>Entre chaque domaine, une transition te proposera une pause : le chronomètre sera arrêté pendant la pause.</li>
        <li>Mode de difficulté : <strong>${esc(difficultyModeConfig(this.difficultyMode).name)}</strong> — ${esc(difficultyModeConfig(this.difficultyMode).description)}</li>
        <li>Durée estimée : environ ${this.evaluation.estimatedMin} minutes${child ? ' (plus de temps t’est accordé)' : ''}.</li>
        <li>Clavier : touches <strong>1 à 9</strong> pour choisir une réponse, <strong>← / →</strong> pour changer de question si c’est autorisé.</li>
      </ul>
      <div class="notice">Évaluation expérimentale d’entraînement, inspirée des grands domaines
      cognitifs. Ce n’est <strong>pas</strong> une administration officielle WAIS ou WISC,
      elle ne produit pas de QI et ne remplace pas un examen psychologique professionnel.</div>
      <p style="margin-top:18px"><button type="button" class="btn" id="btn-begin">
        ${child ? 'Commencer l’entraînement 🎈' : 'Commencer l’entraînement'}</button></p>
    </section>`;
    this.container.querySelector('#btn-begin').addEventListener('click', () => {
      this.introPending = false;
      if (!this.practiceCount) this.timer.start();
      this.render();
      this.persist();
    });
  }

  /* Transition entre domaines (étape 15) : pause facultative,
     chronomètre arrêté pendant la transition. */
  renderTransition() {
    const { nextIndex, section } = this.transition;
    const domain = DOMAINS.find((d) => d.id === section.domain);
    const child = this.mode === 'child';
    const done = this.answers.filter((a, i) => i >= this.practiceCount && a !== null && a !== '').length;
    this.container.innerHTML = `
    <section class="card formal-intro" style="text-align:center">
      <p class="badge">${nextIndex <= this.practiceCount ? 'Entraînement terminé' : 'Transition'}</p>
      <h1>${child ? 'Bravo, on continue ! 🌟' : 'Domaine suivant'}</h1>
      <p class="lead" style="margin:auto">${child
        ? `Prochain jeu de réflexion : <strong>${esc(domain ? domain.name : section.domain)}</strong>. Tu peux souffler un peu avant de continuer.`
        : this.settings.simpleLanguage
          ? `Partie suivante : <strong>${esc(domain ? domain.name : section.domain)}</strong>. Tu peux te reposer un peu. Le temps est arrêté pendant la pause.`
          : `Prochain domaine : <strong>${esc(domain ? domain.name : section.domain)}</strong>. Prends une pause si tu le souhaites : le chronomètre est arrêté.`}</p>
      <p class="muted">${done} réponse(s) enregistrée(s) · temps restant ${formatClock(this.remainingSec)}</p>
      <p style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:18px">
        <button type="button" class="btn" id="btn-continue">${child ? 'Je continue !' : 'Continuer'}</button>
        <button type="button" class="btn secondary" id="btn-pause-quit">Sauvegarder et reprendre plus tard</button>
      </p>
    </section>`;
    this.container.querySelector('#btn-continue').addEventListener('click', () => {
      const target = this.transition.nextIndex;
      this.transition = null;
      if (target >= this.practiceCount) this.timer.start();
      this.index = target;
      this.phase = this.needsShowPhase(this.current()) && this.answers[target] === null ? 'show' : 'answer';
      this.render();
      this.persist();
    });
    this.container.querySelector('#btn-pause-quit').addEventListener('click', () => {
      this.transition = null;
      this.persist();
      this.destroy();
      toast('Session sauvegardée : tu pourras la reprendre depuis la page Tests.');
      if (this.onExit) this.onExit();
    });
  }

  // Raccourcis clavier documentés (Paramètres) : 1-9 choix, ←/→ navigation.
  // Ignorés pendant la saisie de texte et avec modificateurs.
  bindKeyboard() {
    if (this.keyHandler) return;
    this.keyHandler = (e) => {
      if (this.finished || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      const typing = target && (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' ||
        target.isContentEditable);
      if (typing || !this.container.isConnected) return;
      if (e.key === 'ArrowRight') {
        const next = this.container.querySelector('#btn-next, #btn-training-next');
        if (next) { e.preventDefault(); next.click(); }
      } else if (e.key === 'ArrowLeft') {
        const prev = this.container.querySelector('#btn-prev');
        if (prev && !prev.disabled) { e.preventDefault(); prev.click(); }
      } else if (/^[1-9]$/.test(e.key) && this.phase === 'answer') {
        const btn = [...this.container.querySelectorAll('[data-choice]')][Number(e.key) - 1];
        if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
      }
    };
    document.addEventListener('keydown', this.keyHandler);
  }

  destroy() {
    if (this.keyHandler) {
      document.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
    this.timer.stop();
    if (this.perQuestionTimer) this.perQuestionTimer.stop();
    if (this.showTimeout) clearTimeout(this.showTimeout);
  }

  persist() {
    if (this.finished) return;
    // Entraînement (étape 19) : jamais de session reprenable, pour ne pas
    // polluer la reprise d'évaluation ni mélanger les deux historiques.
    if (this.training) return;
    saveSession({
      testId: this.testId, title: this.title, kind: this.kind, mode: this.mode,
      questions: this.questions, answers: this.answers, responseMs: this.responseMs,
      index: this.index, remainingSec: this.remainingSec,
      allowBack: this.allowBack, startedAt: this.startedAt, savedAt: Date.now(),
      difficultyMode: this.difficultyMode,
      scoringVersion: SCORING_VERSION, sectionStarts: this.sectionStarts,
      practiceCount: this.practiceCount, evaluation: this.evaluation,
      difficultyHistory: this.difficultyHistory, adaptiveState: this.adaptiveState,
      evaluatedIndices: [...this.evaluatedIndices],
      entryMeta: this.entryMeta,
      accessibility: this.accessibility,
      deferredTimes: this.deferredTimes,
    });
    if (lastStorageError() && !this.persistWarned) {
      this.persistWarned = true;
      toast('Attention : la session n’a pas pu être sauvegardée (stockage plein ou bloqué). Termine sans fermer l’onglet, puis exporte tes données.');
    }
  }

  current() {
    return this.questions[this.index];
  }

  recordResponseTime() {
    if (this.questionShownAt !== null && this.responseMs[this.index] === null) {
      this.responseMs[this.index] = Math.round(performance.now() - this.questionShownAt);
    }
  }

  goTo(i) {
    if (i < 0 || i >= this.questions.length) return;
    if (!this.allowBack && i < this.index) return;
    this.recordResponseTime();
    if (i > this.index) this.adaptAfter(this.index, i);
    // Transition entre domaines (évaluation approfondie) : écran de
    // pause, chronomètre arrêté, avant d'entrer dans la section suivante.
    const section = this.sectionStarts.find((s) => s.index === i && i > this.index);
    if (section && this.evaluation) {
      this.transition = { nextIndex: i, section };
      this.timer.pause();
      this.renderTransition();
      this.persist();
      return;
    }
    this.index = i;
    this.feedback = null;
    this.phase = this.needsShowPhase(this.current()) && this.answers[i] === null ? 'show' : 'answer';
    this.render();
    this.persist();
  }

  /* Étape 19 : validation en entraînement → correction immédiate.
     Verrouille la question, arrête son chronomètre, affiche bonne
     réponse + explication pédagogique, puis l'utilisateur avance
     manuellement. Ne concerne que le mode training. */
  validateAnswer(timeUp = false) {
    if (!this.training || this.finished || this.feedback) return;
    if (this.phase === 'show') return; // phase mémoire : rien à valider
    this.recordResponseTime();
    if (this.perQuestionTimer) { this.perQuestionTimer.stop(); this.perQuestionTimer = null; }
    const q = this.current();
    const answer = this.answers[this.index];
    this.locked.add(this.index);
    this.feedback = {
      index: this.index,
      correct: checkAnswer(q, answer),
      given: describeAnswer(q, answer),
      expected: describeCorrect(q),
      explanation: q.explanation || '',
      timeUp: Boolean(timeUp),
    };
    this.render();
  }

  advanceTraining() {
    if (!this.training || this.finished) return;
    this.feedback = null;
    if (this.index < this.questions.length - 1) this.goTo(this.index + 1);
    else this.finish(false);
  }

  /* Étape 12 : difficulté adaptative par domaine.
     2 réussites consécutives → niveau +1 ; 2 erreurs consécutives →
     niveau −1 ; jamais plus d'un niveau à la fois, borné aux niveaux
     du parcours. La question suivante (même famille) est échangée
     contre une question de réserve au niveau cible si disponible. */
  adaptAfter(fromIndex, nextIndex) {
    if (this.difficultyMode !== 'adaptive') return;
    if (this.evaluatedIndices.has(fromIndex)) return;
    const q = this.questions[fromIndex];
    if (!q || q.practice) return;
    const answer = this.answers[fromIndex];
    if (answer === null || answer === '' || (Array.isArray(answer) && !answer.length)) return;
    this.evaluatedIndices.add(fromIndex);
    const domain = domainOf(q);
    const levels = this.mode === 'child'
      ? ['Facile', 'Intermédiaire'] : LEVELS;
    const state = this.adaptiveState[domain] || {
      levelIdx: Math.max(0, levels.indexOf(q.level)), streakCorrect: 0, streakWrong: 0,
    };
    const correct = checkAnswer(q, answer);
    const stepped = adaptiveStep(state, correct, levels);
    const reason = stepped.reason;
    this.adaptiveState[domain] = stepped.state;
    if (reason) {
      this.difficultyHistory.push({
        atIndex: fromIndex, domain, level: levels[stepped.state.levelIdx], reason,
      });
    }
    // Échange de la question suivante si son niveau ne correspond pas
    // au niveau cible du domaine.
    const next = this.questions[nextIndex];
    if (!next || next.practice || this.answers[nextIndex] !== null) return;
    const targetLevel = levels[stepped.state.levelIdx];
    if (domainOf(next) !== domain || next.level === targetLevel) return;
    const usedIds = new Set(this.questions.map((x) => x.id));
    const reserveIdx = this.reserve.findIndex((d) =>
      d.family === next.family && d.level === targetLevel && !usedIds.has(d.id));
    if (reserveIdx < 0) return;
    const [definition] = this.reserve.splice(reserveIdx, 1);
    this.questions[nextIndex] = Object.freeze(instantiate(definition));
  }

  needsShowPhase(q) {
    return Boolean(q) && (q.showPhase || q.family === 'memory') &&
      (q.stimulusText || q.stimulusGrid);
  }

  setAnswer(value) {
    if (this.locked.has(this.index)) return;
    this.answers[this.index] = value;
    const el = this.container.querySelector('#answered-count');
    if (el) el.textContent = this.answers.filter((a) => a !== null && a !== '' &&
      !(Array.isArray(a) && a.length === 0)).length;
    this.recordResponseTime();
    this.persist();
  }

  render() {
    const q = this.current();
    if (q && q.deferredPhase && !this.deferredTimes[q.deferredPhase]) {
      this.deferredTimes[q.deferredPhase] = Date.now();
    }
    const total = this.questions.length;
    const answered = this.answers.filter((a) => a !== null && a !== '' &&
      !(Array.isArray(a) && a.length === 0)).length;
    if (this.phase === 'answer') this.questionShownAt = performance.now();
    if (this.perQuestionTimer) { this.perQuestionTimer.stop(); this.perQuestionTimer = null; }
    if (this.showTimeout) { clearTimeout(this.showTimeout); this.showTimeout = null; }

    const dots = this.allowBack ? `<div class="dots" role="navigation" aria-label="Questions">
      ${this.questions.map((_, i) => {
        const answeredDot = this.answers[i] !== null && this.answers[i] !== '';
        return `<button type="button" class="dot ${answeredDot ? 'answered' : ''} ${i === this.index ? 'current' : ''}" data-goto="${i}" aria-label="Question ${i + 1}${answeredDot ? ', répondue' : ', sans réponse'}${i === this.index ? ', question actuelle' : ''}"${i === this.index ? ' aria-current="true"' : ''}>${i + 1}</button>`;
      }).join('')}
    </div>` : '';

    this.container.innerHTML = `
    <div class="test-head">
      <div>
        <h1 style="font-size:1.4em;margin:0">${esc(this.title)}</h1>
        <p class="muted" style="margin:4px 0 0">${this.training ? 'Exercice' : 'Question'} ${this.index + 1} sur ${total} · <span id="answered-count">${answered}</span> répondue(s)
        · <span class="badge">${esc(q.level)}</span> <span class="badge">${esc(q.subcategory || q.category)}</span>
        ${this.training
          ? '<span class="badge ok">Entraînement — hors évaluation, aucun score</span>'
          : `<span class="badge warn">Mode ${esc(difficultyModeConfig(this.difficultyMode).name)}</span>`}
        ${q.practice ? '<span class="badge ok">Entraînement — non noté</span>' : ''}</p>
      </div>
      ${this.settings.showTimer ? `<div class="timer ${this.remainingSec <= 60 ? 'low' : ''}" id="total-timer" role="timer" aria-label="Temps restant">${this.remainingSec <= 60 ? '⚠ ' : ''}⏱ ${formatClock(this.remainingSec)}</div>` : '<div id="total-timer" hidden></div>'}
    </div>
    <div class="progress" style="margin:14px 0" role="progressbar" aria-valuenow="${this.index + 1}" aria-valuemin="1" aria-valuemax="${total}">
      <div style="width:${((this.index + 1) / total) * 100}%"></div>
    </div>
    ${dots}
    <section class="card" aria-live="polite">
      ${this.mode === 'child' ? '<p class="badge ok">À toi de jouer, tu vas y arriver !</p>' : ''}
      <p class="question-prompt">${esc(q.prompt)}</p>
      <div id="question-body">${this.renderBody(q)}</div>
      ${this.locked.has(this.index) && !this.training ? '<p class="notice">Temps écoulé pour cette question : elle est verrouillée.</p>' : ''}
    </section>
    ${this.training && this.feedback && this.feedback.index === this.index ? `
    <div class="review-item ${this.feedback.correct ? 'correct' : 'wrong'}" aria-live="polite">
      <p><span class="badge ${this.feedback.correct ? 'ok' : 'bad'}">${this.feedback.correct ? '✓ Bonne réponse !' : '✗ Pas tout à fait'}</span>
      ${this.feedback.timeUp ? '<span class="badge warn">Temps écoulé pour cet exercice</span>' : ''}</p>
      <p>Ta réponse : <strong>${esc(this.feedback.given)}</strong><br>
      Bonne réponse : <strong>${esc(this.feedback.expected)}</strong></p>
      ${this.feedback.explanation ? `<p class="muted">${esc(this.feedback.explanation)}</p>` : ''}
    </div>` : ''}
    <div class="test-nav">
      <button type="button" class="btn secondary" id="btn-quit">${this.training ? 'Quitter la série' : 'Quitter (reprendre plus tard)'}</button>
      <div style="display:flex;gap:12px;flex-wrap:wrap">
        ${this.training
          ? (this.phase === 'show'
            ? '<span class="muted">Mémorise bien…</span>'
            : this.feedback
              ? `<button type="button" class="btn" id="btn-training-next">${this.index < total - 1 ? 'Exercice suivant →' : 'Voir le résumé de la série'}</button>`
              : '<button type="button" class="btn" id="btn-validate">Valider ma réponse</button>')
          : `${this.allowBack ? `<button type="button" class="btn secondary" id="btn-prev" ${this.index === 0 ? 'disabled' : ''}>← Précédent</button>` : ''}
        ${this.index < total - 1
          ? (q.family === 'speed'
            ? '<span class="muted">Réponds : la question suivante arrive automatiquement.</span><button type="button" class="btn secondary" id="btn-skip">Passer cette question</button>'
            : '<button type="button" class="btn" id="btn-next">Suivant →</button>')
          : '<button type="button" class="btn" id="btn-finish">Terminer le test</button>'}`}
      </div>
    </div>
    <p class="muted no-print" style="font-size:.88em">${this.settings.simpleLanguage
      ? 'Aide : touche une réponse pour la choisir. Au clavier, les touches 1 à 9 choisissent une réponse.'
      : 'Clavier : 1 à 9 pour choisir une réponse · ← / → pour naviguer (si autorisé) · Tab pour parcourir les boutons.'}</p>`;

    this.bindEvents(q);
    this.startQuestionTimers(q);
  }

  renderBody(q) {
    if (this.phase === 'show' && this.needsShowPhase(q)) {
      let stimulus = '';
      if (q.stimulusGrid) {
        const grid = Math.max(2, Math.min(8, Math.round(Number(q.stimulusGrid.grid)) || 3));
        const lit = Array.isArray(q.stimulusGrid.lit) ? q.stimulusGrid.lit : [];
        stimulus = `<div class="pos-grid" style="grid-template-columns:repeat(${grid},56px)">
          ${Array.from({ length: grid * grid }, (_, i) =>
            `<div class="pos-cell ${lit.includes(i) ? 'lit' : ''}" aria-hidden="true"></div>`).join('')}
        </div>`;
      } else {
        stimulus = `<div class="stimulus"><div class="big">${esc(q.stimulusText)}</div></div>`;
      }
      return `${stimulus}
        <p class="muted" style="text-align:center">Mémorise bien… l’affichage disparaîtra automatiquement.</p>
        <div style="text-align:center"><button type="button" class="btn" id="btn-ready">Je suis prêt(e)</button></div>`;
    }

    let stimulus = '';
    if (q.media && (q.media.kind === 'image' || q.media.kind === 'svg')) {
      const src = q.media.kind === 'image'
        ? q.media.dataUrl
        : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(q.media.svg || '')}`;
      if (typeof src === 'string' && src.startsWith('data:image/')) {
        stimulus += `<div class="stimulus"><img class="custom-media" src="${esc(src)}" alt="Illustration de la question personnalisée"></div>`;
      }
    }
    if (q.figure) stimulus += `<div class="stimulus">${figureSVG(q.figure, 240)}</div>`;
    if (q.stimulus) stimulus += this.renderStimulus(q.stimulus);
    if (q.quote) stimulus += `<div class="quote-box">${esc(q.quote)}</div>`;

    const answer = this.answers[this.index];
    const locked = this.locked.has(this.index);

    if (q.type === 'numeric' || q.type === 'text' || q.type === 'sequence') {
      const inputType = q.type === 'numeric' ? 'text' : 'text';
      const mode = q.type === 'numeric' ? 'inputmode="decimal"' : '';
      return `${stimulus}
        <label class="field"><span>Ta réponse${q.unit ? ` (en ${esc(q.unit)})` : ''}</span>
        <input type="${inputType}" ${mode} id="answer-input" value="${esc(answer ?? '')}"
          placeholder="${q.type === 'numeric' ? 'Ex. : 42 ou 3,5' : 'Écris ta réponse'}" ${locked ? 'disabled' : ''} autocomplete="off">
        </label>`;
    }

    if (q.type === 'positions') {
      const grid = Math.max(2, Math.min(8, Math.round(Number(q.stimulusGrid && q.stimulusGrid.grid)) || 3));
      const selected = Array.isArray(answer) ? answer : [];
      return `${stimulus}
        <p class="muted" style="text-align:center">${this.settings.simpleLanguage
          ? `Touche les cases que tu as vues allumées. (${selected.length} choisie(s))`
          : `Clique sur les cases que tu as vues allumées (${selected.length} sélectionnée(s)).`}</p>
        <div class="pos-grid" style="grid-template-columns:repeat(${grid},56px)">
          ${Array.from({ length: grid * grid }, (_, i) =>
            `<button type="button" class="pos-cell ${selected.includes(i) ? 'selected' : ''}" data-pos="${i}" aria-label="Case ${i + 1}" aria-pressed="${selected.includes(i)}" ${locked ? 'disabled' : ''}></button>`).join('')}
        </div>`;
    }

    // Choix : mcq, figure, multi, speed-choice
    const choices = q.choices || [];
    const hasFigures = choices.some((c) => c.figure);
    const cols = hasFigures ? (choices.length > 4 ? 'cols-3' : 'cols-2') : '';
    return `${stimulus}
      ${q.type === 'multi' ? `<p class="muted">${this.settings.simpleLanguage
        ? 'Attention : il peut y avoir plusieurs bonnes réponses. Choisis-les toutes.'
        : 'Plusieurs réponses possibles : sélectionne toutes les bonnes.'}</p>` : ''}
      <div class="choices ${cols}" role="${q.type === 'multi' ? 'group' : 'radiogroup'}">
      ${choices.map((c, i) => {
        const selected = q.type === 'multi'
          ? Array.isArray(answer) && answer.includes(i)
          : Number(answer) === i && answer !== null;
        return `<button type="button" class="choice ${selected ? 'selected' : ''}" data-choice="${i}"
          role="${q.type === 'multi' ? 'checkbox' : 'radio'}" aria-checked="${selected}" ${locked ? 'disabled' : ''}>
          <span class="letter">${String.fromCharCode(65 + i)}</span>
          ${c.figure ? `<figure>${figureSVG(c.figure, 110)}</figure>` : `<span>${esc(c.label ?? '')}</span>`}
        </button>`;
      }).join('')}
      </div>`;
  }

  renderStimulus(stim) {
    if (stim.kind === 'target-row') {
      return `<div class="stimulus">
        <div><p class="muted" style="margin:0">Symbole cible</p>${figureSVG(stim.target, 90)}</div>
        <div style="margin-top:10px">${figureSVG({ kind: 'row', items: stim.row }, Math.min(560, stim.row.length * 64))}</div>
      </div>`;
    }
    if (stim.kind === 'pair') {
      return `<div class="stimulus"><div style="display:flex;gap:28px;align-items:center;justify-content:center;flex-wrap:wrap">
        ${figureSVG(stim.a, 150)}<span style="font-size:1.6em;color:var(--muted)">?</span>${figureSVG(stim.b, 150)}
      </div></div>`;
    }
    if (stim.kind === 'code') {
      return `<div class="stimulus">
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
          ${stim.pairs.map((p) => `<div style="text-align:center;border:1px solid var(--line);border-radius:10px;padding:6px 10px;background:var(--card)">
            ${figureSVG(p.figure, 52)}<div style="font-weight:800;font-size:1.2em">${p.digit}</div></div>`).join('')}
        </div>
        <p class="muted" style="margin:12px 0 0">Symbole demandé :</p>
        ${figureSVG(stim.target, 90)}
      </div>`;
    }
    if (stim.kind === 'count-grid') {
      const cells = stim.cells.map((figure) =>
        `<div style="border:1px solid var(--line);border-radius:8px;background:var(--card);display:grid;place-items:center;padding:4px">${figureSVG(figure, 44)}</div>`).join('');
      return `<div class="stimulus">
        <div><p class="muted" style="margin:0">Symbole à compter</p>${figureSVG(stim.target, 80)}</div>
        <div style="display:grid;grid-template-columns:repeat(${Math.max(1, Math.min(12, Math.round(Number(stim.cols)) || 4))},minmax(0,54px));gap:6px;justify-content:center;margin-top:12px;max-width:100%">${cells}</div>
      </div>`;
    }
    if (stim.kind === 'model') {
      return `<div class="stimulus"><div><p class="muted" style="margin:0">Modèle</p>${figureSVG(stim.model, 120)}</div></div>`;
    }
    return '';
  }

  startQuestionTimers(q) {
    if (this.phase === 'show' && this.needsShowPhase(q)) {
      this.showTimeout = setTimeout(() => {
        this.phase = 'answer';
        this.render();
      }, q.showMs || 5000);
      return;
    }
    if (q.timeLimitSec && !this.locked.has(this.index)) {
      const el = document.createElement('p');
      el.className = 'muted';
      el.id = 'question-timer';
      const body = this.container.querySelector('#question-body');
      if (body) body.prepend(el);
      this.perQuestionTimer = new Countdown(
        q.timeLimitSec,
        (sec) => { el.textContent = `Temps pour cette question : ${formatClock(sec)}`; },
        () => {
          if (this.training) {
            // Entraînement : le temps écoulé déclenche la correction.
            toast('Temps écoulé : voici la correction.');
            this.validateAnswer(true);
            return;
          }
          this.locked.add(this.index);
          toast('Temps écoulé pour cette question.');
          this.render();
        },
      );
      this.perQuestionTimer.start();
    }
  }

  bindEvents(q) {
    const $ = (sel) => this.container.querySelector(sel);
    const $$ = (sel) => [...this.container.querySelectorAll(sel)];

    $$('[data-goto]').forEach((btn) => btn.addEventListener('click', () => this.goTo(Number(btn.dataset.goto))));
    const prev = $('#btn-prev');
    if (prev) prev.addEventListener('click', () => this.goTo(this.index - 1));
    const skip = $('#btn-skip');
    if (skip) skip.addEventListener('click', () => { if (!this.advancing) this.goTo(this.index + 1); });
    const next = $('#btn-next');
    if (next) next.addEventListener('click', () => { if (!this.advancing && performance.now() - this.autoAdvancedAt > 700) this.goTo(this.index + 1); });
    const finish = $('#btn-finish');
    if (finish) finish.addEventListener('click', () => this.confirmFinish());
    const quit = $('#btn-quit');
    if (quit) quit.addEventListener('click', () => {
      this.recordResponseTime();
      this.persist();
      this.destroy();
      toast(this.training
        ? 'Série d’entraînement interrompue : rien n’a été enregistré.'
        : 'Session sauvegardée : tu pourras la reprendre depuis la page Tests.');
      if (this.onExit) this.onExit();
    });
    const validate = $('#btn-validate');
    if (validate) validate.addEventListener('click', () => this.validateAnswer(false));
    const trainingNext = $('#btn-training-next');
    if (trainingNext) trainingNext.addEventListener('click', () => this.advanceTraining());
    const ready = $('#btn-ready');
    if (ready) ready.addEventListener('click', () => {
      this.phase = 'answer';
      this.render();
    });

    const input = $('#answer-input');
    if (input) {
      input.addEventListener('input', () => this.setAnswer(input.value.trim() === '' ? null : input.value));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (this.training) {
            if (this.feedback) this.advanceTraining();
            else this.validateAnswer(false);
          } else if (this.index < this.questions.length - 1) this.goTo(this.index + 1);
          else this.confirmFinish();
        }
      });
      if (q.family === 'memory') input.focus();
    }

    $$('[data-pos]').forEach((btn) => btn.addEventListener('click', () => {
      const pos = Number(btn.dataset.pos);
      const current = Array.isArray(this.answers[this.index]) ? [...this.answers[this.index]] : [];
      const at = current.indexOf(pos);
      if (at >= 0) current.splice(at, 1);
      else current.push(pos);
      this.setAnswer(current.length ? current : null);
      this.render();
    }));

    $$('[data-choice]').forEach((btn) => btn.addEventListener('click', () => {
      const i = Number(btn.dataset.choice);
      if (q.type === 'multi') {
        const current = Array.isArray(this.answers[this.index]) ? [...this.answers[this.index]] : [];
        const at = current.indexOf(i);
        if (at >= 0) current.splice(at, 1);
        else current.push(i);
        this.setAnswer(current.length ? current : null);
        this.render();
        return;
      }
      if (this.advancing) return;
      this.setAnswer(i);
      if (this.training) {
        // Choix unique en entraînement (vitesse comprise) : correction
        // immédiate au clic, pas d'avance automatique.
        this.validateAnswer(false);
        return;
      }
      if (q.family === 'speed') {
        this.advancing = true;
        // Passage rapide : on avance automatiquement, sauf si
        // l'utilisateur a déjà avancé manuellement (évite de sauter
        // une question en cliquant choix puis « Suivant »).
        const answeredIndex = this.index;
        setTimeout(() => {
          this.advancing = false;
          if (this.finished || this.index !== answeredIndex) return;
          this.autoAdvancedAt = performance.now();
          if (this.index < this.questions.length - 1) this.goTo(this.index + 1);
          else this.finish(false);
        }, 220);
        this.render();
      } else {
        this.render();
      }
    }));
  }

  confirmFinish() {
    const unanswered = this.answers.filter((a) => a === null || a === '' ||
      (Array.isArray(a) && a.length === 0)).length;
    if (unanswered > 0 && !this.confirmingFinish) {
      this.confirmingFinish = true;
      const bar = document.createElement('div');
      bar.className = 'notice';
      bar.id = 'finish-confirm';
      bar.innerHTML = `<p>Il reste ${unanswered} question(s) sans réponse. Terminer quand même ?</p>
        <p style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn" id="btn-finish-yes">Oui, terminer</button>
          <button type="button" class="btn secondary" id="btn-finish-no">Non, continuer</button>
        </p>`;
      this.container.appendChild(bar);
      bar.scrollIntoView({ block: 'nearest' });
      bar.querySelector('#btn-finish-yes').addEventListener('click', () => this.finish(false));
      bar.querySelector('#btn-finish-no').addEventListener('click', () => {
        this.confirmingFinish = false;
        bar.remove();
      });
      return;
    }
    this.finish(false);
  }

  finish(timeExpired) {
    if (this.finished) return;
    this.finished = true;
    this.recordResponseTime();
    this.destroy();
    // Entraînement : ne jamais effacer une éventuelle session d'évaluation.
    if (!this.training) clearSession();
    const summary = summarize(this.questions, this.answers, this.responseMs);
    const details = summary.details.map((d) => {
      const detail = {
        questionId: d.question.id,
        prompt: d.question.prompt,
        family: d.question.family,
        domain: domainOf(d.question),
        level: d.question.level,
        category: d.question.category,
        subcategory: d.question.subcategory || d.question.category,
        correct: d.correct,
        given: describeAnswer(d.question, d.answer),
        expected: describeCorrect(d.question),
        explanation: d.question.explanation,
        responseMs: d.responseMs,
        figure: d.question.figure || null,
      };
      if (d.question.custom) detail.custom = true;
      // Étapes 32/34/35 : métadonnées fines pour calibration et rapports.
      for (const k of ['memoryType','attentionModule','trialType','deferredPhase','deferredGroup','questionVersion']) {
        if (typeof d.question[k] === 'string') detail[k] = d.question[k];
      }
      if (typeof d.question.previousRuleAnswer === 'number' || typeof d.question.previousRuleAnswer === 'string') {
        detail.previousRuleAnswer = d.question.previousRuleAnswer;
      }
      if (typeof d.question.isTarget === 'boolean') {
        detail.isTarget = d.question.isTarget;
        detail.response = d.answer === 0 ? 'target' : d.answer === 1 ? 'non-target' : null;
      }
      if (Array.isArray(d.question.choices)) detail.options = d.question.choices.map(String);
      if (d.question.deferredPhase === 'recall' && this.deferredTimes.presentation) {
        const recallAt = this.deferredTimes.recall || Date.now();
        detail.delayActualSec = Math.max(0, Math.round((recallAt - this.deferredTimes.presentation) / 1000));
      }
      if (!this.training && !d.correct) detail.errorType = classifyError(detail);
      return detail;
    });
    /* Étape 19 — DÉCISION documentée : l'entraînement marque les questions
       comme vues via recordQuestionUsage (évite les répétitions lors des
       évaluations suivantes) mais n'affecte AUCUN score d'évaluation :
       pas d'entrée dans l'historique, pas d'indice psychométrique. Le
       résumé ci-dessous part uniquement vers l'historique d'entraînement
       séparé, géré par l'appelant (js/training.js). */
    recordQuestionUsage(summary.details.map((d) => ({
      questionId: d.question.id, correct: d.correct, practice: d.question.practice,
    })));
    if (this.training) {
      const trainingSummary = {
        id: `train-${Date.now()}`,
        date: new Date().toISOString(),
        testId: this.testId,
        title: this.title,
        kind: 'training',
        mode: this.mode,
        timeExpired: Boolean(timeExpired),
        durationMs: Date.now() - this.startedAt,
        total: summary.total,
        correct: summary.correct,
        wrong: summary.wrong,
        percent: summary.percent,
        avgMs: summary.avgMs,
        totalMs: summary.totalMs,
        details,
        accessibility: this.accessibility,
        // Volontairement ABSENTS : experimentalIndex, profile, strengths…
      };
      if (this.onFinish) this.onFinish(trainingSummary);
      return;
    }
    const entry = {
      // entryMeta d'abord : les champs du moteur ci-dessous restent prioritaires.
      ...(this.entryMeta || {}),
      id: `eval-${Date.now()}`,
      date: new Date().toISOString(),
      testId: this.testId,
      title: this.title,
      kind: this.kind,
      mode: this.mode,
      timeExpired: Boolean(timeExpired),
      durationMs: Date.now() - this.startedAt,
      total: summary.total,
      correct: summary.correct,
      wrong: summary.wrong,
      percent: summary.percent,
      experimentalIndex: summary.experimentalIndex,
      byDomain: summary.byDomain,
      byLevel: summary.byLevel,
      byFamily: summary.byFamily,
      profile: summary.profile,
      strengths: summary.strengths,
      toWork: summary.toWork,
      speed: summary.speed,
      avgMs: summary.avgMs,
      totalMs: summary.totalMs,
      difficultyMode: this.difficultyMode,
      scoringVersion: SCORING_VERSION,
      itemBankVersion: ITEM_BANK_VERSION,
      difficultyHistory: this.difficultyHistory,
      bySubcategory: summary.bySubcategory,
      pointsEarned: summary.pointsEarned,
      pointsPossible: summary.pointsPossible,
      details,
      accessibility: this.accessibility,
      // Étape 26 : nombre de questions personnalisées dans la passation
      // (comparabilité, voir tracking.js). 0 = champ absent.
      ...(details.some((d) => d.custom)
        ? { customQuestionCount: details.filter((d) => d.custom).length } : {}),
    };
    addHistoryEntry(entry);
    if (lastStorageError()) {
      toast('Attention : ce résultat n’a pas pu être enregistré dans l’historique (stockage plein ou bloqué). Imprime ou exporte le rapport avant de fermer.');
    }
    if (this.onFinish) this.onFinish(entry);
  }
}
