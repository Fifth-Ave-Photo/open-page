"""Launcher icon (adaptive), start-page logo and the 512 px Play Store icon from the iPhone artwork."""
from PIL import Image, ImageDraw
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'app/src/main/res')
src = Image.open('/home/claude/ios/OpenPage/OpenPage/Assets.xcassets/AppIcon.appiconset/icon-1024.png').convert('RGB')
BG = (40, 39, 39)
def fg(px):
    c = Image.new('RGB', (px, px), BG)
    s = round(px * 0.72)                       # artwork 72% of the 108 dp layer, so the face sits in the visible circle
    art = src.resize((s, s), Image.LANCZOS)
    c.paste(art, (round(px * 0.17), round(px * 0.20)))
    return c
for d, px in {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}.items():
    os.makedirs(f'{RES}/mipmap-{d}', exist_ok=True)
    fg(px).save(f'{RES}/mipmap-{d}/ic_launcher_foreground.png')
os.makedirs(f'{RES}/mipmap-anydpi-v26', exist_ok=True)
open(f'{RES}/mipmap-anydpi-v26/ic_launcher.xml', 'w').write('''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/icon_bg" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
''')
os.makedirs(f'{RES}/drawable-nodpi', exist_ok=True)
Image.open('/home/claude/ios/OpenPage/OpenPage/Assets.xcassets/Logo.imageset/logo.png').save(f'{RES}/drawable-nodpi/logo.png')
os.makedirs(f'{ROOT}/store', exist_ok=True)
src.resize((512, 512), Image.LANCZOS).save(f'{ROOT}/store/play-icon-512.png')
# preview: how the launcher shows it with circle and squircle masks
big = fg(432); prev = Image.new('RGB', (720, 300), (255, 255, 255))
for i, mask in enumerate(['circle', 'squircle']):
    m = Image.new('L', (432, 432), 0); dr = ImageDraw.Draw(m)
    if mask == 'circle': dr.ellipse((72, 72, 360, 360), fill=255)
    else: dr.rounded_rectangle((72, 72, 360, 360), 90, fill=255)
    crop = Image.composite(big, Image.new('RGB', (432, 432), (255, 255, 255)), m).crop((72, 72, 360, 360)).resize((240, 240))
    prev.paste(crop, (60 + i * 330, 30))
prev.save('/tmp/icon-preview.png')
