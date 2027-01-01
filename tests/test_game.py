"""Regression tests for MONOBOTYARA (stdlib unittest, no extra dependencies).

Run with:  python -m unittest discover -s tests
"""

from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pygame

from game import achievements, paths, saves, settings as st
from game.app import App
from game.entities.enemies import Bug
from game.levels import LEVELS, load
from game.states.base import MenuState as MenuBase
from game.states.credits import CreditsState
from game.states.gameplay import GameplayState
from game.states.results import ResultsState
from game.ui import Button, invert_surface


class DummyInput:
    def __init__(self, held=(), pressed=()):
        self.held = set(held)
        self.pressed = set(pressed)
        self.released = set()

    def is_held(self, action):
        return action in self.held

    def just_pressed(self, action):
        return action in self.pressed

    def just_released(self, action):
        return action in self.released


class GameTestCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self._orig = {name: getattr(paths, name) for name in
                      ("DATA_DIR", "SAVE_DIR", "MUSIC_DIR", "SCREENSHOT_DIR", "CUSTOM_DIR")}
        paths.DATA_DIR = root
        paths.SAVE_DIR = root / "saves"
        paths.MUSIC_DIR = root / "music"
        paths.SCREENSHOT_DIR = root / "screenshots"
        paths.CUSTOM_DIR = root / "custom"
        paths.ensure_dirs()
        pygame.init()
        self.app = App()

    def tearDown(self):
        pygame.quit()
        for name, value in self._orig.items():
            setattr(paths, name, value)
        self.tmp.cleanup()

    def _write(self, name, obj):
        (paths.SAVE_DIR / name).write_text(json.dumps(obj), encoding="utf-8")

    def _gameplay(self, level_no=1):
        state = GameplayState(level_no)
        state.app = self.app
        state.on_enter()
        return state


class SaveTests(GameTestCase):
    def test_corrupted_saves_are_ignored(self):
        self._write("settings.json", {
            "sfx_volume": "loud", "scale": "huge", "fullscreen": 5,
            "font_name": 123, "keybinds": {"jump": "SPACE", "dash": 99},
        })
        self._write("progress.json", {
            "total_levels": "many", "levels": {"1": None, "2": {"stars": "3", "best_time": "oops"}},
        })
        self._write("achievements.json", {"unlocked": None})
        self._write("stats.json", {"jumps": "abc", "deaths": -5})

        settings = saves.Settings.load()
        self.assertEqual(settings.sfx_volume, 0.8)
        self.assertEqual(settings.scale, 2)
        self.assertEqual(settings.font_name, paths.DEFAULT_FONT)
        self.assertEqual(settings.keybinds, {"dash": 99})

        progress = saves.Progress.load()
        self.assertEqual(progress.total_levels, 0)
        self.assertEqual(progress.record(2).stars, 3)
        self.assertIsNone(progress.record(2).best_time)

        self.assertEqual(saves.AchievementState.load().unlocked, {})
        stats = saves.Stats.load()
        self.assertEqual(stats.jumps, 0)
        stats.add("jumps")
        self.assertEqual(stats.jumps, 1)

    def test_invalid_json_is_ignored(self):
        (paths.SAVE_DIR / "progress.json").write_text("{broken json", encoding="utf-8")
        self.assertEqual(saves.Progress.load().records, {})


class PhysicsTests(GameTestCase):
    def test_oneway_platform_sets_on_ground_and_allows_jump(self):
        state = self._gameplay(1)
        tm = state.level.tilemap
        spot = next((tx, ty) for ty in range(tm.height) for tx in range(tm.width)
                    if tm.oneshot_at(tx, ty))
        tx, ty = spot
        state.player.rect.midbottom = (tx * st.TILE + 8, ty * st.TILE)
        state.player.vx = state.player.vy = 0.0
        state.player.on_ground = False
        state.input_state = DummyInput()
        for _ in range(15):
            state.player.update(1 / 60, state.ctx)
        self.assertTrue(state.player.on_ground)
        self.assertGreater(state.player.coyote, 0.0)
        state.input_state = DummyInput(pressed=("jump",), held=("jump",))
        for _ in range(3):
            state.player.update(1 / 60, state.ctx)
        self.assertLess(state.player.vy, -100.0)

    def test_reset_at_clears_jump_state(self):
        state = self._gameplay(1)
        p = state.player
        p.jump_buffer = 0.1
        p.coyote = 0.1
        p.jumps_left = 0
        p.reset_at(100, 100, keep_hp=False)
        self.assertEqual(p.jump_buffer, 0.0)
        self.assertEqual(p.coyote, 0.0)
        self.assertEqual(p.jumps_left, 1)
        self.assertEqual(p.hp, st.MAX_HP)


class LevelTests(GameTestCase):
    def test_all_levels_have_markers_and_at_least_one_secret(self):
        self.assertEqual(len(LEVELS), 20)
        for meta, _ in LEVELS:
            level = load(meta.index)
            self.assertGreaterEqual(level.secret_count, 1,
                                    f"level {meta.index} has no secret star")
            self.assertIsNotNone(level.finish)
            self.assertGreater(level.total_crystals, 0)

    def test_achievement_definitions_are_unique(self):
        ids = [a.id for a in achievements.ACHIEVEMENTS]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertIn("dash_kill_10", ids)


class AchievementTests(GameTestCase):
    def test_dash_kill_stat_and_poll(self):
        state = self._gameplay(1)
        bug = Bug(100, 100)
        player = state.player
        player.dash_time = 0.1
        player.vy = 0.0
        player.rect.center = (bug.rect.left, bug.rect.centery)
        bug.handle_player(state.ctx, player)
        self.assertEqual(self.app.stats.dash_kills, 1)
        self.app.stats.dash_kills = 10
        self.app.achievements.poll(self.app.stats, self.app.progress, 0.1)
        self.assertTrue(self.app.achievements.has("dash_kill_10"))
        self.app._drain_achievements()
        self.assertTrue(any(t.title == "Blender" for t in self.app.toasts))
        self.assertEqual(len(self.app.achievements.queue), 0)

    def test_credits_achievement_after_watching_to_end(self):
        state = CreditsState()
        state.app = self.app
        state.on_enter()
        self.assertFalse(self.app.achievements.has("credits"))
        state.scroll = 100000
        state.update(1 / 60)
        self.assertTrue(state.done)
        self.assertTrue(self.app.achievements.has("credits"))

    def test_star_rules_and_results_show_run_stars_not_best(self):
        prog = self.app.progress
        self.assertEqual(prog.stars_for_run(time_s=10, crystals=0, total_crystals=5,
                                            deaths=0, time_par=60), 1)
        self.assertEqual(prog.stars_for_run(time_s=10, crystals=5, total_crystals=5,
                                            deaths=1, time_par=60), 2)
        self.assertEqual(prog.stars_for_run(time_s=10, crystals=5, total_crystals=5,
                                            deaths=0, time_par=60), 3)
        # First run: 3 stars. Replay with 0 crystals: results must show 1 star.
        prog.complete_level(1, time_s=10, crystals=5, total_crystals=5,
                            deaths=0, secret=False, time_par=60)
        results = ResultsState(level_no=1, time_s=90, crystals=0, total_crystals=5,
                               deaths=2, secret=False, score=0)
        results.app = self.app
        results.on_enter()
        self.assertEqual(results.stars_earned, 1)
        self.assertEqual(prog.stars_for(1), 3)


class UiTests(GameTestCase):
    def test_menu_wheel_scrolls_up_on_positive_y(self):
        menu = MenuBase()
        menu.app = self.app
        for i in range(3):
            menu.add(Button((0, i * 20, 100, 20), f"B{i}"))
        menu.index = 0
        menu.handle_menu_events([pygame.event.Event(pygame.MOUSEWHEEL, y=1)])
        self.assertEqual(menu.index, 2)
        menu.handle_menu_events([pygame.event.Event(pygame.MOUSEWHEEL, y=-1)])
        self.assertEqual(menu.index, 0)

    def test_pause_keybindings_keep_pause_state(self):
        state = self._gameplay(1)
        self.app.states = [state]
        state._open_pause()
        pause = state.pause_state
        pause._controls()
        self.app.fader.update(1.0)  # finish the fade-out callback
        self.assertTrue(state.paused)
        self.assertIs(state.pause_state, pause)
        self.assertEqual(len(self.app.states), 2)
        self.app.pop(fade=False)
        self.assertTrue(state.paused)
        self.assertIs(state.pause_state, pause)

    def test_invert_palette_toggled_with_f10(self):
        self.assertFalse(self.app.settings.invert_palette)
        self.app._global_events([pygame.event.Event(pygame.KEYDOWN, key=pygame.K_F10, mod=0)])
        self.assertTrue(self.app.settings.invert_palette)
        self.assertTrue(saves.Settings.load().fullscreen is False)
        self.assertEqual(saves.Settings.load().invert_palette, True)
        white = pygame.Surface((4, 4))
        white.fill((255, 255, 255))
        self.assertEqual(invert_surface(white).get_at((0, 0))[:3], (0, 0, 0))


if __name__ == "__main__":
    unittest.main()
