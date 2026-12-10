# Frames raw 1320x2868 Simulator screenshots for the App Store: a headline on top, the screen below in a rounded frame.
import sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H = 1320, 2868
FD = '/usr/share/fonts/opentype/inter/'
H1 = ImageFont.truetype(FD + 'InterDisplay-Bold.otf', 104)
SUB = ImageFont.truetype(FD + 'Inter-Regular.otf', 50)
CAPS = {
 '1-start': ('A calm, private browser', 'Ads and trackers are blocked from the very first page.'),
 '2-browse': ('Just the page', 'Page Shield clears out ads and trackers, so sites load clean.'),
 '3-tabs': ('Blocks keep work and life apart', 'Separate sets of tabs, pinned sites and folders.'),
 '4-search': ('Find any tab in a second', 'Search every open tab in every Block.'),
 '5-translate': ('Read the whole web', 'Translate any page in one tap.'),
 '6-private': ('Private tabs leave nothing behind', 'No history, and cookies are deleted when you close them.'),
 '7-settings': ('Make it yours', 'Pick your search engine, theme and how Blocks work.'),
}
def wrap(d, text, font, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if d.textlength(t, font=font) <= width: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines
def bg():
    b = Image.new('RGB', (W, H), (13, 17, 23))
    g = Image.new('RGB', (W // 4, H // 4), (0, 0, 0)); d = ImageDraw.Draw(g)
    d.ellipse((-120, -160, 260, 220), fill=(28, 120, 92)); d.ellipse((180, 520, 460, 820), fill=(110, 72, 14))
    g = g.filter(ImageFilter.GaussianBlur(70)).resize((W, H), Image.BILINEAR)
    return Image.blend(b, g, 0.55) if False else Image.fromarray(__import__('numpy').clip(__import__('numpy').asarray(b, dtype='int16') + __import__('numpy').asarray(g, dtype='int16'), 0, 255).astype('uint8'))
BG = bg()
def frame(src, key, out):
    im = BG.copy(); d = ImageDraw.Draw(im)
    title, sub = CAPS[key]
    y = 150
    for line in wrap(d, title, H1, W - 160):
        d.text(((W - d.textlength(line, font=H1)) / 2, y), line, font=H1, fill='white'); y += 122
    y += 14
    for line in wrap(d, sub, SUB, W - 200):
        d.text(((W - d.textlength(line, font=SUB)) / 2, y), line, font=SUB, fill=(185, 194, 205)); y += 66
    top = y + 70
    shot = Image.open(src).convert('RGB')
    sw = 1080; sh = round(shot.height * sw / shot.width)
    shot = shot.resize((sw, sh), Image.LANCZOS)
    x = (W - sw) // 2; r = 70
    m = Image.new('L', (sw, sh), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, sw - 1, sh - 1), r, fill=255)
    sd = Image.new('L', (W, H), 0); ImageDraw.Draw(sd).rounded_rectangle((x - 4, top + 30, x + sw + 4, top + sh + 30), r, fill=150)
    sd = sd.filter(ImageFilter.GaussianBlur(40))
    im.paste((0, 0, 0), (0, 0), sd)
    bez = Image.new('L', (sw + 28, sh + 28), 0); ImageDraw.Draw(bez).rounded_rectangle((0, 0, sw + 27, sh + 27), r + 14, fill=255)
    im.paste((44, 48, 56), (x - 14, top - 14), bez)
    im.paste(shot, (x, top), m)
    im.save(out)
if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]; os.makedirs(dst, exist_ok=True)
    for f in sorted(os.listdir(src)):
        k = f[:-4]
        if k in CAPS: frame(os.path.join(src, f), k, os.path.join(dst, 'Open Page iPhone ' + f))
