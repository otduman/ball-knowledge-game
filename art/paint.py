"""Repaints the renders in ref/ as loose oil paintings, and paints the grounds and buttons.

Run from this folder: python paint.py [pieces|bg|buttons ...]   (no words: everything)
Needs numpy, opencv-python and Pillow. Writes to ../src/paint."""
import cv2, numpy as np, sys, os, json
from multiprocessing import Pool
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(HERE,'..','src','paint'); SC=.7
hexc=lambda h: np.array([int(h[i:i+2],16) for i in (1,3,5)],np.float32)/255
sm=lambda a,b,x: np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
lay=lambda img,c,m: img*(1-m[...,None])+hexc(c)*m[...,None]
class Canvas:
    def __init__(s,ref,alpha,seed,ground=None,ang=-.7):
        s.H,s.W=ref.shape[:2]; s.ref=ref.astype(np.float32); s.a=alpha; s.rng=np.random.default_rng(seed)
        s.can=np.zeros((s.H,s.W,3),np.float32) if ground is None else np.zeros((s.H,s.W,3),np.float32)+hexc(ground)
        s.cov=np.zeros((s.H,s.W),np.float32) if ground is None else np.ones((s.H,s.W),np.float32); s.hgt=np.zeros((s.H,s.W),np.float32)
        s.ang=ang if isinstance(ang,np.ndarray) else np.zeros((s.H,s.W),np.float32)+ang
    def noise(s,scale,seed):
        g=np.random.default_rng(seed).random((int(s.H/scale)+3,int(s.W/scale)+3)).astype(np.float32); return cv2.resize(g,(s.W,s.H),interpolation=cv2.INTER_CUBIC)
    def field(s,blur):
        L=cv2.cvtColor(s.ref,cv2.COLOR_RGB2GRAY)*s.a+(1-s.a)*.5; g=cv2.GaussianBlur(L,(0,0),blur); gx=cv2.Sobel(g,cv2.CV_32F,1,0,ksize=5); gy=cv2.Sobel(g,cv2.CV_32F,0,1,ksize=5)
        J=[cv2.GaussianBlur(q,(0,0),blur*2) for q in (gx*gx,gx*gy,gy*gy)]; return .5*np.arctan2(2*J[1],J[0]-J[2])+np.pi/2,np.sqrt(J[0]+J[2])
    def stroke(s,x,y,w,n,step,col,th,mag,flat,alpha,load,inside=False):
        r=s.rng; pts=[(x,y)]; d=None
        for _ in range(n):
            ix,iy=int(np.clip(x,0,s.W-1)),int(np.clip(y,0,s.H-1)); t=s.ang[iy,ix] if mag is None or mag[iy,ix]<flat else th[iy,ix]
            q=np.array([np.cos(t),np.sin(t)])
            if d is not None:
                if q@d<0:q=-q
                q=q*.4+d*.6; q/=np.linalg.norm(q)+1e-6
            elif r.random()<.5:q=-q
            nx,ny=x+q[0]*step,y+q[1]*step
            if inside and (not(0<=nx<s.W and 0<=ny<s.H) or s.a[int(ny),int(nx)]<.25): break
            d=q;x,y=nx,ny;pts.append((x,y))
        if len(pts)<2: pts.append((x+1.5,y+1))
        p=np.array(pts,np.float32); tan=np.gradient(p,axis=0); tan/=np.linalg.norm(tan,axis=1)[:,None]+1e-6; nor=np.c_[-tan[:,1],tan[:,0]]
        k=max(2,int(w/2.2)); off=np.linspace(-.5,.5,k)*w; tone=np.cumsum(r.normal(0,.017,k)); tone-=tone.mean(); tb=max(1,int(round(w/k*1.25)))
        x0,y0=np.maximum(p.min(0)-w-3,0).astype(int); x1,y1=np.minimum(p.max(0)+w+3,[s.W,s.H]).astype(int)
        if x1-x0<2 or y1-y0<2:return
        sl=np.s_[y0:y1,x0:x1]; tile=s.can[sl].copy(); ht=s.hgt[sl].copy(); m=np.zeros(tile.shape[:2],np.float32)
        for i in range(k):
            e=len(p) if r.random()<load else r.integers(max(2,len(p)//2),len(p)+1); st=0 if r.random()<.35 else r.uniform(0,.9); pp=p.copy(); pp[0]=p[0]*(1-st)+p[1]*st
            q=np.round(((pp+nor*(off[i]+r.normal(0,.35)))[:e]-[x0,y0])*8).astype(np.int32); c=np.clip(col*(1+tone[i]*1.6)+tone[i]*.35,0,1)
            cv2.polylines(tile,[q],False,tuple(float(z) for z in c),tb,cv2.LINE_8,3); cv2.polylines(m,[q],False,1.,tb,cv2.LINE_AA,3); cv2.polylines(ht,[q],False,float(.5+tone[i]*5+r.normal(0,.1)),1,cv2.LINE_AA,3)
        A=np.clip(m,0,1)*alpha; c0=s.cov[sl]; c1=A+c0*(1-A); s.can[sl]=np.where(c1[...,None]>1e-4,(tile*A[...,None]+s.can[sl]*(c0*(1-A))[...,None])/np.maximum(c1,1e-4)[...,None],s.can[sl]); s.cov[sl]=c1; s.hgt[sl]=ht
    def layer(s,w,grid,n,step,T,flat,alpha,blur,jit,load=.5,thin=None,inside=False):
        r=s.rng; wa=cv2.GaussianBlur(s.a,(0,0),blur)+1e-3; g=cv2.GaussianBlur(s.ref*s.a[...,None],(0,0),blur)/wa[...,None]; th,mag=s.field(max(1.5,w*.28))
        P=[(x+r.uniform(-grid/2,grid/2),y+r.uniform(-grid/2,grid/2)) for y in np.arange(0,s.H,grid) for x in np.arange(0,s.W,grid)]; r.shuffle(P)
        for x,y in P:
            ix,iy=int(np.clip(x,0,s.W-1)),int(np.clip(y,0,s.H-1))
            if s.a[iy,ix]<.4: continue
            if s.cov[iy,ix]>.6 and np.abs(g[iy,ix]-s.can[iy,ix]).sum()<T: continue
            ww=w*r.uniform(.7,1.25); 
            if thin is not None: ww=min(ww,thin[iy,ix]*2.1+2)
            s.stroke(x,y,ww,n,step,np.clip(g[iy,ix]*(1+r.normal(0,jit))+r.normal(0,jit*.22)*np.array([1,.35,-.8]),0,1),th,mag,flat,alpha,load,inside)
    def result(s):
        h=cv2.GaussianBlur(s.hgt,(0,0),.8); e=np.clip((cv2.Sobel(h,cv2.CV_32F,1,0)+cv2.Sobel(h,cv2.CV_32F,0,1))*-.16,-.16,.2)
        o=s.can*(1+e[...,None]*1.1)+np.maximum(e,0)[...,None]*.16+((s.rng.random((s.H,s.W))-.5)*.03)[...,None]; return np.clip((o-.5)*1.12+.485,0,1)
def save(name,rgb,a=None,scale=SC,q=80):
    im=np.dstack([rgb,a]) if a is not None else rgb
    if a is not None: im=np.dstack([rgb*a[...,None],a])
    im=cv2.resize(im.astype(np.float32),None,fx=scale,fy=scale,interpolation=cv2.INTER_AREA)
    if a is not None: im=np.dstack([im[...,:3]/np.maximum(im[...,3:],1e-3),im[...,3]])
    Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)).save(os.path.join(OUT,name+'.webp'),quality=q,method=6); return im.shape[1],im.shape[0]

# Tennis is ready to paint but not in the game yet.
SPORTS=['football','nba']
GROUND=dict(football=('#23423f','#86a594','#3f8573','#a9bba6'),nba=('#742612','#e07a1f','#f08a24','#c63f16'),tennis=('#35235e','#8f74c4','#5d3aa6','#cddc3a'))
# Two shapes of ground: tall for phones, wide for laptops. In both the dark parts
# sit where the page puts words, and the loose bright strokes keep clear of them.
SHAPE=dict(
  tall=dict(W=900,H=1950,dark=(.60,.82),shade=((.22,.47),(.30,.055)),low=.52,glow=((.24,.24),(.36,.15)),mid=((.5,.36),(.13,.17)),
    marks=((60,470,-.62,7,80,3),(90,1180,-.45,7,56,2),(700,150,1.0,4,46,'#d8caa2'),(300,1000,-.5,5,34,1)),scale=.867),
  wide=dict(W=2080,H=1170,dark=(.66,1.02),shade=((.25,.70),(.14,.09)),low=.62,glow=((.30,.36),(.20,.26)),mid=((.5,.45),(.09,.34)),
    marks=((40,640,-.5,7,84,3),(520,760,-.45,7,58,2),(800,120,1.0,4,50,'#d8caa2'),(660,960,-.5,5,40,1)),scale=.9))
def ground(job):
    sport,shape=job; P=SHAPE[shape]; W,H=P['W'],P['H']; base,glow,acc,hot=GROUND[sport]; ref=np.zeros((H,W,3),np.float32); C=Canvas(ref,np.ones((H,W),np.float32),5,ground='#1b1513')
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32); u,v=xx/W,yy/H; wob=(C.noise(230,1)-.5)*.42+(C.noise(80,2)-.5)*.16
    blob=lambda c,r,k: np.clip(np.exp(-(((u-c[0])/r[0])**2+((v-c[1])/r[1])**2)+wob*k),0,1)
    bg=ref+hexc('#15191b'); bg=lay(bg,base,sm(1.25,.1,v+wob*.5)*.97)
    bg=lay(bg,glow,blob(*P['glow'],1.6)*.85); bg=lay(bg,acc,blob((.12,P['low']),(.3,.08),2.)*.5)
    bg=lay(bg,'#cdbf9b',blob(*P['mid'],-2.2)*.75)
    (a,b),(p,q)=P['shade']; bg=lay(bg,'#100e0f',np.clip(1.2-np.hypot((u-a)/p,(v-b)/q)+wob*.8,0,1)*.6)
    bg=lay(bg,'#0d1011',sm(*P['dark'],v+wob*.35)*.94); bg=lay(bg,'#0d1011',sm(.13,.0,v+wob*.25)*.85)
    # hard planes, each with one tone and one direction
    pr=np.random.default_rng(21); NP=60; m=min(W,H); cp=np.c_[pr.random(NP)*W/m,pr.random(NP)*H/m]; best=np.full((H,W),9e9,np.float32); idx=np.zeros((H,W),np.int32); wx=xx/m+(C.noise(60,31)-.5)*.04; wy=yy/m+(C.noise(60,32)-.5)*.04
    for i,(a,b) in enumerate(cp):
        t=pr.uniform(-1.25,-.35);c,s=np.cos(t),np.sin(t);dx,dy=wx-a,wy-b; d=((dx*c+dy*s)*.55)**2+((-dx*s+dy*c)*1.5)**2; n=d<best;best[n]=d[n];idx[n]=i
    cnt=np.bincount(idx.ravel(),minlength=NP)+1e-3; mean=np.stack([np.bincount(idx.ravel(),bg[...,c].ravel(),NP)/cnt for c in range(3)],-1); mean=np.clip(mean*(1+pr.normal(0,.2,NP))[:,None],0,1)
    C.ref=(bg*.35+mean[idx]*.65).astype(np.float32); C.ang=(pr.choice([-1.15,-.95,-.75,-.5,1.9,.35],NP)[idx]+(C.noise(160,9)-.5)*.5).astype(np.float32)
    C.layer(130,70,5,46,0,.09,.95,14,.13,.4); C.layer(66,36,5,30,.12,.09,.93,8,.12,.35); C.layer(32,24,6,16,.26,.08,.93,4,.10,.4)
    r=C.rng
    for x,y,a,n,w,c in P['marks']:
        c=c if isinstance(c,str) else GROUND[sport][c]; s=C.ang.copy(); C.ang[:]=a
        for _ in range(4): C.stroke(x+r.normal(0,w*.18),y+r.normal(0,w*.18),w*r.uniform(.45,.8),n,32,np.clip(hexc(c)*(1+r.normal(0,.12)),0,1),None,None,1,.8,.12)
        C.ang=s
    save(f'bg_{sport}_{shape}',C.result(),scale=P['scale'],q=72)
def mask(shape):
    """Where the right-hand sport is painted over the left one. Twice as wide as the page, so that it can slide."""
    W,H=SHAPE[shape]['W']*2,SHAPE[shape]['H']; C=Canvas(np.ones((H,W,3),np.float32),np.ones((H,W),np.float32),3,ang=-.72); C.cov[:]=0; r=C.rng
    edge=lambda y: W/2-(y-H*.38)*(.20 if shape=='tall' else .34)+60*np.sin(y/170)+34*np.sin(y/61)
    for y in range(H): C.cov[y,int(edge(y))+70:]=1
    for y in np.arange(-60,H+60,13):
        x=edge(np.clip(y,0,H-1))+r.normal(60,60); C.ang[:]=r.choice([-.75,-.6,-1.0,.3],p=[.45,.3,.15,.1])+r.normal(0,.08); C.stroke(x,y,r.uniform(18,70),5,r.uniform(18,44),np.ones(3),None,None,1,1,.3)
    k=SHAPE[shape]['scale']*(1 if shape=='tall' else .7); m=cv2.resize(C.cov,None,fx=k,fy=k,interpolation=cv2.INTER_AREA); b=(np.clip(m,0,1)*255).astype(np.uint8); Image.fromarray(np.dstack([b*0+255]*3+[b])).save(os.path.join(OUT,f'mask_{shape}.webp'),quality=60,method=6)
def piece(job):
    name,seed=job; r=cv2.cvtColor(cv2.imread(os.path.join(HERE,'ref','l_'+name+'.png'),-1),cv2.COLOR_BGRA2RGBA).astype(np.float32)/255; al=r[...,3]
    ys,xs=np.where(al>.05); P=26; x0,y0,x1,y1=max(xs.min()-P,0),max(ys.min()-P,0),min(xs.max()+P,al.shape[1]),min(ys.max()+P,al.shape[0]); r=r[y0:y1,x0:x1]; al=al[y0:y1,x0:x1]
    ball=name.startswith('ball'); rgb=np.clip(r[...,:3],0,1)**(.8 if ball else .72); L=rgb.mean(-1,keepdims=True)
    if ball:
        rgb=np.clip((rgb-.45)*1.25+.45,0,1)
        if 'nba' in name: rgb=np.clip(np.concatenate([L*1.75+.04,L*.82,L*.2],-1),0,1)
        # thick paint needs bolder drawing than a photo has: spread the dark lines
        dk=cv2.erode(rgb,np.ones((5,5))); rgb=np.where(dk.mean(-1,keepdims=True)<.33,dk,rgb)
    else:
        rgb=np.clip(L+(rgb-L)*(.72 if name.startswith('pan') else 1.1),0,1)*(.86 if name.startswith('pan') else 1); rgb=np.where(L<.30,rgb*.5+hexc('#120e10')*.5,rgb)
    C=Canvas(rgb,al,seed*17+3); thin=cv2.distanceTransform((al>.4).astype(np.uint8),cv2.DIST_L2,5); th,mag=C.field(2)
    # a loose dark under-drawing that shows past the edges
    ys,xs=np.where((al>.4)&(thin<4)); R=C.rng
    for i in R.permutation(len(xs))[:len(xs)//(16 if ball else 26)]: C.stroke(xs[i]+R.normal(0,1.5),ys[i]+R.normal(0,1.5),min(9,thin[ys[i],xs[i]]*2+5),4,8,np.clip(hexc('#14100f')*(1+R.normal(0,.2)),0,1),th,mag,0,.9,.5)
    C.layer(30,16,5,13,0,.07,.95,5,.10,.5,thin,True); C.layer(15,10,6,8,.17,.06,.95,2.4,.09,.6,thin,True); C.layer(7,5,6,5,.17,.05,.97,1.,.07,.8,thin,True); C.layer(4,4,5,4,.20,.04,1,.5,.05,.9,thin,True)
    w,h=save(f'{name}_{seed}',C.result(),np.clip(C.cov,0,1),q=82); return name,[int(x0),int(y0),int(x1-x0),int(y1-y0)]
COL=dict(football=('#7fc9ae','#a9dcc6','#4f9c82'),nba=('#f28c2a','#ffb052','#cf5f17'),tennis=('#d6e24a','#eef08a','#a3b02a'),paper=('#e9dfc6','#fffaf0','#b3a788'),gold=('#f0bf52','#fff0bd','#c07f1c'))
def dab(sp):
    """The round button."""
    base,hi,lo=COL[sp]; W=H=340; C=Canvas(np.zeros((H,W,3),np.float32),np.ones((H,W),np.float32),{'football':4,'nba':11,'tennis':8,'paper':6}[sp]); C.cov[:]=0; r=C.rng
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32); C.ang=(np.arctan2(yy-H/2,xx-W/2)+np.pi/2).astype(np.float32)
    for R,w,c in((62,70,lo),(40,80,base),(66,60,base),(20,60,base),(74,16,hi)):
        for k in range(5):
            a=k*1.257+r.random(); C.stroke(W/2+R*np.cos(a),H/2+R*np.sin(a),w,6,20,np.clip(hexc(c)*(1+r.normal(0,.05)),0,1),None,None,1,.97,.6)
    save('dab_'+sp,C.result(),np.clip(C.cov,0,1),q=84)
def swipe(sp,seed):
    """The line under the typed name. The gold one is for a super rare name."""
    W,H=640,210; r=np.random.default_rng(seed); C=Canvas(np.zeros((H,W,3),np.float32),np.ones((H,W),np.float32),seed); C.cov[:]=0; base,hi,lo=map(hexc,COL[sp])
    smooth=lambda n,s:cv2.GaussianBlur(r.random((1,n)).astype(np.float32),(0,0),s,borderType=cv2.BORDER_REFLECT)[0]
    for pas,(yc,h,x0,x1,dry) in enumerate(((112,112,34,560,.5),(98,104,22,606,.9))):
        k=int(h/1.25); clump=smooth(k,3); clump=(clump-clump.min())/np.ptp(clump); tone=smooth(k,2); tone=(tone-tone.mean())/tone.std()
        for i in r.permutation(k):
            f=i/k-.5; edge=1-abs(2*f)**6
            a=x0+(1-edge)*26+clump[(i*3)%k]*16+r.normal(0,3); b=x1-(1-clump[i])*150*dry-(1-edge)*70+r.normal(0,8)
            t=np.linspace(0,1,26); xs=a+(b-a)*t; ys=yc+f*h*(1-.10*t)-13*np.sin(t*2.6)+4*np.sin(t*7+pas)+r.normal(0,.3)
            c=base+(hi-base)*max(0,tone[i])*.55+(lo-base)*max(0,-tone[i])*.6; c=np.clip(c+r.normal(0,.012),0,1)
            P=np.round(np.c_[xs,ys]*8).astype(np.int32); j0=0
            while j0<25:
                pos=j0/25; j1=26 if pos<.45 and r.random()<.8 else min(26,j0+int(r.integers(4,14)))
                q=[P[j0:j1]]; 
                if len(q[0])>1:
                    cv2.polylines(C.can,q,False,tuple(map(float,c)),2,cv2.LINE_8,3); cv2.polylines(C.cov,q,False,1.,2,cv2.LINE_AA,3); cv2.polylines(C.hgt,q,False,float(.5+tone[i]*.12+r.normal(0,.05)),1,cv2.LINE_AA,3)
                j0=j1+(int(r.integers(0,3)) if r.random()<dry*(1-clump[i]) else -1 if j1<26 else 0)
    save('swipe_'+sp,C.result(),np.clip(C.cov,0,1),q=84)
if __name__=='__main__':
    names=['stand','beam']+[a+s for s in SPORTS for a in('pan_','panF_')]+[f'ball_{s}{i}' for s in SPORTS for i in range(3)]
    only=sys.argv[1:] or ['pieces','bg','buttons']
    with Pool(8) as p:
        if 'bg' in only: a=p.map_async(ground,[(s,k) for s in SPORTS for k in SHAPE]); b=p.map_async(mask,list(SHAPE)); a.get(); b.get()
        if 'pieces' in only:
            box=dict(p.map(piece,[(n,s) for n in names for s in range(3)],chunksize=1))
            g=json.load(open(os.path.join(HERE,'ref','geo.json'))); g['box']=box; json.dump(g,open(os.path.join(OUT,'geo.json'),'w'),indent=1)
    if 'buttons' in only:
        dab('paper'); swipe('gold',52)
        for i,s in enumerate(COL):
            if s in SPORTS: dab(s); swipe(s,31+i*7)
