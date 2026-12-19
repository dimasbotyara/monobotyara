"""Interactive hazards & machinery: moving platforms, fall blocks, doors, wind."""

from __future__ import annotations

import math
import random

import pygame

from .. import settings as st
from ..assets import T, get_store
from .base import Entity

TILE = st.TILE


class MovingPlatform(Entity):
    """Platform that slides between two points; the player rides it."""

    def __init__(self, x: float, y: float, axis: str = "h",
                 range_tiles: int = 3, speed: float = 46.0,
                 wait: float = 0.4) -> None:
        super().__init__(x, y, TILE * 2, 7)
        self.gravity_enabled = False
        self.axis = axis
        self.range = range_tiles * TILE
        self.origin_x = x
        self.origin_y = y
        self.speed = speed
        self.wait = wait
        self.phase = random.uniform(0, 1.0)
        self.t = self.phase * (self.range / max(1, speed)) * 2
        self.prev_x = x
        self.prev_y = y
        self.delta_x = 0.0
        self.delta_y = 0.0

    def update(self, dt: float, ctx) -> None:
        self.prev_x, self.prev_y = self.rect.x, self.rect.y
        if self.range <= 0:
            return
        self.t += dt
        cycle = (self.range / max(1.0, self.speed)) * 2 + self.wait * 2
        u = (self.t % cycle) / cycle  # 0..1
        # smooth ping-pong with eased ends (cosine) — holds at the extremes
        k = 0.5 - 0.5 * math.cos(math.tau * u)

        if self.axis == "h":
            self.rect.x = int(self.origin_x + k * self.range)
        else:
            self.rect.y = int(self.origin_y - k * self.range)

        self.delta_x = self.rect.x - self.prev_x
        self.delta_y = self.rect.y - self.prev_y

        # carry the player
        player = ctx.player
        if self.delta_x or self.delta_y:
            above = pygame.Rect(self.rect.x, self.rect.top - 4, self.rect.w, 6)
            if player.rect.colliderect(above) and player.vy >= 0:
                player.rect.x += int(self.delta_x)
                if self.delta_y > 0:
                    player.rect.y += int(self.delta_y)
                    player.on_ground = True
                else:
                    # platform rising into the player pushes them up
                    overlap = player.rect.bottom - self.rect.top
                    if 0 < overlap < 8:
                        player.rect.bottom = self.rect.top
                        player.vy = 0

    @property
    def solid_rect(self) -> pygame.Rect:
        return pygame.Rect(self.rect.x, self.rect.y - 1, self.rect.w, self.rect.h + 1)

    def draw(self, surf: pygame.Surface, ctx) -> None:
        store = get_store()
        # top surface uses the verified plank tile, body is a solid strip
        idx = T["ground_top"][0]
        top = store.tile(idx)
        surf.blit(top, (self.rect.x, self.rect.y - 9))
        pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(self.rect.x, self.rect.y, self.rect.w, 3))
        pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(self.rect.x + 2, self.rect.bottom - 2,
                                                            self.rect.w - 4, 2))
        # end caps
        pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(self.rect.x, self.rect.y, 2, self.rect.h))
        pygame.draw.rect(surf, (255, 255, 255),
                         pygame.Rect(self.rect.right - 2, self.rect.y, 2, self.rect.h))


class FallingBlock(Entity):
    """Shakes briefly when the player approaches, then drops and respawns."""

    def __init__(self, x: float, y: float) -> None:
        super().__init__(x, y, TILE, TILE)
        self.state = "idle"        # idle | shake | fall | waiting
        self.timer = 0.0
        self.home = (x, y)
        self.shake_px = 0

    def update(self, dt: float, ctx) -> None:
        if self.state == "idle":
            player = ctx.player
            d = abs(player.cx - self.cx) + abs(player.cy - self.cy)
            if d < 74 and (abs(player.cx - self.cx) < 30 or player.rect.bottom > self.rect.top - 8):
                self.state = "shake"
                self.timer = 0.55
                ctx.audio.play("tick", volume_scale=0.5)
        elif self.state == "shake":
            self.timer -= dt
            self.shake_px = random.choice([-1, 0, 1])
            if self.timer <= 0:
                self.state = "fall"
                self.vy = 0.0
                self.shake_px = 0
        elif self.state == "fall":
            self.vy = min(self.vy + st.GRAVITY * dt, st.MAX_FALL)
            self.rect.y += int(self.vy * dt)
            # smash
            for r in ctx.level.solid_rects_near(self.rect, margin=2):
                if self.rect.colliderect(r) and self.vy > 0:
                    self.rect.bottom = r.top
                    self.state = "waiting"
                    self.timer = 1.6
                    ctx.audio.play("boom", volume_scale=0.6)
                    ctx.particles.dust(self.cx, self.rect.bottom, 8)
                    if ctx.settings.screen_shake:
                        ctx.camera.shake(3.0, 0.18)
                    break
            # hurts the player on the way down (side/top contact)
            player = ctx.player
            if self.vy > 60 and self.rect.colliderect(player.rect):
                if player.rect.bottom - self.vy * dt <= self.rect.top + 4:
                    player.rect.bottom = self.rect.top
                    player.vy = 0
                    player.on_ground = True
                else:
                    player.hurt(ctx, 1, source_x=self.cx)
            if self.rect.top > ctx.level.world_h + 48:
                self.state = "waiting"
                self.timer = 1.2
        elif self.state == "waiting":
            self.timer -= dt
            if self.timer <= 0:
                self.rect.topleft = (int(self.home[0]), int(self.home[1]))
                self.vx = self.vy = 0.0
                self.state = "idle"

    def draw(self, surf: pygame.Surface, ctx) -> None:
        store = get_store()
        off = self.shake_px
        idx = T["crate"][2]
        surf.blit(store.tile(idx), (self.rect.x + off, self.rect.y))
        if self.state == "shake":
            # warning ticks
            if int(self.timer * 20) % 2 == 0:
                pygame.draw.rect(surf, (255, 255, 255),
                                 pygame.Rect(self.rect.x + 5, self.rect.y - 4, 2, 2))

    @property
    def solid(self) -> bool:
        return self.state in ("idle", "shake")


class Door(Entity):
    """Big shutter that opens when the level's switches are activated."""

    def __init__(self, x: float, y: float, height_tiles: int = 2) -> None:
        super().__init__(x, y, TILE, TILE * height_tiles)
        self.gravity_enabled = False
        self.open = False
        self.open_amount = 0.0     # 0 closed .. 1 open

    def update(self, dt: float, ctx) -> None:
        want = ctx.doors_open
        if want != self.open:
            self.open = want
            if want:
                ctx.audio.play("door")
        target = 1.0 if self.open else 0.0
        self.open_amount += (target - self.open_amount) * min(1.0, dt * 6)
        if self.open_amount > 0.85:
            self._passable = True
        else:
            self._passable = False

    @property
    def passable(self) -> bool:
        return getattr(self, "_passable", False)

    @property
    def solid_rect(self) -> pygame.Rect:
        if self.passable:
            return pygame.Rect(0, 0, 0, 0)
        return self.rect

    def draw(self, surf: pygame.Surface, ctx) -> None:
        store = get_store()
        img = store.tile(T["door"])
        # slide the door up into the ceiling when open
        slide = int(self.open_amount * (self.rect.h + 4))
        rect = self.rect.move(0, -slide)
        # draw frame always
        pygame.draw.rect(surf, (255, 255, 255), self.rect.inflate(2, 2), 1)
        if rect.bottom > self.rect.top:
            clipped = surf.get_clip()
            surf.set_clip(pygame.Rect(self.rect.x - 1, self.rect.y - 40,
                                      self.rect.w + 2, self.rect.h + 40))
            surf.blit(img, rect)
            surf.set_clip(clipped)
        # open indicator
        if not self.open:
            pygame.draw.rect(surf, (255, 255, 255),
                             pygame.Rect(self.rect.centerx - 1, self.rect.centery - 1, 3, 3))


class WindZone(Entity):
    """Horizontal wind corridor (pushes the player)."""

    def __init__(self, x: float, y: float, w_tiles: int, h_tiles: int,
                 direction: int = 1, force: float = 420.0) -> None:
        super().__init__(x, y, w_tiles * TILE, h_tiles * TILE)
        self.gravity_enabled = False
        self.direction = direction
        self.force = force

    def update(self, dt: float, ctx) -> None:
        player = ctx.player
        if self.rect.colliderect(player.rect):
            player.vx += self.direction * self.force * dt
            if abs(player.vx) > st.PLAYER_MAX_SPEED * 1.6:
                player.vx = st.PLAYER_MAX_SPEED * 1.6 * (1 if player.vx > 0 else -1)
            # visual wind streaks
            if int(self.anim_t * 30) % 3 == 0:
                ctx.particles.trail(
                    self.rect.x + random.randrange(0, self.rect.w),
                    self.rect.y + random.randrange(0, self.rect.h),
                    vx=self.direction * 300,
                )
        self.anim_t += dt

    def draw(self, surf: pygame.Surface, ctx) -> None:
        # dashed flow lines
        t = self.anim_t * 40 * self.direction
        for row in range(1, self.rect.h // 8):
            y = self.rect.y + row * 8
            for col in range(0, self.rect.w, 16):
                x = self.rect.x + int(col + t) % max(1, self.rect.w)
                if x < self.rect.right - 6:
                    pygame.draw.rect(surf, (70, 70, 70), pygame.Rect(x, y, 6, 1))
