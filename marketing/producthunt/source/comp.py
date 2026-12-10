import sys,json
from PIL import Image
o=sys.argv[1]; d=json.load(open(o+'.json')); ui=Image.open(o+'-ui.png').convert('RGBA'); s=ui.width/d['size'][0]
for m in d['meta']:
  b=m['b']; v=Image.open(m['f']).convert('RGBA').resize((round(b['width']*s),round(b['height']*s)),Image.LANCZOS)
  ui.alpha_composite(v,(round(b['x']*s),round(b['y']*s)))
ui.convert('RGB').save(o+'.png')
