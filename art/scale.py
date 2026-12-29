import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector, Matrix
args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
opt = dict(a.split('=',1) for a in args)
OUT = opt.get('out','//still.png'); TILT = math.radians(float(opt.get('tilt','0')))
RES = int(opt.get('res','900')); SAMPLES = int(opt.get('samples','128'))

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; col = S.collection

def srgb(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c)+(1,)

def mat(name, color, metal=0, rough=.4, coat=0, bump=None, attr=None, coatr=.05):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; p=nt.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=srgb(color); p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough; p.inputs['Coat Weight'].default_value=coat; p.inputs['Coat Roughness'].default_value=coatr
    if attr:
        a=nt.nodes.new('ShaderNodeAttribute'); a.attribute_name=attr; nt.links.new(a.outputs['Color'],p.inputs['Base Color'])
    if bump:
        kind,scale,strength=bump
        tc=nt.nodes.new('ShaderNodeTexCoord')
        t=nt.nodes.new('ShaderNodeTexVoronoi' if kind=='v' else 'ShaderNodeTexNoise'); t.inputs['Scale'].default_value=scale
        b=nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=strength; b.inputs['Distance'].default_value=.01
        nt.links.new(tc.outputs['Object'],t.inputs['Vector'])
        nt.links.new(t.outputs['Distance' if kind=='v' else 0],b.inputs['Height']); nt.links.new(b.outputs['Normal'],p.inputs['Normal'])
    return m

BRASS=mat('brass','#e8bd66',1,.19); BRASSD=mat('brassd','#d2a24a',1,.28)
INK=mat('ink','#1c1613',0,.28,.8); GREEN=mat('green','#0f6b47',0,.5,.15); ORANGE=mat('orange','#b84f0a',0,.5,.15)
LEATHER=mat('leather','#ffffff',0,.38,.35,attr='Col'); RUBBER=mat('rubber','#ffffff',0,.55,.12,bump=('v',95,.35),attr='Col')

def link(me,name,m,parent=None,smooth=True):
    o=bpy.data.objects.new(name,me); col.objects.link(o)
    for x in (m if isinstance(m,list) else [m]): me.materials.append(x)
    if smooth:
        for p in me.polygons: p.use_smooth=True
    if parent: o.parent=parent
    return o

def lathe(profile,name,m,parent=None,seg=160,loc=(0,0,0),sharp=35):
    """profile: list of (r,z), revolved round z"""
    n=len(profile); v=[];f=[]
    for i in range(seg):
        a=2*math.pi*i/seg
        for r,z in profile: v.append((r*math.cos(a),r*math.sin(a),z))
    for i in range(seg):
        j=(i+1)%seg
        for k in range(n-1): f.append((i*n+k,j*n+k,j*n+k+1,i*n+k+1))
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    o=link(me,name,m,parent); o.location=loc
    b=o.modifiers.new('b','BEVEL'); b.width=.012; b.segments=3; b.limit_method='ANGLE'; b.angle_limit=math.radians(sharp)
    return o

def rod(a,b,r,m,parent=None,name='rod'):
    a,b=Vector(a),Vector(b); d=b-a
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=24,radius1=r,radius2=r,depth=d.length)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o=link(me,name,m,parent)
    o.matrix_local=Matrix.Translation((a+b)/2) @ d.to_track_quat('Z','Y').to_matrix().to_4x4(); return o

def sphere(r,loc,m,parent=None,name='s'):
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=64,v_segments=32,radius=r); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o=link(me,name,m,parent); o.location=loc; return o

# ---- balls ----
def icosphere(sub):
    bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1); me=bpy.data.meshes.new('ball'); bm.to_mesh(me); bm.free()
    co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); co/=np.linalg.norm(co,axis=1)[:,None]
    return me,co
def finish(me,co,rad,colr):
    me.vertices.foreach_set('co',(co*rad[:,None]).astype(np.float32).ravel())
    at=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); at.data.foreach_set('color',np.c_[colr,np.ones(len(colr))].astype(np.float32).ravel()); me.update()
sm=lambda e0,e1,x: (lambda t: t*t*(3-2*t))(np.clip((x-e0)/(e1-e0),0,1))

def football_mesh():
    me,p=icosphere(8 if RES>600 else 7)
    phi=(1+5**.5)/2; iv=[]
    for a in (-1,1):
        for b in (-phi,phi): iv+= [(0,a,b),(a,b,0),(b,0,a)]
    iv=np.array(iv,float); iv/=np.linalg.norm(iv,axis=1)[:,None]
    edge=np.min([np.linalg.norm(iv[0]-iv[j]) for j in range(1,12)])
    pts=np.array([(2*iv[i]+iv[j])/3 for i in range(12) for j in range(12) if i!=j and abs(np.linalg.norm(iv[i]-iv[j])-edge)<1e-3])
    tri=np.array([iv[i]+iv[j]+iv[k] for i in range(12) for j in range(i) for k in range(j) if all(abs(np.linalg.norm(iv[x]-iv[y])-edge)<1e-3 for x,y in((i,j),(j,k),(i,k)))])
    n=np.r_[iv,tri/np.linalg.norm(tri,axis=1)[:,None]]; d=np.array([(pts@k).max() for k in n])
    val=(p@n.T)/d; o=np.sort(val,axis=1); gap=o[:,-1]-o[:,-2]; pent=val.argmax(1)<12
    seam=1-sm(.0,.05,gap); rad=1-.028*seam**1.5+.006*sm(0,.25,gap)
    white=np.array(srgb('#f6f1ea')[:3]); dark=np.array(srgb('#17332a')[:3]); c=np.where(pent[:,None],dark,white)
    line=(1-sm(.006,.016,gap))[:,None]; c=c*(1-line)+np.array(srgb('#2b2522')[:3])*line
    finish(me,p,rad,c); return me
def basketball_mesh():
    me,p=icosphere(8 if RES>600 else 7); x,y,z=p.T
    f=y*y/.95**2+z*z/1.75**2-x*x; g=2*np.sqrt((y/.95**2)**2+(z/1.75**2)**2+x*x)
    d=np.minimum(np.minimum(abs(x),abs(z)),abs(f)/g)
    rad=1-.022*(1-sm(.012,.036,d)); line=(1-sm(.02,.027,d))[:,None]
    c=np.array(srgb('#e0701f')[:3])*(1-line)+np.array(srgb('#1d1512')[:3])*line
    finish(me,p,rad,c); return me
FB,BB=football_mesh(),basketball_mesh(); FB.materials.append(LEATHER); BB.materials.append(RUBBER)
for m in (FB,BB):
    for q in m.polygons: q.use_smooth=True
def ball(me,r,loc,rot,parent):
    o=bpy.data.objects.new('ball',me); col.objects.link(o); o.parent=parent; o.scale=(r,)*3; o.location=loc; o.rotation_euler=rot; return o

# ---- the stand ----
PIV=4.75; L=1.78; H=2.75; A=.98; DEP=.40; RC=(A*A+DEP*DEP)/(2*DEP)
lathe([(0,0),(1.22,0),(1.25,.03),(1.25,.17),(1.2,.22),(.98,.25),(.94,.28),(.94,.33),(.9,.36),(.0,.36)],'base',INK)
lathe([(1.262,.085),(1.275,.095),(1.275,.125),(1.262,.135)],'ring',BRASS)
lathe([(0,.35),(.36,.35),(.37,.39),(.33,.44),(.2,.5),(.15,.6),(.135,.75),(.17,.82),(.17,.87),(.125,.93),(.105,1.2),(.082,3.9),(.1,4.15),(.15,4.22),(.15,4.28),(.1,4.34),(.09,4.5),(.0,4.5)],'post',BRASS)

beam=bpy.data.objects.new('beam',None); col.objects.link(beam); beam.location=(0,0,PIV); beam.rotation_euler=(0,TILT,0)
def swept(pts,rads,m,parent,name):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=1; cu.bevel_resolution=12; cu.resolution_u=24; cu.use_fill_caps=True
    sp=cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts)-1)
    for b,q,r in zip(sp.bezier_points,pts,rads): b.co=q; b.radius=r; b.handle_left_type=b.handle_right_type='AUTO'
    o=bpy.data.objects.new(name,cu); col.objects.link(o); cu.materials.append(m); o.parent=parent; return o
swept([(-L,0,0),(-L*.62,0,.10),(-.45,0,.10),(0,0,.0),(.45,0,.10),(L*.62,0,.10),(L,0,0)],[.045,.062,.085,.115,.085,.062,.045],BRASS,beam,'arm')
hub=lathe([(0,-.17),(.2,-.17),(.23,-.14),(.23,.14),(.2,.17),(0,.17)],'hub',BRASS,beam); hub.rotation_euler=(math.pi/2,0,0)
cap=lathe([(0,.1),(.15,.1),(.15,.185),(.12,.2),(0,.205)],'cap',INK,beam); cap.rotation_euler=(math.pi/2,0,0)
swept([(0,0,.2),(0,0,.34),(0,0,.5)],[.05,.035,.02],BRASS,beam,'finial'); sphere(.075,(0,0,.55),BRASS,beam)
for s in (-1,1): sphere(.085,(s*L,0,0),BRASS,beam)

def pan(s,enamel,name):
    e=bpy.data.objects.new(name,None); col.objects.link(e)
    p=Matrix.Rotation(TILT,3,'Y')@Vector((s*L,0,0)); e.location=Vector((0,0,PIV))+p
    out=[];inn=[];th=.035
    n=28;mx=math.asin(A/RC)
    for i in range(n+1):
        t=mx*i/n; out.append((RC*math.sin(t),-H-DEP+RC-RC*math.cos(t)))
        inn.append(((RC-th)*math.sin(t),-H-DEP+RC-(RC-th)*math.cos(t)))
    lathe(out+[(A+.03,-H+.0),(A+.035,-H+.03),(A+.02,-H+.05),(A-.02,-H+.05),(A-.035,-H+.03)],name+'_out',BRASS,e,sharp=60,seg=240)
    lathe(inn+[(A-.03,-H+.03)],name+'_in',enamel,e,sharp=60)
    lathe([(0,-H-DEP-.075),(.1,-H-DEP-.06),(.12,-H-DEP-.03),(.1,-H-DEP+.01),(0,-H-DEP+.01)],name+'_foot',BRASS,e)
    top=(0,0,-.32)
    swept([(0,0,-.05),(0,0,-.18),(0,0,-.32)],[.022,.022,.03],BRASS,e,name+'_h'); sphere(.06,top,BRASS,e)
    for k in range(3):
        a=math.radians(90+120*k); q=(A*math.cos(a),A*math.sin(a),-H+.05); rod(top,q,.0135,BRASSD,e); sphere(.034,q,BRASS,e)
    return e
PL=pan(-1,GREEN,'panL'); PR=pan(1,ORANGE,'panR')
def rest(r,x,y): return (x,y,-H-DEP+.035+RC-math.sqrt((RC-.035-r)**2-x*x-y*y))
def place(parent,me,spec):
    for r,x,y,dz,rot in spec: 
        q=rest(r,x,y); ball(me,r,(q[0],q[1],q[2]+dz),rot,parent)
if opt.get('balls')=='R':
    place(PL,FB,[(.22,-.1,-.1,0,(.3,.2,.1))])
    place(PR,BB,[(.43,.24,.12,0,(.35,.25,.5)),(.24,-.42,-.28,0,(1,.5,.2))])
if opt.get('balls','1')=='1':
    place(PL,FB,[(.44,-.36,.05,0,(.3,.2,.1)),(.36,.42,-.1,0,(1.1,.5,.7)),(.23,.02,-.56,0,(.2,1,.4))])
    place(PR,BB,[(.43,.2,.12,0,(.35,.25,.5)),(.24,-.42,-.28,0,(1,.5,.2))])

# ---- floor, light, camera ----
if opt.get('bg','1')=='1':
    bpy.ops.mesh.primitive_plane_add(size=200); fl=bpy.context.object; fl.data.materials.append(mat('floor','#f0c9ba',0,.9))
W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True; bgn=W.node_tree.nodes['Background']; bgn.inputs[0].default_value=srgb('#efe8e3'); bgn.inputs[1].default_value=float(opt.get('world','.7'))
def area(loc,to,size,power,color='#ffffff',sy=None):
    l=bpy.data.lights.new('a','AREA'); l.energy=power; l.size=size; l.color=srgb(color)[:3]
    if sy: l.shape='RECTANGLE'; l.size_y=sy
    o=bpy.data.objects.new('a',l); col.objects.link(o); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
DR=opt.get('drama','0')=='1'
if not DR:
    area((-5,-5,9),(0,0,2),4,750,'#fff4ea'); area((6,-3,5),(0,0,2.5),2.2,220,'#ffe9d8',5); area((0,6,7),(0,0,3),5,300)
else:
    # theatre light: cold green from one side, burnt orange from the other
    area((-7,1.5,5),(-.6,0,2.6),2.4,1500,'#3fd0a6',5); area((7,1.5,5),(.6,0,2.6),2.4,1700,'#ff7a1e',5)
    area((-3,-6,8),(0,0,2.5),1.2,260,'#ffe9c0'); area((0,-7,.4),(0,0,2),1.5,60,'#6a7fb0')
# dark cards beside the camera give the brass an edge to reflect
for x in (-3.4,3.4):
    bpy.ops.mesh.primitive_plane_add(size=1,location=(x,-7,3)); c=bpy.context.object; c.scale=(1.1,9,1); c.rotation_euler=(math.pi/2,0,0); c.data.materials.append(mat('card','#1a0f0a',0,1)); c.visible_camera=False; c.visible_shadow=False; c.visible_diffuse=False
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); col.objects.link(co); S.camera=co
cam.lens=95; tgt=Vector((0,0,2.68)); el=math.radians(9); D=17.6
if DR: bgn.inputs[1].default_value=.03; cam.lens=60; D=11.6; el=math.radians(6); tgt=Vector((0,0,2.75))
co.location=tgt+Vector((0,-D*math.cos(el),D*math.sin(el))); co.rotation_euler=(tgt-co.location).to_track_quat('-Z','Y').to_euler()

S.render.engine='CYCLES'; cp=bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX','CUDA'):
    try:
        cp.compute_device_type=t; cp.get_devices(); [setattr(d,'use',d.type==t) for d in cp.devices]; S.cycles.device='GPU'; break
    except Exception as e: print(e)
S.cycles.samples=SAMPLES; S.cycles.use_denoising=True
S.view_settings.view_transform=opt.get('view','Khronos PBR Neutral'); S.view_settings.look='None'
S.render.resolution_x=RES; S.render.resolution_y=int(RES*float(opt.get('ar','1.05'))); S.render.film_transparent=opt.get('bg','1')!='1'
S.render.filepath=OUT; S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'
if opt.get('render','1')=='1': bpy.ops.render.render(write_still=True)
