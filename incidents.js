// Incidents are attached to gaps and vehicles that already exist. A run has
// a separate random stream for them so sampling a gap can't re-roll traffic.
const Incidents=(()=>{
  'use strict';
  function hash(a,b){
    let h=Math.imul(a^b,0x9e3779b1);
    h=Math.imul(h^h>>>16,0x7feb352d);
    h=Math.imul(h^h>>>15,0x846ca68b);
    return (h^h>>>16)>>>0;
  }
  function reset(c){
    const k=hash(c.seed,0x1a66c7);
    c.incident=null;
    c.hazards={started:c.elapsed,lastTime:-Infinity,draw:0,history:[],count:0,
      next:c.elapsed+.15+k%220*.01,first:k%100<91?4110+(k>>>13)%1410:11000+(k>>>13)%1170};
  }
  // Each seed rules out one opener. Choose that seed on an ordinary retry
  // so the last opening hazard can't lead twice, even if the preferred
  // choice doesn't fit the road. A shared seed includes that same rule.
  const openings=['tread','flat','spill','queue','wind','water','merge','works'];
  // Choose the less common arrivals separately so the old combinations
  // retain their relative weights and are still available on both routes.
  const special=h=>h%17===3 || h%17===13?'float':
    h%17===7 || h%17===14?'ducks':
    h%13===4?'pass':h%13===0?'skiff':null;
  const opener=h=>special(h)??(h%9===7?'yield':openings[h%openings.length]);
  const opening=seed=>opener(hash(seed,0xe36ba));
  const rare=['lunch','soak','wrongExit','hat','mattress','bin','sweeper','cooler','recovery','diner','spray','slingshot','beachball','linecrew'];
  const rested=seed=>rare[hash(seed,0x5c4b)%25]??(hash(seed,0x7977)%15===0?'radar':opener(hash(seed,17)));
  const previous=[];
  function freshSeed(){
    let best;
    for(let n=0;;n++){
      const seed=Math.floor(Math.random()*4294967296);
      if(!previous.length)return seed;
      if(rested(seed)===previous[0]){
        best=seed;
        if(!previous.includes(opening(seed)))return seed;
      }
      if(n>=128)return best??seed;
    }
  }
  function kick(c,n){
    // A light obstacle steals some steering authority. Even two adjacent
    // cones can't multiply a wheel snag into an uncontrollable launch.
    const e=c.incident;
    if(!e || !Number.isFinite(n))return;
    const impulse=Math.max(-64,Math.min(64,n));
    c.velocity+=impulse;
    if((e.kind==='spill'||e.kind==='float') && !e.snag){
      const crate=e.kind==='spill';
      // Wood catches the axle sharply, vinyl wraps a caster and pulls
      // for a little longer. Opposite steering always has authority.
      const sign=Math.sign(impulse)||Math.sign(e.safeX-e.x)||1;
      const strength=crate?.76+.24*Math.min(1,Math.abs(n)/55):.58+.42*Math.min(1,Math.abs(n)/19);
      e.snag={at:c.elapsed,duration:crate?.72:.94,impulse,sign,
        pull:(crate?40:51)*strength,loss:(crate?.29:.39)*strength};
    }
    if(!e.thud || c.elapsed-e.thud>.095)e.thud=c.elapsed;
  }
  function casterDrag(e,t){
    const s=e.snag;
    const age=t-s.at,u=age/s.duration;
    if(u>=1){
      e.grip=1;e.wind=0;e.yaw=0;e.snag=null;return;
    }
    const load=ease(u*6)*(1-ease((u-.32)/.68));
    e.wind=s.sign*s.pull*load;
    e.grip=1-s.loss*load;
    // The basket lags the initial sideways impulse. A short rebound
    // reads as the caster straightening, with no camera shake.
    e.yaw=-s.impulse/250*Math.exp(-age*19)+s.sign*load*Math.sin(age*18)*.065;
  }
  function soundsClear(c,time){
    return ![c.motorClub?.lastPass,c.visitors?.lastTime,c.assistance?.time,
      c.lastMedicTime,c.ambulance?.encounterTime].some(t=>Math.abs(t-time)<9) &&
      !c.traffic.some(v=>(v.medic||v.club||v.visitor||v.disabled) && Math.abs(time-v.encounterTime)<9);
  }
  function straight(c,y,pad){
    const local=y<c.freewayStart;
    if(local)return c.route && y>c.forkEnd+pad && y<c.freewayStart-pad;
    if(y<c.freewayEnd+pad || c.interchangeAt(y,pad) ||
        y>c.cityStart-2230 && y<c.desertStart+1300)return false;
    // The next road beyond an unchosen exit isn't settled yet.
    const last=c.interchanges.at(-1);
    return !last || last.decision!==null || y<last.start;
  }
  function begin(c,kind,key,x,safeX,y,at,car=null){
    const s=c.hazards;
    const asset=kind==='linecrew'?LineCrew:kind==='beachball'?BeachBall:
      kind==='slingshot'?Slingshot:kind==='spray'?Spray:
      kind==='diner'?Diner:kind==='recovery'?Recovery:kind==='cooler'?Cooler:kind==='sweeper'?Sweeper:
      kind==='hat'?Sunhat:kind==='mattress'?MovingDay:kind==='bin'?Curbside:
      kind==='lunch'?LunchRun:kind==='soak'?Soak:kind==='wrongExit'?WrongExit:
      kind==='radar'?SpeedTrap:kind==='float'?FloatTrip:kind==='ducks'?CrossingFlock:
      kind==='spill'?Spill:kind==='works'?Works:kind==='flat'?Flat:
      kind==='tread'?Tread:kind==='yield'?MoveOver:kind==='skiff'||kind==='pass'?Highway:
      kind==='merge'||kind==='queue'?Drivers:Squall;
    const e=c.incident={kind,key,x,safeX,y,at,car,asset,kick,grip:1,wind:0};
    if(car){
      // Keep the event reference out of serialized vehicle snapshots.
      Object.defineProperty(car,'incident',{value:e,configurable:true});
      car.mergeCandidate=false;
    }
    s.lastTime=at;
    s.history.unshift(kind);s.history.length=Math.min(5,s.history.length);
    if(!s.count && !c.practice){previous.unshift(kind);previous.length=Math.min(3,previous.length);}
    s.count++;
    const gap=hash(key,0xc9db)/4294967296;
    // Reservations need another four to nine seconds of road ahead. Keep
    // a few long breathers while letting another opening arrive earlier.
    s.next=at+19+gap*15+gap**5*9;
    asset.start(c,e);
  }
  function maintenance(c,key){
    // Replace an offscreen commuter with a stationary works truck. Book
    // a break before it so another car can't meet the cart at the taper.
    if(c.wanted || c.x< -134 || c.distance<c.freewayEnd-220)return false;
    for(const v of c.traffic){
      const at=v.encounterTime,lead=at-c.elapsed,y=v.encounterY;
      if(lead<6.2 || lead>9.7 || v.y-c.distance<Math.max(490,(c.viewHeight||0)*.73+45) ||
         !ordinary(v) || v.lane!==2 && v.lane!==4 ||
         !straight(c,y,710) || !soundsClear(c,at) || Math.abs(y-c.bayAt)<900)continue;
      const x=v.lane===2?-100:-48,safeX=x===-100?-48:-100;
      const others=c.traffic.filter(b=>b!==v && b.speed>0 && b.y<y+110 && b.y>y-1180);
      if(others.some(b=>!ordinary(b) || b.ramp || b.laneChange ||
        b.encounterTime-at> -2.18 && b.encounterTime-at<1.35 ||
        b.y>y-470 && b.y<y+74 && b.lane===v.lane))continue;
      for(const b of others){
        // A driver already ahead of the works stays there. Approaching
        // drivers signal and merge before reaching the first cone.
        if(b.y>=y+74 || b.encounterTime>at+4.8)continue;
        b.passWorks=y;
        if(b.lane===v.lane)b.worksLane=x===-100?4:2;
      }
      Object.assign(v,{x,y,offset:0,angle:0,model:2,color:key&4?'#bb793d':'#ca9956',
        disabled:true,rack:null,turnSignal:'hazards',signalSince:c.elapsed,vx:0,vy:0,speed:0});
      begin(c,'works',key,x,safeX,y,at,v);
      return true;
    }
    return false;
  }
  function ordinary(v){
    return v.speed>0 && !v.wreck && !v.unit && !v.ramp && !v.swerve &&
      !v.disabled && !v.club && !v.medic && !v.incident && !v.visitor &&
      !v.brake && !v.laneChange && !v.passWorks;
  }
  function wrongTurn(c,key){
    // The fork normally has just one northbound car per wave. Move an
    // isolated one into the outer lane while it's still beyond the camera.
    if(c.wanted || c.distance<c.freewayEnd || c.x<c.highwayX(c.distance)-134)return false;
    for(const v of c.traffic){
      const y=v.encounterY,at=v.encounterTime,lead=at-c.elapsed;
      if(!ordinary(v) || v.lane!==2 || lead<4 || lead>9 ||
          v.y-c.distance<Math.max(490,(c.viewHeight||0)*.73+52))continue;
      const j=c.interchangeAt(y);
      if(!j || j.decision!==null || y-j.start<270 || y-j.start>321 ||
          !soundsClear(c,at) || Math.abs(y-c.bayAt)<840 ||
          c.traffic.some(b=>b!==v && b.speed>0 && Math.abs(b.encounterTime-at)<1.74))continue;
      Object.assign(v,{lane:4,rack:null,model:2});
      const bend=c.highwayX(y);
      begin(c,'wrongExit',key,-48+v.offset+bend,-100+bend,y,at,v);
      return true;
    }
    return false;
  }
  // The recovery truck needs a second body length behind its hitch. Keep
  // the second vehicle on a straight until both ends have left the screen.
  function recovery(c,key){
    const limit=Math.max(500,(c.viewHeight||0)*.73+110);
    for(const v of c.traffic){
      const at=v.encounterTime,y=v.encounterY,lead=at-c.elapsed,local=y<c.freewayStart;
      if(v.incident||v.unit||v.disabled||v.medic||v.rack||v.wreck||v.visitor||v.club||
        v.brake||v.laneChange||v.ramp||v.passWorks||v.evasion||v.swerve||lead<4.1||lead>7.6||
        v.y-c.distance<limit||!straight(c,y,710)||!soundsClear(c,at)||Math.abs(y-c.bayAt)<790)continue;
      const down=v.speed<0;
      if(local?(v.district!==c.route||(c.route==='market'?!down||v.lane!==0:down||v.branchLane!==1)):
        (down?v.lane!==0:v.lane!==4))continue;
      const road=c.roads(y).find(r=>r.id===(local?c.route:down?'southbound':'northbound'));
      if(!road || Math.abs(road.lanes[down?0:1].x+v.offset-v.x)>2)continue;
      const gap=down?1.18:1.95;
      if(c.traffic.some(b=>{
        if(v===b || local && b.district!==c.route)return false;
        if(Math.abs(b.encounterTime-at)<gap)return true;
        if((b.speed<0)!==down || b.lane!==v.lane && !b.laneChange && !b.mergeCandidate)return false;
        const a=(down?-1:1)*(b.y-v.y);
        const z=a+(down?-1:1)*((b.vy??b.speed)-v.speed)*(lead+2);
        return Math.min(a,z)<60 && Math.max(a,z)>-122;
      }))continue;
      begin(c,'recovery',key,v.x,road.lanes[down?1:0].x,y,at,v);
      return true;
    }
    return false;
  }
  function vehicle(c,key,kind){
    const limit=Math.max(470,(c.viewHeight||0)*.73+46);
    for(const v of c.traffic){
      const at=v.encounterTime,lead=at-c.elapsed,y=v.encounterY;
      // A crossing leaves the driver's vehicle exactly as it was.
      // Only the crossing itself must start beyond the visible road.
      const hidden=kind==='ducks'?y-49-c.distance>limit && v.y-c.distance>=470:v.y-c.distance>=limit;
      if(!ordinary(v) || lead<4 || lead>9 || !hidden ||
         !straight(c,y,540) || !soundsClear(c,at) || Math.abs(y-c.bayAt)<750)continue;
      const local=y<c.freewayStart;
      if(local && (v.district!==c.route || v.y<c.forkEnd+30) ||
          !local && (v.lane!==2&&v.lane!==4 || c.x< -134))continue;
      const lane=c.roads(y).find(r=>r.id===(local?c.route:'northbound'));
      if(!lane)continue;
      const x=lane.lanes[local?(c.route==='market'?2:v.branchLane):v.lane===4?1:0].x+v.offset;
      const safeX=lane.lanes[local&&c.route==='market'?1:x<(lane.left+lane.right)/2?1:0].x;
      // On Millhaven opposing lanes can be occupied. Never plan a move
      // that would force the cart into an oncoming vehicle.
      const neighbors=c.traffic.filter(b=>b!==v && (local?b.district===c.route:b.speed>0));
      if(kind==='sweeper' || kind==='cooler' || kind==='spray' || kind==='beachball'){
        const sweep=kind==='sweeper',rain=c.weather.front;
        if(kind==='beachball' && (!local && c.landscape(y,1)<.50 ||
            neighbors.some(b=>Math.abs(b.encounterTime-at)<2)))continue;
        if(c.wanted>1 || v.rack || (local?c.route!=='river'||v.branchLane!==1:v.lane!==4) ||
           Math.abs(x-v.x)>4 || rain?.rain && at>rain.start-2 && at<rain.stop+3 ||
           neighbors.some(b=>Math.abs(b.encounterTime-at)<1.86))continue;
        if(sweep){
          if(c.riders.some(r=>!r.west && r.road && !r.fall &&
              Math.abs(r.y+r.speed*lead-y)<100))continue;
          if(!straight(c,y,680) || !local && c.landscape(y,1)>.43 ||
            y-lead*30-c.distance<limit || neighbors.some(b=>{
              if(b.speed<=0 || !(b.laneChange || b.mergeCandidate || b.lane===v.lane &&
                 (!local || b.branchLane===v.branchLane)))return false;
              const from=b.y-(y-30*lead),to=from+((b.vy??b.speed)-30)*(lead+2.4);
              return Math.min(from,to)<72 && Math.max(from,to)>-72;
            }))continue;
        }else Object.assign(v,{model:2,color:['#477881','#b7b198','#6c826a','#505e79'][key%4]});
        begin(c,kind,key,x,safeX,y,at,v);
        return true;
      }
      if(kind==='hat'||kind==='mattress'){
        const hat=kind==='hat',rain=c.weather.front;
        if(c.wanted || local && c.route!=='river' || v.rack ||
           Math.abs(v.x-x)>4 || rain?.rain && at>rain.start-2 && at<rain.stop+3 ||
           neighbors.some(b=>Math.abs(b.encounterTime-at)<1.83))continue;
        // Leave room behind the convertible to catch the passenger's hat.
        if(hat && (c.sunhat || (local?v.branchLane!==0:v.lane!==2) ||
            !local && c.landscape(y,1)<.58))continue;
        if(!hat && (local?v.branchLane!==1:v.lane!==4))continue;
        Object.assign(v,{model:hat?0:2,color:(hat?
          ['#a14d3f','#437980','#c4ac77','#5b8671']:['#677982','#935144','#57746c','#917451'])[key%4]});
        begin(c,kind,key,x,safeX,y,at,v);
        return true;
      }
      if(kind==='lunch'||kind==='soak'){
        const rain=c.weather.front;
        if(c.wanted || (local?c.route!=='river' || v.branchLane!==1:v.lane!==4) ||
          neighbors.some(b=>Math.abs(b.encounterTime-at)<1.7))continue;
        if(kind==='lunch'){
          if(!local && c.landscape(y,1)<.92 || rain?.rain && at>rain.start-2 && at<rain.stop+2)continue;
          Object.assign(v,{model:2,rack:null,color:['#7a918c','#8f5144','#587581','#b7b39d'][key%4]});
        }else{
          if(!rain?.rain || at<rain.start+3 || at>rain.stop+9)continue;
          Object.assign(v,{model:1,rack:null});
        }
        begin(c,kind,key,x,safeX,y,at,v);
        return true;
      }
      if(kind==='float'){
        if(local?c.route!=='river':c.landscape(y,1)<.53)continue;
        if(c.wanted>1 || neighbors.some(b=>Math.abs(b.encounterTime-at)<1.82))continue;
        Object.assign(v,{model:2,rack:null,color:['#628085','#6b818f','#b9b397','#708377'][key%4]});
        begin(c,kind,key,x,safeX,y,at,v);
        return true;
      }
      if(kind==='ducks'){
        // A slow crossing on the waterfront, never a concrete causeway.
        // The brood will already be through the passing lane by the time
        // the cart arrives. Keep the whole approach clear of other drivers.
        if(!local || c.route!=='river' || v.branchLane!==1 || c.wanted || v.rack ||
          y<4900 || y>8330 || Math.abs(y-5760)<150 || Math.abs(Pier.locate(c)?.y-(y-49))<86 ||
          neighbors.some(b=>{
            const gap=b.encounterTime-at;
            if(Math.abs(gap)<1.8 || b.laneChange && Math.abs(gap)<3.6)return true;
            if(b.branchLane===1 && gap<0){
              const separation=y-b.encounterY+gap*b.speed;
              return separation<62+2.55*v.speed+Math.max(0,b.speed-v.speed)*4;
            }
            if(b.speed<=0)return false;
            const crossing=gap+(y-49-b.encounterY)/b.speed;
            return b.branchLane===1?crossing> -2.35 && crossing<.75:
              crossing> -4.45 && crossing< -1.7;
          }))continue;
        begin(c,kind,key,x,safeX,y,at,v);
        return true;
      }
      if(kind==='pass'){
        // Borrow an existing pair on the same carriageway. After the
        // first pass there must be time to get back around the slower van.
        if(local || v.lane!==4 || c.wanted || lead<4.65 || Math.abs(x-v.x)>4 ||
            !straight(c,y,850) || !soundsClear(c,at+2.5))continue;
        const ahead=neighbors.filter(b=>b.encounterTime>at).sort((a,b)=>a.encounterTime-b.encounterTime)[0];
        if(!ahead || !ordinary(ahead) || ahead.y-c.distance<limit || ![2,4].includes(ahead.lane) ||
            ahead.encounterTime-at<1.85 || ahead.encounterTime-at>2.75 ||
            !straight(c,ahead.encounterY,680) ||
            neighbors.some(b=>b!==ahead && b.encounterTime>at-1.74 && b.encounterTime<ahead.encounterTime+1.59))continue;
        v.rack=null;v.model=0;
        begin(c,kind,key,safeX+v.offset,lane.lanes[1].x,y,at,v);
        const e=c.incident;
        e.lead=ahead;
        Object.assign(ahead,{model:1,lane:4,x:lane.lanes[1].x+ahead.offset,rack:null,
          delivery:true,mergeCandidate:false,color:'#b7b4a2'});
        Object.defineProperty(ahead,'incident',{value:e,configurable:true});
        return true;
      }
      if(kind==='skiff'){
        // Use the truck's reserved slot, including spare length for the
        // trailer. Only tow on an open coastal road or the first interstate.
        if(local && c.route!=='river' || !local && v.lane!==4 ||
          v.y-c.distance<limit+72 || c.wanted>1 || !straight(c,y,790) ||
          Math.abs(x-v.x)>4 || neighbors.some(b=>b.encounterTime>at-2.03 && b.encounterTime<at+1.65))continue;
        Object.assign(v,{model:2,rack:null,color:['#767f72','#aead9c','#607889','#934f3e'][key%4]});
        begin(c,kind,key,x,safeX,y,at,v);
        return true;
      }
      if(neighbors.some(b=>Math.abs(b.encounterTime-at)<(kind==='spill'?1.42:1.66)))continue;
      // The cart overtakes a following driver FIRST. Project their gap
      // through the slowdown, including the road still visible behind us.
      if(kind==='flat' && neighbors.some(b=>{
        if(b.speed<=0 || (!b.laneChange && (b.lane!==v.lane || local && b.branchLane!==v.branchLane)))return false;
        if(b.encounterTime>at)return b.encounterTime-at<3.8;
        const gap=y-b.encounterY-(at-b.encounterTime)*b.speed;
        const closing=b.speed-.53*v.speed;
        return gap<56+.47*v.speed+Math.max(0,closing)*(local?3.4:2.7);
      }))continue;
      if(kind==='queue'){
        if(local && c.route==='market' || v.y>y-230 || Math.abs(v.x-x)>5)continue;
        if(neighbors.some(b=>b.speed>0 && b.encounterTime-at>0 && b.encounterTime-at<3.1 &&
          (b.laneChange || b.lane===v.lane && (!local || b.branchLane===v.branchLane))))continue;
      }
      if(kind==='merge'){
        if(local || v.lane!==4 || c.wanted || lead<5.1 || !straight(c,y,750) ||
          c.landscape(y,1)>.12 || Math.abs(y-15340)<320 || Math.abs(y-16240)<320)continue;
        if(neighbors.some(b=>b.y<y+52 && b.y+(b.vy??b.speed)*lead>y-72 && b.lane===4))continue;
      }
      if(kind==='yield'){
        // The through driver moves over for an occupied shoulder. Book
        // only an isolated right-lane car, with both lanes clear during
        // the approach and no ramp, bridge, river wall or railway nearby.
        if(local || v.lane!==4 || c.wanted || lead<5 || Math.abs(v.x-x)>4 ||
          !straight(c,y,780) || c.landscape(y,1)>.12 || Math.abs(y-12780)<270 ||
          Math.abs(y-15340)<320 || Math.abs(y-16240)<320 ||
          neighbors.some(b=>Math.abs(b.encounterTime-at)<1.79 ||
            Math.abs(b.y+(b.vy??b.speed)*lead-y)<130))continue;
        // x names the lane that will be occupied as the cart catches up.
        begin(c,kind,key,safeX+v.offset,lane.lanes[1].x,y,at,v);
        return true;
      }
      if(kind==='spill'){v.model=2;v.color=['#a86e53','#597578','#7c8464'][key%3];}
      v.rack=null;
      begin(c,kind,key,x,safeX,y,at,v);
      return true;
    }
    return false;
  }
  function curbside(c,key,distanceAt){
    if(c.route!=='river' || c.wanted || c.distance>7800)return false;
    // Fit the roll between real cars. The bin can only start on an open
    // piece of sidewalk away from tree trunks, the pier and the park path.
    const cars=c.traffic.filter(v=>v.district==='river');
    const first=c.elapsed+4.3,landing=Pier.locate(c)?.y;
    const gaps=cars.map(v=>v.encounterTime).sort((a,b)=>a-b);
    const options=[first+1.15];
    for(let j=1;j<gaps.length;j++){
      const t=(gaps[j-1]+gaps[j])*.5;
      if(t>first && t<first+4.2)options.push(t);
    }
    for(const at of options){
      const y=distanceAt(at),dt=at-c.elapsed;
      if(y<4900 || y>8370 || !soundsClear(c,at) || !straight(c,y,420) ||
         Math.abs(y-5715)<148 || Math.abs(landing-y)<112 ||
         [4938,5241,6178,7080,7630,7855,8410].some(p=>Math.abs(p-y)<44))continue;
      const road=c.roads(y)[1],i=Math.floor(y/290);
      if(!road || c.terrainAt(road.right+7,y)!=='paved' ||
         [i,i+1].some(n=>Math.abs(Pier.treeAt(n)-y)<36))continue;
      if(c.riders.some(b=>!b.west && !b.fall && Math.abs(b.y+b.speed*(dt-1)-y)<105))continue;
      if(cars.some(v=>{
        if(Math.abs(v.encounterTime-at)<1.08)return true;
        if(v.branchLane!==1 && !v.laneChange && !v.mergeCandidate)return false;
        const crossing=(y-v.y)/Math.max(1,v.vy)-dt;
        return crossing> -1.8 && crossing<1.23;
      }))continue;
      begin(c,'bin',key,road.lanes[1].x,road.lanes[0].x,y,at);
      return true;
    }
    return false;
  }
  function weather(c,key,kind,distanceAt){
    const at=c.elapsed+4.7+(key>>>8)%145*.01,y=distanceAt(at);
    if(!straight(c,y,420) || !soundsClear(c,at) || Math.abs(y-c.bayAt)<830)return false;
    const local=y<c.freewayStart,west=!local && c.x< -134;
    const road=c.roads(y).find(r=>r.id===(local?c.route:west?'southbound':'northbound'));
    if(!road)return false;
    const front=c.weather.front;
    if(kind==='water'){
      if(!front?.rain || at<front.start+3 || at>front.stop+8)return false;
    }else if(kind==='wind' && (local?c.route!=='river':c.landscape(y,1)<.55 && c.weather.cloud<.25 && (key&15)>4))return false;
    const east=local && c.route==='market'?2:key%2;
    let x=road.lanes[east].x,safeX=road.lanes[east===1?0:1].x;
    if(kind==='tread'){
      // Do not place road debris underneath an approaching car. Test
      // the track each driver will sweep from now until the cart arrives.
      if(local && c.route==='market' || west)return false;
      for(const px of [x,safeX]){
        const occupied=c.traffic.some(v=>{
          if(v.speed<=0 || local && v.district!==c.route)return false;
          const vy=v.vy??v.speed,dt=at-c.elapsed;
          if(Math.abs(v.encounterTime-at)<1.08)return true;
          const dx=local?road.lanes[v.branchLane]?.x:v.lane===4?-48:-100;
          // The cart needs the other lane while setting up the dodge.
          // Check that earlier position as well as the instant of passing.
          const approach=at-122/c.forwardSpeed;
          if((v.laneChange || v.mergeCandidate || dx!==px) &&
              v.y+(approach-c.elapsed)*vy>=y-122-38 && v.encounterTime<at)return true;
          return v.y<=y+38 && v.y+dt*vy>=y-62 && (v.laneChange||v.mergeCandidate||Math.abs(dx-px)<29);
        });
        if(occupied)continue;
        begin(c,kind,key,px,px===x?safeX:x,y,at);
        return true;
      }
      return false;
    }
    // Put standing water where a driver can see a dry line beside it.
    const pack=c.traffic.filter(v=>Math.abs(v.encounterTime-at)<1.05 &&
      (local?v.district===c.route:(v.speed<0)===west));
    if(pack.length>1 || pack[0]?.laneChange)return false;
    if(kind==='water' && pack.length){
      const v=pack[0];
      if(!ordinary(v) || local && v.speed<0)return false;
      if(Math.abs(v.x-x)>Math.abs(v.x-safeX))[x,safeX]=[safeX,x];
      v.mergeCandidate=false;
    }
    if(kind==='wind')x=(road.left+road.right)*.5;
    begin(c,kind,key,x,safeX,y,at);
    return true;
  }
  // A southbound driver brakes and turns right into the lunch counter.
  // Follow the curved curb cut to the aisle behind the parked cars.
  function diner(c,key,distanceAt){
    if(c.route!=='market'||c.distance<4200||c.distance>5080||c.wanted)return false;
    let lo=c.elapsed,hi=lo+14;
    for(let i=0;i<18;i++){
      const mid=(lo+hi)*.5;
      if(distanceAt(mid)<5710)lo=mid;else hi=mid;
    }
    const at=(lo+hi)*.5,limit=Math.max(460,(c.viewHeight||0)*.73+55);
    if(5710-c.distance<limit||!soundsClear(c,at))return false;
    // Reuse one approaching driver. Keep the through lane clear and
    // leave enough space behind the turning car for it to brake.
    const front=5754+47*(at-1.76-c.elapsed);
    const car=c.traffic.find(v=>v.speed<0 && !v.medic && !v.visitor && !v.incident && !v.wreck &&
      !v.disabled && !v.unit && !v.ramp && v.y-c.distance>limit && Math.abs(v.encounterTime-at)<1.28);
    if(!car||c.traffic.some(b=>b!==car && b.district==='market' &&
        (Math.abs(b.encounterTime-at)<1.02 || b.lane===0 &&
          (Math.abs(b.y-front)<76 || Math.abs(b.y+b.speed*(at-c.elapsed)-5710)<84))))return false;
    Object.assign(car,{x:-232,y:front,angle:0,model:0,lane:0,rack:null,offset:0,
      speed:-47,vx:0,vy:-47,facing:'down',encounterTime:at,encounterY:5710});
    begin(c,'diner',key,car.x,-128,5710,at,car);
    return true;
  }
  const Diner={
    // Time, position and tangent velocity at each bend. The last section
    // lets the car coast to a stop before the end of the forecourt.
    path:[[-1.76,-232,5754,0,-47],[-.48,-242,5717,-19,-15],
      [.18,-260,5711,-31,3],[1.54,-305,5730,-32,0],[3.68,-351,5730,0,0]],
    start(c,e){e.car.signalSince=e.at-2.5;this.move(e,c.elapsed,e.car);},
    move(e,t,v){
      const a=t-e.at;
      v.turnSignal=a>=-2.5&&a<.42?'right':null;
      if(a>=-1.92&&a<-.46||a>=2.26&&a<3.88)v.lampsUntil=t+.055;
      if(a< -1.76){v.y=5754-47*(a+1.76);return;}
      let i=1;
      while(i<this.path.length-1 && a>this.path[i][0])i++;
      const p=this.path[i-1],q=this.path[i],len=q[0]-p[0],u=clamp((a-p[0])/len);
      for(const j of [1,2]){
        const b=p[j+2],d=q[j+2],gap=q[j]-p[j];
        v[j===1?'x':'y']=p[j]+ease(u)*gap+len*u*(1-u)*((1-u)*b-u*d);
        v[j===1?'vx':'vy']=6*u*(1-u)*gap/len+(1-4*u+3*u*u)*b+(3*u*u-2*u)*d;
      }
      v.angle=a>1.54?Math.PI/2:Math.atan2(-v.vx,-v.vy);
    },
    step(){},draw(){}
  };
  function step(c,dt,distanceAt){
    const t=c.elapsed,s=c.hazards;
    if(!s || c.legacy)return;
    let e=c.incident;
    if(e){
      e.asset.step(c,e,dt);
      if(e.snag)casterDrag(e,t);
      if(c.distance>e.y+680)c.incident=null;
      return;
    }
    if(t<s.next || c.distance<s.first || !c.route || c.onService ||
       c.distance>c.cityStart-1350 && (c.dryLake || c.distance<c.desertStart+1000))return;
    const k=hash(c.seed,0x25337+s.draw++);
    s.next=t+.72+(k>>>16)%133*.01;
    if(c.wanted>=3 || c.patrol?.plan || c.backup?.plan || c.creature || c.ufo)return;
    const wet=c.weather.front?.rain && c.weather.front.start<t+3 && c.weather.front.stop>t-3;
    const choices=wet?['water','water','wind','spill','flat','queue','merge','tread','works','yield']:
      ['works','flat','wind','spill','merge','tread','queue','yield'];
    // A quiet stretch opens the selection to the next suitable event.
    // Keep the same checks for sight lines and other drivers either way.
    const lull=t-Math.max(s.lastTime,s.started)>48;
    const allowed=kind=>!s.history.includes(kind) && (s.count || rested(c.seed)!==kind);
    if((k>>>18)%3!==0 && allowed('wrongExit') && wrongTurn(c,k))return;
    if(!wet && (k>>>8)%8===4 && allowed('lunch') && vehicle(c,k,'lunch'))return;
    if(wet && (k>>>12)%3===1 && allowed('soak') && vehicle(c,k,'soak'))return;
    if(!s.count && c.route==='river' && c.distance<c.freewayStart &&
      rested(c.seed)!=='ducks' && (k>>>12)%5===2 && vehicle(c,k,'ducks'))return;
    if(!wet){
      const roll=hash(k,0xa10c)%42;
      if(roll<5 && allowed('bin') && curbside(c,k,distanceAt))return;
      if(roll>=5 && roll<8 && allowed('hat') && vehicle(c,k,'hat'))return;
      if(roll>=8 && roll<10 && allowed('mattress') && vehicle(c,k,'mattress'))return;
    }
    const extra=hash(k,0x84fa);
    // Replace one of the usual traffic slots. Both use the ordinary
    // cooldown and five-event memory, even when a long stretch is clear.
    if(!wet){
      const weekend=hash(k,0xaf38);
      if(c.distance>=c.freewayEnd && (weekend%4===0 || lull) && allowed('linecrew') &&
         LineCrew.tryStart(c,k,begin,straight,soundsClear,distanceAt))return;
      if(((weekend>>>8)%6===0 || lull) && allowed('beachball') && vehicle(c,k,'beachball'))return;
    }
    if(!wet && c.distance>=c.freewayEnd && ((extra>>>10)%5===2 || lull) &&
       allowed('slingshot') && Slingshot.tryStart(c,k,begin,straight,soundsClear))return;
    if((extra%3===0||lull) && allowed('diner') && diner(c,k,distanceAt))return;
    if((extra%7===2||lull||c.route==='market'&&c.distance<c.freewayStart&&extra%3===1) &&
       allowed('recovery') && recovery(c,k))return;
    if(!wet && ((extra>>>6)%3===0||lull)){
      const kind=extra&8?'cooler':'sweeper';
      if(allowed(kind)&&vehicle(c,k,kind))return;
    }
    if(!wet && ((extra>>>17)%5===1||lull) && allowed('spray') && vehicle(c,k,'spray'))return;
    for(let i=0;i<(lull?choices.length+2:2) && !c.incident;i++){
      const type=!s.count && s.draw===1?opening(c.seed):
        (i===0 && !wet?special(k):lull && i===1?'pass':lull && i===2?'skiff':null)??choices[((k>>>5)+i)%choices.length];
      if(s.history.includes(type) || !s.count && type===rested(c.seed))continue;
      if(type==='works')maintenance(c,k);
      else if(type==='water'||type==='wind'||type==='tread')weather(c,k,type,distanceAt);
      else vehicle(c,k,type);
    }
  }
  // Derive position and speed from one curve for each driver. It keeps the
  // body, brake lamps and collision velocity together at different frame rates.
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=t=>clamp(t)**2*(3-2*clamp(t));
  const integral=t=>{const u=clamp(t);return u**3*(1-u*.5)+Math.max(0,t-1);};
  const WrongExit={
    start(c,e){
      e.split=c.interchangeAt(e.y).start;
      e.bend=c.highwayX;
      e.release=e.at-(e.y-e.split-178)/e.car.speed;
      this.move(e,c.elapsed,e.car);
    },
    move(e,t,v){
      // Brake as the driver notices the mistake. Derive motion, turn
      // and signals from the same path, including the curved main road.
      const age=t-e.release,slow=age/.55,go=(age-.83)/.95;
      const loss=v.speed*.28;
      v.y=e.y+v.speed*(t-e.at)-loss*(.55*integral(slow)-.95*integral(go));
      v.vy=v.speed-loss*(ease(slow)-ease(go));
      const d=v.y-e.split;
      const x=s=>e.bend(e.split+s)-48+v.offset+27*ease((s-78)/133)*(1-ease((s-211)/109));
      v.x=x(d);
      v.vx=(x(d+1)-x(d-1))*.5*v.vy;
      v.angle=.52*Math.atan2(v.vx,v.vy);
      const signal=d>=14 && d<185?'right':d>=198 && d<317?'left':null;
      if(signal!==v.turnSignal){v.turnSignal=signal;v.signalSince=t;}
      if(age>=0 && age<.82)v.lampsUntil=t+.08;
    },
    step(){},draw(){},
    trim(g,v,ox,oy){
      // A mismatched pair of suitcases tied to the family wagon.
      const x=Math.round(ox),y=Math.round(oy);
      const box=(i,j,w,h,tint)=>{g.fillStyle=tint;g.fillRect(x+i,y+j,w,h);};
      for(const row of [-4,5]){
        box(-9,row,18,2,'#2b3336');box(-9,row,18,1,'#8f9a97');
      }
      for(const [i,j,h,base,top,rim] of [[-7,-7,16,'#693f31','#a96846','#d99d6a'],[1,-5,13,'#304a50','#5b8084','#a2b8ae']]){
        box(i,j,7,h,'#262f32');box(i,j,6,h-1,base);
        box(i,j+1,5,h-3,top);box(i+1,j,4,1,rim);box(i,j+1,1,h-4,rim);
        box(i+6,j+4,1,4,'#b7aa87');
        for(const k of [j+3,j+h-5]){box(i,k,6,2,'#433e34');box(i+2,k,2,1,'#cbbf98');}
      }
    }
  };
  const Highway={
    start(c,e){
      const v=e.car;
      e.from=v.x;
      if(e.kind==='pass'){
        e.release=e.at-2.12;
        v.signalSince=e.release-1.06;
        return;
      }
      // The drawbar meets the tow ball 23px behind the pickup. Keep the
      // skiff in the traffic array, so other traffic and the cart see it.
      const trailer=e.trailer={...v,id:v.id+'-skiff',boat:true,model:2,halfWidth:10,halfLength:24,
        color:e.key&512?'#64868a':'#768994',y:v.y-52,encounterY:e.y-52,
        encounterTime:e.at-52/Math.max(90,c.forwardSpeed-v.speed),mergeCandidate:false};
      Object.defineProperty(trailer,'incident',{value:e,configurable:true});
      c.traffic.push(trailer);
      e.release=e.at-2;
    },
    move(e,t,v){
      const pass=e.kind==='pass',age=t-e.release;
      const gain=pass && v===e.car?12:0;
      // The overtaking car picks up a little speed as its indicator goes
      // out. Integrate acceleration so there is no jump at the lane line.
      const seconds=2.24;
      v.y=v.encounterY+v.speed*(t-v.encounterTime)+gain*seconds*(integral(age/seconds)-integral(2.12/seconds));
      if(v.boat)v.y=e.y-52+v.speed*(t-e.at);
      v.vy=v.speed+gain*ease(age/seconds);
      v.vx=0;v.angle=0;
      if(gain){
        const u=clamp(age/seconds),dx=e.x-e.from;
        v.x=e.from+dx*ease(u);v.vx=dx*6*u*(1-u)/seconds;
        v.angle=.53*Math.atan2(v.vx,v.vy);
        v.turnSignal=t>=v.signalSince && u<.94?'left':null;
        if(u===1)v.lane=2;
      }else if(v.boat){
        const tow=e.car;
        if(tow.wreck)return;
        const wobble=t*3.4+(e.key%37);
        v.angle=.021*Math.sin(wobble);
        v.x=tow.x-29*Math.sin(v.angle);
        v.vx=-29*.021*3.4*Math.cos(wobble);
      }
    },
    step(){},ground(){},draw(){}
  };
  const MoveOver={
    start(c,e){
      const v=e.car;
      e.stop=e.y+12;
      e.release=e.at-1.53;
      e.from=v.x;
      v.signalSince=e.release-.93;
      const truck=e.truck={
        id:v.id+'-service',x:-6,y:e.stop,lane:4,branchLane:0,offset:42,
        color:e.key&8?'#b6b5a4':'#be8d47',model:2,facing:'up',rescue:true,disabled:true,
        speed:0,vx:0,vy:0,angle:.035,encounterTime:e.at,encounterY:e.stop,
        turnSignal:'hazards',signalSince:c.elapsed
      };
      Object.defineProperty(truck,'incident',{value:e,configurable:true});
      c.traffic.push(truck);
    },
    move(e,t,v){
      // Smooth lateral velocity into and out of the pass. The driver
      // clears the right lane before the cart reaches their bumper.
      const duration=1.76,u=clamp((t-e.release)/duration),dx=e.x-e.from;
      v.x=e.from+dx*ease(u);v.y=e.y+v.speed*(t-e.at);
      v.vx=dx*6*u*(1-u)/duration;v.vy=v.speed;
      v.angle=.31*Math.atan2(v.vx,v.vy);
      v.turnSignal=t>=v.signalSince && u<.94?'left':null;
      if(u>=1)v.lane=2;
    },
    step(){},draw(){},
    ground(g,c,e,left,far,t){
      const truck=e.truck;
      if(truck.wreck)return;
      const x=Math.round(truck.x-left),y=Math.round(far-truck.y);
      for(const s of [-1,1]){
        const blink=(Math.floor(t*8)+(s<0?4:0))%8;
        if(blink!==0 && blink!==2)continue;
        g.fillStyle='#f8b44315';g.fillRect(x+s*11-8,y-4,16,13);
        g.fillStyle='#f6b84115';g.fillRect(x+s*11-5,y-2,10,9);
      }
    },
    trim(g,v,ox,oy){
      if(!v.rescue)return;
      // Nested extension ladder on the offside rack, black tie straps,
      // reflective strips along the tailgate. It travels with the body.
      const x=Math.round(ox)+4,y=Math.round(oy)-8;
      const box=(dx,dy,w,h,color)=>{g.fillStyle=color;g.fillRect(x+dx,y+dy,w,h);};
      box(0,0,6,27,'#414947');
      for(let i=1;i<27;i+=3)box(1,i,4,1,'#a5aba3');
      for(const j of [0,4]){
        box(j,0,2,26,'#8d603a');box(j,0,1,26,'#dfae62');
        box(j,0,1,1,'#f2d39b');box(j,25,2,1,'#6c4831');
      }
      for(const i of [5,20])box(-1,i,8,2,'#394347');
      for(let i=-6;i<6;i+=3){
        g.fillStyle=i%2?'#b85238':'#e5d4a1';g.fillRect(i,20,3,1);
      }
    }
  };
  const Drivers={
    start(c,e){
      const v=e.car;
      if(e.kind==='merge'){
        e.stop=e.y-64;
        e.release=e.at-1.95;
        e.look=e.release+.74;
        v.signalSince=e.release-1.32;
      }else{
        // A driver brakes and the following commuter reacts a moment later.
        // Both cars occupy a single reserved slot in the traffic stream.
        const lead=e.lead={...v,id:v.id+'-lead',y:v.y+81,encounterY:e.y+81,
          color:['#5c747e','#b5aea0','#7b554f','#536068'][e.key%4],model:(v.model+1)%3};
        Object.defineProperty(lead,'incident',{value:e,configurable:true});
        c.traffic.push(lead);
        e.release=e.at-1.84;
      }
      this.move(e,c.elapsed,v);
    },
    move(e,t,v){
      if(e.kind==='merge'){
        // The car rolls forward inside the turnout. A driver who sees a
        // conflict brakes while the whole body is still on the shoulder.
        const age=t-e.release;
        let travel=2.18*v.speed*integral(age/2.18);
        v.vy=v.speed*ease(age/2.18);
        if(e.yielded && t>=e.look){
          const slow=(t-e.look)/.39,go=e.clearAt==null?0:(t-e.clearAt)/1.9;
          const creep=v.speed*ease(.74/2.18);
          const u=clamp(slow);
          travel=2.18*v.speed*integral(.74/2.18)+.39*creep*(u-integral(u))+
            1.9*v.speed*integral(go);
          v.vy=creep*(1-ease(slow))+v.speed*ease(go);
          if(go<=0)v.lampsUntil=t+.045;
        }
        const u=clamp((travel-2)/119),slope=6*u*(1-u)*(e.x+6)/119;
        v.x=-6+(e.x+6)*ease(u);v.y=e.stop+travel;
        v.vx=slope*v.vy;
        v.angle=Math.atan(slope)*.54;
        v.turnSignal=t>=v.signalSince && u<.96?'left':null;
        if(t<e.release)v.lampsUntil=e.release;
      }else{
        const age=t-e.release-(v===e.lead?0:.39);
        const loss=v.speed*.43,slow=age/.78,go=(age-1.27)/1.05;
        v.vy=v.speed-loss*(ease(slow)-ease(go));
        v.y=v.encounterY+v.speed*(t-e.at)-loss*(.78*integral(slow)-1.05*integral(go));
        v.x=e.x;v.vx=0;v.angle=0;
        if(age>=0 && age<1.26)v.lampsUntil=t+.09;
      }
    },
    step(c,e){
      if(e.kind!=='merge'||e.car.wreck||c.elapsed<e.look||e.clearAt!=null)return;
      // Allow for a bike, a patrol or another driver arriving in the
      // curb lane during the pause. A clear gap must last a moment.
      const closing=v=>{
        if(!v || v===e.car || v.fall || v.towed || v.y>e.stop+82)return false;
        const dx=Math.abs(v.x-e.x);
        if(dx>26 && !v.laneChange)return false;
        return v.y>e.stop-59 || v.y+(v.vy??v.speed??0)*2.4>e.stop-45;
      };
      if(e.yielded===false)return;
      const busy=c.traffic.some(closing)||c.riders.some(closing)||
        c.feds.some(closing)||closing(c.patrol)||closing(c.backup);
      if(e.yielded==null){
        const ahead=c.x+Math.max(-18,Math.min(18,c.velocity*.23));
        e.yielded=busy || Math.abs(c.x-e.x)<28 && Math.abs(ahead-e.x)<22;
      }
      if(!e.yielded)return;
      if(busy || c.distance<e.stop+36 || c.elapsed<e.look+.39)e.openSince=null;
      else if(c.elapsed-(e.openSince??=c.elapsed)>.19)e.clearAt=c.elapsed;
    },draw(){}
  };
  // The driver notices a real parked cruiser a fraction of a second
  // before the cart. Never reserve a second car or summon a patrol.
  function speedTrap(c,passAt){
    const s=c.hazards,officer=c.patrol;
    if(!s || !officer || c.legacy || c.incident || s.history.includes('radar') ||
       passAt-s.lastTime<28 || !s.count && rested(c.seed)==='radar' ||
       !soundsClear(c,passAt))return;
    const key=hash(c.seed,Math.round(officer.y));
    if(key%100>=62)return;
    const road=c.roads(officer.y).find(r=>r.id==='northbound');
    if(!road)return;
    for(const v of c.traffic){
      const t=v.encounterTime,lead=t-c.elapsed;
      // This changes an existing driver's reaction, never its sprite,
      // lane or position. A tall screen can already see that driver.
      if(!ordinary(v) || ![2,4].includes(v.lane) || Math.abs(t-passAt)>.87 ||
         lead<3.55 || v.y-c.distance<288 ||
         !straight(c,v.encounterY,470) || Math.abs(v.x-road.lanes[v.lane===2?0:1].x)>4 ||
         c.traffic.some(b=>b!==v && b.speed>0 && Math.abs(b.encounterTime-t)<1.46))continue;
      begin(c,'radar',key,v.x,road.lanes[v.lane===2?1:0].x,v.encounterY,t,v);
      break;
    }
  }
  const SpeedTrap={
    start(c,e){
      e.officer=c.patrol;
      e.release=e.at-1.42+Math.max(-.23,Math.min(.15,(e.officer.y-e.y)*.003));
    },
    move(e,t,v){
      const age=t-e.release,first=age/.63,go=(age-1.1)/1.37;
      const loss=v.speed*(.38+(e.key>>>9)%9*.01);
      v.vy=v.speed-loss*(ease(first)-ease(go));
      v.y=e.y+v.speed*(t-e.at)-loss*(.63*integral(first)-1.37*integral(go));
      v.x=e.x;v.vx=0;v.angle=0;
      if(age>=0 && age<.71 || age>.87 && age<1.09)v.lampsUntil=t+.05;
    },
    step(){},draw(){}
  };
  // Mallards heading for the inlet. The motorist brakes before the line
  // of ducklings and waits for the straggler to clear the front bumper.
  const CrossingFlock={
    // The neck, body and feet have separate pivots. The family's outlines
    // stay intact as the head dips and the wings rock over each planted foot.
    hen:[
      '......ccccc....',
      '...ccchhhbbsc..',
      '..chhbbbswwbsc.',
      'cctbbtttshhllsc',
      '.cbttsswwbhllsc',
      '..cslnnntthllsc',
      '...cbbbshhllsc.',
      '....cccsssssc..'
    ],
    bill:[
      '..cccc....',
      '.cbsstc...',
      '.bhlllbc..',
      '.shlebmmma',
      '.btbhhmaao',
      'ctlhhsc...',
      'shllsc....',
      'sllsc.....'
    ],
    chick:[
      '....ss..',
      '...yll..',
      '.ssyeyma',
      'tybbyy..',
      '.bsyls..',
      '..css...'
    ],
    plumage:{
      c:'#3c332e',s:'#654535',b:'#95643f',t:'#bc8e59',h:'#e1ba7d',
      w:'#ac8556',l:'#f3deac',n:'#465e7e',e:'#1f2222',
      m:'#f2a044',a:'#d67831',o:'#8e4c29',y:'#edc467'
    },
    start(c,e){
      e.release=e.at-2.24;
      e.row=e.y-49;
      e.bank=c.bankX(e.row,c.roads(e.row).at(-1).right);
      e.brood=3+(e.key>>>19)%3;
    },
    move(e,t,v){
      const age=t-e.release,loss=v.speed*.86;
      const slow=age/1.22,go=(age-2.48)/1.68;
      v.y=e.y+v.speed*(t-e.at)-loss*(1.22*integral(slow)-1.68*integral(go));
      v.vy=v.speed-loss*(ease(slow)-ease(go));
      v.x=e.x;v.vx=0;v.angle=0;
      if(age>=0 && age<2.4)v.lampsUntil=t+.08;
    },
    step(c,e){
      // If the cart tries to squeeze through on the curb side, the
      // straggler races after the others and the whole line clears it.
      const gap=e.row-c.distance;
      if(!e.hurry && gap<179 && gap>55 &&
        c.x+Math.max(0,c.velocity)*.3>e.x-13)e.hurry=c.elapsed;
    },
    draw(g,c,e,left,far,t){
      const time=t-e.at,py=far-e.row;
      if(time< -5 || py< -15 || py>g.canvas.height+15)return;
      const stamp=(art,x,y)=>{
        for(let row=0;row<art.length;row++){
          const line=art[row];
          for(let col=0;col<line.length;){
            const tone=line[col],start=col++;
            while(line[col]===tone)col++;
            if(tone==='.')continue;
            g.fillStyle=this.plumage[tone];
            g.fillRect(x+start,y+row,col-start,1);
          }
        }
      };
      const rush=e.hurry?ease((t-e.hurry)/.74):0;
      const pace=e.x+7+31*(time+1.85)+rush*58;
      for(let i=0;i<=e.brood;i++){
        const late=i===e.brood;
        // The last one pauses, then scurries after its siblings. Keep a
        // full beak's length of air between adjacent silhouettes.
        const finish=late?10*(ease((time+2.12)/.5)-ease((time+1.32)/.59)):0;
        const lag=i?15+(i-1)*10:0;
        const walk=pace-lag-finish*(1-rush);
        const dx=walk-e.bank;
        const water=dx>=0;
        // The lead bird keeps moving until everyone is swimming, then
        // they drift together. Use the same bank for feet and wake.
        const line=walk-.38*Math.max(0,pace-e.bank-15-(e.brood-1)*10);
        const step=walk*(i?.55:.39)+i*2.7;
        const x=Math.round(line-left);
        const y=Math.round(py+Math.sin(i*4.1+time*2.5)*1.6+(i%2?1.8:-1.1));
        if(x< -10 || x>g.canvas.width+10)continue;
        const paint=(dx,dy,w,h,color)=>{g.fillStyle=color;g.fillRect(x+dx,y+dy,w,h);};
        const sway=Math.sin(step),bob=water?0:Math.round(.65*sway);
        if(!water){
          paint(i?-2:-5,1,i?6:12,i?3:5,'#16232973');
          paint(i?-1:-3,2,i?4:8,i?2:3,'#1e1a1c57');
          if(!i)paint(6,-2,4,4,'#16232955');
          const stride=Math.round(Math.cos(step)*(i?1.4:2.4));
          const toe=(i?2:4)+bob;
          paint(stride-1,toe-1,1,2,'#aa4d23');
          paint(stride,toe,i?1:2,1,'#e18834');
          if(!i)paint(-stride-1,-4+bob,2,1,'#c1672f');
        }else{
          for(const side of [-1,1]){
            const dy=side*(i?3:4);
            paint(i?-3:-6,dy,i?4:7,1,'#adc4b799');
            paint(i?-5:-10,dy+side,3,1,'#99b1a69e');
            if(sway>0)paint(i?-7:-13,dy+side*2,2,1,'#91a69c87');
          }
        }
        if(i){
          stamp(this.chick,x-4,y-4+bob);
        }else{
          stamp(this.hen,x-8,y-4+bob);
          const reach=water || Math.cos(step)>.2?1:0;
          stamp(this.bill,x+2+reach,y-8+bob+(water?1:0));
        }
      }
    }
  };
  return {reset,step,freshSeed,speedTrap};
})();
