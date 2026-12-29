"""Montagna tread of the three Vibram Roccia soles as real geometry, measured on the catalogue's photo of the 1136 (1080x1350 px).
blender -b --factory-startup -P sohlenprofil-roccia.py -- <dir>; then sohlenprofil-roccia-abrollen.py lays it out as the texture."""
import bpy, numpy as np, sys, math
out=sys.argv[sys.argv.index('--')+1]
# outer, inner, inner, outer corner of every lug, on the floor
L=[[(463,102),(553,240),(541,266),(418,155)],[(529,32),(567,221),(556,238),(476,88)],[(546,28),(572,222),(590,216),(608,38)],[(622,40),(595,214),(614,216),(688,62)],
[(704,66),(618,221),(631,231),(762,126)],[(770,141),(634,235),(641,256),(778,207)],
[(782,226),(648,280),(651,311),(785,281)],[(786,287),(651,315),(649,345),(790,333)],[(792,357),(650,381),(652,409),(792,407)],[(792,414),(652,414),(647,446),(788,463)],
[(786,483),(643,479),(634,507),(780,531)],[(779,539),(632,511),(622,542),(762,587)],[(752,604),(612,574),(598,600),(728,652)],[(724,658),(596,605),(581,633),(703,700)],
[(416,174),(531,289),(520,315),(393,226)],[(390,230),(517,320),(507,350),(368,272)],[(360,296),(495,381),(485,409),(341,347)],[(338,352),(484,413),(474,445),(324,402)],
[(322,423),(466,479),(462,509),(310,478)],[(309,484),(462,512),(460,544),(306,540)],[(306,558),(460,578),(461,609),(304,612)],[(304,617),(461,613),(462,648),(310,674)],
[(325,951),(457,976),(455,1005),(324,1004)],[(324,1013),(455,1013),(454,1038),(318,1060)],[(318,1082),(451,1079),(453,1110),(320,1135)],[(321,1141),(453,1114),(454,1141),(326,1191)],
[(676,955),(548,976),(549,1004),(676,1004)],[(676,1013),(549,1013),(547,1037),(676,1056)],[(675,1081),(546,1078),(545,1107),(669,1132)],[(670,1138),(544,1112),(541,1138),(663,1183)],
[(335,1225),(456,1156),(468,1177),(383,1290)],[(392,1296),(470,1180),(484,1186),(450,1326)],[(463,1328),(488,1186),(506,1186),(528,1330)],[(542,1325),(509,1186),(526,1176),(602,1290)],[(613,1278),(530,1174),(540,1156),(655,1222)]]
X=[(592,289,8),(552,369,8),(599,439,8),(521,467,8),(570,534,8),(523,611,8),(500,1060,0)]
K=2.0; x0,x1,y0,y1=250,850,-20,1390
xs,ys=np.meshgrid(np.arange(x0,x1+.01,1/K),np.arange(y0,y1+.01,1/K))
def ss(x,a,b):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def poly(P):
    """distance inside a convex polygon to its nearest side, corners a little round; negative outside"""
    P=np.array(P,float); c=P.mean(0); D=[]
    for i in range(len(P)):
        a,b=P[i],P[(i+1)%len(P)]; t=b-a; n=np.array([-t[1],t[0]])/np.hypot(*t)
        if np.dot(c-a,n)<0:n=-n
        D.append((xs-a[0])*n[0]+(ys-a[1])*n[1])
    D=np.array(D); s=1.6; return D,-s*np.log(np.exp(-np.clip(D,-60,60)/s).sum(0))
WALL=6.0
prof=lambda d:np.interp(d,[-.5,0,1.2,WALL-1.4,WALL,WALL+2],[0,.02,.10,.90,.975,1])
lug=np.zeros_like(xs)
for q in L:
    o1,i1,i2,o2=[np.array(p,float) for p in q]
    e=lambda o,i:o+(o-i)/np.hypot(*(o-i))*70
    D,d=poly([e(o1,i1),i1,i2,e(o2,i2)])
    h=prof(d)
    ax=(o1+o2)/2-(i1+i2)/2; ax/=np.hypot(*ax); m=(i1+i2)/2
    along=(xs-m[0])*ax[0]+(ys-m[1])*ax[1]
    a,b=D[0],D[2]; w=2*np.minimum(a,b)/np.maximum(a+b,1)         # 0 on the side, 1 in the middle
    u=np.abs(along-57)/19
    notch=np.clip((1.0-w)-u,0,1)
    h=np.minimum(h,1-.95*np.clip(notch*2.3,0,1))
    lug=np.maximum(lug,np.where(d>-.5,h,0))
for cx,cy,r in X:
    t=math.radians(r); ux=(xs-cx)*math.cos(t)+(ys-cy)*math.sin(t); uy=-(xs-cx)*math.sin(t)+(ys-cy)*math.cos(t)
    def arm(a,b): return np.minimum(15.5-np.abs(b),(44-np.abs(a)-.85*np.abs(b))*.76)
    lug=np.maximum(lug,prof(np.maximum(arm(ux,uy),arm(uy,ux)))*.96)
rng=np.random.default_rng(3); g=rng.standard_normal(xs.shape); f=np.fft.fft2(g); fr=np.hypot(np.fft.fftfreq(xs.shape[0])[:,None],np.fft.fftfreq(xs.shape[1])[None])
def band(lo,hi):
    r=np.real(np.fft.ifft2(f*(np.exp(-(fr/hi)**2)-np.exp(-(fr/lo)**2)))); return r/r.std()
fine,soft=band(.06,.22),band(.004,.02)
DEEP=15.0
z=lug*DEEP
z+=(.10*fine+.10*soft)*(.35+.65*ss(lug,.7,1))+.05*fine*(1-ss(lug,0,.2))
# the heel's front edge
arc=np.interp(xs,[250,323,400,500,600,666,850],[905,927,946,955,948,930,890]); z-=13*np.exp(-np.abs((ys-arc)/5.0)**4)
# the badge: a flat plate in a rim
bx,by=np.abs(xs-492),np.abs(ys-812); oct_=np.minimum(np.minimum(79-bx,46-by),(79+46-34-bx-by)*.72)
z+=2.6*np.interp(oct_,[-.5,1.2,6,8],[0,1,1,.35]); badge=oct_>7
np.savez(out+'/roccia.npz',lug=lug.astype('f4'),badge=badge,x0=x0,y0=y0,K=K)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
ny,nx=xs.shape; v=np.stack([xs,-ys,z],-1).astype('f4'); q=np.arange(nx*ny).reshape(ny,nx)
F=np.stack([q[:-1,:-1],q[1:,:-1],q[1:,1:],q[:-1,1:]],-1).reshape(-1,4)
m=bpy.data.meshes.new('t'); m.vertices.add(nx*ny); m.vertices.foreach_set('co',v.ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index',F.astype('i4').ravel())
m.polygons.add(len(F)); m.polygons.foreach_set('loop_start',np.arange(0,F.size,4,dtype='i4')); m.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); m.update(calc_edges=True)
o=bpy.data.objects.new('t',m); sc.collection.objects.link(o)
mt=bpy.data.materials.new('r'); mt.use_nodes=True; b=next(n for n in mt.node_tree.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value=(.42,.42,.42,1); b.inputs['Roughness'].default_value=.5; b.inputs['Specular IOR Level'].default_value=.45; m.materials.append(mt)
from mathutils import Vector
l=bpy.data.lights.new('l','SUN'); l.energy=3.1; l.angle=math.radians(14); lo=bpy.data.objects.new('l',l); lo.rotation_euler=(-Vector((-5,6,6.4))).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(lo)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=.42
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=y1-y0; cam.clip_end=2000; co=bpy.data.objects.new('c',cam); co.location=((x0+x1)/2,-(y0+y1)/2,500); sc.collection.objects.link(co); sc.camera=co
sc.render.engine='CYCLES'; sc.cycles.samples=72; sc.cycles.use_denoising=False; sc.view_settings.view_transform='Standard'
p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
for d in p.devices: d.use=True
sc.cycles.device='GPU'; sc.render.resolution_x=int((x1-x0)*K); sc.render.resolution_y=int((y1-y0)*K)
sc.render.image_settings.file_format='PNG'; sc.render.filepath=out+'/roccia.png'; bpy.ops.render.render(write_still=True)
