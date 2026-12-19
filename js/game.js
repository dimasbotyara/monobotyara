'use strict';
/* =========================================================================
   Game: level runtime, camera, HUD, progression, effects
   ========================================================================= */

const Game = {
  state: 'idle',          // idle | play | dying | complete | paused
  def: null,
  level: null,
  levelIndex: 0,
  player: null,
  enemies: [],
  pickups: [],
  movers: [],
  doors: [],
  springs: [],
  checkpoints: [],
  saws: [],
  signs: [],
  secrets: [],
  projectiles: [],
  boss: null,
  particles: new Particles(520),
  ambient: null,
  cam: { x: 0, y: 0, tx: 0, ty: 0, shakeT: 0, shakeMag: 0, ox: 0, oy: 0 },
  time: 0,
  levelTime: 0,
  coins: 0,
  gems: 0,
  keys: 0,
  deaths: 0,
  kills: 0,
  hint: { text: '', t: 0, max: 0 },
  floats: [],
  hintTriggers: [],
  collected: new Set(),
  openedDoors: new Set(),
  checkpoint: null,
  hitStopT: 0,
  introT: 0,
  respawnT: 0,
  bossFight: false,
  flawlessBoss: true,
  noJumpRun: true,
  banners: [],
  usedCheckpoint: false,
  lastSignRead: null,
  signText: null,
  signT: 0,

  onResize() { },

  /* ----------------------------- lifecycle ---------------------------- */
  start(id, opts) {
    opts = opts || {};
    const def = levelById(id);
    if (!def) { console.warn('no level', id); return; }
    this.def = def;
    this.levelIndex = LEVELS.indexOf(def);
    this.level = new Level(def);
    this.time = 0;
    this.levelTime = 0;
    this.coins = 0;
    this.gems = 0;
    this.keys = 0;
    this.deaths = 0;
    this.kills = 0;
    this.projectiles = [];
    this.enemies = [];
    this.pickups = [];
    this.movers = [];
    this.doors = [];
    this.springs = [];
    this.checkpoints = [];
    this.saws = [];
    this.signs = [];
    this.secrets = [];
    this.boss = null;
    this.bossFight = false;
    this.flawlessBoss = true;
    this.noJumpRun = true;
    this.floats = [];
    this.banners = [];
    this.hintTriggers = [];
    this.collected = new Set();
    this.openedDoors = new Set();
    this.checkpoint = null;
    this.usedCheckpoint = false;
    this.particles.clear();
    this.ambient = new Ambient(this.level.theme);
    this.state = 'play';
    this.buildEntities();
    const sp = def.spawn || [2, 4];
    this.player = new Player(this, sp[0], sp[1]);
    this.cam.x = clamp(this.player.cx - VIEW_W / 2, 0, Math.max(0, this.level.pxW - VIEW_W));
    this.cam.y = clamp(this.player.cy - VIEW_H / 2, 0, Math.max(0, this.level.pxH - VIEW_H));
    this.introT = 2.6;
    this.showHint(def.startHint || '', 0.001);
    Sound.playMusic(def.music || this.level.theme);
    Sound.setPaused(false);
    SaveData.data.levelIndex = this.levelIndex;
    SaveData.save();
  },

  buildEntities() {
    const d = this.def, g = this;
    const key = (x, y) => x + ',' + y;
    for (const c of d.coins || []) {
      const x = c[0], y = c[1];
      if (this.collected.has('c' + key(x, y))) continue;
      this.pickups.push(new Pickup(g, x, y, c[2] || 'coin'));
    }
    for (const c of d.gems || []) {
      if (this.collected.has('c' + key(c[0], c[1]))) continue;
      this.pickups.push(new Pickup(g, c[0], c[1], 'gem'));
    }
    for (const c of d.hearts || []) {
      if (this.collected.has('c' + key(c[0], c[1]))) continue;
      this.pickups.push(new Pickup(g, c[0], c[1], 'heart'));
    }
    for (const c of d.keys || []) {
      if (this.collected.has('c' + key(c[0], c[1]))) continue;
      this.pickups.push(new Pickup(g, c[0], c[1], 'key'));
    }
    for (const c of d.shields || []) {
      if (this.collected.has('c' + key(c[0], c[1]))) continue;
      this.pickups.push(new Pickup(g, c[0], c[1], 'shield'));
    }
    for (const e of d.enemies || []) {
      this.enemies.push(new Enemy(g, e.x, e.y, e.t, { dir: e.dir, range: e.range, rate: e.rate, noEdge: e.noEdge }));
    }
    for (const m of d.movers || []) this.movers.push(new Mover(g, m));
    for (const s of d.springs || []) this.springs.push(new Spring(g, s[0], s[1]));
    for (const s of d.saws || []) this.saws.push(new Saw(g, s));
    for (const c of d.checkpoints || []) this.checkpoints.push(new Checkpoint(g, c[0], c[1]));
    for (const s of d.signs || []) this.signs.push({ x: s.x * TS + TS / 2, y: s.y * TS, text: s.text, read: false });
    for (const s of d.secrets || []) this.secrets.push(Object.assign({ found: false }, s));
    for (const ddef of d.doors || []) {
      const door = new Door(g, ddef);
      const k = ddef.x + ',' + ddef.y;
      if (this.openedDoors.has(k)) { door.locked = false; door.open = true; door.solid = false; door.openT = 1; }
      this.doors.push(door);
    }
    if (d.exit) this.doors.push(new Door(g, Object.assign({}, d.exit, { exit: true, locked: false })));
    if (d.boss) this.boss = new Boss(g, d.boss);
    for (const h of d.hints || []) this.hintTriggers.push({ x: h.x * TS, text: h.text, fired: false });
  },

  restartFromCheckpoint() {
    const cp = this.checkpoint;
    const keep = {
      coins: this.coins, gems: this.gems, keys: this.keys, deaths: this.deaths, kills: this.kills,
      collected: new Set(this.collected), openedDoors: new Set(this.openedDoors), time: this.levelTime
    };
    this.enemies = [];
    this.pickups = [];
    this.projectiles = [];
    this.movers = [];
    this.doors = [];
    this.springs = [];
    this.checkpoints = [];
    this.saws = [];
    this.signs = [];
    this.secrets = [];
    this.boss = null;
    this.collected = keep.collected;
    this.openedDoors = keep.openedDoors;
    this.buildEntities();
    this.level = new Level(this.def);
    this.coins = keep.coins;
    this.gems = keep.gems;
    this.keys = keep.keys;
    this.levelTime = keep.time;
    const sp = cp ? [cp.tx, cp.ty] : (this.def.spawn || [2, 4]);
    this.player.x = sp[0] * TS + 3;
    this.player.y = sp[1] * TS;
    this.player.respawn(this.player.x, this.player.y);
    this.cam.x = clamp(this.player.cx - VIEW_W / 2, 0, Math.max(0, this.level.pxW - VIEW_W));
    this.cam.y = clamp(this.player.cy - VIEW_H / 2, 0, Math.max(0, this.level.pxH - VIEW_H));
    this.state = 'play';
    this.particles.clear();
    this.introT = 0;
    this.ambient = new Ambient(this.level.theme);
    if (this.def.boss) { this.boss = new Boss(this, this.def.boss); this.bossFight = false; this.flawlessBoss = true; }
  },

  setCheckpoint(cp) {
    this.checkpoint = { tx: Math.round(cp.x / TS), ty: Math.round(cp.y / TS) - 1 };
    this.usedCheckpoint = true;
  },

  /* ------------------------------ effects ----------------------------- */
  sfx(name, opts) { Sound.play(name, opts); },
  shake(mag, t) {
    if (!Settings.get('shake')) return;
    this.cam.shakeMag = Math.max(this.cam.shakeMag, mag);
    this.cam.shakeT = Math.max(this.cam.shakeT, t);
  },
  hitStop(t) { this.hitStopT = Math.max(this.hitStopT, t); },
  showHint(text, dur) {
    if (!text) return;
    this.hint.text = text;
    this.hint.t = dur || 2.4;
    this.hint.max = this.hint.t;
  },
  addFloat(text, x, y, color) {
    this.floats.push({ text, x, y, t: 0, life: 0.9, color: color || '#fff' });
  },

  onEnemyKilled(e) {
    this.kills++;
    SaveData.data.counters.kills++;
    this.addFloat('+5', e.cx, e.y - 4, '#fff');
    Ach.check();
  },
  onPlayerDeath(cause) {
    if (this.state === 'dying') return;
    this.deaths++;
    SaveData.data.counters.deaths++;
    SaveData.save();
    this.state = 'dying';
    this.respawnT = 1.05;
    this.sfx('death');
    this.shake(8, 0.5);
    this.particles.burstPixels(this.player.cx, this.player.cy, 18, 0);
    this.particles.ring(this.player.cx, this.player.cy, 4, 40, 0.6);
    this.flawlessBoss = false;
    Sound.setPaused(true);
    setTimeout(() => { if (this.state === 'dying' || this.state === 'play') Sound.setPaused(false); }, 900);
    Ach.check();
  },
  onBossDefeated() {
    SaveData.data.flags.bossKilled = true;
    if (this.flawlessBoss) SaveData.data.flags.bossFlawless = true;
    SaveData.save();
    Ach.check();
    this.sfx('win');
    this.shake(12, 1.4);
    for (let i = 0; i < 26; i++) {
      setTimeout(() => {
        this.particles.burstPixels(this.boss.x + randRange(-40, 40), this.boss.y + randRange(-30, 30), 5, 0);
        this.sfx('explode', { vol: 0.5 });
        this.shake(5, 0.2);
      }, i * 70);
    }
    setTimeout(() => this.completeLevel(true), 2300);
  },
  completeLevel(isBoss) {
    if (this.state === 'complete') return;
    this.state = 'complete';
    const id = this.def.id;
    const gemsTotal = (this.def.gems || []).length;
    const rec = {
      cleared: true,
      time: this.levelTime,
      coins: this.coins,
      gems: this.gems,
      gemsTotal,
      deaths: this.deaths,
      last: Date.now()
    };
    const prev = SaveData.data.records[id];
    if (!prev || rec.time < prev.time || prev.deaths > rec.deaths) {
      SaveData.data.records[id] = Object.assign({}, prev, rec, {
        bestTime: prev && prev.bestTime ? Math.min(prev.bestTime, rec.time) : rec.time,
        bestCoins: prev && prev.bestCoins ? Math.max(prev.bestCoins, rec.coins) : rec.coins,
        bestGems: prev && prev.bestGems ? Math.max(prev.bestGems, rec.gems) : rec.gems,
        cleared: true
      });
    }
    SaveData.data.counters.levelsCleared++;
    SaveData.data.counters.gems += this.gems;
    // flags for achievements
    if (this.deaths === 0) SaveData.data.flags.deathless = true;
    if (this.levelTime < 75) SaveData.data.flags.speedClear = true;
    if (this.kills === 0) SaveData.data.flags.pacifist = true;
    if (this.coins === 0) SaveData.data.flags.ascetic = true;
    if (gemsTotal > 0 && this.gems >= gemsTotal) SaveData.data.flags.allGemsLevel = true;
    if (this.player.jumpsMade === 0) SaveData.data.flags.noJumpClear = true;
    // unlock next
    const next = nextLevelOf(this.def.id);
    if (next) SaveData.data.unlocked[next.id] = true;
    // world completion flags
    const worldDef = WORLDS[this.def.world];
    if (worldDef) {
      const allDone = worldDef.levelIds.every((lid) => {
        const r = SaveData.data.records[lid];
        return r && r.cleared;
      });
      if (allDone) SaveData.data.flags['world' + (this.def.world + 1)] = true;
    }
    if (isBoss) SaveData.data.flags.world3 = true;
    checkGlobalAchievements();
    SaveData.save();
    Ach.check();
    Sound.playMusic(isBoss ? 'victory' : 'victory', { force: true });
    UI.openLevelComplete({
      def: this.def,
      time: this.levelTime,
      coins: this.coins,
      gems: this.gems,
      gemsTotal,
      deaths: this.deaths,
      kills: this.kills,
      isBoss,
      next
    });
  },

  /* ------------------------------- update ----------------------------- */
  update(dt) {
    if (this.state === 'idle') return;
    this.time += dt;
    if (this.hitStopT > 0) { this.hitStopT -= dt; dt *= 0.15; }
    if (this.state === 'play') this.levelTime += dt;
    this.updateCamera(dt);
    this.particles.update(dt);
    this.ambient && this.ambient.update(dt, this.cam.x);
    this.level.updateCrumble(dt);

    if (this.state === 'dying') {
      this.player.update(dt);
      this.respawnT -= dt;
      if (this.respawnT <= 0) this.restartFromCheckpoint();
      this.updateFloats(dt);
      return;
    }
    if (this.state === 'complete') {
      this.player.update(dt);
      this.updateFloats(dt);
      for (const p of this.pickups) p.update(dt);
      return;
    }

    if (this.introT > 0) this.introT -= dt;
    if (this.hint.t > 0) this.hint.t -= dt;
    if (this.signT > 0) this.signT -= dt;

    /* pause */
    if (Input.pressed('pause')) {
      UI.openPause();
      return;
    }

    const p = this.player;
    p.update(dt);

    for (const e of this.enemies) e.update(dt);
    this.enemies = this.enemies.filter((e) => !e.dead);
    for (const m of this.movers) m.update(dt);
    for (const s of this.springs) s.update(dt);
    for (const s of this.saws) s.update(dt);
    for (const c of this.checkpoints) c.update(dt);
    for (const d of this.doors) d.update(dt);
    for (const pr of this.projectiles) pr.update(dt);
    this.projectiles = this.projectiles.filter((pr) => !pr.dead);
    if (this.boss) {
      this.boss.update(dt);
      if (this.boss.state !== 'intro' && !this.bossFight) this.bossFight = true;
      if (this.boss.state === 'slam' && !this.boss.slamDone && this.boss.stateT > 1.0) {
        this.boss.slamDone = true;
        const gy = this.level.pxH - 4 * TS;
        this.boss.spawnShockwave(this.boss.x, gy);
        this.boss.spawnShockwave(this.boss.x, gy);
        this.shake(9, 0.4);
        this.sfx('explode');
      }
      if (this.boss.state !== 'slam') this.boss.slamDone = false;
    }

    /* pickups */
    for (const pk of this.pickups) {
      pk.update(dt);
      if (!pk.dead && aabb(pk.box, p.box)) {
        pk.collect(p);
        this.collected.add(pk.key);
      }
    }
    this.pickups = this.pickups.filter((pk) => !pk.dead);

    /* secrets */
    for (const s of this.secrets) {
      if (s.found) continue;
      if (aabb(p.box, { x: s.x * TS, y: s.y * TS, w: s.w * TS, h: s.h * TS })) {
        s.found = true;
        SaveData.data.counters.secrets++;
        SaveData.save();
        this.sfx('secret');
        Sound.playMusic('secret');
        setTimeout(() => Sound.playMusic(this.def.music || this.level.theme, { force: true }), 4200);
        this.addBanner('СЕКРЕТ НАЙДЕН', s.name || '');
        this.shake(4, 0.3);
        Ach.check();
      }
    }

    /* signs */
    this.signText = null;
    let nearest = null, nd = 1e9;
    for (const s of this.signs) {
      const d = Math.abs(s.x - p.cx) + Math.abs(s.y - p.cy) * 0.5;
      if (d < 34 && d < nd) { nd = d; nearest = s; }
    }
    if (nearest) {
      this.signText = nearest.text;
      if (!nearest.read) {
        nearest.read = true;
        SaveData.data.counters.signs++;
        SaveData.save();
        this.sfx('uiSelect', { vol: 0.5 });
        Ach.check();
      }
    }

    /* hint triggers */
    for (const h of this.hintTriggers) {
      if (!h.fired && p.cx > h.x) {
        h.fired = true;
        this.showHint(h.text, 3.4);
      }
    }

    /* exit */
    for (const d of this.doors) {
      if (!d.exit || d.open) continue;
      if (aabb(p.box, d.box)) {
        this.completeLevel(false);
        return;
      }
    }

    /* floats */
    this.updateFloats(dt);
    // dash cooldown reset when grounded
    if (p.onGround && p.dashCd <= 0) p.dashesLeft = 1;
    // playtime counter
    SaveData.data.counters.playTime += dt;
    if (p.jumpsMade > 0) this.noJumpRun = false;
  },

  updateFloats(dt) {
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.t += dt;
      f.y -= dt * 22;
      if (f.t > f.life) this.floats.splice(i, 1);
    }
  },

  updateCamera(dt) {
    const p = this.player;
    if (!p) return;
    const smooth = Settings.get('smoothCam') ? 1 - Math.pow(0.0008, dt) : 1;
    const lookX = clamp(p.vx * 0.28, -52, 52);
    const lookY = clamp(p.vy * 0.1, -26, 34);
    const tx = p.cx - VIEW_W / 2 + lookX;
    const ty = p.cy - VIEW_H / 2 + lookY - 8;
    this.cam.tx = clamp(tx, 0, Math.max(0, this.level.pxW - VIEW_W));
    this.cam.ty = clamp(ty, 0, Math.max(0, this.level.pxH - VIEW_H));
    if (this.state === 'dying') {
      this.cam.x = lerp(this.cam.x, this.cam.tx, 0.06);
      this.cam.y = lerp(this.cam.y, this.cam.ty, 0.06);
    } else {
      this.cam.x = lerp(this.cam.x, this.cam.tx, smooth);
      this.cam.y = lerp(this.cam.y, this.cam.ty, smooth);
    }
    if (this.cam.shakeT > 0) {
      this.cam.shakeT -= dt;
      const k = clamp(this.cam.shakeT * 4, 0, 1);
      this.cam.ox = randRange(-1, 1) * this.cam.shakeMag * k;
      this.cam.oy = randRange(-1, 1) * this.cam.shakeMag * k;
      if (this.cam.shakeT <= 0) { this.cam.shakeMag = 0; this.cam.ox = 0; this.cam.oy = 0; }
    } else { this.cam.ox = 0; this.cam.oy = 0; }
  },

  addBanner(text, sub) {
    this.banners.push({ text, sub, t: 0, life: 2.6 });
  },

  /* -------------------------------- draw ------------------------------ */
  draw() {
    const ctx = Stage.wctx;
    const cam = { x: this.cam.x + this.cam.ox, y: this.cam.y + this.cam.oy };
    ctx.imageSmoothingEnabled = false;
    this.level.drawBackground(ctx, cam, this.time);
    this.ambient && this.ambient.draw(ctx);
    this.level.drawDecor(ctx, cam, false);
    this.level.drawTerrain(ctx, cam, this.time);

    /* anchors / markers under entities */
    for (const s of this.springs) s.draw(ctx, cam);
    for (const c of this.checkpoints) c.draw(ctx, cam);
    for (const d of this.doors) d.draw(ctx, cam);
    for (const m of this.movers) m.draw(ctx, cam);
    for (const s of this.saws) s.draw(ctx, cam);
    for (const pk of this.pickups) pk.draw(ctx, cam);
    for (const e of this.enemies) e.draw(ctx, cam);
    if (this.boss) this.boss.draw(ctx, cam);
    for (const pr of this.projectiles) pr.draw(ctx, cam);
    this.player.draw(ctx, cam);
    this.particles.draw(ctx);
    this.level.drawForeground(ctx, cam, this.time);

    /* vignette-ish scanline overlay is drawn on the UI canvas */
  },

  /* ------------------------------- HUD -------------------------------- */
  drawHUD(ctx, s) {
    const x0 = Stage.uiLeft, y0 = Stage.uiTop, W = Stage.uiW, H = Stage.uiH;
    const k = s; // pixels per virtual pixel
    const pad = Math.round(14 * k);
    ctx.save();
    // hurt vignette flash
    if (this.player && this.player.invuln > 0 && this.player.hurtFlash > 0) {
      ctx.globalAlpha = clamp(this.player.hurtFlash * 1.6, 0, 0.4);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = Math.round(28 * k);
      ctx.strokeRect(x0 + 2, y0 + 2, W - 4, H - 4);
      ctx.globalAlpha = 1;
    }
    // hearts
    const p = this.player;
    if (p) {
      for (let i = 0; i < p.maxHearts; i++) {
        const filled = i < p.hearts;
        ctx.globalAlpha = filled ? 1 : 0.22;
        drawTile(ctx, 'tiles', 41, x0 + pad + i * 22 * k, y0 + pad, { scale: 1.15 * k });
      }
      ctx.globalAlpha = 1;
      // dash meter
      const dx = x0 + pad, dy = y0 + pad + 26 * k;
      const ready = p.dashCd <= 0 && p.dashesLeft > 0;
      ctx.globalAlpha = ready ? 0.95 : 0.3;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = Math.max(1, 1.5 * k);
      ctx.beginPath();
      ctx.moveTo(dx + 6 * k, dy + 2 * k);
      ctx.lineTo(dx + 12 * k, dy + 6 * k);
      ctx.lineTo(dx + 6 * k, dy + 10 * k);
      ctx.stroke();
      if (!ready) {
        ctx.fillStyle = '#fff';
        const f = 1 - clamp(p.dashCd / PHY.dashCd, 0, 1);
        ctx.fillRect(dx + 16 * k, dy + 8 * k, 26 * k * f, 2.5 * k);
      } else {
        ctx.fillStyle = '#fff';
        ctx.fillRect(dx + 16 * k, dy + 8 * k, 26 * k, 2.5 * k);
      }
      ctx.globalAlpha = 1;
      // shield timer
      if (p.shieldTimer > 0) {
        ctx.globalAlpha = 0.8;
        drawTile(ctx, 'tiles', 82, x0 + pad + 50 * k, dy - 4 * k, { scale: 0.9 * k });
        ctx.fillStyle = '#fff';
        ctx.fillRect(x0 + pad + 64 * k, dy + 6 * k, 30 * k * clamp(p.shieldTimer / 9, 0, 1), 2 * k);
        ctx.globalAlpha = 1;
      }
      // keys
      if (this.keys > 0) {
        drawTile(ctx, 'tiles', 96, x0 + pad + 50 * k, y0 + pad + 2 * k, { scale: 0.9 * k });
        drawText(ctx, 'x' + this.keys, x0 + pad + 66 * k, y0 + pad + 17 * k, 12 * k, { bold: true, alpha: 0.9 });
      }
    }
    // coins + gems
    ctx.globalAlpha = 0.95;
    drawTile(ctx, 'tiles', 2, x0 + W - pad - 74 * k, y0 + pad + 1 * k, { scale: 1.05 * k });
    drawText(ctx, fmtNum(this.coins), x0 + W - pad - 58 * k, y0 + pad + 18 * k, 15 * k, { bold: true });
    const gemsTotal = (this.def && this.def.gems ? this.def.gems.length : 0);
    if (gemsTotal) {
      drawTile(ctx, 'tiles', 21, x0 + W - pad - 30 * k, y0 + pad + 1 * k, { scale: 1.05 * k });
      drawText(ctx, this.gems + '/' + gemsTotal, x0 + W - pad - 14 * k, y0 + pad + 18 * k, 13 * k, { bold: true, align: 'right' });
    }
    ctx.globalAlpha = 1;
    // level title + time (top center)
    if (this.def) {
      ctx.globalAlpha = 0.5;
      drawText(ctx, this.def.name, x0 + W / 2, y0 + pad + 12 * k, 11 * k, { align: 'center', bold: true, spacing: 2 * k });
      ctx.globalAlpha = 0.85;
      drawText(ctx, fmtTime(this.levelTime), x0 + W / 2, y0 + pad + 30 * k, 13 * k, { align: 'center', bold: true });
      ctx.globalAlpha = 1;
    }
    // boss bar
    if (this.boss && !this.boss.defeated && this.bossFight) {
      const bw = W * 0.5, bx = x0 + (W - bw) / 2, by = y0 + pad + 44 * k;
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#fff';
      ctx.fillRect(bx, by, bw, 5 * k);
      ctx.globalAlpha = 0.95;
      ctx.fillRect(bx, by, bw * clamp(this.boss.hp / this.boss.maxHp, 0, 1), 5 * k);
      ctx.globalAlpha = 0.5;
      drawText(ctx, 'ГЛАЗ БЕЗДНЫ', x0 + W / 2, by - 6 * k, 9 * k, { align: 'center', spacing: 3 * k });
      ctx.globalAlpha = 1;
    }
    // level intro card
    if (this.introT > 0) {
      const a = clamp(this.introT > 2.1 ? (2.6 - this.introT) / 0.5 : Math.min(1, this.introT / 0.7), 0, 1);
      ctx.globalAlpha = a;
      const cy = y0 + H * 0.36;
      drawText(ctx, this.def.worldName || ('МИР ' + (this.def.world + 1)), x0 + W / 2, cy - 34 * k, 10 * k, { align: 'center', spacing: 5 * k, alpha: 0.6 });
      drawText(ctx, this.def.name, x0 + W / 2, cy, 30 * k, { align: 'center', bold: true, spacing: 3 * k, outline: 3 * k, outlineColor: '#000' });
      drawText(ctx, this.def.sub || '', x0 + W / 2, cy + 22 * k, 12 * k, { align: 'center', alpha: 0.6, spacing: 2 * k });
      ctx.globalAlpha = 1;
    }
    // hint
    if (this.hint.t > 0 && this.hint.text) {
      const a = clamp(Math.min(this.hint.t * 3, (this.hint.max - this.hint.t) * 5), 0, 1);
      ctx.globalAlpha = a;
      const text = this.hint.text;
      const w = textWidth(ctx, text, 12 * k, { bold: true }) + 26 * k;
      const bx = x0 + (W - w) / 2, by = y0 + H - 64 * k;
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(bx, by, w, 26 * k);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, w - 1, 26 * k - 1);
      drawText(ctx, text, x0 + W / 2, by + 17 * k, 12 * k, { align: 'center', bold: true });
      ctx.globalAlpha = 1;
    }
    // sign reading
    if (this.signText) {
      const text = this.signText;
      const maxW = W * 0.5;
      const lines = wrapText(ctx, text, maxW, 11 * k, false);
      const bw = Math.min(maxW + 24 * k, W * 0.62);
      const bh = 16 * k + lines.length * 15 * k;
      const bx = x0 + (W - bw) / 2, by = y0 + 60 * k;
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      lines.forEach((ln, i) => drawText(ctx, ln, x0 + W / 2, by + 20 * k + i * 15 * k, 11 * k, { align: 'center' }));
    }
    // banners
    for (let i = this.banners.length - 1; i >= 0; i--) {
      const b = this.banners[i];
      b.t += 1 / 60;
      if (b.t > b.life) { this.banners.splice(i, 1); continue; }
      const a = clamp(Math.min(b.t * 4, (b.life - b.t) * 2), 0, 1) * 0.95;
      ctx.globalAlpha = a;
      const cy = y0 + H * 0.28;
      drawText(ctx, b.text, x0 + W / 2, cy, 22 * k, { align: 'center', bold: true, spacing: 4 * k, outline: 3 * k });
      if (b.sub) drawText(ctx, b.sub, x0 + W / 2, cy + 18 * k, 12 * k, { align: 'center', alpha: 0.7 });
      ctx.globalAlpha = 1;
    }
    // floats
    for (const f of this.floats) {
      const a = clamp(1 - f.t / f.life, 0, 1);
      ctx.globalAlpha = a;
      drawText(ctx, f.text, x0 + (f.x - this.cam.x) * k, y0 + (f.y - this.cam.y) * k, 10 * k, { align: 'center', bold: true, outline: 2 * k });
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
};

/* helpers used by completion */
function checkGlobalAchievements() {
  const recs = SaveData.data.records;
  let allGems = true;
  for (const l of LEVELS) {
    if (!l.gems || !l.gems.length) continue;
    const r = recs[l.id];
    if (!r || (r.bestGems || 0) < l.gems.length) { allGems = false; break; }
  }
  if (allGems) SaveData.data.flags.allGemsGame = true;
  for (const w of WORLDS) {
    if (!w.levelIds.length) continue;
    const done = w.levelIds.every((id) => SaveData.data.records[id] && SaveData.data.records[id].cleared);
    if (done) {
      const anyGems = w.levelIds.some((id) => {
        const lv = levelById(id);
        return lv && lv.gems && lv.gems.length;
      });
      if (anyGems) {
        const all = w.levelIds.every((id) => {
          const lv = levelById(id);
          const r = SaveData.data.records[id];
          return !lv.gems || !lv.gems.length || (r && (r.bestGems || 0) >= lv.gems.length);
        });
        if (all) SaveData.data.flags.allGemsWorld = true;
      }
    }
  }
}
