'use strict';
/* =========================================================================
   Particles & ambient atmosphere
   ========================================================================= */

class Particles {
  constructor(max) {
    this.max = max || 420;
    this.list = [];
  }
  add(p) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push(p);
  }
  clear() { this.list.length = 0; }
  spawn(type, x, y, o) {
    o = o || {};
    this.add({
      type, x, y,
      vx: o.vx || 0, vy: o.vy || 0,
      g: o.g == null ? 0 : o.g,
      life: o.life || 0.5, max: o.life || 0.5,
      size: o.size || 2, color: o.color || '#fff',
      rot: o.rot || 0, vr: o.vr || 0,
      drag: o.drag == null ? 1 : o.drag,
      alpha: o.alpha == null ? 1 : o.alpha,
      tile: o.tile,
      text: o.text,
      additive: !!o.additive,
      bounce: o.bounce || 0
    });
  }
  dust(x, y, n, opts) {
    n = n || 4;
    for (let i = 0; i < n; i++) {
      this.spawn('dot', x + randRange(-3, 3), y + randRange(-2, 2), {
        vx: randRange(-30, 30), vy: randRange(-46, -6),
        g: 120, life: randRange(0.25, 0.55), size: randRange(1, 2.4), drag: 0.94, alpha: 0.9
      });
    }
  }
  spark(x, y, n, opts) {
    opts = opts || {};
    n = n || 8;
    for (let i = 0; i < n; i++) {
      const a = opts.dir != null ? opts.dir + randRange(-0.9, 0.9) : randRange(0, TAU);
      const sp = randRange(opts.spMin || 40, opts.spMax || 150);
      this.spawn('spark', x, y, {
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        g: opts.g == null ? 260 : opts.g, life: randRange(0.18, 0.45),
        size: randRange(1, 2), drag: 0.9
      });
    }
  }
  ring(x, y, r0, r1, life, opts) {
    opts = opts || {};
    this.spawn('ring', x, y, { life: life || 0.35, size: r0, vx: r1, alpha: opts.alpha == null ? 1 : opts.alpha, color: opts.color || '#fff' });
  }
  burstPixels(x, y, n, tile) {
    n = n || 10;
    for (let i = 0; i < n; i++) {
      const a = randRange(0, TAU), sp = randRange(50, 190);
      this.spawn('tile', x, y, {
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g: 320,
        life: randRange(0.3, 0.7), size: 4, tile: tile == null ? 0 : tile, drag: 0.96, vr: randRange(-8, 8)
      });
    }
  }
  trailDot(x, y, opts) {
    opts = opts || {};
    this.spawn('dot', x, y, {
      vx: opts.vx || 0, vy: opts.vy || 0, life: opts.life || 0.28,
      size: opts.size || 2, alpha: opts.alpha == null ? 0.9 : opts.alpha, drag: 0.92
    });
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) { this.list.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
  }
  draw(ctx) {
    if (!Settings.get('particles') && this.list.length) return;
    for (const p of this.list) {
      const t = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = p.alpha * (p.type === 'ring' ? t : Math.min(1, t * 2.2));
      if (p.type === 'dot') {
        ctx.fillStyle = p.color;
        const s = Math.max(1, p.size * (0.4 + t * 0.6));
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), Math.ceil(s), Math.ceil(s));
      } else if (p.type === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.018, p.y - p.vy * 0.018);
        ctx.stroke();
      } else if (p.type === 'ring') {
        const r = lerp(p.size, p.vx, 1 - t);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, 2 * t);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, TAU);
        ctx.stroke();
      } else if (p.type === 'tile') {
        drawTile(ctx, 'tiles', p.tile, p.x - 2, p.y - 2, { scale: 0.25, alpha: 1 });
      } else if (p.type === 'square') {
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
}

/* ------------------------- ambient weather ---------------------------- */
class Ambient {
  constructor(theme) {
    this.theme = theme || 'crypt';
    this.items = [];
    this.t = 0;
    const counts = { crypt: 26, forest: 30, sky: 34, boss: 22, void: 30 };
    const n = counts[this.theme] || 24;
    for (let i = 0; i < n; i++) this.items.push(this.make(true));
  }
  make(initial) {
    const t = this.theme;
    const it = {
      x: randRange(-40, VIEW_W + 40),
      y: initial ? randRange(0, VIEW_H) : randRange(-20, VIEW_H),
      vx: 0, vy: 0, size: randRange(1, 2.4), phase: randRange(0, TAU), sc: randRange(0.5, 1.4)
    };
    if (t === 'crypt') { it.vy = randRange(6, 18); it.vx = randRange(-6, 6); it.kind = Math.random() < 0.35 ? 'drop' : 'mote'; }
    else if (t === 'forest') { it.vy = randRange(-14, -3); it.vx = randRange(-10, 10); it.kind = Math.random() < 0.4 ? 'firefly' : 'spore'; }
    else if (t === 'sky') { it.vy = randRange(8, 26); it.vx = randRange(-24, -6); it.kind = 'dust'; }
    else if (t === 'boss') { it.vy = randRange(-24, -8); it.vx = randRange(-12, 12); it.kind = 'ember'; }
    else { it.vy = randRange(-8, 8); it.vx = randRange(-8, 8); it.kind = 'mote'; }
    return it;
  }
  update(dt, camX) {
    this.t += dt;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      it.x += (it.vx + Math.sin(this.t * 0.7 + it.phase) * 6) * dt;
      it.y += it.vy * dt;
      if (it.y < -24) { const ni = this.make(false); ni.y = VIEW_H + 12; this.items[i] = ni; }
      else if (it.y > VIEW_H + 24) { const ni = this.make(false); ni.y = -12; this.items[i] = ni; }
      if (it.x < -40) it.x = VIEW_W + 30;
      if (it.x > VIEW_W + 40) it.x = -30;
    }
  }
  draw(ctx) {
    ctx.save();
    for (const it of this.items) {
      const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.t * 2.2 + it.phase * 3));
      if (it.kind === 'drop') {
        ctx.globalAlpha = 0.35 * tw;
        ctx.fillStyle = '#fff';
        ctx.fillRect(Math.round(it.x), Math.round(it.y), 1, 3);
      } else if (it.kind === 'firefly') {
        ctx.globalAlpha = 0.85 * tw;
        ctx.fillStyle = '#fff';
        const s = 2 * it.sc;
        ctx.fillRect(Math.round(it.x), Math.round(it.y), s, s);
      } else if (it.kind === 'spore') {
        ctx.globalAlpha = 0.4 * tw;
        ctx.fillStyle = '#fff';
        ctx.fillRect(Math.round(it.x), Math.round(it.y), 1 + it.sc, 1 + it.sc);
      } else if (it.kind === 'ember') {
        ctx.globalAlpha = 0.7 * tw;
        ctx.fillStyle = '#fff';
        ctx.fillRect(Math.round(it.x), Math.round(it.y), 2, 2);
      } else {
        ctx.globalAlpha = 0.28 * tw;
        ctx.fillStyle = '#fff';
        ctx.fillRect(Math.round(it.x), Math.round(it.y), 1 + it.sc, 1 + it.sc);
      }
    }
    ctx.restore();
  }
}
