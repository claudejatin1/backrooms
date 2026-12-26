// What you carry. Consumables stack and sit on quick slots; everything can be inspected.
export const ITEMS = {
  flashlight: { n: 'Flashlight', d: 'Heavy aluminium. Three brightness settings. The beam reaches further than you would like some nights.', keep: 1 },
  battery: { n: 'Battery pack', d: 'Swaps into the flashlight for a full charge.', use: 'Load', quick: 1 },
  medkit: { n: 'First-aid tin', d: 'Gauze, tape and something for the pain. Restores 60 health.', use: 'Treat wounds', quick: 1 },
  tea: { n: 'Flask of tea', d: 'Still warm. Nobody knows who fills them. Steadies the mind.', use: 'Drink', quick: 1 },
  flare: { n: 'Hand flare', d: 'Burns red for forty seconds. Things that prefer the dark keep their distance.', use: 'Light and drop', quick: 1 },
  bottle: { n: 'Glass bottle', d: 'Throw it. Whatever is listening will go and look.', use: 'Throw', quick: 1 },
  crowbar: { n: 'Crowbar', d: 'Opens maintenance hatches and anything nailed shut.', keep: 1 },
  fuse: { n: 'Ceramic fuse', d: 'Sixty amp. The lift needs three.', keep: 1 }, crank: { n: 'Brass lift crank', d: 'Fits the governor in a hotel lift. Engraved: PROPERTY OF THE BASEMENT.', keep: 1 },
  key: { n: 'Room key', d: 'A brass tag, worn smooth.', keep: 1 }, card: { n: 'Access card', d: 'The photograph has been scratched out. The name is yours.', keep: 1 },
  receipt: { n: 'Till receipt', d: 'Part of a time is printed on it.', keep: 1 }, disc: { n: 'Etched disc', d: 'Fits a round socket. One of the building\'s marks is cut into it.', keep: 1 }
};
export const QUICK = ['battery', 'medkit', 'tea', 'flare', 'bottle'];
const MAX = { battery: 6, medkit: 3, tea: 3, flare: 4, bottle: 5 };
export class Inventory {
  constructor(g) { this.g = g; this.clear(); }
  clear() { this.c = {}; this.keys = []; this.sel = 0; }
  has(k) { return (this.c[k] || 0) > 0; }
  full(k) { return MAX[k] && (this.c[k] || 0) >= MAX[k]; }
  // tag distinguishes keys, cards and parts from each other
  add(k, tag) { if (this.full(k)) return false; this.c[k] = (this.c[k] || 0) + 1; if (tag !== undefined) this.keys.push({ k, tag }); this.g.ui.hud(); return true; }
  take(k, n = 1) { this.c[k] = Math.max(0, (this.c[k] || 0) - n); if (!this.c[k]) delete this.c[k]; this.g.ui.hud(); }
  hasTag(k, tag) { return this.keys.some((q) => q.k === k && q.tag === tag); }
  takeTag(k, tag) { const i = this.keys.findIndex((q) => q.k === k && q.tag === tag); if (i >= 0) { this.keys.splice(i, 1); this.take(k); return true; } return false; }
  // things that belong to one floor stay behind
  leaveFloor() { for (const k of ['fuse', 'key', 'card', 'crank', 'receipt', 'disc']) delete this.c[k]; this.keys = []; }
  cycle(d) { for (let i = 0; i < QUICK.length; i++) { this.sel = (this.sel + d + QUICK.length) % QUICK.length; if (this.has(QUICK[this.sel])) break; } this.g.ui.hud(); }
  use(k) {
    const g = this.g, s = g.surv; if (!this.has(k) || g.player.hidden && k !== 'battery' && k !== 'tea' && k !== 'medkit') return false;
    if (k === 'battery') { if (!this.has('flashlight')) { g.ui.toast('Nothing to put it in yet.'); return false; } if (g.light.battery > 92) { g.ui.toast('The flashlight is still fresh.'); return false; } this.take(k); g.light.reload(); return true; }
    if (k === 'medkit') { if (s.health > 96) { g.ui.toast('You are not hurt.'); return false; } this.take(k); s.health = Math.min(100, s.health + 60); s.hurt = 0; g.audio.play('bandage', { vol: 0.8 }); g.ui.toast('Wounds dressed.'); return true; }
    if (k === 'tea') { if (s.sanity > 97) { g.ui.toast('Your hands are steady enough.'); return false; } this.take(k); s.sane(48); g.audio.play('drink', { vol: 0.7 }); g.ui.toast('The noise in your head recedes.'); return true; }
    if (k === 'flare') { this.take(k); g.fx.flare(); return true; }
    if (k === 'bottle') { this.take(k); g.fx.throwBottle(); return true; } return false;
  }
  useSelected() { const k = QUICK[this.sel]; if (this.has(k)) return this.use(k); this.cycle(1); if (this.has(QUICK[this.sel])) this.g.ui.toast(ITEMS[QUICK[this.sel]].n + ' selected'); }
  drop(k) { if (!this.has(k) || ITEMS[k]?.keep) return; const g = this.g, p = g.player; this.take(k); g.items.spawn({ id: 'x' + Date.now(), kind: k, x: p.x - Math.sin(p.yaw) * 0.7, y: 0, z: p.z - Math.cos(p.yaw) * 0.7, rot: p.yaw, dropped: true }); g.audio.play('thud', { vol: 0.25 }); }
  dump() { return { c: this.c, keys: this.keys, sel: this.sel }; } load(d) { if (d) { this.c = { ...d.c }; this.keys = [...(d.keys || [])]; this.sel = d.sel || 0; } }
}
