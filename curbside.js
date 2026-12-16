// A sea breeze catches an empty cart's lid on collection day. The pair
// of wheels is on the hinged side, so the open bin leans into its roll.
const Curbside=(()=>{
  'use strict';
  const clamp=x=>Math.max(0,Math.min(1,x));
  const drag=(t,k)=>-Math.expm1(-k*t)/k;
  const ease=x=>{const u=clamp(x);return u*u*(3-2*u);};
  const arc=(age,duration)=>{const u=clamp(age/duration);return 4*u*(1-u);};

  function start(c,e){
    e.release=e.at-1.17;
    const road=c.roads(e.y)[1];
    e.bin={curb:road.right+6,veer:(e.key&1?1:-1)*(3+(e.key>>>7)%5),
      phase:(e.key>>>11)%100*.01,flight:null};
  }
  function rolling(e,t){
    const b=e.bin,age=t-e.release;
    // Build speed over the first quarter second, bounce over the lip,
    // then coast to rest clear of the other lane. At e.at the body
    // crosses the reserved slot regardless of the actual lane width.
    const u=Math.max(0,age),travel=Math.min(u,1.17)+drag(Math.max(0,u-1.17),3);
    const run=(travel-.13*(1-Math.exp(-u/.13)))/(1.17-.13*(1-Math.exp(-1.17/.13)));
    const rock=arc(u-.23,.17),rest=ease((u-1.33)/.59),a=age+.26;
    const tip=.31*ease((age+.14)/.35)*(1-rest);
    const lid=Math.max(0,1.54*arc(a,.68)+.87*arc(a-.68,.45)+.52*arc(a-1.13,.34)+.17*arc(a-1.47,.20));
    return {x:b.curb+(e.x-b.curb)*run,y:e.y+b.veer*(run-1),
      lift:rock*1.1+.35*arc(u-.4,.10),lean:tip+.06*rock,
      roll:0,yaw:-b.veer/34+.08*Math.sin(4*u+b.phase),lid};
  }
  function pose(e,t){
    const f=e.bin.flight;
    if(!f || t<f.time)return rolling(e,t);
    const age=t-f.time,s=drag(age,2.2),a=clamp(age/.83);
    // Keep the original pose at contact. Angular velocity drops on the
    // first bounce and the second one leaves the bin lying on a side.
    const turn=1-(1-a)**2;
    return {x:f.x+f.vx*s,y:f.y+f.vy*s,
      lift:f.lift*(1-clamp(age/.42))+11*arc(age,.42)+3.1*arc(age-.42,.23)+.8*arc(age-.65,.14),
      lean:f.lean*(1-turn),roll:f.flip*turn+.18*Math.sin(age*37)*arc(age-.42,.35),
      yaw:f.yaw+f.spin*drag(age,3.15),lid:f.lid*(1-ease(age/.24))+
        2.13*arc(age,.46)+1.28*arc(age-.46,.27)+.3*arc(age-.73,.19)};
  }
  function contact(c,e,p,v,cart){
    const dx=p.x-v.x,dy=p.y-(cart?c.distance:v.y);
    if(Math.abs(dx)>26 || Math.abs(dy)>38)return false;
    const a=(cart?c.turn:v.angle)||0,cs=Math.cos(a),sn=Math.sin(a);
    const side=dx*cs-dy*sn,along=dx*sn+dy*cs;
    const x=Math.max(0,Math.abs(side)-(cart?6.2:v.halfWidth??10));
    const y=Math.max(0,Math.abs(along)-(cart?9.2:v.halfLength??20));
    if(x*x+y*y>4.6**2)return false;
    const vy=cart?c.forwardSpeed:v.vy??v.speed;
    if(!Number.isFinite(vy)||Math.abs(vy)<6)return false;
    const s=Math.abs(side)<.75?-1:Math.sign(side),glance=clamp(Math.abs(side)/11);
    const speed=Math.abs(vy),spin=s*(1.4+3.3*glance);
    e.bin.flight={...p,time:c.elapsed,spin,
      vx:s*(28+23*glance)+.18*(cart?c.velocity:v.vx||0)-9,
      vy:vy*(.95-.35*glance),flip:-Math.sign(vy)*Math.PI*(speed>89?1.5:.5)};
    if(cart){
      e.hit=true;
      e.kick(c,-s*(46-11*glance));
    }
    return true;
  }
  function step(c,e){
    if(e.bin.flight || Math.abs(e.y-c.distance)>620)return;
    const p=rolling(e,c.elapsed);
    if(contact(c,e,p,c,true))return;
    for(const v of [...c.traffic,c.patrol,c.backup,...c.feds]){
      if(v && !v.disabled && !v.wreck && contact(c,e,p,v,false))break;
    }
  }

  // The lid, rim and tapered tub can trade places in projection. A small
  // depth buffer lets the wheel, hinge and ribs remain on their own faces.
  const colors=['','#18323c','#254855','#285566','#346d7d','#468998','#6b9fa6','#9cbdb3',
    '#162630','#2c393f','#768584','#b8c7b4','#284045','#3f7687','#548fa3','#8db7be'];
  const depth=new Float32Array(64*64),paint=new Uint8Array(64*64);
  function triangle(a,b,c,color){
    const ux=b.x-a.x,uy=b.y-a.y,vx=c.x-a.x,vy=c.y-a.y,det=ux*vy-uy*vx;
    if(Math.abs(det)<.01)return;
    const x0=Math.ceil(Math.min(a.x,b.x,c.x)),x1=Math.floor(Math.max(a.x,b.x,c.x));
    const y0=Math.ceil(Math.min(a.y,b.y,c.y)),y1=Math.floor(Math.max(a.y,b.y,c.y));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const u=((x-a.x)*vy-(y-a.y)*vx)/det,v=((y-a.y)*ux-(x-a.x)*uy)/det;
      if(u<0 || v<0 || u+v>1.00001)continue;
      const d=a.z+(b.z-a.z)*u+(c.z-a.z)*v,i=(y+32)*64+x+32;
      if(d>=depth[i]){paint[i]=color;depth[i]=d;}
    }
  }
  function quad([a,b,c,d],color){
    triangle(a,b,c,color);triangle(c,d,a,color);
  }
  function stroke(a,b,color){
    const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)));
    for(let j=0;j<=n;j++){
      const u=j/n,x=Math.round(a.x+u*(b.x-a.x)),y=Math.round(a.y+u*(b.y-a.y));
      const z=a.z+u*(b.z-a.z),i=(y+32)*64+x+32;
      if(z+.4>=depth[i]){paint[i]=color;depth[i]=z;}
    }
  }
  function render(g,e,left,far,t,shadow){
    const p=pose(e,t),px=Math.round(p.x-left),py=Math.round(far-p.y);
    if(px< -36 || py< -48 || px>g.canvas.width+36 || py>g.canvas.height+50)return;
    const cl=Math.cos(p.lean),sl=Math.sin(p.lean),cy=Math.cos(p.yaw),sy=Math.sin(p.yaw);
    const ct=Math.cos(p.roll),st=Math.sin(p.roll),ca=Math.cos(p.lid),sa=Math.sin(p.lid);
    let low=0;
    function point(u,v,h){
      h-=6.4;
      const a=u*cl-h*sl,b=h*cl+u*sl,y=v*ct-b*st,z=b*ct+v*st;
      low=Math.min(low,z);
      return {x:a*cy-y*sy,y:-a*sy-y*cy,z};
    }
    const hinge=(u,v)=>point(-4.4+ca*u,v,13+sa*u);
    const ring=(d,w,z)=>[point(-d,-w,z),point(d,-w,z),point(d,w,z),point(-d,w,z)];
    const bottom=ring(3.3,3.6,0),rim=ring(4.5,4.6,12.8);
    const cover=[hinge(0,-4.9),hinge(9.4,-4.9),hinge(9.4,4.9),hinge(0,4.9)];
    const wheels=[-1,1].map(side=>Array.from({length:8},(_,i)=>{
      const a=i*.25*Math.PI;return point(-3.1+1.45*Math.cos(a),side*4.25,1.48+1.45*Math.sin(a));
    }));
    const lift=p.lift-low,ox=px-g.canvas.width*.5,oy=py-g.canvas.height*.6-164;
    function project(q){
      const z=lift+q.z,k=z/(405-z);
      return shadow?{x:q.x+.59*z,y:q.y+.51*z,z}:
        {x:q.x+(ox+q.x)*k,y:q.y+(oy+q.y)*k,z};
    }
    paint.fill(0);depth.fill(-Infinity);
    const foot=bottom.map(project),lip=rim.map(project),lid=cover.map(project);
    quad(foot,2);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad([foot[i],foot[j],lip[j],lip[i]],[3,4,5,2][i]);
    }
    quad(lip,8);quad(lid,13);
    for(const disc of wheels){
      const wheel=disc.map(project);
      for(let i=2;i<8;i++)triangle(wheel[0],wheel[i-1],wheel[i],8);
    }
    if(!shadow){
      const line=(a,b,color)=>stroke(project(a),project(b),color);
      for(let i=0;i<4;i++){
        stroke(lip[i],lip[(i+1)%4],i<2?4:6);
        stroke(foot[i],lip[i],i<2?2:4);
        stroke(lid[i],lid[(i+1)%4],i<2?4:7);
      }
      for(const s of [-1,1]){
        const hub=point(-3.1,4.37*s,1.48);
        line(hub,hub,10);
        line(point(-1.5,3.7*s,1.3),point(-1.5,4.6*s,11),s<0?4:6);
        line(point(2.25,3.7*s,1.3),point(2.25,4.6*s,11),s<0?4:6);
        line(hinge(1.8,2.6*s),hinge(7.9,2.6*s),6);
        line(hinge(1.9,1.7*s),hinge(7.9,1.7*s),5);
        line(hinge(0,1.7*s),hinge(0,3.3*s),9);
      }
      line(hinge(8.7,-1.4),hinge(8.7,1.4),7);
      line(hinge(2.2,0),hinge(4.1,0),15);
      line(point(-5,-3.4,12),point(-5,3.4,12),9);
    }
    g.save();g.translate(px,py);
    if(shadow)g.globalAlpha=.42-.014*p.lift;
    for(let i=0;i<paint.length;i++)if(paint[i]){
      g.fillStyle=shadow?'#14252b':colors[paint[i]];
      g.fillRect((i&63)-32,(i>>6)-32,1,1);
    }
    g.restore();
  }
  function cans(g,e,left,far,t){
    const f=e.bin.flight;
    if(!f || t<=f.time+.12)return;
    for(const side of [-1,1]){
      const age=t-f.time-(side<0?.12:.19);
      if(age<0)continue;
      const flight=drag(age,2.75),z=9*(1-clamp(age/.45))+8*arc(age,.45)+3*arc(age-.45,.21)+arc(age-.66,.12);
      const x=f.x-left+f.vx*.12+flight*(.64*f.vx+side*44);
      const y=far-f.y-f.vy*.13-flight*(.56*f.vy+side*19);
      g.fillStyle='#21323684';g.fillRect(Math.round(x+.6*z),Math.round(y+.48*z),3,2);
      g.save();g.translate(Math.round(x),Math.round(y-z*.72));g.rotate(side*drag(age,1.94)*21);
      g.fillStyle='#b1b8af';g.fillRect(-1,-1,3,2);
      g.fillStyle=side>0?'#aa4b3b':'#5c8e71';g.fillRect(-1,-1,2,2);
      g.fillStyle='#e1dfbd';g.fillRect(-1,-1,1,1);g.restore();
    }
  }
  function ground(g,c,e,left,far,t){
    render(g,e,left,far,t,true);cans(g,e,left,far,t);
  }
  function draw(g,c,e,left,far,t){render(g,e,left,far,t,false);}
  return {start,step,ground,draw};
})();
