'use strict';
/* =========================================================================
   МОНОБОТЯРА — core: utils, settings, save, achievements, fonts, assets, input
   ========================================================================= */
const TS = 16;              // tile size in px
const VIEW_W = 640;         // virtual resolution
const VIEW_H = 360;
const VERSION = '1.0.0';

/* ------------------------------- utils --------------------------------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const TAU = Math.PI * 2;
const deg = (d) => (d * Math.PI) / 180;
const approach = (cur, target, delta) => (cur < target ? Math.min(cur + delta, target) : Math.max(cur - delta, target));
const randRange = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash2 = (x, y) => {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t) => t * t * t;
const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const easeOutElastic = (t) => {
  const c4 = TAU / 3;
  return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
};
const pad2 = (n) => (n < 10 ? '0' + n : '' + n);
function fmtTime(sec) {
  sec = Math.max(0, sec);
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec * 100) % 100);
  return `${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}
function fmtTimeShort(sec) {
  sec = Math.max(0, sec);
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${pad2(s)}`;
}
function fmtNum(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
function wrapText(ctx, text, maxWidth, size, bold) {
  const words = String(text).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    setFont(ctx, size, { bold });
    if (ctx.measureText(test).width > maxWidth && cur) { lines.push(cur); cur = w; }
    else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

/* ------------------------------ fonts ---------------------------------- */
const FONT_DEFS = [
  { id: 'pixeloid', label: 'PIXELOID', family: 'Pixeloid', bold: true, sizeMul: 1.0, note: 'по умолчанию' },
  { id: 'monogram', label: 'MONOGRAM', family: 'Monogram', bold: false, sizeMul: 0.94, note: 'узкий пиксель' },
  { id: 'departure', label: 'DEPARTURE', family: 'DepartureMono', bold: false, sizeMul: 1.12, note: 'терминал' },
  { id: 'sporty', label: 'SPORTY', family: 'Born2bSporty', bold: false, sizeMul: 1.18, note: 'скруглённый' }
];
const FONT_FILES = [
  ['Pixeloid', 'assets/fonts/pixeloid/PixeloidSans.ttf', '400'],
  ['Pixeloid', 'assets/fonts/pixeloid/PixeloidSans-Bold.ttf', '700'],
  ['Monogram', 'assets/fonts/monogram/monogram.ttf', '400'],
  ['DepartureMono', 'assets/fonts/departure-mono/DepartureMono-Regular.otf', '400'],
  ['Born2bSporty', 'assets/fonts/born2bsporty/Born2bSportyV2.ttf', '400']
];

async function loadFonts(onStep) {
  let i = 0;
  for (const [family, url, weight] of FONT_FILES) {
    try {
      const face = new FontFace(family, `url(${url})`, { weight });
      await face.load();
      document.fonts.add(face);
    } catch (e) {
      console.warn('font failed', family, url, e);
    }
    i++;
    if (onStep) onStep(i / FONT_FILES.length);
  }
  try { await document.fonts.ready; } catch (e) { /* ignore */ }
}

/* ------------------------------ text draw ------------------------------ */
function fontDefById(id) { return FONT_DEFS.find((f) => f.id === id) || FONT_DEFS[0]; }
function setFont(ctx, size, opts) {
  opts = opts || {};
  const f = Settings.fontDef();
  const px = Math.max(4, size * f.sizeMul * (opts.scale || 1));
  const weight = opts.bold && f.bold ? '700' : '400';
  ctx.font = `${weight} ${px.toFixed(1)}px "${f.family}", "Pixeloid", monospace`;
  ctx.textBaseline = opts.baseline || 'alphabetic';
}
function textWidth(ctx, str, size, opts) {
  opts = opts || {};
  setFont(ctx, size, opts);
  if (!opts.spacing) return ctx.measureText(str).width;
  let w = 0;
  for (const ch of str) w += ctx.measureText(ch).width + opts.spacing;
  return Math.max(0, w - opts.spacing);
}
/* draws text with optional manual letter spacing, outline and glow */
function drawText(ctx, str, x, y, size, opts) {
  opts = opts || {};
  str = String(str);
  setFont(ctx, size, opts);
  ctx.save();
  ctx.globalAlpha = (ctx.globalAlpha ?? 1) * (opts.alpha ?? 1);
  const spacing = opts.spacing || 0;
  const align = opts.align || 'left';
  let w = textWidth(ctx, str, size, opts);
  let sx = x;
  if (align === 'center') sx = x - w / 2;
  else if (align === 'right') sx = x - w;
  ctx.fillStyle = opts.color || '#fff';
  if (opts.glow) { ctx.shadowColor = opts.glow; ctx.shadowBlur = opts.glowBlur || 12; }
  const drawOne = (ch, cx) => {
    ctx.fillText(ch, cx, y);
    if (opts.outline) {
      if (!opts._outlined) {
        ctx.save();
        ctx.lineWidth = opts.outline;
        ctx.strokeStyle = opts.outlineColor || '#000';
        ctx.lineJoin = 'round';
        ctx.strokeText(ch, cx, y);
        ctx.restore();
      }
    }
  };
  if (opts.outline && !opts._outlined) {
    // stroke pass first
    ctx.save();
    ctx.lineWidth = opts.outline;
    ctx.strokeStyle = opts.outlineColor || '#000';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    if (spacing) { let cx = sx; for (const ch of str) { ctx.strokeText(ch, cx, y); cx += ctx.measureText(ch).width + spacing; } }
    else ctx.strokeText(str, sx, y);
    ctx.restore();
  }
  if (spacing) {
    let cx = sx;
    for (const ch of str) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + spacing; }
  } else ctx.fillText(str, sx, y);
  ctx.restore();
  return w;
}
/* left/right aligned text with a dashed leader line to the right edge */
function drawLeader(ctx, label, right, x, y, size, opts) {
  opts = opts || {};
  const lw = drawText(ctx, label, x, y, size, Object.assign({}, opts, { align: 'left' }));
  const rw = drawText(ctx, right, x + 0, y, size, Object.assign({}, opts, { align: 'left', alpha: 0 }));
  return lw;
}

/* ---------------------------- settings --------------------------------- */
const DEFAULT_SETTINGS = {
  font: 'pixeloid',
  music: 0.55,
  sfx: 0.8,
  shake: true,
  particles: true,
  scanlines: false,
  vignette: true,
  smoothCam: true,
  showFps: false,
  hints: true,
  invertDash: false
};
const Settings = {
  KEY: 'monobotyara.settings.v1',
  data: Object.assign({}, DEFAULT_SETTINGS),
  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (raw) this.data = Object.assign({}, DEFAULT_SETTINGS, JSON.parse(raw));
    } catch (e) { /* ignore */ }
    this.apply();
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ } },
  reset() { this.data = Object.assign({}, DEFAULT_SETTINGS); this.save(); this.apply(); },
  get(k) { return this.data[k]; },
  set(k, v) { this.data[k] = v; this.save(); this.apply(); },
  fontDef() { return fontDefById(this.data.font); },
  cycleFont(dir) {
    const i = FONT_DEFS.findIndex((f) => f.id === this.data.font);
    const n = (i + (dir || 1) + FONT_DEFS.length) % FONT_DEFS.length;
    this.set('font', FONT_DEFS[n].id);
    return FONT_DEFS[n];
  },
  apply() {
    document.body.classList.toggle('no-vignette', !this.data.vignette);
    if (window.Sound) Sound.applyVolumes();
  }
};

/* ------------------------------- save ---------------------------------- */
const ACH_DEFS = [
  { id: 'first_coin', name: 'ПЕРВАЯ ШЕСТЕРЁНКА', desc: 'Собери одну монету', icon: 21, cond: (s) => s.counters.coins >= 1 },
  { id: 'coins_100', name: 'МЕХАНИК', desc: 'Собери 100 монет', icon: 22, cond: (s) => s.counters.coins >= 100 },
  { id: 'coins_500', name: 'ИНЖЕНЕР', desc: 'Собери 500 монет', icon: 2, cond: (s) => s.counters.coins >= 500 },
  { id: 'coins_1000', name: 'АРХИВАТОР', desc: 'Собери 1000 монет', icon: 102, cond: (s) => s.counters.coins >= 1000 },
  { id: 'first_blood', name: 'ПЕРВЫЙ КОНТАКТ', desc: 'Обезвредь первого врага', icon: 246, cond: (s) => s.counters.kills >= 1 },
  { id: 'kills_50', name: 'УБОРЩИК', desc: 'Обезвредь 50 врагов', icon: 266, cond: (s) => s.counters.kills >= 50 },
  { id: 'kills_150', name: 'ГРОЗА КАТАКОМБ', desc: 'Обезвредь 150 врагов', icon: 326, cond: (s) => s.counters.kills >= 150 },
  { id: 'death_1', name: 'ПЕРВАЯ ОШИБКА', desc: 'Погибни в первый раз', icon: 7, cond: (s) => s.counters.deaths >= 1 },
  { id: 'death_50', name: 'УПОРСТВО', desc: 'Погибни 50 раз и продолжай', icon: 8, cond: (s) => s.counters.deaths >= 50 },
  { id: 'death_150', name: 'ЖЕЛЕЗОБЕТОН', desc: 'Погибни 150 раз. Ты неостановим', icon: 9, cond: (s) => s.counters.deaths >= 150 },
  { id: 'jump_500', name: 'ПРУЖИНА', desc: 'Сделай 500 прыжков', icon: 92, cond: (s) => s.counters.jumps >= 500 },
  { id: 'dash_300', name: 'РЫВОК ВО ТЬМУ', desc: 'Сделай 300 рывков', icon: 94, cond: (s) => s.counters.dashes >= 300 },
  { id: 'level_clear', name: 'ПЕРВЫЙ ШАГ', desc: 'Пройди первый уровень', icon: 56, cond: (s) => s.counters.levelsCleared >= 1 },
  { id: 'clear_deathless', name: 'БЕЗ ЦАРАПИНЫ', desc: 'Пройди уровень, не погибнув', icon: 41, cond: (s) => s.flags.deathless },
  { id: 'clear_speed', name: 'СКОРОХОД', desc: 'Пройди уровень быстрее 75 секунд', icon: 93, cond: (s) => s.flags.speedClear },
  { id: 'pacifist', name: 'МИРОЛЮБЕЦ', desc: 'Пройди уровень, никого не тронув', icon: 82, cond: (s) => s.flags.pacifist },
  { id: 'ascetic', name: 'АСКЕТ', desc: 'Пройди уровень без единой монеты', icon: 40, cond: (s) => s.flags.ascetic },
  { id: 'gems_level', name: 'СОБИРАТЕЛЬ', desc: 'Собери все кристаллы на уровне', icon: 62, cond: (s) => s.flags.allGemsLevel },
  { id: 'gems_world', name: 'ХРАНИТЕЛЬ', desc: 'Собери все кристаллы одного мира', icon: 82, cond: (s) => s.flags.allGemsWorld },
  { id: 'gems_all', name: 'АБСОЛЮТНЫЙ СБОР', desc: 'Собери все кристаллы игры', icon: 102, cond: (s) => s.flags.allGemsGame },
  { id: 'secret_1', name: 'ТАЙНИК', desc: 'Найди секретную комнату', icon: 96, cond: (s) => s.counters.secrets >= 1 },
  { id: 'secret_4', name: 'АРХЕОЛОГ', desc: 'Найди 4 секретные комнаты', icon: 97, cond: (s) => s.counters.secrets >= 4 },
  { id: 'world_1', name: 'ИЗ ПОДЗЕМЕЛЬЯ', desc: 'Заверши первый мир', icon: 180, cond: (s) => s.flags.world1 },
  { id: 'world_2', name: 'СКВОЗЬ ЛЕС', desc: 'Заверши второй мир', icon: 18, cond: (s) => s.flags.world2 },
  { id: 'world_3', name: 'НАД ОБЛАКАМИ', desc: 'Заверши третий мир', icon: 15, cond: (s) => s.flags.world3 },
  { id: 'boss_kill', name: 'ГЛАЗ ЗАКРЫТ', desc: 'Победи Глаз Бездны', icon: 216, cond: (s) => s.flags.bossKilled },
  { id: 'boss_flawless', name: 'БЕЗ ЕДИНОГО ШРАМА', desc: 'Победи босса, не получив урона', icon: 42, cond: (s) => s.flags.bossFlawless },
  { id: 'font_change', name: 'ТИПОГРАФ', desc: 'Смени шрифт в настройках', icon: 47, cond: (s) => s.flags.fontChanged },
  { id: 'signs', name: 'ЧИТАТЕЛЬ', desc: 'Прочитай 8 табличек', icon: 27, cond: (s) => s.counters.signs >= 8 },
  { id: 'no_jump_level', name: 'КОРОЛЕВА ЛЕСТНИЦ', desc: 'Пройди уровень без прыжков', icon: 60, cond: (s) => s.flags.noJumpClear },
  { id: 'completionist', name: 'АБСОЛЮТ', desc: 'Открой все остальные достижения', icon: 288, cond: (s) => Object.keys(s.achievements).length >= ACH_DEFS.length - 1, secret: true },
  { id: 'konami', name: 'ТЫ ЗНАЕШЬ КОД', desc: '↑↑↓↓←→←→BA', icon: 168, secret: true, cond: () => false }
];

const SAVE_KEY = 'monobotyara.save.v1';
function newSaveData() {
  return {
    v: 1,
    started: false,
    seenIntro: false,
    levelIndex: 0,
    unlocked: { w1l1: true },
    records: {},      // levelId -> { cleared, time, coins, gems:[b,b,b], deaths, best }
    counters: {
      coins: 0, gems: 0, deaths: 0, kills: 0, jumps: 0, dashes: 0,
      steps: 0, signs: 0, secrets: 0, levelsCleared: 0, playTime: 0, stomps: 0
    },
    flags: {},
    achievements: {},
    settingsHintShown: false
  };
}
const SaveData = {
  KEY: SAVE_KEY,
  data: newSaveData(),
  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (raw) {
        const d = JSON.parse(raw);
        this.data = Object.assign(newSaveData(), d);
        this.data.counters = Object.assign(newSaveData().counters, d.counters || {});
      }
    } catch (e) { /* ignore */ }
    return this.data;
  },
  save() {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
  },
  reset() {
    this.data = newSaveData();
    this.save();
  }
};

const Ach = {
  defs: ACH_DEFS,
  isUnlocked(id) { return !!SaveData.data.achievements[id]; },
  unlock(id, silent) {
    if (this.isUnlocked(id)) return false;
    const def = this.defs.find((d) => d.id === id);
    if (!def) return false;
    SaveData.data.achievements[id] = Date.now();
    SaveData.save();
    if (!silent) {
      UI.toastAchievement(def);
      if (window.Sound) Sound.play('achievement');
    }
    return true;
  },
  check() {
    let got = 0;
    for (const d of this.defs) {
      if (!this.isUnlocked(d.id) && d.cond && d.cond(SaveData.data)) {
        if (this.unlock(d.id)) got++;
      }
    }
    return got;
  },
  count() { return Object.keys(SaveData.data.achievements).length; },
  total() { return this.defs.length; }
};

/* ---------------------------- achievements icons ----------------------- */
/* icons reference tiles of the platformer atlas: [index, atlasId] */

/* ------------------------------- assets -------------------------------- */
const IMG = {};
const ATLAS_DEFS = {
  tiles: { url: 'assets/kenney_1-bit-platformer-pack/Tilemap/monochrome_tilemap_transparent_packed.png', cols: 20, rows: 20 },
  cursor: { url: 'assets/kenney_cursor-pixel-pack/Tilemap/tilemap_packed.png', cols: 20, rows: 11 },
  keysW: { url: 'assets/kenney_input-prompts-pixel-1-bit/Tilemap/tilemap_white_packed.png', cols: 34, rows: 24 },
  keysB: { url: 'assets/kenney_input-prompts-pixel-1-bit/Tilemap/tilemap_black_packed.png', cols: 34, rows: 24 }
};
async function loadAssets(onStep) {
  const entries = Object.entries(ATLAS_DEFS);
  let done = 0;
  await Promise.all(entries.map(([k, def]) => new Promise((res) => {
    const img = new Image();
    img.onload = () => { IMG[k] = img; done++; onStep && onStep(done / entries.length); res(); };
    img.onerror = () => { console.warn('asset failed', def.url); done++; onStep && onStep(done / entries.length); res(); };
    img.src = def.url;
  })));
}

/* ------------------------------- input --------------------------------- */
const ACTIONS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  jump: ['Space', 'KeyZ', 'KeyK'],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyX', 'KeyL'],
  interact: ['KeyE', 'ArrowUp', 'KeyW'],
  pause: ['Escape', 'KeyP'],
  confirm: ['Enter', 'Space', 'KeyZ'],
  back: ['Escape', 'Backspace', 'KeyQ'],
  restart: ['KeyR'],
  mute: ['KeyM'],
  fullscreen: ['KeyF']
};
const KEY_LABELS = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
  Space: 'ПРОБЕЛ', ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT',
  Escape: 'ESC', Enter: 'ENTER', KeyE: 'E', KeyR: 'R', KeyP: 'P', KeyM: 'M', KeyF: 'F'
};

const Input = {
  keys: new Set(),
  pressedKeys: new Set(),
  releasedKeys: new Set(),
  anyKeyPressed: false,
  lastActionPress: {},
  mouse: { x: 0, y: 0, down: false, justPressed: false, justReleased: false, wheel: 0, active: false },
  touch: { active: false, jump: false, dash: false, left: false, right: false, up: false, down: false, pause: false },
  touchPressed: {},
  touchMode: false,
  gp: { connected: false, axes: [0, 0, 0, 0], buttons: [], prev: [] },
  konamiIndex: 0,
  konami: ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA'],

  init() {
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressedKeys.add(e.code);
      this.anyKeyPressed = true;
      this.checkKonami(e.code);
      if (window.Sound) Sound.unlock();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.releasedKeys.add(e.code);
    });
    window.addEventListener('blur', () => { this.keys.clear(); });
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.active = true;
    });
    window.addEventListener('wheel', (e) => { this.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
    window.addEventListener('gamepadconnected', () => { this.gp.connected = true; });
    window.addEventListener('gamepaddisconnected', () => { this.gp.connected = false; });
  },
  checkKonami(code) {
    if (code === this.konami[this.konamiIndex]) {
      this.konamiIndex++;
      if (this.konamiIndex >= this.konami.length) { this.konamiIndex = 0; Ach.unlock('konami'); }
    } else {
      this.konamiIndex = code === this.konami[0] ? 1 : 0;
    }
  },
  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads && pads[0];
    if (!pad) { this.gp.connected = false; return; }
    this.gp.connected = true;
    const prev = this.gp.buttons || [];
    this.gp.buttons = pad.buttons.map((b) => b.pressed || b.value > 0.4);
    this.gp.prev = prev;
    this.gp.axes = pad.axes.slice();
  },
  gpDown(i) { return !!this.gp.buttons[i]; },
  gpPressed(i) { return !!this.gp.buttons[i] && !this.gp.prev[i]; },
  down(action) {
    const list = ACTIONS[action] || [];
    for (const k of list) if (this.keys.has(k)) return true;
    switch (action) {
      case 'left': return this.touch.left || (this.gp.connected && (this.gpDown(14) || this.gp.axes[0] < -0.45));
      case 'right': return this.touch.right || (this.gp.connected && (this.gpDown(15) || this.gp.axes[0] > 0.45));
      case 'up': return this.touch.up || (this.gp.connected && (this.gpDown(12) || this.gp.axes[1] < -0.55));
      case 'down': return this.touch.down || (this.gp.connected && (this.gpDown(13) || this.gp.axes[1] > 0.55));
      case 'jump': return this.touch.jump || (this.gp.connected && this.gpDown(0));
      case 'dash': return this.touch.dash || (this.gp.connected && (this.gpDown(2) || this.gpDown(1)));
      case 'pause': return this.touch.pause || (this.gp.connected && this.gpDown(9));
      case 'confirm': return this.keys.has('Enter') || this.touch.jump || (this.gp.connected && this.gpDown(0));
      case 'back': return this.keys.has('Escape') || (this.gp.connected && this.gpDown(1));
      default: return false;
    }
  },
  pressed(action) {
    if (this.touchPressed && this.touchPressed[action]) return true;
    const list = ACTIONS[action] || [];
    for (const k of list) if (this.pressedKeys.has(k)) return true;
    switch (action) {
      case 'jump': return this.gp.connected && this.gpPressed(0);
      case 'dash': return this.gp.connected && (this.gpPressed(2) || this.gpPressed(1));
      case 'pause': return (this.gp.connected && this.gpPressed(9));
      case 'confirm': return this.pressedKeys.has('Enter') || (this.gp.connected && this.gpPressed(0));
      case 'back': return this.pressedKeys.has('Escape') || (this.gp.connected && this.gpPressed(1));
      case 'left': return this.gp.connected && this.gpPressed(14);
      case 'right': return this.gp.connected && this.gpPressed(15);
      case 'up': return this.gp.connected && this.gpPressed(12);
      case 'down': return this.gp.connected && this.gpPressed(13);
      default: return false;
    }
  },
  endFrame() {
    if (this.touchPressed) { for (const k in this.touchPressed) delete this.touchPressed[k]; }
    this.pressedKeys.clear();
    this.releasedKeys.clear();
    this.anyKeyPressed = false;
    this.mouse.justPressed = false;
    this.mouse.justReleased = false;
    this.mouse.wheel = 0;
  }
};

/* --------------------------- canvas / stage ---------------------------- */
const Stage = {
  world: null, wctx: null,
  ui: null, uctx: null,
  scale: 1, dpr: 1,
  init() {
    this.world = document.getElementById('world');
    this.ui = document.getElementById('ui');
    this.wctx = this.world.getContext('2d', { alpha: false });
    this.uctx = this.ui.getContext('2d');
    this.world.width = VIEW_W;
    this.world.height = VIEW_H;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  },
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.dpr = dpr;
    const scale = Math.min(w / VIEW_W, h / VIEW_H);
    this.scale = scale;
    const cw = Math.round(VIEW_W * scale), ch = Math.round(VIEW_H * scale);
    const left = Math.round((w - cw) / 2), top = Math.round((h - ch) / 2);
    this.world.style.width = cw + 'px';
    this.world.style.height = ch + 'px';
    this.world.style.left = left + 'px';
    this.world.style.top = top + 'px';
    this.ui.width = Math.round(w * dpr);
    this.ui.height = Math.round(h * dpr);
    this.ui.style.width = w + 'px';
    this.ui.style.height = h + 'px';
    this.ui.style.left = '0px';
    this.ui.style.top = '0px';
    this.cssW = w; this.cssH = h;
    this.uiLeft = left; this.uiTop = top; this.uiW = cw; this.uiH = ch;
    document.body.classList.toggle('portrait-narrow', w < h * 0.8);
    if (window.Game && Game.onResize) Game.onResize();
  },
  /* UI scale factor: 1 at 1280x720 */
  uiScale() { return clamp(Math.min(this.cssW / 1280, this.cssH / 720), 0.55, 2.2); }
};
