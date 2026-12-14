// The crate and its shadow share a continuous flight, from the pickup's
// liner to the asphalt. Time here is the same simulation clock used by
// the moving traffic. Rendering can carry on through a cart crash.
const Spill=(()=>{
  'use strict';
  const clamp=x=>Math.min(1,Math.max(0,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
  const flight=.322;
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
    ink(g,x-1,y,3,2,'#7e4327');ink(g,x,y-1,1,4,'#864022');
    ink(g,x,y-1,2,2,p);ink(g,x-1,y,2,1,p);ink(g,x,y+1,1,1,'#c4682d');
    if(shine>.46)ink(g,x,y-1,1,1,'#f8be69');
    if(k%4===0)ink(g,x+1,y-2,2,1,'#788a44');
  }
  function start(c,e){
    const dir=Math.sign(e.safeX-e.x)||1;
    e.load={dir,reach:Math.min(27,Math.abs(e.safeX-e.x)*.51)+(e.key%5-2)*.7,
      slipping:0,loose:null,broken:null,bits:[],cracked:false};
  }
  function onBed(load){
    const u=load.slipping,s=u*u;
    return {x:load.dir*1.9*s,y:16+8*s,lift:4.15,
      pitch:.165*s*s,roll:.07*load.dir*s,yaw:load.dir*.13*s};
  }
  // The box tips about the tailgate hinge, drops onto one corner, then
  // rotates away from that corner. Each rebound is shorter than the last.
  function pose(load,time){
    const a=load.loose,t=Math.max(0,time-a.time),side=load.dir;
    const u=clamp(t/flight),v=clamp((t-flight)/.205),w=clamp((t-flight-.205)/.14);
    const roll=side*(.07+.31*u-.55*ease(v)+.17*ease(w));
    const pitch=.165+.49*u-.85*ease(v)+.195*ease(w);
    const lift=4.15*(1-u*u)+v*(1-v)*5+w*(1-w)*1.6;
    const after=Math.max(0,t-flight),slide=-Math.expm1(-after/.268);
    const lateral=7.7*u+(load.reach-9.6)*slide;
    const yaw=side*(.13+.29*u+.23*slide-.07*ease(w));
    return {x:a.x+side*lateral,y:a.y+a.vy*(flight*u+.205*slide),
      lift,roll,pitch,yaw,t};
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
      // At speed let go a little sooner, but keep the gate in frame.
      const drop=Math.min(190,Math.max(181,21+c.forwardSpeed*.86));
      load.slipping=clamp((drop+37-ahead)/37);
      if(ahead>drop)return;
      // Carry some forward velocity over the tailgate even though the
      // box was already sliding backward across the truck bed.
      const p=onBed(load);
      load.loose={time,x:v.x+p.x,y:v.y-p.y,vy:Math.max(12,v.vy-31)};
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
      const across=(c.x-p.x)*Math.cos(c.turn)-(c.distance-p.y)*Math.sin(c.turn);
      const dir=Math.abs(across)>4?Math.sign(across):load.dir;
      e.kick(c,dir*Math.max(12,62-Math.max(0,c.velocity*dir)*.71));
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
  // The box, fruit and cast shadow use one rotating coordinate frame.
  function crate(g,p,cracked,k,eye){
    const cs=Math.cos(p.roll),ss=Math.sin(p.roll);
    const cp=Math.cos(p.pitch),sp=Math.sin(p.pitch);
    const co=Math.cos(p.yaw),si=Math.sin(p.yaw);
    // Keep the contact corner at the actual road level while the box
    // rocks. Project slats and fruit in the same order as the bed sprite.
    const foot=6.5*Math.abs(ss)*cp+4.5*Math.abs(sp);
    const pt=(x,y,z)=>{
      const rx=x*cs+z*ss,rz=z*cs-x*ss;
      const ry=y*cp+rz*sp,up=foot+rz*cp-y*sp+p.lift;
      const u=rx*co-ry*si,v=rx*si+ry*co,d=up/(405-up);
      if(!eye)return [u+up*.48,v+up*.57];
      return [u+(eye[0]+u)*d,v+(eye[1]+v)*d];
    };
    if(!eye){
      // Sweep the projected edges row by row to avoid overlapping
      // transparent faces or a detached, constantly rectangular patch.
      const rows=new Map();
      const edge=(a,b)=>{
        const [x,y]=pt(...a),[u,v]=pt(...b);
        const steps=Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v)))||1;
        for(let i=0;i<=steps;i++){
          const px=Math.round(mix(x,u,i/steps)),py=Math.round(mix(y,v,i/steps));
          const row=rows.get(py);
          if(row){row[0]=Math.min(row[0],px);row[1]=Math.max(row[1],px);}
          else rows.set(py,[px,px]);
        }
      };
      for(const s of [-1,1]){
        for(const z of [0,6]){
          edge([-6,4*s,z],[6,4*s,z]);edge([6*s,-4,z],[6*s,4,z]);
        }
        for(const j of [-1,1])edge([6*s,4*j,0],[6*s,4*j,6]);
      }
      for(const [y,[x,u]] of rows)ink(g,x,y,u-x+1,1,'#14232a');
      return;
    }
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
    face([-6,-4,5],[6,-4,5],[6,4,5],[-6,4,5],'#563927');
    stick([-6,-4,6],[6,-4,6],'#e1b17b');
    for(let j=0;j<fruit.length-(cracked?3:0);j++){
      const [x,y]=fruit[j];
      orange(g,...pt(x,y,5.9+(j>5?.7:0)),k+j);
    }
    for(const x of [-6,6])stick([x,-4,6],[x,4,6],x>0?'#ad7548':'#d5b37c');
    face([-6,4,6],[6,4,6],[6,4,0],[-6,4,0],'#6c4a34');
    for(const z of [1,4])stick([-6,4,z],[6,4,z],z===4?'#b37c4b':'#9b693e');
    for(const x of [-5,5])stick([x,4,0],[x,4,6],'#c29762');
    stick([-6,4,6],[6,4,6],'#dfb580');
    stick([-2,4,4],[1,4,4],'#f2d9a1');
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
    const fall=Math.round(5*ease(slip*1.65));
    ink(g,-7,20,15,fall+1,'#495251');
    for(let x=-6;x<=6;x+=3)ink(g,x,20,1,fall,'#6f7770');
    ink(g,-7,20+fall,15,1,'#babcaa');
    for(const side of [-1,1])line(g,side*8,17,side*7,20+fall,'#848980');
    g.restore();
    if(!load.loose){
      const p=onBed(load);
      g.save();g.translate(p.x,p.y);
      const m=g.getTransform();
      crate(g,p,false,e.key,[m.e-g.canvas.width*.5,m.f-g.canvas.height*.6-164]);
      g.restore();
    }
    // The loose end stays attached to its buckle on the left bed rail.
    const u=ease(slip*2),a=load.dir;
    const x=a*(7-14*u),y=13+4*u+u*1.1*Math.sin(time*21);
    line(g,-7*a,13,x,y,'#604838');line(g,-7*a,12,x,y-1,'#b29a69');
    ink(g,-7*a,12,2,2,'#92958a');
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
          g.save();g.translate(Math.round(x),Math.round(y));
          g.globalAlpha=(.52-.021*p.lift)*ease(p.t/.085);
          crate(g,p,false,e.key,null);g.restore();
        }
        if((p.lift>1.7)===upper){
          g.save();g.translate(Math.round(x),Math.round(y));
          crate(g,p,load.cracked,e.key,[x-g.canvas.width*.5,y-g.canvas.height*.6-164]);g.restore();
        }
      }
    }
    for(const b of load.bits)fragment(g,b,left,far,time,upper);
  }
  function ground(g,c,e,left,far,time){layer(g,e,left,far,time,false);}
  function draw(g,c,e,left,far,time){layer(g,e,left,far,time,true);}
  return {start,step,ground,draw,trim};
})();
