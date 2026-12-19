"""Level triggers: checkpoints, the exit portal, and projectiles."""

from __future__ import annotations

import math
import random

import pygame

from .. import settings as st
from ..assets import T, get_store
from .base import Entity

TILE = st.TILE


class Checkpoint(Entity):
    """Respawn flag. Activates when touched."""

    def __init__(self, x: float, y: float) -> None:
        super().__init__(x - 6, y - 14, 12, 14)
        self.gravity_enabled = False
        self.active = False
        self.pulse = 0.0

    def update(self, dt: float, ctx) -> None:
        self.anim_t += dt
        self.pulse = max(0.0, self.pulse - dt)
        if not self.active and self.rect.colliderect(ctx.player.rect):
            self.active = True
            self.pulse = 0.6
            ctx.audio.play("checkpoint")
            ctx.set_checkpoint(self.rect.centerx, self.rect.bottom - 4)
            ctx.particles.burst(self.cx, self.rect.top, 14, speed=90, life=0.5,
                                size=2, gravity=80, direction=-math.pi / 2, spread=2.0)
            ctx.particles.floating_text(self.cx, self.rect.top - 8, "CHECKPOINT")

    def draw(self, surf: pygame.Surface, ctx) -> None:
        store = get_store()
        # pole
        pygame.draw.rect(surf, (255, 255, 255),
                         pygame.Rect(self.rect.centerx - 1, self.rect.top, 2, self.rect.h))
        # flag
        wave = int(math.sin(self.anim_t * 6) * 1.5) if self.active else 0
        color = (255, 255, 255) if self.active else (110, 110, 110)
        pts = [
            (self.rect.centerx + 1, self.rect.top + 1),
            (self.rect.right + 3 + wave, self.rect.top + 3),
            (self.rect.centerx + 1, self.rect.top + 6),
        ]
        pygame.draw.lines(surf, color, True, pts, 1)
        if self.active:
            idx = T["checkpoint_on"]
            surf.blit(store.tile(idx), (self.rect.centerx - 3, self.rect.top - 4))
            if self.pulse > 0:
                r = int((0.6 - self.pulse) * 40) + 6
                pygame.draw.circle(surf, (255, 255, 255), self.rect.center, r, 1)
        else:
            # base plate
            pygame.draw.rect(surf, (255, 255, 255),
                             pygame.Rect(self.rect.left, self.rect.bottom - 2, self.rect.w, 2))


class Finish(Entity):
    """Exit portal. Touch to complete the level."""

    def __init__(self, x: float, y: float) -> None:
        super().__init__(x - 8, y - 16, 16, 16)
        self.gravity_enabled = False
        self.entering = False

    def update(self, dt: float, ctx) -> None:
        self.anim_t += dt
        if self.entering:
            return
        if self.rect.colliderect(ctx.player.rect):
            self.entering = True
            ctx.audio.play("finish")
            ctx.particles.burst(self.cx, self.cy, 30, speed=150, life=0.8, size=3,
                                gravity=0, drag=2.5, shape="rect")
            ctx.finish_level()

    def draw(self, surf: pygame.Surface, ctx) -> None:
        store = get_store()
        cx, cy = self.rect.center
        # rotating dashed ring
        rot = self.anim_t * 90
        for i in range(8):
            a = math.radians(rot + i * 45)
            px = cx + math.cos(a) * 9
            py = cy + math.sin(a) * 9
            pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(int(px) - 1, int(py) - 1, 3, 3))
        # inner frame from the pack
        img = store.tile(T["exit_frame"])
        surf.blit(img, (cx - 8, cy - 8))
        # pulsing core
        core = 3 + (1 if int(self.anim_t * 5) % 2 == 0 else 0)
        pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(cx - core // 2, cy - core // 2, core, core))
        # "EXIT" hint above
        if not ctx.player_is_far(120):
            from .. import fonts
            txt = fonts.render("EXIT", 7, (255, 255, 255))
            surf.blit(txt, txt.get_rect(midbottom=(cx, self.rect.top - 3)))


class Projectile(Entity):
    """Pellet fired by turrets (enemy) — hurts the player, dies on walls."""

    def __init__(self, x: float, y: float, direction: float = 0.0,
                 speed: float = 150.0, owner: str = "enemy") -> None:
        super().__init__(x - 3, y - 3, 6, 6)
        self.gravity_enabled = False
        self.vx = math.cos(direction) * speed
        self.vy = math.sin(direction) * speed
        self.owner = owner
        self.life = 3.0
        self.angle = direction

    def update(self, dt: float, ctx) -> None:
        self.life -= dt
        if self.life <= 0:
            self.dead = True
            return
        self.anim_t += dt
        self.rect.x += int(self.vx * dt)
        self.rect.y += int(self.vy * dt)

        # walls
        tx, ty = self.rect.centerx // TILE, self.rect.centery // TILE
        if ctx.level.tilemap.solid_at(tx, ty):
            self.dead = True
            ctx.audio.play("bullet_hit", volume_scale=0.5)
            ctx.particles.sparks(self.cx, self.cy, 5, speed=70)
            return

        if self.owner == "enemy":
            if self.rect.colliderect(ctx.player.rect):
                ctx.player.hurt(ctx, 1, source_x=self.cx)
                self.dead = True
                ctx.particles.sparks(self.cx, self.cy, 6)
        else:
            for e in ctx.enemies:
                if not e.dead and self.rect.colliderect(e.rect):
                    e.on_stomp(ctx)
                    self.dead = True
                    break

    def draw(self, surf: pygame.Surface, ctx) -> None:
        # short streak in the travel direction
        x, y = self.rect.center
        x2 = x - self.vx * 0.045
        y2 = y - self.vy * 0.045
        pygame.draw.line(surf, (255, 255, 255), (x, y), (int(x2), int(y2)), 2)
        pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(x - 2, y - 2, 4, 4))
