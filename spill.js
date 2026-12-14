// The crate and its shadow share a continuous flight, from the pickup's
// liner to the asphalt. Time here is the same simulation clock used by
// the moving traffic. Rendering can carry on through a cart crash.
const Spill=(()=>{
  'use strict';
  const clamp=x=>Math.min(1,Math.max(0,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
  const flight=.365;
  const tones=['#ba662e','#e6903f','#d67931','#efac4d','#cf8137'];
  const fruit=[[-4,-2],[0,-2],[4,-2],[-4,2],[0,2],[4,2],[-2,0],[2,0]];
  const mix=(a,b,t)=>a+(b-a)*t;
  function ink(g,x,y,w,h,color){
    g.fillStyle=color;
    g.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function line(g,x,y,u,v,color){
    const n=Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v)))||1;
    for(let i=0;i<=n;i++)ink(g,mix(x,u,i/n),mix(y,v,i/n),1,1,color);
  }
  function orange(g,x,y,k,shine=1){
    const p=tones[k%tones.length];
    ink(g,x-1,y,3,1,'#8d4d28');ink(g,x,y-1,1,3,'#8d4d28');
    ink(g,x,y-1,1,2,p);ink(g,x-1,y,2,1,p);
    if(shine>.46)ink(g,x-1,y-1,1,1,'#efb268');
    if(k%4===0)ink(g,x,y-2,1,1,'#83904a');
  }
  function start(c,e){
    const dir=Math.sign(e.safeX-e.x)||1;
    e.load={dir,reach:Math.min(27,Math.abs(e.safeX-e.x)*.51)+(e.key%5-2)*.7,
      slipping:0,loose:null,broken:null,bits:[],cracked:false};
  }
  // The entire box pivots on its trailing corner on the first bounce.
  // Fall, rebound and settle meet at the same road height.
  function pose(load,time){
    const a=load.loose,t=Math.max(0,time-a.time),side=load.dir;
    const u=clamp(t/flight),v=clamp((t-flight)/.205),w=clamp((t-flight-.205)/.14);
    const roll=side*(.12+u*u*.71-.96*ease(v)+.13*ease(w));
    const lift=(1-u)*(5+12*u)+v*(1-v)*10+w*(1-w)*3;
    const drift=t<flight?t:flight+.215*(1-Math.exp(-(t-flight)/.215));
    const yaw=side*(.09+.84*drift);
    return {x:a.x+side*(load.reach-1.5)*drift/(flight+.215),y:a.y+a.vy*drift,
      lift,roll,yaw,t};
  }
  // A few loose oranges escape the slats on landing. A wheel strike
  // pitches the rest forward and snaps the two ends of the box apart.
  function scatter(load,box,time,k,vx,vy,breaking){
    const n=breaking?13:3;
    for(let i=0;i<n;i++){
      const h=(Math.imul(k+i*1531,0x9e3779b9)>>>0);
      const ang=(i+1)*2.39996+(k%93)*.067+((h>>>6)%41)*.011;
      const radius=breaking?32+h%53:11+h%35;
      const wood=breaking && i>4;
      const x=box.x+(breaking?Math.cos(ang)*5:load.dir*6),y=box.y+Math.sin(ang)*3;
      load.bits.push({x,y,time,k:h,wood,
        vx:Math.cos(ang)*radius+vx*(wood?.47:.66)+(breaking?0:load.dir*8),
        vy:Math.sin(ang)*radius+vy*(wood?.41:.54),
        up:breaking?21+(h>>>8)%50:18+(h>>>8)%26,
        spin:(h&256?-1:1)*(4+(h>>>13)%17),angle:ang});
    }
  }
  function step(c,e,dt){
    const load=e.load,v=e.car,time=c.elapsed;
    if(!load || load.broken)return;
    if(!load.loose){
      if(v.wreck || v.laneChange || v.brake || v.swerve)return;
      const ahead=v.y-c.distance;
      load.slipping=clamp((215-ahead)/31);
      if(ahead>184)return;
      // Carry some forward velocity over the tailgate even though the
      // box was already sliding backward across the truck bed.
      load.loose={time,x:v.x+load.dir*1.5,y:v.y-20,vy:Math.max(12,v.vy-35)};
    }
    const p=pose(load,time);
    if(p.t<flight)return;
    if(!load.cracked){
      load.cracked=true;
      const at=load.loose.time+flight;
      scatter(load,pose(load,at),at,e.key,0,load.loose.vy,false);
    }
    const dy=p.y-c.distance;
    if(dy< -310)return;
    const co=Math.cos(p.yaw),si=Math.sin(p.yaw);
    // Test the rotated footprint of both bodies, not the cast shadow.
    const intersects=(x,y,yaw,hw,hl)=>{
      const dx=x-p.x,dy=y-p.y;
      if(Math.abs(dx)>48 || Math.abs(dy)>48)return false;
      const ca=Math.cos(yaw),sa=Math.sin(yaw);
      const u=Math.abs(ca*co+sa*si),w=Math.abs(sa*co-ca*si);
      return Math.abs(dx*co-dy*si)<6.6+hw*u+hl*w &&
        Math.abs(dx*si+dy*co)<4.7+hw*w+hl*u &&
        Math.abs(dx*ca-dy*sa)<hw+6.6*u+4.7*w &&
        Math.abs(dx*sa+dy*ca)<hl+6.6*w+4.7*u;
    };
    if(intersects(c.x,c.distance,c.turn,6.5,8.4)){
      load.broken=e.hit=time;
      scatter(load,p,time,e.key+301,c.velocity,c.forwardSpeed,true);
      // The loaded side of the cart catches. The free wheels keep going
      // toward clear pavement. A driver already steering out gets less kick.
      const dir=load.dir;
      e.kick(c,dir*Math.max(0,62-Math.max(0,c.velocity*dir)*.71));
      return;
    }
    for(const other of [...c.traffic,c.patrol,c.backup,...c.feds]){
      if(!other || other===v || other.disabled)continue;
      if(!intersects(other.x,other.y,other.angle||0,other.halfWidth??11,other.halfLength??21))continue;
      load.broken=time;
      scatter(load,p,time,e.key+301,other.vx||0,other.vy||0,true);
      break;
    }
  }
  // Project the box's wooden slats in local space, then yaw the load as
  // it skates across the road. Colours are shared by cargo and splinters.
  function crate(g,roll,cracked,k){
    const cs=Math.cos(roll),ss=Math.sin(roll);
    const foot=6.5*Math.abs(ss);
    const pt=(x,y,z)=>[x*cs+z*ss,y-(foot-x*ss+z*cs)*.52];
    const stick=(a,b,color)=>line(g,...pt(...a),...pt(...b),color);
    const face=(a,b,c,d,color)=>{
      const pts=[a,b,c,d].map(q=>pt(...q));
      for(let y=Math.floor(Math.min(...pts.map(p=>p[1])));y<=Math.ceil(Math.max(...pts.map(p=>p[1])));y++){
        let lo=Infinity,hi=-Infinity;
        for(let j=0;j<4;j++){
          const [x0,y0]=pts[j],[x1,y1]=pts[(j+1)%4];
          if(y0===y1 || y<Math.min(y0,y1) || y>Math.max(y0,y1))continue;
          const x=mix(x0,x1,(y-y0)/(y1-y0));
          lo=Math.min(lo,x);hi=Math.max(hi,x);
        }
        if(hi>=lo)ink(g,lo,y,1+Math.round(hi)-Math.round(lo),1,color);
      }
    };
    const s=ss>0?-6:6;
    face([s,-4,0],[s,-4,6],[s,4,6],[s,4,0],'#825739');
    for(const z of [2,5])stick([s,-4,z],[s,4,z],'#ae7846');
    face([-6,-4,5],[6,-4,5],[6,4,5],[-6,4,5],'#75452f');
    stick([-6,-4,6],[6,-4,6],'#d4a469');
    for(let j=0;j<fruit.length-(cracked?3:0);j++){
      const [x,y]=fruit[j];
      orange(g,...pt(x,y,5),k+j);
    }
    for(const x of [-6,6])stick([x,-4,6],[x,4,6],x>0?'#ad7548':'#d5b37c');
    face([-6,4,6],[6,4,6],[6,4,0],[-6,4,0],'#6c4a34');
    for(const z of [2,4])stick([-6,4,z],[6,4,z],z===4?'#b37c4b':'#9b693e');
    for(const x of [-5,5])stick([x,4,0],[x,4,6],'#c29762');
    stick([-6,4,6],[6,4,6],'#ddad6b');
    if(cracked)stick([1,4,6],[-1,4,1],'#64432e');
  }
  function trim(g,v,ox,oy,time){
    const e=v.incident,load=e?.load;
    if(!load)return;
    g.save();g.translate(Math.round(ox*.5),Math.round(oy*.5));
    ink(g,-7,6,15,14,'#364343');
    for(let i=-6;i<=6;i+=3)ink(g,i,7,1,12,'#52605b');
    for(const x of [-8,8])ink(g,x,6,1,14,'#adae9b');
    const slip=load.slipping;
    // Retained citrus bin up against the cab, secured by a canvas tie.
    ink(g,-6,5,13,5,'#83583b');ink(g,-6,5,13,1,'#d9b382');
    for(let i=0;i<4;i++)orange(g,-4+i*3,7,e.key+i);
    ink(g,-6,9,13,1,'#c3a174');ink(g,-1,5,2,5,'#817e65');
    if(slip>0){
      const fall=Math.round(2*ease(slip*2));
      ink(g,-7,20,15,fall+1,'#576462');ink(g,-7,20+fall,15,1,'#adb1a2');
    }
    if(!load.loose){
      const shift=slip*slip;
      g.translate(load.dir*1.5*shift,15+5*shift);
      g.rotate(load.dir*shift*.09);
      crate(g,.12*shift*load.dir,false,e.key);
      if(slip<.27){
        ink(g,3,-7,1,11,'#84745c');ink(g,4,-7,1,11,'#dfc191');
      }
    }
    g.restore();
  }
  function fragment(g,b,left,far,time,upper){
    const t=time-b.time;
    if(t<0)return;
    const drag=b.wood?2.95:2.24,step=(1-Math.exp(-t*drag))/drag;
    const x=b.x-left+b.vx*step,y=far-b.y-b.vy*step;
    if(x< -12 || y< -12 || x>g.canvas.width+12 || y>g.canvas.height+12)return;
    let q=t,speed=b.up;
    for(let j=0;j<4 && q>speed/119;j++){
      q-=speed/119;speed*=b.wood?.30:.43;
    }
    const z=Math.max(0,q*(speed-119*q));
    if(!upper)ink(g,x+z*.35-1,y+z*.31,b.wood?5:3,2,'#293438');
    if((z>3)!==upper)return;
    const a=b.angle+b.spin*step;
    const u=x-z*.07,v=y-z*.7;
    if(b.wood){
      const dx=Math.cos(a)*(2+b.k%3),dy=Math.sin(a)*(2+b.k%3);
      line(g,u-dx,v-dy+1,u+dx,v+dy+1,'#714832');
      line(g,u-dx,v-dy,u+dx,v+dy,b.k&8?'#cf9e63':'#9c704a');
      ink(g,u+dx,v+dy,1,1,'#d5b482');
    }else orange(g,u,v,b.k,.5+Math.sin(a)*.5);
  }
  function layer(g,e,left,far,time,upper){
    const load=e.load;
    if(!load?.loose)return;
    if(!load.broken){
      const p=pose(load,time);
      const x=p.x-left,y=far-p.y;
      if(y>=-18 && y<g.canvas.height+30){
        if(!upper){
          g.save();g.translate(Math.round(x+1+p.lift*.39),Math.round(y+2+p.lift*.36));g.rotate(p.yaw);
          g.globalAlpha=.52-.021*p.lift;ink(g,-6,-4,14,10,'#152329');g.restore();
        }
        if((p.lift>1.7)===upper){
          g.save();g.translate(Math.round(x),Math.round(y-p.lift*.57));g.rotate(p.yaw);
          crate(g,p.roll,load.cracked,e.key);g.restore();
        }
      }
    }
    for(const b of load.bits)fragment(g,b,left,far,time,upper);
  }
  function ground(g,c,e,left,far,time){layer(g,e,left,far,time,false);}
  function draw(g,c,e,left,far,time){layer(g,e,left,far,time,true);}
  return {start,step,ground,draw,trim};
})();
