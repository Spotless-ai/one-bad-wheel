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
  // The hazard lamps already follow the body and reflect off wet asphalt
  // in the vehicle pass. The escaping coolant is drawn over the paint.
  const width=96,height=116,field=new Float32Array(width*height);
  let paper,pixels;
  function wisp(x,y,rx,ry,shear,weight){
    const top=Math.max(1,Math.ceil(y-ry)),bottom=Math.min(height-2,Math.floor(y+ry));
    for(let j=top;j<=bottom;j++){
      const center=x+shear*(j-y),section=1-((j-y)/ry)**2;
      const left=Math.max(1,Math.ceil(center-rx)),right=Math.min(width-2,Math.floor(center+rx));
      for(let i=left;i<=right;i++){
        const w=section-((i-center)/rx)**2;
        if(w>0)field[j*width+i]+=w*w*weight;
      }
    }
  }
  function draw(g,c,e,left,far,t){
    if(!e.failure)return;
    const age=t-e.failure.t,stop=Math.min(c.elapsed,e.car.wreck?.time??Infinity)-e.failure.t;
    if(age<0 || age-stop>.96)return;
    const at={},latest=Math.min(age,stop);
    pose(e,latest,at);
    const x0=Math.round(at.x-left)-48,y0=Math.round(far-at.y)-35;
    if(x0+width<0 || x0>g.canvas.width || y0+height<0 || y0>g.canvas.height)return;
    if(!paper){
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      paper=canvas.getContext('2d');pixels=paper.createImageData(width,height);
    }
    field.fill(0);
    const side=e.dir,seed=(e.key>>>8)%127;
    const wind=(c.weather?.wind||0)*5.5;
    const p={};
    // Follow one narrow vent at the hood seam, sampled in world space.
    // Droplets retain some forward motion for an instant. A slower vehicle
    // leaves a shorter wake which lifts and drifts out past the fender.
    // Integrate backwards from the last emission so fractional frame times
    // never leave a one-frame gap between the vent and the plume.
    for(let k=0;;k++){
      const born=latest-k/60,d=age-born;
      if(born<0 || d>.96)break;
      pose(e,born,p);
      const cycle=born*15+seed+.72*Math.sin(6.8*born+seed)+.5*Math.sin(born*8.1);
      const pulse=.5+.5*Math.sin(cycle);
      const spread=1-Math.exp(-d*11),drift=1-Math.exp(-d*3.35);
      const eddy=cycle+6.7*d,spin=Math.cos(eddy);
      const reach=5.1+(4.7+1.45*pulse)*spread+drift*(5.8+1.7*spin+1.3*Math.sin(6.1*born+seed));
      const x=p.x-left-x0+side*reach+16*p.angle+wind*d*drift;
      const y=far-p.y-y0-15.7+5.1*side*p.angle-p.vy*.077*spread
        +drift*(1+1.4*Math.sin(eddy));
      const jet=.5+.5*Math.sin(cycle*1.6+1.05),pressure=ease(born/.13)*(.24+.67*pulse)*(.33+.69*jet);
      const strength=pressure*(1-ease((d-.06)/.9))*(1.03-.71*drift);
      const r=1.37+drift*(2.05+1.92*pulse)+2.2*d;
      wisp(x,y,r*.91,r*1.17,side*(.15+.28*spin),strength);
      // The outside edge rolls up faster. Secondary curls separate and
      // unravel as they move into the low pressure region behind the car.
      const orbit=(1.8+4.5*drift)*spread;
      const split=spin*.5+.5;
      const curl=Math.sin(born*25+seed)+.64*Math.cos(born*12.6+d*5.6);
      const edge=x+side*spread*(2.4+1.92*curl+1.5*spin);
      wisp(edge,y+4.8*drift,r*.56,r*.77,-side*.4*curl,strength*spread);
      wisp(x-side*spread*3.1,y+2*drift,r*.55,r,side*.34*spin,strength*.32*(1-d));
      if(d<.49){
        // A second, fine mist seeps across the top of the hood, stripping
        // away in the air over the glass well before reaching the roof.
        const lift=.5+.5*Math.sin(cycle*1.4+1.4*d);
        const u=p.x-left-x0+16*p.angle+side*(3.75-spread*(2.8+1.8*curl));
        const size=1.27+drift*3.55;
        const mist=ease(born/.13)*(1-ease(d/.49))*(.04+.19*lift);
        wisp(u,y+.7+1.5*spin,size,size*1.43,side*.17*spin,mist);
        wisp(u-side*spread*4,y+drift*4,size*.68,size*1.01,side*.42*curl,mist*.52);
      }
      wisp(x+side*orbit*(.93+.53*spin),y+orbit*Math.sin(eddy),r*.63,r*1.16,
        -side*.48*Math.sin(eddy),strength*spread*(.33+.51*split));
      wisp(x-side*orbit*(.78+.58*split),y+orbit*spin,r*.55,r*1.29,
        side*.28*spin,strength*drift*(.82-.38*split));
    }
    // Resolve a handful of lit contours together. This keeps all the fine
    // folds in one palette without stacking translucent circles on the car.
    const data=pixels.data;
    data.fill(0);
    for(let i=width;i<field.length-width;i++){
      const density=field[i];
      if(density<.075)continue;
      const light=field[i+width]+field[i+1]-field[i-width]-field[i-1];
      const tint=Math.round(clamp(.24+.32*density+.72*light)*4);
      data[4*i]=152+22*tint;data[4*i+1]=166+19*tint;data[4*i+2]=164+18*tint;
      data[4*i+3]=Math.round(6*density/(.67+density))*36;
    }
    paper.putImageData(pixels,0,0);
    g.drawImage(paper.canvas,x0,y0);
  }
  return {start,move,step,draw};
})();
