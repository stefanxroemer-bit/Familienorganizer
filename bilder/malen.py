# Malt die Hintergründe des Familienorganizers im Gouache-Stil (nur eigene Formen, kein Fremdmaterial)
import numpy as np, cv2, sys
from PIL import Image
OUT=sys.argv[1]
def hx(s): s=s.lstrip('#'); return np.array([int(s[i:i+2],16) for i in (0,2,4)],np.float32)
def stroke(rng,L,W):
    """ein breiter Borstenstrich als Deckkraft LxW"""
    b=np.repeat(cv2.GaussianBlur(rng.random((W,1)).astype(np.float32),(1,3),0),L,1)
    n=cv2.resize(rng.random((W,max(3,L//22))).astype(np.float32),(L,W),interpolation=cv2.INTER_LINEAR)
    t=np.linspace(0,1,L)[None]; end=np.clip(np.minimum(t/.06,(1-t)/.28),0,1)
    y=np.linspace(-1,1,W)[:,None]; edge=np.clip((1-np.abs(y))/.16,0,1)
    a=np.clip((end*1.5+b*.75+n*.5-.95)*1.7,0,1)*edge
    return a.astype(np.float32)
class Leinwand:
    def __init__(s,w,h,seed=1): s.w,s.h=w,h; s.c=np.zeros((h,w,3),np.float32); s.a=np.zeros((h,w),np.float32); s.r=np.random.default_rng(seed)
    def flaeche(s,mask,tones,ang,n,L,W,grund=1.0):
        """mask 0..1, tones: Farben dunkel->hell, ang(x,y)->Grad"""
        m=mask.astype(np.float32)
        nz=cv2.resize(s.r.random((s.h//5+2,s.w//5+2)).astype(np.float32),(s.w,s.h))
        m=np.clip((cv2.GaussianBlur(m,(0,0),1.6)+(nz-.5)*.45-.5)*3+.5,0,1)      # trockener Rand
        base=hx(tones[len(tones)//2]); k=m*grund
        s.c=s.c*(1-k[...,None])+base*k[...,None]; s.a=np.maximum(s.a,k)
        ys,xs=np.nonzero(m>.5)
        if not len(ys): return
        for _ in range(n):
            i=s.r.integers(len(ys)); x,y=int(xs[i]),int(ys[i])
            l=int(L*s.r.uniform(.6,1.3)); w=max(4,int(W*s.r.uniform(.6,1.25)))
            p=stroke(s.r,l,w); R=int(np.hypot(l,w)/2)+2
            M=cv2.getRotationMatrix2D((l/2,w/2),-ang(x,y)+s.r.normal(0,5),1); M[:,2]+=[R-l/2,R-w/2]
            q=cv2.warpAffine(p,M,(2*R,2*R))
            x0,y0=max(0,x-R),max(0,y-R); x1,y1=min(s.w,x+R),min(s.h,y+R)
            q=q[y0-(y-R):y1-(y-R),x0-(x-R):x1-(x-R)]*m[y0:y1,x0:x1]*.8
            t=hx(tones[s.r.integers(len(tones))])+s.r.normal(0,3)
            s.c[y0:y1,x0:x1]=s.c[y0:y1,x0:x1]*(1-q[...,None])+t*q[...,None]
    def save(s,name,q=72,size=None):
        im=np.dstack([np.clip(s.c,0,255),s.a*255]).astype(np.uint8); i=Image.fromarray(im,'RGBA')
        if size: i=i.resize(size,Image.LANCZOS)
        i.save(f'{OUT}/{name}.webp',quality=q,method=6,alpha_quality=70)
def poly(w,h,pts): m=np.zeros((h,w),np.uint8); cv2.fillPoly(m,[np.array(pts,np.float32).round().astype(np.int32)],255,cv2.LINE_AA); return m/255.
# ---- Hügel ----
W,H=1400,520; X=np.linspace(0,1,W)
f1=H*(.36-.20*np.sin(X*3.4+.5)*np.cos(X*2.2-.4)); f2=H*(.60+.13*np.sin(X*5.0+2.3)); f3=H*(.80-.09*np.sin(X*4.2+.4))
Y=np.arange(H)[:,None]
sets={'tag':[['#bdbc92','#c9c69f','#d4cfae'],['#a19e62','#aea96f','#bbb47f'],['#878848','#949355','#a19e64']],
 'abend':[['#c9a97f','#d3b58c','#dcc29b'],['#a99a62','#b5a66d','#c0b27c'],['#87854a','#949157','#a09c64']],
 'schnee':[['#e2ddd2','#ece7dd','#f6f2ea'],['#d6d2c8','#e4dfd5','#f1ede4'],['#cdcbc3','#dcd9d0','#ece8df']],
 'nacht':[['#3f4238','#464a3e','#4d5144'],['#353a2e','#3b4133','#434838'],['#2b3025','#30362a','#373d30']]}
for n,(a,b,c) in sets.items():
    L=Leinwand(W,H,7)
    for f,t in ((f1,a),(f2,b),(f3,c)):
        g=np.degrees(np.arctan(np.gradient(f)))
        L.flaeche((Y>f[None]).astype(np.float32),t,lambda x,y,g=g:g[x],420,210,34)
    # Felder: ein paar Zypressen auf dem mittleren Hügel
    col={'tag':['#56602c','#626b36','#707843'],'abend':['#5c5a30','#69663a','#767245'],'schnee':['#6d7663','#7b8470','#a5a999'],'nacht':['#1f241b','#252a20','#2b3125']}[n]
    for cx,s in ((.085,1),(.115,.8),(.62,.72),(.645,1),(.67,.8)):
        x=cx*W; y=f2[int(x)]+14; hh=112*s; ww=15*s
        L.flaeche(poly(W,H,[(x,y-hh),(x+ww*.7,y-hh*.55),(x+ww,y-hh*.2),(x+ww*.5,y),(x-ww*.5,y),(x-ww,y-hh*.2),(x-ww*.7,y-hh*.55)]),col,lambda x,y:84,26,46,9)
    L.save('huegel-'+n,64,(1050,390))
# ---- Haus ----
for n,win in (('tag',['#6d6a58','#7a7765']),('licht',['#e9b04a','#f3c566'])):
    S=4; w,h=150*S,110*S; L=Leinwand(w,h,3); P=lambda p:poly(w,h,[(a*S,b*S) for a,b in p])
    cy=['#4f5a2a','#5b6633','#6a7440']
    for x,top in ((124,6),(139,34)): L.flaeche(P([(x,top),(x+6,top+36),(x+8,88),(x+4,106),(x-4,106),(x-8,88),(x-6,top+36)]),cy,lambda x,y:86,70,90,20)
    L.flaeche(P([(70,8),(81,8),(81,36),(70,36)]),['#a8472f','#b85a3e'],lambda x,y:90,12,60,18)
    L.flaeche(P([(14,46),(98,46),(98,106),(14,106)]),['#eadcc3','#f3e8d4','#faf2e3'],lambda x,y:88,80,130,34)
    L.flaeche(P([(98,46),(110,50),(110,106),(98,106)]),['#cdbb9d','#d8c8ac'],lambda x,y:90,24,100,20)
    L.flaeche(P([(4,50),(28,18),(92,18),(116,50)]),['#a5452c','#b4532f','#c4694a'],lambda x,y:6,80,150,28)
    for x in (24,74): L.flaeche(P([(x,60),(x+13,60),(x+13,77),(x,77)]),win,lambda x,y:90,14,50,16); [L.flaeche(P([(x+d,59),(x+d+5,59),(x+d+5,78),(x+d,78)]),['#5d7040','#6b7e4c'],lambda x,y:90,8,60,10) for d in (-6,14)]
    L.flaeche(P([(48,106),(48,78),(52,72),(60,72),(64,78),(64,106)]),['#4a3225','#5b3f2f'],lambda x,y:90,20,90,18)
    for x in (12,34,88): L.flaeche(P([(x-10,106),(x-9,98),(x-3,93),(x+4,94),(x+10,100),(x+11,106)]),cy,lambda x,y:20,18,40,14)
    L.save('haus-'+n,78,(450,330))
# ---- Sonne, Mond ----
def disc(n,t,mask): L=Leinwand(240,240,5); L.flaeche(mask,t,lambda x,y:25,60,120,30); L.save(n,78,(132,132))
yy,xx=np.mgrid[:240,:240]; d=np.hypot(xx-120,yy-120)
disc('sonne',['#d58f2c','#dd9d3b','#e7b157'],(d<104)*1.)
disc('mond',['#e6d7ae','#efe3c2','#f6edd4'],((d<100)&(np.hypot(xx-82,yy-98)>88))*1.)
# ---- Himmelstriche und Papier (kachelbar, hell/dunkel mit Deckkraft) ----
r=np.random.default_rng(11); w,h=900,420; a=np.zeros((h,w),np.float32)
for _ in range(230):
    l,b=int(r.uniform(180,420)),int(r.uniform(22,46)); p=stroke(r,l,b)*r.choice([-1,1])*r.uniform(.4,1); x,y=r.integers(w),r.integers(h)
    ys=(np.arange(b)+y)%h; xs=(np.arange(l)+x)%w; a[np.ix_(ys,xs)]=a[np.ix_(ys,xs)]*.45+p*.75
im=np.zeros((h,w,4),np.uint8); im[...,:3]=np.where(a[...,None]>0,[255,252,244],[120,92,66]); im[...,3]=np.clip(np.where(a>0,a*92,-a*26),0,255)
Image.fromarray(im,'RGBA').save(f'{OUT}/himmel.webp',quality=50,method=6,alpha_quality=60)
w=h=256; g=np.zeros((h,w),np.float32)
for s,k in ((.8,1.),(1.6,.7)):
    z=r.normal(0,1,(h,w)).astype(np.float32); z=np.tile(z,(3,3)); z=cv2.GaussianBlur(z,(0,0),s,sigmaY=s)[h:2*h,w:2*w]; g+=k*z/z.std()
g/=g.std(); im=np.zeros((h,w,4),np.uint8); im[...,:3]=np.where(g[...,None]>0,[255,255,255],[110,82,54]); im[...,3]=np.clip(np.where(g>0,g*14,-g*7),0,255)
Image.fromarray(im,'RGBA').save(f'{OUT}/papier.webp',quality=40,method=6,alpha_quality=60)
