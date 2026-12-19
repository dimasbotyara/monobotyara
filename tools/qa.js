/* Level QA: renders hand-built levels as ASCII and checks invariants.
   usage: node tools/qa.js [levelId ...] */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ctx = { console, Math, Date, performance: { now: () => 0 }, TS: 16 };
ctx.window = ctx;
ctx.global = ctx;
vm.createContext(ctx);
let exported = null;
for (const f of ['js/levels.js']) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  exported = vm.runInContext(src + '\n;({LEVELS, WORLDS, levelById})', ctx, { filename: f });
}
const { LEVELS, WORLDS, levelById } = exported;

function compile(lv) {
  const W = lv.width, H = lv.height;
  const g = Array.from({ length: H }, () => new Array(W).fill(0)); // 0 empty 1 solid 2 oneway 3 spike 4 ladder 5 crumble
  const fill = (r, v) => {
    const [x, y, w, h] = r;
    for (let j = 0; j < (h || 1); j++) for (let i = 0; i < (w || 1); i++) {
      if (y + j < H && x + i < W && y + j >= 0 && x + i >= 0) g[y + j][x + i] = v;
    }
  };
  (lv.solids || []).forEach((r) => fill(r, 1));
  (lv.oneway || []).forEach((r) => fill(r, 2));
  (lv.ladders || []).forEach((r) => fill(r, 4));
  (lv.crumble || []).forEach((r) => fill(r, 5));
  (lv.spikes || []).forEach((s) => fill([s.x, s.y, s.w || 1, s.h || 1], 3));
  return g;
}

function render(lv) {
  const g = compile(lv);
  const W = lv.width, H = lv.height;
  const ch = g.map((row) => row.map((v) => [' ', '#', '=', '^', 'H', 'B'][v]));
  const put = (x, y, c) => { if (ch[y] && ch[y][x] !== undefined) ch[y][x] = c; };
  for (const c of lv.coins || []) put(c[0], c[1], 'o');
  for (const c of lv.gems || []) put(c[0], c[1], '*');
  for (const c of lv.hearts || []) put(c[0], c[1], 'h');
  for (const c of lv.keys || []) put(c[0], c[1], 'K');
  for (const c of lv.shields || []) put(c[0], c[1], 'S');
  for (const c of lv.enemies || []) put(c.x, c.y, 'E');
  for (const c of lv.checkpoints || []) put(c[0], c[1], 'C');
  for (const c of lv.signs || []) put(c.x, c.y, '?');
  for (const c of lv.springs || []) put(c[0], c[1], 's');
  for (const c of lv.movers || []) { put(c.x, c.y, 'M'); put(c.x + (c.w || 3) - 1, c.y, 'M'); }
  for (const c of lv.saws || []) put(Math.round(c.x / 16), Math.round(c.y / 16), 'X');
  for (const c of lv.doors || []) { put(c.x, c.y, 'D'); put(c.x, c.y + 1, 'D'); }
  if (lv.exit) { put(lv.exit.x, lv.exit.y, 'Z'); put(lv.exit.x, lv.exit.y + 1, 'Z'); }
  put(lv.spawn[0], lv.spawn[1], '@');
  const ruler = Array.from({ length: W }, (_, i) => (i % 10 === 0 ? String((i / 10) % 10) : ' ')).join('');
  let out = '   ' + ruler + '\n';
  ch.forEach((row, y) => { out += String(y).padStart(2, ' ') + ' ' + row.join('') + '\n'; });
  return out;
}

function checks(lv) {
  const g = compile(lv);
  const W = lv.width, H = lv.height;
  const issues = [];
  const at = (x, y) => (g[y] && g[y][x]) || 0;
  const solid = (x, y) => at(x, y) === 1;
  const under = (x, y) => {
    for (let yy = y + 1; yy < H; yy++) {
      if (at(x, yy) === 1 || at(x, yy) === 2) return yy - y;
    }
    return 999;
  };
  const spawn = lv.spawn;
  if (solid(spawn[0], spawn[1])) issues.push('spawn inside solid');
  const exit = lv.exit;
  if (exit) {
    if (solid(exit.x, exit.y) || solid(exit.x, exit.y + 1)) issues.push('exit inside solid');
    if (!solid(exit.x, exit.y + 2) && under(exit.x, exit.y) > 2) issues.push('exit not standing on ground');
  }
  for (const c of lv.coins || []) if (solid(c[0], c[1])) issues.push('coin in solid @' + c);
  for (const c of lv.gems || []) if (solid(c[0], c[1])) issues.push('gem in solid @' + c);
  for (const c of lv.hearts || []) if (solid(c[0], c[1])) issues.push('heart in solid @' + c);
  for (const c of lv.keys || []) if (solid(c[0], c[1])) issues.push('key in solid @' + c);
  for (const e of lv.enemies || []) {
    if (solid(e.x, e.y)) issues.push('enemy in solid @' + e.x + ',' + e.y);
  }
  for (const c of lv.checkpoints || []) {
    if (solid(c[0], c[1])) issues.push('checkpoint in solid @' + c);
    if (under(c[0], c[1]) > 2) issues.push('checkpoint floating @' + c);
  }
  for (const c of lv.springs || []) {
    if (solid(c[0], c[1])) issues.push('spring in solid @' + c);
    if (under(c[0], c[1]) > 2) issues.push('spring floating @' + c);
  }
  for (const e of lv.enemies || []) {
    if (['crawler', 'hopper', 'spitter', 'beetle'].includes(e.t) && under(e.x, e.y) > 2) {
      issues.push('ground enemy floating @' + e.x + ',' + e.y + ' (' + e.t + ')');
    }
  }
  for (const c of lv.signs || []) if (solid(c.x, c.y)) issues.push('sign in solid @' + c.x + ',' + c.y);
  for (const s of lv.spikes || []) {
    if (!solid(s.x, s.y + 1) && !solid(s.x + (s.w || 1) - 1, s.y + 1)) issues.push('spikes floating @' + s.x + ',' + s.y);
  }
  // ground row scan: find widest walkable gaps on the lowest floor
  return issues;
}

const targets = process.argv.slice(2);
for (const lv of LEVELS) {
  if (targets.length && !targets.includes(lv.id)) continue;
  console.log('='.repeat(100));
  console.log(`${lv.id}  «${lv.name}»  ${lv.width}x${lv.height}  theme=${lv.theme}`);
  console.log('='.repeat(100));
  console.log(render(lv));
  const iss = checks(lv);
  if (iss.length) { console.log('ISSUES:'); iss.forEach((i) => console.log('  ! ' + i)); }
  else console.log('no invariant issues');
  const counts = {
    coins: (lv.coins || []).length, gems: (lv.gems || []).length,
    enemies: (lv.enemies || []).length, signs: (lv.signs || []).length,
    decor: (lv.decor || []).length, bg: (lv.bg || []).length
  };
  console.log('counts', JSON.stringify(counts));
}
