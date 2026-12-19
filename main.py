#!/usr/bin/env python3
"""MONOBOTYARA — entry point.

    python main.py
"""

from __future__ import annotations

import os
import sys

# Make the repo root importable when run as a plain script.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def _boot() -> None:
    import pygame

    # Show a tiny "generating music" window before the full game loads so the
    # first boot never looks frozen.
    pygame.init()
    pygame.display.set_caption("MONOBOTYARA - loading...")
    screen = pygame.display.set_mode((480, 140))
    font = pygame.font.Font(None, 22)
    small = pygame.font.Font(None, 16)

    def msg(title: str, sub: str = "") -> None:
        for ev in pygame.event.get():
            if ev.type == pygame.QUIT:
                pygame.quit()
                sys.exit(0)
        screen.fill((0, 0, 0))
        t = font.render(title, True, (255, 255, 255))
        screen.blit(t, t.get_rect(center=(240, 55)))
        if sub:
            s = small.render(sub, True, (140, 140, 140))
            screen.blit(s, s.get_rect(center=(240, 92)))
        pygame.draw.rect(screen, (255, 255, 255), (40, 112, 400, 10), 1)
        pygame.display.flip()

    msg("MONOBOTYARA", "warming up...")

    from game import musicgen, paths
    paths.ensure_dirs()

    missing = [n for n in musicgen.TRACKS
               if not (paths.MUSIC_DIR / f"{n}_theme.wav").exists()]
    if missing:
        def cb(name):
            msg("MONOBOTYARA - GENERATING MUSIC", f"composing: {name} chip-tune...")
        musicgen.ensure_music(progress_cb=cb)

    msg("MONOBOTYARA", "ready!")

    # --- launch the real game -------------------------------------------
    from game.app import App
    from game.states.intro import SplashState

    app = App()
    try:
        app.run(SplashState())
    finally:
        app.save_all()


if __name__ == "__main__":
    _boot()
