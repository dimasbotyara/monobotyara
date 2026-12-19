'use strict';
/* =========================================================================
   УРОВНИ — построены вручную. Никакой генерации: только авторская раскладка.
   ========================================================================= */

/* -------------------------- authoring helpers ------------------------- */
function gnd(x0, x1, top, base) { return [x0, top, x1 - x0 + 1, (base || 32) - top]; }
function blk(x, y, w, h) { return [x, y, w || 1, h || 1]; }
function coinRow(x0, x1, y, step) {
  const a = [];
  for (let x = x0; x <= x1; x += (step || 2)) a.push([x, y]);
  return a;
}
function coinArc(cx, y, n, radius) {
  const a = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    a.push([cx - radius + Math.round(t * radius * 2), y - Math.round(Math.sin(t * Math.PI) * radius * 0.7)]);
  }
  return a;
}
function D(p, x, y, extra) { return Object.assign({ p, x, y }, extra || {}); }
function bgRow(p, x0, x1, step, y, layer, extra) {
  const a = [];
  for (let x = x0; x <= x1; x += step) a.push(Object.assign({ p, x: x * TS, y: y * TS, layer: layer || 0.45 }, extra || {}));
  return a;
}
function bgOne(p, x, y, layer, extra) {
  return [Object.assign({ p, x: x * TS, y: y * TS, layer: layer || 0.45 }, extra || {})];
}

const WORLDS = [
  { id: 'w1', num: 1, name: 'РЖАВЫЕ КАТАКОМБЫ', theme: 'crypt', levelIds: ['w1l1', 'w1l2', 'w1l3'] },
  { id: 'w2', num: 2, name: 'ЛЕС ПОТЕРЯННЫХ', theme: 'forest', levelIds: ['w2l1', 'w2l2', 'w2l3'] },
  { id: 'w3', num: 3, name: 'НЕБЕСНЫЕ ОБЛОМКИ', theme: 'sky', levelIds: ['w3l1', 'w3l2', 'w3l3'] },
  { id: 'wb', num: 4, name: 'БЕЗДНА', theme: 'boss', levelIds: ['boss'] }
];

const LEVELS = [
  /* =====================================================================
     МИР 1 — 1. ПРОБУЖДЕНИЕ
     ===================================================================== */
  {
    id: 'w1l1', world: 0, theme: 'crypt', music: 'w1',
    name: 'ПРОБУЖДЕНИЕ', sub: 'ты снова включился', worldName: 'МИР I · РЖАВЫЕ КАТАКОМБЫ',
    width: 122, height: 32, spawn: [2, 26],
    startHint: 'Добро пожаловать в катакомбы.',
    solids: [
      gnd(0, 24, 27), gnd(28, 50, 27), gnd(54, 78, 27), gnd(82, 122, 27),
      blk(8, 24, 3), blk(14, 22, 3), blk(18, 24, 3),
      blk(26, 24, 3), blk(34, 24, 4), blk(42, 22, 3), blk(46, 24, 3),
      blk(52, 24, 4), blk(60, 24, 3), blk(66, 22, 3), blk(70, 24, 3),
      blk(80, 24, 4), blk(88, 24, 3), blk(100, 26, 4, 1), blk(104, 25, 4, 2)
    ],
    spikes: [
      { x: 62, y: 26, w: 2, h: 1, dir: 'up' },
      { x: 92, y: 26, w: 2, h: 1, dir: 'up' }
    ],
    coins: [
      ...coinRow(5, 9, 25), ...coinRow(10, 12, 23, 1),
      ...coinArc(26, 21, 5, 2),
      ...coinRow(35, 38, 22), ...coinRow(43, 45, 20, 1),
      ...coinRow(47, 49, 22),
      ...coinArc(51, 21, 5, 2),
      ...coinRow(56, 59, 25),
      ...coinRow(67, 69, 20, 1),
      ...coinRow(71, 74, 22),
      ...coinRow(84, 87, 25),
      ...coinRow(89, 91, 22),
      ...coinRow(101, 103, 23), ...coinRow(105, 108, 22)
    ],
    gems: [[15, 20]],
    hearts: [[67, 20]],
    checkpoints: [[48, 26]],
    enemies: [
      { t: 'crawler', x: 21, y: 26 },
      { t: 'hopper', x: 37, y: 26 },
      { t: 'crawler', x: 58, y: 26, dir: -1 },
      { t: 'flyer', x: 64, y: 21, range: 40 },
      { t: 'crawler', x: 86, y: 26 },
      { t: 'spitter', x: 108, y: 26, rate: 2.6 }
    ],
    signs: [
      { x: 4, y: 26, text: 'A / D  или  ← →  — идти влево-вправо' },
      { x: 12, y: 26, text: 'ПРОБЕЛ — прыжок. В воздухе нажми ещё раз: двойной прыжок!' },
      { x: 43, y: 26, text: 'SHIFT — рывок. В рывке ты неуязвим и сносишь врагов.' },
      { x: 98, y: 26, text: 'Дверь впереди. Иногда путь вверх важнее пути вперёд.' }
    ],
    exit: { x: 114, y: 25 },
    decor: [
      D('tombstone', 3, 26), D('bush', 6, 26), D('tombstone2', 11, 26),
      D('lamp', 16, 26), D('crate', 19, 26), D('grass1', 22, 26),
      D('tombstone3', 30, 26), D('bush', 33, 26), D('pillar', 39, 26),
      D('tombstone', 44, 26), D('lamp2', 46, 26), D('crateStack', 55, 26),
      D('tombstone2', 57, 26), D('bush', 68, 26), D('pillar', 74, 26),
      D('tombstone', 83, 26), D('bush', 85, 26), D('lamp', 90, 26),
      D('crate', 95, 26), D('tombstone3', 97, 26), D('grass2', 99, 26),
      D('pillar', 110, 26), D('bush', 117, 26), D('tombstone', 119, 26),
      D('flowers', 87, 26)
    ],
    fore: [
      D('chain', 9, 2, { a: 0.18 }), D('chainHook', 27, 1, { a: 0.16 }),
      D('chain', 48, 2, { a: 0.16 }), D('chainHook', 72, 1, { a: 0.18 }),
      D('chain', 96, 2, { a: 0.14 })
    ],
    bg: [
      ...bgRow('arch', 2, 60, 15, 27, 0.45, { scale: 1.6, a: 0.16 }),
      ...bgRow('pillar', 6, 58, 11, 27, 0.2, { scale: 1.4, a: 0.13 }),
      ...bgOne('pavilion', 30, 27, 0.45, { scale: 1.5, a: 0.2 }),
      ...bgOne('arch', 44, 27, 0.45, { scale: 1.8, a: 0.18 }),
      ...bgRow('trunk', 34, 62, 7, 27, 0.2, { scale: 1.2, a: 0.12 })
    ]
  },

  /* =====================================================================
     МИР 1 — 2. СПУСК В ГЛУБИНУ
     ===================================================================== */
  {
    id: 'w1l2', world: 0, theme: 'crypt', music: 'w1',
    name: 'СПУСК В ГЛУБИНУ', sub: 'ключ, лестницы и шестерни', worldName: 'МИР I · РЖАВЫЕ КАТАКОМБЫ',
    width: 148, height: 36, spawn: [2, 30],
    startHint: 'Где-то здесь спрятан ключ.',
    solids: [
      gnd(0, 22, 31, 36), gnd(27, 44, 31, 36), gnd(49, 66, 31, 36),
      gnd(72, 96, 31, 36), gnd(101, 148, 31, 36),
      blk(24, 28, 3), blk(45, 28, 4), blk(68, 28, 4), blk(98, 28, 3),
      blk(30, 22, 12, 1), blk(56, 20, 10, 1), blk(80, 19, 12, 1),
      blk(104, 24, 5, 1), blk(112, 21, 6, 1),
      blk(82, 16, 4, 1), blk(87, 12, 5, 1), blk(93, 9, 3, 1),
      blk(126, 26, 4, 2), blk(131, 24, 4, 4), blk(136, 23, 4, 5)
    ],
    ladders: [[29, 21, 1, 10], [55, 19, 1, 12], [79, 18, 1, 13], [118, 20, 1, 11]],
    spikes: [
      { x: 18, y: 30, w: 3, h: 1, dir: 'up' },
      { x: 50, y: 30, w: 2, h: 1, dir: 'up' },
      { x: 88, y: 30, w: 3, h: 1, dir: 'up' },
      { x: 120, y: 30, w: 3, h: 1, dir: 'up' }
    ],
    coins: [
      ...coinRow(4, 8, 29), ...coinRow(10, 14, 26), ...coinRow(15, 17, 23, 1),
      ...coinRow(23, 25, 26), ...coinArc(24, 25, 4, 2),
      ...coinRow(31, 41, 20), ...coinRow(35, 43, 25),
      ...coinArc(46, 25, 4, 2),
      ...coinRow(57, 65, 18, 1), ...coinRow(52, 55, 25),
      ...coinRow(69, 71, 26),
      ...coinRow(81, 91, 17), ...coinRow(76, 79, 25),
      ...coinRow(99, 103, 26),
      ...coinRow(105, 109, 22), ...coinRow(113, 118, 19, 1),
      ...coinRow(122, 126, 25), ...coinRow(131, 141, 21, 2)
    ],
    gems: [[37, 20], [116, 19], [90, 10]],
    hearts: [[58, 18]],
    keys: [[24, 26]],
    checkpoints: [[43, 30], [102, 30]],
    enemies: [
      { t: 'crawler', x: 12, y: 30 },
      { t: 'hopper', x: 40, y: 30 },
      { t: 'crawler', x: 54, y: 30, dir: -1 },
      { t: 'flyer', x: 62, y: 16, range: 46 },
      { t: 'crawler', x: 78, y: 30 },
      { t: 'spitter', x: 92, y: 30, rate: 2.2 },
      { t: 'flyer', x: 108, y: 17, range: 52 },
      { t: 'crawler', x: 124, y: 30, dir: -1 },
      { t: 'hopper', x: 139, y: 22 }
    ],
    movers: [
      { x: 92, y: 26, w: 3, axis: 'y', dist: 3, speed: 34, phase: 0, visual: 'metal' },
      { x: 46, y: 24, w: 3, axis: 'x', dist: 4, speed: 40, phase: 1.2 }
    ],
    saws: [
      { x: 66, y: 28, r: 11, axis: 'y', dist: 3, speed: 46 },
      { x: 118, y: 26, r: 12, axis: 'x', dist: 5, speed: 52 }
    ],
    doors: [{ x: 143, y: 28, h: 3, locked: true }],
    exit: { x: 145, y: 29 },
    secrets: [{ x: 85, y: 7, w: 7, h: 5, name: 'Чертёж первого бита' }],
    signs: [
      { x: 6, y: 30, text: 'Ключ открывает одну дверь. Не потеряй его.' },
      { x: 31, y: 30, text: 'W / S на лестнице — вверх и вниз.' },
      { x: 64, y: 30, text: 'Пилы не любят рывки. Используй это.' },
      { x: 100, y: 30, text: 'Где-то наверху есть комната, которой нет на карте.' }
    ],
    decor: [
      D('tombstone', 3, 30), D('bush', 5, 30), D('tombstone2', 9, 30),
      D('lamp', 16, 30), D('crate', 20, 30), D('pillar', 28, 30),
      D('tombstone3', 32, 21), D('grass1', 38, 21), D('lamp2', 51, 30),
      D('crateStack', 57, 30), D('tombstone', 63, 30), D('bush', 70, 30),
      D('pillar', 82, 30), D('tombstone2', 86, 30), D('grass2', 94, 30),
      D('lamp', 105, 23), D('crate', 110, 30), D('tombstone', 122, 30),
      D('bush', 126, 30), D('tombstone3', 133, 22), D('flowers', 137, 30),
      D('pillar', 141, 30), D('grass3', 67, 30)
    ],
    fore: [
      D('chain', 12, 2, { a: 0.16 }), D('chainHook', 40, 1, { a: 0.18 }),
      D('chain', 74, 2, { a: 0.14 }), D('chainHook', 108, 1, { a: 0.16 })
    ],
    bg: [
      ...bgRow('arch', 2, 70, 13, 31, 0.45, { scale: 1.7, a: 0.15 }),
      ...bgRow('pillar', 5, 68, 9, 31, 0.2, { scale: 1.3, a: 0.11 }),
      ...bgOne('pavilion', 36, 31, 0.45, { scale: 1.6, a: 0.18 }),
      ...bgOne('pavilion', 76, 31, 0.45, { scale: 1.8, a: 0.16 }),
      ...bgRow('trunk', 48, 90, 8, 31, 0.2, { scale: 1.1, a: 0.1 })
    ]
  },

  /* =====================================================================
     МИР 1 — 3. ЗАЛ ШЕСТЕРЁН (вертикальный подъём)
     ===================================================================== */
  {
    id: 'w1l3', world: 0, theme: 'crypt', music: 'w1',
    name: 'ЗАЛ ШЕСТЕРЁН', sub: 'вверх, только вверх', worldName: 'МИР I · РЖАВЫЕ КАТАКОМБЫ',
    width: 92, height: 46, spawn: [3, 40],
    startHint: 'Поднимайся. Внизу осталась только тьма.',
    solids: [
      gnd(0, 26, 41, 46), gnd(30, 64, 41, 46), gnd(68, 92, 41, 46),
      // climbing tower
      blk(8, 38, 5, 1), blk(15, 35, 5, 1), blk(22, 32, 5, 1),
      blk(29, 29, 5, 1), blk(36, 26, 5, 1), blk(43, 23, 5, 1),
      blk(36, 20, 5, 1), blk(29, 17, 5, 1), blk(22, 14, 5, 1),
      blk(15, 11, 5, 1), blk(8, 8, 5, 1),
      blk(2, 6, 7, 1),
      // side ledges / alternate route
      blk(52, 36, 4, 1), blk(58, 33, 4, 1), blk(64, 30, 4, 1),
      blk(72, 27, 5, 1), blk(66, 24, 5, 1), blk(58, 21, 5, 1),
      blk(50, 18, 5, 1), blk(42, 15, 5, 1), blk(34, 12, 5, 1),
      blk(26, 9, 5, 1), blk(16, 5, 6, 1)
    ],
    ladders: [[48, 22, 1, 19], [71, 26, 1, 15]],
    crumble: [[24, 21, 3, 1], [40, 15, 3, 1], [60, 12, 3, 1]],
    spikes: [
      { x: 6, y: 40, w: 2, h: 1, dir: 'up' },
      { x: 13, y: 40, w: 2, h: 1, dir: 'up' },
      { x: 34, y: 40, w: 4, h: 1, dir: 'up' },
      { x: 48, y: 40, w: 2, h: 1, dir: 'up' },
      { x: 56, y: 40, w: 2, h: 1, dir: 'up' },
      { x: 74, y: 40, w: 3, h: 1, dir: 'up' },
      { x: 30, y: 28, w: 1, h: 1, dir: 'down' },
      { x: 37, y: 19, w: 1, h: 1, dir: 'down' },
      { x: 23, y: 13, w: 1, h: 1, dir: 'down' }
    ],
    coins: [
      ...coinRow(4, 7, 39),
      ...coinRow(9, 12, 36), ...coinRow(16, 19, 33),
      ...coinRow(23, 27, 30), ...coinRow(30, 33, 27),
      ...coinRow(37, 41, 24), ...coinRow(44, 46, 21),
      ...coinRow(37, 40, 18), ...coinRow(30, 34, 15),
      ...coinRow(23, 27, 12), ...coinRow(16, 20, 9),
      ...coinRow(9, 12, 6), ...coinRow(3, 7, 4),
      ...coinRow(53, 55, 34), ...coinRow(59, 61, 31),
      ...coinRow(65, 67, 28), ...coinRow(73, 76, 25)
    ],
    gems: [[18, 32], [38, 23], [10, 5]],
    hearts: [[45, 20], [27, 8]],
    checkpoints: [[20, 40], [52, 35], [72, 26]],
    enemies: [
      { t: 'crawler', x: 18, y: 40 },
      { t: 'crawler', x: 32, y: 40, dir: -1 },
      { t: 'hopper', x: 50, y: 40 },
      { t: 'flyer', x: 24, y: 30, range: 46 },
      { t: 'flyer', x: 40, y: 22, range: 40 },
      { t: 'crawler', x: 44, y: 22, dir: -1 },
      { t: 'ghost', x: 34, y: 14 },
      { t: 'spitter', x: 62, y: 40, rate: 2.0 },
      { t: 'beetle', x: 80, y: 40, dir: -1 },
      { t: 'flyer', x: 12, y: 9, range: 30 }
    ],
    movers: [
      { x: 33, y: 34, w: 2, axis: 'y', dist: 4, speed: 36, phase: 0 },
      { x: 52, y: 28, w: 2, axis: 'x', dist: 5, speed: 42, phase: 1 },
      { x: 44, y: 17, w: 2, axis: 'y', dist: 4, speed: 38, phase: 2 },
      { x: 62, y: 8, w: 3, axis: 'x', dist: 5, speed: 44, phase: 0.5 }
    ],
    saws: [
      { x: 27, y: 35, r: 12, axis: 'x', dist: 4, speed: 50 },
      { x: 55, y: 25, r: 13, axis: 'y', dist: 5, speed: 44 },
      { x: 33, y: 12, r: 12, axis: 'x', dist: 6, speed: 56 },
      { x: 76, y: 36, r: 14, axis: 'y', dist: 5, speed: 40 }
    ],
    springs: [[58, 40], [84, 40], [10, 37]],
    doors: [{ x: 6, y: 4, h: 2, locked: true }],
    exit: { x: 8, y: 4 },
    keys: [[66, 29]],
    secrets: [{ x: 33, y: 18, w: 8, h: 4, name: 'Шестерня основателя' }],
    signs: [
      { x: 3, y: 40, text: 'Шестерни не спят. Ты — тоже.' },
      { x: 47, y: 22, text: 'Лестница ведёт туда, куда не ведёт прыжок.' },
      { x: 66, y: 40, text: 'Ключ ищи выше. Дверь — на самом верху.' },
      { x: 11, y: 40, text: 'Пружины-грибы бросают вверх. Не бойся.' }
    ],
    decor: [
      D('tombstone', 3, 40), D('bush', 16, 40), D('tombstone2', 22, 40),
      D('lamp', 25, 31), D('crate', 38, 40), D('pillar', 46, 40),
      D('tombstone3', 54, 35), D('bush', 60, 40), D('lamp2', 64, 40),
      D('crateStack', 70, 40), D('tombstone', 78, 40), D('bush', 86, 40),
      D('pillar', 90, 40), D('tombstone2', 10, 7), D('grass1', 4, 5),
      D('crate', 14, 5), D('tombstone', 28, 8), D('grass2', 42, 14),
      D('lamp', 51, 17), D('bush', 62, 32), D('flowers', 74, 26)
    ],
    fore: [
      D('chain', 7, 2, { a: 0.16 }), D('chainHook', 22, 1, { a: 0.14 }),
      D('chain', 41, 2, { a: 0.17 }), D('chainHook', 63, 1, { a: 0.15 }),
      D('chain', 84, 2, { a: 0.16 })
    ],
    bg: [
      ...bgRow('pillar', 3, 60, 8, 41, 0.45, { scale: 1.5, a: 0.18 }),
      ...bgRow('arch', 4, 62, 14, 41, 0.2, { scale: 1.9, a: 0.12 }),
      ...bgRow('trunk', 30, 88, 7, 41, 0.45, { scale: 1.3, a: 0.14 }),
      ...bgRow('pillar', 70, 90, 9, 41, 0.2, { scale: 1.6, a: 0.13 })
    ]
  },

  /* =====================================================================
     МИР 2 — 1. КРОНЫ
     ===================================================================== */
  {
    id: 'w2l1', world: 1, theme: 'forest', music: 'w2',
    name: 'КРОНЫ', sub: 'лес дышит', worldName: 'МИР II · ЛЕС ПОТЕРЯННЫХ',
    width: 132, height: 34, spawn: [2, 28],
    startHint: 'Здесь всё растёт вверх. И ты тоже.',
    solids: [
      gnd(0, 20, 29, 34), gnd(26, 46, 29, 34), gnd(52, 74, 29, 34),
      gnd(80, 104, 29, 34), gnd(110, 132, 29, 34),
      blk(8, 25, 4, 2), blk(16, 22, 4, 2),
      blk(30, 25, 4, 1), blk(38, 22, 4, 1), blk(44, 19, 4, 1),
      blk(48, 15, 4, 1), blk(40, 12, 4, 1),
      blk(58, 24, 5, 1), blk(66, 21, 4, 1), blk(72, 18, 5, 1),
      blk(84, 24, 4, 1), blk(92, 21, 5, 1), blk(100, 18, 4, 1),
      blk(114, 24, 4, 1), blk(122, 21, 5, 1), blk(128, 25, 4, 4)
    ],
    oneway: [[22, 20, 6, 1], [76, 15, 6, 1], [106, 20, 6, 1]],
    springs: [[14, 28], [40, 28], [62, 28], [88, 28], [118, 28]],
    crumble: [[20, 25, 3, 1], [74, 25, 3, 1]],
    coins: [
      ...coinRow(4, 7, 26), ...coinRow(9, 11, 22),
      ...coinArc(22, 24, 5, 3),
      ...coinRow(31, 34, 22), ...coinRow(39, 42, 19),
      ...coinRow(45, 47, 16), ...coinRow(41, 43, 9),
      ...coinArc(50, 22, 5, 3),
      ...coinRow(59, 63, 21), ...coinRow(67, 70, 18),
      ...coinRow(73, 77, 15, 1), ...coinRow(77, 80, 13),
      ...coinRow(85, 89, 21), ...coinRow(93, 97, 18),
      ...coinRow(101, 104, 15),
      ...coinArc(108, 22, 5, 3),
      ...coinRow(115, 118, 21), ...coinRow(123, 127, 18)
    ],
    gems: [[18, 20], [42, 10], [74, 13]],
    hearts: [[60, 21], [102, 15]],
    checkpoints: [[44, 28], [100, 28]],
    enemies: [
      { t: 'crawler', x: 10, y: 28 },
      { t: 'hopper', x: 18, y: 28 },
      { t: 'flyer', x: 24, y: 18, range: 44 },
      { t: 'crawler', x: 34, y: 28 },
      { t: 'spitter', x: 42, y: 28, rate: 2.4 },
      { t: 'flyer', x: 55, y: 16, range: 50 },
      { t: 'crawler', x: 60, y: 28, dir: -1 },
      { t: 'ghost', x: 68, y: 14 },
      { t: 'hopper', x: 86, y: 28 },
      { t: 'flyer', x: 96, y: 20, range: 48 },
      { t: 'beetle', x: 100, y: 28, dir: -1 },
      { t: 'crawler', x: 116, y: 28 },
      { t: 'spitter', x: 124, y: 28, rate: 2.2 }
    ],
    movers: [
      { x: 22, y: 26, w: 3, axis: 'y', dist: 4, speed: 34, phase: 0 },
      { x: 52, y: 20, w: 3, axis: 'x', dist: 6, speed: 40, phase: 1 },
      { x: 78, y: 22, w: 2, axis: 'y', dist: 5, speed: 38, phase: 0.5 },
      { x: 106, y: 17, w: 3, axis: 'x', dist: 6, speed: 42, phase: 2 }
    ],
    saws: [{ x: 30, y: 24, r: 11, axis: 'x', dist: 4, speed: 46 }],
    signs: [
      { x: 4, y: 28, text: 'Грибы здесь пружинят. Прыгай на шляпку.' },
      { x: 38, y: 28, text: 'Призраки проходят сквозь стены. Только рывок их берёт.' },
      { x: 92, y: 28, text: 'Наверху кто-то оставил свет. Поднимись.' }
    ],
    secrets: [{ x: 36, y: 8, w: 7, h: 4, name: 'Гнездо светлячков' }],
    decor: [
      D('tree', 4, 28), D('bush', 7, 28), D('mushroom', 12, 28),
      D('pine', 17, 28), D('grass1', 20, 28), D('flowers', 27, 28),
      D('treeTall', 32, 28), D('mushroomBig', 36, 28), D('bush', 40, 28),
      D('pine', 45, 28), D('tree', 55, 28), D('grass3', 58, 28),
      D('mushroom', 64, 28), D('bush', 70, 28), D('pine', 75, 28),
      D('treeTall', 84, 28), D('flowers', 88, 28), D('mushroom', 94, 28),
      D('bush', 98, 28), D('tree', 104, 28), D('grass2', 112, 28),
      D('pine', 118, 28), D('mushroomBig', 124, 28), D('bush', 130, 28),
      D('tree', 30, 24), D('pine', 60, 23), D('tree', 92, 20)
    ],
    fore: [
      D('vine', 9, 1, { a: 0.2 }), D('vineHang', 28, 1, { a: 0.18 }),
      D('vine', 47, 1, { a: 0.2 }), D('vineHang', 70, 1, { a: 0.16 }),
      D('vine', 95, 1, { a: 0.18 })
    ],
    bg: [
      ...bgRow('tree', 3, 60, 9, 29, 0.45, { scale: 1.5, a: 0.16 }),
      ...bgRow('pine', 6, 62, 7, 29, 0.2, { scale: 1.7, a: 0.1 }),
      ...bgRow('trunk', 4, 64, 11, 29, 0.2, { scale: 1.2, a: 0.12 }),
      ...bgRow('tree', 66, 130, 8, 29, 0.45, { scale: 1.4, a: 0.15 })
    ]
  },

  /* =====================================================================
     МИР 2 — 2. ГНИЛОЙ МОСТ
     ===================================================================== */
  {
    id: 'w2l2', world: 1, theme: 'forest', music: 'w2',
    name: 'ГНИЛОЙ МОСТ', sub: 'не смотри вниз', worldName: 'МИР II · ЛЕС ПОТЕРЯННЫХ',
    width: 146, height: 34, spawn: [2, 28],
    startHint: 'Мосты здесь держатся на честном слове.',
    solids: [
      gnd(0, 16, 29, 34), gnd(58, 74, 29, 34), gnd(96, 112, 29, 34), gnd(132, 146, 29, 34),
      blk(6, 25, 4, 1), blk(12, 22, 4, 1),
      blk(20, 24, 5, 1), blk(28, 21, 4, 1), blk(35, 24, 5, 1), blk(42, 21, 4, 1),
      blk(50, 24, 5, 1), blk(62, 25, 4, 1), blk(68, 22, 4, 1),
      blk(78, 24, 5, 1), blk(86, 21, 4, 1), blk(90, 18, 4, 1),
      blk(100, 24, 5, 1), blk(108, 21, 4, 1), blk(114, 24, 5, 1),
      blk(122, 21, 4, 1), blk(128, 24, 4, 1), blk(137, 26, 4, 3)
    ],
    oneway: [
      [18, 20, 8, 1], [26, 18, 8, 1], [40, 19, 9, 1], [50, 17, 6, 1],
      [76, 20, 8, 1], [88, 19, 8, 1], [114, 18, 9, 1], [124, 20, 8, 1]
    ],
    crumble: [[34, 19, 3, 1], [48, 21, 3, 1], [82, 17, 3, 1], [120, 16, 3, 1]],
    springs: [[10, 28], [64, 28], [104, 28]],
    spikes: [
      { x: 10, y: 28, w: 2, h: 1, dir: 'up' },
      { x: 66, y: 28, w: 2, h: 1, dir: 'up' },
      { x: 138, y: 25, w: 2, h: 1, dir: 'up' }
    ],
    coins: [
      ...coinRow(4, 8, 26), ...coinRow(7, 9, 23),
      ...coinRow(14, 16, 19, 1),
      ...coinRow(19, 25, 18, 1), ...coinRow(27, 33, 16, 1),
      ...coinRow(36, 39, 22), ...coinRow(43, 46, 19),
      ...coinRow(51, 55, 15, 1),
      ...coinRow(59, 63, 26), ...coinRow(69, 72, 19),
      ...coinRow(77, 84, 18, 1), ...coinRow(91, 94, 16, 1),
      ...coinRow(98, 102, 26), ...coinRow(109, 112, 19),
      ...coinRow(115, 123, 16, 1), ...coinRow(125, 130, 18, 1),
      ...coinRow(134, 141, 24, 2)
    ],
    gems: [[44, 17], [91, 15], [126, 17]],
    hearts: [[30, 19], [118, 15]],
    keys: [[70, 19]],
    checkpoints: [[60, 28], [100, 28]],
    enemies: [
      { t: 'crawler', x: 8, y: 28 },
      { t: 'flyer', x: 18, y: 14, range: 40 },
      { t: 'spitter', x: 22, y: 23, rate: 2.4 },
      { t: 'ghost', x: 40, y: 12 },
      { t: 'hopper', x: 62, y: 28 },
      { t: 'flyer', x: 78, y: 14, range: 44 },
      { t: 'spitter', x: 80, y: 23, rate: 2.0 },
      { t: 'crawler', x: 102, y: 28, dir: -1 },
      { t: 'ghost', x: 110, y: 12 },
      { t: 'beetle', x: 106, y: 28, dir: -1 },
      { t: 'flyer', x: 128, y: 16, range: 36 },
      { t: 'hopper', x: 140, y: 24 }
    ],
    movers: [
      { x: 24, y: 12, w: 3, axis: 'x', dist: 5, speed: 36, phase: 0 },
      { x: 54, y: 22, w: 2, axis: 'y', dist: 4, speed: 40, phase: 1 },
      { x: 92, y: 12, w: 3, axis: 'x', dist: 6, speed: 44, phase: 0.4 },
      { x: 122, y: 24, w: 2, axis: 'y', dist: 4, speed: 38, phase: 2 }
    ],
    saws: [
      { x: 66, y: 24, r: 11, axis: 'x', dist: 4, speed: 48 },
      { x: 106, y: 22, r: 12, axis: 'y', dist: 3, speed: 42 }
    ],
    doors: [{ x: 143, y: 26, h: 3, locked: true }],
    exit: { x: 144, y: 27 },
    hints: [{ x: 44, text: 'Мост — это одна доска. Не останавливайся.' }],
    signs: [
      { x: 4, y: 28, text: 'Провал внизу — это не смерть. Это урок.' },
      { x: 57, y: 28, text: 'Ключ лежит на верхнем мосту.' },
      { x: 96, y: 28, text: 'Гнилые доски рассыпаются под ногами.' }
    ],
    decor: [
      D('tree', 3, 28), D('mushroom', 8, 28), D('bush', 12, 28),
      D('pine', 16, 28), D('treeTall', 20, 23), D('grass1', 30, 20),
      D('mushroomBig', 36, 23), D('tree', 44, 20), D('bush', 52, 23),
      D('pine', 60, 28), D('flowers', 64, 28), D('tree', 68, 21),
      D('mushroom', 80, 23), D('bush', 86, 20), D('pine', 98, 28),
      D('treeTall', 104, 28), D('grass3', 108, 28), D('mushroomBig', 114, 23),
      D('tree', 120, 20), D('bush', 130, 23), D('pine', 136, 25)
    ],
    fore: [
      D('vine', 6, 1, { a: 0.2 }), D('vineHang', 33, 1, { a: 0.16 }),
      D('vine', 64, 1, { a: 0.18 }), D('vineHang', 98, 1, { a: 0.2 }),
      D('vine', 128, 1, { a: 0.16 })
    ],
    bg: [
      ...bgRow('tree', 4, 70, 8, 29, 0.45, { scale: 1.6, a: 0.15 }),
      ...bgRow('trunk', 5, 72, 9, 29, 0.2, { scale: 1.4, a: 0.11 }),
      ...bgRow('pine', 76, 140, 7, 29, 0.45, { scale: 1.5, a: 0.14 })
    ]
  },

  /* =====================================================================
     МИР 2 — 3. КОРНИ
     ===================================================================== */
  {
    id: 'w2l3', world: 1, theme: 'forest', music: 'w2',
    name: 'КОРНИ', sub: 'вниз и снова вверх', worldName: 'МИР II · ЛЕС ПОТЕРЯННЫХ',
    width: 158, height: 40, spawn: [2, 34],
    startHint: 'Корни ведут к самому сердцу леса.',
    solids: [
      gnd(0, 24, 35, 40), gnd(30, 52, 35, 40), gnd(58, 82, 35, 40),
      gnd(88, 112, 35, 40), gnd(118, 158, 35, 40),
      // upper canopy
      blk(10, 31, 5, 1), blk(18, 28, 5, 1), blk(26, 25, 5, 1),
      blk(34, 28, 5, 1), blk(42, 24, 5, 1), blk(50, 21, 5, 1),
      blk(58, 24, 5, 1), blk(66, 20, 5, 1), blk(74, 17, 6, 1),
      blk(84, 21, 5, 1), blk(92, 18, 5, 1), blk(100, 22, 5, 1),
      blk(108, 19, 5, 1), blk(116, 23, 5, 1), blk(124, 19, 6, 1),
      blk(134, 16, 6, 1), blk(144, 20, 6, 1),
      // deep root tunnel
      blk(54, 37, 10, 1), blk(66, 37, 8, 1), blk(78, 37, 8, 1),
      blk(96, 37, 10, 1), blk(110, 37, 8, 1),
      // finish tower
      blk(148, 28, 6, 4), blk(152, 24, 6, 4)
    ],
    oneway: [[22, 32, 7, 1], [52, 30, 7, 1], [80, 26, 7, 1], [104, 27, 7, 1]],
    ladders: [[31, 24, 1, 11], [73, 16, 1, 19], [123, 18, 1, 17]],
    crumble: [[30, 30, 3, 1], [64, 22, 3, 1], [98, 25, 3, 1], [128, 25, 3, 1]],
    springs: [[16, 34], [48, 34], [94, 34], [120, 34]],
    spikes: [
      { x: 6, y: 34, w: 2, h: 1, dir: 'up' },
      { x: 20, y: 34, w: 3, h: 1, dir: 'up' },
      { x: 40, y: 34, w: 4, h: 1, dir: 'up' },
      { x: 60, y: 34, w: 3, h: 1, dir: 'up' },
      { x: 66, y: 36, w: 6, h: 1, dir: 'up' },
      { x: 88, y: 34, w: 2, h: 1, dir: 'up' },
      { x: 96, y: 36, w: 4, h: 1, dir: 'up' },
      { x: 120, y: 34, w: 3, h: 1, dir: 'up' },
      { x: 128, y: 34, w: 4, h: 1, dir: 'up' }
    ],
    coins: [
      ...coinRow(4, 7, 33), ...coinRow(11, 14, 29), ...coinRow(19, 23, 26),
      ...coinRow(31, 33, 26), ...coinRow(35, 39, 26),
      ...coinRow(43, 47, 22), ...coinRow(51, 55, 19),
      ...coinRow(59, 63, 22), ...coinRow(67, 71, 18), ...coinRow(75, 79, 15),
      ...coinRow(85, 89, 19), ...coinRow(93, 97, 16), ...coinRow(101, 105, 20),
      ...coinRow(109, 113, 17), ...coinRow(117, 121, 21), ...coinRow(125, 130, 17),
      ...coinRow(135, 139, 14), ...coinRow(145, 149, 18), ...coinRow(150, 155, 14)
    ],
    gems: [[28, 23], [78, 13], [138, 12]],
    hearts: [[48, 19], [112, 17]],
    keys: [[68, 17]],
    checkpoints: [[46, 34], [96, 34], [136, 15]],
    enemies: [
      { t: 'crawler', x: 12, y: 34 },
      { t: 'hopper', x: 22, y: 34 },
      { t: 'flyer', x: 30, y: 20, range: 46 },
      { t: 'spitter', x: 44, y: 34, rate: 2.2 },
      { t: 'ghost', x: 52, y: 17 },
      { t: 'crawler', x: 62, y: 34, dir: -1 },
      { t: 'flyer', x: 70, y: 12, range: 50 },
      { t: 'beetle', x: 78, y: 34, dir: -1 },
      { t: 'hopper', x: 96, y: 34 },
      { t: 'spitter', x: 108, y: 34, rate: 2.0 },
      { t: 'flyer', x: 118, y: 14, range: 44 },
      { t: 'ghost', x: 130, y: 20 },
      { t: 'crawler', x: 138, y: 34 },
      { t: 'beetle', x: 150, y: 27, dir: -1 }
    ],
    movers: [
      { x: 24, y: 20, w: 3, axis: 'y', dist: 5, speed: 36, phase: 0 },
      { x: 52, y: 24, w: 3, axis: 'x', dist: 6, speed: 42, phase: 1 },
      { x: 84, y: 14, w: 2, axis: 'y', dist: 5, speed: 40, phase: 2 },
      { x: 106, y: 24, w: 3, axis: 'x', dist: 6, speed: 44, phase: 0.6 },
      { x: 142, y: 22, w: 2, axis: 'y', dist: 4, speed: 34, phase: 1.4 }
    ],
    saws: [
      { x: 36, y: 30, r: 12, axis: 'x', dist: 5, speed: 50 },
      { x: 72, y: 22, r: 13, axis: 'y', dist: 6, speed: 44 },
      { x: 104, y: 30, r: 12, axis: 'x', dist: 5, speed: 54 },
      { x: 132, y: 22, r: 14, axis: 'y', dist: 6, speed: 42 }
    ],
    doors: [{ x: 154, y: 22, h: 2, locked: true }],
    exit: { x: 156, y: 22 },
    secrets: [{ x: 112, y: 28, w: 6, h: 6, name: 'Сердце корня' }],
    hints: [
      { x: 44, text: 'Внизу тоже есть путь. Иногда нужно спуститься.' },
      { x: 120, text: 'Сердце леса рядом. Слушай.' }
    ],
    signs: [
      { x: 4, y: 34, text: 'Лес огромен. Не пытайся пройти его напрямую.' },
      { x: 56, y: 34, text: 'Ключ у самого верха. Дверь — у самого конца.' },
      { x: 118, y: 34, text: 'Небо уже близко. Чувствуешь?' }
    ],
    decor: [
      D('tree', 3, 34), D('bush', 6, 34), D('mushroom', 14, 34),
      D('pine', 18, 34), D('treeTall', 26, 24), D('grass1', 32, 27),
      D('mushroomBig', 38, 27), D('flowers', 46, 34), D('tree', 50, 20),
      D('bush', 58, 34), D('pine', 62, 23), D('mushroom', 68, 19),
      D('treeTall', 76, 16), D('grass3', 86, 34), D('bush', 90, 34),
      D('tree', 94, 17), D('mushroom', 100, 34), D('pine', 106, 34),
      D('flowers', 110, 18), D('treeTall', 118, 22), D('bush', 126, 18),
      D('mushroomBig', 134, 34), D('tree', 138, 15), D('grass2', 146, 34),
      D('pine', 150, 34), D('bush', 154, 34)
    ],
    fore: [
      D('vine', 8, 1, { a: 0.18 }), D('vineHang', 36, 1, { a: 0.16 }),
      D('vine', 66, 1, { a: 0.2 }), D('vineHang', 96, 1, { a: 0.18 }),
      D('vine', 126, 1, { a: 0.16 }), D('vineHang', 148, 1, { a: 0.2 })
    ],
    bg: [
      ...bgRow('tree', 3, 80, 8, 35, 0.45, { scale: 1.7, a: 0.15 }),
      ...bgRow('trunk', 4, 84, 9, 35, 0.2, { scale: 1.5, a: 0.11 }),
      ...bgRow('pine', 88, 155, 7, 35, 0.45, { scale: 1.6, a: 0.14 }),
      ...bgRow('tree', 92, 154, 11, 35, 0.2, { scale: 1.3, a: 0.1 })
    ]
  }

  /* =====================================================================
     МИР 3 — 1. ПАРЯЩИЕ ОСКОЛКИ
     ===================================================================== */
  ,{
    id: 'w3l1', world: 2, theme: 'sky', music: 'w3',
    name: 'ПАРЯЩИЕ ОСКОЛКИ', sub: 'земля осталась внизу', worldName: 'МИР III · НЕБЕСНЫЕ ОБЛОМКИ',
    width: 140, height: 40, spawn: [4, 31],
    startHint: 'Не смотри вниз. Серьёзно.',
    solids: [
      blk(2, 32, 7, 4), blk(12, 30, 5, 4), blk(20, 28, 5, 4), blk(27, 30, 5, 4),
      blk(34, 27, 5, 4), blk(42, 29, 4, 4), blk(49, 26, 5, 4), blk(56, 24, 5, 4),
      blk(64, 27, 5, 4), blk(72, 25, 4, 4), blk(79, 28, 6, 4), blk(88, 26, 5, 4),
      blk(96, 23, 5, 4), blk(104, 26, 5, 4), blk(112, 24, 5, 4), blk(120, 27, 6, 4),
      blk(129, 29, 11, 5),
      blk(18, 22, 3, 1), blk(46, 20, 3, 1), blk(68, 18, 4, 1),
      blk(90, 16, 3, 1), blk(108, 18, 3, 1), blk(126, 20, 3, 1),
      blk(38, 16, 4, 1), blk(100, 13, 4, 1)
    ],
    oneway: [[22, 24, 6, 1], [58, 18, 6, 1], [86, 20, 6, 1], [114, 16, 6, 1]],
    crumble: [[32, 22, 3, 1], [76, 21, 3, 1], [118, 22, 3, 1]],
    springs: [[6, 31], [50, 25], [98, 22]],
    coins: [
      ...coinRow(3, 7, 29), ...coinRow(13, 16, 27), ...coinRow(21, 24, 25),
      ...coinRow(28, 31, 27), ...coinRow(35, 38, 24), ...coinRow(43, 45, 26),
      ...coinRow(50, 53, 23), ...coinRow(57, 60, 21), ...coinRow(65, 68, 24),
      ...coinRow(73, 75, 22), ...coinRow(80, 84, 25), ...coinRow(89, 92, 23),
      ...coinRow(97, 100, 20), ...coinRow(105, 108, 23), ...coinRow(113, 116, 21),
      ...coinRow(121, 125, 24), ...coinRow(130, 136, 26, 2),
      ...coinRow(19, 20, 20, 1), ...coinRow(47, 48, 18, 1),
      ...coinRow(69, 71, 16), ...coinRow(91, 92, 14, 1),
      ...coinRow(39, 41, 14), ...coinRow(101, 102, 11, 1)
    ],
    gems: [[19, 19], [40, 12], [101, 9]],
    hearts: [[47, 17], [109, 16]],
    checkpoints: [[43, 28], [89, 25], [131, 28]],
    enemies: [
      { t: 'flyer', x: 16, y: 22, range: 40 },
      { t: 'crawler', x: 21, y: 27 },
      { t: 'ghost', x: 30, y: 20 },
      { t: 'crawler', x: 35, y: 26 },
      { t: 'flyer', x: 44, y: 22, range: 44 },
      { t: 'spitter', x: 50, y: 25, rate: 2.2 },
      { t: 'crawler', x: 57, y: 23 },
      { t: 'flyer', x: 66, y: 19, range: 40 },
      { t: 'ghost', x: 74, y: 14 },
      { t: 'crawler', x: 81, y: 27 },
      { t: 'flyer', x: 90, y: 19, range: 46 },
      { t: 'spitter', x: 97, y: 22, rate: 2.0 },
      { t: 'beetle', x: 105, y: 25, dir: -1 },
      { t: 'flyer', x: 114, y: 18, range: 42 },
      { t: 'crawler', x: 122, y: 26 },
      { t: 'hopper', x: 132, y: 28 }
    ],
    movers: [
      { x: 30, y: 26, w: 3, axis: 'x', dist: 4, speed: 38, phase: 0 },
      { x: 62, y: 22, w: 2, axis: 'y', dist: 5, speed: 36, phase: 1 },
      { x: 84, y: 24, w: 3, axis: 'x', dist: 5, speed: 42, phase: 0.4 },
      { x: 110, y: 22, w: 2, axis: 'y', dist: 5, speed: 38, phase: 2 },
      { x: 126, y: 26, w: 3, axis: 'x', dist: 4, speed: 40, phase: 1.4 }
    ],
    saws: [
      { x: 26, y: 24, r: 11, axis: 'x', dist: 4, speed: 48 },
      { x: 70, y: 20, r: 12, axis: 'y', dist: 4, speed: 44 },
      { x: 94, y: 18, r: 12, axis: 'x', dist: 5, speed: 52 },
      { x: 118, y: 18, r: 13, axis: 'y', dist: 5, speed: 40 }
    ],
    exit: { x: 135, y: 27 },
    hints: [
      { x: 11, text: 'Пол - это роскошь. Прыгай по осколкам.' },
      { x: 60, text: 'Ветер сбивает. Рывок держит.' }
    ],
    signs: [
      { x: 3, y: 31, text: 'Поднимайся по обломкам. Внизу — ничего.' },
      { x: 44, y: 28, text: 'Здесь жил смотритель. Он тоже ушёл вверх.' },
      { x: 130, y: 28, text: 'Почти у цели. Врата уже видны.' }
    ],
    decor: [
      D('cloudWide', 8, 18, { a: 0.5 }), D('cloudBlock', 30, 14, { a: 0.4 }),
      D('cloudWide', 52, 12, { a: 0.45 }), D('cloudBlock', 74, 16, { a: 0.4 }),
      D('cloudWide', 96, 10, { a: 0.5 }), D('cloudBlock', 118, 14, { a: 0.4 }),
      D('rock', 12, 29), D('rock', 57, 23), D('rock', 80, 27),
      D('rock', 121, 26), D('pillar', 130, 28), D('flower', 20, 27),
      D('flower', 65, 26), D('flower', 104, 25), D('grass1', 44, 28),
      D('grass2', 89, 25), D('thinPlat', 35, 26), D('thinPlat', 97, 22)
    ],
    fore: [
      D('chain', 10, 1, { a: 0.16 }), D('chainHook', 34, 0, { a: 0.14 }),
      D('chain', 58, 1, { a: 0.18 }), D('chainHook', 82, 0, { a: 0.15 }),
      D('chain', 106, 1, { a: 0.16 }), D('chainHook', 130, 0, { a: 0.13 })
    ],
    bg: [
      ...bgRow('arch', 4, 60, 14, 32, 0.2, { scale: 1.8, a: 0.12 }),
      ...bgRow('pavilion', 8, 64, 18, 32, 0.2, { scale: 1.4, a: 0.1 }),
      ...bgRow('trunk', 70, 138, 9, 32, 0.2, { scale: 1.5, a: 0.1 }),
      ...bgOne('pavilion', 100, 32, 0.45, { scale: 1.8, a: 0.1 })
    ]
  },

  /* =====================================================================
     МИР 3 — 2. МЕХАНИЗМЫ
     ===================================================================== */
  {
    id: 'w3l2', world: 2, theme: 'sky', music: 'w3',
    name: 'МЕХАНИЗМЫ', sub: 'здесь всё вращается', worldName: 'МИР III · НЕБЕСНЫЕ ОБЛОМКИ',
    width: 152, height: 40, spawn: [2, 33],
    startHint: 'Шестерни здесь больше, чем неба.',
    solids: [
      gnd(0, 18, 34, 40), gnd(24, 44, 34, 40), gnd(50, 70, 34, 40),
      gnd(76, 98, 34, 40), gnd(104, 126, 34, 40), gnd(132, 152, 34, 40),
      blk(8, 30, 5, 1), blk(16, 27, 5, 1), blk(26, 30, 5, 1), blk(34, 26, 5, 1),
      blk(42, 23, 5, 1), blk(52, 27, 5, 1), blk(60, 24, 5, 1), blk(68, 21, 5, 1),
      blk(78, 25, 5, 1), blk(86, 22, 5, 1), blk(94, 19, 5, 1), blk(106, 23, 5, 1),
      blk(114, 20, 5, 1), blk(122, 17, 5, 1), blk(134, 21, 5, 1), blk(142, 18, 10, 1),
      blk(56, 14, 4, 1), blk(60, 14, 4, 1), blk(64, 11, 4, 1), blk(66, 17, 4, 1)
    ],
    oneway: [[20, 24, 6, 1], [46, 20, 6, 1], [72, 18, 6, 1], [100, 16, 6, 1], [128, 15, 6, 1]],
    ladders: [[41, 22, 1, 12], [99, 18, 1, 16], [141, 17, 1, 17]],
    crumble: [[30, 27, 3, 1], [62, 26, 3, 1], [90, 24, 3, 1], [116, 22, 3, 1], [138, 24, 3, 1]],
    springs: [[12, 33], [56, 33], [96, 33], [124, 33]],
    spikes: [
      { x: 14, y: 33, w: 3, h: 1, dir: 'up' },
      { x: 30, y: 33, w: 4, h: 1, dir: 'up' },
      { x: 60, y: 33, w: 3, h: 1, dir: 'up' },
      { x: 80, y: 33, w: 4, h: 1, dir: 'up' },
      { x: 108, y: 33, w: 3, h: 1, dir: 'up' },
      { x: 120, y: 33, w: 4, h: 1, dir: 'up' },
      { x: 136, y: 33, w: 3, h: 1, dir: 'up' },
      { x: 68, y: 20, w: 1, h: 1, dir: 'down' },
      { x: 122, y: 16, w: 1, h: 1, dir: 'down' }
    ],
    coins: [
      ...coinRow(4, 7, 32), ...coinRow(9, 12, 28), ...coinRow(17, 20, 25),
      ...coinRow(27, 30, 28), ...coinRow(35, 38, 24), ...coinRow(43, 45, 21),
      ...coinRow(53, 55, 25), ...coinRow(61, 63, 22), ...coinRow(69, 71, 19),
      ...coinRow(79, 82, 23), ...coinRow(87, 89, 20), ...coinRow(95, 97, 17),
      ...coinRow(107, 109, 21), ...coinRow(115, 118, 18), ...coinRow(123, 125, 15),
      ...coinRow(135, 137, 19), ...coinRow(143, 147, 16)
    ],
    gems: [[36, 22], [95, 15], [123, 13]],
    hearts: [[44, 19], [115, 16]],
    keys: [[61, 12]],
    checkpoints: [[42, 33], [105, 33], [133, 33]],
    enemies: [
      { t: 'crawler', x: 6, y: 33 },
      { t: 'hopper', x: 18, y: 33 },
      { t: 'flyer', x: 26, y: 22, range: 40 },
      { t: 'crawler', x: 36, y: 25 },
      { t: 'spitter', x: 42, y: 22, rate: 2.2 },
      { t: 'ghost', x: 48, y: 16 },
      { t: 'crawler', x: 54, y: 26 },
      { t: 'flyer', x: 62, y: 18, range: 44 },
      { t: 'beetle', x: 80, y: 33, dir: -1 },
      { t: 'flyer', x: 88, y: 16, range: 46 },
      { t: 'spitter', x: 94, y: 18, rate: 2.0 },
      { t: 'ghost', x: 108, y: 12 },
      { t: 'crawler', x: 116, y: 19 },
      { t: 'hopper', x: 124, y: 16 },
      { t: 'flyer', x: 136, y: 14, range: 38 },
      { t: 'beetle', x: 146, y: 17, dir: -1 }
    ],
    movers: [
      { x: 22, y: 27, w: 3, axis: 'y', dist: 5, speed: 38, phase: 0 },
      { x: 48, y: 24, w: 3, axis: 'x', dist: 5, speed: 42, phase: 1 },
      { x: 74, y: 21, w: 2, axis: 'y', dist: 6, speed: 40, phase: 0.6 },
      { x: 100, y: 20, w: 3, axis: 'x', dist: 6, speed: 44, phase: 2 },
      { x: 130, y: 19, w: 2, axis: 'y', dist: 5, speed: 36, phase: 1.2 }
    ],
    saws: [
      { x: 34, y: 30, r: 12, axis: 'x', dist: 5, speed: 52 },
      { x: 66, y: 26, r: 13, axis: 'y', dist: 6, speed: 46 },
      { x: 92, y: 28, r: 12, axis: 'x', dist: 6, speed: 56 },
      { x: 112, y: 24, r: 13, axis: 'y', dist: 6, speed: 44 },
      { x: 140, y: 26, r: 14, axis: 'x', dist: 6, speed: 50 }
    ],
    doors: [{ x: 149, y: 16, h: 2, locked: true }],
    exit: { x: 151, y: 16 },
    secrets: [{ x: 57, y: 10, w: 9, h: 4, name: 'Схема вечного двигателя' }],
    signs: [
      { x: 3, y: 33, text: 'Ключ на верхней шестерне. Дверь — в конце.' },
      { x: 98, y: 33, text: 'Пилы вращаются по кругу. Круг можно перепрыгнуть.' },
      { x: 132, y: 33, text: 'Последняя дверь перед вратами Бездны.' }
    ],
    decor: [
      D('rock', 4, 33), D('pillar', 9, 29), D('rock', 28, 33),
      D('pillar', 36, 25), D('rock', 52, 33), D('pillar', 61, 23),
      D('rock', 78, 33), D('pillar', 87, 21), D('rock', 106, 33),
      D('pillar', 115, 19), D('rock', 124, 16), D('pillar', 136, 20),
      D('cloudWide', 20, 10, { a: 0.4 }), D('cloudWide', 74, 6, { a: 0.45 }),
      D('cloudWide', 128, 8, { a: 0.4 }), D('thinPlat', 46, 25),
      D('thinPlat', 100, 21), D('hangingPlat', 70, 14),
      D('hangingPlat', 122, 11)
    ],
    fore: [
      D('chain', 16, 1, { a: 0.16 }), D('chainHook', 48, 0, { a: 0.14 }),
      D('chain', 80, 1, { a: 0.18 }), D('chainHook', 112, 0, { a: 0.15 }),
      D('chain', 144, 1, { a: 0.16 })
    ],
    bg: [
      ...bgRow('pavilion', 4, 70, 16, 34, 0.2, { scale: 1.6, a: 0.1 }),
      ...bgRow('arch', 8, 76, 13, 34, 0.45, { scale: 1.7, a: 0.13 }),
      ...bgRow('trunk', 80, 150, 10, 34, 0.2, { scale: 1.4, a: 0.1 })
    ]
  },

  /* =====================================================================
     МИР 3 — 3. ВРАТА БЕЗДНЫ
     ===================================================================== */
  {
    id: 'w3l3', world: 2, theme: 'sky', music: 'w3',
    name: 'ВРАТА БЕЗДНЫ', sub: 'последний подъём', worldName: 'МИР III · НЕБЕСНЫЕ ОБЛОМКИ',
    width: 166, height: 42, spawn: [3, 31],
    startHint: 'Впереди — то, что смотрит.',
    solids: [
      blk(0, 32, 10, 4), blk(14, 30, 6, 3), blk(24, 27, 6, 3), blk(34, 24, 6, 3),
      blk(44, 27, 5, 3), blk(53, 30, 5, 3), blk(62, 26, 6, 3), blk(72, 22, 6, 3),
      blk(82, 25, 5, 3), blk(91, 21, 5, 3), blk(100, 24, 5, 3), blk(109, 20, 6, 3),
      blk(119, 24, 5, 3), blk(128, 20, 6, 3), blk(138, 23, 5, 3), blk(147, 26, 5, 3),
      blk(150, 20, 16, 6),
      blk(20, 20, 4, 1), blk(60, 18, 4, 1), blk(88, 15, 4, 1), blk(116, 14, 4, 1),
      blk(136, 16, 4, 1), blk(30, 16, 4, 1), blk(104, 12, 4, 1)
    ],
    oneway: [[30, 22, 6, 1], [66, 20, 6, 1], [94, 18, 6, 1], [124, 16, 6, 1], [142, 18, 6, 1]],
    crumble: [[40, 21, 3, 1], [78, 19, 3, 1], [112, 17, 3, 1], [132, 18, 3, 1]],
    springs: [[8, 31], [64, 25], [110, 19]],
    ladders: [[115, 13, 1, 7]],
    spikes: [
      { x: 36, y: 23, w: 3, h: 1, dir: 'up' },
      { x: 74, y: 21, w: 4, h: 1, dir: 'up' },
      { x: 102, y: 23, w: 3, h: 1, dir: 'up' },
      { x: 140, y: 22, w: 4, h: 1, dir: 'up' },
      { x: 24, y: 26, w: 2, h: 1, dir: 'down' },
      { x: 92, y: 20, w: 2, h: 1, dir: 'down' },
      { x: 129, y: 19, w: 2, h: 1, dir: 'down' }
    ],
    coins: [
      ...coinRow(3, 8, 29), ...coinRow(15, 19, 27), ...coinRow(25, 29, 24),
      ...coinRow(35, 39, 21), ...coinRow(45, 48, 24), ...coinRow(54, 57, 27),
      ...coinRow(63, 67, 23), ...coinRow(73, 77, 19), ...coinRow(83, 86, 22),
      ...coinRow(92, 95, 18), ...coinRow(101, 104, 21), ...coinRow(110, 114, 17),
      ...coinRow(120, 123, 21), ...coinRow(129, 133, 17), ...coinRow(139, 142, 20),
      ...coinRow(147, 149, 23), ...coinRow(152, 160, 17, 2),
      ...coinRow(21, 23, 18), ...coinRow(61, 62, 16, 1),
      ...coinRow(89, 90, 13), ...coinRow(117, 118, 12), ...coinRow(137, 138, 14)
    ],
    gems: [[22, 17], [89, 11], [105, 10]],
    hearts: [[61, 16], [137, 14]],
    keys: [[117, 11]],
    checkpoints: [[45, 26], [94, 20], [148, 25]],
    enemies: [
      { t: 'crawler', x: 16, y: 29 },
      { t: 'flyer', x: 22, y: 24, range: 40 },
      { t: 'spitter', x: 26, y: 26, rate: 2.2 },
      { t: 'hopper', x: 36, y: 23 },
      { t: 'ghost', x: 48, y: 18 },
      { t: 'crawler', x: 63, y: 25 },
      { t: 'flyer', x: 70, y: 17, range: 44 },
      { t: 'spitter', x: 84, y: 24, rate: 2.0 },
      { t: 'ghost', x: 96, y: 14 },
      { t: 'beetle', x: 101, y: 23, dir: -1 },
      { t: 'flyer', x: 110, y: 15, range: 46 },
      { t: 'crawler', x: 120, y: 23 },
      { t: 'hopper', x: 129, y: 19 },
      { t: 'flyer', x: 140, y: 16, range: 40 },
      { t: 'beetle', x: 148, y: 25, dir: -1 },
      { t: 'ghost', x: 156, y: 14 }
    ],
    movers: [
      { x: 26, y: 23, w: 3, axis: 'y', dist: 5, speed: 38, phase: 0 },
      { x: 50, y: 22, w: 3, axis: 'x', dist: 5, speed: 42, phase: 1 },
      { x: 80, y: 18, w: 2, axis: 'y', dist: 6, speed: 40, phase: 2 },
      { x: 106, y: 18, w: 3, axis: 'x', dist: 6, speed: 44, phase: 0.6 },
      { x: 132, y: 14, w: 2, axis: 'y', dist: 6, speed: 36, phase: 1.4 },
      { x: 152, y: 14, w: 3, axis: 'x', dist: 5, speed: 46, phase: 0.8 }
    ],
    saws: [
      { x: 32, y: 20, r: 12, axis: 'x', dist: 5, speed: 54 },
      { x: 58, y: 24, r: 13, axis: 'y', dist: 5, speed: 46 },
      { x: 86, y: 19, r: 12, axis: 'x', dist: 6, speed: 58 },
      { x: 114, y: 17, r: 13, axis: 'y', dist: 6, speed: 48 },
      { x: 144, y: 20, r: 14, axis: 'x', dist: 6, speed: 52 }
    ],
    doors: [
      { x: 158, y: 18, h: 2, locked: true },
      { x: 162, y: 18, h: 2, locked: false }
    ],
    exit: { x: 164, y: 18 },
    secrets: [{ x: 141, y: 14, w: 7, h: 4, name: 'Слово до конца' }],
    hints: [
      { x: 44, text: 'Врата открываются только ключом. И только для тебя.' },
      { x: 150, text: 'За дверью — Бездна. Дыши глубже.' }
    ],
    signs: [
      { x: 3, y: 31, text: 'Это последний путь наверх. Дальше — Глаз.' },
      { x: 95, y: 20, text: 'Ключ ждёт на самой высокой плите.' },
      { x: 146, y: 25, text: 'Если ты дочитал до этой таблички — ты молодец.' }
    ],
    decor: [
      D('rock', 5, 31), D('pillar', 16, 29), D('rock', 27, 26),
      D('pillar', 36, 23), D('rock', 55, 29), D('pillar', 64, 25),
      D('rock', 83, 24), D('pillar', 92, 20), D('rock', 102, 23),
      D('pillar', 111, 19), D('rock', 121, 23), D('pillar', 130, 19),
      D('rock', 140, 22), D('pillar', 149, 25), D('pillar', 154, 19),
      D('cloudWide', 24, 12, { a: 0.4 }), D('cloudWide', 78, 9, { a: 0.45 }),
      D('cloudWide', 126, 10, { a: 0.4 }), D('thinPlat', 40, 24),
      D('thinPlat', 90, 20), D('hangingPlat', 66, 14), D('hangingPlat', 120, 12),
      D('flower', 47, 26), D('flower', 100, 23)
    ],
    fore: [
      D('chain', 12, 1, { a: 0.16 }), D('chainHook', 52, 0, { a: 0.14 }),
      D('chain', 88, 1, { a: 0.18 }), D('chainHook', 124, 0, { a: 0.15 }),
      D('chain', 160, 1, { a: 0.16 })
    ],
    bg: [
      ...bgRow('arch', 4, 80, 15, 34, 0.2, { scale: 1.8, a: 0.12 }),
      ...bgRow('pavilion', 10, 76, 18, 34, 0.45, { scale: 1.5, a: 0.1 }),
      ...bgRow('trunk', 82, 164, 10, 34, 0.2, { scale: 1.5, a: 0.1 })
    ]
  },

  /* =====================================================================
     БОСС — ГЛАЗ БЕЗДНЫ
     ===================================================================== */
  {
    id: 'boss', world: 3, theme: 'boss', music: 'boss',
    name: 'ГЛАЗ БЕЗДНЫ', sub: 'он смотрит на тебя', worldName: 'ФИНАЛ · БЕЗДНА',
    width: 44, height: 27, spawn: [3, 21],
    startHint: 'Рывок — единственное, чего он боится.',
    solids: [
      gnd(0, 43, 22, 27),
      blk(1, 19, 6, 1), blk(37, 19, 6, 1),
      blk(9, 16, 5, 1), blk(30, 16, 5, 1),
      blk(16, 13, 5, 1), blk(24, 13, 5, 1)
    ],
    oneway: [[6, 21, 4, 1], [34, 21, 4, 1]],
    coins: [
      ...coinRow(2, 6, 17), ...coinRow(37, 41, 17),
      ...coinRow(10, 13, 14), ...coinRow(31, 34, 14),
      ...coinRow(17, 22, 10, 2)
    ],
    hearts: [[20, 4]],
    checkpoints: [[22, 21]],
    enemies: [],
    boss: { x: 22, y: 8 },
    signs: [{ x: 2, y: 21, text: 'Рывок сквозь глаз. Он этого не выдержит.' }],
    decor: [
      D('pillar', 3, 21), D('pillar', 41, 21), D('tombstone', 12, 21),
      D('tombstone2', 32, 21), D('chainHook', 8, 2, { a: 0.25 }),
      D('chainHook', 36, 2, { a: 0.25 }), D('chain', 20, 1, { a: 0.2 })
    ],
    fore: [
      D('chain', 14, 0, { a: 0.2 }), D('chain', 28, 0, { a: 0.2 })
    ],
    bg: []
  },

  /* =====================================================================
     СЕКРЕТНЫЙ УРОВЕНЬ — ХРАМ БИТА
     ===================================================================== */
  {
    id: 'x1', world: -1, theme: 'crypt', music: 'secret', secret: true,
    name: 'ХРАМ БИТА', sub: 'уровень для тех, кто смотрел по сторонам', worldName: 'СЕКРЕТ',
    width: 84, height: 30, spawn: [2, 24],
    startHint: 'Ты нашёл комнату, которой нет.',
    solids: [
      gnd(0, 14, 25, 30), gnd(20, 34, 25, 30), gnd(40, 54, 25, 30), gnd(60, 84, 25, 30),
      blk(6, 21, 4, 1), blk(12, 18, 4, 1), blk(18, 15, 4, 1),
      blk(26, 21, 4, 1), blk(32, 18, 4, 1), blk(38, 14, 4, 1),
      blk(46, 20, 4, 1), blk(52, 17, 4, 1), blk(58, 13, 5, 1),
      blk(66, 17, 4, 1), blk(72, 20, 4, 1), blk(76, 15, 6, 1)
    ],
    oneway: [[22, 12, 6, 1], [62, 10, 6, 1]],
    crumble: [[16, 22, 3, 1], [36, 22, 3, 1], [56, 20, 3, 1]],
    spikes: [
      { x: 11, y: 24, w: 3, h: 1, dir: 'up' },
      { x: 31, y: 24, w: 3, h: 1, dir: 'up' },
      { x: 51, y: 24, w: 3, h: 1, dir: 'up' }
    ],
    coins: [
      ...coinRow(3, 7, 23), ...coinRow(7, 9, 19), ...coinRow(13, 15, 16),
      ...coinRow(19, 21, 13), ...coinRow(23, 25, 10), ...coinRow(27, 30, 19),
      ...coinRow(33, 35, 16), ...coinRow(39, 41, 12), ...coinRow(43, 45, 10),
      ...coinRow(47, 50, 18), ...coinRow(53, 55, 15), ...coinRow(59, 62, 11),
      ...coinRow(63, 65, 8), ...coinRow(67, 70, 15), ...coinRow(73, 75, 18),
      ...coinRow(77, 81, 13)
    ],
    gems: [[13, 16], [42, 10], [78, 11]],
    hearts: [[30, 17], [68, 13]],
    checkpoints: [[24, 24], [48, 24]],
    enemies: [
      { t: 'ghost', x: 20, y: 14 },
      { t: 'ghost', x: 44, y: 12 },
      { t: 'ghost', x: 66, y: 12 },
      { t: 'beetle', x: 30, y: 24, dir: -1 },
      { t: 'beetle', x: 50, y: 24, dir: -1 }
    ],
    movers: [
      { x: 16, y: 12, w: 2, axis: 'y', dist: 5, speed: 34, phase: 0 },
      { x: 44, y: 8, w: 2, axis: 'x', dist: 5, speed: 38, phase: 1 },
      { x: 64, y: 14, w: 2, axis: 'y', dist: 4, speed: 36, phase: 2 }
    ],
    saws: [{ x: 36, y: 20, r: 11, axis: 'x', dist: 4, speed: 46 }],
    exit: { x: 81, y: 23 },
    secrets: [{ x: 74, y: 11, w: 8, h: 4, name: 'Последний бит' }],
    signs: [
      { x: 3, y: 24, text: 'Здесь нет врагов. Только ты и пустота.' },
      { x: 60, y: 24, text: 'Кристаллы в этом храме помнят всё.' }
    ],
    decor: [
      D('pillar', 2, 24), D('tombstone', 9, 24), D('lamp', 12, 24),
      D('pillar', 22, 24), D('tombstone2', 28, 24), D('lamp2', 32, 24),
      D('pillar', 42, 24), D('tombstone', 50, 24), D('lamp', 53, 24),
      D('pillar', 62, 24), D('tombstone3', 70, 24), D('lamp2', 74, 24),
      D('pillar', 80, 24), D('bush', 6, 24), D('bush', 46, 24),
      D('tombstone', 58, 24), D('flowers', 34, 24)
    ],
    fore: [D('chain', 10, 1, { a: 0.2 }), D('chainHook', 38, 0, { a: 0.18 }), D('chain', 68, 1, { a: 0.2 })],
    bg: [
      ...bgRow('arch', 4, 40, 12, 25, 0.45, { scale: 1.6, a: 0.16 }),
      ...bgRow('pillar', 6, 44, 8, 25, 0.2, { scale: 1.4, a: 0.12 }),
      ...bgRow('pavilion', 48, 82, 16, 25, 0.45, { scale: 1.5, a: 0.16 })
    ]
  }
];

/* ------------------------------ lookups ------------------------------- */
function levelById(id) { return LEVELS.find((l) => l.id === id) || null; }
function nextLevelOf(id) {
  const order = [];
  for (const w of WORLDS) for (const lid of w.levelIds) order.push(lid);
  const idx = order.indexOf(id);
  if (idx < 0 || idx === order.length - 1) return null;
  return levelById(order[idx + 1]);
}
