"""Lightweight particle system: dust, sparks, blobs, floating text.

Particles are plain surfaces (white rectangles / tiles) drawn with alpha so
the whole game stays 1-bit-ish: we use hard 1-bit shapes with occasional
fading via per-surface alpha.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from typing import List, Optional, Tuple

import pygame

Color = Tuple[int, int, int]


@dataclass
class Particle:
    x: float
    y: float
    vx: float
    vy: float
    life: float
    max_life: float
    size: float = 2.0
    color: Color = (255, 255, 255)
    gravity: float = 0.0
    drag: float = 0.0
    shrink: bool = True
    shape: str = "rect"          # rect | line | dot
    angle: float = 0.0
    spin: float = 0.0
    alive: bool = True

    @property
    def t(self) -> float:
        """0..1 progress through life."""
        return 1.0 - max(0.0, self.life) / max(0.0001, self.max_life)


class ParticleSystem:
    def __init__(self, cap: int = 900) -> None:
        self.particles: List[Particle] = []
        self.texts: List[dict] = []
        self.cap = cap

    # -- emission ----------------------------------------------------------

    def _add(self, p: Particle) -> None:
        if len(self.particles) < self.cap:
            self.particles.append(p)

    def burst(self, x: float, y: float, count: int = 8, *, speed: float = 90.0,
              life: float = 0.45, size: float = 2.0, color: Color = (255, 255, 255),
              gravity: float = 300.0, spread: float = math.tau,
              direction: float = 0.0, drag: float = 0.0, shape: str = "rect") -> None:
        for _ in range(count):
            ang = direction + random.uniform(-spread / 2, spread / 2)
            spd = speed * random.uniform(0.35, 1.0)
            self._add(Particle(
                x=x + random.uniform(-2, 2), y=y + random.uniform(-2, 2),
                vx=math.cos(ang) * spd, vy=math.sin(ang) * spd,
                life=life * random.uniform(0.6, 1.2), max_life=life,
                size=size * random.uniform(0.7, 1.3), color=color,
                gravity=gravity, drag=drag, shape=shape,
                angle=ang, spin=random.uniform(-6, 6),
            ))

    def dust(self, x: float, y: float, count: int = 5, *, up: bool = False) -> None:
        for _ in range(count):
            vx = random.uniform(-45, 45)
            vy = random.uniform(-70, -20) if up else random.uniform(-30, -8)
            self._add(Particle(
                x=x + random.uniform(-5, 5), y=y,
                vx=vx, vy=vy, life=random.uniform(0.25, 0.5), max_life=0.5,
                size=random.choice([2, 2, 3]), color=(190, 190, 190),
                gravity=60, drag=3.0, shape="dot",
            ))

    def sparks(self, x: float, y: float, count: int = 10, *, speed: float = 150.0) -> None:
        self.burst(x, y, count, speed=speed, life=0.35, size=2,
                   gravity=420, drag=1.5, shape="rect")

    def splash(self, x: float, y: float) -> None:
        self.burst(x, y, 12, speed=110, life=0.5, size=2, gravity=500,
                   direction=-math.pi / 2, spread=2.2, shape="rect")

    def poof(self, x: float, y: float, count: int = 14) -> None:
        self.burst(x, y, count, speed=70, life=0.55, size=3,
                   gravity=-40, drag=4.0, shape="dot")

    def explosion(self, x: float, y: float, radius: float = 18.0) -> None:
        self.burst(x, y, 24, speed=180, life=0.5, size=3, gravity=260,
                   drag=2.0, shape="rect")
        self.burst(x, y, 10, speed=80, life=0.7, size=4, gravity=0,
                   drag=5.0, shape="dot")

    def gem_pickup(self, x: float, y: float, big: bool = False) -> None:
        n = 14 if big else 8
        self.burst(x, y, n, speed=120, life=0.5, size=2, gravity=140,
                   direction=-math.pi / 2, spread=math.tau, shape="rect")

    def trail(self, x: float, y: float, vx: float = 0.0) -> None:
        self._add(Particle(
            x=x + random.uniform(-3, 3), y=y + random.uniform(-3, 3),
            vx=-vx * 0.15 + random.uniform(-10, 10), vy=random.uniform(-8, 8),
            life=0.22, max_life=0.22, size=3, color=(255, 255, 255),
            gravity=0, drag=4.0, shape="dot",
        ))

    def land_ring(self, x: float, y: float) -> None:
        for i in range(10):
            ang = math.tau * i / 10
            self._add(Particle(
                x=x, y=y, vx=math.cos(ang) * 70, vy=math.sin(ang) * 24 - 10,
                life=0.3, max_life=0.3, size=2, gravity=180, drag=2.5,
                shape="rect", angle=ang,
            ))

    def floating_text(self, x: float, y: float, text: str, *, size: int = 8,
                      life: float = 0.9, color: Color = (255, 255, 255),
                      vy: float = -34.0) -> None:
        self.texts.append({
            "x": x, "y": y, "text": text, "size": size,
            "life": life, "max_life": life, "color": color, "vy": vy,
        })

    # -- update ------------------------------------------------------------

    def update(self, dt: float) -> None:
        alive: List[Particle] = []
        for p in self.particles:
            p.life -= dt
            if p.life <= 0:
                continue
            if p.drag:
                damp = math.exp(-p.drag * dt)
                p.vx *= damp
                p.vy *= damp
            p.vy += p.gravity * dt
            p.x += p.vx * dt
            p.y += p.vy * dt
            p.angle += p.spin * dt
            alive.append(p)
        self.particles = alive

        for t in self.texts:
            t["life"] -= dt
            t["y"] += t["vy"] * dt
            t["vy"] *= math.exp(-2.0 * dt)
        self.texts = [t for t in self.texts if t["life"] > 0]

    def clear(self) -> None:
        self.particles.clear()
        self.texts.clear()

    # -- draw --------------------------------------------------------------

    def draw(self, surf: pygame.Surface, camera=None) -> None:
        for p in self.particles:
            alpha = p.life / p.max_life
            if p.shrink:
                s = max(1, int(round(p.size * (0.35 + 0.65 * alpha))))
            else:
                s = max(1, int(round(p.size)))
            x, y = p.x, p.y
            if camera is not None:
                x, y = camera.world_to_screen(x, y)
            x, y = int(x), int(y)
            if p.shape == "dot":
                pygame.draw.rect(surf, p.color, pygame.Rect(x - s // 2, y - s // 2, s, s))
            elif p.shape == "line":
                ln = max(2, int(s * 2))
                x2 = int(x + math.cos(p.angle) * ln)
                y2 = int(y + math.sin(p.angle) * ln)
                pygame.draw.line(surf, p.color, (x, y), (x2, y2), 1)
            else:
                pygame.draw.rect(surf, p.color, pygame.Rect(x - s // 2, y - s // 2, s, s))
