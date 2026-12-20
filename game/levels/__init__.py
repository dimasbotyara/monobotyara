"""Level registry.

Every level is hand-authored as a list of ASCII rows (see the module
docstring of ``game.level`` for the symbol table).  Nothing here is
generated: each map was laid out by hand, decor included.
"""

from __future__ import annotations

from typing import Dict, List, Tuple

from ..level import Level, LevelMeta

# Imported for side-effect free registration.
from . import (level01, level02, level03, level04, level05,
               level06, level07, level08, level09, level10,
               level11, level12, level13, level14, level15,
               level16, level17, level18, level19, level20)

MODULES = [level01, level02, level03, level04, level05,
           level06, level07, level08, level09, level10,
           level11, level12, level13, level14, level15,
           level16, level17, level18, level19, level20]

# Symbol reference (for contributors reading the maps):
#
#   #  solid rock (auto-tiled)        B  brick block (auto-tiled)
#   =  one-way plank platform         l  ladder
#   ^  floor spikes                   v  ceiling spikes
#   ~  lava                           !  falling block
#   M  moving platform (h)            N  moving platform (v)
#   X  breakable crate                D  door   d  switch
#   $  spring pad                     < > wind zones
#
#   P  player spawn                   F  finish portal
#   C  checkpoint                     $  spring
#   o  small crystal (1)              O  big crystal (5)
#   +  healing energy                 *  hidden secret
#
#   W  patrol bug                     J  hopper
#   G  ghost flyer                    S  spinner gear
#   A  turret                         Q  boss (Core Warden)
#
#   t  tree    g  grass   k  rock     m  mushrooms
#   e  eyes    c  chain   n  sign     y  cone   z  banner

LEVELS: List[Tuple[LevelMeta, List[str]]] = []


def register(meta: LevelMeta, rows: List[str]) -> None:
    LEVELS.append((meta, rows))


# Build the registry in module order.
for _mod in MODULES:
    _mod.register(register)

# ---------------------------------------------------------------------------
# Caching
# ---------------------------------------------------------------------------

_cache: Dict[int, Level] = {}


def meta_for(index: int) -> LevelMeta:
    idx = max(1, min(len(LEVELS), index))
    return LEVELS[idx - 1][0]


def load(index: int) -> Level:
    """Parse (and cache) a level by its 1-based index."""
    if index in _cache:
        return _cache[index]
    if not 1 <= index <= len(LEVELS):
        index = 1
    meta, rows = LEVELS[index - 1]
    level = Level(meta, list(rows))
    _cache[index] = level
    return level


def total() -> int:
    return len(LEVELS)
