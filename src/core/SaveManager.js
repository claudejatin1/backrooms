// Progress in localStorage: one running game plus everything unlocked so far.
const RUN = 'unlet.run.v1', PRO = 'unlet.progress.v1';
export class SaveManager {
  constructor() { this.ok = true; this.progress = { unlocked: 0, done: [], plans: [], notes: [], deaths: 0, time: 0, ended: false, ...(this._r(PRO) || {}) }; }
  _r(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
  _w(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); this.ok = true; } catch { this.ok = false; } return this.ok; }
  run() { const r = this._r(RUN); return r && typeof r.level === 'number' && r.seed ? r : null; }
  saveRun(r) { return this._w(RUN, r); }
  clearRun() { try { localStorage.removeItem(RUN); } catch { /* blocked */ } }
  saveProgress() { return this._w(PRO, this.progress); }
  unlock(l) { if (l > this.progress.unlocked) this.progress.unlocked = l; this.saveProgress(); }
  wipe() { this.clearRun(); this.progress = { unlocked: 0, done: [], plans: [], notes: [], deaths: 0, time: 0, ended: false }; this.saveProgress(); }
}
