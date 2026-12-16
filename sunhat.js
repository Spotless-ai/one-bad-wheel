// The slipstream takes the passenger's hat. Its flight is fixed at
// release, so the player can line up the basket or watch it sail past.
const Sunhat=(()=>{
  'use strict';
  const drag=(a,k)=>-Math.expm1(-a*k)/k;
  function start(c,e){
    e.release=null;
    e.band=e.key&8?'#a54a37':'#347772';
  }
  function flight(h,a){
    const fall=a/h.span;
    const z=6+6*fall+59*fall*(1-fall);
    const contact=h.span*1.18;
    const bounce=a>contact && a<contact+.28?2.7*Math.sin((a-contact)*Math.PI/.28):0;
    const spin=Math.min(a,contact+.21);
    return {x:h.x+h.vx*drag(a,1.45)+Math.sin(spin*9)*1.25,
      y:h.y+h.vy*drag(a,1.95),z:Math.max(bounce,z),
      angle:spin*3.6,tilt:.93*Math.sin(spin*9)*Math.max(0,1-(a-contact+.35)*1.8)};
  }
  function step(c,e){
    const v=e.car;
    if(e.caught)return;
    if(!e.hat){
      if(v.wreck || v.swerve)return;
      const gap=v.y-c.distance;
      if(gap>Math.min(148,107+.36*(c.forwardSpeed-135)))return;
      e.release=c.elapsed;
      // At the top of the arc it still has some forward speed. The
      // weightless brim flutters down much more slowly than the car.
      let span=gap/c.forwardSpeed;
      for(let i=0;i<5;i++)span=(gap+v.vy*drag(span,1.95))/c.forwardSpeed;
      e.hat={x:v.x+4,y:v.y,vy:v.vy,vx:49+(e.key>>>5)%9,span};
    }
    const h=e.hat,p=flight(h,c.elapsed-e.release);
    const dx=p.x-c.x,dy=c.distance-p.y;
    const sn=Math.sin(c.turn),cs=Math.cos(c.turn);
    const across=cs*dx+sn*dy,along=cs*dy-sn*dx;
    if(p.z>=7 && p.z<15 && Math.abs(across)<6.8 && Math.abs(along)<6.6){
      e.caught=true;
      c.sunhat={time:c.elapsed,band:e.band,across,along,angle:p.angle};
    }
  }
  // Draw the crown, ribbon and rolled brim separately. The brim turns
  // nearly edge on in the air, with the ribbon visible on the near face.
  function hat(g,x,y,angle,tilt,band,shadow=false){
    g.save();g.translate(Math.round(x),Math.round(y));g.rotate(angle);
    const r=(x,y,w,h,color)=>{g.fillStyle=shadow?'#172a2b':color;g.fillRect(x,y,w,h);};
    const b=Math.max(1,Math.round(4-3.3*Math.abs(tilt)));
    r(-5,-b+1,11,2*b-1,'#977146');r(-4,-b,9,2*b+1,'#c69454');
    r(-3,-b-1,7,2*b+3,'#cc9f63');
    r(-4,-b,8,2*b,'#e5bd7a');r(-5,0,1,1,'#fbdda0');
    r(-3,-b-1,6,1,'#fee4a7');r(-4,-b,2,1,'#f5d996');
    if(!shadow){
      const top=Math.round(-tilt*2);
      r(-3,top-1,7,3,band);r(-2,top+2,5,1,band);
      r(-2,top-3,5,4,'#cf9757');r(-2,top-2,4,3,'#f3d187');
      r(-1,top-3,3,1,'#ffe1a1');r(-1,top-1,2,1,'#d7a465');
      r(3,top+1,2,1,band);
    }
    g.restore();
  }
  function trim(g,v,ox,oy,t,brush){
    const e=v.incident;
    Visitors.convertible(g,v,ox,oy,t,brush,e.key&~32);
    const x=4+Math.round(.5*ox),y=oy;
    if(e.release==null || t<e.release){
      hat(g,x,y,.06*Math.sin(t*12),.08,e.band);
    }else{
      const a=t-e.release;
      if(a<.85 && !v.wreck){
        // A missed grab, then the passenger drops their hand.
        const lift=Math.min(1,a*8)*Math.min(1,(.85-a)*3.3);
        const hx=x+3+Math.round(lift*2),hy=y+Math.round(1+5*lift);
        brush.trace(g,x+2,y+2,hx,hy,'#b98460');
        brush.ink(g,hx-1,hy,2,2,'#d9ad88');
      }
    }
  }
  function airborne(g,c,e,left,far,t,shadow){
    if(!e.hat || e.caught || t<e.release)return;
    const p=flight(e.hat,t-e.release),x=p.x-left,y=far-p.y;
    const k=p.z/(405-p.z);
    g.save();
    if(shadow)g.globalAlpha=.24-.004*p.z;
    hat(g,x+(shadow?.62*p.z:(x-g.canvas.width*.5)*k),
      y+(shadow?.44*p.z:(y-g.canvas.height*.6-164)*k),p.angle,p.tilt,e.band,shadow);
    g.restore();
  }
  function ride(g,c,project){
    const h=c.sunhat,a=c.elapsed-h.time,b=Math.exp(-a*12);
    const z=6+7*b+2*Math.max(0,Math.sin(22*a))*Math.exp(-8*a);
    const [x,y]=project([h.across*b,h.along*b,z]);
    hat(g,x,y,h.angle+.6*(1-b),b*.42,h.band);
  }
  function spill(g,c,left,far,a){
    const t=Math.min(a,1.18),x=c.x-left+(c.velocity*.36+12)*drag(t,2.3);
    const y=far-c.distance-c.forwardSpeed*.69*drag(t,2.6);
    const z=Math.max(0,6+47*t-67*t*t)+Math.max(0,1-Math.abs(t-.94)*8)*2;
    g.save();g.globalAlpha=.23;hat(g,x+z*.5,y+z*.4,t*4.6,.3,c.sunhat.band,true);g.restore();
    hat(g,x,y-z*.65,c.sunhat.angle+t*4.6,.79*Math.sin(t*8)*Math.min(1,z/5),c.sunhat.band);
  }
  return {start,step,trim,ride,spill,
    ground(g,c,e,l,f,t){airborne(g,c,e,l,f,t,true);},
    draw(g,c,e,l,f,t){airborne(g,c,e,l,f,t,false);}
  };
})();
