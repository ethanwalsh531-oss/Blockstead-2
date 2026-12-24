# Blockstead street: a plaster scale model whose two finished shopfronts are the example sites.
# python street.py <day|night> <wide|phone> <width> <samples> <out.png>
import bpy, sys, math, random, os
from mathutils import Vector
mode, shot, W, samples, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), os.path.abspath(sys.argv[5])
night = mode == 'night'
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
rnd = random.Random(4)

def mat(name, col, rough=.9, emit=None, strength=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = .25
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = strength
    return m
plaster = mat('plaster', (.80 if night else .74,)*3)
base = mat('base', (.80,)*3, .55 if night else .9)
glass = mat('glass', (.60,)*3, .5) if night else mat('glass', (.36,)*3, .35)
joint = mat('joint', (.5,)*3)
lit = mat('lit', (.8,)*3, .9, (1, 1, 1), .85)
dim = mat('dim', (.8,)*3, .9, (1, 1, 1), .16)
shop = mat('shop', (.85,)*3, .9, (1, 1, 1), 1.0)
bulb = mat('bulb', (.9,)*3, .9, (1, 1, 1), 9)

def interior():
    m = bpy.data.materials.new('int'); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']
    g = n.nodes.new('ShaderNodeNewGeometry'); s_ = n.nodes.new('ShaderNodeSeparateXYZ'); q = n.nodes.new('ShaderNodeMapRange')
    n.links.new(g.outputs['Position'], s_.inputs[0]); n.links.new(s_.outputs['Z'], q.inputs['Value'])
    for k, v in zip(('From Min', 'From Max', 'To Min', 'To Max'), (.5, 3.6, .22, .95)): q.inputs[k].default_value = v
    n.links.new(q.outputs['Result'], b.inputs['Emission Strength']); b.inputs['Emission Color'].default_value = (1, 1, 1, 1); b.inputs['Base Color'].default_value = (.1, .1, .1, 1)
    return m
inside = interior(); shade = mat('shade', (.12,)*3)
def picture(name, file):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']
    t = n.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(HERE + file); t.extension = 'EXTEND'; t.interpolation = 'Cubic'
    n.links.new(t.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = .86 if night else .97
    b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
    return m

def box(x0, x1, y0, y1, z0, z1, m=plaster, bevel=.025):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    me = bpy.data.meshes.new('b'); me.from_pydata(v, [], f); me.materials.append(m); me.update()
    o = bpy.data.objects.new('b', me); S.collection.objects.link(o)
    if bevel:
        k = o.modifiers.new('bv', 'BEVEL'); k.width = bevel; k.segments = 2
    return o
def poly(verts, faces, m=plaster):
    me = bpy.data.meshes.new('p'); me.from_pydata(verts, [], faces); me.materials.append(m); me.update()
    o = bpy.data.objects.new('p', me); S.collection.objects.link(o)
    return o
def cyl(x, y, z0, z1, r, m=plaster, r2=None, n=24):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=z1-z0, location=(x, y, (z0+z1)/2))
    o = bpy.context.object; o.data.materials.append(m); return o
def ball(x, y, z, r, m=plaster, rough=0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5 if rough else 4, radius=r, location=(x, y, z)); o = bpy.context.object
    o.data.materials.append(m); bpy.ops.object.shade_smooth()
    if rough:
        t = bpy.data.textures.new('t', 'VORONOI'); t.noise_scale = .34; k = o.modifiers.new('d', 'DISPLACE'); k.texture = t; k.strength = rough; k.mid_level = .4
    return o

# The front plane of every building is y=0; the street is toward negative y.
D = 9
def cornice(x0, x1, z, kind=0):
    for out_, h in ([(.12, .16), (.24, .14), (.40, .20)] if kind == 0 else [(.10, .28), (.30, .16)]):
        box(x0, x1, -out_, .4, z, z+h); z += h
    if kind == 0:
        n = max(6, round((x1-x0)/.62))
        for i in range(n):
            c = x0 + (i+.5)*(x1-x0)/n; box(c-.09, c+.09, -.34, 0, z-.86, z-.34)
    return z
def window(cx, z, w, h, style=0):
    m = rnd.choice([lit, dim, dim, glass]) if night else glass
    box(cx-w/2, cx+w/2, .16, .22, z, z+h, m, 0)
    f = .07
    for a, b, c, d in [(cx-w/2, cx-w/2+f, z, z+h), (cx+w/2-f, cx+w/2, z, z+h), (cx-w/2, cx+w/2, z, z+f), (cx-w/2, cx+w/2, z+h-f, z+h), (cx-w/2, cx+w/2, z+h*.5-f/2, z+h*.5+f/2)] + ([(cx-f/3, cx+f/3, z, z+h)] if style else []):
        box(a, b, .06 if d-c > .2 else .065, .18 if d-c > .2 else .175, c, d, plaster, 0)
    box(cx-w/2-.14, cx+w/2+.14, -.16, .1, z-.14, z)
    box(cx-w/2-.12, cx+w/2+.12, -.10, .1, z+h, z+h+.22)
def wall(x0, x1, z0, z1, holes):
    """A front wall made of strips around rows of window openings."""
    rows = {}
    for cx, z, w, h in holes: rows.setdefault((z, h), []).append((cx, w))
    z = z0
    for (rz, rh) in sorted(rows):
        box(x0, x1, 0, .3, z, rz, plaster, 0)
        x = x0
        for cx, w in sorted(rows[(rz, rh)]):
            box(x, cx-w/2, 0, .3, rz, rz+rh, plaster, 0); x = cx+w/2
        box(x, x1, 0, .3, rz, rz+rh, plaster, 0); z = rz+rh
    box(x0, x1, 0, .3, z, z1, plaster, 0)
def shopfront(x0, x1, h=3.5, door=.72):
    """Glazed ground floor: stall riser, mullions, transom, recessed door."""
    box(x0, x1, .30, .36, 0, h, inside if night else glass, 0)
    if night:
        q = random.Random(int(x0*10))
        for z in (1.25, 1.85):
            box(x0+.2, x1-.2, .285, .30, z, z+.035, shade, 0); x = x0+.25
            while x < x1-.5:
                w_ = .08+.16*q.random(); 
                if q.random() < .72: box(x, x+w_, .285, .30, z+.035, z+.12+.26*q.random(), shade, 0)
                x += w_+.05+.08*q.random()
    dw = 1.15; dx = x0+(x1-x0)*door
    for a, b in [(x0, dx-dw/2), (dx+dw/2, x1)]:
        if b-a < .3: continue
        box(a, b, 0, .3, .15, .72)
        n = max(1, round((b-a)/1.15))
        for i in range(n+1):
            c = a+(b-a)*i/n; box(c-.045, c+.045, .08, .3, .72, h, plaster, .008)
        box(a, b, .08, .3, 2.75, 2.84, plaster, .008)
    for c in (dx-dw/2, dx+dw/2): box(c-.06, c+.06, .05, .34, .15, h, plaster, .01)
    box(dx-dw/2, dx+dw/2, .22, .31, .15, .95); box(dx-dw/2, dx+dw/2, .2, .32, 2.45, 2.58)
    box(dx-dw/2+.02, dx-dw/2+.14, .22, .31, .95, 2.45); box(dx+dw/2-.14, dx+dw/2-.02, .22, .31, .95, 2.45)
def awning(x0, x1, z=3.35, out_=1.35, drop=.75):
    n = max(6, round((x1-x0)/.42)); t = .05
    v = [(x0,-.02,z+drop),(x1,-.02,z+drop),(x1,-out_,z),(x0,-out_,z),(x0,-.02,z+drop-t),(x1,-.02,z+drop-t),(x1,-out_,z-t),(x0,-out_,z-t)]
    poly(v, [(0,1,2,3),(7,6,5,4),(0,3,7,4),(1,5,6,2),(0,4,5,1),(3,2,6,7)])
    for i in range(n):
        a = x0+(x1-x0)*i/n; b = x0+(x1-x0)*(i+1)/n; r = (b-a)/2
        pts = [(a,-out_-.006,z),(b,-out_-.006,z)]+[((a+b)/2+r*math.cos(q),-out_-.006,z-.16-r*.8*math.sin(q)) for q in [math.pi*k/10 for k in range(11)]]
        poly(pts, [tuple(range(len(pts)))])
def bldg(x0, x1, h): box(x0+.02, x1-.02, .36, D, 0, h-.1, plaster, 0)
def pilasters(x0, x1, h, w=.34, d=.14):
    for a in (x0, x1-w): box(a, a+w, -d, .3, .15, h); box(a-.05, a+w+.05, -d-.05, .3, .15, .55)

def site_front(x0, x1, pic, aspect, top):
    """The whole front is the site, set into a deep plaster frame."""
    f = .36; pw = x1-x0-2*f; ph = pw/aspect; z0 = .55; y = .12
    bldg(x0, x1, z0+ph+f)
    me = poly([(x0+f, y, z0), (x1-f, y, z0), (x1-f, y, z0+ph), (x0+f, y, z0+ph)], [(0,1,2,3)], pic)
    uv = me.data.uv_layers.new(name='uv')
    for l, c in zip(uv.data, [(0,0),(1,0),(1,1),(0,1)]): l.uv = c
    H = z0+ph+f
    box(x0, x0+f, -.10, .4, .1, H-f+.01); box(x1-f, x1, -.10, .4, .1, H-f+.01); box(x0, x1, -.13, .41, H-f, H+.01); box(x0, x1, -.16, .42, 0, z0)
    box(x0+f-.02, x1-f+.02, -.28, .2, z0-.12, z0)
    z = cornice(x0, x1, H, top); box(x0+.1, x1-.1, .1, .5, z, z+.7); box(x0, x1, 0, .6, z+.7, z+.86)

def tree(x, y, h=4.6, r=1.25, seed=0):
    q = random.Random(seed); cyl(x, y, .1, h, .07, plaster, .045)
    box(x-.55, x+.55, y-.55, y+.55, .14, .17, plaster, .01)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=(0, 0, -50)); leaf = bpy.context.object; leaf.data.materials.append(plaster); bpy.ops.object.shade_smooth()
    lobes = [(0, 0, 0, 1)] + [(math.cos(k*1.26+seed)*.42, math.sin(k*1.26+seed)*.42, (q.random()-.35)*.75, .66) for k in range(5)]
    for i in range(1500):
        lx, ly, lz, lr = lobes[i % len(lobes)]; v = Vector((q.gauss(0,1), q.gauss(0,1), q.gauss(0,1))).normalized()*lr*(.86+.16*q.random())
        o = bpy.data.objects.new('leaf', leaf.data); o.location = (x+(lx+v.x)*r, y+(ly+v.y)*r, h+(lz+v.z)*r); o.scale = [(.07+.07*q.random())]*3; S.collection.objects.link(o)
def lamp(x, y):
    cyl(x, y, .12, .5, .13, plaster, .08); cyl(x, y, .5, 3.9, .045); ball(x, y, 4.08, .2, bulb if night else plaster)
    if night:
        l = bpy.data.lights.new('l', 'POINT'); l.energy = 130; l.shadow_soft_size = .2; o = bpy.data.objects.new('l', l); o.location = (x, y-.25, 4.08); S.collection.objects.link(o)
def bench(x, y):
    for i in range(4): box(x-.85, x+.85, y-.42+i*.12, y-.33+i*.12, .56, .61, plaster, .01)
    for i in range(3): box(x-.85, x+.85, y+.08, y+.13, .74+i*.14, .84+i*.14, plaster, .01)
    for c in (x-.65, x+.65): box(c-.04, c+.04, y-.38, y+.1, .12, .56, plaster, .01); box(c-.04, c+.04, y+.05, y+.1, .5, 1.1, plaster, .01)
def planter(x, y, r=.42):
    box(x-r, x+r, y-r, y+r, .12, .75); ball(x, y, 1.12, r*1.08)
def board(x, y):
    for s in (-1, 1): poly([(x-.36, y+s*.28, .13), (x+.36, y+s*.28, .13), (x+.36, y+s*.03, 1.15), (x-.36, y+s*.03, 1.15)], [(0,1,2,3)])

face = mat('face', (.8,)*3, .9, (1, 1, 1), .86) if night else plaster
def row_house(x0, x1, h, floors, cols, awn=False, door=.72, kind=0, style=0, ground=4.35, wh=1.75, ww=1.0, sign=False):
    bldg(x0, x1, h); holes = []; gap = (x1-x0)/cols; fh = (h-ground-.7)/floors
    for f in range(floors):
        for c in range(cols): holes.append((x0+gap*(c+.5), ground+.75+f*fh, ww, wh))
    wall(x0, x1, ground, h, holes)
    for a in holes: window(*a, style=style)
    pilasters(x0, x1, ground-.5)
    shopfront(x0+.34, x1-.34, 3.55, door)
    if sign:                                                               # the empty shop: a wide blank sign over the awning
        box(x0, x1, -.12, .3, 3.55, 4.2); box(x0, x1, -.22, .3, 4.2, 4.3); box(x0+.02, x1-.02, -.1, .32, 3.5, 5.5); box(x0+.16, x1-.16, -.2, .3, 4.38, 5.28, face);  box(x0, x1, -.34, .3, 5.36, 5.52)
    else:
        box(x0, x1, -.12, .3, 3.55, 4.2); box(x0, x1, -.30, .3, 4.2, 4.35)
    if awn: awning(x0+.3, x1-.3)
    z = cornice(x0, x1, h, kind); box(x0+.05, x1-.05, 0, .5, z, z+.35)

# ---- The street, left to right -------------------------------------------------
FL, PP = picture('fl', 'street-fieldline.png'), picture('pp', 'street-porch.png')
row_house(-27.6, -21.4, 10.6, 2, 3, False, .3, 1)
row_house(-21.4, -15.6, 8.9, 1, 3, True, .7, 0, 1)
row_house(-15.6, -10.6, 11.9, 2, 2, True, .28, 0, 0, ww=1.25, wh=1.95)
site_front(-10.6, 1.2, FL, 1000/700, 0)
row_house(1.2, 6.6, 12.6, 2, 3, True, .5, 1, 1, ground=5.45, wh=1.85, ww=.95, sign=True)
site_front(6.6, 13.0, PP, 560/722, 1)
row_house(13.0, 18.4, 9.4, 1, 2, False, .7, 0, 1, ww=1.5, wh=1.8)
row_house(18.4, 24.4, 11.4, 2, 3, True, .3, 1, 0)
row_house(24.4, 31, 9.6, 1, 3, False, .5, 0, 0)

box(-60, 60, -4.6, .5, -.02, .13, base, .03)
for i in range(-34, 34): box(i*1.6-.006, i*1.6+.006, -4.6, 0, .1305, .1315, joint, 0)
if shot == 'wide':
    tree(-13.4, -3.2, 4.9, 1.35, 3); tree(15.8, -3.2, 4.7, 1.3, 8); tree(-23.5, -3.2, 5, 1.35, 5); tree(26, -3.2, 5, 1.35, 6)
lamp(1.2, -3.7)
lamp(-11.0, -3.7); lamp(14.0, -3.7); lamp(-20.5, -3.7)
bench(-17.6, -2.6); planter(2.05, -.75); planter(5.75, -.75); board(-14.2, -2.7); planter(-15.0, -.75); planter(13.6, -.75, .36)

# ---- Light, ground, camera -----------------------------------------------------
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = .006 if night else .36
g = box(-90, 90, -70, 30, -.6, -.02, mat('road', (.10,)*3, .32) if night else plaster, 0)
if not night: g.is_shadow_catcher = True
s = bpy.data.lights.new('sun', 'SUN'); s.energy = .035 if night else 3.1; s.angle = .2 if night else math.radians(1.6); o = bpy.data.objects.new('sun', s)
o.rotation_euler = Vector((.74, .74, -.80)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o)

if night:
    a = bpy.data.lights.new('sign', 'AREA'); a.shape = 'RECTANGLE'; a.size = 4.6; a.size_y = .1; a.energy = 9; ao = bpy.data.objects.new('sign', a)
    ao.location = (3.9, -1.0, 5.75); ao.rotation_euler = Vector((0, .75, -.75)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(ao)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co
cam.sensor_width = 36; cam.sensor_fit = 'HORIZONTAL'
cx, cz, span, aspect, up = (1.2, 5.2, 36.0, 2.12, 1.6) if shot == 'wide' else (3.9, 4.25, 7.5, .8, 1.2) if shot == 'shop' else (6.9, 5.35, 14.6, .98, 1.4)
dist = 74; cam.lens = 36*dist/span; cam.clip_end = 400
co.location = (cx, -dist, cz+up); co.rotation_euler = (math.radians(90), 0, 0)      # stays level, so walls stay upright
cam.shift_y = -up/span
S.render.resolution_x = W; S.render.resolution_y = round(W/aspect); S.render.resolution_percentage = 100
S.render.engine = 'CYCLES'; c = S.cycles; c.device = 'CPU'; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 6; c.diffuse_bounces = 4
S.view_settings.view_transform = 'Standard'; S.render.film_transparent = True
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.filepath = out
bpy.ops.render.render(write_still=True)
