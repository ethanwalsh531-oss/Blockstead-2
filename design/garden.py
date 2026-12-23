import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
scene_name,view,W,H,S,out=sys.argv[1],sys.argv[2],*map(int,sys.argv[3:6]),sys.argv[6]
rng=np.random.default_rng(7); reset(7)   # units: metres
up=np.array([0,0,1.])
def unit(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
def leafcards(name,pos,nrm,size,m,aspect=.55,fold=.25):
    """pointed leaf = 2 folded quads sharing the midrib, random heading"""
    n=len(pos); r=unit(rng.normal(size=(n,3))); d=unit(np.cross(nrm,r)); s=np.cross(nrm,d); L=(size*rng.uniform(.7,1.25,n))[:,None]
    a=pos; b=pos+d*L; mid=pos+d*L*.45
    l=mid+s*L*aspect*.5+nrm*L*fold*.4; rr=mid-s*L*aspect*.5+nrm*L*fold*.4
    V=np.stack([a,l,b,rr],1); return quads(name,V,m)
def blades(pos,h,lean,width,m,k=6,name='grass'):
    n=len(pos); t=np.linspace(0,1,k)[None,:,None]; az=rng.uniform(0,2*np.pi,n); d=np.stack([np.cos(az),np.sin(az),np.zeros(n)],1)
    hh=(h*rng.uniform(.65,1.15,n))[:,None,None]; ll=(lean*rng.uniform(.3,1.5,n))[:,None,None]
    P=pos[:,None,:]+up*hh*(t-.28*ll*t**2.4)+d[:,None,:]*hh*ll*t**2
    w=np.cross(d,up)[:,None,:]*width*(1-t**1.6*.92); return strips(name,P,np.broadcast_to(w,P.shape).copy(),m)
def clump(cx,cy,z,r,n,h,lean,width,m):
    a=rng.uniform(0,2*np.pi,n); q=r*np.sqrt(rng.uniform(0,1,n)); return blades(np.stack([cx+q*np.cos(a),cy+q*np.sin(a),np.full(n,z)],1),h,lean,width,m)
def fern(cx,cy,z,m,nf=16,L=.55):
    V=[]
    for i in range(nf):
        a=2*np.pi*i/nf+rng.normal(0,.2); d=np.array([np.cos(a),np.sin(a),0]); l=L*rng.uniform(.75,1.15); arch=rng.uniform(.55,.95)
        t=np.linspace(.08,1,26); sp=np.array([cx,cy,z])+np.outer(t*l*.95,d)+np.outer(l*arch*(1.25*t-1.15*t**2),up); side=np.cross(d,up)
        w=l*.20*np.sin(np.pi*np.clip(t,0,1)**.75)+.012
        for sg in(-1,1):
            tip=sp+side*sg*w[:,None]+d*w[:,None]*.35-up*w[:,None]*.25; dd=np.gradient(sp,axis=0)*.42; mid=sp*.55+tip*.45
            V.append(np.stack([sp,mid+dd,tip,mid-dd],1))
    return quads('fern',np.concatenate(V),m)
def broad(cx,cy,z,m,n=26,L=.32,asp=.62):
    n=int(n*1.5); L=L*.80
    """hosta-like mound: smooth cupped leaf grids with a shallow midrib"""
    nu,nv=14,9; Vs=[]; t=np.linspace(0,1,nu); s=np.linspace(-1,1,nv)
    for i in range(n):
        a=rng.uniform(0,2*np.pi); el=rng.uniform(.25,1.2); l=L*rng.uniform(.65,1.2); d=np.array([np.cos(a),np.sin(a),0]); side=np.cross(d,up)
        base=np.array([cx,cy,z])+d*l*.25*np.cos(el)+up*l*.75*np.sin(el); tw=rng.normal(0,.25)
        sp=base+np.outer(t*l,d*np.cos(el*.5))+np.outer(l*(.45*np.sin(el)*t-.62*t**2),up); w=l*asp*.5*np.sin(np.pi*np.clip(t*.95+.045,0,1)**.70)
        cup=(np.abs(s)**1.4*.32-.05*np.cos(s*9)*.5)
        G=sp[:,None]+side*(w[:,None]*s[None])[...,None]+up*(w[:,None]*(cup+tw*s)[None])[...,None]; Vs.append(G)
    V=np.array(Vs).reshape(-1,3); idx=np.arange(len(V)).reshape(n,nu,nv); F=np.stack([idx[:,:-1,:-1],idx[:,1:,:-1],idx[:,1:,1:],idx[:,:-1,1:]],-1).reshape(-1,4)
    me=bpy.data.meshes.new('hosta'); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.astype(np.float32).ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(len(F))*4); me.polygons.foreach_set('use_smooth',[True]*len(F)); me.update(); return link(bpy.data.objects.new('hosta',me),m)
def tree(cx,cy,z,H,crown,m_bark,m_leaf,stems=3,leaves=26000,lsize=.055,base=.045,clear=.42):
    tips=[]
    def grow(p,d,L,r,depth):
        k=6; pts=[(*p,r)]; q=np.array(p,float); dd=np.array(d,float)
        for i in range(1,k+1):
            dd=unit(dd+rng.normal(0,.09,3)+up*.05); q=q+dd*L/k; pts.append((*q,r*(1-.38*i/k)))
            if depth>=2: tips.append((q.copy(),.55))
            if depth<4 and i>=(4 if depth==0 else 2) and rng.random()<(.9 if depth<3 else .55):
                az=unit(rng.normal(size=3)); nd=unit(dd*.75+unit(np.cross(dd,az))*rng.uniform(.55,.95)+up*.12); grow(q,nd,L*rng.uniform(.5,.68),r*(1-.38*i/k)*.62,depth+1)
        tube([(a,b,c,e/r) for a,b,c,e in pts],r,m_bark,3); tips.append((q.copy(),1))
        if depth<3: grow(q,unit(dd+rng.normal(0,.2,3)),L*.62,r*.6,depth+1)
    for s in range(stems):
        a=2*np.pi*s/stems+.4; o=.10 if stems>1 else 0
        grow((cx+o*np.cos(a),cy+o*np.sin(a),z-.05),unit(np.array([np.cos(a)*(.20 if stems>1 else .02),np.sin(a)*(.20 if stems>1 else .02),1])),H*clear,base*rng.uniform(.8,1.1),0)
    T=np.array([t for t,_ in tips]); T=T[T[:,2]>z+H*.42]
    i=rng.integers(0,len(T),leaves); pos=T[i]+np.clip(rng.normal(0,crown,(leaves,3)),-1.7*crown,1.7*crown)*np.array([1,1,.7])
    return leafcards('leaves',pos,unit(rng.normal(size=(leaves,3))+up*1.1),np.full(leaves,lsize),m_leaf)
def backdrop(y,x0,x1,z0,h,n=52000,s=.13,seed=0):
    """distant tree masses: lumpy leaf clouds"""
    r=np.random.default_rng(abs(seed)); k=int((x1-x0)/.22); X=r.uniform(x0,x1,k); top=.62+.25*np.sin(X*.9+seed)+.13*np.sin(X*2.3+seed*2); C=np.stack([X,y+r.uniform(0,2.0,k),z0+h*top*r.uniform(.15,1,k)],1); R=r.uniform(.35,.95,k)
    i=r.integers(0,k,n); d=unit(r.normal(size=(n,3))); pos=C[i]+d*(R[i]*r.uniform(.75,1.05,n))[:,None]
    leafcards('bd',pos,unit(d+r.normal(size=(n,3))*.6+up*.3),np.full(n,s),ol,.7); 
    for c,q in zip(C,R): lathe([(q*.8*math.sin(t)+1e-4,-q*.8*math.cos(t)) for t in np.linspace(0,math.pi,9)],bgm,14,tuple(c))
def houses(y,x0,x1,z=0,seed=1):
    """rowhouse backs across the alley: context, out of focus of the design"""
    r=np.random.default_rng(seed); x=x0; gl=mat('gl',(.05,.07,.085),.12,.0,coat=1); fr=mat('fr',(.62,.59,.52),.6)
    pal=[(.26,.115,.075),(.46,.41,.33),(.21,.10,.075),(.36,.30,.24),(.30,.15,.10)]
    while x<x1:
        w=r.uniform(4.6,5.6); H=r.uniform(7.2,9.4); c=pal[r.integers(5)]; mm=mat('hs%d'%int(x*10),c,.9,0,bump=.3,scale=4,col2=tuple(np.array(c)*.82)); d=r.uniform(0,.5); yy=y+d
        box(x,x+w,yy,yy+6,z-1,H,mm,0); box(x-.03,x+w+.03,yy-.14,yy+.2,H-.02,H+.22,fr,.02)
        for fl in range(3):
            zz=1.1+fl*2.75; 
            if zz+1.6>H-.3: continue
            for q in(.27,.73):
                cx=x+w*q; ww=.52; box(cx-ww-.07,cx+ww+.07,yy-.06,yy+.05,zz-.07,zz+1.72,fr,.01); box(cx-ww,cx+ww,yy-.075,yy,zz,zz+.80,gl,0); box(cx-ww,cx+ww,yy-.068,yy,zz+.86,zz+1.65,gl,0); box(cx-ww-.13,cx+ww+.13,yy-.14,yy,zz-.15,zz-.06,fr,.01)
        x+=w
def sky():
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; nt=w.node_tree; b=next(n for n in nt.nodes if n.type=='BACKGROUND')
    tc=nt.nodes.new('ShaderNodeTexCoord'); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=(.95,.90,.80,1); r.color_ramp.elements[1].color=(.40,.58,.86,1); r.color_ramp.elements[1].position=.62
    nt.links.new(tc.outputs['Generated'],sp.inputs[0]); nt.links.new(sp.outputs['Z'],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs[0]); b.inputs[1].default_value=.85
def acam(loc,target,lens,shift,**k):
    """architectural camera: level, so verticals stay vertical"""
    t=(target[0],target[1],loc[2]); return cam(loc,t,lens,shift=(0,shift),**k)
def scatter_stones(x0,x1,y0,y1,z,n,s,m,avoid=None):
    """gravel: squashed icosphere-ish stones as one mesh"""
    import bmesh
    bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1); bv=np.array([v.co[:] for v in bm.verts]); bf=np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
    p=np.stack([rng.uniform(x0,x1,n),rng.uniform(y0,y1,n),np.full(n,z)],1)
    if avoid is not None: p=p[~avoid(p[:,0],p[:,1])]; n=len(p)
    sc=(s*rng.uniform(.55,1.35,n))[:,None,None]*rng.uniform([.8,.5,.3],[1.35,.95,.6],(n,3))[:,None,:]; a=rng.uniform(0,2*np.pi,n); c,si=np.cos(a),np.sin(a)
    V=bv[None]*sc*(1+rng.normal(0,.09,(n,len(bv),1))); V=np.stack([V[...,0]*c[:,None]-V[...,1]*si[:,None],V[...,0]*si[:,None]+V[...,1]*c[:,None],V[...,2]],-1)+p[:,None]
    F=(bf[None]+np.arange(n)[:,None,None]*len(bv)).reshape(-1,3); me=bpy.data.meshes.new('grav'); me.vertices.add(n*len(bv)); me.vertices.foreach_set('co',V.astype(np.float32).ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(len(F))*3); me.polygons.foreach_set('use_smooth',[True]*len(F)); me.update()
    return link(bpy.data.objects.new('grav',me),m)
def islandmat(name,c1,c2,rough=.8):
    m=leafmat(name,c1,c2,rough); nt=m.node_tree; [setattr(n.inputs[0],'default_value',0) for n in nt.nodes if n.type=='MIX_SHADER']; return m
def brickwall(p0,p1,h,m,mo,t=.1,z0=0,bw=.2,bh=.0675,j=.011):
    p0,p1=np.array(p0,float),np.array(p1,float); L=np.linalg.norm(p1-p0); d=(p1-p0)/L; nrm=np.array([-d[1],d[0]]); V=[]
    for r in range(int(h/(bh+j))):
        x=-(r%2)*(bw+j)/2
        while x<L:
            a,b=max(x,0),min(x+bw,L); x+=bw+j
            if b-a<.03: continue
            o=rng.normal(0,.0022); z=z0+r*(bh+j); q0,q1=p0+d*a+nrm*(t/2+o),p0+d*b+nrm*(t/2+o); r0,r1=p0+d*a-nrm*(t/2+o),p0+d*b-nrm*(t/2+o)
            c=[(*q0,z),(*q1,z),(*q1,z+bh),(*q0,z+bh),(*r0,z),(*r1,z),(*r1,z+bh),(*r0,z+bh)]
            V.append((c,))
    vs=[];fs=[]
    for (c,) in V:
        i=len(vs); vs+=c; fs+=[(i,i+1,i+2,i+3),(i+5,i+4,i+7,i+6),(i+3,i+2,i+6,i+7),(i+1,i+5,i+6,i+2),(i+4,i,i+3,i+7),(i+4,i+5,i+1,i)]
    meshobj('bricks',vs,fs,m); e=t/2-.007; c=[p0+nrm*e,p1+nrm*e,p1-nrm*e,p0-nrm*e]
    meshobj('mort',[(*q,z0) for q in c]+[(*q,z0+h) for q in c],[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],mo)
# materials
bgm=mat('bgm',(.05,.065,.022),.95)
soil=mat('soil',(.055,.036,.024),.95,0,bump=1,scale=16,col2=(.10,.068,.045))
lime=mat('limestone',(.50,.445,.35),.75,0,bump=.5,scale=5,col2=(.38,.335,.26),detail=11)
grav=islandmat('gravel',(.22,.19,.145),(.50,.44,.35)); grit=mat('grit',(.17,.145,.11),.95,0,bump=1,scale=60,col2=(.34,.30,.23),detail=8); moss=leafmat('moss',(.07,.12,.025),(.15,.21,.05))
brk=islandmat('brick',(.17,.062,.040),(.31,.125,.078),.85); mortar=mat('mort',(.42,.38,.32),.9)
wood=mat('cedar',(.42,.25,.13),.6,0,bump=.25,scale=(3,40,40),col2=(.30,.165,.08)); woodx=mat('oak',(.50,.34,.19),.5,0,bump=.2,scale=(2.2,34,34),col2=(.38,.24,.125))
woodz=mat('cedz',(.40,.24,.13),.65,0,bump=.25,scale=(40,40,3),col2=(.27,.15,.075)); dark=mat('steel',(.03,.03,.03),.45,.6); render_=mat('render',(.70,.665,.59),.85,0,bump=.25,scale=3,col2=(.64,.60,.52),detail=10)
bark=mat('bark',(.24,.19,.15),.85,0,bump=.8,scale=(9,9,3),col2=(.13,.10,.08)); pale=mat('barkp',(.52,.47,.40),.7,0,bump=.5,scale=(8,8,20),col2=(.24,.20,.16)); linen=mat('linen',(.70,.67,.60),.9)
lg=leafmat('leafg',(.10,.17,.025),(.22,.29,.05)); fg=leafmat('ferng',(.055,.13,.02),(.13,.24,.045)); hg=leafmat('hosta',(.06,.13,.045),(.13,.22,.075),.6); gg=leafmat('grassg',(.12,.18,.035),(.27,.31,.09)); gold=leafmat('gold',(.42,.33,.15),(.62,.50,.27)); wht=leafmat('white',(.75,.74,.66),(.85,.84,.78)); ol=leafmat('olive',(.13,.16,.075),(.25,.28,.14)); lawnm=leafmat('lawn',(.09,.17,.025),(.17,.26,.05)); plum=leafmat('plum',(.23,.12,.28),(.40,.25,.45))
def mossy(x0,x1,y0,y1,z,n,s=.022,m=None): leafcards('moss',np.stack([rng.uniform(x0,x1,n),rng.uniform(y0,y1,n),z+rng.uniform(0,.012,n)],1),unit(rng.normal(size=(n,3))*.6+up),np.full(n,s),m or moss,.8)
def lawn(x0,x1,y0,y1,z,n): blades(np.stack([rng.uniform(x0,x1,n),rng.uniform(y0,y1,n),np.full(n,z)],1),.045,.7,.0022,lawnm,3,'lawn')
def flowers(cx,cy,z,r,n,h,m,s=.03):
    a=rng.uniform(0,6.28,n); q=r*np.sqrt(rng.random(n)); hh=h*rng.uniform(.75,1.15,n); P=np.stack([cx+q*np.cos(a),cy+q*np.sin(a),z+hh],1)
    blades(np.stack([P[:,0],P[:,1],np.full(n,z)],1),h,.02,.002,gg,4)
    for _ in range(5): leafcards('fl',P+rng.normal(0,.012,(n,3)),unit(rng.normal(size=(n,3))+up),np.full(n,s),m,.8)
def spikes(cx,cy,z,r,n,h,m):
    a=rng.uniform(0,6.28,n); q=r*np.sqrt(rng.random(n)); hh=h*rng.uniform(.8,1.15,n); P=np.stack([cx+q*np.cos(a),cy+q*np.sin(a),np.full(n,z)],1); lean=np.stack([np.cos(a)*q/r,np.sin(a)*q/r,np.zeros(n)],1)*.22
    k=26; t=rng.uniform(.55,1,(n,k,1)); Q=P[:,None]+(up+lean[:,None])*hh[:,None,None]*t+rng.normal(0,.006,(n,k,3)); leafcards('sp',Q.reshape(-1,3),unit(rng.normal(size=(n*k,3))+up*.5),np.full(n*k,.022),m,.7)
def bench(x0,x1,y0,y1,z,h=.44,slats=4):
    w=(y1-y0-.012*(slats-1))/slats
    for i in range(slats): box(x0,x1,y0+i*(w+.012),y0+i*(w+.012)+w,z+h-.045,z+h,woodx,.005)
    for x in(x0+.22,x1-.22): box(x-.02,x+.02,y0+.03,y1-.03,z+h-.09,z+h-.047,dark,.003); [box(x-.02,x+.02,y-.02,y+.02,z,z+h-.05,dark,.003) for y in(y0+.06,y1-.06)]

if scene_name=='court':
    # 6.4 x 7.6 m walled courtyard. Large slabs, open gravel joints, ferns in shade
    box(-6,6,-4,8,-.3,-.03,soil,0); box(-1.77,1.77,-3.6,7,-.05,-.024,grit,0); scatter_stones(-1.75,1.75,-3.6,7,-.022,52000,.0125,grav); 
    brickwall((-3.2,-3.6),(-3.2,7.2),2.5,brk,mortar); brickwall((3.2,-3.6),(3.2,7.2),2.5,brk,mortar); brickwall((-3.2,7.2),(3.2,7.2),2.5,brk,mortar)
    for a in((-3.27,-3.13,-3.6,7.27),(3.13,3.27,-3.6,7.27)): box(*a,2.5,2.56,lime,.008)
    box(-3.2,3.2,7.1,7.3,2.5,2.56,lime,.008)
    ys=-3.4; i=0
    while ys<6.0:
        d=[.92,.74,1.02,.82][i%4]; off=[.0,.22,-.16,.10][i%4]; box(-1.12+off,1.05+off,ys,ys+d,-.03,.022,mat('sl%d'%i,tuple(np.array((.50,.445,.35))*rng.uniform(.80,1.06)),.75,0,bump=.6,scale=(4,9,5),col2=(.38,.335,.26),detail=11),.009,.002,3); ys+=d+.13; i+=1
    # edging + beds
    for x in(-1.78,1.78): box(x-.012,x+.012,-3.6,7,-.05,.025,dark,.002)
    mossy(-3.15,-1.8,-3.6,7.1,-.02,16000); mossy(1.8,3.15,-3.6,7.1,-.02,16000)
    for x,y in((-2.2,-1.5),(-2.75,-.7),(-2.15,.35),(-2.7,1.3),(-2.2,2.4),(-2.75,3.4),(-2.2,4.4),(-2.7,5.5),(2.25,-1.8),(2.8,-.9),(2.2,.2),(2.75,1.2),(2.2,3.4),(2.75,4.3),(2.25,5.3)): fern(x+rng.normal(0,.06),y,0,fg,int(rng.integers(13,19)),rng.uniform(.46,.66))
    for x,y in((-2.0,-.55),(-2.45,1.0),(-1.98,3.35),(2.05,-.75),(2.35,1.05),(2.0,4.45),(-2.0,5.5),(2.75,2.4),(-2.85,-1.6),(-2.4,-2.9),(2.1,-1.55),(-2.0,2.05),(2.1,2.75)): broad(x,y,0,hg,30,.34)
    for x,y in((-2.0,1.6),(2.0,1.65),(-2.35,-2.3),(2.05,-2.6),(2.85,.3),(-2.9,.2),(-2.5,4.0),(2.5,4.9),(2.9,-2.3),(-2.95,2.6)): clump(x,y,0,.09,260,.42,.75,.0035,gg)
    for x,y in((-2.6,.35),(2.65,-1.7),(2.5,3.2)): flowers(x,y,0,.20,60,.60,wht,.021)
    tree(-2.35,3.0,0,5.0,.28,pale,lg,3,46000,.075,.05); tree(2.5,6.0,0,4.4,.26,pale,lg,3,36000,.07,.045)
    bench(-1.35,1.35,6.3,6.78,0)
    houses(13,-12.4,14,0,4); backdrop(9.5,-7,7,.8,3.6,70000,.12,3)
    sky(); sun((math.radians(38),0,math.radians(-52)),5.2,.012)
    if view=='wide': acam((.45,-5.0,1.5),(-.25,3.2,0),25,-.055)
    elif view=='hero': acam((1.35,-4.0,1.35),(-.8,3.4,0),27,-.03)
    else: cam((-.55,-2.2,.80),(1.85,.35,.12),44,4,(1.7,.2,.15))
elif scene_name=='table':
    # 4.9 m (16 ft) wide rowhouse lot. Planting on one side only.
    box(-6,6,-5,10,-.3,-.03,soil,0); w=2.45
    # pavers: long limestone planks across
    y=-4.6; i=0
    while y<8.6:
        x=-w+[0,.35,.7][i%3]-1.05
        while x<.98:
            a,b=max(x,-w+.03),min(x+1.03,.98); x+=1.04
            if b-a>.05: box(a,b,y,y+.29,-.03,rng.normal(0,.0015),lime,.005,0,2)
        y+=.302; i+=1
    box(.985,1.01,-4.6,8.6,-.05,.03,dark,.002)
    # horizontal slat fence left + back
    for z in np.arange(.06,1.95,.105): box(-w-.03,-w,-4.6,8.62,z,z+.09,mat('f%d'%int(z*100),tuple(np.array((.42,.25,.135))*rng.uniform(.8,1.12)),.65,0,bump=.25,scale=(40,2.2,34),col2=(.29,.16,.08)),.004); box(-w,w,8.6,8.63,z,z+.09,wood,.004); box(w,w+.03,-4.6,8.62,z,z+.09,woodz,.004)
    for y in np.arange(-4.2,8.6,1.8): box(-w-.10,-w-.03,y,y+.09,0,2,woodz,.004)
    # table 3.4 m + benches on the open side
    tx0,tx1,ty0,ty1=-1.62,-.78,-.1,3.4
    for k in range(6): a=tx0+k*(.84/6); box(a,a+.84/6-.006,ty0,ty1,.70,.745,mat('t%d'%k,tuple(np.array((.52,.35,.195))*rng.uniform(.88,1.1)),.45,0,bump=.15,scale=(34,2,34),col2=(.40,.25,.13)),.004)
    for y in(ty0+.45,ty1-.45): box(tx0+.10,tx1-.10,y-.03,y+.03,.64,.70,dark,.003); [box(x-.025,x+.025,y-.03,y+.03,0,.65,dark,.003) for x in(tx0+.13,tx1-.13)]
    for a,b in((-2.16,-1.80),(-.60,-.24)):
        for k in range(3): q=(b-a)/3; box(a+k*q,a+(k+1)*q-.006,ty0+.15,ty1-.15,.405,.445,mat('b',(.50,.335,.185),.45,0,bump=.15,scale=(34,2,34),col2=(.39,.245,.125)),.004)
        for y in(ty0+.6,ty1-.6): box(a+.03,b-.03,y-.025,y+.025,.36,.405,dark,.003); [box(x-.02,x+.02,y-.025,y+.025,0,.37,dark,.003) for x in(a+.05,b-.05)]
    # things on the table
    glass=mat('ceramic',(.66,.63,.56),.35,coat=.4); cl=mat('clay',(.40,.19,.11),.7,0,bump=.2,scale=9)
    lathe([(0,.0),(.07,0),(.085,.05),(.075,.14),(.045,.19),(.05,.205),(.043,.205),(.038,.19),(0,.17)],cl,40,(-1.2,1.75,.745)); 
    st=np.array([[-1.2,1.75,.93]]*26); blades(st,.42,.55,.0025,ol,6); a=rng.uniform(0,6.28,420); hh=rng.uniform(.12,.42,420); leafcards('sprig',np.stack([-1.2+np.cos(a)*hh*.45*rng.random(420),1.75+np.sin(a)*hh*.45*rng.random(420),.93+hh],1),unit(rng.normal(size=(420,3))+up*.4),np.full(420,.04),ol,.35)
    for y in(.45,1.1,2.4,3.0):
        for x in(-1.44,-.96): lathe([(0,0),(.075,0),(.13,.016),(.132,.02),(.075,.006),(0,.006)],glass,40,(x,y,.745))
    # planting side, tall at the back, low at the table
    mossy(1.03,2.42,-4.6,8.6,-.02,16000)
    for y in np.arange(-3.9,8.2,.62): clump(2.12+rng.normal(0,.07),y,0,.10,300,1.15*rng.uniform(.85,1.1),.42,.004,gg); 
    for y in np.arange(-3.6,8.2,1.24): clump(2.05,y,0,.07,60,1.55,.20,.003,gold)
    for y in np.arange(-3.75,8.2,.95): spikes(1.62+rng.normal(0,.06),y,0,.19,46,.66,plum); clump(1.62,y,0,.12,200,.34,.6,.004,ol)
    for y in np.arange(-4.1,8.2,.52): broad(1.24+rng.normal(0,.04),y,0,hg,20,.17,.7) if int(y*10)%3 else clump(1.24,y,0,.08,240,.26,.9,.003,gg)
    tree(1.85,5.4,0,5.2,.30,bark,lg,1,42000,.07,.07,.40); tree(1.9,1.9,0,4.7,.28,bark,lg,1,34000,.065,.06,.46); houses(14,-13,14,0,8); backdrop(10,-7,7,.6,3.0,60000,.12,5); [backdrop(yy,xx,xx+1.6,.6,2.6,16000,.11,int(yy*3+xx)) for yy in(-1.5,2.5,6.5) for xx in(-5.2,3.6)]
    box(w+.5,w+.6,-5,9,-.2,1.9,bgm,0); box(-w-.6,-w-.5,-5,9,-.2,1.9,bgm,0)
    # house at far end
    sky(); sun((math.radians(42),0,math.radians(48)),5.0,.012)
    if view=='wide': acam((.42,-4.1,1.6),(-.35,2.6,0),24,-.07)
    elif view=='hero': acam((-1.75,-4.3,1.55),(.55,3.2,0),25,-.055)
    else: cam((.35,-.95,1.42),(-1.35,1.9,.70),42,3.5,(-1.15,1.2,.74))
elif scene_name=='terrace':
    # 3 levels, 0.45 m retaining walls (seat height)
    def level(k): return k*.46
    rngy=[(-4.5,.0),(.0,3.3),(3.3,9)]
    for k,(a,b) in enumerate(rngy): box(-14,14,a,b,-1,level(k)-.02,soil,0)
    # limestone block walls with cap, opening for steps at x .6..2.0
    def wall(y,z,x0,x1):
        for c in range(3):
            x=x0-(c%2)*.22; h=.128
            while x<x1:
                L=rng.uniform(.38,.62); a,b=max(x,x0),min(x+L,x1); x+=L+.006
                if x1-b<.12: b=x1; x=x1
                if b-a>.04: box(a,b,y-.13+rng.normal(0,.004),y+.15,z+c*(h+.004),z+c*(h+.004)+h,mat('l%d'%int(rng.integers(6)),tuple(np.array((.56,.515,.43))*rng.uniform(.82,1.08)),.8,0,bump=.6,scale=7,col2=(.45,.405,.33),detail=10),.012,.002,3)
        x=x0
        while x<x1-.05: L=min(1.15,x1-x); box(x+.002,x+L-.002,y-.19,y+.20,z+.396,z+.462,lime,.010,0,3); x+=L
    for k,y in((0,0.),(1,3.3)):
        wall(y,level(k),-10,.55); wall(y,level(k),2.05,10)
        for s in range(3): box(.56,2.04,y-.78+s*.37,y+.40 if s==2 else y-.36+s*.37,level(k)-.05,level(k)+(s+1)*.153,lime,.010,0,3)
    # lower: gravel terrace with chairs; mid: lawn; top: dining bench + tree
    scatter_stones(-5.5,3.2,-5.6,-.12,-.018,80000,.0125,grav)
    box(-5.5,3.2,-5.6,-.14,-.05,-.017,grit,0); lawn(-9,.53,.25,2.6,.445,140000); lawn(2.07,7,.25,2.6,.445,80000)
    box(-12,12,.22,3.1,.40,.446,mat('turfbase',(.06,.09,.02),.95),0)
    [box(.57,2.03,.36+i*.60,.36+i*.60+.585,.36,.458,lime,.008) for i in range(4)]; box(.57,2.03,3.70,4.7,.80,.918,lime,.008)
    lawn(-7,7,4.7,7.6,.905,120000); box(-12,12,3.55,8.5,.86,.906,mat('tb2',(.06,.09,.02),.95),0)
    def bed(x0,x1,y0,y1,z):
        mossy(x0,x1,y0,y1,z,int((x1-x0)*(y1-y0)*3800)); n=int((x1-x0)*(y1-y0)*5.6)
        for i in range(n):
            x,y=rng.uniform(x0+.1,x1-.1),rng.uniform(y0+.08,y1-.08); c=rng.random()
            if c<.40: clump(x,y,z,.09,260,rng.uniform(.5,.75),.6,.004,gg); 
            elif c<.62: clump(x,y,z,.08,200,.42,.7,.004,ol); spikes(x,y,z,.17,34,.62,plum)
            elif c<.80: flowers(x,y,z,.18,50,.55,wht,.022); clump(x,y,z,.09,140,.3,.7,.004,ol)
            else: broad(x,y,z,hg,20,.2,.7)
            if c<.18: clump(x,y,z,.06,40,1.0,.28,.003,gold)
    bed(-9,.4,2.55,3.08,.45); bed(2.2,6.6,2.55,3.08,.45); bed(-9,.4,3.6,4.7,.91); bed(2.2,6.6,3.6,4.7,.91); bed(3.2,5.8,-3.6,-.25,-.02); bed(-5.8,-3.9,-3.2,-.3,.0)
    tree(-3.5,5.6,.9,5.6,.33,pale,lg,3,50000,.08,.055); tree(3.9,5.9,.9,5.2,.32,pale,lg,3,46000,.08,.055); houses(17,-22,22,.9,6); backdrop(11,-16,16,1.0,3.2,110000,.14,9)
    # hedge + fence behind
    n=95000; leafcards('hedge',np.stack([rng.uniform(-13,13,n),rng.normal(8.4,.22,n),.9+rng.uniform(0,1.7,n)],1),unit(rng.normal(size=(n,3))+np.array([0,-.8,.4])),np.full(n,.07),ol,.6); box(-14,14,8.4,8.6,.9,2.45,mat('hb',(.03,.045,.015),.95),0)
    # two lounge chairs (simple slatted) on lower level
    def chair(cx,cy,rot,z=0):
        p=bpy.data.objects.new('ch',None); link(p); p.location=(cx,cy,z); p.rotation_euler=(0,0,rot); obs=[]
        for i in range(6): obs.append(box(-.30,.30,-.30+i*.10,-.30+i*.10+.088,.33+.012*(5-i)*.8,.355+.012*(5-i)*.8,woodx,.004))
        for i in range(7): t=i*.095; obs.append(box(-.30,.30,.30+t*.42,.325+t*.42,.36+t,.445+t,woodx,.004))
        for sx in(-.33,.33): obs+= [box(sx-.022,sx+.022,-.32,-.275,0,.56,woodx,.004),box(sx-.022,sx+.022,.34,.385,0,.56,woodx,.004),box(sx-.045,sx+.045,-.36,.46,.56,.585,woodx,.005),box(sx-.015,sx+.015,-.3,.36,.29,.345,woodx,.003)]
        for o in obs: o.parent=p
    chair(-2.75,-1.45,math.radians(140)); chair(-1.35,-1.75,math.radians(-155)); 
    lathe([(0,0),(.20,0),(.215,.02),(.215,.36),(.20,.38),(0,.38)],lime,48,(-2.1,-2.15,0))
    sky(); sun((math.radians(48),0,math.radians(-48)),5.0,.012,(1,.90,.76))
    if view=='wide': acam((1.9,-6.7,2.0),(-.2,2.0,0),29,-.07)
    elif view=='hero': acam((3.3,-5.4,1.75),(-1.2,2.2,0),28,-.05)
    else: cam((-.35,-1.55,.86),(-2.2,1.5,.52),48,3.5,(-1.35,.1,.5))
render(out,W,H,S,exposure={'court':.38,'table':.12,'terrace':.12}[scene_name])
