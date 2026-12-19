/* Render real game frames headlessly to /tmp/shots/*.png (+ .json text ops).
   Usage: node tools/shots.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { Canvas, decodePNG, encodePNG } = require('./raster');
const ROOT = path.join(__dirname, '..');
const OUT = '/tmp/shots';
fs.mkdirSync(OUT, { recursive: true });

const worldCv = new Canvas(640, 360);
const uiCv = new Canvas(1280, 720);
const body = { classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, appendChild() {}, style: {} };
const els = { world: worldCv, ui: uiCv, boot: null };
const docListeners = {};

class FakeImage {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
  set src(v) {
    this._src = v;
    try {
      const p = path.join(ROOT, v);
      const img = decodePNG(fs.readFileSync(p));
      this.width = img.width; this.height = img.height; this.data = img.data;
      setTimeout(() => this.onload && this.onload(), 0);
    } catch (e) { setTimeout(() => this.onerror && this.onerror(e), 0); }
  }
  get src() { return this._src; }
}

const winListeners = {};
const store = new Map();
const sandbox = {
  console, Math, Date, JSON, Promise, Set, Map, Array, Object, String, Number, Boolean, Error,
  Uint8ClampedArray, Uint8Array, Float32Array, Int32Array, isNaN, parseInt, parseFloat,
  setTimeout, clearTimeout, setInterval, clearInterval,
  document: {
    body,
    documentElement: { classList: body.classList, requestFullscreen: () => Promise.resolve() },
    getElementById: (id) => els[id] || null,
    createElement: (t) => (t === 'canvas' ? new Canvas(1, 1) : { style: {}, classList: body.classList, appendChild() {}, addEventListener() {}, getContext: () => null }),
    addEventListener: (t, fn) => { (docListeners[t] || (docListeners[t] = [])).push(fn); },
    removeEventListener() {},
    fonts: { add() {}, ready: Promise.resolve() },
    fullscreenElement: null,
    exitFullscreen: () => Promise.resolve()
  },
  Image: FakeImage,
  FontFace: class { constructor(f) { this.family = f; } load() { return Promise.resolve(this); } },
  AudioContext: class {
    constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = 44100; this.destination = {}; }
    createGain() { return node(); } createOscillator() { return node(); } createBiquadFilter() { return node(); }
    createBufferSource() { return node(); }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len), length: len }; }
    resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); } close() { return Promise.resolve(); }
  },
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  performance: { now: () => Date.now() },
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => {},
  navigator: { getGamepads: () => [] },
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  addEventListener: (t, fn) => { (winListeners[t] || (winListeners[t] = [])).push(fn); },
  removeEventListener: () => {},
  dispatchEvent: () => true,
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
};
function node() {
  return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} }, frequency: { value: 440, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, detune: { value: 0 }, Q: { value: 1 }, playbackRate: { value: 1 }, connect() { return this; }, disconnect() {}, start() {}, stop() {} };
}
sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.self = sandbox;
vm.createContext(sandbox);

for (const f of ['js/core.js', 'js/audio.js', 'js/atlas.js', 'js/particles.js', 'js/level.js', 'js/levels.js', 'js/entities.js', 'js/game.js', 'js/ui.js', 'js/main.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
}
vm.runInContext(';globalThis.__X = {App, UI, Game, Input, Settings, SaveData, Stage, Sound, LEVELS, levelById, Ach};', sandbox);
const X = sandbox.__X;

function key(code, type) {
  const ev = { code, key: code, repeat: false, preventDefault() {}, stopPropagation() {} };
  for (const fn of winListeners[type || 'keydown'] || []) fn(ev);
}

let shotIndex = 0;
function shot(name, opts) {
  const w = worldCv, u = uiCv;
  if (typeof shot !== 'function') return;
  const texts = [];
  for (const t of (w._c ? w._c.texts : [])) texts.push(Object.assign({ canvas: 'world' }, t));
  for (const t of (u._c ? u._c.texts : [])) texts.push(Object.assign({ canvas: 'ui' }, t));
  const file = path.join(OUT, name + '.png');
  fs.writeFileSync(file, encodePNG(w.width, w.height, w.data));
  fs.writeFileSync(path.join(OUT, name + '-ui.png'), encodePNG(u.width, u.height, u.data));
  fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify(texts, null, 0));
  shotIndex++;
  clearAll();
  return file;
}

const dt = 1 / 60;
let t = 1000;
function frames(n) {
  for (let i = 0; i < n; i++) {
    t += 1000 / 60;
    try { X.App.update(dt); } catch (e) { console.error('update', e.message); }
    try { X.App.draw(); } catch (e) { console.error('draw', e.message); }
  }
}
function clearAll() { if (worldCv._c) worldCv._c.texts = []; if (uiCv._c) uiCv._c.texts = []; }

(async function () {
  await new Promise((r) => setTimeout(r, 50));
  for (const fn of winListeners['DOMContentLoaded'] || []) fn({});
  await new Promise((r) => setTimeout(r, 80));
  await new Promise((r) => setTimeout(r, 400));
  console.log('booted, screen=', X.UI.screen);

  // --- title
  X.UI.openScreen('title');
  frames(40); clearAll(); frames(1);
  shot('01-title');

  // --- level select
  X.UI.openScreen('levelselect');
  frames(20); clearAll(); frames(1);
  shot('02-levelselect');

  // --- settings
  X.UI.openScreen('settings');
  frames(10); clearAll(); frames(1);
  shot('03-settings');

  // --- achievements
  X.UI.openScreen('achievements');
  frames(10); clearAll(); frames(1);
  shot('04-achievements');

  // --- controls / about
  X.UI.openScreen('controls');
  frames(6); clearAll(); frames(1);
  shot('05-controls');
  X.UI.openScreen('about');
  frames(6); clearAll(); frames(1);
  shot('06-about');

  // --- intro
  X.UI.openScreen('intro');
  frames(90); clearAll(); frames(1);
  shot('07-intro');

  // --- gameplay
  const play = (id, framesN, moves) => {
    X.UI.screen = null;
    X.App.scene = 'play';
    X.Game.start(id);
    clearAll();
    frames(5);
    for (const m of moves || []) {
      if (m.down) key(m.down, 'keydown');
      if (m.up) key(m.up, 'keyup');
      frames(m.n || 30);
    }
    clearAll();
    frames(2);
    return shot('play-' + id);
  };
  play('w1l1', 0, [{ down: 'ArrowRight', n: 120 }]);
  play('w1l2', 0, [{ down: 'ArrowRight', n: 140 }, { down: 'Space', n: 8 }, { up: 'Space', n: 60 }]);
  play('w1l3', 0, [{ down: 'ArrowRight', n: 90 }, { down: 'Space', n: 6 }, { up: 'Space', n: 40 }]);
  play('w2l1', 0, [{ down: 'ArrowRight', n: 150 }]);
  play('w2l2', 0, [{ down: 'ArrowRight', n: 110 }]);
  play('w2l3', 0, [{ down: 'ArrowRight', n: 120 }]);
  play('w3l1', 0, [{ down: 'ArrowRight', n: 100 }]);
  play('w3l2', 0, [{ down: 'ArrowRight', n: 130 }]);
  play('w3l3', 0, [{ down: 'ArrowRight', n: 110 }]);
  play('boss', 0, [{ down: 'ArrowRight', n: 120 }]);
  play('x1', 0, [{ down: 'ArrowRight', n: 100 }]);

  // --- pause
  key('Escape', 'keydown'); frames(3); key('Escape', 'keyup'); frames(3);
  X.UI.openPause(); frames(6);
  clearAll(); frames(2);
  shot('08-pause');

  // --- complete
  X.UI.screen = null;
  X.App.scene = 'play';
  X.Game.start('w2l1');
  frames(4);
  X.UI.openLevelComplete({
    def: X.levelById('w2l1'), time: 83.4, coins: 48, gems: 3, gemsTotal: 3, deaths: 2, kills: 9,
    isBoss: false, next: X.levelById('w2l2')
  });
  clearAll(); frames(4);
  shot('09-complete');

  // --- victory
  X.UI.screen = 'victory';
  clearAll(); frames(6);
  shot('10-victory');

  console.log('shots written:', shotIndex);
  process.exit(0);
})();
