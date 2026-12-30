"""Paints the icon for the browser tab and the phone's home screen: two balls on a tipped beam.

Run from this folder, after pieces.py: python icon.py   Writes to ../public."""
import cv2, numpy as np, os
from PIL import Image, ImageDraw
from paint import Canvas, HERE, hexc
N=1024; PUBLIC=os.path.join(HERE,'..','public')
def ball(name,d):
    """A rendered ball, brightened the way paint.py does, d pixels across."""
    r=cv2.cvtColor(cv2.imread(os.path.join(HERE,'ref',f'l_ball_{name}.png'),-1),cv2.COLOR_BGRA2RGBA).astype(np.float32)/255
    ys,xs=np.where(r[...,3]>.5); r=cv2.resize(r[ys.min():ys.max()+1,xs.min():xs.max()+1],(d,d),interpolation=cv2.INTER_CUBIC); a=np.clip(r[...,3],0,1)
    rgb=np.clip(r[...,:3],0,1)**.7; L=rgb.mean(-1,keepdims=True)
    if 'nba' in name: rgb=np.concatenate([L*1.9+.06,L*.92,L*.2],-1)
    dk=cv2.erode(rgb,np.ones((9,9))); rgb=np.where(dk.mean(-1,keepdims=True)<.36,dk*.6,rgb); return np.clip((rgb-.45)*1.3+.5,0,1),a
def main():
    ref=np.zeros((N,N,3),np.float32)+hexc('#1b2224'); yy,xx=np.mgrid[0:N,0:N].astype(np.float32)
    for c,x,y,r in(('#2f6f63',250,250,430),('#8a3a12',800,480,430)): m=np.exp(-((xx-x)**2+(yy-y)**2)/r**2)[...,None]*.85; ref=ref*(1-m)+hexc(c)*m
    back=Canvas(ref,np.ones((N,N),np.float32),4,ground='#14181a'); back.layer(120,70,5,46,0,.09,.95,14,.13,.4); back.layer(60,40,5,30,.12,.09,.93,8,.12,.35)
    out=back.result()
    # The beam on its foot, and a ball at rest on each side. Balls, beam and foot share one middle, M,
    # and each ball only touches the beam: its middle is its radius and half the beam away.
    M,Y,T,HALF,THICK,RAD,OUT=512,668,np.radians(7),468,58,220,226; on=lambda x: Y+(x-M)*np.tan(T); rest=lambda x: int(on(x)-(RAD+THICK/2-6)/np.cos(T))
    im=Image.new('L',(N,N)); d=ImageDraw.Draw(im); d.line([(x,on(x)) for x in(M-HALF,M+HALF)],fill=255,width=THICK); d.polygon([(M-26,Y),(M+26,Y),(M+150,912),(M-150,912)],fill=255)
    a=np.array(im,np.float32)/255; ref=np.zeros((N,N,3),np.float32)+hexc('#efe0b8'); ref*=(1.04-.28*np.clip((yy-560)/460,0,1))[...,None]
    layers=[(ref,a)]
    for name,x,y,dd in(('football0',M-OUT,rest(M-OUT),2*RAD),('nba0',M+OUT,rest(M+OUT),2*RAD)):
        rgb,al=ball(name,dd); q=np.zeros((N,N,3),np.float32); A=np.zeros((N,N),np.float32); s=np.s_[y-dd//2:y-dd//2+dd,x-dd//2:x-dd//2+dd]; q[s]=rgb; A[s]=al; layers.append((q,A))
    for i,(q,A) in enumerate(layers):
        dark=cv2.GaussianBlur(cv2.dilate((A>.4).astype(np.float32),np.ones((25,25))),(0,0),5)[...,None]; out=out*(1-dark*.9)+hexc('#0f0c0b')*dark*.9
        C=Canvas(q,A,20+i); C.layer(54,26,5,20,0,.07,.95,8,.09,.5,None,True); C.layer(26,16,6,13,.15,.06,.95,4,.08,.6,None,True); C.layer(13,9,6,8,.16,.05,.97,2,.06,.8,None,True)
        c=np.clip(C.cov,0,1)[...,None]; out=out*(1-c)+C.result()*c
    full=Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8)); size=lambda n: full.resize((n,n),Image.LANCZOS)
    size(180).save(os.path.join(PUBLIC,'apple-touch-icon.png'),optimize=True)
    for n in(192,512): size(n).quantize(200,dither=Image.Dither.NONE).save(os.path.join(PUBLIC,f'icon-{n}.png'),optimize=True)
    # a browser tab does not round the corners itself
    corner=Image.new('L',(N,N)); ImageDraw.Draw(corner).rounded_rectangle((0,0,N-1,N-1),190,fill=255); tab=full.copy(); tab.putalpha(corner)
    tab.resize((96,96),Image.LANCZOS).save(os.path.join(PUBLIC,'icon-tab.png'),optimize=True); tab.resize((256,256),Image.LANCZOS).save(os.path.join(PUBLIC,'favicon.ico'),sizes=[(16,16),(32,32),(48,48)])
if __name__=='__main__': main()
