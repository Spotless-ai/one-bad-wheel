// World y increases toward the top of the screen. Distances and car footprints
// use the same native pixels as the artwork.
const Course = (() => {
  const colors = ['#637d87', '#a55a50', '#ce9a67', '#475e73', '#869969', '#b7a798'];
  const roadLeft = -204, roadRight = -36;
  const lanes = [-183, -141, -99, -57];
  const marketLanes = [-232, -180, -128];
  const exitStart = 2180, gate = 2360, lotEnd = 2490, roadStart = 2520;
  const forkStart = 3600, forkEnd = 4080;
  const freewayStart = 9000, freewayEnd = 12000;
  const serviceStart=18400, serviceEnd=22500;
  const cityStart=100000, coreStart=cityStart+58000, desertStart=200000, ufoStart=300000;
  const creatureStart=500000;
  const junctions=[3500,8900,15200,20500,26900,33600,41400,48600,54500,62000,70200,78300,87100,95800].map(offset=>cityStart+offset);
  function cityJunction(y) {
    return junctions.reduce((a,b)=>Math.abs(b-y)<Math.abs(a-y)?b:a);
  }
  function signalPhase(y,time){
    const index=junctions.indexOf(y),cycle=signalCycles[index];
    const phase=time-cycle.arrival+cycle.phase+((riderRoll(index+712)%13)-6)*.15;
    return (phase%24+24)%24;
  }
  function signalColor(y,time,cross=false){
    const phase=signalPhase(y,time);
    if(cross)return phase>=13 && phase<21?'green':phase>=21 && phase<23?'amber':'red';
    return phase<10?'green':phase<12?'amber':'red';
  }
  // Signed distance to the nearest end of a paved median crossover.
  function crossoverClearance(y) {
    if(y>=cityStart-100)return y-(cityStart-100);
    const along=y-(freewayEnd+620),period=1680,length=308;
    if(along<0) return along;
    const pos=along%period;
    return pos<=length?Math.min(pos,length-pos):-Math.min(pos-length,period-pos);
  }
  function serviceOffset(y) {
    return 108*smooth((y-serviceStart)/640)*smooth((serviceEnd-y)/640);
  }
  const initialSpeed = 104, lotCruise = 131, accelerationTime = 12;
  const rampLength = (initialSpeed + lotCruise) * accelerationTime / 2;
  const openingTime = accelerationTime + (roadStart - rampLength) / lotCruise;
  const roadRampTime = 105, roadGain = 25;
  const freewayRampTime = 55, freewayGain = 30;
  const freewayTime = 2*(freewayStart-roadStart) /
    (lotCruise+Math.sqrt(lotCruise**2+2*(roadGain/roadRampTime)*(freewayStart-roadStart)));
  const pullDuration = 2.15, pullSpeed = 40;
  const signalPhases=[5,17,10.5,17.8,6,18,4,16.5,9,17,7,11.2,16,4.8];
  const signalCycles=junctions.map((y,i)=>({arrival:timeAtDistance(y),phase:signalPhases[i]}));
  const mainRoad = [{id:'main',left:roadLeft,right:roadRight,
    lanes:lanes.map((x,i)=>({x,facing:i<2?'down':'up'}))}];
  const districts = [
    {id:'market',left:-258,right:-102,lanes:marketLanes.map((x,i)=>({x,facing:i<2?'down':'up'}))},
    {id:'river',left:27,right:149,lanes:[{x:57.5,facing:'up'},{x:118.5,facing:'up'}]}
  ];
  const freeway = [
    {id:'southbound',left:-350,right:-142,lanes:[-324,-272,-220,-168].map(x=>({x,facing:'down'}))},
    {id:'northbound',left:-126,right:82,lanes:[-100,-48,4,56].map(x=>({x,facing:'up'}))}
  ];
  const layout = buildParking();
  const game = {
    roadLeft, roadRight, exitStart, gate, lotEnd, roadStart, forkStart, forkEnd, freewayStart, freewayEnd,
    parked: layout.parked, marketBays: layout.marketBays, obstacles: [],
    dinerCar:{id:'diner-stall',x:-330,y:5691,angle:.23,color:'#8c6c5b',model:0},
    lotTraffic: [], traffic: [], roads, spans, edges, routeX, driveway, crossoverClearance,
    reset, start, idle, step, walkWidth, shoulderWidth, terrainAt, riverWall, bankX, medianContact, dividerAt,
    dinerLot,dinerEntry,parkPathY,
    cityStart,coreStart,desertStart,ufoStart,creatureStart,strikePoint,faultLead,playbackShapes,junctions,cityJunction,streetFixtures,signalColor,cityParcels,staticContact,aftermath
  };
  let randomState, nextEncounter, wave, safeLane, streetWaves, carNumber, freewayPackStart;
  let laneSpeeds = [];
  let nextRider, riderNumber, nextReaction;
  let fixtureBand,fixtureRoute,nearbyPosts=[];

  function walkWidth(y,west) {
    const width=14+(west?5*forkAmount(y):0);
    return Math.round(width*(1-smooth((y-freewayStart)/500)));
  }
  function shoulderWidth(y,west) {
    if(y>=cityStart) return Math.round(19-10*smooth((y-desertStart+1700)/2400));
    if(y<freewayStart) return y<forkStart?14:walkWidth(y,west);
    const opening=smooth((y-freewayStart)/(freewayEnd-freewayStart));
    const outer=west?19+Math.round(5*opening):14+Math.round(10*opening)-Math.round(16*smooth((y-14400)/640));
    const layby=Math.round(34*smooth((y-12010)/100)*smooth((14450-y)/120));
    return Math.max(outer,layby);
  }
  function riverWall(y) {return game.route==='river' && y>=15040 && y<cityStart-650;}
  // The paint and collision code share the same surveyed pole positions.
  // Only a post's footing occupies the pavement beneath a cantilever.
  function streetFixtures(near,far) {
    const out=[];
    function add(x,y,side,type){
      if(y>=near && y<=far)out.push({x,y,side,type});
    }
    for(const x of [-18,0])add(x,gate-72,0,'exit');
    add(-12,forkStart-194,0,'gantry');
    const routePost=freewayStart-390;
    if(near<=routePost && far>=routePost-12)add(Math.round(roads(routePost)[0].right)+13,routePost-6,0,'route');
    add(game.route==='river'?91:104,18320,0,'gantry');
    for(let k=Math.ceil((near-45)/340);k<=(far-27)/340;k++){
      const y=k*340+45;if(y<freewayStart+240 || y>=cityStart)continue;
      const r=roads(y);
      add(Math.round(r[0].left)-shoulderWidth(y,true)-12,y,1,'mast');
      if(game.route!=='river'||y<14400)add(Math.round(r.at(-1).right)+shoulderWidth(y,false)+16,y-(k%2?14:0),-1,'mast');
    }
    if(far<cityStart || near>desertStart)return out;
    for(let k=Math.ceil((near-35)/257);k<=Math.floor((far-35)/257);k++){
      const y=k*257+35;
      if(y<cityStart+320 || y>desertStart-1250 || y>desertStart-3300 && k%2 || Math.abs(y-cityJunction(y))<108)continue;
      const r=roads(y),west=k%2===0;
      add(west?Math.floor(r[0].left)-9:Math.ceil(r[1].right)+8,y,west?1:-1,'lamp');
    }
    for(const y of junctions){
      add(-12,y-64,-1,'signal');add(-255,y+64,1,'signal');
    }
    return out;
  }
  function postContact(){
    const band=Math.floor(game.distance/160);
    if(band!==fixtureBand || fixtureRoute!==game.route){
      nearbyPosts=streetFixtures(band*160-24,(band+1)*160+24);
      fixtureBand=band;fixtureRoute=game.route;
    }
    for(const post of nearbyPosts){
      if(Math.abs(post.y-game.distance)>22 || Math.abs(post.x-game.x)>19)continue;
      const base={x:post.x+1,y:post.y-(post.type==='exit'?0:3),halfWidth:2,halfLength:2};
      const cart={x:game.x,y:game.distance,angle:game.turn,halfWidth:7,halfLength:9.5};
      const hit=contactAxis(base,cart);
      if(hit)return {x:base.x,y:base.y,nx:hit.nx,ny:hit.ny,post:true};
    }
    return null;
  }
  function bankX(y,edge) {
    const inland=Math.max(0,(forkEnd-y)/470);
    const shore=edge+36+Math.round(170*inland*inland+5*Math.sin(y/118));
    if(y<freewayStart) return shore;
    const floodplain=smooth((y-freewayStart)/(freewayEnd-freewayStart))*(36+28*Math.sin((y-freewayStart)/630));
    const beyond=smooth((y-14400)/640),bank=shore+floodplain;
    if(game.route==='market') return Math.round(bank+380*beyond);
    if(game.route==='river') return Math.round(blend(bank,edge+12+4*Math.sin(y/89),beyond)+260*smooth((y-cityStart+900)/900));
    return Math.round(bank);
  }

  function smooth(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }
  function blend(a, b, t) { return a + (b - a) * t; }
  function rampDistance(time, first, gain, duration) {
    const ramp = Math.min(time, duration);
    return first * time + gain * ramp * (time - ramp * 0.5) / duration;
  }
  function distanceAt(time) {
    if (time < 0) return initialSpeed * time;
    if (time <= openingTime) return rampDistance(time, initialSpeed, lotCruise-initialSpeed, accelerationTime);
    const t=time-openingTime;
    return roadStart+rampDistance(t,lotCruise,roadGain,roadRampTime)+
      rampDistance(Math.max(0,t-freewayTime),0,freewayGain,freewayRampTime);
  }
  function lotTimeAt(y) {
    if (y <= 0) return y / initialSpeed;
    if (y >= rampLength) return accelerationTime + (y - rampLength) / lotCruise;
    const a = (lotCruise-initialSpeed) / accelerationTime;
    return 2 * y / (initialSpeed + Math.sqrt(initialSpeed**2 + 2*a*y));
  }

  function buildParking() {
    const parked = [], marketBays = [], departures = [], reserved = [];
    // The market-side end bay contains the return rails and their apron.
    reserved.push({left:137,right:180,bottom:-38,top:38});
    function reserve(box) {
      if (reserved.some(other => box.left < other.right + 8 && box.right > other.left - 8 &&
                               box.bottom < other.top + 8 && box.top > other.bottom - 8)) return false;
      reserved.push(box);
      return true;
    }
    function reserveCar(x,y) {
      return reserve({left:x-13, right:x+15, bottom:y-27, top:y+23});
    }
    for (const [i,row] of [2,6,10,14,18,21,24].entries()) {
      const left = i % 2 === 0, startX = left ? 27 : 164;
      const startY = row*78 + (left ? 30 : 26);
      const laneX = (left ? [86,97,82,94] : [103,115,98])[Math.floor(i/2)];
      // The full turning car (including rotated bumpers, mirrors and shadow)
      // fits a radius of 31. After the turn it travels straight down the aisle.
      if (!reserve({left:Math.min(startX,laneX)-31, right:Math.max(startX,laneX)+31,
                    bottom:startY-31, top:startY+pullSpeed*(pullDuration-.25)+31})) continue;
      departures.push({id:'shopper-'+row, startX, startY, laneX, model:i%3, facing:'up',
        color:colors[(i+2)%6], startTime:lotTimeAt(startY-185)});
    }
    for (let row=0; row<30; row++) {
      for (const [side,x,y] of [['west',27,row*78+30],['east',164,row*78+26]]) {
        // Leave the west stalls open through the signed driveway approach.
        if (side==='west' && y>=exitStart) continue;
        // Short banks of parallel bays, with a few vacancies and cars that
        // parked facing back toward the store. The pull-outs keep their own space.
        const east=side==='east';
        if ((east?[4,12,19,27]:[5,13,20,26]).includes(row)) continue;
        if (reserveCar(x,y)) parked.push({id:'bay-'+side+'-'+row,x,y,
          facing:(row*3+(east?0:2))%7<2?'down':'up',angle:((row*7+(east?2:4))%5-2)*.014,
          model:(row+(east?1:0))%3,color:colors[(row+(east?4:8))%6]});
      }
    }
    for (let row=-8; row<30; row++) {
      const y=row*78+26, store=Math.round((y-129)/780)*780+129;
      if (store<=lotEnd-90 && y+31>store-146 && y-35<store+11) continue;
      for (const x of [219,283,320,385]) if (reserveCar(x,y)) marketBays.push({x,y,row});
    }
    return {parked, marketBays, departures};
  }

  function routeX(y) { return 72 - 129 * smooth((y-exitStart)/(roadStart-exitStart)); }
  function driveway(y) {
    if (y<exitStart || y>roadStart) return null;
    const mid=routeX(y), half=32-12*smooth((y-2420)/100);
    return {left:mid-half, right:mid+half};
  }

  // The two northbound approach lanes split around a raised median. Market
  // keeps the opposing carriageway. Riverside widens into a one-way boulevard.
  function forkAmount(y) { return smooth((y-forkStart)/(forkEnd-forkStart)); }
  function laneX(lane, branchLane, y) {
    if (y>=freewayStart) {
      const t=smooth((y-freewayStart)/(freewayEnd-freewayStart));
      if (lane===0 || lane===1 || lane>=5) {
        const right=blend(-154,-142,t);
        return right - (lane===0 ? 78 : lane===1 ? 26 : lane===5 ? 130 : 182);
      }
      if (lane===2) return blend(-128,-100,t);
      if (lane===4) return blend(-128,-48,t);
      return blend(districts[1].lanes[branchLane].x,branchLane===0?4:56,t);
    }
    // New inbound lanes converge into the original Market lane upstream.
    if (lane===4) lane=2;
    if (y<=forkStart) return lanes[lane];
    const target=lane<3 ? marketLanes[lane] : districts[1].lanes[branchLane].x;
    return y>=forkEnd ? target : blend(lanes[lane],target,forkAmount(y));
  }
  function roads(y) {
    if (y<forkStart) return mainRoad;
    if (y>serviceStart && y<serviceEnd) {
      const offset=serviceOffset(y);
      const x=56+offset;
      const extra=offset*.36;
      const lanes=[{x,facing:'up'}];
      if(extra>28) lanes.push({x:x+extra,facing:'up'});
      return [...freeway,{id:'service',left:x-26,right:x+26+extra,lanes}];
    }
    if(y>cityStart) {
      const narrowing=104*smooth((y-cityStart)/780);
      return freeway.map((r,i)=>{
        const left=r.left+(i?0:narrowing),right=r.right-(i?narrowing:0);
        return {...r,left,right,lanes:r.lanes.filter(lane=>lane.x>=left+18 && lane.x<=right-18)};
      });
    }
    if (y>=freewayEnd) return freeway;
    if (y>=freewayStart) {
      const t=smooth((y-freewayStart)/(freewayEnd-freewayStart));
      // Quantize the taper's width once. Rounding two moving edges separately
      // can make the wall narrow again midway through the entrance.
      const medianLeft=Math.round(blend(-154,-142,t));
      const down={id:'southbound',left:blend(-258,-350,t),right:medianLeft,lanes:[]};
      for (const lane of [6,5,0,1]) {
        const x=laneX(lane,0,y);
        if (x>=down.left+17) down.lanes.push({x,facing:'down'});
      }
      const market={id:'market',left:medianLeft+Math.round(16*t),right:blend(-102,-22,t),
        lanes:[{x:laneX(2,0,y),facing:'up'}]};
      if (t>.58) market.lanes.push({x:laneX(4,0,y),facing:'up'});
      return [down,market,{id:'river',left:blend(27,-22,t),right:blend(149,82,t),
        lanes:[0,1].map(i=>({x:laneX(3,i,y),facing:'up'}))}];
    }
    if (y>=forkEnd) return districts;
    const t=forkAmount(y);
    const market={id:'market',left:blend(roadLeft,-258,t),right:blend(-78,-102,t),
      lanes:[0,1,2].map(i=>({x:laneX(i,0,y),facing:i<2?'down':'up'}))};
    const river={id:'river',left:blend(-78,27,t),right:blend(roadRight,149,t),
      lanes:[{x:laneX(3,0,y),facing:'up'},{x:laneX(3,1,y),facing:'up'}]};
    return [market,river];
  }
  // The painted apron stays drivable on either side of the physical divider.
  // Bounds refer to pixel edges, with the right edge exclusive.
  function dividerAt(sections,index,y) {
    const left=Math.round(sections[index-1].right),right=Math.round(sections[index].left);
    const width=right-left,concrete=y>=freewayStart && index===1;
    if(concrete && (width<=5 || crossoverClearance(y)>=0)) return null;
    const inset=concrete?Math.min(2,Math.ceil((16-width)/4)):8;
    if(width<=2*inset) return null;
    return {left:left+inset,right:right-inset,concrete};
  }
  function spans(y) {
    if (y>=forkStart) {
      const sections=roads(y),surface=[];
      let left=sections[0].left;
      for(let i=1;i<sections.length;i++) {
        const island=dividerAt(sections,i,y);
        if(!island) continue;
        surface.push({left,right:island.left});
        left=island.right;
      }
      surface.push({left,right:sections.at(-1).right});
      return surface;
    }
    const surface=[{left:roadLeft,right:roadRight}], drive=driveway(y);
    if (drive) {
      if (drive.left<=roadRight) surface[0].right=Math.max(roadRight,drive.right);
      else surface.push(drive);
    }
    if (y<=lotEnd) {
      const last=surface[surface.length-1];
      if (last.right>=12) { last.left=Math.min(last.left,12);last.right=180; }
      else surface.push({left:12,right:180});
    }
    return surface;
  }
  function edges(y) {
    const roadways=spans(y);
    return roadways.find(s=>s.left<=game.x && game.x<=s.right) || roadways[0];
  }

  function moveDepartures(time) {
    for (const car of game.lotTraffic) {
      const age=Math.max(0,time-car.startTime), t=Math.min(1,age/pullDuration);
      car.vx=(car.laneX-car.startX)*6*t*(1-t)/pullDuration;
      car.vy=pullSpeed*Math.min(1,age/.5);
      car.x=blend(car.startX,car.laneX,smooth(t));
      car.y=car.startY+(age<.5 ? pullSpeed*age*age : pullSpeed*(age-.25));
      const openingAngle=Math.min(.86,Math.abs(car.x-car.startX)*.03);
      car.angle=Math.max(-openingAngle,Math.min(openingAngle,Math.atan2(car.vx,Math.max(1,car.vy))));
      car.turnSignal=time>=car.startTime-1.15 && t<1 ? (car.laneX>car.startX?'right':'left') : null;
      car.moving=age>0;
    }
    // Behind the cart these cars continue toward the store exit, out of view.
    for (let i=game.lotTraffic.length-1;i>=0;i--) {
      if (game.lotTraffic[i].y<game.distance-600) game.lotTraffic.splice(i,1);
    }
  }
  function placeCart(state) {
    Object.assign(game,{x:133,velocity:-116,turn:-.84,distance:0,distanceMetres:0,score:0,
      lastCloseCall:null,closeCalls:0,riders:[],pedestrians:[],pedestrianHit:null,debris:[],lastBikeHit:null,lastPileup:null,impact:null,elapsed:0,forwardSpeed:initialSpeed,state,phase:'lot',route:null,
      crashReason:'',runoff:null,cameraX:132,onService:false,spilledOrange:null,patrol:null,backup:null,air:null,attackingUnit:1,
      crossings:[],feds:[],weeds:[],ufo:null,creature:null,practice:false,startDistance:0,snagUntil:0,lastJunction:null,lastWeed:null});
    game.lotTraffic=layout.departures.map(d=>({...d}));
    for(const car of game.parked) {car.close=false;car.closeAwarded=false;car.flinchAt=null;}
    game.dinerCar.close=false;game.dinerCar.closeAwarded=false;game.dinerCar.flinchAt=null;
    game.traffic.length=0;
    moveDepartures(-2);
  }
  function reset() {
    placeCart('ready');
    for (const [lane,x] of lanes.entries()) for (let n=0;n<4;n++) {
      game.traffic.push({id:'ambient-'+lane+'-'+n, model:(lane+n)%3, x,y:-440+n*440+(lane*119)%440,
        color:colors[(n+lane*2)%6],speed:lane<2?-28-lane*3:23+lane*2,facing:lane<2?'down':'up'});
    }
  }
  function idle(dt) {
    if (game.state!=='ready' || !Number.isFinite(dt) || dt<=0) return;
    for (const car of game.traffic) {
      const pos=(car.y+500+car.speed*dt)%1760;
      car.y=(pos+1760)%1760-500;
    }
  }
  function timeAtDistance(y) {
    let lo=0,hi=y/initialSpeed+1;
    for(let i=0;i<36;i++){
      const mid=(lo+hi)/2;
      if(distanceAt(mid)<y)lo=mid;else hi=mid;
    }
    return (lo+hi)/2;
  }
  function start(seed=Math.floor(Math.random()*4294967296),practice=null) {
    placeCart('run');
    game.seed=seed>>>0;
    randomState=game.seed;
    nextRider=roadStart+210;riderNumber=0;nextReaction=0;
    nextEncounter=-5; wave=0; safeLane=1; streetWaves=false; carNumber=0; freewayPackStart=null;
    laneSpeeds=[-20-random()*8,-22-random()*8,32+random()*7,28+random()*7];
    laneSpeeds.push(laneSpeeds[2],-22-random()*8,-22-random()*8);
    if(practice) {
      const d=game.startDistance=practice.metres*10,t=game.elapsed=timeAtDistance(d);
      game.practice=true;game.distance=d;
      game.distanceMetres=Math.floor(d/10);
      game.phase=d<exitStart?'lot':d<roadStart?'exit':'road';
      game.route=d>=forkStart?practice.route:null;
      if(d<exitStart)game.x=95;
      else if(d<roadStart)game.x=routeX(d);
      else if(d<forkStart)game.x=-99;
      else if(d<freewayStart)game.x=laneX(practice.route==='river'?3:2,0,d);
      else if(d<freewayEnd)game.x=laneX(practice.route==='river'?3:2,practice.route==='river'?1:0,d);
      else {
        // Late checkpoints begin in the inner northbound lane, with room for
        // the cart's slight idle drift.
        const road=roads(d).find(r=>r.id==='northbound')||roads(d).find(r=>r.id===practice.route)||roads(d).at(-1);
        const candidates=road.lanes.filter(l=>l.facing==='up');
        // Start on the inner side: the cart's idle pull drifts toward the
        // middle of the carriageway instead of carrying it onto the shoulder.
        game.x=candidates[0]?.x??(road.left+road.right)/2;
      }
      if(practice.service && d>serviceStart && d<serviceEnd)game.x=roads(d)[2].lanes[0].x;
      game.cameraX=game.x;game.velocity=d>=freewayStart?-17:0;game.turn=0;
      game.forwardSpeed=(distanceAt(t+.01)-distanceAt(t))/.01;
      nextEncounter=t+1.65;streetWaves=d>=roadStart;nextRider=Math.max(nextRider,d+540);
      if(d>12190 && d<desertStart-2100) {
        movePatrol(0);
        // At city starts movePatrol delegates to city response and does not
        // create the original highway cruiser. Avoid writing through null.
        if(game.patrol){
          const y=d-165,r=roads(y),path=practice.service && r[2]?.id==='service'?r[2]:r[1];
          const x=path.lanes.at(-1).x;
          Object.assign(game.patrol,{x,homeX:x,y,service:path.id==='service',phase:'pursuit',lights:true,trigger:t,readyAt:t+2,
            speed:game.forwardSpeed,vy:game.forwardSpeed});
        }
      }
    }
    moveDepartures(game.elapsed); moveTraffic(game.elapsed);
    if(practice && game.distance<lotEnd && game.distance>0) {
      const desired=game.x;
      const nearby=[...game.parked,...game.lotTraffic].filter(v=>Math.abs(v.y-game.distance)<52);
      // A test start may land halfway through a shopper's pull-out.
      const lane=spans(game.distance).find(s=>desired>=s.left && desired<=s.right);
      let best=Infinity;
      if(lane)for(let x=Math.ceil(lane.left+12);x<=lane.right-12;x+=2){
        if(Math.abs(x-desired)>=best || nearby.some(v=>Math.abs(v.x-x)<33))continue;
        game.x=x;game.cameraX=x;best=Math.abs(x-desired);
      }
    }
  }
  function random() {
    randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;
    return randomState/4294967296;
  }
  // Bicycles use a separate seed stream so a shared traffic course stays reproducible.
  function riderRoll(n) {
    let h=Math.imul(game.seed^n,0x45d9f3b);
    h=Math.imul(h^(h>>>16),0x45d9f3b);
    return (h^(h>>>16))>>>0;
  }
  function moveRiders(dt) {
    if(nextRider<cityStart-600 && game.distance+640>=nextRider) {
      const n=riderNumber++,bits=riderRoll(n+31), highway=nextRider>=freewayStart-450;
      const road=highway || (n>0 && n%5===1+(riderRoll(Math.floor(n/5)+811)%4));
      const sides=nextRider>forkEnd && !highway?[false,true]:[n===0?false:!!(bits&1)];
      for(const west of sides) {
        game.riders.push({id:'bike-'+n+'-'+Number(west),west,road,y:nextRider,x:0,
          speed:(west?-1:1)*(31+(bits>>>8)%13),paint:(bits>>>12)%4,phase:(bits%91)*.1});
      }
      nextRider+=highway?3400+bits%2150:540+bits%310;
    }
    for(let i=game.riders.length-1;i>=0;i--) {
      const b=game.riders[i];
      if(!b.fall) {
        b.y+=b.speed*dt;
        const path=roads(b.y),edge=b.west?path[0].left:path[path.length-1].right;
        const room=walkWidth(b.y,b.west);
        const offset=b.road?-4:Math.min(8,room*.54);
        const x=edge+(b.west?-1:1)*offset;
        b.angle=Math.atan2((b.placed?x-b.x:0)*Math.sign(b.speed),Math.abs(b.speed)*dt);
        b.x=x;b.placed=true;
        const cart={x:game.x,y:game.distance,angle:game.turn,vx:game.velocity,vy:game.forwardSpeed,
          halfWidth:7,halfLength:10.5};
        b.halfWidth=4;b.halfLength=10;
        for(const v of [cart,game.patrol,game.backup,...game.feds,...game.traffic,...game.crossings,...game.lotTraffic]){
          if(!v || Math.abs(v.y-b.y)>40)continue;
          const hit=contactAxis(v,b);
          if(!hit)continue;
          const vx=v.vx||0,vy=v.vy||0,relative=Math.hypot(vx,vy-b.speed);
          const force=Math.min(1,relative/175),side=Math.sign(b.x-v.x)||Math.sign(vx)||1;
          const style=Math.abs(hit.ny)>.62?(relative>118?1:0):(relative>128?2:3);
          const sideKick=style===1?.72:style===2?1.28:1;
          const forwardKick=style===1?1.42:style===2?.78:1.05;
          const spin=style===1?-side*(3+force*4):style===3?side*(2+force*3):side*(2.8+force*5+Math.abs(hit.ny)*1.4);
          b.fall={time:game.elapsed,side,force,style,source:v.id||'cart',
            vx:vx*.38+side*(13+force*26)*sideKick,vy:b.speed*.28+vy*.59*forwardKick,spin};
          if(v!==cart)v.bikeBrakeUntil=game.elapsed+.55;
          if(Math.abs(b.y-game.distance)<245)game.lastBikeHit=b.fall;
          break;
        }
      }
      if(game.distance-b.y>Math.max(780,(game.viewHeight||0)*.3+220))game.riders.splice(i,1);
    }
  }
  function addTraffic(lane,time,branchLane=0) {
    const base=laneSpeeds[lane], pace=smooth((distanceAt(time)-forkEnd)/2600);
    const speed=base+Math.sign(base)*35*pace, n=carNumber++;
    const car={id:'street-'+n,model:Math.floor(random()*3),lane,branchLane,
      district:lane===3?'river':'market',offset:Math.round(random()*4-2),x:0,y:0,speed,vy:speed,
      vx:0,angle:0,encounterTime:time,encounterY:distanceAt(time),color:colors[Math.floor(random()*6)],
      mergeCandidate:n%5===2 || n%11===4,facing:speed<0?'down':'up'};
    game.traffic.push(car);
    return car;
  }
  function freewayCodes(facing) {
    return facing==='down' ? [[6,0],[5,0],[0,0],[1,0]] : [[2,0],[4,0],[3,0],[3,1]];
  }
  function freewayPosition(code,y) { return laneX(code[0],code[1],y); }
  function maybeBeginLaneChange(car,time) {
    if (!car.mergeCandidate || car.laneChange || car.swerve || car.changed || time<car.nextChange || time>car.encounterTime-.7) return;
    const riverside=car.lane===3 && car.y>forkEnd+340 && car.y<freewayStart-400;
    if (!riverside && car.y<freewayEnd+380) return;
    // Keep exit traffic on its ramp through the fork and taper.
    if(car.y>serviceStart-500 && car.y<serviceEnd+500) return;
    const codes=car.y>=desertStart?(car.facing==='down'?[[0,0],[1,0]]:[[2,0],[4,0]]):
      riverside?[[3,0],[3,1]]:freewayCodes(car.facing);
    const current=codes.findIndex(([lane,branch])=>lane===car.lane&&branch===car.branchLane);
    if (current<0) return;
    const direction=current===0?1:current===codes.length-1?-1:random()<.5?-1:1;
    const target=current+direction;
    const targetX=freewayPosition(codes[target],car.y);
    for(const patrol of [game.patrol,game.backup]) {
      if(!patrol?.lights || Math.abs(car.y-patrol.y)>=1500 ||
        (!patrol.plan?.transfer && (car.x<-142)!==patrol.west)) continue;
      const left=Math.min(car.x,targetX)-25,right=Math.max(car.x,targetX)+25;
      if(patrol.plan || patrol.homeX>=left && patrol.homeX<=right) return;
    }
    const playerNear=Math.abs(car.y-game.distance)<135 && Math.abs(targetX-game.x)<36;
    const occupied=game.traffic.some(other=>other!==car&&Math.abs(other.y-car.y)<160&&
      (Math.abs(other.x-targetX)<48 || other.laneChange));
    if (playerNear || occupied) { car.nextChange=time+1.35+random(); return; }
    // Length in world pixels sets the steering angle for both slow and fast cars.
    const duration=2.35+random()*.55;
    if(riverside && car.y+car.speed*(duration+.7)>freewayStart-120) return;
    car.laneChange={from:codes[current],to:codes[target],start:time+.7,duration};
    car.turnSignal=(target>current)===(car.facing==='up')?'right':'left';
  }
  function addWave() {
    const y=distanceAt(nextEncounter);
    if(y>=cityStart-650) {
      if(y>desertStart+1100) {
        const west=wave%2;
        addTraffic(west?wave%4===1?0:1:wave%4===0?2:4,nextEncounter);
        const pressure=smooth((y-desertStart-4400)/13000);
        nextEncounter+=3.4+random()*2-pressure*1.9;
      } else nextEncounter+=1;
      wave++;return;
    }
    // A break between packs gives the cruiser room to come off the shoulder.
    if(y>=12870 && y<14650) { nextEncounter+=.8; return; }
    // When pursuit is split by the divider, leave a break between the next
    // packs at a crossover. Already-visible traffic continues on its course.
    const cartWest=game.x<-134;
    if(game.patrol?.lights && !game.air?.rowsLeft && crossoverClearance(y)>-300 &&
      (game.patrol.west!==cartWest || game.backup && game.backup.west!==cartWest)) {
      nextEncounter+=.7;return;
    }
    if (!streetWaves) {
      addTraffic(Math.floor(random()*4),nextEncounter);
      nextEncounter+=2.25+random()*.8;
      if (nextEncounter>openingTime-3.4) {
        streetWaves=true;
        nextEncounter=openingTime+1.65;
      }
      return;
    }
    const difficulty=Math.min(1,Math.max(0,(nextEncounter-openingTime)/roadRampTime));
    if (y<forkStart-245) {
      if (wave===0) { addTraffic(0,nextEncounter);addTraffic(2,nextEncounter+.15); }
      else { addTraffic(wave%2,nextEncounter);addTraffic(wave%2===1?3:2,nextEncounter+.13); }
    } else if (y<forkEnd+145) {
      // Keep the lane choice readable; oncoming traffic stays on the through road.
      addTraffic(wave%2,nextEncounter);
      if (wave%3===0) addTraffic(1-wave%2,nextEncounter+.23);
    } else if (y<freewayStart-330) {
      const delta=Math.floor(random()*3)-1;
      safeLane=Math.max(0,Math.min(2,safeLane+delta));
      const available=[0,1,2].filter(lane=>lane!==safeLane);
      const pick=Math.floor(random()*2);
      addTraffic(available[pick],nextEncounter);
      if (random()<.42+.4*difficulty && available.includes(2)) addTraffic(available[1-pick],nextEncounter+.14);
      // A single slower vehicle per Riverside group leaves a full overtaking lane.
      if (wave%5!==2 || difficulty>.6) addTraffic(3,nextEncounter+.1,Math.floor(random()*2));
    } else {
      // Market's narrow inbound lane stays clear until its overtaking lane is
      // open. Both approaches retain a clear lane as they join the expressway.
      // Packs on the pursued carriageway leave passing windows between them.
      // The other side of the median keeps flowing through those windows.
      if(y>=14650 && freewayPackStart===null) freewayPackStart=nextEncounter;
      const age=freewayPackStart===null?0:nextEncounter-freewayPackStart;
      const ramp=Math.min(80,age), rate=1+.65*ramp/80;
      const cycles=(age+.65*(ramp*ramp/160+Math.max(0,age-80)))/22;
      const lull=cycles%1>1-6.8*rate/22;
      const air=game.air;
      const convoy=air && (air.rowsLeft>0 || !lull && nextEncounter>=air.nextConvoy);
      if(convoy) {
        const codes=freewayCodes(game.x<-134?'down':'up');
        const heat=1-Math.exp(-(nextEncounter-air.start)/85);
        if(air.rowsLeft===0) {
          air.convoys++;
          air.rowsLeft=air.convoys>=9?3:air.convoys>=5?2:1;
          air.gap=(air.gap+1+Math.floor(random()*3))%4;
        } else {
          air.gap+=air.gap===0?1:air.gap===3?-1:random()<.5?-1:1;
        }
        const count=air.convoys>=2?3:2;
        for(let i=1;i<=count;i++) {
          const [lane,branch]=codes[(air.gap+i)%4];
          const van=addTraffic(lane,nextEncounter+i*.10,branch);
          Object.assign(van,{federal:true,unit:3,model:2,color:'#374342',offset:0,mergeCandidate:false});
        }
        air.rowsLeft--;
        air.nextConvoy=nextEncounter+15-8*heat;
      }
      const pursuedWest=game.distance>=freewayEnd?cartWest:game.patrol?.west;
      const westOpen=(!lull || pursuedWest===false) && !(convoy && pursuedWest);
      const eastOpen=(!lull || pursuedWest===true) && !(convoy && !pursuedWest);
      if(westOpen) addTraffic(Math.floor(random()*2),nextEncounter);
      if (westOpen && y>freewayStart+1680 && random()<.82) {
        const extra=y>freewayEnd-100 && random()<.5 ? 6 : 5;
        addTraffic(extra,nextEncounter+.1);
      }
      if (eastOpen && y>freewayStart+2140) addTraffic(random()<.5?2:4,nextEncounter+.15);
      if(eastOpen) addTraffic(3,nextEncounter+.07,Math.floor(random()*2));
    }
    wave++;
    const motorway=smooth((y-freewayStart)/(freewayEnd-freewayStart));
    nextEncounter+=2.05-.52*difficulty-.25*motorway+random()*.32;
  }
  function moveTraffic(time) {
    while (nextEncounter-time<=26) addWave();
    for (let i=game.traffic.length-1;i>=0;i--) {
      const car=game.traffic[i];
      if(car.wreck) {
        slideWreck(car,time);
        if(car.y<game.distance-600) game.traffic.splice(i,1);
        continue;
      }
      if(car.brake) {
        const b=car.brake,u=Math.min(1,(time-b.time)/b.duration);
        car.y=b.y+b.speed*b.duration*(u-u*u*.5);
        car.vy=b.speed*(1-u);
        car.x=trafficXAt(car,time,car.y);car.vx=0;
        if(car.y<game.distance-600) game.traffic.splice(i,1);
        continue;
      }
      car.y=car.encounterY+car.speed*(time-car.encounterTime);
      if(car.speed>0 && car.encounterY<cityStart && car.y>=cityStart-245) {
        car.brake={y:car.y,speed:car.speed,time,duration:1.15};
      }
      // Change while the car is approaching, where its indicator and lateral
      // move are readable. A change after encounter would happen off screen.
      if (!car.nextChange) car.nextChange=car.encounterTime-2.3-random()*1.4;
      maybeBeginLaneChange(car,time);
      if (car.laneChange && time>=car.laneChange.start+car.laneChange.duration) {
        [car.lane,car.branchLane]=car.laneChange.to;
        car.changed=true; car.laneChange=null; car.turnSignal=null;
        car.nextChange=time+7+random()*8;
      }
      const lane=car.lane,branch=car.branchLane;
      car.x=trafficXAt(car,time,car.y);
      const slope=(laneX(lane,branch,car.y+1)-laneX(lane,branch,car.y-1))/2;
      car.vx=slope*car.speed;
      if (car.lane===3 && car.branchLane===1 && car.model===1) {
        car.vx+=(serviceOffset(car.y+1)-serviceOffset(car.y-1))*car.speed/2;
      }
      if (car.laneChange) {
        const from=laneX(lane,branch,car.y),to=freewayPosition(car.laneChange.to,car.y);
        const p=Math.max(0,Math.min(1,(time-car.laneChange.start)/car.laneChange.duration));
        car.vx+=(to-from)*6*p*(1-p)/car.laneChange.duration;
      }
      // Foreshorten the steering in this overhead sprite. Its offset still
      // traverses the full lane and the hitbox uses the same visible heading.
      const roadHeading=Math.atan(slope);
      const steering=Math.atan2(car.vx*Math.sign(car.speed),Math.abs(car.speed))-roadHeading;
      car.angle=roadHeading+(car.laneChange?Math.max(-.18,Math.min(.18,steering*.31)):steering);
      if (car.y<game.distance-600) game.traffic.splice(i,1);
    }
  }
  function slideWreck(car,time) {
    const w=car.wreck,drag=Math.exp(-2.8*(time-w.time)),travel=(1-drag)/2.8;
    car.x=w.x+w.vx*travel;car.y=w.y+w.vy*travel;
    car.vx=w.vx*drag;car.vy=w.vy*drag;car.angle=w.angle+w.spin*travel;
    const wall=staticContact(car);
    if(wall){
      car.x+=wall.nx*(wall.depth+.05);car.y+=wall.ny*(wall.depth+.05);
      const inward=Math.min(0,car.vx*wall.nx+car.vy*wall.ny);
      car.vx=(car.vx-1.09*inward*wall.nx)*.78;car.vy=(car.vy-1.09*inward*wall.ny)*.78;
      Object.assign(w,{x:car.x,y:car.y,vx:car.vx,vy:car.vy,time,angle:car.angle,spin:w.spin*drag*.5});
    }
    if(riverWall(car.y)){
      const r=roads(car.y).at(-1),edge=r.right+shoulderWidth(car.y,false)-3;
      const limit=edge-bodyRadius(car,1,0);
      if(car.x>limit){car.x=limit;car.vx=Math.min(0,car.vx);}
    }
  }
  function wreck(car,hitX,hitY,vx,vy,spin,force) {
    const a=(car.angle||0)+(car.facing==='down'?Math.PI:0);
    const along=(hitX-car.x)*Math.sin(a)+(hitY-car.y)*Math.cos(a);
    const bonnet=along>11;
    const ignition=car.wreck?.ignition ?? (force>78 && bonnet && game.distance>freewayStart?game.elapsed:null);
    const panel=along>15?'front':along< -15?'rear':'side';
    const lost=car.wreck?.lostParts||0,bit=panel==='front'?1:panel==='rear'?2:0;
    const detached=force>70 && bit!==0 && !(lost&bit);
    if(force>8) shedParts(car,hitX,hitY,panel,force,detached);
    car.wreck={x:car.x,y:car.y,time:game.elapsed,angle:car.angle||0,
      vx,vy,spin,hitX,hitY,force,ignition,fire:ignition!==null,lostParts:detached?lost|bit:lost};
    car.vx=vx;car.vy=vy;car.brake=null;
    car.turnSignal=null;car.laneChange=null;car.swerve=null;
    game.lastPileup={time:game.elapsed,x:car.x,y:car.y,force};
  }
  function shedParts(car,x,y,panel,force,detached) {
    // Snapshot the impact. The parent vehicle can move, be hit again or leave.
    game.debris.push({x,y,time:game.elapsed,panel,force,detached,color:car?.color||'#838b83',
      sourceX:car?.x??game.x,sourceY:car?.y??game.distance,vx:car?.vx||0,vy:car?.vy||0,
      heading:(car?.angle||0)+(car?.facing==='down'?Math.PI:0)});
  }
  function trafficReactions() {
    if(game.distance<roadStart) return;
    const time=game.elapsed,heat=smooth((game.distance-roadStart)/16500);
    for(const car of game.traffic) {
      const dy=car.y-game.distance, dx=car.x-game.x;
      if(car.unit || car.wreck || car.brake || dy< -260 || dy>240) continue;
      if(game.lastPileup && time-game.lastPileup.time<3.5 && !car.swerve && !car.laneChange) {
        const blocks=v=>v?.wreck && (v.y-car.y)*Math.sign(car.speed)>0 &&
          Math.abs(v.y-car.y)<124 && Math.abs(v.x-car.x)<24;
        const ahead=game.traffic.find(blocks) || (blocks(game.patrol)?game.patrol:null) || (blocks(game.backup)?game.backup:null);
        if(ahead) {
          const gap=(ahead.y+ahead.vy/2.8-car.y)*Math.sign(car.speed)-50;
          if(!(gap<4 && collideVehicles(car,ahead))) {
            car.brake={time,y:car.y,speed:car.speed,duration:Math.max(.07,2*Math.max(2,gap)/Math.abs(car.speed))};
          }
          continue;
        }
      }
      if(!car.swerve && !car.reacted && time>=nextReaction && !car.laneChange &&
         !game.patrol?.plan && !game.backup?.plan &&
         dy>60 && dy<86+heat*48 && Math.abs(dx)<17+heat*7) {
        const projected=dx-game.velocity*Math.min(.35,dy/(game.forwardSpeed-car.vy));
        if(Math.abs(projected)<20) {
          const temperament=riderRoll(car.id.length+Math.round(car.encounterY)) / 4294967296;
          const urgency=1-Math.abs(projected)/20;
          const reach=7+urgency*(8+heat*9)+temperament*8;
          car.swerve={start:time+.14+.08*temperament,side:Math.sign(projected)||1,reach,
            out:.62+.24*temperament,hold:.08+.19*urgency,back:1.02+.45*temperament};
          car.reacted=true;nextReaction=time+17-heat*6+3*temperament;
        }
      }
      if(!car.swerve) continue;
      const s=car.swerve,age=time-s.start;
      if(age<0) continue;
      const duration=s.out+s.hold+s.back;
      if(age>=duration) {car.swerve=null;continue;}
      const outbound=age<s.out;
      const u=outbound?age/s.out:Math.min(1,(duration-age)/s.back);
      const delta=s.side*s.reach*smooth(u);
      const velocity=s.side*s.reach*6*u*(1-u)*(outbound?1/s.out:-1/s.back);
      const section=spans(car.y).find(p=>car.x>=p.left && car.x<=p.right);
      if(!section) continue;
      const wanted=car.x+delta;
      car.x=Math.min(section.right-12,Math.max(section.left+12,wanted));
      const actual=car.x===wanted?velocity:0;
      car.vx+=actual;car.angle+=Math.atan2(actual*Math.sign(car.speed),Math.abs(car.speed)+55)*.45;
      const solidMedian=car.y>=freewayEnd && crossoverClearance(car.y)<-16 &&
        (section.right===freeway[0].right && wanted>section.right-12 ||
         section.left===freeway[1].left && wanted<section.left+12);
      if(solidMedian) {
        const force=Math.hypot(velocity,car.vy*.9);
        wreck(car,car.x+s.side*10,car.y+Math.sign(car.vy)*15,-s.side*Math.abs(velocity)*.14,car.vy*.72,-s.side*Math.sign(car.vy)*.68,force);
        continue;
      }
      for(const other of game.traffic) {
        if(other===car || other.unit || other.wreck || Math.abs(car.x-other.x)>21 || Math.abs(car.y-other.y)>38) continue;
        if(collideVehicles(car,other)) break;
      }
    }
  }
  function streetContacts(){
    // Check encounters even when neither driver is performing a scripted
    // manoeuvre. Sorted world positions keep unrelated traffic out of the test.
    const near=game.distance-420,far=game.distance+670;
    const cars=game.traffic.filter(v=>v.y>=near && v.y<=far);
    for(const v of [...game.crossings,...game.feds,game.patrol,game.backup]){
      if(v && v.y>=near && v.y<=far)cars.push(v);
    }
    cars.sort((a,b)=>a.y-b.y);
    for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
      const a=cars[i],b=cars[j];
      if(b.y-a.y>59)break;
      if(Math.abs(a.x-b.x)>59)continue;
      if(a.wreck && b.wreck && Math.hypot(a.vx-b.vx,a.vy-b.vy)<1)continue;
      if(!collideVehicles(a,b))continue;
      for(const v of [a,b])if(v.unit){v.lights=false;v.phase='wreck';v.plan=null;v.avoid=null;}
    }
  }
  function parcelHash(a, b = 0) {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return (n ^ (n >>> 16)) >>> 0;
  }

  // World-space masonry footprints are also the renderer's parcel plan.
  const parcelBands=new Map(),parcelBandSize=256;
  function buildCity(){
    for(let block=-1;block<junctions.length;block++){
      const south=block<0?cityStart+125:junctions[block]+74;
      const north=block+1===junctions.length?desertStart-160:junctions[block+1]-76;
      for(const side of [-1,1]){
        for(let base=south,i=0,step;base<north-55;base+=step,i++){
          const fringe=smooth((base-desertStart+19000)/16000);
          const rise=smooth((base-coreStart+14000)/32000)*(1-fringe);
          step=Math.round(100*rise)+83+parcelHash(block*41+i,side+13)%91;
          const roofY=Math.min(north,base+step-2);
          const n=parcelHash(i+block*11,side);
          // Workshops and freight yards thin out between the last signal and the open basin.
          if(fringe>.55 && (n%100<fringe*56 || base>desertStart-(side>0?760:410)))continue;
          const height=Math.max(47,roofY-base-(i%4===2?13:2)-Math.round(fringe*28));
          const road=roads(base),width=92+n%67+Math.round(rise*(190+n%93));
          // The building line clears the entire sidewalk even while the last
          // freeway lanes taper away along the length of the parcel.
          const topRoad=roads(roofY),setback=[0,3,0,8,2][n%5]+Math.round(fringe*(23+n%48));
          const edge=side>0?Math.ceil(Math.max(road[1].right,topRoad[1].right))+23+setback:
            Math.floor(Math.min(road[0].left,topRoad[0].left))-25-setback;
          // Back lots follow a service alley, then the next street frontage.
          for(let depth=0;depth<5;depth++){
            if(depth>0 && fringe>.48 && n%4<depth)break;
            const w=depth?128:width,offset=depth?width+17+(depth-1)*137:0;
            const x=side>0?edge+offset:edge-offset-w;
            const parcel={left:x,right:x+w,near:roofY-height,far:roofY,side,depth,seed:n,kind:(n+depth)%4,rise,freight:fringe>.80};
            for(let band=Math.floor(parcel.near/parcelBandSize);band<=Math.floor(roofY/parcelBandSize);band++){
              if(!parcelBands.has(band))parcelBands.set(band,[]);
              parcelBands.get(band).push(parcel);
            }
          }
        }
      }
    }
  }
  function cityParcels(near,far){
    if(!parcelBands.size)buildCity();
    const first=Math.floor(near/parcelBandSize),last=Math.floor(far/parcelBandSize);
    if(first===last)return parcelBands.get(first)||[];
    const found=new Set();
    for(let band=first;band<=last;band++)for(const p of parcelBands.get(band)||[])found.add(p);
    return found;
  }
  // Footprints include only the material at ground level. A roof overhang,
  // tree canopy, painted parking space or cast shadow is clear underneath.
  game.buildings=[
    [207,341,35,129,'market'],[215,343,833,908,'warehouse'],[-343,-247,1234,1309,'depot'],
    [-252,-234,520,545,'shelter'],[12,108,2979,3040,'shop'],[-1,17,3235,3260,'shelter'],
    [-375,-287,5750,5820,'counter'],[198,275,4437,4490,'boathouse']
  ].map(([left,right,near,far,style],i)=>({left,right,near,far,style,seed:i+17}));
  const freightHouse={left:186,right:262,near:16223,far:16280,style:'freight',route:'market',seed:7};
  game.buildings.push(freightHouse);
  const localSolids=game.buildings.concat([
    [-64,-42,5707,5717],[-60,-56,5737,5741],[-40,-36,5732,5736],[-1,3,5672,5676]
  ].map(([left,right,near,far])=>({left,right,near,far})));
  for(const bay of layout.marketBays){
    if(parcelHash(bay.row,bay.x)%6!==0)localSolids.push({left:bay.x-11,right:bay.x+11,near:bay.y-21,far:bay.y+21});
  }
  const corralRails=[
    {x:148.5,y:-29,angle:-.855,halfWidth:1.2,halfLength:15.3},
    {x:164.5,y:-11,angle:-.855,halfWidth:1.2,halfLength:15.3},
    {x:168,y:-30,angle:.727,halfWidth:1.2,halfLength:12.1},
    {x:153,y:-18,angle:-.84,halfWidth:8,halfLength:15}
  ];
  function staticContact(body){
    const rx=bodyRadius(body,1,0),ry=bodyRadius(body,0,1);
    const city=body.y+ry>=cityStart+120 && body.y-ry<=desertStart-150;
    if(city && body.x+rx< -23 && body.x-rx> -245)return null;
    if(!city && body.y>6000 && (body.y+ry<freightHouse.near || body.y-ry>freightHouse.far))return null;
    if(body.y<14 && body.y>-57)for(const rail of corralRails){
      const hit=contactAxis(rail,body);if(hit)return {...hit,x:body.x-hit.nx*rx,y:body.y-hit.ny*ry};
    }
    for(const p of city?cityParcels(body.y-ry,body.y+ry):localSolids){
      if(p.route && p.route!==game.route)continue;
      if(body.x+rx<=p.left || body.x-rx>=p.right || body.y+ry<=p.near || body.y-ry>=p.far)continue;
      const masonry={x:(p.left+p.right)/2,y:(p.near+p.far)/2,halfWidth:(p.right-p.left)/2,halfLength:(p.far-p.near)/2};
      const hit=contactAxis(masonry,body,true);
      if(hit)return {...hit,x:Math.max(p.left,Math.min(p.right,body.x)),y:Math.max(p.near,Math.min(p.far,body.y)),building:true};
    }
    return null;
  }
  // The entrance flares at the gutter and opens into the manoeuvring aisle
  // behind the three stalls. Both the painter and the wheels use these edges.
  function dinerEntry(x) {
    const turn=smooth((-255-x)/45),centre=5710+21*turn;
    const radius=20,d=Math.min(radius,Math.max(0,-256-x));
    const flare=radius-Math.sqrt(d*(2*radius-d));
    return {near:Math.round(centre-15-flare*.8),far:Math.round(centre+15+flare)};
  }
  function dinerLot(y) {
    const inset=(distance,radius)=>{
      const d=Math.min(radius,Math.max(0,distance));
      return radius-Math.sqrt(d*(2*radius-d));
    };
    const south=y-5659,north=5824-y;
    return {left:-378+Math.round(inset(south,17)+inset(north,6)),
      right:-282-Math.round(17*smooth((5704-y)/42)+inset(south,12)+inset(north,6))};
  }
  function parkPathY(x) {
    const u=(x+102)/128;
    return 5750-Math.round(63-46*smooth(u)+4*Math.sin(u*7));
  }
  function terrainAt(x,y) {
    const sections=roads(y),first=sections[0],last=sections.at(-1);
    if(y>=5659 && y<=5824 && x>=-378 && x<first.left){
      const lot=dinerLot(y);
      if(x>=lot.left && x<=lot.right)return 'paved';
      if(x>lot.right && y>=5678 && y<=5750){
        const entry=dinerEntry(x);
        if(y>=entry.near && y<=entry.far)return 'paved';
      }
    }
    if(y>=cityStart+100 && y<desertStart-145){
      if(x>=first.left-shoulderWidth(y,true) && x<=last.right+shoulderWidth(y,false))return 'paved';
      let yard=false;
      for(const p of cityParcels(y,y)){
        if(y<p.near || y>p.far)continue;
        if(x>=p.left && x<p.right)return 'building';
        if(!p.depth && p.freight && (p.side<0?x>=p.right && x<first.left:x<=p.left && x>last.right))yard=true;
      }
      return y<desertStart-2000 || yard || Math.abs(y-cityJunction(y))<=49?'paved':'grass';
    }
    if(y>=5677 && y<=5741 && x>=-102 && x<=27){
      const edge=parkPathY(Math.floor(x));
      if(y<=edge && y>edge-8)return 'paved';
    }
    if(riverWall(y) && x>last.right+shoulderWidth(y,false)-7) return 'barrier';
    if(x>=first.left-shoulderWidth(y,true) && x<=first.left ||
       x>=last.right && x<=last.right+shoulderWidth(y,false)) return 'paved';
    if(y<forkStart && x>=roadLeft && x<=roadRight) return 'paved';
    if(y<=lotEnd+2 && x>=10 && x<=182) return 'paved';
    if(y>=forkStart && x>=first.left && x<=last.right) {
      for(let i=1;i<sections.length;i++) {
        const island=dividerAt(sections,i,y);
        if(island && x>=island.left && x<island.right) return island.concrete?'barrier':'grass';
      }
      return 'paved';
    }
    return spans(y).some(s=>x>=s.left && x<=s.right)?'paved':'grass';
  }
  function rollOff() {
    // Sample the settling path once. On the narrow planting strip the wheels
    // can continue along the grass without sliding into the next parking bay.
    let x=game.x,y=game.distance,angle=game.turn;
    const poses=[{x,y,angle}];
    for(let i=1;i<=30;i++){
      const speed=(1-(i-.5)/30)**2;
      const dx=game.velocity*speed/30,dy=game.forwardSpeed*speed/30;
      const nextX=x+dx,nextY=y+dy;
      const safe=(px,py)=>terrainAt(px,py)==='grass' &&
        !(py<lotEnd && px>190 && px<416) &&
        (py<forkStart || px<=bankX(py,roads(py).at(-1).right)-5);
      if(safe(nextX,nextY)){x=nextX;y=nextY;}
      else if(safe(x,nextY))y=nextY;
      else if(safe(nextX,y))x=nextX;
      const prev=poses[i-1],tx=x-prev.x,ty=y-prev.y;
      if(Math.hypot(tx,ty)>.018)angle+=(Math.atan2(tx,ty)-angle)*.14;
      poses.push({x,y,angle});
    }
    game.runoff=poses;game.crashReason='grass';game.state='crash';
  }
  function contact(kind, car, side, along,wall=null) {
    let x=game.x,y=game.distance+7,hitSide='front';
    if (car) {
      const lateral=Math.abs(side)/16 > Math.abs(along)/29;
      const local=Math.sign(side)*(lateral?11:Math.min(10,Math.abs(side)));
      const longitudinal=Math.sign(along)*(lateral?Math.min(20,Math.abs(along)):21);
      const a=car.angle||0;
      x=car.x+local*Math.cos(a)+longitudinal*Math.sin(a);
      y=car.y-local*Math.sin(a)+longitudinal*Math.cos(a);
      hitSide=lateral?(side<0?'left':'right'):(along>0?'front':'rear');
      if (car.facing==='down') hitSide=({left:'right',right:'left',front:'rear',rear:'front'})[hitSide];
    } else if(wall) {
      x=wall.x;y=wall.y;hitSide=wall.nx>0?'left':wall.nx<0?'right':'front';
    }
    const closing=Math.hypot(game.velocity-(car?.vx||0),game.forwardSpeed-(car?.vy||0));
    const detachable=!!car && closing>92 && (hitSide==='front'||hitSide==='rear');
    game.impact={kind,vehicle:car,vehicleId:car?.id??null,side:hitSide,x,y,wall,force:closing,detached:detachable,
      vx:game.velocity,vy:game.forwardSpeed,carX:car?.x??null,carY:car?.y??null};
    shedParts(car,x,y,car?hitSide:wall?.post?'post':'curb',Math.min(150,closing),detachable);
    if(wall){
      const spill=game.debris.at(-1);
      spill.normal={x:wall.nx,y:-wall.ny};spill.masonry=!!wall.building;
    }
    game.crashReason=kind==='lotTraffic'?'traffic':kind;
    game.state='crash';
  }
  // Outline vertices in sprite space, excluding the cast shadow.
  const basket=[[-6.16,-7.92],[6.16,-7.92],[7.04,7.92],[7.04,9.68],[5.28,11.44],[-4.4,11.44],[-7.04,9.68],[-7.04,7.92]];
  function medianContact(x,y,turn) {
    if(y<freewayStart-16 || x< -174 || x> -106) return null;
    const angle=Math.round(turn*28)/28,co=Math.cos(angle),si=Math.sin(angle);
    const hull=basket.map(([u,v])=>[x+u*co-v*si,y-u*si-v*co]);
    const low=Math.ceil(Math.min(...hull.map(p=>p[1]))-.5),high=Math.floor(Math.max(...hull.map(p=>p[1]))+.5);
    for(let row=high;row>=low;row--){
      if(row<freewayStart) continue;
      const island=dividerAt(roads(row),1,row);
      if(!island || x<island.left-16 || x>island.right+16) continue;
      const l=island.left,r=island.right;
      let min=Infinity,max=-Infinity;
      for(let i=0;i<hull.length;i++){
        const a=hull[i],b=hull[(i+1)%hull.length];
        if(row+.5<Math.min(a[1],b[1]) || row-.5>Math.max(a[1],b[1])) continue;
        const f=a[1]===b[1]?0:Math.max(0,Math.min(1,(row-a[1])/(b[1]-a[1])));
        const xx=a[0]+(b[0]-a[0])*f;min=Math.min(min,xx);max=Math.max(max,xx);
      }
      if(max<l-.5 || min>r+.5) continue;
      if(x>=l-1 && x<=r+1 && crossoverClearance(y)>=0)
        return {x:Math.max(l,Math.min(r,x)),y:row,nx:0,ny:Math.sign(y-row)||-1};
      const nx=x<(l+r)/2?-1:1;
      return {x:nx<0?l:r,y:row,nx,ny:0};
    }
    return null;
  }
  function seatCartAtMedian(cart) {
    const edge=medianContact(cart.x,cart.y,cart.angle);
    if(!edge)return;
    for(let i=0;i<48;i++){
      cart.x+=edge.nx*.5;cart.y+=edge.ny*.5;
      if(!medianContact(cart.x,cart.y,cart.angle))break;
    }
  }
  function panelGap(car,dx,dy) {
    const angle=(car.angle||0)+(car.facing==='down'?Math.PI:0);
    const ca=Math.cos(angle),sa=Math.sin(angle),relative=Math.round(game.turn*28)/28-angle;
    const cs=Math.cos(relative),sn=Math.sin(relative);
    const x=dx*ca-dy*sa,y=-dx*sa-dy*ca;
    const cart=basket.map(([u,v])=>[x+u*cs-v*sn,y+u*sn+v*cs]);
    const end=car.federal?26:car.model===2?23:21,front=car.federal?-25:-22,w=car.federal?12:11;
    const body=[[-7,front],[7,front],[w,front+4],[w+1,-5],[w,end-4],[7,end],[-7,end],[-w,end-4],[-w-1,-5],[-w,front+4]];
    let gap=-Infinity;
    for(const [outline,other] of [[body,cart],[cart,body]]) {
      for(let i=0;i<outline.length;i++) {
        const a=outline[i],b=outline[(i+1)%outline.length];
        const nx=b[1]-a[1],ny=a[0]-b[0];
        let nearest=Infinity;
        for(const p of other) nearest=Math.min(nearest,(p[0]-a[0])*nx+(p[1]-a[1])*ny);
        gap=Math.max(gap,nearest/Math.hypot(nx,ny));
      }
    }
    return gap;
  }
  function checkCar(car,kind) {
    const dx=game.x-car.x, dy=game.distance-car.y;
    // Keep checking a few frames after the bodies leave the contact window so
    // a fast pass can still be confirmed without treating an overlap as close.
    if (Math.abs(dx)>45 || Math.abs(dy)>58) return;
    const a=car.angle||0, ca=Math.cos(a),sa=Math.sin(a);
    const side=dx*ca-dy*sa, along=dx*sa+dy*ca;
    const clearance=panelGap(car,dx,dy);
    if (clearance<=0) {
      contact(kind,car,side,along);
    } else if (!car.closeAwarded) {
      if(clearance<=4 && !car.close) {
        car.close=true;car.flinchSide=Math.sign(car.x-game.x)||1;
      }
      // Confirm the cart has cleared the whole vehicle before showing a near
      // miss. A momentary gap while still alongside can close again next frame.
      const passed=Math.abs(along)>(car.federal?44:41);
      if(car.close && clearance>5 && passed && !car.closeAwarded) {
        car.closeAwarded=true;
        car.flinchAt=game.elapsed;
        game.closeCalls++;
        game.lastCloseCall={time:game.elapsed,x:game.x,y:game.distance,vehicleId:car.id,side:car.flinchSide||1};
      }
    }
  }
  function settlePasses(cars) {
    for(const car of cars) {
      if (car.passed || game.distance-car.y<=43) continue;
      car.passed=true;
      // The bonus is awarded at the point of the clean pass so the onscreen
      // marker never arrives after the car has vanished below the camera.
    }
  }
  function trafficXAt(car,time,y) {
    const change=car.laneChange;
    let x=laneX(car.lane,car.branchLane,y);
    if(change) {
      const t=smooth((time-change.start)/change.duration);
      x=blend(freewayPosition(change.from,y),freewayPosition(change.to,y),t);
    }
    if(car.lane===3 && car.branchLane===1 && car.model===1) x+=serviceOffset(y);
    return x+car.offset;
  }

  // Describe the entire maneuver in the cart's moving frame, including the
  // return to a passing line. Every endpoint has matching position and speed.
  function patrolPose(plan,age) {
    if(plan.pit) {
      if(age<plan.cross) {
        const k=smooth(age/plan.cross);
        return {phase:'flank',x:blend(plan.startX,plan.flank,k),lead:blend(plan.lead,-26,k)};
      }
      const strike=age-plan.cross;
      if(strike<plan.strike) {
        const k=smooth(strike/plan.strike);
        return {phase:'pit',x:blend(plan.flank,plan.aim,k),lead:blend(-26,4,k)};
      }
      const back=strike-plan.strike;
      if(back<.94) return {phase:'disengage',x:plan.aim,lead:blend(4,plan.trail,smooth(back/.94))};
      return {phase:'recover',x:blend(plan.aim,plan.home,smooth((back-.94)/plan.returnTime)),lead:plan.trail};
    }
    const u=Math.min(1,age/plan.cross);
    if(age<plan.cross) return {phase:plan.shift?'reposition':'intercept',
      x:blend(plan.startX,plan.aim,smooth(u)),
      lead:plan.lead+plan.entrySpeed*plan.cross*u*(1-u)*(1-u)};
    if(plan.shift) return {phase:'pursuit',x:plan.aim,lead:plan.lead};
    const braking=age-plan.cross;
    if(braking<plan.brake) return {phase:'brake',x:plan.aim,
      lead:blend(plan.lead,plan.trail,smooth(braking/plan.brake))};
    return {phase:'recover',x:blend(plan.aim,plan.home,smooth((braking-plan.brake)/plan.returnTime)),lead:plan.trail};
  }

  function clearPatrolPath(plan,road) {
    let leftExit=plan.aim-32>=road.left+8,rightExit=plan.aim+32<=road.right-8;
    for(let t=0;t<plan.duration+.12;t+=.12) {
      const pose=patrolPose(plan,Math.min(t,plan.duration));
      const time=plan.start+t, y=distanceAt(time)+pose.lead;
      if(plan.transfer) {
        // Check the whole cruiser against both barrier ends along its path.
        if(pose.x>-161 && pose.x<-107 && crossoverClearance(y)<36) return false;
        const other=plan.partner;
        if(other && Math.abs(pose.x-other.x)<30 && Math.abs(pose.lead-(other.y-game.distance))<64) return false;
      }
      for(const car of game.traffic) {
        const slide=car.wreck?(1-Math.exp(-2.8*(time-car.wreck.time)))/2.8:0;
        let cy=car.wreck?car.wreck.y+car.wreck.vy*slide:car.encounterY+car.speed*(time-car.encounterTime);
        if(car.brake) {
          const b=car.brake,u=Math.min(1,(time-b.time)/b.duration);
          cy=b.y+b.speed*b.duration*(u-u*u*.5);
        }
        if(Math.abs(cy-y)>67) continue;
        const cx=car.wreck?car.wreck.x+car.wreck.vx*slide:trafficXAt(car,time,cy);
        // A straight cruiser fits between two parallel lanes. Allow extra
        // mirror and nose clearance while it is actually turning across them.
        const transverse=pose.phase!=='brake' && pose.phase!=='disengage';
        if(Math.abs(cx-pose.x)<(transverse?29:24) && Math.abs(cy-y)<62) return false;
        if(!plan.shift && Math.abs(pose.lead)<35) {
          if(Math.abs(cx-plan.aim+32)<24) leftExit=false;
          if(Math.abs(cx-plan.aim-32)<24) rightExit=false;
        }
      }
    }
    return plan.shift || leftExit || rightExit;
  }

  function advancePlan(p,dt) {
    const age=game.elapsed-p.plan.start,pose=patrolPose(p.plan,age);
    const y=game.distance+pose.lead;
    if(age>0) {p.vx=(pose.x-p.x)/dt;p.vy=(y-p.y)/dt;p.speed=p.vy;}
    p.x=pose.x;p.y=y;p.phase=pose.phase;
    p.angle=Math.atan2(p.vx,Math.max(1,p.vy));
    return age>=p.plan.duration;
  }

  function paceCart(p,dt,target,catchup) {
    const surplus=Math.max(-65,Math.min(catchup,(target-(p.y-game.distance))*1.15));
    const delta=game.forwardSpeed+surplus-p.speed;
    p.speed+=Math.max(-98*dt,Math.min(98*dt,delta));
    p.y+=p.speed*dt;p.vy=p.speed;p.vx=0;p.angle=0;
  }

  function followAcross(p,partner,dt) {
    if(!p.plan?.transfer) {
      const headingWest=game.x<-148,headingEast=game.x>-120;
      if(p.plan || partner?.plan || (p.west?!headingEast:!headingWest) ||
        game.elapsed<(p.nextTransfer||0) || Math.abs(p.speed-game.forwardSpeed)>22) return false;
      p.nextTransfer=game.elapsed+.14;
      const west=!p.west,mid=west?-246:-22;
      let aim=mid+(west?52:-52);
      if(partner?.west===west) aim=partner.homeX<mid?mid+52:mid-52;
      const cross=Math.max(1.3,Math.abs(aim-p.x)/91);
      const plan={transfer:true,shift:true,partner,partnerLead:partner?partner.y-game.distance:0,start:game.elapsed,startX:p.x,aim,
        lead:p.y-game.distance,entrySpeed:p.speed-game.forwardSpeed,cross,duration:cross};
      if(!clearPatrolPath(plan,freeway[west?0:1])) return false;
      p.plan=plan;
    }
    if(advancePlan(p,dt)) {
      p.homeX=p.plan.aim;p.west=!p.west;p.plan=null;p.phase='pursuit';
    }
    return true;
  }

  function callBackup(p) {
    const road=freeway[p.west?0:1],mid=(road.left+road.right)/2;
    const x=p.homeX>mid?mid-52:mid+52;
    game.backup={id:'highway-backup',unit:2,phase:'pursuit',x,homeX:x,y:game.distance-720,
      west:p.west,lights:true,trigger:game.elapsed,attempts:0,nextTry:0,readyAt:game.elapsed,
      color:'#414c50',model:1,facing:'up',speed:game.forwardSpeed,vy:game.forwardSpeed,vx:0,angle:0};
    game.attackingUnit=2;
  }

  function sideChase(p,partner,dt) {
    const time=game.elapsed,lead=p.y-game.distance,road=freeway[p.west?0:1];
    if(p.plan) {
      if(advancePlan(p,dt)) {
        p.plan=null;p.phase='pursuit';
        if(!partner && !game.backup) callBackup(p);
        else if(partner) game.attackingUnit=partner.unit;
      }
      return;
    }
    if(partner?.plan?.transfer) {paceCart(p,dt,partner.plan.partnerLead,72);return;}
    const together=partner && p.west===partner.west;
    const attacking=!together || p.unit===game.attackingUnit;
    const onRoad=game.x>=road.left-4 && game.x<=road.right+4;
    const trail=partner?-53:-64;
    const target=partner && !together && !onRoad?-134:attacking || (!onRoad && !partner?.plan)?trail:70;
    // The supporting car holds its own passing line. Wait until the two
    // bodies are staggered before allowing a cross-lane move.
    if(attacking && onRoad && Math.abs(lead-trail)<8 && time>=p.nextTry &&
        (!together || partner.y-game.distance>63)) {
      p.nextTry=time+.16;
      const aim=Math.max(road.left+15,Math.min(road.right-15,game.x+game.velocity*.22));
      const side=p.x<aim?-1:1;
      let flank=aim+side*37;
      if(flank<road.left+13 || flank>road.right-13) flank=aim-side*37;
      const cross=Math.max(partner ? .70 : .89,Math.abs(flank-p.x)/87);
      const strike=partner ? .64 : .79,returnTime=Math.max(.85,Math.abs(aim-p.homeX)/80);
      const plan={start:time,startX:p.x,aim,flank,lead,trail,home:p.homeX,pit:true,
        cross,strike,returnTime,duration:cross+strike+.94+returnTime};
      if(clearPatrolPath(plan,road)) {
        p.plan=plan;p.aim=aim;p.attempts++;advancePlan(p,dt);return;
      }
    }
    paceCart(p,dt,target,partner?88:72);
  }

  // Test the actual rotated car bodies. A spun wreck can lie across two lanes.
  function contactAxis(a,b,large=false) {
    if(!large && (Math.abs(a.y-b.y)>60 || Math.abs(a.x-b.x)>60)) return null;
    const aa=a.angle||0,bb=b.angle||0;
    let shallowest=Infinity,nx=0,ny=0;
    for(const axis of [aa,aa+Math.PI/2,bb,bb+Math.PI/2]) {
      const x=Math.cos(axis),y=-Math.sin(axis),distance=(b.x-a.x)*x+(b.y-a.y)*y;
      const overlap=bodyRadius(a,x,y)+bodyRadius(b,x,y)-Math.abs(distance);
      if(overlap<=0) return null;
      if(overlap<shallowest) {
        shallowest=overlap;
        const sign=distance<0?-1:1; nx=sign*x;ny=sign*y;
      }
    }
    return {nx,ny,depth:shallowest};
  }
  function bodyRadius(car,x,y) {
    const a=car.angle||0,co=Math.cos(a),si=Math.sin(a);
    return (car.halfWidth??(car.federal?12:11))*Math.abs(x*co-y*si)+
      (car.halfLength??(car.federal?25:21))*Math.abs(x*si+y*co);
  }
  // The score and encounter clock stop on impact. This small, separate world
  // advances the bodies already on screen until their momentum dissipates.
  let crashWorld;
  function aftermath(seconds){
    const event=game.impact||game.runoff;
    if(!event)return null;
    const target=Math.max(0,Math.min(300,Math.round(seconds*120)));
    if(!crashWorld || crashWorld.event!==event || target<crashWorld.tick){
      const poses=new Map(),bodies=[];
      const parked=new Set([...game.parked,game.dinerCar]);
      const cart={x:game.x,y:game.distance,angle:game.turn,vx:game.velocity,vy:game.forwardSpeed,
        halfWidth:7,halfLength:10.5,inv:3.4,spin:0,drag:4.5};
      // The run detects the first occupied pixel after a step. Seat the wreck
      // on the approach side of that face before displaying the impact frame.
      if(event.wall)seatCartAtMedian(cart);
      bodies.push(cart);
      for(const v of [...parked,...game.lotTraffic,...game.traffic,...game.crossings,...game.feds,game.patrol,game.backup]){
        if(!v || Math.abs(v.y-game.distance)>Math.max(780,game.viewHeight||0)+200 || poses.has(v))continue;
        const fixed=parked.has(v)||v.phase==='parked';
        const b={x:v.x,y:v.y,angle:v.angle||0,vx:v.vx||0,vy:v.vy??v.speed??0,
          halfWidth:v.federal?13:12,halfLength:v.federal?26:v.model===2?23:22,
          inv:fixed?0:v.federal?.54:1,drag:v.wreck?2.8:2.45,
          spin:v.wreck?v.wreck.spin*Math.exp(-2.8*(game.elapsed-v.wreck.time)):0};
        if(fixed){b.vx=0;b.vy=0;}
        bodies.push(b);poses.set(v,b);
      }
      const radius=Math.max(840,game.viewHeight||0)+220,near=game.distance-radius,far=game.distance+radius;
      const posts=streetFixtures(near,far).map(p=>({x:p.x+1,y:p.y-(p.type==='exit'?0:3),halfWidth:2,halfLength:2}));
      const cyclists=new Map();
      for(const rider of game.riders){
        if(rider.y<near || rider.y>far)continue;
        const f=rider.fall,t=f?Math.max(0,game.elapsed-f.time):0,heading=(rider.angle||0)+(rider.west?Math.PI:0);
        const bike={x:rider.x,y:rider.y,vx:0,vy:rider.speed,angle:heading,spin:0,drag:2.2,inv:5,halfWidth:4,halfLength:10};
        const pair={bike,fall:f,person:null};cyclists.set(rider,pair);bodies.push(bike);bike.cyclist=pair;
        if(f){
          const bikeLoss=Math.exp(-1.65*t),personLoss=Math.exp(-2.25*t);
          const style=f.style||0;
          const sx=f.vx*.4-f.side*(21+f.force*29)*(style===1?.72:style===2?1.3:1);
          const sy=f.vy*(style===1?1.48:style===2?.76:1.12);
          Object.assign(bike,{x:rider.x+f.vx*(1-bikeLoss)/1.65,y:rider.y+f.vy*(1-bikeLoss)/1.65,
            vx:f.vx*bikeLoss,vy:f.vy*bikeLoss,angle:heading+f.spin*(1-bikeLoss)/1.65,spin:f.spin*bikeLoss,drag:1.65});
          const rate=style===1?-f.side*(4.2+f.force*3):style===3?f.side*(1.5+f.force*2):-f.side*(2.4+f.force*2);
          pair.person={x:rider.x+sx*(1-personLoss)/2.25,y:rider.y+sy*(1-personLoss)/2.25,
            vx:sx*personLoss,vy:sy*personLoss,angle:heading+rate*(1-personLoss)/2.25-.6*f.side*smooth(t/.28),
            spin:rate*personLoss,drag:2.25,inv:3,halfWidth:4,halfLength:7};
          bodies.push(pair.person);
        }
      }
      crashWorld={event,cart,bodies,poses,posts,cyclists,tick:0};
    }
    const w=crashWorld,dt=1/120;
    while(w.tick<target){
      w.tick++;
      for(const b of w.bodies){
        if(!b.inv)continue;
        b.x+=b.vx*dt;b.y+=b.vy*dt;b.angle+=b.spin*dt;
        const loss=Math.exp(-b.drag*dt);b.vx*=loss;b.vy*=loss;b.spin*=loss;
      }
      if(game.runoff){
        const frame=Math.min(30,w.tick/4),lo=Math.floor(frame),a=game.runoff[lo],b=game.runoff[Math.min(30,lo+1)];
        Object.assign(w.cart,{x:blend(a.x,b.x,frame-lo),y:blend(a.y,b.y,frame-lo),angle:blend(a.angle,b.angle,frame-lo),inv:0});
      }
      w.bodies.sort((a,b)=>a.y-b.y);
      for(let pass=0;pass<4;pass++){
        for(let i=0;i<w.bodies.length;i++){
          const a=w.bodies[i];
          for(let j=i+1;j<w.bodies.length;j++){
            const b=w.bodies[j];if(b.y-a.y>65)break;
            if(a.inv+b.inv===0)continue;
            const hit=contactAxis(a,b);
            if(!hit)continue;
            const {nx,ny,depth}=hit,mass=a.inv+b.inv;
            a.x-=nx*(depth+.04)*a.inv/mass;a.y-=ny*(depth+.04)*a.inv/mass;
            b.x+=nx*(depth+.04)*b.inv/mass;b.y+=ny*(depth+.04)*b.inv/mass;
            const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
            if(closing<=0)continue;
            const impulse=1.08*closing/mass;
            a.vx-=nx*impulse*a.inv;a.vy-=ny*impulse*a.inv;
            b.vx+=nx*impulse*b.inv;b.vy+=ny*impulse*b.inv;
            const offset=(b.x-a.x)*ny-(b.y-a.y)*nx;
            const twist=Math.max(-2.6,Math.min(2.6,offset*impulse*.0015));
            a.spin-=twist*Math.min(1,a.inv);b.spin-=twist*Math.min(1,b.inv);
            for(const bike of [a,b]){
              const pair=bike.cyclist;
              if(!pair || pair.fall || closing<8)continue;
              const side=Math.sign(bike===a?-nx:nx)||1,force=Math.min(1,closing/175);
              const style=Math.abs(ny)>.62?(closing>118?1:0):(closing>128?2:3);
              pair.fall={side,force,style,time:game.elapsed+w.tick*dt,vx:bike.vx,vy:bike.vy,
                spin:style===1?-side*(3+4*force):side*(3+4*force)};
              bike.spin=pair.fall.spin;
              pair.person={x:bike.x,y:bike.y,angle:bike.angle,vx:bike.vx-side*22,vy:bike.vy*1.1,
                spin:-side*2.8,drag:2.25,inv:3,halfWidth:4,halfLength:7};
              w.bodies.push(pair.person);
            }
          }
          if(!a.inv)continue;
          const stop=hit=>{
            if(!hit)return;
            const {nx,ny,depth}=hit;
            a.x+=nx*(depth+.04);a.y+=ny*(depth+.04);
            const incoming=a.vx*nx+a.vy*ny;
            if(incoming<0){
              const arm=(a.x-hit.x)*ny-(a.y-hit.y)*nx;
              if(Number.isFinite(arm))a.spin+=Math.max(-2.4,Math.min(2.4,arm*incoming*.001));
              a.vx=(a.vx-incoming*1.12*nx)*.8;a.vy=(a.vy-incoming*1.12*ny)*.8;
            }
          };
          stop(staticContact(a));
          for(const post of w.posts){
            const hit=contactAxis(post,a);if(hit)stop({...hit,x:post.x,y:post.y});
          }
          if(a.y>=freewayStart-28 && a.y<cityStart && (Math.abs(a.x+134)<70 || a.y<freewayEnd)){
            const extent=bodyRadius(a,0,1);
            for(let row=Math.floor(a.y-extent);row<=a.y+extent;row+=3){
              if(row<freewayStart)continue;
              const island=dividerAt(roads(row),1,row);if(!island?.concrete)continue;
              const wall={x:(island.left+island.right)/2,y:row+1,halfWidth:(island.right-island.left)/2,halfLength:1.5};
              const hit=contactAxis(wall,a);
              if(hit){stop(hit);break;}
            }
          }
          if(riverWall(a.y)){
            const edge=roads(a.y).at(-1).right+shoulderWidth(a.y,false)-2;
            const pen=a.x+bodyRadius(a,1,0)-edge;
            if(pen>0)stop({nx:-1,ny:0,depth:pen});
          }
        }
      }
      // The asymmetrical caster and rear handle extend beyond the contact
      // rectangle at some angles. Keep those last pixels clear after rebound.
      if(!game.runoff)seatCartAtMedian(w.cart);
    }
    return w;
  }
  function vehicleContact(a,b) {return !!contactAxis(a,b);}
  function collideVehicles(a,b) {
    const normal=contactAxis(a,b);
    if(!normal) return false;
    const {nx,ny,depth}=normal,tx=-ny,ty=nx;
    // Midpoint of the shared bumper or side patch, measured relative to a.
    const offset=(b.x-a.x)*tx+(b.y-a.y)*ty,ra=bodyRadius(a,tx,ty),rb=bodyRadius(b,tx,ty);
    const edgeLow=Math.max(-ra,offset-rb),edgeHigh=Math.min(ra,offset+rb);
    const across=(edgeLow+edgeHigh)*.5;
    const nose=bodyRadius(a,nx,ny)-depth*.5;
    const hitX=a.x+nx*nose+tx*across,hitY=a.y+ny*nose+ty*across;
    // Past the flat middle of a bumper, the rounded fender redirects some
    // momentum across the lane. This lets offset vehicles glance apart.
    const shoulder=Math.sign(offset)*Math.max(0,Math.abs(offset)/(ra+rb)-.30)*.75;
    const length=Math.hypot(1,shoulder),ix=(nx+tx*shoulder)/length,iy=(ny+ty*shoulder)/length;
    const armA=(hitY-a.y)*ix-(hitX-a.x)*iy,armB=(hitY-b.y)*ix-(hitX-b.x)*iy;
    const massA=a.federal?1.85:1,massB=b.federal?1.85:1;
    const invA=1/massA,invB=1/massB;
    const inertiaA=massA*(a.federal?270:195),inertiaB=massB*(b.federal?270:195);
    const angularRate=car=>car.wreck?car.wreck.spin*Math.exp(-2.8*(game.elapsed-car.wreck.time)):0;
    let spinA=angularRate(a),spinB=angularRate(b);
    const relative=(a.vx-b.vx)*ix+(a.vy-b.vy)*iy;
    const closing=Math.max(0,relative+spinA*armA-spinB*armB);
    const impulse=closing*1.12/(invA+invB+armA*armA/inertiaA+armB*armB/inertiaB);
    let push=impulse;
    spinA-=impulse*armA/inertiaA;spinB+=impulse*armB/inertiaB;
    // If a broad bumper catches, its other corner also takes load as the
    // cars start to rotate. A narrow corner strike stays free to glance off.
    for(const edge of [edgeLow,edgeHigh]){
      const leverA=armA+(edge-across)/length,leverB=armB+(edge-across)/length;
      const approach=relative-push*(invA+invB)+spinA*leverA-spinB*leverB;
      const extra=Math.max(0,approach)/(invA+invB+leverA*leverA/inertiaA+leverB*leverB/inertiaB);
      push+=extra;spinA-=extra*leverA/inertiaA;spinB+=extra*leverB/inertiaB;
    }
    const alreadyBurning=a.wreck?.fire || b.wreck?.fire;
    const split=(depth+.5)/(invA+invB);
    a.x-=nx*split*invA;a.y-=ny*split*invA;b.x+=nx*split*invB;b.y+=ny*split*invB;
    wreck(a,hitX,hitY,a.vx-ix*push*invA,a.vy-iy*push*invA,spinA,closing);
    wreck(b,hitX,hitY,b.vx+ix*push*invB,b.vy+iy*push*invB,spinB,closing);
    if(!alreadyBurning && a.wreck.fire && b.wreck.fire) {
      const cooler=Math.abs(armA)>Math.abs(armB)?a:b;
      cooler.wreck.fire=false;cooler.wreck.ignition=null;
    }
    return true;
  }
  function evadeWreck(p,partner,hazards,dt) {
    let threat=p.avoid?.threat;
    if(!threat) {
      let nearest=Infinity;
      for(const h of hazards) {
        const gap=h.y-p.y,closing=Math.max(1,p.speed-h.vy);
        if(gap<0 || gap>Math.min(250,closing*1.25+54) || gap>=nearest ||
           (!h.wreck && !h.brake && h.vy>=p.speed)) continue;
        const look=Math.min(1,gap/closing);
        const ahead=p.plan?patrolPose(p.plan,Math.min(p.plan.duration,game.elapsed-p.plan.start+look)).x:p.x+p.vx*Math.min(.32,look);
        if(Math.abs(ahead-h.x)>35 && Math.abs(p.x-h.x)>31) continue;
        threat=h;nearest=gap;
      }
      if(!threat) return false;
      p.avoid={threat,aim:null,recheck:0};p.plan=null;p.phase='avoiding';
    }
    const avoid=p.avoid,road=freeway[p.x<-134?0:1];
    if(game.elapsed>=avoid.recheck) {
      avoid.recheck=game.elapsed+.22;
      // Prefer the current passing side. Inspect the whole bend for traffic
      // and the other cruiser, including traffic closing from behind.
      const crossing=Math.max(.45,Math.min(1.15,(threat.y-p.y-35)/Math.max(40,p.speed)));
      const options=road.lanes.map(l=>l.x).filter(x=>Math.abs(x-threat.x)>39);
      options.sort((a,b)=>Math.abs(a-(avoid.aim??p.x))-Math.abs(b-(avoid.aim??p.x)));
      avoid.aim=options.find(x=>Math.abs(x-p.x)<109 && [0.25,.55,.8,1].every(u=>{
        const t=u*crossing,cx=blend(p.x,x,smooth(u)),cy=p.y+p.speed*t;
        const clear=v=>v===p || v===threat ||
          Math.abs(cx-v.x-v.vx*t)>31 || Math.abs(cy-v.y-v.vy*t)>54;
        return game.traffic.every(clear) && (!partner || clear(partner));
      }))??null;
    }
    const turnLimit=Math.min(99,p.speed*.62);
    if(avoid.aim!==null && Math.abs(avoid.aim-p.x)>8) p.turnSignal=avoid.aim<p.x?'left':'right';
    else p.turnSignal=null;
    const lateral=avoid.aim===null?0:Math.max(-turnLimit,Math.min(turnLimit,(avoid.aim-p.x)*4));
    p.vx+=Math.max(-250*dt,Math.min(250*dt,lateral-p.vx));
    const slowing=avoid.aim===null || Math.abs(p.x-threat.x)<36 && p.speed>62;
    p.speed=Math.max(0,Math.min(game.forwardSpeed+45,p.speed+(slowing?-134:69)*dt));
    p.vy=p.speed;p.y+=p.speed*dt;p.x+=p.vx*dt;
    p.angle=Math.atan2(p.vx,Math.max(30,p.vy))*.70;
    if(p.y>threat.y+54 && Math.abs(p.vx)<8) {
      p.avoid=null;p.turnSignal=null;p.phase='pursuit';p.homeX=p.x;p.west=p.x<-134;
      p.readyAt=game.elapsed+.5;p.nextTry=p.readyAt;
    }
    return true;
  }
  function moveUnit(p,partner,dt) {
    if(p.wreck) {
      slideWreck(p,game.elapsed);
      if(game.distance-p.y>760 && game.elapsed-p.wreck.time>6) {
        const west=game.x<-134,road=freeway[west?0:1];
        const x=road.lanes[1].x;
        Object.assign(p,{wreck:null,phase:'pursuit',x,homeX:x,west,y:game.distance-850,
          vx:0,angle:0,vy:game.forwardSpeed,speed:game.forwardSpeed,lights:true,readyAt:game.elapsed+1});
      }
      return;
    }
    const hazards=game.traffic.filter(v=>Math.abs(v.y-p.y)<350 &&
      (v.wreck || v.brake || !p.plan && v.y>p.y && Math.abs(v.x-p.x)<24));
    if(partner?.wreck) hazards.push(partner);
    if(!evadeWreck(p,partner,hazards,dt)) {
      const activePartner=partner?.wreck?null:partner;
      if(p.unit===2 || p.brakesDodged>=3) {
        if(!followAcross(p,activePartner,dt)) sideChase(p,activePartner,dt);
      } else pursueLead(p,dt);
    }
    const hit=game.traffic.find(v=>collideVehicles(p,v)) || (partner && collideVehicles(p,partner)?partner:null);
    if(hit) {
      p.lights=false;p.phase='wreck';p.plan=null;p.avoid=null;
      if(hit===partner) {hit.lights=false;hit.phase='wreck';hit.plan=null;hit.avoid=null;}
      if(partner?.plan?.partner===p) {partner.plan=null;partner.phase='pursuit';}
      if(partner) game.attackingUnit=partner.unit;
    }
  }
  // Track the actual branch at the vehicle's position. Once the paved noses
  // separate, a driver stays on that side of the island until the merge.
  function pursuitRoad(p,sections) {
    if(p.west)return sections[0];
    const ramp=sections[2];
    if(ramp?.id!=='service')return sections[1];
    if(p.service==null || ramp.left<sections[1].right-19){
      p.service=game.x>sections[1].right-14 && p.x>sections[1].right-38;
    }
    return p.service?ramp:sections[1];
  }
  function driveDistrict(p,dt,others) {
    const t=game.elapsed,d=game.distance;
    if(p.wreck){slideWreck(p,t);return;}
    p.plan=null;p.avoid=null;
    const sections=roads(p.y),openCentre=p.y>cityStart+90;
    if(openCentre && d<desertStart){
      const west=game.x< -134;
      if(west!==p.west && Math.abs(game.x+134)>33 && Math.abs(p.y-cityJunction(p.y))>280){
        p.west=west;p.passX=null;
      }
    }
    const road=pursuitRoad(p,sections);
    const ahead=roads(p.y+Math.max(32,p.speed*.4));
    const next=ahead.find(r=>r.id===road.id)||ahead[p.west?0:1];
    const lane=next.lanes;
    const inCity=p.y>cityStart-2600;
    const pullOff=d>desertStart+(p.federal?(p.unit-3)*380+520:0);
    const seen=t-(p.trigger??t);
    const pressure=smooth((d-cityStart)/(desertStart-cityStart));
    const cycle=(seen+p.unit*2.6)%(10.6-1.6*pressure);
    // One van commits to a reported position while its partner holds station.
    // The target stays fixed through the pass so the cart can break away.
    const singleFile=!inCity && lane.length===1 && Math.abs(p.x-game.x)<33;
    const lead=p.y-d;
    const air=game.air,reachable=openCentre || (game.x>=road.left-5 && game.x<=road.right+5);
    if(p.strike && (pullOff || !reachable || t>p.strike.end)){
      p.strike=null;p.readyAt=t+3.6;
    }
    if(p.federal && !p.strike && !pullOff && reachable && t>=(p.readyAt||0) &&
        Math.abs(lead)<145 && !game.feds.some(v=>v!==p && !v.wreck && v.strike)){
      const radio=air && air.order && t-air.order.time<8;
      const clear=Math.abs(p.y-cityJunction(p.y))>140;
      if(radio || inCity && clear && cycle>3.4 && cycle<6.8){
        const aim=radio?air.order.x:game.x+game.velocity*.18;
        const warning=radio ? .78 : 1.05;
        p.strike={x:aim,fromAhead:lead>0,go:t+warning,end:t+warning+2.65,radio:!!radio};
        if(radio){air.answerX=aim;air.order=null;air.answered=t;}
      }
    }
    const strike=p.strike,active=strike && t>=strike.go;
    const targetLead=p.federal?(active?(strike.fromAhead?-58:58):(p.unit===3?-71:89)):
      inCity?(p.unit===1?-145:-230):singleFile?-57:68;
    const flank=lane.reduce((best,l)=>Math.abs(l.x-game.x)>Math.abs(best.x-game.x)?l:best).x;
    if(p.passX==null)p.passX=p.federal?lane.reduce((a,b)=>Math.abs(a.x-p.x)<Math.abs(b.x-p.x)?a:b).x:flank;
    let aim=strike?strike.x:p.federal?p.passX:flank;
    if(!p.federal && !inCity && lead>53 && cycle<3)aim=game.x+game.velocity*.16;
    if(pullOff)aim=p.west?next.left+16:next.right-16;
    let speed=pullOff?Math.max(29,game.forwardSpeed-(d-desertStart)*.095):
      game.forwardSpeed+Math.max(-55,Math.min(p.federal?89:65,(targetLead-lead)*1.25));
    p.brake=null;
    if(!strike && !pullOff && lead<0 && lead> -120 && targetLead>0 && Math.abs(p.x-game.x)<32){
      if(lane.length>1){p.passX=flank;aim=flank;}
      speed=Math.min(speed,game.forwardSpeed+Math.max(-48,(-58-lead)*1.15));
    }
    // Check the full time that the van occupies either crossing lane.
    // Commit once the front bumper enters, otherwise brake behind the line.
    const junctionAhead=junctions.find(y=>y-p.y>=50 && y-p.y<520);
    let stopDistance=Infinity;
    if(junctionAhead && !pullOff){
      const dist=junctionAhead-p.y,stopLine=dist-91;
      const rows=game.crossings.filter(v=>v.junction===junctionAhead);
      if(rows.length){
        aim=p.entryLane??lane.reduce((a,b)=>Math.abs(a.x-p.x)<Math.abs(b.x-p.x)?a:b).x;
        p.entryLane=aim;
        const pace=Math.max(1,p.speed),accel=91;
        const eta=meters=>2*Math.max(0,meters)/(pace+Math.sqrt(pace*pace+2*accel*Math.max(0,meters)));
        const conflict=rows.some(v=>{
          const near=eta(v.y-p.y-41),far=Math.max(near+.4,(v.y-p.y+41)/Math.max(pace,115));
          const first=v.wreck?v.x:crossingPose(v,t+near).x;
          const last=v.wreck?v.x:crossingPose(v,t+far).x;
          return aim>Math.min(first,last)-40 && aim<Math.max(first,last)+40;
        });
        if(conflict && stopLine>=-4){
          stopDistance=Math.max(0,stopLine);
          speed=Math.min(speed,Math.sqrt(2*150*stopDistance));p.brake=true;
        }
      }
    }else p.entryLane=null;
    for(const v of others){
      if(v===p || Math.abs(v.y-p.y)>285)continue;
      if(v.arrival!==undefined && !v.wreck)continue;
      const gap=v.y-p.y,closing=p.speed-(v.vy||0);
      if(closing<=6 || gap<1 || gap>52+closing*.95)continue;
      const eta=Math.min(.95,Math.max(0,(gap-34)/closing));
      const vx=v.x+(v.vx||0)*eta;
      const predicted=p.x+(aim-p.x)*Math.min(1,eta*1.9);
      if(Math.abs(vx-predicted)>31 && Math.abs(vx-p.x)>26)continue;
      const free=lane.filter(l=>Math.abs(vx-l.x)>38 && others.every(o=>o===p || o===v ||
        Math.abs(o.x+(o.vx||0)*eta-l.x)>29 || Math.abs(o.y+(o.vy||0)*eta-(p.y+p.speed*eta))>55));
      if(v.unit && !v.wreck && Math.abs(v.x-p.x)<35 && gap<75+closing*1.25) {
        speed=Math.min(speed,Math.max(0,v.vy+(gap-76)*1.12));p.brake=true;
      } else if(free.length && gap>64)aim=free.reduce((a,b)=>Math.abs(a.x-p.x)<Math.abs(b.x-p.x)?a:b).x;
      else {speed=Math.min(speed,Math.max(12,(v.vy||0)+(gap-43)*1.8));p.brake=true;}
    }
    const bound=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
    // Finish overtaking before returning across the cart's lane. In a
    // tightening turn the rear axle needs clearance, too.
    if(!strike && !pullOff && Math.abs(lead)<61 && Math.abs(p.x-game.x)>20){
      const side=Math.sign(p.x-game.x),clearX=game.x+side*33;
      if((aim-clearX)*side<0)aim=clearX;
    }
    aim=strike && openCentre?bound(aim,ahead[0].left+16,ahead[1].right-16):bound(aim,next.left+16,next.right-16);
    if(p.bikeBrakeUntil>t){speed=Math.min(speed,p.speed-15);p.brake=true;}
    p.speed+=bound(speed-p.speed,-215*dt,93*dt);
    const desired=bound((aim-p.x)*2.8,-93,93);
    // Yield through the whole lane change, including to a partner in the
    // blind spot. A following vehicle keeps enough room to brake to rest.
    let steer=desired;
    for(const v of inCity?others:[]){
      if(v===p || v.arrival!==undefined && !v.wreck)continue;
      const gap=v.y-p.y,dx=v.x-p.x;
      if(Math.abs(gap)<63 && Math.abs(dx)<52 && dx*steer>0)steer=0;
      if(gap<=0 || gap>300 || Math.abs(dx)>34)continue;
      const limit=Math.sqrt(Math.max(0,(Math.max(0,v.vy||0))**2+2*158*Math.max(0,gap-68)));
      if(p.speed>limit){p.speed=Math.max(limit,p.speed-230*dt);p.brake=true;}
    }
    if(dt>0)p.speed=Math.min(p.speed,stopDistance/dt);
    p.vx+=bound(steer-p.vx,-208*dt,208*dt);
    p.x+=p.vx*dt;p.vy=p.speed;p.y+=p.vy*dt;
    p.angle=Math.atan2(p.vx,Math.max(22,p.speed))*.83;
    // Allow for both axles around the inside of a bend.
    const actual=roads(p.y),path=actual.find(r=>r.id===road.id)||actual[p.west?0:1];
    const half=bodyRadius(p,1,0)+2;
    const edgeX=openCentre?bound(p.x,actual[0].left+half,actual[1].right-half):bound(p.x,path.left+half,path.right-half);
    if(edgeX!==p.x){p.x=edgeX;p.vx=bound(p.vx,-42,42);}
    p.homeX=p.x;p.phase=pullOff?'withdraw':active?'intercept':strike?'warning':'pursuit';
    p.lights=!pullOff || p.speed>game.forwardSpeed-30;
    for(const v of others){
      if(v===p || p.wreck || !collideVehicles(p,v))continue;
      p.lights=false;p.phase='wreck';if(v.unit){v.lights=false;v.phase='wreck';}break;
    }
  }
  function cityResponse(dt) {
    const d=game.distance;
    if(d<cityStart-2100 && !game.air)return;
    for(let slot=0;slot<2;slot++){
      if(slot && d<cityStart-1150)continue;
      let van=game.feds.find(v=>v.unit===3+slot);
      if(van && ((van.wreck && d-van.y>720) || d>=desertStart && d-van.y>760)){
        game.feds.splice(game.feds.indexOf(van),1);van=null;
      }
      if(van || d>=desertStart)continue;
      const y=d-350-slot*105,west=game.x<-134,lanes=roads(y)[west?0:1].lanes;
      const vehicles=[...game.traffic,...game.feds,...game.crossings,game.patrol,game.backup].filter(Boolean);
      const choices=lanes.filter(l=>vehicles.every(v=>{
        if(Math.abs(v.x-l.x)>42 && Math.abs(v.x+(v.vx||0)*.7-l.x)>42)return true;
        const now=v.y-y,later=now+((v.vy||0)-game.forwardSpeed)*.85;
        return Math.min(now,later)>90 || Math.max(now,later)<-77;
      }));
      if(!choices.length)continue;
      const x=choices.sort((a,b)=>(slot?1:-1)*(Math.abs(a.x-game.x)-Math.abs(b.x-game.x)))[0].x;
      game.feds.push({id:'pursuit-van-'+slot,unit:3+slot,federal:true,model:2,color:'#3d494d',lane:slot,
        facing:'up',west,x,y,vx:0,vy:game.forwardSpeed,speed:game.forwardSpeed,angle:0,lights:true,
        trigger:game.elapsed,encounterTime:game.elapsed,phase:'pursuit'});
    }
    const fleet=[...game.traffic,...game.crossings,...game.feds,game.patrol,game.backup].filter(Boolean);
    for(const v of game.feds){
      if(!v.wreck && !v.strike && d<cityStart-2100 && !game.onService && followAcross(v,null,dt))continue;
      driveDistrict(v,dt,fleet);
    }
  }
  function movePatrol(dt) {
    const d=game.distance,station=12180,time=game.elapsed;
    if(d>=cityStart-2100) {
      const fleet=[...game.traffic,...game.crossings,...game.feds,game.patrol,game.backup].filter(Boolean);
      for(const key of ['patrol','backup']){
        const p=game[key];if(!p)continue;
        driveDistrict(p,dt,fleet);
        if(d-p.y>760 && (p.wreck || d>=desertStart))game[key]=null;
      }
      cityResponse(dt);return;
    }
    if(d<station-650) return;
    if(game.air)cityResponse(dt);
    if(!game.patrol) {
      const west=game.x<-142,shoulder=west?-366:98;
      game.patrol={id:'highway-patrol',unit:1,brakesDodged:0,phase:'parked',x:shoulder,y:station,west,
        homeX:west?-298:30,attempts:0,nextTry:0,readyAt:0,
        color:'#35424c',model:0,facing:'up',speed:0,vy:0,vx:0,angle:0,lights:false};
    }
    const p=game.patrol;
    if(p.phase==='parked') {
      if(d<p.y+12) return;
      p.phase='pursuit';p.lights=true;p.trigger=time;
    }
    for(const unit of [p,game.backup]){
      if(!unit)continue;
      const partner=unit===p?game.backup:p;
      if(unit.y>13700 && unit.y<serviceStart-240 && !unit.wreck && (unit.x>69 || unit.x< -337)) {
        // A missed passing window cannot keep a cruiser on a disappearing shoulder.
        unit.plan=null;unit.avoid=null;
        const x=unit.x,aim=unit.west?-324:56;
        paceCart(unit,dt,-74,55);
        unit.x+=Math.max(-45*dt,Math.min(45*dt,(aim-x)*2));
        unit.vx=dt?(unit.x-x)/dt:0;unit.angle=Math.atan2(unit.vx,Math.max(1,unit.speed));
        unit.homeX=unit.x;
      } else if(unit.y>serviceStart-240 && unit.y<serviceEnd+100 && !unit.wreck && !unit.west) {
        driveDistrict(unit,dt,partner?[...game.traffic,partner]:game.traffic);
      } else {
        if(unit.y>=serviceEnd+100)unit.service=null;
        moveUnit(unit,partner,dt);
      }
    }
  }
  function pursueLead(p,dt) {
    const d=game.distance,time=game.elapsed;
    if(followAcross(p,null,dt)) return;
    const heat=smooth((time-p.trigger)/85);
    const road=freeway[p.west?0:1],lead=p.y-d;
    const trail=blend(-77,-58,heat),ahead=p.attempts===0?82:blend(105,77,heat);
    const onExit=game.x>road.right+8 || game.x<road.left-8;
    const onShoulder=p.attempts===0 && Math.abs(p.x-(p.west?-366:98))<1;
    const blockedPass=!onShoulder && lead<0 && Math.abs(p.x-game.x)<28;
    if(!p.plan && time>=p.nextTry) {
      p.nextTry=time+.25;
      const join=onShoulder && p.y>13500 && lead>60;
      const shift=join || blockedPass && lead<trail+3 && time>=p.readyAt;
      if(shift || !onExit && lead>ahead-12 && time>=p.readyAt) {
        const mid=(road.left+road.right)/2;
        const alternate=p.homeX>mid?mid-52:mid+52;
        const passX=join && Math.abs(p.homeX-game.x)>30?p.homeX:alternate;
        const aim=shift?passX:Math.max(road.left+16,Math.min(road.right-16,game.x+game.velocity*blend(.18,.36,heat)));
        const cross=Math.max(1.15,Math.abs(aim-p.x)/blend(59,74,heat));
        const home=Math.abs(aim-p.homeX)<30?alternate:p.homeX;
        const returnTime=Math.max(1.2,Math.abs(home-aim)/62);
        const brake=blend(3.0,2.55,heat);
        const plan={start:time,startX:p.x,aim,lead,trail,entrySpeed:p.speed-game.forwardSpeed,
          shift,cross,brake,home,returnTime,duration:shift?cross:cross+brake+returnTime};
        if(clearPatrolPath(plan,road)) {
          p.plan=plan;p.aim=aim;
          if(!shift) p.attempts++;
        }
      }
    }
    if(p.plan) {
      if(advancePlan(p,dt)) {
        if(!p.plan.shift) p.brakesDodged++;
        p.homeX=p.plan.shift?p.plan.aim:p.plan.home;
        p.readyAt=time+(p.plan.shift?0:blend(4.2,1.15,heat));
        p.plan=null;p.phase='pursuit';
      }
    } else {
      // Fall back into the mirrors, then close under power. Hold position
      // behind the cart if it occupies the cruiser's passing line.
      const target=onExit || time<p.readyAt || blockedPass?trail:ahead;
      const surplus=Math.max(-55,Math.min(blend(55,73,heat),(target-lead)*1.15));
      const delta=game.forwardSpeed+surplus-p.speed;
      p.speed+=Math.max(-98*dt,Math.min((82+heat*16)*dt,delta));
      p.y+=p.speed*dt;p.vy=p.speed;p.vx=0;
    }
    p.angle=Math.atan2(p.vx,Math.max(1,p.vy));
  }

  function moveAir(dt) {
    if(game.distance>=desertStart+700) {
      if(game.air) {
        const a=game.air;a.beamLead-=118*dt;a.lead-=118*dt;a.beamX+=42*dt;a.x+=42*dt;
        a.fade=Math.max(0,(a.fade??1)-dt*.32);a.exposure=0;if(!a.fade)game.air=null;
      }
      return;
    }
    if(!game.air && game.distance<cityStart-2300 && (!game.backup || game.elapsed-game.backup.trigger<14))return;
    const t=game.elapsed,mid=game.x<-134?-246:-22;
    if(!game.air) game.air={start:t,x:mid+175,beamX:mid+92,exposure:0,
      nextConvoy:t+45,convoys:0,rowsLeft:0,gap:0,taggedAt:-Infinity};
    const a=game.air,age=t-a.start,heat=1-Math.exp(-age/90);
    const approach=smooth(age/3.6),orbit=Math.sin(age*.49);
    a.x=blend(mid+175,mid+orbit*85,approach);
    a.lead=blend(-330,76+20*Math.cos(age*.66),approach);
    const sweeping=Math.sin(age*(.85+.001*Math.min(age,180)));
    const searching=t-a.taggedAt>7;
    const aim=game.x+(searching && a.exposure>.05?4:44)*sweeping;
    const speed=29+heat*17;
    a.beamX+=Math.max(-speed*dt,Math.min(speed*dt,(aim-a.beamX)*dt*2.5));
    a.beamLead=blend(-260,10*Math.cos(age*.77),approach);
    const lit=searching && approach===1 && Math.hypot((a.beamX-game.x)/22,a.beamLead/29)<1;
    a.exposure=Math.max(0,a.exposure+(lit?1:-2)*dt);
    if(a.exposure>=1.45 && game.distance<desertStart) {
      a.taggedAt=t;a.order={x:game.x,time:t};a.exposure=0;
    }
  }

  function crossingPose(v,time){
    const age=time-v.release,roll=1.15;
    const u=Math.max(0,Math.min(1,age/roll));
    // Approach the queue, coast to a stop, and pull away on the green.
    const before=Math.min(0,time-v.stopTime),approach=Math.min(1,-before/1.4);
    const incoming=before< -1.4?before+.7:-.7*approach*approach;
    const travel=age<=0?incoming:age<roll?.5*roll*u*u:age-roll*.5;
    return {x:v.line+v.cruise*travel,vx:v.cruise*(age<=0?approach:u)};
  }
  function moveCrossings() {
    const d=game.distance,t=game.elapsed;
    for(const y of junctions) {
      if(y<d-180 || y>d+1200 || game.lastJunction>=y)continue;
      game.lastJunction=y;
      const arrival=timeAtDistance(y),phase=signalPhase(y,arrival),bits=riderRoll(y);
      const green=arrival-phase+13;
      for(let row=0;row<2;row++){
        const sign=row?-1:1,cruise=sign*(76+(bits>>>(row*5))%14);
        const count=2;
        for(let n=0;n<count;n++){
          const line=(row?12:-280)-sign*n*58;
          const release=green+.27+row*.34+n*.68;
          const v={id:'cross-'+y+'-'+row+'-'+n,junction:y,line,release,stopTime:Math.min(arrival-2.8,green-.9),
            cruise,arrival,y:y+(row?18:-18),vy:0,speed:0,angle:sign*Math.PI/2,
            facing:'up',color:colors[(bits%6+n+row*3)%6],model:(n+row)%3};
          Object.assign(v,crossingPose(v,t));game.crossings.push(v);
        }
      }
    }
    for(const v of game.crossings){
      if(v.wreck)slideWreck(v,t);else Object.assign(v,crossingPose(v,t));
      v.brake=!v.wreck && t>=v.stopTime && t<v.release;
    }
    game.crossings=game.crossings.filter(v=>v.y>d-480);
  }
  function movePedestrians(){
    const d=game.distance,t=game.elapsed;
    if(d<cityStart-180 || d>=desertStart){game.pedestrians.length=0;return;}
    const first=Math.max(0,Math.floor((d-cityStart-520)/560));
    for(let i=first;i<=first+5;i++){
      const baseY=cityStart+300+i*560;
      if(baseY<d-360 || baseY>d+820 || game.pedestrians.some(p=>p.index===i))continue;
      const road=roads(baseY),side=i%2?1:-1;
      const edge=side<0?road[0].left:road.at(-1).right;
      const pace=side<0?1:-1,speed=9+(riderRoll(i+293)%7);
      const person={id:'walker-'+i,index:i,side,x:edge+side*10,baseX:edge+side*10,baseY,
        y:baseY,pace,speed,arrival:timeAtDistance(baseY),phase:(riderRoll(i+771)%628)*.01,
        coat:i%4===0?'#75836f':i%4===1?'#a56e55':i%4===2?'#687985':'#a38a68',
        trousers:i%3===0?'#333f46':'#41454a',bag:i%5===2,angle:0};
      game.pedestrians.push(person);
    }
    for(const p of game.pedestrians){
      const age=t-p.arrival;
      p.x=p.baseX+Math.sin(age*1.05+p.phase)*1.15;
      p.y=p.baseY+p.pace*p.speed*age;
      p.angle=Math.sin(age*1.05+p.phase)*.035;
    }
    game.pedestrians=game.pedestrians.filter(p=>p.y>=d-360 && p.y<=d+820);
  }
  function pedestrianContact(){
    const cart={x:game.x,y:game.distance,angle:game.turn,halfWidth:7,halfLength:9.5};
    for(const p of game.pedestrians){
      if(Math.abs(p.x-game.x)>18 || Math.abs(p.y-game.distance)>22)continue;
      const body={x:p.x,y:p.y,angle:p.angle,halfWidth:3,halfLength:4.5};
      const hit=contactAxis(cart,body,true);if(!hit)continue;
      const side=Math.sign(game.x-p.x)||p.side,force=Math.hypot(game.velocity,game.forwardSpeed);
      game.pedestrianHit={id:p.id,x:p.x,y:p.y,time:game.elapsed,side,vx:game.velocity,vy:game.forwardSpeed,spin:side*(1.8+force/130)};
      p.fall=game.pedestrianHit;
      game.impact={kind:'pedestrian',vehicle:null,vehicleId:p.id,side:side<0?'left':'right',x:p.x,y:p.y,force,detached:false,
        vx:game.velocity,vy:game.forwardSpeed,carX:null,carY:null};
      game.crashReason='pedestrian';game.state='crash';return true;
    }
    return false;
  }
  // The playback clock is relative to the moving cart. Renderers and contact
  // tests read the same moving strips, including the opening between them.
  function strikePoint(a,p,pass=0){
    const side=(a.target<a.centre?-1:1)*(pass?-1:1);
    const aim=pass?2*a.centre-a.target:a.target;
    const u=Math.max(0,Math.min(1,p)),rake=a.kind===0;
    const crossing=146/234;
    const bend=rake?17*(Math.sin(Math.PI*u)-Math.sin(Math.PI*crossing)):0;
    const x=aim+side*((rake?72:86)*(u-crossing)+bend);
    const lead=146-234*u;
    return {x:Math.min(a.right-9,Math.max(a.left+9,x)),lead,
      angle:Math.atan2(side*(rake?72+17*Math.PI*Math.cos(Math.PI*u):86),234)};
  }
  function faultLead(a,p,x){
    // This break stays at the same place in the pavement as the cart passes.
    // The second bank breaks on a different diagonal.
    return a.speed*a.travel*(.625-p)+(x-a.centre)*(a.kind===1?.13:-.11)+3*Math.sin(x*.075);
  }
  function playbackShapes(a,time){
    const out=[];
    const echo=a.kind===0 || a.kind===2;
    const count=a.kind<2?1:2;
    for(let pass=0;pass<count;pass++){
      if(a.impacts?.[pass])continue;
      const p=(time-a.warn-pass*a.delay)/a.travel;
      if(p<0 || p>1)continue;
      if(echo){
        const pose=strikePoint(a,p,pass);
        out.push({...pose,pass,p,halfWidth:8,halfLength:12});
      }else{
        const spans=a.cuts[pass];
        for(const [left,right] of spans){
          for(let lo=left;lo<right;lo+=12){
            const hi=Math.min(lo+12,right),x=(lo+hi)/2;
            out.push({x,lead:faultLead(a,p,x),angle:0,halfWidth:(hi-lo)/2,halfLength:2.5,pass,p});
          }
        }
      }
    }
    return out;
  }
  function moveCreature(dt){
    if(!game.creature)game.creature={age:0,count:0,clock:0,samples:[],attack:null};
    const b=game.creature;
    b.age+=dt;b.clock+=dt;
    if(!b.attack){
      if(!b.samples.length || b.clock-b.samples.at(-1).time>=1/20){
        b.samples.push({time:b.clock,x:game.x,turn:game.turn,road:game.distance,score:game.score});
      }
      const heat=1-Math.exp(-b.count/8);
      if(b.clock<1.95-.72*heat)return;
      const road=roads(game.distance),left=road[0].left-8,right=road.at(-1).right+8;
      const centre=(left+right)/2;
      // After introducing all four, shuffle pairs without back-to-back repeats.
      const kind=b.count<4?b.count:(b.lastKind+1+riderRoll(b.count+game.seed)%3)%4;
      const side=game.x<centre?-1:1;
      const gap=Math.min(right-47,Math.max(left+47,game.x-side*(42+8*heat)));
      const nextGap=Math.min(right-46,Math.max(left+46,gap+side*34));
      const split=(x)=>[[left,x-(40-6*heat)],[x+(40-6*heat),right]];
      const cuts=kind===1?[side<0?[[left,Math.max(centre-14,game.x+24)]]:[[Math.min(centre+14,game.x-24),right]]]:
        [split(gap),split(nextGap)];
      b.attack={kind,tape:b.samples,centre,left,right,cuts,target:game.x,speed:game.forwardSpeed,
        warn:1.1-.23*heat,travel:1.48-.26*heat,delay:kind===2?.62:.86};
      // Fixed pavement origins make each lifted piece read as part of one
      // impact instead of debris appearing from nowhere.
      if(kind===0 || kind===2) b.attack.sources=[0,1].map(pass=>{const q=strikePoint(b.attack,0,pass);return {
        x:q.x,y:game.distance+b.attack.speed*(b.attack.warn+pass*b.attack.delay)+q.lead
      };});
      else b.attack.sources=b.attack.cuts.map((spans,pass)=>spans.map(([lo,hi],i)=>{
        const x=spans.length===1?(side<0?hi:lo):(i===0?hi:lo);
        return {x,y:game.distance+b.attack.speed*(b.attack.warn+pass*b.attack.delay)+faultLead(b.attack,0,x)};
      }));
      b.lastKind=kind;b.samples=[];b.count++;b.clock=0;
      return;
    }
    const a=b.attack;
    const cart={x:game.x,y:game.distance,angle:game.turn,halfWidth:7,halfLength:9.5};
    for(const shape of playbackShapes(a,b.clock)){
      const body={...shape,y:game.distance+shape.lead};
      if(contactAxis(cart,body,true)){game.state='crash';game.crashReason='erased';return;}
      for(const v of game.traffic){
        if(Math.abs(v.y-body.y)>40 || !contactAxis(v,body,true))continue;
        const side=v.x<body.x?-1:1;
        if(!v.wreck)wreck(v,v.x-side*5,v.y+9,(v.vx||0)*.35+side*17,v.vy*.65,side*.68,47);
        if(a.kind%2===0){
          if(!a.impacts)a.impacts=[];
          a.impacts[shape.pass]={time:b.clock,x:body.x,y:body.y,side};
          break;
        }
      }
    }
    if(b.clock>a.warn+a.travel+(a.kind>=2?a.delay:0)+.14){
      b.attack=null;b.clock=0;
    }
  }
  function moveDesert(dt) {
    const d=game.distance,t=game.elapsed;
    const first=desertStart+950,spacing=535;
    const next=Math.floor((d+730-first)/spacing);
    if(next>=0 && next!==game.lastWeed) {
      game.lastWeed=next;
      const y=first+spacing*next,arrival=timeAtDistance(y),bits=riderRoll(next+1408);
      const count=next%4===3?1:2;
      for(let side=0;side<count;side++){
        const gust=riderRoll(next*2+side+991);
        game.weeds.push({y:y+side*(35+gust%47),arrival,
          at:(side?-75:-205)+(bits>>>(side*8))%52-26,
          vx:(next%3===1?-1:1)*(44+gust%34),spin:(gust%53)*.16,hit:null});
      }
    }
    game.weeds=game.weeds.filter(w=>w.y>d-420);
    for(const w of game.weeds) {
      const windTime=t-w.arrival;
      w.x=w.at+w.vx*windTime+2.8*(Math.sin(windTime*2.4+w.spin)-Math.sin(w.spin));
      if(w.hit===null && Math.hypot((game.x-w.x)/13,(d-w.y)/16)<1) {
        w.hit=t;w.hitX=w.x;game.snagUntil=t+.48;game.velocity+=Math.sign(w.vx)*22;
      }
    }
    if(d<ufoStart)return;
    if(d>=creatureStart){game.ufo=null;moveCreature(dt);return;}
    if(!game.ufo)game.ufo={age:0,cycle:0,pass:0,aim:game.x,x:game.x-540,lead:450,
      approachX:game.x-540,entry:0,exposure:0,beam:false,locked:false};
    const u=game.ufo;
    const extinguishAt=creatureStart-900,leaveAt=creatureStart-730;
    if(d>=extinguishAt){
      // Shut down the same pass that was visible on the previous tick. Its
      // last light remains on its target while the craft eases out of hover.
      if(!u.shutdown){
        u.shutdown={beam:u.beam,locked:u.locked,warning:u.warning||0,level:u.recovering?0:1,
          x:u.x,lead:u.lead,vx:u.vx||0,vy:u.vy||0,time:t};
      }
      const last=u.shutdown,coast=(1-Math.exp(-3.2*(t-last.time)))/3.2;
      u.age+=dt;u.lightDecay=1-smooth((d-extinguishAt)/(leaveAt-extinguishAt));
      u.departure=Math.max(0,(d-leaveAt)/(creatureStart-leaveAt));
      const travel=u.departure*u.departure;
      u.x=last.x+last.vx*coast+430*travel;u.lead=last.lead+last.vy*coast+355*travel;
      u.beam=false;u.locked=false;u.warning=0;u.exposure=0;return;
    }
    if(d<ufoStart+940){
      u.entry=smooth((d-ufoStart)/940);
      u.x=blend(u.approachX,game.x,u.entry);
      u.lead=blend(390,112,u.entry)-78*Math.sin(Math.PI*u.entry);
      u.aim=game.x;return;
    }
    if(u.entry===0){u.x=game.x;u.lead=112;}
    u.entry=1;
    u.age+=dt;u.cycle+=dt;
    const heat=.48+.52*(1-Math.exp(-u.pass/4));
    // The first pass teaches the lock. Later salvos alternate a stationary
    // column, a lateral sweep and a faster reacquisition between sweeps.
    const sweep=u.pass%3===1,quick=u.pass>1 && u.pass%3===2;
    const track=u.pass===0?1.48:quick?.60:1.24-.42*heat;
    const warning=.86-.21*heat,fire=track+warning,duration=sweep?1.72:1.18+.24*heat;
    const activeAge=u.cycle-fire;
    u.radius=18+6*heat;
    if(!u.locked){
      const predicted=game.x+game.velocity*(quick?.22:.32);
      const road=roads(d),low=road[0].left-shoulderWidth(d,true),high=road[1].right+shoulderWidth(d,false);
      const target=Math.max(low,Math.min(high,predicted));
      u.aim+=(target-u.aim)*(1-Math.exp(-dt*(3.8+heat)));
      if(u.cycle>=track){
        u.locked=true;u.origin=u.aim;
        const direction=game.velocity>18?1:game.velocity< -18?-1:u.aim< -134?1:-1;
        u.end=sweep?Math.max(low,Math.min(high,u.origin+direction*(66+38*heat))):u.origin;
      }
    }
    u.beam=activeAge>=0 && activeAge<duration;
    u.recovering=activeAge>=duration;
    u.warning=u.locked && activeAge<0?1+activeAge/warning:0;
    if(u.locked)u.aim=blend(u.origin,u.end,smooth(activeAge/duration));
    const previousX=u.x,previousLead=u.lead;
    const altitude=105+12*Math.sin(u.age*.79)+7*Math.exp(-u.age);
    u.lead+=(altitude-u.lead)*(1-Math.exp(-3*dt));
    const desired=u.aim+25*Math.sin(u.age*.93);
    u.x+=(desired-u.x)*(1-Math.exp(-dt*2.6));
    u.vx=(u.x-previousX)/dt;u.vy=(u.lead-previousLead)/dt;
    u.exposure=Math.max(0,u.exposure+(u.beam && Math.abs(game.x-u.aim)<u.radius?1:-2.3)*dt);
    u.captureTime=.46-.16*heat;
    if(u.exposure>=u.captureTime){game.state='crash';game.crashReason='abducted';}
    if(activeAge>=duration+.48-.16*heat){u.pass++;u.cycle=0;u.locked=false;u.beam=false;u.exposure=0;}
  }
  function advance(dt,direction) {
    game.elapsed+=dt;
    const t=game.elapsed,roadTime=t-openingTime;
    game.distance=distanceAt(t);
    // Even on a tall phone, clear a spill only after its furthest shard is
    // beyond the trailing edge. A restart clears the entire run in placeCart.
    const passed=game.distance-Math.max(600,(game.viewHeight||0)*.3+160);
    for(let i=game.debris.length-1;i>=0;i--) if(game.debris[i].y<passed) game.debris.splice(i,1);
    game.distanceMetres=Math.floor(game.distance/10);
    game.score=game.distanceMetres-Math.floor(game.startDistance/10);
    game.forwardSpeed=roadTime<0?initialSpeed+(lotCruise-initialSpeed)*Math.min(1,t/accelerationTime):
      lotCruise+roadGain*Math.min(1,roadTime/roadRampTime)+
      freewayGain*Math.min(1,Math.max(0,(roadTime-freewayTime)/freewayRampTime));
    game.phase=game.distance<exitStart?'lot':game.distance<roadStart?'exit':'road';
    moveTraffic(t); trafficReactions(); moveDepartures(t);
    if(game.distance>=cityStart-200 && game.distance<desertStart){moveCrossings();movePedestrians();}
    movePatrol(dt);
    if(game.distance>=roadStart)streetContacts();
    const desired=(game.snagUntil>t?96:132)*direction+17+6*Math.sin(t*9);
    game.velocity+=(desired-game.velocity)*(direction===0?2.8:2.15)*dt;
    game.x+=game.velocity*dt;
    moveAir(dt);
    game.turn=blend(Math.atan2(game.velocity,game.forwardSpeed),game.velocity/250,smooth(t/1.2));
    if(!game.spilledOrange && t>=.24) {
      const ca=Math.cos(game.turn),sa=Math.sin(game.turn);
      game.spilledOrange={x:game.x+3*ca-11*sa,y:game.distance-3*sa-11*ca,time:t,vx:game.velocity*.32};
    }
    if (game.distance>=forkStart+12 && !game.route) game.route=game.x<-78?'market':'river';
    let pan=132-44*smooth(game.distance/160)-208*smooth((game.distance-2070)/475);
    if (game.distance>=forkStart) {
      const paths=roads(game.distance);
      const route=game.route|| (game.x>=-78?'river':'market');
      const occupied=paths.find(r=>game.x>=r.left && game.x<=r.right);
      const branch=occupied || paths.find(r=>r.id===route) || paths.find(r=>r.id==='northbound');
      game.onService=branch.id==='service';
      let center=(branch.left+branch.right)/2;
      if (route==='market' && game.distance>=freewayStart && game.distance<freewayEnd) {
        center=blend(-180,center,smooth((game.distance-freewayStart)/460));
      } else if (game.distance>=freewayEnd) {
        // The entrance island tapers out beneath the cart. Ease from the
        // approach into the joined roadway instead of jumping half a carriageway.
        center=blend(route==='river'?30:-74,center,smooth((game.distance-freewayEnd)/460));
      }
      pan=blend(-120,center,smooth((game.distance-forkStart)/280));
      const follow=.73*smooth((game.distance-freewayStart)/(freewayEnd-freewayStart));
      pan=branch.id==='southbound' || game.onService ? game.x : blend(pan,game.x,follow);
      if(game.distance>=freewayEnd && !game.onService) {
        const nearMedian=1-smooth(Math.abs(game.x+134)/62);
        pan=blend(pan,game.x,nearMedian);
      }
    }
    if(game.patrol?.phase==='parked') {
      const reveal=smooth((game.distance-11650)/300);
      pan=blend(pan,(game.x+game.patrol.x)*.5,reveal);
    }
    const targetCameraX=Math.max(game.x-88,Math.min(game.x+88,pan));
    game.cameraX+= (targetCameraX-game.cameraX)*Math.min(1,dt*8);
    const median=medianContact(game.x,game.distance,game.turn);
    moveRiders(dt);
    if(median){contact('curb',null,0,0,median);return;}
    const wall=staticContact({x:game.x,y:game.distance,angle:game.turn,halfWidth:7,halfLength:9.5});
    if(wall){contact('building',null,0,0,wall);return;}
    const post=postContact();
    if(post){contact('curb',null,0,0,post);return;}
    if(riverWall(game.distance)) {
      const edge=roads(game.distance).at(-1).right+shoulderWidth(game.distance,false)-2;
      const extent=7*Math.abs(Math.cos(game.turn))+10.5*Math.abs(Math.sin(game.turn));
      if(game.x+extent>=edge){contact('curb',null,0,0,{x:edge,y:game.distance,nx:-1,ny:0});return;}
    }
    if (game.distance<=lotEnd) {
      for (const car of game.parked) { checkCar(car,'parked'); if (game.state==='crash') return; }
    }
    checkCar(game.dinerCar,'parked');if(game.state==='crash')return;
    for (const car of game.lotTraffic) { checkCar(car,'lotTraffic'); if (game.state==='crash') return; }
    for (const car of game.traffic) { checkCar(car,'traffic'); if (game.state==='crash') return; }
    if(game.patrol) {
      checkCar(game.patrol,'traffic'); if(game.state==='crash') return;
    }
    if(game.backup) {checkCar(game.backup,'traffic'); if(game.state==='crash') return;}
    for(const van of game.feds){checkCar(van,'traffic');if(game.state==='crash')return;}
    if(game.distance>=cityStart-200 && game.distance<desertStart) {
      for(const v of game.crossings){checkCar(v,'traffic');if(game.state==='crash')return;}
      if(pedestrianContact())return;
    }
    if(game.distance>=desertStart)moveDesert(dt);
    if(game.state!=='run')return;
    if(terrainAt(game.x,game.distance)==='grass') {rollOff();return;}
    settlePasses(game.lotTraffic);
    settlePasses(game.traffic);
    game.score=game.distanceMetres-Math.floor(game.startDistance/10);
  }
  function step(dt,direction) {
    if (game.state!=='run' || !Number.isFinite(dt) || dt<=0) return;
    const n=Math.ceil(dt*120);
    const input=Math.max(-1,Math.min(1,direction||0));
    for(let i=0;i<n&&game.state==='run';i++) advance(dt/n,input);
  }
  reset();
  return game;
})();
