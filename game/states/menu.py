"""Main menu."""

from __future__ import annotations

import math
from typing import List

import pygame

from .. import audio, fonts, settings as st
from ..ui import Button, draw_text, draw_text_c, panel
from .base import MenuState as MenuBase


class MenuState(MenuBase):
    def on_enter(self) -> None:
        self.t = 0.0
        self.clear_widgets()
        cx = st.INTERNAL_W // 2
        y = 148
        self.add(Button((cx - 95, y, 190, 26), "PLAY", on_click=self._play, style="big"))
        self.add(Button((cx - 95, y + 34, 190, 24), "LEVEL SELECT", on_click=self._levels))
        self.add(Button((cx - 95, y + 66, 190, 24), "ACHIEVEMENTS", on_click=self._achv))
        self.add(Button((cx - 95, y + 98, 190, 24), "SETTINGS", on_click=self._settings))
        self.add(Button((cx - 95, y + 130, 90, 24), "CREDITS", on_click=self._credits))
        self.add(Button((cx + 5, y + 130, 90, 24), "EDITOR", on_click=self._editor))
        self.add(Button((cx - 95, y + 162, 190, 24), "QUIT", on_click=self._quit))
        self.index = 0

        audio.play_music("menu")

    # -- actions -----------------------------------------------------------

    def _play(self) -> None:
        from .levelselect import LevelSelectState
        # jump straight into the first unfinished level
        self.app.push(LevelSelectState(autostart=True))

    def _levels(self) -> None:
        from .levelselect import LevelSelectState
        self.app.push(LevelSelectState())

    def _achv(self) -> None:
        from .achievements_screen import AchievementsState
        self.app.push(AchievementsState())

    def _settings(self) -> None:
        from .settings import SettingsState
        self.app.push(SettingsState())

    def _credits(self) -> None:
        from .credits import CreditsState
        self.app.push(CreditsState())

    def _editor(self) -> None:
        from .editor import EditorState
        self.app.push(EditorState())

    def _quit(self) -> None:
        self.app.running = False

    # -- loop --------------------------------------------------------------

    def handle_events(self, events: List[pygame.event.Event]) -> None:
        self.handle_menu_events(events)

    def on_back(self) -> None:
        # ESC on the main menu opens the quit confirm (just quit, it's fine)
        self._quit()

    def update(self, dt: float) -> None:
        self.t += dt

    def draw(self, surf: pygame.Surface) -> None:
        surf.fill(st.BLACK)
        self._draw_backdrop(surf)

        # ---- logo -------------------------------------------------------
        self._draw_logo(surf)

        # ---- menu -------------------------------------------------------
        self.draw_widgets(surf)

        # ---- footer -----------------------------------------------------
        stars = self.app.progress.total_stars()
        done = self.app.progress.completed_count()
        total = max(1, self.app.progress.total_levels)
        draw_text(surf, f"STARS {stars:3d}   LEVELS {done}/{total}",
                  st.INTERNAL_W // 2, st.INTERNAL_H - 30, 8, st.MID, "center")
        draw_text(surf, "ARROWS/WASD = MOVE   ENTER = SELECT   F11 = FULLSCREEN   F12 = SCREENSHOT",
                  st.INTERNAL_W // 2, st.INTERNAL_H - 16, 6, (70, 70, 70), "center")

        # version tag
        from .. import __version__
        draw_text(surf, f"v{__version__}", st.INTERNAL_W - 4, 4, 6, (60, 60, 60), "right")

    # -- pieces ------------------------------------------------------------

    def _draw_logo(self, surf: pygame.Surface) -> None:
        title = "MONOBOTYARA"
        t = self.t
        # wobble each letter slightly
        total = sum(fonts.get_book().size(ch, 24)[0] for ch in title)
        x = (st.INTERNAL_W - total) // 2
        for i, ch in enumerate(title):
            img = fonts.render(ch, 24, st.WHITE)
            wob = math.sin(t * 2.2 + i * 0.55) * 2.2
            surf.blit(img, (x, int(44 + wob)))
            x += img.get_width()

        # thin double rule
        pygame.draw.line(surf, st.WHITE, (150, 76), (st.INTERNAL_W - 150, 76))
        pygame.draw.line(surf, st.WHITE, (170, 80), (st.INTERNAL_W - 170, 80))
        draw_text_c(surf, st.GAME_SUBTITLE, st.INTERNAL_W // 2, 88, 7, st.MID)

        # little bot mascot next to the logo
        self._draw_mascot(surf, 118, 46, t)

    def _draw_mascot(self, surf: pygame.Surface, x: int, y: int, t: float) -> None:
        bob = math.sin(t * 3) * 2
        r = pygame.Rect(x, int(y + bob), 22, 18)
        pygame.draw.rect(surf, st.WHITE, r)
        pygame.draw.rect(surf, st.BLACK, r.inflate(-4, -6))
        # eyes follow the selected item
        look = 1 if (self.index % 2 == 0) else -1
        pygame.draw.rect(surf, st.WHITE, pygame.Rect(r.x + 4 + look, r.y + 5, 3, 3))
        pygame.draw.rect(surf, st.WHITE, pygame.Rect(r.right - 8 + look, r.y + 5, 3, 3))
        # antenna
        pygame.draw.rect(surf, st.WHITE, pygame.Rect(r.centerx, r.y - 4, 1, 4))
        blink = int(t * 2.4) % 6 == 0
        if blink:
            pygame.draw.rect(surf, st.WHITE, pygame.Rect(r.x + 4, r.y + 6, 4, 1))
            pygame.draw.rect(surf, st.WHITE, pygame.Rect(r.right - 8, r.y + 6, 4, 1))
        # legs
        step = math.sin(t * 8) * 2
        pygame.draw.rect(surf, st.WHITE, pygame.Rect(r.x + 3, r.bottom, 4, 3 + int(step)))
        pygame.draw.rect(surf, st.WHITE, pygame.Rect(r.right - 7, r.bottom, 4, 3 - int(step)))

    def _draw_backdrop(self, surf: pygame.Surface) -> None:
        # parallax grid of dim bricks at the edges
        t = self.t
        for i in range(0, st.INTERNAL_W, 32):
            off = int(t * 6) % 32
            pygame.draw.line(surf, (28, 28, 28), (i + off, 0), (i + off, st.INTERNAL_H))
        for j in range(0, st.INTERNAL_H, 32):
            pygame.draw.line(surf, (28, 28, 28), (0, j), (st.INTERNAL_W, j))
        # corner accents
        for (cx, cy, sx, sy) in ((4, 4, 1, 1), (st.INTERNAL_W - 5, 4, -1, 1),
                                 (4, st.INTERNAL_H - 5, 1, -1),
                                 (st.INTERNAL_W - 5, st.INTERNAL_H - 5, -1, -1)):
            pygame.draw.line(surf, st.WHITE, (cx, cy), (cx + 14 * sx, cy))
            pygame.draw.line(surf, st.WHITE, (cx, cy), (cx, cy + 14 * sy))
