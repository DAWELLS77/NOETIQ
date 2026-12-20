// Étape 20 — Vue examinateur (#/examinateur, route à brancher dans app.js).
//
// Garde d'accès honnête : si le rôle stocké n'est pas 'examiner', on
// affiche un écran d'explication avec bascule de rôle. Ce n'est PAS un
// contrôle d'accès réel : tout est local, sans compte ni mot de passe.
//
// Lancement d'une session préparée :
// 1. Si ctx.startExaminerSession(session) est fourni par app.js, on
//    l'utilise (le moteur est alors suivi par app.js). Contrat attendu :
//    construire les questions via buildExaminerQuestions(session, …) de
//    js/examiner.js (ou les builders standard), créer TestEngine avec
//    entryMeta = sessionLaunchPlan(session).entryMeta, mode/durée/
//    difficulté du plan, onFinish → markSessionDone(session.id, entry.id)
//    puis navigation vers #/rapport/<entry.id>.
// 2. Sinon, repli interne ci-dessous : même construction, moteur créé
//    dans cette vue, nettoyé si l'utilisateur quitte la page.

import { esc, icon, toast } from './ui.js';
import { downloadReportPdf } from './pdf-report.js';
import { FAMILIES, PARCOURS, EVALUATIONS, DIFFICULTY_MODES, difficultyModeConfig } from './config.js';
import { DOMAINS } from './scoring.js';
import { loadHistory, loadQuestionUsage } from './storage.js';
import { performanceByDomain, questionsForFamily, questionsForParcours } from './questions.js';
import { formatDuration } from './timer.js';
import { TestEngine } from './test-engine.js';
import {
  ROLES, can, getRole, setRole, EXAMINER_DISCLAIMER,
  listExaminerSessions, addExaminerSession, updateExaminerSession,
  deleteExaminerSession, markSessionDone, historyEntryForSession,
  sessionDisplayName, sessionTestLabel, sessionLaunchPlan,
  buildExaminerQuestions, sessionToJSON, sessionsToJSON,
  sessionToCSV, sessionsToCSV,
} from './examiner.js';

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function domainName(id) {
  const d = DOMAINS.find((x) => x.id === id);
  return d ? d.name : id;
}

/* ---------- Écran participant (garde d'accès déclarative) ---------- */
export function examinerGateHTML() {
  return `
  <h1>Mode examinateur</h1>
  <p class="lead">Le mode examinateur permet de préparer une passation pour
  un participant identifié par un <strong>pseudonyme libre</strong> (aucune donnée
  personnelle obligatoire, surtout pour un enfant), de lancer l’évaluation,
  d’annoter des observations et d’exporter les résultats en JSON ou CSV.</p>
  <div class="notice"><strong>À lire avant de basculer :</strong> ${esc(EXAMINER_DISCLAIMER)}</div>
  <div class="card" style="margin-top:16px">
    <h3 style="margin-top:0">Tu es actuellement en rôle « ${esc(ROLES.participant.name)} »</h3>
    <p class="muted">${esc(ROLES.participant.description)}
    Le rôle est un simple réglage local sur cet appareil : basculer ne demande
    aucun mot de passe et ne protège rien. Toute personne ayant accès à cet
    appareil peut le faire — ne stocke donc aucune donnée sensible ici.</p>
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      <button type="button" class="btn" id="btn-become-examiner">Basculer en mode examinateur (local, sans mot de passe)</button>
      <a class="btn secondary" href="#/entrainement">Aller à l’entraînement</a>
      <a class="btn secondary" href="#/tests">Aller aux tests</a>
    </p>
  </div>`;
}

/* ---------- Rapport examinateur imprimable (réutilisable) ---------- */
export function examinerReportHTML(session, entry) {
  const plan = sessionLaunchPlan(session);
  return `
  <section class="card formal-intro">
    <p class="badge">Rapport de session examinateur — NOETIQ</p>
    <h1>${esc(sessionTestLabel(session))}</h1>
    <p class="lead">Participant (pseudonyme) : <strong>${esc(sessionDisplayName(session))}</strong>
    · parcours ${session.mode === 'child' ? 'Enfant' : 'Adulte'}
    · difficulté ${esc(difficultyModeConfig(session.difficultyMode).name)}
    · durée prévue ${plan.durationMin} min
    · session créée le ${esc(new Date(session.createdAt).toLocaleString('fr-FR'))}</p>
    ${session.domains && session.domains.length
      ? `<p>Modules : ${session.domains.map((d) => `<span class="badge">${esc(domainName(d))}</span>`).join(' ')}
         (${session.countPerDomain} exercices par module)</p>` : ''}
    <div class="notice">${esc(EXAMINER_DISCLAIMER)}</div>
    ${entry ? `
    <h3>Résultats</h3>
    <div class="grid grid-4">
      <div class="card"><div class="stat-num">${entry.correct}/${entry.total}</div><p class="muted">Réussites (${entry.percent} %)</p></div>
      <div class="card"><div class="stat-num">${entry.experimentalIndex}</div><p class="muted">Indice expérimental 0-100 (pas un QI)</p></div>
      <div class="card"><div class="stat-num">${formatDuration(entry.durationMs)}</div><p class="muted">Durée de passation</p></div>
      <div class="card"><div class="stat-num">${entry.avgMs ? formatDuration(entry.avgMs) : '—'}</div><p class="muted">Temps moyen par question</p></div>
    </div>
    <h3>Profil par domaine</h3>
    <div class="table-wrap"><table>
      <thead><tr><th>Domaine</th><th>Bonnes</th><th>Réussite</th><th>Temps moyen</th></tr></thead>
      <tbody>${(entry.profile || []).map((d) => `<tr>
        <td><strong>${esc(d.name)}</strong></td>
        <td>${d.total ? `${d.correct}/${d.total}` : 'non testé'}</td>
        <td>${d.total ? `${d.percent} %` : '—'}</td>
        <td>${d.avgMs ? formatDuration(d.avgMs) : '—'}</td></tr>`).join('')}
      </tbody></table></div>
    <h3>Réponses détaillées</h3>
    ${(entry.details || []).map((d) => `
    <div class="review-item ${d.correct ? 'correct' : 'wrong'}">
      <p><span class="badge ${d.correct ? 'ok' : 'bad'}">${d.correct ? 'Bonne réponse' : 'Erreur'}</span>
      <span class="badge">${esc(domainName(d.domain))}</span> <span class="badge">${esc(d.level)}</span></p>
      <p><strong>${esc(d.prompt)}</strong></p>
      <p>Réponse du participant : <strong>${esc(d.given)}</strong> · Bonne réponse : <strong>${esc(d.expected)}</strong></p>
      ${d.explanation ? `<p class="muted">${esc(d.explanation)}</p>` : ''}
    </div>`).join('')}`
    : '<p class="muted">Session pas encore passée : aucun résultat pour le moment.</p>'}
    <h3>Observations de l’examinateur</h3>
    <p>${session.observations ? esc(session.observations).replace(/\n/g, '<br>') : '<span class="muted">Aucune observation.</span>'}</p>
  </section>`;
}

/* ---------- Tableau de bord examinateur (HTML réutilisable) ---------- */
export function examinerDashboardHTML({ sessions = [], history = [] } = {}) {
  const done = sessions.filter((s) => s.status === 'done').length;
  return `
  <div class="grid grid-4">
    <div class="card"><div class="stat-num">${sessions.length}</div><p class="muted">Sessions préparées</p></div>
    <div class="card"><div class="stat-num">${done}</div><p class="muted">Sessions terminées</p></div>
    <div class="card"><div class="stat-num">${sessions.length - done}</div><p class="muted">En attente de passation</p></div>
    <div class="card"><div class="stat-num">${new Set(sessions.map((s) => sessionDisplayName(s))).size}</div><p class="muted">Pseudonymes distincts</p></div>
  </div>
  ${sessions.length ? sessions.map((s) => {
    const entry = historyEntryForSession(s, history);
    const plan = sessionLaunchPlan(s);
    return `
  <article class="card" style="margin-top:16px" data-session-card="${esc(s.id)}">
    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:start;justify-content:space-between">
      <div style="flex:1;min-width:240px">
        <h3 style="margin:0">${esc(sessionDisplayName(s))}</h3>
        <p class="muted" style="margin:4px 0 0">${esc(sessionTestLabel(s))}<br>
        Créée le ${esc(new Date(s.createdAt).toLocaleString('fr-FR'))}</p>
        <div class="meta-row" style="margin-top:8px">
          <span class="badge ${s.status === 'done' ? 'ok' : 'warn'}">${s.status === 'done' ? 'Terminée' : 'Préparée'}</span>
          <span class="badge">${s.mode === 'child' ? 'Enfant' : 'Adulte'}</span>
          <span class="badge">Difficulté ${esc(difficultyModeConfig(s.difficultyMode).name)}</span>
          <span class="badge">⏱ ${plan.durationMin} min</span>
          ${(s.domains || []).map((d) => `<span class="badge">${esc(domainName(d))}</span>`).join('')}
          ${entry ? `<span class="badge ${entry.percent >= 70 ? 'ok' : entry.percent >= 40 ? 'warn' : 'bad'}">${entry.correct}/${entry.total} · ${entry.percent} %</span>` : ''}
          ${s.status === 'done' && !entry ? '<span class="badge bad">Rapport introuvable (supprimé ?)</span>' : ''}
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn small" data-launch="${esc(s.id)}">${s.status === 'done' ? 'Relancer' : 'Lancer la passation'}</button>
        ${entry ? `<a class="btn small secondary" href="#/rapport/${esc(entry.id)}">Rapport</a>` : ''}
        <button type="button" class="btn small secondary" data-print-report="${esc(s.id)}">Rapport imprimable</button>
      </div>
    </div>
    ${entry ? `<details style="margin-top:10px">
      <summary class="muted">Réponses et résultats détaillés (${entry.details ? entry.details.length : 0} questions)</summary>
      ${(entry.details || []).map((d) => `
      <div class="review-item ${d.correct ? 'correct' : 'wrong'}">
        <p><span class="badge ${d.correct ? 'ok' : 'bad'}">${d.correct ? 'Bonne réponse' : 'Erreur'}</span>
        <span class="badge">${esc(domainName(d.domain))}</span> <span class="badge">${esc(d.level)}</span></p>
        <p><strong>${esc(d.prompt)}</strong></p>
        <p>Réponse : <strong>${esc(d.given)}</strong> · Bonne réponse : <strong>${esc(d.expected)}</strong></p>
        ${d.explanation ? `<p class="muted">${esc(d.explanation)}</p>` : ''}
      </div>`).join('')}
    </details>` : ''}
    <label class="field"><span>Observations de l’examinateur (locales, jamais envoyées)</span>
      <textarea data-observations="${esc(s.id)}" rows="3" maxlength="4000"
        style="font:inherit;padding:12px 14px;border:2px solid var(--line);border-radius:var(--radius);width:100%;background:#fff;color:var(--ink)"
        placeholder="Contexte de passation, fatigue, interruptions… (évite toute donnée personnelle sensible)">${esc(s.observations)}</textarea></label>
    <p style="display:flex;gap:8px;flex-wrap:wrap;margin:0">
      <button type="button" class="btn small secondary" data-save-obs="${esc(s.id)}">Enregistrer les observations</button>
      <button type="button" class="btn small secondary" data-export-json="${esc(s.id)}">Exporter JSON</button>
      <button type="button" class="btn small secondary" data-export-csv="${esc(s.id)}">Exporter CSV</button>
      <button type="button" class="btn small danger" data-delete-session="${esc(s.id)}">Supprimer la session</button>
    </p>
  </article>`;
  }).join('')
  : `<div class="card empty" style="margin-top:16px"><div class="icon">🗂️</div>
    <p><strong>Aucune session examinateur pour le moment.</strong><br>
    Prépare une première session avec le formulaire ci-dessus.</p></div>`}`;
}

function createFormHTML() {
  return `
  <form class="card" id="examiner-create-form" style="margin-top:16px">
    <h3 style="margin-top:0">Préparer une session</h3>
    <label class="field"><span>Pseudonyme du participant (libre, facultatif)</span>
      <input type="text" id="ex-pseudonym" maxlength="40" autocomplete="off"
        placeholder="Ex. : Participant A — jamais de nom réel nécessaire"></label>
    <div style="display:flex;flex-wrap:wrap;gap:14px">
      <label class="field" style="flex:1;min-width:180px"><span>Parcours</span>
        <select id="ex-mode">
          <option value="adult">Adulte</option>
          <option value="child">Enfant</option>
        </select></label>
      <label class="field" style="flex:2;min-width:240px"><span>Évaluation / parcours / famille de référence</span>
        <select id="ex-target">
          <optgroup label="Évaluations approfondies">
            ${EVALUATIONS.map((ev) => `<option value="evaluation:${esc(ev.id)}">${esc(ev.name)}</option>`).join('')}
          </optgroup>
          <optgroup label="Parcours">
            ${PARCOURS.map((p) => `<option value="parcours:${esc(p.id)}">Parcours ${esc(p.name)}</option>`).join('')}
          </optgroup>
          <optgroup label="Familles">
            ${FAMILIES.map((f) => `<option value="family:${esc(f.id)}">${esc(f.name)}</option>`).join('')}
          </optgroup>
          <option value="custom">Modules personnalisés uniquement (cocher ci-dessous)</option>
        </select></label>
    </div>
    <fieldset style="border:1px solid var(--line);border-radius:var(--radius);padding:14px;margin:14px 0">
      <legend style="font-weight:700;color:var(--navy);padding:0 6px">Modules / domaines personnalisés (optionnel)</legend>
      <p class="muted" style="margin-top:0">Si au moins un domaine est coché, la passation
      contient uniquement ces modules (à la place du plan standard ci-dessus).</p>
      <div style="display:flex;flex-wrap:wrap;gap:10px 22px">
        ${DOMAINS.map((d) => `<label style="display:flex;gap:8px;align-items:center;min-height:44px">
          <input type="checkbox" class="ex-domain" value="${esc(d.id)}" style="width:20px;height:20px">
          ${esc(d.name)}</label>`).join('')}
      </div>
      <label class="field" style="max-width:280px"><span>Exercices par module coché</span>
        <input type="number" id="ex-count" min="1" max="12" value="4"></label>
    </fieldset>
    <div style="display:flex;flex-wrap:wrap;gap:14px">
      <label class="field" style="flex:1;min-width:180px"><span>Durée limite (minutes, vide = standard)</span>
        <input type="number" id="ex-duration" min="1" max="240" placeholder="Standard"></label>
      <label class="field" style="flex:1;min-width:180px"><span>Mode de difficulté</span>
        <select id="ex-difficulty">
          ${Object.values(DIFFICULTY_MODES).map((d) =>
            `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}
        </select></label>
    </div>
    <p style="margin-bottom:0"><button type="submit" class="btn">${icon('tests', 18)} Préparer la session</button></p>
  </form>`;
}

/* Repli interne de lancement (voir contrat en tête de fichier). */
function launchSessionInternal(container, ctx, session) {
  const plan = sessionLaunchPlan(session);
  const usage = loadQuestionUsage();
  const performance = performanceByDomain(loadHistory());
  let built;
  if (plan.customModules || session.evaluationId) {
    built = buildExaminerQuestions(session, { usage, performance });
  } else if (session.parcoursId) {
    const parcours = PARCOURS.find((p) => p.id === session.parcoursId);
    built = {
      questions: questionsForParcours(parcours, session.mode,
        { difficultyMode: session.difficultyMode, usage, performance }),
      sectionStarts: [], practiceCount: 0, evaluation: null,
    };
  } else if (session.familyId) {
    built = {
      questions: questionsForFamily(session.familyId, session.mode,
        { difficultyMode: session.difficultyMode, usage, performance }),
      sectionStarts: [], practiceCount: 0, evaluation: null,
    };
  } else {
    built = buildExaminerQuestions(session, { usage, performance });
  }
  if (!built.questions.length) {
    toast('Aucune question disponible pour cette session.');
    return;
  }
  const navigate = ctx.navigate || ((route) => { location.hash = route; });
  const engine = new TestEngine({
    container,
    testId: plan.testId,
    title: plan.title,
    kind: plan.kind,
    mode: plan.mode,
    questions: built.questions,
    timeLimitMin: plan.durationMin,
    allowBack: plan.allowBack,
    difficultyMode: plan.difficultyMode,
    sectionStarts: built.sectionStarts || [],
    practiceCount: built.practiceCount || 0,
    evaluation: built.evaluation || null,
    entryMeta: plan.entryMeta,
    onFinish: (entry) => {
      cleanup();
      markSessionDone(session.id, entry.id);
      navigate(`#/rapport/${entry.id}`);
    },
    onExit: () => {
      cleanup();
      viewExaminer(container, ctx);
    },
  });
  const onHashChange = () => { engine.destroy(); cleanup(); };
  const cleanup = () => window.removeEventListener('hashchange', onHashChange);
  window.addEventListener('hashchange', onHashChange);
  engine.start();
  window.scrollTo({ top: 0 });
}

export function viewExaminer(container, ctx = {}) {
  const role = getRole();
  if (!can(role, 'prepare-session')) {
    container.innerHTML = examinerGateHTML();
    container.querySelector('#btn-become-examiner').addEventListener('click', () => {
      setRole('examiner');
      toast('Mode examinateur activé sur cet appareil (réglage local, sans mot de passe).');
      viewExaminer(container, ctx);
    });
    return;
  }

  const sessions = listExaminerSessions();
  const history = loadHistory();
  container.innerHTML = `
  <h1>Mode examinateur</h1>
  <p class="lead">Prépare des passations pour un participant sous pseudonyme,
  lance-les, annote et exporte. Les résultats rejoignent l’historique avec la
  mention <code>source: examiner</code> et le pseudonyme, pour rester comparables.</p>
  <div class="notice"><strong>Outil expérimental :</strong> ${esc(EXAMINER_DISCLAIMER)}</div>
  <p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
    <button type="button" class="btn secondary" id="btn-become-participant">Repasser en rôle participant</button>
    <button type="button" class="btn secondary" id="btn-export-all-json" ${sessions.length ? '' : 'disabled'}>Exporter toutes les sessions (JSON)</button>
    <button type="button" class="btn secondary" id="btn-export-all-csv" ${sessions.length ? '' : 'disabled'}>Exporter toutes les sessions (CSV)</button>
  </p>
  ${createFormHTML()}
  <h2>Sessions</h2>
  <div id="examiner-dashboard">${examinerDashboardHTML({ sessions, history })}</div>`;

  container.querySelector('#btn-become-participant').addEventListener('click', () => {
    setRole('participant');
    toast('Rôle participant rétabli sur cet appareil.');
    viewExaminer(container, ctx);
  });
  const exportAllJson = container.querySelector('#btn-export-all-json');
  if (exportAllJson) exportAllJson.addEventListener('click', () => {
    download('noetiq-sessions-examinateur.json',
      sessionsToJSON(listExaminerSessions(), loadHistory()), 'application/json');
    toast('Export JSON téléchargé.');
  });
  const exportAllCsv = container.querySelector('#btn-export-all-csv');
  if (exportAllCsv) exportAllCsv.addEventListener('click', () => {
    download('noetiq-sessions-examinateur.csv',
      `\uFEFF${sessionsToCSV(listExaminerSessions(), loadHistory())}`, 'text/csv;charset=utf-8');
    toast('Export CSV téléchargé.');
  });

  container.querySelector('#examiner-create-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const [targetKind, targetId] = container.querySelector('#ex-target').value.split(':');
    const domains = [...container.querySelectorAll('.ex-domain:checked')].map((c) => c.value);
    if (targetKind === 'custom' && !domains.length) {
      toast('Coche au moins un module, ou choisis une évaluation de référence.');
      return;
    }
    const durationRaw = container.querySelector('#ex-duration').value;
    addExaminerSession({
      participantPseudonym: container.querySelector('#ex-pseudonym').value,
      mode: container.querySelector('#ex-mode').value,
      evaluationId: targetKind === 'evaluation' ? targetId : null,
      parcoursId: targetKind === 'parcours' ? targetId : null,
      familyId: targetKind === 'family' ? targetId : null,
      domains,
      countPerDomain: container.querySelector('#ex-count').value,
      durationMin: durationRaw === '' ? null : Number(durationRaw),
      difficultyMode: container.querySelector('#ex-difficulty').value,
    });
    toast('Session examinateur préparée.');
    viewExaminer(container, ctx);
  });

  const byId = (id) => listExaminerSessions().find((s) => s.id === id) || null;

  container.querySelectorAll('[data-launch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const session = byId(btn.dataset.launch);
      if (!session) return;
      if (typeof ctx.startExaminerSession === 'function') ctx.startExaminerSession(session);
      else launchSessionInternal(container, ctx, session);
    });
  });
  container.querySelectorAll('[data-print-report]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const session = byId(btn.dataset.printReport);
      if (!session) return;
      const entry = historyEntryForSession(session, loadHistory());
      container.innerHTML = `
        <p class="no-print" style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn secondary small" id="btn-back-examiner">← Sessions examinateur</button>
          <button type="button" class="btn small" id="btn-pdf-examiner">📄 Rapport PDF</button>
          <button type="button" class="btn secondary small" id="btn-print-examiner">🖨 Imprimer</button>
        </p>
        ${examinerReportHTML(session, entry)}`;
      container.querySelector('#btn-back-examiner')
        .addEventListener('click', () => viewExaminer(container, ctx));
      container.querySelector('#btn-print-examiner')
        .addEventListener('click', () => window.print());
      container.querySelector('#btn-pdf-examiner')
        .addEventListener('click', () => {
          if (!entry) { toast('Aucun résultat à exporter pour cette session.'); return; }
          try { downloadReportPdf(entry, { session }); toast('Rapport PDF téléchargé (généré localement).'); }
          catch (err) { toast(`Échec de génération du PDF : ${err && err.message ? err.message : 'erreur inconnue'}`); }
        });
      window.scrollTo({ top: 0 });
    });
  });
  container.querySelectorAll('[data-save-obs]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const textarea = container.querySelector(`[data-observations="${btn.dataset.saveObs}"]`);
      updateExaminerSession(btn.dataset.saveObs, { observations: textarea ? textarea.value : '' });
      toast('Observations enregistrées (localement).');
    });
  });
  container.querySelectorAll('[data-export-json]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const session = byId(btn.dataset.exportJson);
      if (!session) return;
      download(`noetiq-session-${session.id}.json`,
        sessionToJSON(session, historyEntryForSession(session, loadHistory())),
        'application/json');
      toast('Export JSON téléchargé.');
    });
  });
  container.querySelectorAll('[data-export-csv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const session = byId(btn.dataset.exportCsv);
      if (!session) return;
      download(`noetiq-session-${session.id}.csv`,
        `\uFEFF${sessionToCSV(session, historyEntryForSession(session, loadHistory()))}`,
        'text/csv;charset=utf-8');
      toast('Export CSV téléchargé.');
    });
  });
  container.querySelectorAll('[data-delete-session]').forEach((btn) => {
    let armed = false;
    btn.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        btn.textContent = 'Confirmer la suppression ?';
        setTimeout(() => { armed = false; btn.textContent = 'Supprimer la session'; }, 4000);
        return;
      }
      deleteExaminerSession(btn.dataset.deleteSession);
      toast('Session supprimée (le rapport dans l’historique est conservé).');
      viewExaminer(container, ctx);
    });
  });
}
