// NOETIQ — Moteur audio centralisé du laboratoire auditif (étape 59).
//
// Sortie audio UNIQUEMENT : Web Audio API (oscillateurs, bruit filtré,
// panoramique stéréo) + SpeechSynthesis pour les voix françaises.
// Aucun micro, aucune caméra, aucune biométrie, aucun fichier externe,
// aucun backend. Tous les sons « reconnaissables » (animaux, nature,
// instruments…) sont des synthèses originales générées ici : ce ne sont
// PAS des enregistrements réels, et l'interface le dit honnêtement.
//
// Sécurité auditive : volume plafonné (gain maître ≤ 0,9, défaut 0,6),
// enveloppes douces (pas de clics ni de sons brusques), fréquences
// bornées entre 80 Hz et 6 000 Hz, jamais de son automatique à
// l'ouverture — chaque lecture part d'un geste de l'utilisateur.
//
// Le module est importable sous Node (vérifications) : sans window,
// les fonctions rapportent honnêtement l'absence de support au lieu
// de planter.

const hasWindow = typeof window !== 'undefined';
const AudioCtor = hasWindow
  ? (window.AudioContext || window.webkitAudioContext || null)
  : null;

export const FREQ_MIN = 80;
export const FREQ_MAX = 6000;
export const VOLUME_MAX = 0.9;
export const VOLUME_DEFAULT = 0.6;

let ctx = null;
let master = null;
let volume = VOLUME_DEFAULT;
let playToken = 0; // incrémenté à chaque arrêt : annule les lectures en cours
let activeNodes = [];

export function audioSupport() {
  return {
    webAudio: Boolean(AudioCtor),
    speech: hasWindow && 'speechSynthesis' in window
      && typeof window.SpeechSynthesisUtterance === 'function',
    stereoPanner: Boolean(AudioCtor
      && typeof AudioCtor.prototype.createStereoPanner === 'function'),
  };
}

export function getVolume() { return volume; }

export function setVolume(value) {
  const v = Number(value);
  volume = Number.isFinite(v)
    ? Math.min(VOLUME_MAX, Math.max(0, v)) : VOLUME_DEFAULT;
  if (master && ctx) {
    master.gain.setTargetAtTime(volume, ctx.currentTime, 0.02);
  }
  return volume;
}

function ensureContext() {
  if (!AudioCtor) return null;
  if (!ctx) {
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = volume;
    // Compresseur doux : protège contre les pics quand plusieurs
    // sons se superposent (double tâche, sons composés).
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 6;
      master.connect(comp);
      comp.connect(ctx.destination);
    } else {
      master.connect(ctx.destination);
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => { /* geste requis */ });
  return ctx;
}

export function audioContextState() {
  return ctx ? ctx.state : 'absent';
}

const clampFreq = (f) => Math.min(FREQ_MAX,
  Math.max(FREQ_MIN, Number(f) || 440));
const clampGain = (g) => Math.min(0.9, Math.max(0.01, Number(g) || 0.5));
const clampPan = (p) => Math.min(1, Math.max(-1, Number(p) || 0));

function outputNode(pan) {
  if (pan && typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = clampPan(pan);
    panner.connect(master);
    return panner;
  }
  return master;
}

function track(node) {
  activeNodes.push(node);
  node.onended = () => {
    activeNodes = activeNodes.filter((n) => n !== node);
  };
}

/* Un son pur (ou composé d'harmoniques) avec enveloppe douce.
   Renvoie une promesse résolue à la fin du son. */
function toneAt({ freq = 440, durMs = 400, wave = 'sine', gain = 0.5,
  pan = 0, delayMs = 0, glideTo = null, harmonics = null }) {
  return new Promise((resolve) => {
    if (!ensureContext()) { resolve(false); return; }
    const start = ctx.currentTime + Math.max(0, delayMs) / 1000;
    const dur = Math.max(0.03, durMs / 1000);
    const out = outputNode(pan);
    const env = ctx.createGain();
    const peak = clampGain(gain);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.03, dur / 3));
    env.gain.setValueAtTime(peak, start + Math.max(0.03, dur - 0.05));
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    env.connect(out);
    const parts = harmonics && harmonics.length
      ? harmonics : [{ mult: 1, amp: 1 }];
    let pending = parts.length;
    for (const part of parts) {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(clampFreq(freq * (part.mult || 1)), start);
      if (glideTo) {
        osc.frequency.exponentialRampToValueAtTime(
          clampFreq(glideTo * (part.mult || 1)), start + dur);
      }
      const partGain = ctx.createGain();
      partGain.gain.value = part.amp || 1;
      osc.connect(partGain);
      partGain.connect(env);
      track(osc);
      osc.onended = () => {
        activeNodes = activeNodes.filter((n) => n !== osc);
        pending -= 1;
        if (pending <= 0) resolve(true);
      };
      osc.start(start);
      osc.stop(start + dur + 0.05);
    }
  });
}

/* Bruit filtré (pluie, vent, percussion, tonnerre…). */
function noiseAt({ durMs = 600, gain = 0.4, pan = 0, delayMs = 0,
  filterType = 'lowpass', filterFreq = 1200, filterTo = null, q = 0.8 }) {
  return new Promise((resolve) => {
    if (!ensureContext()) { resolve(false); return; }
    const start = ctx.currentTime + Math.max(0, delayMs) / 1000;
    const dur = Math.max(0.03, durMs / 1000);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(clampFreq(filterFreq), start);
    if (filterTo) {
      filter.frequency.exponentialRampToValueAtTime(clampFreq(filterTo), start + dur);
    }
    filter.Q.value = q;
    const env = ctx.createGain();
    const peak = clampGain(gain);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.08, dur / 3));
    env.gain.setValueAtTime(peak, start + Math.max(0.08, dur - 0.1));
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(outputNode(pan));
    track(src);
    src.onended = () => {
      activeNodes = activeNodes.filter((n) => n !== src);
      resolve(true);
    };
    src.start(start);
    src.stop(start + dur + 0.05);
  });
}

/* ---------- Sons synthétisés originaux (reconnaissance) ----------
   Chaque recette ÉVOQUE une source par synthèse ; aucun échantillon
   réel n'est utilisé. Les clés doivent couvrir SYNTH_SOUNDS de
   js/auditory.js (contrôlé par tools/verify.mjs). */
export const SYNTH_RECIPES = {
  chien: (pan) => Promise.all([
    toneAt({ freq: 420, glideTo: 180, durMs: 160, wave: 'sawtooth', gain: 0.35, pan }),
    toneAt({ freq: 420, glideTo: 180, durMs: 160, wave: 'sawtooth', gain: 0.35, pan, delayMs: 260 }),
  ]),
  chat: (pan) => toneAt({ freq: 700, glideTo: 980, durMs: 550, wave: 'sine', gain: 0.4, pan,
    harmonics: [{ mult: 1, amp: 1 }, { mult: 2, amp: 0.25 }] }),
  oiseau: (pan) => Promise.all([0, 220, 440].map((d, i) => toneAt({
    freq: 2400 + i * 300, glideTo: 3200 + i * 200, durMs: 140, gain: 0.28, pan, delayMs: d }))),
  grenouille: (pan) => Promise.all([0, 200, 400].map((d) => toneAt({
    freq: 180, glideTo: 120, durMs: 130, wave: 'square', gain: 0.22, pan, delayMs: d }))),
  vache: (pan) => toneAt({ freq: 160, glideTo: 110, durMs: 900, wave: 'sawtooth', gain: 0.3, pan,
    harmonics: [{ mult: 1, amp: 1 }, { mult: 2, amp: 0.4 }, { mult: 3, amp: 0.15 }] }),
  coq: (pan) => Promise.all([
    toneAt({ freq: 900, glideTo: 1400, durMs: 220, wave: 'sawtooth', gain: 0.22, pan }),
    toneAt({ freq: 1400, glideTo: 800, durMs: 380, wave: 'sawtooth', gain: 0.22, pan, delayMs: 240 }),
  ]),
  pluie: (pan) => noiseAt({ durMs: 1600, gain: 0.32, pan, filterType: 'lowpass', filterFreq: 900 }),
  tonnerre: (pan) => noiseAt({ durMs: 1800, gain: 0.5, pan, filterType: 'lowpass', filterFreq: 220, filterTo: 90 }),
  vent: (pan) => noiseAt({ durMs: 1600, gain: 0.3, pan, filterType: 'bandpass', filterFreq: 500, filterTo: 1100, q: 1.4 }),
  riviere: (pan) => noiseAt({ durMs: 1600, gain: 0.26, pan, filterType: 'bandpass', filterFreq: 1600, q: 0.6 }),
  cloche: (pan) => toneAt({ freq: 880, durMs: 1400, gain: 0.4, pan,
    harmonics: [{ mult: 1, amp: 1 }, { mult: 2.76, amp: 0.5 }, { mult: 5.4, amp: 0.2 }] }),
  tambour: (pan) => Promise.all([
    toneAt({ freq: 150, glideTo: 70, durMs: 280, gain: 0.6, pan }),
    noiseAt({ durMs: 120, gain: 0.25, pan, filterType: 'lowpass', filterFreq: 1800 }),
  ]),
  piano: (pan) => toneAt({ freq: 523.25, durMs: 1100, gain: 0.42, pan,
    harmonics: [{ mult: 1, amp: 1 }, { mult: 2, amp: 0.45 }, { mult: 3, amp: 0.18 }, { mult: 4, amp: 0.07 }] }),
  guitare: (pan) => toneAt({ freq: 329.63, durMs: 900, gain: 0.42, pan,
    harmonics: [{ mult: 1, amp: 1 }, { mult: 2, amp: 0.6 }, { mult: 3, amp: 0.25 }] }),
  trompette: (pan) => toneAt({ freq: 466.16, durMs: 800, wave: 'sawtooth', gain: 0.2, pan,
    harmonics: [{ mult: 1, amp: 1 }, { mult: 2, amp: 0.5 }, { mult: 3, amp: 0.3 }] }),
  flute: (pan) => toneAt({ freq: 783.99, durMs: 900, gain: 0.36, pan,
    harmonics: [{ mult: 1, amp: 1 }, { mult: 2, amp: 0.12 }] }),
  klaxon: (pan) => Promise.all([
    toneAt({ freq: 370, durMs: 650, wave: 'square', gain: 0.16, pan }),
    toneAt({ freq: 466, durMs: 650, wave: 'square', gain: 0.16, pan }),
  ]),
  sirene: (pan) => Promise.all([
    toneAt({ freq: 700, glideTo: 1200, durMs: 500, gain: 0.3, pan }),
    toneAt({ freq: 1200, glideTo: 700, durMs: 500, gain: 0.3, pan, delayMs: 520 }),
  ]),
  moteur: (pan) => Promise.all([
    toneAt({ freq: 85, glideTo: 130, durMs: 1300, wave: 'sawtooth', gain: 0.32, pan }),
    noiseAt({ durMs: 1300, gain: 0.14, pan, filterType: 'lowpass', filterFreq: 500 }),
  ]),
  sonnerie: (pan) => Promise.all([0, 350, 700].map((d) => toneAt({
    freq: 1568, durMs: 220, gain: 0.3, pan, delayMs: d }))),
  reveil: (pan) => Promise.all([0, 180, 360, 540].map((d) => toneAt({
    freq: 2093, durMs: 110, gain: 0.26, pan, delayMs: d }))),
  sifflet: (pan) => toneAt({ freq: 2600, durMs: 700, gain: 0.3, pan,
    harmonics: [{ mult: 1, amp: 1 }, { mult: 1.01, amp: 0.6 }] }),
  applaudissements: (pan) => Promise.all(
    Array.from({ length: 14 }, (_, i) => noiseAt({
      durMs: 70, gain: 0.3, pan, delayMs: i * 95 + (i % 3) * 22,
      filterType: 'bandpass', filterFreq: 1800, q: 0.7 }))),
  porte: (pan) => toneAt({ freq: 320, glideTo: 210, durMs: 800, wave: 'sawtooth', gain: 0.14, pan }),
  marteau: (pan) => Promise.all([0, 420].map((d) => Promise.all([
    toneAt({ freq: 220, glideTo: 110, durMs: 130, gain: 0.45, pan, delayMs: d }),
    noiseAt({ durMs: 70, gain: 0.3, pan, delayMs: d, filterType: 'highpass', filterFreq: 1500 }),
  ]))),
  goutte: (pan) => Promise.all([0, 500].map((d) => toneAt({
    freq: 1200, glideTo: 500, durMs: 160, gain: 0.36, pan, delayMs: d }))),
  bip: (pan) => toneAt({ freq: 1046.5, durMs: 260, gain: 0.34, pan }),
  buzzer: (pan) => toneAt({ freq: 185, durMs: 600, wave: 'square', gain: 0.2, pan }),
};
export const SYNTH_KINDS = Object.keys(SYNTH_RECIPES);

/* ---------- Voix française (SpeechSynthesis) ---------- */

export function frenchVoice() {
  if (!audioSupport().speech) return null;
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    return voices.find((v) => /^fr([-_]|$)/i.test(v.lang || '')) || null;
  } catch { return null; }
}

export function speechStatus() {
  const support = audioSupport();
  if (!support.speech) return { available: false, french: false, voiceName: null };
  const voice = frenchVoice();
  return {
    available: true,
    french: Boolean(voice),
    voiceName: voice ? voice.name : null,
  };
}

/* Prononce un texte en français. Repli honnête : sans voix française,
   on prononce quand même avec la voix par défaut en lang fr-FR (la
   prononciation peut être imparfaite, l'interface le signale), ou on
   résout false si SpeechSynthesis est absent. */
export function speak(text, { rate = 0.92, pitch = 1 } = {}) {
  return new Promise((resolve) => {
    if (!audioSupport().speech) { resolve(false); return; }
    try {
      const utter = new window.SpeechSynthesisUtterance(String(text));
      utter.lang = 'fr-FR';
      const voice = frenchVoice();
      if (voice) utter.voice = voice;
      utter.rate = Math.min(1.4, Math.max(0.5, Number(rate) || 0.92));
      utter.pitch = Math.min(1.6, Math.max(0.5, Number(pitch) || 1));
      utter.volume = Math.min(1, volume + 0.25);
      let done = false;
      const finish = (ok) => { if (!done) { done = true; resolve(ok); } };
      utter.onend = () => finish(true);
      utter.onerror = () => finish(false);
      // Filet de sécurité : certaines voix Android ne déclenchent
      // jamais onend ; on borne l'attente selon la longueur du texte.
      const words = String(text).split(/\s+/).filter(Boolean).length;
      setTimeout(() => finish(true), 2500 + words * 900);
      window.speechSynthesis.speak(utter);
    } catch { resolve(false); }
  });
}

export function stopSpeech() {
  try {
    if (audioSupport().speech) window.speechSynthesis.cancel();
  } catch { /* ignore */ }
}

/* ---------- Lecture d'un stimulus (suite d'étapes) ----------
   Étapes : {type:'tone'|'noise'|'synth'|'speech'|'pause', ...,
   gapAfterMs}. Lecture séquentielle, annulable via stopAll().
   onStep(index, step, elapsedMs) permet à l'interface de suivre
   (détection en temps réel) sans afficher le stimulus. */
export async function playStimulus(steps, { onStep = null } = {}) {
  const token = ++playToken;
  ensureContext();
  const startedAt = Date.now();
  const list = Array.isArray(steps) ? steps : [];
  for (let i = 0; i < list.length; i += 1) {
    if (token !== playToken) return { completed: false, durationMs: Date.now() - startedAt };
    const step = list[i];
    if (onStep) {
      try { onStep(i, step, Date.now() - startedAt); } catch { /* affichage seulement */ }
    }
    if (step.type === 'tone') {
      await toneAt(step);
    } else if (step.type === 'noise') {
      await noiseAt(step);
    } else if (step.type === 'synth') {
      const recipe = SYNTH_RECIPES[step.kind];
      if (recipe) await recipe(clampPan(step.pan));
      else await toneAt({ freq: 440, durMs: 300, pan: step.pan });
    } else if (step.type === 'speech') {
      await speak(step.text, { rate: step.rate, pitch: step.pitch });
    } else if (step.type === 'pause') {
      await sleep(step.durMs || 300);
    }
    const gap = Number(step.gapAfterMs) || 0;
    if (gap > 0 && token === playToken) await sleep(gap);
  }
  return { completed: token === playToken, durationMs: Date.now() - startedAt };
}

function sleep(ms) {
  return new Promise((resolve) => { setTimeout(resolve, Math.max(0, ms)); });
}

/* Durée estimée d'un stimulus (affichage, fenêtres de réponse). */
export function estimateStimulusMs(steps) {
  let total = 0;
  for (const step of steps || []) {
    if (step.type === 'speech') {
      const words = String(step.text || '').split(/\s+/).filter(Boolean).length;
      total += 500 + words * 480;
    } else if (step.type === 'synth') {
      total += step.durMs || 1200;
    } else {
      total += step.durMs || 300;
    }
    total += Number(step.gapAfterMs) || 0;
  }
  return total;
}

export function stopAll() {
  playToken += 1;
  stopSpeech();
  for (const node of activeNodes) {
    try { node.stop(); } catch { /* déjà arrêté */ }
  }
  activeNodes = [];
}

/* Test sonore de calibration : deux notes douces + une phrase courte.
   Ne démarre que sur geste explicite de l'utilisateur. */
export async function testSound({ withVoice = true } = {}) {
  ensureContext();
  const result = await playStimulus([
    { type: 'tone', freq: 523.25, durMs: 350, gain: 0.4, gapAfterMs: 120 },
    { type: 'tone', freq: 783.99, durMs: 450, gain: 0.4, gapAfterMs: 200 },
  ]);
  let voiceOk = null;
  if (withVoice && audioSupport().speech) {
    voiceOk = await speak('NOETIQ. Le son fonctionne.', { rate: 0.95 });
  }
  return { tonesOk: result.completed, voiceOk, state: audioContextState() };
}

/* Calibration stéréo : gauche, centre, droite (écouteurs requis). */
export async function testStereo() {
  return playStimulus([
    { type: 'tone', freq: 660, durMs: 450, gain: 0.42, pan: -1, gapAfterMs: 350 },
    { type: 'tone', freq: 660, durMs: 450, gain: 0.42, pan: 0, gapAfterMs: 350 },
    { type: 'tone', freq: 660, durMs: 450, gain: 0.42, pan: 1 },
  ]);
}
