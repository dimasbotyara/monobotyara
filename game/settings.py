"""Global game constants & default settings.

Everything here is import-time constant; player-tweakable options live in
``game.saves`` (Settings) and are applied on top of these defaults.
"""

from __future__ import annotations

# ---------------------------------------------------------------------------
# Video
# ---------------------------------------------------------------------------

# Internal (pixel-art) resolution. 40 x 22.5 tiles of 16 px.
INTERNAL_W = 640
INTERNAL_H = 360
TILE = 16

# Windowed scale factors offered in settings.
SCALES = (1, 2, 3)
DEFAULT_SCALE = 2
FPS_LIMIT_OPTIONS = (60, 120, 144, 0)  # 0 = uncapped
DEFAULT_FPS_LIMIT = 60

GAME_TITLE = "MONOBOTYARA"
GAME_SUBTITLE = "A 1-BIT PLATFORMER"

# ---------------------------------------------------------------------------
# Palette (strictly monochrome)
# ---------------------------------------------------------------------------

BLACK = (0, 0, 0)
WHITE = (255, 255, 255)
DARK = (17, 17, 17)          # subtle UI panels
MID = (84, 84, 84)           # secondary text
LIGHT = (170, 170, 170)      # secondary graphics

# ---------------------------------------------------------------------------
# Physics (pixels / second unless noted)
# ---------------------------------------------------------------------------

GRAVITY = 1500.0
MAX_FALL = 430.0

PLAYER_ACCEL = 1500.0
PLAYER_AIR_ACCEL = 950.0
PLAYER_DECEL = 1900.0
PLAYER_FRICTION = 1750.0
PLAYER_MAX_SPEED = 165.0

JUMP_VELOCITY = -405.0
JUMP_CUT_MULTIPLIER = 0.42      # release jump early -> shorter hop
COYOTE_TIME = 0.10              # seconds after leaving ground
JUMP_BUFFER = 0.12              # press jump just before landing

DOUBLE_JUMP_VELOCITY = -350.0

WALL_SLIDE_SPEED = 62.0
WALL_JUMP_VX = 215.0
WALL_JUMP_VY = -375.0
WALL_STICK_TIME = 0.12          # grace so wall jumps feel forgiving

DASH_SPEED = 330.0
DASH_TIME = 0.16
DASH_COOLDOWN = 0.45            # in the air after touching ground

CLIMB_SPEED = 90.0

# ---------------------------------------------------------------------------
# Combat / health
# ---------------------------------------------------------------------------

MAX_HP = 3
INVULN_TIME = 1.2               # seconds of i-frames after a hit
ENEMY_STOMP_BOUNCE = -260.0
PLAYER_HURT_KNOCKBACK = 150.0

# ---------------------------------------------------------------------------
# Gameplay timing
# ---------------------------------------------------------------------------

TRANSITION_TIME = 0.35          # fade duration, seconds
CHECKPOINT_RESPAWN_DELAY = 0.55
DEATH_RESPAWN_DELAY = 0.75

# ---------------------------------------------------------------------------
# Achievements / stats keys are declared in game.achievements
# ---------------------------------------------------------------------------
