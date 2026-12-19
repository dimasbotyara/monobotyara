/* Headless smoke test: fakes a DOM + 2D canvas, boots the real engine and
   plays every level with a dumb bot. Catches runtime exceptions that
   `node --check` cannot. Usage: node tools/smoke.js [levelId] */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');

function make2D(canvas) {
  const state = {
    globalAlpha: 1, lineWidth: 1, font: '10px sans-serif', fillStyle: '#fff', strokeStyle: '#fff',
    textAlign: 'left', textBaseline: 'alphabetic', globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: true, lineCap: 'butt', lineJoin: 'miter', filter: 'none',
    shadowBlur: 0, shadowColor: '#000', miterLimit: 10, direction: 'ltr'
  };
  const noop = () => {};
  const api = {
    canvas,
    measureText: (s) => ({ width: String(s == null ? '' : s).length * 6 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => ({}),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w * h * 4) | 0)), width: w, height: h }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w * h * 4) | 0)), width: w, height: h }),
    isPointInPath: () => false
  };
  return new Proxy(api, {
    get(t, p) {
      if (p in t) return t[p];
      if (p in state) return state[p];
      return noop;
    },
    set(t, p, v) { state[p] = v; return true; },
    has() { return true; }
  });
}

function makeEl(tag) {
  const el = {
    tagName: (tag || 'div').toUpperCase(),
    id: '', className: '', textContent: '', innerHTML: '', value: '',
    style: {}, dataset: {},
    width: 640, height: 360,
    children: [],
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      toggle(c, on) { if (on === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } else if (on) this._s.add(c); else this._s.delete(c); },
      contains(c) { return this._s.has(c); }
    },
    getContext() { if (!this._ctx) this._ctx = make2D(this); return this._ctx; },
    addEventListener(t, fn) { (this._l || (this._l = {})); (this._l[t] || (this._l[t] = [])).push(fn); },
    removeEventListener() {},
    dispatch(t, ev) { for (const fn of (this._l && this._l[t]) || []) fn(ev || {}); },
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); },
    remove() {},
    focus() {},
    setAttribute() {}, getAttribute() { return null; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }; },
    requestFullscreen() { return Promise.resolve(); },
    releasePointerCapture() {}
  };
  return el;
}

const els = {};
const body = makeEl('body');
const documentEl = makeEl('html');
const docListeners = {};
const document = {
  body, documentElement: documentEl,
  getElementById(id) { return els[id] || null; },
  createElement(tag) { return makeEl(tag); },
  addEventListener(t, fn) { (docListeners[t] || (docListeners[t] = [])).push(fn); },
  removeEventListener() {},
  dispatch(t, ev) { for (const fn of docListeners[t] || []) fn(ev || {}); },
  fonts: { add() {}, ready: Promise.resolve() },
  fullscreenElement: null,
  exitFullscreen() { return Promise.resolve(); },
  pointerLockElement: null
};
documentEl.requestFullscreen = () => Promise.resolve();

['boot', 'bootFill', 'bootText', 'rotate', 'stage', 'ui', 'world'].forEach((id) => {
  const el = makeEl(id === 'world' || id === 'ui' ? 'canvas' : 'div');
  el.id = id;
  els[id] = el;
});

const winListeners = {};
let rafQueue = [];
const store = new Map();

class FakeImage {
  constructor() { this.width = 320; this.height = 320; this.naturalWidth = 320; this.naturalHeight = 320; this.onload = null; this.onerror = null; }
  set src(v) { this._src = v; setTimeout(() => { if (this.onload) this.onload(); }, 0); }
  get src() { return this._src; }
  decode() { return Promise.resolve(); }
}
class FakeFontFace {
  constructor(family) { this.family = family; this.status = 'unloaded'; }
  load() { this.status = 'loaded'; return Promise.resolve(this); }
}
class FakeAudioNode {
  constructor() { this.gain = { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} }; this.frequency = { value: 440, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }; this.detune = { value: 0 }; this.Q = { value: 1 }; this.type = 'sine'; this.buffer = null; this.loop = false; this.playbackRate = { value: 1 }; }
  connect() { return this; } disconnect() {} start() {} stop() {} setPeriodicWave() {}
}
class FakeAudioContext {
  constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = 44100; this.destination = new FakeAudioNode(); }
  createGain() { return new FakeAudioNode(); }
  createOscillator() { return new FakeAudioNode(); }
  createBiquadFilter() { return new FakeAudioNode(); }
  createBufferSource() { return new FakeAudioNode(); }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len), length: len, numberOfChannels: ch }; }
  createDynamicsCompressor() { return new FakeAudioNode(); }
  createDelay() { return new FakeAudioNode(); }
  createStereoPanner() { return new FakeAudioNode(); }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

const sandbox = {
  console, Math, Date, JSON, Promise, Set, Map, Array, Object, String, Number, Boolean, Error,
  Uint8ClampedArray, Uint8Array, Float32Array, Int32Array, isNaN, parseInt, parseFloat,
  setTimeout, clearTimeout, setInterval, clearInterval, Date,
  document,
  Image: FakeImage,
  FontFace: FakeFontFace,
  AudioContext: FakeAudioContext,
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  },
  performance: { now: () => Date.now() },
  requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
  cancelAnimationFrame: () => {},
  navigator: { getGamepads: () => [], userAgent: 'node-smoke', maxTouchPoints: 0 },
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  addEventListener: (t, fn) => { (winListeners[t] || (winListeners[t] = [])).push(fn); },
  removeEventListener: () => {},
  dispatchEvent: () => true,
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;
vm.createContext(sandbox);

const FILES = ['js/core.js', 'js/audio.js', 'js/atlas.js', 'js/particles.js', 'js/level.js',
  'js/levels.js', 'js/entities.js', 'js/game.js', 'js/ui.js', 'js/main.js'];

const errors = [];
function guard(label, fn) {
  try { fn(); return true; } catch (e) {
    errors.push(`${label}: ${e && e.message}\n${(e && e.stack || '').split('\n').slice(0, 6).join('\n')}`);
    return false;
  }
}

for (const f of FILES) {
  try {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
  } catch (e) {
    console.error(`LOAD FAIL ${f}: ${e.message}`);
    process.exit(2);
  }
}

function key(code, type = 'keydown') {
  const ev = { code, key: code, repeat: false, preventDefault() {}, stopPropagation() {} };
  for (const fn of winListeners[type] || []) fn(ev);
}

(async function run() {
  // boot
  vm.runInContext(';globalThis.__X = {App, UI, Game, Input, Settings, SaveData, Stage, Sound, LEVELS, levelById, Ach};', sandbox);
  const X = sandbox.__X;
  for (const fn of winListeners['DOMContentLoaded'] || []) guard('DOMContentLoaded', () => fn({}));
  await new Promise((r) => setTimeout(r, 60));
  await new Promise((r) => setTimeout(r, 400));

  console.log('scene after boot:', X.App.scene, 'ui screen:', X.UI.screen);

  let t = 1000;
  const step = (n = 1, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) {
      t += dt * 1000;
      guard('update', () => X.App.update(dt));
      guard('draw', () => X.App.draw());
    }
  };

  // title screen frames
  step(30);
  // navigate menus
  for (const code of ['Enter', 'ArrowDown', 'ArrowDown', 'Enter', 'Escape', 'ArrowLeft', 'ArrowLeft', 'Escape', 'Enter']) {
    guard('key ' + code, () => { key(code); step(3); key(code, 'keyup'); step(2); });
  }
  // every UI screen
  for (const s of ['title', 'levelselect', 'achievements', 'settings', 'controls', 'about', 'victory']) {
    guard('screen ' + s, () => { X.UI.openScreen(s); step(6); });
  }
  X.UI.screen = null;

  // play all levels
  const ids = X.LEVELS.map((l) => l.id).filter((id) => !process.argv[2] || id === process.argv[2]);
  for (const id of ids) {
    const ok = guard('start ' + id, () => {
      X.App.scene = 'play';
      X.UI.screen = null;
      X.Game.start(id);
    });
    if (!ok) continue;
    let maxX = 0, deaths = 0, prevDeaths = X.SaveData.data.deaths || 0;
    const frames = id === 'boss' ? 2400 : 1800;
    let jumpTimer = 0;
    for (let f = 0; f < frames; f++) {
      if (f % 400 === 0) { key('KeyR'); }
      t += 1000 / 60;
      const p = X.Game.player;
      if (p) maxX = Math.max(maxX, p.x);
      // bot input: hold right, tap jump, occasional dash
      if (!X.Input.keys.has('ArrowRight')) key('ArrowRight');
      jumpTimer++;
      if (jumpTimer % 34 === 0) { key('Space'); }
      if (jumpTimer % 34 === 6) { key('Space', 'keyup'); }
      if (jumpTimer % 97 === 0) { key('ShiftLeft'); }
      if (jumpTimer % 97 === 8) { key('ShiftLeft', 'keyup'); }
      guard('frame ' + id + '@' + f, () => { X.App.update(1 / 60); X.App.draw(); });
      if (errors.length > 12) break;
    }
    const p2 = X.Game.player;
    console.log(`  ${id.padEnd(6)} frames ok, maxX=${Math.round(maxX)}, player=${p2 ? Math.round(p2.x) + ',' + Math.round(p2.y) : 'none'}, state=${X.Game.state}, deaths=${(X.SaveData.data.deaths || 0) - prevDeaths}`);
    // pause screen + complete screen
    guard('pause ' + id, () => { key('Escape'); step(4); X.UI.openScreen('pause'); step(4); X.UI.screen = null; });
    guard('complete ' + id, () => { X.UI.openLevelComplete({ def: X.levelById(id), time: 61.2, coins: 10, gems: 2, gemsTotal: 3, deaths: 0, kills: 4, isBoss: id === 'boss', next: X.levelById('w2l1') }); step(6); X.UI.screen = null; });
  }

  console.log('\nviews:', rafQueue.length);
  if (errors.length) {
    console.log(`\nRUNTIME ERRORS (${errors.length}):`);
    for (const e of errors.slice(0, 12)) console.log(' - ' + e + '\n');
    process.exit(1);
  }
  console.log('\nsmoke: OK, no runtime errors');
  process.exit(0);
})();
