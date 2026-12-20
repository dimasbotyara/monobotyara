"""The Core Warden — the floating machine heart that guards the finale."""

from __future__ import annotations

import math
import random

import pygame

from ..assets import get_store
from .enemies import Enemy
from .triggers import Projectile


class WardenBoss(Enemy):
    """Hovering boss: six hits, two attack patterns, then it pops.

    Stomp it or dash into it (the base ``handle_player`` routes both to
    ``on_stomp``).  While blinking after a hit it cannot be damaged and
    does not hurt on touch.  On death every shutter in the level opens
    and the ``finisher`` achievement unlocks.
    """

    def __init__(self, x: float, y: float, elite: bool = False) -> None:
        super().__init__(x - 24, y - 24, 48, 48)
        self.gravity_enabled = False
        self.stompable = True
        self.touch_damage = 1
        self.elite = elite
        self.hp = 8 if elite else 6
        self.max_hp = self.hp
        self.score = 1000 if elite else 500
        self.anchor_x = float(x)
        self.base_y = float(y)
        self.t = random.uniform(0.0, 6.0)
        self.hov = 1.3 if elite else 1.0      # hover speed multiplier
        self.attack_t = 1.6 if elite else 2.2
        self.hurt_t = 0.0
        self.pattern = 0

    # -- combat -------------------------------------------------------------

    def on_stomp(self, ctx) -> None:
        if self.dead or self.hurt_t > 0.0:
            return
        self.hp -= 1
        self.hurt_t = 1.0
        ctx.audio.play("boom", volume_scale=0.7)
        ctx.particles.sparks(self.cx, self.cy, 12, speed=130)
        ctx.particles.burst(self.cx, self.cy, 10, speed=110, life=0.5,
                            size=2, gravity=150)
        if ctx.settings.screen_shake:
            ctx.camera.shake(5.0, 0.25)
        ctx.add_score(100, self.cx, self.rect.top)
        if self.hp <= 0:
            self._die(ctx)

    def _die(self, ctx) -> None:
        self.dead = True
        ctx.audio.play("boom")
        ctx.particles.explosion(self.cx, self.cy)
        ctx.particles.burst(self.cx, self.cy, 30, speed=200, life=0.9,
                            size=3, gravity=250)
        if ctx.settings.screen_shake:
            ctx.camera.shake(9.0, 0.5)
        ctx.add_score(self.score, self.cx, self.rect.top)
        # the way forward opens — every shutter in the level
        ctx.state.doors_open = True
        app = getattr(ctx.state, "app", None)
        if app is not None:
            app.check_achievement("finisher")
            if self.elite:
                app.check_achievement("champion")

    def on_touch(self, ctx, player) -> None:
        if self.hurt_t > 0.0:
            return
        player.hurt(ctx, self.touch_damage, source_x=self.cx)

    # -- behaviour ----------------------------------------------------------

    def update(self, dt: float, ctx) -> None:
        if self.dead:
            return
        self.anim_t += dt
        self.t += dt
        if self.hurt_t > 0.0:
            self.hurt_t = max(0.0, self.hurt_t - dt)

        # lazy figure-eight around the anchor point
        self.rect.centerx = int(self.anchor_x + math.sin(self.t * 0.9 * self.hov) * 56)
        self.rect.centery = int(self.base_y + math.sin(self.t * 1.8 * self.hov) * 18)

        self.attack_t -= dt
        if self.attack_t <= 0:
            enraged = self.hp <= self.max_hp // 2
            if self.elite:
                self.attack_t = 1.0 if enraged else 1.4
            else:
                self.attack_t = 1.15 if enraged else 1.7
            self.pattern = (self.pattern + 1) % 2
            player = ctx.player
            cx, cy = self.rect.center
            if self.pattern == 0:
                # aimed three-shot burst
                base = math.atan2(player.cy - cy, player.cx - cx)
                for spread in (-0.24, 0.0, 0.24):
                    ctx.spawn(Projectile(cx, cy, direction=base + spread,
                                         speed=170.0, owner="enemy"))
                ctx.audio.play("enemy_shoot", volume_scale=0.85)
            else:
                # horizontal volley down both lanes
                for d in (0.0, math.pi):
                    ctx.spawn(Projectile(cx, cy, direction=d, speed=200.0,
                                         owner="enemy"))
                ctx.audio.play("enemy_shoot", volume_scale=0.6)

        self.handle_player(ctx, ctx.player)

    # -- draw ---------------------------------------------------------------

    def draw(self, surf: pygame.Surface, ctx) -> None:
        if self.dead:
            return
        store = get_store()
        cx, cy = self.rect.center
        frame2 = int(self.anim_t * 6) % 2 == 0
        idx = 267 if frame2 else 268
        size = 44 if frame2 else 46
        img = pygame.transform.scale(store.tile(idx), (size, size))
        rect = img.get_rect(center=(cx, cy))

        if self.hurt_t > 0.0 and int(self.hurt_t * 20) % 2 == 0:
            pygame.draw.rect(surf, (255, 255, 255), rect.inflate(8, 8))
        else:
            surf.blit(img, rect)
            pygame.draw.rect(surf, (255, 255, 255), rect.inflate(8, 8), 2)

        # health pips above the core
        for i in range(self.max_hp):
            r = pygame.Rect(self.rect.left + i * 9, self.rect.top - 14, 7, 5)
            if i < self.hp:
                pygame.draw.rect(surf, (255, 255, 255), r)
            else:
                pygame.draw.rect(surf, (70, 70, 70), r, 1)
