"""Runtime chip-tune music generator.

Writes small 16-bit mono WAV loops into ``data/music`` on first boot.  The
compositions are seeded per track so every install gets the same tunes, but
they are genuinely synthesised here — no audio files ship with the repo.
"""

from __future__ import annotations

import math
import random
import struct
import wave
from pathlib import Path
from typing import List, Tuple

from . import paths

SR = 22050

# ---------------------------------------------------------------------------
# Note helpers
# ---------------------------------------------------------------------------

NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def freq(name: str) -> float:
    """'A4' -> 440.0"""
    n = name[:-1]
    octv = int(name[-1])
    semis = NOTE_NAMES.index(n) + (octv - 4) * 12 - 9
    return 440.0 * (2 ** (semis / 12))


# ---------------------------------------------------------------------------
# Instruments (each returns a mono float list for one note)
# ---------------------------------------------------------------------------

def _env(i: int, n: int, attack: float = 0.01, release: float = 0.4) -> float:
    t = i / n
    if t < attack:
        return t / attack
    if t > 1 - release:
        return max(0.0, (1 - t) / release)
    return 1.0


def osc_square(f: float, dur: float, duty: float = 0.5, detune: float = 0.0) -> List[float]:
    n = int(SR * dur)
    out = [0.0] * n
    phase = 0.0
    inc = (f + detune) / SR
    for i in range(n):
        phase += inc
        if phase >= 1.0:
            phase -= 1.0
        v = 1.0 if phase < duty else -1.0
        out[i] = v * _env(i, n, 0.008, 0.35)
    return out


def osc_saw(f: float, dur: float) -> List[float]:
    n = int(SR * dur)
    out = [0.0] * n
    phase = 0.0
    inc = f / SR
    for i in range(n):
        phase += inc
        if phase >= 1.0:
            phase -= 1.0
        out[i] = (phase * 2 - 1) * _env(i, n, 0.01, 0.3)
    return out


def osc_sine(f: float, dur: float, click: bool = False) -> List[float]:
    n = int(SR * dur)
    out = [0.0] * n
    phase = 0.0
    inc = f / SR
    for i in range(n):
        phase += inc
        v = math.sin(phase * math.tau)
        if click and i < SR * 0.02:
            # pitch drop for kicks
            v = math.sin((phase + (1 - i / (SR * 0.02)) * 3) * math.tau)
        out[i] = v * _env(i, n, 0.004, 0.5 if not click else 0.8)
    return out


def noise(dur: float, tone: float = 0.5) -> List[float]:
    """tone 0 = white, 1 = dark (simple one-pole lowpass)."""
    n = int(SR * dur)
    rng = random.Random(1234)
    out = [0.0] * n
    lp = 0.0
    for i in range(n):
        v = rng.uniform(-1, 1)
        lp += (v - lp) * (1.0 - tone * 0.92)
        out[i] = lp * _env(i, n, 0.002, 0.7)
    return out


def hihat(dur: float = 0.06) -> List[float]:
    n = int(SR * dur)
    rng = random.Random(99)
    out = [0.0] * n
    for i in range(n):
        v = rng.uniform(-1, 1)
        out[i] = v * (1 - i / n) ** 2
    return out


# ---------------------------------------------------------------------------
# Mixer
# ---------------------------------------------------------------------------

class Track:
    def __init__(self, dur: float) -> None:
        self.n = int(SR * dur)
        self.buf = [0.0] * self.n

    def add(self, samples: List[float], at: float, gain: float = 1.0) -> None:
        start = int(at * SR)
        for i, v in enumerate(samples):
            j = start + i
            if 0 <= j < self.n:
                self.buf[j] += v * gain

    def write_wav(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(path), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            frames = bytearray()
            for v in self.buf:
                iv = int(max(-1.0, min(1.0, v)) * 32000)
                frames += struct.pack("<h", iv)
            wf.writeframes(bytes(frames))


# ---------------------------------------------------------------------------
# Composition engine
# ---------------------------------------------------------------------------

SCALE = [0, 2, 3, 5, 7, 8, 10]        # natural minor
CHORDS = [0, 5, 3, 4]                 # i VI III VII (dark & heroic)


def _chord_freq(root_semi: int, degree: int, octave: int = 4) -> float:
    semi = root_semi + SCALE[degree % 7] + (octave - 4) * 12
    return 440.0 * (2 ** ((semi - 9) / 12))


def _compose(theme: str, dur: float, seed: int) -> Track:
    rng = random.Random(seed)
    tr = Track(dur)
    tempo = {"menu": 96, "level": 132, "boss": 150, "victory": 120}.get(theme, 120)
    beat = 60.0 / tempo
    bar = beat * 4
    root = {"menu": -4, "level": 0, "boss": -2, "victory": 0}.get(theme, 0)

    bars = int(dur / bar)
    melody_step = 2

    for b in range(bars):
        t0 = b * bar
        chord = CHORDS[b % len(CHORDS)]
        # ---- bass -------------------------------------------------------
        bass_notes = [(0, 0.5), (0, 0.5), (7, 0.5), (0, 0.5)] if theme != "boss" \
            else [(0, 0.25)] * 8
        for k, (deg, lenb) in enumerate(bass_notes):
            f = _chord_freq(root + SCALE[chord], deg % 7, octave=2)
            tr.add(osc_square(f, beat * lenb * 0.95, duty=0.5),
                   t0 + k * beat * lenb, gain=0.34)

        # ---- chords / pad ----------------------------------------------
        for deg in (0, 2, 4):
            f = _chord_freq(root + SCALE[chord], (chord + deg) % 7, octave=3)
            tr.add(osc_saw(f, bar * 0.98) if theme in ("menu", "victory")
                   else osc_square(f, bar * 0.98, duty=0.25),
                   t0, gain=0.10)

        # ---- melody -----------------------------------------------------
        if theme == "victory":
            pattern = [0, 2, 4, 7, 4, 2, 0, 0]
            for k, deg in enumerate(pattern):
                f = _chord_freq(root + 12, deg, octave=5)
                tr.add(osc_square(f, beat * 0.5, duty=0.35),
                       t0 + k * beat * 0.5, gain=0.22)
        else:
            notes = 8 if theme != "boss" else 16
            step_dur = bar / notes
            for k in range(notes):
                if rng.random() < (0.28 if theme != "boss" else 0.42):
                    continue  # rests
                melody_step = max(0, min(6, melody_step + rng.choice([-2, -1, -1, 1, 1, 2])))
                octv = 5 if melody_step >= 4 else 4
                f = _chord_freq(root + 12 + SCALE[chord], melody_step, octave=octv)
                length = step_dur * rng.choice([0.9, 0.9, 0.45])
                wave_fn = osc_square if theme != "menu" else osc_sine
                tr.add(wave_fn(f, length, duty=0.3) if theme != "menu"
                       else wave_fn(f, length),
                       t0 + k * step_dur, gain=0.20)

        # ---- drums ------------------------------------------------------
        for k in range(4):
            t = t0 + k * beat
            if theme == "menu":
                if k in (0, 2):
                    tr.add(osc_sine(58, 0.16, click=True), t, gain=0.5)
                if k == 2:
                    tr.add(hihat(0.05), t, gain=0.18)
            else:
                # kick
                tr.add(osc_sine(64, 0.14, click=True), t, gain=0.55)
                # snare-ish noise on 2 & 4
                if k in (1, 3):
                    tr.add(noise(0.12, tone=0.3), t, gain=0.30)
                # hats on 8ths
                tr.add(hihat(0.045), t, gain=0.16)
                tr.add(hihat(0.03), t + beat * 0.5, gain=0.10)

        # ---- bass drum roll fills at bar ends ---------------------------
        if theme in ("boss", "level") and b % 4 == 3:
            for k in range(4):
                tr.add(osc_sine(70, 0.07, click=True), t0 + bar - beat + k * beat / 4,
                       gain=0.4)

    # gentle master fade at the very end
    fade = int(SR * 1.2)
    for i in range(fade):
        idx = tr.n - fade + i
        if 0 <= idx < tr.n:
            tr.buf[idx] *= 1 - i / fade
    return tr


TRACKS = {
    "menu": (48.0, 101),
    "level": (64.0, 202),
    "boss": (48.0, 303),
    "victory": (24.0, 404),
}


def ensure_music(force: bool = False, progress_cb=None) -> List[Path]:
    """Generate every missing track; returns paths written."""
    written: List[Path] = []
    for name, (dur, seed) in TRACKS.items():
        out = paths.MUSIC_DIR / f"{name}_theme.wav"
        if out.exists() and not force:
            continue
        if progress_cb:
            progress_cb(name)
        tr = _compose(name, dur, seed)
        tr.write_wav(out)
        written.append(out)
    return written


if __name__ == "__main__":  # pragma: no cover
    for p in ensure_music(force=True):
        print("wrote", p)
