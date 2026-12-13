"""Draw the three CrazyGames covers for Packet Runner (1920x1080, 800x1200, 800x800).

Usage: python3 tools/crazygames/make_covers.py ports/crazygames/covers
Needs Pillow, and TTF copies of the game's fonts in $CG_FONTS (default /tmp/pr-fonts/).
Make them from public/play/packet-runner/fonts/*.woff2 with fontTools + brotli:
  python3 -c "from fontTools.ttLib import TTFont;import glob,os;[ (lambda t:(setattr(t,'flavor',None),t.save('/tmp/pr-fonts/'+os.path.basename(f)[:-6]+'.ttf')))(TTFont(f)) for f in glob.glob('public/play/packet-runner/fonts/*.woff2')]"
Covers carry the game's title as their only added text (CrazyGames cover rule).
"""
import os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
F=os.environ.get('CG_FONTS','/tmp/pr-fonts/')
def orb(s,w=800): return ImageFont.truetype(F+f'orbitron-latin-{w}-normal.ttf',s)
def mono(s,w=700): return ImageFont.truetype(F+f'jetbrains-mono-latin-{w}-normal.ttf',s)
BG=(5,6,15); LINE=(22,32,74); CY=(46,242,255); MG=(255,61,240); OK=(57,255,136); BAD=(255,59,92); WARN=(255,210,63); INK=(232,251,255); DIM=(127,141,176); PANEL=(10,14,34)

def base(W,H,u):
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im)
    step=int(44*u)
    for x in range(0,W,step): d.line([(x,0),(x,H)],fill=LINE,width=max(1,int(u)))
    for y in range(0,H,step): d.line([(0,y),(W,y)],fill=LINE,width=max(1,int(u)))
    glow=Image.new('RGB',(W,H),(0,0,0)); gd=ImageDraw.Draw(glow)
    for i in range(60):
        y=int(H*0.55+i*(H*0.45/60)); a=int(40*i/60)
        gd.rectangle([0,y,W,H],fill=(int(CY[0]*a/255),int(CY[1]*a/255),int(CY[2]*a/255)))
    im=Image.blend(im,Image.composite(glow,im,Image.new('L',(W,H),0)),0) # no-op keep
    return Image.eval(Image.merge('RGB',[Image.eval(c,lambda v:v) for c in im.split()]),lambda v:v), glow

def glow_draw(im, fn, radius, strength=1.0):
    """draw shapes on a layer, blur for glow, then draw crisp on top"""
    layer=Image.new('RGBA',im.size,(0,0,0,0)); fn(ImageDraw.Draw(layer))
    g=layer.filter(ImageFilter.GaussianBlur(radius))
    for _ in range(int(strength)): im.alpha_composite(g)
    im.alpha_composite(layer)

def ghost(im,cx,cy,s):
    def f(d):
        w,h=40*s,44*s; x0,y0=cx-w/2,cy-h/2
        pts=[(4,42),(4,18)]
        import math
        for a in range(180,361,10):
            r=math.radians(a); pts.append((20+16*math.cos(r),18+16*math.sin(r)))
        pts+= [(36,42),(30.7,36.5),(25.3,42),(20,36.5),(14.7,42),(9.3,36.5)]
        P=[(x0+x*s,y0+y*s) for x,y in pts]
        d.polygon(P,fill=(110,26,104,255),outline=MG,width=max(2,int(2.5*s)))
        for ex in (14,26):
            d.ellipse([x0+(ex-4.5)*s,y0+(19-4.5)*s,x0+(ex+4.5)*s,y0+(19+4.5)*s],fill=INK)
            d.ellipse([x0+(ex+1.5-2)*s,y0+(20-2)*s,x0+(ex+1.5+2)*s,y0+(20+2)*s],fill=BAD)
    glow_draw(im,f,8*s/2)

def ctext(d,xy,t,f,fill,anchor='mm'): d.text(xy,t,font=f,fill=fill,anchor=anchor)

def game_panel(im,x,y,w,u):
    """HUD, fuse, card, 2x2 answers. Returns bottom y."""
    d=ImageDraw.Draw(im)
    # HUD
    ctext(d,(x,y),'Score',mono(int(15*u),500),DIM,'la'); ctext(d,(x+w/2,y),'Level',mono(int(15*u),500),DIM,'ma'); ctext(d,(x+w,y),'TTL',mono(int(15*u),500),DIM,'ra')
    yy=y+int(22*u)
    glow_draw(im,lambda dd:(dd.text((x,yy),'12,850',font=orb(int(28*u)),fill=CY),dd.text((x+w/2,yy),'4',font=orb(int(28*u)),fill=CY,anchor='ma')),6*u)
    def ttl(dd):
        for i in range(3):
            c=(x+w-int(14*u)-i*int(30*u), yy+int(16*u)); r=int(10*u)
            dd.polygon([(c[0],c[1]-r),(c[0]+r,c[1]),(c[0],c[1]+r),(c[0]-r,c[1])],outline=OK if i<2 else LINE,width=max(2,int(2*u)))
    glow_draw(im,ttl,5*u)
    y=yy+int(50*u)
    # fuse bar
    bh=int(18*u); d.rounded_rectangle([x,y,x+w,y+bh],radius=bh//2,fill=PANEL,outline=LINE,width=max(2,int(2*u)))
    glow_draw(im,lambda dd:dd.rounded_rectangle([x+int(3*u),y+int(3*u),x+int(w*0.46),y+bh-int(3*u)],radius=bh//2,fill=WARN),8*u)
    y+=bh+int(14*u)
    # combo pellets
    d=ImageDraw.Draw(im); ctext(d,(x,y),'x12',orb(int(18*u)),MG,'la')
    for i in range(15):
        cx=x+int(70*u)+i*int(16*u); cy=y+int(12*u); r=int(5*u)
        d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=WARN if i<12 else None,outline=WARN if i<12 else LINE,width=max(1,int(1.5*u)))
    y+=int(40*u)
    # card
    ch=int(170*u)
    glow_draw(im,lambda dd:dd.rounded_rectangle([x,y,x+w,y+ch],radius=int(16*u),fill=PANEL,outline=CY,width=max(2,int(3*u))),14*u,2)
    d=ImageDraw.Draw(im)
    ctext(d,(x+w/2,y+int(62*u)),'192.168.37.140 /27',mono(int(40*u)),INK)
    glow_draw(im,lambda dd:dd.text((x+w/2,y+int(122*u)),'BROADCAST ADDRESS?',font=orb(int(19*u)),fill=MG,anchor='mm'),5*u)
    y+=ch+int(16*u)
    # answers
    g=int(14*u); aw=(w-g)/2; ah=int(84*u)
    opts=[('192.168.37.128',None),('192.168.37.159','ok'),('192.168.37.158','no'),('192.168.37.191',None)]
    for i,(t,st) in enumerate(opts):
        ax=x+(i%2)*(aw+g); ay=y+(i//2)*(ah+g)
        col={'ok':OK,'no':BAD}.get(st,LINE); tc={'ok':OK,'no':BAD}.get(st,INK)
        if st: glow_draw(im,lambda dd:dd.rounded_rectangle([ax,ay,ax+aw,ay+ah],radius=int(12*u),fill=PANEL,outline=col,width=max(2,int(3*u))),10*u)
        else:
            dd=ImageDraw.Draw(im); dd.rounded_rectangle([ax,ay,ax+aw,ay+ah],radius=int(12*u),fill=PANEL,outline=col,width=max(2,int(2*u)))
        dd=ImageDraw.Draw(im)
        ctext(dd,(ax+int(10*u),ay+int(8*u)),str(i+1),mono(int(14*u),500),DIM,'la')
        ctext(dd,(ax+aw/2,ay+ah/2+int(4*u)),t,mono(int(23*u)),tc)
        if st=='no': ghost(im,ax+aw*0.78,ay+ah*0.5,1.35*u)
    return y+2*ah+g

def title(im,xy,size,anchor='mm',lines=('PACKET','RUNNER'),gap=1.08):
    f=orb(size)
    def t(dd):
        for i,l in enumerate(lines):
            dd.text((xy[0],xy[1]+i*size*gap),l,font=f,fill=CY,anchor=anchor)
    glow_draw(im,t,size/7,3)

def bottom_glow(im):
    W,H=im.size; g=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(g)
    for i in range(80):
        y0=int(H*0.5+i*H*0.5/80); d.rectangle([0,y0,W,H],fill=(46,242,255,2))
    im.alpha_composite(g)

def canvas(W,H,u):
    im=Image.new('RGBA',(W,H),BG+(255,)); d=ImageDraw.Draw(im); step=int(44*u)
    for x in range(-step//2,W,step): d.line([(x,0),(x,H)],fill=LINE,width=max(1,int(1.2*u)))
    for y in range(-step//2,H,step): d.line([(0,y),(W,y)],fill=LINE,width=max(1,int(1.2*u)))
    bottom_glow(im); return im

out=sys.argv[1]
# Landscape 1920x1080: title left, gameplay right
u=1.55; im=canvas(1920,1080,u)
game_panel(im,1010,115,int(560*u),u)
title(im,(500,450),150,'mm')
im.convert('RGB').save(out+'/cover-landscape-1920x1080.png')
# Portrait 800x1200
u=1.18; im=canvas(800,1200,u)
title(im,(400,150),96,'mm')
game_panel(im,int((800-560*u)/2),420,int(560*u),u)
im.convert('RGB').save(out+'/cover-portrait-800x1200.png')
# Square 800x800
u=0.98; im=canvas(800,800,u)
title(im,(400,70),66,'mm',lines=('PACKET RUNNER',))
game_panel(im,int((800-560*u)/2),150,int(560*u),u)
im.convert('RGB').save(out+'/cover-square-800x800.png')
print('done')
