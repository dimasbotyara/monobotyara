'use strict';
/* =========================================================================
   Level: compilation of hand-authored geometry, autotiled terrain rendering,
   themed parallax backgrounds, collision queries
   ========================================================================= */

const T_EMPTY = 0, T_SOLID = 1, T_ONEWAY = 2, T_SPIKE = 3, T_LADDER = 4, T_CRUMBLE = 5;
const SPIKE_DIR = { up: 1, down: 2, left: 3, right: 4 };

/* theme palettes (1-bit: only alpha differs) */
const THEMES = {
  crypt: {
    name: 'КАТАКОМБЫ',
    oneway: 163,
    bgFar: 0.1, bgMid: 0.2, bgNear: 0.3,
    ambient: 'crypt'
  },
  forest: {
    name: 'ЛЕС',
    oneway: 143,
    bgFar: 0.1, bgMid: 0.22, bgNear: 0.3,
    ambient: 'forest'
  },
  sky: {
    name: 'НЕБЕСА',
    oneway: 123,
    bgFar: 0.09, bgMid: 0.18, bgNear: 0.28,
    ambient: 'sky'
  },
  boss: {
    name: 'БЕЗДНА',
    oneway: 163,
    bgFar: 0.08, bgMid: 0.16, bgNear: 0.26,
    ambient: 'boss'
  }
};

class Level {
  constructor(def) {
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.sub = def.sub || '';
    this.theme = def.theme || 'crypt';
    this.themeDef = THEMES[this.theme] || THEMES.crypt;
    this.w = def.width;
    this.h = def.height;
    this.pxW = this.w * TS;
    this.pxH = this.h * TS;
    this.grid = new Uint8Array(this.w * this.h);
    this.spikes = new Uint8Array(this.w * this.h);
    this.crumbleState = new Map(); // "x,y" -> {broken:false, timer:0}
    this.secretsFound = {};
    this.compile();
    this.bgProps = this.buildBackground();
    this.foreProps = (def.fore || []).slice();
  }

  idx(x, y) { return y * this.w + x; }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) {
    if (x < 0 || x >= this.w) return T_SOLID;         // walls at level edges
    if (y < 0) return T_EMPTY;                        // open sky
    if (y >= this.h) return T_EMPTY;                  // pit
    const v = this.grid[y * this.w + x];
    if (v === T_CRUMBLE) {
      const st = this.crumbleState.get(x + ',' + y);
      if (st && st.broken) return T_EMPTY;
    }
    return v;
  }
  set(x, y, v) { if (this.inBounds(x, y)) this.grid[y * this.w + x] = v; }

  fillRect(r, val) {
    const [x, y, w, h] = r;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, val);
  }
  compile() {
    const d = this.def;
    for (const r of d.solids || []) this.fillRect(r, T_SOLID);
    for (const r of d.oneway || []) this.fillRect(r, T_ONEWAY);
    for (const l of d.ladders || []) this.fillRect(l.rect || l, T_LADDER);
    for (const c of d.crumble || []) this.fillRect(c, T_CRUMBLE);
    for (const s of d.spikes || []) this.fillRect([s.x, s.y, s.w || 1, s.h || 1], T_SPIKE);
    if (d.backwall) for (const r of d.backwall) this.fillRect(r, T_SOLID);
    // spikes directions
    for (const s of d.spikes || []) {
      const dir = SPIKE_DIR[s.dir || 'up'];
      for (let j = 0; j < (s.h || 1); j++) for (let i = 0; i < (s.w || 1); i++) {
        if (this.inBounds(s.x + i, s.y + j)) this.spikes[this.idx(s.x + i, s.y + j)] = dir;
      }
    }
    for (const c of d.crumble || []) {
      for (let j = 0; j < c[3]; j++) for (let i = 0; i < c[2]; i++) {
        this.crumbleState.set((c[0] + i) + ',' + (c[1] + j), { broken: false, timer: 0 });
      }
    }
  }

  /* ----------------------------- collision ----------------------------- */
  isSolidTile(x, y) { return this.get(x, y) === T_SOLID; }
  isSolidPx(px, py) { return this.get(Math.floor(px / TS), Math.floor(py / TS)) === T_SOLID; }
  tileAtPx(px, py) { return this.get(Math.floor(px / TS), Math.floor(py / TS)); }
  isLadderPx(px, py) { return this.get(Math.floor(px / TS), Math.floor(py / TS)) === T_LADDER; }
  spikeAtPx(px, py) { return this.get(Math.floor(px / TS), Math.floor(py / TS)) === T_SPIKE; }

  rectSolid(x, y, w, h) {
    const x0 = Math.floor(x / TS), x1 = Math.floor((x + w - 0.001) / TS);
    const y0 = Math.floor(y / TS), y1 = Math.floor((y + h - 0.001) / TS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (this.get(tx, ty) === T_SOLID) return true;
    }
    return false;
  }
  rectSpike(x, y, w, h) {
    const x0 = Math.floor(x / TS), x1 = Math.floor((x + w - 0.001) / TS);
    const y0 = Math.floor(y / TS), y1 = Math.floor((y + h - 0.001) / TS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (this.get(tx, ty) === T_SPIKE) return true;
    }
    return false;
  }
  rectType(x, y, w, h, type) {
    const x0 = Math.floor(x / TS), x1 = Math.floor((x + w - 0.001) / TS);
    const y0 = Math.floor(y / TS), y1 = Math.floor((y + h - 0.001) / TS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (this.get(tx, ty) === type) return true;
    }
    return false;
  }

  breakCrumbleAt(px, py) {
    const tx = Math.floor(px / TS), ty = Math.floor(py / TS);
    const key = tx + ',' + ty;
    const st = this.crumbleState.get(key);
    if (st && !st.broken) { st.broken = true; st.timer = 3.2; return true; }
    return false;
  }
  updateCrumble(dt) {
    for (const st of this.crumbleState.values()) {
      if (st.broken) {
        st.timer -= dt;
        if (st.timer <= 0) { st.broken = false; st.timer = 0; }
      }
    }
  }

  /* --------------------------- background ------------------------------ */
  buildBackground() {
    const list = [];
    const d = this.def;
    for (const b of d.bg || []) list.push(b);
    return list;
  }

  /* helper: iterate visible props for a parallax layer */
  visibleBg(cam, parallax, pad) {
    const out = [];
    const x0 = cam.x * parallax - (pad || 40);
    const x1 = cam.x * parallax + VIEW_W + (pad || 40);
    for (const b of this.bgProps) {
      if (b.layer !== parallax) continue;
      const w = 40 * (b.scale || 1);
      if (b.x + w > x0 && b.x < x1) out.push(b);
    }
    return out;
  }

  drawBackground(ctx, cam, time) {
    const th = this.theme;
    // base
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (th === 'sky') this.drawSkyBackdrop(ctx, cam, time);
    else if (th === 'forest') this.drawForestBackdrop(ctx, cam, time);
    else if (th === 'crypt') this.drawCryptBackdrop(ctx, cam, time);
    else if (th === 'boss') this.drawBossBackdrop(ctx, cam, time);

    // far prop layer
    for (const b of this.visibleBg(cam, 0.2, 60)) {
      const x = b.x - cam.x * 0.2 + (cam.ox || 0);
      drawProp(ctx, b.p, x, b.y - cam.y * 0.2, { alpha: b.a == null ? 0.14 : b.a, scale: b.scale || 1, flipX: b.flip });
    }
    // mid prop layer
    for (const b of this.visibleBg(cam, 0.45, 60)) {
      const x = b.x - cam.x * 0.45 + (cam.ox || 0);
      drawProp(ctx, b.p, x, b.y - cam.y * 0.45, { alpha: b.a == null ? 0.26 : b.a, scale: b.scale || 1, flipX: b.flip });
    }
    // near prop layer
    for (const b of this.visibleBg(cam, 0.75, 60)) {
      const x = b.x - cam.x * 0.75 + (cam.ox || 0);
      drawProp(ctx, b.p, x, b.y - cam.y * 0.75, { alpha: b.a == null ? 0.4 : b.a, scale: b.scale || 1, flipX: b.flip });
    }
  }

  drawSkyBackdrop(ctx, cam, time) {
    // distant cloud bands
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const y = 40 + i * 46 - ((cam.y * 0.06) % 40);
      const x = -60 + ((i * 271) % 420) - cam.x * (0.05 + i * 0.012);
      ctx.beginPath();
      ctx.ellipse(x, y, 160 + (i % 3) * 60, 14 + (i % 2) * 7, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    // stars
    const par = 0.08;
    const ox = -cam.x * par;
    ctx.save();
    for (let i = 0; i < 90; i++) {
      const x = ((i * 97) % 900) + ox * 1.0;
      const y = (i * 53) % 250;
      const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(time * 1.5 + i));
      const px = ((x % 900) + 900) % 900;
      if (px < VIEW_W + 20) {
        ctx.globalAlpha = 0.16 + tw * 0.3;
        ctx.fillStyle = '#fff';
        ctx.fillRect(Math.round(px), Math.round(y), 1, 1);
      }
    }
    ctx.restore();
    // moon
    const mx = VIEW_W - 110 - cam.x * 0.035, my = 74 - cam.y * 0.03;
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, my, 34, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.1;
    ctx.beginPath();
    ctx.arc(mx - 10, my - 8, 8, 0, TAU);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx + 12, my + 6, 5, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx + 2, my + 16, 3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  drawForestBackdrop(ctx, cam, time) {
    // distant leaf canopy
    ctx.save();
    ctx.globalAlpha = 0.055;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    for (let i = 0; i < 34; i++) {
      const bx = ((i * 137) % 1100) - cam.x * 0.06;
      const x = ((bx % 1100) + 1100) % 1100 - 40;
      if (x < -80 || x > VIEW_W + 80) continue;
      const by = 12 + ((i * 61) % 110);
      ctx.beginPath();
      ctx.arc(x, by, 14 + (i % 4) * 5, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.07;
    for (let i = 0; i < 9; i++) {
      const x = ((i * 173 + 60) - cam.x * 0.14) % 1000;
      const px = ((x % 1000) + 1000) % 1000 - 60;
      if (px < -20 || px > VIEW_W + 20) continue;
      ctx.fillRect(Math.round(px), 0, 1, 120 + (i % 3) * 40);
      for (let k = 0; k < 6; k++) ctx.fillRect(Math.round(px) + (k % 2 ? 1 : -1), 40 + k * 18, 1, 6);
    }
    ctx.restore();
    // huge distant trunks
    ctx.save();
    ctx.globalAlpha = 0.09;
    for (let i = 0; i < 14; i++) {
      const wx = i * 190 + 40;
      const x = wx - cam.x * 0.12;
      if (x < -120 || x > VIEW_W + 120) continue;
      const w = 30 + (i % 3) * 12;
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, -10, 2, VIEW_H + 20);
      ctx.fillRect(x + w, -10, 2, VIEW_H + 20);
      // canopy blobs
      for (let k = 0; k < 5; k++) {
        const bx = x + (k * 13) % (w + 20) - 8;
        const by = 30 + ((k * 47 + i * 23) % 90);
        ctx.beginPath();
        ctx.arc(bx, by, 10 + (k % 3) * 4, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  drawCryptBackdrop(ctx, cam, time) {
    // masonry wall
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = 0.05;
    const cell = 44;
    const ox = -((cam.x * 0.1) % cell + cell) % cell;
    for (let r = -1; r < 9; r++) {
      const y = Math.round(r * cell + 18 - ((cam.y * 0.1) % cell));
      const rowOff = (r % 2) ? cell * 0.5 : 0;
      for (let c = -1; c < VIEW_W / cell + 2; c++) {
        const x = Math.round(c * cell + ox + rowOff);
        ctx.fillRect(x, y, cell - 2, 1);
        ctx.fillRect(x, y, 1, cell - 1);
      }
    }
    ctx.globalAlpha = 0.06;
    for (let i = 0; i < 6; i++) {
      const wx = i * 210 + 60;
      const x = wx - cam.x * 0.16;
      if (x < -20 || x > VIEW_W + 20) continue;
      ctx.fillRect(Math.round(x), 0, 1, VIEW_H);
      for (let k = 0; k < 7; k++) ctx.fillRect(Math.round(x) - 1, 26 + k * 9, 3, 5);
    }
    ctx.restore();
    // distant arches + faint light shaft
    ctx.save();
    ctx.globalAlpha = 0.1;
    for (let i = 0; i < 10; i++) {
      const x = i * 260 - cam.x * 0.1 + 20;
      if (x < -200 || x > VIEW_W + 200) continue;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, VIEW_H);
      ctx.lineTo(x, 90);
      ctx.quadraticCurveTo(x + 70, 20, x + 140, 90);
      ctx.lineTo(x + 140, VIEW_H);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.05;
    const gx = VIEW_W * 0.7 - cam.x * 0.05;
    const grad = ctx.createLinearGradient(gx, 0, gx + 140, VIEW_H);
    grad.addColorStop(0, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(gx, 0); ctx.lineTo(gx + 160, 0); ctx.lineTo(gx + 300, VIEW_H); ctx.lineTo(gx - 40, VIEW_H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  drawBossBackdrop(ctx, cam, time) {
    // colossal half-closed eye in the void
    const cx = VIEW_W / 2 - cam.x * 0.06, cy = 150 - cam.y * 0.06;
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.4);
    ctx.save();
    ctx.translate(cx, cy);
    for (let ring = 0; ring < 5; ring++) {
      ctx.globalAlpha = 0.05 + ring * 0.02;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 150 + ring * 26 + pulse * 3, 78 + ring * 14 + pulse * 2, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.13;
    ctx.beginPath();
    ctx.ellipse(0, 0, 120, 58, 0, 0, TAU);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(0, 0, 46 + pulse * 4, 46 + pulse * 4, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 46 + pulse * 4, 46 + pulse * 4, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------------------------- terrain -------------------------------- */
  drawTerrain(ctx, cam, time) {
    const tx0 = Math.max(0, Math.floor(cam.x / TS) - 1);
    const tx1 = Math.min(this.w - 1, Math.ceil((cam.x + VIEW_W) / TS) + 1);
    const ty0 = Math.max(0, Math.floor(cam.y / TS) - 1);
    const ty1 = Math.min(this.h - 1, Math.ceil((cam.y + VIEW_H) / TS) + 1);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const t = this.get(tx, ty);
        if (t === T_EMPTY) continue;
        const px = Math.round(tx * TS - cam.x);
        const py = Math.round(ty * TS - cam.y);
        if (t === T_SOLID) {
          // opaque body: the atlas blocks are hollow outlines, so back them with black
          ctx.fillStyle = '#000';
          ctx.fillRect(px, py, TS, TS);
          drawTile(ctx, 'tiles', this.solidTileIndex(tx, ty), px, py);
          this.drawInterior(ctx, tx, ty, px, py);
        } else if (t === T_CRUMBLE) {
          ctx.fillStyle = '#000';
          ctx.fillRect(px, py, TS, TS);
          this.drawCrumble(ctx, tx, ty, px, py);
        } else if (t === T_ONEWAY) {
          this.drawOneway(ctx, tx, ty, px, py);
        } else if (t === T_LADDER) {
          this.drawLadder(ctx, tx, ty, px, py);
        } else if (t === T_SPIKE) {
          const dirs = ['up', 'down', 'left', 'right'];
          drawSpikes(ctx, px, py, TS, TS, dirs[this.spikes[this.idx(tx, ty)] - 1], 1);
        }
      }
    }
  }

  solidTileIndex(tx, ty) {
    const L = this.get(tx - 1, ty) !== T_SOLID;
    const R = this.get(tx + 1, ty) !== T_SOLID;
    const U = this.get(tx, ty - 1) !== T_SOLID;
    const D = this.get(tx, ty + 1) !== T_SOLID;
    let col = 1;
    if (L && R) col = 3; else if (L) col = 0; else if (R) col = 2;
    if (U && D) return G.BLOCK_ONE + col;
    if (U) return G.BLOCK_TOP + col;
    if (D) return G.BLOCK_BOT + col;
    return G.BLOCK_MID + col;
  }

  drawInterior(ctx, tx, ty, px, py) {
    // only decorate fully enclosed tiles -> suggests depth without noise on edges
    if (this.get(tx - 1, ty) === T_SOLID && this.get(tx + 1, ty) === T_SOLID &&
        this.get(tx, ty - 1) === T_SOLID && this.get(tx, ty + 1) === T_SOLID) {
      const h = hash2(tx, ty);
      // masonry texture inside the mass so the ground doesn't read as empty glass
      const brick = h > 0.66 ? 129 : h > 0.33 ? 128 : 127;
      drawTile(ctx, 'tiles', brick, px, py, { alpha: 0.16 + h * 0.1 });
      if (h > 0.35) {
        ctx.save();
        ctx.globalAlpha = 0.18 + h * 0.12;
        ctx.fillStyle = '#fff';
        const n = 1 + ((h * 100) | 0) % 2;
        for (let i = 0; i < n; i++) {
          const hx = hash2(tx * 7 + i, ty * 13 + i);
          const hy = hash2(tx * 3 + i, ty * 17 + i);
          ctx.fillRect(px + 2 + ((hx * 12) | 0), py + 2 + ((hy * 12) | 0), 1, 1);
        }
        ctx.restore();
      }
    }
  }

  drawCrumble(ctx, tx, ty, px, py) {
    const st = this.crumbleState.get(tx + ',' + ty);
    const shake = st && st.broken ? 0 : 0;
    drawTile(ctx, 'tiles', G.BLOCK_BOX, px, py);
    // crack marks so the player knows it breaks
    ctx.save();
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(performance.now() / 160 + tx);
    ctx.fillStyle = '#fff';
    ctx.fillRect(px + 6, py + 4, 1, 4);
    ctx.fillRect(px + 7, py + 8, 1, 3);
    ctx.fillRect(px + 10, py + 6, 1, 4);
    ctx.restore();
  }
  drawOneway(ctx, tx, ty, px, py) {
    drawTile(ctx, 'tiles', 141, px, py);
    if (this.theme === 'forest') {
      if (hash2(tx, ty) > 0.5) drawTile(ctx, 'tiles', 16, px, py);
    }
  }
  drawLadder(ctx, tx, ty, px, py) {
    const top = this.get(tx, ty - 1) !== T_LADDER;
    drawTile(ctx, 'tiles', top ? 61 : 60, px, py);
  }

  /* ---------------------------- decor ---------------------------------- */
  drawDecor(ctx, cam, front) {
    const list = front ? this.foreProps : (this.def.decor || []);
    for (const d of list) {
      const px = d.x * TS - cam.x;
      const py = d.y * TS - cam.y;
      const scale = d.scale || 1;
      if (px < -80 || px > VIEW_W + 80) continue;
      drawProp(ctx, d.p, px, py, { alpha: d.a == null ? 1 : d.a, flipX: d.flip, scale, yOffset: d.yo || 0 });
    }
  }

  /* subtle foreground silhouettes for depth */
  drawForeground(ctx, cam, time) {
    // foreground props come from level data
    this.drawDecor(ctx, cam, true);
  }
}
