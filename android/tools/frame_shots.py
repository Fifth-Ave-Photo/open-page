"""Frames raw 1080x2400 emulator screenshots for Google Play: 1080x1920, headline on top, the phone screen below."""
import sys, os, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H = 1080, 1920
FD = '/usr/share/fonts/opentype/inter/'
H1 = ImageFont.truetype(FD + 'InterDisplay-Bold.otf', 78)
SUB = ImageFont.truetype(FD + 'Inter-Regular.otf', 38)
CAPS = {
 '1-start': ('A calm, private browser', 'Ads and trackers are blocked from the very first page.'),
 '2-browse': ('Just the page', 'Page Shield clears out ads and trackers, so sites load clean.'),
 '3-tabs': ('Blocks keep work and life apart', 'Separate sets of tabs, with your favorite sites pinned.'),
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
b = np.full((H, W, 3), (13, 17, 23), 'int16')
g = Image.new('RGB', (W // 4, H // 4)); d = ImageDraw.Draw(g)
d.ellipse((-90, -120, 200, 170), fill=(28, 120, 92)); d.ellipse((140, 380, 360, 600), fill=(110, 72, 14))
g = np.asarray(g.filter(ImageFilter.GaussianBlur(55)).resize((W, H), Image.BILINEAR), 'int16')
BG = Image.fromarray(np.clip(b + g, 0, 255).astype('uint8'))
def frame(src, key, out):
    im = BG.copy(); d = ImageDraw.Draw(im)
    title, sub = CAPS[key]; y = 90
    for line in wrap(d, title, H1, W - 120):
        d.text(((W - d.textlength(line, font=H1)) / 2, y), line, font=H1, fill='white'); y += 92
    y += 8
    for line in wrap(d, sub, SUB, W - 160):
        d.text(((W - d.textlength(line, font=SUB)) / 2, y), line, font=SUB, fill=(185, 194, 205)); y += 50
    top = y + 50
    shot = Image.open(src).convert('RGB')
    sh = H - top + 60; sw = round(shot.width * sh / shot.height)     # runs off the bottom edge
    shot = shot.resize((sw, sh), Image.LANCZOS)
    x = (W - sw) // 2; r = 56
    m = Image.new('L', (sw, sh), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, sw - 1, sh + r), r, fill=255)
    sd = Image.new('L', (W, H), 0); ImageDraw.Draw(sd).rounded_rectangle((x - 4, top + 24, x + sw + 4, H + 80), r, fill=150)
    im.paste((0, 0, 0), (0, 0), sd.filter(ImageFilter.GaussianBlur(34)))
    bez = Image.new('L', (sw + 24, sh + 24), 0); ImageDraw.Draw(bez).rounded_rectangle((0, 0, sw + 23, sh + 80), r + 12, fill=255)
    im.paste((44, 48, 56), (x - 12, top - 12), bez)
    im.paste(shot, (x, top), m)
    im.save(out)
def frame_wide(src, key, out):
    """Landscape tablet: 1920x1080, headline on top, the tablet screen below, running off the bottom edge."""
    LW, LH = 1920, 1080
    im = BG.resize((LW, LH)); d = ImageDraw.Draw(im)
    title, sub = CAPS[key]
    d.text(((LW - d.textlength(title, font=H1)) / 2, 60), title, font=H1, fill='white')
    d.text(((LW - d.textlength(sub, font=SUB)) / 2, 160), sub, font=SUB, fill=(185, 194, 205))
    top = 250
    shot = Image.open(src).convert('RGB')
    sw = 1440; sh = round(shot.height * sw / shot.width)
    shot = shot.resize((sw, sh), Image.LANCZOS)
    x = (LW - sw) // 2; r = 40
    m = Image.new('L', (sw, sh), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, sw - 1, sh + r), r, fill=255)
    bez = Image.new('L', (sw + 24, sh + 24), 0); ImageDraw.Draw(bez).rounded_rectangle((0, 0, sw + 23, sh + 80), r + 12, fill=255)
    im.paste((44, 48, 56), (x - 12, top - 12), bez)
    im.paste(shot, (x, top), m)
    im.save(out)

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]; prefix = sys.argv[3] if len(sys.argv) > 3 else 'Open Page Android '
    wide = len(sys.argv) > 4 and sys.argv[4] == 'wide'
    os.makedirs(dst, exist_ok=True)
    for f in sorted(os.listdir(src)):
        k = f[:-4]
        if k in CAPS: (frame_wide if wide else frame)(os.path.join(src, f), k, os.path.join(dst, prefix + f))
