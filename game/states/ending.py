"""Ending — the epilogue shown after the last level of the campaign."""

from __future__ import annotations

from typing import List

import pygame

from .. import audio, fonts, settings as st
from ..ui import draw_text, draw_text_c
from .base import State


class EndingState(State):
    """Epilogue: slow reveal of the final lines, then the credits."""

    LINES: List[str] = [
        "THE HEART GOES QUIET.",
        "",
        "The Warden's light gutters out",
        "and for the first time the machine",
        "has nothing left to say.",
        "",
        "You climb the last stair in silence,",
        "pocket the two great crystals,",
        "and step back out into the gray.",
        "",
        "MONOBOTYARA IS CLEAR.",
    ]

    def on_enter(self) -> None:
        self.t = 0.0
        app = self.app
        self.stars = app.progress.total_stars()
        self.max_stars = max(1, app.progress.total_levels * 3)
        self.levels = app.progress.completed_count()
        self.deaths = app.stats.deaths
        self.secrets = app.stats.secrets_found
        self.crystals = app.stats.crystals_collected
        app.check_achievement("all_levels")
        audio.play_music("victory", loop=False)

    def handle_events(self, events) -> None:
        for ev in events:
            if ev.type == pygame.KEYDOWN and ev.key in (
                    pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE,
                    pygame.K_ESCAPE):
                self._credits()

    def _credits(self) -> None:
        audio.play("confirm")
        from .credits import CreditsState
        self.app.replace(CreditsState(), mode="fade")

    def update(self, dt: float) -> None:
        self.t += dt

    def draw(self, surf: pygame.Surface) -> None:
        surf.fill(st.BLACK)

        # drifting dust
        for i in range(40):
            x = (i * 97 + int(self.t * (8 + i % 5))) % st.INTERNAL_W
            y = (i * 53 + int(self.t * 4)) % st.INTERNAL_H
            c = 40 + (i * 17) % 50
            surf.fill((c, c, c), (x, y, 1, 1))

        # lines reveal one by one
        revealed = int(self.t / 0.9)
        y = 58
        for i, line in enumerate(self.LINES):
            if i > revealed:
                break
            size = 9 if i == 0 else 7
            col = st.WHITE if i == 0 else (190, 190, 190)
            if line:
                draw_text_c(surf, line, st.INTERNAL_W // 2, y, size, col)
                y += 14 if i == 0 else 11
            else:
                y += 6

        # stats block once the story is out
        if revealed >= len(self.LINES):
            y += 6
            draw_text_c(surf,
                        f"STARS {self.stars}/{self.max_stars}   "
                        f"LEVELS {self.levels}   "
                        f"SECRETS {self.secrets}   "
                        f"DEATHS {self.deaths}",
                        st.INTERNAL_W // 2, y, 7, (150, 150, 150))
            y += 14
            draw_text_c(surf, f"CRYSTALS COLLECTED {self.crystals}",
                        st.INTERNAL_W // 2, y, 7, (150, 150, 150))
            if int(self.t * 2.2) % 2 == 0:
                draw_text_c(surf, "ENTER = CREDITS", st.INTERNAL_W // 2,
                            st.INTERNAL_H - 26, 7, st.WHITE)

        # thin frame
        pygame.draw.rect(surf, (70, 70, 70),
                         pygame.Rect(10, 10, st.INTERNAL_W - 20,
                                     st.INTERNAL_H - 20), 1)
