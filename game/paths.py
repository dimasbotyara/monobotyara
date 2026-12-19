"""Central path bookkeeping for every asset the game touches."""

from __future__ import annotations

import os
import sys
from pathlib import Path

# ---------------------------------------------------------------------------
# Roots
# ---------------------------------------------------------------------------

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"

# User data (settings / progress / generated music) lives next to the game so
# a portable install keeps everything in one place.
DATA_DIR = ROOT / "data"
SAVE_DIR = DATA_DIR / "saves"
MUSIC_DIR = DATA_DIR / "music"
SCREENSHOT_DIR = DATA_DIR / "screenshots"
CUSTOM_DIR = DATA_DIR / "custom"

# Bundled Kenney packs.
KENNEY_TILES = ASSETS / "kenney_1-bit-platformer-pack" / "Tiles" / "Default"
KENNEY_TILEMAP = ASSETS / "kenney_1-bit-platformer-pack" / "Tilemap"
KENNEY_AUDIO = ASSETS / "kenney_digital-audio" / "Audio"
KENNEY_CURSOR = ASSETS / "kenney_cursor-pixel-pack" / "Tiles"
KENNEY_PROMPTS_BLACK = ASSETS / "kenney_input-prompts-pixel-1-bit" / "Tiles (Black)"
KENNEY_PROMPTS_WHITE = ASSETS / "kenney_input-prompts-pixel-1-bit" / "Tiles (White)"

FONTS_DIR = ASSETS / "fonts"

# Fonts the player can pick between (display name -> file).
FONT_FILES = {
    "Pixeloid": FONTS_DIR / "pixeloid" / "PixeloidSans.ttf",
    "Pixeloid Bold": FONTS_DIR / "pixeloid" / "PixeloidSans-Bold.ttf",
    "Monogram": FONTS_DIR / "monogram" / "monogram.ttf",
    "Born2bSporty": FONTS_DIR / "born2bsporty" / "Born2bSportyV2.ttf",
    "Departure Mono": FONTS_DIR / "departure-mono" / "DepartureMono-Regular.otf",
}
DEFAULT_FONT = "Pixeloid"

# Friendly names in the settings menu (order matters).
FONT_CHOICES = ["Pixeloid", "Pixeloid Bold", "Monogram", "Born2bSporty", "Departure Mono"]


def ensure_dirs() -> None:
    """Create every writable directory we rely on."""
    for d in (DATA_DIR, SAVE_DIR, MUSIC_DIR, SCREENSHOT_DIR, CUSTOM_DIR):
        d.mkdir(parents=True, exist_ok=True)


def rel(path: Path | str) -> str:
    """Shorten a path for logs."""
    try:
        return str(Path(path).relative_to(ROOT))
    except ValueError:
        return str(path)


def frozen() -> bool:
    """True when running from a PyInstaller bundle."""
    return getattr(sys, "frozen", False)


def user_locale() -> str:
    return os.environ.get("LANG", "en_US")
