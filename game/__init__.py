"""MONOBOTYARA — a big monochrome 1-bit platformer built with pygame.

The package is split into small modules:

* ``settings`` / ``paths``  — constants and asset locations
* ``assets`` / ``fonts`` / ``audio``  — resource loading & caching
* ``saves`` / ``inputmap`` — persistent settings, progress and keybinds
* ``tilemap`` / ``level``  — hand-authored levels, auto-tiling, collision
* ``entities``             — player, enemies, pickups, hazards, triggers
* ``states``               — menu stack (menu, settings, gameplay, pause, ...)
* ``ui`` / ``particles``   — widget toolkit and particle system
"""

__version__ = "1.0.0"
