'use strict';
/* =========================================================================
   Boot, main loop, scene switching, touch input, transitions
   ========================================================================= */

const App = {
  scene: 'boot',         // boot | play | menu
  last: 0,
  acc: 0,
  fps: 0,
  fpsAcc: 0,
  fpsFrames: 0,
  fade: { a: 0, target: 0, speed: 3 },
  bootProgress: 0,
  touchPointers: {},

  async boot() {
    const fill = document.getElementById('bootFill');
    const text = document.getElementById('bootText');
    const setProgress = (p, msg) => {
      this.bootProgress = p;
      if (fill) fill.style.width = Math.round(clamp(p, 0.02, 1) * 100) + '%';
      if (text && msg) text.textContent = msg;
    };
    Settings.load();
    SaveData.load();
    Input.init();
    Stage.init();
    UI.init();
    setProgress(0.05, 'загрузка шрифтов…');
    await loadFonts((p) => setProgress(0.05 + p * 0.5));
    setProgress(0.6, 'загрузка тайлов…');
    await loadAssets((p) => setProgress(0.6 + p * 0.32));
    setProgress(0.98, 'сборка мира…');
    this.bindGlobalEvents();
    await new Promise((r) => setTimeout(r, 120));
    setProgress(1, 'готово');
    const bootEl = document.getElementById('boot');
    if (bootEl) bootEl.classList.add('hide');
    setTimeout(() => { if (bootEl) bootEl.remove(); }, 600);
    this.scene = 'menu';
    UI.screen = 'title';
    UI.openScreen('title');
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  },

  bindGlobalEvents() {
    window.addEventListener('pointerdown', (e) => {
      if (window.Sound) Sound.unlock();
      Input.mouse.down = true;
      Input.mouse.justPressed = true;
      Input.mouse.x = e.clientX;
      Input.mouse.y = e.clientY;
      Input.mouse.active = true;
      UI.mouseVisible = true;
      UI.mouseIdle = 0;
      if (e.pointerType === 'touch') {
        Input.touchMode = true;
        this.handleTouchStart(e);
      }
    }, { passive: true });
    window.addEventListener('pointerup', (e) => {
      Input.mouse.down = false;
      Input.mouse.justReleased = true;
      if (e.pointerType === 'touch') this.handleTouchEnd(e);
    }, { passive: true });
    window.addEventListener('pointercancel', (e) => {
      if (e.pointerType === 'touch') this.handleTouchEnd(e);
    }, { passive: true });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM' && !e.repeat) {
        const muted = Sound.toggleMute();
        UI.showNote = muted ? 'ЗВУК ВЫКЛЮЧЕН' : 'ЗВУК ВКЛЮЧЁН';
        UI.showNoteT = 1.4;
      }
      if (e.code === 'KeyF' && !e.repeat) {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => { });
        } else if (document.exitFullscreen) document.exitFullscreen().catch(() => { });
      }
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    // pause when window loses focus during play
    window.addEventListener('blur', () => {
      if (this.scene === 'play' && UI.screen === null) UI.openPause();
    });
  },

  handleTouchStart(e) {
    if (this.scene !== 'play' || UI.screen !== null) return;
    const b = this.hitTouchButton(e.clientX, e.clientY);
    if (b) {
      Input.touch[b.a] = true;
      Input.touchPressed[b.a] = true;
      this.touchPointers[e.pointerId] = b.a;
    }
  },
  handleTouchEnd(e) {
    const a = this.touchPointers[e.pointerId];
    if (a) {
      Input.touch[a] = false;
      delete this.touchPointers[e.pointerId];
    }
  },
  hitTouchButton(x, y) {
    for (const b of UI.layoutTouch()) {
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy < (b.r * 1.35) * (b.r * 1.35)) return b;
    }
    return null;
  },

  startLevel(id) {
    this.fadeTo(1, 0.12, () => {
      this.scene = 'play';
      UI.screen = null;
      Game.start(id);
      this.fadeTo(0, 0.28);
    });
  },
  toTitle() {
    this.fadeTo(1, 0.15, () => {
      Game.state = 'idle';
      this.scene = 'menu';
      UI.openScreen('title');
      Sound.playMusic('menu', { force: true });
      this.fadeTo(0, 0.3);
    });
  },
  toVictory() {
    this.scene = 'menu';
    UI.screen = 'victory';
    Sound.playMusic('victory', { force: true });
  },

  fadeTo(target, speed, cb) {
    this.fade.target = target;
    this.fade.speed = 1 / Math.max(0.05, speed);
    this.fade.onDone = cb;
  },

  update(dt) {
    Input.pollGamepad();
    if (this.scene === 'play' && UI.screen === null) {
      Game.update(dt);
    } else {
      UI.update(dt);
    }
    // fade
    const f = this.fade;
    if (f.a !== f.target) {
      const dir = Math.sign(f.target - f.a);
      f.a = clamp(f.a + dir * f.speed * dt, 0, 1);
      if (Math.abs(f.a - f.target) < 0.02) {
        f.a = f.target;
        if (f.a >= 1 && f.onDone) { const cb = f.onDone; f.onDone = null; cb(); }
      }
    }
    Input.endFrame();
  },

  draw() {
    if (this.scene === 'play') {
      if (Game.state !== 'idle') Game.draw();
    } else {
      const ctx = Stage.wctx;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    UI.draw(Stage.uctx);
    this.drawOverlay(Stage.uctx);
  },

  drawOverlay(ctx) {
    const dpr = Stage.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = Stage.cssW, H = Stage.cssH;
    const s = Stage.uiScale();
    // fade
    if (this.fade.a > 0.001) {
      ctx.save();
      ctx.globalAlpha = this.fade.a;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // fps
    if (Settings.get('showFps')) {
      ctx.save();
      drawText(ctx, this.fps.toFixed(0) + ' FPS', 10, H - 12, 10, { alpha: 0.6, bold: true });
      ctx.restore();
    }
    // mute indicator
    if (Sound.muted) {
      ctx.save();
      drawText(ctx, 'ЗВУК ВЫКЛ (M)', W - 10, H - 12, 9, { align: 'right', alpha: 0.35 });
      ctx.restore();
    }
  },

  frame(t) {
    const raw = (t - this.last) / 1000;
    this.last = t;
    const dt = Math.min(0.05, Math.max(0.0001, raw));
    this.fpsAcc += raw; this.fpsFrames++;
    if (this.fpsAcc > 0.5) { this.fps = this.fpsFrames / this.fpsAcc; this.fpsAcc = 0; this.fpsFrames = 0; }
    this.update(dt);
    this.draw();
    requestAnimationFrame((tt) => this.frame(tt));
  }
};

/* fix UI hooks used by Game */
UI.nextFromComplete = function () {
  const d = this.completeData;
  this.screen = null;
  if (d && d.isBoss) { App.toVictory(); return; }
  if (d && d.next) App.startLevel(d.next.id);
  else App.toTitle();
};

window.addEventListener('DOMContentLoaded', () => {
  App.boot();
});
