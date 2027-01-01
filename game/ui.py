"""Tiny immediate-mode-ish UI toolkit for the 1-bit menus.

Widgets draw themselves onto the internal 640x360 surface, handle clicks /
keys, and play menu sounds.  Everything is monochrome: white strokes on
black, inverted (white bg / black text) when hovered or selected.
"""

from __future__ import annotations

import math
from typing import Callable, Dict, List, Optional, Sequence, Tuple

import pygame

from . import fonts
from . import settings as st

WHITE = (255, 255, 255)
BLACK = (0, 0, 0)
GREY = (128, 128, 128)
DIM = (72, 72, 72)

# ---------------------------------------------------------------------------
# Drawing helpers
# ---------------------------------------------------------------------------


def draw_text(surf: pygame.Surface, text: str, x: int, y: int, size: int = 8,
              color=WHITE, align: str = "left", *, shadow: bool = False) -> pygame.Rect:
    img = fonts.render(text, size, color)
    rect = img.get_rect()
    if align == "center":
        rect.centerx = x
    elif align == "right":
        rect.right = x
    else:
        rect.left = x
    rect.y = y
    if shadow:
        sh = fonts.render(text, size, (60, 60, 60))
        surf.blit(sh, (rect.x + 1, rect.y + 1))
    surf.blit(img, rect)
    return rect


def draw_text_c(surf: pygame.Surface, text: str, cx: int, cy: int, size: int = 8,
                color=WHITE) -> pygame.Rect:
    img = fonts.render(text, size, color)
    rect = img.get_rect(center=(cx, cy))
    surf.blit(img, rect)
    return rect


def panel(surf: pygame.Surface, rect: pygame.Rect, *, style: str = "border",
          fill: bool = False) -> None:
    """Draw a bordered panel; style: border | double | dashed | fill."""
    if fill:
        pygame.draw.rect(surf, WHITE, rect)
        pygame.draw.rect(surf, BLACK, rect.inflate(-4, -4), 1)
        pygame.draw.rect(surf, WHITE, rect, 1)
        return
    pygame.draw.rect(surf, WHITE, rect, 1)
    if style == "double":
        pygame.draw.rect(surf, WHITE, rect.inflate(-4, -4), 1)
    elif style == "dashed":
        _dashed_rect(surf, rect.inflate(-3, -3))
    elif style == "thick":
        pygame.draw.rect(surf, WHITE, rect, 2)


def _dashed_rect(surf: pygame.Surface, rect: pygame.Rect, dash: int = 4) -> None:
    x0, y0, x1, y1 = rect.left, rect.top, rect.right, rect.bottom
    for x in range(x0, x1, dash * 2):
        pygame.draw.line(surf, WHITE, (x, y0), (min(x + dash, x1), y0))
        pygame.draw.line(surf, WHITE, (x, y1), (min(x + dash, x1), y1))
    for y in range(y0, y1, dash * 2):
        pygame.draw.line(surf, WHITE, (x0, y), (x0, min(y + dash, y1)))
        pygame.draw.line(surf, WHITE, (x1, y), (x1, min(y + dash, y1)))


def hline(surf: pygame.Surface, x0: int, x1: int, y: int, color=WHITE) -> None:
    pygame.draw.line(surf, color, (x0, y), (x1, y))


def scrollbar(surf: pygame.Surface, rect: pygame.Rect, frac: float, total_frac: float) -> None:
    pygame.draw.rect(surf, DIM, rect, 1)
    if total_frac >= 1.0:
        return
    h = max(8, int(rect.h * min(1.0, total_frac)))
    y = rect.y + int((rect.h - h) * frac)
    pygame.draw.rect(surf, WHITE, pygame.Rect(rect.x + 1, y, rect.w - 2, h))


# ---------------------------------------------------------------------------
# Widgets
# ---------------------------------------------------------------------------

class Widget:
    def __init__(self) -> None:
        self.rect = pygame.Rect(0, 0, 0, 0)
        self.enabled = True
        self.visible = True

    def handle(self, ev: pygame.event.Event) -> Optional[str]:  # pragma: no cover
        return None

    def draw(self, surf: pygame.Surface, hovered: bool, selected: bool) -> None:  # pragma: no cover
        pass

    def update(self, dt: float) -> None:
        pass


class Button(Widget):
    def __init__(self, rect, label: str, *, on_click: Optional[Callable[[], None]] = None,
                 style: str = "normal", small: bool = False, tag: str = "") -> None:
        super().__init__()
        self.rect = pygame.Rect(rect)
        self.label = label
        self.on_click = on_click
        self.style = style          # normal | big | small | icon
        self.small = small
        self.tag = tag
        self.pulse = 0.0
        self.press_anim = 0.0

    def handle(self, ev):
        if not self.enabled:
            return None
        if ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
            if self.rect.collidepoint(ev.pos):
                self.press_anim = 0.12
                if self.on_click:
                    self.on_click()
                return "click"
        return None

    def draw(self, surf, hovered, selected):
        if not self.visible:
            return
        size = 9 if self.small else 11
        active = hovered or selected
        label_color = BLACK if active else WHITE

        if self.style == "big":
            # wide banner button
            r = self.rect
            if active:
                pygame.draw.rect(surf, WHITE, r)
            else:
                pygame.draw.rect(surf, WHITE, r, 1)
                pygame.draw.rect(surf, WHITE, r.inflate(-4, -4), 1)
            fonts_img = fonts.render(self.label, size + 2, label_color if active else WHITE)
            surf.blit(fonts_img, fonts_img.get_rect(center=r.center))
        else:
            r = self.rect
            if active:
                pygame.draw.rect(surf, WHITE, r)
                pygame.draw.rect(surf, BLACK, r.inflate(-3, -3), 1)
            else:
                pygame.draw.rect(surf, WHITE, r, 1)
            img = fonts.render(self.label, size, label_color if active else WHITE)
            surf.blit(img, img.get_rect(center=r.center))

        if selected and not active:
            # selection caret
            cx = r.left - 8
            cy = r.centery
            pygame.draw.polygon(surf, WHITE, [(cx, cy - 4), (cx + 5, cy), (cx, cy + 4)])

        if self.press_anim > 0:
            self.press_anim -= 1 / 60
            pygame.draw.rect(surf, WHITE, r, 1)


class Slider(Widget):
    def __init__(self, rect, label: str, value: float = 0.5,
                 on_change: Optional[Callable[[float], None]] = None,
                 fmt: str = "{:.0%}") -> None:
        super().__init__()
        self.rect = pygame.Rect(rect)
        self.label = label
        self.value = value
        self.on_change = on_change
        self.fmt = fmt
        self.dragging = False

    def _set_from_x(self, x: int) -> None:
        bar = self._bar()
        if bar.w <= 0:
            return
        v = (x - bar.x) / bar.w
        v = max(0.0, min(1.0, v))
        if abs(v - self.value) > 0.004:
            self.value = v
            if self.on_change:
                self.on_change(v)

    def _bar(self) -> pygame.Rect:
        return pygame.Rect(self.rect.x + 64, self.rect.centery - 1,
                           self.rect.w - 64 - 44, 3)

    def handle(self, ev):
        if not self.enabled:
            return None
        if ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
            if self.rect.collidepoint(ev.pos):
                self.dragging = True
                self._set_from_x(ev.pos[0])
                return "click"
        elif ev.type == pygame.MOUSEBUTTONUP and ev.button == 1:
            if self.dragging:
                self.dragging = False
                return "release"
        elif ev.type == pygame.MOUSEMOTION and self.dragging:
            self._set_from_x(ev.pos[0])
        return None

    def nudge(self, delta: float) -> None:
        self.value = max(0.0, min(1.0, self.value + delta))
        if self.on_change:
            self.on_change(self.value)

    def draw(self, surf, hovered, selected):
        if not self.visible:
            return
        # label
        img = fonts.render(self.label, 9, WHITE if (hovered or selected) else WHITE)
        surf.blit(img, (self.rect.x, self.rect.centery - img.get_height() // 2))
        bar = self._bar()
        # track
        pygame.draw.rect(surf, WHITE, bar, 1)
        # fill
        fill_w = int((bar.w - 2) * self.value)
        if fill_w > 0:
            pygame.draw.rect(surf, WHITE, pygame.Rect(bar.x + 1, bar.y + 1, fill_w, 1))
            for i in range(0, fill_w, 4):  # textured fill
                pygame.draw.rect(surf, WHITE, pygame.Rect(bar.x + 1 + i, bar.y + 2, 2, 1))
        # knob
        kx = bar.x + int((bar.w - 1) * self.value)
        pygame.draw.rect(surf, WHITE, pygame.Rect(kx - 1, bar.y - 3, 3, 7))
        # value text
        val = fonts.render(self.fmt.format(self.value), 9, WHITE)
        surf.blit(val, (bar.right + 6, self.rect.centery - val.get_height() // 2))
        if selected:
            pygame.draw.rect(surf, WHITE, self.rect, 1)


class Choice(Widget):
    """Cycle through options with left/right or click halves."""

    def __init__(self, rect, label: str, options: Sequence[str], index: int = 0,
                 on_change: Optional[Callable[[int], None]] = None) -> None:
        super().__init__()
        self.rect = pygame.Rect(rect)
        self.label = label
        self.options = list(options)
        self.index = index % max(1, len(self.options))
        self.on_change = on_change
        self._click_t = 0.0

    def step(self, d: int) -> None:
        if not self.options:
            return
        self.index = (self.index + d) % len(self.options)
        if self.on_change:
            self.on_change(self.index)

    def handle(self, ev):
        if not self.enabled or not self.options:
            return None
        if ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
            if self.rect.collidepoint(ev.pos):
                rel = (ev.pos[0] - self.rect.x) / max(1, self.rect.w)
                self.step(1 if rel > 0.5 else -1)
                return "click"
        return None

    def draw(self, surf, hovered, selected):
        if not self.visible:
            return
        active = hovered or selected
        img = fonts.render(self.label, 9, WHITE)
        surf.blit(img, (self.rect.x, self.rect.centery - img.get_height() // 2))
        # value box
        box = pygame.Rect(self.rect.right - 150, self.rect.y, 150, self.rect.h)
        if active:
            pygame.draw.rect(surf, WHITE, box)
            color = BLACK
        else:
            pygame.draw.rect(surf, WHITE, box, 1)
            color = WHITE
        val = fonts.render(f"< {self.options[self.index]} >", 9, color)
        surf.blit(val, val.get_rect(center=box.center))
        if selected and not active:
            pygame.draw.rect(surf, WHITE, box, 1)


class Toggle(Widget):
    def __init__(self, rect, label: str, value: bool = False,
                 on_change: Optional[Callable[[bool], None]] = None) -> None:
        super().__init__()
        self.rect = pygame.Rect(rect)
        self.label = label
        self.value = value
        self.on_change = on_change

    def flip(self) -> None:
        self.value = not self.value
        if self.on_change:
            self.on_change(self.value)

    def handle(self, ev):
        if not self.enabled:
            return None
        if ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
            if self.rect.collidepoint(ev.pos):
                self.flip()
                return "click"
        return None

    def draw(self, surf, hovered, selected):
        if not self.visible:
            return
        active = hovered or selected
        img = fonts.render(self.label, 9, WHITE)
        surf.blit(img, (self.rect.x, self.rect.centery - img.get_height() // 2))
        box = pygame.Rect(self.rect.right - 150, self.rect.y + 1, 16, self.rect.h - 2)
        # X when on
        if self.value:
            pygame.draw.rect(surf, WHITE, box)
            pygame.draw.line(surf, BLACK, (box.left + 3, box.centery - 2),
                             (box.left + 7, box.centery + 2), 1)
            pygame.draw.line(surf, BLACK, (box.left + 7, box.centery - 2),
                             (box.left + 3, box.centery + 2), 1)
        else:
            pygame.draw.rect(surf, WHITE, box, 1)
        state = fonts.render("ON" if self.value else "OFF", 9, WHITE)
        surf.blit(state, (box.right + 8, self.rect.centery - state.get_height() // 2))
        if selected:
            pygame.draw.rect(surf, WHITE, self.rect, 1)


class TextInput(Widget):
    """Simple single-line text input (used for the profile name)."""

    def __init__(self, rect, label: str, text: str = "", max_len: int = 16,
                 on_change: Optional[Callable[[str], None]] = None) -> None:
        super().__init__()
        self.rect = pygame.Rect(rect)
        self.label = label
        self.text = text
        self.max_len = max_len
        self.on_change = on_change
        self.focus = False
        self.caret_t = 0.0

    def handle(self, ev):
        if ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
            self.focus = self.rect.collidepoint(ev.pos)
        if not self.focus:
            return None
        if ev.type == pygame.KEYDOWN:
            if ev.key == pygame.K_BACKSPACE:
                self.text = self.text[:-1]
            elif ev.key in (pygame.K_RETURN, pygame.K_KP_ENTER):
                self.focus = False
            elif ev.unicode and ev.unicode.isprintable() and len(self.text) < self.max_len:
                self.text += ev.unicode
            if self.on_change:
                self.on_change(self.text)
            return "key"
        return None

    def update(self, dt):
        self.caret_t += dt

    def draw(self, surf, hovered, selected):
        img = fonts.render(self.label, 9, WHITE)
        surf.blit(img, (self.rect.x, self.rect.centery - img.get_height() // 2))
        box = pygame.Rect(self.rect.right - 150, self.rect.y, 150, self.rect.h)
        pygame.draw.rect(surf, WHITE, box, 1 if not (hovered or selected) else 2)
        txt = fonts.render(self.text, 9, WHITE)
        surf.blit(txt, (box.x + 5, box.centery - txt.get_height() // 2))
        if self.focus and int(self.caret_t * 2) % 2 == 0:
            cx = box.x + 5 + txt.get_width() + 1
            pygame.draw.line(surf, WHITE, (cx, box.y + 3), (cx, box.bottom - 3), 1)


# ---------------------------------------------------------------------------
# Composite helpers
# ---------------------------------------------------------------------------


class Toast:
    """Achievement popup sliding in from the top-right."""

    def __init__(self, title: str, body: str) -> None:
        self.title = title
        self.body = body
        self.t = 0.0
        self.duration = 3.4
        self.h = 34
        self.y_offset = 0

    @property
    def done(self) -> bool:
        return self.t >= self.duration

    def update(self, dt: float) -> None:
        self.t += dt

    def draw(self, surf: pygame.Surface) -> None:
        w = 168
        x = st.INTERNAL_W - w - 6
        # slide: in during first .3s, out during last .4s
        if self.t < 0.3:
            k = self.t / 0.3
        elif self.t > self.duration - 0.4:
            k = (self.duration - self.t) / 0.4
        else:
            k = 1.0
        k = max(0.0, min(1.0, k))
        y = int(-self.h + (self.h + 8) * k) + self.y_offset
        r = pygame.Rect(x, y, w, self.h)
        pygame.draw.rect(surf, WHITE, r)
        pygame.draw.rect(surf, BLACK, r.inflate(-3, -3), 1)
        draw_text(surf, "ACHIEVEMENT!", r.x + 7, r.y + 5, 7, BLACK)
        draw_text(surf, self.title, r.x + 7, r.y + 14, 9, BLACK)
        body = self.body if len(self.body) < 34 else self.body[:31] + "..."
        draw_text(surf, body, r.x + 7, r.y + 25, 6, (40, 40, 40))


class Fader:
    """Screen transition: fade to black (or wipe) between states."""

    def __init__(self) -> None:
        self.t = 1.0            # 1 = fully black
        self.direction = 0      # 0 idle, -1 fading out, +1 fading in
        self.callback: Optional[Callable[[], None]] = None
        self.speed = 1.0 / max(0.01, st.TRANSITION_TIME)
        self.mode = "fade"      # fade | wipe | pixel

    @property
    def active(self) -> bool:
        return self.direction != 0

    @property
    def black(self) -> bool:
        return self.t >= 1.0

    def fade_out(self, callback: Optional[Callable[[], None]] = None,
                 mode: str = "fade") -> None:
        self.direction = 1          # t grows toward 1 (black)
        self.callback = callback
        self.mode = mode

    def fade_in(self, mode: str = "fade") -> None:
        self.direction = -1         # t shrinks toward 0 (clear)
        self.callback = None
        self.mode = mode
        self.t = 1.0 if self.mode != "fade" else self.t

    def update(self, dt: float) -> None:
        if self.direction == 0:
            return
        self.t += self.direction * self.speed * dt
        if self.direction > 0 and self.t >= 1:
            # fully black: swap states, then reveal
            self.t = 1.0
            self.direction = 0
            cb = self.callback
            self.callback = None
            if cb:
                cb()
        elif self.direction < 0 and self.t <= 0:
            self.t = 0.0
            self.direction = 0

    def draw(self, surf: pygame.Surface) -> None:
        if self.t <= 0:
            return
        a = max(0, min(255, int(self.t * 255)))
        if self.mode == "wipe":
            x = int(st.INTERNAL_W * (1 - self.t))
            pygame.draw.rect(surf, BLACK, pygame.Rect(0, 0, x, st.INTERNAL_H))
            if x < st.INTERNAL_W:
                pygame.draw.rect(surf, WHITE, pygame.Rect(x, 0, 2, st.INTERNAL_H))
        elif self.mode == "pixel":
            # scattered dissolve: cells light up in a fixed pseudo-random order
            step = 8
            cols = max(1, st.INTERNAL_W // step)
            rows = max(1, st.INTERNAL_H // step)
            on = int(self.t * cols * rows)
            for yy in range(0, st.INTERNAL_H, step):
                for xx in range(0, st.INTERNAL_W, step):
                    h = ((xx // step) * 7 + (yy // step) * 13) % (cols * rows)
                    if h < on:
                        pygame.draw.rect(surf, BLACK, pygame.Rect(xx, yy, step, step))
        else:
            ov = pygame.Surface((st.INTERNAL_W, st.INTERNAL_H), pygame.SRCALPHA)
            ov.fill((0, 0, 0, a))
            surf.blit(ov, (0, 0))


class ScrollList:
    """Keyboard/mouse scrollable list used by achievements & level select."""

    def __init__(self, rect: pygame.Rect, item_h: int = 26) -> None:
        self.rect = pygame.Rect(rect)
        self.item_h = item_h
        self.scroll = 0.0
        self.max_scroll = 0.0

    def scroll_by(self, dy: float) -> None:
        self.scroll = max(0.0, min(self.max_scroll, self.scroll + dy))

    def ensure_visible(self, index: int, count: int) -> None:
        top = index * self.item_h
        if top < self.scroll:
            self.scroll = top
        elif top + self.item_h > self.scroll + self.rect.h:
            self.scroll = top + self.item_h - self.rect.h
        self.scroll = max(0.0, min(self.max_scroll, self.scroll))

    def update_metrics(self, count: int) -> None:
        total = count * self.item_h
        self.max_scroll = max(0.0, total - self.rect.h)
        self.scroll = min(self.scroll, self.max_scroll)

    def draw(self, surf: pygame.Surface, count: int) -> None:
        if count * self.item_h > self.rect.h:
            frac = self.rect.h / max(1, count * self.item_h)
            scrollbar(surf, pygame.Rect(self.rect.right - 5, self.rect.y, 5, self.rect.h),
                      self.scroll / max(1.0, self.max_scroll), frac)


_INV_CACHE: Dict[int, pygame.Surface] = {}


def invert_surface(surf: pygame.Surface) -> pygame.Surface:
    """Invert the internal surface (white<->black) — cached per frame size."""
    key = surf.get_width() * 10007 + surf.get_height()
    inv = _INV_CACHE.get(key)
    if inv is None or inv.get_size() != surf.get_size():
        inv = pygame.Surface(surf.get_size())
        _INV_CACHE[key] = inv
    inv.fill((255, 255, 255))
    inv.blit(surf, (0, 0), special_flags=pygame.BLEND_RGB_SUB)
    return inv
