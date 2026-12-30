# Renders every movable piece on its own as a reference for the painter.
import bpy, sys, os, json, math, bmesh
here=os.path.dirname(os.path.abspath(__file__))
extra=['bg=0','balls=0','tilt=0','render=0','drama=1','res=1200','ar=1.1','samples=64']
sys.argv+=extra if '--' in sys.argv else ['--']+extra
exec(compile(open(os.path.join(here,'scale.py'),encoding='utf8').read(),'scale.py','exec'))
from bpy_extras.object_utils import world_to_camera_view as w2c
def tennis_mesh():
    me,p=icosphere(7); t=np.linspace(0,2*np.pi,500,endpoint=False); A_,B_=.75,.25
    q=np.c_[A_*np.cos(t)+B_*np.cos(3*t),A_*np.sin(t)-B_*np.sin(3*t),2*np.sqrt(A_*B_)*np.sin(2*t)]; q/=np.linalg.norm(q,axis=1)[:,None]
    d=np.concatenate([np.arccos(np.clip((c@q.T).max(1),-1,1)) for c in np.array_split(p,40)]); line=(1-sm(.045,.065,d))[:,None]
    finish(me,p,1-.02*(1-sm(.03,.08,d)),np.array(srgb('#cfe02a')[:3])*(1-line)+np.array(srgb('#f6f4e6')[:3])*line); return me
TB=tennis_mesh(); TB.materials.append(RUBBER)
for q in TB.polygons: q.use_smooth=True
def mesh_of(parts,name,m):
    """One mesh from several (points, faces, colours)."""
    v=[];f=[];c=[];n=0
    for p,q,k in parts: v.append(p); f+=[tuple(i+n for i in a) for a in q]; c.append(k); n+=len(p)
    me=bpy.data.meshes.new(name); me.from_pydata(np.concatenate(v).tolist(),[],f)
    at=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); k=np.concatenate(c); at.data.foreach_set('color',np.c_[k,np.ones(len(k))].astype(np.float32).ravel())
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    me.materials.append(m)
    for q in me.polygons: q.use_smooth=True
    me.update(); return me
rgb=lambda h: np.array(srgb(h)[:3])
def grid_faces(a,b): return [(i*b+j,((i+1)%a)*b+j,((i+1)%a)*b+j+1,i*b+j+1) for i in range(a) for j in range(b-1)]
def tyre_mesh(band):
    """A racing tyre on its wheel, with the coloured band that names the compound."""
    key=[(0,.30),(.10,.30),(.13,.24),(.20,.15),(.50,.20),(.57,.33),(.60,.40),(.63,.41),(.70,.455),(.80,.465),(.90,.43),(.97,.35),(1,.24),(1.005,0)]
    half=np.array(key); t=np.linspace(0,len(key)-1,150); h=np.c_[np.interp(t,range(len(key)),half[:,0]),np.interp(t,range(len(key)),half[:,1])]
    prof=np.r_[h,h[::-1][1:]*[1,-1]]; seg=360; a=np.linspace(0,2*np.pi,seg,endpoint=False)
    p=np.stack([np.outer(np.cos(a),prof[:,0]),np.outer(np.sin(a),prof[:,0]),np.outer(np.ones(seg),prof[:,1])],-1).reshape(-1,3)
    R=np.tile(prof[:,0],seg); Z=np.abs(np.tile(prof[:,1],seg)); A=np.repeat(a,len(prof)); c=np.tile(rgb('#34343a'),(len(p),1))
    side=Z>.3
    spoke=np.abs(((A/(2*np.pi)*7)%1)-.5)*2; wheel=R<.60
    c[wheel]=rgb('#0d0d10'); c[wheel&(spoke>.55)]=rgb('#b9bcc4'); c[(R<.15)]=rgb(band); c[(R>.555)&(R<.625)]=rgb('#d6d8de')
    gap=np.abs(((A/(2*np.pi)*2+.12)%1)-.5)<.44
    c[side&(R>.72)&(R<.89)&gap]=rgb(band)
    return mesh_of([(p,grid_faces(seg,len(prof)),c)],'tyre',LEATHER)
def lump(at,half,colour,e=.55,turn=(0,0,0),n=56,shade=None):
    """A rounded box: a ball pushed out toward its corners."""
    u=np.linspace(0,2*np.pi,2*n,endpoint=False); w=np.linspace(-np.pi/2,np.pi/2,n); pw=lambda q: np.sign(q)*np.abs(q)**e
    U,V=np.meshgrid(u,w,indexing='ij'); p=np.stack([pw(np.cos(V))*pw(np.cos(U)),pw(np.cos(V))*pw(np.sin(U)),pw(np.sin(V))],-1).reshape(-1,3)
    c=np.tile(rgb(colour),(len(p),1)); 
    if shade: c=shade(p,c)
    M=np.array(Euler(turn).to_matrix()); return ((p*half)@M.T+at,grid_faces(2*n,n),c)
def glove_mesh(main,dark,trim):
    """A raised fist in an open-fingered glove: bare fingers, the thumb across them, a strap at the wrist."""
    skin='#e8ab80'; crease='#2a130c'
    parts=[lump((0,.10,.16),(.70,.38,.60),crease,.6), lump((0,.20,.62),(.80,.42,.26),main,.6), lump((.06,.12,-.42),(.66,.44,.34),main,.65)]
    for i,x in enumerate((-.57,-.19,.19,.57)):
        top=(-.02,.05,.03,-.06)[i]
        parts+=[lump((x,-.26,.70+top),(.180,.26,.17),main,.65), lump((x,-.42,.24+top*.6),(.165,.26,.40),skin,.62)]
    parts+=[lump((-.70,-.16,-.22),(.20,.32,.38),main,.7,(0,.30,0)), lump((-.14,-.64,-.20),(.52,.20,.185),skin,.7,(0,-.42,.05)), lump((-.56,-.50,-.40),(.22,.26,.22),main,.7,(0,-.4,.2))]
    parts+=[lump((.04,.12,-.80),(.56,.42,.16),trim,.55), lump((.04,.12,-1.02),(.52,.39,.14),dark,.55)]
    return mesh_of([(p*.98+[0,0,.12],f,c) for p,f,c in parts],'glove',LEATHER)
from mathutils import Euler
TYRES=[tyre_mesh(c) for c in ('#f0262e','#ffc81e','#f4f4f2')]
GLOVES=[glove_mesh(*c,'#f1ead8') for c in (('#2f6be0','#16264a'),('#d0322a','#4a1512'),('#2f6be0','#16264a'))]
bpy.context.view_layer.update()
RX,RY=S.render.resolution_x,S.render.resolution_y
def px(v): q=w2c(S,co,Vector(v)); return [q.x*RX,(1-q.y)*RY]
def tree(o): return [o]+[x for c in o.children for x in tree(c)]
allm=[o for o in bpy.data.objects if o.type in('MESH','CURVE') and not o.name.startswith('Plane')]
stand=[o for o in allm if o.name.split('.')[0] in('base','ring','post')]; beamo=[o for o in tree(beam) if o in allm]; pano=[o for o in tree(PL) if o in allm]
big=[o for o in bpy.data.objects if o.type=='LIGHT' and o.data.energy>1000]
def light(a,b):
    for o in big: o.data.color=srgb(a if o.location.x<0 else b)[:3]
def shot(name,objs):
    for o in allm: o.hide_render=o not in objs
    S.render.filepath=os.path.join(here,'ref','l_'+name+'.png'); bpy.ops.render.render(write_still=True)
only=opt.get('only','').split('+') if opt.get('only') else None   # only=f1+ufc renders just those sports
if not only: light('#e8dcc0','#ffd9a0'); shot('stand',stand); shot('beam',beamo)
front=[]
for o in list(pano):
    b=o.name
    if b=='panL_out':
        f=o.copy(); f.data=o.data.copy(); col.objects.link(f); bm=bmesh.new(); bm.from_mesh(f.data)
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.y>.02],context='VERTS'); bm.to_mesh(f.data); bm.free(); front.append(f); allm.append(f)
    elif b.endswith('_foot'): front.append(o)
    elif (b.startswith('rod') or b.startswith('s')) and o.matrix_local.translation.y<-.05: front.append(o)
gi=GREEN.node_tree.nodes['Principled BSDF'].inputs['Base Color']
SP=dict(football=(FB,'#3fd0a6','#d8f0e0','#12805a',[(.3,.2,.1),(1.1,.5,.7),(.2,1,.4)]),nba=(BB,'#ff7a1e','#ffc27a','#c2540a',[(.35,.25,.5),(1,.5,.2),(.2,-.5,-.35)]),tennis=(TB,'#a06bff','#f3e6ff','#5a2fa8',[(.3,.4,.5),(1.2,.2,.9),(-.5,.8,.1)]),
 f1=(TYRES,'#ff4a3a','#ffe0c8','#a3141a',[(1.15,.45,.2),(1.05,-.5,.9),(1.35,.25,-.4)]),ufc=(GLOVES,'#6f9bff','#f0ecff','#2a3f8f',[(.05,.08,.22),(.05,-.14,-.26),(.0,.18,.06)]))
# Rubber and skin need plain light to keep their own colours.
PLAIN=dict(f1=('#e4e6ee','#fff0e2'),ufc=('#dfe6ff','#fff0e0'))
for n,(me,c1,c2,en,rots) in SP.items():
    if only and n not in only: continue
    light(c1,c2); gi.default_value=srgb(en)
    if opt.get('just')!='balls': shot('pan_'+n,pano); shot('panF_'+n,front)
    if n in PLAIN: light(*PLAIN[n])
    if n=='f1': gi.default_value=srgb('#4a4a50')   # a red bowl turns the rubber red
    for o in pano: o.visible_camera=False
    for i,rt in enumerate(rots):
        b=ball(me[i] if isinstance(me,list) else me,.44,rest(.44,0,0),rt,PL); allm.append(b); bpy.context.view_layer.update(); shot(f'ball_{n}{i}',[b]+pano); allm.remove(b); bpy.data.objects.remove(b)
    for o in pano: o.visible_camera=True
P0=px((0,0,PIV)); hk=px((-L,0,PIV)); cz=PIV-H-DEP+RC
g=dict(w=RX,h=RY,pivot=P0,hook=hk,k=px((1,0,PIV-2))[0]-px((0,0,PIV-2))[0],kz=px((-L,0,1))[1]-px((-L,0,2))[1],ky=px((-L,0,2))[1]-px((-L,1,2))[1],L=L,RC=RC,th=.035,A=A,DEP=DEP,H=H,c=px((-L,0,cz)),cz=cz,ball0=px((-L,0,cz-(RC-.035-.44))))
json.dump(g,open(os.path.join(here,'ref','geo.json'),'w'))
