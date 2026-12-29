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
light('#e8dcc0','#ffd9a0'); shot('stand',stand); shot('beam',beamo)
front=[]
for o in list(pano):
    b=o.name
    if b=='panL_out':
        f=o.copy(); f.data=o.data.copy(); col.objects.link(f); bm=bmesh.new(); bm.from_mesh(f.data)
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.y>.02],context='VERTS'); bm.to_mesh(f.data); bm.free(); front.append(f); allm.append(f)
    elif b.endswith('_foot'): front.append(o)
    elif (b.startswith('rod') or b.startswith('s')) and o.matrix_local.translation.y<-.05: front.append(o)
gi=GREEN.node_tree.nodes['Principled BSDF'].inputs['Base Color']
SP=dict(football=(FB,'#3fd0a6','#d8f0e0','#12805a',[(.3,.2,.1),(1.1,.5,.7),(.2,1,.4)]),nba=(BB,'#ff7a1e','#ffc27a','#c2540a',[(.35,.25,.5),(1,.5,.2),(.2,-.5,-.35)]),tennis=(TB,'#a06bff','#f3e6ff','#5a2fa8',[(.3,.4,.5),(1.2,.2,.9),(-.5,.8,.1)]))
for n,(me,c1,c2,en,rots) in SP.items():
    light(c1,c2); gi.default_value=srgb(en); shot('pan_'+n,pano); shot('panF_'+n,front)
    for o in pano: o.visible_camera=False
    for i,rt in enumerate(rots):
        b=ball(me,.44,rest(.44,0,0),rt,PL); allm.append(b); bpy.context.view_layer.update(); shot(f'ball_{n}{i}',[b]+pano); allm.remove(b); bpy.data.objects.remove(b)
    for o in pano: o.visible_camera=True
P0=px((0,0,PIV)); hk=px((-L,0,PIV)); cz=PIV-H-DEP+RC
g=dict(w=RX,h=RY,pivot=P0,hook=hk,k=px((1,0,PIV-2))[0]-px((0,0,PIV-2))[0],kz=px((-L,0,1))[1]-px((-L,0,2))[1],ky=px((-L,0,2))[1]-px((-L,1,2))[1],L=L,RC=RC,th=.035,A=A,DEP=DEP,H=H,c=px((-L,0,cz)),cz=cz,ball0=px((-L,0,cz-(RC-.035-.44))))
json.dump(g,open(os.path.join(here,'ref','geo.json'),'w'))
