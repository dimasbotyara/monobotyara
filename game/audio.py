"""Sound effects & music management.

Effects come from Kenney's Digital Audio pack (short blips & zaps that fit the
1-bit aesthetic perfectly).  Music is generated on first boot by
``game.musicgen`` into ``data/music`` and streamed with ``pygame.mixer.music``.
"""

from __future__ import annotations

import random
from pathlib import Path
from typing import Dict, List, Optional

import pygame

from . import paths

# Logical sound categories -> candidate files (one is picked per event so the
# game never sounds machine-gun repetitive).
SOUND_POOLS: Dict[str, List[str]] = {
    "jump": ["phaseJump1.ogg", "phaseJump2.ogg", "phaseJump3.ogg"],
    "double_jump": ["phaseJump4.ogg", "phaseJump5.ogg"],
    "land": ["pepSound1.ogg", "pepSound2.ogg"],
    "hurt": ["lowDown.ogg", "lowRandom.ogg"],
    "die": ["zapThreeToneDown.ogg", "lowThreeTone.ogg"],
    "stomp": ["pepSound3.ogg", "pepSound4.ogg"],
    "gem": ["powerUp1.ogg", "powerUp2.ogg", "powerUp3.ogg"],
    "gem_big": ["powerUp10.ogg", "powerUp11.ogg"],
    "heal": ["powerUp4.ogg", "powerUp5.ogg"],
    "checkpoint": ["threeTone1.ogg", "threeTone2.ogg"],
    "door": ["phaserUp1.ogg", "phaserUp2.ogg"],
    "crate": ["spaceTrash1.ogg", "spaceTrash2.ogg"],
    "dash": ["phaserDown1.ogg", "phaserDown2.ogg"],
    "wall_jump": ["tone1.ogg"],
    "spring": ["powerUp6.ogg", "powerUp7.ogg"],
    "finish": ["phaserUp5.ogg", "phaserUp6.ogg", "phaserUp7.ogg"],
    "secret": ["powerUp12.ogg", "powerUp8.ogg"],
    "select": ["twoTone1.ogg"],
    "confirm": ["twoTone2.ogg"],
    "back": ["zap1.ogg"],
    "error": ["zap2.ogg"],
    "achievement": ["powerUp9.ogg", "powerUp10.ogg"],
    "enemy_shoot": ["laser1.ogg", "laser2.ogg", "laser3.ogg"],
    "bullet_hit": ["laser4.ogg", "laser5.ogg"],
    "switch": ["laser6.ogg", "laser7.ogg"],
    "boom": ["spaceTrash3.ogg", "spaceTrash4.ogg", "spaceTrash5.ogg"],
    "wind": ["lowRandom.ogg"],
    "tick": ["tone1.ogg"],
}

MUSIC_TRACKS = {
    "menu": "menu_theme.wav",
    "level": "level_theme.wav",
    "boss": "boss_theme.wav",
    "victory": "victory_theme.wav",
}


class AudioServer:
    """Volumes, cached Sample-sounds and music playback."""

    def __init__(self) -> None:
        self.sfx_volume: float = 0.8
        self.music_volume: float = 0.6
        self.enabled: bool = True
        self._sounds: Dict[str, pygame.mixer.Sound] = {}
        self._current_track: Optional[str] = None
        self._current_loop: bool = True
        self._music_ready = False

    # -- setup -------------------------------------------------------------

    def init(self) -> bool:
        """Initialise the mixer. Returns True when audio is available."""
        try:
            if not pygame.mixer.get_init():
                pygame.mixer.pre_init(frequency=44100, size=-16, channels=2, buffer=512)
                pygame.mixer.init()
            pygame.mixer.set_num_channels(24)
        except pygame.error:
            self.enabled = False
            return False
        return True

    def preload(self) -> None:
        if not self.enabled:
            return
        for pool in SOUND_POOLS.values():
            for name in pool:
                if name in self._sounds:
                    continue
                path = paths.KENNEY_AUDIO / name
                try:
                    self._sounds[name] = pygame.mixer.Sound(str(path))
                except (FileNotFoundError, pygame.error):
                    continue

    # -- volumes -----------------------------------------------------------

    def set_sfx_volume(self, v: float) -> None:
        self.sfx_volume = max(0.0, min(1.0, v))
        for snd in self._sounds.values():
            snd.set_volume(self.sfx_volume)

    def set_music_volume(self, v: float) -> None:
        self.music_volume = max(0.0, min(1.0, v))
        if self._music_ready:
            pygame.mixer.music.set_volume(self.music_volume * 0.9)

    # -- sfx ---------------------------------------------------------------

    def play(self, name: str, *, volume_scale: float = 1.0, pitch_jitter: bool = True) -> None:
        if not self.enabled or not self._sounds:
            return
        pool = SOUND_POOLS.get(name)
        if not pool:
            return
        candidates = [self._sounds[p] for p in pool if p in self._sounds]
        if not candidates:
            return
        snd = random.choice(candidates)
        vol = self.sfx_volume * volume_scale
        snd.set_volume(max(0.0, min(1.0, vol)))
        try:
            snd.play()
        except pygame.error:
            pass

    # -- music -------------------------------------------------------------

    def play_music(self, track: str, *, loop: bool = True, fade_ms: int = 400) -> None:
        if not self.enabled:
            return
        path = paths.MUSIC_DIR / MUSIC_TRACKS.get(track, "")
        if not path.exists():
            return
        if (self._current_track == track and self._current_loop == loop
                and pygame.mixer.music.get_busy()):
            return
        try:
            pygame.mixer.music.load(str(path))
            pygame.mixer.music.set_volume(self.music_volume * 0.9)
            pygame.mixer.music.play(-1 if loop else 0, fade_ms=fade_ms)
            self._current_track = track
            self._current_loop = loop
            self._music_ready = True
        except pygame.error:
            self._current_track = None

    def stop_music(self, fade_ms: int = 350) -> None:
        if not self.enabled or not self._music_ready:
            return
        try:
            pygame.mixer.music.fadeout(fade_ms)
        except pygame.error:
            pass
        self._current_track = None

    def pause_music(self) -> None:
        if self._music_ready:
            try:
                pygame.mixer.music.pause()
            except pygame.error:
                pass

    def unpause_music(self) -> None:
        if self._music_ready:
            try:
                pygame.mixer.music.unpause()
            except pygame.error:
                pass

    @property
    def music_playing(self) -> bool:
        try:
            return bool(self._music_ready and pygame.mixer.music.get_busy())
        except pygame.error:
            return False


_server: Optional[AudioServer] = None


def get_server() -> AudioServer:
    global _server
    if _server is None:
        _server = AudioServer()
    return _server


def play(name: str, **kw) -> None:
    get_server().play(name, **kw)


def play_music(track: str, **kw) -> None:
    get_server().play_music(track, **kw)


def stop_music(**kw) -> None:
    get_server().stop_music(**kw)
