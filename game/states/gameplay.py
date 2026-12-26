"""The gameplay state: simulation, camera, HUD, pause, death & finish."""

from __future__ import annotations

import math
import time
from typing import Dict, List, Optional, Tuple

import pygame

from .. import audio, fonts, levels as lv, settings as st
from ..assets import T, get_store
from ..camera import Camera
from ..entities import (Bug, Checkpoint, Crate, Door, Energy, Finish, FallingBlock,
                        Gem, Ghost, Hopper, MovingPlatform, Player, Projectile,
                        SecretStar, Spinner, Spring, Turret, WardenBoss, WindZone)
from ..tilemap import HAZARD_CHARS, LADDER_CHARS, ONESHOT_CHARS, SOLID_CHARS
from ..particles import ParticleSystem
from ..ui import draw_text, draw_text_c, panel
from .base import State

TILE = st.TILE


class GameContext:
    """The 'ctx' object handed to every entity update."""

    def __init__(self, state: "GameplayState") -> None:
        self.state = state

    # -- passthrough properties -------------------------------------------

    @property
    def app(self): return self.state.app
    @property
    def settings(self): return self.state.app.settings
    @property
    def audio(self): return self.state.app.audio
    @property
    def particles(self): return self.state.particles
    @property
    def camera(self): return self.state.camera
    @property
    def stats(self): return self.state.app.stats
    @property
    def input(self): return self.state.input_state
    @property
    def events(self): return self.state.frame_events
    @property
    def level(self): return self.state.level
    @property
    def player(self): return self.state.player
    @property
    def enemies(self): return self.state.enemies

    @property
    def doors_open(self) -> bool:
        return self.state.doors_open

    # -- services used by entities ----------------------------------------

    def dynamic_solids(self) -> List[pygame.Rect]:
        return self.state.dynamic_solids()

    def spawn(self, entity) -> None:
        self.state.spawn(entity)

    def spawn_gem(self, x: float, y: float, value: int = 1, pop: bool = False) -> Gem:
        g = Gem(x, y, value)
        if pop:
            g.pop()
        self.state.pickups.append(g)
        return g

    def add_score(self, amount: int, x: float, y: float) -> None:
        self.state.add_score(amount, x, y)

    def collect_gem(self, value: int, x: float, y: float) -> None:
        self.state.collect_gem(value, x, y)

    def collect_secret(self, x: float, y: float) -> None:
        self.state.collect_secret(x, y)

    def set_checkpoint(self, x: float, y: float) -> None:
        self.state.set_checkpoint(x, y)

    def kill_player(self, reason: str = "hp") -> None:
        self.state.kill_player(reason)

    def finish_level(self) -> None:
        self.state.finish_level()

    def player_is_far(self, dist: float) -> bool:
        p = self.state.player
        if p is None:
            return True
        f = self.state.level.finish_px()
        return math.hypot(p.cx - f[0], p.cy - f[1]) > dist


class GameplayState(State):
    def __init__(self, level_no: int, custom: Optional[List[str]] = None,
                 return_state=None) -> None:
        super().__init__()
        self.level_no = level_no
        self.custom = custom          # playtest rows from the editor, else None
        self.return_state = return_state

    # ------------------------------------------------------------------ #
    #  Lifecycle
    # ------------------------------------------------------------------ #

    def on_enter(self) -> None:
        app = self.app
        if self.custom is not None:
            from ..level import Level, LevelMeta
            meta = LevelMeta(index=0, name="PLAYTEST", subtitle="editor run",
                             theme="cave", par_time=999.0, music="level")
            self.level = Level(meta, list(self.custom))
        else:
            self.level = lv.load(self.level_no)
        self.meta = self.level.meta
        self.ctx = GameContext(self)

        # player
        sx, sy = self.level.spawn_px()
        self.player = Player(sx, sy)
        if app.settings.difficulty == "easy":
            self.player.hp = st.MAX_HP + 1
        self.player.spawn_x, self.player.spawn_y = sx, sy

        # entity buckets
        self.enemies: List = []
        self.pickups: List = []
        self.machinery: List = []       # platforms, doors, fall blocks, winds
        self.triggers: List = []        # checkpoints, finish
        self.projectiles: List = []
        self.springs: List = []
        self._spawn_from_specs()

        # run state
        self.particles = ParticleSystem()
        self.camera = Camera()
        self.camera.set_bounds(*self.level.world_px())
        self.camera.smooth = app.settings.camera_smooth
        self.camera.snap_to(*self.player.rect.center)

        # Off-screen world canvas. The whole level is drawn here in *world*
        # coordinates, then blitted onto the screen shifted by the camera.
        # This is the single place that applies the camera transform so the
        # tiles, the player and every entity scroll together (previously the
        # world was drawn without any camera offset, which made the camera
        # appear frozen while only the parallax backdrop moved).
        ww, wh = self.level.world_px()
        self._world_surf = pygame.Surface(
            (int(ww) + 80, int(wh) + 80), pygame.SRCALPHA)

        self.score = 0
        self.crystals = 0
        self.secrets_found = 0
        self.deaths = 0
        self.run_time = 0.0
        self.doors_open = False
        self.checkpoint = (sx, sy)
        self.checkpoint_t = 0.0
        self.respawn_t = 0.0
        self.dying = False
        self.finished = False
        self.finish_t = 0.0
        self.paused = False
        self.pause_state = None
        self.show_map = False
        self._map_surf = None
        self.intro_t = 1.8           # level name banner
        self.hint_t = 6.0
        self.input_state = None
        self.frame_events: List[dict] = []
        self._run_stats_start = dict(app.stats.to_dict())
        self._shot_t = 0.0
        self._hud_pulse = 0.0
        self._combo = 0
        self._combo_t = 0.0

        # music
        audio.play_music(self.meta.music)

        # first-time hint
        if self.level_no == 1 and app.progress.completed_count() == 0:
            self.hint = "ARROWS / WASD TO MOVE - SPACE TO JUMP - SHIFT TO DASH"
        else:
            self.hint = ""

    def _spawn_from_specs(self) -> None:
        for spec in self.level.specs:
            x = spec.tx * TILE + TILE / 2
            y = spec.ty * TILE + TILE / 2
            k = spec.kind
            if k == "spawn":
                continue
            elif k == "finish":
                self.triggers.append(Finish(x, y + 4))
            elif k == "checkpoint":
                self.triggers.append(Checkpoint(x, y))
            elif k == "enemy_bug":
                self.enemies.append(Bug(x, y))
            elif k == "enemy_hopper":
                self.enemies.append(Hopper(x, y))
            elif k == "enemy_ghost":
                self.enemies.append(Ghost(x, y, range_tiles=4))
            elif k == "enemy_spinner":
                self.enemies.append(Spinner(x, y, radius=26))
            elif k == "enemy_turret":
                self.enemies.append(Turret(x, y))
            elif k == "boss":
                self.enemies.append(WardenBoss(x, y, elite=(self.level_no >= 20)))
            elif k == "gem_small":
                self.pickups.append(Gem(x, y, 1))
            elif k == "gem_big":
                self.pickups.append(Gem(x, y, 5))
            elif k == "energy":
                self.pickups.append(Energy(x, y))
            elif k == "secret":
                self.pickups.append(SecretStar(x, y))
            elif k == "crate":
                self.machinery.append(Crate(spec.tx * TILE, spec.ty * TILE,
                                            int(spec.data.get("contains", 1))))
            elif k == "move_h":
                self.machinery.append(MovingPlatform(spec.tx * TILE, spec.ty * TILE,
                                                     "h", int(spec.data.get("range", 3))))
            elif k == "move_v":
                self.machinery.append(MovingPlatform(spec.tx * TILE, spec.ty * TILE,
                                                     "v", int(spec.data.get("range", 3))))
            elif k == "fall_block":
                self.machinery.append(FallingBlock(spec.tx * TILE, spec.ty * TILE))
            elif k == "door":
                self.machinery.append(Door(spec.tx * TILE, spec.ty * TILE - TILE,
                                           height_tiles=2))
            elif k == "switch":
                self.machinery.append(_Switch(spec.tx * TILE, spec.ty * TILE, self))
            elif k == "spring":
                self.springs.append(Spring(spec.tx * TILE, spec.ty * TILE))
            elif k == "wind_right":
                self.machinery.append(WindZone(spec.tx * TILE, spec.ty * TILE, 5, 3, +1))
            elif k == "wind_left":
                self.machinery.append(WindZone(spec.tx * TILE, spec.ty * TILE, 5, 3, -1))

    # ------------------------------------------------------------------ #
    #  Services for entities
    # ------------------------------------------------------------------ #

    def dynamic_solids(self) -> List[pygame.Rect]:
        out: List[pygame.Rect] = []
        for m in self.machinery:
            if isinstance(m, Crate) and not m.dead:
                out.append(m.rect)
            elif isinstance(m, MovingPlatform):
                out.append(m.solid_rect)
            elif isinstance(m, FallingBlock) and m.solid:
                out.append(m.rect)
            elif isinstance(m, Door) and not m.passable:
                out.append(m.rect)
        return out

    def spawn(self, entity) -> None:
        if isinstance(entity, Projectile):
            self.projectiles.append(entity)
        elif isinstance(entity, Gem):
            self.pickups.append(entity)
        else:
            self.enemies.append(entity)

    def add_score(self, amount: int, x: float, y: float) -> None:
        self.score += amount
        self._combo += 1
        self._combo_t = 2.0
        self.particles.floating_text(x, y - 6, f"+{amount}")

    def collect_gem(self, value: int, x: float, y: float) -> None:
        self.crystals += value
        self.app.stats.add("crystals_collected", value)
        self.score += 10 * value
        self.particles.gem_pickup(x, y, big=value > 1)
        self.particles.floating_text(x, y - 6, f"+{value}")
        audio.play("gem_big" if value > 1 else "gem", volume_scale=0.8)
        self._hud_pulse = 0.3

    def collect_secret(self, x: float, y: float) -> None:
        self.secrets_found += 1
        self.app.stats.add("secrets_found")
        self.score += 500
        audio.play("secret")
        self.particles.floating_text(x, y - 8, "SECRET +500")
        self.particles.burst(x, y, 26, speed=140, life=0.8, size=3, gravity=40)
        self.camera.shake(4.0, 0.3)

    def set_checkpoint(self, x: float, y: float) -> None:
        self.checkpoint = (x, y)
        self.checkpoint_t = 1.0

    def kill_player(self, reason: str = "hp") -> None:
        if self.dying or self.finished:
            return
        self.dying = True
        self.respawn_t = st.DEATH_RESPAWN_DELAY
        self.deaths += 1
        self.app.stats.add("deaths")
        self.particles.explosion(self.player.cx, self.player.cy)
        self.particles.burst(self.player.cx, self.player.cy, 18, speed=170, life=0.7,
                             size=3, gravity=300)
        if self.app.settings.screen_shake:
            self.camera.shake(7.0, 0.4)
        audio.play("die")
        self.player.dead_flag_val = True

    def finish_level(self) -> None:
        if self.finished:
            return
        self.finished = True
        self.finish_t = 0.0
        self.player.control_locked = 9.0
        audio.stop_music()
        audio.play("finish")

    # ------------------------------------------------------------------ #
    #  Events
    # ------------------------------------------------------------------ #

    def handle_events(self, events: List[pygame.event.Event]) -> None:
        # while paused, everything goes to the pause overlay
        if self.paused and self.pause_state is not None:
            self.pause_state.handle_events(events)
            return

        self.input_state = self.app.input_map.build_state(events)

        # frame event dicts for entities (jump landings etc. not needed now)
        self.frame_events = []

        # level minimap (TAB by default)
        if (self.input_state.just_pressed("map") and not self.paused
                and not self.dying and not self.finished):
            self.show_map = not self.show_map
            if self.show_map and self._map_surf is None:
                self._build_minimap()
            audio.play("select", volume_scale=0.6)
            return

        # pause
        if self.input_state.just_pressed("pause") and not self.dying and not self.finished:
            self._open_pause()
            return

        if self.input_state.just_pressed("restart") and not self.finished:
            self._restart_level()
            return

    def _open_pause(self) -> None:
        from .pause import PauseState
        self.paused = True
        self.pause_state = PauseState(self)
        self.pause_state.app = self.app
        self.pause_state.on_enter()
        audio.play("back")
        self.app.audio.pause_music()

    def close_pause(self) -> None:
        self.paused = False
        self.pause_state = None
        audio.play("confirm")
        self.app.audio.unpause_music()

    def _restart_level(self) -> None:
        audio.play("back")
        from .gameplay import GameplayState
        self.app.replace(GameplayState(self.level_no, custom=self.custom,
                                        return_state=self.return_state),
                         mode="fade")

    def _end_playtest(self) -> None:
        if self.return_state is not None:
            audio.play("finish")
            self.app.replace(self.return_state, fade=False)
        else:
            self._show_results()

    def quit_to_menu(self) -> None:
        from .levelselect import LevelSelectState
        audio.stop_music()
        if self.custom is not None and self.return_state is not None:
            self.app.replace(self.return_state)
            return
        self.app.replace(LevelSelectState())

    # ------------------------------------------------------------------ #
    #  Update
    # ------------------------------------------------------------------ #

    def update(self, dt: float) -> None:
        if self.paused:
            if self.pause_state is not None:
                self.pause_state.update(dt)
            return

        # intro banner
        if self.intro_t > 0:
            self.intro_t -= dt
        if self.hint_t > 0:
            self.hint_t -= dt
        self._hud_pulse = max(0.0, self._hud_pulse - dt)
        self._combo_t = max(0.0, self._combo_t - dt)
        if self._combo_t <= 0:
            self._combo = 0
        self.checkpoint_t = max(0.0, self.checkpoint_t - dt)

        if self.finished:
            self.finish_t += dt
            self.player.update(dt, self.ctx)
            self._update_common(dt, only_visual=True)
            if self.finish_t > 1.4:
                if self.custom is not None:
                    self._end_playtest()
                else:
                    self._show_results()
            return

        if self.dying:
            self.respawn_t -= dt
            self._update_common(dt, only_visual=True)
            if self.respawn_t <= 0:
                self._respawn()
            return

        # normal simulation
        self.run_time += dt
        self.level.update(dt)

        self.player.update(dt, self.ctx)

        for e in self.enemies:
            if not e.dead:
                e.update(dt, self.ctx)
        for p in self.pickups:
            if not p.dead:
                p.update(dt, self.ctx)
        for m in self.machinery:
            m.update(dt, self.ctx)
        for s in self.springs:
            s.update(dt, self.ctx)
        for t in self.triggers:
            t.update(dt, self.ctx)
        for pr in self.projectiles:
            if not pr.dead:
                pr.update(dt, self.ctx)

        # cleanup
        self.enemies = [e for e in self.enemies if not e.dead]
        self.pickups = [p for p in self.pickups if not p.dead]
        self.projectiles = [p for p in self.projectiles if not p.dead]

        # hazards (spikes / lava)
        self._check_hazards()

        # springs (after physics so the launch applies next frame cleanly)
        # (handled in spring.update)

        # camera
        self.camera.smooth = self.app.settings.camera_smooth
        self.camera.update(dt, self.player.rect.center, self.player.facing)

        self._update_common(dt)

        # distance stat (in tiles)
        self.app.stats.distance_walked += abs(self.player.vx) * dt / TILE

        # time played
        self.app.stats.time_played += dt

    def _update_common(self, dt: float, only_visual: bool = False) -> None:
        self.particles.update(dt)
        if not only_visual:
            # subtle ambient dust
            if int(self.run_time * 2) % 7 == 0:
                cam = self.camera
                x = cam.x + (self.player.cx - cam.x) * 0.5
                y = cam.y + (self.player.cy - cam.y) * 0.5
                self.particles.trail(x + math.sin(self.run_time * 3) * 80,
                                     y + math.cos(self.run_time * 2) * 50)

    def _check_hazards(self) -> None:
        p = self.player
        if p.invuln > 0 or self.dying:
            return
        pr = p.rect
        for h in self.level.hazards_near(pr):
            if pr.colliderect(h):
                p.hurt(self.ctx, 1, source_x=h.centerx)
                if self.dying or p.hp <= 0:
                    return
                return
        # fell out handled in player

    def _respawn(self) -> None:
        self.dying = False
        self.player.dead_flag_val = False
        x, y = self.checkpoint
        self.player.reset_at(x, y, keep_hp=True)
        # full heal on respawn would be too generous in hard mode
        if self.app.settings.difficulty == "easy":
            self.player.hp = st.MAX_HP + 1
        else:
            self.player.hp = st.MAX_HP
        self.camera.snap_to(*self.player.rect.center)
        self.particles.poof(x, y, 16)
        self.intro_t = 0.0

    def _show_results(self) -> None:
        from .results import ResultsState
        state = ResultsState(
            level_no=self.level_no,
            time_s=self.run_time,
            crystals=self.crystals,
            total_crystals=self.level.total_crystals,
            deaths=self.deaths,
            secret=self.secrets_found > 0,
            score=self.score,
        )
        state.app = self.app
        self.app.replace(state, mode="fade")

    # ------------------------------------------------------------------ #
    #  Draw
    # ------------------------------------------------------------------ #

    def draw(self, surf: pygame.Surface) -> None:
        cam = self.camera
        # Backdrop is drawn directly in screen space (it applies the camera
        # parallax itself), so it already tracks the camera.
        self.level.draw_backdrop(surf, cam.render_x, cam.render_y)

        # --- world layer (tiles + entities) -------------------------------
        # Drawn in WORLD coordinates onto a dedicated canvas, then blitted
        # with the camera offset. This guarantees the level, the player and
        # every entity move together with the camera.
        world = self._world_surf
        world.fill((0, 0, 0, 0))
        cam_rect = cam.visible_rect(margin=48)
        self.level.draw_tiles(world, cam_rect)

        # machinery & triggers
        for m in self.machinery:
            if not getattr(m, "dead", False):
                m.draw(world, self.ctx)
        for s in self.springs:
            s.draw(world, self.ctx)
        for t in self.triggers:
            t.draw(world, self.ctx)

        # pickups
        for p in self.pickups:
            if not p.dead:
                p.draw(world, self.ctx)

        # enemies
        for e in self.enemies:
            if not e.dead:
                e.draw(world, self.ctx)

        # projectiles
        for pr in self.projectiles:
            if not pr.dead:
                pr.draw(world, self.ctx)

        # player
        if not self.dying:
            self.player.draw(world, self.ctx)

        # Composite the camera-shifted world onto the screen.
        surf.blit(world, (-int(cam.render_x), -int(cam.render_y)))

        # particles
        self.particles.draw(surf, cam)
        self._draw_float_texts(surf)

        # vignette-ish border
        self._draw_hud(surf)

        # intro banner
        if self.intro_t > 0:
            self._draw_intro(surf)

        # control hint
        if self.hint_t > 0 and self.app.settings.show_controls_hint and self.hint:
            a = min(1.0, self.hint_t)
            col = tuple(int(c * a) for c in (255, 255, 255))
            draw_text_c(surf, self.hint, st.INTERNAL_W // 2, st.INTERNAL_H - 54, 7, col)

        # minimap overlay
        if self.show_map and not self.paused and not self.dying:
            self._draw_minimap(surf)

        # pause overlay
        if self.paused and self.pause_state is not None:
            self.pause_state.draw(surf)

        # death flash
        if self.dying:
            k = max(0.0, self.respawn_t / st.DEATH_RESPAWN_DELAY)
            if k > 0.6:
                a = int(255 * (1 - (k - 0.6) / 0.4))
                ov = pygame.Surface((st.INTERNAL_W, st.INTERNAL_H), pygame.SRCALPHA)
                ov.fill((255, 255, 255, max(0, a)))
                surf.blit(ov, (0, 0))

        if self.finished:
            self._draw_finish_flash(surf)

        # palette invert
        if self.app.settings.invert_palette:
            surf.blit(_invert_surface(surf), (0, 0))

    # -- Minimap (TAB) -----------------------------------------------------

    def _build_minimap(self) -> None:
        """Rasterise the level once; live markers are drawn on top."""
        tm = self.level.tilemap
        w, h = tm.width, tm.height
        px = 2
        surf = pygame.Surface((w * px, h * px), pygame.SRCALPHA)
        for ty in range(h):
            for tx in range(w):
                ch = tm.char(tx, ty)
                if ch in SOLID_CHARS:
                    col = (150, 150, 150)
                elif ch in HAZARD_CHARS:
                    col = (255, 255, 255)
                elif ch in ONESHOT_CHARS or ch in LADDER_CHARS:
                    col = (95, 95, 95)
                elif ch in ("M", "N", "$", "X", "!", "D", "Q"):
                    col = (200, 200, 200)
                else:
                    continue
                surf.fill(col, (tx * px, ty * px, px, px))
        if self.level.finish:
            fx, fy = self.level.finish
            surf.fill((255, 255, 255), (fx * px - 1, fy * px - 1, px + 2, px + 2))
        for spec in self.level.specs:
            if spec.kind == "checkpoint":
                surf.fill((110, 110, 220), (spec.tx * px, spec.ty * px, px, px))
        self._map_surf = surf

    def _draw_minimap(self, surf: pygame.Surface) -> None:
        if self._map_surf is None:
            return
        mw, mh = self._map_surf.get_size()
        pad = 14
        pw, ph = mw + pad * 2, mh + pad * 2 + 14
        px0 = (st.INTERNAL_W - pw) // 2
        py0 = (st.INTERNAL_H - ph) // 2
        pygame.draw.rect(surf, (0, 0, 0), pygame.Rect(px0, py0, pw, ph))
        pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(px0, py0, pw, ph), 1)
        surf.blit(self._map_surf, (px0 + pad, py0 + pad))
        if self.player and int(self.run_time * 4) % 2 == 0:
            tx = self.player.cx / TILE * 2
            ty = self.player.cy / TILE * 2
            pygame.draw.rect(surf, (255, 255, 255),
                             pygame.Rect(px0 + pad + int(tx) - 2,
                                         py0 + pad + int(ty) - 2, 5, 5))
        draw_text_c(surf, "MAP - TAB TO CLOSE", st.INTERNAL_W // 2,
                    py0 + ph - 11, 6, (170, 170, 170))

    # -- HUD ---------------------------------------------------------------

    def _draw_hud(self, surf: pygame.Surface) -> None:
        # hearts / hp
        max_hp = st.MAX_HP + (1 if self.app.settings.difficulty == "easy" else 0)
        x, y = 8, 7
        store = get_store()
        for i in range(max_hp):
            filled = i < self.player.hp
            # heart drawn as two dots + triangle (procedural 1-bit heart)
            self._heart(surf, x + i * 13, y, filled)
        # energy label
        draw_text(surf, f"x{self.player.hp}", x + max_hp * 13 + 2, y + 3, 8, st.WHITE)

        # crystals
        gem_img = store.tile(T["gem_small"])
        surf.blit(gem_img, (st.INTERNAL_W - 66, 2))
        pulse = 1 if self._hud_pulse > 0 else 0
        draw_text(surf, f"{self.crystals:3d}", st.INTERNAL_W - 48, 4 + pulse, 10, st.WHITE)

        # timer
        draw_text(surf, f"{self.run_time:6.1f}", st.INTERNAL_W // 2, 5, 9, st.WHITE, "center")

        # score
        draw_text(surf, f"{self.score:06d}", st.INTERNAL_W - 8, 20, 8, st.MID, "right")

        # combo
        if self._combo_t > 0 and self._combo >= 3:
            draw_text(surf, f"COMBO x{self._combo}", st.INTERNAL_W // 2, 20, 8,
                      st.WHITE, "center")

        # level progress bar (position through the level)
        frac = self.player.rect.centerx / max(1, self.level.world_w)
        bar = pygame.Rect(8, st.INTERNAL_H - 12, st.INTERNAL_W - 16, 4)
        pygame.draw.rect(surf, (60, 60, 60), bar, 1)
        fill = int((bar.w - 2) * max(0.0, min(1.0, frac)))
        if fill:
            pygame.draw.rect(surf, st.WHITE, pygame.Rect(bar.x + 1, bar.y + 1, fill, 2))
        # finish marker
        fx = self.level.finish_px()[0] / max(1, self.level.world_w)
        mx = bar.x + int((bar.w - 2) * fx)
        pygame.draw.rect(surf, st.WHITE, pygame.Rect(mx - 1, bar.y - 2, 3, 8))

        # checkpoint flash
        if self.checkpoint_t > 0:
            a = self.checkpoint_t
            c = tuple(int(v * a) for v in (255, 255, 255))
            draw_text_c(surf, "CHECKPOINT", st.INTERNAL_W // 2, 74, 10, c)

        # secret counter
        if self.level.secret_count:
            got = sum(1 for p in self.pickups if isinstance(p, SecretStar) and p.dead)
            got += self.secrets_found
            draw_text(surf, f"SECRETS {min(got, self.level.secret_count)}/"
                            f"{self.level.secret_count}", 8, 20, 7, st.MID)

    @staticmethod
    def _heart(surf, x, y, filled) -> None:
        c = (255, 255, 255) if filled else (90, 90, 90)
        if filled:
            pygame.draw.rect(surf, c, pygame.Rect(x + 1, y, 3, 2))
            pygame.draw.rect(surf, c, pygame.Rect(x + 6, y, 3, 2))
            pygame.draw.rect(surf, c, pygame.Rect(x, y + 1, 10, 3))
            pygame.draw.rect(surf, c, pygame.Rect(x + 1, y + 4, 8, 2))
            pygame.draw.rect(surf, c, pygame.Rect(x + 3, y + 6, 4, 2))
            pygame.draw.rect(surf, c, pygame.Rect(x + 4, y + 8, 2, 1))
        else:
            pygame.draw.rect(surf, c, pygame.Rect(x + 1, y, 3, 2), 1)
            pygame.draw.rect(surf, c, pygame.Rect(x + 6, y, 3, 2), 1)
            pygame.draw.rect(surf, c, pygame.Rect(x, y + 1, 10, 4), 1)

    def _draw_float_texts(self, surf: pygame.Surface) -> None:
        for t in self.particles.texts:
            a = t["life"] / t["max_life"]
            img = fonts.render(t["text"], t["size"],
                               tuple(int(c * min(1.0, a * 1.6)) for c in t["color"]))
            x, y = self.camera.world_to_screen(t["x"], t["y"])
            surf.blit(img, img.get_rect(center=(int(x), int(y))))

    def _draw_intro(self, surf: pygame.Surface) -> None:
        k = self.intro_t / 1.8
        if k > 0.85:
            a = (1.85 - k) / 1.0
        elif k < 0.25:
            a = k / 0.25
        else:
            a = 1.0
        a = max(0.0, min(1.0, a))
        c = tuple(int(v * a) for v in (255, 255, 255))
        cm = tuple(int(v * a) for v in (140, 140, 140))
        # banner
        w = 300
        r = pygame.Rect(st.INTERNAL_W // 2 - w // 2, 92, w, 44)
        ov = pygame.Surface((r.w, r.h), pygame.SRCALPHA)
        ov.fill((0, 0, 0, int(180 * a)))
        surf.blit(ov, r.topleft)
        pygame.draw.rect(surf, c, r, 1)
        draw_text_c(surf, f"LEVEL {self.level_no:02d}", r.centerx, r.y + 8, 8, cm)
        draw_text_c(surf, self.meta.name.upper(), r.centerx, r.y + 20, 14, c)
        draw_text_c(surf, self.meta.subtitle, r.centerx, r.y + 36, 7, cm)

    def _draw_finish_flash(self, surf: pygame.Surface) -> None:
        k = min(1.0, self.finish_t / 1.2)
        # iris of particles already emitted; draw a growing white ring
        cx, cy = self.player.cx - self.camera.render_x, self.player.cy - self.camera.render_y
        r = int(k * 400)
        pygame.draw.circle(surf, (255, 255, 255), (int(cx), int(cy)), r, 2)
        if k > 0.55:
            a = int(255 * ((k - 0.55) / 0.45))
            ov = pygame.Surface((st.INTERNAL_W, st.INTERNAL_H), pygame.SRCALPHA)
            ov.fill((255, 255, 255, min(255, a)))
            surf.blit(ov, (0, 0))


class _Switch:
    """Lever that opens the level's doors when touched."""

    def __init__(self, x: int, y: int, state: GameplayState) -> None:
        self.rect = pygame.Rect(x, y, TILE, TILE)
        self.state = state
        self.on = False
        self.anim_t = 0.0
        self.gravity_enabled = False

    def update(self, dt: float, ctx) -> None:
        self.anim_t += dt
        if not self.on and self.rect.colliderect(self.state.player.rect):
            self.on = True
            self.state.doors_open = True
            audio.play("switch")
            self.state.particles.burst(self.rect.centerx, self.rect.centery, 12,
                                       speed=90, life=0.5, size=2, gravity=100)
            self.state.particles.floating_text(self.rect.centerx, self.rect.top - 6,
                                               "OPEN!")

    def draw(self, surf: pygame.Surface, ctx) -> None:
        store = get_store()
        # lever base
        pygame.draw.rect(surf, (255, 255, 255), self.rect, 1)
        # handle flips when on
        cx, cy = self.rect.centerx, self.rect.centery
        if self.on:
            pygame.draw.line(surf, (255, 255, 255), (cx, cy + 3), (cx + 5, cy - 4), 2)
            pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(cx + 4, cy - 6, 3, 3))
        else:
            pygame.draw.line(surf, (255, 255, 255), (cx, cy + 3), (cx - 5, cy - 4), 2)
            pygame.draw.rect(surf, (255, 255, 255), pygame.Rect(cx - 7, cy - 6, 3, 3))
        # glow when active
        if self.on and int(self.anim_t * 6) % 2 == 0:
            pygame.draw.rect(surf, (255, 255, 255), self.rect.inflate(4, 4), 1)


_INV_CACHE: Dict[int, pygame.Surface] = {}


def _invert_surface(surf: pygame.Surface) -> pygame.Surface:
    """Invert the internal surface (white<->black) — cached per frame size."""
    key = surf.get_width() * 10007 + surf.get_height()
    inv = _INV_CACHE.get(key)
    if inv is None or inv.get_size() != surf.get_size():
        inv = pygame.Surface(surf.get_size())
        _INV_CACHE[key] = inv
    inv.fill((255, 255, 255))
    inv.blit(surf, (0, 0), special_flags=pygame.BLEND_RGB_SUB)
    return inv
