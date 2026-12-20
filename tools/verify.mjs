// Vérification automatique d'IQ TEST PRO.
// Usage : node tools/verify.mjs   (depuis la racine du projet)
// Contrôle les banques, recalcule les réponses numériques, instancie les
// exercices générés, simule des parcours parfaits (100 %) et tout faux (0 %),
// et vérifie les indicateurs de scoring (étape 7).
import { BANKS } from '../js/data/index.js';
import { validateBank, instantiate, questionsForFamily, questionsForParcours } from '../js/questions.js';
import { checkAnswer, summarize, parseNumeric, textMatches, DOMAINS } from '../js/scoring.js';
import { FAMILIES, PARCOURS } from '../js/config.js';
import { figureSVG } from '../js/ui.js';
import { radarSVG } from '../js/results.js';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
function ok(cond, label) {
  checks += 1;
  if (!cond) {
    failures += 1;
    console.error(`  ✗ ${label}`);
  }
}

console.log('== Banques ==');
const allIds = new Set();
for (const fam of FAMILIES) {
  const bank = BANKS[fam.id] || [];
  const errors = validateBank(fam.id, bank);
  ok(errors.length === 0, `${fam.id}: validation (${errors.join(' ; ')})`);
  for (const q of bank) {
    ok(!allIds.has(q.id), `id unique ${q.id}`);
    allIds.add(q.id);
  }
  const levels = {};
  for (const q of bank) levels[q.level] = (levels[q.level] || 0) + 1;
  console.log(`  ${fam.id}: ${bank.length} questions`, levels);
}
const spatialCount = (BANKS.reasoning || []).filter((q) => q.domain === 'spatial').length;
ok(spatialCount >= 5, `domaine spatial alimenté (${spatialCount} questions)`);
console.log(`  questions spatiales (domaine Intelligence spatiale) : ${spatialCount}`);

console.log('== Recalcul des réponses numériques ==');
let recalced = 0;
for (const q of BANKS.numeric) {
  if (q.calc) {
    // Expression arithmétique de notre propre banque, évaluée pour contrôle.
    const value = Function(`"use strict"; return (${q.calc});`)();
    ok(Math.abs(value - q.answer) < 1e-9, `${q.id}: calc ${q.calc} = ${value}, réponse ${q.answer}`);
    recalced += 1;
  }
}
console.log(`  ${recalced} réponses recalculées`);

console.log('== Correction tolérante ==');
ok(parseNumeric('3,5') === 3.5, 'virgule décimale');
ok(parseNumeric('1 250') === 1250, 'espace de milliers');
ok(parseNumeric('3/4') === 0.75, 'fraction');
ok(parseNumeric('45 km') === 45, 'suffixe unité');
ok(textMatches('MUSEE', ['musée']), 'texte sans accents ni casse');
ok(textMatches('le Musée', ['musée']), 'article ignoré');
ok(textMatches('veterinnaire', ['vétérinaire']), 'une faute tolérée dès 5 lettres');
ok(!textMatches('avide', ['avare']), 'mot différent rejeté');

console.log('== Instanciation mémoire / vitesse (200 tirages chacun) ==');
for (const famId of ['memory', 'speed']) {
  for (let trial = 0; trial < 200; trial++) {
    for (const def of BANKS[famId]) {
      const q = instantiate(def);
      ok(checkAnswer(q, q.answer), `${def.id} tirage ${trial}: la bonne réponse est acceptée`);
      if (q.choices) {
        ok(q.answer >= 0 && q.answer < q.choices.length, `${def.id}: index de réponse valide`);
        const keys = q.choices.map((c) => JSON.stringify(c.figure || c.label));
        if (def.generator === 'match-pair' || def.generator === 'odd-one-fast') {
          const correctKey = keys[q.answer];
          ok(keys.filter((k) => k === correctKey).length === 1,
            `${def.id} tirage ${trial}: réponse unique parmi les choix`);
        }
      }
    }
  }
  console.log(`  ${famId}: ${BANKS[famId].length * 200} instances vérifiées`);
}

function perfectAnswers(questions) {
  return questions.map((q) => (Array.isArray(q.answer) ? [...q.answer] : q.answer));
}
function wrongAnswers(questions) {
  return questions.map((q) => {
    switch (q.type) {
      case 'mcq': case 'figure': case 'speed-choice':
        return (q.answer + 1) % q.choices.length;
      case 'multi': return [q.choices.findIndex((_, i) => !q.answer.includes(i))];
      case 'numeric': return q.answer + 999;
      case 'text': return 'réponse fausse xyz';
      case 'sequence': return 'ZZZZZZZZ';
      case 'positions': return [];
      default: return null;
    }
  });
}

console.log('== Simulations parfait / tout faux par famille ==');
for (const fam of FAMILIES) {
  const questions = questionsForFamily(fam.id, 'adult');
  const times = questions.map(() => 3000);
  const perfect = summarize(questions, perfectAnswers(questions), times);
  const wrong = summarize(questions, wrongAnswers(questions), times);
  ok(perfect.percent === 100 && perfect.correct === questions.length,
    `${fam.id}: parfait = 100 % (${perfect.correct}/${questions.length})`);
  ok(wrong.percent === 0 && wrong.correct === 0,
    `${fam.id}: tout faux = 0 % (${wrong.correct}/${questions.length})`);
  ok(perfect.wrong === 0 && wrong.wrong === questions.length, `${fam.id}: mauvaises réponses comptées`);
  ok(perfect.avgMs === 3000 && perfect.totalMs === 3000 * questions.length, `${fam.id}: temps moyen/total`);
  ok(perfect.experimentalIndex === 100 && wrong.experimentalIndex === 0, `${fam.id}: indice expérimental 100/0`);
  ok(perfect.standardScore === null, `${fam.id}: aucun score standard sans normes`);
  ok(perfect.profile.length === 6, `${fam.id}: profil 6 domaines`);
  console.log(`  ${fam.id}: ${questions.length} questions, parfait ${perfect.percent} %, tout faux ${wrong.percent} %`);
}

console.log('== Simulations des parcours (adulte + enfant) ==');
for (const mode of ['adult', 'child']) {
  for (const p of PARCOURS) {
    const questions = questionsForParcours(p, mode);
    ok(questions.length > 0, `${mode}/${p.id}: questions présentes (${questions.length})`);
    const perfect = summarize(questions, perfectAnswers(questions), questions.map(() => 2000));
    ok(perfect.percent === 100, `${mode}/${p.id}: parfait = 100 %`);
    if (mode === 'child') {
      ok(questions.every((q) => ['Facile', 'Intermédiaire'].includes(q.level)),
        `child/${p.id}: niveaux adaptés enfant uniquement`);
    }
    if (p.id === 'complete') {
      const testedDomains = perfect.profile.filter((d) => d.total > 0).map((d) => d.id);
      ok(testedDomains.length === 6, `${mode}/complete: les 6 domaines sont testés (${testedDomains.join(', ')})`);
    }
    console.log(`  ${mode}/${p.id}: ${questions.length} questions`);
  }
}

console.log('== Indicateurs de scoring (étape 7) ==');
{
  const questions = questionsForParcours(PARCOURS.find((p) => p.id === 'complete'), 'adult');
  const answers = perfectAnswers(questions);
  answers[0] = wrongAnswers([questions[0]])[0];
  const s = summarize(questions, answers, questions.map((_, i) => 1000 + i * 100));
  ok(s.correct === questions.length - 1 && s.wrong === 1, 'bonnes/mauvaises réponses');
  ok(Object.keys(s.byLevel).length >= 3, 'performance par niveau présente');
  ok(Object.keys(s.byDomain).length === 6, 'indicateurs par domaine (6)');
  for (const d of DOMAINS) {
    const ind = s.byDomain[d.id];
    ok(ind && ind.correct + ind.wrong === ind.total, `domaine ${d.id}: cohérence bonnes+mauvaises`);
    ok(ind && typeof ind.percent === 'number' && typeof ind.avgMs === 'number',
      `domaine ${d.id}: % et temps moyen présents`);
  }
  ok(s.speed.accuracy !== null && s.speed.avgCorrectMs !== null,
    'vitesse et précision rapportées séparément');
}

console.log('== Instances figées : deux rendus, une seule séquence ==');
for (const famId of ['memory', 'speed']) {
  for (let trial = 0; trial < 50; trial++) {
    for (const def of BANKS[famId]) {
      const first = instantiate(def);
      // Re-rendu / ré-instanciation de l'instance : identité stricte.
      const second = instantiate(first);
      ok(JSON.stringify(second) === JSON.stringify(first),
        `${def.id} tirage ${trial}: ré-instanciation identique (pas de régénération)`);
      // Reprise de session : aller-retour JSON (localStorage) identique.
      const resumed = instantiate(JSON.parse(JSON.stringify(first)));
      ok(JSON.stringify(resumed) === JSON.stringify(first),
        `${def.id} tirage ${trial}: reprise de session identique`);
      ok(checkAnswer(second, first.answer),
        `${def.id} tirage ${trial}: réponse affichée = réponse attendue au corrigé`);
    }
  }
  console.log(`  ${famId}: identité vérifiée sur ${BANKS[famId].length * 50} instances x2 rendus + reprise`);
}

console.log('== Géométrie des figures SVG ==');
{
  // Toutes les coordonnées cx/cy des formes doivent tenir dans le viewBox.
  const collectFigures = (q) => {
    const figs = [];
    if (q.figure) figs.push(q.figure);
    if (q.stimulus) {
      const s = q.stimulus;
      if (s.target) figs.push(s.target);
      if (s.row) figs.push({ kind: 'row', items: s.row });
      if (s.a) figs.push(s.a);
      if (s.b) figs.push(s.b);
      if (s.model) figs.push(s.model);
      if (s.pairs) figs.push(...s.pairs.map((p) => p.figure));
      if (s.cells) figs.push(...s.cells);
    }
    for (const c of q.choices || []) if (c.figure) figs.push(c.figure);
    return figs;
  };
  const checkSVG = (svg, label) => {
    const vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    ok(Boolean(vb), `${label}: viewBox présent`);
    if (!vb) return;
    const [, w, h] = vb.map(Number);
    ok(svg.includes('max-width:100%'), `${label}: SVG contenu (max-width:100%)`);
    for (const m of svg.matchAll(/c[xy]="([\d.-]+)"/g)) {
      const v = Number(m[1]);
      ok(v >= 0 && v <= Math.max(w, h), `${label}: coordonnée ${v} dans le viewBox ${w}x${h}`);
    }
    // Le bug historique : rangée centrée à y=100 dans un viewBox de
    // hauteur 200/n. Aucun cy ne doit dépasser la hauteur du viewBox.
    for (const m of svg.matchAll(/cy="([\d.-]+)"/g)) {
      ok(Number(m[1]) <= h, `${label}: cy=${m[1]} <= hauteur viewBox ${h}`);
    }
  };
  let svgCount = 0;
  for (const q of BANKS.reasoning) {
    for (const fig of collectFigures(q)) { checkSVG(figureSVG(fig, 240), q.id); svgCount += 1; }
    for (const c of q.choices || []) {
      if (c.figure) { checkSVG(figureSVG(c.figure, 110), `${q.id} option`); svgCount += 1; }
    }
  }
  for (let trial = 0; trial < 30; trial++) {
    for (const def of BANKS.speed) {
      const q = instantiate(def);
      for (const fig of collectFigures(q)) { checkSVG(figureSVG(fig, 200), def.id); svgCount += 1; }
    }
  }
  console.log(`  ${svgCount} SVG vérifiés (matrices, rangées, grilles, options, stimuli vitesse)`);
  // Radar : étiquettes dans le viewBox (x entre 0 et 400, y entre 0 et 390).
  const profile = DOMAINS.map((d) => ({ ...d, total: 4, percent: 100 }));
  const radar = radarSVG(profile);
  for (const m of radar.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"/g)) {
    ok(Number(m[1]) >= 0 && Number(m[1]) <= 400, `radar: étiquette x=${m[1]} dans le viewBox`);
    ok(Number(m[2]) >= 0 && Number(m[2]) <= 390, `radar: étiquette y=${m[2]} dans le viewBox`);
  }
  ok(radar.includes('100 %'), 'radar: valeur avec % affichée');
}

console.log('== Garde-fous textes : aucun nombre type QI, durées réelles ==');
{
  const sources = ['js/views.js', 'js/results.js', 'js/config.js', 'index.html']
    .map((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('\n');
  ok(!/estimation d'entraînement\s*:\s*\d/i.test(sources),
    'aucune « Estimation d\'entraînement : <nombre> » type QI');
  ok(!/score standard\s*[:=]\s*\d/i.test(sources), 'aucun score standard chiffré affiché');
  ok(!/2×2|2x2/.test(sources), 'aucune mention matrices 2×2 (les matrices servies sont 3×3)');
  const express = PARCOURS.find((p) => p.id === 'express');
  ok(express.timeLimitMin === 8, `Express : durée réelle ${express.timeLimitMin} min (timer 8:00)`);
  ok(!/\b20\s*min/.test(sources.replace(/timeLimitMin: 20/g, '')),
    'aucune durée « 20 min » codée en dur dans les textes');
}

console.log(`\n${checks} contrôles, ${failures} échec(s).`);
if (failures) {
  console.error('VÉRIFICATION ÉCHOUÉE');
  process.exit(1);
}
console.log('VÉRIFICATION RÉUSSIE');
