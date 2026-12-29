"""Lays the rendered Roccia tread out as the texture of the 3D sole: row 0 the toe tip, last row the heel end, every row
from the sole's left to its right edge (the edges of the photo, <dir>/caramel.png: the catalogue's of the 1136). python3 sohlenprofil-roccia-abrollen.py <dir> <target>"""
import sys, numpy as np
from PIL import Image, ImageFilter
D,T=sys.argv[1:3]; W,H=896,2352
p=np.asarray(Image.open(D+'/caramel.png').convert('RGB')).astype(int); on=~((p>226).all(-1))
rows=[(np.where(r)[0].min(),np.where(r)[0].max()) if r[303:793].sum()>25 else None for r in on]
top=next(i for i,r in enumerate(rows) if r); bot=len(rows)-1-next(i for i,r in enumerate(rows[::-1]) if r)
E=np.array([rows[i] or rows[i-1] for i in range(top,bot+1)],float); n=len(E)
S=np.array([E[i-q:i+q+1].mean(0) for i in range(n) for q in [min(8,i,n-1-i)]])
z=np.load(D+'/roccia.npz'); lug=z['lug']; badge=z['badge'].astype(float); K=float(z['K']); x0,y0=float(z['x0']),float(z['y0'])
v=np.asarray(Image.open(D+'/roccia.png').convert('L')).astype(float)/255; h,w=v.shape; lug,badge=lug[:h,:w],badge[:h,:w]
v/=np.median(v[lug>.97])
bl=np.asarray(Image.fromarray((lug*255).astype('uint8')).filter(ImageFilter.GaussianBlur(9*K))).astype(float)/255
hollow=np.clip(bl-lug,0,1)
# the lit rims of the lugs, the sheen of moulded rubber (broad and faint) and its grain
rng=np.random.default_rng(9)
def cloud(k):
    c=np.asarray(Image.fromarray(rng.random((h//k+2,w//k+2)).astype('f4')).resize((w,h),Image.BICUBIC)); return (c-c.mean())/c.std()
rim=np.clip(v-1,0,1); shade=np.clip(1-v,0,1)
light=np.clip(.73+rim*3.2-shade*1.5+.028*cloud(150)+.018*cloud(50)+.022*cloud(3),0,1)
low=np.clip(1-lug/.8,0,1)
g=light*(1-low*(.36+1.25*np.clip(hollow-.05,0,.42)))
def lay(a):
    t=(np.arange(H)+.5)/H*n; i=np.minimum(t.astype(int),n-1); l,r=S[i,0],S[i,1]; ins=(r-l)*.012
    X=(l+ins)[:,None]+(np.arange(W)+.5)/W*(r-l-2*ins)[:,None]; Y=(top+t)[:,None]*np.ones(W)
    X=np.clip((X-x0)*K,0,w-1.01); Y=np.clip((Y-y0)*K,0,h-1.01); xi,yi=X.astype(int),Y.astype(int); fx,fy=X-xi,Y-yi
    return (a[yi,xi]*(1-fx)+a[yi,xi+1]*fx)*(1-fy)+(a[yi+1,xi]*(1-fx)+a[yi+1,xi+1]*fx)*fy
G,B=lay(g),lay(badge)[...,None]
grau=np.repeat(G[...,None],3,-1); gelb=np.array([250,205,38])/255*np.clip(.62+.6*G[...,None],0,1)
for name,mit in (('roccia-1136-caramel',0),('roccia-1136',1),('roccia-newflex',1)):
    Image.fromarray((np.clip(grau*(1-B*mit)+gelb*B*mit,0,1)*255).round().astype('uint8')).save(f'{T}/{name}-v2.webp',quality=84,method=6)
