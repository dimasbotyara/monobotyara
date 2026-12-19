"""Boot splash & title sequence."""

from __future__ import annotations

import math
from typing import List

import pygame

from .. import audio, fonts, settings as st
from ..ui import draw_text, draw_text_c
from .base import State


class SplashState(State):
    """Kenney credit -> title card -> main menu."""

    def on_enter(self) -> None:
        self.t = 0.0
        self.phase = 0            # 0 credit, 1 title, 2 done
        self.title_t = 0.0
        self.stars = [
            (hash((i, 3)) % st.INTERNAL_W, hash((i, 9)) % st.INTERNAL_H,
             1 + (i % 3)) for i in range(70)
        ]
        audio.play_music("menu")

    def handle_events(self, events: List[pygame.event.Event]) -> None:
        for ev in events:
            if ev.type == pygame.KEYDOWN or (ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1):
                if self.phase == 0:
                    self.t = 1.7
                elif self.phase == 1:
                    self.title_t = max(self.title_t, 1.4)
                else:
                    self._go_menu()

    def _go_menu(self) -> None:
        from .menu import MenuState as MainMenu
        self.app.replace(MainMenu())

    def update(self, dt: float) -> None:
        if self.phase == 0:
            self.t += dt
            if self.t > 2.0:
                self.phase = 1
                audio.play("door", volume_scale=0.6)
        elif self.phase == 1:
            self.title_t += dt
            if self.title_t > 2.6:
                self.phase = 2
                self._go_menu()

    def draw(self, surf: pygame.Surface) -> None:
        surf.fill(st.BLACK)
        if self.phase == 0:
            k = min(1.0, self.t / 0.6) * min(1.0, max(0.0, (1.9 - self.t) / 0.4))
            a = int(255 * max(0.0, min(1.0, k)))
            self._credit(surf, a)
        else:
            self._title(surf, self.title_t)

    def _credit(self, surf: pygame.Surface, alpha: int) -> None:
        col = (alpha, alpha, alpha)
        draw_text_c(surf, "ART & AUDIO", st.INTERNAL_W // 2, 140, 8, (alpha // 2, alpha // 2, alpha // 2))
        draw_text_c(surf, "KENNEY.NL", st.INTERNAL_W // 2, 156, 14, col)
        draw_text_c(surf, '1-BIT PLATFORMER PACK - CC0', st.INTERNAL_W // 2, 180, 7,
                    (alpha // 2, alpha // 2, alpha // 2))

    def _title(self, surf: pygame.Surface, t: float) -> None:
        # starfield drift
        for (sx, sy, sz) in self.stars:
            x = (sx - int(t * 12 * sz)) % st.INTERNAL_W
            y = sy
            c = 120 + sz * 40
            pygame.draw.rect(surf, (c, c, c), pygame.Rect(x, y, sz, sz))

        # logo: big letters drop in one by one
        title = "MONOBOTYARA"
        total_w = sum(fonts.get_book().size(ch, 26)[0] for ch in title)
        x = (st.INTERNAL_W - total_w) // 2
        for i, ch in enumerate(title):
            delay = i * 0.07
            k = max(0.0, min(1.0, (t - delay) / 0.45))
            if k <= 0:
                continue
            ease = 1 - (1 - k) ** 3
            img = fonts.render(ch, 26, st.WHITE)
            y = int(-40 + (120 + 40) * ease)
            surf.blit(img, (x, y))
            # underline shadow while dropping
            if k < 1:
                pygame.draw.rect(surf, (90, 90, 90),
                                 pygame.Rect(x, y + 26, img.get_width(), 2))
            x += img.get_width()

        # subtitle blink
        if t > 1.0 and int(t * 3) % 2 == 0:
            draw_text_c(surf, st.GAME_SUBTITLE, st.INTERNAL_W // 2, 158, 9, st.MID)

        if t > 1.5:
            prompt = "PRESS ANY KEY" if int(t * 2.5) % 2 == 0 else ""
            draw_text_c(surf, prompt, st.INTERNAL_W // 2, 300, 9, st.WHITE)

        draw_text_c(surf, "A MONOCHROME ADVENTURE", st.INTERNAL_W // 2, 260, 7, st.MID)
