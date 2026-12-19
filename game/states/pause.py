"""Pause overlay: resume, quick settings, restart, quit."""

from __future__ import annotations

from typing import List

import pygame

from .. import audio, fonts, settings as st
from ..ui import Button, Slider, draw_text, panel
from .base import MenuState as MenuBase


class PauseState(MenuBase):
    """Drawn on top of the frozen gameplay state."""

    def __init__(self, gameplay) -> None:
        super().__init__()
        self.gameplay = gameplay

    def on_enter(self) -> None:
        self.clear_widgets()
        cx = st.INTERNAL_W // 2
        y = 120
        self.add(Button((cx - 90, y, 180, 24), "RESUME", on_click=self._resume, style="big"))
        self.add(Button((cx - 90, y + 34, 180, 22), "RESTART LEVEL", on_click=self._restart))
        self.add(Slider((cx - 90, y + 66, 180, 16), "SFX",
                        self.app.settings.sfx_volume, on_change=self._sfx))
        self.add(Slider((cx - 90, y + 90, 180, 16), "MUSIC",
                        self.app.settings.music_volume, on_change=self._music))
        self.add(Button((cx - 90, y + 118, 180, 22), "KEY BINDINGS", on_click=self._controls))
        self.add(Button((cx - 90, y + 148, 180, 22), "QUIT TO LEVEL SELECT", on_click=self._quit))
        self.index = 0

    # -- actions -----------------------------------------------------------

    def _resume(self) -> None:
        self.gameplay.close_pause()

    def _restart(self) -> None:
        self.gameplay.close_pause()
        self.gameplay._restart_level()

    def _quit(self) -> None:
        self.app.audio.unpause_music()
        self.gameplay.quit_to_menu()

    def _controls(self) -> None:
        from .controls import ControlsState
        # keep pause open underneath by pushing the controls screen
        self.app.push(ControlsState())
        self.gameplay.paused = False
        self.gameplay.pause_state = None

    def _sfx(self, v: float) -> None:
        self.app.settings.sfx_volume = v
        self.app.audio.set_sfx_volume(v)
        self.app.settings.save()

    def _music(self, v: float) -> None:
        self.app.settings.music_volume = v
        self.app.audio.set_music_volume(v)
        self.app.settings.save()

    # -- loop --------------------------------------------------------------

    def handle_events(self, events: List[pygame.event.Event]) -> None:
        for ev in events:
            if ev.type == pygame.KEYDOWN and ev.key == pygame.K_ESCAPE:
                self._resume()
                return
        self.handle_menu_events(events)

    def on_back(self) -> None:
        self._resume()

    def update(self, dt: float) -> None:
        pass

    def draw(self, surf: pygame.Surface) -> None:
        # dim overlay
        ov = pygame.Surface((st.INTERNAL_W, st.INTERNAL_H), pygame.SRCALPHA)
        ov.fill((0, 0, 0, 170))
        surf.blit(ov, (0, 0))

        # panel
        r = pygame.Rect(st.INTERNAL_W // 2 - 130, 62, 260, 246)
        panel(surf, r, style="double")
        draw_text(surf, "PAUSED", st.INTERNAL_W // 2, 74, 16, st.WHITE, "center")
        pygame.draw.line(surf, st.WHITE, (r.x + 20, 98), (r.right - 20, 98))

        # quick stats
        gp = self.gameplay
        draw_text(surf, f"TIME  {gp.run_time:6.1f}s", r.x + 24, 284, 8, st.MID)
        draw_text(surf, f"GEMS  {gp.crystals:3d}", r.x + 24, 296, 8, st.MID)
        draw_text(surf, f"SCORE {gp.score:6d}", r.right - 100, 284, 8, st.MID)
        draw_text(surf, f"DEATH {gp.deaths:3d}", r.right - 100, 296, 8, st.MID)

        self.draw_widgets(surf)
