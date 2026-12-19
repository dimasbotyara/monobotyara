#!/usr/bin/env python3
"""Composite headless canvas dumps + text ops (from tools/shots.js) into PNGs."""
import json
import os
import re
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = '/tmp/shots'
SHOT_DIR = '/tmp/render'
os.makedirs(SHOT_DIR, exist_ok=True)

FONTS = {
    ('Pixeloid', False): 'assets/fonts/pixeloid/PixeloidSans.ttf',
    ('Pixeloid', True): 'assets/fonts/pixeloid/PixeloidSans-Bold.ttf',
    ('Monogram', False): 'assets/fonts/monogram/monogram.ttf',
    ('Monogram', True): 'assets/fonts/monogram/monogram.ttf',
    ('DepartureMono', False): 'assets/fonts/departure-mono/DepartureMono-Regular.otf',
    ('DepartureMono', True): 'assets/fonts/departure-mono/DepartureMono-Regular.otf',
    ('Born2bSporty', False): 'assets/fonts/born2bsporty/Born2bSportyV2.ttf',
    ('Born2bSporty', True): 'assets/fonts/born2bsporty/Born2bSportyV2.ttf',
}
_cache = {}


def font_for(spec):
    m = re.match(r'\s*(\d+)?\s*([\d.]+)px\s+"?([A-Za-z0-9_-]+)"?', spec or '')
    weight = 700 if m and m.group(1) == '700' else 400
    size = float(m.group(2)) if m else 10.0
    fam = m.group(3) if m else 'Pixeloid'
    key = (fam, weight == 700, round(size * 2) / 2)
    if key in _cache:
        return _cache[key]
    path = FONTS.get((fam, weight == 700)) or FONTS[('Pixeloid', False)]
    try:
        f = ImageFont.truetype(os.path.join(ROOT, path), max(4, int(round(size))))
    except Exception:
        f = ImageFont.load_default()
    _cache[key] = f
    return f


def parse_color(s):
    s = (s or '#fff').strip()
    if s.startswith('rgba') or s.startswith('rgb'):
        parts = s[s.index('(') + 1:s.rindex(')')].split(',')
        r, g, b = [int(float(p)) for p in parts[:3]]
        a = float(parts[3]) if len(parts) > 3 else 1.0
        return (r, g, b, int(a * 255))
    if s.startswith('#'):
        if len(s) == 4:
            return tuple(int(c * 2, 16) for c in s[1:]) + (255,)
        if len(s) >= 7:
            return (int(s[1:3], 16), int(s[3:5], 16), int(s[5:7], 16), 255)
    return (255, 255, 255, 255)


def draw_texts(img, texts, offset=(0, 0), scale=1.0):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for t in texts:
        txt = t.get('text')
        if not txt:
            continue
        s = float(scale)
        m = t.get('m') or [1, 0, 0, 1, 0, 0]
        x = m[0] * t['x'] + m[2] * t['y'] + m[4]
        y = m[1] * t['x'] + m[3] * t['y'] + m[5]
        x = x * s + offset[0]
        y = y * s + offset[1]
        f = font_for(t.get('font'))
        col = parse_color(t.get('color'))
        alpha = float(t.get('alpha', 1)) * (col[3] / 255)
        if alpha <= 0.02:
            continue
        col = (col[0], col[1], col[2], int(max(0, min(1, alpha)) * 255))
        align = t.get('align') or 'left'
        anchor = {'left': 'ls', 'center': 'ms', 'right': 'rs'}.get(align, 'ls')
        if scale != 1.0:
            spec = t.get('font') or '10px "Pixeloid"'
            mm = re.search(r'([\d.]+)px', spec)
            famm = re.search(r'"([^"]+)"', spec)
            size2 = float(mm.group(1)) * scale if mm else 10 * scale
            fam2 = famm.group(1) if famm else 'Pixeloid'
            wt = '700' if ' 700 ' in spec else '400'
            f = font_for(wt + ' ' + str(size2) + 'px "' + fam2 + '"')
        try:
            d.text((x, y), txt, font=f, fill=col, anchor=anchor)
        except Exception:
            pass
    img.alpha_composite(layer)


def main(name):
    texts = []
    jp = os.path.join(OUT, name + '.json')
    if os.path.exists(jp):
        texts = json.load(open(jp))
    world = Image.open(os.path.join(OUT, name + '.png')).convert('RGBA')
    ui = Image.open(os.path.join(OUT, name + '-ui.png')).convert('RGBA')
    W, H = ui.size
    # world canvas is 640x360 -> upscale to stage size
    sw = W / world.width if world.width else 2
    sh = H / world.height if world.height else 2
    world_big = world.resize((int(world.width * sw), int(world.height * sh)), Image.NEAREST)
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 255))
    if world_big.size == (W, H):
        canvas.alpha_composite(world_big)
    else:
        canvas.alpha_composite(world_big, ((W - world_big.width) // 2, (H - world_big.height) // 2))
    draw_texts(canvas, [t for t in texts if t.get('canvas') == 'world'], scale=sw)
    canvas.alpha_composite(ui)
    draw_texts(canvas, [t for t in texts if t.get('canvas') == 'ui'])
    # UI canvas is dpr*2 of the world; downscale a bit for viewing
    out = os.path.join(SHOT_DIR, name + '.png')
    canvas.convert('RGB').save(out)
    return out


if __name__ == '__main__':
    names = sys.argv[1:] or sorted({f[:-4] for f in os.listdir(OUT) if f.endswith('.png') and not f.endswith('-ui.png')})
    for n in names:
        print(main(n))
