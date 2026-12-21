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
export const AUDIO_ENGINE_VERSION = 'v24';

let ctx = null; // AudioContext UNIQUE, réutilisé pour toute la session
let master = null;
let volume = VOLUME_DEFAULT;
let playToken = 0; // incrémenté à chaque arrêt : annule les lectures en cours
let activeNodes = [];
let voicesCache = []; // voix SpeechSynthesis (chargement asynchrone Android)
let voicesListenerBound = false;
let lastCancelAt = 0; // dernier cancel() : un speak() trop proche peut être avalé
let lastSpeechDetail = null; // dernier résultat vocal (diagnostic UI)
let lastAudioError = null; // dernière erreur technique (diagnostic UI)
const diagLog = []; // journal borné, affiché dans le diagnostic intégré

function diag(event, detail = '') {
  diagLog.push({ at: new Date().toISOString(), event,
    detail: String(detail).slice(0, 180) });
  if (diagLog.length > 40) diagLog.shift();
}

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
    try {
      ctx = new AudioCtor();
    } catch (error) {
      lastAudioError = `audiocontext-create:${error?.message || error}`;
      diag('context-create-error', lastAudioError);
      return null;
    }
    diag('context-created', ctx.state);
    if (typeof ctx.addEventListener === 'function') {
      ctx.addEventListener('statechange', () => {
        diag('context-state', ctx.state);
      });
    }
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
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
    ctx.resume().catch((error) => {
      diag('context-resume-error', error?.message || error);
    });
  }
  return ctx;
}

/* Attend (brièvement) que le contexte unique tourne réellement.
   Sans cela, un contexte suspendu fige currentTime : les sons sont
   programmés mais jamais joués, et onended ne vient jamais. */
async function ensureContextReady(timeoutMs = 800) {
  const c = ensureContext();
  if (!c) return false;
  if (c.state === 'running') return true;
  try {
    await Promise.race([
      c.resume().catch(() => { /* geste requis */ }),
      sleep(timeoutMs),
    ]);
  } catch { /* ignore */ }
  return c.state === 'running';
}

/* À appeler de façon SYNCHRONE dans un handler de clic/toucher.
   Crée/reprend le contexte unique et débloque la sortie par un
   buffer silencieux Web Audio.

   IMPORTANT (v24, retour terrain Galaxy A15) : ne JAMAIS amorcer
   SpeechSynthesis avec une utterance silencieuse (« . », volume 0).
   Sur Android, cette utterance peut rester coincée dans la file
   vocale : synth.speaking reste vrai, les vrais stimuli sont mis en
   file derrière elle et ne sont jamais prononcés — exercices
   silencieux alors que le test sonore (sans amorçage) fonctionne.
   Le paramètre primeSpeech est conservé pour compatibilité mais
   ignoré. À la place, toute file vocale préexistante au moment d'un
   geste est considérée comme périmée (nos lectures sont
   séquentielles) et vidée, pour repartir d'un moteur propre. */
export function unlockAudio({ primeSpeech = false } = {}) {
  void primeSpeech;
  const c = ensureContext();
  bindVoicesListener();
  refreshVoices();
  clearSpeechQueue('unlock');
  if (c && master) {
    try {
      const src = c.createBufferSource();
      src.buffer = c.createBuffer(1, 1, c.sampleRate);
      src.connect(master);
      src.start();
    } catch (error) {
      diag('unlock-buffer-error', error?.message || error);
    }
  }
  diag('unlock', `ctx=${audioContextState()} voix=${voicesCache.length}`);
  return { contextState: audioContextState(), speech: speechStatus() };
}

/* Vide une file vocale périmée/coincée. Nos lectures sont strictement
   séquentielles : si le moteur parle, attend ou est en pause alors
   qu'aucune lecture NOETIQ n'est en cours, c'est un reste coincé
   (amorçage, utterance jamais terminée…) qui bloquerait la suite. */
export function clearSpeechQueue(reason = 'manual') {
  const synth = speechSynth();
  if (!synth) return false;
  try {
    if (synth.speaking || synth.pending || synth.paused) {
      diag('speech-queue-cleared',
        `${reason} speaking=${synth.speaking} pending=${synth.pending} paused=${synth.paused}`);
      synth.cancel();
      lastCancelAt = Date.now();
      try { synth.resume(); } catch { /* ignore */ }
      return true;
    }
  } catch (error) {
    diag('speech-clear-error', error?.message || error);
  }
  return false;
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
  return new Promise((resolveRaw) => {
    let settled = false;
    const resolve = (ok) => {
      if (!settled) { settled = true; clearTimeout(timer); resolveRaw(ok); }
    };
    // Filet de sécurité : contexte suspendu = onended jamais appelé.
    // On résout false (échec signalé) au lieu de bloquer l'exercice.
    const timer = setTimeout(() => resolve(false),
      Math.max(0, delayMs) + durMs + 1800);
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
  return new Promise((resolveRaw) => {
    let settled = false;
    const resolve = (ok) => {
      if (!settled) { settled = true; clearTimeout(timer); resolveRaw(ok); }
    };
    const timer = setTimeout(() => resolve(false),
      Math.max(0, delayMs) + durMs + 1800);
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

function speechSynth() {
  return audioSupport().speech ? window.speechSynthesis : null;
}

/* Sur Android Chrome, getVoices() renvoie souvent une liste vide au
   premier appel : les voix arrivent de façon asynchrone via
   l'événement voiceschanged. Sans écoute de cet événement, on
   conclut à tort « aucune voix française » et on prononce avec une
   langue que le moteur ne sait pas servir : échec silencieux. */
export function refreshVoices() {
  const synth = speechSynth();
  if (!synth) { voicesCache = []; return voicesCache; }
  try { voicesCache = synth.getVoices() || []; } catch { voicesCache = []; }
  return voicesCache;
}

function bindVoicesListener() {
  if (voicesListenerBound) return;
  const synth = speechSynth();
  if (!synth || typeof synth.addEventListener !== 'function') return;
  voicesListenerBound = true;
  synth.addEventListener('voiceschanged', () => { refreshVoices(); });
  refreshVoices();
}
bindVoicesListener();

/* Attend brièvement les voix si la liste est encore vide, avant de
   conclure qu'aucune voix française n'existe. À appeler depuis un
   écran de préparation (pas juste avant un stimulus, pour ne pas
   casser la chaîne du geste utilisateur). */
export function ensureVoices(timeoutMs = 900) {
  bindVoicesListener();
  if (refreshVoices().length) return Promise.resolve(voicesCache);
  const synth = speechSynth();
  if (!synth) return Promise.resolve(voicesCache);
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearInterval(poll);
      if (typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', onChange);
      }
      resolve(refreshVoices());
    };
    const onChange = () => { if (refreshVoices().length) finish(); };
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', onChange);
    }
    const poll = setInterval(() => {
      if (refreshVoices().length) finish();
    }, 100);
    setTimeout(finish, Math.max(0, timeoutMs));
  });
}

export function frenchVoice() {
  if (!speechSynth()) return null;
  const voices = voicesCache.length ? voicesCache : refreshVoices();
  return voices.find((v) => /^fr([-_]|$)/i.test(v.lang || '')) || null;
}

export function speechStatus() {
  const support = audioSupport();
  if (!support.speech) {
    return { available: false, french: false, voiceName: null,
      voiceLang: null, voicesLoaded: false, voiceCount: 0,
      speaking: false, pending: false, paused: false };
  }
  const voice = frenchVoice();
  const synth = speechSynth();
  return {
    available: true,
    french: Boolean(voice),
    voiceName: voice ? voice.name : null,
    voiceLang: voice ? voice.lang : null,
    voicesLoaded: voicesCache.length > 0,
    voiceCount: voicesCache.length,
    speaking: Boolean(synth && synth.speaking),
    pending: Boolean(synth && synth.pending),
    paused: Boolean(synth && synth.paused),
  };
}

/* Une tentative de prononciation. Renvoie un détail honnête :
   { ok, started, cancelled, error, warning, elapsedMs }.

   Règle v24 : un succès exige une preuve de démarrage RÉELLE
   (onstart, ou onend après une durée plausible). synth.speaking ne
   prouve RIEN : sur Android il peut rester vrai pour une utterance
   coincée qui ne prononce rien — c'est exactement le bug terrain
   « écoute terminée » en silence. Sans onstart sous 2,2 s, c'est un
   échec signalé, et speak() vide la file puis réessaie. */
function speakOnce(text, { rate = 0.92, pitch = 1, french = true } = {}) {
  return new Promise((resolve) => {
    const synth = speechSynth();
    if (!synth) {
      resolve({ ok: false, started: false, cancelled: false,
        error: 'unsupported' });
      return;
    }
    let started = false;
    let done = false;
    const t0 = Date.now();
    const timers = [];
    const finish = (detail) => {
      if (done) return;
      done = true;
      timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
      const result = { started, cancelled: false, error: null,
        warning: null, elapsedMs: Date.now() - t0, ...detail };
      diag('speak-result',
        `${JSON.stringify(String(text).slice(0, 40))} ok=${result.ok} `
        + `started=${result.started} err=${result.error || '-'} `
        + `warn=${result.warning || '-'} ${result.elapsedMs}ms`);
      resolve(result);
    };
    try {
      const utter = new window.SpeechSynthesisUtterance(String(text));
      if (french) {
        utter.lang = 'fr-FR';
        const voice = frenchVoice();
        if (voice) utter.voice = voice;
      }
      utter.rate = Math.min(1.4, Math.max(0.5, Number(rate) || 0.92));
      utter.pitch = Math.min(1.6, Math.max(0.5, Number(pitch) || 1));
      // Volume vocal toujours maximal : le volume média du téléphone
      // et le curseur NOETIQ (sons Web Audio) ne doivent pas rendre
      // la voix inaudible.
      utter.volume = 1;
      utter.onstart = () => {
        started = true;
        diag('speak-start', String(text).slice(0, 40));
      };
      utter.onend = () => {
        const elapsed = Date.now() - t0;
        if (!started && elapsed < 180) {
          // Terminé instantanément sans démarrage : rien n'a été dit.
          finish({ ok: false, error: 'ended-without-start' });
        } else {
          finish({ ok: true, started: started || elapsed >= 180,
            warning: started ? null : 'end-without-start-event' });
        }
      };
      utter.onerror = (event) => {
        const error = (event && event.error) || 'error';
        diag('speak-error', error);
        if (error === 'interrupted' || error === 'canceled'
          || error === 'cancelled') {
          finish({ ok: false, cancelled: true, error });
        } else {
          finish({ ok: false, error });
        }
      };
      const words = String(text).split(/\s+/).filter(Boolean).length;
      // Non-démarrage : pas d'onstart sous 2,2 s = échec, même si
      // synth.speaking/pending sont vrais (file coincée possible).
      timers.push(setTimeout(() => {
        if (started || done) return;
        finish({ ok: false,
          error: synth.pending ? 'stuck-queue'
            : synth.speaking ? 'speaking-without-start' : 'no-start' });
      }, 2200));
      // Démarré mais onend jamais reçu (bug Android connu) : borne
      // l'attente, vide la file pour décoincer la suite, et signale
      // un avertissement au lieu de bloquer l'exercice.
      timers.push(setTimeout(() => {
        if (done) return;
        if (started) {
          clearSpeechQueue('end-timeout');
          finish({ ok: true, started: true, warning: 'end-timeout' });
        } else {
          finish({ ok: false, error: 'no-start' });
        }
      }, 3500 + words * 1100));
      // Moteur qui se met en pause tout seul (bug Chrome) : relance.
      timers.push(setInterval(() => {
        try { if (synth.paused) synth.resume(); } catch { /* ignore */ }
      }, 1000));
      const doSpeak = () => {
        if (done) return;
        try {
          if (synth.paused) synth.resume();
          diag('speak-call',
            `${JSON.stringify(String(text).slice(0, 40))} french=${french} `
            + `voix=${voicesCache.length} speaking=${synth.speaking} `
            + `pending=${synth.pending} paused=${synth.paused}`);
          synth.speak(utter);
        } catch (error) {
          finish({ ok: false,
            error: `exception:${error?.message || error}` });
        }
      };
      const sinceCancel = Date.now() - lastCancelAt;
      if (lastCancelAt && sinceCancel < 300) {
        timers.push(setTimeout(doSpeak, 300 - sinceCancel));
      } else {
        doSpeak();
      }
    } catch (error) {
      finish({ ok: false, error: `exception:${error?.message || error}` });
    }
  });
}

/* Prononce un texte en français, file vocale propre à l'entrée et
   à la sortie. Si la tentative française échoue AVANT tout
   démarrage, on vide la file, on attend un court instant, puis on
   réessaie une fois avec la voix par défaut sans forcer le
   français : mieux vaut une prononciation imparfaite audible qu'un
   silence total. Si la parole a démarré, on ne réessaie jamais
   (pas de double exposition au stimulus en évaluation).
   Renvoie { ok, started, cancelled, error, warning, retried }. */
export async function speak(text, options = {}) {
  bindVoicesListener();
  refreshVoices();
  if (clearSpeechQueue('speak-entry')) await sleep(300);
  const first = await speakOnce(text, { ...options, french: true });
  if (first.ok || first.cancelled || first.started) {
    lastSpeechDetail = { ...first, retried: false, text: String(text).slice(0, 60) };
    if (!first.ok) lastAudioError = first.error;
    return lastSpeechDetail;
  }
  clearSpeechQueue('speak-retry');
  await sleep(350);
  const second = await speakOnce(text, { ...options, french: false });
  if (!second.ok && !second.cancelled) clearSpeechQueue('speak-failed');
  lastSpeechDetail = { ...second, retried: true,
    firstError: first.error, text: String(text).slice(0, 60) };
  if (!second.ok) lastAudioError = second.error;
  return lastSpeechDetail;
}

export function stopSpeech() {
  clearSpeechQueue('stop');
}

/* ---------- Lecture d'un stimulus (suite d'étapes) ----------
   Étapes : {type:'tone'|'noise'|'synth'|'speech'|'pause', ...,
   gapAfterMs}. Lecture séquentielle, annulable via stopAll().
   onStep(index, step, elapsedMs) permet à l'interface de suivre
   (détection en temps réel) sans afficher le stimulus.
   Renvoie { completed, ok, failures, durationMs } : chaque échec
   technique (voix non démarrée, contexte audio suspendu, son jamais
   terminé) est rapporté honnêtement à l'interface au lieu d'être
   masqué en « écoute terminée » silencieuse. */
export async function playStimulus(steps, { onStep = null } = {}) {
  const token = ++playToken;
  ensureContext();
  const startedAt = Date.now();
  const list = Array.isArray(steps) ? steps : [];
  const failures = [];
  if (!list.length) {
    failures.push({ index: -1, type: 'empty', error: 'empty-stimulus' });
    lastAudioError = 'empty-stimulus';
    diag('play-empty', 'stimulus vide');
    return { completed: true, ok: false, failures, durationMs: 0 };
  }
  diag('play-start', `${list.length} étape(s) ctx=${audioContextState()}`);
  for (let i = 0; i < list.length; i += 1) {
    if (token !== playToken) {
      return { completed: false, ok: false, failures,
        durationMs: Date.now() - startedAt };
    }
    const step = list[i];
    try {
    if (onStep) {
      try { onStep(i, step, Date.now() - startedAt); } catch { /* affichage seulement */ }
    }
    if (step.type === 'tone' || step.type === 'noise'
      || step.type === 'synth') {
      // Contexte suspendu = sons programmés mais jamais entendus.
      if (audioContextState() !== 'running'
        && !(await ensureContextReady())) {
        failures.push({ index: i, type: step.type,
          error: `context-${audioContextState()}` });
        break;
      }
      let played = false;
      if (step.type === 'tone') {
        played = await toneAt(step);
      } else if (step.type === 'noise') {
        played = await noiseAt(step);
      } else {
        const recipe = SYNTH_RECIPES[step.kind];
        if (recipe) {
          const results = await Promise.allSettled(
            [recipe(clampPan(step.pan))]);
          const flat = results[0].status === 'fulfilled'
            ? [results[0].value].flat(Infinity) : [false];
          played = !flat.includes(false);
        } else {
          played = await toneAt({ freq: 440, durMs: 300, pan: step.pan });
        }
      }
      if (!played && token === playToken) {
        failures.push({ index: i, type: step.type, error: 'tone-timeout' });
        break;
      }
    } else if (step.type === 'speech') {
      const detail = await speak(step.text,
        { rate: step.rate, pitch: step.pitch });
      if (detail.cancelled || token !== playToken) {
        return { completed: false, ok: false, failures,
          durationMs: Date.now() - startedAt };
      }
      if (!detail.ok) {
        failures.push({ index: i, type: 'speech',
          error: detail.error || 'speech-failed' });
        // Voix en échec : les étapes suivantes échoueraient aussi.
        // On s'arrête pour laisser l'interface proposer un réessai
        // depuis un geste direct, sans consommer la réécoute.
        break;
      }
    } else if (step.type === 'pause') {
      await sleep(step.durMs || 300);
    }
    const gap = Number(step.gapAfterMs) || 0;
    if (gap > 0 && token === playToken) await sleep(gap);
    } catch (error) {
      // Aucune exception ne doit laisser l'exercice figé en silence.
      const message = `exception:${error?.message || error}`;
      failures.push({ index: i, type: step?.type || 'unknown',
        error: message });
      lastAudioError = message;
      diag('play-exception', message);
      break;
    }
  }
  const completed = token === playToken;
  return { completed, ok: completed && failures.length === 0, failures,
    durationMs: Date.now() - startedAt };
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

/* Test sonore de calibration : phrase vocale D'ABORD (au plus près
   du geste utilisateur, sans aucun await avant — attendre les voix
   ou jouer les notes d'abord éloigne le speak() du geste et peut
   le faire bloquer sur Android), puis deux notes Web Audio.
   Le résultat distingue voix et notes, avec diagnostic complet. */
export async function testSound({ withVoice = true } = {}) {
  unlockAudio();
  let voiceOk = null;
  let voiceError = null;
  let voiceWarning = null;
  if (withVoice && audioSupport().speech) {
    const detail = await speak('NOETIQ. Le son fonctionne.', { rate: 0.95 });
    voiceOk = detail.ok;
    voiceError = detail.ok ? null : (detail.error || 'speech-failed');
    voiceWarning = detail.warning || null;
  }
  const result = await playStimulus([
    { type: 'tone', freq: 523.25, durMs: 350, gain: 0.4, gapAfterMs: 120 },
    { type: 'tone', freq: 783.99, durMs: 450, gain: 0.4, gapAfterMs: 200 },
  ]);
  refreshVoices();
  return { tonesOk: result.completed && result.failures.length === 0,
    voiceOk, voiceError, voiceWarning, failures: result.failures,
    speech: speechStatus(), state: audioContextState(),
    diagnostics: audioDiagnostics() };
}

/* Diagnostic intégré, affichable dans l'interface et copiable par
   l'utilisateur : version, état du contexte, volume, voix
   disponibles, état du moteur vocal, dernier résultat et journal.
   C'est ce qui permet de savoir ce qui se passe sur un téléphone
   réel au lieu de deviner. */
export function audioDiagnostics() {
  refreshVoices();
  return {
    version: AUDIO_ENGINE_VERSION,
    contextState: audioContextState(),
    sampleRate: ctx ? ctx.sampleRate : null,
    volume,
    support: audioSupport(),
    speech: speechStatus(),
    voices: voicesCache.slice(0, 16)
      .map((v) => ({ name: v.name, lang: v.lang })),
    lastSpeech: lastSpeechDetail,
    lastError: lastAudioError,
    log: [...diagLog],
  };
}

/* Calibration stéréo : gauche, centre, droite (écouteurs requis). */
export async function testStereo() {
  unlockAudio();
  return playStimulus([
    { type: 'tone', freq: 660, durMs: 450, gain: 0.42, pan: -1, gapAfterMs: 350 },
    { type: 'tone', freq: 660, durMs: 450, gain: 0.42, pan: 0, gapAfterMs: 350 },
    { type: 'tone', freq: 660, durMs: 450, gain: 0.42, pan: 1 },
  ]);
}
