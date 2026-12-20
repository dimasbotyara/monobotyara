"""Level select: horizontally scrolling cards with stars & best times."""

from __future__ import annotations

import math
from typing import List, Optional

import pygame

from .. import audio, fonts, settings as st
from ..ui import draw_text, panel
from .base import MenuState as MenuBase


class LevelSelectState(MenuBase):
    def __init__(self, autostart: bool = False) -> None:
        super().__init__()
        self.autostart = autostart

    def on_enter(self) -> None:
        self.t = 0.0
        from .. import levels as lv
        total = lv.total()
        if total > 0:
            # registry is the source of truth (the campaign may grow)
            self.app.progress.total_levels = total
        else:
            total = self.app.progress.total_levels
        self.count = total
        # start focused on the first unfinished level
        self.index = 0
        for i in range(1, self.count + 1):
            if not self.app.progress.record(i).completed and self.app.progress.is_unlocked(i):
                self.index = i - 1
                break
        else:
            self.index = max(0, self.count - 1)
        self.scroll_x = 0.0
        self.target_scroll = 0.0
        self.clear_widgets()
        if self.autostart:
            # auto-launch the focused level shortly after entering
            self._autostart_t = 0.35
        else:
            self._autostart_t = -1.0

    # -- geometry ----------------------------------------------------------

    CARD_W = 200
    CARD_H = 170
    GAP = 18

    def _card_rect(self, i: int) -> pygame.Rect:
        x = 40 + i * (self.CARD_W + self.GAP) - self.scroll_x
        return pygame.Rect(int(x), 96, self.CARD_W, self.CARD_H)

    # -- events ------------------------------------------------------------

    def handle_events(self, events: List[pygame.event.Event]) -> None:
        for ev in events:
            if ev.type == pygame.KEYDOWN:
                if ev.key in (pygame.K_RIGHT, pygame.K_d):
                    self.index = min(self.count - 1, self.index + 1)
                    audio.play("select")
                elif ev.key in (pygame.K_LEFT, pygame.K_a):
                    self.index = max(0, self.index - 1)
                    audio.play("select")
                elif ev.key in (pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE):
                    self._launch()
                elif ev.key == pygame.K_ESCAPE:
                    self.on_back()
            elif ev.type == pygame.MOUSEWHEEL:
                self.index = max(0, min(self.count - 1, self.index - (1 if ev.y > 0 else -1)))
                audio.play("select", volume_scale=0.5)
            elif ev.type == pygame.MOUSEMOTION:
                pos = self._to_internal(ev.pos)
                for i in range(self.count):
                    if self._card_rect(i).collidepoint(pos):
                        if i != self.index:
                            self.index = i
                            audio.play("select", volume_scale=0.35)
                        break
            elif ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
                pos = self._to_internal(ev.pos)
                for i in range(self.count):
                    if self._card_rect(i).collidepoint(pos):
                        if i == self.index:
                            self._launch()
                        else:
                            self.index = i
                        break

    def _launch(self) -> None:
        level_no = self.index + 1
        if not self.app.progress.is_unlocked(level_no):
            audio.play("error")
            return
        audio.play("confirm")
        from .gameplay import GameplayState
        self.app.replace(GameplayState(level_no), mode="pixel")

    def on_back(self) -> None:
        audio.play("back")
        if len(self.app.states) <= 1:
            # bottom of the stack (entered via replace) — go to the menu
            from .menu import MenuState
            self.app.replace(MenuState())
        else:
            self.app.pop()

    # -- update ------------------------------------------------------------

    def update(self, dt: float) -> None:
        self.t += dt
        if self._autostart_t > 0:
            self._autostart_t -= dt
            if self._autostart_t <= 0:
                self._launch()
                return
        # smooth scroll toward the selected card
        desired = max(0.0, self.index * (self.CARD_W + self.GAP) - 60)
        max_scroll = max(0.0, self.count * (self.CARD_W + self.GAP) + 40 - st.INTERNAL_W)
        desired = min(desired, max_scroll)
        self.target_scroll = desired
        self.scroll_x += (self.target_scroll - self.scroll_x) * min(1.0, dt * 9)

    # -- draw --------------------------------------------------------------

    def draw(self, surf: pygame.Surface) -> None:
        surf.fill(st.BLACK)
        draw_text(surf, "SELECT LEVEL", 24, 18, 16, st.WHITE)
        stars = self.app.progress.total_stars()
        draw_text(surf, f"STARS {stars:2d}", st.INTERNAL_W - 24, 22, 10, st.WHITE, "right")
        pygame.draw.line(surf, st.WHITE, (24, 46), (st.INTERNAL_W - 24, 46))

        old_clip = surf.get_clip()
        surf.set_clip(pygame.Rect(0, 60, st.INTERNAL_W, 250))

        for i in range(self.count):
            self._draw_card(surf, i)

        surf.set_clip(old_clip)

        # hint bar
        self._draw_hints(surf)

    def _draw_card(self, surf: pygame.Surface, i: int) -> None:
        r = self._card_rect(i)
        if r.right < -10 or r.left > st.INTERNAL_W + 10:
            return
        rec = self.app.progress.record(i + 1)
        unlocked = self.app.progress.is_unlocked(i + 1)
        sel = i == self.index

        if not unlocked:
            pygame.draw.rect(surf, (50, 50, 50), r, 1)
            pygame.draw.rect(surf, (50, 50, 50), r.inflate(-6, -6), 1)
            # padlock
            cx, cy = r.centerx, r.centery - 6
            pygame.draw.rect(surf, (90, 90, 90), pygame.Rect(cx - 9, cy - 2, 18, 14), 2)
            pygame.draw.arc(surf, (90, 90, 90),
                            pygame.Rect(cx - 6, cy - 12, 12, 14), math.pi, math.tau, 2)
            draw_text(surf, "LOCKED", r.centerx, r.centery + 22, 9, (90, 90, 90), "center")
            draw_text(surf, f"Finish level {i}", r.centerx, r.centery + 38, 7,
                      (70, 70, 70), "center")
            return

        # frame
        if sel:
            pygame.draw.rect(surf, st.WHITE, r)
            pygame.draw.rect(surf, st.BLACK, r.inflate(-4, -4), 1)
            # caret
            pygame.draw.polygon(surf, st.WHITE, [(r.left - 10, r.centery - 7),
                                                 (r.left - 2, r.centery),
                                                 (r.left - 10, r.centery + 7)])
        else:
            pygame.draw.rect(surf, st.WHITE, r, 1)
            pygame.draw.rect(surf, st.WHITE, r.inflate(-6, -6), 1)

        fg = st.BLACK if sel else st.WHITE
        dim = (60, 60, 60) if sel else (110, 110, 110)

        # number badge
        badge = pygame.Rect(r.x + 8, r.y + 8, 30, 30)
        pygame.draw.rect(surf, fg, badge, 2 if not sel else 2)
        num = fonts.render(f"{i + 1:02d}", 14, fg)
        surf.blit(num, num.get_rect(center=badge.center))

        # level name (from registry)
        from .. import levels as lv
        meta = lv.meta_for(i + 1)
        draw_text(surf, meta.name.upper(), r.x + 46, r.y + 10, 11, fg)
        draw_text(surf, meta.subtitle, r.x + 46, r.y + 26, 7, dim)

        # stars
        for s in range(3):
            sx = r.x + 14 + s * 26
            sy = r.y + 52
            earned = s < rec.stars
            self._star(surf, sx, sy, 8, fg if earned else None,
                       outline=fg if not earned else None)

        # stats lines
        y = r.y + 74
        draw_text(surf, "BEST TIME", r.x + 12, y, 7, dim)
        bt = f"{rec.best_time:6.1f}s" if rec.best_time else "  --.-s"
        draw_text(surf, bt, r.right - 12, y, 8, fg, "right")
        draw_text(surf, "CRYSTALS", r.x + 12, y + 14, 7, dim)
        draw_text(surf, f"{rec.best_crystals:3d}", r.right - 12, y + 14, 8, fg, "right")
        draw_text(surf, "DEATHS", r.x + 12, y + 28, 7, dim)
        draw_text(surf, f"{rec.deaths:3d}", r.right - 12, y + 28, 8, fg, "right")

        # secret marker
        if rec.secret_found:
            draw_text(surf, "* SECRET", r.x + 12, y + 44, 7, fg)

        # par time
        draw_text(surf, f"PAR {meta.par_time:.0f}s", r.right - 12, y + 44, 7, dim, "right")

    def _star(self, surf, x, y, size, fill, outline=None) -> None:
        pts = []
        for k in range(10):
            ang = -math.pi / 2 + k * math.pi / 5
            rad = size if k % 2 == 0 else size * 0.45
            pts.append((x + math.cos(ang) * rad, y + math.sin(ang) * rad))
        if fill:
            pygame.draw.polygon(surf, fill, pts)
        elif outline:
            pygame.draw.polygon(surf, outline, pts, 1)

    def _draw_hints(self, surf: pygame.Surface) -> None:
        y = st.INTERNAL_H - 46
        pygame.draw.line(surf, st.WHITE, (24, y - 8), (st.INTERNAL_W - 24, y - 8))
        draw_text(surf, "LEFT/RIGHT = CHOOSE   ENTER = PLAY   ESC = BACK",
                  st.INTERNAL_W // 2, y, 8, (140, 140, 140), "center")
        # selected level blurb
        from .. import levels as lv
        meta = lv.meta_for(self.index + 1)
        draw_text(surf, f"{meta.index:02d} - {meta.name}", st.INTERNAL_W // 2, y + 16,
                  9, st.WHITE, "center")
