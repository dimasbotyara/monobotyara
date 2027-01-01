"""Base state + shared menu navigation behaviour."""

from __future__ import annotations

from typing import List, Optional

import pygame

from .. import audio
from .. import settings as st
from ..ui import Button, Choice, Slider, Toggle, draw_text


class State:
    """Everything a screen can implement (all methods optional)."""

    app = None  # injected by App.push

    def on_enter(self) -> None:  # pragma: no cover - hook
        pass

    def on_exit(self) -> None:  # pragma: no cover - hook
        pass

    def on_resume(self) -> None:  # pragma: no cover - hook
        pass

    def handle_events(self, events: List[pygame.event.Event]) -> None:  # pragma: no cover
        pass

    def update(self, dt: float) -> None:  # pragma: no cover
        pass

    def draw(self, surf: pygame.Surface) -> None:  # pragma: no cover
        pass


class MenuState(State):
    """State with a vertical list of selectable widgets (mouse + keyboard)."""

    def __init__(self) -> None:
        self.widgets: List = []
        self.index: int = 0
        self._mouse_used: bool = False

    # -- widget management -------------------------------------------------

    def add(self, widget):
        self.widgets.append(widget)
        return widget

    def clear_widgets(self) -> None:
        self.widgets.clear()
        self.index = 0

    # -- navigation --------------------------------------------------------

    def move(self, delta: int) -> None:
        if not self.widgets:
            return
        n = len(self.widgets)
        for _ in range(n):
            self.index = (self.index + delta) % n
            w = self.widgets[self.index]
            if w.enabled and w.visible:
                break
        audio.play("select", volume_scale=0.5)

    def current(self):
        if 0 <= self.index < len(self.widgets):
            return self.widgets[self.index]
        return None

    def activate(self) -> None:
        w = self.current()
        if w is None or not w.enabled:
            audio.play("error", volume_scale=0.5)
            return
        if isinstance(w, Button) and w.on_click:
            audio.play("confirm", volume_scale=0.7)
            w.on_click()
        elif isinstance(w, Toggle):
            audio.play("confirm", volume_scale=0.7)
            w.flip()
        elif isinstance(w, Choice):
            audio.play("select", volume_scale=0.7)
            w.step(1)
        elif isinstance(w, Slider):
            w.nudge(0.1)

    # -- events ------------------------------------------------------------

    def _to_internal(self, pos):
        """Convert window pixel coords to the internal 640x360 surface."""
        if self.app is None:
            return pos
        ww, wh = self.app.window.get_size()
        if ww <= 0 or wh <= 0:
            return pos
        return (int(pos[0] * st.INTERNAL_W / ww),
                int(pos[1] * st.INTERNAL_H / wh))

    def handle_menu_events(self, events: List[pygame.event.Event]) -> None:
        # Pre-convert pointer coordinates into the internal surface space.
        converted: List[pygame.event.Event] = []
        for ev in events:
            if ev.type in (pygame.MOUSEBUTTONDOWN, pygame.MOUSEBUTTONUP,
                           pygame.MOUSEMOTION):
                ev = pygame.event.Event(ev.type, {**ev.__dict__,
                                                  "pos": self._to_internal(ev.pos)})
            converted.append(ev)
        events = converted

        for ev in events:
            if ev.type == pygame.KEYDOWN:
                if ev.key in (pygame.K_UP, pygame.K_w):
                    self.move(-1)
                    self._mouse_used = False
                elif ev.key in (pygame.K_DOWN, pygame.K_s):
                    self.move(1)
                    self._mouse_used = False
                elif ev.key in (pygame.K_RETURN, pygame.K_KP_ENTER, pygame.K_SPACE):
                    self.activate()
                elif ev.key in (pygame.K_LEFT, pygame.K_a):
                    self._nudge(-1)
                elif ev.key in (pygame.K_RIGHT, pygame.K_d):
                    self._nudge(1)
                elif ev.key == pygame.K_ESCAPE:
                    self.on_back()
            elif ev.type == pygame.MOUSEMOTION:
                self._hover_mouse(ev.pos)
            elif ev.type == pygame.MOUSEWHEEL:
                # pygame reports positive ev.y for scrolling up
                self.move(-1 if ev.y > 0 else 1)
                self._mouse_used = False

        # route clicks to widgets
        for ev in events:
            if ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
                for i, w in enumerate(self.widgets):
                    if w.enabled and w.visible and w.rect.collidepoint(ev.pos):
                        self.index = i
                        self._mouse_used = True
                        res = w.handle(ev)
                        if res == "click" and isinstance(w, (Button, Toggle, Choice, Slider)):
                            if isinstance(w, (Button,)):
                                audio.play("confirm", volume_scale=0.7)
                            else:
                                audio.play("select", volume_scale=0.7)
                        break
            else:
                for w in self.widgets:
                    w.handle(ev)

    def _nudge(self, delta: int) -> None:
        w = self.current()
        if isinstance(w, Slider):
            audio.play("select", volume_scale=0.4)
            w.nudge(delta * 0.1)
        elif isinstance(w, Choice):
            audio.play("select", volume_scale=0.5)
            w.step(delta)
        elif isinstance(w, Toggle):
            audio.play("select", volume_scale=0.5)
            w.flip()

    def _hover_mouse(self, pos) -> None:
        for i, w in enumerate(self.widgets):
            if w.enabled and w.visible and w.rect.collidepoint(pos):
                if i != self.index:
                    self.index = i
                    self._mouse_used = True
                    audio.play("select", volume_scale=0.35)
                break

    def on_back(self) -> None:  # pragma: no cover - override
        self.app.pop()

    # -- shared drawing ----------------------------------------------------

    def draw_widgets(self, surf: pygame.Surface) -> None:
        m = self._to_internal(pygame.mouse.get_pos())
        for i, w in enumerate(self.widgets):
            hovered = w.rect.collidepoint(m)
            w.draw(surf, hovered, i == self.index)

    def draw_title(self, surf: pygame.Surface, title: str, subtitle: str = "") -> None:
        draw_text(surf, title, st.INTERNAL_W // 2, 26, 18, st.WHITE, "center")
        if subtitle:
            draw_text(surf, subtitle, st.INTERNAL_W // 2, 50, 8, st.MID, "center")
        pygame.draw.line(surf, st.WHITE, (120, 64), (st.INTERNAL_W - 120, 64))
