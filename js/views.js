// Vues de l'application : accueil, tests, détail, résultats/historique,
// rapport, comparaison, profil, à propos.
import { esc, icon, figureSVG, toast } from './ui.js';
import { FAMILIES, PARCOURS, familyById, parcoursById, modeConfig } from './config.js';
import { bankSize } from './questions.js';
import {
  loadProfile, saveProfile, loadHistory, deleteHistoryEntry,
  loadSession, clearSession, exportAllData, eraseAllData, storageAvailable,
} from './storage.js';
import { reportHTML, compareHTML, dashboardStats, radarSVG } from './results.js';
import { formatDuration } from './timer.js';

function modeSelector(profile) {
  return `<div class="card" style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between">
    <div>
      <strong>Parcours ${profile.mode === 'child' ? 'Enfant' : 'Adulte'}</strong>
      <p class="muted" style="margin:2px 0 0">${esc(modeConfig(profile.mode).inspiration)}.
      ${profile.mode === 'child'
        ? 'Consignes simplifiées, exercices plus courts, plus de temps, interface ludique.'
        : 'Difficulté complète, du niveau Facile au niveau Expert.'}</p>
    </div>
    <div style="display:flex;gap:8px" role="group" aria-label="Choisir le parcours">
      <button type="button" class="btn ${profile.mode === 'adult' ? '' : 'secondary'}" data-mode="adult">Adulte</button>
      <button type="button" class="btn ${profile.mode === 'child' ? '' : 'secondary'}" data-mode="child">Enfant</button>
    </div>
  </div>`;
}

function bindModeSelector(container, rerender) {
  container.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const profile = loadProfile();
      profile.mode = btn.dataset.mode;
      saveProfile(profile);
      document.body.classList.toggle('child-mode', profile.mode === 'child');
      toast(`Parcours ${profile.mode === 'child' ? 'Enfant' : 'Adulte'} activé.`);
      rerender();
    });
  });
}

function familyCard(fam, mode) {
  const count = bankSize(fam.id, mode);
  const minutes = Math.round(fam.timeLimitMin * modeConfig(mode).timeFactor);
  return `<article class="card family-card">
    <div class="icon">${icon(fam.icon, 26)}</div>
    <h3>${esc(fam.name)}</h3>
    <p>${esc(fam.description)}</p>
    <div class="meta-row">
      <span class="badge">${count} exercices</span>
      <span class="badge">⏱ ${minutes} min</span>
      <span class="badge">${fam.allowBack ? 'Retour autorisé' : 'Sans retour'}</span>
    </div>
    <a class="btn secondary" href="#/test/${fam.id}">Voir le test</a>
  </article>`;
}

function parcoursCard(p, mode) {
  const cfg = modeConfig(mode);
  const count = Object.values(p.plan).reduce((s, n) => s + Math.max(1, Math.round(n * cfg.questionScale)), 0);
  const minutes = Math.round(p.timeLimitMin * cfg.timeFactor);
  return `<article class="card family-card">
    <div class="icon">${icon(p.icon, 26)}</div>
    <h3>Parcours ${esc(p.name)}</h3>
    <p>${esc(p.description)}</p>
    <div class="meta-row">
      <span class="badge">${count} questions</span>
      <span class="badge">⏱ ${minutes} min</span>
    </div>
    <a class="btn" href="#/test/parcours-${p.id}">Voir le parcours</a>
  </article>`;
}

export function viewHome(container, { navigate }) {
  const profile = loadProfile();
  const history = loadHistory();
  const stats = dashboardStats(history);
  const demoCells = [
    { kind: 'shape', shape: 'circle', count: 1 }, { kind: 'shape', shape: 'circle', count: 2 }, { kind: 'shape', shape: 'circle', count: 3 },
    { kind: 'shape', shape: 'square', count: 1 }, { kind: 'shape', shape: 'square', count: 2 }, { kind: 'shape', shape: 'square', count: 3 },
    { kind: 'shape', shape: 'triangle', count: 1 }, { kind: 'shape', shape: 'triangle', count: 2 }, null,
  ];
  container.innerHTML = `
  <section class="hero">
    <div>
      <h1>Entraîne ton cerveau, mesure tes progrès.</h1>
      <p class="lead">Raisonnement logique et visuel, numérique, verbal, mémoire de travail
      et vitesse de traitement : des exercices originaux, un profil cognitif en 6 domaines
      et un historique pour suivre ton évolution.</p>
      <p style="display:flex;gap:12px;flex-wrap:wrap">
        <a class="btn" href="#/tests">${icon('play', 18)} Commencer un test</a>
        <a class="btn secondary" href="#/apropos">Comment ça marche ?</a>
      </p>
      ${profile.nickname ? `<p class="muted">Bon retour, <strong>${esc(profile.nickname)}</strong> !</p>` : ''}
    </div>
    <div class="matrix-demo" aria-hidden="true">
      ${demoCells.map((c) => c
        ? `<div class="cell">${figureSVG(c, 72)}</div>`
        : '<div class="cell missing">?</div>').join('')}
    </div>
  </section>

  <div style="margin:22px 0">${modeSelector(profile)}</div>

  <div class="notice">
    <strong>Outil d’entraînement :</strong> IQ TEST PRO ne reproduit aucun test officiel
    (WAIS, WISC, Raven…) et ne produit pas de QI clinique. Les scores affichés sont des
    indicateurs de performance expérimentaux, sans normes calibrées.
  </div>

  ${stats ? `<h2>Ton tableau de bord</h2>
  <div class="grid grid-4">
    <div class="card"><div class="stat-num">${stats.totalTests}</div><p class="muted">Évaluations terminées</p></div>
    <div class="card"><div class="stat-num">${stats.avgPercent} %</div><p class="muted">Réussite moyenne</p></div>
    <div class="card"><div class="stat-num">${stats.best} %</div><p class="muted">Meilleure réussite</p></div>
    <div class="card"><div class="stat-num">${stats.last.percent} %</div><p class="muted">Dernière évaluation<br>${esc(stats.last.title)}</p></div>
  </div>
  <div class="grid grid-2" style="margin-top:16px">
    <div class="card"><h3>Progression par famille</h3>
      ${FAMILIES.map((f) => {
        const v = stats.familyProgress[f.id];
        return `<p style="margin:10px 0 4px"><strong>${esc(f.short)}</strong>
          <span class="muted">${v === undefined ? 'pas encore testé' : v + ' %'}</span></p>
          <div class="progress"><div style="width:${v || 0}%"></div></div>`;
      }).join('')}
    </div>
    <div class="card"><h3>Dernier profil cognitif</h3>
      <div style="text-align:center">${radarSVG(stats.last.profile, null, 300)}</div>
      ${stats.weakest ? `<p>Prochaine étape suggérée : travailler <strong>${esc(stats.weakest.name)}</strong>
        (${stats.weakest.percent} % à la dernière évaluation).</p>` : ''}
      <p><a class="btn secondary" href="#/resultats">Voir l’historique complet</a></p>
    </div>
  </div>` : `<div class="card empty" style="margin-top:22px">
      <div class="icon">🧭</div>
      <p><strong>Aucune évaluation pour le moment.</strong><br>
      Lance un premier parcours Découverte pour obtenir ton profil cognitif de départ.</p>
      <a class="btn" href="#/test/parcours-decouverte">Lancer le parcours Découverte</a>
    </div>`}

  <h2>Les parcours</h2>
  <div class="grid grid-2">${PARCOURS.map((p) => parcoursCard(p, profile.mode)).join('')}</div>

  <h2>Les familles de tests</h2>
  <div class="grid grid-3">${FAMILIES.map((f) => familyCard(f, profile.mode)).join('')}</div>
  `;
  bindModeSelector(container, () => viewHome(container, { navigate }));
}

export function viewTests(container, { navigate, startTest }) {
  const profile = loadProfile();
  const session = loadSession();
  container.innerHTML = `
  <h1>Tests et parcours</h1>
  <p class="lead">Choisis un parcours complet ou un test par famille.
  Mode actuel : <strong>${profile.mode === 'child' ? 'Enfant' : 'Adulte'}</strong>
  (modifiable sur l’accueil ou dans le profil).</p>
  ${session ? `<div class="card" style="border-color:var(--blue)">
    <h3>Session en cours : ${esc(session.title)}</h3>
    <p class="muted">Question ${(session.index || 0) + 1} sur ${session.questions.length} ·
    sauvegardée le ${esc(new Date(session.savedAt).toLocaleString('fr-FR'))}.</p>
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      <button type="button" class="btn" id="btn-resume">Reprendre</button>
      <button type="button" class="btn secondary" id="btn-restart">Recommencer</button>
      <button type="button" class="btn secondary" id="btn-abandon">Abandonner la session</button>
    </p>
  </div>` : ''}
  <h2>Parcours</h2>
  <div class="grid grid-2">${PARCOURS.map((p) => parcoursCard(p, profile.mode)).join('')}</div>
  <h2>Tests par famille</h2>
  <div class="grid grid-3">${FAMILIES.map((f) => familyCard(f, profile.mode)).join('')}</div>
  `;
  if (session) {
    container.querySelector('#btn-resume').addEventListener('click', () => startTest({ session }));
    container.querySelector('#btn-restart').addEventListener('click', () => {
      clearSession();
      navigate(`#/test/${session.testId}`);
    });
    container.querySelector('#btn-abandon').addEventListener('click', () => {
      clearSession();
      toast('Session abandonnée.');
      viewTests(container, { navigate, startTest });
    });
  }
}

export function viewTestDetail(container, { id, navigate, startTest }) {
  const profile = loadProfile();
  const cfg = modeConfig(profile.mode);
  const session = loadSession();
  let title;
  let description;
  let meta;
  let startPayload;
  if (id.startsWith('parcours-')) {
    const p = parcoursById(id.replace('parcours-', ''));
    if (!p) { container.innerHTML = '<div class="card empty"><p>Parcours introuvable.</p><a class="btn" href="#/tests">Retour aux tests</a></div>'; return; }
    const count = Object.values(p.plan).reduce((s, n) => s + Math.max(1, Math.round(n * cfg.questionScale)), 0);
    title = `Parcours ${p.name}`;
    description = p.description;
    meta = [
      `${count} questions`,
      `⏱ ${Math.round(p.timeLimitMin * cfg.timeFactor)} minutes`,
      p.allowBack ? 'Retour en arrière autorisé' : 'Sans retour en arrière',
      `Familles : ${Object.keys(p.plan).map((f) => (familyById(f) || {}).short || f).join(', ')}`,
    ];
    startPayload = { testId: id, parcours: p };
  } else {
    const fam = familyById(id);
    if (!fam) { container.innerHTML = '<div class="card empty"><p>Test introuvable.</p><a class="btn" href="#/tests">Retour aux tests</a></div>'; return; }
    title = fam.name;
    description = fam.description;
    meta = [
      `${bankSize(fam.id, profile.mode)} exercices`,
      `⏱ ${Math.round(fam.timeLimitMin * cfg.timeFactor)} minutes`,
      fam.allowBack ? 'Retour en arrière autorisé' : 'Sans retour en arrière',
      `Niveaux : ${cfg.levels.join(', ')}`,
    ];
    startPayload = { testId: id, family: fam };
  }
  const sameSession = session && session.testId === id;
  container.innerHTML = `
  <p><a href="#/tests">← Tous les tests</a></p>
  <div class="card">
    <h1>${esc(title)}</h1>
    <p class="lead">${esc(description)}</p>
    <div class="meta-row">${meta.map((m) => `<span class="badge">${esc(m)}</span>`).join('')}
      <span class="badge warn">Mode ${profile.mode === 'child' ? 'Enfant' : 'Adulte'}</span></div>
    <h3>Consignes</h3>
    <ul>
      <li>Une question à la fois ; ta session est sauvegardée automatiquement après chaque réponse.</li>
      <li>Le chronomètre se met en pause si tu changes d’onglet.</li>
      ${profile.mode === 'child'
        ? '<li>Prends ton temps, lis bien chaque question. Il n’y a pas de mauvaise note : c’est un entraînement !</li>'
        : '<li>Réponds sans aide extérieure pour un résultat représentatif de ton niveau du moment.</li>'}
      <li>À la fin : rapport complet, profil cognitif en 6 domaines et corrigé détaillé.</li>
    </ul>
    <div class="notice">Évaluation expérimentale d’entraînement : elle ne remplace pas un examen
    psychologique professionnel et ne produit pas de QI officiel.</div>
    <p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">
      ${sameSession
        ? `<button type="button" class="btn" id="btn-resume">Reprendre la session en cours</button>
           <button type="button" class="btn secondary" id="btn-start">Recommencer à zéro</button>`
        : '<button type="button" class="btn" id="btn-start">Commencer</button>'}
    </p>
  </div>`;
  const startBtn = container.querySelector('#btn-start');
  if (startBtn) startBtn.addEventListener('click', () => {
    if (sameSession) clearSession();
    startTest(startPayload);
  });
  const resumeBtn = container.querySelector('#btn-resume');
  if (resumeBtn) resumeBtn.addEventListener('click', () => startTest({ session }));
}

export function viewResults(container, { navigate }) {
  const history = loadHistory();
  const stats = dashboardStats(history);
  if (!history.length) {
    container.innerHTML = `<h1>Résultats et historique</h1>
    <div class="card empty"><div class="icon">📊</div>
      <p><strong>Aucune évaluation terminée pour le moment.</strong><br>
      Tes rapports apparaîtront ici après ton premier test.</p>
      <a class="btn" href="#/tests">Choisir un test</a></div>`;
    return;
  }
  container.innerHTML = `
  <h1>Résultats et historique</h1>
  <div class="grid grid-4">
    <div class="card"><div class="stat-num">${stats.totalTests}</div><p class="muted">Évaluations</p></div>
    <div class="card"><div class="stat-num">${stats.avgPercent} %</div><p class="muted">Réussite moyenne</p></div>
    <div class="card"><div class="stat-num">${stats.best} %</div><p class="muted">Meilleure réussite</p></div>
    <div class="card"><div class="stat-num">${stats.last.experimentalIndex}</div>
      <p class="muted">Dernier indice expérimental (pas un QI)</p></div>
  </div>
  <div class="card" style="margin-top:16px">
    <h3>Progression par famille (dernière mesure)</h3>
    ${FAMILIES.map((f) => {
      const v = stats.familyProgress[f.id];
      return `<p style="margin:10px 0 4px"><strong>${esc(f.short)}</strong>
        <span class="muted">${v === undefined ? 'pas encore testé' : v + ' %'}</span></p>
        <div class="progress"><div style="width:${v || 0}%"></div></div>`;
    }).join('')}
  </div>
  <h2>Historique des évaluations</h2>
  <p class="muted">Coche deux évaluations pour les comparer, ou ouvre un rapport complet.</p>
  <div id="history-list">
  ${history.map((e) => `<div class="card" style="margin-bottom:12px;display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between">
    <label style="display:flex;gap:10px;align-items:flex-start;flex:1;min-width:240px">
      <input type="checkbox" class="compare-check" value="${esc(e.id)}" style="width:20px;height:20px;margin-top:4px">
      <span><strong>${esc(e.title)}</strong><br>
      <span class="muted">${esc(new Date(e.date).toLocaleString('fr-FR'))} · mode ${e.mode === 'child' ? 'Enfant' : 'Adulte'}
      · durée ${formatDuration(e.durationMs)}</span></span>
    </label>
    <div class="meta-row">
      <span class="badge ${e.percent >= 70 ? 'ok' : e.percent >= 40 ? 'warn' : 'bad'}">${e.correct}/${e.total} · ${e.percent} %</span>
      <a class="btn small secondary" href="#/rapport/${esc(e.id)}">Ouvrir le rapport</a>
      <button type="button" class="btn small danger" data-delete="${esc(e.id)}">Supprimer</button>
    </div>
  </div>`).join('')}
  </div>
  <p><button type="button" class="btn" id="btn-compare" disabled>Comparer les 2 évaluations cochées</button></p>
  <p class="muted">Rappel : les scores évoluent aussi avec la familiarité des exercices
  (effets d’apprentissage) ; une hausse ne prouve pas une hausse de l’intelligence.</p>
  `;

  const checks = [...container.querySelectorAll('.compare-check')];
  const compareBtn = container.querySelector('#btn-compare');
  checks.forEach((c) => c.addEventListener('change', () => {
    const selected = checks.filter((x) => x.checked);
    if (selected.length > 2) { c.checked = false; toast('Deux évaluations maximum pour la comparaison.'); }
    compareBtn.disabled = checks.filter((x) => x.checked).length !== 2;
  }));
  compareBtn.addEventListener('click', () => {
    const [a, b] = checks.filter((x) => x.checked).map((x) => x.value);
    navigate(`#/comparer/${a}/${b}`);
  });

  // Suppression en 2 clics.
  container.querySelectorAll('[data-delete]').forEach((btn) => {
    let armed = false;
    btn.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        btn.textContent = 'Confirmer la suppression ?';
        setTimeout(() => { armed = false; btn.textContent = 'Supprimer'; }, 4000);
        return;
      }
      deleteHistoryEntry(btn.dataset.delete);
      toast('Évaluation supprimée de l’historique.');
      viewResults(container, { navigate });
    });
  });
}

export function viewReport(container, { id }) {
  const history = loadHistory();
  const entry = history.find((e) => e.id === id);
  if (!entry) {
    container.innerHTML = '<div class="card empty"><p>Rapport introuvable (peut-être supprimé).</p><a class="btn" href="#/resultats">Retour à l’historique</a></div>';
    return;
  }
  const idx = history.findIndex((e) => e.id === id);
  const previous = history[idx + 1] || null;
  container.innerHTML = `
    <p class="no-print" style="display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn secondary small" href="#/resultats">← Historique</a>
      <button type="button" class="btn small" id="btn-print">🖨 Imprimer / PDF</button>
    </p>
    ${reportHTML(entry, { previous })}`;
  container.querySelector('#btn-print').addEventListener('click', () => window.print());
}

export function viewCompare(container, { idA, idB }) {
  const history = loadHistory();
  const a = history.find((e) => e.id === idA);
  const b = history.find((e) => e.id === idB);
  if (!a || !b) {
    container.innerHTML = '<div class="card empty"><p>Une des évaluations est introuvable.</p><a class="btn" href="#/resultats">Retour à l’historique</a></div>';
    return;
  }
  // Ordre chronologique : la plus ancienne d'abord.
  const [first, second] = new Date(a.date) <= new Date(b.date) ? [a, b] : [b, a];
  container.innerHTML = `<p><a href="#/resultats">← Historique</a></p>${compareHTML(first, second)}`;
}

export function viewProfile(container, { navigate, applyPreferences }) {
  const profile = loadProfile();
  const cfg = modeConfig(profile.mode);
  container.innerHTML = `
  <h1>Profil local</h1>
  <p class="lead">Ces informations restent sur ton appareil (localStorage), rien n’est envoyé sur un serveur.
  ${profile.mode === 'child' ? 'Pour le parcours enfant, aucune donnée personnelle n’est nécessaire : un surnom suffit.' : ''}</p>
  ${!storageAvailable() ? '<div class="notice">Le stockage local est bloqué par le navigateur : les données ne seront conservées que pendant cette session.</div>' : ''}
  <div style="margin:16px 0">${modeSelector(profile)}</div>
  <form class="card" id="profile-form">
    <label class="field"><span>${profile.mode === 'child' ? 'Surnom' : 'Pseudo'}</span>
      <input type="text" id="f-nickname" maxlength="40" value="${esc(profile.nickname)}" placeholder="Ex. : Alex"></label>
    <label class="field"><span>Tranche d’âge (pour la progression par âge, sans norme associée)</span>
      <select id="f-age">
        <option value="">Non renseignée</option>
        ${cfg.ageBrackets.map((b) => `<option value="${esc(b)}" ${profile.ageBracket === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}
      </select></label>
    <label class="field"><span>Taille du texte</span>
      <select id="f-textsize">
        <option value="small" ${profile.textSize === 'small' ? 'selected' : ''}>Petite</option>
        <option value="normal" ${profile.textSize === 'normal' ? 'selected' : ''}>Normale</option>
        <option value="large" ${profile.textSize === 'large' ? 'selected' : ''}>Grande</option>
      </select></label>
    <div class="switch-row"><span>Afficher le chronomètre pendant les tests</span>
      <input type="checkbox" id="f-timer" ${profile.showTimer ? 'checked' : ''} style="width:22px;height:22px"></div>
    <div class="switch-row"><span>Réduire les animations</span>
      <input type="checkbox" id="f-motion" ${profile.reducedMotion ? 'checked' : ''} style="width:22px;height:22px"></div>
    <p style="margin-top:18px"><button type="submit" class="btn">Enregistrer</button></p>
  </form>
  <div class="card" style="margin-top:16px">
    <h3>Tes données</h3>
    <p class="muted">Exporte ton profil et ton historique en JSON, ou efface tout définitivement.</p>
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      <button type="button" class="btn secondary" id="btn-export">Exporter en JSON</button>
      <button type="button" class="btn danger" id="btn-erase">Tout effacer</button>
    </p>
  </div>`;
  bindModeSelector(container, () => viewProfile(container, { navigate, applyPreferences }));
  container.querySelector('#profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = loadProfile();
    p.nickname = container.querySelector('#f-nickname').value.trim();
    p.ageBracket = container.querySelector('#f-age').value;
    p.textSize = container.querySelector('#f-textsize').value;
    p.showTimer = container.querySelector('#f-timer').checked;
    p.reducedMotion = container.querySelector('#f-motion').checked;
    saveProfile(p);
    applyPreferences();
    toast('Profil enregistré.');
  });
  container.querySelector('#btn-export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(exportAllData(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'iq-test-pro-export.json';
    a.click();
    URL.revokeObjectURL(url);
    toast('Export JSON téléchargé.');
  });
  const eraseBtn = container.querySelector('#btn-erase');
  let armed = false;
  eraseBtn.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      eraseBtn.textContent = 'Confirmer : tout effacer définitivement ?';
      setTimeout(() => { armed = false; eraseBtn.textContent = 'Tout effacer'; }, 4000);
      return;
    }
    eraseAllData();
    applyPreferences();
    toast('Toutes les données locales ont été effacées.');
    navigate('#/');
  });
}

export function viewAbout(container) {
  container.innerHTML = `
  <h1>À propos d’IQ TEST PRO</h1>
  <div class="card">
    <h3>Ce que c’est</h3>
    <p>Une plateforme d’entraînement cognitif : raisonnement logique et visuel, raisonnement
    numérique, compréhension verbale, mémoire de travail, vitesse de traitement et intelligence
    spatiale. Tous les exercices sont originaux, inspirés des grands domaines étudiés en
    psychométrie, sans reproduire les items des tests commerciaux.</p>
    <h3>Parcours adulte et enfant</h3>
    <p>Le parcours <strong>Adulte</strong> s’inspire des domaines des batteries pour adultes
    (type WAIS-IV/V) ; le parcours <strong>Enfant</strong> s’inspire des domaines des batteries
    pour enfants (type WISC-V), avec consignes adaptées, durées allongées et interface ludique.
    Dans les deux cas : domaines seulement, jamais les questions ni les normes de ces batteries.</p>
    <h3>Ce que ce n’est pas</h3>
    <p>Ce n’est pas un test de QI officiel et cela ne remplace pas un examen psychologique
    professionnel. Aucun pourcentage de réussite n’est transformé en QI : les rapports affichent
    des indicateurs de performance (bonnes/mauvaises réponses, % de réussite, temps moyen,
    performance par niveau) et un indice de performance <em>expérimental</em> clairement identifié.</p>
    <h3>Normes et scores standardisés</h3>
    <p>L’architecture du code prévoit l’intégration ultérieure de normes validées, de scores
    standardisés et d’intervalles de confiance (voir <code>js/scoring.js</code>). Tant qu’aucune
    norme calibrée n’est intégrée, aucun score standard ni QI n’est produit.</p>
    <h3>Tes données</h3>
    <p>Profil, préférences et historique sont stockés uniquement dans ton navigateur
    (localStorage). Aucun compte, aucun serveur, aucune collecte. Export JSON et suppression
    totale sont disponibles dans le profil.</p>
    <h3>Interpréter ses progrès</h3>
    <p>Les scores s’améliorent aussi par familiarité avec les exercices (effets d’apprentissage).
    Compare tes évaluations avec prudence : une hausse de score ne prouve pas une hausse
    de l’intelligence, et une baisse peut simplement refléter la fatigue du jour.</p>
  </div>`;
}
