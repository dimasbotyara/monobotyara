"""Level complete results: time, crystals, stars, achievements, next level."""

from __future__ import annotations

import math
from typing import List

import pygame

from .. import audio, fonts, settings as st
from ..ui import Button, draw_text, panel
from .base import MenuState as MenuBase


class ResultsState(MenuBase):
    def __init__(self, *, level_no: int, time_s: float, crystals: int,
                 total_crystals: int, deaths: int, secret: bool, score: int) -> None:
        super().__init__()
        self.level_no = level_no
        self.time_s = time_s
        self.crystals = crystals
        self.total_crystals = total_crystals
        self.deaths = deaths
        self.secret = secret
        self.score = score

    def on_enter(self) -> None:
        app = self.app
        # record progress
        from .. import levels as lv
        meta = lv.meta_for(self.level_no)
        app.progress.complete_level(
            self.level_no,
            time_s=self.time_s,
            crystals=self.crystals,
            total_crystals=self.total_crystals,
            deaths=self.deaths,
            secret=self.secret,
            time_par=meta.par_time,
        )
        # Show the stars earned on *this* run, not the best-ever record.
        self.stars_earned = app.progress.stars_for_run(
            time_s=self.time_s,
            crystals=self.crystals,
            total_crystals=self.total_crystals,
            deaths=self.deaths,
            time_par=meta.par_time,
        )
        app.stats.add("levels_completed")
        if self.crystals >= self.total_crystals and self.total_crystals > 0:
            app.check_achievement("all_crystals_1")
        if self.time_s <= meta.par_time:
            app.check_achievement("speedrun")
        if self.deaths == 0:
            app.check_achievement("no_death")
        if self.crystals == 0:
            app.check_achievement("no_gem_finish")
        app.save_all()

        # achievements fired by the poll loop next frame anyway; check a few now
        app.check_achievement("first_steps")

        self.t = 0.0
        self.shown_stars = 0
        self.star_t = 0.0
        self.rewards_done = False

        self.clear_widgets()
        cx = st.INTERNAL_W // 2
        y = 268
        last = self.level_no >= app.progress.total_levels
        if last:
            self.add(Button((cx - 150, y, 140, 24), "THE END  >", on_click=self._ending,
                            style="normal"))
            self.add(Button((cx + 10, y, 140, 24), "CREDITS", on_click=self._credits))
        else:
            self.add(Button((cx - 150, y, 140, 24), "REPLAY", on_click=self._replay))
            self.add(Button((cx + 10, y, 140, 24), "NEXT LEVEL  >",
                            on_click=self._next, style="normal"))
        self.add(Button((cx - 70, y + 34, 140, 22), "LEVEL SELECT", on_click=self._levels))
        self.index = 0

        audio.play_music("victory", loop=False)

    # -- actions -----------------------------------------------------------

    def _next(self) -> None:
        audio.play("confirm")
        from .gameplay import GameplayState
        self.app.replace(GameplayState(self.level_no + 1), mode="pixel")

    def _replay(self) -> None:
        audio.play("confirm")
        from .gameplay import GameplayState
        self.app.replace(GameplayState(self.level_no), mode="fade")

    def _levels(self) -> None:
        audio.play("back")
        from .levelselect import LevelSelectState
        self.app.replace(LevelSelectState())

    def _credits(self) -> None:
        from .credits import CreditsState
        self.app.replace(CreditsState())

    def _ending(self) -> None:
        audio.play("confirm")
        from .ending import EndingState
        self.app.replace(EndingState(), mode="fade")

    def handle_events(self, events: List[pygame.event.Event]) -> None:
        self.handle_menu_events(events)

    def update(self, dt: float) -> None:
        self.t += dt
        # star reveal cadence
        if self.t > 0.7 and self.shown_stars < self.stars_earned:
            self.star_t -= dt
            if self.star_t <= 0:
                self.shown_stars += 1
                self.star_t = 0.45
                audio.play("checkpoint", volume_scale=0.8)
                if self.app.settings.screen_shake:
                    pass

    def draw(self, surf: pygame.Surface) -> None:
        surf.fill(st.BLACK)
        # confetti
        for i in range(40):
            x = (i * 97 + int(self.t * (30 + i % 5 * 12))) % st.INTERNAL_W
            y = (i * 53 + int(self.t * (46 + i % 7 * 9))) % st.INTERNAL_H
            if i % 3 == 0:
                pygame.draw.rect(surf, (120, 120, 120), pygame.Rect(x, y, 2, 2))

        draw_text(surf, "LEVEL CLEAR!", st.INTERNAL_W // 2, 24, 20, st.WHITE, "center")
        draw_text(surf, f"{self.level_no:02d} - {self._meta_name()}",
                  st.INTERNAL_W // 2, 52, 9, st.MID, "center")

        # stars row
        cy = 106
        for s in range(3):
            cx = st.INTERNAL_W // 2 + (s - 1) * 56
            earned = s < self.shown_stars
            size = 20 if earned else 16
            self._star(surf, cx, cy, size, earned, pulse=(s == self.shown_stars - 1))

        # stats panel
        r = pygame.Rect(st.INTERNAL_W // 2 - 130, 140, 260, 112)
        panel(surf, r, style="double")
        rows = [
            ("TIME", f"{self.time_s:7.1f}s"),
            ("PAR", f"{self._par():7.1f}s"),
            ("CRYSTALS", f"{self.crystals:3d} / {self.total_crystals:3d}"),
            ("DEATHS", f"{self.deaths:7d}"),
            ("SECRET", "FOUND" if self.secret else "--"),
            ("SCORE", f"{self.score:7d}"),
        ]
        y = r.y + 10
        for label, val in rows:
            draw_text(surf, label, r.x + 16, y, 8, st.MID)
            draw_text(surf, val, r.right - 16, y, 9, st.WHITE, "right")
            y += 16

        self.draw_widgets(surf)

        # next level hint
        if self.t > 1.2 and int(self.t * 2) % 2 == 0:
            draw_text(surf, "ENTER = CONTINUE", st.INTERNAL_W // 2, st.INTERNAL_H - 14,
                      7, (120, 120, 120), "center")

    def _meta_name(self):
        from .. import levels as lv
        return lv.meta_for(self.level_no).name.upper()

    def _par(self) -> float:
        from .. import levels as lv
        return lv.meta_for(self.level_no).par_time

    def _star(self, surf, cx, cy, size, earned, pulse=False) -> None:
        pts = []
        for k in range(10):
            ang = -math.pi / 2 + k * math.pi / 5
            rad = size if k % 2 == 0 else size * 0.45
            pts.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
        if earned:
            pygame.draw.polygon(surf, (255, 255, 255), pts)
            pygame.draw.polygon(surf, (255, 255, 255), pts, 1)
            if pulse:
                r = size + 6 + int(math.sin(self.t * 10) * 3)
                ring = [(cx + math.cos(-math.pi / 2 + k * math.tau / 8) * r,
                         cy + math.sin(-math.pi / 2 + k * math.tau / 8) * r)
                        for k in range(8)]
                pygame.draw.lines(surf, (255, 255, 255), True, ring, 1)
        else:
            pygame.draw.polygon(surf, (70, 70, 70), pts, 1)
