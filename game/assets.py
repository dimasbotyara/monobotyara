"""Asset loading: tiles, sprites, cursors, prompts.

All Kenney graphics are pure white-on-transparent 16x16 PNGs, so we can tint
or invert them freely while staying strictly monochrome.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import pygame

from . import paths

TILE = 16

# ---------------------------------------------------------------------------
# Tile semantics (indices into the Kenney 1-bit platformer pack)
# ---------------------------------------------------------------------------
# Verified against the shipped sheet: ground faces, spikes, ladders, crates,
# enemies, decorations, doors, gems...
T = {
    # solid ground (auto-tiled)
    "ground_top": [83, 84, 85, 86],
    "ground_body": 108,
    "ground_left": 107,
    "ground_right": 109,
    "ground_bottom": 107,          # flipped vertically when needed
    # bricks — decorative wall material
    "brick_center": 216,
    "brick_tl": 215,
    "brick_tr": 217,
    "brick_l": 218,
    "brick_r": 219,
    # ceiling / hanging spikes (flip for floor spikes)
    "spikes_down": [63, 64, 65, 66],
    "spikes_up": [83, 84, 85, 86],
    # one-way plank platforms & ladders
    "plank": [143, 144, 145, 146],
    "ladder": [115, 116, 117, 118],
    "ladder_rail": 143,
    # crates
    "crate": [56, 67, 47, 227],
    "crate_broken": [70, 71],
    # doors / portals
    "door": 337,
    "door_alt": 357,
    "exit_frame": 375,
    # pickups
    "gem_small": 1,
    "gem_big": 2,
    "energy": 22,                  # big gem doubles as healing energy
    # hazards extras
    "gear": [267, 268],
    "column": 269,
    # decorations
    "tree": [15, 13],
    "grass": [18, 16, 17, 19],
    "rock": [14, 82],
    "sign": [164, 166],
    "cone": 165,
    "eyes": [306, 326],
    "mushroom": [33, 34, 35],
    "chain": [4, 5, 3],
    "hook": 6,
    "banner": [52, 53, 54],
    # enemies — walk cycles
    "bug_a": [240, 241, 242, 243, 244, 245],
    "bug_b": [260, 261, 262, 263, 264, 265],
    "bug_c": [280, 281, 282, 283, 284, 285],
    "bug_small": [246, 266, 286],
    "ghost_a": [300, 301, 302, 303, 304],
    "ghost_b": [320, 321, 322, 323, 324],
    "crawler": [360, 361, 362, 363, 364],
    "crawler_alt": [380, 381, 382, 383, 384],
    "turtle": [345, 365, 385],
    # player is drawn programmatically (see player.py)
    "spawn_marker": 76,
    "flag": [184, 186],
    "checkpoint_off": 52,
    "checkpoint_on": 54,
}

# Tiles referenced by index helpers -----------------------------------------

SOLID_TILES = {T["ground_body"], T["ground_left"], T["ground_right"],
               T["brick_center"], T["brick_tl"], T["brick_tr"],
               T["brick_l"], T["brick_r"]}


def tile_path(index: int) -> paths.Path:
    return paths.KENNEY_TILES / f"tile_{index:04d}.png"


# ---------------------------------------------------------------------------
# Loading helpers
# ---------------------------------------------------------------------------

@dataclass
class Animation:
    frames: List[pygame.Surface]
    fps: float = 8.0

    def frame_at(self, t: float) -> pygame.Surface:
        if not self.frames:
            raise ValueError("animation without frames")
        idx = int(t * self.fps) % len(self.frames)
        return self.frames[idx]


class AssetStore:
    """Owns every loaded surface; safe to call load() once at boot."""

    def __init__(self) -> None:
        self.tiles: Dict[int, pygame.Surface] = {}
        self._flipped: Dict[Tuple[int, bool, bool], pygame.Surface] = {}
        self.cursors: Dict[str, pygame.Surface] = {}
        self.prompts: Dict[str, pygame.Surface] = {}
        self._cursor_path_map: Dict[str, int] = {}
        self._loaded = False

    # -- tiles -------------------------------------------------------------

    def tile(self, index: int, *, flip_x: bool = False, flip_y: bool = False) -> pygame.Surface:
        base = self.tiles.get(index)
        if base is None:
            raise KeyError(f"tile {index} not loaded")
        if not flip_x and not flip_y:
            return base
        key = (index, flip_x, flip_y)
        surf = self._flipped.get(key)
        if surf is None:
            surf = pygame.transform.flip(base, flip_x, flip_y)
            self._flipped[key] = surf
        return surf

    def anim(self, name: str, *, fps: float = 8.0, flip_x: bool = False) -> Animation:
        idxs = T.get(name)
        if idxs is None:
            raise KeyError(name)
        if isinstance(idxs, int):
            idxs = [idxs]
        frames = [self.tile(i, flip_x=flip_x) for i in idxs]
        return Animation(frames, fps=fps)

    # -- loading -----------------------------------------------------------

    def load(self) -> None:
        if self._loaded:
            return
        needed: set[int] = set()

        def collect(v):
            if isinstance(v, int):
                needed.add(v)
            elif isinstance(v, (list, tuple)):
                for x in v:
                    collect(x)

        for v in T.values():
            collect(v)

        for idx in sorted(needed):
            path = tile_path(idx)
            try:
                surf = pygame.image.load(str(path)).convert_alpha()
            except (FileNotFoundError, pygame.error):
                # Fallback: transparent 16x16 so a missing tile never crashes.
                surf = pygame.Surface((TILE, TILE), pygame.SRCALPHA)
            if surf.get_size() != (TILE, TILE):
                surf = pygame.transform.scale(surf, (TILE, TILE))
            self.tiles[idx] = surf

        self._load_cursors()
        self._load_prompts()
        self._loaded = True

    # -- cursors -----------------------------------------------------------

    # Kenney cursor pack: 220 tiles, 20 per row; the pixel arrow is at 0.
    CURSOR_INDICES = {
        "arrow": 0,
        "hand": 148,
        "wait": 160,
        "cross": 40,
    }

    def _load_cursors(self) -> None:
        folder = paths.KENNEY_CURSOR
        for name, idx in self.CURSOR_INDICES.items():
            path = folder / f"tile_{idx:04d}.png"
            try:
                surf = pygame.image.load(str(path)).convert_alpha()
                self.cursors[name] = surf
                self._cursor_path_map[name] = idx
            except (FileNotFoundError, pygame.error):
                continue
        if "arrow" not in self.cursors:
            # Minimal hand-made fallback arrow (still 1-bit).
            surf = pygame.Surface((16, 16), pygame.SRCALPHA)
            for y in range(12):
                for x in range(1, 8 - y // 2):
                    surf.set_at((x, y), (255, 255, 255, 255))
            self.cursors["arrow"] = surf

    # -- input prompts ------------------------------------------------------

    PROMPT_INDICES = {
        "key_a": 66, "key_d": 70, "key_w": 68, "key_s": 72,
        "key_space": 4, "key_esc": 3, "key_e": 84, "key_shift": 116,
    }

    def _load_prompts(self) -> None:
        for name, idx in self.PROMPT_INDICES.items():
            for folder, tag in ((paths.KENNEY_PROMPTS_WHITE, "white"),
                                (paths.KENNEY_PROMPTS_BLACK, "black")):
                path = folder / f"tile_{idx:04d}.png"
                try:
                    surf = pygame.image.load(str(path)).convert_alpha()
                    self.prompts[f"{name}_{tag}"] = surf
                except (FileNotFoundError, pygame.error):
                    pass


_store: Optional[AssetStore] = None


def get_store() -> AssetStore:
    global _store
    if _store is None:
        _store = AssetStore()
    return _store


def load_all() -> AssetStore:
    store = get_store()
    store.load()
    return store
