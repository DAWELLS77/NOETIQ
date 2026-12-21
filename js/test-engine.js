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
import {
  createBehaviorState, cleanBehaviorState, recordVisit, recordDwell,
  recordAnswerEvent, recordSkip, recordBackNavigation, recordInterruption,
  summarizeBehavior,
} from './behavior.js';
import {
  createJournal, cleanJournal, addJournalEvent, classifyClockGap,
  summarizeJournal, buildSessionConditions,
} from './session-conditions.js';
import {
  buildDualTaskDetails, analyzeDualTask, DUAL_TASK_VERSION,
} from './dual-task.js';
import { phaseStepperHTML, completeness } from './passation.js';
import { layoutClass } from './ergonomics.js';

export class TestEngine {
  /* Options ajoutées aux étapes 19-20 (rétrocompatibles, défauts = comportement historique) :
     - training: true → série d'entraînement : feedback immédiat après chaque
       exercice, AUCUNE entrée dans l'historique d'évaluations, aucun indice
       psychométrique, aucune sauvegarde de session reprenable ; onFinish
       reçoit un résumé d'entraînement (voir finish()).
     - entryMeta: objet fusionné dans l'entrée d'historique (ex. session
       examinateur : { source:'examiner', participantPseudonym,
       examinerSessionId }) ; les champs du moteur restent prioritaires.
     - recordPartialOnExit (correction QA, laboratoire) : quitter une
       série d'entraînement après des réponses transmet à onExit un
       résumé partiel (exercices faits uniquement) au lieu de tout
       perdre ; défaut false = comportement historique. */
  constructor({ container, testId, title, kind, mode, questions, timeLimitMin, allowBack,
    session = null, onFinish, onExit, difficultyMode = 'standard', reserve = [],
    sectionStarts = [], practiceCount = 0, evaluation = null,
    training = false, entryMeta = null, passation = null, lockAnswers = false, practiceAtStart = true,
    recordPartialOnExit = false }) {
    this.training = Boolean(training);
    this.recordPartialOnExit = Boolean(recordPartialOnExit);
    this.partialTaken = false;
    this.entryMeta = session ? (session.entryMeta || entryMeta) : entryMeta;
    this.feedback = null; // entraînement : correction affichée pour la question courante
    this.container = container;
    this.testId = testId;
    this.title = title;
    this.kind = kind;
    this.mode = mode;
    // Étape 41 : passation complète + verrouillage optionnel des
    // réponses après validation (choix explicite avant départ,
    // enregistré dans session et historique ; aucun retour arrière).
    this.passation = session ? (session.passation || passation) : passation;
    this.lockAnswers = session ? session.lockAnswers === true : lockAnswers === true;
    this.allowBack = this.lockAnswers ? false : allowBack;
    this.closureStartedAt = null;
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
    // Étape 44 : exemples non notés intercalés (un par type) : le
    // chronomètre démarre dès le début, contrairement à l'entraînement
    // initial des évaluations (practiceAtStart=true par défaut).
    this.practiceAtStart = session ? session.practiceAtStart !== false : practiceAtStart !== false;
    this.evaluation = session ? (session.evaluation || null) : evaluation;
    this.transition = null;
    this.introPending = Boolean(this.evaluation && !session);
    this.evaluatedIndices = new Set(session ? (session.evaluatedIndices || []) : []);
    this.difficultyHistory = session ? (session.difficultyHistory || []) : [];
    this.adaptiveState = session ? (session.adaptiveState || {}) : {};
    // Étape 34 : horodatages du rappel différé (présentation/rappel),
    // persistés pour survivre à une interruption/reprise.
    this.deferredTimes = session ? (session.deferredTimes || {}) : {};
    // Étape 37 : horodatages double tâche par bloc/phase, persistés.
    this.dualTimes = session ? (session.dualTimes || {}) : {};
    this.resumedSession = Boolean(session);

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
    /* Étapes 38-39 : instrumentation comportementale + journal technique.
       Entraînement exclu (correction immédiate : temps non comparables,
       et séparation stricte entraînement/évaluation). Réglage
       recordBehavior=false : rien n'est enregistré, l'entrée portera
       « non enregistré ». À la reprise, état et journal d'origine sont
       conservés et un événement de reprise est journalisé. */
    this.recordBehavior = !this.training && this.settings.recordBehavior !== false;
    this.behaviorState = this.recordBehavior
      ? cleanBehaviorState(session ? session.behaviorState : null, this.questions.length)
      : null;
    this.sessionJournal = this.recordBehavior
      ? (cleanJournal(session ? session.sessionJournal : null) ||
        createJournal(this.startedAt))
      : null;
    if (this.recordBehavior && session) {
      const awayMs = session.savedAt ? Math.max(0, Date.now() - session.savedAt) : null;
      addJournalEvent(this.sessionJournal, {
        type: 'session-resumed', durationMs: awayMs,
      });
    }
    this.visitIndex = null; // question dont la visite (phase réponse) est ouverte
    this.visitStartedAt = null; // performance.now() d'ouverture de visite
    this.textChangedThisVisit = false;
    this.transitionStartedAt = null;
    this.restInterval = null;
    this.conditionHandlers = null;
    this.heartbeat = null;
    this.hiddenSince = null;
    this.blurSince = null;

    this.locked = new Set(session && Array.isArray(session.lockedIndices) ? session.lockedIndices : []);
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
    this.bindConditions();
    if (this.introPending) {
      this.renderIntro();
      this.persist();
      return;
    }
    if (!this.practiceAtStart || this.index >= this.practiceCount) this.timer.start();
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
      ${this.passation ? phaseStepperHTML('accueil') : ''}
      <p class="badge">${esc(this.evaluation.name)}</p>
      <h1>${esc(this.title)}</h1>
      <p class="lead">${this.settings.simpleLanguage
        ? 'Bienvenue. Tu vas répondre à des exercices. Un exercice à la fois. Tu peux faire des pauses entre les parties. Fais de ton mieux, tranquillement.'
        : child
          ? 'Bienvenue ! Tu vas faire des petits exercices de réflexion, de mémoire et de rapidité. Il n’y a pas de mauvaise note : fais de ton mieux, tranquillement.'
          : this.kind === 'nonverbal'
          ? 'Bienvenue dans le parcours de raisonnement non verbal : figures, matrices et transformations, consignes très courtes et exemples non notés avant chaque type. Ce parcours limite la dépendance aux connaissances linguistiques, sans être culturellement neutre.'
          : 'Bienvenue dans cette évaluation d’entraînement. Elle couvre les six domaines cognitifs, avec des transitions guidées et des pauses facultatives entre les domaines.'}</p>
      <h3>Conditions de passation</h3>
      <ul>
        <li>Installe-toi au calme, sans aide extérieure, pour un résultat représentatif.</li>
        <li>Commence par ${this.practiceCount} exercice(s) d’entraînement <strong>non notés</strong> pour te familiariser avec les consignes.</li>
        <li>Entre chaque domaine, une transition te proposera une pause : le chronomètre sera arrêté pendant la pause.</li>
        ${this.passation ? `<li>Passation complète en 5 phases : accueil, familiarisation (entraînement non noté), évaluation, clôture avec vérification de complétude, rapport.</li>
        <li>${this.lockAnswers ? '<strong>Réponses verrouillées après validation</strong> : une fois validée, une réponse ne peut plus être modifiée et le retour en arrière est désactivé.' : 'Réponses modifiables : tu peux revenir en arrière avant la clôture.'}</li>` : ''}
        <li>Mode de difficulté : <strong>${esc(difficultyModeConfig(this.difficultyMode).name)}</strong> — ${esc(difficultyModeConfig(this.difficultyMode).description)}</li>
        <li>Durée estimée : environ ${this.evaluation.estimatedMin} minutes${child ? ' (plus de temps t’est accordé)' : ''}.</li>
        <li>Clavier : touches <strong>1 à 9</strong> pour choisir une réponse, <strong>← / →</strong> pour changer de question si c’est autorisé.</li>
        ${this.recordBehavior ? '<li>Pour le rapport, NOETIQ enregistre <strong>sur cet appareil uniquement</strong> les temps de réponse, les changements de réponse et les événements techniques de session (onglet masqué, pauses, reprise). Aucune caméra, aucun micro. Désactivable dans les Paramètres.</li>' : ''}
      </ul>
      <div class="notice">Évaluation expérimentale d’entraînement, inspirée des grands domaines
      cognitifs. Ce n’est <strong>pas</strong> une administration officielle WAIS ou WISC,
      elle ne produit pas de QI et ne remplace pas un examen psychologique professionnel.</div>
      <p style="margin-top:18px"><button type="button" class="btn" id="btn-begin">
        ${child ? 'Commencer l’entraînement 🎈' : 'Commencer l’entraînement'}</button></p>
    </section>`;
    this.container.querySelector('#btn-begin').addEventListener('click', () => {
      this.introPending = false;
      if (!this.practiceCount || !this.practiceAtStart) this.timer.start();
      this.render();
      this.persist();
    });
  }

  /* Transition entre domaines (étape 15) : pause facultative,
     chronomètre arrêté pendant la transition. */
  renderTransition() {
    const { nextIndex, section } = this.transition;
    const domain = DOMAINS.find((d) => d.id === section.domain);
    const sectionName = section.label || (domain ? domain.name : section.domain);
    const child = this.mode === 'child';
    // Compteur noté uniquement (les exemples intercalés non verbaux
    // ne sont pas en tête : practiceCount ne suffit pas).
    const done = this.counters().scoredAnswered;
    const nextQuestion = this.questions[nextIndex];
    const nextIsExample = this.isPracticeExample(nextQuestion);
    const trainingJustDone = this.practiceAtStart && this.practiceCount > 0 &&
      nextIndex === this.practiceCount;
    this.container.innerHTML = `
    <section class="card formal-intro" style="text-align:center">
      <p class="badge">${trainingJustDone ? 'Entraînement terminé' : 'Transition'}</p>
      ${nextIsExample ? '<p><span class="badge ok">Exemple non noté</span> <span class="muted">Le prochain exercice est un exemple : il ne compte pas dans le résultat, et sa correction te sera montrée.</span></p>' : ''}
      <h1>${child ? 'Bravo, on continue ! 🌟' : 'Domaine suivant'}</h1>
      <p class="lead" style="margin:auto">${child
        ? `Prochain jeu de réflexion : <strong>${esc(sectionName)}</strong>. Tu peux souffler un peu avant de continuer.`
        : this.settings.simpleLanguage
          ? `Partie suivante : <strong>${esc(sectionName)}</strong>. Tu peux te reposer un peu. Le temps est arrêté pendant la pause.`
          : `Prochain domaine : <strong>${esc(sectionName)}</strong>. Prends une pause si tu le souhaites : le chronomètre est arrêté.`}</p>
      <p class="muted">${done} réponse(s) enregistrée(s) · temps restant ${formatClock(this.remainingSec)}</p>
      ${this.settings.restBreakSec > 0 ? `<p class="muted" id="rest-timer" role="timer">
        Repos proposé : <strong>${formatClock(this.settings.restBreakSec)}</strong>
        (facultatif, tu peux continuer quand tu veux)</p>` : ''}
      <p style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:18px">
        <button type="button" class="btn" id="btn-continue">${child ? 'Je continue !' : 'Continuer'}</button>
        <button type="button" class="btn secondary" id="btn-pause-quit">Sauvegarder et reprendre plus tard</button>
      </p>
    </section>`;
    // Étape 40 : minuteur de repos optionnel (réglage restBreakSec),
    // jamais bloquant. Étape 39 : durée de pause journalisée.
    this.transitionStartedAt = Date.now();
    if (this.restInterval) { clearInterval(this.restInterval); this.restInterval = null; }
    if (this.settings.restBreakSec > 0) {
      const deadline = Date.now() + this.settings.restBreakSec * 1000;
      const el = this.container.querySelector('#rest-timer');
      this.restInterval = setInterval(() => {
        const left = Math.ceil((deadline - Date.now()) / 1000);
        if (!el || !el.isConnected) {
          clearInterval(this.restInterval); this.restInterval = null; return;
        }
        if (left <= 0) {
          el.innerHTML = 'Repos terminé : tu peux continuer quand tu es prêt(e).';
          clearInterval(this.restInterval); this.restInterval = null;
        } else {
          el.innerHTML = `Repos proposé : <strong>${formatClock(left)}</strong> (facultatif, tu peux continuer quand tu veux)`;
        }
      }, 500);
    }
    const endPause = () => {
      if (this.restInterval) { clearInterval(this.restInterval); this.restInterval = null; }
      if (this.recordBehavior && this.transitionStartedAt !== null) {
        addJournalEvent(this.sessionJournal, {
          type: 'voluntary-pause',
          at: this.transitionStartedAt,
          durationMs: Date.now() - this.transitionStartedAt,
        });
      }
      this.transitionStartedAt = null;
    };
    this.container.querySelector('#btn-continue').addEventListener('click', () => {
      const target = this.transition.nextIndex;
      endPause();
      this.transition = null;
      if (!this.practiceAtStart || target >= this.practiceCount) this.timer.start();
      this.index = target;
      this.phase = this.needsShowPhase(this.current()) && this.answers[target] === null ? 'show' : 'answer';
      this.render();
      this.persist();
    });
    this.container.querySelector('#btn-pause-quit').addEventListener('click', () => {
      endPause();
      if (this.recordBehavior) {
        addJournalEvent(this.sessionJournal, { type: 'interruption' });
      }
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
    this.unbindConditions();
    if (this.restInterval) { clearInterval(this.restInterval); this.restInterval = null; }
    this.timer.stop();
    if (this.perQuestionTimer) this.perQuestionTimer.stop();
    if (this.showTimeout) clearTimeout(this.showTimeout);
  }

  /* Étape 39 : écoute technique minimale (visibilité, focus, connexion,
     battement d'horloge). Aucune caméra/micro/biométrie/position.
     Les durées sont mesurées à la réapparition ; un événement encore
     ouvert à la fin (ex. hors ligne) est journalisé sans durée. */
  bindConditions() {
    if (!this.recordBehavior || this.conditionHandlers) return;
    const journal = (type, durationMs = null, at = Date.now()) => {
      addJournalEvent(this.sessionJournal, { type, at, durationMs });
      this.persist();
    };
    const onVisibility = () => {
      if (document.hidden) {
        this.hiddenSince = Date.now();
        recordInterruption(this.behaviorState, this.index);
      } else if (this.hiddenSince !== null) {
        journal('visibility', Date.now() - this.hiddenSince, this.hiddenSince);
        this.hiddenSince = null;
      }
    };
    const onBlur = () => {
      if (document.hidden || this.blurSince !== null) return;
      this.blurSince = Date.now();
    };
    const onFocus = () => {
      if (this.blurSince === null) return;
      const duration = Date.now() - this.blurSince;
      const at = this.blurSince;
      this.blurSince = null;
      // Micro-pertes de focus (clic, notification) : non journalisées.
      if (duration >= 2000) journal('blur', duration, at);
    };
    const onOffline = () => journal('offline');
    const onOnline = () => journal('online');
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    // Battement 5 s : veille / saut d'horloge par écart murale-monotone.
    // Onglet masqué : les minuteurs sont bridés, la visibilité couvre déjà.
    let lastWall = Date.now();
    let lastMono = performance.now();
    this.heartbeat = setInterval(() => {
      const wall = Date.now();
      const mono = performance.now();
      if (!document.hidden && !this.finished && !this.transition) {
        const gap = classifyClockGap(wall - lastWall, mono - lastMono);
        if (gap) {
          recordInterruption(this.behaviorState, this.index);
          journal(gap.type, gap.durationMs, wall - gap.durationMs);
        }
      }
      lastWall = wall;
      lastMono = mono;
    }, 5000);
    this.conditionHandlers = { onVisibility, onBlur, onFocus, onOffline, onOnline };
  }

  unbindConditions() {
    if (this.heartbeat) { clearInterval(this.heartbeat); this.heartbeat = null; }
    if (!this.conditionHandlers) return;
    const h = this.conditionHandlers;
    document.removeEventListener('visibilitychange', h.onVisibility);
    window.removeEventListener('blur', h.onBlur);
    window.removeEventListener('focus', h.onFocus);
    window.removeEventListener('offline', h.onOffline);
    window.removeEventListener('online', h.onOnline);
    this.conditionHandlers = null;
  }

  /* Étape 38 : visite = affichage continu en phase de réponse.
     Le temps de mémorisation (phase show) et de correction
     (entraînement) ne comptent pas dans le temps de réponse. */
  openVisit() {
    if (!this.recordBehavior) return;
    if (this.visitIndex === this.index && this.visitStartedAt !== null) return;
    this.closeVisit();
    this.visitIndex = this.index;
    this.visitStartedAt = performance.now();
    this.textChangedThisVisit = false;
    recordVisit(this.behaviorState, this.index);
  }

  closeVisit() {
    if (this.visitStartedAt === null || this.visitIndex === null) return;
    recordDwell(this.behaviorState, this.visitIndex,
      performance.now() - this.visitStartedAt);
    this.visitStartedAt = null;
    this.visitIndex = null;
  }

  // Temps cumulé en phase de réponse sur la question courante.
  visitElapsedMs() {
    if (!this.behaviorState) return null;
    const item = this.behaviorState.items[this.index];
    const closed = item ? item.totalMs : 0;
    const current = this.visitStartedAt !== null && this.visitIndex === this.index
      ? performance.now() - this.visitStartedAt : 0;
    return closed + current;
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
      practiceCount: this.practiceCount, practiceAtStart: this.practiceAtStart, evaluation: this.evaluation,
      difficultyHistory: this.difficultyHistory, adaptiveState: this.adaptiveState,
      evaluatedIndices: [...this.evaluatedIndices],
      entryMeta: this.entryMeta,
      accessibility: this.accessibility,
      deferredTimes: this.deferredTimes,
      dualTimes: this.dualTimes,
      // Étapes 38-39 : conservés après reprise sécurisée.
      behaviorState: this.behaviorState,
      sessionJournal: this.sessionJournal,
      passation: this.passation,
      lockAnswers: this.lockAnswers,
      lockedIndices: [...this.locked],
    });
    if (lastStorageError() && !this.persistWarned) {
      this.persistWarned = true;
      toast('Attention : la session n’a pas pu être sauvegardée (stockage plein ou bloqué). Termine sans fermer l’onglet, puis exporte tes données.');
    }
  }

  current() {
    return this.questions[this.index];
  }

  /* --- Correction QA : compteurs séparés entraînement / noté ---
     Les exercices practice (familiarisation en tête, exemples non
     verbaux intercalés) ne doivent jamais gonfler le compteur des
     questions notées ni le nombre de « répondue(s) ». Exception :
     la double tâche marque tout practice:true (garde-fou scoring)
     alors que ce sont les exercices de la batterie — compteur
     ordinaire, libellés de condition à la place. En entraînement
     (training), tout est exercice d'entraînement. */
  isDualTask() {
    return this.kind === 'dual-task';
  }

  isPracticeItem(q) {
    return Boolean(q && q.practice) && !this.training && !this.isDualTask();
  }

  /* Exemple non verbal : feedback + explication après la réponse,
     étiquette « Exemple non noté » sur chaque exemple. */
  isPracticeExample(q) {
    return this.isPracticeItem(q) &&
      (this.kind === 'nonverbal' || Boolean(q.nonverbalType));
  }

  static answerGiven(answer) {
    return answer !== null && answer !== '' &&
      !(Array.isArray(answer) && answer.length === 0);
  }

  /* Position et effectifs dans chaque compteur. scoredPos/practicePos
     sont 1-basés dans leur propre série (null hors série). */
  counters() {
    let scoredTotal = 0;
    let practiceTotal = 0;
    let scoredAnswered = 0;
    let practiceAnswered = 0;
    let scoredPos = null;
    let practicePos = null;
    this.questions.forEach((q, i) => {
      const practice = this.isPracticeItem(q);
      if (practice) {
        practiceTotal += 1;
        if (i === this.index) practicePos = practiceTotal;
        if (TestEngine.answerGiven(this.answers[i])) practiceAnswered += 1;
      } else {
        scoredTotal += 1;
        if (i === this.index) scoredPos = scoredTotal;
        if (TestEngine.answerGiven(this.answers[i])) scoredAnswered += 1;
      }
    });
    return {
      scoredTotal, practiceTotal, scoredAnswered, practiceAnswered,
      scoredPos, practicePos,
    };
  }

  /* Numéro noté (1-basé) d'un index global, ou null si entraînement. */
  scoredNumberAt(index) {
    if (this.isPracticeItem(this.questions[index])) return null;
    let n = 0;
    for (let i = 0; i <= index && i < this.questions.length; i++) {
      if (!this.isPracticeItem(this.questions[i])) n += 1;
    }
    return n;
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
    if (this.recordBehavior && i !== this.index) {
      const currentAnswer = this.answers[this.index];
      const unanswered = currentAnswer === null || currentAnswer === '' ||
        (Array.isArray(currentAnswer) && currentAnswer.length === 0);
      if (i > this.index && unanswered) recordSkip(this.behaviorState, this.index);
      if (i < this.index) recordBackNavigation(this.behaviorState, i);
    }
    this.closeVisit();
    if (this.lockAnswers && i > this.index) this.locked.add(this.index);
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
     manuellement. Correction QA : même feedback pour les exemples
     non verbaux non notés (sinon l'exemple n'apprend rien). */
  validateAnswer(timeUp = false) {
    if (this.finished || this.feedback) return;
    if (!this.training && !this.isPracticeExample(this.current())) return;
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
    if (this.finished) return;
    if (!this.training && !this.isPracticeExample(this.current())) return;
    this.feedback = null;
    if (this.index < this.questions.length - 1) this.goTo(this.index + 1);
    else if (this.training) this.finish(false);
    else this.confirmFinish();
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
    if (this.recordBehavior) {
      // Étape 38 : transition de réponse observable. Saisie texte :
      // tentative à la première saisie, au plus un changement compté
      // par visite (pas un par frappe). Choix/bascule : chaque action
      // est une tentative, un changement si la valeur diffère.
      const q = this.current();
      const prev = this.answers[this.index];
      const isEmpty = (v) => v === null || v === '' ||
        (Array.isArray(v) && v.length === 0);
      const hadAnswer = !isEmpty(prev);
      const nowEmpty = isEmpty(value);
      const textLike = q && ['numeric', 'text', 'sequence'].includes(q.type);
      let changed = false;
      let countAttempt = true;
      if (textLike) {
        countAttempt = !hadAnswer && !nowEmpty;
        changed = hadAnswer && !nowEmpty && !this.textChangedThisVisit &&
          String(prev) !== String(value);
        if (changed) this.textChangedThisVisit = true;
      } else {
        changed = hadAnswer &&
          JSON.stringify(prev) !== JSON.stringify(value);
      }
      recordAnswerEvent(this.behaviorState, this.index, {
        elapsedMs: this.visitElapsedMs(),
        hadAnswer, changed, nowEmpty,
        family: q ? q.family : null, countAttempt,
      });
    }
    this.answers[this.index] = value;
    const el = this.container.querySelector('#answered-count');
    // « répondue(s) » = questions notées uniquement (correction QA).
    if (el) el.textContent = this.counters().scoredAnswered;
    this.recordResponseTime();
    this.persist();
  }

  render() {
    const q = this.current();
    if (q && q.deferredPhase && !this.deferredTimes[q.deferredPhase]) {
      this.deferredTimes[q.deferredPhase] = Date.now();
    }
    if (q && q.dualBlock && q.dualPhase) {
      const key = `${q.dualBlock}:${q.dualPhase}`;
      if (!this.dualTimes[key]) this.dualTimes[key] = Date.now();
    }
    const total = this.questions.length;
    const counts = this.counters();
    const answered = counts.scoredAnswered;
    const practiceItem = this.isPracticeItem(q);
    const practiceExample = this.isPracticeExample(q);
    // Feedback d'exemple déjà validé puis revisité (retour arrière) :
    // on réaffiche la correction au lieu d'un simple « verrouillé ».
    const shownFeedback = (this.feedback && this.feedback.index === this.index)
      ? this.feedback
      : (practiceExample && this.locked.has(this.index)
        ? {
          index: this.index,
          correct: checkAnswer(q, this.answers[this.index]),
          given: describeAnswer(q, this.answers[this.index]),
          expected: describeCorrect(q),
          explanation: q.explanation || '',
          timeUp: false,
        }
        : null);
    if (this.phase === 'answer' && !this.locked.has(this.index)) {
      this.questionShownAt = performance.now();
      this.openVisit(); // étape 38 : no-op si visite déjà ouverte (re-rendu)
    } else {
      this.closeVisit(); // phase de mémorisation : hors temps de réponse
    }
    if (this.perQuestionTimer) { this.perQuestionTimer.stop(); this.perQuestionTimer = null; }
    if (this.showTimeout) { clearTimeout(this.showTimeout); this.showTimeout = null; }

    // Pastilles : les exercices d'entraînement portent « E » et leur
    // propre numéro, les questions notées leur numéro noté — jamais
    // un numéro global qui mélange les deux compteurs.
    let dotScored = 0;
    let dotPractice = 0;
    const dots = this.allowBack ? `<div class="dots" role="navigation" aria-label="Questions et exemples">
      ${this.questions.map((item, i) => {
        const answeredDot = TestEngine.answerGiven(this.answers[i]);
        const practiceDot = this.isPracticeItem(item);
        const label = practiceDot
          ? `${this.isPracticeExample(item) ? 'Exemple non noté' : 'Entraînement (non noté)'} ${++dotPractice}`
          : `Question notée ${++dotScored}`;
        const text = practiceDot ? `E${dotPractice}` : String(dotScored);
        return `<button type="button" class="dot ${practiceDot ? 'practice-dot' : ''} ${answeredDot ? 'answered' : ''} ${i === this.index ? 'current' : ''}" data-goto="${i}" aria-label="${label}${answeredDot ? ', répondue' : ', sans réponse'}${i === this.index ? ', question actuelle' : ''}"${i === this.index ? ' aria-current="true"' : ''}>${text}</button>`;
      }).join('')}
    </div>` : '';

    /* Libellé de compteur (correction QA) : pendant la
       familiarisation / un exemple, l'entraînement est annoncé
       séparément et le compteur noté reste à sa vraie valeur. */
    const counterLabel = this.training || this.isDualTask()
      ? `Exercice ${this.index + 1} sur ${total} · <span id="answered-count">${answered}</span> répondue(s)`
      : practiceItem
        ? `<strong>${practiceExample ? 'Exemple non noté' : 'Entraînement (non noté)'}</strong> · exercice ${counts.practicePos} sur ${counts.practiceTotal} · Questions notées : <span id="answered-count">${answered}</span>/${counts.scoredTotal} répondue(s)`
        : `Question notée ${counts.scoredPos} sur ${counts.scoredTotal} · <span id="answered-count">${answered}</span> répondue(s)${counts.practiceTotal ? ' (entraînement non noté exclu)' : ''}`;
    const progressLabel = this.training
      ? `Exercice ${this.index + 1} sur ${total}`
      : practiceItem
        ? `${practiceExample ? 'Exemple non noté' : 'Entraînement (non noté)'} ${counts.practicePos} sur ${counts.practiceTotal}, questions notées ${answered} sur ${counts.scoredTotal} répondue(s)`
        : `Question notée ${counts.scoredPos} sur ${counts.scoredTotal}`;
    /* Double tâche : chaque écran est étiqueté par sa condition,
       en particulier la baseline en condition simple (référence). */
    const dualBadge = q.source === 'dual-task'
      ? `<span class="badge warn badge-condition">${esc({
        baseline: 'Condition simple (référence) — rien à retenir',
        presentation: 'Présentation — à mémoriser (non notée)',
        interleaved: 'Condition double — tâche pendant la rétention',
        restitution: 'Condition double — restitution de mémoire',
      }[q.dualPhase] || 'Double tâche expérimentale')}</span>
        <span class="badge warn">Expérimental — hors indice</span>`
      : practiceItem
        ? `<span class="badge ok badge-practice">${practiceExample ? 'Exemple non noté' : 'Entraînement — non noté'}</span>`
        : '';

    /* Barre sticky (chantier C) : titre, compteur « Question X sur
       N », minuteur, progression et bouton Pause restent collés
       sous l'en-tête pendant le défilement (CSS .test-sticky).
       « Pause » = la sauvegarde/reprise déjà existante (même
       gestionnaire que « Quitter (reprendre plus tard) » en bas de
       page, conservé) : session persistée, événement journal
       « interruption » inchangé, reprise depuis la page Tests.
       Pas de gel du chronomètre en pleine question : les pauses
       chronomètre arrêté restent celles entre domaines, pour ne
       pas changer les conditions de passation. En entraînement,
       pas de bouton Pause : une série ne se reprend pas, seul
       « Quitter la série » a un sens (ne pas promettre une reprise
       impossible). */
    this.container.innerHTML = `
    ${this.passation ? phaseStepperHTML(practiceItem ? 'familiarisation' : 'evaluation') : ''}
    <div class="test-sticky">
    <div class="test-head">
      <div>
        <h1 style="font-size:1.4em;margin:0">${esc(this.title)}</h1>
        <p class="muted test-counter" style="margin:4px 0 0">${counterLabel}
        · <span class="badge">${esc(q.level)}</span> <span class="badge">${esc(q.subcategory || q.category)}</span>
        ${this.training
          ? '<span class="badge ok">Entraînement — hors évaluation, aucun score</span>'
          : `<span class="badge warn">Mode ${esc(difficultyModeConfig(this.difficultyMode).name)}</span>`}
        ${this.lockAnswers && !this.training ? '<span class="badge warn">Réponses verrouillées après validation</span>' : ''}
        ${dualBadge}</p>
      </div>
      ${this.settings.showTimer ? `<div class="timer ${this.remainingSec <= 60 ? 'low' : ''}" id="total-timer" role="timer" aria-label="Temps restant">${this.remainingSec <= 60 ? '⚠ ' : ''}⏱ ${formatClock(this.remainingSec)}</div>` : '<div id="total-timer" hidden></div>'}
    </div>
    <div class="test-progress-row">
    <div class="progress" role="progressbar" aria-label="Progression" aria-valuetext="${esc(progressLabel)}" aria-valuenow="${this.index + 1}" aria-valuemin="1" aria-valuemax="${total}">
      <div style="width:${((this.index + 1) / total) * 100}%"></div>
    </div>
    ${this.training ? '' : `<button type="button" class="btn small secondary test-pause-btn" id="btn-pause"
      aria-label="Mettre en pause : sauvegarder la session et reprendre plus tard">⏸ Pause</button>`}
    </div>
    </div>
    ${dots}
    <section class="card question-card ${layoutClass(q)}" aria-live="polite">
      ${this.mode === 'child' ? '<p class="badge ok">À toi de jouer, tu vas y arriver !</p>' : ''}
      <p class="question-prompt">${esc(q.prompt)}</p>
      <div id="question-body">${this.renderBody(q)}</div>
      ${this.locked.has(this.index) && !this.training && !practiceExample ? '<p class="notice">Cette réponse est verrouillée et ne peut plus être modifiée.</p>' : ''}
    </section>
    ${(this.training || practiceExample) && shownFeedback ? `
    <div class="review-item ${shownFeedback.correct ? 'correct' : 'wrong'}" aria-live="polite">
      <p>${practiceExample ? '<span class="badge ok">Exemple non noté</span> ' : ''}<span class="badge ${shownFeedback.correct ? 'ok' : 'bad'}">${shownFeedback.correct ? '✓ Bonne réponse !' : '✗ Pas tout à fait'}</span>
      ${shownFeedback.timeUp ? '<span class="badge warn">Temps écoulé pour cet exercice</span>' : ''}</p>
      <p>Ta réponse : <strong>${esc(shownFeedback.given)}</strong><br>
      Bonne réponse : <strong>${esc(shownFeedback.expected)}</strong></p>
      ${shownFeedback.explanation ? `<p class="muted">${esc(shownFeedback.explanation)}</p>` : ''}
      ${practiceExample && q.demoDescription ? `<p class="muted">${esc(q.demoDescription)}</p>` : ''}
      ${practiceExample ? '<p class="muted">Cet exemple ne compte pas dans le résultat : les exercices notés de ce type commencent ensuite.</p>' : ''}
    </div>` : ''}
    <div class="test-nav">
      <button type="button" class="btn secondary" id="btn-quit">${this.training ? 'Quitter la série' : 'Quitter (reprendre plus tard)'}</button>
      <div style="display:flex;gap:12px;flex-wrap:wrap">
        ${practiceExample && this.allowBack && this.index > 0
          ? '<button type="button" class="btn secondary" id="btn-prev">← Précédent</button>' : ''}
        ${this.training || practiceExample
          ? (this.phase === 'show'
            ? '<span class="muted">Mémorise bien…</span>'
            : shownFeedback
              ? `<button type="button" class="btn" id="btn-training-next">${this.index < total - 1 ? (practiceExample ? 'Continuer →' : 'Exercice suivant →') : (practiceExample ? 'Terminer le parcours' : 'Voir le résumé de la série')}</button>`
              : '<button type="button" class="btn" id="btn-validate">Valider ma réponse</button>')
          : `${this.allowBack ? `<button type="button" class="btn secondary" id="btn-prev" ${this.index === 0 ? 'disabled' : ''}>← Précédent</button>` : ''}
        ${this.index < total - 1
          ? (q.family === 'speed'
            ? '<span class="muted">Réponds : la question suivante arrive automatiquement.</span><button type="button" class="btn secondary" id="btn-skip">Passer cette question</button>'
            : `<button type="button" class="btn" id="btn-next">${this.lockAnswers ? 'Valider et continuer →' : 'Suivant →'}</button>`)
          : `<button type="button" class="btn" id="btn-finish">${this.passation ? 'Aller à la clôture' : 'Terminer le test'}</button>`}`}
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
          if (this.training || this.isPracticeExample(q)) {
            // Entraînement / exemple non noté : le temps écoulé
            // déclenche la correction au lieu d'avancer sans feedback.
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
    // « Quitter » (bas de page) et « Pause » (barre sticky) partagent
    // exactement le même comportement : sauvegarde + reprise plus tard.
    const quitOrPause = () => {
      this.recordResponseTime();
      this.closeVisit();
      if (this.recordBehavior) {
        addJournalEvent(this.sessionJournal, { type: 'interruption' });
      }
      this.persist();
      // Laboratoire (correction QA) : les exercices faits sont
      // conservés via un résumé partiel transmis à l'appelant.
      const partial = this.takePartialSummary();
      this.destroy();
      if (partial) {
        toast(`Série interrompue : ${partial.total} exercice(s) fait(s) enregistré(s) dans l’historique du laboratoire.`);
      } else {
        toast(this.training
          ? 'Série d’entraînement interrompue : rien n’a été enregistré.'
          : 'Session sauvegardée : tu pourras la reprendre depuis la page Tests.');
      }
      if (this.onExit) this.onExit(partial);
    };
    const quit = $('#btn-quit');
    if (quit) quit.addEventListener('click', quitOrPause);
    const pause = $('#btn-pause');
    if (pause) pause.addEventListener('click', quitOrPause);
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
          if (this.training || this.isPracticeExample(q)) {
            if (this.feedback || this.locked.has(this.index)) this.advanceTraining();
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
      if (this.training || this.isPracticeExample(q)) {
        // Choix unique en entraînement / exemple non noté (vitesse
        // comprise) : correction immédiate au clic, pas d'avance
        // automatique qui escamoterait le feedback.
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

  /* Étape 41 phase 4 — Clôture : vérification de complétude avant
     enregistrement définitif. Chronomètre arrêté pendant la clôture ;
     retour possible sauf réponses verrouillées (seule la question
     courante, non encore validée, reste modifiable). */
  renderClosure() {
    const c = completeness(this.answers, this.practiceCount);
    this.timer.pause();
    this.closureStartedAt = Date.now();
    // Numéros notés (sans les exercices de familiarisation).
    const missingLabels = c.missing
      .map((i) => this.scoredNumberAt(i) ?? i + 1).join(', ');
    this.container.innerHTML = `
    ${phaseStepperHTML('cloture')}
    <section class="card formal-intro">
      <p class="badge">Phase 4 · Clôture</p>
      <h1>Vérification avant enregistrement</h1>
      <p class="lead">${c.answered} réponse(s) sur ${c.total} exercice(s) noté(s).</p>
      ${c.complete
        ? '<p class="notice">Toutes les questions notées ont une réponse. Tu peux enregistrer définitivement : le rapport (phase 5) sera généré.</p>'
        : `<p class="notice">Il reste ${c.missing.length} question(s) sans réponse : n° ${esc(missingLabels)}. ${this.lockAnswers ? 'Les réponses déjà validées sont verrouillées ; seule la question courante peut encore être complétée.' : 'Tu peux revenir les compléter avant l’enregistrement définitif.'}</p>`}
      <p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">
        <button type="button" class="btn" id="btn-closure-record">Enregistrer définitivement et voir le rapport</button>
        <button type="button" class="btn secondary" id="btn-closure-back">${this.lockAnswers ? 'Revenir à la question courante' : 'Revenir aux questions'}</button>
      </p>
    </section>`;
    const endClosurePause = () => {
      if (this.recordBehavior && this.closureStartedAt !== null) {
        addJournalEvent(this.sessionJournal, {
          type: 'voluntary-pause', at: this.closureStartedAt,
          durationMs: Date.now() - this.closureStartedAt,
        });
      }
      this.closureStartedAt = null;
    };
    this.container.querySelector('#btn-closure-record').addEventListener('click', () => {
      endClosurePause();
      if (this.lockAnswers) this.locked.add(this.index);
      this.finish(false);
    });
    this.container.querySelector('#btn-closure-back').addEventListener('click', () => {
      endClosurePause();
      this.timer.start();
      if (!this.lockAnswers && c.missing.length) this.index = c.missing[0];
      this.phase = this.needsShowPhase(this.current()) && this.answers[this.index] === null ? 'show' : 'answer';
      this.render();
      this.persist();
    });
  }

  confirmFinish() {
    if (this.passation && !this.training) { this.renderClosure(); return; }
    // Seules les questions notées comptent (un exemple non répondu
    // ne doit pas déclencher l'avertissement de fin).
    const counts = this.counters();
    const unanswered = counts.scoredTotal - counts.scoredAnswered;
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

  /* Détail d'historique d'une question répondue (partagé fin de
     série / résumé partiel de laboratoire). */
  detailFor(d) {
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
    for (const k of ['memoryType','attentionModule','trialType','deferredPhase','deferredGroup','questionVersion','nonverbalType']) {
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
  }

  /* Résumé d'entraînement sur un sous-ensemble d'indices (tous pour
     une série terminée, exercices faits pour une série interrompue
     de laboratoire). Aucun indice psychométrique, jamais. */
  buildTrainingSummary(indices, { partial = false, timeExpired = false } = {}) {
    const questions = indices.map((i) => this.questions[i]);
    const answers = indices.map((i) => this.answers[i]);
    const responseMs = indices.map((i) => this.responseMs[i]);
    const summary = summarize(questions, answers, responseMs);
    recordQuestionUsage(summary.details.map((d) => ({
      questionId: d.question.id, correct: d.correct, practice: d.question.practice,
    })));
    return {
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
      details: summary.details.map((d) => this.detailFor(d)),
      accessibility: this.accessibility,
      ...(partial ? { partial: true, plannedTotal: this.questions.length } : {}),
      // Volontairement ABSENTS : experimentalIndex, profile, strengths…
    };
  }

  /* Correction QA (laboratoire) : résumé partiel des exercices
     faits (répondus ou validés, correction vue ou non), une seule
     fois. null si rien n'a été fait ou si l'appelant n'a pas
     demandé la conservation (entraînement guidé inchangé). */
  takePartialSummary() {
    if (!this.training || !this.recordPartialOnExit ||
        this.finished || this.partialTaken) return null;
    const done = this.questions
      .map((_, i) => i)
      .filter((i) => this.locked.has(i) ||
        TestEngine.answerGiven(this.answers[i]));
    if (!done.length) return null;
    this.partialTaken = true;
    this.recordResponseTime();
    return this.buildTrainingSummary(done, { partial: true });
  }

  finish(timeExpired) {
    if (this.finished) return;
    this.finished = true;
    this.recordResponseTime();
    this.closeVisit();
    this.destroy();
    // Entraînement : ne jamais effacer une éventuelle session d'évaluation.
    if (!this.training) clearSession();
    const summary = summarize(this.questions, this.answers, this.responseMs);
    // Étape 37 : détails double tâche capturés à part, jamais dans
    // entry.details ni dans le scoring des domaines.
    const isDualTask = this.kind === 'dual-task';
    const dualDetails = isDualTask
      ? buildDualTaskDetails(this.questions, this.answers, this.responseMs,
        { timestamps: this.dualTimes })
      : null;
    const details = summary.details.map((d) => this.detailFor(d));
    /* Étape 19 — DÉCISION documentée : l'entraînement marque les questions
       comme vues via recordQuestionUsage (évite les répétitions lors des
       évaluations suivantes) mais n'affecte AUCUN score d'évaluation :
       pas d'entrée dans l'historique, pas d'indice psychométrique. Le
       résumé ci-dessous part uniquement vers l'historique d'entraînement
       séparé, géré par l'appelant (js/training.js). */
    if (this.training) {
      const trainingSummary = this.buildTrainingSummary(
        this.questions.map((_, i) => i), { timeExpired });
      if (this.onFinish) this.onFinish(trainingSummary);
      return;
    }
    recordQuestionUsage(summary.details.map((d) => ({
      questionId: d.question.id, correct: d.correct, practice: d.question.practice,
    })));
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
      ...(this.passation ? { passation: this.passation } : {}),
      ...(this.lockAnswers ? { lockAnswers: true } : {}),
      // Étape 26 : nombre de questions personnalisées dans la passation
      // (comparabilité, voir tracking.js). 0 = champ absent.
      ...(details.some((d) => d.custom)
        ? { customQuestionCount: details.filter((d) => d.custom).length } : {}),
      // Étapes 38-39 : résumé comportemental borné + journal technique
      // qualifié. Enregistrement désactivé : marqueur explicite
      // « non enregistré », jamais de données reconstruites.
      behavior: this.recordBehavior
        ? summarizeBehavior(this.behaviorState,
          this.questions.map((q, i) => ({ q, i }))
            .filter(({ q }) => !q.practice || isDualTask)
            .map(({ q, i }, k) => ({
              index: i,
              category: q.category,
              family: q.family,
              domain: domainOf(q),
              level: q.level,
              correct: isDualTask
                ? Boolean(dualDetails[i] && dualDetails[i].correct)
                : details[k] ? details[k].correct : false,
              answered: !(this.answers[i] === null || this.answers[i] === '' ||
                (Array.isArray(this.answers[i]) && this.answers[i].length === 0)),
            })),
          { interruptions: summarizeJournal(this.sessionJournal).interruptionCount })
        : { recorded: false },
      sessionConditions: this.recordBehavior
        ? buildSessionConditions(this.sessionJournal, {
          durationMs: Date.now() - this.startedAt,
        })
        : { journal: { recorded: false, events: [], droppedEvents: 0 } },
      ...(isDualTask ? {
        source: 'dual-task',
        experimental: true,
        dualTask: {
          experimental: true, validated: false, version: DUAL_TASK_VERSION,
          resumedMidSession: this.resumedSession,
          details: dualDetails, report: analyzeDualTask(dualDetails),
        },
      } : {}),
    };
    addHistoryEntry(entry);
    if (lastStorageError()) {
      toast('Attention : ce résultat n’a pas pu être enregistré dans l’historique (stockage plein ou bloqué). Imprime ou exporte le rapport avant de fermer.');
    }
    if (this.onFinish) this.onFinish(entry);
  }
}
