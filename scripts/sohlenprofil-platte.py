"""Megalug and Ciliegio: one exact repeat of the sheet cut from the catalogue's photo, so its rows run on as on the real sheet.
Before, the photo was tiled mirrored, which turned lugs into bow ties and broke the waves.
python3 sohlenprofil-platte.py <trekking|netzprofil> <dir> <target>   (<dir>/<name>.png: the photo) -> <name>-v2.webp"""
import sys, numpy as np
from PIL import Image, ImageFilter
name,D,T=sys.argv[1:4]
# area without edges and (Ciliegio) logos, the repeat's two sides as first guess, all in the photo's pixels
box,a0,b0=dict(trekking=((135,155,470,460),(209,0),(2,198)),netzprofil=((285,215,492,590),(130,4),(-3,141)))[name]
im=Image.open(f'{D}/{name}.png').convert('RGBA'); bg=Image.new('RGBA',im.size,'white'); bg.alpha_composite(im); Z=4
g=bg.convert('L').crop(box); g=np.asarray(g.resize((g.size[0]*Z,g.size[1]*Z),Image.LANCZOS)).astype(float)
low=np.asarray(Image.fromarray(g.astype('u1')).filter(ImageFilter.GaussianBlur(26*Z))).astype(float); f=g-low; h,w=f.shape
def match(s):
    x,y=s; A=f[max(0,y):h+min(0,y),max(0,x):w+min(0,x)]; B=f[max(0,-y):h+min(0,-y),max(0,-x):w+min(0,-x)]; A,B=A[::3,::3],B[::3,::3]
    A,B=A-A.mean(),B-B.mean(); return (A*B).sum()/np.sqrt((A*A).sum()*(B*B).sum())
def best(s):
    s=(s[0]*Z,s[1]*Z); r,st=9*Z,3
    while st: 
        s=max(((s[0]+i,s[1]+j) for i in range(-r,r+1,st) for j in range(-r,r+1,st)),key=match); r,st=st+1,st//2 if st>1 else 0
    return s,match(s)
(a,ma),(b,mb)=best(a0),best(b0); print(name,'repeat',np.array(a)/Z,round(ma,2),np.array(b)/Z,round(mb,2))
W=1024; H=round(W*np.hypot(*b)/np.hypot(*a)/8)*8; u,v=np.meshgrid((np.arange(W)+.5)/W,(np.arange(H)+.5)/H); s=np.zeros((H,W)); n=s.copy()
# the best-placed copy counts, neighbours only where two meet
cx,cy=w/2-(a[0]+b[0])/2,h/2-(a[1]+b[1])/2
for i in range(-2,3):
    for j in range(-2,3):
        U,V=u+i,v+j; X,Y=cx+U*a[0]+V*b[0],cy+U*a[1]+V*b[1]; ok=(X>1)&(X<w-3)&(Y>1)&(Y<h-3); X,Y=np.where(ok,X,2),np.where(ok,Y,2)
        k=.035; e=np.clip((.5+k-np.abs(U-.5))/(2*k),0,1)*np.clip((.5+k-np.abs(V-.5))/(2*k),0,1)*ok+1e-9*ok
        x0,y0=X.astype(int),Y.astype(int); fx,fy=X-x0,Y-y0; s+=e*((f[y0,x0]*(1-fx)+f[y0,x0+1]*fx)*(1-fy)+(f[y0+1,x0]*(1-fx)+f[y0+1,x0+1]*fx)*fy); n+=e
t=s/n; P=np.pad(t,24,mode='wrap'); p=Image.fromarray(np.clip((P-np.percentile(P,1))/(np.percentile(P,99.3)-np.percentile(P,1))*235+8,0,255).astype('u1')).filter(ImageFilter.UnsharpMask(5,90,2))
if name=='trekking': p=p.point(lambda c:round(255*(c/255)**.68))  # (its lugs have to catch light on black rubber)
Image.fromarray(np.asarray(p)[24:-24,24:-24]).convert('RGB').save(f'{T}/{name}-v2.webp',quality=86,method=6); print(W,H,'photo px wide',np.hypot(*a)/Z)
