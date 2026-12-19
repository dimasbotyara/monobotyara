/* Minimal software rasterizer + PNG codec, enough to render the game
   headlessly for visual QA (no browser available in this sandbox).
   Supports: fillRect, strokeRect, clearRect, paths (fill/stroke), drawImage,
   globalAlpha, transforms, gradients (flattened). Text is recorded, not drawn. */
const fs = require('fs');
const zlib = require('zlib');

/* ------------------------------- PNG ---------------------------------- */
function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}
function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not png');
  let p = 8, width = 0, height = 0, depth = 8, ctype = 6, palette = null, trns = null;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p); const type = buf.toString('ascii', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      depth = data[8]; ctype = data[9];
      if (data[12] !== 0) throw new Error('interlaced png unsupported');
    } else if (type === 'PLTE') palette = Buffer.from(data);
    else if (type === 'tRNS') trns = Buffer.from(data);
    else if (type === 'IDAT') idat.push(Buffer.from(data));
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const channels = ctype === 0 ? 1 : ctype === 2 ? 3 : ctype === 3 ? 1 : ctype === 4 ? 2 : 4;
  const bitsPP = channels * depth;
  const bpp = Math.max(1, Math.ceil(bitsPP / 8));
  const stride = Math.ceil((width * bitsPP) / 8);
  const out = new Uint8Array(stride * height);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    const line = raw.subarray(pos, pos + stride); pos += stride;
    const cur = out.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev ? prev[i] : 0;
      const c = prev && i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) v += paeth(a, b, c);
      cur[i] = v & 255;
    }
  }
  // expand to RGBA
  const maxVal = (1 << depth) - 1;
  const sample = (row, i) => {
    if (depth === 8) return out[row * stride + i];
    const bitPos = i * depth;
    const byte = out[row * stride + (bitPos >> 3)];
    const shift = 8 - depth - (bitPos & 7);
    return (byte >> shift) & maxVal;
  };
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0, n = width * height; i < n; i++) {
    const row = (i / width) | 0, col = i % width;
    if (ctype === 3) {
      const idx = sample(row, col);
      rgba[i * 4] = palette[idx * 3]; rgba[i * 4 + 1] = palette[idx * 3 + 1]; rgba[i * 4 + 2] = palette[idx * 3 + 2];
      rgba[i * 4 + 3] = trns && idx < trns.length ? trns[idx] : 255;
    } else if (ctype === 6) {
      rgba[i * 4] = out[i * 4]; rgba[i * 4 + 1] = out[i * 4 + 1]; rgba[i * 4 + 2] = out[i * 4 + 2]; rgba[i * 4 + 3] = out[i * 4 + 3];
    } else if (ctype === 2) {
      rgba[i * 4] = out[i * 3]; rgba[i * 4 + 1] = out[i * 3 + 1]; rgba[i * 4 + 2] = out[i * 3 + 2]; rgba[i * 4 + 3] = 255;
    } else if (ctype === 0) {
      const v = Math.round((sample(row, col) * 255) / maxVal);
      rgba[i * 4] = v; rgba[i * 4 + 1] = v; rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = 255;
    } else if (ctype === 4) {
      const v = sample(row, col * 2); rgba[i * 4] = v; rgba[i * 4 + 1] = v; rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = sample(row, col * 2 + 1);
    }
  }
  return { width, height, data: rgba };
}

function encodePNG(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const chunks = [];
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const t = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.concat([t, data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(crcBuf) >>> 0);
    chunks.push(len, t, data, crc);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  chunk('IHDR', ihdr);
  chunk('IDAT', idat);
  chunk('IEND', Buffer.alloc(0));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ...chunks]);
}
let crcTable = null;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return c ^ 0xffffffff;
}

/* ----------------------------- colours -------------------------------- */
function parseColor(s) {
  if (s == null) return [255, 255, 255, 255];
  if (typeof s === 'object') {
    if (s.stops && s.stops.length) return parseColor(s.stops[Math.floor(s.stops.length / 2)][1]);
    return [255, 255, 255, 255];
  }
  s = String(s).trim();
  if (s[0] === '#') {
    if (s.length === 4) return [parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16), parseInt(s[3] + s[3], 16), 255];
    if (s.length === 7) return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), 255];
    if (s.length === 9) return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), parseInt(s.slice(7, 9), 16)];
  }
  const m = s.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const parts = m[1].split(',').map((v) => parseFloat(v));
    return [parts[0] | 0, parts[1] | 0, parts[2] | 0, parts.length > 3 ? Math.round(parts[3] * 255) : 255];
  }
  const named = { black: [0, 0, 0, 255], white: [255, 255, 255, 255], red: [255, 0, 0, 255] };
  return named[s] || [255, 255, 255, 255];
}

/* ------------------------------ canvas -------------------------------- */
class Canvas {
  constructor(w, h) { this._w = w || 1; this._h = h || 1; this.data = new Uint8Array(this._w * this._h * 4); }
  get width() { return this._w; }
  set width(v) { if (v !== this._w) { this._w = v || 1; this._alloc(); } }
  get height() { return this._h; }
  set height(v) { if (v !== this._h) { this._h = v || 1; this._alloc(); } }
  _alloc() { this.data = new Uint8Array(this._w * this._h * 4); if (this._c) { this._c.texts = []; } }
  clear() { this.data.fill(0); if (this._c) this._c.texts = []; }
  getContext() { if (!this._c) this._c = new Ctx(this); return this._c; }
  get style() { return this._style || (this._style = {}); }
  set style(v) { this._style = v; }
  addEventListener() {}
  remove() {}
}

class Ctx {
  constructor(canvas) {
    this.canvas = canvas;
    this.fillStyle = '#fff'; this.strokeStyle = '#fff';
    this.globalAlpha = 1; this.lineWidth = 1;
    this.font = '10px monospace'; this.textAlign = 'left'; this.textBaseline = 'alphabetic';
    this.imageSmoothingEnabled = false; this.globalCompositeOperation = 'source-over';
    this.m = [1, 0, 0, 1, 0, 0];
    this.stack = []; this.path = []; this.texts = [];
  }
  save() { this.stack.push({ m: this.m.slice(), fillStyle: this.fillStyle, strokeStyle: this.strokeStyle, globalAlpha: this.globalAlpha, lineWidth: this.lineWidth, font: this.font, textAlign: this.textAlign, textBaseline: this.textBaseline }); }
  restore() { const s = this.stack.pop(); if (!s) return; this.m = s.m; this.fillStyle = s.fillStyle; this.strokeStyle = s.strokeStyle; this.globalAlpha = s.globalAlpha; this.lineWidth = s.lineWidth; this.font = s.font; this.textAlign = s.textAlign; this.textBaseline = s.textBaseline; }
  setTransform(a, b, c, d, e, f) { this.m = [a, b, c, d, e, f]; }
  resetTransform() { this.m = [1, 0, 0, 1, 0, 0]; }
  translate(x, y) { const m = this.m; this.m = [m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  scale(x, y) { const m = this.m; this.m = [m[0] * x, m[1] * x, m[2] * y, m[3] * y, m[4], m[5]]; }
  rotate(a) { const c = Math.cos(a), s = Math.sin(a), m = this.m; this.m = [m[0] * c + m[2] * s, m[1] * c + m[3] * s, m[0] * -s + m[2] * c, m[1] * -s + m[3] * c, m[4], m[5]]; }
  tp(x, y) { const m = this.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  measureText(s) {
    const str = String(s == null ? '' : s);
    const size = this._size();
    let w = 0;
    for (const ch of str) w += this._advance(ch, size);
    return { width: w };
  }
  _size() { const m = /([\d.]+)px/.exec(this.font); return m ? parseFloat(m[1]) : 10; }
  _advance(ch, size) {
    const fam = /"(.*?)"/.exec(this.font);
    const f = fam ? fam[1] : '';
    const mono = /Pixeloid|Monogram|Departure/i.test(f);
    if (ch === ' ') return size * (mono ? 0.5 : 0.28);
    if (!mono) return size * 0.55;
    if (/[ilI.,'!|]/.test(ch)) return size * 0.3;
    if (/[mwMWШЩЮ]/.test(ch)) return size * 0.85;
    return size * 0.56;
  }
  /* --- paths --- */
  beginPath() { this.path = []; this.cur = null; }
  closePath() { if (this.cur) this.cur.closed = true; }
  moveTo(x, y) { this.cur = { pts: [this.tp(x, y)], closed: false }; this.path.push(this.cur); }
  lineTo(x, y) { if (!this.cur) this.moveTo(x, y); else this.cur.pts.push(this.tp(x, y)); }
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  arc(cx, cy, r, a0, a1, ccw) { this._ellipse(cx, cy, r, r, 0, a0, a1, ccw); }
  ellipse(cx, cy, rx, ry, rot, a0, a1, ccw) { this._ellipse(cx, cy, rx, ry, rot, a0, a1, ccw); }
  _ellipse(cx, cy, rx, ry, rot, a0, a1, ccw) {
    if (a1 - a0 >= Math.PI * 2 - 0.001) { a0 = 0; a1 = Math.PI * 2; }
    const steps = Math.max(8, Math.round(Math.abs(a1 - a0) * 12));
    if (!this.cur) { this.cur = { pts: [], closed: false }; this.path.push(this.cur); }
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (a1 - a0) * (i / steps);
      const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
      this.cur.pts.push(this.tp(cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)));
    }
  }
  quadraticCurveTo(x1, y1, x, y) { this.lineTo(x1, y1); this.lineTo(x, y); }
  bezierCurveTo(x1, y1, x2, y2, x, y) { this.lineTo(x1, y1); this.lineTo(x2, y2); this.lineTo(x, y); }
  fill() { const col = parseColor(this.fillStyle); for (const p of this.path) this._fillPoly(p.pts, col); }
  stroke() { const col = parseColor(this.strokeStyle); const lw = Math.max(1, this.lineWidth * Math.abs(this.m[0])); for (const p of this.path) for (let i = 1; i < p.pts.length; i++) this._line(p.pts[i - 1], p.pts[i], col, lw); if (p_closed(this)) {} }
  clip() {}
  /* --- rects / images --- */
  fillRect(x, y, w, h) {
    const [x0, y0] = this.tp(x, y);
    const [x1, y1] = this.tp(x + w, y + h);
    this._fillRectAxis(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0), parseColor(this.fillStyle));
  }
  strokeRect(x, y, w, h) {
    const col = parseColor(this.strokeStyle), lw = Math.max(1, this.lineWidth);
    const [x0, y0] = this.tp(x, y), [x1, y1] = this.tp(x + w, y + h);
    const a = Math.min(x0, x1), b = Math.min(y0, y1), cw = Math.abs(x1 - x0), ch = Math.abs(y1 - y0);
    this._fillRectAxis(a, b, cw, lw, col); this._fillRectAxis(a, b + ch - lw, cw, lw, col);
    this._fillRectAxis(a, b, lw, ch, col); this._fillRectAxis(a + cw - lw, b, lw, ch, col);
  }
  clearRect(x, y, w, h) {
    const [x0, y0] = this.tp(x, y);
    const [x1, y1] = this.tp(x + w, y + h);
    const cv = this.canvas;
    for (let yy = Math.max(0, Math.floor(Math.min(y0, y1))); yy < Math.min(cv.height, Math.ceil(Math.max(y0, y1))); yy++)
      for (let xx = Math.max(0, Math.floor(Math.min(x0, x1))); xx < Math.min(cv.width, Math.ceil(Math.max(x0, x1))); xx++) {
        const i = (yy * cv.width + xx) * 4; cv.data[i] = cv.data[i + 1] = cv.data[i + 2] = cv.data[i + 3] = 0;
      }
  }
  fillText(text, x, y) { this.texts.push({ text: String(text), x, y, m: this.m.slice(), font: this.font, align: this.textAlign, baseline: this.textBaseline, alpha: this.globalAlpha, color: String(this.fillStyle) }); }
  strokeText(text, x, y) { this.fillText(text, x, y); }
  _fillRectAxis(x, y, w, h, col) {
    const cv = this.canvas;
    const a = (col[3] / 255) * this.globalAlpha;
    if (a <= 0.0001) return;
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(cv.width, Math.round(x + w)), y1 = Math.min(cv.height, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const i = (yy * cv.width + xx) * 4;
        blendPx(cv.data, i, col[0], col[1], col[2], a);
      }
    }
  }
  _line(p0, p1, col, lw) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    for (let i = 0; i <= n; i++) {
      const x = p0[0] + (dx * i) / n, y = p0[1] + (dy * i) / n;
      this._fillRectAxis(x - lw / 2, y - lw / 2, lw, lw, col);
    }
  }
  _fillPoly(pts, col) {
    if (!pts || pts.length < 3) return;
    const cv = this.canvas;
    let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity;
    for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); }
    const a = (col[3] / 255) * this.globalAlpha;
    if (a <= 0.0001) return;
    const y0 = Math.max(0, Math.floor(minY)), y1 = Math.min(cv.height - 1, Math.ceil(maxY));
    const x0 = Math.max(0, Math.floor(minX)), x1 = Math.min(cv.width - 1, Math.ceil(maxX));
    for (let y = y0; y <= y1; y++) {
      const sy = y + 0.5;
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[(i + 1) % pts.length];
        if ((p[1] <= sy && q[1] > sy) || (q[1] <= sy && p[1] > sy)) {
          xs.push(p[0] + ((sy - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
        }
      }
      xs.sort((m, n) => m - n);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const sa = Math.max(x0, Math.round(xs[i])), sb = Math.min(x1, Math.round(xs[i + 1]) - 1);
        for (let x = sa; x <= sb; x++) blendPx(cv.data, (y * cv.width + x) * 4, col[0], col[1], col[2], a);
      }
    }
  }
  drawImage(img, a1, a2, a3, a4, a5, a6, a7, a8) {
    if (!img || !img.width) return;
    let sx = 0, sy = 0, sw = img.width, sh = img.height, dx = 0, dy = 0, dw = sw, dh = sh;
    if (arguments.length <= 5) { dx = a1; dy = a2; dw = a3 == null ? sw : a3; dh = a4 == null ? sh : a4; }
    else { sx = a1; sy = a2; sw = a3; sh = a4; dx = a5; dy = a6; dw = a7 == null ? sw : a7; dh = a8 == null ? sh : a8; }
    const src = img.data;
    if (!src) return;
    const cv = this.canvas;
    const [px0, py0] = this.tp(dx, dy);
    const [px1, py1] = this.tp(dx + dw, dy + dh);
    const X0 = Math.round(Math.min(px0, px1)), X1 = Math.round(Math.max(px0, px1));
    const Y0 = Math.round(Math.min(py0, py1)), Y1 = Math.round(Math.max(py0, py1));
    const flipX = px1 < px0, flipY = py1 < py0;
    const w = X1 - X0, h = Y1 - Y0;
    if (w <= 0 || h <= 0) return;
    for (let yy = 0; yy < h; yy++) {
      const cy = Y0 + yy;
      if (cy < 0 || cy >= cv.height) continue;
      const v = flipY ? 1 - (yy + 0.5) / h : (yy + 0.5) / h;
      const syy = Math.min(img.height - 1, Math.max(0, Math.floor(sy + v * sh)));
      for (let xx = 0; xx < w; xx++) {
        const cx = X0 + xx;
        if (cx < 0 || cx >= cv.width) continue;
        const u = flipX ? 1 - (xx + 0.5) / w : (xx + 0.5) / w;
        const sxx = Math.min(img.width - 1, Math.max(0, Math.floor(sx + u * sw)));
        const si = (syy * img.width + sxx) * 4;
        const al = (src[si + 3] / 255) * this.globalAlpha;
        if (al <= 0.002) continue;
        blendPx(cv.data, (cy * cv.width + cx) * 4, src[si], src[si + 1], src[si + 2], al);
      }
    }
  }
  createLinearGradient() { const g = { stops: [], addColorStop(p, c) { g.stops.push([p, c]); } }; return g; }
  createRadialGradient() { const g = { stops: [], addColorStop(p, c) { g.stops.push([p, c]); } }; return g; }
  createPattern() { return { stops: [['#fff']] }; }
  setLineDash() {}
  getImageData(x, y, w, h) {
    const cv = this.canvas; const out = new Uint8ClampedArray(w * h * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const si = ((y + j) * cv.width + (x + i)) * 4;
      out[(j * w + i) * 4] = cv.data[si]; out[(j * w + i) * 4 + 1] = cv.data[si + 1];
      out[(j * w + i) * 4 + 2] = cv.data[si + 2]; out[(j * w + i) * 4 + 3] = cv.data[si + 3];
    }
    return { data: out, width: w, height: h };
  }
  putImageData() {}
}
function p_closed() { return false; }
function blendPx(data, i, r, g, b, a) {
  if (a >= 0.999) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; return; }
  const ia = 1 - a;
  const da = data[i + 3] / 255;
  const oa = a + da * ia;
  if (oa <= 0) { data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0; return; }
  data[i] = (r * a + data[i] * da * ia) / oa;
  data[i + 1] = (g * a + data[i + 1] * da * ia) / oa;
  data[i + 2] = (b * a + data[i + 2] * da * ia) / oa;
  data[i + 3] = oa * 255;
}

module.exports = { Canvas, Ctx, decodePNG, encodePNG, parseColor };
