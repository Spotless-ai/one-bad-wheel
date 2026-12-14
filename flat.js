// A failing cooling hose vents at one end of the hood. The driver coasts
// toward the edge of their own lane and puts the hazards on before braking.
const Flat=(()=>{
  'use strict';
  const clamp=x=>Math.min(1,Math.max(0,x));
  const ease=t=>clamp(t)**2*(3-2*clamp(t));
  const slope=t=>6*clamp(t)*(1-clamp(t));
  function start(c,e){
    e.dir=Math.sign(e.x-e.safeX);
    e.reach=8+(e.key>>>14)%3;
  }
  // Sample the same curve for the car body and the history of the leak.
  function pose(e,a,v){
    const f=e.failure,turn=(a-.57)/1.85,brake=(a-.78)/1.91;
    const u=clamp(brake),loss=f.vy*.47;
    v.x=f.x+e.dir*e.reach*ease(turn);
    v.vx=e.dir*e.reach*slope(turn)/1.85;
    v.y=f.y+a*f.vy-1.91*loss*(u**3*(1-.5*u)+Math.max(0,brake-1));
    v.vy=f.vy-loss*ease(brake);
    v.angle=.81*Math.atan2(v.vx,v.vy);
  }
  function move(e,time){
    const v=e.car;
    pose(e,Math.max(0,time-e.failure.t),v);
    v.turnSignal=time>=v.signalSince?'hazards':null;
    if(time>=e.failure.t+.78 && time<e.failure.t+2.69)v.lampsUntil=time+.06;
  }
  function step(c,e){
    const v=e.car;
    if(e.failure || v.wreck)return;
    if(v.y-c.distance>Math.min(264,Math.max(218,(c.forwardSpeed-v.vy)*2.65)))return;
    e.failure={x:v.x,y:v.y,vy:v.vy,t:c.elapsed};
    v.signalSince=c.elapsed+.48;
  }
  function ground(g,c,e,left,far,t){
    const v=e.car;
    if(!e.failure || v.wreck || c.state==='crash')return;
    const age=t-e.failure.t,light=t>=v.signalSince && Math.floor((t-v.signalSince)*3)%2===0;
    const braking=age>.78 && age<2.69;
    for(const s of [-1,1]){
      const x=Math.round(v.x-left+s*7-19*v.angle),y=far-Math.round(v.y)+19;
      if(braking){
        g.fillStyle='#f6583821';g.fillRect(x-4,y-1,9,6);
        g.fillStyle='#f6583810';g.fillRect(x-7,y,15,9);
      }
      if(light){
        g.fillStyle='#ffab372e';g.fillRect(x-4,y-3,10,6);
      }
    }
  }

  // Accumulate steam density on one small pixel grid. Draw each contour
  // once so overlapping wisps blend without stacks of solid sprite edges.
  const width=88,height=114,field=new Float32Array(width*height);
  let paper,pixels;
  function puff(x,y,r,weight){
    const left=Math.max(1,Math.ceil(x-r)),right=Math.min(width-2,Math.floor(x+r));
    const top=Math.max(1,Math.ceil(y-r)),bottom=Math.min(height-2,Math.floor(y+r));
    const inv=1/(r*r);
    for(let j=top;j<=bottom;j++){
      const rise=1-(j-y)*(j-y)*inv;
      for(let i=left;i<=right;i++){
        const w=rise-(i-x)*(i-x)*inv;
        if(w>0)field[j*width+i]+=w*w*weight;
      }
    }
  }
  function draw(g,c,e,left,far,t){
    if(!e.failure)return;
    const age=t-e.failure.t,stop=Math.min(c.elapsed,e.car.wreck?.time??Infinity)-e.failure.t;
    if(age<0 || age-stop>1.1)return;
    const at={};
    pose(e,Math.min(age,stop),at);
    const x0=Math.round(at.x-left)-44,y0=Math.round(far-at.y)-35;
    if(x0+width<0 || x0>g.canvas.width || y0+height<0 || y0>g.canvas.height)return;
    if(!paper){
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      paper=canvas.getContext('2d');pixels=paper.createImageData(width,height);
    }
    field.fill(0);
    const side=e.dir,seed=(e.key>>>8)%127;
    const wind=(c.weather?.wind||0)*3.2;
    const p={};
    for(let k=Math.max(0,Math.ceil((age-1.1)*40));k<=stop*40;k++){
      const born=k/40,d=age-born;
      if(d<0)break;
      pose(e,born,p);
      // As each parcel loses forward momentum it is swept along the
      // edge of the windshield. Pressure pulses feed a curling outer wake.
      const beat=seed+born*11.7,wave=beat+2*Math.sin(born*4.3);
      const emit=.54+.24*Math.sin(beat)+.14*Math.cos(beat*2.29);
      const lift=-Math.expm1(-d*5),bend=wave+d*7;
      const swirl=Math.cos(bend)*(1.6+4*d)*lift;
      const rx=side*(5.5+8*lift+swirl+3*d*Math.sin(wave*.62));
      const x=p.x-left+rx+16*p.angle+d*wind;
      const y=far-p.y-16+rx*p.angle-p.vy*.062*lift+2*lift*Math.sin(bend);
      const strength=emit*ease(born/.25)*(1-ease((d-.08)/.97));
      const radius=2.5+lift*(3+emit)+d*5.5;
      puff(x-x0,y-y0,radius,strength*.78);
      if(d>.06)puff(x-x0+side*(3+swirl)*lift,y-y0-3*lift,radius*.73,strength*.46);
    }
    const data=pixels.data;
    data.fill(0);
    for(let i=width;i<field.length-width;i++){
      const density=field[i];
      if(density<.045)continue;
      const edge=field[i+width]+field[i+1]-field[i-width]-field[i-1];
      const tint=Math.floor(clamp(.22+.24*density+.36*edge)*5);
      data[4*i]=166+15*tint;data[4*i+1]=183+12*tint;data[4*i+2]=186+10*tint;
      data[4*i+3]=Math.round(11*density/(1+density))*19;
    }
    paper.putImageData(pixels,0,0);
    g.drawImage(paper.canvas,x0,y0);
  }
  return {start,move,step,ground,draw};
})();
