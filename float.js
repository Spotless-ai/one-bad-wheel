// The slipstream peels a pool float up over a pickup's tailgate. The
// steering snag only comes from the ring lying in the path of a wheel.
const FloatTrip=(()=>{
  'use strict';
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
  const drag=(t,k)=>-Math.expm1(-k*t)/k;
  function start(c,e){
    e.release=null;
    e.float={dir:Math.sign(e.safeX-e.x)||1,phase:e.key%537*.01,
      reach:8+(e.key>>>13)%4,slip:0,kicked:null};
  }
  function pose(e,t){
    const f=e.float,s=f.dir,wind=t*8+f.phase;
    const p={yaw:s*.055*Math.sin(wind),flex:.8*Math.sin(wind-.4),lift:0,roll:0,fold:0};
    if(e.release===null){
      // The front of the ring peels up first, with its trailing edge
      // still caught on the top of the tailgate. The head follows last.
      const u=f.slip;
      p.x=s*1.8*u*u;p.y=12.5+9.5*u*u;
      p.lift=4.6+5.4*u*u;
      p.roll=.49*u*u;p.yaw+=s*.12*u*u;
      p.flex+=s*.93*u;
      return p;
    }
    const a=Math.max(0,t-e.release),u=clamp(a/.67),v=clamp((a-.67)/.28),w=clamp((a-.95)/.16);
    const turn=drag(a,2.15);
    p.x=f.x+s*(f.reach-.8)*(1-(1+3.2*a)*Math.exp(-4.1*a));
    p.y=f.y+f.vy*drag(a,3.6);
    // The hollow ring catches the wind, banks away from the truck
    // and rocks back on the opposite edge as the vinyl rebounds.
    p.lift=(1-u)*(10+39*u)+12*v*(1-v)+3.2*w*(1-w);
    p.roll=.49*(1-u)+.95*Math.sin(u*1.37*Math.PI)*(1-v)+.31*Math.sin(v*Math.PI);
    p.yaw+=s*(.12+turn*1.68-.13*Math.sin(12*a)*Math.exp(-2*a));
    p.flex+=s*(.93*Math.cos(11*a)+1.3*Math.sin(16*a))*(1-w)+1.5*Math.sin(20*a)*Math.exp(-1.8*a);
    p.squash=.33*Math.sin(Math.PI*clamp((a-.65)/.096))+.13*Math.sin(Math.PI*clamp((a-.932)/.077));
    if(f.kicked){
      const k=f.kicked,h=Math.max(0,t-k.time),push=drag(h,4.1);
      p.x+=k.vx*push;p.y+=k.vy*push;
      p.yaw+=k.spin*push;
      p.fold=ease(h/.12)*(.66+.34*Math.exp(-5*h));
      p.roll*=1-p.fold;p.lift*=1-p.fold;
      p.flex+=2.2*Math.sin(27*h)*Math.exp(-4*h);
    }
    return p;
  }
  function touch(c,e,p,v,cart){
    const f=e.float,dx=p.x-v.x,dy=p.y-(cart?c.distance:v.y);
    if(Math.abs(dx)>30 || Math.abs(dy)>42)return false;
    const a=(cart?c.turn:v.angle)||0,ca=Math.cos(a),sa=Math.sin(a);
    const side=dx*ca-dy*sa,along=dx*sa+dy*ca;
    // Closest point on the moving frame to the soft vinyl rim. A
    // glancing brush on a corner kicks the float away from that corner.
    const x=Math.max(0,Math.abs(side)-(cart?6.2:v.halfWidth??11));
    const y=Math.max(0,Math.abs(along)-(cart?8.6:v.halfLength??21));
    if(x*x+y*y>=8.9**2)return false;
    const sign=Math.abs(side)>1?Math.sign(side):-f.dir;
    const push=clamp(Math.abs(side)/13);
    f.kicked={time:c.elapsed,spin:sign*(2+4*push),vx:sign*(20+24*push),
      vy:(cart?c.forwardSpeed:v.vy||0)*(.67-.28*push)};
    if(cart){
      e.hit=c.elapsed;
      e.kick(c,-sign*(20-8*push)*(1-.6*clamp(-sign*c.velocity/80)));
    }
    return true;
  }
  function step(c,e,dt){
    const f=e.float,v=e.car;
    if(f.kicked)return;
    if(e.release===null){
      if(v.wreck || v.brake || v.laneChange || v.swerve)return;
      const gap=v.y-c.distance;
      // At high speeds let the slipstream take the float as soon as
      // the front wheels come into view, leaving time for a steering move.
      const releaseGap=Math.min(187,160+Math.max(0,c.forwardSpeed-158)*.42);
      f.slip=clamp((releaseGap+47-gap)/47);
      if(gap>releaseGap)return;
      e.release=c.elapsed;
      f.x=v.x+f.dir*1.8;f.y=v.y-22;f.vy=Math.max(15,v.vy-35);
    }
    if(c.elapsed-e.release<.55 || c.distance-f.y>176)return;
    const p=pose(e,c.elapsed);
    if(touch(c,e,p,c,true))return;
    for(const b of [...c.traffic,c.patrol,c.backup,...c.feds]){
      if(!b || b===v || b.disabled)continue;
      if(touch(c,e,p,b,false))return;
    }
  }
  const vinyl=['#613f4a','#8f4851','#ad5159','#c06365','#d67a77','#e99488','#f2b49d','#f3cfac'];
  function ink(g,x,y,w,h,color){
    g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function bird(g,p,s,shadow){
    const co=Math.cos(p.yaw),si=Math.sin(p.yaw);
    const squash=p.squash||0;
    const wide=10.25+.74*p.fold+1.3*squash;
    const deep=9.45-3.1*p.fold-6.5*(1-Math.cos(p.roll))+2*squash;
    const tilt=Math.sin(p.roll);
    // Use a single shadow mask where neck, beak and ring overlap.
    const seam=shadow?(x,y,w,h)=>g.rect(Math.round(x),Math.round(y),w,h):
      (x,y,w,h,tone)=>ink(g,x,y,w,h,vinyl[tone]||tone);
    // Shade the tube across both radii. The inner rim gets its own dark
    // seam, and the lit strip runs around the top of the inflated skin.
    for(let y=-13;y<=13;y++)for(let x=-13;x<=13;x++){
      const u=(x*co+y*si)/wide,v=(y*co-x*si)/deep;
      const radius=Math.sqrt(u*u+v*v),hole=.46-p.fold*.21-.29*Math.abs(tilt);
      if(radius>1 || radius<hole)continue;
      const d=(radius-.73)*3.7,side=(x*.46+y*.81)/9;
      const shine=4.4-2.9*d*d-2.65*d*side+.46*Math.cos(12*u)*p.fold-v*tilt*1.8;
      let k=Math.max(0,Math.min(6,Math.round(shine)));
      if(radius>.92 || radius<hole+.063)k=Math.max(0,k-1);
      if(v<-.46 && u<.24 && radius>.69 && radius<.81)k=6;
      if(p.fold>.34 && Math.floor((u+v*.7)*6)%3===0)k=Math.max(1,k-2);
      seam(x,y,1,1,k);
    }
    const xy=(u,v)=>[u*co-v*si,u*si+v*co];
    // Pressed seams on the wings and a raised, swept tail.
    for(const side of [-1,1]){
      for(let j=-4;j<=4;j++){
        const [x,y]=xy(side*(7.85-j*j*.095),j*deep*.113);
        seam(x-1,y,3,2,j<3?3:1);
        seam(x-1,y,2,1,j<2?5:4);
        if(j<1)seam(x-1,y,1,1,6);
      }
    }
    const [tail,b]=xy(0,deep*.72+tilt*1.3);
    seam(tail-2,b-1,5,5,1);seam(tail-2,b-1,4,4,4);
    seam(tail-1,b,2,4,5);seam(tail-2,b,1,2,6);
    // The head lags behind the ring. Project the curved neck toward
    // the light on the ground and up toward the camera on the sprite.
    const [base,rim]=xy(-s*3.7,-deep*.58);
    const up=shadow?7:-10,reach=(1-.83*p.fold)*(1-squash);
    const point=u=>{
      const [dx,dy]=xy((p.flex*u-s*(3.2*Math.sin(u*4)+1.25*u))*reach-s*5*u*p.fold,
        (tilt*3.8-1.1)*u*reach);
      return [base+dx+(shadow?8*u*reach:0),rim+dy+up*u*reach*Math.cos(p.roll*.63)];
    };
    for(let layer=0;layer<3;layer++)for(let j=0;j<14;j++){
      const [x,y]=point(j/13);
      if(!layer)seam(x-2,y-2,5,5,1);
      if(layer===1)seam(x-2,y-2,4,4,4);
      if(layer===2)seam(x-1,y-1,1,2,6);
    }
    let [hx,hy]=point(1);hx=Math.round(hx);hy=Math.round(hy);
    const mark=(u,v,w,h,k)=>seam(hx+(s>0?u:1-u-w),hy+v,w,h,k);
    mark(-3,-1,7,4,1);mark(-2,-2,5,6,2);
    mark(-3,-1,6,3,4);mark(-2,-2,5,3,5);mark(-1,-2,3,1,7);
    mark(1,-1,2,2,'#f4c0a0');mark(1,-1,1,1,'#302b37');
    mark(3,0,2,3,'#ded0ad');mark(4,0,2,1,'#f6e7c3');
    mark(5,1,2,3,'#242934');mark(6,2,2,3,'#1a232c');mark(6,5,1,1,'#1a232c');
  }
  function trim(g,v,ox,oy,t){
    const e=v.incident,f=e.float;
    g.save();g.translate(Math.round(ox*.5),Math.round(oy*.5));
    ink(g,-7,6,15,14,'#374444');
    for(let x=-6;x<=6;x+=3)ink(g,x,7,1,12,'#53615c');
    // A rolled striped beach towel strapped against the front of the bed.
    ink(g,-6,6,12,5,'#253b3d');ink(g,-6,6,12,4,'#547e82');
    for(const x of [-4,2])ink(g,x,6,2,4,'#d4c39e');
    ink(g,-5,6,10,1,'#9baea0');ink(g,-1,5,1,6,'#a18a66');
    if(e.release===null){
      const p=pose(e,t),k=p.lift/(405-p.lift),m=g.getTransform();
      // Share the world projection with the airborne sprite right up
      // to the release tick, including when the camera pans sideways.
      const x=p.x-Math.round(ox*.5),y=p.y-Math.round(oy*.5);
      g.translate(Math.round(x+(m.e+x-g.canvas.width*.5)*k),Math.round(y+(m.f+y-g.canvas.height*.6-164)*k));
      bird(g,p,f.dir,false);
    }
    g.restore();
  }
  function layer(g,e,left,far,t,upper){
    if(e.release===null)return;
    const p=pose(e,t),x=p.x-left,y=far-p.y;
    if(y>g.canvas.height+44 || y< -25)return;
    if(!upper){
      g.save();g.translate(Math.round(x+1+p.lift*.52),Math.round(y+2+p.lift*.56));
      g.globalAlpha=(.48-.017*p.lift)*ease((t-e.release)/.16);g.fillStyle='#101e24';g.beginPath();
      bird(g,p,e.float.dir,true);g.fill();g.beginPath();g.restore();
    }
    if((p.lift>1.7)!==upper)return;
    const k=p.lift/(405-p.lift);
    g.save();
    g.translate(Math.round(x+(x-g.canvas.width*.5)*k),Math.round(y+(y-g.canvas.height*.6-164)*k));
    bird(g,p,e.float.dir,false);g.restore();
  }
  function ground(g,c,e,left,far,t){layer(g,e,left,far,t,false);}
  function draw(g,c,e,left,far,t){layer(g,e,left,far,t,true);}
  return {start,step,trim,ground,draw};
})();
