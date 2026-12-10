"""Play Store feature graphic, 1024x500, in the iPhone screenshots' style."""
import numpy as np, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1024, 500
FD = '/usr/share/fonts/opentype/inter/'
b = np.full((H, W, 3), (13, 17, 23), 'int16')
g = Image.new('RGB', (W // 4, H // 4)); d = ImageDraw.Draw(g)
d.ellipse((-60, -80, 120, 90), fill=(28, 120, 92)); d.ellipse((190, 60, 320, 170), fill=(110, 72, 14))
g = np.asarray(g.filter(ImageFilter.GaussianBlur(30)).resize((W, H), Image.BILINEAR), 'int16')
im = Image.fromarray(np.clip(b + g, 0, 255).astype('uint8'))
icon = Image.open('/home/claude/ios/OpenPage/OpenPage/Assets.xcassets/AppIcon.appiconset/icon-1024.png').convert('RGB').resize((260, 260), Image.LANCZOS)
m = Image.new('L', (260, 260), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, 259, 259), 58, fill=255)
sh = Image.new('L', (W, H), 0); ImageDraw.Draw(sh).rounded_rectangle((84, 136, 344, 396), 58, fill=160)
im.paste((0, 0, 0), (0, 0), sh.filter(ImageFilter.GaussianBlur(24)))
im.paste(icon, (80, 120), m)
d = ImageDraw.Draw(im)
d.text((392, 150), 'Open Page', font=ImageFont.truetype(FD + 'InterDisplay-Bold.otf', 96), fill='white')
sub = ImageFont.truetype(FD + 'Inter-Regular.otf', 34)
d.text((396, 276), 'Private browsing without ads.', font=sub, fill=(200, 208, 218))
d.text((396, 322), 'Blocks, tab search and translate.', font=sub, fill=(150, 160, 172))
im.save(os.path.join(ROOT, 'store/play-feature-graphic-1024x500.png'))
