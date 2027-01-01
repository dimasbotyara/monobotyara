"""Level editor: paint hand-made maps, save them, playtest them.

The editor deliberately has no generator of any kind — every cell is
placed by the player, echoing how the campaign itself was authored.
Saved maps live in ``data/custom/*.txt`` as plain ASCII rows.
"""

from __future__ import annotations

import os
from typing import List, Optional, Tuple

import pygame

from .. import audio, fonts, paths, settings as st
from ..ui import draw_text, draw_text_c, panel
from .base import State

# Palette groups: (label, characters).  ' ' means erase.
GROUPS: List[Tuple[str, str]] = [
    ("GROUND", "#BI"),
    ("PLATFORM", "=l"),
    ("HAZARD", "^v~!"),
    ("ITEMS", "oO+*"),
    ("MACHINE", "MN$XdDdQ"),
    ("ENEMIES", "WJGSA"),
    ("MARKERS", "PF"),
    ("DECOR", "tgkmecnypz"),
    ("ERASE", " "),
]

CELL = 8          # px per tile in the editor view


class EditorState(State):
    """Grid canvas with a cycling palette."""

    def on_enter(self) -> None:
        if getattr(self, "_ready", False):
            # returning from a playtest — keep the canvas as it was
            audio.play_music("menu")
            return
        self._ready = True
        self.grid: List[List[str]] = self._blank(120, 22)
        self.cursor = [8, 16]
        self.group_i = 0
        self.item_i = 0
        self.cam_x = 0.0
        self.template_i = -1          # which builtin was loaded (-1 = fresh)
        self.saves: List[str] = self._list_saves()
        self.t = 0.0
        audio.play_music("menu")

    # -- data ---------------------------------------------------------------

    @staticmethod
    def _blank(w: int, h: int) -> List[List[str]]:
        grid = [[" "] * w for _ in range(h)]
        # starter floor so a fresh map is walkable
        for x in range(w):
            grid[h - 1][x] = "#"
            grid[h - 2][x] = "#"
        return grid

    @staticmethod
    def _list_saves() -> List[str]:
        if not os.path.isdir(paths.CUSTOM_DIR):
            return []
        return sorted(f for f in os.listdir(paths.CUSTOM_DIR)
                      if f.endswith(".txt"))

    @property
    def group(self):
        return GROUPS[self.group_i]

    @property
    def brush(self) -> str:
        chars = self.group[1]
        return chars[self.item_i % len(chars)]

    # -- input --------------------------------------------------------------

    def handle_events(self, events) -> None:
        for ev in events:
            if ev.type != pygame.KEYDOWN:
                continue
            k = ev.key
            if k == pygame.K_ESCAPE:
                audio.play("back")
                self.app.pop()
                return
            if k in (pygame.K_LEFT, pygame.K_RIGHT, pygame.K_UP, pygame.K_DOWN):
                dx = (k == pygame.K_RIGHT) - (k == pygame.K_LEFT)
                dy = (k == pygame.K_DOWN) - (k == pygame.K_UP)
                mod = pygame.key.get_mods()
                step = 8 if mod & pygame.KMOD_SHIFT else 1
                self.cursor[0] = max(0, min(self._w() - 1, self.cursor[0] + dx * step))
                self.cursor[1] = max(0, min(self._h() - 1, self.cursor[1] + dy * step))
                audio.play("tick", volume_scale=0.35)
            elif k in (pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE):
                self._paint(self.brush)
            elif k in (pygame.K_BACKSPACE, pygame.K_DELETE):
                self._paint(" ")
            elif k == pygame.K_TAB:
                self.group_i = (self.group_i + 1) % len(GROUPS)
                self.item_i = 0
                audio.play("select", volume_scale=0.6)
            elif k in (pygame.K_q, pygame.K_z):
                n = len(self.group[1])
                self.item_i = (self.item_i - 1) % n
                audio.play("tick", volume_scale=0.4)
            elif k in (pygame.K_e, pygame.K_x):
                n = len(self.group[1])
                self.item_i = (self.item_i + 1) % n
                audio.play("tick", volume_scale=0.4)
            elif k == pygame.K_o:
                self._load_next_template()
            elif k == pygame.K_s:
                self._save()
            elif k == pygame.K_p:
                self._playtest()

    def _w(self) -> int:
        return len(self.grid[0])

    def _h(self) -> int:
        return len(self.grid)

    def _paint(self, ch: str) -> None:
        x, y = self.cursor
        self.grid[y][x] = ch
        audio.play("tick", volume_scale=0.5)

    # -- save / load --------------------------------------------------------

    def _save(self) -> None:
        paths.ensure_dirs()
        self.saves = self._list_saves()
        n = len(self.saves) + 1
        while f"custom_{n:02d}.txt" in self.saves:
            n += 1
        name = f"custom_{n:02d}.txt"
        rows = ["".join(r) for r in self.grid]
        with open(os.path.join(paths.CUSTOM_DIR, name), "w") as fh:
            fh.write("\n".join(rows) + "\n")
        self.saves = self._list_saves()
        audio.play("confirm")
        self.app.toast("MAP SAVED", name)

    def _load_next_template(self) -> None:
        """Cycle: builtin campaign maps (as templates) then own saves."""
        from .. import levels as lv
        total = lv.total()
        self.template_i += 1
        if self.template_i <= total:
            rows = lv.load(self.template_i).raw_rows
            audio.play("select")
            self.app.toast("TEMPLATE LOADED", lv.meta_for(self.template_i).name)
        elif self.saves and self.template_i <= total + len(self.saves):
            idx = (self.template_i - total - 1) % len(self.saves)
            path = os.path.join(paths.CUSTOM_DIR, self.saves[idx])
            with open(path) as fh:
                rows = [ln.rstrip("\n") for ln in fh if ln.strip("\n") != ""]
            audio.play("select")
            self.app.toast("MAP LOADED", self.saves[idx])
        else:
            # wrapped past everything — back to a blank map
            self.template_i = -1
            self.grid = self._blank(120, 22)
            audio.play("back")
            self.app.toast("BLANK MAP", "fresh canvas")
            return
        self._adopt(rows)

    def _adopt(self, rows: List[str]) -> None:
        if not rows:
            return
        w = max(1, max(len(r) for r in rows))
        h = len(rows)
        self.grid = [list(r.ljust(w)) for r in rows]
        self.cursor[0] = min(self.cursor[0], w - 1)
        self.cursor[1] = min(self.cursor[1], h - 1)

    # -- playtest -----------------------------------------------------------

    def _playtest(self) -> None:
        rows = ["".join(r) for r in self.grid]
        flat = "".join(rows)
        if "P" not in flat or "F" not in flat:
            audio.play("error")
            self.app.toast("NEED MARKERS", "paint P (spawn) and F (finish)")
            return
        audio.play("confirm")
        from .gameplay import GameplayState
        self.app.push(GameplayState(-1, custom=rows, return_state=self),
                      fade=True)

    # -- update / draw ------------------------------------------------------

    def update(self, dt: float) -> None:
        self.t += dt
        # camera follows the cursor
        target = self.cursor[0] * CELL - st.INTERNAL_W * 0.4
        max_cam = max(0, self._w() * CELL - st.INTERNAL_W)
        target = max(0, min(max_cam, target))
        self.cam_x += (target - self.cam_x) * min(1.0, dt * 10)

    def draw(self, surf: pygame.Surface) -> None:
        surf.fill((18, 18, 18))
        cam = int(self.cam_x)
        cx, cy = self.cursor

        # visible tile range
        tx0 = cam // CELL
        tx1 = min(self._w(), (cam + st.INTERNAL_W) // CELL + 1)
        ox = -(cam % CELL)

        for ty in range(self._h()):
            row = self.grid[ty]
            py = 26 + ty * CELL
            if py > st.INTERNAL_H - 40:
                break
            for tx in range(tx0, tx1):
                ch = row[tx]
                if ch == " ":
                    continue
                px = ox + (tx - tx0) * CELL
                self._draw_cell(surf, ch, px, py)

        # cursor
        ccx = ox + (cx - tx0) * CELL
        ccy = 26 + cy * CELL
        blink = int(self.t * 4) % 2 == 0
        col = (255, 255, 255) if blink else (120, 120, 120)
        pygame.draw.rect(surf, col, pygame.Rect(ccx, ccy, CELL, CELL), 1)

        # -- palette bar -----------------------------------------------------
        pygame.draw.rect(surf, (0, 0, 0), pygame.Rect(0, 0, st.INTERNAL_W, 24))
        pygame.draw.line(surf, (90, 90, 90), (0, 24), (st.INTERNAL_W, 24))
        label, chars = self.group
        draw_text(surf, f"EDITOR   {label}", 6, 4, 7, st.WHITE)
        bx = 130
        for i, ch in enumerate(chars):
            r = pygame.Rect(bx + i * 18, 3, 16, 18)
            if i == self.item_i:
                pygame.draw.rect(surf, (255, 255, 255), r)
                text_col = (0, 0, 0)
            else:
                pygame.draw.rect(surf, (80, 80, 80), r, 1)
                text_col = st.WHITE
            img = fonts.render(ch if ch != " " else "-", 8, text_col)
            surf.blit(img, img.get_rect(center=r.center))
        draw_text(surf, f"X {cx:3d}  Y {cy:3d}", st.INTERNAL_W - 6, 5, 7,
                  (170, 170, 170), "right")

        # -- help line -------------------------------------------------------
        pygame.draw.rect(surf, (0, 0, 0),
                         pygame.Rect(0, st.INTERNAL_H - 30, st.INTERNAL_W, 30))
        pygame.draw.line(surf, (90, 90, 90), (0, st.INTERNAL_H - 30),
                         (st.INTERNAL_W, st.INTERNAL_H - 30))
        draw_text(surf,
                  "ARROWS MOVE   ENTER PAINT   Q/E ITEM   TAB GROUP   "
                  "BKSP ERASE",
                  6, st.INTERNAL_H - 26, 6, (170, 170, 170))
        draw_text(surf,
                  "S SAVE   P PLAYTEST   O LOAD TEMPLATE   ESC BACK",
                  6, st.INTERNAL_H - 14, 6, (170, 170, 170))
        draw_text(surf, f"MAPS {len(self.saves)}", st.INTERNAL_W - 6,
                  st.INTERNAL_H - 20, 6, (130, 130, 130), "right")

    @staticmethod
    def _draw_cell(surf: pygame.Surface, ch: str, px: int, py: int) -> None:
        r = pygame.Rect(px, py, CELL, CELL)
        if ch in "#BI":
            col = {"#": (150, 150, 150), "B": (110, 110, 110),
                   "I": (200, 215, 255)}.get(ch, (150, 150, 150))
            surf.fill(col, r)
        elif ch in "^v~!":
            surf.fill((255, 90, 90), r.inflate(-2, -2))
        elif ch == "=":
            surf.fill((180, 180, 120), pygame.Rect(px, py + 3, CELL, 2))
        elif ch == "l":
            pygame.draw.rect(surf, (120, 160, 120), r, 1)
        elif ch in "MN$XdDQ":
            surf.fill((120, 200, 255), r.inflate(-2, -2))
        elif ch in "WJGSA":
            surf.fill((255, 150, 60), r.inflate(-2, -2))
        elif ch in "PF":
            surf.fill((120, 255, 120) if ch == "P" else (255, 255, 120),
                      r.inflate(-1, -1))
        elif ch in "oO+*":
            col = {"o": (150, 255, 150), "O": (80, 255, 80),
                   "+": (255, 120, 200), "*": (255, 255, 255)}.get(ch)
            surf.fill(col, r.inflate(-2, -2))
        else:
            # decor & everything else: the literal glyph
            img = fonts.render(ch, 6, (140, 200, 140))
            surf.blit(img, (px, py + 1))
