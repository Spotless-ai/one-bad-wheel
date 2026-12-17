// A driver pulls out from behind a touring wagon. Both are ordinary
// traffic bodies from the next two waves, including throughout a wreck.
const Slingshot=(()=>{
  'use strict';
  const gap=74,away=-2.63,outTime=1.84,back=.88,inTime=1.57;
  const push=-2.24,rise=1.34,lift=.7,fall=1.56;
  const clamp=t=>Math.max(0,Math.min(1,t));
  const smooth=u=>u*u*(3-2*u);
  // Exact integral of a smooth throttle curve. Travel and collision
  // velocity agree at every point, independently of the frame rate.
  function distance(t,duration){
    const u=clamp(t/duration);
    return duration*u*u*u*(1-u*.5)+Math.max(0,t-duration);
  }
  const run=t=>distance(t-push,rise)-distance(t-lift,fall);
  function available(v){
    return (v.lane===2||v.lane===4) && v.speed>0 && !v.incident && !v.unit &&
      !v.disabled && !v.medic && !v.wreck && !v.ramp && !v.passWorks &&
      !v.club && !v.visitor && !v.laneChange && !v.swerve && !v.evasion && !v.brake;
  }
  function tryStart(c,key,begin,straight,soundsClear){
    if(c.wanted>1 || c.x<c.highwayX(c.distance)-134)return false;
    const hidden=Math.max(497,(c.viewHeight||0)*.73+65);
    const traffic=c.traffic.filter(v=>v.speed>0).sort((a,b)=>a.encounterTime-b.encounterTime);
    for(let i=0;i+1<traffic.length;i++){
      const wagon=traffic[i],coupe=traffic[i+1];
      if(!available(wagon)||!available(coupe))continue;
      const at=wagon.encounterTime,y=wagon.encounterY,lead=at-c.elapsed;
      if(lead<5.1 || lead>11 || wagon.y-c.distance<hidden+gap ||
          coupe.y-c.distance<hidden || !straight(c,y,850) || !straight(c,wagon.y-gap,70) ||
          Math.abs(y-c.bayAt)<850 || !soundsClear(c,at) || !soundsClear(c,at+2.6))continue;
      const slot=coupe.encounterTime-at;
      if(slot<1.35 || slot>2.75)continue;
      const closing=(coupe.encounterY-y)/slot-wagon.speed;
      // Reserve a complete lane in front of the maneuver, then a full
      // reaction gap after it. The faster driver coasts back to traffic speed.
      const pass=Math.max(2.46,slot),advance=closing*pass;
      if(traffic.some(v=>{
        if(v===wagon||v===coupe)return false;
        const dt=v.encounterTime-at;
        if(dt> -1.65 && dt<pass+1.54)return true;
        const a=v.y-wagon.y,b=a+(v.vy-wagon.speed)*(lead+pass+3);
        return Math.max(a,b)>-gap-76 && Math.min(a,b)<advance+76;
      }))continue;
      const road=c.roads(y).find(r=>r.id==='northbound');
      if(!road||road.lanes.length!==2)continue;
      const right=road.lanes[1].x,left=road.lanes[0].x;
      begin(c,'slingshot',key,right,left,y,at,coupe);
      const e=c.incident;
      e.wagon=wagon;e.boost=(advance+gap)/run(pass);e.pass=pass;
      Object.defineProperty(wagon,'incident',{value:e,configurable:true});
      Object.assign(wagon,{color:['#778a7d','#a29b84','#668093','#8a6357'][key%4],
        x:right+wagon.offset,model:2,rack:null,lane:4,mergeCandidate:false});
      Object.assign(coupe,{color:['#ad5845','#c19048','#437b83','#965054'][(key>>>6)%4],
        model:0,rack:null,lane:4,speed:wagon.speed,encounterTime:at+pass,
        encounterY:y+wagon.speed*pass+advance});
      move(e,c.elapsed,coupe);
      return true;
    }
    return false;
  }
  function move(e,time,v){
    const t=time-e.at;
    v.y=e.y+t*v.speed;v.vy=v.speed;v.vx=0;v.angle=0;
    if(v!==e.car)return;
    v.y+=e.boost*run(t)-gap;
    v.vy+=e.boost*(smooth(clamp((t-push)/rise))-smooth(clamp((t-lift)/fall)));
    const u=clamp((t-away)/outTime),w=e.hold?0:clamp((t-back)/inTime);
    const width=e.safeX-e.x;
    v.x=e.x+v.offset+width*(smooth(u)-smooth(w));
    v.vx=width*6*(u*(1-u)/outTime-w*(1-w)/inTime);
    v.angle=.31*Math.atan2(v.vx,v.vy);
    v.lane=u>.5&&w<.5?2:4;
    const signal=t>=away-.86&&u<.96?'left':t>=.16&&w<.96&&!e.hold?'right':null;
    if(signal!==v.turnSignal){v.turnSignal=signal;v.signalSince=time;}
    if(t>lift+.3&&t<lift+.97)v.lampsUntil=time+.04;
  }
  function step(c,e){
    if(e.checked || c.elapsed<e.at+back-.05)return;
    // Check once, before the steering begins. A cart darting up the
    // inside can keep the coupe in the passing lane. No mid-merge aim.
    e.checked=true;
    const center=(e.x+e.safeX)*.5;
    e.hold=c.x+Math.min(10,Math.max(0,c.velocity)*.14)>center ||
      [c.patrol,c.backup,...c.feds,...c.traffic].some(v=>v && v!==e.car && v!==e.wagon &&
        Math.abs(v.x-e.x)<26 && Math.abs(v.y-e.car.y)<121);
  }
  function trim(g,v,dx,dy,t,{ink,bevel,mix}){
    if(v===v.incident.car){
      // Twin hood extractors and a short dark lip on the deck.
      for(const x of [-5,3]){
        ink(g,x,-16,3,4,mix(v.color,'#26393f',.4));
        for(const y of [-16,-14])ink(g,x,y,3,1,'#364043');
      }
      ink(g,-7,15,15,2,'#273336');
      ink(g,-7,15,14,1,mix(v.color,'#363d3e',.47));
      ink(g,-6,14,10,1,mix(v.color,'#e1d6b6',.47));
      return;
    }
    // Touring hard-shell case on two transverse bars. The nose tapers
    // forward over the windshield. Use the same parallax as the roof.
    g.save();g.translate(dx,dy);
    for(const y of [-3,8]){
      ink(g,-8,y,17,2,'#29363a');ink(g,-7,y,15,1,'#8e9591');
    }
    bevel(g,-4,-9,12,24,4,'#25353b99');
    bevel(g,-5,-11,11,25,3,'#29373b');
    bevel(g,-5,-11,10,23,3,'#79817e');
    bevel(g,-5,-11,9,22,3,'#b0b3a8');
    bevel(g,-4,-10,6,20,2,'#c7c6b8');
    ink(g,-4,-7,1,13,'#dbd9c9');
    for(const x of [-2,1])ink(g,x,-4,1,12,'#aaac9f');
    ink(g,-2,11,4,1,'#6b7472');
    g.restore();
  }
  return {tryStart,start(){},move,step,trim,draw(){}};
})();
