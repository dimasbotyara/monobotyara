'use strict';
/* =========================================================================
   Atlas helpers: Kenney 1-Bit Platformer Pack tiles, props, sprite drawing
   ========================================================================= */

const ATLAS_COLS = { tiles: 20, cursor: 20, keysW: 34, keysB: 34 };

/* draw a 16x16 tile from an atlas */
function drawTile(ctx, atlasName, index, dx, dy, opts) {
  opts = opts || {};
  const img = IMG[atlasName];
  if (!img) return;
  const cols = ATLAS_COLS[atlasName] || 20;
  const sx = (index % cols) * TS;
  const sy = Math.floor(index / cols) * TS;
  const s = opts.scale || 1;
  const w = TS * s, h = TS * s;
  const a = opts.alpha == null ? 1 : opts.alpha;
  if (a <= 0) return;
  const oldA = ctx.globalAlpha;
  ctx.globalAlpha = oldA * a;
  if (opts.flipX) {
    ctx.save();
    ctx.translate(Math.round(dx) + w, Math.round(dy));
    ctx.scale(-1, 1);
    ctx.drawImage(img, sx, sy, TS, TS, 0, 0, w, h);
    ctx.restore();
  } else {
    ctx.drawImage(img, sx, sy, TS, TS, Math.round(dx), Math.round(dy), w, h);
  }
  ctx.globalAlpha = oldA;
}
/* draw a sub-rect of a tile (for partial spikes etc.) not needed for now */

/* tile index groups of the platformer atlas (verified by pixel inspection) */
const G = {
  BLOCK_TOP: 110,      // +0 left, +1 mid, +2 right, +3 narrow
  BLOCK_MID: 130,
  BLOCK_BOT: 150,
  BLOCK_ONE: 170,      // one-tile-tall block
  BLOCK_BOX: 90,       // standalone box
  SPECK: [127, 128, 129],
  DIRT: [107, 108, 109],
  GRASS_TOP: [114, 115, 116, 117, 118, 119]
};

/* ------------------------------ props ---------------------------------- */
/* every prop: list of [tileIndex, dx, dy] offsets, anchored at bottom-left */
const PROPS = {
  tree: { tiles: [[14, 0, -2], [34, 0, -1], [54, 0, 0]], solidish: 3 },
  pine: { tiles: [[15, 0, -2], [35, 0, -1], [55, 0, 0]], solidish: 3 },
  treeTall: { tiles: [[14, 0, -3], [34, 0, -2], [34, 0, -1], [54, 0, 0]] },
  mushroom: { tiles: [[33, 0, 0]] },
  mushroomBig: { tiles: [[53, 0, 0]] },
  bush: { tiles: [[122, 0, 0]] },
  grass1: { tiles: [[16, 0, 0]] },
  grass2: { tiles: [[18, 0, 0]] },
  grass3: { tiles: [[36, 0, 0]] },
  grass4: { tiles: [[38, 0, 0]] },
  flower: { tiles: [[37, 0, 0]] },
  flowers: { tiles: [[17, 0, 0]] },
  vineHang: { tiles: [[19, 0, 1]] },
  vine: { tiles: [[39, 0, 1]] },
  chain: { tiles: [[3, 0, 1], [23, 0, 2]] },
  chainHook: { tiles: [[3, 0, 1], [23, 0, 2], [43, 0, 3]] },
  bridge: { tiles: [[123, 0, 0], [124, 1, 0], [125, 2, 0]] },
  bridgeLong: { tiles: [[123, 0, 0], [124, 1, 0], [124, 2, 0], [125, 3, 0]] },
  hangingPlat: { tiles: [[160, 0, 0]] },
  thinPlat: { tiles: [[163, 0, 0]] },
  arch: { tiles: [[180, 0, 0], [181, 1, 0], [182, 2, 0]] },
  pavilion: { tiles: [[227, 0, 0], [228, 1, 0], [229, 2, 0]] },
  pillar: { tiles: [[200, 0, -2], [201, 0, -1], [202, 0, 0]] },
  pillarTall: { tiles: [[200, 0, -3], [201, 0, -2], [201, 0, -1], [202, 0, 0]] },
  lamp: { tiles: [[203, 0, -1], [204, 0, 0]] },
  lamp2: { tiles: [[205, 0, -1], [206, 0, 0]] },
  signpost: { tiles: [[184, 0, -1], [185, 0, 0]] },
  signpost2: { tiles: [[186, 0, -1], [187, 0, 0]] },
  trunk: { tiles: [[208, 0, -1], [209, 0, -1]] },
  trunkTall: { tiles: [[208, 0, -2], [209, 0, -2], [208, 0, -1], [209, 0, -1]] },
  crateSmall: { tiles: [[28, 0, 0]] },
  crate: { tiles: [[10, 0, 0]] },
  crateX: { tiles: [[30, 0, 0]] },
  crateStack: { tiles: [[10, 0, -1], [28, 0, 0]] },
  tombstone: { tiles: [[308, 0, 0]] },
  tombstone2: { tiles: [[309, 0, 0]] },
  tombstone3: { tiles: [[328, 0, 0]] },
  grave: { tiles: [[308, 0, -1], [309, 0, 0]] },
  doorFrame: { tiles: [[56, 0, -1], [56, 0, 0]] },
  winTall: { tiles: [[57, 0, -1], [57, 0, 0]] },
  window: { tiles: [[56, 0, 0]] },
  torch: { tiles: [[5, 0, -1], [23, 0, 0]] },
  arrowUp: { tiles: [[94, 0, 0]] },
  arrowDown: { tiles: [[95, 0, 0]] },
  cloudBlock: { tiles: [[127, 0, 0]] },
  cloudWide: { tiles: [[127, 0, 0], [128, 1, 0], [129, 2, 0]] },
  rock: { tiles: [[90, 0, 0]] },
  fence: { tiles: [[347, 0, 0], [348, 1, 0], [349, 2, 0]] },
  fencePost: { tiles: [[347, 0, 0]] }
};

function drawProp(ctx, name, px, py, opts) {
  opts = opts || {};
  const p = PROPS[name];
  if (!p) return;
  const sc = opts.scale || 1;
  const flip = opts.flipX;
  for (const [t, dx, dy] of p.tiles) {
    let ox = dx;
    if (flip) ox = -dx - 1;
    drawTile(ctx, opts.atlas || 'tiles', t,
      px + ox * TS * sc,
      py + dy * TS * sc + (opts.yOffset || 0),
      { alpha: opts.alpha == null ? 1 : opts.alpha, scale: sc, flipX: !!flip });
  }
}

/* --------------------------- hero pixel art ---------------------------- */
/* '#' white, 'o' black cut-out, '.' transparent */
const HERO_FRAMES = {
  idle: [
    '............',
    '.....#......',
    '.....#......',
    '...#####....',
    '..#ooooo#...',
    '..#o#o#o#...',
    '..#ooooo#...',
    '..#o###o#...',
    '...#####....',
    '..#.#.#.#...',
    '...#...#....',
    '...#...#....',
    '..##...##...',
    '.##.....##..'
  ],
  idle2: [
    '............',
    '............',
    '.....#......',
    '....#####...',
    '..#ooooo#...',
    '..#o#o#o#...',
    '..#ooooo#...',
    '..#o###o#...',
    '...#####....',
    '..#.#.#.#...',
    '...#...#....',
    '...#...#....',
    '..##...##...',
    '.##.....##..'
  ],
  run1: [
    '............',
    '.....#......',
    '.....#......',
    '...#####....',
    '..#ooooo#...',
    '..#o#o#o#...',
    '..#ooooo#...',
    '..#o###o#...',
    '...#####....',
    '...#.#..#...',
    '..#..#..#...',
    '..#..#..#...',
    '.#....#.#...',
    '##.....##...'
  ],
  run2: [
    '............',
    '.....#......',
    '.....#......',
    '...#####....',
    '..#ooooo#...',
    '..#o#o#o#...',
    '..#ooooo#...',
    '..#o###o#...',
    '...#####....',
    '...#.#.#....',
    '....#..#....',
    '....#..#....',
    '...##..##...',
    '..##....##..'
  ],
  run3: [
    '............',
    '.....#......',
    '.....#......',
    '...#####....',
    '..#ooooo#...',
    '..#o#o#o#...',
    '..#ooooo#...',
    '..#o###o#...',
    '...#####....',
    '...#.#..#...',
    '...#..#.#...',
    '...#..#.#...',
    '...#..##....',
    '....####....'
  ],
  run4: [
    '............',
    '.....#......',
    '.....#......',
    '...#####....',
    '..#ooooo#...',
    '..#o#o#o#...',
    '..#ooooo#...',
    '..#o###o#...',
    '...#####....',
    '...##..#....',
    '...#....#...',
    '...#....#...',
    '..##....##..',
    '.##......##.'
  ],
  jump: [
    '.........#..',
    '.....#...#..',
    '.....#..##..',
    '...#####....',
    '..#ooooo#...',
    '..#o#o#o#...',
    '..#ooooo#...',
    '..#o###o#...',
    '...#####....',
    '..#.#.#.#...',
    '.#.......#..',
    '.#.......#..',
    '##.......##.',
    '............'
  ],
  fall: [
    '............',
    '.....#......',
    '.....#......',
    '...#####....',
    '..#ooooo#...',
    '..#o#o#o#...',
    '..#ooooo#...',
    '..#o###o#...',
    '...#####....',
    '..#.#.#.#...',
    '..#.....#...',
    '.#.......#..',
    '.#.......#..',
    '##.......##.'
  ],
  dash: [
    '............',
    '..#..#......',
    '..#####.....',
    '.#ooooo#....',
    '.#o#o#o#....',
    '.#ooooo#....',
    '..#####.....',
    '.#.#.#.#....',
    '.#.....#....',
    '##.....##...',
    '............',
    '............',
    '............',
    '............'
  ],
  hurt: [
    '............',
    '............',
    '.....#......',
    '...#ooo#....',
    '..#ooooo#...',
    '..#o###o#...',
    '..#ooooo#...',
    '...#ooo#....',
    '..#######...',
    '..#.#.#.#...',
    '...#...#....',
    '...#...#....',
    '..##...##...',
    '............'
  ]
};
const heroCache = {};
function heroSprite(frame) {
  if (heroCache[frame]) return heroCache[frame];
  const rows = HERO_FRAMES[frame] || HERO_FRAMES.idle;
  const h = rows.length, w = rows[0].length;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let i = 0; i < w; i++) {
      const ch = rows[y][i];
      if (ch === '#') { x.fillStyle = '#fff'; x.fillRect(i, y, 1, 1); }
      else if (ch === 'o') { x.fillStyle = '#000'; x.fillRect(i, y, 1, 1); }
    }
  }
  heroCache[frame] = c;
  return c;
}
function drawHero(ctx, cx, cy, frame, flipX) {
  const c = heroSprite(frame);
  const x = Math.round(cx - c.width / 2), y = Math.round(cy - c.height);
  if (flipX) {
    ctx.save();
    ctx.translate(x + c.width, y);
    ctx.scale(-1, 1);
    ctx.drawImage(c, 0, 0);
    ctx.restore();
  } else ctx.drawImage(c, x, y);
}

/* ------------------------------ spikes --------------------------------- */
/* the pack has no spike tile — hand-drawn sawtooth in matching 1-bit style */
function drawSpikes(ctx, px, py, w, h, dir, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1;
  const n = Math.max(1, Math.round(w / 8));
  const sw = w / n;
  if (dir === 'up') {
    ctx.beginPath();
    ctx.moveTo(px, py + h);
    for (let i = 0; i < n; i++) {
      ctx.lineTo(px + sw * i + sw / 2, py + 2);
      ctx.lineTo(px + sw * (i + 1), py + h);
    }
    ctx.closePath();
    ctx.fill();
  } else if (dir === 'down') {
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let i = 0; i < n; i++) {
      ctx.lineTo(px + sw * i + sw / 2, py + h - 2);
      ctx.lineTo(px + sw * (i + 1), py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (dir === 'left' || dir === 'right') {
    const k = dir === 'left' ? 1 : -1;
    const nn = Math.max(1, Math.round(h / 8));
    const sh = h / nn;
    ctx.beginPath();
    if (dir === 'left') ctx.moveTo(px + w, py); else ctx.moveTo(px, py);
    for (let i = 0; i < nn; i++) {
      const yy = py + sh * i + sh / 2;
      if (dir === 'left') { ctx.lineTo(px + 2, yy); ctx.lineTo(px + w, py + sh * (i + 1)); }
      else { ctx.lineTo(px + w - 2, yy); ctx.lineTo(px, py + sh * (i + 1)); }
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/* ---------------------------- ok / cancel ------------------------------- */
function drawGear(ctx, cx, cy, r, rot, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#000';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.stroke();
  const teeth = 8;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(a) * (r + 5), Math.sin(a) * (r + 5));
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.35, 0, TAU);
  ctx.stroke();
  ctx.restore();
}
