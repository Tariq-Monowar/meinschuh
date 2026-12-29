"""Lights a tread's height field as a photo would (step 2 of sohlenprofil-formen.py)."""
import bpy, numpy as np, sys, math
name,D=sys.argv[sys.argv.index("--")+1:][:2]; q=np.load(f"{D}/{name}.npz"); z=q["z"]; K=float(q["K"])
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
ny,nx=z.shape; xs,ys=np.meshgrid(np.arange(nx)/K,np.arange(ny)/K); x0,y0,x1,y1=0,0,nx/K,ny/K; v=np.stack([xs,-ys,z],-1).astype('f4'); q=np.arange(nx*ny).reshape(ny,nx)
F=np.stack([q[:-1,:-1],q[1:,:-1],q[1:,1:],q[:-1,1:]],-1).reshape(-1,4)
m=bpy.data.meshes.new('t'); m.vertices.add(nx*ny); m.vertices.foreach_set('co',v.ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index',F.astype('i4').ravel())
m.polygons.add(len(F)); m.polygons.foreach_set('loop_start',np.arange(0,F.size,4,dtype='i4')); m.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); m.update(calc_edges=True)
o=bpy.data.objects.new('t',m); sc.collection.objects.link(o)
mt=bpy.data.materials.new('r'); mt.use_nodes=True; b=next(n for n in mt.node_tree.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value=(.42,.42,.42,1); b.inputs['Roughness'].default_value=.5; b.inputs['Specular IOR Level'].default_value=.45; m.materials.append(mt)
from mathutils import Vector
l=bpy.data.lights.new('l','SUN'); l.energy=3.1; l.angle=math.radians(14); lo=bpy.data.objects.new('l',l); lo.rotation_euler=(-Vector((-5,6,6.4))).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(lo)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=.42
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=max(y1-y0,x1-x0); cam.clip_end=2000; co=bpy.data.objects.new('c',cam); co.location=((x0+x1)/2,-(y0+y1)/2,500); sc.collection.objects.link(co); sc.camera=co
sc.render.engine='CYCLES'; sc.cycles.samples=56; sc.cycles.use_denoising=False; sc.view_settings.view_transform='Standard'
p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
for d in p.devices: d.use=True
sc.cycles.device='GPU'; sc.render.resolution_x=nx; sc.render.resolution_y=ny
sc.render.image_settings.file_format='PNG'; sc.render.filepath=f'{D}/{name}-licht.png'; bpy.ops.render.render(write_still=True)
