'use strict';
/* =========================================================================
   Entities: player, enemies, pickups, hazards, moving platforms, boss
   ========================================================================= */

/* --------------------------- physics tuning ---------------------------- */
const PHY = {
  gravity: 1450,
  maxFall: 560,
  run: 132,
  accel: 1500,
  decel: 2200,
  airAccel: 1150,
  jump: -372,
  jump2: -336,
  jumpCut: 0.42,
  coyote: 0.1,
  buffer: 0.12,
  dashSpeed: 430,
  dashTime: 0.15,
  dashCd: 0.62,
  ladderSpeed: 78,
  hurtTime: 1.15,
  knockX: 190,
  knockY: -230
};

/* --------------------- tile collision helpers ------------------------- */
function collideX(level, e, dx) {
  if (!dx) return false;
  e.x += dx;
  if (level.rectSolid(e.x, e.y, e.w, e.h)) {
    if (dx > 0) e.x = Math.floor((e.x + e.w) / TS) * TS - e.w - 0.01;
    else e.x = Math.ceil(e.x / TS) * TS + 0.01;
    return true;
  }
  return false;
}
function collideY(level, e, dy, opts) {
  opts = opts || {};
  if (!dy) return false;
  const prevBottom = e.y + e.h;
  e.y += dy;
  if (level.rectSolid(e.x, e.y, e.w, e.h)) {
    if (dy > 0) {
      e.y = Math.floor((e.y + e.h) / TS) * TS - e.h - 0.01;
      e.onGround = true;
    } else e.y = Math.ceil(e.y / TS) * TS + 0.01;
    e.vy = 0;
    return true;
  }
  if (dy > 0 && opts.oneway !== false) {
    const feet = Math.floor((e.y + e.h) / TS);
    const x0 = Math.floor(e.x / TS), x1 = Math.floor((e.x + e.w - 0.001) / TS);
    for (let tx = x0; tx <= x1; tx++) {
      if (level.get(tx, feet) === T_ONEWAY && prevBottom <= feet * TS + 2) {
        e.y = feet * TS - e.h - 0.01;
        e.vy = 0;
        e.onGround = true;
        e.onewayGround = true;
        return true;
      }
    }
  }
  return false;
}

/* =============================== PLAYER =============================== */
class Player {
  constructor(game, tx, ty) {
    this.game = game;
    this.w = 10; this.h = 13;
    this.x = tx * TS + (TS - this.w) / 2;
    this.y = ty * TS + (TS - this.h);
    this.vx = 0; this.vy = 0;
    this.onGround = false; this.onewayGround = false;
    this.coyote = 0; this.buffer = 0;
    this.jumpsLeft = 2;
    this.dashTimer = 0; this.dashCd = 0; this.dashDir = 1;
    this.dashesLeft = 1;
    this.face = 1;
    this.hearts = 3; this.maxHearts = 3;
    this.invuln = 0;
    this.hurtFlash = 0;
    this.dead = false;
    this.deadTimer = 0;
    this.animT = 0; this.animFrame = 0;
    this.state = 'idle';
    this.climbing = false;
    this.shieldTimer = 0;
    this.ridingMover = null;
    this.stepT = 0;
    this.landSquash = 0;
    this.jumpSquash = 0;
    this.trailT = 0;
    this.control = true;
    this.spawnX = this.x; this.spawnY = this.y;
    this.airTime = 0;
    this.jumpsMade = 0;
    this.dashesMade = 0;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  get box() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
  get bottom() { return this.y + this.h; }

  respawn(x, y) {
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.dead = false; this.deadTimer = 0;
    this.hearts = this.maxHearts;
    this.invuln = 1.2;
    this.climbing = false;
    this.dashTimer = 0; this.dashCd = 0;
    this.jumpsLeft = 2; this.dashesLeft = 1;
    this.state = 'idle';
  }

  update(dt) {
    const g = this.game, lvl = g.level, In = Input;
    if (this.dead) {
      this.deadTimer += dt;
      this.vy += PHY.gravity * dt;
      this.y += this.vy * dt;
      return;
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    if (this.shieldTimer > 0) this.shieldTimer -= dt;
    if (this.dashCd > 0) this.dashCd -= dt;
    this.animT += dt;
    this.landSquash = Math.max(0, this.landSquash - dt * 5);
    this.jumpSquash = Math.max(0, this.jumpSquash - dt * 5);

    /* carried by moving platform */
    if (this.ridingMover && this.ridingMover.active) {
      this.x += this.ridingMover.dx;
      this.y += this.ridingMover.dy;
    }
    this.ridingMover = null;

    const left = this.control && In.down('left');
    const right = this.control && In.down('right');
    const up = this.control && In.down('up');
    const down = this.control && In.down('down');
    const wantJump = this.control && In.pressed('jump');
    const wantDash = this.control && In.pressed('dash');

    /* ---- ladders ---- */
    const onLadder = lvl.rectType(this.x + 1, this.y, this.w - 2, this.h, T_LADDER);
    if (!this.climbing && onLadder && (up || (down && !this.onGround))) {
      this.climbing = true;
      this.vx = 0; this.vy = 0;
      this.jumpsLeft = 2; this.dashesLeft = 1;
    }
    if (this.climbing) {
      if (!onLadder) this.climbing = false;
      else {
        this.vx = 0;
        this.vy = (down ? 1 : up ? -1 : 0) * PHY.ladderSpeed;
        if (wantJump) {
          this.climbing = false;
          this.vy = PHY.jump * 0.92;
          this.jumpsLeft = 1;
          this.jumpSquash = 1;
          g.sfx('jump');
        }
        this.y += this.vy * dt;
        // snap to ladder column center
        if (lvl.rectSolid(this.x, this.y, this.w, this.h)) {
          this.y -= this.vy * dt;
        }
        this.state = Math.abs(this.vy) > 4 ? 'climb' : 'climbIdle';
        this.face = this.face;
        return;
      }
    }

    /* ---- dash ---- */
    if (wantDash && this.dashCd <= 0 && this.dashesLeft > 0) {
      this.dashTimer = PHY.dashTime;
      this.dashCd = PHY.dashCd;
      this.dashesLeft--;
      this.dashesMade++;
      SaveData.data.counters.dashes++;
      this.dashDir = left ? -1 : right ? 1 : this.face;
      this.face = this.dashDir;
      this.vy = 0;
      this.vx = this.dashDir * PHY.dashSpeed;
      g.sfx('dash');
      g.shake(2.5, 0.14);
      g.particles.ring(this.cx, this.cy, 6, 26, 0.28);
      this.invuln = Math.max(this.invuln, 0.1);
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.vx = this.dashDir * PHY.dashSpeed;
      this.vy = 0;
      this.trailT -= dt;
      if (this.trailT <= 0) {
        this.trailT = 0.018;
        g.particles.trailDot(this.cx - this.dashDir * 4, this.cy, { size: 3, alpha: 0.55, life: 0.22 });
      }
      if (this.dashTimer <= 0) this.vx *= 0.45;
    } else {
      /* ---- horizontal movement ---- */
      const target = (right ? 1 : 0 - (left ? 1 : 0)) * PHY.run;
      const dir = right ? 1 : left ? -1 : 0;
      const speed = dir * PHY.run;
      const acc = this.onGround ? PHY.accel : PHY.airAccel;
      if (dir !== 0) {
        this.vx = approach(this.vx, speed, acc * dt);
        this.face = dir;
      } else if (this.onGround) {
        this.vx = approach(this.vx, 0, PHY.decel * dt);
      } else {
        this.vx = approach(this.vx, 0, PHY.airAccel * 0.4 * dt);
      }
      /* ---- gravity ---- */
      this.vy = Math.min(this.vy + PHY.gravity * dt, PHY.maxFall);
    }

    /* ---- jumping ---- */
    if (this.onGround) { this.coyote = PHY.coyote; this.jumpsLeft = 2; this.dashesLeft = 1; this.airTime = 0; }
    else { this.coyote = Math.max(0, this.coyote - dt); this.airTime += dt; }
    if (wantJump) this.buffer = PHY.buffer;
    else this.buffer = Math.max(0, this.buffer - dt);

    if (this.buffer > 0 && !this.climbing) {
      if (this.onGround || this.coyote > 0) {
        this.vy = PHY.jump;
        this.jumpsLeft = 1;
        this.buffer = 0; this.coyote = 0;
        this.jumpSquash = 1;
        this.jumpsMade++;
        SaveData.data.counters.jumps++;
        g.sfx('jump');
        g.particles.dust(this.cx, this.bottom, 5);
        this.onGround = false;
      } else if (this.jumpsLeft > 0) {
        this.vy = PHY.jump2;
        this.jumpsLeft--;
        this.buffer = 0;
        this.jumpSquash = 1;
        this.jumpsMade++;
        SaveData.data.counters.jumps++;
        g.sfx('jump2');
        g.particles.ring(this.cx, this.bottom - 2, 4, 18, 0.3);
        for (let i = 0; i < 6; i++) g.particles.spawn('dot', this.cx + randRange(-5, 5), this.bottom - 2, { vy: randRange(10, 50), vx: randRange(-30, 30), life: 0.3, size: 2 });
      }
    }
    if (!Input.down('jump') && this.vy < 0) this.vy *= Math.pow(PHY.jumpCut, dt * 60 * 0.12);

    /* ---- integrate + collide ---- */
    this.onGround = false;
    this.onewayGround = false;
    const wasGround = this.onGround;
    if (collideX(lvl, this, this.vx * dt)) this.vx = 0;
    const fallSpeed = this.vy;
    collideY(lvl, this, this.vy * dt);
    if (this.onGround && fallSpeed > 220) {
      this.landSquash = 1;
      g.sfx('land');
      g.particles.dust(this.cx, this.bottom, 6);
      g.shake(Math.min(3, fallSpeed / 220), 0.12);
    }

    /* ---- moving platforms ---- */
    for (const m of g.movers) {
      if (!m.active) continue;
      const b = m.box;
      if (this.vy >= 0 && this.x + this.w > b.x + 1 && this.x < b.x + b.w - 1) {
        const feet = this.y + this.h;
        if (feet >= b.y && feet <= b.y + Math.max(6, this.vy * dt + 6)) {
          this.y = b.y - this.h - 0.01;
          this.vy = 0;
          this.onGround = true;
          this.ridingMover = m;
          this.coyote = PHY.coyote;
          this.jumpsLeft = 2;
          this.dashesLeft = 1;
        }
      }
    }

    /* ---- doors block ---- */
    for (const d of g.doors) {
      if (d.open || !d.solid) continue;
      const b = d.box;
      if (aabb(this.box, b)) {
        if (this.cx < b.x + b.w / 2) this.x = b.x - this.w - 0.01;
        else this.x = b.x + b.w + 0.01;
        this.vx = 0;
        if (d.locked && !d.nagged) {
          d.nagged = true;
          g.sfx('deny');
          g.showHint('Нужен ключ. Найди его на уровне.', 2.4);
        }
      }
    }

    /* ---- hazards ---- */
    if (lvl.rectType(this.x + 2, this.y + 2, this.w - 4, this.h - 4, T_SPIKE)) {
      this.damage(1, this.cx, 'spike');
    }
    if (this.y > lvl.pxH + 40) this.fallOut();

    /* ---- animation state ---- */
    if (this.dashTimer > 0) this.state = 'dash';
    else if (!this.onGround) this.state = this.vy < -20 ? 'jump' : 'fall';
    else if (Math.abs(this.vx) > 8) this.state = 'run';
    else this.state = 'idle';
    if (this.state === 'run') this.animFrame = Math.floor(this.animT * 12) % 4;
    else this.animFrame = Math.floor(this.animT * 2.2) % 2;

    /* footstep dust */
    if (this.onGround && Math.abs(this.vx) > 60) {
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = 0.24;
        g.particles.spawn('dot', this.cx - this.face * 4, this.bottom - 1, { vx: -this.face * randRange(6, 22), vy: randRange(-18, -2), life: 0.3, size: 1.6, g: 40 });
        SaveData.data.counters.steps++;
      }
    }
    /* dash resets on ground taken care above */
  }

  damage(amount, fromX, cause) {
    if (this.invuln > 0 || this.dead || this.shieldTimer > 0) return false;
    const g = this.game;
    this.hearts -= amount;
    this.invuln = PHY.hurtTime;
    this.hurtFlash = 0.35;
    g.sfx('hurt');
    g.shake(6, 0.28);
    g.hitStop(0.07);
    g.particles.spark(this.cx, this.cy, 12, { dir: fromX != null && fromX > this.cx ? -0.6 : -2.5 });
    g.particles.burstPixels(this.cx, this.cy, 6, 0);
    const dir = this.cx < (fromX == null ? this.cx - 1 : fromX) ? -1 : 1;
    this.vx = dir * PHY.knockX;
    this.vy = PHY.knockY;
    this.onGround = false;
    this.dashTimer = 0;
    if (this.hearts <= 0) {
      this.die(cause);
      return true;
    }
    return true;
  }
  die(cause) {
    const g = this.game;
    if (this.dead) return;
    this.dead = true;
    this.deadTimer = 0;
    this.vy = -260;
    this.vx = 0;
    g.onPlayerDeath(cause);
  }
  fallOut() {
    if (this.dead) return;
    this.game.onPlayerDeath('pit');
    this.dead = true;
    this.deadTimer = 0.5;
  }

  draw(ctx, cam) {
    if (this.dead) return;
    const sx = this.cx - cam.x;
    const sy = this.bottom - cam.y + 1;
    if (this.invuln > 0 && Math.floor(this.invuln * 22) % 2 === 0) ctx.globalAlpha = 0.45;
    if (this.shieldTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(performance.now() / 90);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx, sy - 8, 11, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    let frame = 'idle';
    if (this.state === 'run') frame = ['run1', 'run2', 'run3', 'run4'][this.animFrame] || 'run1';
    else if (this.state === 'idle') frame = this.animFrame ? 'idle2' : 'idle';
    else if (this.state === 'jump') frame = 'jump';
    else if (this.state === 'fall') frame = 'fall';
    else if (this.state === 'dash') frame = 'dash';
    else if (this.state === 'climb' || this.state === 'climbIdle') frame = 'run2';
    if (this.hurtFlash > 0) frame = 'hurt';
    const squash = 1 + this.landSquash * 0.3 - this.jumpSquash * 0.18;
    ctx.save();
    ctx.translate(Math.round(sx), Math.round(sy));
    ctx.scale(1, squash);
    ctx.translate(-Math.round(sx), -Math.round(sy));
    drawHero(ctx, sx, sy, frame, this.face < 0);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

/* =============================== PICKUPS ============================== */
class Pickup {
  constructor(game, tx, ty, kind, extra) {
    this.game = game;
    this.kind = kind; // coin | gem | heart | key | shield
    this.tx = tx; this.ty = ty;
    this.key = 'c' + tx + ',' + ty;
    this.x = tx * TS + TS / 2;
    this.y = ty * TS + TS / 2;
    this.t = randRange(0, TAU);
    this.dead = false;
    this.extra = extra || {};
    this.vy = 0;
    this.baseY = this.y;
    this.tile = kind === 'coin' ? 2 : kind === 'gem' ? 21 : kind === 'heart' ? 41 : kind === 'key' ? 96 : 82;
    this.size = kind === 'coin' ? 8 : 10;
  }
  get box() { return { x: this.x - this.size / 2, y: this.y - this.size / 2, w: this.size, h: this.size }; }
  update(dt) {
    this.t += dt;
    this.y = this.baseY + Math.sin(this.t * 3) * 2;
  }
  draw(ctx, cam) {
    const x = this.x - cam.x, y = this.y - cam.y;
    const spin = Math.cos(this.t * 3.2);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(Math.max(0.28, Math.abs(spin)) , 1);
    drawTile(ctx, 'tiles', this.tile, -8, -8, { scale: 1 });
    ctx.restore();
    if (this.kind === 'gem') {
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(this.t * 4);
      ctx.strokeStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }
  collect(player) {
    if (this.dead) return;
    this.dead = true;
    const g = this.game;
    if (this.kind === 'coin') {
      g.coins++;
      SaveData.data.counters.coins++;
      g.sfx('coin', { rate: 1 + Math.min(0.4, g.coins * 0.006) });
      g.particles.spark(this.x, this.y, 6, { spMax: 90, g: 120 });
      g.addFloat('+1', this.x, this.y - 6, '#fff');
    } else if (this.kind === 'gem') {
      g.gems++;
      g.sfx('gem');
      g.shake(3, 0.22);
      g.particles.ring(this.x, this.y, 6, 34, 0.5);
      g.particles.spark(this.x, this.y, 16, { spMax: 170 });
      g.addFloat('КРИСТАЛЛ', this.x, this.y - 8, '#fff');
      AchievementsEvent('gem');
    } else if (this.kind === 'heart') {
      g.sfx('heart');
      player.hearts = Math.min(player.maxHearts, player.hearts + 1);
      g.particles.spark(this.x, this.y, 10, { spMax: 110 });
      g.addFloat('+1 ♥', this.x, this.y - 8, '#fff');
    } else if (this.kind === 'key') {
      g.keys++;
      g.sfx('key');
      g.particles.ring(this.x, this.y, 4, 26, 0.4);
      g.addFloat('КЛЮЧ', this.x, this.y - 8, '#fff');
      g.showHint('Ключ найден. Ищи запертую дверь.', 2.2);
    } else if (this.kind === 'shield') {
      player.shieldTimer = 9;
      g.sfx('shield');
      g.particles.ring(this.x, this.y, 6, 30, 0.5);
      g.addFloat('ЩИТ', this.x, this.y - 8, '#fff');
    }
  }
}
function AchievementsEvent(evt) { /* hook used by game for gem achievements */ }

/* ================================ ENEMIES ============================= */
const ENEMY_DEFS = {
  crawler: { frames: [320, 321, 322, 323], dead: 324, w: 12, h: 12, hp: 1, speed: 38, stomp: true, anim: 8 },
  hopper: { frames: [240, 241, 242, 243, 244, 245], dead: 246, w: 12, h: 12, hp: 2, speed: 26, stomp: true, anim: 10, jumps: true },
  flyer: { frames: [380, 381, 382, 383, 384, 385], dead: 386, w: 12, h: 10, hp: 1, speed: 44, stomp: true, anim: 12, flying: true },
  spitter: { frames: [300, 301, 302, 303, 304, 305], dead: 306, w: 12, h: 12, hp: 2, speed: 0, stomp: true, anim: 6, shoots: true },
  beetle: { frames: [280, 281, 282, 283, 284, 285], dead: 286, w: 13, h: 12, hp: 2, speed: 46, stomp: false, anim: 9 },
  ghost: { frames: [340, 341, 342, 343, 344, 345], dead: 346, w: 12, h: 12, hp: 1, speed: 30, stomp: false, anim: 6, ghost: true, dashOnly: true }
};

class Enemy {
  constructor(game, tx, ty, type, opts) {
    this.game = game;
    this.type = type;
    const d = ENEMY_DEFS[type] || ENEMY_DEFS.crawler;
    this.def = d;
    this.w = d.w; this.h = d.h;
    this.x = tx * TS + (TS - this.w) / 2;
    this.y = ty * TS + (TS - this.h);
    this.vx = d.speed * (opts && opts.dir ? opts.dir : (Math.random() < 0.5 ? -1 : 1));
    this.vy = 0;
    this.hp = d.hp;
    this.dead = false;
    this.deadT = 0;
    this.t = randRange(0, 10);
    this.onGround = false;
    this.face = this.vx < 0 ? -1 : 1;
    this.homeX = this.x; this.homeY = this.y;
    this.timer = randRange(0.4, 2);
    this.flash = 0;
    this.hurtT = 0;
    this.opts = opts || {};
    this.dying = false;
    this.invuln = 0;
    this.state = 'walk';
    this.active = true;
    this.pathPhase = randRange(0, TAU);
  }
  get box() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    if (this.dying) {
      this.deadT += dt;
      if (this.deadT > 0.45) this.dead = true;
      return;
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.flash > 0) this.flash -= dt;
    this.t += dt;
    const g = this.game, lvl = g.level, p = g.player;
    const distToPlayer = Math.hypot(p.cx - this.cx, p.cy - this.cy);
    if (distToPlayer > 520) return; // sleep far away

    const def = this.def;
    if (def.ghost) {
      // drifts through walls toward player
      const dx = p.cx - this.cx, dy = p.cy - this.cy;
      const len = Math.hypot(dx, dy) || 1;
      this.x += (dx / len) * def.speed * dt;
      this.y += (dy / len) * def.speed * dt;
      this.face = dx < 0 ? -1 : 1;
      this.state = 'walk';
    } else if (def.flying) {
      this.x += this.vx * dt;
      this.y = this.homeY + Math.sin(this.t * 2.2 + this.pathPhase) * 18;
      const ahead = this.x + (this.vx > 0 ? this.w + 2 : -2);
      if (lvl.isSolidPx(ahead, this.y + this.h / 2)) this.vx *= -1;
      if (Math.abs(this.x - this.homeX) > (this.opts.range || 64) && this.opts.range) this.vx *= -1;
      this.face = this.vx < 0 ? -1 : 1;
    } else if (def.shoots) {
      this.face = p.cx < this.cx ? -1 : 1;
      this.timer -= dt;
      if (this.timer <= 0 && distToPlayer < 260 && p.cy > this.y - 40) {
        this.timer = this.opts.rate || 2.2;
        this.shoot();
      }
    } else {
      // ground walker
      if (def.jumps) {
        this.timer -= dt;
        if (this.onGround) {
          this.vx = approach(this.vx, 0, 400 * dt);
          if (this.timer <= 0) {
            this.timer = randRange(1.1, 2.0);
            const dir = p.cx < this.cx ? -1 : 1;
            this.vx = dir * (def.speed + 34);
            this.vy = -305;
            this.face = dir;
          }
        }
        this.vy = Math.min(this.vy + PHY.gravity * dt, PHY.maxFall);
      } else {
        this.vy = Math.min(this.vy + PHY.gravity * dt, PHY.maxFall);
      }
      const hit = collideX(lvl, this, this.vx * dt);
      if (hit) { this.vx *= -1; this.face = -this.face; }
      this.onGround = false;
      collideY(lvl, this, this.vy * dt);
      // edge turn for walkers
      if (!def.jumps && this.onGround && !this.opts.noEdge) {
        const fx = this.vx > 0 ? this.x + this.w + 2 : this.x - 2;
        if (!lvl.isSolidPx(fx, this.y + this.h + 4) && !lvl.rectType(fx - 1, this.y + this.h + 1, 3, 8, T_ONEWAY)) {
          this.vx *= -1; this.face = -this.face;
        }
      }
      this.face = this.vx < 0 ? -1 : 1;
      if (this.y > lvl.pxH + 60) this.dead = true;
    }

    /* contact with player */
    if (!p.dead && aabb(this.box, p.box)) this.onPlayerContact(p);

    /* contact with spikes = death for enemies standing in them (flavour) */
  }
  shoot() {
    const g = this.game;
    const dir = this.face;
    g.projectiles.push(new Projectile(g, this.cx + dir * 6, this.cy - 2, dir * 86, -120, 'acid'));
    g.sfx('shoot', { vol: 0.6 });
  }
  onPlayerContact(p) {
    const g = this.game;
    if (p.dashTimer > 0) { this.hit(1, p.face); return; }
    const stompZone = this.y + 5;
    const fallingOn = p.vy > 40 && p.bottom - p.vy * 0.016 <= stompZone + 6;
    if (fallingOn && this.def.stomp) {
      this.hit(1, 0, true);
      p.vy = -330;
      p.jumpsLeft = Math.max(p.jumpsLeft, 1);
      p.dashesLeft = 1;
      SaveData.data.counters.stomps++;
      g.sfx('stomp');
      g.shake(3, 0.12);
      return;
    }
    p.damage(1, this.cx, 'enemy');
  }
  hit(dmg, dir, stomped) {
    if (this.dying) return;
    if (this.invuln > 0) return;
    this.hp -= dmg;
    this.flash = 0.12;
    this.invuln = 0.16;
    const g = this.game;
    g.particles.spark(this.cx, this.cy, 8, { spMax: 120 });
    if (this.hp <= 0) {
      this.dying = true;
      this.deadT = 0;
      g.onEnemyKilled(this);
      g.sfx('kill', { rate: randRange(0.9, 1.1) });
      g.particles.burstPixels(this.cx, this.cy, 8, 0);
      g.particles.ring(this.cx, this.cy, 4, 20, 0.3);
    } else {
      g.sfx('bossHit', { vol: 0.5 });
      this.vx = (dir || 1) * 40;
    }
  }
  draw(ctx, cam) {
    if (this.dead) return;
    const d = this.def;
    const sx = Math.round(this.cx - cam.x);
    const sy = Math.round(this.y + this.h - cam.y);
    let frame;
    if (this.dying) frame = d.dead;
    else frame = d.frames[Math.floor(this.t * d.anim) % d.frames.length];
    ctx.save();
    if (this.flash > 0) ctx.globalAlpha = 0.4;
    if (this.dying) {
      const k = clamp(this.deadT / 0.45, 0, 1);
      ctx.globalAlpha = 1 - k * 0.8;
    }
    if (d.ghost) ctx.globalAlpha *= 0.75 + 0.25 * Math.sin(this.t * 3);
    drawTile(ctx, 'tiles', frame, sx - 8, sy - 16, { flipX: this.face > 0 && !d.flying ? false : this.face < 0 });
    ctx.restore();
    if (this.hp > 1 && !this.dying) {
      // small hp pips
      for (let i = 0; i < this.hp; i++) {
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = 0.6;
        ctx.fillRect(sx - this.hp * 2 + i * 4, sy - 20, 2, 1);
      }
      ctx.globalAlpha = 1;
    }
  }
}

/* ============================= PROJECTILES =========================== */
class Projectile {
  constructor(game, x, y, vx, vy, kind, opts) {
    this.game = game;
    this.x = x; this.y = y;
    this.vx = vx; this.vy = vy;
    this.kind = kind || 'acid';
    this.size = this.kind === 'orb' ? 5 : 3.5;
    this.dead = false;
    this.life = (opts && opts.life) || 4;
    this.t = 0;
    this.grav = this.kind === 'orb' ? 0 : 320;
    this.homing = !!(opts && opts.homing);
    this.damage = 1;
    this.hostile = true;
    this.pierceWalls = this.kind === 'orb';
  }
  get box() { return { x: this.x - this.size, y: this.y - this.size, w: this.size * 2, h: this.size * 2 }; }
  update(dt) {
    this.t += dt;
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    if (this.homing) {
      const p = this.game.player;
      const dx = p.cx - this.x, dy = p.cy - this.y;
      const len = Math.hypot(dx, dy) || 1;
      this.vx = lerp(this.vx, (dx / len) * 78, dt * 2.2);
      this.vy = lerp(this.vy, (dy / len) * 78, dt * 2.2);
    } else {
      this.vy += this.grav * dt;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const lvl = this.game.level;
    if (!this.pierceWalls) {
      if (lvl.isSolidPx(this.x, this.y)) { this.pop(); return; }
      if (this.y > lvl.pxH) { this.dead = true; return; }
    }
    const p = this.game.player;
    if (!p.dead && aabb(this.box, p.box)) {
      p.damage(this.damage, this.x, 'projectile');
      this.pop();
    }
  }
  pop() {
    this.dead = true;
    this.game.particles.spark(this.x, this.y, 5, { spMax: 70 });
  }
  draw(ctx, cam) {
    const x = this.x - cam.x, y = this.y - cam.y;
    ctx.save();
    if (this.kind === 'orb') {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, y, this.size, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(this.t * 10);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, this.size + 3, 0, TAU);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, y, this.size, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x - this.size, y - this.size - 2, this.size * 2, 1);
    }
    ctx.restore();
  }
}

/* ========================= MOVING PLATFORMS ========================== */
class Mover {
  constructor(game, def) {
    this.game = game;
    this.def = def;
    this.w = (def.w || 3) * TS;
    this.h = def.h || 8;
    this.baseX = def.x * TS;
    this.baseY = def.y * TS;
    this.x = this.baseX; this.y = this.baseY;
    this.axis = def.axis || 'x';
    this.dist = (def.dist || 4) * TS;
    this.speed = def.speed || 40;
    this.phase = def.phase || 0;
    this.t = this.phase;
    this.dx = 0; this.dy = 0;
    this.active = true;
    this.visual = def.visual || 'bridge';
  }
  get box() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
  update(dt) {
    this.t += dt;
    const k = Math.sin(this.t * (this.speed / this.dist) + this.phase);
    const px = this.x, py = this.y;
    if (this.axis === 'x') { this.x = this.baseX + k * this.dist; this.y = this.baseY; }
    else { this.x = this.baseX; this.y = this.baseY + k * this.dist; }
    this.dx = this.x - px; this.dy = this.y - py;
  }
  draw(ctx, cam) {
    const x = Math.round(this.x - cam.x), y = Math.round(this.y - cam.y);
    const tiles = Math.max(1, Math.round(this.w / TS));
    for (let i = 0; i < tiles; i++) {
      let t = 124;
      if (this.visual === 'bridge') t = i === 0 ? 123 : i === tiles - 1 ? 125 : 124;
      else if (this.visual === 'metal') t = 163;
      else t = 124;
      drawTile(ctx, 'tiles', t, x + i * TS, y - 8);
    }
    // chain hint
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + this.w / 2 - 1, y - 8 - 14, 1, 14);
    ctx.restore();
  }
}

/* ============================== HAZARDS ============================== */
class Saw {
  constructor(game, def) {
    this.game = game;
    this.def = def;
    this.baseX = def.x * TS;
    this.baseY = def.y * TS;
    this.x = this.baseX; this.y = this.baseY;
    this.r = (def.r || 10);
    this.axis = def.axis || 'x';
    this.dist = (def.dist || 0) * TS;
    this.speed = def.speed || 40;
    this.t = def.phase || 0;
    this.rot = 0;
    this.dx = 0; this.dy = 0;
  }
  get box() { return { x: this.x - this.r * 0.7, y: this.y - this.r * 0.7, w: this.r * 1.4, h: this.r * 1.4 }; }
  update(dt) {
    this.t += dt;
    this.rot += dt * 7;
    if (this.dist) {
      const k = Math.sin(this.t * (this.speed / this.dist) + (this.def.phase || 0));
      if (this.axis === 'x') { this.x = this.baseX + k * this.dist; this.y = this.baseY; }
      else { this.x = this.baseX; this.y = this.baseY + k * this.dist; }
    }
    const p = this.game.player;
    if (!p.dead && aabb(this.box, p.box)) p.damage(1, this.x, 'saw');
  }
  draw(ctx, cam) {
    drawGear(ctx, this.x - cam.x, this.y - cam.y, this.r, this.rot, 0.95);
  }
}

/* ============================== SPRING ============================== */
class Spring {
  constructor(game, tx, ty) {
    this.game = game;
    this.baseX = tx * TS;
    this.baseY = ty * TS;
    this.squash = 0;
    this.t = 0;
    this.w = TS; this.h = TS;
  }
  update(dt) {
    this.t += dt;
    this.squash = Math.max(0, this.squash - dt * 6);
    const p = this.game.player;
    const b = { x: this.baseX + 2, y: this.baseY + 6, w: TS - 4, h: TS - 6 };
    if (!p.dead && aabb(b, p.box) && p.vy >= 0) {
      p.y = this.baseY - p.h - 1;
      p.vy = -560;
      p.jumpsLeft = Math.max(p.jumpsLeft, 1);
      p.dashesLeft = 1;
      this.squash = 1;
      this.game.sfx('spring');
      this.game.shake(3, 0.16);
      this.game.particles.spark(this.baseX + 8, this.baseY + 4, 10, { dir: -Math.PI / 2, spMax: 120 });
    }
  }
  draw(ctx, cam) {
    const x = Math.round(this.baseX - cam.x), y = Math.round(this.baseY - cam.y);
    ctx.save();
    ctx.translate(x + 8, y + 16);
    const k = 1 - this.squash * 0.45;
    ctx.scale(1, k);
    drawTile(ctx, 'tiles', 53, -8, -16);
    ctx.restore();
    // base plate
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + 2, y + 14, 12, 1);
  }
}

/* ============================ CHECKPOINT ============================ */
class Checkpoint {
  constructor(game, tx, ty, opts) {
    this.game = game;
    this.x = tx * TS; this.y = ty * TS;
    this.on = false;
    this.t = 0;
    this.id = tx + ',' + ty;
    this.spawnTx = tx; this.spawnTy = ty;
  }
  get box() { return { x: this.x + 2, y: this.y - 8, w: 12, h: 24 }; }
  update(dt) {
    this.t += dt;
    const p = this.game.player;
    if (!this.on && !p.dead && aabb(this.box, p.box)) {
      this.on = true;
      this.game.sfx('checkpoint');
      this.game.particles.ring(this.x + 8, this.y + 4, 4, 30, 0.6);
      this.game.particles.spark(this.x + 8, this.y + 4, 12, { spMax: 100 });
      this.game.setCheckpoint(this);
      this.game.showHint('Контрольная точка', 1.6);
    }
  }
  draw(ctx, cam) {
    const x = Math.round(this.x - cam.x), y = Math.round(this.y - cam.y);
    drawProp(ctx, 'lamp', x, y + 4, { alpha: this.on ? 1 : 0.55 });
    if (this.on) {
      const a = 0.35 + 0.25 * Math.sin(this.t * 3);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x + 4, y - 18, 9 + Math.sin(this.t * 3) * 1.5, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }
}

/* =============================== DOORS ============================== */
class Door {
  constructor(game, def) {
    this.game = game;
    this.x = def.x * TS;
    this.y = def.y * TS;
    this.w = TS;
    this.h = def.h || 2 * TS;
    this.locked = def.locked !== false;
    this.open = !this.locked;
    this.solid = true;
    this.t = 0;
    this.openT = 0;
    this.nagged = false;
    this.exit = !!def.exit;
    this.label = def.label || '';
    this.target = def.target;
  }
  get box() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
  update(dt) {
    this.t += dt;
    if (this.open) { this.openT = Math.min(1, this.openT + dt * 3); return; }
    const g = this.game, p = g.player;
    if (p.dead) return;
    const near = Math.abs((p.x + p.w / 2) - (this.x + this.w / 2)) < 18 && p.bottom > this.y - 6 && p.y < this.y + this.h;
    if (near && this.locked && g.keys > 0) {
      this.locked = false;
      this.open = true;
      this.solid = false;
      g.keys--;
      g.sfx('door');
      g.particles.spark(this.x + 8, this.y + this.h / 2, 14, { spMax: 110 });
      g.particles.ring(this.x + 8, this.y + this.h / 2, 4, 28, 0.5);
      g.showHint('Дверь открыта', 1.5);
    }
    if (near && !this.locked) { this.open = true; this.solid = false; }
  }
  draw(ctx, cam) {
    const x = Math.round(this.x - cam.x), y = Math.round(this.y - cam.y);
    const hT = this.h / TS;
    ctx.save();
    if (this.open) {
      ctx.globalAlpha = 0.45;
      for (let i = 0; i < hT; i++) drawTile(ctx, 'tiles', 57, x, y + i * TS);
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = '#000';
      ctx.fillRect(x + 3, y + 3, TS - 6, this.h - 6);
    } else {
      for (let i = 0; i < hT; i++) drawTile(ctx, 'tiles', 57, x, y + i * TS);
      if (this.locked) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(x + 7, y + this.h / 2 - 4, 2, 8);
        ctx.fillRect(x + 7, y + this.h / 2 - 4, 8, 2);
        ctx.fillRect(x + 13, y + this.h / 2 - 2, 2, 6);
      }
    }
    ctx.restore();
    if (this.exit) {
      const a = 0.3 + 0.25 * Math.sin(this.t * 3);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 3, y - 3, TS + 6, this.h + 6);
      ctx.restore();
    }
  }
}

/* ================================ BOSS =============================== */
class Boss {
  constructor(game, def) {
    this.game = game;
    this.x = (def.x || 20) * TS;
    this.y = (def.y || 5) * TS;
    this.homeX = this.x; this.homeY = this.y;
    this.r = 34;
    this.hp = 12; this.maxHp = 12;
    this.t = 0;
    this.state = 'intro';
    this.stateT = 0;
    this.phase = 1;
    this.flash = 0;
    this.invuln = 0;
    this.dead = false;
    this.defeated = false;
    this.eyeOpen = 0;
    this.pupil = { x: 0, y: 0 };
    this.attackIndex = 0;
    this.spawnedWave = false;
    this.shockwaves = [];
    this.hurtByPlayerThisFight = false;
  }
  get box() { return { x: this.x - this.r * 0.86, y: this.y - this.r * 0.8, w: this.r * 1.72, h: this.r * 1.6 }; }
  setState(s) { this.state = s; this.stateT = 0; }
  update(dt) {
    this.t += dt;
    this.stateT += dt;
    if (this.flash > 0) this.flash -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    const g = this.game, p = g.player;
    const px = p.cx, py = p.cy;
    this.pupil.x = clamp((px - this.x) / 160, -1, 1) * 8;
    this.pupil.y = clamp((py - this.y) / 160, -1, 1) * 8;

    if (this.defeated) {
      this.eyeOpen = Math.max(0, this.eyeOpen - dt * 1.5);
      this.y += dt * 8;
      return;
    }
    const hpFrac = this.hp / this.maxHp;
    this.phase = hpFrac > 0.66 ? 1 : hpFrac > 0.33 ? 2 : 3;

    switch (this.state) {
      case 'intro':
        this.eyeOpen = Math.min(1, this.eyeOpen + dt * 1.2);
        if (this.stateT > 2.2) this.setState('idle');
        break;
      case 'idle':
        this.eyeOpen = Math.min(1, this.eyeOpen + dt * 2);
        {
          const bob = Math.sin(this.t * 1.6) * 10;
          this.y = lerp(this.y, this.homeY + bob, dt * 2);
          this.x = lerp(this.x, this.homeX + Math.sin(this.t * 0.7) * 40, dt * 1.4);
        }
        if (this.stateT > (this.phase === 3 ? 0.85 : this.phase === 2 ? 1.1 : 1.45)) this.chooseAttack();
        break;
      case 'telegraph':
        this.eyeOpen = Math.min(1, this.eyeOpen + dt * 3);
        if (this.stateT > 0.65) this.executeAttack();
        break;
      case 'orbs':
        if (this.stateT > 0.5) {
          this.setState('idle');
        }
        break;
      case 'fan':
        if (this.stateT > 0.4) this.setState('idle');
        break;
      case 'slam':
        // dive toward player then rise
        if (this.stateT < 0.45) {
          this.y = lerp(this.y, Math.min(p.y - 40, this.homeY + 90), dt * 5);
        } else if (this.stateT < 1.1) {
          this.y += 320 * dt;
        } else {
          this.y = lerp(this.y, this.homeY, dt * 4);
          if (this.stateT > 1.5) this.setState('idle');
        }
        break;
      case 'hurt':
        this.eyeOpen = Math.max(0.15, this.eyeOpen - dt * 4);
        if (this.stateT > 0.5) this.setState('idle');
        break;
      case 'dying':
        this.eyeOpen = Math.max(0, this.eyeOpen - dt * 0.9);
        if (Math.random() < dt * 16) {
          g.particles.burstPixels(this.x + randRange(-30, 30), this.y + randRange(-26, 26), 3, 0);
          g.shake(2, 0.1);
        }
        if (this.stateT > 2.2 && !this.defeated) {
          this.defeated = true;
          g.onBossDefeated();
        }
        break;
    }

    /* shockwaves */
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.r += s.speed * dt;
      s.life -= dt;
      if (s.life <= 0) { this.shockwaves.splice(i, 1); continue; }
      const p2 = g.player;
      if (!p2.dead) {
        const d = Math.hypot(p2.cx - s.x, p2.cy - s.y);
        if (Math.abs(d - s.r) < 8 && p2.invuln <= 0) p2.damage(1, s.x, 'shock');
      }
    }

    /* player collision */
    if (!p.dead && aabb(this.box, p.box)) {
      if (p.dashTimer > 0 && this.invuln <= 0 && this.state !== 'dying') this.takeHit();
      else if (this.eyeOpen > 0.4) p.damage(1, this.x, 'boss');
    }
  }
  chooseAttack() {
    const pool = this.phase === 1 ? ['orbs', 'orbs', 'fan']
      : this.phase === 2 ? ['orbs', 'fan', 'slam', 'fan']
      : ['fan', 'slam', 'orbs', 'summon'];
    const pickA = pool[this.attackIndex % pool.length];
    this.attackIndex++;
    this.pendingAttack = pickA;
    this.setState('telegraph');
  }
  executeAttack() {
    const g = this.game, p = g.player;
    const kind = this.pendingAttack;
    if (kind === 'orbs') {
      const n = this.phase + 1;
      for (let i = 0; i < n; i++) {
        const a = Math.atan2(p.cy - this.y, p.cx - this.x) + (i - (n - 1) / 2) * 0.35;
        g.projectiles.push(new Projectile(g, this.x, this.y, Math.cos(a) * 90, Math.sin(a) * 90, 'orb', { life: 5, homing: true }));
      }
      g.sfx('laser');
      this.setState('orbs');
    } else if (kind === 'fan') {
      const n = 7 + this.phase * 2;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * 0.15 + (i / (n - 1)) * Math.PI * 0.7;
        g.projectiles.push(new Projectile(g, this.x, this.y + 10, Math.cos(a) * 110, Math.sin(a) * 70, 'acid', { life: 4 }));
      }
      g.sfx('shoot');
      this.setState('fan');
    } else if (kind === 'slam') {
      g.sfx('explode');
      this.setState('slam');
      this.slamDone = false;
    } else if (kind === 'summon') {
      for (let i = 0; i < 2; i++) {
        const tx = Math.floor(this.x / TS) + (i ? 6 : -6);
        const ty = Math.floor(g.level.h - 4);
        const e = new Enemy(g, tx, ty, i ? 'crawler' : 'flyer');
        g.enemies.push(e);
        g.particles.ring(tx * TS + 8, ty * TS, 3, 24, 0.4);
      }
      g.sfx('powerup');
      this.setState('idle');
    }
    this.eyeOpen = 1;
  }
  takeHit() {
    if (this.invuln > 0 || this.state === 'dying') return;
    this.hp--;
    this.invuln = 0.85;
    this.flash = 0.18;
    this.hurtByPlayerThisFight = true;
    const g = this.game;
    g.sfx('bossHit');
    g.shake(7, 0.3);
    g.hitStop(0.09);
    g.particles.burstPixels(this.x, this.y, 14, 0);
    g.particles.ring(this.x, this.y, 10, 60, 0.45);
    this.setState('hurt');
    if (this.hp <= 0) {
      this.setState('dying');
      g.sfx('death');
      g.shake(10, 1.2);
    }
  }
  updateSlamWave() { }
  draw(ctx, cam) {
    const x = this.x - cam.x, y = this.y - cam.y;
    const r = this.r;
    const open = this.eyeOpen;
    ctx.save();
    ctx.translate(x, y);
    // aura
    for (let i = 3; i >= 0; i--) {
      ctx.globalAlpha = 0.05 + i * 0.012;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(0, 0, r + i * 9, r * 0.72 + i * 7, 0, 0, TAU);
      ctx.fill();
    }
    // body outline
    ctx.globalAlpha = this.flash > 0 ? 0.5 : 1;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.74, 0, 0, TAU);
    ctx.stroke();
    // lids (openness)
    const lid = lerp(0.02, 0.74, open);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(0, 0, r - 1, r * lid, 0, 0, TAU);
    ctx.fill();
    // sclera lines
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, r - 6 - Math.abs(i) * 2, r * lid - 4, 0, 0, TAU);
      ctx.stroke();
    }
    // pupil
    if (open > 0.15) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(this.pupil.x, this.pupil.y, r * 0.3 * open, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(this.pupil.x, this.pupil.y, r * 0.15 * open, 0, TAU);
      ctx.fill();
    }
    // tentacles
    for (let i = -3; i <= 3; i++) {
      const bx = (i / 3) * (r * 0.8);
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, r * 0.6);
      for (let k = 1; k <= 4; k++) {
        const yy = r * 0.6 + k * 12;
        const xx = bx + Math.sin(this.t * 2 + i + k * 0.6) * k * 4;
        ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
    // shockwaves
    ctx.save();
    for (const s of this.shockwaves) {
      ctx.globalAlpha = clamp(s.life / s.maxLife, 0, 1) * 0.9;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x - cam.x, s.y - cam.y, s.r, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha *= 0.5;
      ctx.beginPath();
      ctx.arc(s.x - cam.x, s.y - cam.y, s.r - 4, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    if (!this.defeated && this.flash > 0) {
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
  spawnShockwave(x, y) {
    this.shockwaves.push({ x, y, r: 4, speed: 260, life: 0.8, maxLife: 0.8 });
  }
}
