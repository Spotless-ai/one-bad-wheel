// Windblown paper can briefly catch on a wire. It has no steering force.
const Receipt=(()=>{
  'use strict';
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>clamp(x)**2*(3-2*clamp(x));
  function seed(c,lotTimeAt,hash){
    const n=hash(c.seed,47124);
    if(n%100>=20 || c.loose)return null;
    // Prefer an empty bay. If those all have cars about to pull across
    // them, use the gap between two bumpers, beside the parking stripe.
    for(let i=0;i<68;i++){
      const slot=((n>>>8)+i*13)%34,dir=slot%2?-1:1;
      const bay=dir>0?27:164,y=(5+(slot>>1))*78+(dir>0?30:26)+(i>=34?39:0);
      if(c.flock && Math.abs(c.flock.y-y)<190 ||
         c.parked.some(v=>v.x===bay && v.y===y))continue;
      const at=lotTimeAt(y);
      if(c.lotTraffic.some(v=>Math.abs(v.startY-y)<54 ||
          Math.abs(v.startY+40*Math.max(0,at-v.startTime-.25)-y)<99))continue;
      const x=95+(n>>>18)%19-9;
      return {x,y,bay,dir,at,phase:(n>>>25)*.05,caught:null,released:null};
    }
    return null;
  }
  // The till slip is less than two pixels wide. Preserve its length
  // when it turns edge-on, catches on the wire or tumbles back to earth.
  function leading(r,t){
    const a=t-r.at,u=ease((a+1.75)/3.5);
    const rise=ease((a+1.6)/.7)*(1-ease((a-.42)/1.1));
    return {x:r.bay+9*r.dir+2*(r.x-r.bay-9*r.dir)*u-r.dir*23*ease(a/1.8),
      y:r.y+Math.sin(a*5)*6*rise,z:rise*(6+2*Math.cos(a*9))};
  }
  function anchor(r,c,t){
    const dt=t-r.caught,u=ease(dt/.14),v=ease(dt/.32);
    const sn=Math.sin(c.turn),cs=Math.cos(c.turn);
    const x=r.across+(r.side*6.3-r.across)*u;
    const y=r.along+(-5-r.along)*v;
    return {x:c.x+x*cs+y*sn,y:c.distance+y*cs-x*sn,z:r.z+(9-r.z)*u};
  }
  function release(r,c){
    return {...anchor(r,c,c.elapsed),time:c.elapsed,
      vx:c.velocity*.72+r.side*11,vy:c.forwardSpeed*.76};
  }
  function step(c,dt){
    const r=c.receipt;if(!r)return;
    if(c.distance>r.y+(r.caught==null?300:550)){c.receipt=null;return;}
    if(r.caught==null){
      if(Math.abs(c.distance-r.y)>24)return;
      const tip=leading(r,c.elapsed),dx=tip.x-c.x,dy=tip.y-c.distance;
      const sn=Math.sin(c.turn),cs=Math.cos(c.turn);
      const across=dx*cs-dy*sn,along=dx*sn+dy*cs;
      if(Math.abs(across)>7.1||along<0||along>9)return;
      Object.assign(r,{side:Math.sign(across)||r.dir,across,along,z:tip.z,
        caught:c.elapsed,bend:c.turn});
    }else if(r.released==null){
      r.bend+=(c.turn-r.bend)*(-Math.expm1(-dt*12));
      const age=c.elapsed-r.caught;
      if(age>.86 || age>.36 && Math.abs(c.velocity)>62){
        r.origin=release(r,c);r.released=c.elapsed;
      }
    }
  }
  function ribbon(c,r,t){
    const age=r.caught==null?-1:t-r.caught;
    const origin=r.origin || (age>=0 && c.state==='crash'?release(r,c):null);
    const drift=origin?clamp((t-origin.time)/.78)*.78:0;
    const clock=origin?origin.time+drift:age<0?Math.max(r.at-1.6,Math.min(t,r.at+1.6)):t;
    const head=age<0?leading(r,t):origin||anchor(r,c,t);
    const coast=-Math.expm1(-5*drift)/5;
    let x=head.x+coast*(origin?.vx||0)+r.dir*13*drift;
    let y=head.y+coast*(origin?.vy||0);
    const air=1-ease(drift/.78),roll=r.phase+clock*13;
    const height=air*(head.z+3*Math.sin(drift*7));
    const points=[];
    for(let i=0;i<=8;i++){
      const u=i/8,pin=ease((age-.05*u)/.17),wave=roll-2.8*u;
      const theta=(1-pin)*r.dir*(1.55+.33*Math.sin(roll*.57))+
        pin*((r.bend||0)-.23*(r.side||0))+r.dir*drift*5+.36*u*Math.sin(wave);
      const twist=.5+.5*Math.cos(wave+drift*11);
      const pitch=.63*Math.sin(wave)*Math.min(1,height/2);
      const z=Math.max(0,height+1.4*u*pitch);
      points.push({x,y,z,theta,w:.28+.48*twist,twist});
      x-=.92*Math.sin(theta)*Math.cos(pitch);
      y-=.92*Math.cos(theta)*Math.cos(pitch);
    }
    return points;
  }
  function visible(c,r){
    return r && r.y-c.distance<(c.viewHeight||630)+55 && c.distance-r.y<550;
  }
  function ground(g,c,left,far,t){
    const r=c.receipt;if(!visible(c,r))return;
    const strip=ribbon(c,r,t);
    g.save();g.fillStyle='#1d2829';g.globalAlpha=.32;
    for(const p of strip)g.fillRect(Math.round(p.x-left+.55*p.z),Math.round(far-p.y+.56*p.z),1,1);
    g.restore();
  }
  function draw(g,c,left,far,t){
    const r=c.receipt;if(!visible(c,r))return;
    const eyeX=g.canvas.width*.5,eyeY=g.canvas.height*.6+164;
    const strip=ribbon(c,r,t);
    for(let i=strip.length-1;i>=0;i--){
      const p=strip[i],x=p.x-left,y=far-p.y,k=p.z/(405-p.z);
      const cx=x+(x-eyeX)*k,cy=y+(y-eyeY)*k;
      g.fillStyle=p.twist>.6?'#dedcca':p.twist>.23?'#c6c8bc':'#969e95';
      const ix=Math.round(cx),iy=Math.round(cy);
      g.fillRect(ix,iy,1,1);
      if(p.w>.42){
        if(i===5)g.fillStyle='#898f85';
        // Widen by at most one neighbouring pixel across the fold.
        const sn=Math.sin(p.theta),cs=Math.cos(p.theta);
        if(Math.abs(cs)>Math.abs(sn))g.fillRect(ix+Math.sign(cs),iy,1,1);
        else g.fillRect(ix,iy-Math.sign(sn),1,1);
      }
    }
  }
  return {seed,step,ground,draw};
})();
