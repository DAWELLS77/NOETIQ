// Chronomètres : compte à rebours total et par question.
// Se met en pause quand l'onglet est masqué (visibilitychange).

export class Countdown {
  constructor(totalSeconds, onTick, onExpire) {
    this.remainingMs = Math.max(0, totalSeconds * 1000);
    this.onTick = onTick;
    this.onExpire = onExpire;
    this.interval = null;
    this.lastStamp = null;
    this.expired = false;
    this._onVisibility = () => {
      if (document.hidden) this._pauseClock();
      else this._resumeClock();
    };
  }

  start() {
    if (this.interval || this.expired) return;
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this._onVisibility);
    if (typeof document === 'undefined' || !document.hidden) this._resumeClock();
    this._emit();
  }

  _resumeClock() {
    if (this.interval || this.expired) return;
    this.lastStamp = performance.now();
    this.interval = setInterval(() => this._step(), 200);
  }

  _pauseClock() {
    this._step();
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
    this.lastStamp = null;
  }

  _step() {
    if (this.lastStamp === null) return;
    const now = performance.now();
    this.remainingMs -= now - this.lastStamp;
    this.lastStamp = now;
    if (this.remainingMs <= 0) {
      this.remainingMs = 0;
      this._emit();
      this.stop();
      if (!this.expired) {
        this.expired = true;
        if (this.onExpire) this.onExpire();
      }
      return;
    }
    this._emit();
  }

  _emit() {
    if (this.onTick) this.onTick(this.remainingSeconds());
  }

  remainingSeconds() {
    return Math.ceil(this.remainingMs / 1000);
  }

  setRemainingSeconds(s) {
    this.remainingMs = Math.max(0, s * 1000);
    this._emit();
  }

  pause() { this._pauseClock(); }

  resume() {
    if (!this.expired && (typeof document === 'undefined' || !document.hidden)) this._resumeClock();
  }

  stop() {
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
    this.lastStamp = null;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this._onVisibility);
  }
}

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function formatDuration(ms) {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1).replace('.', ',')} s`;
  return formatClock(s);
}
