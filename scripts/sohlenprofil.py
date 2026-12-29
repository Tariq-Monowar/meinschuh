"""Tread of a sheet sole as real geometry, lit and rendered. blender -b --factory-startup -P tread.py -- <safe|astro> <tile|platte> <out.png>"""
import bpy, numpy as np, sys, math
art, was, out = sys.argv[sys.argv.index('--')+1:]
S3=math.sqrt(3)
PITCH={'safe':8.0,'astro':14.0}[art]; DEEP={'safe':2.3,'astro':2.0}[art]
N={'safe':(6,6),'astro':(4,4)}[art]
ROW=PITCH*S3/2; TW,TH=N[0]*PITCH,N[1]*ROW
def ss(x,a,b):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
rng=np.random.default_rng(5)
G=1024; g=rng.standard_normal((G,G)); f=np.fft.fft2(g); fr=np.hypot(np.fft.fftfreq(G)[:,None],np.fft.fftfreq(G)[None])
def band(lo,hi):
    m=np.exp(-(fr/hi)**2)-np.exp(-(fr/lo)**2); r=np.real(np.fft.ifft2(f*m)); return r/r.std()
fine=band(.05,.22); soft=band(.002,.02)
def noise(n,x,y): return n[((y/TH*G).astype(int))%G,((x/TW*G).astype(int))%G]
def height(x,y):
    """mm over the floor; x,y in mm (y up)"""
    j0=np.round(y/ROW); best=np.full(x.shape,1e9); DX=np.zeros_like(x);DY=np.zeros_like(x);J=np.zeros_like(x);I=np.zeros_like(x)
    for dj in(-1,0,1):
        j=j0+dj; sh=np.where(j%2==1,PITCH/2,0); i=np.round((x-sh)/PITCH)
        dx=x-(i*PITCH+sh); dy=y-j*ROW; dd=dx*dx+dy*dy; m=dd<best
        best=np.where(m,dd,best);DX=np.where(m,dx,DX);DY=np.where(m,dy,DY);J=np.where(m,j,J);I=np.where(m,i,I)
    X,Y=DX/(PITCH/2),DY/(PITCH/2)
    a,b,c=np.abs(X),X/2+Y*S3/2,np.abs(X/2-Y*S3/2)
    d=np.maximum(np.maximum(a,np.abs(b)),c)
    if art=='safe':
        # sloping walls, a chamfer, a flat grainy top; one narrow slit across, slanting row by row
        p=18; dr=(a**p*1+np.abs(b)**p+c**p)**(1/p)   # corners a little round
        h=np.interp(dr,[0,.70,.75,.80,.93,.96,2],[1,1,.985,.93,.10,.0,0])
        an=np.where(J%2==1,math.pi-math.radians(62),math.radians(62))
        off=np.abs(X*np.sin(an)-Y*np.cos(an))
        h=h-.30*np.clip(1-off/.055,0,1)**.7*ss(h,.35,.9)
        k=np.sin(I%N[0]*12.9+J%N[1]*78.2)*43758.5; k=k-np.floor(k)
        h=h+(k-.5)*.03*ss(h,.5,1)
        mm=h*DEEP+(.020*noise(fine,x,y)+.012*noise(soft,x,y))*(.35+.65*ss(h,.6,1))
    else:
        # raised round-edged frame, a sunk floor, a folded star; a flat recess between the frames on one of the three sides
        side=np.abs(b)
        e=np.maximum(np.maximum(a,c),side*1.11)
        frame=np.interp(e,[0,.72,.77,.82,.90,.955,1,1.2],[0,0,.55,.92,1,.86,.62,.62])
        frame=np.where(side*1.11>=.97, np.minimum(frame,np.interp(side*1.11,[.97,1.02,1.2],[.86,.34,.30])),frame)
        r=np.hypot(X,Y); w=np.arctan2(Y,X)-math.pi/6; phi=np.abs(w-math.pi/3*np.round(w/(math.pi/3)))
        tip,no=.62,.45; nx,ny=no*math.cos(math.pi/6),no*math.sin(math.pi/6)
        ax,ay=ny,tip-nx; along=r*(ax*np.cos(phi)+ay*np.sin(phi))/(ax*tip)
        ridge=1-phi/(math.pi/6)                       # 1 on the arm's ridge, 0 in the fold between two arms
        star=np.where(along<1,(.20+.62*ridge*np.clip(r/tip*1.7,0,1)*1.0+.18*(1-r/tip))*ss(1-along,0,.12),0)
        h=np.maximum(frame,np.where(e<.76,star,0))
        mm=h*DEEP+.009*noise(fine,x,y)+.012*noise(soft,x,y)
    return mm
def mesh(x0,x1,y0,y1,step,cut=None):
    nx,ny=int((x1-x0)/step)+1,int((y1-y0)/step)+1
    xs,ys=np.meshgrid(np.linspace(x0,x1,nx),np.linspace(y0,y1,ny)); z=height(xs,ys)
    v=np.stack([xs,ys,z],-1)
    q=np.arange(nx*ny).reshape(ny,nx); F=np.stack([q[:-1,:-1],q[:-1,1:],q[1:,1:],q[1:,:-1]],-1)
    if cut is not None:
        ins=cut(xs,ys); v[...,2]=np.where(ins,z,-4.0)
        keep=ins[:-1,:-1]|ins[:-1,1:]|ins[1:,1:]|ins[1:,:-1]; F=F[keep]
    F=F.reshape(-1,4); m=bpy.data.meshes.new('t'); m.vertices.add(nx*ny); m.vertices.foreach_set('co',v.astype('f4').ravel())
    m.loops.add(F.size); m.loops.foreach_set('vertex_index',F.astype('i4').ravel())
    m.polygons.add(len(F)); m.polygons.foreach_set('loop_start',np.arange(0,F.size,4,dtype='i4')); m.polygons.foreach_set('use_smooth',np.ones(len(F),bool)) 
    m.update(calc_edges=True); o=bpy.data.objects.new('t',m); bpy.context.scene.collection.objects.link(o); return o
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=96 if was=='tile' else 64; sc.cycles.use_denoising=False
sc.view_settings.view_transform='Standard'
try:
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
    for d in p.devices: d.use=True
    sc.cycles.device='GPU'
except Exception as e: print('cpu',e)
def mat(name,col,rough,spec=.5):
    m=bpy.data.materials.new(name); m.use_nodes=True
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value=(col,)*3+(1,); b.inputs['Roughness'].default_value=rough
    b.inputs['Specular IOR Level'].default_value=spec; return m
def light(kind,loc,energy,size=0,at=(0,0,0)):
    from mathutils import Vector
    l=bpy.data.lights.new('l',kind); l.energy=energy
    if kind=='AREA': l.size=size
    else: l.angle=math.radians(size)
    o=bpy.data.objects.new('l',l); o.location=Vector(at)+Vector(loc); o.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND')
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
if was=='tile':
    o=mesh(-14,TW+14,-14,TH+14,.045 if art=='safe' else .05); o.data.materials.append(mat('r',.42,.5,.45))
    light('SUN',(-5,6,6.4),3.1,14); bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=.42
    cam.type='ORTHO'; cam.ortho_scale=TW; co.location=(TW/2,TH/2,60); W=1152; sc.render.resolution_x=W; sc.render.resolution_y=round(W*TH/TW)
else:
    from mathutils import Vector
    A,B,C=58,36,24
    o=mesh(-A,A,-B,B,.1,lambda x,y:(np.abs(x)<A-.1)&(np.abs(y)<B-.1)&((A-np.abs(x))+(B-np.abs(y))>C)); o.data.materials.append(mat('r',.018,.42,.55))
    bpy.ops.mesh.primitive_plane_add(size=2000,location=(0,0,-4)); bpy.context.object.data.materials.append(mat('w',.9,.9,.1))
    pass
    light('AREA',(-120,130,110),420000,90); light('AREA',(150,60,120),130000,120); bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=.55
    cam.lens=85; cam.clip_end=5000; co.location=(0,-150,265); co.rotation_euler=(Vector((0,-2,0))-co.location).to_track_quat('-Z','Y').to_euler(); sc.render.resolution_x=sc.render.resolution_y=1000
sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.render.filepath=out; bpy.ops.render.render(write_still=True)
if was=='tile':
    W,H=sc.render.resolution_x,sc.render.resolution_y
    xs,ys=np.meshgrid((np.arange(W)+.5)/W*TW,TH-(np.arange(H)+.5)/H*TH); np.save(out+'.npy',height(xs,ys).astype('f4')/DEEP)
