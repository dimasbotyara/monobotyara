"""Credits / about screen (also grants the 'credits' achievement)."""

from __future__ import annotations

import math
from typing import List

import pygame

from .. import audio, fonts, settings as st
from ..achievements import ACHIEVEMENTS
from ..ui import draw_text, draw_text_c
from .base import MenuState as MenuBase

LINES = [
    ("MONOBOTYARA", 14),
    ("", 6),
    ("A 1-BIT MONOCHROME PLATFORMER", 8),
    ("", 6),
    ("DESIGN & CODE", 8),
    ("HAND-BUILT LEVELS & SYSTEMS", 7),
    ("", 6),
    ("ART", 8),
    ("KENNEY 1-BIT PLATFORMER PACK", 7),
    ("KENNEY CURSOR PIXEL PACK", 7),
    ("KENNEY INPUT PROMPTS PIXEL", 7),
    ("ALL CC0 - KENNEY.NL", 7),
    ("", 6),
    ("AUDIO", 8),
    ("KENNEY DIGITAL AUDIO (CC0)", 7),
    ("CHIP-TUNE MUSIC GENERATED", 7),
    ("AT RUNTIME BY MUSICGEN", 7),
    ("", 6),
    ("FONTS", 8),
    ("PIXELOID - MAXI GRIFFINDOR", 7),
    ("MONOGRAM - CAROLINE JABLONSKI", 7),
    ("BORN2BSPORTY - GERHARD FLOTHOW", 7),
    ("DEPARTURE MONO - REZARE", 7),
    ("", 6),
    ("TOOLS", 8),
    ("PYTHON 3 + PYGAME", 7),
    ("", 6),
    ("SPECIAL THANKS", 8),
    ("EVERYONE WHO STILL JUMPS", 7),
    ("ON PIXELS FOR FUN", 7),
    ("", 10),
    ("THANKS FOR PLAYING!", 11),
]


class CreditsState(MenuBase):
    def on_enter(self) -> None:
        self.scroll = 0.0
        self.t = 0.0
        self.done = False
        self.clear_widgets()
        audio.play_music("victory", loop=True)

    def handle_events(self, events: List[pygame.event.Event]) -> None:
        for ev in events:
            if ev.type == pygame.KEYDOWN:
                if ev.key in (pygame.K_ESCAPE, pygame.K_RETURN, pygame.K_KP_ENTER):
                    self._exit()
                elif ev.key in (pygame.K_DOWN, pygame.K_s):
                    self.scroll += 40
                elif ev.key in (pygame.K_UP, pygame.K_w):
                    self.scroll -= 40
            elif ev.type == pygame.MOUSEWHEEL:
                self.scroll -= ev.y * 30
            elif ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
                self._exit()

    def _exit(self) -> None:
        audio.play("back")
        audio.play_music("menu")
        self.app.pop()

    def on_back(self) -> None:
        self._exit()

    def update(self, dt: float) -> None:
        self.t += dt
        # auto scroll after a beat
        if self.t > 2.0:
            self.scroll += dt * 22
        total = sum(size + 8 for _, size in LINES)
        if self.scroll > total and not self.done:
            self.done = True
            self.app.check_achievement("credits")

    def draw(self, surf: pygame.Surface) -> None:
        surf.fill(st.BLACK)
        # starfield
        for i in range(60):
            x = (i * 131 + int(self.t * (4 + i % 4))) % st.INTERNAL_W
            y = (i * 77) % st.INTERNAL_H
            c = 60 + (i % 4) * 40
            pygame.draw.rect(surf, (c, c, c), pygame.Rect(x, y, 1 + (i % 2), 1 + (i % 2)))

        old_clip = surf.get_clip()
        surf.set_clip(pygame.Rect(0, 0, st.INTERNAL_W, st.INTERNAL_H))
        y = st.INTERNAL_H - self.scroll
        for text, size in LINES:
            if text:
                color = st.WHITE if size >= 10 else ((200, 200, 200) if size >= 8 else (130, 130, 130))
                if size >= 10:
                    color = tuple(int(180 + 75 * (1 + math.sin(self.t * 3)) / 2) for _ in range(3))
                    color = (255, 255, 255)
                draw_text_c(surf, text, st.INTERNAL_W // 2, int(y), size, color)
            y += size + 8

        surf.set_clip(old_clip)

        # header / footer frames
        pygame.draw.rect(surf, st.BLACK, pygame.Rect(0, 0, st.INTERNAL_W, 26))
        pygame.draw.line(surf, st.WHITE, (0, 26), (st.INTERNAL_W, 26))
        draw_text(surf, "CREDITS", 12, 8, 10, st.WHITE)
        draw_text(surf, "ESC = BACK", st.INTERNAL_W - 12, 9, 7, st.MID, "right")

        pygame.draw.rect(surf, st.BLACK, pygame.Rect(0, st.INTERNAL_H - 20, st.INTERNAL_W, 20))
        pygame.draw.line(surf, st.WHITE, (0, st.INTERNAL_H - 20),
                         (st.INTERNAL_W, st.INTERNAL_H - 20))
        hint = "THANKS FOR PLAYING - EVERY ACHIEVEMENT: " + str(len(ACHIEVEMENTS))
        draw_text(surf, hint, st.INTERNAL_W // 2, st.INTERNAL_H - 14, 6,
                  (110, 110, 110), "center")
