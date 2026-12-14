// Windfall from a roadside cabbage palm. Only the stiff petiole and
// heel of the fan can snag a wheel. The loose ends fold under a tyre.
const Tread=(()=>{
  'use strict';
  const clamp=t=>Math.max(0,Math.min(1,t));
  const drag=(t,k)=>-Math.expm1(-k*t)/k;
  const tones=[
    ['#323c30','#48533b','#646a42','#818750','#a5a45e','#c0b974','#c19354'],
    ['#34392f','#58533a','#77613d','#96794a','#b49b5e','#d3bc7c','#bc844b'],
    ['#303f34','#425940','#5d784a','#839455','#a7ad68','#c1c77a','#b88f51']
  ];
  function hash(k,n){
    const v=Math.imul(k^Math.imul(n,0x9e3779b1),0x7feb352d);
    return (v^(v>>>15))>>>0;
  }
  function start(c,e){
    const n=e.key>>>0;
    const yaw=(n&4?1:-1)*(.31+((n>>>8)%42)*.01)+(n&8?0:Math.PI);
    const m=e.tread={yaw,phase:n%628*.01,bow:n&64?1:-1,blades:[],ribs:[],flight:null,
      colors:tones[(n>>>10)%tones.length]};
    const section=c.spans?.(e.y).find(s=>s.left<e.x && e.x<s.right);
    m.min=section?section.left+20-e.x:-Infinity;
    m.max=section?section.right-20-e.x:Infinity;
    const co=Math.cos(yaw),si=Math.sin(yaw);
    for(let u=-17;u<=11;u++){
      const v=stalk(u,m);
      m.ribs.push({u,x:e.x+co*u+si*v,y:e.y-si*u+co*v,w:u<-6?1.3:u>6?2.2:3.1});
    }
    // Pleats spread from a single heel. Unequal tips and a few splits
    // interrupt the silhouette, with the undersides curled toward the wind.
    for(let i=-6;i<=6;i++){
      const k=hash(n,i+92),p=i/6;
      const len=22-8*p*p-(i && k%6===1?4:0)+(k>>9&3)-2;
      m.blades.push({i,p,len,tip:p*(11+(k>>>16)%3),curl:(k%15-7)*.24,
        tone:(k>>>19)%3,dry:k%4===1 || Math.abs(i)===6});
    }
  }
  function stalk(u,m){return m.bow*(u+3)*(u+3)*.009;}
  function catchWheel(c,e,v,cart,dt){
    const y=cart?c.distance:v.y;
    if(Math.abs(y-e.y)>44 || Math.abs(v.x-e.x)>36)return false;
    const a=(cart?c.turn:v.angle)||0,co=Math.cos(a),si=Math.sin(a);
    const vx=cart?c.velocity:v.vx||0,vy=cart?c.forwardSpeed:v.vy??v.speed??0;
    const speed=Math.hypot(vx,vy);
    if(speed<7)return false;
    const axle=(cart?7:14)*Math.sign(vy),span=cart?5:v.club==='bike'?1:8;
    const m=e.tread;
    let side=0,overlap=0,hit;
    // Sweep the wheel over the last physics step. A thin stalk should
    // feel the same at low and high frame rates.
    for(const s of [-1,1]){
      const x0=v.x+co*s*span+si*axle,y0=y-si*s*span+co*axle;
      for(const p of m.ribs){
        const x=x0-p.x,dy=y0-p.y;
        const t=Math.min(dt,Math.max(0,(vx*x+vy*dy)/(speed*speed)));
        const d=(p.w+(cart?1:1.6))**2-(x-vx*t)**2-(dy-vy*t)**2;
        if(d>overlap){overlap=d;side=s;hit=p;}
      }
    }
    if(!hit)return false;
    const bias=clamp((e.x-v.x+16)/32)*2-1;
    const turn=Math.abs(bias)>.17?bias:side*.3;
    const strength=clamp(speed/185);
    // The flexible end flattens while the wheel rolls over the stalk.
    // Slide and yaw decay rapidly as the entire leaf settles onto asphalt.
    const torque=((hit.y-e.y)*vx-(hit.x-e.x)*vy)/speed;
    m.flight={time:c.elapsed,u:hit.u,spin:torque*.56,
      vx:vx*.46+turn*speed*.22,vy:vy*.60,strength};
    if(cart){
      e.hit=c.elapsed;
      const load=hit.u<-6?.84:1;
      const pull=Math.abs(bias)>.5?Math.sign(bias):side;
      e.kick(c,pull*load*(18+14*strength)*(1-.62*clamp(vx*pull/84)));
    }
    return true;
  }
  function step(c,e,dt){
    if(e.tread.flight || Math.abs(c.distance-e.y)>650)return;
    if(catchWheel(c,e,c,true,dt))return;
    for(const v of [c.patrol,c.backup,...c.feds,...c.traffic]){
      if(v && !v.disabled && catchWheel(c,e,v,false,dt))break;
    }
  }
  function ground(g,c,e,left,far,t){
    if(Math.abs(far-e.y-g.canvas.height/2)>g.canvas.height/2+66)return;
    const m=e.tread,f=m.flight,age=f?t-f.time:-1;
    const d=Math.max(0,age),swing=drag(d,4.6);
    const yaw=m.yaw+(f?f.spin*swing:0),co=Math.cos(yaw),si=Math.sin(yaw);
    const x=e.x-left+(f?Math.max(m.min,Math.min(m.max,f.vx*swing)):0);
    const y=far-e.y-(f?f.vy*swing:0);
    const phase=t*4+m.phase;
    const air=age>0?Math.exp(-d*5):1;
    const flex=age>0?Math.sin(d*21)*Math.exp(-5*d)*f.strength:0;
    const crush=clamp(d*12);
    const eyeX=g.canvas.width*.5,eyeY=g.canvas.height*.6+164;
    const C=m.colors;
    const shadow=[],pixels=[];
    function tip(u,v,z){
      const near=f?clamp(1-Math.abs(f.u-u)/15):0;
      const buckle=flex*near;
      const h=Math.max(0,z*(1-.78*crush*near)-buckle*1.5);
      const X=x+u*co+v*si-(f?f.vx:0)*buckle*.017;
      const Y=y+u*si-v*co+(f?f.vy:0)*buckle*.024;
      const k=h/(405-h);
      return [X+(X-eyeX)*k,Y+(Y-eyeY)*k,X+1+h*.56,Y+1+h*.54];
    }
    function line(a,b,color,thick=1){
      const steps=Math.max(1,Math.ceil(Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))));
      for(let i=0;i<=steps;i++){
        const h=i/steps;
        shadow.push(Math.round(a[2]+h*(b[2]-a[2])),Math.round(a[3]+h*(b[3]-a[3])),thick);
        pixels.push(Math.round(a[0]+h*(b[0]-a[0])),Math.round(a[1]+h*(b[1]-a[1])),color,thick);
      }
    }
    const heel=tip(-5,0,1);
    for(const {i,p,len,tip:w,curl,tone,dry} of m.blades){
      const breeze=air*(.73*Math.sin(phase+p*1.4)+.29*Math.sin(phase*2.1+i*.51));
      const s=i<0?-1:1;
      const end=tip(len-5,w+curl*.6+breeze,.9+breeze+Math.abs(p));
      const ridge=tip(.61*len-5,w*.5+curl*.4,2.8+breeze*.42);
      const flap=tip(.61*len-5,w*.5+curl*.4+s*1.4,1.7);
      const edge=tip(len-7,w+curl*.6+breeze+s,.32);
      line(heel,ridge,C[0],2);line(ridge,end,C[0]);
      line(heel,flap,C[1],2);line(flap,edge,C[1]);
      line(heel,ridge,C[2+tone],2);line(ridge,end,C[2+tone]);
      line(ridge,edge,dry?C[6]:C[3]);
      if(tone!==0)line(heel,ridge,C[tone+3]);
    }
    const base=tip(-18,stalk(-18,m),.6);
    line(base,heel,'#483f30',2);
    line(tip(-17,stalk(-17,m),.5),heel,'#987049',2);
    line(base,heel,'#d4b27b');
    line(tip(-18,stalk(-18,m)-1.7,.4),tip(-15,stalk(-15,m),.5),'#b9915b');
    line(heel,tip(3,.5,2.5),'#cbad65');
    g.save();
    g.fillStyle='#101f22';g.globalAlpha=.57;g.beginPath();
    for(let i=0;i<shadow.length;i+=3){
      const w=shadow[i+2];g.rect(shadow[i],shadow[i+1],w,w);
    }
    g.fill();g.beginPath();
    g.globalAlpha=1;
    for(let i=0;i<pixels.length;i+=4){
      const w=pixels[i+3];g.fillStyle=pixels[i+2];g.fillRect(pixels[i],pixels[i+1],w,w);
    }
    g.restore();
  }
  // Leaves stay below passing carts and traffic, including after impact.
  return {start,step,ground,draw(){}};
})();
