"""Bake the original stop-motion hand. Run with Python, NumPy and Pillow."""
from pathlib import Path
import numpy as np
from PIL import Image

WIDTH, HEIGHT, COUNT, PRESS = 176, 256, 48, 16
ORIGIN = 128
Y, X = np.mgrid[:HEIGHT, :WIDTH].astype(float)
Y -= ORIGIN
EMPTY = -100.
PALETTE = np.array([
    [8,10,17],[14,17,27],[23,27,39],[32,37,52],[49,53,65],
    [68,72,80],[88,91,94],[110,116,115],[148,148,134],[184,177,152]
])
DITHER = np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]]) / 16 - .5


def bake(grip, load=0):
    # The back of the right hand faces the camera. The thumb tucks under the
    # palm and the three ulnar fingers close in sequence under the knuckles.
    levels = np.array([
        [-130,137,30,10,14],[-88,119,27,11,15],[-35,102,21,12,13],
        [-10,91,17,12,11],[3,87,18,12,11],[19,81,24,12,14],
        [38,74,29,13,16],[53,72,31,13,14],[64,72,28,12,12],
        [70,73,24,11,11],[75,74,13,10,7],[78,74,.1,9,.1]
    ])
    axis,radius,z0,rz=[np.interp(Y,levels[:,0],col) for col in levels.T[1:]]
    # Pronation of the wrist turns the thumb pad towards the index. Project
    # each cross section of the palm as a rotated ellipse rather than
    # squeezing the finished picture. The nearer knuckles occlude the far ones.
    roll=np.deg2rad(-16+31*grip-7*load)
    cs,sn=np.cos(roll),np.sin(roll)
    projected=np.sqrt((radius*cs)**2+(rz*sn)**2)
    u=(X-axis-(z0-14)*sn)/projected
    slant=(rz**2-radius**2)*cs*sn/projected
    depth=np.where((abs(u)<1)&(Y<78),14+(z0-14)*cs+slant*u+
                   radius*rz/projected*np.sqrt(np.maximum(0,1-u*u)),EMPTY)

    def project(point):
        x,y,z=point
        mid=np.interp(y,levels[:,0],levels[:,1])
        return np.array([mid+(x-mid)*cs+(z-14)*sn,y,14-(x-mid)*sn+(z-14)*cs])
    # The dorsal surface is shallow on the little-finger side, with the
    # highest metacarpal at the index and an offset styloid at the wrist.
    palm=np.exp(-((Y-45)/29)**2)
    depth+=np.where(depth>0,palm*(1.7-2.8*u)-1.2*np.exp(-((Y-5)/4)**2),0)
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

    def finger(points,radii):
        points=[project(p) for p in points]
        segments=len(points)-1
        for i in range(segments):
            bone(points[i],points[i+1],radii[i],radii[i+1],.86,3.8)
        a,b=points[-2:]
        dx,dy=np.subtract(b[:2],a[:2])
        length=max(1,np.hypot(dx,dy))
        cx,cy=np.add(a[:2],np.multiply([dx,dy],.72))
        along=((X-cx)*dx+(Y-cy)*dy)/length
        cross=(-(X-cx)*dy+(Y-cy)*dx)/length
        # Squared free edge, rounded cuticle, narrow rim catching road light.
        v=along/max(2,length*.39)
        w=cross/(radii[-1]*(.75+.06*np.clip(v,-1,1)))
        plate=abs(v)**2.8+abs(w)**2.35
        visible=depth<b[2]+radii[-1]+3
        nail[:]=np.maximum(nail,np.where((plate<1)&visible,.8-.30*abs(w)+.13*v,0))
        detail[:]+=np.where((plate>=1)&(plate<1.40)&visible,-.28,0)
        detail[:]+=np.where((plate<1)&(v>.57)&visible,.20,0)
        for i in range(1,segments):
            x,y,z=points[i]
            dx,dy=np.subtract(points[i+1][:2],points[i-1][:2])
            length=max(1,np.hypot(dx,dy))
            cross=(-(X-x)*dy+(Y-y)*dx)/length
            along=((X-x)*dx+(Y-y)*dy)/length
            arc=along+cross**2*.048+1
            visible=(abs(cross)<radii[i]*.69)&(depth<z+radii[i]+3)
            detail[:]+=np.where((abs(arc)<.65)&visible,-.24,0)
            detail[:]+=np.where((abs(arc-1.3)<.5)&visible,.14,0)

    def sculpture(ax,ay,az,rx,ry,rz):
        ax,ay,az=project((ax,ay,az))
        dome=1-((X-ax)/rx)**2-((Y-ay)/ry)**2
        union(np.where(dome>=0,az+rz*np.sqrt(np.maximum(0,dome)),EMPTY),4.2)

    def curl(opened,closed,delay):
        # Rotate bones about the preceding joint. A projected digit can
        # shorten through flexion without its phalanges shrinking in space.
        s=np.clip((grip-delay)/(1-delay),0,1)
        s=s*s*(3-2*s)
        rest=np.array(opened,dtype=float);end=np.array(closed,dtype=float)
        pts=[rest[0]+(end[0]-rest[0])*s]
        for i,(v,w) in enumerate(zip(np.diff(rest,axis=0),np.diff(end,axis=0))):
            # Distal flexion follows the proximal joint by a few frames.
            t=np.clip(s-.09*i*np.sin(np.pi*s),0,1)
            length=np.linalg.norm(v)
            direction=v/length*(1-t)+w/np.linalg.norm(w)*t
            pts.append(pts[-1]+direction*length/np.linalg.norm(direction))
        return pts

    # A continuous thumb saddle and first web space bridge the radial palm
    # to the thumb metacarpal. The exposed thumb has two phalanges.
    sculpture(52,49,10,13,18,12)
    opposition=np.clip((grip-.20)/.80,0,1)
    opposition=opposition**2*(3-2*opposition)
    thumb_root=(32+8*opposition,69-9*opposition,13-3*opposition)
    bone(project((53,39,12)),project(thumb_root),10.6,8.1,.84,6)
    bone(project((51,55,13)),project((37-3*opposition,64+3*opposition,12)),7,5,.68,5)
    sculpture(43,58,10,11,12,9)
    sculpture(88,1,12,10,6,6)
    sculpture(102,4,12,5,6,6)

    finger(curl([(96,57,14),(107,73,17),(110,82,12),(105,89,6)],
                [(96,57,14),(107,70,18),(109,74,8),(102,72,3)],.01),[6.9,5.8,4.7,3.9])
    finger(curl([(84,64,16),(92,84,19),(93,98,13),(87,108,7)],
                [(84,64,16),(94,80,24),(92,86,11),(84,82,3)],.07),[7.5,6.4,5.4,4.6])
    finger(curl([(69,66,17),(72,90,21),(70,106,15),(64,118,9)],
                [(69,66,17),(79,84,25),(76,95,12),(65,94,5)],.13),[8.1,7,5.9,4.8])
    # On a strike the index stays long while the other fingers close.
    # Drop the pad below the curled tips. Keep the first web open so the
    # thumb reads as a separate digit all the way down to the asphalt.
    # Pressure flexes the middle knuckle. The nail rolls flat and the pad
    # spreads, with the camera tracking the joint rather than the wrist.
    extended=[(53,64,16),(53+5*load,86-5*load,21+4*load),
              (51+4*load,103-7*load,16-5*load),(49-4*load,114-8*load,6)]
    index=curl([(53,64,16),(49,86,19),(44,103,16),(41,116,9)],
               extended,.09)
    finger(index,[8.1,7.0,5.8,4.7+1.05*load])
    tucked=[(40,60,10),(37,68,-6),(45,71,-13)]
    thumb= curl([(32,69,13),(17,83,12),(10,97,8)],
                tucked,.20)
    finger(thumb,[8.5,6.5,5.3])
    for x,y,z,r in [(53,63,17,8),(69,66,17,8),(84,63,15,7),(96,57,14,6)]:
        sculpture(x,y,z,r,r*.90,8)
    # Extensor tendons fan from the wrist to the four joints.
    for n,(endx,endy) in enumerate([(53,63),(69,68),(85,66),(98,60)]):
        u=np.clip((Y-2)/(endy-2),0,1)
        ridge=83+(endx-83)*u+(n-1.5)*3*(1-u)+2*np.sin(np.pi*u)
        depth+=np.exp(-((X-ridge)/2.4)**2)*np.sin(np.pi*u)*(1.4+1.6*grip)*(depth>0)
    # Low, branching superficial veins belong to the skin. Their contrast
    # dies away over the knuckles instead of reading as grooves in metal.
    for x0,x1,start,end in [(92,76,-25,38),(76,60,38,55),(77,83,36,57)]:
        u=np.clip((Y-start)/(end-start),0,1)
        mid=x0+(x1-x0)*u+2.2*np.sin(5*u)
        depth+=.82*np.exp(-((X-mid)/1.8)**2)*np.sin(np.pi*u)*(depth>0)
    mask=depth>EMPTY+1
    gy,gx=np.gradient(np.where(mask,depth,0))
    normal=np.sqrt(1+gx*gx+gy*gy)
    nx,ny,nz=-gx/normal,-gy/normal,1/normal
    key=np.maximum(0,-.73*nx-.48*ny+.35*nz)
    spec=np.maximum(0,-.43*nx-.33*ny+.84*nz)**18
    rim=np.maximum(0,nx*.82+ny*.4)**3
    density=1+3.95*key+2.12*spec+1.65*rim+detail*4+nail*(.78+2.5*spec)
    density+=.32*DITHER[(Y.astype(int)+ORIGIN)%4,X.astype(int)%4]
    rgb=PALETTE[np.clip(density.astype(int),0,len(PALETTE)-1)].copy()
    rgb+=np.rint(rim[...,None]*np.array([25,9,-2])).astype(int)
    alpha=np.where(mask,255,0).astype(np.uint8)
    tip=project(index[-1])
    return Image.fromarray(np.dstack((np.clip(rgb,0,255).astype(np.uint8),alpha))), (round(float(tip[0]),1),round(float(tip[1]+ORIGIN),1))


if __name__ == '__main__':
    atlas=Image.new('RGBA',(WIDTH*8, HEIGHT*((COUNT+PRESS)//8)))
    for i in range(COUNT+PRESS):
        frame,tip=bake(min(1,i/(COUNT-1)),max(0,(i-COUNT+1)/PRESS))
        if i%6==0 or i>=COUNT-1:
            print(i,tip)
        atlas.paste(frame,((i%8)*WIDTH,(i//8)*HEIGHT))
    path=Path(__file__).resolve().parents[1]/'playback-hand.png'
    atlas.save(path,optimize=True)
