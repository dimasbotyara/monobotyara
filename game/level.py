"""Level container: metadata, parsed grid, entity specs, themed backdrop.

Levels are hand-authored ASCII maps registered in ``game.levels``; parsing
happens once when a level is opened.  Entity *specs* are plain tuples handed
to the gameplay state, which instantiates live objects (avoids circular
imports between the map and the entities package).
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

import pygame

from . import settings as st
from .assets import T, get_store
from .tilemap import (DECOR_CHARS, HAZARD_CHARS, LADDER_CHARS, ONESHOT_CHARS,
                      SOLID_CHARS, TileMap)

TILE = st.TILE

# Characters that spawn live entities (kept separate from the tile grid).
ENTITY_CHARS = {
    "P": "spawn",
    "F": "finish",
    "C": "checkpoint",
    "W": "enemy_bug",
    "J": "enemy_hopper",
    "G": "enemy_ghost",
    "S": "enemy_spinner",
    "A": "enemy_turret",
    "o": "gem_small",
    "O": "gem_big",
    "+": "energy",
    "*": "secret",
    "!": "fall_block",
    "M": "move_h",
    "N": "move_v",
    "X": "crate",
    "Q": "boss",
    "D": "door",
    "d": "switch",
    "$": "spring",
    ">": "wind_right",
    "<": "wind_left",
}


@dataclass
class LevelMeta:
    index: int
    name: str
    subtitle: str
    theme: str = "cave"           # cave | surface | night | factory | ice | void
    par_time: float = 90.0        # seconds for the 3rd star
    music: str = "level"
    tint: int = 255               # backdrop brightness base


@dataclass
class EntitySpec:
    kind: str
    tx: int
    ty: int
    data: Dict[str, object] = field(default_factory=dict)


class Backdrop:
    """Procedural monochrome parallax background per theme."""

    def __init__(self, theme: str, width_px: int, height_px: int, seed: int = 7) -> None:
        self.theme = theme
        self.width_px = width_px
        self.height_px = height_px
        self.rng = random.Random(seed * 9176 + 13)
        self.layers: List[dict] = []
        self._build()

    def _build(self) -> None:
        w, h = self.width_px, self.height_px
        rng = self.rng
        if self.theme in ("surface", "night"):
            # stars
            stars = [(rng.randrange(0, max(1, w)),
                      rng.randrange(0, max(1, int(h * 0.7))),
                      rng.choice([1, 1, 1, 2])) for _ in range(90)]
            self.layers.append({"kind": "stars", "par": 0.1, "items": stars})
            # far mountains
            for par, amp, base, step in ((0.25, 46, h - 90, 70), (0.45, 34, h - 60, 52)):
                pts = []
                x = -80
                y = base + rng.uniform(-amp, amp)
                while x < w + 120:
                    pts.append((x, y))
                    x += rng.randrange(int(step * 0.6), int(step * 1.4))
                    y = base + rng.uniform(-amp, amp)
                self.layers.append({"kind": "mountains", "par": par, "pts": pts, "base": base})
            # ground silhouette
            self.layers.append({"kind": "ground", "par": 0.8, "base": h - 34})
        elif self.theme == "factory":
            # girder silhouettes & pipes
            beams = []
            for _ in range(16):
                bx = rng.randrange(0, max(1, w))
                by = rng.randrange(min(20, max(0, int(h * 0.75) - 1)),
                                   max(1, int(h * 0.75)))
                bw = rng.randrange(40, 150)
                beams.append((bx, by, bw, rng.choice([6, 8, 10])))
            self.layers.append({"kind": "beams", "par": 0.3, "items": beams})
            gears = [(rng.randrange(0, max(1, w)),
                      rng.randrange(min(30, max(0, int(h * 0.7) - 1)),
                                    max(1, int(h * 0.7))),
                      rng.randrange(14, 30)) for _ in range(7)]
            self.layers.append({"kind": "gears", "par": 0.5, "items": gears})
        elif self.theme == "ice":
            for par, amp, base, step in ((0.3, 52, h - 84, 84), (0.55, 38, h - 54, 60)):
                pts = []
                x = -80
                y = base
                while x < w + 120:
                    pts.append((x, y - rng.randrange(0, amp)))
                    x += step
                    y = base + rng.randrange(-8, 8)
                self.layers.append({"kind": "spikes_bg", "par": par, "pts": pts, "base": base})
            flakes = [(rng.randrange(0, max(1, w)), rng.randrange(0, max(1, h)),
                       rng.choice([1, 2])) for _ in range(70)]
            self.layers.append({"kind": "snow", "par": 0.15, "items": flakes})
        elif self.theme == "void":
            # deep cavern: sparse dots + huge arches
            dots = [(rng.randrange(0, max(1, w)), rng.randrange(0, max(1, h)),
                     rng.choice([1, 1, 2])) for _ in range(55)]
            self.layers.append({"kind": "stars", "par": 0.08, "items": dots})
            arches = [(rng.randrange(0, max(1, w)),
                       rng.randrange(min(int(h * 0.2), max(0, int(h * 0.8) - 1)),
                                     max(1, int(h * 0.8))),
                       rng.randrange(50, 120)) for _ in range(6)]
            self.layers.append({"kind": "arch", "par": 0.35, "items": arches})
        else:  # cave
            # stalactites / stalagmites silhouettes
            for par, up in ((0.3, True), (0.5, False)):
                teeth = []
                x = -40
                while x < w + 80:
                    teeth.append((x, rng.randrange(18, 60)))
                    x += rng.randrange(46, 90)
                self.layers.append({"kind": "teeth", "par": par, "items": teeth, "up": up})
            # rubble dots
            dots = [(rng.randrange(0, max(1, w)),
                     rng.randrange(min(int(h * 0.4), max(0, h - 1)), max(1, h)), 1)
                    for _ in range(40)]
            self.layers.append({"kind": "stars", "par": 0.2, "items": dots})

    def draw(self, surf: pygame.Surface, cam_x: float, cam_y: float,
             view_w: int, view_h: int) -> None:
        w, h = view_w, view_h
        for layer in self.layers:
            par = layer["par"]
            ox = int(cam_x * par)
            oy = int(cam_y * par * 0.5)
            kind = layer["kind"]
            if kind == "stars":
                for (sx, sy, s) in layer["items"]:
                    px = (sx - ox) % max(1, self.width_px)
                    py = (sy - oy) % max(1, self.height_px)
                    if px < w and py < h:
                        pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(px, py, s, s))
            elif kind == "mountains":
                pts = [(x - ox, y - oy) for (x, y) in layer["pts"]]
                if not pts:
                    continue
                base = layer["base"] - oy
                poly = pts + [(pts[-1][0], h + 10), (pts[0][0], h + 10)]
                # outline only — keeps the 1-bit look
                pygame.draw.lines(surf, (120, 120, 120), False, poly, 1)
                del base
            elif kind == "ground":
                y0 = layer["base"] - oy
                pygame.draw.line(surf, (90, 90, 90), (0, y0), (w, y0), 2)
            elif kind == "beams":
                for (bx, by, bw, bh) in layer["items"]:
                    px = (bx - ox) % (self.width_px + 200) - 100
                    py = by - oy
                    r = pygame.Rect(px, py, bw, bh)
                    pygame.draw.rect(surf, (70, 70, 70), r, 1)
            elif kind == "gears":
                for (gx, gy, gr) in layer["items"]:
                    px = (gx - ox) % (self.width_px + 160) - 80
                    py = gy - oy
                    pygame.draw.circle(surf, (80, 80, 80), (px, py), gr, 1)
                    pygame.draw.circle(surf, (80, 80, 80), (px, py), max(2, gr // 3), 1)
            elif kind == "teeth":
                up = layer["up"]
                for (tx0, tl) in layer["items"]:
                    px = (tx0 - ox) % (self.width_px + 160) - 80
                    if up:
                        poly = [(px, 0), (px + tl // 2, tl), (px + tl, 0)]
                    else:
                        poly = [(px, h), (px + tl // 2, h - tl), (px + tl, h)]
                    pygame.draw.lines(surf, (105, 105, 105), False, poly, 1)
            elif kind == "spikes_bg":
                pts = [(x - ox, y - oy) for (x, y) in layer["pts"]]
                if len(pts) > 1:
                    pygame.draw.lines(surf, (110, 110, 110), False, pts, 1)
            elif kind == "snow":
                for (sx, sy, s) in layer["items"]:
                    px = (sx - ox * 1.4) % max(1, w)
                    py = (sy + int(cam_y * 0.05)) % max(1, h)
                    pygame.draw.rect(surf, (200, 200, 200), pygame.Rect(int(px), int(py), s, s))
            elif kind == "arch":
                for (ax, ay, ar) in layer["items"]:
                    px = (ax - ox) % (self.width_px + 240) - 120
                    py = ay - oy
                    rect = pygame.Rect(px - ar, py - ar // 2, ar * 2, ar)
                    pygame.draw.arc(surf, (95, 95, 95), rect, math.pi, math.tau, 1)


class Level:
    """A parsed, ready-to-play level."""

    def __init__(self, meta: LevelMeta, rows: List[str]) -> None:
        self.meta = meta
        self.raw_rows = rows
        self.tilemap = TileMap(rows)
        self.specs: List[EntitySpec] = []
        self.spawn: Tuple[int, int] = (2, 2)
        self.finish: Optional[Tuple[int, int]] = None
        self.total_crystals = 0
        self.secret_count = 0
        self._parse()

        wp = self.tilemap.world_px()
        self.world_w, self.world_h = wp
        self.backdrop = Backdrop(meta.theme, self.world_w, self.world_h, seed=meta.index)

    # -- parsing -----------------------------------------------------------

    def _parse(self) -> None:
        for ty, row in enumerate(self.raw_rows):
            for tx, ch in enumerate(row):
                if ch == " ":
                    continue
                if ch in ENTITY_CHARS:
                    kind = ENTITY_CHARS[ch]
                    spec = EntitySpec(kind=kind, tx=tx, ty=ty)
                    if kind == "gem_small":
                        self.total_crystals += 1
                    elif kind == "gem_big":
                        self.total_crystals += 5
                        spec.data["value"] = 5
                    elif kind == "secret":
                        self.secret_count += 1
                    elif kind == "spawn":
                        self.spawn = (tx, ty)
                    elif kind == "finish":
                        self.finish = (tx, ty)
                    elif kind in ("move_h", "move_v"):
                        # optional span suffix in tiles: "M16" -> range 16
                        span = 3
                        j = tx + 1
                        while j < len(row) and row[j].isdigit():
                            j += 1
                        if j > tx + 1:
                            span = max(1, min(80, int(row[tx + 1:j])))
                        spec.data["range"] = span
                    self.specs.append(spec)
                elif ch in SOLID_CHARS or ch in HAZARD_CHARS or ch in ONESHOT_CHARS \
                        or ch in LADDER_CHARS or ch in DECOR_CHARS:
                    pass  # stays inside the tile grid
                # anything else is silently ignored (allows comments/typos)

        if self.finish is None:
            # levels must declare an exit; fall back to the far right
            self.finish = (self.tilemap.width - 3, 1)

    # -- helpers -----------------------------------------------------------

    def world_px(self) -> Tuple[int, int]:
        """Total level size in pixels (width, height)."""
        return (self.world_w, self.world_h)

    def spawn_px(self) -> Tuple[float, float]:
        tx, ty = self.spawn
        return (tx * TILE + TILE / 2, ty * TILE + TILE / 2)

    def finish_px(self) -> Tuple[float, float]:
        tx, ty = self.finish or (0, 0)
        return (tx * TILE + TILE / 2, ty * TILE + TILE / 2)

    def solid_rects_near(self, rect: pygame.Rect, margin: int = TILE) -> List[pygame.Rect]:
        """Static solid tiles overlapping ``rect`` (for movement code)."""
        out: List[pygame.Rect] = []
        x0 = max(0, (rect.left - margin) // TILE)
        y0 = max(0, (rect.top - margin) // TILE)
        x1 = min(self.tilemap.width - 1, (rect.right + margin) // TILE)
        y1 = min(self.tilemap.height - 1, (rect.bottom + margin) // TILE)
        for ty in range(y0, y1 + 1):
            for tx in range(x0, x1 + 1):
                if self.tilemap.solid_at(tx, ty):
                    out.append(pygame.Rect(tx * TILE, ty * TILE, TILE, TILE))
        return out

    def hazards_near(self, rect: pygame.Rect) -> List[pygame.Rect]:
        out: List[pygame.Rect] = []
        x0 = max(0, (rect.left - 4) // TILE)
        y0 = max(0, (rect.top - 4) // TILE)
        x1 = min(self.tilemap.width - 1, (rect.right + 4) // TILE)
        y1 = min(self.tilemap.height - 1, (rect.bottom + 4) // TILE)
        for ty in range(y0, y1 + 1):
            for tx in range(x0, x1 + 1):
                if self.tilemap.hazard_char(tx, ty):
                    # Spikes only occupy the lower/upper half of their tile.
                    ch = self.tilemap.char(tx, ty)
                    r = pygame.Rect(tx * TILE, ty * TILE, TILE, TILE)
                    if ch == "^":
                        r = pygame.Rect(tx * TILE + 2, ty * TILE + 7, TILE - 4, TILE - 7)
                    elif ch == "v":
                        r = pygame.Rect(tx * TILE + 2, ty * TILE, TILE - 4, TILE - 9)
                    out.append(r)
        return out

    def ladder_rects_near(self, rect: pygame.Rect) -> List[pygame.Rect]:
        out: List[pygame.Rect] = []
        x0 = max(0, (rect.left - 4) // TILE)
        y0 = max(0, (rect.top - 4) // TILE)
        x1 = min(self.tilemap.width - 1, (rect.right + 4) // TILE)
        y1 = min(self.tilemap.height - 1, (rect.bottom + 4) // TILE)
        for ty in range(y0, y1 + 1):
            for tx in range(x0, x1 + 1):
                if self.tilemap.ladder_at(tx, ty):
                    out.append(pygame.Rect(tx * TILE, ty * TILE, TILE, TILE))
        return out

    def oneshot_rects_near(self, rect: pygame.Rect) -> List[pygame.Rect]:
        out: List[pygame.Rect] = []
        x0 = max(0, (rect.left - 4) // TILE)
        y0 = max(0, (rect.top - 8) // TILE)
        x1 = min(self.tilemap.width - 1, (rect.right + 4) // TILE)
        y1 = min(self.tilemap.height - 1, (rect.bottom + 8) // TILE)
        for ty in range(y0, y1 + 1):
            for tx in range(x0, x1 + 1):
                if self.tilemap.oneshot_at(tx, ty):
                    out.append(pygame.Rect(tx * TILE, ty * TILE, TILE, 5))
        return out

    # -- update / draw -----------------------------------------------------

    def update(self, dt: float) -> None:
        self.tilemap.update(dt)

    def draw_backdrop(self, surf: pygame.Surface, cam_x: float, cam_y: float) -> None:
        self.backdrop.draw(surf, cam_x, cam_y, st.INTERNAL_W, st.INTERNAL_H)

    def draw_tiles(self, surf: pygame.Surface, cam_rect: pygame.Rect) -> None:
        self.tilemap.draw(surf, cam_rect)
