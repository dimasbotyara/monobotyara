"""Tile grid: auto-tiling, collision queries, rendering.

Levels are authored by hand as lists of ASCII rows (see ``game.levels``);
this module turns them into a solid/decor grid plus a render pipeline that
picks the correct Kenney tile for every exposed edge.
"""

from __future__ import annotations

import math
import random
from typing import Dict, Iterable, Iterator, List, Optional, Set, Tuple

import pygame

from . import settings as st
from .assets import T, get_store

TILE = st.TILE

# Characters that block movement.
SOLID_CHARS: Set[str] = {"#", "B", "I"}   # "I" = ice (solid, slippery)
# Characters that are hazards when touched.
HAZARD_CHARS: Set[str] = {"^", "v", "~"}
# One-way platforms (only collide while falling onto them from above).
ONESHOT_CHARS: Set[str] = {"="}
# Climbable ladders (no collision, vertical movement override).
LADDER_CHARS: Set[str] = {"l"}
# Pure decoration (rendered, never collides).
DECOR_CHARS: Set[str] = set("tgkmecnypz")


def char_at(rows: List[str], x: int, y: int) -> str:
    if 0 <= y < len(rows) and 0 <= x < len(rows[y]):
        return rows[y][x]
    return " "


class TileMap:
    def __init__(self, rows: List[str]) -> None:
        self.rows: List[str] = rows
        self.height = len(rows)
        self.width = max((len(r) for r in rows), default=0)
        # Normalise ragged rows so lookups never fail.
        self.grid: List[List[str]] = [
            list(r.ljust(self.width)) for r in rows
        ]
        self._tile_cache: Dict[Tuple[int, int, int], int] = {}
        self.time: float = 0.0

    # -- queries -----------------------------------------------------------

    def in_bounds(self, tx: int, ty: int) -> bool:
        return 0 <= tx < self.width and 0 <= ty < self.height

    def char(self, tx: int, ty: int) -> str:
        if not self.in_bounds(tx, ty):
            return " "
        return self.grid[ty][tx]

    def set_char(self, tx: int, ty: int, ch: str) -> None:
        if self.in_bounds(tx, ty):
            self.grid[ty][tx] = ch
            self._tile_cache.pop((tx, ty, 0), None)
            for nx in (tx - 1, tx + 1):
                for ny in (ty - 1, ty + 1):
                    self._tile_cache.pop((nx, ny, 0), None)
            self._tile_cache.pop((tx, ty - 1, 0), None)
            self._tile_cache.pop((tx, ty + 1, 0), None)

    def solid_at(self, tx: int, ty: int) -> bool:
        return self.char(tx, ty) in SOLID_CHARS

    def hazard_char(self, tx: int, ty: int) -> Optional[str]:
        c = self.char(tx, ty)
        return c if c in HAZARD_CHARS else None

    def ladder_at(self, tx: int, ty: int) -> bool:
        return self.char(tx, ty) in LADDER_CHARS

    def oneshot_at(self, tx: int, ty: int) -> bool:
        return self.char(tx, ty) in ONESHOT_CHARS

    def world_px(self) -> Tuple[int, int]:
        return (self.width * TILE, self.height * TILE)

    # -- auto-tiling -------------------------------------------------------

    def _variant(self, tx: int, ty: int) -> int:
        """Deterministic pseudo-random variant index for texture variety."""
        h = (tx * 73856093) ^ (ty * 19349663)
        return h & 0xFFFF

    def tile_for(self, tx: int, ty: int) -> Optional[int]:
        """Resolve a solid char to a concrete tile index (None = nothing)."""
        ch = self.char(tx, ty)
        if ch not in SOLID_CHARS:
            return None

        cached = self._tile_cache.get((tx, ty, 0))
        if cached is not None:
            return cached

        up = self.solid_at(tx, ty - 1)
        down = self.solid_at(tx, ty + 1)
        left = self.solid_at(tx - 1, ty)
        right = self.solid_at(tx + 1, ty)
        v = self._variant(tx, ty)

        if ch == "B":
            if not up and not left:
                idx = T["brick_tl"]
            elif not up and not right:
                idx = T["brick_tr"]
            elif not left:
                idx = T["brick_l"]
            elif not right:
                idx = T["brick_r"]
            else:
                idx = T["brick_center"]
        else:
            tops = T["ground_top"]
            if not up:
                idx = tops[v % len(tops)]
            elif not down:
                # hanging rock: flip a top tile upside down
                idx = -tops[v % len(tops)]
            elif not left:
                idx = T["ground_left"]
            elif not right:
                idx = T["ground_right"]
            else:
                idx = T["ground_body"]

        self._tile_cache[(tx, ty, 0)] = idx
        return idx

    # -- rendering ---------------------------------------------------------

    def draw(self, surf: pygame.Surface, cam_rect: pygame.Rect) -> None:
        store = get_store()
        tx0 = max(0, cam_rect.left // TILE)
        ty0 = max(0, cam_rect.top // TILE)
        tx1 = min(self.width, (cam_rect.right // TILE) + 2)
        ty1 = min(self.height, (cam_rect.bottom // TILE) + 2)

        for ty in range(ty0, ty1):
            row = self.grid[ty]
            for tx in range(tx0, tx1):
                ch = row[tx]
                px = tx * TILE
                py = ty * TILE
                if ch in SOLID_CHARS:
                    idx = self.tile_for(tx, ty)
                    if idx is None:
                        continue
                    flip_y = idx < 0
                    idx = abs(idx)
                    try:
                        img = store.tile(idx, flip_y=flip_y)
                    except KeyError:
                        continue
                    surf.blit(img, (px, py))
                    if ch == "I":
                        pygame.draw.rect(surf, (255, 255, 255),
                                         pygame.Rect(px + 3, py + 4, 5, 1))
                        pygame.draw.rect(surf, (255, 255, 255),
                                         pygame.Rect(px + 9, py + 10, 4, 1))
                elif ch == "^":
                    # floor spikes: teeth pointing up
                    variants = T["spikes_down"]
                    idx = variants[self._variant(tx, ty) % len(variants)]
                    surf.blit(store.tile(idx, flip_y=True), (px, py))
                elif ch == "v":
                    variants = T["spikes_down"]
                    idx = variants[self._variant(tx, ty) % len(variants)]
                    surf.blit(store.tile(idx), (px, py))
                elif ch == "=":
                    variants = T["plank"]
                    idx = variants[self._variant(tx, ty) % len(variants)]
                    surf.blit(store.tile(idx), (px, py))
                elif ch == "l":
                    variants = T["ladder"]
                    idx = variants[self._variant(tx, ty) % len(variants)]
                    surf.blit(store.tile(idx), (px, py))
                elif ch == "~":
                    self._draw_lava(surf, px, py, tx, ty)
                elif ch in DECOR_CHARS:
                    self._draw_decor(surf, ch, px, py, tx, ty)

    def _draw_lava(self, surf: pygame.Surface, px: int, py: int, tx: int, ty: int) -> None:
        """Animated 1-bit lava: wavy crest + bubbling body."""
        above = self.char(tx, ty - 1)
        t = self.time
        if above != "~":
            # crest row: white wave on top of a filled body
            wave = int(round(2 * math.sin(tx * 0.9 + t * 4.0)))
            pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(px, py + 4 + wave, TILE, TILE - 4))
            pygame.draw.rect(surf, (0, 0, 0), pygame.Rect(px + 1, py + 7 + wave, TILE - 2, TILE - 7))
            # teeth of heat
            for i in range(0, TILE, 4):
                h = 3 + int(2 * math.sin(tx * 2.0 + i + t * 5.0))
                pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(px + i, py + 4 + wave, 2, h))
        else:
            pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(px, py, TILE, TILE))
            pygame.draw.rect(surf, (0, 0, 0), pygame.Rect(px + 2, py + 2, TILE - 4, TILE - 4))
            # bubbles
            b = int(abs(math.sin(tx * 3.1 + ty * 1.7 + t * 3.0)) * 3)
            pygame.draw.rect(surf, (255, 255, 255),
                             pygame.Rect(px + 4 + b, py + 5 + b, 3, 3))

    def _draw_decor(self, surf: pygame.Surface, ch: str, px: int, py: int,
                    tx: int, ty: int) -> None:
        store = get_store()
        v = self._variant(tx, ty)
        try:
            if ch == "t":
                idxs = T["tree"]
                surf.blit(store.tile(idxs[v % len(idxs)]), (px, py - TILE))
            elif ch == "g":
                idxs = T["grass"]
                surf.blit(store.tile(idxs[v % len(idxs)]), (px, py))
            elif ch == "k":
                idxs = T["rock"]
                surf.blit(store.tile(idxs[v % len(idxs)]), (px, py))
            elif ch == "m":
                idxs = T["mushroom"]
                surf.blit(store.tile(idxs[v % len(idxs)]), (px, py))
            elif ch == "e":
                idxs = T["eyes"]
                surf.blit(store.tile(idxs[v % len(idxs)]), (px, py))
            elif ch == "c":
                idxs = T["chain"]
                surf.blit(store.tile(idxs[v % len(idxs)]), (px, py))
            elif ch == "n":
                idxs = T["sign"]
                surf.blit(store.tile(idxs[v % len(idxs)]), (px, py))
            elif ch == "y":
                surf.blit(store.tile(T["cone"]), (px, py))
            elif ch == "z":
                idxs = T["banner"]
                surf.blit(store.tile(idxs[v % len(idxs)]), (px, py))
            elif ch == "p":
                idxs = T["hook"]
                if isinstance(idxs, list):
                    idxs = idxs[0]
                surf.blit(store.tile(idxs), (px, py))
        except KeyError:
            pass

    def update(self, dt: float) -> None:
        self.time += dt
