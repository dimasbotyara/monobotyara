"""Persistent data: settings, level progress, achievements, lifetime stats.

Everything is stored as JSON under ``data/saves`` so a player can back up or
share their save folder easily.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass, field, asdict
from typing import Any, Dict, List, Optional

from . import paths

SETTINGS_FILE = "settings.json"
PROGRESS_FILE = "progress.json"
ACHIEVEMENTS_FILE = "achievements.json"
STATS_FILE = "stats.json"

FORMAT_VERSION = 1


def _read(name: str) -> Dict[str, Any]:
    path = paths.SAVE_DIR / name
    if not path.exists():
        return {}
    try:
        with path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict):
            return data
    except (OSError, json.JSONDecodeError, UnicodeError):
        pass
    return {}


def _as_int(value: Any, default: int = 0) -> int:
    try:
        if isinstance(value, bool):
            return default
        return int(value)
    except (TypeError, ValueError, OverflowError):
        return default


def _as_float(value: Any, default: float = 0.0) -> float:
    try:
        if isinstance(value, bool):
            return default
        return float(value)
    except (TypeError, ValueError, OverflowError):
        return default


def _write(name: str, data: Dict[str, Any]) -> None:
    paths.ensure_dirs()
    path = paths.SAVE_DIR / name
    tmp = path.with_suffix(".tmp")
    try:
        with tmp.open("w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=1, sort_keys=True)
        tmp.replace(path)
    except OSError:
        pass  # never crash the game over a save


# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------

@dataclass
class Settings:
    sfx_volume: float = 0.8
    music_volume: float = 0.6
    font_name: str = paths.DEFAULT_FONT
    scale: int = 2
    fullscreen: bool = False
    fps_limit: int = 60
    show_fps: bool = False
    invert_palette: bool = False
    screen_shake: bool = True
    show_controls_hint: bool = True
    camera_smooth: bool = True
    difficulty: str = "normal"          # easy | normal | hard
    keybinds: Dict[str, int] = field(default_factory=dict)
    version: int = FORMAT_VERSION

    @classmethod
    def load(cls) -> "Settings":
        data = _read(SETTINGS_FILE)
        s = cls()
        for key, value in data.items():
            if hasattr(s, key) and key != "keybinds":
                current = getattr(s, key)
                if isinstance(current, bool) and isinstance(value, bool):
                    setattr(s, key, value)
                elif isinstance(current, (int, float)) and isinstance(value, (int, float)) and not isinstance(current, bool):
                    setattr(s, key, type(current)(value))
                elif isinstance(current, str) and isinstance(value, str):
                    setattr(s, key, value)
        kb = data.get("keybinds")
        if isinstance(kb, dict):
            s.keybinds = {
                str(k): key for k, v in kb.items()
                if isinstance(v, (int, float)) and not isinstance(v, bool)
                for key in (_as_int(v),) if key > 0
            }
        s.sfx_volume = max(0.0, min(1.0, _as_float(s.sfx_volume, 0.8)))
        s.music_volume = max(0.0, min(1.0, _as_float(s.music_volume, 0.6)))
        s.scale = _as_int(s.scale, 2)
        s.fps_limit = _as_int(s.fps_limit, 60)
        if s.scale not in paths_scale_options():
            s.scale = 2
        if s.fps_limit not in (60, 120, 144, 0):
            s.fps_limit = 60
        if s.difficulty not in ("easy", "normal", "hard"):
            s.difficulty = "normal"
        if s.font_name not in paths.FONT_FILES:
            s.font_name = paths.DEFAULT_FONT
        return s

    def save(self) -> None:
        _write(SETTINGS_FILE, asdict(self))


def paths_scale_options():
    from . import settings as st
    return st.SCALES


# ---------------------------------------------------------------------------
# Level progress
# ---------------------------------------------------------------------------

@dataclass
class LevelRecord:
    unlocked: bool = False
    completed: bool = False
    stars: int = 0              # 0..3 earned
    best_time: Optional[float] = None
    best_crystals: int = 0
    deaths: int = 0
    attempts: int = 0
    secret_found: bool = False
    no_death_clear: bool = False


class Progress:
    """Which levels are open, best times, stars, secrets."""

    def __init__(self, data: Optional[Dict[str, Any]] = None) -> None:
        data = data if isinstance(data, dict) else {}
        self.total_levels: int = max(0, _as_int(data.get("total_levels", 0)))
        self.records: Dict[int, LevelRecord] = {}
        raw_levels = data.get("levels")
        if isinstance(raw_levels, dict):
            for key, raw in raw_levels.items():
                if not isinstance(raw, dict):
                    continue
                try:
                    idx = int(key)
                except (TypeError, ValueError, OverflowError):
                    continue
                rec = LevelRecord()
                defaults = (
                    ("unlocked", False), ("completed", False), ("stars", 0),
                    ("best_time", None), ("best_crystals", 0), ("deaths", 0),
                    ("attempts", 0), ("secret_found", False), ("no_death_clear", False),
                )
                for f, default in defaults:
                    if f not in raw:
                        continue
                    val = raw[f]
                    if isinstance(default, bool):
                        setattr(rec, f, bool(val))
                    elif default is None:
                        try:
                            ft = float(val) if val is not None and not isinstance(val, bool) else -1.0
                        except (TypeError, ValueError, OverflowError):
                            ft = -1.0
                        setattr(rec, f, ft if ft > 0 else None)
                    else:
                        setattr(rec, f, _as_int(val, default))
                rec.stars = max(0, min(3, rec.stars))
                self.records[idx] = rec
        self.free_play: bool = bool(data.get("free_play", False))

    # -- queries -----------------------------------------------------------

    def record(self, index: int) -> LevelRecord:
        if index not in self.records:
            self.records[index] = LevelRecord()
        return self.records[index]

    def is_unlocked(self, index: int) -> bool:
        if index <= 1:
            return True
        return self.record(index - 1).completed

    def stars_for(self, index: int) -> int:
        return self.record(index).stars

    def total_stars(self) -> int:
        return sum(r.stars for r in self.records.values())

    def completed_count(self) -> int:
        return sum(1 for r in self.records.values() if r.completed)

    # -- mutations ---------------------------------------------------------

    @staticmethod
    def stars_for_run(*, time_s: float, crystals: int, total_crystals: int,
                      deaths: int, time_par: float) -> int:
        """Stars earned on this run: finish / all crystals / par + no deaths."""
        stars = 1
        if total_crystals > 0 and crystals >= total_crystals:
            stars = 2
        if deaths == 0 and stars >= 2 and time_s <= time_par * 1.35:
            stars = 3
        return stars

    def complete_level(
        self,
        index: int,
        *,
        time_s: float,
        crystals: int,
        total_crystals: int,
        deaths: int,
        secret: bool,
        time_par: float,
    ) -> LevelRecord:
        rec = self.record(index)
        rec.unlocked = True
        rec.completed = True
        rec.attempts += 1
        rec.deaths += deaths
        rec.best_crystals = max(rec.best_crystals, crystals)
        rec.secret_found = rec.secret_found or secret
        if rec.best_time is None or time_s < rec.best_time:
            rec.best_time = time_s
        if deaths == 0:
            rec.no_death_clear = True

        stars = self.stars_for_run(time_s=time_s, crystals=crystals,
                                   total_crystals=total_crystals, deaths=deaths,
                                   time_par=time_par)
        rec.stars = max(rec.stars, stars)

        # Unlock the next level.
        nxt = self.record(index + 1)
        nxt.unlocked = True
        return rec

    # -- io ----------------------------------------------------------------

    def to_dict(self) -> Dict[str, Any]:
        return {
            "version": FORMAT_VERSION,
            "total_levels": self.total_levels,
            "free_play": self.free_play,
            "levels": {str(k): asdict(v) for k, v in self.records.items()},
        }

    @classmethod
    def load(cls) -> "Progress":
        return cls(_read(PROGRESS_FILE))

    def save(self) -> None:
        _write(PROGRESS_FILE, self.to_dict())


# ---------------------------------------------------------------------------
# Achievements
# ---------------------------------------------------------------------------

class AchievementState:
    def __init__(self, data: Optional[Dict[str, Any]] = None) -> None:
        data = data if isinstance(data, dict) else {}
        raw = data.get("unlocked")
        self.unlocked: Dict[str, float] = (
            {str(k): _as_float(v, 0.0) for k, v in raw.items()}
            if isinstance(raw, dict) else {}
        )  # id -> timestamp

    def has(self, ach_id: str) -> bool:
        return ach_id in self.unlocked

    def grant(self, ach_id: str) -> bool:
        if ach_id in self.unlocked:
            return False
        self.unlocked[ach_id] = time.time()
        return True

    def to_dict(self) -> Dict[str, Any]:
        return {"version": FORMAT_VERSION, "unlocked": self.unlocked}

    @classmethod
    def load(cls) -> "AchievementState":
        return cls(_read(ACHIEVEMENTS_FILE))

    def save(self) -> None:
        _write(ACHIEVEMENTS_FILE, self.to_dict())


# ---------------------------------------------------------------------------
# Lifetime statistics
# ---------------------------------------------------------------------------

class Stats:
    FIELDS = (
        "jumps", "double_jumps", "dashes", "wall_jumps",
        "enemies_stomped", "enemies_shotted", "crystals_collected",
        "deaths", "levels_completed", "secrets_found", "damage_taken",
        "distance_walked", "time_played", "crates_broken", "hearts_collected",
        "max_crystals_run", "finisher_hits", "perfect_levels", "dash_kills",
    )

    FLOAT_FIELDS = ("distance_walked", "time_played")

    def __init__(self, data: Optional[Dict[str, Any]] = None) -> None:
        data = data if isinstance(data, dict) else {}
        for f in self.FIELDS:
            raw = data.get(f, 0)
            if f in self.FLOAT_FIELDS:
                setattr(self, f, _as_float(raw, 0.0))
            else:
                setattr(self, f, _as_int(raw, 0))

    def add(self, field_name: str, amount: int = 1) -> None:
        if field_name in self.FIELDS:
            setattr(self, field_name, getattr(self, field_name) + amount)

    def to_dict(self) -> Dict[str, Any]:
        return {f: getattr(self, f) for f in self.FIELDS}

    @classmethod
    def load(cls) -> "Stats":
        return cls(_read(STATS_FILE))

    def save(self) -> None:
        _write(STATS_FILE, self.to_dict())
