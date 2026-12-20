"""Action-based input mapping with rebindable keys.

Actions are logical names ("left", "jump", ...); bindings are pygame key
constants persisted inside ``Settings.keybinds``.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import pygame

# Default bindings (action -> pygame key constant).
DEFAULT_KEYBINDS: Dict[str, int] = {
    "left": pygame.K_a,
    "right": pygame.K_d,
    "up": pygame.K_w,
    "down": pygame.K_s,
    "jump": pygame.K_SPACE,
    "dash": pygame.K_LSHIFT,
    "interact": pygame.K_e,
    "pause": pygame.K_ESCAPE,
    "restart": pygame.K_r,
    "map": pygame.K_TAB,
}

# Human readable labels for the settings UI.
ACTION_LABELS: Dict[str, str] = {
    "left": "Move left",
    "right": "Move right",
    "up": "Move up / climb",
    "down": "Move down / climb",
    "jump": "Jump",
    "dash": "Dash",
    "interact": "Interact",
    "pause": "Pause",
    "restart": "Restart level",
    "map": "Level map",
}

# Order shown in the controls menu.
ACTION_ORDER: List[str] = [
    "left", "right", "up", "down", "jump", "dash",
    "interact", "pause", "restart", "map",
]

# Extra alternative keys that always work (keyboard convenience).
ALWAYS_WORKING: Dict[str, List[int]] = {
    "left": [pygame.K_LEFT],
    "right": [pygame.K_RIGHT],
    "up": [pygame.K_UP],
    "down": [pygame.K_DOWN],
    "jump": [pygame.K_z, pygame.K_k],
    "dash": [pygame.K_LCTRL, pygame.K_x],
    "pause": [pygame.K_p],
    "restart": [pygame.K_BACKSPACE],
}


@dataclass
class InputState:
    """Snapshot of this frame's input for gameplay code."""

    held: set
    pressed: set
    released: set

    def is_held(self, action: str) -> bool:
        return action in self.held

    def just_pressed(self, action: str) -> bool:
        return action in self.pressed

    def just_released(self, action: str) -> bool:
        return action in self.released


class InputMap:
    def __init__(self, keybinds: Optional[Dict[str, int]] = None) -> None:
        self.bindings: Dict[str, int] = dict(DEFAULT_KEYBINDS)
        if keybinds:
            for action, key in keybinds.items():
                if action in DEFAULT_KEYBINDS and isinstance(key, int):
                    self.bindings[action] = key
        self.pad = None          # optional pygame.joystick.Joystick

    def attach_pad(self, pad) -> None:
        self.pad = pad

    # -- rebinding ---------------------------------------------------------

    def key_for(self, action: str) -> int:
        return self.bindings.get(action, DEFAULT_KEYBINDS.get(action, pygame.K_UNKNOWN))

    def rebind(self, action: str, key: int) -> bool:
        """Assign a key. If the key is used elsewhere, swap the two."""
        if action not in DEFAULT_KEYBINDS:
            return False
        for other, other_key in list(self.bindings.items()):
            if other != action and other_key == key:
                self.bindings[other] = self.bindings[action]
                break
        self.bindings[action] = key
        return True

    def reset(self) -> None:
        self.bindings = dict(DEFAULT_KEYBINDS)

    def to_dict(self) -> Dict[str, int]:
        return dict(self.bindings)

    # -- queries -----------------------------------------------------------

    def keys_for(self, action: str) -> List[int]:
        keys = [self.key_for(action)]
        keys.extend(ALWAYS_WORKING.get(action, []))
        return [k for k in keys if k != pygame.K_UNKNOWN]

    def label(self, key: int) -> str:
        if key in (pygame.K_LSHIFT, pygame.K_RSHIFT):
            return "SHIFT"
        if key in (pygame.K_LCTRL, pygame.K_RCTRL):
            return "CTRL"
        if key in (pygame.K_LALT, pygame.K_RALT):
            return "ALT"
        name = pygame.key.name(key)
        return name.upper() if len(name) <= 8 else name.title()

    def conflicting(self, action: str, key: int) -> Optional[str]:
        """Return the action that already owns ``key`` (excluding ``action``)."""
        for other, other_key in self.bindings.items():
            if other != action and other_key == key:
                return other
        return None

    # -- frame processing --------------------------------------------------

    def build_state(self, events: List[pygame.event.Event]) -> InputState:
        held: set = set()
        pressed: set = set()
        released: set = set()
        pressed_keys: set = set()
        released_keys: set = set()

        for ev in events:
            if ev.type == pygame.KEYDOWN:
                pressed_keys.add(ev.key)
            elif ev.type == pygame.KEYUP:
                released_keys.add(ev.key)

        keys_down = pygame.key.get_pressed()

        for action in DEFAULT_KEYBINDS:
            own = self.bindings.get(action, DEFAULT_KEYBINDS[action])
            extras = ALWAYS_WORKING.get(action, [])
            all_keys = [own] + extras
            if any(keys_down[k] for k in all_keys if 0 <= k < len(keys_down)):
                held.add(action)
            if any(k in pressed_keys for k in all_keys):
                pressed.add(action)
            if any(k in released_keys for k in all_keys):
                released.add(action)

        # -- gamepad (held state; button edges arrive as synthetic events) --
        pad = self.pad
        if pad is not None:
            try:
                n_ax = pad.get_numaxes()
                n_hat = pad.get_numhats()
                n_btn = pad.get_numbuttons()
            except pygame.error:
                pad = self.pad = None
        if pad is not None:
            if n_ax >= 1:
                ax = pad.get_axis(0)
                if ax < -0.35:
                    held.add("left")
                elif ax > 0.35:
                    held.add("right")
            if n_ax >= 2:
                ay = pad.get_axis(1)
                if ay < -0.35:
                    held.add("up")
                elif ay > 0.35:
                    held.add("down")
            if n_hat >= 1:
                hx, hy = pad.get_hat(0)
                if hx < 0:
                    held.add("left")
                elif hx > 0:
                    held.add("right")
                if hy > 0:
                    held.add("up")
                elif hy < 0:
                    held.add("down")
            for bi, action in ((0, "jump"), (1, "dash"), (2, "interact")):
                if bi < n_btn and pad.get_button(bi):
                    held.add(action)

        return InputState(held=held, pressed=pressed, released=released)
