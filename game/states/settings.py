"""Settings screen: audio, video, font, gameplay toggles, difficulty."""

from __future__ import annotations

from typing import List

import pygame

from .. import fonts, paths, settings as st
from ..ui import Button, Choice, Slider, Toggle, draw_text, panel
from .base import MenuState as MenuBase


class SettingsState(MenuBase):
    def on_enter(self) -> None:
        s = self.app.settings
        self.clear_widgets()
        self.tab = 0
        self.tabs = ["AUDIO", "VIDEO", "GAMEPLAY"]
        self._build_audio()
        self.index = 0

    # -- builders ----------------------------------------------------------

    def _build_audio(self) -> None:
        self.clear_widgets()
        s = self.app.settings
        x, w = 170, 300
        y = 96
        self.add(Slider((x, y, w, 16), "EFFECTS", s.sfx_volume,
                        on_change=self._sfx))
        self.add(Slider((x, y + 26, w, 16), "MUSIC", s.music_volume,
                        on_change=self._music))
        self.add(Button((x, y + 52, w, 20), "SOUND TEST >",
                        on_click=self._jukebox))
        self.add(Button((x, y + 78, w, 20), "< BACK TO MENU >", on_click=self._back))

    def _jukebox(self) -> None:
        from .jukebox import JukeboxState
        self.app.push(JukeboxState())

    def _build_video(self) -> None:
        self.clear_widgets()
        s = self.app.settings
        x, w = 170, 300
        y = 96
        font_names = list(paths.FONT_CHOICES)
        cur_font = font_names.index(s.font_name) if s.font_name in font_names else 0
        self.add(Choice((x, y, w, 16), "UI FONT", font_names, cur_font,
                        on_change=self._font))
        scale_opts = [f"X{n}" for n in st.SCALES]
        self.add(Choice((x, y + 24, w, 16), "WINDOW SCALE", scale_opts,
                        list(st.SCALES).index(s.scale) if s.scale in st.SCALES else 1,
                        on_change=self._scale))
        self.add(Choice((x, y + 48, w, 16), "FPS LIMIT", ["60", "120", "144", "UNCAPPED"],
                        {60: 0, 120: 1, 144: 2, 0: 3}.get(s.fps_limit, 0),
                        on_change=self._fps))
        self.add(Toggle((x, y + 72, w, 16), "FULLSCREEN  [F11]", s.fullscreen,
                        on_change=self._fullscreen))
        self.add(Toggle((x, y + 96, w, 16), "SHOW FPS", s.show_fps,
                        on_change=lambda v: self._set("show_fps", v)))
        self.add(Toggle((x, y + 120, w, 16), "INVERT PALETTE  [F10]", s.invert_palette,
                        on_change=self._invert))
        self.add(Button((x, y + 150, w, 20), "< BACK TO MENU >", on_click=self._back))

    def _build_gameplay(self) -> None:
        self.clear_widgets()
        s = self.app.settings
        x, w = 170, 300
        y = 96
        self.add(Toggle((x, y, w, 16), "SCREEN SHAKE", s.screen_shake,
                        on_change=lambda v: self._set("screen_shake", v)))
        self.add(Toggle((x, y + 24, w, 16), "SMOOTH CAMERA", s.camera_smooth,
                        on_change=self._camera_smooth))
        self.add(Toggle((x, y + 48, w, 16), "CONTROL HINTS", s.show_controls_hint,
                        on_change=lambda v: self._set("show_controls_hint", v)))
        self.add(Choice((x, y + 76, w, 16), "DIFFICULTY",
                        ["EASY", "NORMAL", "HARD"],
                        {"easy": 0, "normal": 1, "hard": 2}.get(s.difficulty, 1),
                        on_change=self._difficulty))
        self.add(Button((x, y + 106, w, 20), "KEY BINDINGS >", on_click=self._controls))
        self.add(Button((x, y + 136, w, 20), "< BACK TO MENU >", on_click=self._back))

    # -- tab switching -----------------------------------------------------

    def _show_tab(self, i: int) -> None:
        self.tab = i % len(self.tabs)
        if self.tab == 0:
            self._build_audio()
        elif self.tab == 1:
            self._build_video()
        else:
            self._build_gameplay()
        self.index = 0

    # -- callbacks ---------------------------------------------------------

    def _sfx(self, v: float) -> None:
        self.app.settings.sfx_volume = v
        self.app.audio.set_sfx_volume(v)
        self.app.settings.save()

    def _music(self, v: float) -> None:
        self.app.settings.music_volume = v
        self.app.audio.set_music_volume(v)
        self.app.settings.save()

    def _font(self, idx: int) -> None:
        name = paths.FONT_CHOICES[idx]
        self.app.settings.font_name = name
        fonts.set_font(name)
        self.app.settings.save()
        self.app.check_achievement("settings_font")
        self.app.audio.play("confirm")

    def _scale(self, idx: int) -> None:
        self.app.settings.scale = st.SCALES[idx]
        self.app.apply_settings()

    def _fps(self, idx: int) -> None:
        self.app.settings.fps_limit = st.FPS_LIMIT_OPTIONS[idx]
        self.app.settings.save()

    def _fullscreen(self, v: bool) -> None:
        self.app.settings.fullscreen = v
        self.app.apply_settings()

    def _invert(self, v: bool) -> None:
        self.app.settings.invert_palette = v
        self.app.settings.save()
        if v:
            self.app.check_achievement("invert")

    def _camera_smooth(self, v: bool) -> None:
        self.app.settings.camera_smooth = v
        self.app.settings.save()

    def _difficulty(self, idx: int) -> None:
        self.app.settings.difficulty = ("easy", "normal", "hard")[idx]
        self.app.settings.save()

    def _set(self, field: str, v) -> None:
        setattr(self.app.settings, field, v)
        self.app.settings.save()

    def _controls(self) -> None:
        from .controls import ControlsState
        self.app.push(ControlsState())

    def _back(self) -> None:
        self.app.pop()

    # -- loop --------------------------------------------------------------

    def handle_events(self, events: List[pygame.event.Event]) -> None:
        for ev in events:
            if ev.type == pygame.KEYDOWN and ev.key in (pygame.K_q, pygame.K_TAB):
                pass
        self.handle_menu_events(events)
        # Tab switches tabs (handled after menu nav so it wins)
        for ev in events:
            if ev.type == pygame.KEYDOWN and ev.key in (pygame.K_TAB, pygame.K_PAGEUP,
                                                        pygame.K_PAGEDOWN):
                d = -1 if ev.key == pygame.K_PAGEUP else 1
                self._show_tab(self.tab + d)

    def on_back(self) -> None:
        self.app.pop()

    def draw(self, surf: pygame.Surface) -> None:
        surf.fill(st.BLACK)
        # header with tabs
        draw_text(surf, "SETTINGS", 24, 18, 16, st.WHITE)
        tab_x = 300
        for i, name in enumerate(self.tabs):
            active = i == self.tab
            label = f"[{name}]" if active else f" {name} "
            img = fonts.render(label, 9, st.WHITE if active else st.MID)
            surf.blit(img, (tab_x, 24))
            tab_x += img.get_width() + 12
        pygame.draw.line(surf, st.WHITE, (24, 46), (st.INTERNAL_W - 24, 46))

        # hint line
        draw_text(surf, "LEFT/RIGHT = CHANGE   TAB = NEXT PAGE   ESC = BACK",
                  24, st.INTERNAL_H - 40, 7, (90, 90, 90))

        # live preview of the selected font
        self._draw_font_preview(surf)

        self.draw_widgets(surf)

        # decorative panel behind widgets
        # (drawn after would cover; so draw border-only around area first)

    def _draw_font_preview(self, surf: pygame.Surface) -> None:
        r = pygame.Rect(st.INTERNAL_W - 190, 70, 166, 60)
        pygame.draw.rect(surf, st.WHITE, r, 1)
        draw_text(surf, "PREVIEW", r.x + 6, r.y + 5, 7, st.MID)
        draw_text(surf, "The quick brown fox", r.x + 6, r.y + 18, 9, st.WHITE)
        draw_text(surf, "jumps over 12345!", r.x + 6, r.y + 34, 9, st.WHITE)
        draw_text(surf, self.app.settings.font_name, r.x + 6, r.y + 48, 6, st.MID)
