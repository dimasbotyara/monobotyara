"""Sound test: preview every music theme and sound effect."""

from __future__ import annotations

from typing import List, Tuple

import pygame

from .. import audio
from ..audio import MUSIC_TRACKS, SOUND_POOLS
from ..ui import draw_text, panel
from .base import State


class JukeboxState(State):
    """Scrollable list of music tracks and SFX with instant preview."""

    def on_enter(self) -> None:
        self.items: List[Tuple[str, str]] = []   # (kind, name)
        for track in MUSIC_TRACKS:
            self.items.append(("music", track))
        for name in sorted(SOUND_POOLS):
            self.items.append(("sfx", name))
        self.index = 0
        self.scroll = 0
        self.status = "ENTER / RIGHT = PLAY   LEFT = STOP"
        # stop whatever menu loop is running so previews are audible
        audio.stop_music(fade_ms=150)

    def handle_events(self, events) -> None:
        for ev in events:
            if ev.type != pygame.KEYDOWN:
                continue
            k = ev.key
            if k in (pygame.K_ESCAPE, pygame.K_BACKSPACE):
                audio.play("back")
                audio.play_music("menu")
                self.app.pop(fade=False)
                return
            if k in (pygame.K_UP, pygame.K_w):
                self.index = max(0, self.index - 1)
                audio.play("tick", volume_scale=0.4)
            elif k in (pygame.K_DOWN, pygame.K_s):
                self.index = min(len(self.items) - 1, self.index + 1)
                audio.play("tick", volume_scale=0.4)
            elif k in (pygame.K_PAGEUP, pygame.K_PAGEDOWN):
                d = -8 if k == pygame.K_PAGEUP else 8
                self.index = max(0, min(len(self.items) - 1, self.index + d))
            elif k in (pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE,
                       pygame.K_RIGHT, pygame.K_d):
                self._preview()
            elif k in (pygame.K_LEFT, pygame.K_a):
                audio.stop_music(fade_ms=150)
                self.status = "STOPPED"

    def _preview(self) -> None:
        kind, name = self.items[self.index]
        if kind == "music":
            audio.play_music(name, loop=True, fade_ms=100)
            self.status = f"PLAYING MUSIC: {name.upper()}_THEME"
        else:
            audio.play(name, pitch_jitter=False)
            self.status = f"PLAYING SFX: {name}"

    def update(self, dt: float) -> None:
        # keep the selection visible (12 rows)
        if self.index < self.scroll:
            self.scroll = self.index
        elif self.index >= self.scroll + 12:
            self.scroll = self.index - 11

    def draw(self, surf: pygame.Surface) -> None:
        surf.fill((14, 14, 14))
        panel(surf, (60, 18, 520, 324))
        draw_text(surf, "SOUND TEST", 320, 30, 14, (255, 255, 255), "center")
        draw_text(surf, self.status, 320, 50, 7, (170, 170, 170), "center")

        y = 68
        for i in range(self.scroll, min(len(self.items), self.scroll + 12)):
            kind, name = self.items[i]
            sel = i == self.index
            col = (0, 0, 0) if sel else (235, 235, 235)
            if sel:
                pygame.draw.rect(surf, (255, 255, 255),
                                 pygame.Rect(76, y - 2, 488, 20))
            label = f"{name.upper():<28s}" + ("MUSIC" if kind == "music" else "sfx")
            draw_text(surf, label, 86, y + 1, 8, col)
            if kind == "music":
                draw_text(surf, "[theme]", 548, y + 1, 7, col, "right")
            y += 21

        draw_text(surf, "UP/DOWN SELECT    ENTER PLAY    LEFT STOP    ESC BACK",
                  320, 322, 7, (150, 150, 150), "center")
