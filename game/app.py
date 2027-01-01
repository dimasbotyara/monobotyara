"""Application shell: window, main loop, state stack, global services."""

from __future__ import annotations

import sys
import time
from typing import Dict, List, Optional

import pygame

from . import assets, audio, fonts, paths, saves, settings as st
from .achievements import AchievementTracker
from .inputmap import InputMap
from .ui import Fader, Toast, invert_surface


class App:
    """Owns everything that outlives a single game state."""

    def __init__(self) -> None:
        paths.ensure_dirs()

        # --- persistent data ---
        self.settings = saves.Settings.load()
        self.progress = saves.Progress.load()
        self.achievement_state = saves.AchievementState.load()
        self.stats = saves.Stats.load()
        self.achievements = AchievementTracker(self.achievement_state)
        self.input_map = InputMap(self.settings.keybinds)

        # --- video ---
        pygame.init()
        # gamepad (optional): opened here, polled every frame
        self.pad = None
        self._pad_prev: Dict[int, bool] = {}
        self._pad_hat_prev = (0, 0)
        try:
            pygame.joystick.init()
            if pygame.joystick.get_count() > 0:
                self.pad = pygame.joystick.Joystick(0)
                self.pad.init()
        except pygame.error:
            self.pad = None
        self.input_map.attach_pad(self.pad)
        pygame.display.set_caption(f"{st.GAME_TITLE} — {st.GAME_SUBTITLE}")
        self._apply_video_mode()

        self.window = pygame.display.get_surface()
        # internal pixel surface (the actual game resolution)
        self.surface = pygame.Surface((st.INTERNAL_W, st.INTERNAL_H)).convert()

        self.clock = pygame.time.Clock()
        self.running = True
        self.dt = 0.0
        self.frame = 0
        self.fps = 60.0
        self._fps_smooth = 60.0

        # --- services ---
        self.audio = audio.get_server()
        self.audio.init()
        self.audio.sfx_volume = self.settings.sfx_volume
        self.audio.music_volume = self.settings.music_volume
        self.audio.preload()
        self.audio.set_sfx_volume(self.settings.sfx_volume)
        self.audio.set_music_volume(self.settings.music_volume)

        fonts.set_font(self.settings.font_name)

        # --- state stack ---
        self.states: List = []
        self.fader = Fader()
        self.toasts: List[Toast] = []
        self.paused = False
        self.screenshot_flash = 0.0
        self.time_played_session = 0.0

        # mouse cursor from the Kenney pack (scaled)
        store = assets.load_all()
        cur = store.cursors.get("arrow")
        if cur is not None:
            try:
                pygame.mouse.set_cursor(pygame.SYSTEM_CURSOR_ARROW)
                # custom cursor drawn only when the OS cursor is hidden
            except pygame.error:
                pass

    # -- video -------------------------------------------------------------

    def _apply_video_mode(self) -> None:
        scale = self.settings.scale if self.settings.scale in st.SCALES else 2
        size = (st.INTERNAL_W * scale, st.INTERNAL_H * scale)
        flags = pygame.RESIZABLE
        if self.settings.fullscreen:
            flags |= pygame.FULLSCREEN
        try:
            pygame.display.set_mode(size, flags)
        except pygame.error:
            pygame.display.set_mode((st.INTERNAL_W * 2, st.INTERNAL_H * 2))

    def apply_settings(self) -> None:
        """Re-apply video/audio options after the settings screen."""
        self._apply_video_mode()
        self.window = pygame.display.get_surface()
        self.audio.set_sfx_volume(self.settings.sfx_volume)
        self.audio.set_music_volume(self.settings.music_volume)
        fonts.set_font(self.settings.font_name)
        self.settings.save()

    def toggle_fullscreen(self) -> None:
        self.settings.fullscreen = not self.settings.fullscreen
        self.apply_settings()

    # -- states ------------------------------------------------------------

    def push(self, state, *, fade: bool = True, mode: str = "fade") -> None:
        def _push():
            state.app = self
            if hasattr(state, "on_enter"):
                state.on_enter()
            self.states.append(state)
            self.fader.fade_in(mode)

        if fade:
            self.fader.fade_out(_push, mode)
        else:
            _push()

    def replace(self, state, *, fade: bool = True, mode: str = "fade") -> None:
        def _swap():
            while self.states:
                old = self.states.pop()
                if hasattr(old, "on_exit"):
                    old.on_exit()
            state.app = self
            if hasattr(state, "on_enter"):
                state.on_enter()
            self.states.append(state)
            self.fader.fade_in(mode)

        if fade:
            self.fader.fade_out(_swap, mode)
        else:
            _swap()

    def pop(self, *, fade: bool = True) -> None:
        def _pop():
            if self.states:
                old = self.states.pop()
                if hasattr(old, "on_exit"):
                    old.on_exit()
            if self.states and hasattr(self.states[-1], "on_resume"):
                self.states[-1].on_resume()
            self.fader.fade_in()

        if fade:
            self.fader.fade_out(_pop)
        else:
            _pop()

    @property
    def state(self):
        return self.states[-1] if self.states else None

    # -- toasts ------------------------------------------------------------

    def toast(self, title: str, body: str) -> None:
        self.toasts.append(Toast(title, body))

    def _drain_achievements(self) -> None:
        """Show toasts for any achievement unlocked by polling or direct calls."""
        while True:
            ach = self.achievements.pop_toast()
            if ach is None:
                break
            self.toast(ach.name, ach.desc)
            self.audio.play("achievement")
            self.achievement_state.save()

    def check_achievement(self, ach_id: str) -> None:
        self.achievements.grant(ach_id)
        self._drain_achievements()

    # -- persistence -------------------------------------------------------

    def save_all(self) -> None:
        self.settings.save()
        self.progress.save()
        self.achievement_state.save()
        self.stats.save()

    # -- screenshots -------------------------------------------------------

    def screenshot(self) -> None:
        name = time.strftime("shot_%Y%m%d_%H%M%S.png")
        path = paths.SCREENSHOT_DIR / name
        try:
            pygame.image.save(self.surface, str(path))
            self.screenshot_flash = 0.35
        except pygame.error:
            pass

    # -- main loop ---------------------------------------------------------

    def run(self, first_state) -> None:
        self.push(first_state, fade=False)
        self.fader.t = 0.0
        self.fader.direction = 0

        while self.running and self.states:
            self.dt = self.clock.tick(self.settings.fps_limit or 0) / 1000.0
            # clamp big hitches (window drag, etc.)
            self.dt = min(self.dt, 1 / 20)
            self.frame += 1
            self.time_played_session += self.dt
            self._fps_smooth += (self.clock.get_fps() - self._fps_smooth) * 0.05

            events = pygame.event.get()
            events = self._expand_pad(events)
            self._global_events(events)

            # achievement polling (cheap, every frame); drain unlock toasts
            self.achievements.poll(self.stats, self.progress, self.dt)
            self._drain_achievements()

            # update current state
            state = self.state
            if state is not None and not self.fader.black:
                if hasattr(state, "handle_events"):
                    state.handle_events(events)
                if hasattr(state, "update"):
                    state.update(self.dt)
            elif state is not None:
                # during full black still process events so nothing feels stuck
                if hasattr(state, "handle_events"):
                    state.handle_events(events)

            self.fader.update(self.dt)

            # draw
            self.surface.fill(st.BLACK)
            if state is not None and hasattr(state, "draw"):
                state.draw(self.surface)
            self._draw_toasts()
            self.fader.draw(self.surface)
            self._draw_hud_overlay()
            # Palette invert is a global display option, not gameplay-only.
            if self.settings.invert_palette:
                self.surface.blit(invert_surface(self.surface), (0, 0))

            # blit to window (scale nearest for crisp pixels)
            scaled = pygame.transform.scale(self.surface, self.window.get_size())
            self.window.blit(scaled, (0, 0))
            pygame.display.flip()

        self.save_all()
        pygame.quit()

    # -- global event handling --------------------------------------------

    def _expand_pad(self, events: List[pygame.event.Event]):
        """Turn gamepad edges into keyboard events so every screen works.

        Movement held-state is polled separately inside ``InputMap``; this
        only provides the press/release edges menus and actions rely on.
        """
        if self.pad is None:
            return events
        try:
            n_btn = self.pad.get_numbuttons()
            n_hat = self.pad.get_numhats()
        except pygame.error:
            self.pad = None
            self.input_map.attach_pad(None)
            return events

        out = list(events)
        btn_keys = {
            0: pygame.K_SPACE,      # A  — confirm / jump
            1: pygame.K_ESCAPE,     # B  — back / pause
            2: pygame.K_e,          # X  — interact
            3: pygame.K_TAB,        # Y  — map
            4: pygame.K_TAB,        # LB — map
            5: pygame.K_r,          # RB — restart
            6: pygame.K_BACKSPACE,  # select — restart (alt)
            7: pygame.K_ESCAPE,     # start — pause
        }
        for bi, key in btn_keys.items():
            if bi >= n_btn:
                continue
            down = bool(self.pad.get_button(bi))
            was = self._pad_prev.get(bi, False)
            if down and not was:
                out.append(pygame.event.Event(pygame.KEYDOWN, key=key, mod=0))
            elif was and not down:
                out.append(pygame.event.Event(pygame.KEYUP, key=key, mod=0))
            self._pad_prev[bi] = down

        if n_hat >= 1:
            hx, hy = self.pad.get_hat(0)
            px, py = self._pad_hat_prev
            edges = (
                (hx < 0, px < 0, pygame.K_LEFT),
                (hx > 0, px > 0, pygame.K_RIGHT),
                (hy > 0, py > 0, pygame.K_UP),
                (hy < 0, py < 0, pygame.K_DOWN),
            )
            for now, was, key in edges:
                if now and not was:
                    out.append(pygame.event.Event(pygame.KEYDOWN, key=key, mod=0))
                elif was and not now:
                    out.append(pygame.event.Event(pygame.KEYUP, key=key, mod=0))
            self._pad_hat_prev = (hx, hy)
        return out

    def _global_events(self, events: List[pygame.event.Event]) -> None:
        for ev in events:
            if ev.type == pygame.QUIT:
                self.running = False
            elif ev.type == pygame.VIDEORESIZE and not self.settings.fullscreen:
                # keep pixel-perfect scale: re-set the mode
                self._apply_video_mode()
                self.window = pygame.display.get_surface()
            elif ev.type == pygame.KEYDOWN:
                if ev.key == pygame.K_F11:
                    self.toggle_fullscreen()
                elif ev.key == pygame.K_F12:
                    self.screenshot()
                elif ev.key == pygame.K_F10:
                    self.settings.invert_palette = not self.settings.invert_palette
                    self.settings.save()

    # -- overlays ----------------------------------------------------------

    def _draw_toasts(self) -> None:
        alive: List[Toast] = []
        for i, t in enumerate(self.toasts):
            t.update(self.dt)
            if not t.done:
                t.y_offset = i * 40
                t.draw(self.surface)
                alive.append(t)
        self.toasts = alive

    def _draw_hud_overlay(self) -> None:
        if self.screenshot_flash > 0:
            self.screenshot_flash -= self.dt
            pygame.draw.rect(self.surface, st.WHITE,
                             pygame.Rect(0, 0, st.INTERNAL_W, st.INTERNAL_H), 4)
        if self.settings.show_fps:
            from .ui import draw_text
            draw_text(self.surface, f"{self._fps_smooth:5.1f} FPS", 4, 2, 7, st.MID)
