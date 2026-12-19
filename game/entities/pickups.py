"""Pickups: gems, healing energy, secret stars, breakable crates, springs."""

from __future__ import annotations

import math
import random

import pygame

from .. import settings as st
from ..assets import T, get_store
from .base import Entity

TILE = st.TILE


class Gem(Entity):
    """Collectible crystal. Small = 1, big = 5."""

    def __init__(self, x: float, y: float, value: int = 1) -> None:
        super().__init__(x - 5, y - 5, 10, 10)
        self.gravity_enabled = False
        self.value = value
        self.base_y = y
        self.phase = random.uniform(0, math.tau)
        self.pop_vy = 0.0
        self.pop_gravity = 0.0
        self.collected_t = -1.0

    def pop(self, vy: float = -140.0) -> None:
        """Loose gem physics (e.g. released from a crate)."""
        self.pop_vy = vy
        self.pop_gravity = 520.0

    def update(self, dt: float, ctx) -> None:
        if self.dead:
            return
        self.anim_t += dt
        if self.pop_gravity > 0:
            self.pop_vy += self.pop_gravity * dt
            self.rect.y += int(self.pop_vy * dt)
            # settle on ground
            feet = pygame.Rect(self.rect.left, self.rect.bottom, self.rect.width, 3)
            for r in ctx.level.solid_rects_near(self.rect, margin=3):
                if feet.colliderect(r) and self.pop_vy > 0:
                    self.rect.bottom = r.top
                    self.pop_vy = 0.0
                    self.pop_gravity = 0.0
                    self.base_y = self.rect.centery
                    break
        else:
            # idle bob
            self.rect.centery = int(self.base_y + math.sin(self.anim_t * 3 + self.phase) * 2)

        if self.rect.colliderect(ctx.player.rect):
            self.dead = True
            ctx.collect_gem(self.value, self.rect.centerx, self.rect.centery)

    def draw(self, surf: pygame.Surface, ctx) -> None:
        if self.dead:
            return
        store = get_store()
        idx = T["gem_big"] if self.value > 1 else T["gem_small"]
        img = store.tile(idx)
        if self.value > 1:
            # gentle pulse for big gems
            s = 1 + (0.08 if int(self.anim_t * 6) % 2 == 0 else 0.0)
            img = pygame.transform.scale(img, (int(16 * s), int(16 * s)))
            rect = img.get_rect(center=self.rect.center)
            surf.blit(img, rect)
        else:
            surf.blit(img, self.rect.move(-3, -3))


class Energy(Entity):
    """Healing pickup (+1 HP)."""

    def __init__(self, x: float, y: float) -> None:
        super().__init__(x - 6, y - 6, 12, 12)
        self.gravity_enabled = False
        self.base_y = y
        self.phase = random.uniform(0, math.tau)

    def update(self, dt: float, ctx) -> None:
        if self.dead:
            return
        self.anim_t += dt
        self.rect.centery = int(self.base_y + math.sin(self.anim_t * 2.6 + self.phase) * 2)
        if self.rect.colliderect(ctx.player.rect):
            if ctx.player.heal(ctx, 1):
                self.dead = True
                ctx.stats.add("hearts_collected")
                ctx.particles.floating_text(self.cx, self.rect.top, "+1 HP")

    def draw(self, surf: pygame.Surface, ctx) -> None:
        if self.dead:
            return
        store = get_store()
        img = store.tile(T["energy"])
        # sparkle corners
        surf.blit(img, self.rect.move(-2, -2))
        if int(self.anim_t * 8) % 2 == 0:
            pygame.draw.rect(surf, (255, 255, 255),
                             pygame.Rect(self.rect.left - 3, self.rect.top - 1, 2, 2))
            pygame.draw.rect(surf, (255, 255, 255),
                             pygame.Rect(self.rect.right + 1, self.rect.bottom - 2, 2, 2))


class SecretStar(Entity):
    """The one hidden collectible per level (counts toward secrets)."""

    def __init__(self, x: float, y: float) -> None:
        super().__init__(x - 6, y - 6, 12, 12)
        self.gravity_enabled = False
        self.base_y = y
        self.revealed = False

    def update(self, dt: float, ctx) -> None:
        if self.dead:
            return
        self.anim_t += dt
        # hidden until the player gets close — then it pops in with fanfare
        dist = math.hypot(self.cx - ctx.player.cx, self.cy - ctx.player.cy)
        if not self.revealed and dist < 70:
            self.revealed = True
            ctx.audio.play("secret")
            ctx.particles.burst(self.cx, self.cy, 20, speed=120, life=0.6, size=2,
                                gravity=60, shape="rect")
        if self.revealed:
            self.rect.centery = int(self.base_y + math.sin(self.anim_t * 3) * 3)
            if self.rect.colliderect(ctx.player.rect):
                self.dead = True
                ctx.collect_secret(self.rect.centerx, self.rect.centery)

    def draw(self, surf: pygame.Surface, ctx) -> None:
        if self.dead or not self.revealed:
            return
        # drawn as a sparkling diamond of pixels
        cx, cy = self.rect.center
        pulse = int(self.anim_t * 6) % 2
        pts = [(cx, cy - 6), (cx + 5, cy), (cx, cy + 6), (cx - 5, cy)]
        pygame.draw.lines(surf, (255, 255, 255), True, pts, 1)
        inner = 3 if pulse else 2
        pygame.draw.rect(surf, (255, 255, 255),
                         pygame.Rect(cx - inner // 2, cy - inner // 2, inner, inner))
        if pulse:
            for dx, dy in ((0, -8), (0, 8), (-7, 0), (7, 0)):
                pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(cx + dx, cy + dy, 1, 1))


class Crate(Entity):
    """Solid crate that shatters when dashed into or stomped from above.

    May drop gems.
    """

    def __init__(self, x: float, y: float, contains: int = 0) -> None:
        super().__init__(x, y, TILE, TILE)
        self.contains = contains
        self.hp = 1
        self.anim_t = random.uniform(0, 2)

    def update(self, dt: float, ctx) -> None:
        if self.dead:
            return
        self.anim_t += dt
        player = ctx.player
        # break conditions
        if player.dash_time > 0 and self.rect.colliderect(player.rect):
            self.break_it(ctx)
            return
        if (player.vy > 60 and player.rect.bottom - 6 <= self.rect.top
                and player.rect.right > self.rect.left and player.rect.left < self.rect.right):
            # landed on top: bounce, but also smash after a stomp
            self.break_it(ctx)
            player.vy = st.ENEMY_STOMP_BOUNCE
            return
        # enemies can't pass either (static solid handled via dynamic_solids)

    def break_it(self, ctx) -> None:
        if self.dead:
            return
        self.dead = True
        ctx.audio.play("crate")
        ctx.particles.explosion(self.cx, self.cy)
        ctx.stats.add("crates_broken")
        ctx.add_score(25, self.cx, self.rect.top)
        if self.contains > 0:
            ctx.spawn_gem(self.cx, self.cy, value=self.contains, pop=True)

    def draw(self, surf: pygame.Surface, ctx) -> None:
        if self.dead:
            return
        store = get_store()
        idx = T["crate"][int(self.anim_t * 3) % len(T["crate"])]
        surf.blit(store.tile(idx), self.rect)


class Spring(Entity):
    """Bounce pad: launches the player high up."""

    def __init__(self, x: float, y: float, power: float = 1.7) -> None:
        super().__init__(x, y + TILE - 6, TILE, 6)
        self.gravity_enabled = False
        self.power = power
        self.compress = 0.0

    def update(self, dt: float, ctx) -> None:
        self.compress = max(0.0, self.compress - dt * 6)
        player = ctx.player
        if (player.vy > 0 and player.rect.bottom <= self.rect.top + 6
                and player.rect.bottom >= self.rect.top - 6
                and player.rect.right > self.rect.left + 1
                and player.rect.left < self.rect.right - 1):
            player.vy = st.JUMP_VELOCITY * self.power
            player.rect.bottom = self.rect.top
            player.jumps_left = 1 if player.has_double_jump else 0
            player.can_dash = True
            self.compress = 1.0
            ctx.audio.play("spring")
            ctx.particles.burst(self.cx, self.rect.top, 8, speed=90, life=0.35,
                                size=2, gravity=200, direction=-math.pi / 2, spread=1.6)
            if ctx.settings.screen_shake:
                ctx.camera.shake(2.5, 0.14)

    def draw(self, surf: pygame.Surface, ctx) -> None:
        # drawn as a coil pad built from plank pixels
        x, y = self.rect.left, self.rect.top
        h = self.rect.h + int(self.compress * 3)
        pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(x, y + self.rect.h - h, TILE, 2))
        for i in range(3):
            yy = y + self.rect.h - h + 2 + i * (h - 2) // 3
            pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(x + 3 + (i % 2) * 6, yy, 4, 1))
        pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(x + 1, self.rect.bottom - 2, TILE - 2, 2))
