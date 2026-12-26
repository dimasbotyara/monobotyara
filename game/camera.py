"""Game camera: dead-zone follow, level bounds, screen shake, transitions."""

from __future__ import annotations

import math
import random
from typing import Optional, Tuple

import pygame

from . import settings as st


class Camera:
    def __init__(self, view_w: int = st.INTERNAL_W, view_h: int = st.INTERNAL_H) -> None:
        self.view_w = view_w
        self.view_h = view_h
        self.x: float = 0.0
        self.y: float = 0.0
        self.bounds_w: int = view_w
        self.bounds_h: int = view_h
        self.smooth: bool = True

        # dead zone (screen rect the target may move inside of)
        self.dead_w = 64
        self.dead_h = 40

        # screen shake
        self._shake_time: float = 0.0
        self._shake_power: float = 0.0
        self._shake_seed: int = 0

        # look-ahead when running
        self._lookahead: float = 0.0
        self._lookahead_target: float = 0.0

        self.offset_x: float = 0.0   # transient offset (transitions)
        self.offset_y: float = 0.0

    # -- configuration -----------------------------------------------------

    def set_bounds(self, w: int, h: int) -> None:
        self.bounds_w = max(w, self.view_w)
        self.bounds_h = max(h, self.view_h)

    def snap_to(self, x: float, y: float) -> None:
        """Center on world point instantly (level start / respawn)."""
        self.x = x - self.view_w / 2
        self.y = y - self.view_h / 2
        self._clamp()
        self._lookahead = 0.0
        self._lookahead_target = 0.0

    # -- shake -------------------------------------------------------------

    def shake(self, power: float = 4.0, duration: float = 0.25) -> None:
        self._shake_power = max(self._shake_power, power)
        self._shake_time = max(self._shake_time, duration)
        self._shake_seed = random.randrange(1 << 30)

    # -- update ------------------------------------------------------------

    def update(self, dt: float, target: Optional[Tuple[float, float]] = None,
               facing: int = 0) -> None:
        if target is not None:
            tx, ty = target
            # look-ahead in movement direction
            self._lookahead_target = facing * 26.0
            self._lookahead += (self._lookahead_target - self._lookahead) * min(1.0, dt * 5.0)

            desired_x = tx + self._lookahead - self.view_w / 2
            desired_y = ty - self.view_h / 2 - 10

            if self.smooth:
                # Dead-zone follow: the camera only moves once the target
                # leaves the central zone of the screen. The look-ahead offset
                # is applied to the target so the camera leads in the
                # movement direction (it was previously computed but ignored
                # in this mode).
                tx_la = tx + self._lookahead
                center_x = self.view_w / 2
                screen_tx = tx_la - self.x
                if screen_tx < center_x - self.dead_w:
                    desired_x = tx_la - (center_x - self.dead_w)
                elif screen_tx > center_x + self.dead_w:
                    desired_x = tx_la - (center_x + self.dead_w)
                else:
                    desired_x = self.x

                center_y = self.view_h / 2
                screen_ty = ty - self.y
                if screen_ty < center_y - self.dead_h:
                    desired_y = ty - (center_y - self.dead_h)
                elif screen_ty > center_y + self.dead_h:
                    desired_y = ty - (center_y + self.dead_h)
                else:
                    desired_y = self.y

                k = 1.0 - math.exp(-12.0 * dt)
                self.x += (desired_x - self.x) * k
                self.y += (desired_y - self.y) * k
            else:
                self.x = desired_x
                self.y = desired_y

        # shake decay
        if self._shake_time > 0:
            self._shake_time -= dt
            if self._shake_time <= 0:
                self._shake_time = 0.0
                self._shake_power = 0.0

        self._clamp()

    def _clamp(self) -> None:
        if self.bounds_w <= self.view_w:
            self.x = (self.bounds_w - self.view_w) / 2
        else:
            self.x = max(0.0, min(self.x, self.bounds_w - self.view_w))
        if self.bounds_h <= self.view_h:
            self.y = (self.bounds_h - self.view_h) / 2
        else:
            self.y = max(0.0, min(self.y, self.bounds_h - self.view_h))

    # -- coordinate transforms --------------------------------------------

    @property
    def shake_offset(self) -> Tuple[float, float]:
        if self._shake_time <= 0:
            return (0.0, 0.0)
        rnd = random.Random(self._shake_seed + int(self._shake_time * 1000))
        amt = self._shake_power * (self._shake_time / max(0.001, self._shake_time + 0.18))
        return (rnd.uniform(-amt, amt), rnd.uniform(-amt, amt))

    @property
    def render_x(self) -> float:
        sx, _ = self.shake_offset
        return self.x + sx + self.offset_x

    @property
    def render_y(self) -> float:
        _, sy = self.shake_offset
        return self.y + sy + self.offset_y

    def world_to_screen(self, wx: float, wy: float) -> Tuple[float, float]:
        return (wx - self.render_x, wy - self.render_y)

    def screen_to_world(self, sx: float, sy: float) -> Tuple[float, float]:
        return (sx + self.render_x, sy + self.render_y)

    def visible_rect(self, margin: int = 32) -> pygame.Rect:
        return pygame.Rect(
            int(self.render_x) - margin,
            int(self.render_y) - margin,
            self.view_w + margin * 2,
            self.view_h + margin * 2,
        )
