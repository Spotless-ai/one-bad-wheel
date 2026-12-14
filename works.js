// A short shoulder repair, closed with a cone taper and pickup-mounted
// arrow board. Only the truck is a hard obstacle. The rubber bases move
// independently when clipped by an axle, a shopping cart or a wreck.
const Works=(()=>{
  'use strict';
  const pi=Math.PI,clamp=x=>Math.min(1,Math.max(0,x));
  function ink(g,x,y,w,h,color){
    g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function mix(n){
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return (n^(n>>>16))>>>0;
  }
  function start(c,e){
    const dir=e.sign=Math.sign(e.safeX-e.x);
    e.mill=[];
    // Each length of the milling head follows the damaged wheel track.
    // Keep these irregularities fixed to the road even through a wreck.
    for(let i=0;i<54;i++){
      const bits=mix(e.key+1427+i),cut=i<14?1:i<39?0:2;
      const x=-15+cut*3+((bits>>>12)%9===0?1:0);
      const last=9-cut+(i>36?2:0)+((bits>>>19)%8===0?-1:0);
      e.mill.push({bits,x,last});
    }
    const spacing=[[-236,-18],[-200,-10],[-164,0],[-129,10],[-95,18],
      [-61,22],[-25,22],[10,22],[45,18]];
    e.cones=spacing.map(([s,u],i)=>{
      const seed=mix(e.key+i*997);
      return {x:e.x+dir*(u+((seed>>>13)%3-1)*.65),y:e.y+s+seed%3-1,
        yaw:((seed>>>8)%13-6)*.055,seed,lamp:i===0||i===4||i===7};
    });
  }
  // The contact disk follows the heavy, broad foot. A glancing brush of
  // the reflector alone doesn't knock the cart into a neighbouring lane.
  function strike(c,e,p,body,cart){
    const dx=p.x-(cart?c.x:body.x),dy=p.y-(cart?c.distance:body.y);
    if(Math.abs(dx)>38 || Math.abs(dy)>38)return false;
    const a=(cart?c.turn:body.angle)||0,co=Math.cos(a),si=Math.sin(a);
    const u=dx*co-dy*si,v=dx*si+dy*co;
    const w=cart?6.6:body.halfWidth??(body.federal?12:11);
    const l=cart?9:body.halfLength??(body.federal?25:21);
    if(Math.max(Math.abs(u)-w,0)**2+Math.max(Math.abs(v)-l,0)**2>14)return false;
    const sx=cart?c.velocity:body.vx||0,sy=cart?c.forwardSpeed:body.vy??body.speed??0;
    const speed=Math.hypot(sx,sy);
    if(speed<4)return false;
    const side=Math.sign(u)||(p.seed&16?1:-1);
    const glancing=clamp(Math.abs(u)/(w+2));
    const outward=side*speed*(.16+.31*glancing),push=.82-.32*glancing;
    const vx=sx*push+co*outward,vy=sy*push-si*outward;
    const strength=clamp(speed/174);
    const air=.21+.31*strength+(p.seed%7)*.009;
    p.flight={at:c.elapsed,vx,vy,air,heading:Math.atan2(vx,vy),
      spin:side*(2.2+((p.seed>>>7)%17)*.18),strength};
    if(cart){
      // Take the first hit at full strength, then let a row of soft cones
      // rattle against the frame without stacking steering impulses.
      const amount=c.elapsed-(e.hit??-10)<.32?7:19+5*glancing;
      const sign=Math.sign(dx)||side;
      e.hit=c.elapsed;
      const nearEdge=sign>0&&c.x< -108 || sign<0&&c.x> -39;
      e.kick(c,-sign*amount*(nearEdge?.25:1));
    }
    return true;
  }
  function step(c,e,dt){
    if(c.distance<e.y-1040 || c.distance>e.y+485)return;
    for(const p of e.cones){
      if(p.flight)continue;
      if(strike(c,e,p,null,true))continue;
      if(c.patrol && strike(c,e,p,c.patrol,false))continue;
      if(c.backup && strike(c,e,p,c.backup,false))continue;
      for(const v of c.feds)if(strike(c,e,p,v,false))break;
      if(p.flight)continue;
      for(const v of c.traffic){
        if(v!==e.car && strike(c,e,p,v,false))break;
      }
    }
  }
  // Sample in seconds, so both ricochets finish even if the run has
  // ended. Linear drag is small in the air and higher after each bounce.
  function pose(p,e,t){
    const f=p.flight;
    if(!f || t<f.at)return {x:p.x,y:p.y,yaw:p.yaw,tilt:0,lift:0};
    const age=t-f.at,a=f.air,b=a*.41,d=b*.42;
    const u=Math.min(age,a),v=Math.min(b,Math.max(0,age-a)),w=Math.min(d,Math.max(0,age-a-b));
    const lift=139*(u*(a-u)+v*(b-v)+w*(d-w));
    const drag=(s,k)=>-Math.expm1(-s*k)/k;
    const travel=drag(u,.76)+Math.exp(-a*.76)*.53*drag(Math.max(0,age-a),3.7);
    let x=p.x+f.vx*travel,y=p.y+f.vy*travel;
    // The foot can rebound from the centre barrier or the truck's bumper.
    if(x< -121)x=-121+(-121-x)*.32;
    if(!e.car.wreck && p.y<e.y-27 && y>e.y-27 && f.vy>0 &&
      Math.abs(p.x+f.vx*(e.y-27-p.y)/f.vy-e.x)<14)y=e.y-27-(y-e.y+27)*.33;
    const turns=f.strength>.7?1:0;
    const limit=pi*.5+.29+turns*2*pi;
    const spin=age<a?.87*age/a:.87+.13*(1-Math.exp(-11*(age-a)));
    const angle=f.heading-p.yaw;
    const yaw=p.yaw+Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-25*age))+f.spin*travel;
    return {x,y,yaw,tilt:limit*spin,lift};
  }
  function ground(g,c,e,left,far,time){
    const X=e.x-left,Y=far-e.y;
    if(Y< -270 || Y>g.canvas.height+120)return;
    // Dark tack coat, staggered cuts and exposed aggregate inside the
    // taper. No paint touches the open lane.
    const side=e.sign;
    for(let i=0;i<e.mill.length;i++){
      const {bits,x,last}=e.mill[i],s=last-x,y=Y+39+i;
      const dx=X+(side>0?x:-last);
      ink(g,dx-1,y,s+2,1,'#293439');
      if(i===0||i===53)continue;
      ink(g,dx,y,s,1,bits&4?'#333c41':'#343e42');
      if(i===14||i===39)ink(g,dx,y,s,1,'#2f383d');
      if(bits&8)ink(g,dx+3,y,1,1,'#455052');
      if(bits&16)ink(g,dx+s-6,y,1,1,'#3c484c');
      ink(g,dx+((bits>>>13)%s),y,1,1,bits%2?'#485050':'#232c32');
      if((bits&7)<3)ink(g,dx+(bits%2?s+2:-3),y,1,1,'#2b363e');
    }
    for(const p of e.cones){
      const b=pose(p,e,time),x=b.x-left,y=far-b.y;
      if(y< -16 || y>g.canvas.height+60)continue;
      const light=1/(1+b.lift*.1),sx=x+2+b.lift*.4,sy=y+3+b.lift*.32;
      g.save();
      g.globalAlpha=.42*light;
      ink(g,sx-4,sy-3,9,6,'#162229');ink(g,sx-3,sy-4,7,8,'#162229');
      ink(g,sx+1,sy+2,4,3,'#19252a');
      g.restore();
      if(b.lift<6)paint(g,b,p,left,far,time);
    }
  }
  function draw(g,c,e,left,far,time){
    for(const p of e.cones){
      if(!p.flight)continue;
      const b=pose(p,e,time);
      if(b.lift>=6)paint(g,b,p,left,far,time);
    }
  }
  // Flat-shaded, low-resolution faces. Sample the centre of each pixel
  // along a scanline, keeping the reflective bands sharp while tumbling.
  function face(g,pts,color){
    let lo=Infinity,hi=-Infinity;
    for(const p of pts){lo=Math.min(lo,p[1]);hi=Math.max(hi,p[1]);}
    g.fillStyle=color;
    for(let y=Math.ceil(lo);y<hi;y++){
      let l=Infinity,r=-Infinity,A=pts.at(-1);
      for(const B of pts){
        if((A[1]>y)!==(B[1]>y)){
          const x=A[0]+(B[0]-A[0])*(y-A[1])/(B[1]-A[1]);
          l=Math.min(l,x);r=Math.max(r,x);
        }
        A=B;
      }
      if(l<r)g.fillRect(Math.ceil(l),y,Math.ceil(r)-Math.ceil(l),1);
    }
  }
  const levels=[[1,3.7],[2.4,3.3],[4,2.9],[6.2,2.35],[8.4,1.8],[10.9,1.2]];
  const paintBands=['#a2482c','#e3763d','#e6dfc4','#d95e2c','#f28946'];
  const shadeBands=['#763827','#a34126','#b9b8a9','#ac4627','#bd542e'];
  function paint(g,b,p,left,far,time){
    const sx=b.x-left,sy=far-b.y,eyeX=g.canvas.width*.5,eyeY=g.canvas.height*.60+164;
    const co=Math.cos(b.yaw),si=Math.sin(b.yaw),cs=Math.cos(b.tilt),sn=Math.sin(b.tilt);
    const h=b.lift+Math.max(4.4*Math.abs(sn)+3*cs,1.2*Math.abs(sn)-7.9*cs);
    function project(u,v,z){
      const reach=v*cs+(z-3)*sn,height=h+(z-3)*cs-v*sn;
      const x=sx+co*u+si*reach,y=sy+si*u-co*reach;
      const k=height/(405-height);
      return [x+(x-eyeX)*k,y+(y-eyeY)*k];
    }
    function base(){
      for(const dz of [0,1]){
        const plate=[[-3,-4.4],[3,-4.4],[4.4,-3],[4.4,3],[3,4.4],[-3,4.4],[-4.4,3],[-4.4,-3]];
        face(g,plate.map(q=>project(q[0],q[1],dz)),front&&dz?'#434240':'#192629');
      }
      for(const i of [-3,3]){
        const pt=project(i,-3,1);
        ink(g,pt[0],pt[1],1,1,front?'#777167':'#3f4645');
      }
    }
    const rings=levels.map(([z,r])=>{
      const points=[];
      for(let j=0;j<8;j++)points.push(project(r*Math.sin(j*pi/4),r*Math.cos(j*pi/4),z));
      return points;
    });
    const front=cs*405+sn*((eyeX-sx)*si-(eyeY-sy)*co)>0;
    if(front)base();
    for(let i=0;i<levels.length-1;i++){
      const idx=front?i:levels.length-2-i;
      for(let j=0;j<8;j++){
        const n=(j+1)%8,low=rings[idx],high=rings[idx+1];
        const corners=[low[j],low[n],high[n],high[j]];
        const [a,d,f]=corners;
        if((d[0]-a[0])*(f[1]-a[1])-(f[0]-a[0])*(d[1]-a[1])<=0)continue;
        face(g,corners,Math.sin((j+.5)*pi/4+b.yaw)>.38?shadeBands[idx]:paintBands[idx]);
      }
    }
    if(front){
      face(g,rings.at(-1),'#ef9256');
      const top=project(0,0,10.9);
      ink(g,top[0],top[1],1,1,'#8b442d');
      if(p.lamp && !p.flight){
        const flash=(time*1.35+p.seed%21*.073)%1<.39;
        ink(g,top[0]-1,top[1]-1,3,2,flash?'#f6b23a':'#995b2e');
        if(flash){
          ink(g,top[0]-3,top[1]-3,7,6,'#ffa42734');
          ink(g,top[0],top[1]-1,1,1,'#fff0ad');
        }
      }
    }else base();
  }
  function trim(g,v,ox,oy,time){
    const e=v.incident,dir=e.sign;
    const t=(time+(e.key%75)*.01)*1.43,cycle=t-Math.floor(t);
    const powered=!v.wreck;
    // Equipment rack, cab beacon, and reflective tailgate tape.
    ink(g,ox-9,oy-3,19,4,'#424848');
    ink(g,ox-7,oy-3,15,1,'#aca995');
    ink(g,ox-3,oy-2,7,2,'#74766e');
    ink(g,ox-1,oy-2,3,1,'#bdbca9');
    for(const k of [-1,1]){
      const u=7*k;
      ink(g,u-1,5,3,15,'#555851');ink(g,u-1,5,2,14,'#aaa997');
      ink(g,u-1,6,3,1,'#e3d7ad');ink(g,u-1,17,2,2,'#74756a');
      const lx=ox+k*6-2;
      const on=powered && ((cycle<.5)===(k<0));
      ink(g,lx,oy-2,5,2,on?'#e9a03b':'#a2602d');
      if(on){ink(g,lx+1,oy-2,3,1,'#ffedaa');ink(g,lx-1,oy-3,7,4,'#ffc04444');}
      for(let i=0;i<3;i++){
        ink(g,k*(i*2+1),21-i,2,2,i%2?'#953a24':'#f5ce73');
      }
    }
    // The rearward-facing arrow stands on two bolted feet behind the cab.
    const x=ox,y=12+oy;
    for(const s of [-1,1]){
      ink(g,x+s*5-1,y+3,3,16-(y+3)+3,'#353e3d');
      ink(g,x+s*5-1,y+4,1,16-(y+3)+2,'#a5a893');
    }
    ink(g,x-10,y-5,21,11,'#232f33');ink(g,x-9,y-6,19,1,'#999a87');
    ink(g,x-9,y-5,19,1,'#515955');ink(g,x-9,y-4,19,9,'#172224');
    ink(g,x-9,y+5,19,1,'#454943');
    for(const s of [-1,1])ink(g,x+s*9,y-5,1,1,'#c8c3a8');
    // Each bulb keeps an amber lens between pulses. The lit bank travels
    // along the shaft towards the open lane, then the tip flashes.
    function lamp(i,j,active){
      const x0=x+i*dir,y0=y+j;
      if(!powered){ink(g,x0,y0,1,1,'#604027');return;}
      if(active)ink(g,x0-1,y0-1,4,3,'#ffab352b');
      ink(g,x0,y0,2,1,active?'#ffde73':'#c78937');
      if(active)ink(g,x0,y0-1,1,1,'#edab42');
    }
    for(let i=0;i<=6;i++)lamp(i*2-7,0,cycle>.05*i && cycle<.72+.025*i);
    for(let j=1;j<=3;j++)for(const s of [-1,1])lamp(6-j,s*j,cycle>.29 && cycle<.9);
  }
  return {start,step,ground,draw,trim};
})();
