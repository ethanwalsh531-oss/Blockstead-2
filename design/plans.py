# Garden plans drawn from the same dimensions as the 3D models. Units: metres. Scale: 46 px per metre.
import random,math,os
S=46; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../src/demos/fieldline/img/')
def tree(x,y,r,seed):
    R=random.Random(seed); pts=[]
    n=22
    for i in range(n): a=2*math.pi*i/n; q=r*R.uniform(.88,1.06); pts.append((x+q*math.cos(a),y+q*math.sin(a)))
    d='M'+' '.join(f'{(pts[i][0]+pts[i-1][0])/2:.1f} {(pts[i][1]+pts[i-1][1])/2:.1f}Q{pts[i][0]:.1f} {pts[i][1]:.1f}' if i==0 else f'{(pts[i][0]+pts[i-1][0])/2:.1f} {(pts[i][1]+pts[i-1][1])/2:.1f}Q{pts[i][0]:.1f} {pts[i][1]:.1f}' for i in range(n))+f' {(pts[0][0]+pts[-1][0])/2:.1f} {(pts[0][1]+pts[-1][1])/2:.1f}Z'
    return f'<path d="{d}" fill="#7d8a5c" fill-opacity=".38" stroke="#4c5a38" stroke-width="1.4"/><circle cx="{x:.1f}" cy="{y:.1f}" r="2.6" fill="#4c5a38"/>'
def plant(x,y,r): return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}"/>'
def doc(name,W,H,body,title,dims):
    L=60;T=30;w=W*S+L+80;h=H*S+T+70
    bar=10*.3048*S
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" width="{w:.0f}" height="{h:.0f}"><rect width="100%" height="100%" fill="#f6f3ea"/><g transform="translate({L} {T})" stroke-linejoin="round">{body}</g>'
    y=T+H*S+26
    s+=f'<g stroke="#2a2c2b" stroke-width="1.3" fill="none"><path d="M{L} {y}h{bar:.1f}M{L} {y-5}v10M{L+bar/2:.1f} {y-3}v6M{L+bar:.1f} {y-5}v10"/><path d="M{L+W*S+26} {T}v{H*S:.1f}m-6 0h12m-12 {-H*S:.1f}h12"/><path d="M{L} {T-14}h{W*S:.1f}m0-6v12m{-W*S:.1f}-12v12"/></g>'
    s+=f'<g font-family="Helvetica Neue,Arial,sans-serif" font-size="15" fill="#2a2c2b"><text x="{L+bar+10:.0f}" y="{y+5}">10 ft</text><text x="{L+W*S/2:.0f}" y="{T-19}" text-anchor="middle" paint-order="stroke" stroke="#f6f3ea" stroke-width="6">{dims[0]}</text><text transform="translate({L+W*S+48:.0f} {T+H*S/2:.0f}) rotate(90)" text-anchor="middle">{dims[1]}</text></g></svg>'
    open(OUT+name,'w').write(s)
R=random.Random(5)
bed='fill="#d6d3b8" stroke="none"'; st='fill="#ece6d6" stroke="#6d6857" stroke-width="1"'; pl='<g fill="#9aa57a" fill-opacity=".75" stroke="#5d6a45" stroke-width=".9">'
# court: x -3.2..3.2, y -3.6..7.2 (drawn with far wall at top)
X=lambda x:(x+3.2)*S; Y=lambda y:(7.2-y)*S
b=f'<path fill="#ddd8ca" d="M0 0h{6.4*S}v{10.8*S}H0z"/><path {bed} d="M0 0h{1.42*S:.1f}v{10.8*S}H0zM{4.98*S:.1f} 0h{1.42*S:.1f}v{10.8*S}h{-1.42*S:.1f}z"/>'
g=''.join(f'<circle cx="{R.uniform(1.45,4.95)*S:.1f}" cy="{R.uniform(0,10.8)*S:.1f}" r=".9"/>' for _ in range(520)); b+=f'<g fill="#9b9482">{g}</g>'
ys=-3.4;i=0
while ys<6:
    d=[.92,.74,1.02,.82][i%4]; o=[0,.22,-.16,.10][i%4]; b+=f'<path {st} d="M{X(-1.12+o):.1f} {Y(ys+d):.1f}h{2.17*S:.1f}v{d*S:.1f}h{-2.17*S:.1f}z"/>'; ys+=d+.13; i+=1
b+=f'<path fill="#c39a6b" stroke="#6b4c2b" d="M{X(-1.35):.1f} {Y(6.78):.1f}h{2.7*S:.1f}v{.48*S:.1f}h{-2.7*S:.1f}z"/>'+pl
for x,y in((-2.2,-1.5),(-2.75,-.7),(-2.15,.35),(-2.7,1.3),(-2.2,2.4),(-2.75,3.4),(-2.2,4.4),(-2.7,5.5),(2.25,-1.8),(2.8,-.9),(2.2,.2),(2.75,1.2),(2.2,3.4),(2.75,4.3),(2.25,5.3)): b+=plant(X(x),Y(y),13)
for x,y in((-2.0,-.55),(-2.45,.8),(-1.98,3.35),(2.05,-.75),(2.35,.95),(2.0,4.45),(-2.0,5.5),(2.75,2.4),(-2.85,-1.6),(-2.4,-2.9),(2.1,-1.55),(2.1,2.75),(-2.0,1.65),(2.0,-2.7)): b+=plant(X(x),Y(y),9)
b+='</g>'+tree(X(-2.2),Y(3),1.5*S,1)+tree(X(2.2),Y(6),1.2*S,2)+f'<path fill="none" stroke="#8a4a35" stroke-width="7" d="M0 {10.8*S}V0h{6.4*S}v{10.8*S}"/>'
doc('plan-courtyard.svg',6.4,10.8,b,'',('21 ft','35 ft'))
# table: x -2.45..2.45, y -4.6..8.6
X=lambda x:(x+2.45)*S; Y=lambda y:(8.6-y)*S
b=f'<path fill="#ece6d6" d="M0 0h{4.9*S}v{13.2*S}H0z"/><path {bed} d="M{X(1):.1f} 0h{1.45*S:.1f}v{13.2*S:.1f}h{-1.45*S:.1f}z"/><g stroke="#b9b29f" stroke-width=".8" fill="none">'
y=-4.6;i=0
while y<8.6:
    b+=f'<path d="M0 {Y(y):.1f}H{X(1):.1f}"/>'; x=-2.45+[0,.35,.7][i%3]
    while x<.98:
        if x>-2.4: b+=f'<path d="M{X(x):.1f} {Y(y):.1f}v{-.302*S:.1f}"/>'
        x+=1.04
    y+=.302;i+=1
b+='</g>'+pl
q=-4.3
while q<8.5: b+=plant(X(2.12),Y(q),14)+plant(X(1.62),Y(q+.3),9)+plant(X(1.24),Y(q+.1),6.5); q+=.62
b+='</g><g fill="#c39a6b" stroke="#6b4c2b">'
for x0,x1,a,c in((-1.62,-.78,-.1,3.4),(-2.16,-1.80,.05,3.25),(-.60,-.24,.05,3.25)): b+=f'<path d="M{X(x0):.1f} {Y(c):.1f}h{(x1-x0)*S:.1f}v{(c-a)*S:.1f}h{-(x1-x0)*S:.1f}z"/>'
b+='</g><g fill="#f6f3ea" stroke="#6d6857">'+''.join(plant(X(x),Y(y),5.5) for x in(-1.44,-.96) for y in(.45,1.1,2.4,3.0))+'</g>'
b+=tree(X(1.75),Y(5.4),1.35*S,3)+tree(X(1.8),Y(1.9),1.2*S,4)+f'<path fill="none" stroke="#6b4c2b" stroke-width="4" d="M0 {13.2*S:.1f}V0h{4.9*S:.1f}v{13.2*S:.1f}"/>'
doc('plan-table.svg',4.9,13.2,b,'',('16 ft','43 ft'))
# terrace: x -5..5 , y -4.2..8.4
X=lambda x:(x+5)*S; Y=lambda y:(8.4-y)*S; WW=10*S
b=f'<path fill="#ddd8ca" d="M0 {Y(0):.1f}h{WW}v{4.2*S:.1f}H0z"/><g fill="#9b9482">'+''.join(f'<circle cx="{R.uniform(0,10)*S:.1f}" cy="{Y(R.uniform(-4.2,-.3)):.1f}" r=".9"/>' for _ in range(620))+'</g>'
b+=f'<path fill="#c3cba6" d="M0 {Y(3.3):.1f}h{WW}v{3.3*S:.1f}H0zM0 0h{WW}v{5.1*S:.1f}H0z"/><path {bed} d="M0 {Y(4.7):.1f}h{X(.4):.1f}v{1.2*S:.1f}H0zM{X(2.2):.1f} {Y(4.7):.1f}H{WW}v{1.2*S:.1f}H{X(2.2):.1f}zM0 {Y(3.08):.1f}h{X(.4):.1f}v{.53*S:.1f}H0zM{X(2.2):.1f} {Y(3.08):.1f}H{WW}v{.53*S:.1f}H{X(2.2):.1f}z"/>'+pl
for x0,x1,a,c,n in((-5,.3,3.6,4.6,44),(2.3,5,3.6,4.6,22),(-5,.3,2.6,3.05,22),(2.3,5,2.6,3.05,11)):
    for i in range(n): b+=plant(X(x0+(x1-x0)*(i+.5)/n),Y(R.uniform(a+.1,c-.1)),R.uniform(6,11))
b+='</g>'
for yy in(0,3.3):
    b+=f'<path {st} d="M0 {Y(yy+.2):.1f}h{X(.55):.1f}v{.39*S:.1f}H0zM{X(2.05):.1f} {Y(yy+.2):.1f}H{WW}v{.39*S:.1f}H{X(2.05):.1f}z"/>'
    for s in range(3): b+=f'<path {st} d="M{X(.56):.1f} {Y(yy-.78+(s+1)*.37):.1f}h{1.48*S:.1f}v{.37*S:.1f}h{-1.48*S:.1f}z"/>'
for i in range(4): b+=f'<path {st} d="M{X(.57):.1f} {Y(.36+i*.6+.585):.1f}h{1.46*S:.1f}v{.585*S:.1f}h{-1.46*S:.1f}z"/>'
for x,y,r in((-2.75,-1.45,-40),(-1.35,-1.75,25)): b+=f'<path fill="#c39a6b" stroke="#6b4c2b" transform="translate({X(x):.1f} {Y(y):.1f}) rotate({r})" d="M-16-17h32v34h-32zM-16 9h32"/>'
b+=f'<circle cx="{X(-2.1):.1f}" cy="{Y(-2.15):.1f}" r="10" {st}/>'+tree(X(-3.5),Y(5.9),1.5*S,6)+tree(X(3.6),Y(6),1.4*S,7)+f'<path fill="#66734d" d="M0 0h{WW}v14H0z"/>'
t=lambda y,s:f'<text x="{WW-8}" y="{Y(y):.1f}" text-anchor="end" font-family="Helvetica Neue,Arial,sans-serif" font-size="14" fill="#2a2c2b" paint-order="stroke" stroke="#f6f3ea" stroke-width="4">{s}</text>'
b+=t(-3.9,'Level 0')+t(1.2,'+18 in')+t(7.4,'+36 in')
doc('plan-terraces.svg',10,12.6,b,'',('33 ft shown','41 ft'))
