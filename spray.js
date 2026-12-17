// The cam lock on a landscaper's water bowser works loose. The first
// sputter comes from the hose, then the pump catches and throws a fan.
const Spray=(()=>{
  'use strict';
  const clamp=u=>Math.max(0,Math.min(1,u));
  const smooth=u=>clamp(u)**2*(3-2*clamp(u));
  function hash(n){
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return (n^(n>>>16))>>>0;
  }
  function start(c,e){
    const side=Math.sign(e.safeX-e.x)||-1;
    e.spray={side,pressure:0,serial:0,next:e.at-2.32,drops:[],wake:[],wet:new Map(),
      span:Math.min(32,Math.abs(e.safeX-e.x)-23),last:-Infinity};
    e.car.color=['#427572','#618078','#597783','#708467'][e.key%4];
  }
  function pressure(t){
    const puff=.48*smooth((t+2.32)*9)*smooth((-1.89-t)*8);
    return puff+smooth((t+1.72)*3.5)*smooth((.55-t)*1.9)*(.92+.08*Math.cos(12*t));
  }
  // Sample the pump at fixed intervals, separate from rendering. The
  // fan travels with the truck at first, then drag bends its tips back.
  function emit(c,e,t,p){
    const s=e.spray,v=e.car,dt=c.elapsed-t;
    const co=Math.cos(v.angle),sn=Math.sin(v.angle);
    const x=v.x-(v.vx||0)*dt+11*s.side*co-14*sn;
    const y=v.y-v.vy*dt-11*s.side*sn-14*co;
    const sway=Math.sin(t*6.7)*.15;
    for(let j=0;j<6;j++){
      const k=hash(e.key+s.serial++),a=(j+(k&255)/256)/3-1;
      const fog=k%9===0;
      const life=.165+.146*p+(k>>>9)%61*.001+(fog?.086:0);
      const reach=(s.span*(1-.14*a*a))*(.79+.21*((k>>>17)%73)/72)*p;
      const dx=s.side*reach*(fog?.77:1);
      const dy=(v.vy*(.77+.09*Math.sin(k))+(a+sway)*39*p-10)*life;
      s.drops.push({x,y,t,dx,dy,life,k,p,fog,lift:life*life*(fog?227:145)});
    }
  }
  function land(s,d){
    const x=Math.round(d.x+d.dx),y=Math.round(d.y+d.dy);
    const w=2+d.k%3;
    for(let i=-w;i<=w;i++){
      const row=y+i;
      let r=s.wet.get(row);
      if(!r)s.wet.set(row,r={left:x,right:x,k:hash(row),drops:0});
      r.drops++;
      const l=Math.round(Math.sqrt(w*w-i*i)*1.3);
      r.left=Math.min(x-l,r.left);r.right=Math.max(x+l,r.right);
    }
  }
  function step(c,e,dt){
    const t=c.elapsed,s=e.spray,v=e.car;
    s.pressure=v.wreck?0:pressure(t-e.at);
    if(t<s.next && !s.drops.length && !s.wet.size)return;
    while(s.next<=t && s.next<=e.at+.55){
      const p=pressure(s.next-e.at);
      if(!v.wreck && p>.025)emit(c,e,s.next,p);
      s.next+=.016;
    }
    let load=0,n=0;
    for(const d of s.drops){
      const f=(t-d.t)/d.life;
      if(f>=1 && !d.landed){
        d.landed=true;
        if(!d.fog && !d.hit)land(s,d);
      }
      if(f>1.38)continue;
      s.drops[n++]=d;
      if(f>=1 || d.fog || d.hit)continue;
      const x=d.x+d.dx*f*(1.21-.21*f),y=d.y+d.dy*f*(1.34-.34*f);
      const dx=x-c.x,dy=y-c.distance,cs=Math.cos(c.turn),sn=Math.sin(c.turn);
      if(Math.abs(dx*cs-dy*sn)>7 || Math.abs(dx*sn+dy*cs)>9.6)continue;
      d.hit=t;load+=d.p*.085;
    }
    s.drops.length=n;
    // Only the live jet shoves the basket. The ribbon of water already
    // on the road will slip a caster, even after the pump shuts off.
    const row=s.wet.get(Math.round(c.distance+7));
    const wet=row && row.drops>=3 && c.x+5>=row.left && c.x-5<=row.right;
    if(load>0 || wet){
      e.splashed??=t;
      if(load>.12*dt*60)e.hit??=t;
      if(t-s.last>.022){
        s.last=t;
        s.wake.push({at:t,x:c.x,y:c.distance,k:hash(e.key+Math.floor(t*51)),load:clamp(load)});
      }
    }
    if(s.wake.length && t-s.wake[0].at>.52)s.wake=s.wake.filter(p=>t-p.at<.51);
    const push=clamp(load/(dt*60)),target=1-.46*Math.max(push,wet?.88:0);
    e.grip+=(target-e.grip)*(1-Math.exp(-dt*(target<e.grip?22:6.8)));
    e.wind+=(s.side*push*53-e.wind)*(1-Math.exp(-dt*(push?18:7.8)));
    e.yaw=e.wind*.0018;
    if(e.grip>.999 && Math.abs(e.wind)<.1){e.grip=1;e.wind=e.yaw=0;}
  }
  function trim(g,v,ox,oy,t,{ink,bevel,trace}){
    const side=v.incident.spray.side;
    // Amber work lamp on the cab and a pump rack bolted through the bed.
    bevel(g,ox-7,oy-2,15,3,1,'#344246');
    ink(g,ox-5,oy-2,11,1,'#87918a');
    ink(g,ox-3,oy-2,7,2,'#a95f2e');
    if(!v.wreck){
      ink(g,ox-2,oy-2,5,1,'#df983f');
      const phase=t*10;
      ink(g,ox+Math.round(2*Math.sin(phase))-1,oy-2,2,2,Math.cos(phase)>.45?'#ffe39a':'#d79547');
    }
    const bx=Math.round(ox*.5),by=Math.round(oy*.5);
    bevel(g,bx-9,by+4,19,16,2,'#344546');
    for(const s of [-1,1])ink(g,bx+s*8,by+6,1,11,'#87938d');
    // A ribbed, round-ended poly tank. The bands wrap down the shadow
    // side, with the cap and hose above the crown in roof perspective.
    const x=ox,y=oy+5;
    bevel(g,x-7,y+2,16,16,3,'#314447');
    bevel(g,x-7,y,15,16,3,'#607a79');
    bevel(g,x-7,y,14,15,3,'#91a6a0');
    bevel(g,x-6,y,11,14,2,'#bdc6b2');
    bevel(g,x-5,y,6,13,1,'#d4d5bc');
    ink(g,x-3,y+1,2,10,'#e5e4c9');
    ink(g,x+4,y+2,1,10,'#aebda8');
    for(const j of [3,11]){
      ink(g,x-7,y+j+1,15,1,'#6d8380');
      ink(g,x-6,y+j,13,1,'#4b5b5b');
      ink(g,x-5,y+j,6,1,'#778382');
      ink(g,x-7,y+j+1,1,2,'#425151');ink(g,x+6,y+j+1,2,2,'#455657');
    }
    bevel(g,x-3,y+5,7,6,2,'#82938b');
    bevel(g,x-3,y+4,6,6,2,'#324345');
    bevel(g,x-2,y+5,4,4,1,'#526469');ink(g,x-1,y+5,2,1,'#82908a');
    const elbow=side*9+bx;
    trace(g,x+side*5,y+13,elbow,by+16,'#25383a');
    trace(g,x+side*5,y+12,elbow,by+15,'#ae844b');
    ink(g,elbow-1,by+12,3,5,'#3a4642');
    ink(g,elbow-1,by+13,3,2,'#c09956');
    ink(g,elbow,by+12,1,2,'#e2bc77');
    ink(g,elbow+side*2-1,by+13,2,2,'#776754');
    ink(g,elbow-1,by+11,3,1,'#b6593e');
    ink(g,bx-5,by+19,11,1,'#344448');
    for(const j of [-5,-2,1,4])ink(g,bx+j,by+19,2,1,'#b7aa82');
  }
  function dot(g,x,y,w,h,tint){
    g.fillStyle=tint;g.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function ground(g,c,e,left,far,t){
    const s=e.spray;
    if(!s.wet.size)return;
    g.save();
    for(const [y,r] of s.wet){
      const py=far-y,x=r.left-left,w=r.right-r.left+1;
      if(py<0||py>g.canvas.height)continue;
      const k=r.k,shade=.41+.59*clamp(r.drops/15);
      g.globalAlpha=shade;
      dot(g,x-1,py,w+2,1,'#14273570');
      dot(g,x+1,py,Math.max(1,w-2),1,'#395a6550');
      if((k&3)!==1)dot(g,x-(k>>>7)%5,py,1+(k>>>9)%3,1,'#1d303989');
      if((k&1)===0)dot(g,x+w+(k>>>15)%4,py,2,1,'#1d30396b');
      if(w>7){
        const glint=.5+.5*Math.cos(y*.37+t*4);
        g.globalAlpha=shade*glint;
        dot(g,x+w*.28+Math.sin(y*.21)*2,py,2+(k>>>20)%3,1,'#91b1b040');
        if(k%4===0)dot(g,x+1+(k>>>7)%(w-5),py,2+k%3,1,'#b5c8c76f');
      }
    }
    g.restore();
  }
  function draw(g,c,e,left,far,t){
    const s=e.spray;
    if(!s.drops.length && !s.wake.length)return;
    g.save();
    for(const d of s.drops){
      const f=(t-d.t)/d.life;
      if(f<0 || f>1.38 || d.hit)continue;
      if(f>=1){
        const u=(f-1)/.38;
        g.globalAlpha=.62*(1-u);
        dot(g,d.x+d.dx-left+s.side*u*(d.k%6),far-d.y-d.dy-8*u*(1-u),2,1,'#abd0d3');
        continue;
      }
      const a=d.x+d.dx*f*(1.21-.21*f)-left,b=far-d.y-d.dy*f*(1.34-.34*f);
      const z=(1-f)*(3+f*d.lift),k=z/(405-z);
      const x=a+(a-g.canvas.width*.5)*k,y=b+(b-g.canvas.height*.6-164)*k;
      if(y< -5||y>g.canvas.height+8)continue;
      const bright=d.k%5===0;
      g.globalAlpha=(.23-.14*f)*d.p;
      dot(g,x-1,y-1,4,3,d.fog?'#dae8df':'#8eb5c8');
      if(d.fog)continue;
      g.globalAlpha=(bright?.92:.66)*(.55+.45*d.p)*(1-.55*f);
      dot(g,x,y,f<.37||bright?2:1,1,bright?'#e4f2eb':'#a7cfd9');
    }
    for(const q of s.wake){
      const a=t-q.at;
      if(a<0 || a>.5)continue;
      for(let j=0;j<9;j++){
        const k=hash(q.k+j),u=a/(.13+(k%32)*.01);
        if(u>1)continue;
        const side=j&1?1:-1;
        const x=q.x-left+side*(5+(k>>>4)%16*u)+s.side*7*u*q.load;
        const y=far-q.y+5-a*((k>>>12)%34)-q.load*34*u*(1-u);
        g.globalAlpha=.84*(1-u);
        dot(g,x,y,k%3===1?2:1,1,'#b9d9db');
      }
    }
    g.restore();
  }
  return {start,step,trim,ground,draw};
})();
