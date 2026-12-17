// Thermal paper blows out of a vacant bay. The leading edge can snag
// on the basket, then the folded length pulls out into the slipstream.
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
  function leading(r,t){
    const a=t-r.at,u=ease((a+1.75)/3.5);
    const rise=ease((a+1.6)/.7)*(1-ease((a-.42)/1.1));
    return {x:r.bay+9*r.dir+2*(r.x-r.bay-9*r.dir)*u-r.dir*23*ease(a/1.8),
      y:r.y+Math.sin(a*5)*6*rise,z:1+rise*(6+3*Math.sin(a*9+.8))};
  }
  function anchor(r,c,t){
    const u=ease((t-r.caught)/.22),sn=Math.sin(c.turn),cs=Math.cos(c.turn);
    const x=r.side*5,y=5-13*u;
    return {x:c.x+x*cs+y*sn,y:c.distance+y*cs-x*sn,z:10+2*u};
  }
  function release(r,c){
    return {...anchor(r,c,c.elapsed),time:c.elapsed,vx:c.velocity*.65,vy:c.forwardSpeed*.79};
  }
  function step(c,dt){
    const r=c.receipt;if(!r)return;
    if(c.distance>r.y+840 || (r.caught===null&&c.distance>r.y+340)){c.receipt=null;return;}
    if(r.caught===null){
      if(Math.abs(c.distance-r.y)>24)return;
      const tip=leading(r,c.elapsed);
      const dx=tip.x-c.x,dy=tip.y-c.distance;
      const across=dx*Math.cos(c.turn)-dy*Math.sin(c.turn);
      const along=dx*Math.sin(c.turn)+dy*Math.cos(c.turn);
      if(Math.abs(across)>9 || along<0 || along>9)return;
      r.side=Math.sign(across)||r.dir;
      r.caught=c.elapsed;r.bend=c.turn;
      c.velocity+=r.dir*6;
    }else if(r.released===null){
      r.bend+=(c.turn-r.bend)*(-Math.expm1(-dt*8));
      const age=c.elapsed-r.caught;
      if(age>2.95 || age>.72 && Math.abs(c.velocity)>83){
        r.origin=release(r,c);r.released=c.elapsed;
      }
    }
  }
  // Integrate tangent angles along the strip. A steering motion
  // reaches the far end later than the fold nearest the basket.
  function ribbon(c,r,t){
    const age=r.caught==null?-1:t-r.caught;
    const origin=r.origin || (age>=0 && c.state==='crash'?release(r,c):null);
    const drift=origin?Math.max(0,t-origin.time):0;
    const unfold=ease((t-r.at+1.57)/1.11);
    const length=10+20*unfold+38*ease(age/1.03);
    const air=1-ease(drift/1.26);
    const motion=age<0?Math.max(r.at-1.7,Math.min(t,r.at+1.75)):
      origin?Math.min(t,origin.time+1.26):t;
    const breeze=r.phase+motion*7.4;
    const head=age<0?leading(r,t):origin||anchor(r,c,t);
    let x=head.x,y=head.y;
    if(origin){
      const coast=-Math.expm1(-2.25*Math.min(1.75,drift))/2.25;
      x+=coast*origin.vx+14*r.dir*Math.min(1.2,drift);
      y+=coast*origin.vy;
    }
    const points=[],count=Math.ceil(length/2.5);
    for(let i=0;i<=count;i++){
      const u=i/count,d=u*length;
      const path=ease((age-d*.007)/.29),fold=breeze-d*.21;
      const theta=r.dir*Math.PI*.5*(1-path)+path*(r.bend||0)+
        (.68*unfold+.27)*Math.sin(fold)*(.22+.48*u)*air+
        r.dir*.9*ease(drift/.8)*Math.cos(u*2.7);
      const z=air*Math.max(.6,head.z+Math.sin(fold*.76)*Math.min(3,d*.26)+6*Math.sin(5*drift));
      const twist=.5+.5*Math.cos(fold*.86+.4);
      points.push({x,y,z,theta,d,w:1.25+1.93*twist,twist});
      const ds=length/count;
      x-=ds*Math.sin(theta);y-=ds*Math.cos(theta);
    }
    return points;
  }
  function visible(c,r){
    return r && r.y-c.distance<(c.viewHeight||630)+70 && c.distance-r.y<830;
  }
  function ground(g,c,left,far,t){
    const r=c.receipt;if(!visible(c,r))return;
    const strip=ribbon(c,r,t);
    g.save();g.strokeStyle='#1c292a';g.lineCap='round';g.lineJoin='round';
    g.beginPath();
    for(const p of strip)g.lineTo(Math.round(p.x-left+.55*p.z),Math.round(far-p.y+.56*p.z));
    g.globalAlpha=.14;g.lineWidth=7;g.stroke();
    g.globalAlpha=.24;g.lineWidth=4;g.stroke();
    g.restore();
  }
  function draw(g,c,left,far,t){
    const r=c.receipt;if(!visible(c,r))return;
    const eyeX=g.canvas.width*.5,eyeY=g.canvas.height*.6+164;
    const strip=ribbon(c,r,t);
    // Thermal ink is washed out on the reverse. Short alternating
    // strokes suggest the till header, price column and bar code.
    for(let i=strip.length-1;i>0;i--){
      const a=strip[i],b=strip[i-1];
      for(let j=0;j<6;j++){
        const u=j/6,d=Math.floor(a.d+(b.d-a.d)*u);
        const x=a.x-left+(b.x-a.x)*u,y=far-a.y+(a.y-b.y)*u;
        const z=a.z+(b.z-a.z)*u,k=z/(405-z);
        const cx=x+(x-eyeX)*k,cy=y+(y-eyeY)*k;
        const tilt=a.theta+(b.theta-a.theta)*u;
        const sn=Math.sin(tilt),cs=Math.cos(tilt);
        const w=a.w+(b.w-a.w)*u;
        const lit=a.twist>.58,paper=lit?'#e7e0c9':a.twist>.25?'#d4d0bb':'#adafa3';
        const row=d%3===0 && d>5 && d<59;
        for(let n=-6;n<=6;n++){
          const dot=d===3||d===4?Math.abs(n)<4:row?(n>-5&&n<1||n===3):
            d>59&&d<65&&(n===-4||n===-1||n===2||n===4);
          g.fillStyle=Math.abs(n)===6?(n<0?'#f0e9d0':'#b4b7a9'):
            dot&&lit?'#99988c':paper;
          g.fillRect(Math.round(cx+n*w*cs/6),Math.round(cy-n*w*sn/6),1,1);
        }
      }
    }
  }
  return {seed,step,ground,draw};
})();
