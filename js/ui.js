'use strict';
/* =========================================================================
   UI: title, menus, settings (with live font switch), achievements,
   pause, level select, level complete, toasts, touch controls, custom cursor
   ========================================================================= */

const UI = {
  screen: 'title',        // title | levelselect | achievements | settings | controls | about | pause | complete | intro | victory
  sel: 0,
  sel2: 0,
  scroll: 0,
  t: 0,
  toastQueue: [],
  toasts: [],
  clickRects: [],
  hoverIndex: -1,
  completeData: null,
  confirmReset: 0,
  storyT: 0,
  storyPage: 0,
  cursorBlink: 0,
  mouseVisible: false,
  mouseIdle: 0,
  prevScene: null,

  init() {
    window.addEventListener('pointermove', (e) => { this.mouseVisible = true; this.mouseIdle = 0; });
    window.addEventListener('pointerdown', (e) => { this.mouseVisible = true; this.mouseIdle = 0; });
  },

  /* ------------------------------ helpers ----------------------------- */
  s() { return Stage.uiScale(); },
  W() { return Stage.cssW; },
  H() { return Stage.cssH; },
  cx() { return this.W() / 2; },

  panel(ctx, x, y, w, h, opts) {
    opts = opts || {};
    ctx.save();
    ctx.fillStyle = opts.fill || 'rgba(0,0,0,0.86)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = opts.stroke || 'rgba(255,255,255,0.85)';
    ctx.lineWidth = opts.lw || 2;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (opts.inner !== false) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      const pad = opts.pad || 5;
      ctx.strokeRect(x + pad + 0.5, y + pad + 0.5, w - pad * 2 - 1, h - pad * 2 - 1);
    }
    // corner ticks
    if (opts.ticks !== false) {
      const L = 10;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      const corners = [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]];
      for (const [cx, cy, sx, sy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * L, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + sy * L);
        ctx.stroke();
      }
    }
    ctx.restore();
  },

  dim(ctx, a) {
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${a == null ? 0.72 : a})`;
    ctx.fillRect(0, 0, this.W(), this.H());
    ctx.restore();
  },

  keycap(ctx, label, x, y, s, opts) {
    opts = opts || {};
    const padX = 8 * s;
    const h = 26 * s;
    const w = Math.max(26 * s, textWidth(ctx, label, 12 * s, { bold: true }) + padX * 2);
    ctx.save();
    ctx.fillStyle = opts.fill || '#fff';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#000';
    drawText(ctx, label, x + w / 2, y + h / 2 + 4 * s, 12 * s, { align: 'center', bold: true, color: '#000' });
    ctx.restore();
    return w;
  },

  /* ----------------------------- toasts ------------------------------- */
  toastAchievement(def) {
    this.toastQueue.push({ def, t: 0, life: 4.2 });
  },
  updateToasts(dt) {
    if (this.toastQueue.length && this.toasts.length < 3) {
      const t = this.toastQueue.shift();
      this.toasts.push(t);
    }
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i];
      t.t += dt;
      if (t.t > t.life) this.toasts.splice(i, 1);
    }
  },
  drawToasts(ctx, s) {
    const W = this.W();
    let y = 18 * s;
    for (const t of this.toasts) {
      const a = clamp(Math.min(t.t * 5, (t.life - t.t) * 2), 0, 1);
      const w = Math.min(320 * s, W * 0.8);
      const x = W - w - 18 * s + (1 - a) * 40 * s;
      ctx.save();
      ctx.globalAlpha = a;
      this.panel(ctx, x, y, w, 60 * s, { ticks: false, fill: 'rgba(0,0,0,0.92)' });
      drawTile(ctx, 'tiles', t.def.icon || 41, x + 12 * s, y + 14 * s, { scale: 1.5 * s });
      drawText(ctx, 'ДОСТИЖЕНИЕ', x + 52 * s, y + 20 * s, 9 * s, { alpha: 0.55, spacing: 2 * s });
      drawText(ctx, t.def.name, x + 52 * s, y + 38 * s, 12 * s, { bold: true });
      ctx.restore();
      y += 68 * s;
    }
  },

  /* --------------------------- navigation ----------------------------- */
  navList(items, dt, onSelect) {
    let sel = this.sel;
    const n = items.length;
    if (!n) return;
    const downEdge = Input.pressed('down') || (Input.keys.has('Tab'));
    const upEdge = Input.pressed('up');
    if (downEdge) {
      do { sel = (sel + 1) % n; } while (items[sel].disabled && sel !== this.sel);
      Sound.play('uiMove');
      this.sel = sel;
    }
    if (upEdge) {
      do { sel = (sel - 1 + n) % n; } while (items[sel].disabled && sel !== this.sel);
      Sound.play('uiMove');
      this.sel = sel;
    }
    if (onSelect && (Input.pressed('confirm'))) {
      const it = items[sel];
      if (it) {
        if (it.disabled) { Sound.play('deny'); }
        else { Sound.play('uiSelect'); it.action && it.action(); }
      }
    }
    return sel;
  },

  /* ------------------------------ update ------------------------------ */
  update(dt) {
    this.t += dt;
    this.updateToasts(dt);
    this.mouseIdle += dt;
    if (this.mouseIdle > 3) this.mouseVisible = false;
    this.cursorBlink += dt;
    switch (this.screen) {
      case 'title': this.updateTitle(dt); break;
      case 'levelselect': this.updateLevelSelect(dt); break;
      case 'achievements': this.updateAchievements(dt); break;
      case 'settings': this.updateSettings(dt); break;
      case 'controls': this.updateSimpleBack(dt, 'title'); break;
      case 'about': this.updateSimpleBack(dt, 'title'); break;
      case 'pause': this.updatePause(dt); break;
      case 'complete': this.updateComplete(dt); break;
      case 'intro': this.updateIntro(dt); break;
      case 'victory': this.updateVictory(dt); break;
    }
    this.handleMouse();
  },

  handleMouse() {
    const m = Input.mouse;
    let hover = -1;
    for (let i = 0; i < this.clickRects.length; i++) {
      const r = this.clickRects[i];
      if (m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h) { hover = i; break; }
    }
    if (hover >= 0) {
      const r = this.clickRects[hover];
      if (r.selIndex != null && r.selIndex !== this.sel && this.screen !== 'settings') {
        this.sel = r.selIndex;
        Sound.play('uiMove');
      }
      if (r.selIndex != null && this.screen === 'settings' && r.selIndex !== this.sel) {
        this.sel = r.selIndex;
        Sound.play('uiMove');
      }
      if (m.justPressed && r.action) { Sound.play('uiSelect'); r.action(); }
    }
    this.hoverIndex = hover;
    // wheel scroll
    if (Input.mouse.wheel && this.scrollable) {
      this.scroll = clamp(this.scroll + Input.mouse.wheel * 40 * this.s(), 0, this.scrollMax || 0);
    }
  },

  /* ------------------------------- title ------------------------------ */
  titleItems() {
    const hasSave = SaveData.data.started && SaveData.data.levelIndex != null;
    const cont = levelById((LEVELS[SaveData.data.levelIndex] || LEVELS[0]).id);
    return [
      { label: 'НОВАЯ ИГРА', action: () => this.startNewGame() },
      { label: hasSave ? 'ПРОДОЛЖИТЬ' : 'ПРОДОЛЖИТЬ', hint: hasSave ? cont.name : 'нет сохранения', disabled: !hasSave, action: () => this.continueGame() },
      { label: 'УРОВНИ', action: () => this.openScreen('levelselect') },
      { label: 'ДОСТИЖЕНИЯ', hint: Ach.count() + '/' + Ach.total(), action: () => this.openScreen('achievements') },
      { label: 'НАСТРОЙКИ', action: () => this.openScreen('settings') },
      { label: 'УПРАВЛЕНИЕ', action: () => this.openScreen('controls') },
      { label: 'ОБ ИГРЕ', action: () => this.openScreen('about') }
    ];
  },
  updateTitle(dt) {
    const items = this.titleItems();
    this.navList(items, dt);
    for (const r of this.clickRects) { }
  },
  startNewGame() {
    SaveData.reset();
    SaveData.data.started = true;
    SaveData.save();
    this.openIntro();
    Sound.playMusic('menu');
  },
  continueGame() {
    SaveData.data.started = true;
    App.startLevel(LEVELS[SaveData.data.levelIndex] ? LEVELS[SaveData.data.levelIndex].id : LEVELS[0].id);
  },
  openIntro() {
    this.screen = 'intro';
    this.storyPage = 0;
    this.storyT = 0;
  },
  updateIntro(dt) {
    this.storyT += dt;
    if (Input.pressed('confirm') || Input.pressed('jump')) {
      if (this.storyT < STORY_LINES[this.storyPage].length * 0.024 + 0.6) this.storyT = 999;
      else {
        this.storyPage++;
        this.storyT = 0;
        if (this.storyPage >= STORY_LINES.length) {
          SaveData.data.seenIntro = true;
          SaveData.save();
          App.startLevel(LEVELS[0].id);
        }
      }
    }
    if (Input.pressed('back')) {
      SaveData.data.seenIntro = true;
      SaveData.save();
      App.startLevel(LEVELS[0].id);
    }
  },

  /* ---------------------------- level select -------------------------- */
  levelEntries() {
    const out = [];
    for (const w of WORLDS) {
      for (const id of w.levelIds) {
        const lv = levelById(id);
        if (!lv) continue;
        out.push(lv);
      }
    }
    if (SaveData.data.counters.secrets > 0) {
      for (const lv of LEVELS) if (lv.secret) out.push(lv);
    }
    return out;
  },
  updateLevelSelect(dt) {
    const entries = this.levelEntries();
    const cols = 3;
    const n = entries.length;
    if (Input.pressed('back') || Input.pressed('pause')) { this.openScreen('title'); Sound.play('uiBack'); return; }
    let sel = clamp(this.sel, 0, n - 1);
    const move = (d) => {
      let tries = 0;
      do { sel = (sel + d + n) % n; tries++; } while (!SaveData.data.unlocked[entries[sel].id] && tries < n);
      this.sel = sel; Sound.play('uiMove');
    };
    if (Input.pressed('right')) move(1);
    if (Input.pressed('left')) move(-1);
    if (Input.pressed('down')) move(cols);
    if (Input.pressed('up')) move(-cols);
    const lv = entries[sel];
    if (Input.pressed('confirm') && lv && SaveData.data.unlocked[lv.id]) {
      Sound.play('uiSelect');
      App.startLevel(lv.id);
    }
  },

  /* ---------------------------- achievements -------------------------- */
  updateAchievements(dt) {
    if (Input.pressed('back') || Input.pressed('pause')) { this.openScreen(this.returnTo || 'title'); Sound.play('uiBack'); return; }
    const s = this.s();
    const rows = Math.ceil(Ach.total() / 2);
    const maxScroll = Math.max(0, rows * 64 * s - (this.H() * 0.62));
    this.scrollable = true;
    this.scrollMax = maxScroll;
    if (Input.pressed('down')) this.scroll = clamp(this.scroll + 32 * s, 0, maxScroll);
    if (Input.pressed('up')) this.scroll = clamp(this.scroll - 32 * s, 0, maxScroll);
  },

  /* ------------------------------ settings ---------------------------- */
  settingsItems() {
    const fontRow = { k: 'font', label: 'ШРИФТ', type: 'cycle', get: () => Settings.fontDef().label, inc: (d) => { Settings.cycleFont(d); SaveData.data.flags.fontChanged = true; SaveData.save(); Ach.check(); } };
    const slider = (k, label) => ({ k, label, type: 'slider', get: () => Settings.get(k), inc: (d) => Settings.set(k, clamp(Math.round((Settings.get(k) + d * 0.1) * 10) / 10, 0, 1)) });
    const toggle = (k, label) => ({ k, label, type: 'toggle', get: () => Settings.get(k), inc: () => Settings.set(k, !Settings.get(k)) });
    return [
      fontRow,
      { k: 'fontPreview', label: 'ПРИМЕР', type: 'static', get: () => 'МОНОБОТЯРА 0123' },
      slider('music', 'МУЗЫКА'),
      slider('sfx', 'ЗВУКИ'),
      toggle('shake', 'ТРЯСКА ЭКРАНА'),
      toggle('particles', 'ЧАСТИЦЫ'),
      toggle('smoothCam', 'ПЛАВНАЯ КАМЕРА'),
      toggle('hints', 'ПОДСКАЗКИ'),
      toggle('scanlines', 'СКАНЛАЙНЫ'),
      toggle('vignette', 'ВИНЬЕТКА'),
      toggle('showFps', 'СЧЁТЧИК FPS'),
      { k: 'reset', label: 'СБРОСИТЬ ПРОГРЕСС', type: 'action', action: () => this.askReset() }
    ];
  },
  askReset() {
    if (this.confirmReset === 1) {
      SaveData.reset();
      Settings.reset();
      this.confirmReset = 0;
      Sound.play('uiSelect');
      this.showNote = 'ПРОГРЕСС СБРОШЕН';
      this.showNoteT = 2;
    } else {
      this.confirmReset = 1;
      this.showNote = 'НАЖМИ ЕЩЁ РАЗ ДЛЯ СБРОСА';
      this.showNoteT = 2.4;
      Sound.play('deny');
    }
  },
  updateSettings(dt) {
    const items = this.settingsItems();
    if (Input.pressed('back') || Input.pressed('pause')) {
      Sound.play('uiBack');
      this.confirmReset = 0;
      if (this.settingsFrom === 'pause') { this.screen = 'pause'; this.sel = 0; }
      else this.openScreen(this.returnTo || 'title');
      return;
    }
    const n = items.length;
    if (Input.pressed('down')) { this.sel = (this.sel + 1) % n; Sound.play('uiMove'); }
    if (Input.pressed('up')) { this.sel = (this.sel - 1 + n) % n; Sound.play('uiMove'); }
    const it = items[this.sel];
    const left = Input.pressed('left'), right = Input.pressed('right'), conf = Input.pressed('confirm');
    if (it) {
      if (it.type === 'slider') {
        if (left) { it.inc(-1); Sound.play('uiMove'); }
        if (right) { it.inc(1); Sound.play('uiMove'); }
      } else if (it.type === 'toggle') {
        if (left || right || conf) { it.inc(1); Sound.play(conf ? 'uiSelect' : 'uiMove'); }
      } else if (it.type === 'cycle') {
        if (left) { it.inc(-1); Sound.play('uiMove'); }
        if (right || conf) { it.inc(1); Sound.play('uiSelect'); }
      } else if (it.type === 'action') {
        if (conf) it.action();
      }
    }
    if (this.showNoteT > 0) this.showNoteT -= dt;
  },

  updateSimpleBack(dt, to) {
    if (Input.pressed('back') || Input.pressed('pause') || Input.pressed('confirm')) {
      Sound.play('uiBack');
      this.openScreen(to);
    }
  },

  /* ------------------------------- pause ------------------------------ */
  drawAbout(ctx, s) {
    const W = this.W(), H = this.H();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    this.drawTitleBackdropDim(ctx, s, 0.18);
    drawText(ctx, 'ОБ ИГРЕ', this.cx(), 54 * s, 26 * s, { align: 'center', bold: true, spacing: 4 * s, outline: 3 * s });
    const pw = Math.min(660 * s, W * 0.84);
    const px = (W - pw) / 2;
    const lines = [
      ['МОНОБОТЯРА', 16, true],
      ['Маленький робот просыпается в мире, где остался только один бит —', 10.5, false],
      ['белый и чёрный. Три мира, одиннадцать уровней, один глаз в бездне.', 10.5, false],
      ['', 8, false],
      ['· 9 уровней ручной постройки + босс + тайный уровень', 10.5, false],
      ['· двойной прыжок, рывок, движущиеся платформы, ключи и двери', 10.5, false],
      ['· 6 типов врагов, шипы, пилы, пружины и ловушки', 10.5, false],
      ['· достижения, рекорды, настройки и 4 шрифта', 10.5, false],
      ['', 8, false],
      ['АССЕТЫ', 12, true],
      ['Kenney.nl — 1-Bit Platformer Pack, Digital Audio, Cursor Pixel Pack,', 9.5, false],
      ['Input Prompts Pixel 1-Bit (все CC0).', 9.5, false],
      ['ШРИФТЫ', 12, true],
      ['Pixeloid (CC BY 4.0), Monogram (CC0), Departure Mono (SIL OFL),', 9.5, false],
      ['Born2bSporty (free).', 9.5, false],
      ['', 8, false],
      ['СДЕЛАНО НА ARENA.AI', 11, true],
      ['Код, уровни, музыка — написаны специально для этой игры.', 9.5, false]
    ];
    let contentH = 0;
    for (const [, size] of lines) contentH += size * 1.5 + 2;
    const ph = Math.min(H - 92 * s - 70 * s, contentH * s + 58 * s);
    const py = Math.max(92 * s, (H - ph) / 2 - 6 * s);
    this.panel(ctx, px, py, pw, ph);
    let y = py + 32 * s;
    for (const [text, size, bold] of lines) {
      if (text) drawText(ctx, text, px + 26 * s, y, size * s, { bold: !!bold, alpha: bold ? 1 : 0.68 });
      y += (size * 1.5 + 2) * s;
    }
    // footer inside panel
    const fy = py + ph - 14 * s;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 22 * s, fy - 16 * s);
    ctx.lineTo(px + pw - 22 * s, fy - 16 * s);
    ctx.stroke();
    ctx.restore();
    drawText(ctx, 'v1.0  ·  ' + fmtNum(SaveData.data.counters.coins) + ' монет  ·  ' +
      SaveData.data.counters.gems + ' кристаллов  ·  ' +
      SaveData.data.counters.deaths + ' смертей', this.cx(), fy, 8.5 * s, { align: 'center', alpha: 0.42 });
    drawText(ctx, 'ESC / ENTER — НАЗАД', this.cx(), H - 26 * s, 9 * s, { align: 'center', alpha: 0.4, spacing: 2 * s });
  },

  /* ------------------------------- pause ------------------------------ */
  openPause() {
    if (this.screen === 'pause') return;
    this.prevScreen = this.screen;
    this.screen = 'pause';
    this.sel = 0;
    Sound.setPaused(true);
    Sound.play('pause');
  },
  pauseItems() {
    return [
      { label: 'ПРОДОЛЖИТЬ', action: () => this.closePause() },
      { label: 'НАСТРОЙКИ', action: () => { this.settingsFrom = 'pause'; this.openScreen('settings'); } },
      { label: 'ДОСТИЖЕНИЯ', action: () => { this.returnTo = 'pause'; this.openScreen('achievements'); } },
      { label: 'ЗАНОВО', action: () => { this.closePause(true); App.startLevel(Game.def.id); } },
      { label: 'В ГЛАВНОЕ МЕНЮ', action: () => { this.closePause(true); App.toTitle(); } }
    ];
  },
  closePause(silent) {
    this.screen = null;
    Sound.setPaused(false);
    if (!silent) Sound.play('uiBack');
  },
  updatePause(dt) {
    const items = this.pauseItems();
    this.navList(items, dt);
    if (Input.pressed('pause') || Input.pressed('back')) this.closePause();
  },

  /* --------------------------- level complete ------------------------- */
  openLevelComplete(data) {
    this.completeData = data;
    this.screen = 'complete';
    this.sel = 0;
  },
  completeItems() {
    const d = this.completeData;
    const isLast = d && d.isBoss;
    return [
      { label: isLast ? 'К ТИТРАМ' : 'ДАЛЬШЕ', action: () => this.nextFromComplete() },
      { label: 'ПОВТОРИТЬ', action: () => { this.screen = null; App.startLevel(Game.def.id); } },
      { label: 'В МЕНЮ', action: () => { this.screen = null; App.toTitle(); } }
    ];
  },
  nextFromComplete() {
    const d = this.completeData;
    this.screen = null;
    if (d.isBoss) { App.toTitle(); this.screen = 'title'; Ach.check(); return; }
    if (d.next) App.startLevel(d.next.id);
    else App.toTitle();
  },
  updateComplete(dt) {
    const items = this.completeItems();
    this.navList(items, dt);
  },

  /* ------------------------------ victory ----------------------------- */
  updateVictory(dt) {
    if (Input.pressed('confirm') || Input.pressed('back') || Input.pressed('pause')) {
      Sound.play('uiSelect');
      this.screen = 'title';
      App.toTitle();
    }
  },

  openScreen(name) {
    this.screen = name;
    this.sel = 0;
    this.scroll = 0;
    this.confirmReset = 0;
    if (name === 'achievements' && !this.returnTo) this.returnTo = 'title';
    if (name === 'title') Sound.playMusic('menu');
  },

  /* ------------------------------- draw ------------------------------- */
  draw(ctx) {
    const s = this.s();
    this.clickRects = [];
    ctx.setTransform(Stage.dpr, 0, 0, Stage.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W(), this.H());
    if (this.screen === null) {
      // playing: HUD + cursor + toasts
      if (Game.state !== 'idle') Game.drawHUD(ctx, Stage.uiW / VIEW_W);
      this.drawToasts(ctx, s);
      this.drawTouch(ctx, s);
      this.drawCursor(ctx, s);
      this.drawScanlines(ctx);
      return;
    }
    switch (this.screen) {
      case 'title': this.drawTitle(ctx, s); break;
      case 'levelselect': this.drawLevelSelect(ctx, s); break;
      case 'achievements': this.drawAchievements(ctx, s); break;
      case 'settings': this.drawSettings(ctx, s); break;
      case 'controls': this.drawControls(ctx, s); break;
      case 'about': this.drawAbout(ctx, s); break;
      case 'pause': this.drawPause(ctx, s); break;
      case 'complete': this.drawComplete(ctx, s); break;
      case 'intro': this.drawIntro(ctx, s); break;
      case 'victory': this.drawVictory(ctx, s); break;
    }
    this.drawToasts(ctx, s);
    this.drawCursor(ctx, s);
    this.drawScanlines(ctx);
  },

  drawScanlines(ctx) {
    if (!Settings.get('scanlines')) return;
    const W = this.W(), H = this.H();
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#000';
    const step = Math.max(2, Math.round(3 * this.s()));
    for (let y = 0; y < H; y += step) ctx.fillRect(0, y, W, Math.max(1, Math.floor(step / 2)));
    ctx.restore();
  },

  drawCursor(ctx, s) {
    if (!this.mouseVisible) return;
    const m = Input.mouse;
    const hover = this.hoverIndex >= 0;
    ctx.save();
    ctx.globalAlpha = 0.95;
    const sc = 1.5 * s;
    drawTile(ctx, 'cursor', hover ? 169 : 168, m.x - 2, m.y - 2, { scale: sc });
    ctx.restore();
  },

  /* ------------------------------ title ------------------------------- */
  drawTitle(ctx, s) {
    this.drawTitleBackdrop(ctx, s);
    const W = this.W(), H = this.H();
    const cx = this.cx();
    const topY = H * 0.16;
    // logo
    const logoSize = Math.min(78 * s, W * 0.085);
    ctx.save();
    ctx.globalAlpha = 0.9;
    drawText(ctx, 'МОНОБОТЯРА', cx, topY + logoSize * 0.8, logoSize, { align: 'center', bold: true, spacing: logoSize * 0.06, outline: 4 * s });
    ctx.restore();
    drawText(ctx, '1-BIT PLATFORMER  ·  ОДИН БИТ ВО ТЬМЕ', cx, topY + logoSize * 1.15, 12 * s, { align: 'center', alpha: 0.55, spacing: 3 * s });
    // decorative line
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 170 * s, topY + logoSize * 1.35);
    ctx.lineTo(cx + 170 * s, topY + logoSize * 1.35);
    ctx.stroke();
    ctx.restore();

    // menu
    const items = this.titleItems();
    const itemH = 34 * s;
    const startY = topY + logoSize * 1.8;
    const menuW = Math.min(340 * s, W * 0.5);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const y = startY + i * itemH;
      const selected = i === this.sel;
      const x = cx - menuW / 2;
      if (selected) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(x, y, menuW, itemH - 6 * s);
        ctx.restore();
        drawText(ctx, it.label, x + 16 * s, y + itemH * 0.56, 17 * s, { bold: true, color: '#000' });
        if (it.hint) drawText(ctx, it.hint, x + menuW - 14 * s, y + itemH * 0.56, 10 * s, { align: 'right', color: '#000', alpha: 0.65 });
        drawText(ctx, '▶', x - 16 * s, y + itemH * 0.58, 14 * s, { alpha: 0.9 });
      } else {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, menuW - 1, itemH - 6 * s - 1);
        ctx.restore();
        ctx.globalAlpha = it.disabled ? 0.3 : 0.82;
        drawText(ctx, it.label, x + 16 * s, y + itemH * 0.56, 17 * s, { bold: true });
        if (it.hint) drawText(ctx, it.hint, x + menuW - 14 * s, y + itemH * 0.56, 10 * s, { align: 'right', alpha: 0.5 });
        ctx.globalAlpha = 1;
      }
      this.clickRects.push({
        x, y, w: menuW, h: itemH - 6 * s, selIndex: i,
        action: () => { if (it.disabled) { Sound.play('deny'); return; } this.sel = i; Sound.play('uiSelect'); it.action(); }
      });
    }
    // footer
    const fy = H - 34 * s;
    drawText(ctx, '↑ ↓ — ВЫБОР    ENTER — ОК    ESC — НАЗАД', cx, fy, 10 * s, { align: 'center', alpha: 0.42, spacing: 1.5 * s });
    drawText(ctx, 'v' + VERSION + '  ·  ASSETS: KENNEY (CC0)  ·  FONTS: PIXELOID / MONOGRAM / DEPARTURE / SPORTY', cx, fy + 16 * s, 8 * s, { align: 'center', alpha: 0.22 });
    // achievements counter
    drawTile(ctx, 'tiles', 21, 18 * s, H - 58 * s, { scale: 1.1 * s, alpha: 0.8 });
    drawText(ctx, Ach.count() + ' / ' + Ach.total() + ' ДОСТИЖЕНИЙ', 40 * s, H - 42 * s, 10 * s, { alpha: 0.5, bold: true });
    // hero on the right
    const hx = W - 120 * s, hy = H - 56 * s;
    const bob = Math.sin(this.t * 2) * 2 * s;
    ctx.save();
    ctx.translate(hx, hy + bob);
    ctx.scale(3.2 * s, 3.2 * s);
    const fr = ['idle', 'idle', 'idle2', 'idle'][Math.floor(this.t * 2) % 4];
    drawHero(ctx, 0, 0, fr, false);
    ctx.restore();
  },

  drawTitleBackdrop(ctx, s) {
    const W = this.W(), H = this.H();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    const t = this.t;
    const sc = 4 * s;
    // stars
    ctx.save();
    for (let i = 0; i < 70; i++) {
      const x = ((i * 137) % W);
      const y = ((i * 71) % (H * 0.7));
      const tw = 0.5 + 0.5 * Math.sin(t * 1.4 + i);
      ctx.globalAlpha = 0.1 + tw * 0.2;
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.restore();
    // far props
    const scroll = t * 12;
    const props = ['arch', 'tree', 'pine', 'trunk', 'pavilion', 'pillar'];
    for (let i = 0; i < 14; i++) {
      const p = props[i % props.length];
      const x = ((i * 210 - scroll * 0.5) % (W + 420) + W + 420) % (W + 420) - 210;
      drawProp(ctx, p, x, H - 40 * s, { alpha: 0.09, scale: sc });
    }
    for (let i = 0; i < 12; i++) {
      const p = props[(i + 3) % props.length];
      const x = ((i * 260 - scroll) % (W + 520) + W + 520) % (W + 520) - 260;
      drawProp(ctx, p, x, H - 20 * s, { alpha: 0.17, scale: sc, flipX: i % 2 === 0 });
    }
    // ground line
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, H - 14 * s);
    ctx.lineTo(W, H - 14 * s);
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    for (let x = 0; x < W; x += 16 * s) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(x + 4, H - 14 * s, 8 * s, 2);
    }
    ctx.restore();
    // drifting motes
    ctx.save();
    for (let i = 0; i < 22; i++) {
      const x = ((i * 97 + t * (8 + (i % 5) * 4)) % W);
      const y = (H * 0.2) + ((i * 53 + Math.sin(t * 0.7 + i) * 20) % (H * 0.7));
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.restore();
  },

  /* --------------------------- level select --------------------------- */
  drawLevelSelect(ctx, s) {
    const W = this.W(), H = this.H();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    this.drawTitleBackdropDim(ctx, s, 0.35);
    drawText(ctx, 'ВЫБОР УРОВНЯ', this.cx(), 54 * s, 26 * s, { align: 'center', bold: true, spacing: 4 * s, outline: 3 * s });
    drawText(ctx, 'ESC — НАЗАД   ·   ← → ↑ ↓ — ВЫБОР   ·   ENTER — ИГРАТЬ', this.cx(), 74 * s, 9 * s, { align: 'center', alpha: 0.45, spacing: 1.5 * s });

    const entries = this.levelEntries();
    const cols = 3;
    const cardW = Math.min(280 * s, (W - 120 * s) / cols - 14 * s);
    const cardH = 74 * s;
    const gapX = 14 * s, gapY = 16 * s;
    const totalW = cols * cardW + (cols - 1) * gapX;
    const x0 = (W - totalW) / 2;
    const rows = Math.ceil(entries.length / cols);
    const gridH = rows * cardH + (rows - 1) * gapY;
    const y0 = Math.max(96 * s, 96 * s + (H - 150 * s - gridH) / 2);
    for (let i = 0; i < entries.length; i++) {
      const lv = entries[i];
      const col = i % cols, row = Math.floor(i / cols);
      const x = x0 + col * (cardW + gapX);
      const y = y0 + row * (cardH + gapY);
      const unlocked = !!SaveData.data.unlocked[lv.id];
      const rec = SaveData.data.records[lv.id];
      const sel = i === this.sel;
      ctx.save();
      ctx.globalAlpha = unlocked ? 1 : 0.35;
      ctx.fillStyle = sel && unlocked ? 'rgba(255,255,255,0.92)' : 'rgba(0,0,0,0.6)';
      ctx.fillRect(x, y, cardW, cardH);
      ctx.strokeStyle = sel ? '#fff' : 'rgba(255,255,255,0.4)';
      ctx.lineWidth = sel ? 2 : 1;
      ctx.strokeRect(x + 0.5, y + 0.5, cardW - 1, cardH - 1);
      const txt = sel && unlocked ? '#000' : '#fff';
      drawText(ctx, (i + 1) + '', x + 12 * s, y + 22 * s, 12 * s, { bold: true, color: txt, alpha: 0.6 });
      drawText(ctx, unlocked ? lv.name : '???', x + 12 * s, y + 42 * s, 14 * s, { bold: true, color: txt });
      drawText(ctx, unlocked ? (lv.sub || '') : 'ЗАКРЫТО', x + 12 * s, y + 58 * s, 9 * s, { color: txt, alpha: 0.55 });
      if (unlocked && rec && rec.cleared) {
        drawText(ctx, '✓', x + cardW - 16 * s, y + 22 * s, 12 * s, { align: 'right', color: txt, bold: true });
      }
      if (unlocked && rec) {
        // record line
        drawText(ctx, fmtTimeShort(rec.bestTime || rec.time || 0), x + cardW - 12 * s, y + 58 * s, 9 * s, { align: 'right', color: txt, alpha: 0.6 });
        // gems pips
        if (lv.gems && lv.gems.length) {
          for (let g = 0; g < lv.gems.length; g++) {
            drawTile(ctx, 'tiles', 21, x + cardW - 40 * s + g * 11 * s - 2, y + 36 * s, { scale: 0.55 * s, alpha: (rec.bestGems || 0) > g ? 1 : 0.25 });
          }
        }
      } else if (lv.gems && lv.gems.length) {
        for (let g = 0; g < lv.gems.length; g++) drawTile(ctx, 'tiles', 21, x + cardW - 40 * s + g * 11 * s - 2, y + 36 * s, { scale: 0.55 * s, alpha: 0.2 });
      }
      ctx.restore();
      if (unlocked) {
        this.clickRects.push({ x, y, w: cardW, h: cardH, selIndex: i, action: () => { App.startLevel(lv.id); } });
      }
    }
    // secret
    const secretLv = entries.find((e) => e.secret);
    if (secretLv) {
      const y = y0 + Math.ceil(entries.length / cols) * (cardH + gapY) + 6 * s;
      drawText(ctx, 'ТАЙНЫЙ УРОВЕНЬ ОТКРЫТ — ИЩИ ЕГО НИЖЕ', this.cx(), y + 14 * s, 10 * s, { align: 'center', alpha: 0.5, spacing: 2 * s });
    }
    drawText(ctx, 'СОБРАНО КРИСТАЛЛОВ: ' + SaveData.data.counters.gems + '   ·   МОНЕТ: ' + fmtNum(SaveData.data.counters.coins) + '   ·   СМЕРТЕЙ: ' + SaveData.data.counters.deaths, this.cx(), H - 26 * s, 9 * s, { align: 'center', alpha: 0.4 });
  },
  drawTitleBackdropDim(ctx, s, a) {
    ctx.save();
    ctx.globalAlpha = a;
    this.drawTitleBackdrop(ctx, s);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, this.W(), this.H());
    ctx.restore();
  },

  /* --------------------------- achievements --------------------------- */
  drawAchievements(ctx, s) {
    const W = this.W(), H = this.H();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    this.drawTitleBackdropDim(ctx, s, 0.22);
    const count = Ach.count(), total = Ach.total();
    drawText(ctx, 'ДОСТИЖЕНИЯ', this.cx(), 50 * s, 26 * s, { align: 'center', bold: true, spacing: 4 * s, outline: 3 * s });
    drawText(ctx, count + ' / ' + total, this.cx(), 72 * s, 12 * s, { align: 'center', alpha: 0.6, bold: true });
    // progress bar
    const bw = Math.min(420 * s, W * 0.5);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(this.cx() - bw / 2 + 0.5, 82 * s, bw, 7 * s);
    ctx.fillStyle = '#fff';
    ctx.fillRect(this.cx() - bw / 2 + 2, 84 * s, (bw - 4) * (count / total), 3 * s);
    ctx.restore();

    const listTop = 104 * s, listBot = H - 54 * s;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, listTop, W, listBot - listTop);
    ctx.clip();
    const rows = Math.ceil(total / 2);
    const rowH = 64 * s;
    const colW = Math.min(430 * s, (W - 90 * s) / 2);
    const x0 = (W - colW * 2 - 20 * s) / 2;
    this.scrollMax = Math.max(0, rows * rowH + 20 * s - (listBot - listTop));
    this.scroll = clamp(this.scroll, 0, this.scrollMax);
    for (let i = 0; i < total; i++) {
      const def = Ach.defs[i];
      const unlocked = Ach.isUnlocked(def.id);
      const col = i % 2, row = Math.floor(i / 2);
      const x = x0 + col * (colW + 20 * s);
      const y = listTop + 10 * s + row * rowH - this.scroll;
      if (y > listBot || y + rowH < listTop) continue;
      ctx.save();
      ctx.globalAlpha = unlocked ? 1 : 0.35;
      // icon box
      ctx.strokeStyle = unlocked ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, 44 * s, 44 * s);
      if (unlocked) {
        drawTile(ctx, 'tiles', def.icon || 41, x + 6 * s, y + 6 * s, { scale: 2 * s });
      } else {
        drawText(ctx, '?', x + 22 * s, y + 32 * s, 20 * s, { align: 'center', bold: true, alpha: 0.6 });
      }
      const name = (!unlocked && def.secret) ? '???' : def.name;
      const desc = (!unlocked && def.secret) ? 'Секретное достижение' : def.desc;
      drawText(ctx, name, x + 56 * s, y + 18 * s, 12 * s, { bold: true });
      drawText(ctx, desc, x + 56 * s, y + 34 * s, 9.5 * s, { alpha: 0.6 });
      if (unlocked) drawText(ctx, '✓', x + colW - 16 * s, y + 20 * s, 12 * s, { align: 'right', bold: true });
      ctx.restore();
    }
    ctx.restore();
    // scroll hint
    if (this.scrollMax > 0) {
      drawText(ctx, '↑↓ / КОЛЕСО — ПРОКРУТКА', this.cx(), listBot + 6 * s, 8 * s, { align: 'center', alpha: 0.35 });
    }
    drawText(ctx, 'ESC — НАЗАД', this.cx(), H - 22 * s, 9 * s, { align: 'center', alpha: 0.4, spacing: 2 * s });
  },

  /* ----------------------------- settings ----------------------------- */
  drawSettings(ctx, s) {
    const W = this.W(), H = this.H();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    this.drawTitleBackdropDim(ctx, s, 0.2);
    drawText(ctx, 'НАСТРОЙКИ', this.cx(), 54 * s, 26 * s, { align: 'center', bold: true, spacing: 4 * s, outline: 3 * s });
    drawText(ctx, '↑ ↓ — ВЫБОР   ·   ← → — ИЗМЕНИТЬ   ·   ESC — НАЗАД', this.cx(), 74 * s, 9 * s, { align: 'center', alpha: 0.45 });

    const items = this.settingsItems();
    const pw = Math.min(620 * s, W * 0.7);
    const px = (W - pw) / 2;
    const rowH = 34 * s;
    const py = 100 * s;
    const ph = items.length * rowH + 20 * s;
    this.panel(ctx, px, py, pw, ph, { ticks: true });
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const y = py + 10 * s + i * rowH;
      const selected = i === this.sel;
      if (selected) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(px + 8 * s, y, pw - 16 * s, rowH - 4 * s);
        ctx.restore();
      }
      const col = selected ? '#000' : '#fff';
      const alpha = selected ? 1 : (it.type === 'static' ? 0.5 : 0.85);
      drawText(ctx, it.label, px + 20 * s, y + 20 * s, 12 * s, { bold: true, color: col, alpha });
      // value
      let value = '';
      if (it.type === 'slider') {
        const v = it.get();
        // draw slider
        const bx = px + pw - 200 * s, by = y + 12 * s, bw = 130 * s;
        ctx.save();
        ctx.globalAlpha = selected ? 0.9 : 0.5;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, bw, 10 * s);
        ctx.fillStyle = col;
        ctx.fillRect(bx + 2, by + 2, (bw - 4) * v, 8 * s - 2);
        ctx.restore();
        drawText(ctx, Math.round(v * 100) + '%', px + pw - 24 * s, y + 20 * s, 11 * s, { align: 'right', color: col, bold: true });
      } else if (it.type === 'toggle') {
        const on = !!it.get();
        const bx = px + pw - 92 * s, by = y + 8 * s;
        ctx.save();
        ctx.globalAlpha = selected ? 0.95 : 0.6;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, 34 * s, 16 * s);
        if (on) { ctx.fillStyle = col; ctx.fillRect(bx + 3, by + 3, 12 * s, 10 * s); }
        else { ctx.fillStyle = col; ctx.fillRect(bx + 19 * s, by + 3, 12 * s, 10 * s); }
        ctx.restore();
        drawText(ctx, on ? 'ВКЛ' : 'ВЫКЛ', px + pw - 50 * s, y + 20 * s, 10 * s, { color: col, alpha: 0.8 });
      } else if (it.type === 'cycle') {
        drawText(ctx, '‹', px + pw - 210 * s, y + 21 * s, 14 * s, { color: col, alpha: 0.7 });
        drawText(ctx, it.get(), px + pw - 150 * s, y + 21 * s, 13 * s, { color: col, bold: true, align: 'center' });
        drawText(ctx, '›', px + pw - 90 * s, y + 21 * s, 14 * s, { color: col, alpha: 0.7 });
      } else if (it.type === 'static') {
        drawText(ctx, it.get(), px + pw - 24 * s, y + 20 * s, 12 * s, { align: 'right', color: col, alpha: 0.75 });
      } else if (it.type === 'action') {
        drawText(ctx, this.confirmReset === 1 ? 'НАЖМИ ENTER' : 'ENTER', px + pw - 24 * s, y + 20 * s, 9 * s, { align: 'right', color: col, alpha: 0.6 });
      }
      this.clickRects.push({
        x: px + 8 * s, y, w: pw - 16 * s, h: rowH - 4 * s, selIndex: i,
        action: () => {
          this.sel = i;
          if (it.type === 'action') it.action();
          else if (it.type === 'cycle') it.inc(1);
          else if (it.inc) it.inc(1);
        }
      });
    }
    if (this.showNoteT > 0) {
      ctx.globalAlpha = clamp(this.showNoteT, 0, 1);
      drawText(ctx, this.showNote, this.cx(), py + ph + 30 * s, 12 * s, { align: 'center', bold: true });
      ctx.globalAlpha = 1;
    }
    drawText(ctx, 'ШРИФТ ПРИМЕНЯЕТСЯ СРАЗУ · ПО УМОЛЧАНИЮ PIXELOID', this.cx(), py + ph + 54 * s, 9 * s, { align: 'center', alpha: 0.35, spacing: 1.5 * s });
  },

  /* ----------------------------- controls ----------------------------- */
  drawControls(ctx, s) {
    const W = this.W(), H = this.H();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    this.drawTitleBackdropDim(ctx, s, 0.2);
    drawText(ctx, 'УПРАВЛЕНИЕ', this.cx(), 54 * s, 26 * s, { align: 'center', bold: true, spacing: 4 * s, outline: 3 * s });
    const rows = [
      ['ДВИЖЕНИЕ', ['A', 'D'], 'или ← →'],
      ['ПРЫЖОК', ['ПРОБЕЛ'], 'дважды — двойной прыжок'],
      ['РЫВОК', ['SHIFT'], 'неуязвимость + урон врагам'],
      ['ЛЕСТНИЦА', ['W', 'S'], 'вверх / вниз'],
      ['ВЗАИМОДЕЙСТВИЕ', ['E'], 'двери, таблички, выход'],
      ['ПАУЗА', ['ESC'], 'меню паузы'],
      ['ПЕРЕЗАПУСК', ['R'], 'из меню паузы']
    ];
    const pw = Math.min(640 * s, W * 0.82);
    const px = (W - pw) / 2;
    const py = 92 * s;
    this.panel(ctx, px, py, pw, rows.length * 34 * s + 26 * s);
    rows.forEach((r, i) => {
      const y = py + 16 * s + i * 34 * s;
      drawText(ctx, r[0], px + 20 * s, y + 14 * s, 12 * s, { bold: true });
      let kx = px + 260 * s;
      for (const k of r[1]) {
        const kw = this.keycap(ctx, k, kx, y - 2 * s, s);
        kx += kw + 8 * s;
      }
      drawText(ctx, r[2], kx + 10 * s, y + 14 * s, 10 * s, { alpha: 0.5 });
    });
    // gamepad
    const gy = py + rows.length * 34 * s + 40 * s;
    this.panel(ctx, px, gy, pw, 96 * s);
    drawText(ctx, 'ГЕЙМПАД', px + 20 * s, gy + 24 * s, 12 * s, { bold: true });
    drawText(ctx, 'СТИК / D-PAD — ДВИЖЕНИЕ      A — ПРЫЖОК      X / B — РЫВОК      START — ПАУЗА', px + 20 * s, gy + 48 * s, 9.5 * s, { alpha: 0.6 });
    // pad button caps (right aligned)
    const padLabels = ['A', 'X', 'B', 'START'];
    const gap = 8 * s;
    let padW = 0;
    for (const l of padLabels) padW += Math.max(26 * s, textWidth(ctx, l, 12 * s, { bold: true }) + 16 * s) + gap;
    let kx = px + pw - 20 * s - padW;
    for (const l of padLabels) {
      kx += this.keycap(ctx, l, kx, gy + 44 * s, s * 0.9, { fill: 'rgba(255,255,255,0.8)' }) + gap;
    }
    drawText(ctx, 'ESC — НАЗАД', this.cx(), H - 22 * s, 9 * s, { align: 'center', alpha: 0.4, spacing: 2 * s });
  },

  /* ------------------------------- about ------------------------------ */

  /* ------------------------------- pause ------------------------------ */
  drawPause(ctx, s) {
    const W = this.W(), H = this.H();
    // dim the frozen game
    this.dim(ctx, 0.72);
    const pw = Math.min(430 * s, W * 0.8);
    const ph = 400 * s;
    const px = (W - pw) / 2, py = (H - ph) / 2 + 10 * s;
    this.panel(ctx, px, py, pw, ph);
    drawText(ctx, 'ПАУЗА', W / 2, py + 46 * s, 30 * s, { align: 'center', bold: true, spacing: 6 * s });
    drawText(ctx, (Game.def ? Game.def.name : '') + (Game.def && Game.def.sub ? ' · ' + Game.def.sub : ''), W / 2, py + 66 * s, 9.5 * s, { align: 'center', alpha: 0.5 });
    // stats
    const stats = [
      ['ВРЕМЯ', fmtTime(Game.levelTime)],
      ['МОНЕТЫ', String(Game.coins)],
      ['КРИСТАЛЛЫ', Game.gems + '/' + (Game.def && Game.def.gems ? Game.def.gems.length : 0)],
      ['СМЕРТИ', String(Game.deaths)]
    ];
    stats.forEach((st, i) => {
      const x = px + 30 * s + (i % 2) * (pw / 2 - 30 * s);
      const y = py + 92 * s + Math.floor(i / 2) * 30 * s;
      drawText(ctx, st[0], x, y, 9 * s, { alpha: 0.45, spacing: 1.5 * s });
      drawText(ctx, st[1], x + 84 * s, y, 11 * s, { bold: true });
    });
    // items
    const items = this.pauseItems();
    const itemH = 32 * s;
    const startY = py + 168 * s;
    items.forEach((it, i) => {
      const y = startY + i * itemH;
      const selected = i === this.sel;
      const x = px + 30 * s, w = pw - 60 * s;
      if (selected) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(x, y, w, itemH - 6 * s);
      }
      drawText(ctx, it.label, x + 14 * s, y + itemH * 0.55, 14 * s, { bold: true, color: selected ? '#000' : '#fff', alpha: selected ? 1 : 0.8 });
      if (selected) drawText(ctx, '▶', x - 12 * s, y + itemH * 0.55, 11 * s, { alpha: 0.8 });
      this.clickRects.push({
        x, y, w, h: itemH - 6 * s, selIndex: i,
        action: () => { this.sel = i; Sound.play('uiSelect'); it.action(); }
      });
    });
  },

  /* --------------------------- level complete ------------------------- */
  drawComplete(ctx, s) {
    const W = this.W(), H = this.H();
    this.dim(ctx, 0.78);
    const d = this.completeData;
    if (!d) return;
    const pw = Math.min(520 * s, W * 0.86);
    const ph = 420 * s;
    const px = (W - pw) / 2, py = (H - ph) / 2;
    this.panel(ctx, px, py, pw, ph);
    drawText(ctx, d.isBoss ? 'БЕЗДНА ЗАКРЫТА' : 'УРОВЕНЬ ПРОЙДЕН', W / 2, py + 48 * s, 22 * s, { align: 'center', bold: true, spacing: 4 * s, outline: 3 * s });
    drawText(ctx, d.def.name + ' · ' + (d.def.sub || ''), W / 2, py + 78 * s, 10 * s, { align: 'center', alpha: 0.55 });
    // big emblem
    const gemsFull = d.gemsTotal > 0 && d.gems >= d.gemsTotal;
    drawTile(ctx, 'tiles', d.isBoss ? 216 : gemsFull ? 21 : 56, W / 2 - 24 * s, py + 84 * s, { scale: 3 * s, alpha: 0.95 });
    const rows = [
      ['ВРЕМЯ', fmtTime(d.time)],
      ['МОНЕТЫ', d.coins + ' / ' + (Game.def && Game.def.coins ? Game.def.coins.length : 0)],
      ['КРИСТАЛЛЫ', d.gems + ' / ' + d.gemsTotal],
      ['СМЕРТИ', String(d.deaths)]
    ];
    rows.forEach((r, i) => {
      const y = py + 158 * s + i * 26 * s;
      drawText(ctx, r[0], px + 40 * s, y, 10 * s, { alpha: 0.5, spacing: 2 * s });
      drawText(ctx, r[1], px + pw - 40 * s, y, 13 * s, { align: 'right', bold: true });
    });
    // rank
    let stars = 1;
    if (d.deaths === 0) stars++;
    if (d.gemsTotal === 0 || d.gems >= d.gemsTotal) stars++;
    if (d.time < 90) stars++;
    stars = Math.min(4, stars);
    drawText(ctx, 'РАНГ', W / 2, py + 274 * s, 9 * s, { align: 'center', alpha: 0.5, spacing: 3 * s });
    for (let i = 0; i < 4; i++) {
      const x = W / 2 - 3 * 20 * s + i * 20 * s;
      drawTile(ctx, 'tiles', i < stars ? 21 : 20, x, py + 282 * s, { scale: 1.1 * s, alpha: i < stars ? 1 : 0.18 });
    }
    const items = this.completeItems();
    const itemH = 34 * s;
    items.forEach((it, i) => {
      const y = py + 320 * s + i * itemH;
      const selected = i === this.sel;
      const x = px + 50 * s, w = pw - 100 * s;
      if (selected) { ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(x, y, w, itemH - 6 * s); }
      drawText(ctx, it.label, x + w / 2, y + itemH * 0.55, 15 * s, { align: 'center', bold: true, color: selected ? '#000' : '#fff', alpha: selected ? 1 : 0.85 });
      this.clickRects.push({ x, y, w, h: itemH - 6 * s, selIndex: i, action: () => { this.sel = i; Sound.play('uiSelect'); it.action(); } });
    });
  },

  /* -------------------------------- intro ----------------------------- */
  drawIntro(ctx, s) {
    const W = this.W(), H = this.H();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    // scanline-ish backdrop
    ctx.save();
    for (let i = 0; i < 30; i++) {
      ctx.globalAlpha = 0.05 + (i % 3) * 0.01;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, (i * 37 + this.t * 6) % H, W, 1);
    }
    ctx.restore();
    const page = STORY_LINES[Math.min(this.storyPage, STORY_LINES.length - 1)];
    const chars = Math.floor(this.storyT / 0.024);
    const shown = page.slice(0, chars);
    const lines = shown.split('\n');
    const lh = 26 * s;
    const startY = H / 2 - (lines.length * lh) / 2;
    lines.forEach((ln, i) => {
      drawText(ctx, ln, W / 2, startY + i * lh, 15 * s, { align: 'center', alpha: 0.9, spacing: 1.5 * s });
    });
    // blinking continue
    if (Math.floor(this.t * 2) % 2 === 0 && chars >= page.length) {
      drawText(ctx, 'ENTER — ДАЛЬШЕ', W / 2, H - 54 * s, 10 * s, { align: 'center', alpha: 0.5, spacing: 3 * s });
    }
    drawText(ctx, 'ESC — ПРОПУСТИТЬ', W / 2, H - 30 * s, 8.5 * s, { align: 'center', alpha: 0.3 });
  },

  /* ------------------------------- victory ---------------------------- */
  drawVictory(ctx, s) {
    const W = this.W(), H = this.H();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    this.drawTitleBackdropDim(ctx, s, 0.5);
    drawText(ctx, 'КОНЕЦ', W / 2, H * 0.32, 44 * s, { align: 'center', bold: true, spacing: 12 * s, outline: 4 * s });
    drawText(ctx, 'ГЛАЗ БЕЗДНЫ ЗАКРЫТ', W / 2, H * 0.4, 14 * s, { align: 'center', alpha: 0.7, spacing: 4 * s });
    drawText(ctx, 'Спасибо, что дошёл до конца. Мир снова стал чёрно-белым —', W / 2, H * 0.52, 11 * s, { align: 'center', alpha: 0.55 });
    drawText(ctx, 'и это лучший цвет, который у нас есть.', W / 2, H * 0.52 + 18 * s, 11 * s, { align: 'center', alpha: 0.55 });
    const stats = [
      ['ДОСТИЖЕНИЯ', Ach.count() + '/' + Ach.total()],
      ['МОНЕТЫ', fmtNum(SaveData.data.counters.coins)],
      ['СМЕРТИ', String(SaveData.data.counters.deaths)],
      ['ВРЕМЯ', fmtTimeShort(SaveData.data.counters.playTime)]
    ];
    stats.forEach((st, i) => {
      const x = W / 2 + (i - 1.5) * 130 * s;
      drawText(ctx, st[0], x, H * 0.66, 8 * s, { align: 'center', alpha: 0.4, spacing: 2 * s });
      drawText(ctx, st[1], x, H * 0.66 + 20 * s, 15 * s, { align: 'center', bold: true });
    });
    drawText(ctx, 'ENTER — В ГЛАВНОЕ МЕНЮ', W / 2, H - 46 * s, 10 * s, { align: 'center', alpha: 0.45 + 0.2 * Math.sin(this.t * 3), spacing: 2 * s });
  },

  /* --------------------------- touch controls -------------------------- */
  touchEnabled() { return Input.touchMode && !Input.touchHidden; },
  layoutTouch() {
    const W = this.W(), H = this.H();
    const s = this.s();
    const r = 46 * s;
    return [
      { a: 'left', x: 40 * s, y: H - 90 * s, r },
      { a: 'right', x: 40 * s + r * 2.2, y: H - 90 * s, r },
      { a: 'jump', x: W - 60 * s, y: H - 100 * s, r: r * 1.15 },
      { a: 'dash', x: W - 60 * s - r * 2.4, y: H - 70 * s, r: r * 0.85 },
      { a: 'pause', x: W - 40 * s, y: 40 * s, r: r * 0.6 }
    ];
  },
  drawTouch(ctx, s) {
    if (!this.touchEnabled()) return;
    ctx.save();
    for (const b of this.layoutTouch()) {
      const on = Input.touch[b.a];
      ctx.globalAlpha = on ? 0.5 : 0.18;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
      const label = { left: '◀', right: '▶', jump: '▲', dash: '»', pause: 'II' }[b.a];
      drawText(ctx, label, b.x, b.y + 6 * s, 16 * s, { align: 'center', bold: true, color: '#000', alpha: 0.9 });
    }
    ctx.restore();
  }
};

const STORY_LINES = [
  'В начале был бит.\nОдин. Белый на чёрном.',
  'Потом появился второй —\nи мир треснул пополам.',
  'Ты — МОНОБОТЯРА.\nПоследняя машина, что ещё ходит.',
  'Внизу — катакомбы.\nДальше — лес.\nВыше — небо.\nА за небом — ГЛАЗ.',
  'Он смотрит.\nНе дай ему открыться до конца.'
];
