"""Bitmap font handling with live switching from the settings menu.

The game ships five pixel fonts; the player picks one in settings and every
text surface is (re)rendered through :class:`FontBook` on demand.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Dict, Optional

import pygame

from . import paths


class FontBook:
    """Loads fonts lazily and caches rendered text surfaces."""

    def __init__(self) -> None:
        self._fonts: Dict[str, Dict[int, pygame.font.Font]] = {}
        self._current = paths.DEFAULT_FONT
        self._text_cache: Dict[tuple, pygame.Surface] = {}
        self._failed: set[str] = set()

    # -- selection ---------------------------------------------------------

    @property
    def current(self) -> str:
        return self._current

    def set_font(self, name: str) -> None:
        if name not in paths.FONT_FILES:
            name = paths.DEFAULT_FONT
        if name != self._current:
            self._current = name
            self._text_cache.clear()

    # -- loading -----------------------------------------------------------

    def _font(self, name: str, size: int) -> pygame.font.Font:
        cache = self._fonts.setdefault(name, {})
        font = cache.get(size)
        if font is None:
            path = paths.FONT_FILES.get(name)
            try:
                if path is None:
                    raise FileNotFoundError(name)
                font = pygame.font.Font(str(path), size)
            except (FileNotFoundError, pygame.error, OSError):
                # Fall back to the default, then to the system font.
                self._failed.add(name)
                fallback = paths.FONT_FILES[paths.DEFAULT_FONT]
                try:
                    font = pygame.font.Font(str(fallback), size)
                except Exception:
                    font = pygame.font.Font(None, size)
            # Pixel fonts look best with metrics aligned to whole pixels.
            font.set_italic(False)
            cache[size] = font
        return font

    # -- rendering ---------------------------------------------------------

    def render(
        self,
        text: str,
        size: int,
        color=(255, 255, 255),
        *,
        font_name: Optional[str] = None,
        antialias: bool = False,
    ) -> pygame.Surface:
        """Render (and cache) a single line of text."""
        name = font_name or self._current
        key = (name, size, color, text, antialias)
        surf = self._text_cache.get(key)
        if surf is None:
            font = self._font(name, size)
            surf = font.render(text, antialias, color)
            if len(self._text_cache) > 4096:
                # Keep the cache bounded; menus rarely exceed a few hundred.
                self._text_cache.clear()
            self._text_cache[key] = surf
        return surf

    def size(self, text: str, size: int, *, font_name: Optional[str] = None) -> tuple[int, int]:
        name = font_name or self._current
        return self._font(name, size).size(text)

    def line_height(self, size: int, *, font_name: Optional[str] = None) -> int:
        name = font_name or self._current
        return self._font(name, size).get_linesize()

    def strip_accents_available(self) -> bool:  # pragma: no cover - cosmetic
        return self._current not in self._failed


_book: Optional[FontBook] = None


def get_book() -> FontBook:
    global _book
    if _book is None:
        _book = FontBook()
    return _book


def render(text: str, size: int, color=(255, 255, 255), **kw) -> pygame.Surface:
    return get_book().render(text, size, color, **kw)


def set_font(name: str) -> None:
    get_book().set_font(name)
