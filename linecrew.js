// A rolling stripe crew works in tandem. The rear sprayer rides the
// dashed line. The pilot pickup occupies one lane ahead of it.
const LineCrew=(()=>{
  'use strict';
  function eligible(v){
    return (v.lane===2||v.lane===4) && !v.wreck && !v.disabled && !v.unit &&
      !v.ramp && !v.medic && !v.incident && !v.visitor && !v.club &&
      !v.swerve && !v.evasion && !v.laneChange && !v.brake && !v.passWorks;
  }
  function tryStart(c,key,begin,straight,soundsClear,distanceAt){
    if(c.wanted || c.distance<c.freewayEnd-160 || c.x<c.highwayX(c.distance)-134)return false;
    const hidden=Math.max(490,(c.viewHeight||0)*.73+62);
    const cars=c.traffic.filter(v=>v.speed>0).sort((a,b)=>a.encounterTime-b.encounterTime);
    for(let i=0;i+1<cars.length;i++){
      const rear=cars[i],pilot=cars[i+1],at=rear.encounterTime,y=rear.encounterY;
      const lead=at-c.elapsed,slot=pilot.encounterTime-at;
      if(lead<4.6 || lead>9.9 || slot<1.47 || slot>2.85 ||
        !eligible(rear)||!eligible(pilot)||rear.y-c.distance<hidden||pilot.y-c.distance<hidden)continue;
      const pass=Math.max(2.05,slot),next=at+pass,front=distanceAt(next);
      const rain=c.weather.front;
      if(rain?.rain && rain.stop>at-8 && rain.start<next+1)continue;
      if(!straight(c,y,680)||!straight(c,front,510)||Math.abs(y-c.bayAt)<920 ||
        Math.abs(front-c.bayAt)<920 || !soundsClear(c,at) || !soundsClear(c,next))continue;
      // Slower than commuters. Check the whole swept interval from the
      // handoff outside the camera to the cart clearing the second pickup.
      const speed=50+(key>>>8)%6;
      const from=y-speed*lead,to=front-speed*(lead+pass);
      if(cars.some(v=>{
        if(v===rear||v===pilot)return false;
        if(v.encounterTime>at-1.76 && v.encounterTime<next+1.67)return true;
        const end=v.y+((v.vy??v.speed)-speed)*(lead+pass+2.7);
        return Math.max(v.y,end)>from-73 && Math.min(v.y,end)<to+73;
      }))continue;
      if(c.riders.some(v=>v.road&&!v.west&&!v.fall&&
          Math.abs(v.y+v.speed*lead-y)<front-y+120))continue;
      const road=c.roads(y).find(r=>r.id==='northbound');
      if(!road||road.lanes.length!==2)continue;
      const center=(road.lanes[0].x+road.lanes[1].x)*.5;
      const safe=road.lanes[(key>>>4)&1].x;
      begin(c,'linecrew',key,center,safe,y,at,rear);
      const e=c.incident;
      e.lead=pilot;e.pass=pass;
      Object.defineProperty(pilot,'incident',{value:e,configurable:true});
      for(const v of [rear,pilot]){
        const trailing=v===rear,x=trailing?center:2*center-safe;
        // Lane-based forecasts used by the chase AI should see the
        // sprayer between lanes at the same position as its hit box.
        const lane=x<center?2:4,offset=x-road.lanes[lane===2?0:1].x;
        Object.assign(v,{x,y:trailing?from:to,encounterTime:trailing?at:next,
          encounterY:trailing?y:front,angle:0,speed,vx:0,vy:speed,mergeCandidate:false,
          lane,offset,model:2,rack:null,color:trailing?'#cb913c':'#c18a3a'});
      }
      return true;
    }
    return false;
  }
  function move(e,time,v){
    v.y=v.encounterY+v.speed*(time-v.encounterTime);
  }
  // Recoat the existing highway dashes. A caster crossing a freshly
  // sprayed dash picks up a little paint, then sheds less each turn.
  const dash=y=>y%52>34||y%52===0;
  function start(c,e){
    e.wheels=[{side:-1},{side:1}];e.marks=[];
  }
  function step(c,e){
    const nozzle=e.car.wreck?.y??e.car.y;
    e.lastStripe=nozzle-24;
    if(c.distance<e.y-565 || c.distance>e.y+120)return;
    const y=Math.round(c.distance-7);
    for(const w of e.wheels){
      const x=c.x+w.side*5.5-7*Math.sin(c.turn);
      if(y<e.lastStripe && dash(y) && Math.abs(x-e.x-.5)<1.8)w.wet=y;
      if(w.wet==null || y-w.wet>40 || w.last===y)continue;
      w.last=y;
      const age=y-w.wet;
      if(age%8<Math.max(2,7-age*.14))e.marks.push({x,y,age});
    }
  }
  function ground(g,c,e,left,far,time){
    const last=Math.round(e.lastStripe??e.car.y-24);
    const near=Math.max(far-g.canvas.height,e.y-580);
    const x=Math.round(e.x-left);
    for(let y=Math.max(last-790,near);y<=Math.min(far,last);y++){
      if(!dash(y))continue;
      const age=Math.max(0,last-y);
      g.fillStyle=age<34?'#f3eed9':age<150?'#e0deca':'#cacbb8';
      g.fillRect(x,far-y,2,1);
      if(age<10 && !e.car.wreck){
        g.fillStyle='#ebdfbb52';
        g.fillRect(x-1,far-y,4,1);
      }
    }
    for(const m of e.marks){
      g.fillStyle=m.age<10?'#e6e2c5ad':m.age<22?'#dedbbd77':'#e0dfbc48';
      g.fillRect(Math.round(m.x-left),far-m.y,1,2);
    }
  }
  function trim(g,v,dx,dy,time,{ink,bevel,trace}){
    const e=v.incident,rear=v===e.car,power=!v.wreck;
    const loop=(time*1.21+(rear?0:.37))%1;
    // Roof strobes on an aluminum rail. The two trucks are deliberately
    // out of phase so their direction indicators stay distinguishable.
    const x=dx,y=dy-2;
    bevel(g,x-9,y-1,19,4,1,'#414547');
    ink(g,x-7,y-1,15,1,'#b3ab8c');
    ink(g,x-2,y,5,2,'#747268');
    for(const side of [-1,1]){
      const lit=power && (((loop+(side<0?.5:0))%1)<.13);
      const bx=x+side*6-2;
      ink(g,bx,y,5,2,lit?'#f6ad31':'#a45d2a');
      if(lit)ink(g,bx+1,y,3,1,'#ffefb8');
    }
    // The pump and the paint reservoir feed a low, centered spray bar.
    const by=12+dy;
    for(const side of [-1,1]){
      const u=side*6;
      ink(g,u-1,7,3,13,'#434849');
      ink(g,u-1,8,1,11,'#9d9984');
      trace(g,u,19,x+u,by+2,'#737570');
    }
    if(rear){
      bevel(g,-5,13,11,8,2,'#736e5e');
      bevel(g,-5,12,11,7,2,'#b6b5a4');
      ink(g,-4,14,8,2,'#e0dbc7');
      for(const u of [-3,2])ink(g,u,14,1,5,'#575c59');
      trace(g,3,18,1,22,'#333e3d');
      ink(g,-4,22,9,2,'#343a3b');ink(g,-3,22,7,1,'#939489');
      ink(g,-1,22,3,3,'#596463');ink(g,0,23,1,2,'#d4c59c');
    }else{
      for(const u of [-4,0,4]){
        ink(g,u-2,17,4,3,'#4a4135');
        ink(g,u-1,14,2,5,'#bc5227');ink(g,u-1,16,2,1,'#e1ded1');
      }
    }
    // Black hinged arrow board with moving banks of amber lamps. Both
    // ends light on the paint truck. The pilot points to one open lane.
    bevel(g,x-11,by-6,23,12,1,'#313a3a');
    ink(g,x-10,by-6,21,1,'#a8a790');
    ink(g,x-10,by-5,21,1,'#5a615a');
    ink(g,x-10,by-4,21,9,'#182526');
    for(const u of [-9,9])ink(g,x+u,by-5,1,1,'#dedbc1');
    const open=Math.sign(e.safeX-e.x);
    for(const side of [-1,1]){
      if(!rear&&side!==open)continue;
      for(let i=rear?2:-7;i<=8;i++){
        const phase=(i+(rear?-2:7))/(rear?6:15);
        const on=power&&loop>.36*phase&&loop<.82+.12*phase;
        ink(g,x+side*i,by,1,1,on?'#ffe598':power?'#c2883a':'#574433');
      }
      for(const s of [-1,1])for(let i=1;i<=3;i++){
        const on=power&&loop>.28&&loop<.94;
        const ax=x+side*(8-i),ay=by+i*s;
        ink(g,ax-(side>0?1:0),ay,2,1,on?'#ffbe47':power?'#c48333':'#574433');
        if(on)ink(g,ax,ay,1,1,'#ffe598');
      }
    }
  }
  return {tryStart,start,move,step,ground,trim,draw(){}};
})();
