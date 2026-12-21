// NOETIQ — Vues du laboratoire auditif (étapes 59 et 60).
//
// Page d'entrée à deux grandes cartes (ENTRAÎNEMENT / ÉVALUATION),
// entraînement libre (3 accompagnements), évaluation contrôlée
// (4 formats), profil auditif, succès auditifs séparés, historiques
// séparés. Aucun son automatique : chaque lecture part d'un geste.
// Score auditif expérimental uniquement, jamais de QI.

import { esc, icon, toast, tabsHTML, bindTabs } from './ui.js';
import { loadProfile, loadAuditoryState, saveAuditoryState } from './storage.js';
import {
  AUDITORY_FAMILIES, AUDITORY_FAMILY_BY_ID, AUDITORY_DISCLAIMER,
  AUDITORY_LEVELS, auditoryLevelName, exercisesForFamily,
  TRAINING_ACCOMPANIMENTS, EVALUATION_FORMATS,
  buildAuditorySession, scoreAuditoryInstance, summarizeAuditorySession,
  replayLimitFor, recordAuditorySession, evaluateAuditoryAchievements,
  auditoryProfile, auditoryMetrics, AUDITORY_ACHIEVEMENTS,
  generateAuditoryInstance, auditorySessionRules,
} from './auditory.js';
import {
  audioSupport, speechStatus, setVolume, getVolume, testSound,
  testStereo, playStimulus, stopAll, estimateStimulusMs,
  unlockAudio, ensureVoices, audioDiagnostics, AUDIO_ENGINE_VERSION,
} from './audio-engine.js';
import { setAchievementsInTest } from './views-achievements.js';

const fmtDate = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? 'date inconnue'
    : d.toLocaleString('fr-FR');
};
const fmtMs = (ms) => (ms === null || ms === undefined ? '—'
  : ms >= 1000 ? `${(ms / 1000).toFixed(1).replace('.', ',')} s`
    : `${Math.round(ms)} ms`);

function loadState() {
  const state = loadAuditoryState();
  setVolume(state.settings.volume);
  return state;
}
function persist(state) { saveAuditoryState(state); }

function audioStatusHTML(state) {
  const support = audioSupport();
  const speech = speechStatus();
  const warnings = [];
  if (!support.webAudio) {
    warnings.push('Web Audio n’est pas disponible sur ce navigateur : '
      + 'les sons générés ne pourront pas être joués. La version '
      + 'visuelle modifiée reste accessible ci-dessous.');
  }
  if (!speech.available) {
    warnings.push('La synthèse vocale n’est pas disponible sur cet '
      + 'appareil : les exercices parlés (mots, chiffres, histoires) '
      + 'ne pourront pas être prononcés.');
  } else if (!speech.french) {
    warnings.push('Aucune voix française n’est installée sur cet '
      + 'appareil : la prononciation des mots et des nombres peut '
      + 'être imparfaite. Les exercices de sons restent pleinement '
      + 'utilisables.');
  }
  return `
  <section class="card auditory-check" aria-labelledby="auditory-check-title">
    <h2 id="auditory-check-title">🔊 Vérification audio</h2>
    <p class="muted">Aucun son ne démarre tout seul. Teste le son,
    règle le volume à un niveau confortable, puis commence.
    ${speech.french
      ? `Voix française détectée : <strong>${esc(speech.voiceName)}</strong>.`
      : ''}</p>
    ${warnings.map((w) => `<p class="notice">${esc(w)}</p>`).join('')}
    <div class="auditory-controls">
      <button type="button" class="btn" data-audio-test>▶ Tester le son</button>
      <button type="button" class="btn secondary" data-stereo-test>🎧 Tester gauche / centre / droite</button>
      <label class="auditory-volume">Volume
        <input type="range" min="0" max="0.9" step="0.05"
          value="${esc(getVolume())}" data-volume
          aria-label="Volume du laboratoire auditif">
      </label>
    </div>
    <p class="muted" data-audio-status aria-live="polite">${
      state.settings.audioChecked
        ? 'Son déjà vérifié sur cet appareil ✓'
        : 'Pas encore vérifié sur cet appareil.'}</p>
    ${getVolume() < 0.1
      ? '<p class="notice">⚠️ Le volume du laboratoire est presque '
        + 'à zéro : monte le curseur ci-dessus, sinon les sons '
        + 'resteront inaudibles.</p>' : ''}
    <details class="auditory-diagnostic">
      <summary>🩺 Diagnostic audio (${esc(AUDIO_ENGINE_VERSION)}) — '
      + 'à ouvrir et photographier si le son ne marche pas</summary>
      <pre data-audio-diagnostic>Diagnostic en attente du test…</pre>
    </details>
    <label class="auditory-modified-toggle">
      <input type="checkbox" data-modified-mode
        ${state.settings.modifiedMode ? 'checked' : ''}>
      <span><strong>Version visuelle modifiée</strong> (accessibilité) :
      les stimuli sont affichés en texte/symboles au lieu d’être joués.
      Ces sessions sont étiquetées « modifiées » et leurs résultats ne
      sont <strong>jamais mélangés</strong> aux épreuves auditives
      originales.</span>
    </label>
  </section>`;
}

function diagnosticText() {
  try {
    const d = audioDiagnostics();
    const lines = [
      `version=${d.version} contexte=${d.contextState} `
        + `échantillonnage=${d.sampleRate ?? '-'} volume=${d.volume}`,
      `webAudio=${d.support.webAudio} voixSynthèse=${d.support.speech} `
        + `stéréo=${d.support.stereoPanner}`,
      `voix=${d.speech.voiceCount} française=${d.speech.french ? 'oui' : 'non'}`
        + (d.speech.voiceName
          ? ` (${d.speech.voiceName} ${d.speech.voiceLang || ''})` : ''),
      `moteur vocal: speaking=${d.speech.speaking} `
        + `pending=${d.speech.pending} paused=${d.speech.paused}`,
    ];
    if (d.voices.length) {
      lines.push(`voix disponibles: ${d.voices
        .map((v) => `${v.lang}`).join(', ')}`);
    }
    if (d.lastSpeech) {
      lines.push(`dernière voix: ok=${d.lastSpeech.ok} `
        + `démarrée=${d.lastSpeech.started} `
        + `erreur=${d.lastSpeech.error || '-'} `
        + `avertissement=${d.lastSpeech.warning || '-'} `
        + `réessai=${d.lastSpeech.retried ? 'oui' : 'non'} `
        + `${d.lastSpeech.elapsedMs ?? '-'}ms`);
    }
    if (d.lastError) lines.push(`dernière erreur: ${d.lastError}`);
    for (const entry of d.log.slice(-14)) {
      lines.push(`${entry.at.slice(11, 19)} ${entry.event} ${entry.detail}`);
    }
    return lines.join('\n');
  } catch (error) {
    return `Diagnostic indisponible : ${error?.message || error}`;
  }
}

function bindAudioCheck(container, state, onChange = null) {
  const status = container.querySelector('[data-audio-status]');
  const diagEl = container.querySelector('[data-audio-diagnostic]');
  const refreshDiagnostic = () => {
    if (diagEl && diagEl.isConnected) diagEl.textContent = diagnosticText();
  };
  refreshDiagnostic();
  const testBtn = container.querySelector('[data-audio-test]');
  if (testBtn) {
    const testLabel = testBtn.textContent;
    testBtn.addEventListener('click', async () => {
      if (testBtn.disabled) return;
      // Déblocage synchrone dans le geste (Android) avant tout await.
      unlockAudio();
      // Le bouton reste TOUJOURS présent : état « en cours » clair,
      // puis libellé restauré quoi qu'il arrive (finally). Aucun
      // re-render de la page après le test : reconstruire la vue
      // faisait disparaître/déplacer le bouton sous le doigt.
      testBtn.disabled = true;
      testBtn.textContent = '⏳ Test en cours…';
      if (status) status.textContent = 'Test en cours : écoute la phrase, puis les deux notes…';
      try {
        const result = await testSound();
        state.settings.audioChecked = result.tonesOk && result.voiceOk !== false;
        persist(state);
        if (status) {
          if (result.tonesOk && result.voiceOk) {
            status.textContent = 'Son et voix vérifiés ✓ Tu devrais avoir '
              + 'entendu une phrase et deux notes.';
          } else if (result.tonesOk && result.voiceOk === false) {
            status.textContent = 'Notes entendues ✓, mais la voix n’a pas '
              + `démarré (erreur : ${result.voiceError || 'inconnue'}). `
              + 'Ouvre le diagnostic ci-dessous et envoie-le moi. '
              + 'Les exercices de sons restent utilisables.';
          } else if (result.tonesOk) {
            status.textContent = 'Son vérifié ✓ Tu devrais avoir entendu '
              + 'deux notes. La synthèse vocale n’est pas disponible '
              + 'sur cet appareil.';
          } else {
            status.textContent = 'Le son n’a pas pu être joué sur cet '
              + 'appareil. Vérifie le volume média du téléphone, puis '
              + 'reteste. Détail dans le diagnostic ci-dessous.';
          }
        }
      } catch (error) {
        if (status) {
          status.textContent = `Le test a échoué (${error?.message || error}). `
            + 'Réessaie, et envoie-moi le diagnostic ci-dessous si ça persiste.';
        }
      } finally {
        testBtn.disabled = false;
        testBtn.textContent = testLabel;
        refreshDiagnostic();
      }
    });
  }
  // Les voix Android arrivent en asynchrone : si une voix française
  // apparaît après l'affichage, on le signale sans recharger la page.
  ensureVoices().then(() => {
    const speech = speechStatus();
    if (status && status.isConnected && speech.french
      && /vérifié|Pas encore/.test(status.textContent)
      && !status.textContent.includes(speech.voiceName)) {
      status.textContent += ` Voix française détectée : ${speech.voiceName}.`;
    }
    refreshDiagnostic();
  }).catch(() => { /* affichage seulement */ });
  const stereoBtn = container.querySelector('[data-stereo-test]');
  if (stereoBtn) {
    const stereoLabel = stereoBtn.textContent;
    stereoBtn.addEventListener('click', async () => {
      if (stereoBtn.disabled) return;
      unlockAudio();
      stereoBtn.disabled = true;
      stereoBtn.textContent = '⏳ Test stéréo en cours…';
      try {
        const result = await testStereo();
        if (status) {
          status.textContent = result.failures && result.failures.length
            ? `Le test stéréo a échoué (${result.failures[0].error}). `
              + 'Détail dans le diagnostic ci-dessous.'
            : 'Tu devrais avoir entendu : gauche, centre, droite. '
              + 'Sans écouteurs, la différence peut être faible ou absente : '
              + 'un haut-parleur mono n’est pas équivalent à la stéréo.';
        }
      } catch (error) {
        if (status) {
          status.textContent = `Le test stéréo a échoué (${error?.message || error}).`;
        }
      } finally {
        stereoBtn.disabled = false;
        stereoBtn.textContent = stereoLabel;
        refreshDiagnostic();
      }
    });
  }
  const volumeInput = container.querySelector('[data-volume]');
  if (volumeInput) {
    volumeInput.addEventListener('input', () => {
      state.settings.volume = setVolume(Number(volumeInput.value));
      persist(state);
      refreshDiagnostic();
    });
  }
  const modifiedToggle = container.querySelector('[data-modified-mode]');
  if (modifiedToggle) {
    modifiedToggle.addEventListener('change', () => {
      state.settings.modifiedMode = modifiedToggle.checked;
      persist(state);
      toast(modifiedToggle.checked
        ? 'Version visuelle modifiée activée (résultats séparés).'
        : 'Version auditive originale activée.');
      if (onChange) onChange();
    });
  }
}

function familyCardHTML(family, metrics, state) {
  const bucket = metrics.familyTotals[family.id];
  const done = bucket ? bucket.total : 0;
  const accuracy = bucket && bucket.total
    ? Math.round((bucket.scoreSum / bucket.total) * 100) : null;
  const level = state.levels[family.id] || 2;
  return `
  <article class="card family-card auditory-family-card">
    <div class="icon">${icon(family.icon, 26)}</div>
    <h3>${esc(family.short)}</h3>
    <p>${esc(family.description)}</p>
    <div class="meta-row">
      <span class="badge">${exercisesForFamily(family.id).length} exercices</span>
      <span class="badge">Niveau ${level} · ${esc(auditoryLevelName(level))}</span>
      ${family.needsHeadphones ? '<span class="badge warn">🎧 Écouteurs requis</span>' : ''}
      ${done ? `<span class="badge ok">${done} fait(s)${accuracy !== null ? ` · ${accuracy} %` : ''}</span>`
        : '<span class="badge">Pas encore essayé</span>'}
    </div>
    <div class="progress" role="progressbar"
      aria-label="Progression ${esc(family.short)}"
      aria-valuenow="${accuracy ?? 0}" aria-valuemin="0" aria-valuemax="100">
      <div style="width:${accuracy ?? 0}%"></div>
    </div>
    <a class="btn secondary" href="#/laboratoire-auditif/entrainement?family=${esc(family.id)}">
      S’entraîner</a>
  </article>`;
}

function profileSectionHTML(title, data) {
  const bars = data.families.map((f) => `
    <div class="auditory-bar-row">
      <span>${esc(f.short)}</span>
      <div class="progress" role="progressbar" aria-label="${esc(f.name)}"
        aria-valuenow="${f.accuracy ?? 0}" aria-valuemin="0" aria-valuemax="100">
        <div style="width:${f.accuracy ?? 0}%"></div>
      </div>
      <strong>${f.accuracy === null ? '—' : `${f.accuracy} %`}</strong>
      <span class="muted">(${f.total})</span>
    </div>`).join('');
  const list = (items, empty) => (items.length
    ? `<ul>${items.map((f) => `<li><strong>${esc(f.short)}</strong> — ${f.accuracy} % sur ${f.total} exercices</li>`).join('')}</ul>`
    : `<p class="muted">${empty}</p>`);
  return `
  <section class="card">
    <h3>${esc(title)}</h3>
    <p>${data.sessions} session(s) · ${data.exercises} exercice(s)
    ${data.meanExperimentalScore !== null
      ? `· score auditif expérimental moyen : <strong>${data.meanExperimentalScore}/100</strong>`
      : ''}
    ${data.modifiedSessions
      ? `· ${data.modifiedSessions} session(s) modifiée(s), comptées à part`
      : ''}</p>
    ${bars}
    <div class="grid grid-2">
      <div><h4>Points forts observés</h4>
        ${list(data.strengths, 'Pas encore assez de données (5 exercices minimum par famille).')}</div>
      <div><h4>Domaines à travailler</h4>
        ${list(data.toWork, 'Pas encore assez de données (5 exercices minimum par famille).')}</div>
    </div>
  </section>`;
}

function historyListHTML(title, entries) {
  if (!entries.length) {
    return `<section class="card"><h3>${esc(title)}</h3>
      <p class="muted">Aucune session pour l’instant.</p></section>`;
  }
  return `<section class="card"><h3>${esc(title)}</h3>
    ${entries.map((e) => `
    <div class="auditory-history-row">
      <div>
        <strong>${esc(fmtDate(e.date))}</strong><br>
        <span class="muted">${e.scored} exercice(s) · durée ${esc(fmtMs(e.durationMs))}
        ${e.format ? `· ${esc(e.format)}` : ''}
        ${e.accompaniment ? `· ${esc(e.accompaniment)}` : ''}
        ${e.familyId ? `· ${esc(AUDITORY_FAMILY_BY_ID[e.familyId]?.short || e.familyId)}` : ''}
        ${e.interruptions ? `· ${e.interruptions} interruption(s)` : ''}</span>
        <div class="meta-row">
          ${e.modified ? '<span class="badge warn">Version modifiée</span>' : ''}
          <span class="badge">Omissions : ${e.omissions}</span>
          <span class="badge">Fausses alertes : ${e.falseAlarms}</span>
          <span class="badge">Temps moyen : ${esc(fmtMs(e.meanResponseMs))}</span>
        </div>
      </div>
      <span class="badge ${e.accuracy >= 70 ? 'ok' : e.accuracy >= 40 ? 'warn' : 'bad'}">
        ${e.correct}/${e.scored} · ${e.accuracy} % · expérimental ${e.experimentalScore}/100</span>
    </div>`).join('')}
  </section>`;
}

/* ---------- Page d'entrée ---------- */

export function viewAuditory(container) {
  const state = loadState();
  const profile = auditoryProfile(state);
  const metrics = auditoryMetrics(state);
  const unlocked = state.achievements.unlocked;

  const familiesHTML = `
    <div class="grid grid-3">
      ${AUDITORY_FAMILIES.map((f) => familyCardHTML(f, metrics, state)).join('')}
    </div>`;
  const profileHTML = `
    <p class="notice">${esc(profile.learningNote)}</p>
    ${profileSectionHTML('Entraînement', profile.training)}
    ${profileSectionHTML('Évaluation contrôlée', profile.evaluation)}`;
  const achievementsHTML = `
    <p>Succès auditifs : <strong>${profile.achievementsUnlocked}/${profile.achievementsTotal}</strong>
    · XP auditif : <strong>${profile.xp}</strong> (plafonné chaque jour,
    indépendant des scores). Ensemble séparé des 500 succès de NOETIQ.</p>
    <div class="grid grid-3">
      ${AUDITORY_ACHIEVEMENTS.map((a) => `
      <article class="card family-card ${unlocked[a.id] ? '' : 'auditory-locked'}">
        <div class="icon" aria-hidden="true"><span class="auditory-emoji">${a.icon}</span></div>
        <h3>${esc(a.name)}</h3>
        <p>${esc(a.description)}</p>
        <div class="meta-row">
          <span class="badge ${unlocked[a.id] ? 'ok' : ''}">
            ${unlocked[a.id] ? `Débloqué le ${esc(fmtDate(unlocked[a.id]))}` : 'Verrouillé'}</span>
          <span class="badge">+${a.xp} XP auditif</span>
        </div>
      </article>`).join('')}
    </div>`;
  const historyHTML = `
    ${historyListHTML('Historique d’entraînement', state.training.slice(0, 20))}
    ${historyListHTML('Historique d’évaluation', state.evaluation.slice(0, 20))}`;

  container.innerHTML = `
  <h1>🎧 Laboratoire auditif</h1>
  <p class="lead">15 familles, 150 exercices originaux générés en sons
  et voix synthétiques françaises. Entraîne-toi librement, ou mesure
  tes performances dans des conditions contrôlées.</p>
  <p class="notice">${esc(AUDITORY_DISCLAIMER)}</p>

  <div class="grid grid-2 auditory-mode-cards">
    <article class="card auditory-mode-card auditory-mode-training">
      <div class="icon">${icon('play', 28)}</div>
      <h2>ENTRAÎNEMENT</h2>
      <p>Apprends, pratique et progresse à ton rythme.</p>
      <p class="muted">Rejouer les sons à volonté, explications après
      chaque réponse, trois niveaux d’accompagnement.</p>
      <a class="btn btn-start" href="#/laboratoire-auditif/entrainement">Commencer l’entraînement</a>
    </article>
    <article class="card auditory-mode-card auditory-mode-evaluation">
      <div class="icon">${icon('target', 28)}</div>
      <h2>ÉVALUATION</h2>
      <p>Mesure tes performances dans des conditions contrôlées.</p>
      <p class="muted">Répétitions contrôlées, aucune correction pendant
      l’épreuve, familiarisation non notée, résultats par domaine.</p>
      <a class="btn btn-start secondary" href="#/laboratoire-auditif/evaluation">Commencer une évaluation</a>
    </article>
  </div>

  ${audioStatusHTML(state)}

  ${tabsHTML('auditory', 'Sections du laboratoire auditif', [
    { id: 'familles', label: '🎧 Familles (15)', html: familiesHTML },
    { id: 'profil', label: '📊 Profil auditif', html: profileHTML },
    { id: 'succes', label: `🏆 Succès (${profile.achievementsUnlocked}/${profile.achievementsTotal})`, html: achievementsHTML },
    { id: 'historique', label: '🕘 Historique', html: historyHTML },
  ])}`;
  bindTabs(container);
  bindAudioCheck(container, state);
}

/* ---------- Entraînement : choix ---------- */

export function viewAuditoryTraining(container, ctx) {
  const state = loadState();
  const profile = loadProfile();
  const params = new URLSearchParams(
    (location.hash.split('?')[1] || ''));
  const preselected = params.get('family');
  let accompaniment = 'entrainement';
  let chosenLevel = 'auto';

  const render = () => {
    container.innerHTML = `
    <p><a href="#/laboratoire-auditif">← Laboratoire auditif</a></p>
    <h1>🎧 Entraînement auditif</h1>
    <p class="lead">Choisis ton accompagnement, puis une famille.
    Tu peux rejouer les sons autant que nécessaire
    ${accompaniment === 'challenge'
      ? '(en Challenge, la correction arrive à la fin de la série)'
      : 'et voir l’explication après chaque réponse'}.
    Parcours : <strong>${profile.mode === 'child' ? 'Enfant' : 'Adulte'}</strong>.</p>
    ${audioStatusHTML(state)}
    <section class="card">
      <h2>Niveau d’accompagnement</h2>
      <div class="grid grid-3" role="radiogroup" aria-label="Accompagnement">
        ${TRAINING_ACCOMPANIMENTS.map((a) => `
        <button type="button" class="card auditory-choice-card ${accompaniment === a.id ? 'selected' : ''}"
          role="radio" aria-checked="${accompaniment === a.id}"
          data-accompaniment="${a.id}">
          <strong>${esc(a.name)}</strong>
          <span>${esc(a.description)}</span>
        </button>`).join('')}
      </div>
      <label class="auditory-level-label">Difficulté
        <select data-level aria-label="Difficulté">
          <option value="auto" ${chosenLevel === 'auto' ? 'selected' : ''}>
            Automatique (adaptative par famille)</option>
          ${AUDITORY_LEVELS.map((l) => `
          <option value="${l.level}" ${String(chosenLevel) === String(l.level) ? 'selected' : ''}>
            Niveau ${l.level} · ${esc(l.name)}</option>`).join('')}
        </select>
      </label>
      <p class="muted">En automatique, le niveau s’ajuste après
      plusieurs performances dans la famille — jamais après une seule
      bonne réponse.</p>
    </section>
    <h2>Choisis une famille (série de 10 exercices)</h2>
    <div class="grid grid-3">
      ${AUDITORY_FAMILIES.map((family) => `
      <article class="card family-card auditory-family-card ${preselected === family.id ? 'auditory-preselected' : ''}">
        <div class="icon">${icon(family.icon, 26)}</div>
        <h3>${esc(family.short)}</h3>
        <p>${esc(family.description)}</p>
        <div class="meta-row">
          <span class="badge">${exercisesForFamily(family.id).length} exercices</span>
          <span class="badge">Niveau actuel : ${state.levels[family.id] || 2}</span>
          ${family.needsHeadphones ? '<span class="badge warn">🎧 Écouteurs requis</span>' : ''}
        </div>
        <button type="button" class="btn" data-start-family="${family.id}">
          ${icon('play', 18)} Série de 10</button>
        <details>
          <summary>Exercices de la famille (un par un)</summary>
          <ul class="auditory-exercise-list">
            ${exercisesForFamily(family.id).map((ex) => `
            <li><button type="button" class="btn small secondary"
              data-start-exercise="${ex.id}">${esc(ex.name)}</button>
              <span class="muted">${esc(ex.description)}</span></li>`).join('')}
          </ul>
        </details>
      </article>`).join('')}
    </div>
    <section class="card">
      <h2>Série mélangée</h2>
      <p>10 exercices tirés des 15 familles, pour explorer.</p>
      <button type="button" class="btn secondary" data-start-mixed>
        Lancer une série mélangée</button>
    </section>`;
    bindAudioCheck(container, state, render);
    container.querySelectorAll('[data-accompaniment]').forEach((btn) => {
      btn.addEventListener('click', () => {
        accompaniment = btn.dataset.accompaniment;
        render();
      });
    });
    const levelSelect = container.querySelector('[data-level]');
    levelSelect.addEventListener('change', () => {
      chosenLevel = levelSelect.value;
    });
    const start = (familyId, exerciseId = null) => {
      try {
      // Déblocage audio synchrone dans le geste (Android).
      unlockAudio();
      const level = chosenLevel === 'auto' ? 2 : Number(chosenLevel);
      const levels = chosenLevel === 'auto' ? state.levels : null;
      let session;
      if (exerciseId) {
        session = buildAuditorySession({
          mode: 'training', familyId, level, levels, accompaniment,
          count: 1, seed: `${Date.now()}`, usage: state.usage,
          modified: state.settings.modifiedMode,
        });
        // Exercice choisi précisément, un par un.
        session = singleExerciseSession(exerciseId, {
          level: levels && levels[familyId] ? levels[familyId] : level,
          accompaniment, modified: state.settings.modifiedMode,
          usage: state.usage,
        });
      } else {
        session = buildAuditorySession({
          mode: 'training', familyId, level, levels, accompaniment,
          count: 10, seed: `${Date.now()}`, usage: state.usage,
          modified: state.settings.modifiedMode,
        });
      }
      runAuditorySession(container, ctx, session, state);
      } catch (error) {
        toast(`Impossible de lancer l’exercice (${error?.message || error}). Réessaie.`);
      }
    };
    container.querySelectorAll('[data-start-family]').forEach((btn) => {
      btn.addEventListener('click', () => start(btn.dataset.startFamily));
    });
    container.querySelectorAll('[data-start-exercise]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const familyId = btn.closest('.auditory-family-card')
          ?.querySelector('[data-start-family]')?.dataset.startFamily;
        start(familyId, btn.dataset.startExercise);
      });
    });
    container.querySelector('[data-start-mixed]')
      .addEventListener('click', () => start(null));
    if (preselected) {
      const card = container.querySelector('.auditory-preselected');
      if (card) card.scrollIntoView({ block: 'center' });
    }
  };
  render();
}

function singleExerciseSession(exerciseId, {
  level, accompaniment, modified, usage,
}) {
  const inst = generateAuditoryInstance(exerciseId,
    { level, seed: `${Date.now()}` });
  const items = [];
  if (inst.meta?.deferred) {
    items.push({
      ...inst, phase: 'learn', answerType: 'learn',
      stimulus: inst.learnStimulus || [],
      prompt: 'Phase d’apprentissage : écoute et mémorise. '
        + 'Un exercice intermédiaire suivra avant le rappel.',
    });
    const filler = generateAuditoryInstance('aud-discrimination-deux-sons',
      { level: 1, seed: `filler-${Date.now()}` });
    filler.filler = true;
    items.push(filler);
    items.push({ ...inst, phase: 'recall' });
  } else {
    items.push(inst);
  }
  void usage;
  return {
    version: 'auditif-v1', mode: 'training', format: null,
    accompaniment, familyId: inst.family, families: [inst.family],
    modified: Boolean(modified),
    rules: auditorySessionRules('training', accompaniment),
    practiceItem: null, items,
    scoredCount: items.filter((i) => i.phase !== 'learn').length,
  };
}

/* ---------- Évaluation : choix ---------- */

export function viewAuditoryEvaluation(container, ctx) {
  const state = loadState();
  let format = 'courte';
  let specializedFamily = 'memoire-immediate';
  const selectedFamilies = new Set(AUDITORY_FAMILIES.map((f) => f.id));

  const render = () => {
    container.innerHTML = `
    <p><a href="#/laboratoire-auditif">← Laboratoire auditif</a></p>
    <h1>🎯 Évaluation auditive contrôlée</h1>
    <p class="lead">Conditions contrôlées : répétitions limitées selon
    la famille, aucune correction pendant l’épreuve, délais et durées
    adaptés à chaque famille, interruptions enregistrées sans compter
    automatiquement comme mauvaise réponse.</p>
    <p class="notice">${esc(AUDITORY_DISCLAIMER)}</p>
    ${audioStatusHTML(state)}
    <section class="card">
      <h2>Format d’évaluation</h2>
      <div class="grid grid-2" role="radiogroup" aria-label="Format">
        ${EVALUATION_FORMATS.map((f) => `
        <button type="button" class="card auditory-choice-card ${format === f.id ? 'selected' : ''}"
          role="radio" aria-checked="${format === f.id}" data-format="${f.id}">
          <strong>${esc(f.name)}</strong>
          <span>${esc(f.minutes)} · ${f.items} exercices notés</span>
        </button>`).join('')}
      </div>
      ${format === 'specialisee' ? `
      <label class="auditory-level-label">Famille évaluée
        <select data-specialized aria-label="Famille évaluée">
          ${AUDITORY_FAMILIES.map((f) => `
          <option value="${f.id}" ${specializedFamily === f.id ? 'selected' : ''}>
            ${esc(f.name)}${f.needsHeadphones ? ' (écouteurs requis)' : ''}</option>`).join('')}
        </select>
      </label>` : `
      <h3>Domaines évalués</h3>
      <p class="muted">Décoche les familles à exclure. La séquence
      reste équilibrée entre les domaines choisis.</p>
      <div class="auditory-family-checks">
        ${AUDITORY_FAMILIES.map((f) => `
        <label><input type="checkbox" data-family-check="${f.id}"
          ${selectedFamilies.has(f.id) ? 'checked' : ''}>
          ${esc(f.short)}${f.needsHeadphones ? ' 🎧' : ''}</label>`).join('')}
      </div>`}
      <h3>Règles de passation</h3>
      <ul>
        <li>Vérification audio et exercice de familiarisation non noté avant de commencer.</li>
        <li>Une seule écoute pour les familles de mémoire et d’attention ;
        une réécoute pour les autres familles.</li>
        <li>Aucune réponse correcte affichée pendant l’épreuve ; bilan complet à la fin.</li>
        <li>Les stimuli déjà vus sont évités grâce au suivi d’usage local.</li>
        <li>En cas d’interruption technique, l’exercice peut être passé
        sans compter comme une erreur.</li>
      </ul>
      <button type="button" class="btn btn-start" data-start-evaluation>
        Préparer l’évaluation</button>
    </section>`;
    bindAudioCheck(container, state, render);
    container.querySelectorAll('[data-format]').forEach((btn) => {
      btn.addEventListener('click', () => { format = btn.dataset.format; render(); });
    });
    const specialized = container.querySelector('[data-specialized]');
    if (specialized) {
      specialized.addEventListener('change', () => {
        specializedFamily = specialized.value;
      });
    }
    container.querySelectorAll('[data-family-check]').forEach((box) => {
      box.addEventListener('change', () => {
        if (box.checked) selectedFamilies.add(box.dataset.familyCheck);
        else selectedFamilies.delete(box.dataset.familyCheck);
      });
    });
    container.querySelector('[data-start-evaluation]')
      .addEventListener('click', () => {
        try {
        unlockAudio();
        if (format !== 'specialisee' && selectedFamilies.size === 0) {
          toast('Choisis au moins un domaine à évaluer.');
          return;
        }
        const session = buildAuditorySession({
          mode: 'evaluation', format,
          familyId: format === 'specialisee' ? specializedFamily : null,
          families: format === 'specialisee' ? null : [...selectedFamilies],
          level: 2, levels: state.levels,
          seed: `${Date.now()}`, usage: state.usage,
          modified: state.settings.modifiedMode,
        });
        runAuditorySession(container, ctx, session, state);
        } catch (error) {
          toast(`Impossible de préparer l’évaluation (${error?.message || error}). Réessaie.`);
        }
      });
  };
  render();
}

/* ================= Moteur de session ================= */

function stimulusVisualLabels(inst) {
  const steps = inst.phase === 'learn'
    ? (inst.learnStimulus || inst.stimulus) : inst.stimulus;
  return (steps || []).map((s) => s.visualLabel || s.text || '♪');
}

function answerAreaHTML(inst) {
  if (inst.phase === 'learn') {
    return `<button type="button" class="btn btn-start" data-learn-done disabled>
      J’ai mémorisé, continuer</button>`;
  }
  switch (inst.answerType) {
    case 'choice':
      return `<div class="auditory-choices" role="group" aria-label="Réponses">
        ${(inst.choices || []).map((c) => `
        <button type="button" class="btn secondary auditory-choice"
          data-choice="${esc(JSON.stringify(c))}" disabled>${esc(c)}</button>`).join('')}
      </div>`;
    case 'sequence':
    case 'multi':
      return `
      <p class="muted">${inst.answerType === 'multi'
        ? 'Touche tous les éléments entendus, puis valide.'
        : 'Touche les éléments dans l’ordre, puis valide.'}</p>
      <div class="auditory-pad" role="group" aria-label="Éléments à toucher">
        ${(inst.pad || []).map((item) => `
        <button type="button" class="btn secondary auditory-pad-btn"
          data-pad="${esc(JSON.stringify(item))}" disabled>${esc(item)}</button>`).join('')}
      </div>
      <p>Ta réponse : <strong data-answer-preview>—</strong></p>
      <div class="auditory-controls">
        <button type="button" class="btn secondary" data-undo disabled>⌫ Retirer le dernier</button>
        <button type="button" class="btn" data-submit disabled>Valider</button>
      </div>`;
    case 'number':
      return `<label class="auditory-level-label">Ta réponse (nombre)
        <input type="number" inputmode="numeric" data-number-input disabled
          aria-label="Réponse numérique"></label>
        <button type="button" class="btn" data-submit disabled>Valider</button>`;
    case 'text':
      return `<label class="auditory-level-label">Ta réponse
        <input type="text" data-text-input disabled aria-label="Réponse"></label>
        <button type="button" class="btn" data-submit disabled>Valider</button>`;
    case 'dual':
      return `${(inst.meta.subtasks || []).map((sub, i) => `
      <div class="auditory-subtask">
        <p><strong>Tâche ${i + 1}.</strong> ${esc(sub.label)}</p>
        ${sub.answerType === 'choice'
          ? `<div class="auditory-choices" role="group" aria-label="Tâche ${i + 1}">
              ${(sub.choices || []).map((c) => `
              <button type="button" class="btn secondary auditory-choice"
                data-dual-choice="${i}" data-choice="${esc(JSON.stringify(c))}"
                disabled>${esc(c)}</button>`).join('')}
            </div>`
          : `<input type="${sub.answerType === 'number' ? 'number' : 'text'}"
              ${sub.answerType === 'number' ? 'inputmode="numeric"' : ''}
              data-dual-input="${i}" disabled
              aria-label="Réponse tâche ${i + 1}">`}
      </div>`).join('')}
      <button type="button" class="btn" data-submit disabled>Valider les deux tâches</button>`;
    case 'rhythm-tap':
      return `
      <p class="muted">Après l’écoute, tape le rythme sur le grand
      bouton, puis valide. La tolérance tient compte de la latence
      de l’appareil.</p>
      <button type="button" class="btn auditory-tap-pad" data-tap-pad disabled>
        👆 Tape le rythme ici</button>
      <p>Battements tapés : <strong data-tap-count>0</strong></p>
      <div class="auditory-controls">
        <button type="button" class="btn secondary" data-tap-reset disabled>Recommencer les taps</button>
        <button type="button" class="btn" data-submit disabled>Valider</button>
      </div>`;
    case 'detection':
      return `
      <p class="muted">Pendant l’écoute, touche le bouton dès que la
      cible apparaît. Les omissions et fausses alertes sont comptées.</p>
      <button type="button" class="btn auditory-tap-pad" data-detect-pad disabled>
        🎯 Cible !</button>
      <p>Réactions : <strong data-tap-count>0</strong></p>`;
    default:
      return '';
  }
}

function runAuditorySession(container, ctx, session, state) {
  setAchievementsInTest(true);
  const startedAt = Date.now();
  const queue = [];
  if (session.practiceItem) queue.push(session.practiceItem);
  queue.push(...session.items);
  const results = [];
  const usageKeys = [];
  const learnTimes = new Map();
  const deferredDelays = [];
  let interruptions = 0;
  let index = 0;
  let finished = false;

  const cleanup = () => {
    stopAll();
    document.removeEventListener('visibilitychange', onVisibility);
    setAchievementsInTest(false);
  };

  let current = null; // état de l'exercice en cours
  function onVisibility() {
    if (document.hidden && current && !current.answered) {
      interruptions += 1;
      current.hadInterruption = true;
      current.wasPlaying = current.playing;
      stopAll();
      current.playing = false;
      showInterruptionOverlay();
    }
  }
  document.addEventListener('visibilitychange', onVisibility);

  function showInterruptionOverlay() {
    const overlay = container.querySelector('[data-interruption]');
    if (overlay) overlay.hidden = false;
  }

  function headerHTML(inst) {
    const scoredTotal = session.scoredCount;
    const scoredDone = results.filter((r) => !r.excluded).length;
    const family = AUDITORY_FAMILY_BY_ID[inst.family];
    return `
    <div class="test-head">
      <div>
        <strong>${session.mode === 'evaluation' ? '🎯 Évaluation' : '🎧 Entraînement'}
        ${session.modified ? '· version modifiée' : ''}</strong><br>
        <span class="muted">${inst.practice
          ? 'Familiarisation (non notée)'
          : `Exercice ${Math.min(scoredDone + 1, scoredTotal)}/${scoredTotal}`}</span>
      </div>
      <button type="button" class="btn small secondary" data-quit>Quitter</button>
    </div>
    <div class="progress" role="progressbar" aria-label="Progression de la session"
      aria-valuenow="${scoredTotal ? Math.round((scoredDone / scoredTotal) * 100) : 0}"
      aria-valuemin="0" aria-valuemax="100">
      <div style="width:${scoredTotal ? (scoredDone / scoredTotal) * 100 : 0}%"></div>
    </div>
    <div class="meta-row">
      <span class="badge">${esc(family ? family.short : inst.family)}</span>
      <span class="badge">Niveau ${inst.level} · ${esc(auditoryLevelName(inst.level))}</span>
      <span class="badge">${esc(inst.name)}</span>
      ${inst.phase === 'learn' ? '<span class="badge warn">Phase d’apprentissage</span>' : ''}
      ${inst.phase === 'recall' ? '<span class="badge warn">Rappel différé</span>' : ''}
      ${family?.needsHeadphones ? '<span class="badge warn">🎧 Écouteurs requis</span>' : ''}
    </div>`;
  }

  function renderPreScreen() {
    const needsHeadphones = session.items.some(
      (i) => AUDITORY_FAMILY_BY_ID[i.family]?.needsHeadphones);
    container.innerHTML = `
    <p><a href="#/laboratoire-auditif">← Laboratoire auditif</a></p>
    <h1>${session.mode === 'evaluation'
      ? '🎯 Évaluation auditive' : '🎧 Entraînement auditif'}</h1>
    <section class="card">
      <p>${session.scoredCount} exercice(s) noté(s)
      ${session.practiceItem ? '+ 1 familiarisation non notée' : ''}
      ${session.modified
        ? '· <strong>version visuelle modifiée</strong> (résultats séparés)' : ''}.</p>
      ${needsHeadphones
        ? '<p class="notice">🎧 Cette session contient des exercices '
          + 'de localisation spatiale : des écouteurs sont nécessaires. '
          + 'Sans écouteurs, gauche/droite peut être impossible à '
          + 'distinguer, surtout en mono.</p>' : ''}
      ${session.mode === 'evaluation' ? `
      <h2>Règles</h2>
      <ul>
        <li>Répétitions contrôlées selon la famille (indiquées à chaque exercice).</li>
        <li>Aucune correction pendant l’épreuve ; bilan complet à la fin.</li>
        <li>Interruptions enregistrées, jamais comptées automatiquement comme erreurs.</li>
      </ul>` : `
      <p>Accompagnement : <strong>${esc(session.accompaniment)}</strong>.
      ${session.rules.explanation === 'immediate'
        ? 'Explication après chaque réponse.' : 'Correction à la fin de la série.'}
      Réécoutes illimitées.</p>`}
    </section>
    ${audioStatusHTML(state)}
    <button type="button" class="btn btn-start" data-begin>
      Je suis prêt, commencer</button>`;
    bindAudioCheck(container, state, renderPreScreen);
    container.querySelector('[data-begin]').addEventListener('click', () => {
      try {
        unlockAudio();
        renderItem();
      } catch (error) {
        toast(`Impossible de commencer (${error?.message || error}). Réessaie.`);
      }
    });
    window.scrollTo({ top: 0 });
  }

  function renderItem() {
    if (index >= queue.length) { finishSession(); return; }
    const inst = queue[index];
    const replayLimit = replayLimitFor(inst, session.rules);
    current = {
      inst, replays: 0, played: false, playing: false, answered: false,
      stimulusEndAt: null, playStartedAt: null, taps: [],
      sequenceAnswer: [], multiAnswer: [], dualAnswers: [null, null],
      hadInterruption: false, wasPlaying: false, timeoutId: null,
      extraReplayGranted: false, revealed: false, soundFailed: false,
    };
    container.innerHTML = `
    ${headerHTML(inst)}
    <section class="card auditory-item">
      <p class="question-prompt">${esc(inst.prompt)}</p>
      <div class="auditory-stimulus" data-stimulus-box>
        <button type="button" class="btn btn-start" data-play>
          ${session.modified ? '👁 Afficher la version visuelle modifiée'
            : '▶ Écouter'}</button>
        <p class="muted" data-play-status aria-live="polite">
          ${session.modified
            ? 'Version modifiée : le stimulus sera affiché en texte/symboles.'
            : replayLimit === Infinity
              ? 'Réécoutes illimitées en entraînement.'
              : replayLimit === 0
                ? 'Évaluation : une seule écoute pour cette famille.'
                : `Évaluation : ${replayLimit} réécoute(s) autorisée(s).`}
        </p>
        <div data-modified-stimulus hidden></div>
        <div data-sound-failure></div>
        <button type="button" class="btn small secondary"
          data-sound-problem hidden>
          Je n’ai rien entendu — passer sans pénalité</button>
      </div>
      <div data-answer-area>${answerAreaHTML(inst)}</div>
      <div data-feedback aria-live="polite"></div>
      <div class="notice" data-interruption hidden>
        <strong>Interruption détectée</strong> (changement d’onglet ou
        d’application). Elle est enregistrée, sans compter comme une
        erreur. Tu peux reprendre${session.mode === 'evaluation'
          ? ' avec une réécoute exceptionnelle si le son était en cours' : ''},
        ou passer cet exercice sans pénalité.
        <div class="auditory-controls">
          <button type="button" class="btn" data-resume>Reprendre</button>
          <button type="button" class="btn secondary" data-skip-interrupted>
            Passer sans pénalité</button>
        </div>
      </div>
    </section>`;
    bindItem(inst, replayLimit);
    window.scrollTo({ top: 0 });
  }

  function setAnswerEnabled(enabled) {
    container.querySelectorAll(
      '[data-answer-area] button, [data-answer-area] input',
    ).forEach((el) => {
      if (el.hasAttribute('data-detect-pad')) return;
      el.disabled = !enabled;
    });
  }

  function bindItem(inst, replayLimit) {
    const playBtn = container.querySelector('[data-play]');
    const status = container.querySelector('[data-play-status]');
    container.querySelector('[data-quit]').addEventListener('click', () => {
      stopAll();
      if (current.timeoutId) clearTimeout(current.timeoutId);
      finishSession({ partial: true });
    });
    container.querySelector('[data-resume]').addEventListener('click', () => {
      container.querySelector('[data-interruption]').hidden = true;
      if (current.wasPlaying && session.mode === 'evaluation'
        && !current.extraReplayGranted) {
        current.extraReplayGranted = true;
        current.replays = Math.max(0, current.replays - 1);
        playBtn.disabled = false;
        status.textContent = 'Réécoute exceptionnelle accordée après interruption.';
      }
    });
    container.querySelector('[data-skip-interrupted]')
      .addEventListener('click', () => {
        recordResult(inst, null, { interrupted: true });
        index += 1;
        renderItem();
      });

    const soundProblemBtn = container.querySelector('[data-sound-problem]');
    const skipWithoutPenalty = () => {
      if (current.answered) return;
      stopAll();
      if (current.timeoutId) clearTimeout(current.timeoutId);
      interruptions += 1;
      recordResult(inst, null, { interrupted: true });
      index += 1;
      renderItem();
    };
    if (soundProblemBtn) {
      soundProblemBtn.addEventListener('click', skipWithoutPenalty);
    }
    // Échec technique de lecture (voix non démarrée, contexte audio
    // suspendu…) : l'écoute n'est PAS consommée, on propose un
    // réessai depuis un geste direct et un passage sans pénalité.
    // En entraînement guidé seulement, on peut aussi afficher le
    // stimulus ; en évaluation et en Challenge, jamais.
    const showSoundFailure = (failures) => {
      current.soundFailed = true;
      current.played = false;
      current.replays = Math.max(0, current.replays - 1); // remboursée
      const detectPad = container.querySelector('[data-detect-pad]');
      if (detectPad) detectPad.disabled = true;
      const speechFailure = failures.some((f) => f.type === 'speech');
      status.textContent = speechFailure
        ? 'La voix n’a pas démarré sur cet appareil : tu n’as '
          + 'probablement rien entendu. Cette écoute ne compte pas.'
        : 'Le son n’a pas pu être joué sur cet appareil. '
          + 'Cette écoute ne compte pas.';
      playBtn.textContent = '↻ Réessayer l’écoute';
      playBtn.disabled = false;
      const canReveal = session.mode === 'training'
        && session.rules.explanation === 'immediate'
        && !session.modified
        && inst.answerType !== 'detection';
      const box = container.querySelector('[data-sound-failure]');
      box.innerHTML = `
      <div class="notice auditory-feedback auditory-ko">
        <strong>⚠️ Problème technique de son</strong>
        <p>${speechFailure
          ? 'Vérifie le volume média et qu’une voix française est '
            + 'installée dans les réglages de synthèse vocale du '
            + 'téléphone, puis réessaie.'
          : 'Vérifie le volume média du téléphone, puis réessaie.'}
        ${session.mode === 'evaluation'
          ? 'En évaluation, le stimulus ne peut pas être affiché : '
            + 'réessaie l’écoute ou passe cet exercice sans pénalité.'
          : ''}</p>
        <p class="muted">Détail technique : ${esc(failures
          .map((f) => `${f.type}:${f.error}`).join(' · '))} —
          si ça se répète, photographie ce message et envoie-le moi.</p>
        <div class="auditory-controls">
          <button type="button" class="btn" data-retry-sound>
            ↻ Réessayer l’écoute</button>
          ${canReveal ? `<button type="button" class="btn secondary"
            data-reveal-stimulus>👁 Afficher le stimulus
            (entraînement uniquement)</button>` : ''}
          <button type="button" class="btn secondary" data-skip-sound>
            Passer sans pénalité</button>
        </div>
      </div>`;
      box.querySelector('[data-retry-sound]')
        .addEventListener('click', () => { playBtn.click(); });
      box.querySelector('[data-skip-sound]')
        .addEventListener('click', skipWithoutPenalty);
      const revealBtn = box.querySelector('[data-reveal-stimulus]');
      if (revealBtn) {
        revealBtn.addEventListener('click', () => {
          current.revealed = true;
          current.played = true;
          current.stimulusEndAt = Date.now();
          box.innerHTML = '';
          const visual = container.querySelector('[data-modified-stimulus]');
          visual.hidden = false;
          visual.innerHTML = `<p class="notice">Stimulus affiché
            parce que la voix a échoué (entraînement uniquement) —
            ce n’est plus une épreuve auditive :</p>
            <p class="auditory-modified-labels">${stimulusVisualLabels(inst)
              .map((l) => `<span class="badge">${esc(l)}</span>`).join(' ')}</p>`;
          status.textContent = 'Stimulus affiché. À toi de répondre.';
          setAnswerEnabled(true);
        });
      }
    };

    playBtn.addEventListener('click', async () => {
      if (current.playing) return;
      try {
        await playCurrent();
      } catch (error) {
        // Filet ultime : bouton restauré, échec affiché, réessai possible.
        if (current && !current.answered) {
          current.playing = false;
          showSoundFailure([{ type: 'exception',
            error: error?.message || String(error) }]);
        }
      }
    });

    async function playCurrent() {
      if (current.playing) return;
      // Déblocage synchrone dans le geste, avant tout await (Android).
      unlockAudio();
      const maxPlays = replayLimit === Infinity ? Infinity : replayLimit + 1;
      if (current.replays >= maxPlays) return;
      const thisItem = current;
      current.replays += 1;
      current.playing = true;
      if (soundProblemBtn && !session.modified
        && inst.answerType === 'detection') {
        soundProblemBtn.hidden = false;
      }
      playBtn.disabled = true;
      const detectPad = container.querySelector('[data-detect-pad]');
      if (detectPad) detectPad.disabled = false;
      status.textContent = session.modified
        ? 'Version visuelle modifiée affichée ci-dessous.'
        : 'Écoute en cours…';
      if (session.modified) {
        const box = container.querySelector('[data-modified-stimulus]');
        box.hidden = false;
        box.innerHTML = `<p class="notice">Version visuelle modifiée
          (accessibilité) — stimulus affiché, pas entendu :</p>
          <p class="auditory-modified-labels">${stimulusVisualLabels(inst)
            .map((l) => `<span class="badge">${esc(l)}</span>`).join(' ')}</p>`;
        current.playStartedAt = Date.now();
        await new Promise((r) => { setTimeout(r, 900); });
        if (current !== thisItem) return;
      } else {
        current.playStartedAt = Date.now();
        current.taps = current.taps.filter(() => false);
        const failureBox = container.querySelector('[data-sound-failure]');
        if (failureBox) failureBox.innerHTML = '';
        const steps = inst.phase === 'learn'
          ? (inst.learnStimulus || inst.stimulus) : inst.stimulus;
        const playback = await playStimulus(steps);
        if (current !== thisItem) return; // passé/quitté pendant la lecture
        current.playing = false;
        if (!playback.completed) {
          // Lecture interrompue sans réponse : ne jamais laisser le
          // bouton désactivé en silence, proposer le réessai.
          if (!current.answered) {
            showSoundFailure(playback.failures && playback.failures.length
              ? playback.failures
              : [{ type: 'interrupted', error: 'lecture-interrompue' }]);
          }
          return;
        }
        if (playback.failures && playback.failures.length) {
          showSoundFailure(playback.failures);
          return;
        }
        current.soundFailed = false;
      }
      current.playing = false;
      current.played = true;
      current.stimulusEndAt = Date.now();
      if (inst.phase === 'learn') {
        learnTimes.set(`${inst.exerciseId}|${inst.seed}`, Date.now());
      }
      if (inst.phase === 'recall') {
        const learnedAt = learnTimes.get(`${inst.exerciseId}|${inst.seed}`);
        if (learnedAt) deferredDelays.push(Date.now() - learnedAt);
      }
      if (detectPad) {
        detectPad.disabled = true;
        // Détection : la réponse est l'ensemble des taps pendant l'écoute.
        submitAnswer({ tapsMs: current.taps });
        return;
      }
      const remaining = replayLimit === Infinity
        ? 'Réécoutes illimitées.'
        : `Réécoutes restantes : ${Math.max(0, replayLimit + 1 - current.replays)}.`;
      status.textContent = `Écoute terminée. À toi de répondre. ${remaining}`;
      playBtn.textContent = session.modified
        ? '👁 Réafficher la version modifiée' : '↻ Réécouter';
      playBtn.disabled = current.replays >= maxPlays;
      if (soundProblemBtn && !session.modified) {
        soundProblemBtn.hidden = false;
      }
      setAnswerEnabled(true);
      startResponseWindow(inst);
    }

    // Réponses par choix simple : validation immédiate au toucher.
    container.querySelectorAll('[data-choice]:not([data-dual-choice])')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          submitAnswer(JSON.parse(btn.dataset.choice));
        });
      });
    // Séquence / multi.
    const preview = container.querySelector('[data-answer-preview]');
    const refreshPreview = () => {
      if (!preview) return;
      const answer = inst.answerType === 'multi'
        ? current.multiAnswer : current.sequenceAnswer;
      preview.textContent = answer.length ? answer.join(' - ') : '—';
    };
    container.querySelectorAll('[data-pad]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const value = JSON.parse(btn.dataset.pad);
        if (inst.answerType === 'multi') {
          const at = current.multiAnswer.findIndex(
            (x) => JSON.stringify(x) === JSON.stringify(value));
          if (at >= 0) {
            current.multiAnswer.splice(at, 1);
            btn.classList.remove('selected');
          } else {
            current.multiAnswer.push(value);
            btn.classList.add('selected');
          }
        } else {
          current.sequenceAnswer.push(value);
        }
        refreshPreview();
      });
    });
    const undo = container.querySelector('[data-undo]');
    if (undo) {
      undo.addEventListener('click', () => {
        if (inst.answerType === 'multi') current.multiAnswer.pop();
        else current.sequenceAnswer.pop();
        refreshPreview();
      });
    }
    // Double tâche : choix par sous-tâche.
    container.querySelectorAll('[data-dual-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.dualChoice);
        current.dualAnswers[i] = JSON.parse(btn.dataset.choice);
        container.querySelectorAll(`[data-dual-choice="${i}"]`)
          .forEach((b) => b.classList.toggle('selected', b === btn));
      });
    });
    // Rythme tactile.
    const tapPad = container.querySelector('[data-tap-pad]');
    if (tapPad) {
      tapPad.addEventListener('click', () => {
        current.taps.push(Date.now());
        container.querySelector('[data-tap-count]').textContent =
          String(current.taps.length);
      });
      container.querySelector('[data-tap-reset]').addEventListener('click', () => {
        current.taps = [];
        container.querySelector('[data-tap-count]').textContent = '0';
      });
    }
    // Détection en temps réel.
    const detectPad = container.querySelector('[data-detect-pad]');
    if (detectPad) {
      detectPad.addEventListener('click', () => {
        if (!current.playing || !current.playStartedAt) return;
        current.taps.push(Date.now() - current.playStartedAt);
        container.querySelector('[data-tap-count]').textContent =
          String(current.taps.length);
        detectPad.classList.add('auditory-tapped');
        setTimeout(() => detectPad.classList.remove('auditory-tapped'), 180);
      });
    }
    const learnDone = container.querySelector('[data-learn-done]');
    if (learnDone) {
      learnDone.addEventListener('click', () => {
        index += 1;
        renderItem();
      });
    }
    const submitBtn = container.querySelector('[data-submit]');
    if (submitBtn) {
      submitBtn.addEventListener('click', () => {
        submitAnswer(collectAnswer(inst));
      });
    }
  }

  function collectAnswer(inst) {
    switch (inst.answerType) {
      case 'sequence': return [...current.sequenceAnswer];
      case 'multi': return [...current.multiAnswer];
      case 'number': {
        const input = container.querySelector('[data-number-input]');
        return input && input.value !== '' ? Number(input.value) : null;
      }
      case 'text': {
        const input = container.querySelector('[data-text-input]');
        return input ? input.value : '';
      }
      case 'dual': {
        const answers = [...current.dualAnswers];
        container.querySelectorAll('[data-dual-input]').forEach((input) => {
          const i = Number(input.dataset.dualInput);
          answers[i] = input.type === 'number'
            ? (input.value === '' ? null : Number(input.value))
            : input.value;
        });
        return answers;
      }
      case 'rhythm-tap': {
        const taps = current.taps;
        return { tapsMs: taps.map((t) => t - (taps[0] || 0)) };
      }
      default: return null;
    }
  }

  function startResponseWindow(inst) {
    if (!inst.responseWindowMs) return;
    if (!session.rules.responseWindowEnforced) return;
    const status = container.querySelector('[data-play-status]');
    const deadline = Date.now() + inst.responseWindowMs;
    const tick = () => {
      if (!current || current.answered) return;
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        submitAnswer(null, { omission: true });
        return;
      }
      if (status) {
        status.textContent = `Réponds vite : ${(remaining / 1000).toFixed(1).replace('.', ',')} s restantes.`;
      }
      current.timeoutId = setTimeout(tick, 200);
    };
    tick();
  }

  function recordResult(inst, response, { interrupted = false } = {}) {
    const scored = interrupted
      ? { score01: null, correct: null, omissions: 0, falseAlarms: 0, excluded: true }
      : scoreAuditoryInstance(inst, response);
    const result = {
      exerciseId: inst.exerciseId,
      family: inst.family,
      level: inst.level,
      score01: scored.score01,
      correct: scored.correct === true,
      omissions: scored.omissions || 0,
      falseAlarms: scored.falseAlarms || 0,
      responseMs: current?.stimulusEndAt
        ? Math.max(0, Date.now() - current.stimulusEndAt) : null,
      replays: Math.max(0, (current?.replays || 1) - 1),
      interrupted,
      revealed: Boolean(current?.revealed),
      hadInterruption: Boolean(current?.hadInterruption),
      excluded: Boolean(scored.excluded || inst.practice),
      explanation: inst.explanation,
      name: inst.name,
    };
    if (!inst.practice) {
      results.push(result);
      if (inst.usageKey) usageKeys.push(inst.usageKey);
    }
    return result;
  }

  function submitAnswer(response, { omission = false } = {}) {
    if (!current || current.answered) return;
    current.answered = true;
    if (current.timeoutId) clearTimeout(current.timeoutId);
    stopAll();
    const inst = current.inst;
    const result = recordResult(inst, omission ? null : response);
    const immediate = session.rules.explanation === 'immediate'
      || inst.practice;
    if (!immediate) {
      index += 1;
      renderItem();
      return;
    }
    setAnswerEnabled(false);
    const playBtn = container.querySelector('[data-play]');
    if (playBtn) playBtn.disabled = true;
    const feedback = container.querySelector('[data-feedback]');
    feedback.innerHTML = `
    <div class="notice auditory-feedback ${result.correct ? 'auditory-ok' : 'auditory-ko'}">
      <strong>${omission ? 'Temps écoulé — omission enregistrée.'
        : result.correct ? '✅ Correct !'
          : result.score01 > 0 ? '◐ Partiellement correct.' : '❌ Pas tout à fait.'}</strong>
      <p>${esc(inst.explanation)}</p>
      ${result.omissions ? `<p class="muted">Omissions : ${result.omissions} · Fausses alertes : ${result.falseAlarms}</p>` : ''}
      <button type="button" class="btn" data-next>Exercice suivant</button>
    </div>`;
    feedback.querySelector('[data-next]').addEventListener('click', () => {
      index += 1;
      renderItem();
    });
    feedback.querySelector('[data-next]').focus();
  }

  function finishSession({ partial = false } = {}) {
    if (finished) return;
    finished = true;
    cleanup();
    const summary = summarizeAuditorySession(session, results);
    const entry = {
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      date: new Date().toISOString(),
      ...summary,
      durationMs: Date.now() - startedAt,
      interruptions,
      deferredDelaysMs: deferredDelays,
      results: results.map((r) => ({
        exerciseId: r.exerciseId, family: r.family, level: r.level,
        score01: r.score01, correct: r.correct,
        omissions: r.omissions, falseAlarms: r.falseAlarms,
        responseMs: r.responseMs, replays: r.replays,
        interrupted: r.interrupted,
      })),
    };
    let xpGranted = 0;
    let newlyUnlocked = [];
    if (summary.scored > 0) {
      const recorded = recordAuditorySession(state, entry, { usageKeys });
      xpGranted = recorded.xpGranted;
      const evaluated = evaluateAuditoryAchievements(recorded.state);
      newlyUnlocked = evaluated.newlyUnlocked;
      persist(evaluated.state);
    }
    renderReport(summary, { partial, xpGranted, newlyUnlocked });
  }

  function renderReport(summary, { partial, xpGranted, newlyUnlocked }) {
    const familyRows = summary.families.map((f) => `
      <tr>
        <td>${esc(AUDITORY_FAMILY_BY_ID[f.family]?.short || f.family)}</td>
        <td>${f.correct}/${f.total}</td>
        <td>${f.accuracy} %</td>
        <td>${f.omissions}</td>
        <td>${f.falseAlarms}</td>
        <td>${esc(fmtMs(f.meanResponseMs))}</td>
        <td>${f.regularity === null ? '—' : `${f.regularity} %`}</td>
        <td>${f.maxLevel}</td>
      </tr>`).join('');
    container.innerHTML = `
    <h1>${session.mode === 'evaluation'
      ? '🎯 Bilan de l’évaluation auditive'
      : '🎧 Bilan de l’entraînement auditif'}${partial ? ' (session interrompue)' : ''}</h1>
    ${session.modified
      ? '<p class="notice">Session en <strong>version visuelle modifiée</strong> : '
        + 'résultats étiquetés et séparés des épreuves auditives originales.</p>' : ''}
    <section class="card auditory-report">
      <div class="auditory-score">
        <span class="stat-num">${summary.experimentalScore}</span>
        <span>/100<br><span class="muted">${esc(summary.scoreLabel)}</span></span>
      </div>
      <div class="meta-row">
        <span class="badge">${summary.correct}/${summary.scored} correct(s) · ${summary.accuracy} %</span>
        <span class="badge">Omissions : ${summary.omissions}</span>
        <span class="badge">Fausses alertes : ${summary.falseAlarms}</span>
        <span class="badge">Temps de réponse moyen : ${esc(fmtMs(summary.meanResponseMs))}</span>
        <span class="badge">Régularité : ${summary.regularity === null ? '—' : `${summary.regularity} %`}</span>
        <span class="badge">Niveau max atteint : ${summary.maxLevel}</span>
        ${interruptions ? `<span class="badge warn">Interruptions : ${interruptions}</span>` : ''}
        ${deferredDelays.length
          ? `<span class="badge">Délai(s) de rappel : ${deferredDelays.map((d) => esc(fmtMs(d))).join(', ')}</span>` : ''}
        ${xpGranted ? `<span class="badge ok">+${xpGranted} XP auditif</span>` : ''}
      </div>
      ${newlyUnlocked.length ? `
      <p><strong>🏆 Nouveau(x) succès auditif(s) :</strong>
        ${newlyUnlocked.map((a) => `${a.icon} ${esc(a.name)}`).join(' · ')}</p>` : ''}
      ${summary.families.length ? `
      <div class="table-wrap"><table>
        <thead><tr><th>Famille</th><th>Corrects</th><th>Réussite</th>
        <th>Omissions</th><th>Fausses alertes</th><th>Temps moyen</th>
        <th>Régularité</th><th>Niveau max</th></tr></thead>
        <tbody>${familyRows}</tbody>
      </table></div>` : '<p class="muted">Aucun exercice noté terminé.</p>'}
      <p class="muted">${esc(AUDITORY_DISCLAIMER)}</p>
    </section>
    ${results.length ? `
    <section class="card">
      <h2>Correction détaillée</h2>
      ${results.filter((r) => !r.excluded).map((r) => `
      <div class="auditory-history-row">
        <div><strong>${r.correct ? '✅' : r.score01 > 0 ? '◐' : '❌'}
          ${esc(r.name)}</strong>
          <span class="muted">(${esc(AUDITORY_FAMILY_BY_ID[r.family]?.short || r.family)})</span>
          <br><span class="muted">${esc(r.explanation)}</span></div>
        <span class="badge">${r.score01 === null ? '—'
          : `${Math.round(r.score01 * 100)} %`}</span>
      </div>`).join('')}
    </section>` : ''}
    <div class="auditory-controls">
      <a class="btn" href="#/laboratoire-auditif">Retour au laboratoire auditif</a>
      <a class="btn secondary" href="#/laboratoire-auditif/entrainement">S’entraîner encore</a>
      <a class="btn secondary" href="#/laboratoire-auditif/evaluation">Nouvelle évaluation</a>
    </div>`;
    window.scrollTo({ top: 0 });
    container.focus({ preventScroll: true });
  }

  renderPreScreen();
}
