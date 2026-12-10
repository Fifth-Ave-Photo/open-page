import sys, os, math, subprocess
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
W,H,FPS=1920,1080,30
FD='/usr/share/fonts/opentype/inter/'
def font(name,size): return ImageFont.truetype(FD+name,size)
F_H=font('InterDisplay-Bold.otf',64); F_S=font('Inter-Regular.otf',30); F_PILL=font('Inter-SemiBold.otf',30)
F_LOGO=font('InterDisplay-Bold.otf',96); F_TAG=font('Inter-Regular.otf',40); F_LAB=font('Inter-Bold.otf',22)
def ease(t): t=max(0,min(1,t)); return t*t*(3-2*t)
def eout(t): t=max(0,min(1,t)); return 1-(1-t)**3
def seg(t,a,b): return 0 if t<=a else 1 if t>=b else (t-a)/(b-a)

# background: dark with two soft color glows (constant across the video)
def make_bg():
    bg=Image.new('RGB',(W,H),(13,17,23))
    glow=Image.new('RGB',(W,H),(0,0,0)); d=ImageDraw.Draw(glow)
    d.ellipse((-500,-700,1300,500),fill=(28,110,86)); d.ellipse((1100,500,2600,1700),fill=(120,78,14))
    glow=glow.filter(ImageFilter.GaussianBlur(260))
    return ImageChops.add(bg,glow)
BG=make_bg()
WX,WY,WW,WH=240,206,1440,900   # browser window rect
MASK=Image.new('L',(WW,WH),0); ImageDraw.Draw(MASK).rounded_rectangle((0,0,WW-1,WH-1),18,fill=255)
class Win:
    def __init__(s,path): s.src=Image.open(path).convert('RGB'); s.cache={}
    def get(s,z=1.0,fx=WW/2,fy=WH/2):
        z=round(z,4); key=(z,round(fx),round(fy)) if z>1 else 1
        if key in s.cache: return s.cache[key]
        k=s.src.width/WW; cw,ch=WW/z,WH/z; x0=min(max(fx-cw/2,0),WW-cw); y0=min(max(fy-ch/2,0),WH-ch)
        im=s.src.resize((WW,WH),Image.LANCZOS if z==1 else Image.BICUBIC,box=(x0*k,y0*k,(x0+cw)*k,(y0+ch)*k)).convert('RGBA'); im.putalpha(MASK)
        if z==1: s.cache[key]=im
        return im
    def pos(s,z,fx,fy,x,y):  # where window point (x,y) lands on screen
        cw,ch=WW/z,WH/z; x0=min(max(fx-cw/2,0),WW-cw); y0=min(max(fy-ch/2,0),WH-ch)
        return WX+(x-x0)*z, WY+(y-y0)*z
def window(path): return Win(path)
SH={}
def shadow(w,h):
    k=(w,h)
    if k not in SH:
        s=Image.new('RGBA',(w+200,h+200),(0,0,0,0)); ImageDraw.Draw(s).rounded_rectangle((100,130,100+w,130+h),18,fill=(0,0,0,170))
        SH[k]=s.filter(ImageFilter.GaussianBlur(38))
    return SH[k]
def put(canvas,win,x,y,alpha=1.0,z=1.0,fx=WW/2,fy=WH/2):
    if alpha<=0: return
    if isinstance(win,Win): win=win.get(z,fx,fy)
    sh=shadow(*win.size)
    if alpha<1:
        sh=sh.copy(); sh.putalpha(sh.getchannel('A').point(lambda v:int(v*alpha)))
        win=win.copy(); win.putalpha(win.getchannel('A').point(lambda v:int(v*alpha)))
    canvas.alpha_composite(sh,(int(x-100),int(y-100))); canvas.alpha_composite(win,(int(x),int(y)))
def zoom(img,z,fx,fy):
    if z<=1.0001: return img
    cw,ch=W/z,H/z; x0=min(max(fx-cw/2,0),W-cw); y0=min(max(fy-ch/2,0),H-ch)
    return img.resize((W,H),Image.BICUBIC,box=(x0,y0,x0+cw,y0+ch))
def caption(img,t,title,sub=None,t0=0.15):
    a=eout(seg(t,t0,t0+0.6)); 
    if a<=0: return
    layer=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(layer); dy=int((1-a)*18)
    d.text((WX,52+dy),title,font=F_H,fill=(255,255,255,int(255*a)))
    if sub: d.text((WX+2,128+dy),sub,font=F_S,fill=(185,194,205,int(255*a)))
    img.alpha_composite(layer)
def pill(img,t,t0,x,y,text,dot=(245,158,11),anchor='lt'):
    a=eout(seg(t,t0,t0+0.35))
    if a<=0: return
    tw=F_PILL.getlength(text); w,h=int(tw+80),60
    if anchor=='rt': x=x-w
    s=0.85+0.15*a
    p=Image.new('RGBA',(w,h),(0,0,0,0)); d=ImageDraw.Draw(p); d.rounded_rectangle((0,0,w-1,h-1),30,fill=(255,255,255,255))
    d.ellipse((24,24,36,36),fill=dot); d.text((48,13),text,font=F_PILL,fill=(20,24,31))
    p=p.resize((int(w*s),int(h*s)),Image.LANCZOS); p.putalpha(p.getchannel('A').point(lambda v:int(v*a)))
    sh=Image.new('RGBA',(p.width+80,p.height+80),(0,0,0,0)); ImageDraw.Draw(sh).rounded_rectangle((40,52,40+p.width,52+p.height),30,fill=(0,0,0,int(120*a))); sh=sh.filter(ImageFilter.GaussianBlur(16))
    img.alpha_composite(sh,(int(x)-40,int(y)-40)); img.alpha_composite(p,(int(x),int(y)))
def label(img,t,t0,x,y,text,bg=(13,17,23,215)):
    a=eout(seg(t,t0,t0+0.3))
    if a<=0: return
    w=int(F_LAB.getlength(text)+34); p=Image.new('RGBA',(w,42),(0,0,0,0)); d=ImageDraw.Draw(p)
    d.rounded_rectangle((0,0,w-1,41),9,fill=bg[:3]+(int(bg[3]*a),)); d.text((17,9),text,font=F_LAB,fill=(255,255,255,int(255*a)))
    img.alpha_composite(p,(int(x),int(y)))
ICON=Image.open('/home/claude/lumen/assets/icon.png').convert('RGBA')

def slide_in(t,dur):   # window entrance/exit: returns (alpha, y offset)
    a=eout(seg(t,0,0.55))*(1-ease(seg(t,dur-0.35,dur)))
    return a, (1-eout(seg(t,0,0.6)))*60

# ---------------- scenes ----------------
def s_intro(t,dur):
    c=BG.convert('RGBA'); a=eout(seg(t,0.1,0.8)); out=ease(seg(t,dur-0.4,dur)); A=a*(1-out)
    s=int(180*(0.8+0.2*a)); ic=ICON.resize((s,s),Image.LANCZOS); ic.putalpha(ic.getchannel('A').point(lambda v:int(v*A)))
    tw=F_LOGO.getlength('Open Page'); total=s+36+tw; x0=int((W-total)/2)
    c.alpha_composite(ic,(x0,int(400-s/2+90)))
    d=ImageDraw.Draw(c); d.text((x0+s+36,int(490-48)),'Open Page',font=F_LOGO,fill=(255,255,255,int(255*A)))
    b=eout(seg(t,0.9,1.6))*(1-out); tag='The browser that gets out of your way'
    d.text(((W-F_TAG.getlength(tag))/2,640+int((1-b)*14)),tag,font=F_TAG,fill=(185,194,205,int(255*b)))
    return c
def s_adblock(t,dur,P):
    a,dy=slide_in(t,dur); c=BG.convert('RGBA')
    z=1+0.7*ease(seg(t,1.2,3.8)); fx,fy=WW*0.92,40
    put(c,P['hero'],WX,WY+dy,a,z,fx,fy)
    sx,sy=P['hero'].pos(z,fx,fy,1347,66)
    if t<dur-0.35: pill(c,t,3.0,int(sx)+40,int(sy+dy)+34,'14 ads & trackers blocked',anchor='rt')
    caption(c,t,'Blocks ads and trackers for you','Pages load cleaner and faster. Nothing to set up.')
    return c
def s_blocks(t,dur,P):
    a,dy=slide_in(t,dur); c=BG.convert('RGBA')
    k=ease(seg(t,3.0,3.4)); z=1+0.35*ease(seg(t,0.5,2.6)); fx,fy=0,0
    put(c,P['vwork'],WX,WY+dy,a*(1-k),z,fx,fy); put(c,P['vpers'],WX,WY+dy,a*k,z,fx,fy)
    if t<dur-0.35:
        lx,ly=P['vwork'].pos(z,fx,fy,20,520)
        if t<3.1: label(c,t,1.2,lx,ly+dy,'Work block',(37,99,235,230))
        else: label(c,t,3.3,lx,ly+dy,'Personal block',(217,119,6,230))
    caption(c,t,'Keep work and life in separate Blocks','Each Block has its own tabs, pinned sites and folders.')
    return c
SEQ=[(0.0,'sbefore'),(0.9,'sempty'),(2.1,'sc'),(2.3,'sco'),(2.5,'scoa'),(2.7,'scoas'),(2.9,'scoast')]
def s_search(t,dur,P):
    a,dy=slide_in(t,dur); c=BG.convert('RGBA')
    cur=[k for (ts,k) in SEQ if t>=ts][-1]; k=ease(seg(t,4.5,4.7))
    z=1+0.45*ease(seg(t,0.8,1.9))*(1-ease(seg(t,4.1,4.5))); fx,fy=WW/2,150
    put(c,P[cur] if k<1 else P['safter'],WX,WY+dy,a if k<1 else a,z,fx,fy)
    if 0<k<1: put(c,P['safter'],WX,WY+dy,a*k,z,fx,fy)
    caption(c,t,'Find any tab in a second','Search every open tab in every Block, then jump straight to it.')
    return c
def s_translate(t,dur,P):
    a,dy=slide_in(t,dur); c=BG.convert('RGBA')
    k=ease(seg(t,2.2,3.2)); put(c,P['orig'],WX,WY+dy,a)
    if k>0:
        tr=P['trans'].get().copy(); cut=int(WW*k); m=tr.getchannel('A'); mm=Image.new('L',tr.size,0); mm.paste(m.crop((0,0,cut,tr.height)),(0,0)); tr.putalpha(mm)
        c.alpha_composite(tr,(WX,int(WY+dy)))
        if 0<k<1: ImageDraw.Draw(c).rectangle((WX+cut-2,int(WY+dy+80),WX+cut+2,int(WY+dy+WH-2)),fill=(52,211,153,255))
    if t<dur-0.35:
        if t<2.4: label(c,t,0.7,WX+30,WY+dy+105,'Spanish')
        else: label(c,t,3.2,WX+30,WY+dy+105,'Translated to English',(22,163,74,230))
    caption(c,t,'Translate any page in one click','And use Open Page itself in 10 languages.')
    return c
def s_import(t,dur,P):
    a,dy=slide_in(t,dur); c=BG.convert('RGBA')
    z=1+0.45*ease(seg(t,0.6,3.2)); put(c,P['imp'],WX,WY+dy,a,z,WW*0.58,330)
    caption(c,t,'Switch in under a minute','Bring bookmarks and history from Chrome, Edge, Brave, Firefox and more.')
    return c
def s_themes(t,dur,P):
    a,dy=slide_in(t,dur); c=BG.convert('RGBA'); keys=['vwork','glass','light']; names=['Dark · side tabs','Liquid Glass','Light']
    seq=[0,1.35,2.7]; idx=max(i for i,s in enumerate(seq) if t>=s)
    if idx>0:
        k=ease(seg(t,seq[idx],seq[idx]+0.3)); put(c,P[keys[idx-1]],WX,WY+dy,a*(1-k)); put(c,P[keys[idx]],WX,WY+dy,a*k)
    else: put(c,P[keys[0]],WX,WY+dy,a)
    if t<dur-0.35: label(c,t,seq[idx]+0.1,WX+WW-30-int(F_LAB.getlength(names[idx])+34),WY+dy+WH-80,names[idx])
    caption(c,t,'Make it yours','Light, dark or Liquid Glass. Any accent color. Tabs on top or down the side.')
    return c
def s_outro(t,dur):
    c=BG.convert('RGBA'); a=eout(seg(t,0.05,0.7))
    s=150; ic=ICON.resize((s,s),Image.LANCZOS); ic.putalpha(ic.getchannel('A').point(lambda v:int(v*a)))
    tw=F_LOGO.getlength('Open Page'); total=s+32+tw; x0=int((W-total)/2)
    c.alpha_composite(ic,(x0,330)); d=ImageDraw.Draw(c); d.text((x0+s+32,350),'Open Page',font=F_LOGO,fill=(255,255,255,int(255*a)))
    b=eout(seg(t,0.4,1.0))
    for i,(txt,f,col) in enumerate([('For Mac, Windows & Linux',F_TAG,(185,194,205)),('openpagebrowser.com',font('InterDisplay-SemiBold.otf',48),(52,211,153))]):
        y=560+i*80+int((1-b)*14); d.text(((W-f.getlength(txt))/2,y),txt,font=f,fill=col+(int(255*b),))
    return c

SCENES=[('01',s_intro,3.5),('02',s_adblock,6.0),('03',s_blocks,6.0),('04',s_search,6.5),('05',s_translate,6.0),('06',s_import,4.5),('07',s_themes,4.0),('08',s_outro,2.5)]
def load():
    T='/tmp/sc-'; m={'hero':'hero','vwork':'vwork','vpers':'vpersonal','orig':'original','trans':'translate','imp':'import','glass':'glass','light':'light',
      'sbefore':'s-before','sempty':'s-empty','sc':'s-c','sco':'s-co','scoa':'s-coa','scoas':'s-coas','scoast':'s-coast','safter':'s-after'}
    return {k:window(T+v+'.png') for k,v in m.items()}
def frame(fn,t,dur,P): return fn(t,dur) if fn in (s_intro,s_outro) else fn(t,dur,P)

if __name__=='__main__':
    P=load()
    if sys.argv[1]=='stills':
        for name,fn,dur in SCENES:
            for t in [float(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 else [dur*0.6]:
                if t<dur: frame(fn,t,dur,P).convert('RGB').save(f'/tmp/still-{name}-{t}.png')
    else:
        only=sys.argv[2:] 
        for name,fn,dur in SCENES:
            if only and name not in only: continue
            n=round(dur*FPS); tmp=f'scene{name}.part.mp4'
            p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
              '-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-r',str(FPS),tmp],stdin=subprocess.PIPE)
            for i in range(n): p.stdin.write(frame(fn,i/FPS,dur,P).convert('RGB').tobytes())
            p.stdin.close()
            if p.wait()==0: os.replace(tmp,f'scene{name}.mp4'); print('scene',name,'ok',flush=True)
