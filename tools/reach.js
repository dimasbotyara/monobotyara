/* Coarse reachability analysis for hand-built levels.
   Optimistic (ignores walls/enemies for jumps) — reports "definitely broken"
   when a target cannot be reached by any plausible jump/ladder chain. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ctx = { console, Math, Date, performance: { now: () => 0 }, TS: 16 };
ctx.window = ctx; ctx.global = ctx;
vm.createContext(ctx);
const { LEVELS } = vm.runInContext(
  fs.readFileSync(path.join(ROOT, 'js/levels.js'), 'utf8') + '\n;({LEVELS, WORLDS, levelById})',
  ctx, { filename: 'levels.js' });

function analyze(lv) {
  const W = lv.width, H = lv.height;
  const g = Array.from({ length: H }, () => new Array(W).fill(0));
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

  const at = (x, y) => (x < 0 || x >= W) ? 1 : (y < 0 ? 0 : (y >= H ? 0 : g[y][x]));
  const solid = (x, y) => at(x, y) === 1 || at(x, y) === 5;
  const support = (x, y) => [1, 2, 5].includes(at(x, y));
  const walkable = (x, y) => !solid(x, y);
  const standable = (x, y) => walkable(x, y) && (support(x, y + 1) || at(x, y) === 4 || at(x, y - 1) === 4);

  const nodes = new Set();
  const key = (x, y) => x + ',' + y;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (standable(x, y)) nodes.add(key(x, y));

  const springs = new Set((lv.springs || []).map((s) => key(s[0], s[1])));
  const visited = new Set();
  const q = [];
  let start = null;
  for (let y = lv.spawn[1]; y < H; y++) if (standable(lv.spawn[0], y)) { start = [lv.spawn[0], y]; break; }
  if (!start) return { error: 'no standable spawn' };
  q.push(start); visited.add(key(start[0], start[1]));

  while (q.length) {
    const [cx, cy] = q.shift();
    const push = (x, y) => {
      const k = key(x, y);
      if (!visited.has(k) && nodes.has(k)) { visited.add(k); q.push([x, y]); }
    };
    if (at(cx, cy) === 4) {
      for (const dy of [-1, 1]) {
        const ny = cy + dy;
        if (ny < 0 || ny >= H) continue;
        if (at(cx, ny) === 4 || walkable(cx, ny)) push(cx, ny);
      }
      for (const dx of [-1, 1]) {
        const nx = cx + dx;
        if (walkable(nx, cy) && support(nx, cy + 1)) push(nx, cy);
      }
      continue;
    }
    for (const dx of [-1, 1]) {
      const nx = cx + dx;
      if (!walkable(nx, cy)) continue;
      if (support(nx, cy + 1)) push(nx, cy);
      if (walkable(nx, cy - 1) && support(nx, cy) && !solid(nx, cy - 2)) push(nx, cy - 1);
    }
    for (let dy = -5; dy <= 14; dy++) {
      const ny = cy + dy;
      if (ny < 1 || ny >= H) continue;
      let maxDx = dy < -3 ? 5 : (dy < 0 ? 7 : (dy === 0 ? 6 : (dy < 4 ? 6 : 9)));
      if (springs.has(key(cx, cy))) maxDx = 10;
      for (let dx = -maxDx; dx <= maxDx; dx++) {
        const nx = cx + dx;
        if (nx < 0 || nx >= W) continue;
        push(nx, ny);
      }
    }
    if (springs.has(key(cx, cy))) {
      for (let ny = cy - 1; ny >= cy - 7; ny--) {
        if (ny < 0) break;
        for (let dx = -6; dx <= 6; dx++) {
          const nx = cx + dx;
          if (nx < 0 || nx >= W) continue;
          push(nx, ny);
        }
      }
    }
  }

  const targets = [];
  if (lv.exit) targets.push({ name: 'exit', x: lv.exit.x, y: lv.exit.y });
  (lv.gems || []).forEach((gm, i) => targets.push({ name: 'gem' + (i + 1), x: gm[0], y: gm[1] }));
  (lv.keys || []).forEach((kk, i) => targets.push({ name: 'key' + (i + 1), x: kk[0], y: kk[1] }));
  (lv.checkpoints || []).forEach((cp, i) => targets.push({ name: 'checkpoint' + (i + 1), x: cp[0], y: cp[1] }));
  (lv.secrets || []).forEach((s) => targets.push({
    name: 'secret:' + s.name, x: Math.floor(s.x + s.w / 2), y: s.y + s.h - 1,
    rx: Math.floor(s.w / 2) + 1, ry: 2
  }));

  const results = [];
  for (const t of targets) {
    const rx = t.rx || 2, ry = t.ry || 3;
    let ok = false, near = null;
    for (const k of visited) {
      const [x, y] = k.split(',').map(Number);
      if (Math.abs(x - t.x) <= rx && Math.abs(y - t.y) <= ry) { ok = true; break; }
      if (!near || Math.abs(x - t.x) + Math.abs(y - t.y) < Math.abs(near[0] - t.x) + Math.abs(near[1] - t.y)) near = [x, y];
    }
    results.push({ ...t, ok, near });
  }
  return { reached: [...visited].filter((k) => nodes.has(k)).length, total: nodes.size, results };
}

let bad = 0;
for (const lv of LEVELS) {
  const r = analyze(lv);
  if (r.error) { console.log(`X ${lv.id}: ${r.error}`); bad++; continue; }
  const fails = r.results.filter((t) => !t.ok);
  console.log(`${fails.length ? 'X' : 'OK'} ${lv.id.padEnd(6)} ${lv.name}  nodes ${r.reached}/${r.total}`);
  for (const f of fails) {
    console.log(`     unreachable ${f.name} @${f.x},${f.y}  (closest ${f.near})`);
    bad++;
  }
}
console.log(bad ? `\n${bad} problem(s)` : '\nall targets reachable');
process.exit(bad ? 1 : 0);
