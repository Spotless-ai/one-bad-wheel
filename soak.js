// A driver takes the wet wheel rut. The front tyre cuts a short bow wave,
// then the back tyre catches what remains just as the cart passes.
const Soak=(()=>{
  'use strict';
  const clamp=x=>Math.max(0,Math.min(1,x));
  function noise(n){
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return (n^(n>>>16))>>>0;
  }
  function dot(g,x,y,w,h,tint){
    g.fillStyle=tint;
    g.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function start(c,e){
    const dir=Math.sign(e.safeX-e.x)||-1;
    const p=e.soak={dir,x:e.x+dir*9,y:e.y-29,half:26+(e.key>>>6)%5,
      sheets:[],rows:[],serial:0,drops:[],wheels:[{},{}]};
    // Low spots retain water in an interrupted ribbon, just inside
    // the painted line. The road surface shows through the shallow edges.
    for(let i=-p.half-4;i<=p.half+4;i++){
      const k=noise(e.key+i),v=i/p.half;
      const middle=1.7*Math.sin(i*.27+e.key%57)+.7*Math.cos(i*.64);
      const breadth=1-v*v+.10*Math.cos(i*.49)+.19*((k&31)/31-.5);
      if(breadth<.02)continue;
      const reach=Math.sqrt(breadth);
      const l=middle-Math.round((6+(k>>>7)%3)*reach);
      const r=middle+Math.round((10+(k>>>13)%4)*reach);
      p.rows.push({i,x:Math.round(p.x+(dir>0?l:-r)),w:Math.round(r-l),k});
    }
  }
  function spray(p,e,x,y,time,speed,second){
    const key=noise(e.key+ ++p.serial);
    const depth=clamp(1-((y-p.y)/p.half)**2);
    const power=(second?.81:1)*Math.sqrt(depth)*clamp(speed/64);
    const sheet={x,y,time,key,power};
    p.sheets.push(sheet);
    if(power<.06)return;
    // Water moves outward with a little forward momentum. The length
    // of each ballistic arc comes from the launch angle and speed.
    for(let i=0;i<8;i++){
      const k=noise(key+i),u=(k&255)/255;
      const vy=speed*((k>>>8)%121-43)/115;
      const lift=(.16+.38*u)*(.52+.48*power);
      const vx=p.dir*power*(31+(k>>>18)%56);
      p.drops.push({x,y,time,vx,vy,life:lift,key:k});
    }
  }
  function step(c,e,dt){
    const p=e.soak,v=e.car,t=c.elapsed;
    if(Math.abs(v.y-p.y)>125 && !p.drops.length && !p.sheets.length)return;
    if(!v.wreck && v.vy>12){
      for(let j=0;j<2;j++){
        const wheel=p.wheels[j],y=v.y+(j?-14:14);
        const x=v.x+p.dir*10;
        if(Math.abs(y-p.y)>p.half+4 || Math.abs(x-p.x)>10)continue;
        wheel.next??=Math.max(p.y-p.half,y-v.vy*dt);
        while(wheel.next<=y && wheel.next<=p.y+p.half){
          const when=t-(y-wheel.next)/v.vy;
          if(e.release==null)e.release=when;
          spray(p,e,x,wheel.next,when,v.vy,j);
          wheel.next+=1.8;
        }
      }
    }
    while(p.sheets.length && t-p.sheets[0].time>1.22)p.sheets.shift();
    let keep=0;
    for(const q of p.drops){
      const a=t-q.time;
      if(a>q.life+.105)continue;
      p.drops[keep++]=q;
      if(a>q.life || q.caught)continue;
      const dx=q.x+q.vx*a-c.x,dy=q.y+q.vy*a-c.distance;
      if(Math.abs(dx)>7.4 || Math.abs(dy)>10 || 191*a*(q.life-a)>15)continue;
      q.caught=true;
      e.splashed??=t;
      p.splash=Math.min(1,(p.splash||0)+.10);
    }
    p.drops.length=keep;
  }
  function ground(g,c,e,left,far,t){
    const p=e.soak,py=far-p.y;
    if(py< -155||py>g.canvas.height+80)return;
    g.save();
    for(const row of p.rows){
      const {k,i,w}=row,x=row.x-left,y=py-i;
      dot(g,x-1,y,w+2,1,'#1c303b76');
      dot(g,x,y,w,1,'#29444e86');
      if(w<4)continue;
      const d=clamp((w-3)/12);
      const fringe=1+(k>>>3)%3;
      g.globalAlpha=.64*d;
      dot(g,x+fringe,y,w-1-fringe,1,(k%4===0?'#63808b':'#5f7982'));
      const shimmer=Math.sin(.28*i+t*3);
      if(shimmer>.1 && k%4!==0){
        g.globalAlpha=.42*d*shimmer;
        dot(g,x+w/2-shimmer*2,y,2+(k%3),1,'#aac5c7');
      }
      g.globalAlpha=1;
      if(k%6===0)dot(g,x+w+(k%9),y,2,1,'#293c4480');
    }
    // Dark, expanding tracks and broken glints along the disturbed rut.
    for(const q of p.sheets){
      const a=t-q.time;
      if(a<0||a>1.22)continue;
      g.globalAlpha=.59*(1-a/1.22);
      const x=q.x-left,y=far-q.y;
      dot(g,x-2,y,4,2,'#192d34');
      const reach=a*24;
      if(a<.56)dot(g,x+p.dir*(reach+1),y,2,1,'#9cb6be');
      if(a<.36)dot(g,x+p.dir*(reach*2+2),y,4,1,'#6c8c9a');
    }
    g.restore();
  }
  function draw(g,c,e,left,far,t){
    const p=e.soak;
    if(!p.sheets.length && !p.drops.length)return;
    g.save();
    // Short translucent base at the tyres, breaking up into airborne spray.
    for(const q of p.sheets){
      const a=t-q.time;
      if(a<0||a>.35||q.power<.1)continue;
      const x=q.x-left+p.dir*(2+64*a*q.power);
      const y=far-q.y-25*a-164*a*(.35-a);
      const alpha=(1-a/.35)*q.power;
      g.globalAlpha=.25*alpha;
      dot(g,x-5,y-2,10,5,'#a3c3cb');
      g.globalAlpha=.56*alpha;
      dot(g,x-2,y-1,4,2,'#cadee0');
    }
    for(const q of p.drops){
      const a=t-q.time;
      if(q.caught || a<0 || a>q.life+.105)continue;
      const f=a/q.life,b=Math.min(q.life,a),z=191*b*(q.life-b);
      const x=q.x-left+b*q.vx,y=far-q.y-b*q.vy-z*.72;
      if(f>1){
        g.globalAlpha=.41*(1-(a-b)/.105);
        dot(g,x-1,y,3,1,'#84a3ac');
        continue;
      }
      const white=q.key%4===0;
      g.globalAlpha=.15*(1-f*.8);
      dot(g,x-2,y-1,4,3,'#bfd7d9');
      g.globalAlpha=(white?.95:.73)*(1-.64*f);
      dot(g,x,y,f<.5||white?2:1,1,white?'#e3f0e9':'#afcdd4');
    }
    if(e.splashed!=null && t-e.splashed<.47){
      // A few beads rebound from the near side of the wire basket.
      const a=t-e.splashed;
      for(let i=0;i<6+14*p.splash;i++){
        const k=noise(e.key+i),s=a-(k%11)*.013,life=.15+(k>>>9)%17*.01;
        if(s<0 || s>=life)continue;
        const x=c.x-left-p.dir*(6+s*((k>>>6)%60-18));
        const y=far-c.distance+(k%17)-8+s*67-250*s*(life-s);
        g.globalAlpha=.81*(1-s/life);
        dot(g,x,y,2,1,'#d7e7e1');
      }
    }
    g.restore();
  }
  return {start,step,ground,draw};
})();
