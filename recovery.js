// A wheel-lift wrecker carrying a sedan by the front axle. Both bodies are
// ordinary traffic objects so the long load can be hit at either end.
const Recovery=(()=>{
  const gap=55;
  function start(c,e){
    const v=e.car;
    e.sign=Math.sign(v.speed);
    const offset=-gap*e.sign;
    const load=e.loadCar={...v,id:v.id+'-towed',towed:true,model:0,
      color:['#647d81','#994b42','#a7a38e','#777b6b'][(e.key>>>10)%4],
      y:v.y+offset,encounterY:e.y+offset,
      encounterTime:e.at+offset/(c.forwardSpeed-v.speed)};
    Object.defineProperty(load,'incident',{value:e,configurable:true});
    c.traffic.push(load);
    v.model=2;
    v.color=e.key&16?'#b28542':'#995b43';
    v.turnSignal='hazards';v.signalSince=c.elapsed;
    e.x=v.x;
  }
  function move(e,t,v){
    v.x=e.x;
    v.y=v.encounterY+v.speed*(t-e.at);
    v.vx=0;v.vy=v.speed;v.angle=0;
  }
  function step(c,e){
    if(e.broken || !(e.car.wreck||e.loadCar.wreck))return;
    e.broken=true;
    const free=e.car.wreck?e.loadCar:e.car;
    if(free.wreck)return;
    // Once the coupling is gone, the remaining body coasts to a stop.
    free.brake={time:c.elapsed,x:free.x,y:free.y,speed:free.vy,duration:.84};
  }
  function ground(g,c,e,left,far,t,settled){
    if(e.broken || e.car.wreck || e.loadCar.wreck)return;
    const pose=settled?.poses.get(e.loadCar)||e.loadCar;
    g.save();
    g.translate(Math.round(pose.x-left),Math.round(far-pose.y));
    g.rotate(pose.angle+(e.sign<0?Math.PI:0));
    g.translate(0,-gap);
    const p=(x,y,w,h,tint)=>{g.fillStyle=tint;g.fillRect(x,y,w,h);};
    p(0,21,5,19,'#17252978');p(-3,21,7,14,'#202d30');
    p(-2,23,4,12,'#7d8280');p(-2,22,1,12,'#b8b4a2');
    p(-1,26,3,6,'#465357');p(-9,32,19,3,'#1d292d');p(-8,32,17,1,'#b9995b');
    for(const x of [-9,7]){p(x,33,3,7,'#273639');p(x+1,33,1,5,'#956b39');}
    g.restore();
  }
  function trim(g,v,ox,oy,t,{ink,trace}){
    const x=Math.round(ox),y=Math.round(oy);
    if(v.towed){
      // A patched hood, two tie-downs and a cracked passenger lamp.
      ink(g,-7,-18,14,5,'#4a5656');ink(g,-5,-18,10,1,'#697472');
      trace(g,4,-17,1,-14,'#354142');trace(g,4,-16,2,-14,'#80847c');
      for(const s of [-1,1])ink(g,s*7,-21,1,5,'#ad8347');
      ink(g,5,-19,3,2,'#393e3c');
      ink(g,-5,y+7,11,1,'#27363a');
      return;
    }
    const p=(u,w,a,b,col)=>ink(g,x+u,y+w,a,b,col);
    p(-8,3,17,14,'#293b3d');p(-7,4,15,11,'#46565a');
    for(const side of [-1,1]){
      const dx=side<0?-8:6;
      p(dx,4,3,13,'#895b32');p(dx,4,1,12,'#cb9b56');
      for(const j of [6,11])p(dx,j,3,1,'#634b38');
      trace(g,x+side*5,y+6,side,20,'#223034');
      trace(g,x+side*5-1,y+6,side-1,20,'#9b9b87');
    }
    p(-3,4,7,4,'#252f33');p(-2,5,5,2,'#758182');
    for(let i=-2;i<=2;i+=2)p(i,5,1,2,'#a7aca1');
    p(-1,8,3,8,'#354142');p(-1,8,1,8,'#a4a791');
    p(-8,-1,17,3,'#2e3b40');p(-7,-1,15,1,'#918b76');
    for(const s of [-1,1]){
      const on=!v.wreck && (Math.floor(t*5)%2===(s>0?1:0));
      p(s*6-1,-1,3,2,on?'#edaa44':'#9b643a');
      if(on)p(s*6,-1,2,1,'#ffe4a1');
    }
  }
  return {start,move,step,ground,trim,draw(){}};
})();
