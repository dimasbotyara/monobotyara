"""Enemy roster.

* Bug     — patrols a platform, turns at ledges & walls
* Hopper  — waits, then hops toward the player
* Ghost   — floats on a sine wave, drifts toward the player when near
* Spinner — gear orbiting an anchor point (hazard on contact)
* Turret  — static, fires pellets when the player lines up
"""

from __future__ import annotations

import math
import random
from typing import List, Optional

import pygame

from .. import settings as st
from ..assets import get_store
from .base import Entity
from .triggers import Projectile

TILE = st.TILE



# Animated walk-cycle tile indices per bug variant.
BUG_FRAMES = {
    "bug_a": [240, 241, 242, 243, 244, 245],
    "bug_b": [260, 261, 262, 263, 264, 265],
    "bug_c": [280, 281, 282, 283, 284, 285],
}

class Enemy(Entity):
    """Common enemy contract: touch hurts, stomp kills (unless flagged)."""

    def __init__(self, x: float, y: float, w: int, h: int) -> None:
        super().__init__(x, y, w, h)
        self.touch_damage: int = 1
        self.stompable: bool = True
        self.score: int = 100
        self.patrol_speed: float = 40.0
        self.turn_timer: float = 0.0
        self.hurt_flash: float = 0.0

    def on_stomp(self, ctx) -> None:
        ctx.audio.play("stomp")
        ctx.particles.poof(self.cx, self.cy, 12)
        ctx.stats.add("enemies_stomped")
        ctx.add_score(self.score, self.cx, self.rect.top)
        self.kill()

    def on_touch(self, ctx, player) -> None:
        player.hurt(ctx, self.touch_damage, source_x=self.cx)

    def handle_player(self, ctx, player) -> None:
        if self.dead or player.dead_flag():
            return
        if not self.rect.colliderect(player.rect):
            return
        if self.stompable and player.stomped_by(self) and player.vy > 40:
            self.on_stomp(ctx)
            player.vy = st.ENEMY_STOMP_BOUNCE
            player.jumps_left = max(player.jumps_left, 1 if player.has_double_jump else 0)
            return
        if player.dash_time > 0 and self.stompable:
            # dash kills too — feels great
            self.on_stomp(ctx)
            ctx.stats.add("dash_kills")
            ctx.particles.sparks(self.cx, self.cy, 10)
            return
        if self.touch_side_of(player):
            self.on_touch(ctx, player)

    # patrol helper shared by grounded enemies
    def _patrol(self, dt: float, ctx, speed: Optional[float] = None) -> None:
        speed = speed if speed is not None else self.patrol_speed
        self.vx = self.facing * speed
        self.apply_gravity(dt)
        self.move_and_collide(dt, ctx.level, ctx.dynamic_solids())
        if self.on_wall != 0:
            self.facing = -self.on_wall
        elif self.on_ground:
            # ledge detection: probe ahead of the feet
            ahead_x = self.rect.right + 2 if self.facing > 0 else self.rect.left - 2
            probe = pygame.Rect(int(ahead_x), self.rect.bottom + 2, 2, 4)
            ground_ahead = False
            for r in ctx.level.solid_rects_near(probe, margin=2):
                if probe.colliderect(r):
                    ground_ahead = True
                    break
            if not ground_ahead:
                # also check one-way planks
                for p in ctx.level.oneshot_rects_near(probe):
                    if probe.colliderect(p):
                        ground_ahead = True
                        break
            if not ground_ahead:
                self.facing *= -1
        self.anim_t += dt


class Bug(Enemy):
    """Classic ground patrol enemy with a 6-frame walk cycle."""

    def __init__(self, x: float, y: float, variant: str = "bug_a",
                 speed: float = 42.0) -> None:
        super().__init__(x - 7, y - 7, 14, 14)
        self.variant = variant
        self.patrol_speed = speed
        self.anim_t = random.uniform(0, 3)

    def update(self, dt: float, ctx) -> None:
        if self.dead:
            return
        self._patrol(dt, ctx)
        self.handle_player(ctx, ctx.player)

    def draw(self, surf: pygame.Surface, ctx) -> None:
        if self.dead:
            return
        store = get_store()
        frames = BUG_FRAMES[self.variant]
        idx = frames[int(self.anim_t * 7) % len(frames)]
        img = store.tile(idx, flip_x=(self.facing < 0))
        surf.blit(img, self.rect.move(-1, -2))


class Hopper(Enemy):
    """Sits still, then leaps toward the player in an arc."""

    def __init__(self, x: float, y: float) -> None:
        super().__init__(x - 7, y - 8, 13, 15)
        self.state = "idle"
        self.state_t = random.uniform(0.4, 1.2)
        self.jump_charge = 0.0
        self.touch_damage = 1

    def update(self, dt: float, ctx) -> None:
        if self.dead:
            return
        player = ctx.player
        self.anim_t += dt
        self.state_t -= dt

        if self.state == "idle":
            self.vx = 0.0
            self.apply_gravity(dt)
            self.move_and_collide(dt, ctx.level, ctx.dynamic_solids())
            if self.state_t <= 0:
                # decide: hop toward the player
                self.state = "charge"
                self.state_t = 0.22
        elif self.state == "charge":
            self.vy = 0.0
            self.apply_gravity(dt)
            self.move_and_collide(dt, ctx.level, ctx.dynamic_solids())
            if self.state_t <= 0:
                self.state = "air"
                dx = player.cx - self.cx
                self.facing = 1 if dx >= 0 else -1
                self.vx = self.facing * max(55.0, min(150.0, abs(dx) * 1.4))
                self.vy = -330.0
                ctx.audio.play("spring", volume_scale=0.5)
                ctx.particles.dust(self.cx, self.rect.bottom, 5)
        else:  # air
            self.apply_gravity(dt)
            self.move_and_collide(dt, ctx.level, ctx.dynamic_solids())
            if self.on_ground and self.state_t <= -0.05:
                self.state = "idle"
                self.state_t = random.uniform(0.5, 1.1)
                self.vx = 0.0
                ctx.particles.dust(self.cx, self.rect.bottom, 4)

        self.handle_player(ctx, player)

    def draw(self, surf: pygame.Surface, ctx) -> None:
        if self.dead:
            return
        store = get_store()
        # reuse the crawler turtle frame with squash frames for charge
        if self.state == "charge":
            img = store.tile(345)
            squash = 1 + 0.15 * math.sin(self.anim_t * 30)
        elif self.state == "air":
            img = store.tile(365)
            squash = 1.1
        else:
            img = store.tile(345)
            squash = 1.0
        w = int(self.rect.w * squash)
        h = int(self.rect.h / squash)
        img2 = pygame.transform.scale(img, (max(8, w), max(8, h)))
        if self.facing < 0:
            img2 = pygame.transform.flip(img2, True, False)
        surf.blit(img2, img2.get_rect(center=self.rect.center))


class Ghost(Enemy):
    """Floating spook: sine hover + lazy pursuit inside its range."""

    def __init__(self, x: float, y: float, range_tiles: int = 4) -> None:
        super().__init__(x - 7, y - 7, 14, 14)
        self.gravity_enabled = False
        self.origin_x = x
        self.origin_y = y
        self.range_px = range_tiles * TILE
        self.phase = random.uniform(0, math.tau)
        self.speed = random.uniform(24, 34)
        self.touch_damage = 1

    def update(self, dt: float, ctx) -> None:
        if self.dead:
            return
        self.anim_t += dt
        player = ctx.player
        t = self.anim_t * self.speed / 10.0 + self.phase

        # desired point: orbit origin, biased toward the player when close
        target_x = self.origin_x + math.sin(t * 0.7) * self.range_px * 0.5
        target_y = self.origin_y + math.sin(t) * 14.0

        dist = math.hypot(player.cx - self.cx, player.cy - self.cy)
        if dist < 130:
            target_x += (player.cx - self.cx) * 0.45
            target_y += (player.cy - self.cy - 6) * 0.35

        # clamp to origin range
        target_x = max(self.origin_x - self.range_px, min(self.origin_x + self.range_px, target_x))
        target_y = max(self.origin_y - self.range_px * 0.7,
                       min(self.origin_y + self.range_px * 0.7, target_y))

        self.vx += (target_x - self.cx) * 2.4 * dt * 10
        self.vy += (target_y - self.cy) * 2.4 * dt * 10
        self.vx *= math.exp(-2.4 * dt)
        self.vy *= math.exp(-2.4 * dt)
        self.rect.x += int(self.vx * dt)
        self.rect.y += int(self.vy * dt)

        # never sink into solids (soft push)
        for r in ctx.level.solid_rects_near(self.rect, margin=2):
            if self.rect.colliderect(r):
                push = r.centerx - self.cx
                self.rect.x -= int(math.copysign(1, push or 1))
                self.vx *= -0.4

        if self.facing == 0:
            self.facing = 1
        self.facing = 1 if self.vx >= 0 else -1
        self.handle_player(ctx, player)

    def draw(self, surf: pygame.Surface, ctx) -> None:
        if self.dead:
            return
        store = get_store()
        frames = [300, 301, 302, 303, 304]
        idx = frames[int(self.anim_t * 6) % len(frames)]
        img = store.tile(idx, flip_x=(self.facing < 0))
        bob = int(math.sin(self.anim_t * 5 + self.phase) * 2)
        surf.blit(img, self.rect.move(-1, -1 + bob))
        # faint hover ring
        if int(self.anim_t * 8) % 3 == 0:
            pygame.draw.rect(surf, (90, 90, 90), self.rect.inflate(4, 4), 1)


class Spinner(Enemy):
    """Gear orbiting a fixed anchor — pure hazard, not stompable."""

    def __init__(self, x: float, y: float, radius: float = 26.0,
                 speed: float = 1.7, clockwise: bool = True) -> None:
        super().__init__(x - 7, y - 7, 14, 14)
        self.anchor_x = x
        self.anchor_y = y
        self.radius = radius
        self.speed = speed * (1 if clockwise else -1)
        self.angle = random.uniform(0, math.tau)
        self.gravity_enabled = False
        self.stompable = False
        self.score = 50

    def update(self, dt: float, ctx) -> None:
        if self.dead:
            return
        self.anim_t += dt
        self.angle += self.speed * dt
        nx = self.anchor_x + math.cos(self.angle) * self.radius
        ny = self.anchor_y + math.sin(self.angle) * self.radius
        # chain visual needs the old position
        self._prev = (self.rect.centerx, self.rect.centery)
        self.rect.center = (int(nx), int(ny))
        self.handle_player(ctx, ctx.player)

    def draw(self, surf: pygame.Surface, ctx) -> None:
        if self.dead:
            return
        store = get_store()
        # chain back to the anchor
        pygame.draw.line(surf, (160, 160, 160),
                         (int(self.anchor_x), int(self.anchor_y)),
                         self.rect.center, 1)
        pygame.draw.circle(surf, (200, 200, 200),
                           (int(self.anchor_x), int(self.anchor_y)), 2, 1)
        frames = [267, 268]
        idx = frames[int(self.anim_t * 10) % len(frames)]
        img = store.tile(idx)
        # spin visually by rotating the surface
        rot = pygame.transform.rotate(img, -(self.angle * 57.2958) % 360)
        surf.blit(rot, rot.get_rect(center=self.rect.center))


class Turret(Enemy):
    """Stationary spitter: fires a pellet when the player lines up."""

    def __init__(self, x: float, y: float, cooldown: float = 1.6,
                 range_px: float = 220.0) -> None:
        super().__init__(x - 8, y - 8, 16, 16)
        self.gravity_enabled = False
        self.stompable = True
        self.cooldown_max = cooldown
        self.cooldown = random.uniform(0.3, cooldown)
        self.range_px = range_px
        self.score = 150

    def update(self, dt: float, ctx) -> None:
        if self.dead:
            return
        self.anim_t += dt
        player = ctx.player

        # aim
        dx = player.cx - self.cx
        dy = player.cy - self.cy
        dist = math.hypot(dx, dy)
        self.facing = 1 if dx >= 0 else -1

        self.cooldown -= dt
        aligned = abs(dy) < 30 and dist < self.range_px and dist > 24
        if self.cooldown <= 0 and aligned:
            self.cooldown = self.cooldown_max
            # line of sight check
            if self._has_los(ctx, player):
                ctx.spawn(Projectile(self.cx, self.cy, direction=math.atan2(dy, dx),
                                     speed=150.0, owner="enemy"))
                ctx.audio.play("enemy_shoot")
                ctx.particles.sparks(self.cx + self.facing * 8, self.cy, 4, speed=60)

        self.handle_player(ctx, player)

    def _has_los(self, ctx, player) -> bool:
        steps = 14
        x0, y0 = self.cx, self.cy
        x1, y1 = player.cx, player.cy
        for i in range(1, steps):
            t = i / steps
            px = int(x0 + (x1 - x0) * t)
            py = int(y0 + (y1 - y0) * t)
            if ctx.level.tilemap.solid_at(px // TILE, py // TILE):
                return False
        return True

    def draw(self, surf: pygame.Surface, ctx) -> None:
        if self.dead:
            return
        store = get_store()
        # body: crate-like housing with an eye that tracks the player
        img = store.tile(227)
        surf.blit(img, self.rect)
        # barrel
        bx = self.rect.centerx + self.facing * 8
        by = self.rect.centery
        pygame.draw.rect(surf, (255, 255, 255),
                         pygame.Rect(bx - (2 if self.facing > 0 else 0), by - 2, 4, 4))
        # charge glow before firing
        if self.cooldown < 0.35:
            pygame.draw.rect(surf, (255, 255, 255),
                             pygame.Rect(self.rect.centerx - 1, self.rect.centery - 1, 3, 3))
