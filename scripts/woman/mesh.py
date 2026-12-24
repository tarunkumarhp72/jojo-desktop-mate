"""Woman_01 for real-time use: a lighter mesh that keeps its detail where people look, with new
texture maps baked from the full model. The old way simply cut the mesh to 2.5%, which tore the
texture along its seams.

  blender -b --factory-startup -P scripts/woman/mesh.py -- "<folder with Woman_01.fbx and .fbm.zip>" <work dir>
"""
import bpy,math,sys,zipfile,os
S=sys.argv[-1]; D=sys.argv[-2].rstrip('/')+'/'
with zipfile.ZipFile(D+'Woman_01.fbm.zip') as z: z.extractall(S)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=D+'Woman_01.fbx')
o=bpy.data.objects['Woman_01']; o.rotation_euler=(math.radians(90),0,math.radians(-90)); bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
import numpy as np
me=o.data; n=len(me.vertices); P=np.empty(n*3,'f'); me.vertices.foreach_get('co',P); P=P.reshape(-1,3); h=np.ptp(P[:,2]); f=1.66/h; c=(P.min(0)+P.max(0))/2; P=(P-[c[0],c[1],P[:,2].min()])*f; me.vertices.foreach_set('co',P.astype('f').ravel()); me.update()
print('HI verts',n,'polys',len(me.polygons),'uv',[u.name for u in me.uv_layers],'loose parts?')
m=bpy.data.materials.new('hi'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
for fn,sock,cs in (('basecolor','Base Color','sRGB'),('roughness','Roughness','Non-Color')):
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f'{S}/Woman_01.fbm/Woman_01_{fn}.jpg'); t.image.colorspace_settings.name=cs; print(fn,tuple(t.image.size)); nt.links.new(t.outputs['Color'],b.inputs[sock])
t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f'{S}/Woman_01.fbm/Woman_01_normal.jpg'); t.image.colorspace_settings.name='Non-Color'; nm=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs['Color'],nm.inputs['Color']); nt.links.new(nm.outputs['Normal'],b.inputs['Normal'])
me.materials.clear(); me.materials.append(m)
bpy.ops.wm.save_as_mainfile(filepath=S+'/hi.blend')

# ---- lighter mesh
import bpy,sys,numpy as np,time
S=sys.argv[-1]; bpy.ops.wm.open_mainfile(filepath=S+'/hi.blend'); t=time.time()
hi=bpy.data.objects['Woman_01']; low=hi.copy(); low.data=hi.data.copy(); low.name='low'; bpy.context.scene.collection.objects.link(low)
for o in bpy.data.objects: o.select_set(o is low)
bpy.context.view_layer.objects.active=low
me=low.data; n=len(me.vertices); P=np.empty(n*3,'f'); me.vertices.foreach_get('co',P); P=P.reshape(-1,3); x,y,z=P.T
w=np.full(n,.0); 
def ss(a,b,v): u=np.clip((v-a)/(b-a),0,1); return u*u*(3-2*u)
# keep more where people look: the face, then hands
front=ss(.02,-.03,y)*ss(1.385,1.41,z)*ss(1.585,1.56,z)*ss(.085,.07,abs(x)); hands=ss(.54,.56,abs(x)); head=ss(1.37,1.42,z)

def region(P):
    x,y,z=P.T
    face=(y<.0)&(z>1.395)&(z<1.575)&(abs(x)<.08); hand=abs(x)>.548; hair=(z>1.38)&~face
    return np.where(face,1,np.where(hand,2,np.where(hair,3,0)))
def co(): 
    me=low.data; Q=np.empty(len(me.vertices)*3,'f'); me.vertices.foreach_get('co',Q); return Q.reshape(-1,3)
# one part of the body at a time, so each keeps the detail it needs
for r,goal in ((0,12500),(3,3300),(2,3600),(1,6500)):
    for k in range(4):
        R=region(co()); have=(R==r).sum(); 
        if have<goal*1.06: break
        low.vertex_groups.clear(); g=low.vertex_groups.new(name='k'); g.add(np.nonzero(R==r)[0].tolist(),1.,'REPLACE')
        d=low.modifiers.new('d','DECIMATE'); d.ratio=max(.001,1-(have-goal)/len(R)); d.vertex_group='k'; d.vertex_group_factor=1000; d.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier='d'); print('LOW',r,k,have,'->',np.bincount(region(co())))
me=low.data
Q=np.empty(len(me.vertices)*3,'f'); me.vertices.foreach_get('co',Q); Q=Q.reshape(-1,3); print('LOW verts',len(Q),'tris',len(me.polygons),'face',((Q[:,2]>1.4)&(Q[:,2]<1.57)&(abs(Q[:,0])<.075)&(Q[:,1]<-.02)).sum(),'hands',(abs(Q[:,0])>.55).sum(),'head',(Q[:,2]>1.38).sum(),round(time.time()-t),'s')
bpy.ops.wm.save_as_mainfile(filepath=S+'/low.blend')

# ---- texture maps
import bpy,sys,math,numpy as np,time
S=sys.argv[-1]; bpy.ops.wm.open_mainfile(filepath=S+'/low.blend'); t0=time.time(); sc=bpy.context.scene
hi=bpy.data.objects['Woman_01']; low=bpy.data.objects['low']
for o in bpy.data.objects: o.select_set(o is low)
bpy.context.view_layer.objects.active=low; me=low.data; low.vertex_groups.clear()
while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
me.uv_layers.new(name='UVMap'); me.shade_smooth()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(72),island_margin=0,area_weight=.2,correct_aspect=False,scale_to_bounds=False)
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
# bigger on the map: face most, then hair and hands
uv=np.empty(len(me.loops)*2,'f'); me.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2)
vi=np.empty(len(me.loops),'i'); me.loops.foreach_get('vertex_index',vi); P=np.empty(len(me.vertices)*3,'f'); me.vertices.foreach_get('co',P); P=P.reshape(-1,3)
# islands: loops joined through equal vertex+uv
key={}; par=list(range(len(vi)))
def f(a):
    while par[a]!=a: par[a]=par[par[a]]; a=par[a]
    return a
for i,(v,q) in enumerate(zip(vi.tolist(),np.round(uv,5).tolist())):
    k=(v,q[0],q[1]); 
    if k in key: par[f(i)]=f(key[k])
    else: key[k]=i
for p in me.polygons:
    l=list(p.loop_indices); par[f(l[1])]=f(l[0]); par[f(l[2])]=f(l[0])
root=np.array([f(i) for i in range(len(vi))]); u,inv=np.unique(root,return_inverse=True); print('BAKE islands',len(u))
C=P[vi]; face=(C[:,1]<.0)&(C[:,2]>1.395)&(C[:,2]<1.575)&(abs(C[:,0])<.08); hand=abs(C[:,0])>.55; head=C[:,2]>1.38
for i in range(len(u)):
    m=inv==i; s=2.5 if face[m].mean()>.6 else 1.35 if hand[m].mean()>.6 else 1.3 if head[m].mean()>.6 else 1.
    if s!=1: c=uv[m].mean(0); uv[m]=c+(uv[m]-c)*s
me.uv_layers[0].data.foreach_set('uv',uv.ravel()); me.update()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=.0016); bpy.ops.object.mode_set(mode='OBJECT'); print('BAKE uv',round(time.time()-t0),'s')
m=bpy.data.materials.new('low'); m.use_nodes=True; nt=m.node_tree; me.materials.clear(); me.materials.append(m)
for p in me.polygons: p.material_index=0
sc.render.engine='CYCLES'; sc.cycles.samples=1; sc.cycles.device='CPU'
b=sc.render.bake; b.use_selected_to_active=True; b.cage_extrusion=.006; b.max_ray_distance=.012; b.margin=10; b.margin_type='EXTEND'; b.use_pass_direct=False; b.use_pass_indirect=False; b.use_pass_color=True
hi.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active=low
for name,kind,cs,size in (('color','DIFFUSE','sRGB',4096),('normal','NORMAL','Non-Color',2048),('rough','ROUGHNESS','Non-Color',1024)):
    im=bpy.data.images.new(name,size,size,alpha=False); im.colorspace_settings.name=cs; n=nt.nodes.new('ShaderNodeTexImage'); n.image=im; nt.nodes.active=n
    bpy.ops.object.bake(type=kind); im.filepath_raw=f'{S}/{name}.png'; im.file_format='PNG'; im.save(); print('BAKE',name,round(time.time()-t0),'s')
bpy.ops.wm.save_as_mainfile(filepath=S+'/baked.blend')
# geometry for the rest of the work
me.calc_loop_triangles(); cn=np.empty(len(me.loops)*3,'f'); me.corner_normals.foreach_get('vector',cn)
np.savez(S+'/low.npz',co=P,vi=vi.reshape(-1,3),uv=np.array([d.uv[:] for d in me.uv_layers[0].data],'f'),n=cn.reshape(-1,3)); print('BAKE done')
