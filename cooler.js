// A loose ice chest rides down an open tailgate. Its hinged lid opens
// on the first bounce, spilling the load across part of the passing gap.
const Cooler=(()=>{
  'use strict';
  const clamp=t=>Math.max(0,Math.min(1,t));
  const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
  const glide=(t,k)=>-Math.expm1(-t*k)/k;
  const drop=.248;
  function start(c,e){
    e.load={side:Math.sign(e.safeX-e.x)||-1,slip:0,cubes:[],cracked:false};
  }
  function airborne(t,v){
    for(let i=0;i<3;i++){
      if(t<v/90)return t*(v-90*t);
      t-=v/90;v*=.41;
    }
    return 0;
  }
  function pose(b,time){
    const a=b.release,s=b.side,t=Math.max(0,time-a.t),u=clamp(t/drop);
    const travel=Math.max(0,t-drop),coast=glide(travel,3.25);
    // The near edge strikes first. The latch springs open while the
    // base rocks back onto the road, then the lid catches on its straps.
    const pitch=.1+.48*u-.84*ease(travel/.14)+.26*ease((travel-.14)/.2);
    const lid=(2.16+.38*Math.cos(22*travel-4)*Math.exp(-4*travel))*ease(travel/.19);
    const p={x:a.x+s*(7*u+47*coast),y:a.y+a.vy*(drop*u+.73*coast),
      z:3.9*(1-u*u)+airborne(travel,21),pitch,lid,
      angle:s*(.09+.28*u+2.54*coast),roll:s*(.28*u-.47*ease(travel/.12)+.19*ease((travel-.12)/.19))};
    const h=b.hit;
    if(!h||time<h.t)return p;
    const age=time-h.t,d=glide(age,3.2);
    return {x:h.x+h.vx*d,y:h.y+h.vy*d,z:h.z*Math.exp(-age*18)+airborne(age,33),
      lid:h.lid+.55*Math.sin(19*age)*Math.exp(-age*4),pitch:h.pitch*Math.exp(-age*15)+
        .84*Math.sin(age*15)*Math.exp(-age*5),angle:h.angle+h.spin*d,
      roll:h.roll*Math.exp(-age*12)+h.spin*.07*Math.sin(age*12)*Math.exp(-age*4)};
  }
  function spill(b,p,t,key,count){
    for(let i=0;i<count;i++){
      const k=Math.imul(key+i*529,0x9e3779b1)>>>0;
      const angle=i*2.39996+k%17*.08;
      const speed=13+(k>>>12)%23;
      const vx=speed*Math.cos(angle)+b.side*16,vy=speed*Math.sin(angle);
      b.cubes.push({x:p.x+b.side*3,y:p.y-2,t,vx,vy,up:12+(k>>>17)%19,
        k,drag:1.5+(k>>>6)%13*.06,z:4});
    }
  }
  function cubePose(bit,t){
    const age=t-bit.t,d=glide(age,bit.drag);
    return {x:bit.x+bit.vx*d,y:bit.y+bit.vy*d,z:bit.z*Math.exp(-age*11)+airborne(age,bit.up)};
  }
  function touches(p,x,y,a,w,h){
    const dx=x-p.x,dy=y-p.y;
    if(Math.abs(dx)>42 || Math.abs(dy)>42)return false;
    const ca=Math.cos(a),sa=Math.sin(a),cs=Math.cos(p.angle),sn=Math.sin(p.angle);
    const u=Math.abs(ca*cs+sa*sn),v=Math.abs(sa*cs-ca*sn);
    return Math.abs(dx*ca-dy*sa)<w+6.3*u+4.2*v && Math.abs(dx*sa+dy*ca)<h+4.2*u+6.3*v &&
      Math.abs(dx*cs-dy*sn)<6.3+w*u+h*v && Math.abs(dx*sn+dy*cs)<4.2+w*v+h*u;
  }
  function deflect(c,e,p,x,vx,vy,player){
    const b=e.load;
    const side=Math.sign(x-p.x)||b.side;
    const strength=Math.min(1,Math.hypot(vx,vy)/158);
    b.hit={...p,t:c.elapsed,vx:vx*.38-side*68*strength,vy:vy*.56,spin:side*(6+7*strength)};
    spill(b,p,c.elapsed,e.key+71,6);
    if(player){
      e.hit=c.elapsed;
      e.kick(c,side*(40+14*strength));
    }
  }
  function step(c,e){
    const b=e.load,t=c.elapsed,v=e.car;
    if(!b.release){
      if(v.wreck || v.laneChange || v.brake || v.swerve)return;
      const ahead=v.y-c.distance;
      const threshold=Math.min(203,Math.max(178,c.forwardSpeed*.84+26));
      const span=Math.max(25,(c.forwardSpeed-v.vy)*.36);
      b.slip=clamp(1-(ahead-threshold)/span);
      if(b.slip<1)return;
      // Interpolate the release time to keep the drop in the same place
      // at different simulation rates.
      const late=Math.max(0,(threshold-ahead)/Math.max(1,c.forwardSpeed-v.vy));
      b.release={t:t-late,x:v.x+b.side,y:v.y-25-v.vy*late,vy:Math.max(9,v.vy-32)};
    }
    const landing=b.release.t+drop;
    if(t<landing)return;
    if(!b.cracked){
      b.cracked=true;
      spill(b,pose(b,landing),landing,e.key,20);
    }
    if(!b.hit){
      const p=pose(b,t);
      if(touches(p,c.x,c.distance,c.turn,6.45,8.6)){
        deflect(c,e,p,c.x,c.velocity,c.forwardSpeed,true);
      }else{
        for(const car of [...c.traffic,c.patrol,c.backup,...c.feds]){
          if(!car||car===v||car.disabled)continue;
          if(touches(p,car.x,car.y,car.angle||0,car.halfWidth??10,car.halfLength??21)){
            deflect(c,e,p,car.x,car.vx||0,car.vy||0,false);break;
          }
        }
      }
    }
    // Only cubes under a wheel affect grip. Loose pieces are swept aside
    // individually; the first contact starts one short, recoverable slide.
    if(t-landing<2.4){
      const cs=Math.cos(c.turn),sn=Math.sin(c.turn);
      for(const bit of b.cubes){
        if(bit.moved)continue;
        const q=cubePose(bit,t),dx=q.x-c.x,dy=q.y-c.distance;
        const side=dx*cs-dy*sn,fore=dx*sn+dy*cs;
        if(q.z>1.4||Math.abs(Math.abs(side)-5.5)>2.5||Math.abs(Math.abs(fore)-7)>3.8)continue;
        Object.assign(bit,q,{moved:true,t,vx:Math.sign(side)*32+c.velocity*.33,vy:c.forwardSpeed*.38,up:15});
        if(!b.slide&&!e.hit)b.slide={t,sign:Math.sign(side)};
      }
    }
    if(b.slide){
      const u=(t-b.slide.t)/.48,f=ease(u*8)*(1-ease((u-.33)/.67));
      e.grip=1-.48*f;e.wind=b.slide.sign*28*f;e.yaw=b.slide.sign*.065*f;
      if(u>=1)b.slide=null;
    }
  }
  function ink(g,x,y,w,h,color){
    g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h);
  }
  // Rasterize the painted enamel, recessed lining and lid in the same
  // perspective as the pickup. No subpixel edges when it spins.
  function chest(g,p,x,y,shadow=false){
    const co=Math.cos(p.angle),si=Math.sin(p.angle);
    const cp=Math.cos(p.pitch),sp=Math.sin(p.pitch),cr=Math.cos(p.roll),sr=Math.sin(p.roll);
    const foot=6*Math.abs(sr)*cp+4*Math.abs(sp);
    const eyeX=x-g.canvas.width*.5,eyeY=y-g.canvas.height*.6-164;
    function point(u,v,h){
      const r=u*cr+h*sr,q=h*cr-u*sr,s=v*cp+q*sp,z=p.z+foot+q*cp-v*sp;
      const a=r*co-s*si,b=s*co+r*si,k=z/(405-z);
      return shadow?[x+a+z*.49,y+b+z*.55]:[x+a+(eyeX+a)*k,y+b+(eyeY+b)*k];
    }
    function quad(a,b,d,e,tint){
      const corners=[a,b,d,e];
      const low=Math.min(a[1],b[1],d[1],e[1]),high=Math.max(a[1],b[1],d[1],e[1]);
      for(let row=Math.round(low);row<=Math.round(high);row++){
        const py=Math.max(low,Math.min(row,high));
        let l=Infinity,r=-Infinity;
        for(let j=0;j<4;j++){
          const [x0,y0]=corners[j],[x1,y1]=corners[(j+1)%4];
          if(y0===y1 || py<Math.min(y0,y1)||py>Math.max(y0,y1))continue;
          const px=x0+(x1-x0)*(py-y0)/(y1-y0);
          l=Math.min(l,px);r=Math.max(r,px);
        }
        if(r>=l)ink(g,l,row,Math.round(r)-Math.round(l)+1,1,shadow?'#172629':tint);
      }
    }
    const top=(w,d,z,tint)=>quad(point(-w,-d,z),point(w,-d,z),point(w,d,z),point(-w,d,z),tint);
    const front=(l,r,z,h,tint)=>quad(point(l,4,z),point(r,4,z),point(r,4,h),point(l,4,h),tint);
    const lid=(u,v,h=0)=>point(u,-4+v*Math.cos(p.lid)-h*Math.sin(p.lid),5.5+v*Math.sin(p.lid)+h*Math.cos(p.lid));
    const panel=(l,r,n,f,z,tint)=>quad(lid(l,n,z),lid(r,n,z),lid(r,f,z),lid(l,f,z),tint);
    top(6,4,0,'#512e2c');
    for(const d of [-6,6]){
      quad(point(d,-4,0),point(d,4,0),point(d,4,5.5),point(d,-4,5.5),d>0?'#853c34':'#be5540');
    }
    front(-6,6,.6,5.5,'#a73c31');
    front(-5,5,1.8,5,'#cb4936');
    front(-1,1,3,4,'#ead6b4');
    top(6,4,5.5,'#df654a');
    top(5,3,5.5,'#d6d5bf');
    top(4,2,5.5,'#455d62');
    if(p.lid>.24&&!shadow){
      for(const [u,v] of [[-3,-1],[1,0],[2,-1],[-1,1]]){
        const [i,j]=point(u,v,5.5);ink(g,i,j,2,1,'#a5c8c7');
      }
    }
    const under=p.lid>1.04;
    quad(lid(-6,8),lid(6,8),lid(6,8,1.2),lid(-6,8,1.2),'#929a91');
    panel(-6,6,0,8,under?0:1.2,under?'#d5d6c8':'#ece6d2');
    panel(-5,5,1,7,under?0:1.2,under?'#919f9c':'#c9cec0');
    panel(-4,4,2,6,under?0:1.2,under?'#b4bfb2':'#dedfcd');
    if(!under)panel(-2,2,3,4,1.2,'#a8b0a6');
  }
  function trim(g,v,ox,oy){
    const b=v.incident.load;
    const tx=Math.round(ox/2),ty=Math.round(oy/2);
    ink(g,tx-7,ty+19,15,7,'#343f42');
    for(let x=-6;x<=6;x+=3)ink(g,tx+x,ty+20,1,5,'#59635e');
    ink(g,tx-7,ty+25,15,1,'#a7a796');
    // Rolled beach towel against the cab, held by a single webbing strap.
    ink(g,tx-6,ty+6,12,4,'#34555c');ink(g,tx-6,ty+6,11,3,'#507f82');
    ink(g,tx-5,ty+6,10,1,'#8ba4a0');
    for(const x of [-4,3])ink(g,tx+x,ty+6,1,3,'#c0bfa5');
    ink(g,tx,ty+6,2,4,'#3e4843');
    if(b.release)return;
    const u=b.slip*b.slip;
    const m=g.getTransform(),p={angle:b.side*.09*u,pitch:.1*u,roll:0,lid:0,z:3.9};
    // Work in screen pixels here too, so the cooler doesn't change size
    // or jump sideways on the frame it separates from the tailgate.
    const x=b.side*u,y=15+10*u;
    g.save();g.resetTransform();
    chest(g,p,m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f);
    g.restore();
  }
  function layer(g,c,e,left,far,t,upper){
    const b=e.load;
    if(!b.release)return;
    const p=pose(b,t),x=p.x-left,y=far-p.y;
    if(y> -30&&y<g.canvas.height+50){
      if(!upper){
        g.save();g.globalAlpha=.34*ease((t-b.release.t)/.09);
        chest(g,p,x,y,true);g.restore();
      }
      if((p.z>1.4)===upper)chest(g,p,x,y);
    }
    for(const bit of b.cubes){
      const q=cubePose(bit,t),u=q.x-left,v=far-q.y;
      if(v< -10||v>g.canvas.height+22)continue;
      if(!upper)ink(g,u+q.z*.49,v+1+q.z*.55,2,1,'#202f37ac');
      if((q.z>1.4)!==upper)continue;
      const k=q.z/(405-q.z),px=u+(u-g.canvas.width*.5)*k,py=v+(v-g.canvas.height*.6-164)*k;
      ink(g,px,py,2,2,'#7babbbbc');
      ink(g,px,py,1+(bit.k&1),1,(bit.k&8)?'#c6dcdb':'#abd3d8');
    }
  }
  return {start,step,trim,
    ground(g,c,e,left,far,t){layer(g,c,e,left,far,t,false);},
    draw(g,c,e,left,far,t){layer(g,c,e,left,far,t,true);}
  };
})();
