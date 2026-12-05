"""Bake the original stop-motion hand. Run with Python, NumPy and Pillow."""
from pathlib import Path
import numpy as np
from PIL import Image

WIDTH, HEIGHT, COUNT = 160, 256, 48
ORIGIN = 128
Y, X = np.mgrid[:HEIGHT, :WIDTH].astype(float)
Y -= ORIGIN
EMPTY = -100.
PALETTE = np.array([
    [8,10,17],[14,17,27],[23,27,39],[32,37,52],[44,52,67],
    [60,71,82],[82,92,99],[110,116,115],[148,148,134],[184,177,152]
])
DITHER = np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]]) / 16 - .5


def bake(grip):
    # The back of the right hand faces the camera. The thumb opposes the
    # index; the three ulnar fingers close in sequence under the knuckles.
    levels = np.array([
        [-130,137,30,10,14],[-88,119,27,11,15],[-35,102,21,12,13],
        [-10,91,17,12,11],[3,87,18,12,11],[19,81,24,12,14],
        [38,74,30,13,16],[55,72,32,12,15],[64,72,29,12,14],
        [70,73,24,11,11],[75,74,13,10,7],[78,74,.1,9,.1]
    ])
    axis,radius,z0,rz=[np.interp(Y,levels[:,0],col) for col in levels.T[1:]]
    u=(X-axis)/radius
    depth=np.where((abs(u)<1)&(Y<78),z0+rz*np.sqrt(np.maximum(0,1-u*u)),EMPTY)
    nail=np.zeros_like(X)
    detail=np.zeros_like(X)

    def union(surf,k=3.5):
        nonlocal depth
        weight=np.where((surf>EMPTY+1)&(depth>EMPTY+1),np.maximum(k-np.abs(surf-depth),0)/k,0)
        depth=np.maximum(depth,surf)+weight**2*k*.25

    def bone(a,b,r0,r1,thickness=1,k=3.5):
        dx,dy,dz=np.subtract(b,a)
        travel=max(.01,dx*dx+dy*dy)
        f=np.clip(((X-a[0])*dx+(Y-a[1])*dy)/travel,0,1)
        rx=X-a[0]-dx*f
        ry=Y-a[1]-dy*f
        r=r0+(r1-r0)*f
        cut=r*r-rx*rx-ry*ry
        top=a[2]+dz*f+np.sqrt(np.maximum(0,cut))*thickness
        union(np.where(cut>=0,top,EMPTY),k)

    def finger(points,radii,has_nail=True):
        for i in range(3):
            bone(points[i],points[i+1],radii[i],radii[i+1])
        # Cuticle follows the direction and depth of the distal phalanx.
        if has_nail:
            a,b=points[-2:]
            dx,dy=np.subtract(b[:2],a[:2])
            length=max(1,np.hypot(dx,dy))
            cx,cy=np.add(a[:2],np.multiply([dx,dy],.69))
            along=((X-cx)*dx+(Y-cy)*dy)/length
            cross=(-(X-cx)*dy+(Y-cy)*dx)/length
            oval=(along/max(2,length*.37))**2+(cross/(radii[-1]*.68))**2
            visible=(depth < b[2]+radii[-1]+3)
            nail[:]=np.maximum(nail,np.where((oval<1)&visible, .55+.45*(1-oval),0))
            detail[:]+=np.where((oval<1.32)&(oval>=1)&visible,-.22,0)
        for i in [1,2]:
            x,y,z=points[i]
            dx,dy=np.subtract(points[i+1][:2],points[i-1][:2])
            length=max(1,np.hypot(dx,dy))
            cross=(-(X-x)*dy+(Y-y)*dx)/length
            along=((X-x)*dx+(Y-y)*dy)/length
            arc=abs(along+cross**2*.055+1)
            visible=(abs(cross)<radii[i]*.7)&(depth<z+radii[i]+3)
            detail[:]+=np.where((arc<.72)&visible,-.27,0)

    def morph(opened,closed,amount=grip):
        return np.array(opened)*(1-amount)+np.array(closed)*amount

    finger(morph([(98,58,13),(109,73,15),(109,84,12),(102,89,10)],
                 [(98,58,13),(106,74,16),(101,83,12),(94,78,7)]),[7.1,6,4.7,4])
    finger(morph([(85,64,15),(91,86,18),(91,99,15),(84,104,12)],
                 [(85,64,15),(92,82,19),(88,92,17),(79,87,9)]),[8,7.3,5.9,4.5])
    finger(morph([(69,65,16),(73,88,20),(70,106,17),(63,114,12)],
                 [(69,65,16),(75,85,21),(69,99,19),(60,95,10)]),[8.4,7.3,6.2,4.9])
    finger(morph([(53,63,15),(48,85,19),(46,105,15),(45,119,10)],
                 [(53,63,15),(43,81,20),(36,94,15),(31,106,11)]),[8.6,7.3,6.4,4.8])
    bone((54,39,10),(39,65,12),12,8.7,1,6)
    finger(morph([(45,55,12),(29,67,17),(17,80,15),(11,93,9)],
                 [(45,55,12),(31,70,18),(23,90,16),(24,106,11)]),[9.7,8.6,7.1,5.4])
    # Extensor tendons fan from the wrist to the four joints.
    for n,(endx,endy) in enumerate([(53,63),(69,68),(85,66),(98,60)]):
        u=np.clip((Y-2)/(endy-2),0,1)
        ridge=83+(endx-83)*u+(n-1.5)*3*(1-u)+2*np.sin(np.pi*u)
        depth+=np.exp(-((X-ridge)/2.4)**2)*np.sin(np.pi*u)*2.5*(depth>0)
    mask=depth>EMPTY+1
    gy,gx=np.gradient(np.where(mask,depth,0))
    normal=np.sqrt(1+gx*gx+gy*gy)
    nx,ny,nz=-gx/normal,-gy/normal,1/normal
    key=np.maximum(0,-.73*nx-.48*ny+.35*nz)
    spec=np.maximum(0,-.43*nx-.33*ny+.84*nz)**18
    rim=np.maximum(0,nx*.82+ny*.4)**3
    density=1+3.95*key+2.85*spec+1.55*rim+detail*4+nail*(.35+2*spec)
    density+=.32*DITHER[(Y.astype(int)+ORIGIN)%4,X.astype(int)%4]
    rgb=PALETTE[np.clip(density.astype(int),0,len(PALETTE)-1)].copy()
    rgb+=np.rint(rim[...,None]*np.array([25,9,-2])).astype(int)
    alpha=np.where(mask,255,0).astype(np.uint8)
    return Image.fromarray(np.dstack((np.clip(rgb,0,255).astype(np.uint8),alpha)))


if __name__ == '__main__':
    atlas=Image.new('RGBA',(WIDTH*8, HEIGHT*(COUNT//8)))
    for i in range(COUNT):
        atlas.paste(bake(i/(COUNT-1)),((i%8)*WIDTH,(i//8)*HEIGHT))
    path=Path(__file__).resolve().parents[1]/'playback-hand.png'
    atlas.save(path,optimize=True)
