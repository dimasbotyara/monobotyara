# MONOBOTYARA

Twenty levels of caves, ruins, factories, catacombs, ice, lava,
wind-swept peaks and void islands — every tile and every prop placed
by hand, no procedural generation anywhere. The run ends at the
Monolith Core, where the Warden Prime waits.

![style](https://img.shields.io/badge/pixels-1--bit-black) ![python](https://img.shields.io/badge/python-3.10%2B-blue) ![pygame](https://img.shields.io/badge/pygame-2.5%2B-green)

## Run

```bash
python -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python main.py
```

On first boot the game generates its four chiptune tracks into
`data/music/` (a few seconds), then opens the title screen.

## Features

- **20 hand-crafted levels** with secrets, checkpoints, par times and
  3-star ratings (finish / all crystals / par + no deaths).
- **Two boss fights**: the six-hit Core Warden mid-run, and the
  eight-hit **Warden Prime** (faster hover, enraged phase) guarding
  the finale — the shutter only opens when it pops.
- **Movement set**: coyote time, jump buffering, double jump, wall slide
  and wall jump, dash, ladders, bounce springs, moving platforms,
  one-way planks, slippery ice, wind zones and fall-away blocks.
- **Enemies & hazards**: bugs, hoppers, ghosts, orbiting spinners,
  floor/ceiling spikes, lava and water, turrets with crate ammo.
- **Screens**: intro splash, main menu, level select, pause (with quick
  settings and key bindings), settings (audio / video / gameplay,
  user-selectable UI font — default **Pixeloid**), controls editor,
  achievements (33 unlocks), results with star animation, an epilogue
  after the final level, credits.
- **In-game minimap** (`Tab`) — level silhouette, checkpoints, finish,
  live player dot.
- **Gamepad support** — left stick / d-pad to move, A jump, B back,
  X interact, Y/LS map, RB restart, Start pause; menus included.
- **Sound test** (settings → AUDIO → SOUND TEST) — preview every
  music theme and sound effect.
- **Level editor** (menu → EDITOR) — paint a map cell by cell, save it
  to `data/custom/`, and playtest it instantly with `P`. No generator:
  every block is placed by hand, same as the campaign.
- **Audio**: 54 Kenney SFX plus four procedurally composed chiptune
  themes (menu / level / boss / victory) generated on first run.
- Full save system: progress, settings, statistics, achievements.

## Controls

| Action | Default |
| --- | --- |
| Move | `A` / `D` or `←` / `→` |
| Climb | `W` / `S` or `↑` / `↓` |
| Jump (hold = higher, tap = short hop) | `Space` |
| Dash | `Shift` |
| Interact | `E` |
| Restart level | `R` |
| Pause | `Esc` |
| Minimap / next settings tab | `Tab` |
| Gamepad | stick/d-pad · A jump · B back · Start pause |
| Fullscreen / screenshot | `F11` / `F12` |

All keys are rebindable in **Settings → Key Bindings**.

## Level authoring

Levels are plain ASCII maps (see `game/levels/`): `#`/`B` solids, `I`
ice, `^`/`v` spikes, `~` lava, `=` planks, `l` ladders, `$` springs,
`M`/`N` moving platforms (with a span suffix, e.g. `M16`), entities
`P F C` and enemies `W J G S A`, boss `Q`, decor `t g k m e c n y z p`.
The registry in `game/levels/__init__.py` imports every `levelNN.py`.

## Credits

- Art: [Kenney](https://kenney.nl) — 1-Bit Platformer Pack, Cursor
  Pixel Pack, Input Prompts (all CC0).
- Audio: Kenney — Digital Audio pack (CC0).
- Fonts: Pixeloid Sans, Monogram, Born2b Sporty, Departure Mono —
  see `assets/fonts/*/LICENSE*`.
- Code: Apache-2.0 (see `LICENSE`).
