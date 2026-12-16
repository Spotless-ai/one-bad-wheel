// A gust gets under the front of a mattress on a wagon. Both tie-downs
// stay on the roof rails. Only the overhang can bend in the slipstream.
const MovingDay=(()=>{
  'use strict';
  const clamp=t=>Math.max(0,Math.min(1,t));
  const ease=t=>{const u=clamp(t);return u*u*(3-2*u);};
  const integral=t=>{const u=clamp(t);return u**3*(1-u*.5)+Math.max(0,t-1);};

  function start(c,e){
    const closing=Math.max(55,c.forwardSpeed-e.car.speed);
    e.release=e.at-Math.min(1.72,Math.max(.98,157/closing));
    e.bend=c.highwayX;
    e.laneX=e.x-e.bend(e.y);
    move(e,c.elapsed,e.car);
  }
  function move(e,t,v){
    // There is a beat between the mattress lifting and the driver braking.
    // Integrate the speed change so the contact velocity matches the wagon.
    const age=t-e.release,slow=(age-.38)/.47,go=(age-.99)/.91;
    const loss=.18*v.speed;
    v.vy=v.speed-loss*(ease(slow)-ease(go));
    v.y=e.y+v.speed*(t-e.at)-loss*(.47*integral(slow)-.91*integral(go));
    v.x=e.laneX+e.bend(v.y);
    v.vx=(e.bend(v.y+1)-e.bend(v.y-1))*.5*v.vy;
    v.angle=Math.atan2(v.vx,v.vy)*.53;
    if(age>=.38 && age<.88)v.lampsUntil=t+.07;
  }

  // Successive bands of quilting turn away from the sun as the nose
  // rolls back. Shadows fall across the windshield beneath the free end.
  const ticking=['#ddd3b4','#d2c6a7','#bcaf93','#a1937e','#827665','#696052'];
  const piping=['#fbebc7','#eddfba','#dac9a6','#bdad91','#a59b84','#908878'];
  function trim(g,v,ox,oy,t){
    const e=v.incident,age=t-e.release;
    const flutter=age*16.66+(e.key%67)*1.7;
    const gust=ease(age/.48)*(1-ease((age-.64)/.43));
    const bounce=ease((age-1.07)/.12)*(1-ease((age-1.19)/.21));
    const fold=v.wreck?0:gust*(2.46+.075*Math.sin(age*18))+.62*bounce;
    const m=g.getTransform(),damaged=g.canvas.width===36;
    const dx=damaged?ox/4.5:(m.e-g.canvas.width*.5)/405;
    const dy=damaged?oy/4.5:(m.f-g.canvas.height*.6-164)/405;
    const ink=(x,y,w,h,tint)=>{g.fillStyle=tint;g.fillRect(Math.round(x),Math.round(y),w,h);};
    g.save();g.translate(ox,oy);
    for(const y of [-2,5]){
      ink(-9,y,19,2,'#28353a');ink(-9,y,19,1,'#738386');
    }
    ink(-7,-12,16,24,'#1e292e7a');
    ink(-6,10,14,2,'#665d4e');ink(-5,10,12,1,'#a8987e');
    ink(-4,11,3,1,'#d0cbb4');

    // Integrate curvature along the fabric. The length of each segment
    // stays constant, even as the tip curls over the first strap.
    let rise=0,reach=0;
    for(let row=11;row>=-13;row--){
      const u=Math.max(0,-row/13);
      const a=fold*ease(.16+u*1.04);
      const y0=row>0?row-2:-2-reach+rise*dy;
      if(row<=0){rise+=Math.sin(a);reach+=Math.cos(a);}
      const y1=row>0?row-3:-2-reach+rise*dy;
      const y=Math.round(Math.min(y0,y1));
      const h=Math.max(1,Math.round(Math.max(y0,y1))-y);
      const x=Math.round(rise*dx);
      const side=8-(row===11||row===-13?2:row===10||row===-12?1:0);
      const shade=Math.round(5*ease(a/2.24));
      ink(x-side,y,2*side+1,h,'#736858');
      ink(x-side+1,y,2*side-1,h,ticking[shade]);
      ink(x-side+1,y,1,h,piping[shade]);
      if(side===8){
        ink(x-side+2,y,1,h,'#b69e774d');
        ink(x+side-2,y,1,h,'#f3e9c55f');
      }
      ink(x+side-1,y,1,h,'#51443648');
      if(row%3===0 && row<9 && row>-11){
        const odd=row%6!==0;
        for(let i=odd?-3:-5;i<=5;i+=5){
          ink(x+i,y,1,1,'#6c594861');ink(x+i+1,y,1,1,piping[shade]);
          if(h===1 && shade<3){
            ink(x+i-1,y+1,1,1,'#9582643b');ink(x+i+1,y+1,1,1,'#fff7d742');
          }
        }
      }
      if(row===11)ink(x-5,y,11,1,'#b5a489');
      if(row===-13){
        // The bound end shows its thickness when the wind folds it up.
        const lip=Math.max(0,Math.round(2.7*(Math.sin(a)+dy*Math.cos(a))));
        if(lip){
          ink(x-6,y-lip,13,lip,'#a89a83');
          ink(x-6,y-lip,13,1,'#f7eaca');
          ink(x+2,y-lip,3,1,'#879b97');
        }
        ink(x-6,y,13,1,piping[shade]);
      }
    }

    // A steel cam buckle and a short webbing tail on each crossbar.
    for(const y of [-2,5]){
      ink(-9,y,19,2,'#713f2b');ink(-8,y,17,1,'#bf6339');
      ink(-7,y,13,1,'#df8246');ink(4,y-1,3,3,'#55514a');
      ink(4,y-1,3,1,'#b3b6a9');ink(5,y,1,2,'#c76b39');
      const ripple=v.wreck?0:Math.sin(flutter+y*2);
      ink(5,y+2,1,1,'#a35333');ink(5+Math.round(ripple),y+3,1,1,'#b95f36');
    }
    g.restore();
  }
  return {start,move,trim,step(){},draw(){}};
})();
