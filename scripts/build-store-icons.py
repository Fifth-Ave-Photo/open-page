"""Makes the Microsoft Store tile/taskbar icons in build/appx from assets/icon-full.png. Needs Pillow."""
import os
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'build', 'appx')
src = Image.open(os.path.join(ROOT, 'assets', 'icon-full.png')).convert('RGBA')
os.makedirs(OUT, exist_ok=True)

def make(name, w, h, fill):
    side = round(min(w, h) * fill)
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    img.alpha_composite(src.resize((side, side), Image.LANCZOS), ((w - side) // 2, (h - side) // 2))
    img.save(os.path.join(OUT, name), optimize=True)

TILES = {'StoreLogo': (50, 50, 1), 'Square44x44Logo': (44, 44, 1), 'SmallTile': (71, 71, .75),
         'Square150x150Logo': (150, 150, .6), 'Wide310x150Logo': (310, 150, .6), 'LargeTile': (310, 310, .5)}
for name, (w, h, fill) in TILES.items():
    for scale in (100, 200):
        make(f'{name}.scale-{scale}.png', w * scale // 100, h * scale // 100, fill)
# Taskbar, Start list and file icons; "unplated" stops Windows drawing a coloured square behind them.
for s in (16, 24, 32, 48, 256):
    for form in ('', '_altform-unplated', '_altform-lightunplated'):
        make(f'Square44x44Logo.targetsize-{s}{form}.png', s, s, 1)
