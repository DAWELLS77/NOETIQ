// Étape 41 — Page « Passation guidée » (route proposée : #/passation).
//
// Accueil complet avant une évaluation approfondie : présentation
// des 5 phases, choix parmi les 6 configurations, vérification
// technique réelle de l'appareil, instructions générales,
// familiarisation expliquée et questions de compréhension des
// consignes. Le démarrage n'est possible qu'une fois la
// compréhension réussie ; il est délégué à ctx.startPassation
// (fourni par le coordinateur/app.js). Sans ce rappel, la page le
// dit honnêtement au lieu de simuler un démarrage.
//
// Aucune donnée n'est collectée : les vérifications techniques sont
// locales, affichées, et ne sont ni enregistrées ni envoyées.
import { esc } from './ui.js';
import { EVALUATIONS, evaluationById } from './config.js';
import { storageAvailable, loadSession } from './storage.js';
import {
  PASSATION_PHASES,
  PASSATION_CONFIGS,
  PASSATION_WARNING,
  COMPREHENSION_QUESTIONS,
  checkComprehension,
  passationConfigById,
  phaseStepperHTML,
  technicalChecks,
  sessionProgressLabel,
} from './passation.js';

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

function statusBadge(status) {
  if (status === 'ok') return '<span class="badge ok">✓ OK</span>';
  if (status === 'attention') return '<span class="badge warn">⚠ Attention</span>';
  return '<span class="badge">? Inconnu</span>';
}

function checksHTML(checks) {
  return `<div class="table-wrap"><table>
    <thead><tr><th>Vérification</th><th>État</th><th>Détail</th></tr></thead>
    <tbody>${checks.map((c) => `<tr>
      <td><strong>${esc(c.label)}</strong></td>
      <td>${statusBadge(c.status)}</td>
      <td>${esc(c.detail)}</td>
    </tr>`).join('')}</tbody></table></div>`;
}

function configCardHTML(config, checked) {
  const evaluation = evaluationById(config.evaluationId);
  const questionCount = evaluation
    ? evaluation.sections.reduce((sum, s) => sum + num(s.count), 0)
    : null;
  return `<label class="choice" style="align-items:flex-start;cursor:pointer">
    <input type="radio" name="passation-config" value="${esc(config.id)}"
      ${checked ? 'checked' : ''} style="width:22px;height:22px;margin-top:2px;flex:none">
    <span>
      <strong>${esc(config.name)}</strong>
      ${evaluation ? `<span class="badge">${esc(evaluation.name)}</span>
      <span class="badge">≈ ${num(evaluation.estimatedMin)} min</span>
      <span class="badge">limite ${num(evaluation.timeLimitMin)} min</span>
      ${questionCount !== null ? `<span class="badge">${questionCount} exercices notés</span>` : ''}
      <span class="badge">${num(evaluation.practice)} d’entraînement</span>` : ''}
      <br><span class="muted">${esc(config.description)}</span>
    </span>
  </label>`;
}

export function viewPassation(container, ctx = {}) {
  const canStart = Boolean(ctx) && typeof ctx.startPassation === 'function';
  /* Correction QA : après l'abandon (mise en pause) d'une passation,
     la configuration radio reflète la session sauvegardée au lieu de
     revenir silencieusement à « Standard ». Sans session de
     passation, défaut historique : standard, réponses modifiables. */
  const savedSession = loadSession();
  const savedConfig = savedSession && savedSession.passation
    ? passationConfigById(savedSession.passation.configId) : null;
  let selectedConfigId = savedConfig ? savedConfig.id : 'standard-libre';
  const comprehensionAnswers = COMPREHENSION_QUESTIONS.map(() => null);
  // Minuteur : testé après le premier rendu (mesure réelle), puis
  // la liste des vérifications est mise à jour sur place.
  let timerWorks = undefined;
  let timerDetailMs = null;

  const currentEnv = () => ({
    storageAvailable: storageAvailable(),
    screenWidth: typeof window !== 'undefined' ? window.innerWidth : undefined,
    screenHeight: typeof window !== 'undefined' ? window.innerHeight : undefined,
    timerWorks,
    online: typeof navigator !== 'undefined' ? navigator.onLine : undefined,
  });

  container.innerHTML = `
  <h1>Passation guidée</h1>
  <p class="lead">Une évaluation complète, en cinq phases, dans des
  conditions aussi régulières que possible : tu sais à l’avance ce qui
  va se passer, combien de temps prévoir et quelles règles s’appliquent.</p>
  <div class="notice">${esc(PASSATION_WARNING)}</div>
  ${savedConfig ? `
  <section class="card" style="margin-top:16px;border-color:var(--blue)">
    <h2 style="margin-top:0">Passation sauvegardée en cours</h2>
    <p><strong>${esc(savedSession.title || 'Passation complète')}</strong> ·
    ${esc(sessionProgressLabel(savedSession))} ·
    configuration : <strong>${esc(savedConfig.name)}</strong>
    (sélectionnée ci-dessous, comme dans ta session).</p>
    <p class="muted">Pour <strong>reprendre</strong> cette passation là où tu
    l'as laissée, passe par la carte de reprise de la page Tests.
    Démarrer une nouvelle passation ici remplacera la session sauvegardée.</p>
    <p><a class="btn" href="#/tests">Reprendre depuis la page Tests</a></p>
  </section>` : ''}

  <section class="card" style="margin-top:16px">
    <h2>Le déroulement en 5 phases</h2>
    ${phaseStepperHTML('accueil')}
    <p class="muted">Tu es dans la phase 1, l’accueil. Rien n’est chronométré
    ici : prends le temps de lire les instructions et de choisir ta
    configuration.</p>
  </section>

  <section class="card" style="margin-top:16px">
    <h2>1. Choisis ta configuration</h2>
    <p class="muted">Trois durées (${EVALUATIONS.map((e) => esc(e.name.toLowerCase())).join(', ')})
    × deux règles de réponse : modifiables jusqu’à la clôture, ou verrouillées
    dès le passage à la question suivante. Durées et effectifs affichés sont
    ceux du parcours adulte (le parcours enfant est allégé) ; les pauses
    entre domaines ne comptent pas dedans.</p>
    <fieldset style="border:0;margin:0;padding:0">
      <legend class="muted" style="margin-bottom:8px">Configuration de la passation</legend>
      <div style="display:grid;gap:10px">
        ${PASSATION_CONFIGS.map((c) => configCardHTML(c, c.id === selectedConfigId)).join('')}
      </div>
    </fieldset>
  </section>

  <section class="card" style="margin-top:16px">
    <h2>2. Vérification technique</h2>
    <p class="muted">Contrôles locaux, affichés pour information : rien n’est
    enregistré ni envoyé. Un point « attention » ne bloque pas la passation,
    il signale juste une condition à connaître avant de commencer.</p>
    <div id="passation-checks">${checksHTML(technicalChecks(currentEnv()))}</div>
    <p class="muted" id="passation-timer-note">Test du minuteur en cours…</p>
  </section>

  <section class="card" style="margin-top:16px">
    <h2>3. Instructions générales</h2>
    <ul>
      <li>Installe-toi au calme, avec assez de temps devant toi pour la
      durée choisie, sans interruption prévisible.</li>
      <li>Réponds seul·e, sans aide extérieure ni recherche : c’est un
      entraînement, le seul résultat utile est le tien.</li>
      <li>Lis chaque consigne en entier avant de répondre ; certains
      exercices de mémoire montrent un stimulus brièvement, puis le cachent.</li>
      <li>Les exercices de vitesse et de mémoire ne permettent pas de
      revenir en arrière, quelle que soit la configuration choisie.</li>
      <li>Entre les domaines, une pause facultative est proposée :
      le chronomètre est arrêté pendant la pause.</li>
      <li>Si tu dois interrompre, la session est sauvegardée sur cet
      appareil et pourra être reprise ; la reprise sera signalée dans
      les conditions de passation du rapport.</li>
      <li>À la clôture, les questions sans réponse te seront signalées
      avant la validation définitive.</li>
    </ul>
  </section>

  <section class="card" style="margin-top:16px">
    <h2>4. Familiarisation</h2>
    <p>La passation commence par quelques exercices d’entraînement
    <strong>non notés</strong> : ils servent uniquement à découvrir les
    formats de questions (choix, figures, saisie…). Leurs réponses ne
    comptent ni dans le résultat ni dans le profil par domaine.</p>
    <p>Si tu veux t’entraîner librement avant, sans aucun enjeu de
    passation, l’entraînement séparé est fait pour ça :
    <a class="btn secondary" href="#/entrainement">Ouvrir l’entraînement séparé</a></p>
    <h3>Vérifie ta compréhension des consignes</h3>
    <p class="muted">Trois questions simples, non notées. Le démarrage
    n’est possible qu’une fois les trois réponses justes : c’est la
    garantie que les règles ci-dessus sont bien comprises.</p>
    ${COMPREHENSION_QUESTIONS.map((q, qi) => `
    <fieldset style="border:0;margin:14px 0;padding:0">
      <legend><strong>${qi + 1}. ${esc(q.prompt)}</strong></legend>
      <div style="display:grid;gap:8px;margin-top:8px">
        ${q.choices.map((choice, ci) => `
        <label class="choice" style="cursor:pointer">
          <input type="radio" name="comprehension-${qi}" value="${ci}"
            style="width:22px;height:22px;flex:none">
          <span>${esc(choice)}</span>
        </label>`).join('')}
      </div>
      <p class="muted" id="comprehension-feedback-${qi}" aria-live="polite"></p>
    </fieldset>`).join('')}
    <p id="comprehension-summary" aria-live="polite"></p>
  </section>

  <section class="card" style="margin-top:16px">
    <h2>5. Démarrage</h2>
    <p id="passation-start-summary" aria-live="polite"></p>
    ${canStart ? '' : `<div class="notice">Le démarrage depuis cette page
    n’est pas encore relié au moteur d’évaluation dans cette version :
    la configuration et la compréhension sont vérifiées ici, mais le
    bouton ne peut pas lancer la passation. Utilise pour l’instant les
    évaluations de la page <a href="#/tests">Tests</a>.</div>`}
    <p style="display:flex;flex-wrap:wrap;gap:10px">
      <button type="button" class="btn" id="passation-start" disabled>
        Commencer la familiarisation</button>
      <a class="btn secondary" href="#/tests">Retour aux tests</a>
    </p>
    <p class="muted">${esc(PASSATION_WARNING)}</p>
  </section>`;

  const startButton = container.querySelector('#passation-start');
  const summaryEl = container.querySelector('#passation-start-summary');
  const comprehensionSummaryEl = container.querySelector('#comprehension-summary');

  function refreshStart() {
    const result = checkComprehension(comprehensionAnswers);
    const config = passationConfigById(selectedConfigId);
    const evaluation = config ? evaluationById(config.evaluationId) : null;
    if (comprehensionSummaryEl) {
      comprehensionSummaryEl.innerHTML = result.passed
        ? '<span class="badge ok">✓ Consignes comprises</span> ' +
          `${result.correct}/${result.total} réponses justes.`
        : `<span class="badge warn">⚠ Compréhension : ${result.correct}/${result.total}</span> ` +
          'Réponds correctement aux trois questions pour pouvoir démarrer.';
    }
    if (summaryEl && config) {
      summaryEl.innerHTML =
        `Configuration choisie : <strong>${esc(config.name)}</strong>` +
        (evaluation
          ? ` — ${esc(evaluation.name)}, environ ${num(evaluation.estimatedMin)} minutes ` +
            `(limite ${num(evaluation.timeLimitMin)} minutes, pauses non comprises).`
          : '.') +
        (result.passed
          ? ' Les consignes sont comprises : tu peux démarrer.'
          : ' Le démarrage reste désactivé tant que les trois questions de compréhension ne sont pas réussies.');
    }
    if (startButton) {
      startButton.disabled = !(canStart && result.passed && config);
    }
    return result;
  }

  container.querySelectorAll('input[name="passation-config"]').forEach((input) => {
    input.addEventListener('change', () => {
      if (input.checked && passationConfigById(input.value)) {
        selectedConfigId = input.value;
        refreshStart();
      }
    });
  });

  COMPREHENSION_QUESTIONS.forEach((q, qi) => {
    container.querySelectorAll(`input[name="comprehension-${qi}"]`).forEach((input) => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        comprehensionAnswers[qi] = Number(input.value);
        const feedback = container.querySelector(`#comprehension-feedback-${qi}`);
        if (feedback) {
          feedback.innerHTML = comprehensionAnswers[qi] === q.answer
            ? '<span class="badge ok">✓ Bonne réponse</span>'
            : '<span class="badge warn">⚠ Pas tout à fait</span> Relis les instructions ci-dessus, puis réessaie.';
        }
        refreshStart();
      });
    });
  });

  if (startButton) {
    startButton.addEventListener('click', () => {
      const result = checkComprehension(comprehensionAnswers);
      const config = passationConfigById(selectedConfigId);
      if (!canStart || !result.passed || !config) {
        refreshStart();
        return;
      }
      startButton.disabled = true;
      ctx.startPassation({
        configId: config.id,
        evaluationId: config.evaluationId,
        lockAnswers: config.lockAnswers,
        comprehension: { correct: result.correct, total: result.total },
      });
    });
  }

  refreshStart();

  // Test réel du minuteur : un setTimeout de 50 ms mesuré avec
  // performance.now(). Tolérance large (navigateur occupé, onglet
  // en arrière-plan) : on vérifie qu'il se déclenche, pas sa
  // précision fine.
  const timerNote = container.querySelector('#passation-timer-note');
  const checksEl = container.querySelector('#passation-checks');
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  setTimeout(() => {
    const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
    timerDetailMs = Math.round(elapsed);
    timerWorks = elapsed >= 20 && elapsed < 5000;
    if (checksEl && checksEl.isConnected !== false) {
      checksEl.innerHTML = checksHTML(technicalChecks(currentEnv()));
    }
    if (timerNote && timerNote.isConnected !== false) {
      timerNote.textContent = timerWorks
        ? `Minuteur mesuré : déclenchement après ${timerDetailMs} ms pour 50 ms demandées.`
        : `Minuteur mesuré : déclenchement après ${timerDetailMs} ms pour 50 ms demandées — écart inhabituel, les temps mesurés peuvent être faussés.`;
    }
  }, 50);

  return { phases: PASSATION_PHASES.length, configs: PASSATION_CONFIGS.length };
}
