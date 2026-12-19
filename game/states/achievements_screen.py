"""Achievements gallery: grid of unlockable badges with progress bar."""

from __future__ import annotations

import time
from typing import List

import pygame

from .. import fonts, settings as st
from ..achievements import ACHIEVEMENTS
from ..ui import ScrollList, draw_text, panel
from .base import MenuState as MenuBase

# simple icon glyphs rendered from text characters
ICON_GLYPHS = {
    "boot": ">", "walk": "~", "jump": "^", "dbl": "2", "dash": "!",
    "wall": "|", "bug": "*", "crate": "#", "gem": "<>", "hp": "+",
    "star": "*", "flag": "F", "skull": "X", "clock": "o", "ghost": "?",
    "font": "A", "invert": "[]", "film": "=", "boss": "O",
}


class AchievementsState(MenuBase):
    def on_enter(self) -> None:
        self.list = ScrollList(pygame.Rect(40, 84, st.INTERNAL_W - 80, 216), item_h=34)
        self.list.update_metrics(len(ACHIEVEMENTS))
        self.index = 0
        self.t = 0.0
        self.clear_widgets()

    def handle_events(self, events: List[pygame.event.Event]) -> None:
        for ev in events:
            if ev.type == pygame.KEYDOWN:
                if ev.key in (pygame.K_UP, pygame.K_w):
                    self.index = max(0, self.index - 1)
                    self.list.ensure_visible(self.index, len(ACHIEVEMENTS))
                elif ev.key in (pygame.K_DOWN, pygame.K_s):
                    self.index = min(len(ACHIEVEMENTS) - 1, self.index + 1)
                    self.list.ensure_visible(self.index, len(ACHIEVEMENTS))
                elif ev.key in (pygame.K_ESCAPE, pygame.K_RETURN, pygame.K_BACKSPACE):
                    if ev.key == pygame.K_RETURN:
                        pass
                    else:
                        self.on_back()
                elif ev.key in (pygame.K_PAGEUP, pygame.K_HOME):
                    self.index = 0
                    self.list.ensure_visible(0, len(ACHIEVEMENTS))
                elif ev.key == pygame.K_PAGEDOWN:
                    self.index = len(ACHIEVEMENTS) - 1
                    self.list.ensure_visible(self.index, len(ACHIEVEMENTS))
            elif ev.type == pygame.MOUSEWHEEL:
                self.list.scroll_by(-ev.y * 34)
            elif ev.type == pygame.MOUSEMOTION:
                pos = self._to_internal(ev.pos)
                idx = self._row_at(pos)
                if idx is not None:
                    self.index = idx
            elif ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
                pos = self._to_internal(ev.pos)
                if not self.list.rect.inflate(8, 8).collidepoint(pos):
                    self.on_back()

    def _row_at(self, pos):
        r = self.list.rect
        if not r.collidepoint(pos):
            return None
        rel = pos[1] - r.y + self.list.scroll
        idx = int(rel // self.list.item_h)
        if 0 <= idx < len(ACHIEVEMENTS):
            return idx
        return None

    def on_back(self) -> None:
        self.app.pop()

    def update(self, dt: float) -> None:
        self.t += dt

    def draw(self, surf: pygame.Surface) -> None:
        surf.fill(st.BLACK)
        draw_text(surf, "ACHIEVEMENTS", 24, 18, 16, st.WHITE)
        unlocked = sum(1 for a in ACHIEVEMENTS if self.app.achievements.has(a.id))
        total = len(ACHIEVEMENTS)
        draw_text(surf, f"{unlocked}/{total}", st.INTERNAL_W - 24, 22, 12, st.WHITE, "right")

        # progress bar
        bar = pygame.Rect(24, 52, st.INTERNAL_W - 48, 8)
        pygame.draw.rect(surf, st.WHITE, bar, 1)
        fill = int((bar.w - 2) * unlocked / max(1, total))
        if fill:
            pygame.draw.rect(surf, st.WHITE, pygame.Rect(bar.x + 1, bar.y + 1, fill, bar.w and 6))

        r = self.list.rect
        panel(surf, r.inflate(8, 8))
        # clip
        old_clip = surf.get_clip()
        surf.set_clip(r)

        y = r.y - self.list.scroll
        for i, ach in enumerate(ACHIEVEMENTS):
            row = pygame.Rect(r.x, y, r.w, self.list.item_h - 3)
            y += self.list.item_h
            if row.bottom < r.y or row.top > r.bottom:
                continue
            got = self.app.achievements.has(ach.id)
            sel = i == self.index
            if sel:
                pygame.draw.rect(surf, st.WHITE, row)
            elif not got:
                pygame.draw.rect(surf, (40, 40, 40), row, 1)
            else:
                pygame.draw.rect(surf, st.WHITE, row, 1)

            fg = st.BLACK if sel else st.WHITE
            dim = (70, 70, 70)

            # icon box
            icon = pygame.Rect(row.x + 5, row.y + 4, 24, 22)
            pygame.draw.rect(surf, fg if got else dim, icon, 1)
            glyph = ICON_GLYPHS.get(ach.icon, "?")
            gimg = fonts.render(glyph if got else "?", 11, fg if got else dim)
            surf.blit(gimg, gimg.get_rect(center=icon.center))

            name = ach.name if (got or not ach.hidden) else "???"
            desc = ach.desc if (got or not ach.hidden) else "Hidden achievement"
            draw_text(surf, name, row.x + 36, row.y + 4, 10, fg if got else (150, 150, 150))
            draw_text(surf, desc, row.x + 36, row.y + 18, 7,
                      fg if sel else ((110, 110, 110) if got else dim))

            if got:
                ts = self.app.achievement_state.unlocked.get(ach.id)
                when = time.strftime("%d.%m", time.localtime(ts)) if ts else ""
                draw_text(surf, when, row.right - 8, row.y + 6, 7,
                          fg if sel else (90, 90, 90), "right")

        surf.set_clip(old_clip)
        self.list.draw(surf, len(ACHIEVEMENTS))

        draw_text(surf, "SCROLL / ARROWS = BROWSE   ESC = BACK",
                  st.INTERNAL_W // 2, st.INTERNAL_H - 16, 7, (90, 90, 90), "center")
