'use strict';
/* =========================================================================
   Sound: Kenney "Digital Audio" SFX  +  a tiny in-house 1-bit chiptune engine
   ========================================================================= */

const SFX_FILES = {
  jump: 'phaseJump1', jump2: 'phaseJump3', land: 'lowDown', landSoft: 'lowRandom',
  dash: 'phaseJump5', coin: 'pepSound1', coin2: 'pepSound2', gem: 'powerUp5',
  heart: 'powerUp2', shield: 'powerUp7', hurt: 'phaserDown1', death: 'phaserDown3',
  kill: 'spaceTrash2', stomp: 'spaceTrash4', checkpoint: 'threeTone1',
  key: 'twoTone2', door: 'phaseJump4', spring: 'phaserUp4', shoot: 'laser2',
  uiMove: 'tone1', uiSelect: 'pepSound3', uiBack: 'lowDown', achievement: 'threeTone2',
  pause: 'twoTone1', secret: 'powerUp10', bossHit: 'zapThreeToneDown',
  explode: 'spaceTrash1', crumble: 'lowDown', deny: 'zapTwoTone2', powerup: 'powerUp3',
  laser: 'laser4', phase: 'phaseJump2', trash: 'spaceTrash3', win: 'powerUp11'
};

const Sound = {
  ctx: null,
  sfxBuffers: {},
  sfxLoading: {},
  master: null,
  sfxGain: null,
  musicGain: null,
  muted: false,
  ready: false,

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 1;
      this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.master);
      this.musicGain.connect(this.master);
      this.applyVolumes();
      this.ready = true;
      if (this._pendingMusic) { const t = this._pendingMusic; this._pendingMusic = null; this.playMusic(t); }
      for (const k of ['jump', 'jump2', 'coin', 'coin2', 'hurt', 'land', 'dash', 'uiMove', 'uiSelect', 'uiBack', 'death', 'gem', 'checkpoint', 'powerup']) this.preload(k);
    } catch (e) { console.warn('audio unavailable', e); }
  },
  applyVolumes() {
    if (!this.ctx) return;
    const sfx = Settings.get('sfx') * (this.muted ? 0 : 1);
    const mus = Settings.get('music') * (this.muted ? 0 : 1);
    this.sfxGain.gain.value = sfx * 0.9;
    this.musicGain.gain.value = mus * 0.75;
  },
  preload(name) {
    const file = SFX_FILES[name];
    if (!file || this.sfxBuffers[name] || this.sfxLoading[name] || !this.ctx) return;
    this.sfxLoading[name] = true;
    const url = `assets/kenney_digital-audio/Audio/${file}.ogg`;
    fetch(url).then((r) => r.arrayBuffer()).then((buf) => new Promise((res, rej) => {
      this.ctx.decodeAudioData(buf, (b) => { this.sfxBuffers[name] = b; res(); this.sfxLoading[name] = false; }, rej);
    })).catch(() => { this.sfxLoading[name] = false; });
  },
  play(name, opts) {
    opts = opts || {};
    if (!this.ctx || this.muted || Settings.get('sfx') <= 0.001) return;
    const buf = this.sfxBuffers[name];
    if (!buf) { this.preload(name); return; }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opts.rate || randRange(0.96, 1.04);
    const g = this.ctx.createGain();
    g.gain.value = opts.vol == null ? 1 : opts.vol;
    if (opts.pitchShift) g.playbackRate = opts.pitchShift;
    src.connect(g); g.connect(this.sfxGain);
    src.start(0);
  },

  /* ----------------------------- music ------------------------------- */
  music: null,
  musicTimer: null,
  currentTrack: null,
  _pendingMusic: null,
  musicPaused: false,

  playMusic(name, opts) {
    opts = opts || {};
    if (!this.ctx) { this._pendingMusic = name; return; }
    if (this.currentTrack === name && !opts.force) return;
    this.stopMusic(true);
    const track = MUSIC_TRACKS[name];
    if (!track) return;
    this.currentTrack = name;
    const state = {
      track, name, step: 0, nextTime: this.ctx.currentTime + 0.08,
      stepDur: 60 / track.bpm / 4, // 16th notes
      playing: true
    };
    this.music = state;
    this.musicTimer = setInterval(() => this.schedule(), 25);
    this.schedule();
  },
  schedule() {
    const st = this.music;
    if (!st || !this.ctx || !st.playing) return;
    if (this.musicPaused) return;
    const ahead = 0.2;
    let guard = 0;
    while (st.nextTime < this.ctx.currentTime + ahead && guard++ < 64) {
      this.playStep(st, st.step, st.nextTime);
      st.nextTime += st.stepDur;
      st.step = (st.step + 1) % st.track.length;
    }
  },
  playStep(st, step, time) {
    const tr = st.track;
    for (const ch of tr.channels) {
      const tok = ch.steps[step % ch.steps.length];
      if (!tok || tok === '-' || tok === '.') continue;
      if (ch.inst === 'drums') this.drum(tok, time, ch.vol);
      else {
        const freq = noteFreq(tok);
        if (freq) this.note(ch.inst, freq, time, st.stepDur * (ch.len || 1.6), ch.vol, ch.detune || 0);
      }
    }
    if (tr.onStep) tr.onStep(step, time);
  },
  note(inst, freq, time, dur, vol, detune) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    let node;
    const v = (vol == null ? 0.12 : vol) * (this.musicPaused ? 0.35 : 1);
    if (inst === 'bass') {
      node = ctx.createOscillator();
      node.type = 'triangle';
      node.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(v * 1.5, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur * 1.3);
    } else if (inst === 'lead') {
      node = ctx.createOscillator();
      node.setPeriodicWave(this.pulseWave(0.25));
      node.frequency.value = freq;
      if (detune) node.detune.value = detune;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(v, time + 0.008);
      g.gain.setValueAtTime(v, time + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    } else if (inst === 'soft') {
      node = ctx.createOscillator();
      node.setPeriodicWave(this.pulseWave(0.5));
      node.frequency.value = freq;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 1400;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(v * 0.8, time + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur * 2.2);
      node.connect(f); f.connect(g);
      g.connect(this.musicGain);
      node.start(time); node.stop(time + dur * 2.4);
      return;
    } else if (inst === 'arp') {
      node = ctx.createOscillator();
      node.setPeriodicWave(this.pulseWave(0.125));
      node.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(v * 0.7, time + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.9);
    } else {
      node = ctx.createOscillator();
      node.frequency.value = freq;
    }
    node.connect(g);
    g.connect(this.musicGain);
    node.start(time);
    node.stop(time + dur + 0.08);
  },
  pulseWave(duty) {
    if (!this._waves) this._waves = {};
    const key = String(duty);
    if (this._waves[key]) return this._waves[key];
    const n = 32, real = new Float32Array(n), imag = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      real[i] = (2 / (i * Math.PI)) * Math.sin(Math.PI * i * duty);
      imag[i] = 0;
    }
    const w = this.ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    this._waves[key] = w;
    return w;
  },
  noiseBuffer() {
    if (this._noise) return this._noise;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 0.35);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noise = buf;
    return buf;
  },
  drum(kind, time, vol) {
    const ctx = this.ctx;
    const v = (vol == null ? 0.1 : vol) * (this.musicPaused ? 0.4 : 1);
    const g = ctx.createGain();
    g.connect(this.musicGain);
    if (kind === 'k') {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, time);
      o.frequency.exponentialRampToValueAtTime(42, time + 0.12);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(v * 1.9, time + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
      o.connect(g); o.start(time); o.stop(time + 0.2);
    } else if (kind === 's') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer();
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(v * 1.3, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
      src.connect(f); f.connect(g); src.start(time); src.stop(time + 0.16);
    } else if (kind === 'h') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer();
      const f = ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 7200;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(v * 0.5, time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
      src.connect(f); f.connect(g); src.start(time); src.stop(time + 0.06);
    }
  },
  stopMusic(immediate) {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
    if (this.music) { this.music.playing = false; this.music = null; }
    this.currentTrack = null;
  },
  setPaused(p) {
    this.musicPaused = p;
    if (this.ctx) {
      const target = (Settings.get('music') * (this.muted ? 0 : 1)) * (p ? 0.3 : 0.75);
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
    }
  },
  toggleMute() {
    this.muted = !this.muted;
    this.applyVolumes();
    return this.muted;
  }
};

const NOTE_BASE = { c: 0, 'c#': 1, db: 1, d: 2, 'd#': 3, eb: 3, e: 4, f: 5, 'f#': 6, gb: 6, g: 7, 'g#': 8, ab: 8, a: 9, 'a#': 10, bb: 10, b: 11 };
function noteFreq(name) {
  const m = /^([a-g][#b]?)(-?\d)$/i.exec(String(name));
  if (!m) return 0;
  const semi = NOTE_BASE[m[1].toLowerCase()];
  if (semi == null) return 0;
  const oct = parseInt(m[2], 10);
  const midi = 12 * (oct + 1) + semi;
  return 440 * Math.pow(2, (midi - 69) / 12);
}
/* parse "a4 . e5 -" into tokens (spaces/dashes bar separators ignored) */
function parseSteps(str) {
  const out = [];
  for (const raw of str.replace(/\|/g, ' ').trim().split(/\s+/)) {
    out.push(raw);
  }
  return out;
}
function buildTrack(def) {
  const chans = def.channels.map((c) => Object.assign({}, c, { steps: parseSteps(c.steps) }));
  const len = def.length || Math.max.apply(null, chans.map((c) => c.steps.length));
  return { bpm: def.bpm, channels: chans, length: len, loop: def.loop !== false, onStep: def.onStep };
}

/* --------------------------- soundtrack ------------------------------- */
/* 16th-note grid. "-" rest, "." hold.  drums: k=kick s=snare h=hat */
const MUSIC_TRACKS = {
  menu: buildTrack({
    bpm: 78,
    channels: [
      { inst: 'arp', vol: 0.075, steps: `
        a3 . e4 . c4 . e4 . f3 . c4 . a3 . c4 . c4 . g4 . e4 . g4 . g3 . d4 . b3 . d4 .
        a3 . e4 . a4 . e4 . f3 . c4 . f4 . c4 . c4 . g4 . b4 . g4 . g3 . d4 . b3 . g3 .` },
      { inst: 'bass', vol: 0.085, len: 3.2, steps: `
        a2 - - - - - - - f2 - - - - - - - c3 - - - - - - - g2 - - - - - - -
        a2 - - - - - - - f2 - - - - - - - c3 - - - - - - - g2 - - - - - - -` },
      { inst: 'soft', vol: 0.05, len: 4, steps: `
        a4 - - - - - - - f4 - - - - - - - c5 - - - - - - - b4 - - - - - - -
        e4 - - - - - - - c5 - - - - - - - a4 - - - - - - - d4 - - - - - - -` }
    ]
  }),
  w1: buildTrack({
    bpm: 118,
    channels: [
      { inst: 'lead', vol: 0.085, steps: `
        d4 . f4 . a4 . f4 . d4 . f4 . c5 . a4 . bb3 . d4 . f4 . d4 . bb3 . d4 . a4 . f4 .
        c4 . e4 . g4 . e4 . c4 . e4 . bb4 . g4 . a3 . c#4 . e4 . c#4 . a3 . c#4 . e4 . c#4 .` },
      { inst: 'bass', vol: 0.1, len: 1.1, steps: `
        d2 - d2 - d3 - d2 - d2 - d2 - d3 - d2 - bb1 - bb1 - bb2 - bb1 - f2 - f2 - f2 - f2 - f3 - f2 -
        c2 - c2 - c3 - c2 - c2 - c2 - c3 - c2 - a1 - a1 - a2 - a1 - a1 - a1 - a2 - a1 -` },
      { inst: 'drums', vol: 0.09, steps: `
        k - h - s - h - k - h - s - h h k - h - s - h - k - h - s - h h
        k - h - s - h - k - h - s - h h k - h - s - h h k k h h s s h h` }
    ]
  }),
  w2: buildTrack({
    bpm: 104,
    channels: [
      { inst: 'soft', vol: 0.06, steps: `
        g4 - - - b4 - - - d5 - - - b4 - - - e4 - - - g4 - - - b4 - - - g4 - - -
        c5 - - - b4 - - - g4 - - - e4 - - - d4 - - - f#4 - - - a4 - - - d5 - - -` },
      { inst: 'arp', vol: 0.06, steps: `
        g3 b3 d4 b3 g3 b3 d4 b3 e3 g3 b3 g3 e3 g3 b3 g3 c3 e3 g3 e3 c3 e3 g3 e3 d3 f#3 a3 f#3 d3 f#3 a3 f#3
        g3 b3 d4 b3 g3 b3 d4 b3 e3 g3 b3 g3 e3 g3 b3 g3 c3 e3 g3 e3 c3 e3 g3 e3 d3 f#3 a3 f#3 d3 a3 f#3 d3` },
      { inst: 'bass', vol: 0.085, len: 2.4, steps: `
        g2 - - - - - - - e2 - - - - - - - c2 - - - - - - - d2 - - - - - - -
        g2 - - - - - - - e2 - - - - - - - c2 - - - - - - - d2 - - - - - - -` },
      { inst: 'drums', vol: 0.07, steps: `
        k - - h s - - h k - - h s - h -
        k - - h s - - h k - h h s - h h` }
    ]
  }),
  w3: buildTrack({
    bpm: 128,
    channels: [
      { inst: 'lead', vol: 0.08, steps: `
        e5 . b4 . g4 . b4 . e5 . f#5 . g5 . f#5 . e5 . b4 . d5 . b4 . g4 . e4 .
        c5 . g4 . e4 . g4 . c5 . d5 . e5 . d5 . b4 . g4 . b4 . e4 . b4 . g4 .` },
      { inst: 'bass', vol: 0.1, len: 1.0, steps: `
        e2 e2 - e2 e2 - e2 - g2 g2 - g2 g2 - g2 - c2 c2 - c2 c2 - c2 - d2 d2 - d2 d2 - d2 -
        e2 e2 - e2 e2 - e2 - g2 g2 - g2 g2 - g2 - c2 c2 - c2 c2 - c2 - b1 b1 - b1 b1 - b1 -` },
      { inst: 'drums', vol: 0.1, steps: `
        k h s h k h s h k h s h k h s h
        k h s h k h s h k k s h h s k k` }
    ]
  }),
  boss: buildTrack({
    bpm: 148,
    channels: [
      { inst: 'lead', vol: 0.085, steps: `
        d5 . c#5 . d5 . f5 . e5 . d5 . a#4 . a4 . d5 . c#5 . d5 . g#4 . a4 . d5 .
        f5 . e5 . d5 . c#5 . d5 . a4 . a#4 . c5 . d5 . e5 . f5 . e5 . d5 . c#5 .` },
      { inst: 'bass', vol: 0.11, len: 0.9, steps: `
        d2 d2 d2 - d2 d2 d2 - d2 d2 d2 - d2 d2 d2 -
        a#1 a#1 a#1 - a#1 a#1 a#1 - g#1 g#1 g#1 - g#1 g#1 a1 a1` },
      { inst: 'drums', vol: 0.1, steps: `
        k h s h k h s h k h s h k s s s
        k h s h k h s h k h s h k s s h` }
    ]
  }),
  secret: buildTrack({
    bpm: 92,
    channels: [
      { inst: 'soft', vol: 0.06, steps: `
        d4 - - - f4 - - - a4 - - - c5 - - - b4 - - - g4 - - - e4 - - - c#4 - - -
        d4 - - - f4 - - - a4 - - - d5 - - - c5 - - - a4 - - - f4 - - - d4 - - -` },
      { inst: 'bass', vol: 0.075, len: 3, steps: `d2 - - - - - - - d2 - - - - - - - a1 - - - - - - - a1 - - - - - - -` }
    ]
  }),
  victory: buildTrack({
    bpm: 130, loop: false,
    channels: [
      { inst: 'lead', vol: 0.1, steps: `c5 e5 g5 c6 . g5 c6 . e6 . . . c6 - - -` },
      { inst: 'bass', vol: 0.1, len: 2, steps: `c3 - - - c3 - - - g2 - - - c3 - - -` },
      { inst: 'drums', vol: 0.1, steps: `k - h - k s s s k - s s s s s s` }
    ]
  }),
  gameover: buildTrack({
    bpm: 72, loop: false,
    channels: [
      { inst: 'soft', vol: 0.075, steps: `a4 - - - g4 - - - f4 - - - e4 - - - d4 - - - - - - - - - - -` },
      { inst: 'bass', vol: 0.09, len: 2, steps: `a2 - - - g2 - - - f2 - - - e2 - - - d2 - - - - - - - - - - -` }
    ]
  })
};
