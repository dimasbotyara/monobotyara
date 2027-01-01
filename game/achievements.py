"""Achievement definitions + live tracker.

Each achievement declares how to test itself against the running stats /
progress objects; ``AchievementTracker`` polls after every meaningful event
and fires toast notifications through the UI layer.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Callable, Dict, List, Optional

from . import saves


@dataclass(frozen=True)
class Achievement:
    id: str
    name: str
    desc: str
    icon: str          # tile-ish glyph drawn by the UI
    hidden: bool = False


ACHIEVEMENTS: List[Achievement] = [
    # --- first steps ---
    Achievement("first_steps", "First Steps", "Complete your very first level",
                "boot"),
    Achievement("walk_1000", "Wanderer", "Walk 1000 blocks across all runs", "walk"),
    Achievement("jump_100", "Bouncy", "Jump 100 times", "jump"),
    Achievement("double_50", "Air Time", "Use 50 double jumps", "dbl"),
    Achievement("dash_100", "Speed Demon", "Dash 100 times", "dash"),
    Achievement("wall_50", "Wall Lizard", "Wall-jump 50 times", "wall"),
    # --- combat ---
    Achievement("stomp_10", "Bug Squasher", "Stomp 10 enemies", "bug"),
    Achievement("stomp_100", "Exterminator", "Stomp 100 enemies", "bug"),
    Achievement("dash_kill_10", "Blender", "Kill 10 enemies with your dash", "dash"),
    Achievement("crate_50", "Pack Mule", "Smash 50 crates", "crate"),
    # --- collection ---
    Achievement("gem_100", "Shiny", "Collect 100 crystals in total", "gem"),
    Achievement("gem_1000", "Dragon Hoard", "Collect 1000 crystals in total", "gem"),
    Achievement("heal_20", "Field Medic", "Drink 20 energies", "hp"),
    Achievement("all_crystals_1", "Completionist", "Collect every crystal in a level",
                "gem"),
    # --- secrets ---
    Achievement("secret_1", "Nosy", "Find your first hidden secret", "star"),
    Achievement("secret_all", "Conspiracy Theorist", "Find every secret in the game",
                "star"),
    # --- levels ---
    Achievement("level_3", "Getting Warm", "Complete 3 levels", "flag"),
    Achievement("level_6", "Halfway There", "Complete 6 levels", "flag"),
    Achievement("all_levels", "Monochrome Master", "Complete every level", "flag"),
    Achievement("stars_10", "Star Collector", "Earn 10 stars", "star"),
    Achievement("stars_all", "Constellation", "Earn every star in the game", "star"),
    Achievement("no_death", "Untouchable", "Finish a level without dying", "skull"),
    Achievement("perfect_3", "Flawless", "Earn 3 stars on 3 different levels", "star"),
    # --- skill ---
    Achievement("speedrun", "Speed Runner", "Beat a level's par time", "clock"),
    Achievement("no_gem_finish", "Minimalist", "Finish a level without a single crystal",
                "ghost"),
    Achievement("death_10", "Groundhog Day", "Die 10 times", "skull"),
    Achievement("death_100", "Masochist", "Die 100 times", "skull"),
    # --- meta ---
    Achievement("settings_font", "Fashionista", "Change the UI font in settings", "font"),
    Achievement("invert", "Negative Space", "Flip the palette in settings", "invert"),
    Achievement("credits", "Roll Credits", "Watch the credits to the end", "film"),
    Achievement("play_1h", "Dedicated", "Play for one hour in total", "clock"),
    Achievement("finisher", "Core Breaker", "Defeat the Core Warden", "boss"),
    Achievement("champion", "Champion", "Defeat the Warden Prime", "boss"),
]

ACH_MAP: Dict[str, Achievement] = {a.id: a for a in ACHIEVEMENTS}


class AchievementTracker:
    """Polls conditions and queues unlock toasts."""

    def __init__(self, state: saves.AchievementState) -> None:
        self.state = state
        self.queue: List[Achievement] = []      # toasts waiting to be shown
        self._cooldown: Dict[str, float] = {}
        self._t = 0.0

    def grant(self, ach_id: str) -> Optional[Achievement]:
        ach = ACH_MAP.get(ach_id)
        if ach is None:
            return None
        if self.state.grant(ach_id):
            self.queue.append(ach)
            return ach
        return None

    def has(self, ach_id: str) -> bool:
        return self.state.has(ach_id)

    def pop_toast(self) -> Optional[Achievement]:
        if self.queue:
            return self.queue.pop(0)
        return None

    # -- polling -----------------------------------------------------------

    def poll(self, stats: saves.Stats, progress: saves.Progress, dt: float) -> None:
        self._t += dt
        checks: List[tuple] = [
            ("first_steps", progress.completed_count() >= 1),
            ("walk_1000", stats.distance_walked >= 1000),
            ("jump_100", stats.jumps >= 100),
            ("double_50", stats.double_jumps >= 50),
            ("dash_100", stats.dashes >= 100),
            ("wall_50", stats.wall_jumps >= 50),
            ("stomp_10", stats.enemies_stomped >= 10),
            ("stomp_100", stats.enemies_stomped >= 100),
            ("dash_kill_10", stats.dash_kills >= 10),
            ("crate_50", stats.crates_broken >= 50),
            ("gem_100", stats.crystals_collected >= 100),
            ("gem_1000", stats.crystals_collected >= 1000),
            ("heal_20", stats.hearts_collected >= 20),
            ("secret_1", stats.secrets_found >= 1),
            ("secret_all", progress.total_levels > 0 and
                all(progress.record(i).secret_found
                    for i in range(1, progress.total_levels + 1))),
            ("level_3", progress.completed_count() >= 3),
            ("level_6", progress.completed_count() >= 6),
            ("all_levels", progress.total_levels > 0 and
                progress.completed_count() >= progress.total_levels),
            ("stars_10", progress.total_stars() >= 10),
            ("stars_all", progress.total_levels > 0 and
                progress.total_stars() >= progress.total_levels * 3),
            ("no_death", any(r.no_death_clear for r in progress.records.values())),
            ("perfect_3", sum(1 for r in progress.records.values() if r.stars >= 3) >= 3),
            ("death_10", stats.deaths >= 10),
            ("death_100", stats.deaths >= 100),
        ]
        # throttled checks (cheap anyway, but keep the loop tight)
        for ach_id, cond in checks:
            if cond and not self.state.has(ach_id):
                # tiny stagger so a burst of unlocks doesn't stack instantly
                key = ach_id
                cd = self._cooldown.get(key, 0.0)
                if self._t >= cd:
                    self.grant(ach_id)
                    self._cooldown[key] = self._t + 0.6

    def grant_batch(self, ids: List[str]) -> List[Achievement]:
        got = []
        for i in ids:
            a = self.grant(i)
            if a:
                got.append(a)
        return got
