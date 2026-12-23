import bpy, math, random, numpy as np
from mathutils import Vector, Matrix
def reset(seed=1):
    bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(seed); np.random.seed(seed)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.use_denoising=True
    try: s.cycles.denoiser='OPENIMAGEDENOISE'
    except Exception as e: print(e)
    s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=.03; s.cycles.max_bounces=6; s.cycles.transparent_max_bounces=6
    s.view_settings.view_transform='AgX'; return s
def mat(name,col,rough=.7,metal=0,noise=None,bump=0,scale=20,col2=None,trans=0,coat=0,detail=6):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if coat: b.inputs['Coat Weight'].default_value=coat
    if col2 or bump:
        tc=nt.nodes.new('ShaderNodeTexCoord'); n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Detail'].default_value=detail
        mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=scale if hasattr(scale,'__len__') else (scale,)*3
        n.inputs['Scale'].default_value=1
        nt.links.new(tc.outputs['Object'],mp.inputs[0]); nt.links.new(mp.outputs[0],n.inputs['Vector'])
        if col2:
            r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.32; r.color_ramp.elements[1].position=.68
            r.color_ramp.elements[0].color=(*col,1); r.color_ramp.elements[1].color=(*col2,1)
            nt.links.new(n.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color'])
        if bump:
            bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.02
            nt.links.new(n.outputs[0],bp.inputs['Height']); nt.links.new(bp.outputs[0],b.inputs['Normal'])
    return m
def leafmat(name,c1,c2,rough=.55):
    """leaf: per-face-island colour variation + translucency"""
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear()
    o=nt.nodes.new('ShaderNodeOutputMaterial'); g=nt.nodes.new('ShaderNodeNewGeometry'); r=nt.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].color=(*c1,1); r.color_ramp.elements[1].color=(*c2,1)
    nt.links.new(g.outputs['Random Per Island'],r.inputs[0])
    d=nt.nodes.new('ShaderNodeBsdfPrincipled'); d.inputs['Roughness'].default_value=rough
    t=nt.nodes.new('ShaderNodeBsdfTranslucent'); mx=nt.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value=.35
    nt.links.new(r.outputs[0],d.inputs['Base Color']); nt.links.new(r.outputs[0],t.inputs['Color'])
    nt.links.new(d.outputs[0],mx.inputs[1]); nt.links.new(t.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],o.inputs[0]); return m
def link(ob,m=None):
    bpy.context.scene.collection.objects.link(ob)
    if m: ob.data.materials.append(m)
    return ob
def meshobj(name,v,f,m=None,smooth=False):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(map(float,x)) for x in v],[],[tuple(int(i) for i in q) for q in f]); me.update()
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return link(bpy.data.objects.new(name,me),m)
def quads(name,V,m,smooth=False):
    """V: (n,4,3) separate quads, or (n,k,4,3)"""
    V=np.asarray(V,dtype=np.float32).reshape(-1,3); n=len(V)//4
    me=bpy.data.meshes.new(name); me.vertices.add(n*4); me.vertices.foreach_set('co',V.ravel())
    me.loops.add(n*4); me.loops.foreach_set('vertex_index',np.arange(n*4)); me.polygons.add(n); me.polygons.foreach_set('loop_start',np.arange(n)*4)
    me.update(); me.validate(); return link(bpy.data.objects.new(name,me),m)
def strips(name,P,W,m):
    """P: (n,k,3) spine points, W: (n,k,3) half-width vectors -> connected strips"""
    n,k,_=P.shape; V=np.stack([P-W,P+W],2).reshape(-1,3); idx=np.arange(n*k*2).reshape(n,k,2)
    F=np.stack([idx[:,:-1,0],idx[:,:-1,1],idx[:,1:,1],idx[:,1:,0]],-1).reshape(-1,4)
    me=bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.astype(np.float32).ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(len(F))*4)
    me.polygons.foreach_set('use_smooth',[True]*len(F)); me.update(); return link(bpy.data.objects.new(name,me),m)
def box(x0,x1,y0,y1,z0,z1,m,bev=.006,jit=0,seg=2):
    c=Vector(((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)); hx,hy,hz=(x1-x0)/2,(y1-y0)/2,(z1-z0)/2
    v=[(sx*hx,sy*hy,sz*hz) for sx in(-1,1) for sy in(-1,1) for sz in(-1,1)]
    ob=meshobj('box',v,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],m); ob.location=c
    if bev:
        b=ob.modifiers.new('b','BEVEL'); b.width=min(bev,hx*.8,hy*.8,hz*.8); b.segments=seg
    if jit: ob.rotation_euler=(random.gauss(0,jit),random.gauss(0,jit),random.gauss(0,jit))
    return ob
def lathe(profile,m,n=48,loc=(0,0,0),axis='Z',smooth=True):
    v=[];f=[];k=len(profile)
    for i in range(n):
        a=2*math.pi*i/n
        for r,z in profile: v.append((r*math.cos(a),r*math.sin(a),z))
    for i in range(n):
        for j in range(k-1):
            a,b=i*k+j,((i+1)%n)*k+j; f.append((a,b,b+1,a+1))
    ob=meshobj('lathe',v,f,m,smooth); ob.location=loc
    if axis=='X': ob.rotation_euler=(0,math.pi/2,0)
    if axis=='Y': ob.rotation_euler=(-math.pi/2,0,0)
    if smooth:
        with bpy.context.temp_override(object=ob,active_object=ob,selected_objects=[ob],selected_editable_objects=[ob]):
            try: bpy.ops.object.shade_smooth_by_angle(angle=.6)
            except Exception as e: print('sm',e)
    return ob
def tube(pts,r,m,bev=8,cyc=False,res=12):
    c=bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=bev; c.resolution_u=res; c.use_fill_caps=True
    s=c.splines.new('POLY'); s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts): p.co=(*q[:3],1); p.radius=q[3] if len(q)>3 else 1
    s.use_smooth=True; return link(bpy.data.objects.new('t',c),m)
def sun(rot,strength=4,angle=.01,col=(1,.93,.82)):
    l=bpy.data.lights.new('s','SUN'); l.energy=strength; l.angle=angle; l.color=col; o=link(bpy.data.objects.new('s',l)); o.rotation_euler=rot; return o
def area(loc,target,size,power,col=(1,1,1)):
    l=bpy.data.lights.new('a','AREA'); l.energy=power; l.size=size; l.color=col; o=link(bpy.data.objects.new('a',l)); o.location=loc
    o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def world(col,strength=1):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; b=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND')
    b.inputs[0].default_value=(*col,1); b.inputs[1].default_value=strength
def cam(loc,target,lens=35,fstop=None,focus=None,shift=(0,0)):
    c=bpy.data.cameras.new('c'); c.lens=lens; c.shift_x,c.shift_y=shift; o=link(bpy.data.objects.new('c',c)); o.location=loc
    o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=o
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=(Vector(focus or target)-Vector(loc)).length
    return o
def render(path,w,h,samples=64,exposure=0,look='AgX - Medium High Contrast'):
    s=bpy.context.scene; s.render.resolution_x=w; s.render.resolution_y=h; s.cycles.samples=samples; s.view_settings.exposure=exposure
    try: s.view_settings.look=look
    except Exception as e: print(e)
    s.render.image_settings.file_format='PNG'; s.render.image_settings.compression=15; s.render.filepath=path; bpy.ops.render.render(write_still=True)
