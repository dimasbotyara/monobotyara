"""The player character — a little monochrome robot ("monobot").

No player sprite exists in the Kenney pack, so the bot is drawn
procedurally from rectangles: it keeps the strict 1-bit look while giving us
full animation control (idle blink, run cycle, jump, wall-slide, dash...).
"""

from __future__ import annotations

import math
from typing import List, Optional

import pygame

from .. import settings as st
from ..assets import get_store
from .base import Entity

TILE = st.TILE

# hitbox (slightly smaller than the 16x16 visual)
PW, PH = 11, 14


class Player(Entity):
    def __init__(self, x: float, y: float) -> None:
        super().__init__(x - PW / 2, y - PH / 2, PW, PH)

        # movement state
        self.coyote: float = 0.0
        self.jump_buffer: float = 0.0
        self.jumps_left: int = 1          # extra air jumps available
        self.has_double_jump: bool = True
        self.wall_time: float = 0.0       # how long we've touched the wall
        self.wall_dir: int = 0

        # dash
        self.dash_time: float = 0.0
        self.dash_cooldown: float = 0.0
        self.can_dash: bool = True
        self.dash_dir: int = 1

        # ladders
        self.on_ladder: bool = False

        # health
        self.hp: int = st.MAX_HP
        self.invuln: float = 0.0
        self.control_locked: float = 0.0   # cutscene / respawn lock
        self.spawn_x = x
        self.spawn_y = y

        # cosmetics
        self.anim_t = 0.0
        self.blink_t: float = 0.0
        self.squash: float = 1.0           # vertical squash/stretch factor
        self.stretch: float = 1.0
        self.trail_timer: float = 0.0
        self.landed_recently: float = 0.0
        self.was_airborne: float = 0.0
        self.dash_flash: float = 0.0
        self.climb_phase: float = 0.0
        self.facing_prev: int = 1
        self.death_spin: float = 0.0
        self.spawn_protect: float = 0.6
        self.dead_flag_val: bool = False

    def dead_flag(self) -> bool:
        return self.dead_flag_val or self.hp <= 0

    # ------------------------------------------------------------------ //
    #  Main update
    # ------------------------------------------------------------------ //

    def update(self, dt: float, ctx) -> None:
        self.anim_t += dt
        self.invuln = max(0.0, self.invuln - dt)
        self.dash_cooldown = max(0.0, self.dash_cooldown - dt)
        self.control_locked = max(0.0, self.control_locked - dt)
        self.spawn_protect = max(0.0, self.spawn_protect - dt)
        self.wall_time = max(0.0, self.wall_time - dt)
        self.jump_buffer = max(0.0, self.jump_buffer - dt)
        self.coyote = max(0.0, self.coyote - dt)
        self.landed_recently = max(0.0, self.landed_recently - dt)
        self.dash_flash = max(0.0, self.dash_flash - dt)
        self.blink_t -= dt
        if self.blink_t < -2.4:
            self.blink_t = 0.0

        inp = ctx.input
        level = ctx.level
        events = ctx.events  # list of game events (dicts)

        if self.control_locked > 0:
            # physics only (respawn drop, knockback)
            self._physics(dt, ctx, controls=False)
            return

        # ---- dash state ------------------------------------------------
        if self.dash_time > 0:
            self.dash_time -= dt
            self.vx = self.dash_dir * st.DASH_SPEED
            self.vy = 0.0
            self.trail_timer -= dt
            if self.trail_timer <= 0:
                ctx.particles.trail(self.cx, self.cy, vx=self.dash_dir * 200)
                self.trail_timer = 0.02
            if self.dash_time <= 0:
                self.vx *= 0.35
            self._physics(dt, ctx, controls=False, ignore_oneshot=True)
            return

        # ---- ladder ----------------------------------------------------
        ladders = level.ladder_rects_near(self.rect)
        touching_ladder = any(self.rect.inflate(2, 2).colliderect(l) for l in ladders)
        if touching_ladder and (inp.is_held("up") or inp.is_held("down")):
            self.on_ladder = True
        if not touching_ladder:
            self.on_ladder = False

        if self.on_ladder:
            self.vy = 0.0
            self.gravity_scale = 0.0
            move = (1 if inp.is_held("down") else 0) - (1 if inp.is_held("up") else 0)
            self.vy = move * st.CLIMB_SPEED
            self.climb_phase += abs(move) * dt * 8.0
            horizontal = (1 if inp.is_held("right") else 0) - (1 if inp.is_held("left") else 0)
            self.vx = horizontal * st.PLAYER_MAX_SPEED * 0.6
            if inp.just_pressed("jump"):
                self.on_ladder = False
                self.vy = st.JUMP_VELOCITY * 0.85
                ctx.audio.play("jump")
            # leaving ladder by jumping off walls still allowed below
            self._physics(dt, ctx, controls=False, allow_gravity=False)
            if not self.on_ladder:
                self.vy = min(self.vy, 0)
            return
        else:
            self.gravity_scale = 1.0

        # ---- horizontal input ------------------------------------------
        wish = (1 if inp.is_held("right") else 0) - (1 if inp.is_held("left") else 0)
        if wish != 0:
            self.facing = wish

        accel = st.PLAYER_ACCEL if self.on_ground else st.PLAYER_AIR_ACCEL
        icy = False
        if self.on_ground:
            icy = ctx.level.tilemap.char(
                int(self.rect.centerx // st.TILE),
                int((self.rect.bottom + 2) // st.TILE)) == "I"
            if icy:
                accel *= 0.35          # ice: slow to start, hard to stop
        if wish != 0:
            self.vx += wish * accel * dt
            if abs(self.vx) > st.PLAYER_MAX_SPEED:
                self.vx = st.PLAYER_MAX_SPEED * (1 if self.vx > 0 else -1)
        else:
            decel = st.PLAYER_FRICTION if self.on_ground else st.PLAYER_DECEL * 0.35
            if icy:
                decel *= 0.12
            if abs(self.vx) <= decel * dt:
                self.vx = 0.0
            else:
                self.vx -= decel * dt * (1 if self.vx > 0 else -1)

        # ---- jump -------------------------------------------------------
        if self.on_ground:
            self.coyote = st.COYOTE_TIME
            self.jumps_left = 1 if self.has_double_jump else 0
            self.can_dash = True
            self.wall_dir = 0

        if inp.just_pressed("jump"):
            self.jump_buffer = st.JUMP_BUFFER

        wall_sliding = self._update_wall(dt, ctx, wish)

        jumped = False
        if self.jump_buffer > 0:
            if self.coyote > 0:
                # normal jump
                self.vy = st.JUMP_VELOCITY
                self.coyote = 0.0
                self.jump_buffer = 0.0
                jumped = True
                self.squash, self.stretch = 0.7, 1.35
                ctx.audio.play("jump")
                ctx.particles.dust(self.cx, self.rect.bottom, 6, up=True)
                ctx.stats.add("jumps")
            elif wall_sliding:
                # wall jump
                self.vy = st.WALL_JUMP_VY
                self.vx = -self.wall_dir * st.WALL_JUMP_VX
                self.facing = -self.wall_dir
                self.jump_buffer = 0.0
                self.wall_time = 0.0
                jumped = True
                self.squash, self.stretch = 0.75, 1.3
                ctx.audio.play("wall_jump")
                ctx.particles.sparks(self.cx + self.wall_dir * 6, self.cy, 6, speed=90)
                ctx.stats.add("wall_jumps")
            elif self.jumps_left > 0:
                self.vy = st.DOUBLE_JUMP_VELOCITY
                self.jumps_left -= 1
                self.jump_buffer = 0.0
                jumped = True
                self.squash, self.stretch = 0.72, 1.32
                ctx.audio.play("double_jump")
                ctx.particles.burst(self.cx, self.rect.bottom + 2, 8, speed=70,
                                    life=0.3, size=2, gravity=120, direction=math.pi / 2,
                                    spread=2.6)
                ctx.stats.add("double_jumps")

        # variable jump height
        if not inp.is_held("jump") and self.vy < 0 and not jumped:
            self.vy *= st.JUMP_CUT_MULTIPLIER ** (dt * 60)
            if self.vy < -60:
                self.vy = -60

        # ---- dash -------------------------------------------------------
        if inp.just_pressed("dash") and self.can_dash and self.dash_cooldown <= 0:
            self.dash_time = st.DASH_TIME
            self.dash_cooldown = st.DASH_COOLDOWN
            self.can_dash = False
            self.dash_dir = self.facing if wish == 0 else wish
            self.dash_flash = 0.12
            self.trail_timer = 0.0
            ctx.audio.play("dash")
            ctx.particles.burst(self.cx, self.cy, 8, speed=80, life=0.25, size=2,
                                gravity=0, drag=3)
            ctx.stats.add("dashes")
            if ctx.settings.screen_shake:
                ctx.camera.shake(2.0, 0.12)

        # ---- physics ----------------------------------------------------
        was_air = not self.on_ground
        fall_speed = max(0.0, self.vy)
        self._physics(dt, ctx, controls=True)

        if self.on_ground:
            if was_air:
                self.landed_recently = 0.18
                self.squash, self.stretch = 1.3, 0.72
                ctx.audio.play("land", volume_scale=0.7)
                ctx.particles.land_ring(self.cx, self.rect.bottom)
                if fall_speed > 240:  # heavy landing dust
                    ctx.particles.dust(self.cx, self.rect.bottom, 8)
            self.coyote = st.COYOTE_TIME
        elif was_air:
            self.was_airborne += dt

        # squash relax
        self.squash += (1.0 - self.squash) * min(1.0, dt * 10)
        self.stretch += (1.0 - self.stretch) * min(1.0, dt * 10)

        # run dust
        if self.on_ground and abs(self.vx) > st.PLAYER_MAX_SPEED * 0.7 and wish != 0:
            if int(self.anim_t * 18) % 4 == 0:
                ctx.particles.dust(self.cx - self.facing * 5, self.rect.bottom, 1)

    # ------------------------------------------------------------------ //
    #  Wall slide
    # ------------------------------------------------------------------ #

    def _update_wall(self, dt: float, ctx, wish: int) -> bool:
        if self.on_ground or self.vy < -10:
            self.wall_dir = 0
            return False
        # find a wall we're touching
        probe = self.rect.inflate(2, 0)
        wall_dir = 0
        if self.on_wall != 0:
            wall_dir = self.on_wall
        else:
            left_probe = probe.move(-2, 0)
            right_probe = probe.move(2, 0)
            for r in ctx.level.solid_rects_near(self.rect, margin=3):
                if left_probe.colliderect(r):
                    wall_dir = -1
                    break
                if right_probe.colliderect(r):
                    wall_dir = 1
                    break

        if wall_dir == 0:
            self.wall_dir = 0
            return False
        if wish == -wall_dir:
            # pushing away from the wall
            self.wall_dir = 0
            return False

        self.wall_dir = wall_dir
        self.wall_time = min(st.WALL_STICK_TIME + 0.4, self.wall_time + dt)
        if self.vy > st.WALL_SLIDE_SPEED:
            self.vy = st.WALL_SLIDE_SPEED
        # slide dust
        if int(self.anim_t * 20) % 5 == 0:
            ctx.particles.dust(self.cx + wall_dir * 7, self.cy, 1)
        return True

    # ------------------------------------------------------------------ //
    #  Physics step
    # ------------------------------------------------------------------ #

    def _physics(self, dt: float, ctx, *, controls: bool,
                 allow_gravity: bool = True, ignore_oneshot: bool = False) -> None:
        level = ctx.level
        if allow_gravity and not self.on_ladder:
            self.apply_gravity(dt, gravity=st.GRAVITY * getattr(self, "gravity_scale", 1.0))

        extra: List[pygame.Rect] = []
        extra.extend(ctx.dynamic_solids())

        # one-way platforms: only collide when falling onto them. Remember the
        # landing because move_and_collide resets on_ground before checking Y.
        oneshot_landed = False
        if not ignore_oneshot and self.vy >= 0:
            feet = pygame.Rect(self.rect.left, self.rect.bottom - 3, self.rect.width, 4)
            prev_bottom = self.rect.bottom - max(0, int(self.vy * dt))
            for p in level.oneshot_rects_near(self.rect):
                if feet.colliderect(p) and prev_bottom <= p.top + 4:
                    self.rect.bottom = p.top
                    self.vy = 0.0
                    oneshot_landed = True
                    break

        self.move_and_collide(dt, level, extra)
        if oneshot_landed:
            self.on_ground = True

        # ladder snap: if we were on a ladder and pressed down onto it, stick
        if self.on_ladder:
            for l in level.ladder_rects_near(self.rect):
                if self.rect.colliderect(l):
                    # keep centre aligned to the ladder column
                    target = l.centerx - self.rect.w // 2
                    self.rect.x += (target - self.rect.x) * min(1.0, dt * 14)
                    break

        # fell out of the world
        if self.rect.top > level.world_h + 64:
            ctx.kill_player(reason="fall")

    # ------------------------------------------------------------------ //
    #  Damage / death
    # ------------------------------------------------------------------ #

    def hurt(self, ctx, amount: int = 1, source_x: Optional[float] = None) -> bool:
        if self.invuln > 0 or self.spawn_protect > 0 or self.dash_time > 0:
            return False
        self.hp -= amount
        self.invuln = st.INVULN_TIME
        ctx.stats.add("damage_taken")
        ctx.particles.explosion(self.cx, self.cy)
        if ctx.settings.screen_shake:
            ctx.camera.shake(5.0, 0.28)
        if self.hp <= 0:
            ctx.audio.play("die")
            ctx.kill_player(reason="hp")
            return True
        ctx.audio.play("hurt")
        # knockback away from the source
        dirn = 1
        if source_x is not None:
            dirn = 1 if self.cx >= source_x else -1
        self.vx = dirn * st.PLAYER_HURT_KNOCKBACK
        self.vy = -210
        self.control_locked = 0.18
        return True

    def heal(self, ctx, amount: int = 1) -> bool:
        if self.hp >= st.MAX_HP:
            return False
        self.hp = min(st.MAX_HP, self.hp + amount)
        ctx.audio.play("heal")
        ctx.particles.gem_pickup(self.cx, self.cy, big=True)
        ctx.particles.floating_text(self.cx, self.rect.top - 6, "+HP")
        return True

    # ------------------------------------------------------------------ //
    #  Drawing — the procedural monobot
    # ------------------------------------------------------------------ #

    def draw(self, surf: pygame.Surface, ctx) -> None:
        if self.invuln > 0 and int(self.anim_t * 30) % 2 == 0 and self.invuln < st.INVULN_TIME:
            return  # flicker

        x, y = int(self.cx), int(self.rect.bottom)
        w, h = PW, PH
        # squash & stretch around the feet
        sx = self.stretch if self.stretch else 1.0
        sy = self.squash if self.squash else 1.0
        # dash stretch
        if self.dash_time > 0:
            sx, sy = 1.5, 0.75

        body_w = max(6, int(w * sx))
        body_h = max(7, int(h * sy))
        left = x - body_w // 2
        top = y - body_h

        white = (255, 255, 255)
        W = pygame.draw.rect

        # --- legs -------------------------------------------------------
        run = abs(self.vx) > 20 and self.on_ground
        climb = self.on_ladder
        leg_phase = math.sin(self.anim_t * 16) if run else 0.0

        if self.on_ground or self.on_ladder:
            if run:
                l1 = int(2 + leg_phase * 2)
                l2 = int(2 - leg_phase * 2)
            elif climb:
                l1 = 1 if int(self.climb_phase) % 2 == 0 else 3
                l2 = 3 - l1 + 1
            else:
                l1 = l2 = 2
            W(surf, white, pygame.Rect(left + 1, y - 2 - max(0, l1), 3, 2 + max(0, l1)))
            W(surf, white, pygame.Rect(left + body_w - 4, y - 2 - max(0, l2), 3, 2 + max(0, l2)))
        else:
            # tucked legs in the air
            W(surf, white, pygame.Rect(left + 1, y - 3, 3, 3))
            W(surf, white, pygame.Rect(left + body_w - 4, y - 3, 3, 3))

        # --- body -------------------------------------------------------
        body_top = top + (3 if self.on_ground or self.on_ladder else 2)
        body_rect = pygame.Rect(left, body_top, body_w, max(5, body_h - (y - body_top)))
        W(surf, white, body_rect)

        # --- head / face ------------------------------------------------
        head_w = max(6, body_w - 2)
        head_h = 6
        head_x = x - head_w // 2
        head_y = body_top - head_h + 1
        # cut a black face panel to show the eyes
        face = pygame.Rect(head_x + 1, head_y + 1, head_w - 2, head_h - 2)
        W(surf, white, pygame.Rect(head_x, head_y, head_w, head_h))
        W(surf, (0, 0, 0), face)

        # antenna
        ant_y = head_y - 3
        W(surf, white, pygame.Rect(x, ant_y, 1, 3))
        if int(self.anim_t * 4) % 2 == 0 or self.dash_time > 0:
            W(surf, white, pygame.Rect(x - 1, ant_y - 1, 3, 2))

        # --- eyes -------------------------------------------------------
        blinking = self.blink_t > -0.12 and self.dash_time <= 0

        eye_y = face.centery
        if self.dash_time > 0:
            # focused eyes: horizontal slits pointing forward
            ex = face.centerx + self.dash_dir * 2
            W(surf, white, pygame.Rect(ex - 1, eye_y - 1, 3, 1))
            ex2 = face.centerx + self.dash_dir * 4
            W(surf, white, pygame.Rect(ex2 - 1, eye_y - 1, 2, 1))
        elif blinking:
            W(surf, white, pygame.Rect(face.left + 1, eye_y, 2, 1))
            W(surf, white, pygame.Rect(face.right - 3, eye_y, 2, 1))
        else:
            look = 0
            if ctx is not None:
                look = self.facing
            W(surf, white, pygame.Rect(face.left + 1 + look, eye_y - 1, 2, 2))
            W(surf, white, pygame.Rect(face.right - 3 + look, eye_y - 1, 2, 2))

        # --- hurt face --------------------------------------------------
        if self.invuln > 0.4 and int(self.anim_t * 12) % 2 == 0:
            W(surf, (0, 0, 0), pygame.Rect(face.left + 1, face.centery - 1, face.w - 2, 2))

        # --- chest light ------------------------------------------------
        if self.dash_flash > 0:
            W(surf, white, pygame.Rect(x - 2, body_top + 2, 4, 2))

        # --- dash after-image -------------------------------------------
        if self.dash_time > 0:
            ghost = pygame.Rect(left - self.dash_dir * 6, body_top, body_w, body_h)
            W(surf, (90, 90, 90), ghost, 1)

    # ------------------------------------------------------------------ #

    def reset_at(self, x: float, y: float, keep_hp: bool = True) -> None:
        self.rect.center = (int(x), int(y))
        self.vx = self.vy = 0.0
        self.on_ground = False
        self.coyote = 0.0
        self.jump_buffer = 0.0
        self.jumps_left = 1 if self.has_double_jump else 0
        self.wall_time = 0.0
        self.dash_time = 0.0
        self.dash_cooldown = 0.2
        self.can_dash = True
        self.dash_flash = 0.0
        self.trail_timer = 0.0
        self.squash = self.stretch = 1.0
        self.invuln = 1.0
        self.spawn_protect = 0.8
        self.control_locked = 0.25
        self.on_ladder = False
        self.wall_dir = 0
        if not keep_hp:
            self.hp = st.MAX_HP
