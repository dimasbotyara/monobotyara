"""Shared entity behaviour: physics helpers, animation clock, drawing."""

from __future__ import annotations

import math
from typing import List, Optional, Tuple

import pygame

from .. import settings as st

TILE = st.TILE


class Entity:
    """Generic rect-based entity with gravity & tile collision helpers."""

    def __init__(self, x: float, y: float, w: int, h: int) -> None:
        self.rect = pygame.Rect(int(x), int(y), w, h)
        self.vx: float = 0.0
        self.vy: float = 0.0
        self.on_ground: bool = False
        self.on_wall: int = 0            # -1 wall on left, 1 on right
        self.facing: int = 1
        self.anim_t: float = 0.0
        self.dead: bool = False
        self.gravity_enabled: bool = True
        self.mass: float = 1.0

    # -- helpers -----------------------------------------------------------

    @property
    def cx(self) -> float:
        return self.rect.centerx

    @property
    def cy(self) -> float:
        return self.rect.centery

    def center(self) -> Tuple[float, float]:
        return (self.rect.centerx, self.rect.centery)

    def kill(self) -> None:
        self.dead = True

    # -- physics -----------------------------------------------------------

    def apply_gravity(self, dt: float, gravity: float = st.GRAVITY,
                      max_fall: float = st.MAX_FALL) -> None:
        if not self.gravity_enabled:
            return
        self.vy = min(self.vy + gravity * dt, max_fall)

    def move_and_collide(self, dt: float, level, extra_solids: Optional[List[pygame.Rect]] = None) -> None:
        """Axis-separated movement against the static tilemap + extra rects."""
        solids = level.solid_rects_near(self.rect)
        if extra_solids:
            solids = solids + extra_solids

        # --- X axis ---
        self.rect.x += int(round(self.vx * dt))
        self.on_wall = 0
        for s in solids:
            if self.rect.colliderect(s):
                if self.vx > 0:
                    self.rect.right = s.left
                    self.on_wall = 1
                elif self.vx < 0:
                    self.rect.left = s.right
                    self.on_wall = -1
                self.vx = 0.0

        # --- Y axis ---
        self.rect.y += int(round(self.vy * dt))
        was_ground = self.on_ground
        self.on_ground = False
        for s in solids:
            if self.rect.colliderect(s):
                if self.vy > 0:
                    self.rect.bottom = s.top
                    self.on_ground = True
                elif self.vy < 0:
                    self.rect.top = s.bottom
                self.vy = 0.0
        self._just_landed = self.on_ground and not was_ground

    def move_x_only(self, dt: float, level, extra_solids: Optional[List[pygame.Rect]] = None) -> None:
        solids = level.solid_rects_near(self.rect)
        if extra_solids:
            solids = solids + extra_solids
        self.rect.x += int(round(self.vx * dt))
        self.on_wall = 0
        for s in solids:
            if self.rect.colliderect(s):
                if self.vx > 0:
                    self.rect.right = s.left
                    self.on_wall = 1
                elif self.vx < 0:
                    self.rect.left = s.right
                    self.on_wall = -1
                self.vx = 0.0

    def move_y_only(self, dt: float, level, extra_solids: Optional[List[pygame.Rect]] = None) -> None:
        solids = level.solid_rects_near(self.rect)
        if extra_solids:
            solids = solids + extra_solids
        self.rect.y += int(round(self.vy * dt))
        was_ground = self.on_ground
        self.on_ground = False
        for s in solids:
            if self.rect.colliderect(s):
                if self.vy > 0:
                    self.rect.bottom = s.top
                    self.on_ground = True
                elif self.vy < 0:
                    self.rect.top = s.bottom
                self.vy = 0.0
        self._just_landed = self.on_ground and not was_ground

    # -- hooks -------------------------------------------------------------

    def update(self, dt: float, ctx) -> None:  # pragma: no cover - interface
        self.anim_t += dt

    def draw(self, surf: pygame.Surface, ctx) -> None:  # pragma: no cover
        pass

    # -- collision queries --------------------------------------------------

    def overlaps(self, other: pygame.Rect) -> bool:
        return self.rect.colliderect(other)

    def stomped_by(self, player) -> bool:
        """True when the player is falling onto this entity's top."""
        return (player.vy > 0 and
                player.rect.bottom - player.vy * 0.05 <= self.rect.top + 6 and
                player.rect.right > self.rect.left + 2 and
                player.rect.left < self.rect.right - 2)

    def touch_side_of(self, player) -> bool:
        return (player.rect.bottom > self.rect.top + 4 and
                player.rect.top < self.rect.bottom - 4)
