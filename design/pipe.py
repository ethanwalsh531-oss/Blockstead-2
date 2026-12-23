import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
W,H,S,out=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]; view=sys.argv[5] if len(sys.argv)>5 else 'main'
# units: 1 = 1 inch * .1
reset(3)
cop=mat('cu',(.78,.36,.20),.26,1,bump=.04,scale=3,col2=(.60,.25,.13)); cop2=mat('cu2',(.70,.31,.17),.33,1,bump=.05,scale=5,col2=(.50,.21,.12))
sol=mat('solder',(.62,.60,.57),.38,1,bump=.3,scale=40)
brass=mat('brass',(.72,.50,.22),.34,1,bump=.10,scale=14,col2=(.60,.40,.17)); steel=mat('steel',(.62,.62,.62),.3,1)
org=mat('grip',(.80,.155,.02),.42,0,bump=.03,scale=30,coat=.25)
paint=mat('paint',(.80,.76,.655),.55,0,bump=1.0,scale=13,col2=(.71,.665,.55),detail=12); mort=mat('mortar',(.70,.655,.55),.8,0,bump=1.0,scale=16,col2=(.60,.55,.45),detail=12)
# painted brick wall, running bond, 8 x 2.25 in + 3/8 joints
bw,bh,j=.8,.225,.04
box(-9,9,.030,.5,-6,6,mort,0)
for r in range(-8,9):
    for c in range(-6,7):
        if abs(c)>3: continue
        x=c*(bw+j)+(r%2)*(bw+j)/2; z=r*(bh+j); d=random.gauss(0,.007)
        b=box(x-bw/2+random.uniform(0,.008),x+bw/2,d,.3+d,z-bh/2,z+bh/2,paint,random.uniform(.012,.02),.005,2)
tex=bpy.data.textures.new('d','CLOUDS'); tex.noise_scale=.11; tex.noise_depth=4
for o in list(bpy.context.scene.objects):
    if o.name.startswith('box') and o.data.materials and o.data.materials[0].name=='paint':
        su=o.modifiers.new('su','SUBSURF'); su.subdivision_type='SIMPLE'; su.levels=0; su.render_levels=4
        d=o.modifiers.new('d','DISPLACE'); d.texture=tex; d.direction='Y'; d.texture_coords='GLOBAL'; d.strength=.017; d.mid_level=.5; o.data.polygons.foreach_set('use_smooth',[True]*6)
R=.044; y=-.20   # 7/8in OD copper, standing off the wall
def pipeZ(x,z0,z1,r=R): return lathe([(0,z0),(r,z0),(r,z1),(0,z1)],cop,64,(x,y,0))
def pipeX(z,x0,x1,r=R): return lathe([(0,x0),(r,x0),(r,x1),(0,x1)],cop,64,(0,y,z),'X')
def cup(c,sgn,axis,L=.10,x=0,z=0):
    """sweat cup: sleeve with a rolled lip, plus a thin solder ring where the pipe enters"""
    p=[(R,0),(R*1.17,0),(R*1.17,sgn*L*.86),(R*1.24,sgn*L*.9),(R*1.24,sgn*L),(R,sgn*L)]
    s=[(R,sgn*L),(R*1.2,sgn*L),(R*1.13,sgn*(L+.006)),(R,sgn*(L+.013))]
    loc=(x,y,c) if axis=='Z' else (c,y,z)
    lathe(p,cop2,64,loc,axis); lathe(s,sol,64,loc,axis)
def valve(x,z,ang=0):
    # forged ball valve: hex end nuts, round body, bonnet + stem + quarter-turn lever
    for sg in(-1,1):
        lathe([(R,sg*.12),(.078,sg*.12),(.082,sg*.126),(.082,sg*.188),(.078,sg*.194),(R*1.25,sg*.194),(R*1.25,sg*.25),(R,sg*.25)],brass,6,(x,y,z),'Z',False)
        lathe([(R,sg*.194),(R*1.32,sg*.194),(R*1.32,sg*.262),(R,sg*.262)],brass,64,(x,y,z)); lathe([(R,sg*.262),(R*1.24,sg*.262),(R*1.1,sg*.272),(R,sg*.274)],sol,64,(x,y,z))
    lathe([(R,-.125),(.070,-.125),(.080,-.095),(.086,-.05),(.087,0),(.086,.05),(.080,.095),(.070,.125),(R,.125)],brass,64,(x,y,z))
    lathe([(0,-.07),(.042,-.07),(.042,-.118),(.036,-.122),(0,-.122)],brass,48,(x,y,z),'Y'); lathe([(0,-.12),(.017,-.12),(.017,-.165),(0,-.165)],brass,32,(x,y,z),'Y')
    # lever in line with pipe = open
    piv=bpy.data.objects.new('p',None); link(piv); piv.location=(x,y-.138,z); piv.rotation_euler=(0,ang,0)
    def par(o): o.parent=piv; return o
    par(box(-.033,.033,-.007,.007,-.045,.10,steel,.006))
    # offset crank then grip
    pr=[(.0,.0,.06),(0,-.004,.10),(0,-.030,.14),(0,-.036,.18),(0,-.036,.22)]
    v=[];f=[]
    for i,p in enumerate(pr):
        for sx,sy in((-.030,-.007),(.030,-.007),(.030,.007),(-.030,.007)): v.append((sx,p[1]+sy,p[2]))
        if i: 
            a=(i-1)*4; f+=[(a+q,a+(q+1)%4,a+4+(q+1)%4,a+4+q) for q in range(4)]
    par(meshobj('crank',v,f,steel))
    g=par(box(-.041,.041,-.054,-.018,.17,.50,org,.016,0,5))
    nut=lathe([(0,.0),(.026,.0),(.026,-.020),(.022,-.023),(0,-.023)],steel,6,(0,0,0),'Y',False); nut.parent=piv; nut.location=(0,-.008,0)
def strap(x,z,axis='Z'):
    n=20; v=[];f=[]; prof=[(-.15,.17),(-.062,.17)]+[(-.052*math.cos(a),-.052*math.sin(a)) for a in np.linspace(0,math.pi,n)]+[(.062,.17),(.15,.17)]
    prof=[(-.15,.165),(-.055,.165)]+[(-.0465*math.cos(a),-.0465*math.sin(a)) for a in np.linspace(0,math.pi,n)]+[(.055,.165),(.15,.165)]
    for px,py in prof:
        for h in(-.032,.032): v.append((x+px,y+py,z+h) if axis=='Z' else (x+h,y+py,z+px))
    f=[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(prof)-1)]
    o=meshobj('strap',v,f,cop2,True); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.006
    for sg in(-.108,.108): lathe([(0,0),(.018,0),(.015,-.008),(0,-.011)],steel,24,(x+sg,y+.16,z) if axis=='Z' else (x,y+.16,z+sg),'Y')
# cold main riser with shutoff, tee above feeding a branch with its own shutoff
X=0
pipeZ(X,-6,6); valve(X,-.28)
T=.62
pipeX(T,0,9); cup(T,1,'Z',.12,X); cup(T,-1,'Z',.12,X); cup(X,1,'X',.13,z=T)
lathe([(R*1.17,-.1),(R*1.17,.1)],cop2,64,(X,y,T)); 
strap(X,-1.02); strap(X,1.22); strap(1.02,T,'X')
# second riser (hot) behind-left, plain with coupling
X2=-.62; pipeZ(X2,-6,6); cup(.18,1,'Z',.10,X2); cup(.18,-1,'Z',.10,X2); strap(X2,-1.02); strap(X2,1.22)
world((.55,.65,.8),.20)
area((-3.6,-2.3,3.3),(0,0,0),.7,250,(1,.88,.72)); area((3.5,-3,.2),(0,0,0),3,28,(.75,.85,1)); area((0,-5,-1),(0,0,0),4,14)
if view=='main': cam((-.95,-3.3,.10),(.16,0,.10),58,2.6,(0,-.3,-.2))
elif view=='wide': cam((-1.25,-3.9,.30),(.42,0,.14),52,4,(0,-.3,-.2))
render(out,W,H,S,exposure=.0)
