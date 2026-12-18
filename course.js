// World y increases toward the top of the screen. Distances and car footprints
// use the same native pixels as the artwork.
const Course = (() => {
  // Period factory enamel: light neutrals, subdued metallics, and a few
  // saturated finishes that still sit naturally against the road palette.
  const colors = [
    '#ccc8af', '#a6afac', '#5b6061', '#547d97', // ivory, silver, graphite, marine blue
    '#ad5d4d', '#854c5a', '#ae8060', '#c4a361', // oxide red, burgundy, copper, ochre
    '#798b62', '#4e807b', '#5b6786', '#8e758b'  // olive, jade, indigo, heather
  ];
  const roadLeft = -204, roadRight = -36;
  const lanes = [-183, -141, -99, -57];
  const marketLanes = [-232, -180, -128];
  const exitStart = 2180, gate = 2360, lotEnd = 2490, roadStart = 2520;
  const forkStart = 3600, forkEnd = 4080;
  const freewayStart = 9000, freewayEnd = 12000;

  // Distance stays in world pixels throughout a run, ten pixels per metre.
  // The opening and both freeway approaches retain their original length.
  let cityStart=45000, oldQuarterStart=49000, freightStart=59000, coreStart=64500;
  let desertStart=78000, ufoStart=94000, creatureStart=120000;
  // Roughly eleven seconds between intersections at full speed, leaving time
  // for a crossing to clear and the pursuing vans to get back up to speed.
  const cityOffsets=[1660,3740,6110,8460,10700,13000,15520,17800,20100,22300,24720,26960,29000,31500];
  const junctions=cityOffsets.map(offset=>cityStart+offset);
  function cityJunction(y) {
    if(!junctions.length)return Infinity;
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
    const end=game.lake?game.lake.out:game.dryLake?Infinity:desertStart-100;
    if(y>=cityStart-100 && y<end)return Math.min(y-cityStart+100,end-y);
    if(!game.legacy && y>=desertStart-100 && y<desertStart+75)return desertStart-100-y-.01;
    // Vary the spacing and length of the paved median breaks. Measuring
    // both neighbouring noses keeps markings and collisions continuous.
    const along=y-(freewayEnd+620);
    if(along<0)return along;
    const i=Math.max(0,Math.floor((along-248)/1680));
    const k=riderRoll(17031+i);
    const start=i?i*1680+k%497-248:0;
    const length=302+(k>>>11)%107;
    const here=Math.min(along-start,start+length-along);
    if(here>=-400)return here;
    const next=riderRoll(17032+i),nextStart=(i+1)*1680+next%497-248;
    return Math.max(here,Math.min(along-nextStart,nextStart+302+(next>>>11)%107-along));
  }
  // The map is a rolling itinerary. Only the next uncommitted junction and
  // the section still visible behind the cart need to exist. The odometer,
  // traffic and simulation clock stay in one continuous coordinate system.
  const routes=[
    [26,'NORTH','Millhaven',0],[81,'EAST','Port Alder',1],[37,'WEST','Stonegate',0],
    [95,'NORTH','Eastbank',1],[44,'WEST','Ironwood',2],[17,'NORTH','West Ridge',2],
    [65,'EAST','Kingsport',1],[72,'WEST','High Mesa',2],[19,'NORTH','Ridgemont',0],
    [54,'EAST','Fairport',1],[28,'WEST','Ash Hollow',2],[83,'NORTH','Westfield',0]
  ].map(([id,dir,name,land])=>({id,dir,name,land}));
  const horizon=1e9;
  let roadKey,exitCount,cityDue,previousRoute,throughCount,citySalt,cityVisits;
  function firstJunction(){
    return 18100+50*Math.round((riderRoll(151)%1011)/100);
  }
  function positionCity(at,classic=false,midtown=false){
    game.midtown=midtown;
    cityStart=at;oldQuarterStart=at+(classic||midtown?4000:2480);
    freightStart=at+(classic?14000:midtown?6500:5030);coreStart=at+(classic?19500:midtown?8860:7450);
    desertStart=at+(classic?33000:midtown?17500:15200);
    // Dry Lake has a freeway approach and no urban blocks. The old full
    // city-to-desert timeline remains available in the original practice run.
    if(game.lake)oldQuarterStart=freightStart=coreStart=desertStart=at;
    ufoStart=game.legacy?94000:game.lake?desertStart+2180+riderRoll(7327)%1650:horizon*2;
    creatureStart=game.handPractice?120000:horizon*2;
    junctions.length=0;signalCycles.length=0;
    citySalt=classic?0:riderRoll(at+4927);
    walkingBlocks.clear();
    if(at<horizon && !game.lake){
      for(const offset of (classic?cityOffsets:cityOffsets.slice(0,midtown?7:6))){
        const index=junctions.length;
        const variation=classic?0:(riderRoll(at+index*151)%391)-195;
        const y=at+offset+variation;
        junctions.push(y);
        signalCycles.push({arrival:timeAtDistance(y),phase:classic?signalPhases[index]:
          (signalPhases[index]+((citySalt>>>4)%3)*7+(riderRoll(y+601)%300)*.011)%24});
      }
    }
    Object.assign(game,{cityStart,oldQuarterStart,freightStart,coreStart,desertStart,ufoStart,creatureStart});
    parcelBands.clear();
    game.courts=[];game.staffCars=[];
  }
  // The unusual turnoff is earned, never forced. Decide before the sign
  // comes into view. Leaving a chase on this ramp can only earn a future one.
  function offerLake(j,preview=false){
    const r=game.discovery;
    if(j.decision!==null || j.lake || j.city || game.dryLake || !preview &&
      (!r.earned || j.start<r.after || j.start-game.distance<1100))return;
    j.lake=true;
    j.to={id:7,dir:'WEST',name:'Dry Lake',land:2};
    j.name=j.to.name;
    if(j.through.land===2)j.through={...j.from,land:j.from.land===2?(j.key&1):1-j.from.land};
    r.after=j.start+18300+riderRoll(j.key+416)%9500;
  }
  function enterLake(desert){
    game.dryLake=true;
    game.lake={sides:0,dodges:0,leaveAt:Infinity,out:Infinity,exit:routes[7]};
    positionCity(desert);
  }
  function planJunction(start) {
    const n=exitCount++,key=roadKey=riderRoll(roadKey+Math.imul(n+1,7919));
    const from=game.motorway,city=n===cityDue;
    const choices=routes.filter(r=>r.id!==from.id && r.id!==previousRoute && r.land!==from.land &&
      !game.interchanges.some(j=>j.to.id===r.id));
    if(city)cityDue=n+3+(key>>>16)%3;
    const midtown=city && cityVisits%2===1;
    const to=city?{id:6,dir:'CITY',name:midtown?'Midtown':'Downtown',land:0}:choices[key%choices.length];
    // Staying on one interstate can still lead from the causeway into
    // the pine flats. Let both choices offer genuinely different scenery.
    const change=throughCount>=1 || (key>>>8)%100<56;
    const other=3-from.land-to.land;
    const nextLand=!change?from.land:from.land===to.land?(from.land+1+(key&1))%3:other;
    const through={...from,land:nextLand};
    const length=3820+(key>>>15)%650;
    const j={start,end:start+length,side:1,from,to,through,name:to.name,number:game.exitNumber,
      bridge:start+Math.round(length*(.43+((key>>>9)%14)*.01)),angle:((key&8)?1:-1)*(.26+((key>>>17)%32)/100),
      reach:152+(key>>>5)%43,city,midtown,decision:null,key,land:from.land};
    offerLake(j);
    game.interchanges.push(j);
    game.exitNumber+=1+(key>>>19)%4;
    return j;
  }
  function resetRoads(practice){
    game.interchanges=[];game.exits=0;game.exitNumber=7;
    roadKey=riderRoll(703);exitCount=0;cityDue=2+roadKey%2;previousRoute=0;throughCount=0;
    const d=game.distance;
    game.legacy=!!practice?.legacy || d>=78000 && !practice?.freeway && !practice?.lakeVisit;
    game.handPractice=game.legacy && d>=119000;
    game.dryLake=game.legacy;
    game.lake=null;
    cityVisits=practice?.midtown?1:practice?.cityExit?0:riderRoll(0xae34)%2;
    game.discovery={passes:0,peak:0,earned:false,after:29300+riderRoll(67793)%11800};
    game.motorway={...routes[0],land:game.route==='river'?1:0};
    if(practice?.lakeVisit){game.motorway={id:7,dir:'WEST',name:'Dry Lake',land:2};enterLake(78000);fixtureBand=null;return;}
    const cityTest=practice && !practice.freeway && d>=42800;
    positionCity(cityTest?45000:horizon,cityTest&&!practice?.midtown,cityTest&&!!practice?.midtown);
    if(!cityTest){
      if(practice?.cityExit)cityDue=0;
      const first=planJunction(d>20800?d+510:firstJunction());
      if(practice?.lakeExit)offerLake(first,true);
      if(d>first.start+460)first.decision=!!practice?.service;
    }
    fixtureBand=null;
  }
  function interchangeAt(y,pad=0){
    for(const j of game.interchanges)if(y>j.start-pad && y<j.end+pad)return j;
    return null;
  }
  function roadProgress(){
    const d=game.distance;
    if(game.lake && d>game.lake.out+960){
      game.motorway={...game.lake.exit};game.interchanges.length=0;
      game.lake=null;game.dryLake=false;game.weeds.length=0;game.lastWeed=null;
      game.discovery.earned=false;game.discovery.passes=game.discovery.peak=0;
      game.discovery.after=d+18300;
      positionCity(horizon);nextRider=d+1500;planJunction(d+2630);
    }
    if(game.dryLake)return;
    if(cityStart<horizon && d>desertStart+1350){
      positionCity(horizon);game.lastJunction=null;game.crossings.length=game.pedestrians.length=0;
      game.avenueSeen.clear();
      nextRider=d+1900;planJunction(d+2340);
    }
    if(game.interchanges.length>1 && d>game.interchanges[0].end+1600)game.interchanges.shift();
    const j=game.interchanges.at(-1);
    if(!j)return;
    if(game.discovery.earned && !j.planned)offerLake(j);
    if(j.decision===null && d>j.start+460){
      const ramp=roads(d)[2];
      j.decision=!!ramp && game.x>=ramp.left-8;
    }
    if(j.decision!==null && !j.planned){
      j.planned=true;
      if(!j.decision){
        throughCount=j.through.land===j.from.land?throughCount+1:0;
        game.motorway=j.through;
      }else{
        throughCount=0;
        previousRoute=j.from.id;
        game.exits++;
        game.motorway=j.city?routes[8]:j.to;
        game.exitNumber=2+(j.key>>>12)%58;
        roadKey=riderRoll(roadKey^0x7533a1);
        if(j.lake){enterLake(j.end+2110);return;}
        if(j.city){cityVisits++;positionCity(j.end+2450,false,j.midtown);return;}
      }
      // Long runs of open road alternate with closely spaced interchanges.
      const spacing=riderRoll(roadKey+17491);
      planJunction(j.end+1740+spacing%1850+(spacing%5===0?1170:0));
    }
  }
  function highwayX(y){
    const j=interchangeAt(y);
    if(!j){
      // The avenue follows the existing street grid. A long bend in the
      // approach and a shorter sweep past the last yard meet it tangentially.
      if(cityStart>=horizon)return 0;
      const inbound=y<cityStart;
      if(inbound && game.midtown)return 0;
      const t=inbound?(cityStart-y-80)/1700:(y-desertStart-40)/945;
      if(t<=0 || t>=1 || !inbound && game.dryLake)return 0;
      const bend=inbound?49+(citySalt>>>5)%17:24+(citySalt>>>10)%8;
      return Math.round((inbound?-1:1)*bend*Math.sin(Math.PI*t)**2*100)/100;
    }
    const t=(y-j.start)/(j.end-j.start);
    if(!j.decision){
      // A shallow bend in the through route leads into the flyover.
      // Its tangent is zero at both ends of the interchange.
      return -Math.round((24+(j.key>>>7)%44)*Math.sin(Math.PI*t)**2*100)/100;
    }
    const easeIn=smooth((t-.32)/.226);
    const bend=(24+(j.key>>>7)%44)*Math.sin(Math.PI*t)**2;
    return -Math.round((bend+348*easeIn*smooth((.795-t)/.249))*100)/100;
  }
  function serviceOffset(y) {
    const j=interchangeAt(y);
    if(!j)return 0;
    const t=(y-j.start)/(j.end-j.start);
    const peel=j.decision===false?356*smooth((t-.32)/.22)*smooth((.79-t)/.25):0;
    const arc=((j.key&512)?1:-1)*(18+(j.key>>>2)%57)*Math.sin(Math.PI*t)**2;
    return j.reach*smooth((y-j.start)/805)*smooth((j.end-y)/880)+peel+arc;
  }
  function landAt(y){
    for(const j of game.interchanges){
      if(y<j.start)return j.from.land;
      if(y<=j.end)return y>j.bridge && j.decision!==null?(j.decision?j.to:j.through).land:j.from.land;
    }
    return game.motorway.land;
  }
  // The shoreline and the rail bed turn away from the highway before
  // a connector crosses them, then the next landscape opens up.
  function landscape(y,kind){
    const j=interchangeAt(y,1250);
    if(!j)return landAt(y)===kind?1:0;
    const destination=j.decision===null?j.from:j.decision?j.to:j.through;
    const out=j.from.land===kind?1:0,into=destination.land===kind?1:0;
    return blend(out,into,smooth((y-j.bridge+710)/1420));
  }
  const initialSpeed = 104, lotCruise = 131, accelerationTime = 12;
  const rampLength = (initialSpeed + lotCruise) * accelerationTime / 2;
  const openingTime = accelerationTime + (roadStart - rampLength) / lotCruise;
  const roadRampTime = 105, roadGain = 25;
  const freewayRampTime = 55, freewayGain = 30;
  // Past the initial ramps add speed gradually, with headroom for
  // oncoming vehicles and late-game junctions on a small display.
  const longGain=72,longTime=330;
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
    {id:'southbound',left:-246,right:-142,lanes:[-220,-168].map(x=>({x,facing:'down'}))},
    {id:'northbound',left:-126,right:-22,lanes:[-100,-48].map(x=>({x,facing:'up'}))}
  ];
  let layout = buildParking();
  const game = {
    roadLeft, roadRight, exitStart, gate, lotEnd, roadStart, forkStart, forkEnd, freewayStart, freewayEnd,
    parked: layout.parked, marketBays: layout.marketBays, obstacles: [],
    dinerCar:{id:'diner-stall',x:-330,y:5691,angle:.23,color:'#8c6c5b',model:0},
    lotTraffic: [], traffic: [], roads, interchangeAt, highwayX, landscape, landAt, laybyWidth, roadsideTrees, spans, edges, routeX, driveway, crossoverClearance,apronEdge,apronMouth,
    reset, start, idle, step, walkWidth, shoulderWidth, terrainAt, riverWall, bankX, medianContact, dividerAt,
    deckAt, jointLine, wheelSurface,
    dinerLot,dinerEntry,parkPathY,trackX,canalY,lotLip,
    cityStart,oldQuarterStart,freightStart,coreStart,desertStart,ufoStart,creatureStart,strikePoint,playbackShapes,junctions,cityJunction,streetFixtures,signalColor,cityParcels,staticContact,aftermath,nextLandmark
  };
  // Positions are world coordinates, as on the actual course. The result is
  // measured from the cart's location, including starts partway through a run.
  function nextLandmark(){
    const river=game.route==='river';
    const stops=[
      [exitStart,'Market exit'],[roadStart,'Main Street'],[forkStart+12,'The fork'],
      [river?5739:5691,river?'Riverside park':"Lou's Diner"],
      [freewayStart,'Route 26'],[freewayEnd+780,'Water tower'],
      [river?15340:16260,river?'Pump house':'Freight house'],
      ...game.interchanges.map(j=>[j.start,'Exit '+j.number+' / '+j.to.name]),
      ...(game.lake?[]:[[cityStart,'City Limits'],[oldQuarterStart,'Old Quarter'],
        [freightStart,river?'River Works':'Freight District'],
        [coreStart,game.midtown?'Central Avenue':'Grand Avenue']]),
      [desertStart,game.dryLake?'Dry Lake Road':'Interstate '+game.motorway.id],
      ...(game.lake ? [[game.lake.out,'Interstate '+game.lake.exit.id]] : []),
      ...(game.legacy?[[desertStart+2790,'Wind pump'],[ufoStart,'First contact'],[creatureStart,'The hand']]:[])
    ];
    const stop=stops.find(([y])=>y>game.distance);
    const here=game.distanceMetres;
    if(stop && stop[0]/10-here<=1000)return {metres:Math.ceil(stop[0]/10),name:stop[1]};
    const km=Math.floor(here/1000)+1;
    return {metres:km*1000,name:km+' km'};
  }
  let randomState, nextEncounter, wave, safeLane, streetWaves, carNumber;
  let laneSpeeds = [];
  let cadence;
  // Different packs have their own density and running gap. Draw these
  // from a separate stream so a missed merge never retimes the next lull.
  function trafficBeat(t){
    if(!cadence || t>=cadence.end){
      const serial=(cadence?.serial||0)+1;
      const k=riderRoll(0x476b000+serial);
      const rest=2.4+(k>>>9)%25*.1;
      const busy=8+(k>>>16)%137*.1;
      const end=t+busy+rest;
      cadence={serial,restAt:end-rest,end,delay:(k%27-13)*.013};
    }
    return cadence;
  }
  let nextRider, riderNumber, nextReaction;
  let fixtureBand,fixtureRoute,nearbyPosts=[];

  function walkWidth(y,west) {
    const width=14+(west?5*forkAmount(y):0);
    return Math.round(width*(1-smooth((y-freewayStart)/500)));
  }
  function shoulderWidth(y,west) {
    if(game.lake && y>=desertStart-590)return Math.round(blend(west?24:8,9,
      smooth(Math.min(y-desertStart+590,game.lake.out+590-y)/590)));
    if(y>=cityStart && (game.dryLake || y<desertStart))return game.dryLake?Math.round(19-10*smooth((y-desertStart+1700)/2400)):Math.round(blend(19,west?24:8,smooth((y-desertStart+1000)/1000)));
    if(y>cityStart-590 && y<cityStart)return Math.round(blend(west?24:8,19,smooth((y-cityStart+590)/590)));
    if(y<freewayStart) return y<forkStart?14:walkWidth(y,west);
    const opening=smooth((y-freewayStart)/(freewayEnd-freewayStart));
    const outer=west?19+Math.round(5*opening):14+Math.round(10*opening)-Math.round(16*smooth((y-14400)/640));
    return Math.max(outer,laybyWidth(y,west));
  }
  function riverWall(y) {return y>=15040 && landscape(y,1)>.99 && y<cityStart-650;}
  // The two carriageways meet their bridge panels two pixels apart.
  function deckAt(y,coast=landscape(y,1)){
    return coast>.98 && smooth((y-14400)/640)>.45;
  }
  function jointLine(y,side){return Math.floor((y-side*2)/173);}
  function wheelSurface(){
    const y=game.distance+7;
    if(y<freewayEnd || y>=cityStart-620 && !(game.lake && y>game.lake.out+620))return null;
    const sections=roads(y),west=Math.round(sections[0].left),east=Math.round(sections.at(-1).right);
    const x=game.x;
    // A caster rides the ridged outer stripe just outside the edge line.
    const strip=Math.min(Math.abs(x-6-(west-5)),Math.abs(x-6-(east+5)))<3?-1:
      Math.min(Math.abs(x+6-(west-5)),Math.abs(x+6-(east+5)))<3?1:0;
    if(!deckAt(y))return strip?{strip}:null;
    const side=sections.findIndex(r=>x>=r.left+3 && x<r.right-3);
    return {strip,joint:side===0||side===1?jointLine(y,side):null};
  }
  // Freight runs behind the workshops and curves back alongside the
  // outer lane before the old district drops out of the rolling map.
  function trackX(y){
    const shift=roads(y).at(-1).right+22;
    const base=126-93*smooth((y-16500)/1570);
    const detour=smooth((y-cityStart+1610)/1270)*
      (game.dryLake?1:1-smooth((y-desertStart-446)/610));
    return Math.round(base+shift+430*(1-landscape(y,0))+420*detour);
  }
  function canalY(x){
    const u=x> -134?x+3:x+265;
    const bend=(citySalt&1?1:-1)*Math.min(1,Math.abs(u)/140);
    return cityStart-10+Math.round(bend*(6*Math.sin(u/85)+3*Math.sin(u/29)));
  }
  // The paint and collision code share the same surveyed pole positions.
  function outsideFreeway(y,margin){
    const back=game.lake?.out??(game.dryLake?Infinity:desertStart);
    return y>=cityStart-margin && y<back;
  }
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
    for(const j of game.interchanges)add(-8,j.start-190,0,'gantry');
    for(let k=Math.ceil((near-45)/340);k<=(far-27)/340;k++){
      const y=k*340+45;
      if(y<freewayStart+240 || outsideFreeway(y,50) ||
        game.interchanges.some(j=>Math.abs(y-j.bridge)<500 || Math.abs(y-j.start+190)<105))continue;
      const r=roads(y);
      if(!laybyWidth(y,true))add(Math.round(r[0].left)-shoulderWidth(y,true)-12,y,1,'mast');
      if(!riverWall(y) && !laybyWidth(y,false))add(Math.round(r.at(-1).right)+shoulderWidth(y,false)+16,y-(k%2?14:0),-1,'mast');
    }
    if(game.lake || far<cityStart || near>desertStart)return out;
    for(let k=Math.ceil((near-35)/257);k<=Math.floor((far-35)/257);k++){
      const y=k*257+35;
      if(y<cityStart+320 || y>desertStart-1250 || y>desertStart-3300 && k%2 || Math.abs(y-cityJunction(y))<108)continue;
      const r=roads(y),west=k%2===0;
      add(west?Math.floor(r[0].left)-9:Math.ceil(r[1].right)+8,y,west?1:-1,'lamp');
    }
    for(const y of junctions){
      // Bases sit back from both curb ramps. The mast sprite begins
      // 3px above its footing, in the same coordinates as postContact.
      add(-9,y-66,-1,'signal');add(-261,y+72,1,'signal');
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
    if(!game.route)return Math.round(bank);
    const tide=landscape(y,1);
    const inlandEdge=bank+380*beyond;
    const waterEdge=blend(bank,edge+12+4*Math.sin(y/89),beyond);
    const upCity=260*smooth((y-cityStart+1420)/670)*(game.dryLake?1:1-smooth((y-desertStart-780)/790));
    return Math.round(Math.max(edge+laybyWidth(y,false)+3,blend(inlandEdge,waterEdge,tide)+upCity));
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
    const t=time-openingTime,late=Math.max(0,t-roadRampTime);
    return roadStart+rampDistance(t,lotCruise,roadGain,roadRampTime)+
      rampDistance(Math.max(0,t-freewayTime),0,freewayGain,freewayRampTime)+
      longGain*(late+longTime*Math.expm1(-late/longTime));
  }
  // Derivative of distanceAt, shared by normal runs and checkpoint starts.
  function speedAt(time){
    if(time<openingTime)return initialSpeed+(lotCruise-initialSpeed)*Math.min(1,time/accelerationTime);
    const t=time-openingTime;
    return lotCruise+roadGain*Math.min(1,t/roadRampTime)+
      freewayGain*Math.min(1,Math.max(0,(t-freewayTime)/freewayRampTime))-
      longGain*Math.expm1(-Math.max(0,t-roadRampTime)/longTime);
  }
  function lotTimeAt(y) {
    if (y <= 0) return y / initialSpeed;
    if (y >= rampLength) return accelerationTime + (y - rampLength) / lotCruise;
    const a = (lotCruise-initialSpeed) / accelerationTime;
    return 2 * y / (initialSpeed + Math.sqrt(initialSpeed**2 + 2*a*y));
  }

  function buildParking(seed=0) {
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
    // The first pullout teaches steering. Further down the aisle the same
    // legal stalls can be occupied, empty or just signalling to leave.
    const omit=parcelHash(seed,835)%8;
    let lastLeft=true,repeat=0;
    for (const [i,base] of [2,6,10,14,18,21,24].entries()) {
      if(i>1 && i===omit)continue;
      const roll=parcelHash(seed,131+i);
      const row=base+(i>=1 && i<=3?(roll>>>4)%2:0);
      const left=i===0 || (i>1 && !repeat && roll%4===0?lastLeft:!lastLeft);
      repeat=Number(i>0 && left===lastLeft);lastLeft=left;
      const startX=left?27:164,startY=row*78+(left?30:26);
      const laneX=i===0?86:left?82+(roll>>>11)%16:97+(roll>>>11)%17;
      // The full turning car (including rotated bumpers, mirrors and shadow)
      // fits a radius of 31. After the turn it travels straight down the aisle.
      if (!reserve({left:Math.min(startX,laneX)-31, right:Math.max(startX,laneX)+31,
                    bottom:startY-31, top:startY+pullSpeed*(pullDuration-.25)+31})) continue;
      departures.push({id:'shopper-'+row, startX, startY, laneX, model:i===0?0:(roll>>>6)%3, facing:'up',
        startTime:lotTimeAt(startY-(i===0?185:154+(roll>>>18)%66))});
    }
    for (let row=0; row<30; row++) {
      for (const [side,x,y] of [['west',27,row*78+30],['east',164,row*78+26]]) {
        // Leave the west stalls open through the signed driveway approach.
        if (side==='west' && y>=exitStart) continue;
        // Short banks of parallel bays, with a few vacancies and cars that
        // parked facing back toward the store. The pull-outs keep their own space.
        const east=side==='east';
        if(row>2 && parcelHash(row*11+(east?1:0),seed+45)%7===0)continue;
        if (reserveCar(x,y)) parked.push({id:'bay-'+side+'-'+row,x,y,
          facing:(row*3+(east?0:2))%7<2?'down':'up',angle:((row*7+(east?2:4))%5-2)*.014,
          model:(row+(east?1:0))%3});
      }
    }
    for (let row=-8; row<30; row++) {
      const y=row*78+26, store=Math.round((y-129)/780)*780+129;
      if (store<=lotEnd-90 && y+31>store-146 && y-35<store+11) continue;
      for (const x of [219,283,320,385]) if (reserveCar(x,y)) marketBays.push({x,y,row});
    }
    // Shore birds only settle in bays outside a shopper's swept turn.
    let flock=null;
    const birds=parcelHash(seed,1729);
    if(birds%100<30)for(let i=0;i<40;i++){
      const index=((birds>>>4)+i*13)%40;
      const x=index%2?161:30,y=(4+(index>>1))*78+32;
      if(!reserve({left:x-11,right:x+11,bottom:y-17,top:y+17}))continue;
      flock={x,y,count:2+((birds>>>10)&1),at:null,phase:(birds>>>13)%32};
      break;
    }
    // A shopper left a second cart in a vacant bay. Only use a gap
    // between pull-outs, after the first steering lesson. Across the
    // aisle there must be room for its casters to come to a stop.
    let loose=null;
    const drift=parcelHash(seed,8537);
    if(drift%100<26)for(let i=0;i<34;i++){
      const cell=((drift>>>8)+i*11)%34,dir=cell%2?1:-1;
      const row=5+(cell>>1),x=dir>0?27:164,y=row*78+(dir>0?30:26);
      if(flock && Math.abs(flock.y-y)<55 || parked.some(p=>p.x===x && p.y===y))continue;
      const at=lotTimeAt(y);
      if(departures.some(d=>{
        const closest=d.startY+pullSpeed*Math.max(0,at-d.startTime-.25);
        return Math.abs(d.startY-y)<42 || Math.abs(closest-y)<109;
      }))continue;
      loose={id:'loose-cart',spare:true,homeX:x,homeY:y,x,y,dir,at,angle:dir*1.44,
        vx:0,vy:0,spin:0,halfLength:9.8,halfWidth:6.6,delay:((drift>>>20)%27-13)/50};
      break;
    }
    // One shopper may spot the approaching cart and let it through.
    // Keep the teaching pair and the loose-cart scene independent.
    const look=parcelHash(seed,30465);
    if(!loose && look%100<53 && departures.length>3){
      const car=departures[2+((look>>>8)%(departures.length-2))];
      car.checkAt=car.startTime+.48+((look>>>11)%12)*.01;
    }
    return {parked, marketBays, departures, flock, loose};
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
  function laneX(lane,branchLane,y){
    return straightLane(lane,branchLane,y)+(y>freewayEnd?highwayX(y):0);
  }
  function straightLane(lane, branchLane, y) {
    if (y>=freewayStart) {
      const t=smooth((y-freewayStart)/(freewayEnd-freewayStart));
      if (lane===0 || lane===1 || lane>=5) {
        const right=blend(-154,-142,t);
        return right - (lane===0 ? 78 : lane===1 ? 26 : lane===5 ? 130 : 182);
      }
      if (lane===2) return blend(-128,-100,t);
      if (lane===4) return blend(-128,-48,t);
      return blend(districts[1].lanes[branchLane].x,-48,t);
    }
    // New inbound lanes converge into the original Market lane upstream.
    if (lane===4) lane=2;
    if (y<=forkStart) return lanes[lane];
    const target=lane<3 ? marketLanes[lane] : districts[1].lanes[branchLane].x;
    return y>=forkEnd ? target : blend(lanes[lane],target,forkAmount(y));
  }
  function roads(y) {
    if (y<forkStart) return mainRoad;
    if(y>=freewayEnd && interchangeAt(y)){
      const offset=serviceOffset(y),shift=highwayX(y),x=-48+offset;
      const extra=47*smooth(offset/62);
      const lanes=[{x,facing:'up'}];
      if(extra>28)lanes.push({x:x+extra,facing:'up'});
      const main=shift===0?freeway:freeway.map(r=>({...r,left:r.left+shift,right:r.right+shift,
        lanes:r.lanes.map(l=>({...l,x:l.x+shift}))}));
      return [...main,{id:'service',left:x-26,right:x+26+extra,lanes}];
    }
    if (y>=freewayEnd) {
      const dx=highwayX(y);
      return dx===0?freeway:freeway.map(r=>({...r,left:r.left+dx,right:r.right+dx,
        lanes:r.lanes.map(l=>({...l,x:l.x+dx}))}));
    }
    if (y>=freewayStart) {
      const t=smooth((y-freewayStart)/(freewayEnd-freewayStart));
      // Quantize the taper's width once. Rounding two moving edges separately
      // can make the wall narrow again midway through the entrance.
      const medianLeft=Math.round(blend(-154,-142,t));
      const down={id:'southbound',left:blend(-258,-246,t),right:medianLeft,lanes:[]};
      for (const lane of [0,1]) {
        const x=laneX(lane,0,y);
        if (x>=down.left+17) down.lanes.push({x,facing:'down'});
      }
      const market={id:'market',left:medianLeft+Math.round(16*t),right:blend(-102,-74,t),
        lanes:[{x:laneX(2,0,y),facing:'up'}]};
      const river={id:'river',left:blend(27,-74,t),right:blend(149,-22,t),lanes:[]};
      if(t<.56)river.lanes=[0,1].map(i=>({x:laneX(3,i,y),facing:'up'}));
      else river.lanes=[{x:(river.left+river.right)/2,facing:'up'}];
      return [down,market,river];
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
  function dividerAt(sections,index,y,steering=false) {
    const left=Math.round(sections[index-1].right),right=Math.round(sections[index].left);
    const width=right-left,concrete=y>=freewayStart && index===1;
    if(concrete && (width<=5 || crossoverClearance(y)>=0)) return null;
    const inset=concrete?Math.min(2,Math.ceil((16-width)/4)):8;
    if(width<=2*inset) return null;
    // Collisions use the drawn pixels. Drivers judge their room along
    // the actual curve, including the outside edge beside an exit ramp.
    if(steering)return {left:sections[index-1].right+inset,right:sections[index].left-inset,concrete};
    return {left:left+inset,right:right-inset,concrete};
  }
  function spans(y,steering=false) {
    if (y>=forkStart) {
      const sections=roads(y),surface=[];
      let left=sections[0].left;
      for(let i=1;i<sections.length;i++) {
        const island=dividerAt(sections,i,y,steering);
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
      let age=Math.max(0,time-car.startTime),rate=1;
      if(time>=car.checkAt){
        if(car.waitUntil==null){
          // Look once, before turning across the aisle. A cart already
          // steering clear won't make the driver stop and start again.
          const aim=game.x+game.velocity*.32;
          const crossing=car.startX<90?aim<car.laneX+20:aim>car.laneX-20;
          car.waitUntil=crossing && game.distance<car.startY-52?
            Math.max(car.checkAt+.81,lotTimeAt(car.startY+83)):-1;
        }
        if(car.waitUntil>0){
          // Integrate a smooth pedal motion along the original parking
          // path. Both axles slow, stop and pull away together.
          const down=(time-car.checkAt)/.43,up=(time-car.waitUntil)/.66;
          const travel=u=>u<=0?0:u>=1?u-.5:u*u*u*(1-u*.5);
          rate=1-smooth(down)+smooth(up);
          age=car.checkAt-car.startTime+.43*(down-travel(down))+.66*travel(up);
          car.lampsUntil=car.waitUntil+.03;
        }
      }
      const t=Math.min(1,age/pullDuration);
      const vx=(car.laneX-car.startX)*6*t*(1-t)/pullDuration;
      const vy=pullSpeed*Math.min(1,age/.5);
      car.vx=vx*rate;car.vy=vy*rate;
      car.x=blend(car.startX,car.laneX,smooth(t));
      car.y=car.startY+(age<.5 ? pullSpeed*age*age : pullSpeed*(age-.25));
      const openingAngle=Math.min(.86,Math.abs(car.x-car.startX)*.03);
      car.angle=Math.max(-openingAngle,Math.min(openingAngle,Math.atan2(vx,Math.max(1,vy))));
      car.signalSince=car.startTime-1.4;
      car.turnSignal=time>=car.signalSince && t<1 ? (car.laneX>car.startX?'right':'left') : null;
      car.moving=age>0;
    }
    // Behind the cart these cars continue toward the store exit, out of view.
    for (let i=game.lotTraffic.length-1;i>=0;i--) {
      if (game.lotTraffic[i].y<game.distance-600) game.lotTraffic.splice(i,1);
    }
  }
  function parkedPaint(x,y) {
    // Use the starting bay rather than a live position, so a shopper keeps
    // the same finish while turning out, and a shared run repeats the lot.
    return colors[riderRoll(Math.imul(Math.round(y),101)+Math.round(x))%colors.length];
  }
  function placeCart(state,seed=0) {
    game.damage={wrecks:0,people:0,visits:0};
    game.seed=seed>>>0;
    game.weather={rain:0,wet:0,cloud:0,sun:0,wind:0,mist:0,warm:0};
    game.lastPickup=null;
    game.lastRescue=-Infinity;
    game.lastTurnDistrict=null;
    game.avenueSeen=new Set();
    game.incident=game.hazards=null;
    game.sunhat=null;
    game.lastMedicTime=-Infinity;
    if(typeof Visitors!=='undefined')Visitors.reset(game);
    game.flyby=null;game.railSound=null;game.deckCover=0;
    Object.assign(game,{x:133,velocity:-116,turn:-.84,distance:0,distanceMetres:0,score:0,
      riders:[],pedestrians:[],pedestrianHit:null,debris:[],lastBikeHit:null,lastPileup:null,impact:null,elapsed:0,forwardSpeed:initialSpeed,state,phase:'lot',route:null,
      wanted:0,heat:0,cooling:false,checkedMarker:null,assistance:null,ambulance:null,lastMedic:-Infinity,travelled:0,crashReason:'',runoff:null,runoffTree:null,cameraX:132,onService:false,spilledOrange:null,patrol:null,backup:null,air:null,attackingUnit:1,
      crossings:[],feds:[],weeds:[],ufo:null,creature:null,newsAt:null,practice:false,startDistance:0,snagUntil:0,lastJunction:null,lastWeed:null});
    resetRoads(null);
    layout=buildParking(game.seed);
    game.parked=layout.parked;
    game.flock=layout.flock;game.loose=layout.loose;
    game.marketBays=layout.marketBays;
    game.lotTraffic=layout.departures.map(d=>({...d,color:parkedPaint(d.startX,d.startY)}));
    game.receipt=typeof Receipt==='undefined'?null:Receipt.seed(game,lotTimeAt,parcelHash);
    for(const car of game.parked) {
      car.color=parkedPaint(car.x,car.y);
      car.close=false;car.closeAwarded=false;car.flinchAt=null;
    }
    for(const bay of game.marketBays)bay.color=parkedPaint(bay.x,bay.y);
    game.dinerCar.color=parkedPaint(game.dinerCar.x,game.dinerCar.y);
    game.dinerCar.close=false;game.dinerCar.closeAwarded=false;game.dinerCar.flinchAt=null;
    game.traffic.length=0;
    moveDepartures(-2);
  }
  function reset(seed=Math.floor(Math.random()*4294967296)) {
    placeCart('ready',seed);
    for (const [lane,x] of lanes.entries()) for (let n=0;n<4;n++) {
      game.traffic.push({id:'ambient-'+lane+'-'+n, model:(lane+n)%3, x,y:-440+n*440+(lane*119)%440,
        color:parkedPaint(x,n*440),speed:lane<2?-28-lane*3:23+lane*2,facing:lane<2?'down':'up'});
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
  // Roll the opening layout before the title fades in, so parked cars
  // stay exactly where the player saw them when the cart starts moving.
  function start(seed=game.state==='ready'?game.seed:typeof Incidents!=='undefined'?Incidents.freshSeed():Math.floor(Math.random()*4294967296),practice=null) {
    placeCart('run',seed);
    randomState=game.seed;
    nextRider=roadStart+170+riderRoll(313)%166;riderNumber=0;nextReaction=0;
    cadence=null;nextEncounter=-5; wave=0; safeLane=1; streetWaves=false; carNumber=0;
    laneSpeeds=[-20-random()*8,-22-random()*8,32+random()*7,28+random()*7];
    laneSpeeds.push(laneSpeeds[2],-22-random()*8,-22-random()*8);
    if(practice) {
      const d=game.startDistance=practice.metres*10,t=game.elapsed=timeAtDistance(d);
      game.practice=true;game.distance=d;
      game.distanceMetres=Math.floor(d/10);
      game.phase=d<exitStart?'lot':d<roadStart?'exit':'road';
      game.route=d>=forkStart?(practice.route||'market'):null;game.travelled=d;
      resetRoads(practice);
      if(practice.reckoning)game.damage.wrecks=damageLimit;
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
      if(practice.service && interchangeAt(d))game.x=roads(d)[2].lanes[0].x;
      game.cameraX=game.x;game.velocity=d>=freewayStart?-17:0;game.turn=0;
      game.forwardSpeed=speedAt(t);
      nextEncounter=t+1.65;streetWaves=d>=roadStart;nextRider=Math.max(nextRider,d+540);
    }
    resetDispatch(practice);
    updateWeather();
    if(typeof Incidents!=='undefined')Incidents.reset(game);
    if(typeof MotorClub!=='undefined')MotorClub.reset(game);
    moveDepartures(game.elapsed); moveTraffic(game.elapsed);moveLoose(0);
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
  // Advance from the tail of one front to the next. Neither the market
  // exit nor a new district restarts the clock. Use simulation time so a
  // share link or a checkpoint can reconstruct a front already in progress.
  function nextFront(previous){
    const n=previous?previous.n+1:0;
    const key=riderRoll(0x7b8409+n),region=riderRoll(0x1599a+n);
    const interval=riderRoll(0xd0561+n)/4294967296;
    const start=previous?previous.stop+32+interval*98:8+interval*134;
    const duration=7+(region%1450)*.01;
    const rain=(key>>>13)%100<(previous?.rain?39:60)?.58+(key>>>20)%43*.01:0;
    return {n,key,start,stop:start+duration,rain,foggy:(region>>>14)%100<(rain?17:48)};
  }
  function updateWeather(){
    const w=game.weather,d=game.distance,t=game.elapsed;
    if(game.legacy)return;
    if(!w.front)w.front=nextFront(null);
    while(t>w.front.stop+16)w.front=nextFront(w.front);
    const {key,start,stop,rain,foggy}=w.front;
    const u=t-start,after=t-stop;
    w.cloud=smooth((u+8)/7)*smooth((8-after)/8)*(.40+.6*rain);
    w.rain=rain*smooth(u/3.3)*smooth(-after/3.6);
    w.wet=rain*smooth(u/5.4)*smooth((14-after)/13);
    w.wind=(key&512?-1:1)*(.62+(key>>>18)%33*.01);
    w.sun=smooth((after+.6)/5.6)*smooth((15-after)/7);
    // Shallow air off the water collects in pockets. Dry stretches can
    // catch a low sun instead. Both fade before the next weather cell.
    const offshore=smooth((d-forkEnd)/720)*landscape(d,1);
    w.mist=foggy?smooth((u+7)/6.2)*smooth((9-after)/8)*
      (.6+.4*offshore)*(1-.8*w.rain):0;
    w.warm=!rain && !foggy?smooth((u+8)/9)*smooth((11-after)/10):0;
    if(game.lake){
      const clear=Math.max(smooth((desertStart-d)/2300),smooth((d-game.lake.out)/940));
      w.rain*=clear;w.wet*=clear;w.cloud*=clear;w.sun*=clear;w.mist*=clear;w.warm*=clear;
    }
  }
  function moveRiders(dt) {
    if(nextRider<cityStart-600 && game.distance+640>=nextRider) {
      const n=riderNumber++,bits=riderRoll(n+31), highway=nextRider>=freewayStart-450;
      const road=highway || (n>0 && n%5===1+(riderRoll(Math.floor(n/5)+811)%4));
      const sides=nextRider>forkEnd && !highway && bits%5<2?[false,true]:[n===0?false:!!(bits&1)];
      for(const west of sides) {
        const speed=(west?-1:1)*(31+(bits>>>8)%13),e=game.incident;
        // A rider can be scheduled after collection day was booked.
        // Reserve that curb until the open lid and the bin clear it.
        if(!west && e?.kind==='bin' && e.at>game.elapsed &&
            Math.abs(nextRider+speed*(e.release-game.elapsed)-e.y)<115)continue;
        // Keep a cyclist from spawning on the sweeper's brush line.
        if(!west && road && e?.kind==='sweeper' && e.at>game.elapsed &&
            Math.abs(nextRider+speed*(e.at-game.elapsed)-e.y)<100)continue;
        game.riders.push({id:'bike-'+n+'-'+Number(west),west,road,y:nextRider,x:0,
          speed,paint:(bits>>>12)%4,phase:(bits%91)*.1});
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
          b.fall={time:game.elapsed,x:b.x,y:b.y,side,force,style,source:v.id||'cart',
            vx:vx*.38+side*(13+force*26)*sideKick,vy:b.speed*.28+vy*.59*forwardKick,spin};
          if(v!==cart)v.bikeBrakeUntil=game.elapsed+.55;
          else game.damage.people++;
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
      vx:0,angle:0,encounterTime:time,encounterY:distanceAt(time),color:colors[Math.floor(random()*colors.length)],
      mergeCandidate:n%5===2 || n%11===4,facing:speed<0?'down':'up'};
    // A beach trip uses a regular car slot and normal collision geometry.
    // Longer wagons and vans carry hulls. Shorter cars have a pair of boards.
    const cargo=riderRoll(n+0x94577);
    if(car.encounterY>forkEnd+300 && car.encounterY<cityStart-700 &&
       cargo%100<(lane===3 || game.route==='river'?10:5)){
      car.rack=['kayak','boards','boards'][(cargo>>>7)%3];
      car.livery=(cargo>>>11)%4;
      car.model=car.rack==='kayak'?2:1;
    }
    // Dispatch into a reserved oncoming slot so an emergency run can't
    // close a traffic gap or add a surprise obstacle to the player's lane.
    if(lane===1 && !game.legacy && car.encounterY>forkEnd+450 &&
       car.encounterY<cityStart-1850 && car.encounterY-game.lastMedic>19300 &&
       (car.encounterY<freewayStart-500 || car.encounterY>freewayEnd+800) &&
       riderRoll(0xc5572+n)%100<6){
      game.lastMedic=car.encounterY;
      game.lastMedicTime=time;
      Object.assign(car,{medic:true,model:1,color:'#d4ceb7',rack:null,mergeCandidate:false});
      car.speed-=17;car.vy=car.speed;
      game.ambulance=car;
    }
    game.traffic.push(car);
    return car;
  }
  function freewayCodes(facing) {
    return facing==='down' ? [[0,0],[1,0]] : [[2,0],[4,0]];
  }
  function freewayPosition(code,y) { return laneX(code[0],code[1],y); }
  // Ease the steering wheel into and out of the manoeuvre. Both lateral
  // velocity and acceleration reach zero at the lane centres. Bias moves
  // the peak slightly earlier or later without changing either endpoint.
  function steerTravel(u,bias=0){
    if(u<=0 || u>=1)return u<=0?0:1;
    const m=u*(1-u);
    return u*u*u*(20+u*(-65+u*(96+u*(-70+20*u))))+bias*m*m*m;
  }
  function steerRate(u,bias=0){
    if(u<=0 || u>=1)return 0;
    const m=u*(1-u);
    return m*m*(60-140*m+3*bias*(1-2*u));
  }
  function maybeBeginLaneChange(car,time) {
    if(car.incident)return;
    if(underpass(car.y,410))return;
    if(car.passWorks){
      if(car.worksLane && !car.laneChange && car.y>=car.passWorks-610){
        const gap=car.passWorks-car.y;
        const duration=Math.max(1.53,Math.min(2.7,(gap-300)/car.speed-.54));
        car.laneChange={from:[car.lane,0],to:[car.worksLane,0],start:time+.54,duration};
        car.turnSignal=car.worksLane===2?'left':'right';
        car.signalSince=time;car.worksLane=null;
      }
      return;
    }
    const turnout=game.assistance;
    const gap=turnout?(turnout.at-car.y)*Math.sign(car.speed):Infinity;
    // Some drivers signal and give a stranded motorist an extra lane
    // of room. Use the ordinary gap and pursuit checks for the move.
    const van=game.ambulance;
    const clearLane=van && !van.wreck && car.lane===1 && !car.medic &&
      van.y-car.y>140 && van.y-car.y<570 && car.encounterTime-time<3.9;
    const yielding=clearLane || (turnout && car.lane===(turnout.west?0:4) && gap>265 && gap<385 &&
      !car.ramp && Math.abs(car.y-game.distance)<790);
    if(car.medic)return;
    if (car.laneChange || car.swerve || car.evasion || car.changed || time>car.encounterTime-.7 ||
        !yielding && (!car.mergeCandidate || time<car.nextChange)) return;
    const riverside=car.lane===3 && car.y>forkEnd+340 && car.y<freewayStart-400;
    if (!riverside && car.y<freewayEnd+380) return;
    // Keep exit traffic on its ramp through the fork and taper.
    if(car.facing==='up' && interchangeAt(car.y,340))return;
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
    if(yielding && (time<car.yieldAfter || car.encounterTime-time<1.05))return;
    const occupied=game.traffic.some(other=>other!==car&&Math.abs(other.y-car.y)<160&&
      (Math.abs(other.x-targetX)<48 || other.laneChange));
    if (playerNear || occupied) {
      if(yielding)car.yieldAfter=time+.45;
      else car.nextChange=time+1.35+random();
      return;
    }
    // Length in world pixels sets the steering angle for both slow and fast cars.
    const duration=2.35+random()*.55;
    if(riverside && car.y+car.speed*(duration+.7)>freewayStart-120) return;
    const bias=riderRoll(Math.round(car.encounterY)+1909)/2147483648-1;
    car.laneChange={from:codes[current],to:codes[target],start:time+.7,duration,bias};
    car.signalSince=time;
    car.turnSignal=(target>current)===(car.facing==='up')?'right':'left';
  }
  // Check once while the indicator is still on and the tyres are straight.
  // After crossing the stripe, follow through even if the cart changes lanes.
  function checkMirror(car,time){
    const m=car.laneChange;
    if(!m || m.checked || car.speed<=0 || car.passWorks || car.incident ||
       time<m.start-.09)return;
    m.checked=true;
    const gap=car.y-game.distance,closing=game.forwardSpeed-car.speed;
    const target=freewayPosition(m.to,car.y);
    const cartX=game.x+Math.max(-16,Math.min(16,game.velocity*.18));
    const alongside=gap> -30 && gap<Math.max(85,closing*(m.duration*.88+.12)) &&
      Math.abs(cartX-target)<21 && Math.abs(game.x-target)<28;
    const blind=v=>v && v!==car && !v.wreck && !v.fall && Math.abs(v.x-target)<22 &&
      Math.abs(v.y-car.y)<135 && Math.abs(v.y-car.y+.68*((v.vy??v.speed)-car.vy))<76;
    if(!alongside && !game.traffic.some(blind) && !game.riders.some(blind) &&
       !game.feds.some(blind) && !blind(game.patrol) && !blind(game.backup))return;
    // There is no time left for another signalled pass before the cart
    // catches up. Finish this blink and leave that lane open.
    car.mirrorAt=time;
    car.cancelBlink=time+.24;
    car.laneChange=null;
    car.changed=true;
  }
  function underpass(y,pad=340){
    return game.interchanges.some(j=>Math.abs(y-j.bridge)<pad);
  }
  function addWave() {
    const y=distanceAt(nextEncounter);
    if(y>=cityStart-(game.lake?220:650) && (game.dryLake || y<desertStart+220) && y<(game.lake?.out??Infinity)) {
      if(y>desertStart+(game.lake?435:1100)) {
        const west=wave%2;
        addTraffic(west?wave%4===1?0:1:wave%4===0?2:4,nextEncounter);
        const pressure=smooth((y-desertStart-4400)/13000);
        nextEncounter+=3.4+random()*2-pressure*1.9;
      } else nextEncounter+=1;
      wave++;return;
    }
    // Keep the half-second spent under the deck free of new encounters.
    // Existing vehicles continue moving normally above and below.
    if(underpass(y,335)){nextEncounter+=.65;return;}
    // When pursuit is split by the divider, leave a break between the next
    // packs at a crossover. Already-visible traffic continues on its course.
    const cartWest=game.x<highwayX(game.distance)-134;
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
      const group=riderRoll(0x7778+wave);
      // Keep the driveway clear. Sometimes two drivers are following
      // each other to the same turn instead of alternating lanes. The
      // next driver takes the other branch. No extra car or tighter wave.
      const pair=riderRoll(0x2fae9)%100<32;
      const lane=wave===0?2:wave===1?(pair?2:3):pair?3:2+((group>>>5)%2);
      addTraffic(group&1,nextEncounter);
      if(wave!==2 || group%5!==0){
        const offset=wave===1&&pair?.24:0;
        addTraffic(lane,nextEncounter+.06+((group>>>8)%32)*.01+offset);
      }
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
      const group=riderRoll(0x1c55+wave);
      if (group%6!==2 || difficulty>.6) addTraffic(3,nextEncounter+.06+((group>>>6)%31)*.01,Math.floor(random()*2));
    } else {
      // Reserve one lane of each carriageway in every pack. The outside
      // lane stays open at the point where drivers select a connector.
      const beat=trafficBeat(nextEncounter);
      const lull=nextEncounter>=beat.restAt;
      const j=interchangeAt(y,350);
      const throat=j && (y<j.start+570 || y>j.end-660);
      if(!lull || !cartWest)addTraffic(random()<.54?0:1,nextEncounter);
      if(!lull || cartWest){
        if(y<freewayEnd+460){
          // Millhaven has only one outbound lane alongside the median.
          // Riverside can still pass on the left until its own taper.
          if(y<freewayStart+1160)addTraffic(3,nextEncounter+.1,Math.floor(random()*2));
        }else if(throat)addTraffic(2,nextEncounter+.08);
        else if(j && y>j.start+850 && y<j.end-900 && random()<.29){
          const v=addTraffic(3,nextEncounter+.12,1);
          v.ramp=true;v.mergeCandidate=false;
        }else addTraffic(random()<.48?2:4,nextEncounter+.08);
      }
    }
    wave++;
    const motorway=smooth((y-freewayStart)/(freewayEnd-freewayStart));
    const pace=2.05-.52*difficulty+.28*motorway+random()*.36-.32*smooth((y-freewayEnd)/37000);
    const drift=((riderRoll(wave+493)%45)-22)*.01;
    nextEncounter+=Math.max(1.34,pace+drift+(cadence?.delay||0));
  }
  // The turnout and its vehicles are booked before the leading edge can
  // enter view. Draw a new location within each road section rather than
  // aligning every stop to the same seams on the pavement.
  function roadsideIncident(){
    const d=game.distance;
    if(game.legacy || d<freewayEnd || d>cityStart-1400 && (game.dryLake || d<desertStart))return;
    const lookout=Math.max(1040,(game.viewHeight||0)*.76+470);
    const index=Math.floor((d+lookout)/980);
    if(index===game.checkedMarker)return;
    game.checkedMarker=index;
    const h=riderRoll(index+9527),marker=index*980+(h>>>9)%466;
    // Check the location of the entire turnout, not just the cart's
    // current district. The city sidewalk has no room for a pullout.
    if(marker>cityStart-300 && (game.dryLake || marker<desertStart+300))return;
    if(marker-d<lookout-12 || h%100>=9 || interchangeAt(marker,520) ||
       game.wanted>1 || Math.abs(marker-game.lastMedic)<2150 ||
       Math.abs(marker-game.bayAt)<975 || Math.abs(marker-12780)<300 ||
       Math.abs(marker-15340)<310 || Math.abs(marker-16260)<240 ||
       game.assistance && marker-game.assistance.at<14300+(riderRoll(index+3782)%8900))return;
    const west=(h&8)!==0;
    // Keep the rail bed and bridge parapets continuous.
    if(!west && marker>14600 && landscape(marker,2)<.99)return;
    const path=roads(marker)[west?0:1],sign=west?-1:1;
    const x=west?path.left-16:path.right+16;
    const pickup=!!(h&64);
    const time=timeAtDistance(marker);
    if(Math.abs(time-game.motorClub?.lastPass)<10 || Math.abs(time-game.visitors?.lastTime)<10 ||
       Math.abs(time-game.hazards?.lastTime)<12)return;
    game.assistance={at:marker,west,pickup,time};
    fixtureBand=null;
    const stop=(y,rescue)=>game.traffic.push({
      id:(rescue?'help-':'shoulder-')+marker,disabled:true,rescue,x:x+(rescue?0:sign*2),
      y,model:rescue?2:h%3,color:rescue?'#c4a35e':colors[(h>>>8)%colors.length],
      speed:0,vy:0,vx:0,angle:rescue?0:.046*sign,facing:west?'down':'up',
      lane:west?0:4,branchLane:0,encounterY:y,offset:sign*42,
      encounterTime:timeAtDistance(y),turnSignal:'hazards',signalSince:(h%9)*.15+(rescue?.17:0)});
    stop(marker+sign*(pickup?32:0),false);
    if(pickup)stop(marker-sign*34,true);
  }
  // The wheelbase spans several rendered rows. Looking a full axle
  // spacing along the lane keeps road rounding out of the body angle.
  function trafficSlope(car,y){
    const {lane,branchLane}=car;
    if(car.ramp)return (serviceOffset(y+14)-serviceOffset(y-14))/28;
    return (laneX(lane,branchLane,y+14)-laneX(lane,branchLane,y-14))/28;
  }
  // A rear axle takes a little distance to follow the fronts. Filter
  // the driver's steering alone, so curves don't pull cars out of line.
  function turnBody(car,time,target){
    const dt=time-(car.lastSteer??time);
    const length=car.model===2?8.4:6.8;
    const weight=-Math.expm1(-Math.min(.1,dt)*Math.abs(car.vy)/length);
    car.lastSteer=time;
    car.steer=blend(car.steer||0,target,weight);
    if(Math.abs(car.steer)<.00005 && !target)car.steer=0;
    car.angle+=car.steer;
  }
  function moveTraffic(time) {
    roadsideIncident();
    if(game.ambulance && (game.ambulance.wreck || game.ambulance.encounterTime<time-2.8))game.ambulance=null;
    while (nextEncounter-time<=26) addWave();
    for (let i=game.traffic.length-1;i>=0;i--) {
      const car=game.traffic[i];
      if(car.wreck) {
        slideWreck(car,time);
        if(car.y<game.distance-600) game.traffic.splice(i,1);
        continue;
      }
      if(car.disabled){if(car.y<game.distance-650)game.traffic.splice(i,1);continue;}
      if(car.incident?.asset.move && car.incident.kind!=='flat' && !car.incident.broken){
        car.incident.asset.move(car.incident,time,car);
        if(car.y<game.distance-600)game.traffic.splice(i,1);
        continue;
      }
      if(car.incident?.failure){
        Flat.move(car.incident,time);
        if(car.y<game.distance-600)game.traffic.splice(i,1);
        continue;
      }
      if(car.club)continue;
      if(car.brake) {
        const b=car.brake,u=Math.min(1,(time-b.time)/b.duration);
        car.y=b.y+b.speed*b.duration*(u-u*u*.5);
        car.vy=b.speed*(1-u);
        car.x=trafficXAt(car,time,car.y);
        const slope=trafficSlope(car,car.y);
        car.vx=car.vy*slope;
        if(!car.incident){
          // Ease out residual steering instead of freezing the yaw of
          // a car that was partway through avoiding a pileup.
          b.heading??=car.angle;
          car.angle=blend(b.heading,Math.atan(slope),smooth(u*1.7));
        }
        if(car.y<game.distance-600) game.traffic.splice(i,1);
        continue;
      }
      const check=car.evasion && evasionAt(car.evasion,time);
      car.y=car.encounterY+car.speed*(time-car.encounterTime)+(check?.y??0);
      if(check){
        car.vy=car.speed+check.vy;
        if(check.braking)car.lampsUntil=time+.065;
      }
      if(!game.lake && car.speed>0 && car.encounterY<cityStart && car.y>=cityStart-245) {
        car.brake={y:car.y,speed:car.speed,time,duration:1.15};
      }
      // Change while the car is approaching, where its indicator and lateral
      // move are readable. A change after encounter would happen off screen.
      if (!car.nextChange) car.nextChange=car.encounterTime-2.3-random()*1.4;
      maybeBeginLaneChange(car,time);
      checkMirror(car,time);
      if(car.cancelBlink && time>=car.cancelBlink){
        car.turnSignal=null;car.cancelBlink=null;
      }
      if (car.laneChange && time>=car.laneChange.start+car.laneChange.duration) {
        [car.lane,car.branchLane]=car.laneChange.to;
        car.changed=true; car.laneChange=null; car.turnSignal=null;
        car.nextChange=time+7+random()*8;
      }
      car.x=trafficXAt(car,time,car.y,check,false);
      const slope=trafficSlope(car,car.y);
      car.vx=slope*car.vy+(check?.vx??0);
      car.angle=Math.atan(slope);
      const laneChange=car.laneChange;
      if(laneChange){
        const {from,to,start,duration,bias}=laneChange;
        const span=freewayPosition(to,car.y)-freewayPosition(from,car.y);
        const u=(time-start)/duration;
        car.vx+=span*steerRate(u,bias)/duration;
        // Steer into the bend just before the centre of the car crosses
        // it. Keep the slight lead out of the physical lateral velocity.
        const lead=span*steerRate(u+.16/duration,bias)/duration;
        const turn=Math.atan(slope+lead/car.vy)-car.angle;
        turnBody(car,time,.16*Math.tanh(2.05*turn));
      }else if(check){
        // The steering wheels lead the rear axle into and out of a turn.
        const lead=evasionAt(car.evasion,time+.075);
        const turn=Math.atan(slope+lead.vx/car.vy)-car.angle;
        turnBody(car,time,.131*Math.tanh(4.8*turn));
      }else if(car.steer && !car.swerve)turnBody(car,time,0);
      if (car.y<game.distance-600) game.traffic.splice(i,1);
    }
    if(typeof Visitors!=='undefined')Visitors.book(game);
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
    const previous=car.wreck;
    if(car.club==='bike')MotorClub.dismount(game,car,vx,vy,spin);
    const a=(car.angle||0)+(car.facing==='down'?Math.PI:0);
    const along=(hitX-car.x)*Math.sin(a)+(hitY-car.y)*Math.cos(a);
    const bonnet=along>11;
    const ignition=car.wreck?.ignition ?? (force>78 && bonnet && game.distance>freewayStart?game.elapsed:null);
    const panel=along>15?'front':along< -15?'rear':'side';
    const lost=car.wreck?.lostParts||0,bit=panel==='front'?1:panel==='rear'?2:0;
    const detached=!car.boat && car.club!=='bike' && force>70 && bit!==0 && !(lost&bit);
    if(force>8) shedParts(car,hitX,hitY,panel,force,detached);
    // Keep the contact on this panel while the wreck spins or its resting
    // pose is adjusted against a barrier.
    const panelX=(hitX-car.x)*Math.cos(a)-(hitY-car.y)*Math.sin(a);
    car.wreck={x:car.x,y:car.y,time:game.elapsed,angle:car.angle||0,panel,panelX,panelY:-along,
      vx,vy,spin,hitX,hitY,force,damageTime:game.elapsed,ignition,fire:ignition!==null,lostParts:detached?lost|bit:lost};
    if(previous && previous.force>force){
      // A small secondary nudge changes the slide without repairing the first dent.
      for(const field of ['force','panel','panelX','panelY','hitX','hitY'])car.wreck[field]=previous[field];
      car.wreck.damageTime=previous.damageTime??previous.time;
    }
    car.vx=vx;car.vy=vy;car.brake=null;
    car.turnSignal=null;car.laneChange=null;car.swerve=null;car.evasion=null;
    game.lastPileup={time:game.elapsed,x:car.x,y:car.y,force};
  }
  function shedParts(car,x,y,panel,force,detached) {
    // Snapshot the impact. The parent vehicle can move, be hit again or leave.
    game.debris.push({x,y,time:game.elapsed,panel,force,detached,bike:car?.club==='bike',
      motorway:game.distance>=freewayEnd && !game.legacy,color:car?.color||'#838b83',
      sourceX:car?.x??game.x,sourceY:car?.y??game.distance,vx:car?.vx||0,vy:car?.vy||0,
      heading:(car?.angle||0)+(car?.facing==='down'?Math.PI:0)});
  }
  // Gap, closing speed and the direction the cart is already moving
  // determine whether to lift off, brake in line, or make room.
  function oncomingCheck(car,dy,dx,time){
    if(car.reacted || car.laneChange || car.medic || dy<42 || Math.abs(dx)>50)return;
    const closing=game.forwardSpeed-car.vy,meet=dy/closing;
    if(meet>1.24 || meet<.21)return;
    // Keep individual habits consistent across retries without consuming
    // traffic randomness. Separate steering confidence from reaction time.
    const id=0x91ff+Math.round(car.encounterY)+car.lane*31;
    const attention=riderRoll(id)/4294967296;
    const wet=game.weather?.wet||0,heavy=car.model===2;
    if(meet>.71+.31*attention+.1*wet+(heavy?.06:0))return;
    const caution=riderRoll(id+983)/4294967296;
    const hands=riderRoll(id+1966)/4294967296;
    const lane=trafficXAt(car,time+meet,car.y+car.vy*meet);
    const miss=lane-game.x-game.velocity*Math.min(.24,meet*.5);
    const margin=23+5*caution+(heavy?1:0);
    if(Math.abs(miss)>=margin)return;
    const risk=smooth((margin-Math.abs(miss))/(margin-7));
    const side=Math.abs(miss)>2?Math.sign(miss):Math.abs(dx)>2?Math.sign(dx):-1;
    // Look ahead as well as alongside. This catches a rider cutting in,
    // a merging neighbour, or a slower car just ahead on the shoulder.
    const adjacent=v=>{
      if(!v || v===car || v.fall || Math.abs(v.y-car.y)>155)return false;
      const gap=(v.x-car.x)*side;
      if(gap>0 && gap<36 && Math.abs(v.y-car.y)<82)return true;
      const ahead=(v.y-car.y)+((v.vy??v.speed??0)-car.vy)*meet;
      if(Math.abs(ahead)>67)return false;
      const future=gap+((v.vx||0)-car.vx)*side*Math.min(.48,meet);
      return future>0 && future<(heavy?39:36);
    };
    const blocked=dx*side< -3 || game.traffic.some(adjacent) || game.riders.some(adjacent) ||
      game.feds.some(adjacent) || adjacent(game.patrol) || adjacent(game.backup);
    const room=Math.max(0,(car.y<forkEnd+80?6:10)-Math.max(0,car.offset*side));
    const late=meet<.46;
    const inLine=blocked || late || hands<.15+.14*wet+(heavy?.11:0) ||
      Math.abs(dx)<4 && Math.abs(game.velocity)>46;
    const reach=inLine?0:side*Math.min(room,(2+7.5*risk)*(.55+.49*hands)*(heavy?.82:1));
    const brake=inLine || risk>.42 || risk+.45*caution>.5;
    const delay=.065+.13*(1-attention);
    const out=Math.max(.49+Math.abs(reach)*.018,.85-.27*hands)+.08*wet+(heavy?.09:0);
    const press=.23+.26*attention+(heavy?.1:0);
    const hold=.06+.28*caution+.09*risk;
    car.evasion={start:time+delay,reach,out,bias:(hands-.5)*10,
      recover:Math.max(out,meet-delay+.12+.17*caution),back:.88+.54*caution+(heavy?.2:0),
      brake,press,hold,release:.52+.46*hands+.22*wet,
      loss:Math.min(12,-car.speed*(brake?.085+.155*risk+.06*caution+(inLine?.065:0):.036+.04*risk))};
    car.reacted=true;
  }
  // Integrate pedal travel separately from steering. A car can start
  // accelerating while it is still easing back towards the lane centre.
  function evasionAt(s,time){
    const age=time-s.start,a=age/s.out,b=(age-s.recover)/s.back;
    const down=age/s.press,up=(age-s.press-s.hold)/s.release;
    const travel=u=>u<=0?0:u>=1?u-.5:u*u*u*(1-u*.5);
    return {x:s.reach*(steerTravel(a,s.bias)-steerTravel(b)),
      vx:s.reach*(steerRate(a,s.bias)/s.out-steerRate(b)/s.back),
      y:s.loss*(s.press*travel(down)-s.release*travel(up)),
      vy:s.loss*(smooth(down)-smooth(up)),braking:s.brake && down>0 && up<.12};
  }
  // In a tight space a driver makes a shorter turn and unwinds before
  // reaching the curb. Concrete still stops a driver at the actual edge.
  function swerveAt(car,time,y,x){
    const s=car.swerve,age=time-s.start,duration=s.out+s.hold+s.back;
    if(age<0 || age>=duration)return null;
    const out=age<s.out,u=out?age/s.out:(duration-age)/s.back;
    const section=spans(y,true).find(p=>x>=p.left && x<=p.right);
    if(!section)return null;
    const edge=s.side>0?section.right:section.left;
    const room=Math.max(0,(edge-x)*s.side-12);
    const median=y>=freewayEnd && crossoverClearance(y)<-16 &&
      edge===(s.side>0?freeway[0].right:freeway[1].left)+highwayX(y);
    const span=median?s.reach:Math.min(room,s.reach);
    const rate=Math.min(1.52,Math.sqrt(s.reach/Math.max(1,span)));
    const reach=span*steerTravel(u*rate);
    const velocity=s.side*span*rate*steerRate(u*rate)*(out?1/s.out:-1/s.back);
    if(median && reach>room)return {x:x+s.side*room,vx:velocity,median:true};
    return {x:x+s.side*reach,vx:velocity};
  }
  function trafficReactions() {
    if(game.distance<roadStart) return;
    const time=game.elapsed,heat=smooth((game.distance-roadStart)/16500);
    for(const car of game.traffic) {
      const dy=car.y-game.distance, dx=car.x-game.x;
      if(car.club || car.disabled || car.incident || car.passWorks || car.unit || car.wreck || car.brake || !car.swerve && (dy< -260 || dy>(car.speed<0?340:240))) continue;
      if(game.lastPileup && time-game.lastPileup.time<3.5 && !car.swerve && !car.laneChange) {
        const blocks=v=>v?.wreck && (v.y-car.y)*Math.sign(car.speed)>0 &&
          Math.abs(v.y-car.y)<124 && Math.abs(v.x-car.x)<24;
        const ahead=game.traffic.find(blocks) || (blocks(game.patrol)?game.patrol:null) || (blocks(game.backup)?game.backup:null);
        if(ahead) {
          const gap=(ahead.y+ahead.vy/2.8-car.y)*Math.sign(car.speed)-50;
          if(!(gap<4 && collideVehicles(car,ahead))) {
            if(car.evasion){
              car.offset+=evasionAt(car.evasion,time).x;car.evasion=null;
            }
            car.brake={time,y:car.y,speed:car.vy,duration:Math.max(.07,2*Math.max(2,gap)/Math.abs(car.vy))};
          }
          continue;
        }
      }
      if(car.speed<0){oncomingCheck(car,dy,dx,time);continue;}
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
      if(age<0){turnBody(car,time,0);continue;}
      const duration=s.out+s.hold+s.back;
      if(age>=duration){car.swerve=null;turnBody(car,time,0);continue;}
      const steer=swerveAt(car,time,car.y,car.x);
      if(!steer){turnBody(car,time,0);continue;}
      car.x=steer.x;car.vx+=steer.vx;
      turnBody(car,time,.19*Math.tanh(steer.vx/(car.speed+55)*2.36));
      if(steer.median) {
        const force=Math.hypot(steer.vx,car.vy*.9);
        countWreck(car);
        wreck(car,car.x+s.side*10,car.y+Math.sign(car.vy)*15,-s.side*Math.abs(steer.vx)*.14,car.vy*.72,-s.side*Math.sign(car.vy)*.68,force);
        continue;
      }
      for(const other of game.traffic) {
        if(other===car || other.unit || other.wreck || Math.abs(car.x-other.x)>21 || Math.abs(car.y-other.y)>38) continue;
        if(collideVehicles(car,other)) break;
      }
    }
  }
  // One ball joint for both live collisions and the cart's crash camera.
  // Split the correction by mass. The lighter trailer moves farther.
  function hitch(truck,load,sign=1,arm=29){
    const dx=truck.x-load.x-sign*(23*Math.sin(truck.angle)+arm*Math.sin(load.angle));
    const dy=truck.y-load.y-sign*(23*Math.cos(truck.angle)+arm*Math.cos(load.angle));
    load.x+=dx*.65;load.y+=dy*.65;truck.x-=dx*.35;truck.y-=dy*.35;
    load.vx+=dx*7;load.vy+=dy*7;truck.vx-=dx*4;truck.vy-=dy*4;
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
      if(a.incident?.trailer && a.incident===b.incident)continue;
      if(a.wreck && b.wreck && Math.hypot(a.vx-b.vx,a.vy-b.vy)<1)continue;
      if(!collideVehicles(a,b))continue;
      for(const v of [a,b])if(v.unit){v.lights=false;v.phase='wreck';v.plan=null;v.avoid=null;}
    }
    const tow=game.incident;
    if(tow?.trailer && (tow.car.wreck || tow.trailer.wreck)){
      // Another driver can hit either half before the cart arrives. Pull
      // both out of scheduled traffic, leaving the unstruck half intact.
      const truck=tow.car,boat=tow.trailer;
      for(const v of [truck,boat])if(!v.wreck){
        v.wreck={time:game.elapsed,x:v.x,y:v.y,angle:v.angle,vx:v.vx,vy:v.vy,
          spin:0,hitX:v.x,hitY:v.y,force:0,panel:'side',towed:true};
      }
      hitch(truck,boat);
      for(const v of [truck,boat]){
        const w=v.wreck;
        w.spin*=Math.exp(-2.8*(game.elapsed-w.time));
        Object.assign(w,{time:game.elapsed,x:v.x,y:v.y,angle:v.angle,vx:v.vx,vy:v.vy});
      }
    }
  }
  function parcelHash(a, b = 0) {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return (n ^ (n >>> 16)) >>> 0;
  }

  // World-space masonry footprints are also the renderer's parcel plan.
  const parcelBands=new Map(),parcelBandSize=256;
  function staffParking(lot,dir,gap){
    const s=lot.side,front=s>0?lot.left:-lot.right;
    const base=dir>0?lot.far:lot.near;
    if(gap<112)return;
    const depth=101,near=Math.min(base,base+dir*depth),far=near+depth;
    let lip=front-26;
    for(let y=near;y<=far+6;y+=8){
      const curb=(s>0?-22:246)+s*highwayX(y)+shoulderWidth(y,s<0);
      lip=Math.max(lip,Math.ceil(curb)+4);
    }
    for(const p of streetFixtures(near-4,far+8)){
      if(p.side===-s)lip=Math.max(lip,s*p.x+8);
    }
    // Keep the entrance to the turning aisle clear between the building
    // and the verge. There isn't room for a car park at every workshop.
    if(lip>front-18)return;
    const bays=Math.min(5,Math.floor((lot.right-lot.left-6)/32));
    const n=parcelHash(lot.seed,721);
    game.courts.push({s,dir,base,near,far,lip,front,bays,n});
    for(let i=0;i<bays;i++){
      const key=parcelHash(n,i);
      if(i!==n%bays && key%100>36)continue;
      const x=s*(front+17+32*i+(key%3)-1),y=base+dir*(69+(key>>>13)%5);
      game.staffCars.push({id:'staff-'+base+'-'+i,x,y,angle:((key>>>8)%7-3)*.011,
        facing:((key&1024)?dir:-dir)>0?'up':'down',model:(key>>>16)%3,color:parkedPaint(x,y)});
    }
  }
  function lotLip(p,y){
    const u=Math.max(0,Math.min(9,Math.min(y-p.near,p.far-y)));
    return p.lip+Math.round(9-Math.sqrt(u*(18-u)));
  }
  function buildCity(){
    // Lower, detached buildings along the former trunk road. Set the
    // frontage back beyond the outside of the curve and keep each entrance
    // clear of the mast footings. The same parcels stop rolling wrecks.
    if(cityStart<horizon)for(const outbound of [false,true]){
      if(outbound?game.dryLake:game.midtown)continue;
      for(const side of [-1,1]){
        const base=outbound?desertStart:cityStart;
        for(let i=0;i<3;i++){
          const n=parcelHash(base+i*97,side+game.seed);
          if(i===2 && (side>0 || n%3===0))continue;
          const gap=48+i*286+n%71+(side>0?32:0);
          const length=Math.max(116,104+(n>>>8)%79);
          const near=outbound?base+gap:base-gap-length,far=near+length;
          const setback=48+i*24+(n>>>12)%19;
          const xs=[near-24,(near+far)/2,far+24].map(y=>highwayX(y));
          const face=side<0?Math.floor(-246+Math.min(...xs)-setback):Math.ceil(-22+Math.max(...xs)+setback);
          const width=112+(n>>>16)%90;
          const posts=streetFixtures(near-24,far+24).filter(a=>a.side===-side);
          // With 116px of frontage even a pole in the exact middle
          // leaves 31px on one side of the narrower entrance.
          const drive=[near+35,far-35,Math.round((far+near)*.5),near+27,far-27]
            .find(y=>posts.every(a=>Math.abs(y-a.y+3)>29));
          const lot={left:side<0?face-width:face,right:side<0?face:face+width,drive,
            side,near,far,seed:n,rise:0,freight:true,edgeSite:true,depth:1,kind:n%4,style:'loading'};
          const lotSide=(citySalt&8?1:-1)*(outbound?1:-1);
          if(!i && side===lotSide || i===1 && side<0 && side!==lotSide){
            const next=parcelHash(base+(i+1)*97,side+game.seed);
            staffParking(lot,outbound?1:-1,286+next%71-n%71-length);
          }
          for(let band=Math.floor(near/parcelBandSize);band<=Math.floor(far/parcelBandSize);band++){
            if(!parcelBands.has(band))parcelBands.set(band,[]);
            parcelBands.get(band).push(lot);
          }
        }
      }
    }
    for(let block=-1;block<junctions.length;block++){
      const south=block<0?cityStart+125:junctions[block]+74;
      const north=block+1===junctions.length?desertStart-(game.dryLake?350:228):junctions[block+1]-76;
      for(const side of [-1,1]){
        for(let base=south,i=0,step;base<north-55;base+=step,i++){
          const approach=game.midtown && block<2;
          const salt=approach?0:citySalt;
          const n=parcelHash(i+block*11,side+salt);
          const outer=base>=coreStart;
          // Keep the last office blocks close to the kerb. Each side
          // steps down on its own schedule into the warehouse district.
          const fringe=smooth((base-desertStart+4530+(side>0?230:0))/2860);
          const rise=smooth((base-freightStart-800)/(game.legacy || desertStart-cityStart>20000?10700:2300))*
            (1-fringe)*(outer?.84+(n>>>8)%29*.01:1);
          step=Math.round(100*rise)+83+parcelHash(block*41+i,side+13+salt)%91;
          // Don't leave the unusably short remainder of a block as bare
          // land at a light. Extend its corner building to the return walk.
          if(north-base-step<(outer?72:58))step=north-base+2;
          const roofY=Math.min(north,base+step-2);
          if(outer && roofY-base<70)break;
          const corner=block>=0 && !i?'south':roofY===north && block+1<junctions.length?'north':null;
          const height=corner==='south'?roofY-base:Math.max(outer?68:47,roofY-base-(i%4===2?13:2)-Math.round(fringe*7));
          const road=roads(base),width=92+n%67+Math.round(rise*(190+n%93));
          // The building line clears the entire sidewalk even while the last
          // freeway lanes taper away along the length of the parcel.
          const service=outer && rise<=.15 && (base>desertStart-1980 || n%3!==0);
          const topRoad=roads(roofY),setback=[0,3,0,8,2][n%5]+
            (service?14+(n>>>11)%29:outer?(n>>>13)%13:0);
          const edge=side>0?Math.ceil(Math.max(road[1].right,topRoad[1].right))+23+setback:
            Math.floor(Math.min(road[0].left,topRoad[0].left))-25-setback;
          // Back lots follow a service alley, then the next street frontage.
          for(let depth=0;depth<5;depth++){
            const w=depth?128:width,offset=depth?width+17+(depth-1)*137:0;
            const x=side>0?edge+offset:edge-offset-w;
            const freight=service;
            const style=['warehouse','depot','freight','loading'][parcelHash(n+depth,block+side*7)%4];
            const parcel={left:x,right:x+w,near:roofY-height,far:roofY,side,depth,seed:n+depth*73,kind:(n+depth)%4,rise,freight,
              corner,style:freight?style:undefined};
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
    if(game.lake || cityStart>=horizon)return [];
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
  const localSolids=game.buildings.concat({left:-64,right:-42,near:5707,far:5717}); // park bench
  for(const bay of layout.marketBays){
    if(parcelHash(bay.row,bay.x)%6!==0)localSolids.push({left:bay.x-11,right:bay.x+11,near:bay.y-21,far:bay.y+21});
  }
  const corralRails=[
    {x:148.5,y:-29,angle:-.855,halfWidth:1.2,halfLength:15.3},
    {x:164.5,y:-11,angle:-.855,halfWidth:1.2,halfLength:15.3},
    {x:168,y:-30,angle:.727,halfWidth:1.2,halfLength:12.1},
    {x:153,y:-18,angle:-.84,halfWidth:8,halfLength:15}
  ];
  // The two visible strokes of bark begin at x and x+1. Leave the canopy
  // clear so a cart can skim beneath it without striking an invisible wall.
  const trunkRadius=1.5;
  // Clusters beyond the hard shoulder and in wide infields. Keep the
  // sightline under flyovers clear. Physics and paint share the same roots.
  function roadsideTrees(near,far,plant){
    if(!game.dryLake && near<desertStart && far>desertStart-230){
      // The last driveways open onto the tree line beside the interstate.
      for(const side of [-1,1])for(let bank=0;bank<2;bank++){
        const key=parcelHash(game.seed+bank,side+desertStart);
        const start=desertStart-181+bank*96+(key>>>7)%23;
        const span=side>0?71:58;
        for(let i=0;i<3+(key&1);i++){
          const h=parcelHash(key,i),y=start+(h>>>9)%47-21;
          const x=(side<0?-246:-22)+side*(33+key%span+i*23);
          if(y>=near && y<=far)plant(x,y,h);
        }
      }
    }
    for(let k=Math.floor((Math.max(near,12100)-170)/168);k<=Math.floor(far/168);k++){
      const key=parcelHash(k,220+game.seed),count=1+(key>>>8)%4;
      for(let i=0;i<count;i++){
        const h=parcelHash(key,i),y=k*168+24*i+h%31;
        if(y<near||y>far||y<12100||outsideFreeway(y,48)||Math.abs(y-12780)<70)continue;
        const j=interchangeAt(y);
        if(j && Math.abs(y-j.bridge)<410)continue;
        const sections=roads(y),east=sections.at(-1).right,west=sections[0].left;
        const woods=landscape(y,2);
        const normal=woods<.42;
        if(woods>.18){
          const cut=parcelHash(k+i,849);
          for(const sign of [-1,1]){
            const shoulder=sign<0?west:east;
            const edge=sign<0?88:71;
            const line=shoulder+sign*(edge+(cut%36));
            if(cut%100<woods*88)plant(Math.round(line),y,h+sign*9);
            if(cut%3 && woods>.75)plant(Math.round(line+sign*(37+(cut>>>5)%70)),y-8,h+sign*22);
          }
        }
        if(normal && key%5!==1)plant(Math.round(west-60-(h>>>11)%92),y,h);
        if(key%4===2 && y>17780 && landscape(y,0)>.98){
          const x=Math.round(east+106+(h>>>13)%64);
          if(Math.abs(x-trackX(y)-6)>34)plant(x,y,h+18);
        }
        if(j && key%3!==1 && sections[2].left-sections[1].right>108)
          plant(Math.round(sections[1].right+45+(h>>>18)%(Math.floor(sections[2].left-sections[1].right)-90)),y,h+29);
      }
    }
  }
  function treeContact(body,rx=bodyRadius(body,1,0),ry=bodyRadius(body,0,1)){
    const near=body.y-ry-trunkRadius,end=body.y+ry+trunkRadius;
    if(near>=cityStart && end<desertStart-230)return null;
    let result=null;
    const plant=(x,y,seed)=>{
      if(y<near || y>end || Math.abs(body.x-x-.5)>rx+trunkRadius || terrainAt(x,y)!=='grass')return;
      if(game.buildings.some(p=>x>p.left-3&&x<p.right+3&&y>p.near-3&&y<p.far+3))return;
      const hit=contactAxis({x:x+.5,y,halfWidth:trunkRadius,halfLength:trunkRadius},body);
      if(hit)result={...hit,x,y,tree:true,seed};
    };
    for(let i=Math.floor((near-240)/330);i<=Math.floor(Math.min(end,forkStart)/330);i++){
      const n=parcelHash(i),west=i*330+35+n%85,east=i*330+147+(n>>>8)%85;
      if(west<forkStart)plant(roadLeft-36-(n>>>16)%19,west,i);
      if(east<forkStart && (east<exitStart-42 || east>roadStart+42))
        plant(roadRight+(east<=lotEnd?32:38+n%16),east,i+19);
    }
    if(near<=5750&&end>=5670){plant(-58,5739,33);plant(-38,5734,41);plant(1,5674,23);}
    for(let i=Math.ceil((Math.max(near,forkEnd)-129)/290);i<=Math.floor(Math.min(end,freewayStart)/290);i++){
      const y=i*290+parcelHash(i,2)%130;
      if(y<forkEnd+12 || y>=freewayStart-95 || Math.abs(y-forkEnd-360)<=74)continue;
      const river=roads(y)[1];if(river)plant(Math.round(river.right)+29,y,i);
    }
    if(end>12100)roadsideTrees(near,end,plant);
    if(typeof Palms!=='undefined')Palms.roots(game,near,end,plant);
    return result;
  }
  function staticContact(body){
    const rx=bodyRadius(body,1,0),ry=bodyRadius(body,0,1);
    const city=!game.lake && body.y+ry>=cityStart-1030 && body.y-ry<=desertStart+(game.dryLake?-150:1050);
    const tree=treeContact(body,rx,ry);if(tree)return tree;
    if(city && Math.abs(body.y-cityStart+10)<ry+28){
      for(const side of [-1,1]){
        const x=side>0?-.5:-267.5;
        const hit=contactAxis({x,y:cityStart-10,halfWidth:2.5,halfLength:28},body,true);
        if(hit)return {...hit,x:x-side*2.5,y:Math.max(cityStart-38,Math.min(cityStart+18,body.y)),headwall:true};
      }
    }
    if(city && body.x+rx< -23+highwayX(body.y) && body.x-rx> -245+highwayX(body.y))return null;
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
  function apronEdge(p,y){
    const limit=p.side>0?p.left:-p.right;
    const margin=Math.min(y-p.near,p.far-y);
    const approach=Math.abs(y-(p.drive??Infinity));
    const kerb=(p.side>0?-22:246)+p.side*highwayX(y);
    const flare=Math.max(0,27-approach);
    const yard=limit-27+Math.round(Math.max(0,7-margin)**2/7);
    if(flare>=12)return kerb;
    return Math.min(yard,limit-27-(12-Math.sqrt(144-flare*flare)));
  }
  // Rounded returns where the driveway meets the sidewalk. Keep a small
  // island of grass between those curves and the flares at the loading bay.
  function apronMouth(p,y){
    const delta=Math.abs(y-(p.drive??Infinity));
    const kerb=(p.side>0?-22:246)+p.side*highwayX(y);
    const curb=kerb+shoulderWidth(y,p.side<0);
    if(delta>=27)return curb;
    if(delta<=15)return p.side>0?p.left:-p.right;
    return curb+12-Math.sqrt(144-(27-delta)**2);
  }
  function terrainAt(x,y) {
    const sections=roads(y),first=sections[0],last=sections.at(-1);
    if(!game.lake && y>=cityStart-44 && y<=cityStart+100 && (x<first.left-19 || x>=last.right+19)){
      if(Math.abs(y-canalY(x))<=24)return 'water';
      if(Math.abs(y-cityStart-72)<=7)return 'paved';
    }
    if((y>=cityStart-1030 && y<cityStart || !game.dryLake && y>=desertStart && y<desertStart+1050) &&
       (x<first.left-7 || x>last.right+7)){
      const parcels=cityParcels(y,y);
      for(const p of game.courts){
        if(y>=p.near && y<=p.far && x*p.s>=lotLip(p,y) && x*p.s<=p.front+p.bays*32+6)return 'paved';
      }
      for(const p of parcels){
        if(!p.edgeSite || y<p.near || y>p.far)continue;
        if(x>=p.left && x<p.right)return 'building';
        if(x*p.side>=apronEdge(p,y) && x*p.side<(p.side>0?p.left:-p.right))return 'paved';
        if(x*p.side<=apronMouth(p,y) &&
           (p.side>0?x>last.right:x<first.left))return 'paved';
      }
    }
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
      return y<desertStart-2000 || yard || Math.abs(y-cityJunction(y))<=76?'paved':'grass';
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
      const cart={x,y,angle,halfWidth:7,halfLength:9.5};
      const trunk=treeContact(cart);
      if(trunk){
        // Stop at the first point of contact along the roll, even on a
        // diagonal approach. The tree starts moving only once we get there.
        let lo=0,hi=1;
        for(let j=0;j<12;j++){
          const t=(lo+hi)/2;
          cart.x=prev.x+tx*t;cart.y=prev.y+ty*t;cart.angle=blend(prev.angle,angle,t);
          if(treeContact(cart))hi=t;else lo=t;
        }
        const rest={x:prev.x+tx*lo,y:prev.y+ty*lo,angle:blend(prev.angle,angle,lo)};
        game.runoffTree={x:trunk.x,y:trunk.y,seed:trunk.seed,delay:(lo?i:i-1)/30};
        while(poses.length<=30)poses.push(rest);
        break;
      }
      poses.push({x,y,angle});
    }
    game.runoff=poses;game.crashReason='grass';game.state='crash';
  }
  function contact(kind, car, side, along,wall=null,patch=null) {
    let x=game.x,y=game.distance+7,hitSide='front';
    const vx=game.velocity-(car?.vx||0),vy=game.forwardSpeed-(car?.vy??car?.speed??0);
    let force=Math.hypot(vx,vy),panelForce=0;
    if (car) {
      const hw=car.halfWidth??11,hl=car.halfLength??21;
      const lateral=Math.abs(side)/(hw+5)>Math.abs(along)/(hl+8);
      const local=Math.sign(side)*(lateral?hw:Math.min(hw-1,Math.abs(side)));
      const longitudinal=Math.sign(along)*(lateral?Math.min(hl-1,Math.abs(along)):hl);
      const a=car.angle||0;
      x=car.x+local*Math.cos(a)+longitudinal*Math.sin(a);
      y=car.y-local*Math.sin(a)+longitudinal*Math.cos(a);
      if(patch){x=patch.x;y=patch.y;}
      hitSide=lateral?(side<0?'left':'right'):(along>0?'front':'rear');
      if (car.facing==='down') hitSide=({left:'right',right:'left',front:'rear',rear:'front'})[hitSide];
      // Only the velocity into this face crushes it. A glancing pass
      // leaves a rub even when almost all the speed is along the panel.
      const across=vx*Math.cos(a)-vy*Math.sin(a),forward=vx*Math.sin(a)+vy*Math.cos(a);
      const incoming=lateral?-Math.sign(side)*across:-Math.sign(along)*forward;
      force=Math.hypot(Math.max(0,incoming),.1*(lateral?forward:across));
      // A corner snag redirects some tangential motion, but skimming a
      // door at speed should not crush it like a head-on collision.
      if(patch){
        const closing=Math.max(0,vx*patch.nx+vy*patch.ny);
        const scrape=Math.abs(vx*patch.ny-vy*patch.nx);
        force=Math.hypot(closing,.16*scrape);
      }
      // The wire basket yields first. Harder closing speeds, particularly
      // oncoming traffic, can exhaust that travel and fold the bumper.
      const crush=kind==='traffic'?smooth((force-lotCruise)/95):0;
      panelForce=game.distance>=freewayEnd && !game.legacy?
        Math.min(180,force*blend(lateral?.31:.44,.75,crush)):force*blend(.13,.62,crush);
    } else if(wall) {
      x=wall.x;y=wall.y;hitSide=wall.nx>0?'left':wall.nx<0?'right':'front';
      if(!wall.post && !wall.tree)force=Math.hypot(vx*wall.nx+vy*wall.ny,.15*(vy*wall.nx-vx*wall.ny));
    }
    const detachable=!car?.boat && car?.club!=='bike' && panelForce>92 && (hitSide==='front'||hitSide==='rear');
    game.impact={kind,vehicle:car,vehicleId:car?.id??null,side:hitSide,x,y,wall,patch,force,panelForce,detached:detachable,
      vx:game.velocity,vy:game.forwardSpeed,carX:car?.x??null,carY:car?.y??null};
    if(car?.club==='bike')MotorClub.dismount(game,car,game.velocity,game.forwardSpeed,Math.sign(car.x-game.x));
    if(!car || panelForce>45 || game.distance>=freewayEnd){
      const panel=car?hitSide:wall?.tree?'tree':wall?.post?'post':'curb';
      shedParts(car,x,y,panel,Math.min(150,game.distance>=freewayEnd?Math.max(force*.83,panelForce):car?panelForce:force),detachable);
    }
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
    if(y<freewayStart-16 || Math.abs(x+134-highwayX(y))>43) return null;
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
  function panelGap(car,dx,dy,patch,turn=Math.round(game.turn*28)/28,pose=car) {
    const angle=(pose.angle||0)+(car.facing==='down'?Math.PI:0);
    const ca=Math.cos(angle),sa=Math.sin(angle),relative=turn-angle;
    const cs=Math.cos(relative),sn=Math.sin(relative);
    const x=dx*ca-dy*sa,y=-dx*sa-dy*ca;
    const cart=basket.map(([u,v])=>[x+u*cs-v*sn,y+u*sn+v*cs]);
    const end=car.federal?26:car.model===2?23:21,front=car.federal?-25:-22,w=car.federal?12:11;
    const body=car.boat?[[-1,-27],[1,-27],[9,-10],[11,3],[10,20],[3,24],[-3,24],[-10,20],[-11,3],[-9,-10]]:
      car.club==='bike'?MotorClub.bikeHull:[[-7,front],[7,front],[w,front+4],[w+1,-5],[w,end-4],[7,end],[-7,end],[-w,end-4],[-w-1,-5],[-w,front+4]];
    let gap=-Infinity;
    for(const [outline,other] of [[body,cart],[cart,body]]) {
      for(let i=0;i<outline.length;i++) {
        const a=outline[i],b=outline[(i+1)%outline.length];
        const nx=b[1]-a[1],ny=a[0]-b[0];
        let nearest=Infinity;
        for(const p of other) nearest=Math.min(nearest,(p[0]-a[0])*nx+(p[1]-a[1])*ny);
        const norm=Math.hypot(nx,ny),distance=nearest/norm;
        if(distance>gap){
          gap=distance;
          if(patch){
            const sign=(outline===body?-1:1)/norm;
            patch.nx=(nx*ca-ny*sa)*sign;
            patch.ny=(-nx*sa-ny*ca)*sign;
          }
        }
      }
    }
    if(gap<=0 && patch){
      // Clip the wire basket against the painted car outline, only on
      // the contact tick. A near corner and the centre of a bumper can
      // have the same penetration but lift completely different wheels.
      let overlap=cart;
      for(let i=0;i<body.length && overlap.length;i++){
        const a=body[i],b=body[(i+1)%body.length],clipped=[];
        const dist=p=>(p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]);
        let prev=overlap.at(-1),dp=dist(prev);
        for(const point of overlap){
          const d=dist(point);
          if((dp<=0)!==(d<=0)){
            const t=dp/(dp-d);
            clipped.push([blend(prev[0],point[0],t),blend(prev[1],point[1],t)]);
          }
          if(d<=0)clipped.push(point);
          prev=point;dp=d;
        }
        overlap=clipped;
      }
      if(overlap.length){
        const xs=overlap.map(p=>p[0]),ys=overlap.map(p=>p[1]);
        const u=(Math.min(...xs)+Math.max(...xs))*.5,v=(Math.min(...ys)+Math.max(...ys))*.5;
        patch.x=pose.x+u*ca-v*sa;patch.y=pose.y-u*sa-v*ca;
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
    const patch={};
    const clearance=panelGap(car,dx,dy,patch);
    if (clearance<=0) {
      if(car.club==='bike' && !car.wreck && MotorClub.contact(game,car,wreck)){
        game.damage.people++;car.cartChainUntil=game.elapsed+2.2;return;
      }
      if(car.club==='bike' && car.scattered)return;
      contact(kind,car,side,along,null,patch.x==null?null:patch);
    } else if (!car.closeAwarded && !car.boat) {
      if(clearance<=4 && !car.close) {
        car.close=true;car.flinchSide=Math.sign(car.x-game.x)||1;
      }
      // Confirm the cart has cleared the whole vehicle before showing a near
      // miss. A momentary gap while still alongside can close again next frame.
      const passed=Math.abs(along)>(car.federal?44:41);
      if(car.close && clearance>5 && passed && !car.closeAwarded) {
        car.closeAwarded=true;
        car.flinchAt=game.elapsed;
        if(!game.dryLake && game.distance>=freewayEnd && !car.unit && !car.wreck &&
           !car.disabled && Math.abs(car.vy)>14 && ++game.discovery.passes>=3)game.discovery.earned=true;
      }
    }
  }
  function trafficXAt(car,time,y,check=car.evasion && evasionAt(car.evasion,time),forecast=true) {
    const change=car.laneChange;
    let x=laneX(car.lane,car.branchLane,y);
    if(change) {
      const t=steerTravel((time-change.start)/change.duration,change.bias);
      x=blend(freewayPosition(change.from,y),freewayPosition(change.to,y),t);
    }
    if(car.ramp) x+=serviceOffset(y)-highwayX(y);
    x+=car.offset+(check?.x??0);
    return forecast && car.swerve?swerveAt(car,time,y,x)?.x??x:x;
  }

  // Describe the entire maneuver in the cart's moving frame, including the
  // return to a passing line. Every endpoint has matching position and speed.
  function planEntry(p,dt){
    // The cart has already advanced this tick. Start the curve at the
    // cruiser's last physics sample, with both components of its velocity.
    const start=game.elapsed-dt;
    return {start,startX:p.x,lead:p.y-distanceAt(start),entrySpeed:p.speed-speedAt(start),entryX:p.vx||0};
  }
  function patrolPose(plan,age) {
    const u=Math.min(1,age/plan.cross),entry=plan.cross*u*(1-u)*(1-u);
    const lateral=entry*(plan.entryX||0),roll=entry*(plan.entrySpeed||0);
    if(plan.pit) {
      if(age<plan.cross) {
        const k=smooth(u);
        return {phase:'flank',x:blend(plan.startX,plan.flank,k)+lateral,lead:blend(plan.lead,-26,k)+roll};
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
    if(age<plan.cross) return {phase:plan.shift?'reposition':'intercept',
      x:blend(plan.startX,plan.aim,smooth(u))+lateral,
      lead:plan.lead+roll};
    if(plan.shift) return {phase:'pursuit',x:plan.aim,lead:plan.lead};
    const braking=age-plan.cross;
    if(braking<plan.brake) return {phase:'brake',x:plan.aim,
      lead:blend(plan.lead,plan.trail,smooth(braking/plan.brake))};
    return {phase:'recover',x:blend(plan.aim,plan.home,smooth((braking-plan.brake)/plan.returnTime)),lead:plan.trail};
  }

  function clearPatrolPath(plan,road,partner) {
    let leftExit=plan.aim-32>=road.left+8,rightExit=plan.aim+32<=road.right-8;
    for(let t=0;t<plan.duration+.12;t+=.12) {
      const pose=patrolPose(plan,Math.min(t,plan.duration));
      const time=plan.start+t, y=distanceAt(time)+pose.lead;
      // Reserve space for the second cruiser as it closes from behind.
      // Only extrapolate steering for the first part of a lane change.
      if(partner && !partner.wreck && t<1.45 &&
          Math.abs(pose.x-partner.x-partner.vx*Math.min(.48,t))<29 &&
          Math.abs(y-partner.y-partner.vy*t)<60)return false;
      if(plan.transfer) {
        // Check the whole cruiser against both barrier ends along its path.
        if(pose.x>highwayX(y)-161 && pose.x<highwayX(y)-107 && crossoverClearance(y)<36) return false;
        const other=plan.partner;
        if(other && Math.abs(pose.x-other.x)<30 && Math.abs(pose.lead-(other.y-game.distance))<64) return false;
      }
      for(const car of game.traffic) {
        const slide=car.wreck?(1-Math.exp(-2.8*(time-car.wreck.time)))/2.8:0;
        const check=car.evasion && evasionAt(car.evasion,time);
        let cy=car.wreck?car.wreck.y+car.wreck.vy*slide:car.encounterY+car.speed*(time-car.encounterTime)+(check?.y??0);
        if(car.brake) {
          const b=car.brake,u=Math.min(1,(time-b.time)/b.duration);
          cy=b.y+b.speed*b.duration*(u-u*u*.5);
        }
        if(Math.abs(cy-y)>67) continue;
        const cx=car.wreck?car.wreck.x+car.wreck.vx*slide:trafficXAt(car,time,cy,check);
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

  function alignPursuitBody(p,dt,tangent=0) {
    // Keep the road's own curvature. Use the same foreshortening as
    // commuter cars for the part of the turn made by the driver.
    const travel=Math.hypot(p.vx,p.vy)*dt;
    const relative=Math.atan2(p.vx,Math.max(1,p.vy))-tangent;
    const target=tangent+(p.federal?.27:.30)*Math.tanh(3*relative);
    p.angle+=(target-p.angle)*(-Math.expm1(-travel/(p.federal?19:14)));
  }

  // Price in the distance needed to straighten the steering. Easing off
  // before the centre of the next lane prevents a second corrective swerve.
  function steerUnit(p,goal,dt,emergency=false){
    const limit=emergency?245:p.federal?159:192;
    const change=goal-p.vx,rate=emergency?10:p.federal?6.5:8;
    p.vx+=Math.sign(change)*Math.min(limit*dt,Math.abs(change)*(-Math.expm1(-rate*dt)));
    const max=Math.max(0,p.speed)*(p.federal?.44:.5);
    p.vx=Math.max(-max,Math.min(max,p.vx));
  }

  function coastUnit(p,dt){
    steerUnit(p,0,dt);
    p.y+=p.speed*dt;p.vy=p.speed;p.x+=p.vx*dt;
  }

  function advancePlan(p,dt) {
    const age=game.elapsed-p.plan.start,pose=patrolPose(p.plan,age);
    const intent=patrolPose(p.plan,Math.min(p.plan.duration,age+.49));
    signalUnit(p,intent.x-p.x);
    if(pose.phase==='intercept' && intent.phase==='brake')p.lampsUntil=game.elapsed+.47;
    const y=game.distance+pose.lead;
    if(age>0 && dt>0) {p.vx=(pose.x-p.x)/dt;p.vy=(y-p.y)/dt;p.speed=p.vy;}
    p.x=pose.x;p.y=y;p.phase=pose.phase;
    alignPursuitBody(p,dt);
    return age>=p.plan.duration;
  }

  function paceCart(p,dt,target,catchup) {
    const surplus=Math.max(-65,Math.min(catchup,(target-(p.y-game.distance))*1.15));
    const delta=game.forwardSpeed+surplus-p.speed;
    p.speed+=Math.max(-98*dt,Math.min(98*dt,delta));
    coastUnit(p,dt);
  }

  function followAcross(p,partner,dt) {
    if(!p.plan?.transfer) {
      const center=highwayX(game.distance)-134,headingWest=game.x<center-14,headingEast=game.x>center+14;
      if(p.plan || partner?.plan || (p.west?!headingEast:!headingWest) ||
        game.elapsed<(p.nextTransfer||0) || Math.abs(p.speed-game.forwardSpeed)>22) return false;
      p.nextTransfer=game.elapsed+.14;
      const west=!p.west,road=roads(p.y)[west?0:1];
      const mid=(road.left+road.right)*.5,offset=Math.min(52,(road.right-road.left)*.25);
      let aim=mid+(west?offset:-offset);
      if(partner?.west===west) aim=partner.homeX<mid?mid+offset:mid-offset;
      const cross=Math.max(1.42,Math.abs(aim-p.x)/80);
      const plan={...planEntry(p,dt),transfer:true,shift:true,partner,partnerLead:partner?partner.y-game.distance:0,aim,
        cross,duration:cross};
      if(!clearPatrolPath(plan,road)) return false;
      p.plan=plan;
    }
    if(advancePlan(p,dt)) {
      p.homeX=p.plan.aim;p.west=!p.west;p.plan=null;p.phase='pursuit';
    }
    return true;
  }

  function sideChase(p,partner,dt) {
    const time=game.elapsed,lead=p.y-game.distance,road=roads(p.y)[p.west?0:1];
    if(p.plan) {
      if(advancePlan(p,dt)) {
        p.plan=null;p.phase='pursuit';
        if(partner) game.attackingUnit=partner.unit;
      }
      return;
    }
    if(partner?.plan?.transfer) {paceCart(p,dt,partner.plan.partnerLead,72);alignPursuitBody(p,dt);return;}
    if(partner?.plan && p.west===partner.west){
      // Leave enough room for the lead car to fall back after a brake
      // check. Otherwise the second cruiser rear-ends it in an empty lane.
      paceCart(p,dt,-162,65);alignPursuitBody(p,dt);return;
    }
    const together=partner && p.west===partner.west;
    const attacking=!together || p.unit===game.attackingUnit;
    const onRoad=game.x>=road.left-4 && game.x<=road.right+4;
    const trail=partner?-53:-64;
    const target=partner && !together && !onRoad?-134:attacking || (!onRoad && !partner?.plan)?trail:70;
    // The supporting car holds its own passing line. Wait until the two
    // bodies are staggered before allowing a cross-lane move.
    if(attacking && !p.screened && !partner?.plan && onRoad && Math.abs(lead-trail)<8 && time>=p.nextTry &&
        (!together || partner.y-game.distance>63)) {
      p.nextTry=time+.16;
      const aim=Math.max(road.left+15,Math.min(road.right-15,game.x+game.velocity*.22));
      const side=p.x<aim?-1:1;
      let flank=aim+side*37;
      if(flank<road.left+13 || flank>road.right-13) flank=aim-side*37;
      const cross=Math.max(partner ? .81 : .98,Math.abs(flank-p.x)/62);
      const strike=partner ? .70 : .81,returnTime=Math.max(.94,Math.abs(aim-p.homeX)/61);
      const plan={...planEntry(p,dt),aim,flank,trail,home:p.homeX,pit:true,
        cross,strike,returnTime,duration:cross+strike+.94+returnTime};
      if(clearPatrolPath(plan,road,partner)) {
        p.plan=plan;p.aim=aim;p.attempts++;advancePlan(p,dt);return;
      }
    }
    paceCart(p,dt,target,partner?88:72);
    alignPursuitBody(p,dt);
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
  function moveLoose(dt){
    const p=game.loose;
    if(!p || p.homeY-game.distance>600)return;
    if(p.homeY<game.distance-380){game.loose=null;return;}
    if(!p.free){
      const u=Math.min(1,Math.max(0,.556+(game.elapsed-p.at-p.delay)/4.35));
      const s=smooth(u),ds=6*u*(1-u)/4.35;
      p.x=p.homeX+p.dir*103*s;
      p.y=p.homeY+5*Math.sin(s*Math.PI*1.45);
      p.vx=p.dir*103*ds;p.vy=5*Math.PI*1.45*Math.cos(s*Math.PI*1.45)*ds;
      p.angle=p.dir*(Math.PI/2-.215*Math.cos(s*Math.PI*1.45)+.044*Math.sin(s*15));
    }else{
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.angle+=p.spin*dt;
      const loss=Math.exp(-2*dt);
      p.vx*=loss;p.vy*=loss;p.spin*=loss;
    }
    // Find the middle of the actual overlap along the touching rails.
    // The offset is the moment arm for both carts, so a square collision
    // transfers momentum forward and clipping a corner spins the baskets.
    if(dt>0 && Math.abs(p.y-game.distance)<30){
      const a={x:game.x,y:game.distance,angle:game.turn,halfWidth:6.7,halfLength:9.7};
      const normal=contactAxis(a,p);
      if(normal){
        const {nx,ny,depth}=normal,tx=-ny,ty=nx;
        const d=(p.x-a.x)*tx+(p.y-a.y)*ty;
        const ra=bodyRadius(a,tx,ty),rb=bodyRadius(p,tx,ty);
        const arm=(Math.max(-ra,d-rb)+Math.min(ra,d+rb))*.5;
        const nose=bodyRadius(a,nx,ny)-depth*.5;
        const x=a.x+nx*nose+tx*arm,y=a.y+ny*nose+ty*arm;
        const co=Math.cos(p.angle),si=Math.sin(p.angle);
        p.hit=game.elapsed;
        contact('cart',p,(a.x-p.x)*co-(a.y-p.y)*si,(a.x-p.x)*si+(a.y-p.y)*co,null,{x,y,nx,ny,depth});
        return;
      }
    }
    const push=v=>{
      const hit=contactAxis(v,p);
      if(!hit)return;
      const {nx,ny,depth}=hit;
      p.free=true;
      p.x+=nx*(depth+.03);p.y+=ny*(depth+.03);
      const closing=Math.max(0,((v.vx||0)-p.vx)*nx+((v.vy||0)-p.vy)*ny);
      p.vx+=nx*closing*1.19;p.vy+=ny*closing*1.19;
      const arm=(p.y-v.y)*nx-(p.x-v.x)*ny;
      p.spin=Math.max(-7,Math.min(7,p.spin+arm*closing*.006));
    };
    for(const car of game.lotTraffic)if(Math.abs(car.y-p.y)<52)push(car);
    if(p.free)for(const car of game.parked)if(Math.abs(car.y-p.y)<52)push(car);
  }
  // The score and encounter clock stop on impact. This small, separate world
  // advances the bodies already on screen until their momentum dissipates.
  // The cart has a light, tall basket above a much heavier axle frame.
  // Resolve its end-over-end or side roll about that chassis, in addition
  // to the yaw and vehicle contacts in the road plane. Heights are pixels.
  function throwCart(cart,e){
    const dx=e.x-cart.x,dy=e.y-cart.y,co=Math.cos(cart.angle),si=Math.sin(cart.angle);
    const localX=dx*co-dy*si,localY=dx*si+dy*co;
    // Local right and forward are the two axes of the basket. Pitch and
    // roll share a pivot through the snagged rim, even for a corner hit.
    // A barrier runs along the road and catches from its normal direction.
    let x=localX/6.6,y=localY/9.3;
    if(e.wall && !e.wall.post && !e.wall.tree){
      x=.25*x-.75*(e.wall.nx*co-e.wall.ny*si);
      y=.25*y-.75*(e.wall.nx*si+e.wall.ny*co);
    }
    if(Math.hypot(x,y)<.01)y=1;
    const broadside=Math.abs(x)>Math.abs(y);
    const side=Math.sign(broadside?x:y);
    const length=side*Math.hypot(x,y),ux=x/length,uy=y/length;
    const normal=e.force;
    const road=Math.hypot(cart.vx,cart.vy);
    const force=Math.hypot(normal,road*(.18+.09*Math.abs(uy)));
    const energy=smooth((force-32)/195);
    const axis=6.7*Math.abs(ux)+9.1*Math.abs(uy);
    const omega=side*(1.8+energy*7.9+1.5*Math.abs(ux))*Math.sqrt(8.5/axis);
    const speed=Math.max(19+energy*76,axis*Math.abs(omega)+2);
    // A square strike has no twisting moment. Offset strikes get their
    // yaw from the impulse between the two bodies on the next fixed tick.
    cart.spin=0;
    cart.drag=.38;
    const crush=smooth((e.force-51)/151);
    const rim=[[-6.5,-8,14],[6.5,-8,14],[7.5,8,15],[-7.5,8,15]];
    const dents=rim.map(([x,y])=>{
      const load=crush*Math.max(0,1-Math.hypot(x-localX/.88,y+localY/.88)/16);
      return [-localX*.51*load,localY*.48*load,-5.3*load];
    });
    const points=[];
    for(const s of [-1,1]){
      for(const b of [-8.8,9.8])points.push([s*5.6,b,0]);
      points.push([s*8,10.5,16],[s*5.6,10,2]);
    }
    const r=cart.roll=e.tumble={axis,ux,uy,pivot:Math.atan2(uy,ux),broadside,energy,angle:0,rate:omega,h:7,vz:speed,z:0,age:0,
      points,rim,dents,crush,speed:road,slide:0,bounces:[],scuffs:[],landed:false};
    // The floor supports the lowest caster, lip or grip. Use the very
    // same bent wire endpoints for the ground solver and the renderer.
    r.corners=rim.map(p=>p.slice());
    points.push(...r.corners);
    support(r,0,true);
  }
  function support(r,a,save=false){
    const sn=Math.sin(a),cs=Math.cos(a);
    let d=-Infinity;
    for(const p of r.points){
      const x=p[0]*.88,y=-p[1]*.88,z=p[2]*.88-7;
      const reach=r.ux*x+r.uy*y;
      const down=reach*sn-z*cs;
      if(down<=d)continue;
      d=down;
      if(save){
        r.lever=reach*cs+z*sn;
        const shift=r.lever-reach;
        r.toeX=x+shift*r.ux;r.toeY=y+shift*r.uy;
        r.metal=p[2]>0;
      }
    }
    return d;
  }
  function contactFoot(cart){
    const r=cart.roll,si=Math.sin(cart.angle),co=Math.cos(cart.angle);
    return {x:cart.x+r.toeX*co+r.toeY*si,y:cart.y-r.toeX*si+r.toeY*co,
      metal:r.metal,time:r.age,vx:cart.vx,vy:cart.vy,angle:cart.angle};
  }
  function tumbleStep(cart,dt){
    const r=cart.roll;
    if(!r)return;
    r.age+=dt;
    if(r.age<.21){
      const fold=smooth(r.age/.081)*(1+.16*Math.sin(r.age*37)*Math.exp(-r.age*9));
      for(let i=0;i<4;i++)for(let j=0;j<3;j++)r.corners[i][j]=r.rim[i][j]+r.dents[i][j]*fold;
    }
    // A caught corner releases as the chassis rolls over. Settle onto
    // a real side, end or rim instead of balancing on a single vertex.
    const tilt=blend(r.pivot,r.broadside?0:Math.PI/2,smooth((r.age-.13)/.57));
    r.ux=Math.cos(tilt);r.uy=Math.sin(tilt);
    r.axis=6.7*Math.abs(r.ux)+9.1*Math.abs(r.uy);
    const gravity=243;
    if(!r.landed){
      r.angle+=r.rate*dt;
      r.h+=r.vz*dt-.5*gravity*dt*dt;
      r.vz-=gravity*dt;
      const base=support(r,r.angle,true),lever=r.lever;
      const closing=lever*r.rate-r.vz;
      if(r.h<=base){
        r.h=base;
        if(closing>0){
          // Angular impulse at the lowest corner. The first sharp contact
          // throws the opposite rim down, then the remaining energy bleeds off.
          const inertia=(r.axis*r.axis+49)*.49;
          const bounce=r.metal?.27:.37;
          const impulse=(1+bounce)*closing/(1+lever*lever/inertia);
          r.vz+=impulse;r.rate-=lever*impulse/inertia;
          // Friction acts at the foot of the cart. Opposite corners hit
          // at different times, turning a hard landing into a short skid.
          const ca=Math.cos(cart.angle),sa=Math.sin(cart.angle);
          const ux=r.ux*ca+r.uy*sa,uy=-r.ux*sa+r.uy*ca;
          const slip=cart.vx*ux+cart.vy*uy-r.rate*base;
          const friction=Math.min(Math.abs(slip)/(1+base*base/inertia),impulse*(r.metal?.24:.14))*Math.sign(slip);
          cart.vx-=friction*ux;cart.vy-=friction*uy;r.rate+=friction*base/inertia;
          r.rate=Math.max(-13,Math.min(13,r.rate));
          const heavy=closing>19;
          if(heavy && r.age-(r.bounces.at(-1)?.time??-1)>.065){
            r.bounces.push({...contactFoot(cart),speed:closing});
            r.rate*=.79;cart.spin*=.69;
            cart.vx*=.9;cart.vy*=.9;
          }
        }
        if(r.age>.25 && Math.abs(r.vz)<15 && Math.abs(r.rate)<4 || r.age>1.55){
          r.landed=true;r.vz=0;
          // Settle on the nearest stable face. A bent lip, handle and
          // rear wheels have different reaches, especially on the side.
          const target=Math.round((r.angle+r.rate*.05)/(Math.PI*.5))*Math.PI*.5;
          r.rest=target;
          let height=support(r,target);
          for(let k=-25;k<=25;k++){
            const angle=target+.014*k,h=support(r,angle);
            if(h<height){height=h;r.rest=angle;}
          }
        }
      }
      r.z=Math.max(0,r.h-base);
    }
    if(r.landed){
      const delta=r.rest-r.angle;
      r.rate+=(delta*190-20*r.rate)*dt;
      r.angle+=r.rate*dt;
      if(Math.abs(delta)<.002 && Math.abs(r.rate)<.03){r.angle=r.rest;r.rate=0;}
      r.h=support(r,r.angle,true);
      r.z=0;
    }
    r.speed=Math.hypot(cart.vx,cart.vy);
    r.slide=r.z<.65?r.speed:0;
    cart.drag=r.landed?2.85:r.z<.55?1.38:.38;
    if(r.slide>14 && r.age>.12 && r.age-(r.scuffs.at(-1)?.time??-1)>.023){
      r.scuffs.push(contactFoot(cart));
    }
    if(r.landed && r.speed<2.7){cart.vx=cart.vy=cart.spin=0;}
  }
  let crashWorld;
  function aftermath(seconds){
    const event=game.impact||game.runoff;
    if(!event)return null;
    const target=Math.max(0,Math.min(420,Math.round(seconds*120)));
    if(!crashWorld || crashWorld.event!==event || target<crashWorld.tick){
      const poses=new Map(),bodies=[];
      const parked=new Set([...game.parked,game.dinerCar,...game.staffCars]);
      const cart={x:game.x,y:game.distance,angle:game.turn,vx:game.velocity,vy:game.forwardSpeed,
        halfWidth:7,halfLength:game.runoffTree?9.5:10.5,inv:12,spin:0,drag:4.5};
      // The run detects the first occupied pixel after a step. Seat the wreck
      // on the approach side of that face before displaying the impact frame.
      if(event.wall)seatCartAtMedian(cart);
      if(event.kind==='cart'){
        cart.halfWidth=6.7;cart.halfLength=9.7;
        throwCart(cart,event);
      }else if(game.impact && game.distance>=roadStart && (event.kind==='traffic'||event.wall))throwCart(cart,event);
      if(event.kind==='boss'){cart.vy*=.24;cart.vx*=.38;cart.spin=event.side==='left'?1.9:-1.9;}
      bodies.push(cart);
      if(game.loose && Math.abs(game.loose.y-game.distance)<490){
        const other={...game.loose,drag:2,inv:12};
        if(event.kind==='cart'){
          throwCart(other,{x:event.x,y:event.y,force:event.force});
          event.second=other.roll;
          // Back up the sub-frame penetration without advancing the clock.
          for(const b of [cart,other]){
            const adjust=event.patch.depth*(b===cart?-.5:.5);
            b.x+=adjust*event.patch.nx;b.y+=adjust*event.patch.ny;
          }
        }
        poses.set(game.loose,other);bodies.push(other);
      }
      for(const v of [...parked,...game.lotTraffic,...game.traffic,...game.crossings,...game.feds,game.patrol,game.backup]){
        if(!v || Math.abs(v.y-game.distance)>Math.max(780,game.viewHeight||0)+200 || poses.has(v))continue;
        const fixed=parked.has(v)||v.phase==='parked'||v.moving===false;
        const b={x:v.x,y:v.y,angle:v.angle||0,vx:v.vx||0,vy:v.vy??v.speed??0,
          halfWidth:v.halfWidth??(v.federal?13:12),halfLength:v.halfLength??(v.federal?26:v.model===2?23:22),
          inv:fixed?0:v.club==='bike'?4:v.federal?.54:1,drag:v.wreck?2.8:cart.roll?.32:2.45,
          vehicle:v,brakeAt:v===event.vehicle?.055:.27+riderRoll(Math.round(v.y)+153)%34*.01,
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
      const camera={x:0,y:0,vx:game.velocity*.65,vy:game.forwardSpeed};
      const struck=poses.get(event.vehicle);
      if(struck && cart.roll && event.patch){
        // Start the impulse at contact, before the two bodies can travel
        // farther into each other. Resolve the shared patch in world axes.
        const {x,y,nx,ny}=event.patch;
        const closing=(cart.vx-struck.vx)*nx+(cart.vy-struck.vy)*ny;
        if(closing>0){
          const baskets=event.kind==='cart';
          const lever=b=>(y-b.y)*nx-(x-b.x)*ny;
          const inverseMoment=b=>3*b.inv/(b.halfWidth**2+b.halfLength**2);
          const torque=baskets?lever(cart)**2*inverseMoment(cart)+lever(struck)**2*inverseMoment(struck):0;
          const impulse=(baskets?1.27:1.075)*closing/(cart.inv+struck.inv+torque);
          for(const b of [cart,struck]){
            const dv=impulse*b.inv*(b===cart?-1:1);
            b.vx+=nx*dv;b.vy+=ny*dv;
            const rate=lever(b)*dv*(baskets?3:1)/(b.halfWidth**2+b.halfLength**2);
            const max=baskets?7:b===cart?3.8:1.25;
            b.spin+=Math.max(-max,Math.min(max,rate));
          }
        }
      }
      const tow=[];
      for(const v of game.traffic){
        if(!(v.boat || v.towed) || !v.incident || v.incident.broken ||
            !poses.has(v) || !poses.has(v.incident.car))continue;
        const e=v.incident;
        if(v.towed && (e.car.wreck || v.wreck))continue;
        tow.push([poses.get(e.car),poses.get(v),v.towed?e.sign:1,v.towed?32:29]);
      }
      crashWorld={event,cart,bodies,poses,posts,cyclists,tow,camera,spare:poses.get(game.loose),tick:0};
    }
    const w=crashWorld,dt=1/120;
    while(w.tick<target){
      w.tick++;
      for(const b of w.bodies){
        if(!b.inv)continue;
        if(b.vehicle && w.cart.roll && !b.vehicle.wreck && w.tick*dt>b.brakeAt){
          b.braking=true;
          b.drag=Math.min(3.65,1.22+2*(w.tick*dt-b.brakeAt));
        }
        b.x+=b.vx*dt;b.y+=b.vy*dt;b.angle+=b.spin*dt;
        const loss=Math.exp(-b.drag*dt);b.vx*=loss;b.vy*=loss;b.spin*=loss;
      }
      tumbleStep(w.cart,dt);
      if(w.spare?.roll)tumbleStep(w.spare,dt);
      if(game.runoff){
        const frame=Math.min(30,w.tick/4),lo=Math.floor(frame),a=game.runoff[lo],b=game.runoff[Math.min(30,lo+1)];
        Object.assign(w.cart,{x:blend(a.x,b.x,frame-lo),y:blend(a.y,b.y,frame-lo),angle:blend(a.angle,b.angle,frame-lo),inv:0});
        if(game.runoffTree && w.tick/120>=game.runoffTree.delay)w.cart.vx=w.cart.vy=0;
      }
      w.bodies.sort((a,b)=>a.y-b.y);
      for(let pass=0;pass<4;pass++){
        for(const [truck,load,sign,arm] of w.tow)hitch(truck,load,sign,arm);
        for(let i=0;i<w.bodies.length;i++){
          const a=w.bodies[i];
          for(let j=i+1;j<w.bodies.length;j++){
            const b=w.bodies[j];if(b.y-a.y>65)break;
            if(a.inv+b.inv===0)continue;
            if(a.roll || b.roll){
              const body=a.roll?b:a,air=a.roll||b.roll;
              if(body.roll?Math.abs(air.z-body.roll.z)>15:air.z>(body.vehicle?.federal?24:body.vehicle?.club==='bike'?10:18))continue;
            }
            let hit=contactAxis(a,b);
            if(!hit)continue;
            // The rectangular broad phase includes empty bumper corners.
            // Keep using the exact paint outline during separation so those
            // corners cannot shove the basket several pixels at once.
            const body=a.roll?b:b.roll?a:null;
            if(body?.vehicle && body.vehicle===event.vehicle) {
              const p=w.cart,face={};
              const gap=panelGap(body.vehicle,p.x-body.x,p.y-body.y,face,p.angle,body);
              if(gap>=0)continue;
              const sign=a===p?1:-1;
              hit={nx:sign*face.nx,ny:sign*face.ny,depth:Math.min(-gap,.13)};
            }
            const {nx,ny,depth}=hit,mass=a.inv+b.inv;
            a.x-=nx*(depth+.04)*a.inv/mass;a.y-=ny*(depth+.04)*a.inv/mass;
            b.x+=nx*(depth+.04)*b.inv/mass;b.y+=ny*(depth+.04)*b.inv/mass;
            const offset=(b.y-a.y)*nx-(b.x-a.x)*ny;
            const spanA=bodyRadius(a,-ny,nx),spanB=bodyRadius(b,-ny,nx);
            // Apply the impulse through the overlapping part of the bumper.
            // Positive angles turn from world +Y toward +X.
            const patch=(Math.max(-spanA,offset-spanB)+Math.min(spanA,offset+spanB))*.5;
            const armA=patch,armB=patch-offset;
            const rotA=3*a.inv/(a.halfWidth**2+a.halfLength**2),rotB=3*b.inv/(b.halfWidth**2+b.halfLength**2);
            const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny+a.spin*armA-b.spin*armB;
            if(closing<=0)continue;
            const impulse=1.08*closing/(mass+rotA*armA**2+rotB*armB**2);
            a.vx-=nx*impulse*a.inv;a.vy-=ny*impulse*a.inv;
            b.vx+=nx*impulse*b.inv;b.vy+=ny*impulse*b.inv;
            a.spin-=armA*impulse*rotA;b.spin+=armB*impulse*rotB;
            const limit=a.roll && b.roll?7:4.6;
            if(a.roll)a.spin=Math.max(-limit,Math.min(limit,a.spin));
            if(b.roll)b.spin=Math.max(-limit,Math.min(limit,b.spin));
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
          if(a.y>=freewayStart-28 && (a.y<cityStart || a.y>desertStart-100) && (Math.abs(a.x+134-highwayX(a.y))<70 || a.y<freewayEnd)){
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
      if(w.cart.roll){
        // Carry the camera's approach velocity through contact. It follows
        // the centre of mass, so a ricochet never reverses the view in one frame.
        const cam=w.camera,p=w.cart;
        const fx=(p.x-game.x)*.76,fy=(p.y-game.distance)*.76;
        cam.vx+=(p.vx*.76+6*(fx-cam.x)-cam.vx)*13*dt;
        cam.vy+=(p.vy*.76+6*(fy-cam.y)-cam.vy)*13*dt;
        cam.x+=cam.vx*dt;cam.y+=cam.vy*dt;
      }
      if(w.tick===11){
        const p=w.cart;
        w.release={x:p.x,y:p.y,angle:p.angle,vx:p.vx,vy:p.vy,roll:p.roll?{...p.roll}:null};
      }
    }
    return w;
  }
  function vehicleContact(a,b) {return !!contactAxis(a,b);}
  // A driver dodging the cart can take another vehicle with them. Follow
  // that particular collision through a short pileup, once per vehicle.
  function countWreck(v){
    if(v.wreck || v.boat || v.cartChainUntil!=null)return;
    v.cartChainUntil=game.elapsed+2.2;
    if(v.club==='bike')game.damage.people++;
    else game.damage.wrecks++;
  }
  function causedByCart(v){
    if(v.wreck)return v.cartChainUntil>game.elapsed;
    if(Math.abs(v.y-game.distance)>180)return false;
    const turn=v.evasion||v.swerve;
    return !!(turn && game.elapsed>=turn.start && game.elapsed-turn.start<1.9 || v.retaliate || v.close ||
      (v.flinchAt!=null && game.elapsed-v.flinchAt<1.15));
  }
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
    const massA=a.club==='bike'?.24:a.federal?1.85:1,massB=b.club==='bike'?.24:b.federal?1.85:1;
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
    if(closing>10 && (causedByCart(a)||causedByCart(b))){
      countWreck(a);countWreck(b);
    }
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
    const avoid=p.avoid,road=roads(p.y)[p.x<-134?0:1];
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
    const turnLimit=Math.min(86,p.speed*.5);
    signalUnit(p,avoid.aim===null?0:avoid.aim-p.x);
    const lateral=avoid.aim===null?0:Math.max(-turnLimit,Math.min(turnLimit,(avoid.aim-p.x)*3.25));
    // While waiting for passing space, match a rolling vehicle rather than
    // braking to a standstill. Reserve a bumper gap even at zero speed.
    const gap=threat.y-p.y;
    const limit=Math.sqrt(Math.max(0,threat.vy||0)**2+2*156*Math.max(0,gap-68));
    const free=game.forwardSpeed+45;
    const target=Math.abs(p.x-threat.x)>33?free:Math.min(free,limit,Math.max(0,(threat.vy||0)+(gap-61)*1.43));
    if(target<p.speed-13)p.lampsUntil=game.elapsed+.19;
    p.speed+=Math.max(-204*dt,Math.min(83*dt,target-p.speed));
    steerUnit(p,lateral,dt,true);
    const from=p.x;
    p.vy=p.speed;p.y+=p.speed*dt;p.x+=p.vx*dt;
    const half=bodyRadius(p,1,0)+1;
    p.x=Math.max(road.left+half,Math.min(road.right-half,p.x));
    if(dt)p.vx=(p.x-from)/dt;
    alignPursuitBody(p,dt);
    if((gap< -54 || gap>300) && Math.abs(p.vx)<8) {
      p.avoid=null;p.turnSignal=null;p.phase='pursuit';p.homeX=p.x;p.west=p.x<-134;
      p.readyAt=game.elapsed+.5;p.nextTry=p.readyAt;
    }
    return true;
  }
  function moveUnit(p,partner,dt) {
    const hazards=game.traffic.filter(v=>Math.abs(v.y-p.y)<350 &&
      (v.wreck || v.brake || !p.plan && v.y>p.y && Math.abs(v.x-p.x)<24));
    if(partner && (partner.wreck || partner.y>p.y && partner.vy<p.speed))hazards.push(partner);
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
    if(ramp?.id!=='service'){p.service=null;p.fork=null;return sections[1];}
    const j=interchangeAt(p.y);
    // A close cruiser must pick the slip road while both lanes still
    // share pavement. Use the last visible line, never the eventual exit.
    if(p.fork!==j && p.y>j.start+26){
      const clear=!p.screened && !blocksView(p);
      const reported=game.air && game.elapsed-game.air.taggedAt<1.7;
      const dx=game.x-highwayX(game.distance);
      const peeling=game.onService || dx> -57 && dx+game.velocity*.36> -32;
      const aligned=p.x>=ramp.left+bodyRadius(p,1,0)+1;
      p.service=!!(aligned && !p.retired && (clear||reported) && peeling);
      p.fork=j;
    }
    return p.service?ramp:sections[1];
  }
  function signalUnit(p,dx){
    const direction=dx<0?'left':'right';
    if(Math.abs(dx)>7 && p.turnSignal!==direction){
      p.signalSince=game.elapsed;p.turnSignal=direction;
    }else if(Math.abs(dx)<3 && game.elapsed-(p.signalSince??0)>.47)p.turnSignal=null;
  }
  function driveDistrict(p,dt,others) {
    const t=game.elapsed,d=game.distance;
    if(p.wreck){slideWreck(p,t);return;}
    p.plan=null;p.avoid=null;
    const sections=roads(p.y),openCentre=p.y>cityStart+90 && p.y<desertStart-150;
    if(openCentre && p.y>=desertStart-650){
      // Pick a side before the centre barrier returns.
      p.west=p.x<-134;p.strike=null;p.readyAt=t+2;
    }else if(openCentre){
      const west=game.x< -134;
      if(west!==p.west && Math.abs(game.x+134)>33 && Math.abs(p.y-cityJunction(p.y))>280){
        p.west=west;p.passLane=null;
      }
    }
    const road=pursuitRoad(p,sections);
    const ahead=roads(p.y+Math.max(32,p.speed*.4));
    const next=ahead.find(r=>r.id===road.id)||ahead[p.west?0:1];
    const lane=next.lanes;
    const inCity=p.y>cityStart-2600 && p.y<desertStart;
    const pullOff=p.retired;
    // One van commits to a reported position while its partner holds station.
    // The target stays fixed through the pass so the cart can break away.
    const taper=interchangeAt(p.y,250);
    const merging=p.service && taper && p.y>taper.end-970;
    const singleFile=!inCity && (lane.length===1 || merging);
    const lead=p.y-d;
    const air=game.air,reachable=openCentre || (game.x>=road.left-5 && game.x<=road.right+5);
    const leavingLine=p.strike && !openCentre && (p.strike.x<next.left+7 || p.strike.x>next.right-7);
    if(p.strike && (pullOff || !reachable || singleFile || leavingLine || t>p.strike.end)){
      p.strike=null;p.readyAt=t+2.5+riderRoll(p.unit*119+Math.floor(t*3))%28*.1;
    }
    if(p.federal && !p.strike && !p.screened && !underpass(game.distance,510) && !pullOff && reachable && !singleFile && t>=(p.readyAt||0) &&
        Math.abs(lead)<128 && Math.abs(lead)>47 && !game.feds.some(v=>v!==p && !v.wreck && v.strike)){
      const radio=air && air.order && t-air.order.time<8;
      // A complete warning and pass takes up to 3.7 seconds. Leave the
      // junction clear for cross traffic and hold any radio call until exit.
      const distance=inCity?cityJunction(d)-d:Infinity;
      const clear=distance< -185 || distance>720;
      const aim=radio?air.order.x:game.x+Math.max(-15,Math.min(15,game.velocity*.14));
      const room=openCentre || (aim>=next.left+7 && aim<=next.right-7);
      const clearLine=others.every(v=>v===p ||
        Math.abs(v.y+(v.vy||0)*.8-(p.y+p.speed*.8))>79 ||
        Math.abs(v.x+(v.vx||0)*.8-aim)>32);
      // A van uses a real opening and sticks to the line it signalled.
      if(clear && room && clearLine && (radio || Math.abs(p.speed-game.forwardSpeed)<42)){
        const warning=(radio?.38:.53)+Math.min(.22,Math.abs(aim-p.x)/345);
        p.strike={x:aim,fromAhead:lead>0,go:t+warning,end:t+warning+2.5,radio:!!radio};
        if(radio){air.answerX=aim;air.order=null;air.answered=t;}
      }
    }
    const strike=p.strike,active=strike && t>=strike.go;
    // Each supporting car has a different following distance. Two units
    // picking the same passing line would sideswipe one another on a ramp.
    const covering=game.feds.some(v=>!v.wreck && !v.retired);
    // Hold position through the taper. A lead car may brake-check on
    // the open freeway, but never where a connector loses its passing lane.
    // With only cruisers on the slip road, there is no convoy ahead
    // to leave space for. Stay in the mirror instead of braking for it.
    const trail=covering?(p.unit===3?65:p.unit===4?137:p.unit===1?211:280):
      p.unit===1?68:148;
    const targetLead=singleFile?(lead>0?104:-trail):
      p.federal?(active?(strike.fromAhead?-58:58):(p.unit===3?-71:89)):
      inCity || covering?(p.unit===1?-149:-232):p.unit===1?68:-86;
    const nearLane=lane.reduce((a,b)=>Math.abs(a.x-p.x)<Math.abs(b.x-p.x)?a:b).x;
    // Pick a lane, then follow its centre around the curve. A small
    // correction by the cart between the two lanes shouldn't reverse a pass.
    const farLane=lane.reduce((a,b)=>Math.abs(a.x-game.x)>Math.abs(b.x-game.x)?a:b);
    if(p.passRoad!==next.id || !lane[p.passLane]){
      p.passRoad=next.id;
      p.passLane=p.federal?lane.findIndex(l=>l.x===nearLane):lane.indexOf(farLane);
      p.nextPass=t+.42;
    }
    const choosePass=l=>{
      const i=lane.indexOf(l);
      if(p.passLane!==i){p.passLane=i;p.nextPass=t+1.12;}
    };
    const reroute=Math.abs(farLane.x-game.x)>Math.abs(lane[p.passLane].x-game.x)+16;
    if(!p.federal && t>=p.nextPass && reroute && Math.abs(lead)>56)choosePass(farLane);
    if(p.federal && !strike && !pullOff && lead<targetLead-30){
      const clear=l=>!others.some(o=>o.unit && o!==p && Math.abs(o.x-l.x)<34 &&
        o.y>p.y-60 && o.y<d+targetLead+58);
      if(t>=p.nextPass && !clear(lane[p.passLane])){
        const free=lane.filter(clear).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x));
        if(free.length)choosePass(free[0]);
      }
    }
    let aim=strike?active?strike.x:blend(nearLane,strike.x,.15):p.federal||p.unit===1?lane[p.passLane].x:lane[0].x;
    if(!p.federal && !inCity && !merging && lead>72 && !covering && reachable)aim=game.x+game.velocity*.16;
    if(!strike && !inCity && p.passUntil>t)aim=lane[p.passingLane]?.x??aim;
    const connector=interchangeAt(p.y,330);
    if(!strike && !p.west && connector && !p.service && p.fork!==connector &&
        p.y<connector.start+220 && game.x>road.right-42 && game.distance>connector.start-270 &&
        !p.screened)aim=lane.at(-1).x;
    // An officer breaking off the chase coasts in the current lane. Cutting
    // across the road to reach the shoulder would turn a getaway into a hit.
    if(pullOff)aim=p.x;
    if(merging)aim=lane[0].x;
    let speed=pullOff && !(merging && lead>0)?game.forwardSpeed*.55:
      game.forwardSpeed+Math.max(-55,Math.min(p.federal?89:65,(targetLead-lead)*1.25));
    p.brake=null;
    if(!strike && !pullOff && lead<0 && lead> -120 && targetLead>0 && Math.abs(p.x-game.x)<32){
      if(lane.length>1){
        if(t>=p.nextPass && reroute)choosePass(farLane);
        aim=lane[p.passLane].x;
      }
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
        // A committed van can brake, but lane selection mustn't redirect a
        // telegraphed pass into the lane the player just dodged into.
        aim=strike?aim:p.entryLane??nearLane;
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
      if(v.arrival!==undefined && !v.wreck && !v.through && !v.corner)continue;
      const gap=v.y-p.y,closing=p.speed-(v.vy||0);
      if(closing<=6 || gap<1 || gap>52+closing*(inCity?.95:1.35))continue;
      const eta=Math.min(1.25,Math.max(0,(gap-34)/closing));
      const vx=v.x+(v.vx||0)*eta;
      const predicted=p.x+(aim-p.x)*Math.min(1,eta*1.9);
      if(Math.abs(vx-predicted)>31 && Math.abs(vx-p.x)>26)continue;
      const free=lane.filter(l=>Math.abs(vx-l.x)>38 && others.every(o=>o===p || o===v ||
        Math.abs(o.x+(o.vx||0)*eta-l.x)>29 || Math.abs(o.y+(o.vy||0)*eta-(p.y+p.speed*eta))>55));
      if(v.unit && !v.wreck && Math.abs(v.x-p.x)<35 && gap<75+closing*1.25) {
        speed=Math.min(speed,Math.max(0,v.vy+(gap-76)*1.12));p.brake=true;
      } else if(free.length && gap>64){
        const pass=free.reduce((a,b)=>Math.abs(a.x-p.x)<Math.abs(b.x-p.x)?a:b);
        aim=pass.x;
        if(strike && Math.abs(aim-strike.x)>30){p.strike=null;p.readyAt=t+2.1;}
        // Hold the pass long enough for the rear axle to clear the slower
        // car. Track the lane, not a world x, through a bending connector.
        if(!inCity && !strike && !pullOff){
          p.passingLane=lane.indexOf(pass);p.passUntil=t+eta+.44;
        }
      }
      else {speed=Math.min(speed,Math.max(12,(v.vy||0)+(gap-43)*1.8));p.brake=true;}
    }
    const bound=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
    const nearNow=road.lanes.reduce((a,b)=>Math.abs(a.x-p.x)<Math.abs(b.x-p.x)?a:b);
    const pathShift=(lane[road.lanes.indexOf(nearNow)]?.x??nearNow.x)-nearNow.x;
    // Finish overtaking before returning across the cart's lane. In a
    // tightening turn the rear axle needs clearance, too.
    if(!strike && !pullOff && Math.abs(lead)<61 && Math.abs(p.x-game.x)>20){
      const side=Math.sign(p.x-game.x),clearX=game.x+side*33+(p.service?pathShift:0);
      if((aim-clearX)*side<0)aim=clearX;
    }
    aim=strike && openCentre?bound(aim,ahead[0].left+16,ahead[1].right-16):bound(aim,next.left+16,next.right-16);
    if(p.bikeBrakeUntil>t){speed=Math.min(speed,Math.max(0,p.speed-15));p.brake=true;}
    if(p.service && p.fork && !pullOff && p.y<p.fork.start+190){
      if(p.turnSignal!=='right'){p.turnSignal='right';p.signalSince=t;}
    }else signalUnit(p,pullOff?0:p.strike?p.strike.x-p.x:aim-pathShift-p.x);
    if(speed<p.speed-19)p.lampsUntil=t+.26;
    p.speed+=bound(speed-p.speed,-190*dt,91*dt);
    // Treat the lane's motion as the road tangent. Steer relative to it,
    // including during withdrawal, before the guardrail can catch the van.
    const look=Math.max(32,p.speed*.4);
    const bend=pathShift/look;
    const across=bend*p.speed;
    const gain=p.federal?2.52:2.78;
    if(pullOff && !merging)aim=p.x+pathShift;
    const desired=across+bound((aim-pathShift-p.x)*gain,-78,78);
    // Yield through the whole lane change, including to a partner in the
    // blind spot. A following vehicle keeps enough room to brake to rest.
    let steer=desired;
    for(const v of others){
      if(v===p || v.arrival!==undefined && !v.wreck)continue;
      const gap=v.y-p.y,dx=v.x-p.x;
      if(Math.abs(gap)<63 && Math.abs(dx)<52 && dx*(steer-across)>0)steer=across;
      if(gap<=0 || gap>300 || Math.abs(dx)>34)continue;
      const overtaking=!inCity && !v.unit && p.passUntil>t && Math.abs(aim-v.x)>37;
      const limit=Math.sqrt(Math.max(0,(Math.max(0,v.vy||0))**2+2*(overtaking?212:158)*Math.max(0,gap-65)));
      if(p.speed>limit){p.speed=Math.max(limit,p.speed-230*dt);p.brake=true;}
    }
    if(dt>0)p.speed=Math.min(p.speed,stopDistance/dt);
    const from=p.x;
    steerUnit(p,steer,dt,!!active);
    p.x+=p.vx*dt;p.vy=p.speed;p.y+=p.vy*dt;
    // Allow for both axles around the inside of a bend.
    const actual=roads(p.y),path=actual.find(r=>r.id===road.id)||actual[p.west?0:1];
    const half=bodyRadius(p,1,0)+2;
    // The two stripes overlap before the splitter starts. Let the axles
    // use the shared pavement, then ease in clearance for the taper.
    const gap=!p.west && actual[2]?actual[2].left-actual[1].right:Infinity;
    const clearance=half*smooth((gap+18)/31);
    const left=openCentre?actual[0].left+half:path.left+(p.service?clearance:half);
    const right=openCentre?actual[1].right-half:path.right-(!p.west&&!p.service?clearance:half);
    p.x=bound(p.x,left,right);
    if(dt)p.vx=(p.x-from)/dt;
    alignPursuitBody(p,dt,Math.atan(bend));
    p.homeX=p.x;p.phase=pullOff?'withdraw':active?'intercept':strike?'warning':'pursuit';
    p.lights=!pullOff || p.speed>game.forwardSpeed-30;
    for(const v of others){
      if(v===p || p.wreck || !collideVehicles(p,v))continue;
      p.lights=false;p.phase='wreck';if(v.unit){v.lights=false;v.phase='wreck';}break;
    }
  }
  // Dispatch has its own seeded draw sequence. Changing the response to an
  // incident must not reshuffle ordinary traffic or later route choices.
  let dispatch;
  function dispatchRoll() {return riderRoll(0x7d051000+dispatch.draw++)/4294967296;}
  function resetDispatch(practice) {
    game.heat=game.wanted=0;game.cooling=game.shielded=false;game.bayAt=null;
    dispatch={draw:0,layby:null,reportAfter:0,quietUntil:0,nextUnit:0,
      lastSeen:-Infinity,cleanAt:Infinity,bike:null,pileup:null,hidden:0};
    dispatch.scoutAt=Math.max(game.elapsed,timeAtDistance(freewayEnd-600))+dispatchRoll()*22;
    if(practice?.metres===1185)dispatch.scoutAt=game.elapsed;
    if(practice?.wanted && game.distance>=freewayEnd && !game.legacy)
      reportIncident(Math.min(5,practice.wanted)-.32);
  }
  // The paved pullout stays at the same point along this run, including
  // while the cruiser is moving away and the camera is looking back.
  function laybyWidth(y,west){
    const bayCar=game.incident;
    if((bayCar?.kind==='merge' || bayCar?.kind==='yield') && !west){
      const dist=y-bayCar.stop;
      if(dist>=-200 && dist<=165)return Math.round(36*smooth((dist+200)/100)*smooth((165-dist)/132));
    }
    const help=game.assistance;
    if(help && help.west===west && Math.abs(y-help.at)<251){
      const along=y-help.at;
      return Math.round(33*smooth((250-Math.abs(along))/135));
    }
    const bay=dispatch?.layby;
    if(!bay || bay.west!==west || game.state==='ready')return 0;
    const dy=y-bay.at;
    return Math.round(34*smooth((dy+205)/135)*smooth((630-dy)/175));
  }
  function setHeat(value){
    const was=game.wanted;
    game.heat=Math.max(0,Math.min(5,value));game.wanted=Math.ceil(game.heat);
    const r=game.discovery;
    r.peak=Math.max(r.peak,game.wanted);
    if(was && !game.wanted){
      if(r.peak>=2 && !game.dryLake)r.earned=true;
      r.peak=0;
      game.cooling=game.shielded=false;dispatch.hidden=0;
      dispatch.quietUntil=game.elapsed+3;
      dispatch.scoutAt=game.elapsed+14+dispatchRoll()*16;
    }
  }
  // Trace both edges of the cart from the patrol car's windshield. Only
  // a body between the two can hide the cart, never an empty lane change.
  function blocksView(p){
    const x=game.x-p.x,y=game.distance-p.y;
    if(Math.abs(y)<60)return false;
    // On the avenue, a driver crossing between the cruiser and the
    // cart can break sight just as a carefully timed overtake can.
    for(const group of [game.traffic,game.crossings])for(const v of group){
      if(v.club==='bike'||v.boat||v.scattered||v.disabled||v.wreck)continue;
      const f=(v.y-p.y)/y;
      if(f<=0 || f>=1 || Math.abs(v.y-p.y)<24 || Math.abs(v.y-game.distance)<16)continue;
      const dx=Math.abs(v.x-p.x-f*x);
      if(dx>32)continue;
      // The roof spans more of a diagonal sight line than a head-on one.
      const slope=x/y,sn=Math.sin(v.angle||0),cs=Math.cos(v.angle||0);
      const span=9*Math.abs(cs+slope*sn)+14*Math.abs(sn-slope*cs);
      if(dx+5*f<span)return true;
    }
    return false;
  }
  function underDeck(){
    return typeof Flyovers!=='undefined' && Flyovers.sheltered(game);
  }
  function reportIncident(amount){
    const t=game.elapsed;
    if(!game.wanted){
      dispatch.lastSeen=t+3;
      dispatch.nextUnit=t;
      game.attackingUnit=1;
    }
    dispatch.cleanAt=t+56+dispatchRoll()*17;
    setHeat(game.heat+amount);
  }
  function cruiser(unit,x,y,west){
    return {id:unit===1?'highway-patrol':'highway-backup',unit,x,y,west,homeX:x,
      phase:'pursuit',brakesDodged:0,attempts:0,nextTry:0,readyAt:game.elapsed+1,
      trigger:game.elapsed,color:unit===1?'#35424c':'#414c50',model:unit-1,facing:'up',
      speed:game.forwardSpeed,vy:game.forwardSpeed,vx:0,angle:0,lights:true};
  }
  function postPatrol(){
    const y=game.distance+Math.max(810,(game.viewHeight||0)*.75+280);
    const west=game.x<highwayX(game.distance)-134;
    // Leave the gore, service lanes, junctions and the city taper clear.
    if(game.assistance && Math.abs(game.assistance.at-y)<980)return false;
    if(game.incident && Math.abs(game.incident.y-y)<830)return false;
    if(y<freewayEnd+200 || (y>cityStart-3400 && y<desertStart+1200) || game.onService || interchangeAt(y,740))return false;
    const road=roads(y)[west?0:1],x=west?road.left-17:road.right+17;
    if([y-210,y+660].some(at=>{
      const r=roads(at)[west?0:1];
      return r.left!==road.left || r.right!==road.right;
    }))return false;
    if(game.traffic.some(v=>Math.abs(v.y-y)<68 && Math.abs(v.x-x)<32))return false;
    dispatch.layby={at:y,west,x};game.bayAt=y;
    game.patrol=Object.assign(cruiser(1,x,y,west),{phase:'parked',speed:0,vy:0,lights:false});
    if(!west && typeof Incidents!=='undefined')Incidents.speedTrap(game,timeAtDistance(y));
    return true;
  }
  function sendUnit(unit,fleet){
    // Reinforcements join from below the camera in an open lane. Check the
    // next second too: a clear spawn right behind a truck isn't much use.
    const west=game.x<highwayX(game.distance)-134;
    const y=game.distance-Math.max(365,(game.viewHeight||0)*.31+85);
    const roadsHere=roads(y);
    const path=game.onService && roadsHere[2]?.id==='service'?roadsHere[2]:roadsHere[west?0:1];
    const lanes=path.lanes.filter(l=>fleet.every(v=>{
      if(Math.abs(v.x-l.x)>40 && Math.abs(v.x+(v.vx||0)*.85-l.x)>40)return true;
      const now=v.y-y,later=now+((v.vy||0)-game.forwardSpeed)*.92;
      return Math.min(now,later)>84 || Math.max(now,later)<-76;
    }));
    if(!lanes.length)return false;
    const free=lanes.filter(l=>Math.abs(l.x-game.x)>32 &&
      !fleet.some(v=>v.unit && Math.abs(v.x-l.x)<31));
    const options=free.length?free:lanes;
    const x=options[Math.floor(dispatchRoll()*options.length)].x;
    const car=cruiser(unit,x,y,west);
    car.service=path.id==='service';
    if(unit===1)game.patrol=car;
    else if(unit===2){game.backup=car;game.attackingUnit=2;}
    else game.feds.push(Object.assign(car,{id:'pursuit-van-'+(unit-3),federal:true,
      model:2,color:'#3d494d',lane:unit-3,encounterTime:game.elapsed}));
    return true;
  }
  const dispatchLevel=[0,1,2,4,5]; // Three stars bring the helicopter.
  function updateDispatch(dt){
    const t=game.elapsed,d=game.distance;
    if(game.legacy || d<freewayEnd-650)return;
    const cutoff=d-Math.max(755,(game.viewHeight||0)*.35+200);
    for(const field of ['patrol','backup'])if(game[field]?.y<cutoff)game[field]=null;
    for(let i=game.feds.length-1;i>=0;i--)if(game.feds[i].y<cutoff)game.feds.splice(i,1);
    const units=[game.patrol,game.backup,...game.feds].filter(Boolean);
    const parked=game.patrol;
    if(game.lake && d>=desertStart-700){
      // Losing radio contact doesn't despawn the pursuing cars. They brake
      // and fall behind on the straightaway as the helicopter pulls away.
      if(game.wanted)setHeat(game.heat-dt*1.32);
      for(const unit of units)if(!unit.wreck)unit.retired=true;
      return;
    }
    if(parked?.phase==='parked' && d>=parked.y+12 && !parked.wreck){
      if(parked.west===(game.x<-134) && !game.onService){
        parked.phase='joining';parked.trigger=t;parked.lights=true;
        reportIncident(.48);
      }else{
        parked.phase='missed';
        dispatch.scoutAt=t+10+dispatchRoll()*10;
      }
    }
    // Only a collision involving the cart, or a civilian wreck in its
    // immediate wake, is a report. Remote pileups and police crashes don't
    // perpetually renew an otherwise clean getaway.
    const bike=game.lastBikeHit,pileup=game.lastPileup;
    if(d>=freewayEnd && t>=dispatch.quietUntil){
      if(bike && bike!==dispatch.bike && bike.source==='cart')reportIncident(1.06);
      if(pileup && pileup!==dispatch.pileup && t>=dispatch.reportAfter &&
          pileup.force>12 && Math.abs(pileup.x-game.x)<65 && Math.abs(pileup.y-d)<130 &&
          !units.some(p=>p.wreck?.time===pileup.time) &&
          game.traffic.some(v=>v.wreck?.time===pileup.time && (v.reacted || v.close || v.closeAwarded))){
        reportIncident(.76);dispatch.reportAfter=t+3.2;
      }
    }
    dispatch.bike=bike;dispatch.pileup=pileup;
    if(!game.wanted && !units.length && t>=dispatch.scoutAt){
      if(d>=cityStart-600 && d<desertStart){
        // The dispatch only hears about an actual red-light violation.
        const crossing=cityJunction(d);
        if(crossing!==dispatch.reportedLight && d>=crossing-36 && d<crossing+4 &&
            signalColor(crossing,t)==='red'){
          dispatch.reportedLight=crossing;
          if(riderRoll(crossing+115)%3!==0)reportIncident(.52);
        }
      }else if(!postPatrol())dispatch.scoutAt=t+1.4;
    }
    if(game.wanted){
      let seen=false,hidden=false,separated=false;
      const junction=interchangeAt(d,580);
      if(junction && d<junction.start+30 && units.some(p=>p.lights && !p.wreck && !p.retired &&
         !p.west && Math.abs(p.y-d)<315))junction.chaseAt??=d;
      for(const p of units){
        p.screened=false;
        // A patrol can follow the ramp or the mainline. Only count a
        // miss once both are past the nose with real ground in between.
        if(junction && junction.decision!==null && p.fork===junction &&
           !p.retired && !p.wreck && p.lights && p.y>junction.start+355 &&
           Math.max(d,p.y)<junction.end-760 && !!p.service!==junction.decision){
          p.screened=true;separated=true;continue;
        }
        if(!p.lights||p.wreck||p.retired||Math.abs(p.y-d)>=305)continue;
        if(!(d>cityStart+90 && d<desertStart-100) &&
           (p.west!==(game.x<highwayX(d)-134)||!!p.service!==game.onService))continue;
        // A full occlusion costs this driver a moment to pick the cart
        // back out. A second cruiser with a clear view still sees it.
        const blocked=blocksView(p);
        p.blind=blocked?(p.blind||0)+dt:0;
        if(p.blind>=.20)p.reacquire=t+.86;
        if(blocked||t<p.reacquire){p.screened=true;hidden=true;}
        else seen=true;
      }
      const eye=game.air;
      const aerial=eye && eye.fade>.8 && !underDeck() &&
        Math.hypot((eye.beamX-game.x)/22,eye.beamLead/29)<1;
      dispatch.hidden=(hidden||separated)&&!seen&&!aerial?dispatch.hidden+dt:0;
      game.shielded=dispatch.hidden>=.20;
      if(seen)dispatch.lastSeen=t;
      const lost=t-dispatch.lastSeen>4.2;
      game.cooling=game.shielded || lost || t>dispatch.cleanAt;
      setHeat(game.heat+dt*(game.shielded?-.92:game.cooling?(lost?-.46:-.35):seen?.082:0));
    }
    // No respawning a wreck in place. Units that lose their assignment
    // peel off under braking and remain collidable until well out of view.
    for(const p of units){
      if(p.wreck || p.phase==='parked' || p.phase==='missed')continue;
      if(game.wanted<dispatchLevel[p.unit])p.retired=true;
    }
    if(!game.wanted || game.cooling || t<dispatch.nextUnit ||
       t-dispatch.lastSeen>1.5 && game.wanted<3)return;
    // If a high-level dispatch loses several vehicles at once, the federal
    // lead takes priority over replacing the two ordinary patrol cars.
    const unit=[3,4,1,2].find(i=>dispatchLevel[i]<=game.wanted && !units.some(v=>v.unit===i));
    if(!unit)return;
    const sent=sendUnit(unit,[...game.traffic,...game.crossings,...units]);
    dispatch.nextUnit=t+(sent?2.5+dispatchRoll()*1.7:.25);
  }
  function joinFromLayby(p,dt){
    const age=game.elapsed-p.trigger;
    if(age<.32)return;
    const road=roads(p.y)[p.west?0:1],x=p.west?road.left+26:road.right-26;
    const blocked=game.traffic.some(v=>{
      if(Math.abs(v.x-x)>37)return false;
      const gap=v.y-p.y,later=gap+((v.vy||0)-p.speed)*.88-36;
      return Math.max(gap,later)>-57 && Math.min(gap,later)<68;
    });
    // Signal first, roll along the shoulder, then merge into a real gap.
    p.turnSignal=p.west?'right':'left';
    if(!p.joinedAt && age>.92 && !blocked)p.joinedAt=game.elapsed;
    const delta=(p.joinedAt?game.forwardSpeed+53:blocked?65:105)-p.speed;
    p.speed+=Math.max(-140*dt,Math.min(101*dt,delta));
    p.y+=p.speed*dt;p.vy=p.speed;
    if(!p.joinedAt)return;
    const u=(game.elapsed-p.joinedAt)/1.26;
    const next=blend(p.homeX,x,smooth(u));
    p.vx=dt?(next-p.x)/dt:0;p.x=next;
    alignPursuitBody(p,dt);
    if(u>=1){p.phase='pursuit';p.turnSignal=null;p.homeX=p.x;}
  }
  function movePatrol(dt) {
    if(!game.patrol && !game.backup && !game.feds.length)return;
    const units=[game.patrol,game.backup,...game.feds].filter(Boolean);
    const fleet=[...game.traffic,...game.crossings,...units];
    for(const p of units){
      if(p.wreck){slideWreck(p,game.elapsed);continue;}
      if(p.phase==='parked' || p.phase==='missed')continue;
      if(p.phase==='joining'){joinFromLayby(p,dt);continue;}
      if(!p.plan && !p.avoid && !p.strike && game.elapsed-(p.signalSince??0)>.74)p.turnSignal=null;
      const mate=p===game.patrol?game.backup:game.patrol;
      const partner=mate && !mate.retired && mate.lights?mate:null;
      const urban=p.y>=cityStart-2100 && p.y<desertStart+(game.dryLake?0:1090);
      const ramp=p.service || interchangeAt(p.y,175);
      if(p.plan?.transfer){followAcross(p,partner,dt);continue;}
      if(p.retired || urban || ramp || p.federal || game.feds.some(v=>!v.wreck && !v.retired)){
        if(p.federal && !urban && !ramp && !p.retired && !p.strike && followAcross(p,null,dt))continue;
        driveDistrict(p,dt,fleet);
      }else moveUnit(p,partner,dt);
    }
  }
  function pursueLead(p,dt) {
    const d=game.distance,time=game.elapsed;
    if(followAcross(p,null,dt)) return;
    const heat=smooth((time-p.trigger)/85);
    const road=roads(p.y)[p.west?0:1],lead=p.y-d;
    const trail=blend(-77,-58,heat),ahead=p.attempts===0?82:blend(105,77,heat);
    const onExit=game.x>road.right+8 || game.x<road.left-8;
    const blockedPass=lead<0 && Math.abs(p.x-game.x)<28;
    if(!p.screened && !p.plan && !game.backup?.plan && !underpass(d,540) && time>=p.nextTry) {
      p.nextTry=time+.25;
      const shift=blockedPass && lead<trail+3 && time>=p.readyAt;
      if(shift || !onExit && lead>ahead-12 && time>=p.readyAt) {
        const mid=(road.left+road.right)/2;
        const offset=Math.min(52,(road.right-road.left)*.25);
        const alternate=p.homeX>mid?mid-offset:mid+offset;
        const aim=shift?alternate:Math.max(road.left+16,Math.min(road.right-16,game.x+game.velocity*blend(.18,.36,heat)));
        const cross=Math.max(1.15,Math.abs(aim-p.x)/blend(55,62,heat));
        const home=Math.abs(aim-p.homeX)<30?alternate:p.homeX;
        const returnTime=Math.max(1.2,Math.abs(home-aim)/62);
        const brake=blend(3.0,2.55,heat);
        const plan={...planEntry(p,dt),aim,trail,
          shift,cross,brake,home,returnTime,duration:shift?cross:cross+brake+returnTime};
        if(clearPatrolPath(plan,road,game.backup)) {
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
      coastUnit(p,dt);
      alignPursuitBody(p,dt);
    }
  }

  function moveAir(dt) {
    if(game.wanted<3) {
      if(game.air) {
        const a=game.air;
        a.lost=(a.lost||0)+dt;a.exposure=0;a.order=null;
        // Coast through a brief change of priority. On a recall, steer
        // back from the current position even during a partial fade.
        const leave=smooth((a.lost-.38)/1.45);
        a.beamLead-=68*leave*dt;a.lead-=80*leave*dt;a.beamX+=27*leave*dt;a.x+=31*leave*dt;
        a.fade=Math.max(0,a.fade-dt*.69*leave);
        if(!a.fade)game.air=null;
      }
      return;
    }
    const t=game.elapsed,sections=roads(game.distance);
    const target=game.onService && sections[2]?sections[2]:sections[game.x<-134?0:1];
    const mid=(target.left+target.right)*.5;
    if(!game.air) game.air={start:t,x:mid+175,beamX:mid+92,lead:-330,beamLead:-260,
      exposure:0,taggedAt:-Infinity,fade:0};
    const a=game.air,age=t-a.start,heat=1-Math.exp(-age/90);
    a.lost=0;a.fade=Math.min(1,a.fade+dt*.68);
    const approach=smooth(age/3.6),orbit=Math.sin(age*.49);
    const glide=(from,to,rate)=>from+Math.max(-rate*dt,Math.min(rate*dt,(to-from)*(-Math.expm1(-dt*7))));
    a.x=glide(a.x,blend(mid+175,mid+orbit*85,approach),166);
    a.lead=glide(a.lead,blend(-330,76+20*Math.cos(age*.66),approach),177);
    const sweeping=Math.sin(age*(.85+.001*Math.min(age,180)));
    const searching=t-a.taggedAt>7;
    const aim=game.x+(searching && a.exposure>.05?4:44)*sweeping;
    const speed=29+heat*17+106*smooth((Math.abs(game.x-a.beamX)-66)/130);
    a.beamX+=Math.max(-speed*dt,Math.min(speed*dt,(aim-a.beamX)*dt*2.5));
    a.beamLead=glide(a.beamLead,blend(-260,10*Math.cos(age*.77),approach),121);
    const sheltered=underDeck();
    const lit=!sheltered && searching && approach===1 && a.fade>.8 && Math.hypot((a.beamX-game.x)/22,a.beamLead/29)<1;
    a.exposure=sheltered?0:Math.max(0,a.exposure+(lit?1:-2)*dt);
    if(a.exposure>=1.45 && !game.cooling) {
      a.taggedAt=t;a.order={x:game.x,time:t};a.exposure=0;
      // A confirmed sighting can keep a search alive across a median gap,
      // but never cancels the clean-driving timeout.
      dispatch.lastSeen=t;
    }
  }

  function crossingPose(v,time){
    if(v.commuter)return {x:v.line,y:v.midpoint+(time-v.arrival)*v.cruise,vx:0,vy:v.cruise};
    if(v.fireRescue)return {x:v.line+(time-v.arrival)*v.cruise,vx:v.cruise};
    const age=time-v.release,roll=1.15;
    const u=Math.max(0,Math.min(1,age/roll));
    // Approach the queue, coast to a stop, and pull away on the green.
    const before=Math.min(0,time-v.stopTime),approach=Math.min(1,-before/1.4);
    const incoming=before< -1.4?before+.7:-.7*approach*approach;
    const travel=age<=0?incoming:age<roll?.5*roll*u*u:age-roll*.5;
    const speed=v.cruise*(age<=0?approach:u);
    if(v.leaveAvenue){
      // Start on the northbound stop bar. Pull straight ahead before
      // tracing a quarter circle into the eastbound cross-street lane.
      const r=43,s=v.cruise*travel-33,arc=Math.PI*r/2;
      const a=Math.max(0,Math.min(Math.PI/2,s/r));
      return {x:v.line+r*(1-Math.cos(a))+Math.max(0,s-arc),
        y:v.stopY+33+Math.min(0,s)+r*Math.sin(a),angle:a,
        vx:speed*Math.sin(a),vy:speed*Math.cos(a),turnSignal:s<arc?'right':null};
    }
    if(v.through)return {x:v.line,y:v.stopY+v.cruise*travel,vx:0,vy:speed};
    if(!v.corner)return {x:v.line+v.cruise*travel,vx:speed};
    // Both right turns share a 42 px radius. The front wheels follow the
    // bend and line up with the outside lane before the driver accelerates.
    const sign=Math.sign(v.cruise),radius=42,arc=radius*Math.PI/2;
    const along=Math.abs(v.cruise)*travel-v.runUp;
    const theta=Math.max(0,Math.min(Math.PI/2,along/radius));
    const out=Math.max(0,along-arc)/Math.abs(v.cruise);
    const boost=18*(1-Math.exp(-1.4*out));
    return {
      x:v.line+sign*(v.runUp+Math.min(0,along)+radius*Math.sin(theta)),
      y:v.junction-sign*(18+radius*(1-Math.cos(theta))+Math.max(0,along-arc)+18*out-boost/1.4),
      vx:speed*Math.cos(theta),vy:-(speed+sign*boost)*Math.sin(theta),
      angle:sign*Math.PI/2+theta,turnSignal:along<arc?'right':null
    };
  }
  // A driver leaves the curb after a pickup, or a local delivery pulls
  // in. Steering follows the front axle's path rather than sliding a car
  // sideways while it's standing still.
  function curbPose(v,t){
    const elapsed=t-v.serviceAt,dir=v.north?1:-1;
    const u=Math.max(0,v.taxi?elapsed:-elapsed);
    const speed=58*(1-Math.exp(-1.28*u)),travel=58*u-speed/1.28;
    const k=Math.min(1,travel/99);
    const tangent=6*k*(1-k)*12/99*(v.taxi?-1:1);
    const vy=dir*speed;
    return {
      x:v.curb-dir*12*smooth(k),y:v.stopY+dir*(v.taxi?travel:-travel),
      angle:Math.atan(tangent),vx:tangent*vy,vy,
      brake:v.taxi?elapsed<=0:elapsed>-1.25,
      turnSignal:v.taxi?(k<1?'left':null):elapsed<0?'right':'hazards'
    };
  }
  function cityStops(d,t){
    // At most one between two successive pairs of lights. Keep enough
    // pavement on either side for braking and sight lines.
    for(let i=0;i<junctions.length;i+=2){
      const end=junctions[i],start=i===0?cityStart:junctions[i-1];
      if(start>d+1120 || end<d || end-start<1320)continue;
      const bits=riderRoll(start^0x65800f);
      if(bits%100>=(i===0?78:60))continue;
      const stopY=Math.round((start+end)*.5)+(bits>>>6)%143-71;
      if(stopY-d>1060 || stopY<d-360 || game.lastPickup===stopY)continue;
      game.lastPickup=stopY;
      if(game.wanted>=4 || game.traffic.some(v=>Math.abs(v.y-stopY)<245))continue;
      const north=!!(bits&4096),taxi=!!(bits&8192);
      const at=timeAtDistance(stopY),serviceAt=at+(taxi?-.96:.16);
      const car={id:'curb-'+stopY,stopY,north,taxi,serviceAt,curb:north?-36:-232,
        facing:north?'up':'down',model:taxi?0:1,delivery:!taxi,signalSince:serviceAt-(taxi?2:3),
        color:taxi?'#c99542':['#d0c9ae','#839b92','#b2b7b6'][(bits>>>17)%3]};
      Object.assign(car,curbPose(car,t));game.crossings.push(car);
    }
  }
  // A loose platoon rolls between two signals. Plan it in world space
  // before it enters view, independently of which lane the cart takes.
  function avenueTraffic(d,t){
    for(let i=0;i<=junctions.length;i++){
      const tail=i===junctions.length;
      if(tail && (!i || game.dryLake))break;
      const end=tail?desertStart:junctions[i],start=i===0?cityStart:junctions[i-1],span=end-start;
      if(span<1320 || end<oldQuarterStart+700 || d>end || start>d+1300 || game.avenueSeen.has(end))continue;
      game.avenueSeen.add(end);
      const bits=riderRoll(end^0x136e12),busy=game.wanted>=3;
      const pickup=riderRoll(start^0x65800f);
      const service=i%2===0 && pickup%100<(i?60:78);
      const north=service && !!(pickup&4096);
      function add(slot,x,y,speed){
        const key=riderRoll(end+slot*71),cab=key%8===0;
        const v={id:'block-'+end+'-'+slot,commuter:true,line:x,midpoint:y,
          arrival:timeAtDistance(y),cruise:speed,angle:0,facing:speed>0?'up':'down',
          speed:0,color:cab?'#c49140':parkedPaint(x,y),model:cab?0:(key>>>7)%3,taxi:cab};
        Object.assign(v,crossingPose(v,t));
        if(v.y>d-460)game.crossings.push(v);
      }
      // The inner outbound lane stays open. The outer one serves both
      // storefronts and the preceding junction's right-turn traffic.
      const lead=Math.round(start+span*(.27+((bits>>>5)%11)*.01));
      if(bits%100<(busy?55:94)){
        add(1,-168,lead,-(57+(bits>>>8)%19));
        if(!tail && !busy && (!service || north) && (bits>>>11)%100<48)
          add(2,-220,lead+153+(bits>>>17)%142,-(49+(bits>>>14)%16));
      }
      if(!tail && !north && (bits>>>21)%100<(busy?29:82))
        add(3,-48,Math.round(start+span*.64)+(bits>>>12)%160-80,47+(bits>>>4)%15);
    }
  }
  // A single rescue vehicle gets the cross street's green. It replaces
  // both crossing rows. The second driver waits at the opposing stop bar
  // until it clears. Pick a lane long before the player can see the light.
  function rescueCrossing(y,arrival,phase,bits,t){
    if(game.legacy || phase<15.1 || phase>20.85 || arrival-game.lastRescue<94 ||
        game.wanted>=4 || game.ambulance || arrival-t<2.35)return false;
    const key=riderRoll(y^0x126bc9);
    if(key%100>=42)return false;
    const east=!!(key&128),sign=east?1:-1;
    const line=key&256?-100:-48;
    const velocity=sign*(88+(key>>>11)%5);
    const fire={id:'rescue-'+y,fireRescue:true,medic:true,junction:y,line,arrival,
      y:y-sign*18,vy:0,speed:0,angle:sign*Math.PI/2,cruise:velocity,
      facing:'up',color:'#a44236',model:2};
    // It arrives already at speed. Never send it through the red while
    // north/south traffic could still be leaving the intersection.
    if((phase-13)*Math.abs(velocity)<Math.abs(line-(east?-261:-7)))return false;
    const clear=(Math.abs(line-(east?-8:-260))+22)/Math.abs(velocity);
    const release=arrival+(phase+clear+.4<21?clear+.4:37.4-phase);
    const hold={id:'yield-'+y,junction:y,line:east?12:-280,arrival,
      release,stopTime:arrival-2.4,cruise:-sign*63,angle:-sign*Math.PI/2,
      y:y+sign*18,vy:0,speed:0,facing:'up',model:(bits>>>14)%3,color:parkedPaint(line,y+201)};
    game.lastRescue=arrival;
    game.crossings.push(fire,hold);
    return true;
  }
  function moveCrossings() {
    const d=game.distance,t=game.elapsed;
    avenueTraffic(d,t);
    cityStops(d,t);
    for(const y of junctions) {
      if(y<d-180 || y>d+1200 || game.lastJunction>=y)continue;
      game.lastJunction=y;
      const arrival=timeAtDistance(y),phase=signalPhase(y,arrival),bits=riderRoll(y);
      const green=arrival-phase+13;
      const district=riderRoll(y+0x9f71),street=(district>>>7)%100;
      // Turn an existing driver on a cross-street green. No extra
      // crossing lane, no choice of turn based on the cart's position.
      const corner=phase>14.75 && phase<22 && street<67 && game.wanted<4?
        (district&2?1:0):-1;
      if(corner<0 && rescueCrossing(y,arrival,phase,bits,t))continue;
      // When the main avenue has the light, individual commuters filter
      // through from the next block. On red they wait behind the stop bar.
      // Leave the two outbound lanes open and keep some blocks quiet.
      // Once on a quiet visit, an outbound car may be waiting to turn
      // when the light changes. Use a normal queue slot, never add a wave.
      const departure=phase>=.12 && phase<3.55 && game.wanted<3 &&
        street<68 && y>=oldQuarterStart && game.lastTurnDistrict!==cityStart;
      if(departure){
        game.lastTurnDistrict=cityStart;
        const release=arrival-phase+.39;
        const car={id:'turn-off-'+y,junction:y,leaveAvenue:true,stopY:y-94,line:-48,
          release,stopTime:release-1.34,signalSince:release-2.12,cruise:42+(district>>>19)%6,
          arrival,facing:'up',speed:0,color:parkedPaint(-48,y+57),model:(district>>>21)%3};
        Object.assign(car,crossingPose(car,t));game.crossings.push(car);
      }else if(corner<0 && street<(game.wanted>=3?32:70)){
        const queue=phase>=11.4,release=arrival-phase+(queue?24:0)+.43;
        const line=(district&4)?-168:-220;
        const cab=(district>>>15)%5===0;
        const stopY=y+94;
        const car={id:'avenue-'+y,junction:y,through:true,stopY,line,
          release,stopTime:Math.min(release-1.2,arrival-1.05),
          cruise:-(63+(district>>>16)%16),arrival,angle:Math.PI,
          speed:0,facing:'up',color:cab?'#c99542':parkedPaint(line,y+201),
          taxi:cab,model:cab?0:(district>>>24)%3};
        Object.assign(car,crossingPose(car,t));game.crossings.push(car);
        if(y>=oldQuarterStart && queue && game.wanted<3 && (district>>>4)%3!==0){
          const second={...car,id:'queue-'+y,stopY:stopY+54,release:release+.61,
            stopTime:car.stopTime+.38,taxi:false,color:parkedPaint(line,y+222),model:(district>>>12)%3};
          Object.assign(second,crossingPose(second,t));game.crossings.push(second);
        }
      }
      for(let row=0;row<2;row++){
        const sign=row?-1:1,cruise=sign*(76+(bits>>>(row*5))%14);
        const count=game.legacy?2:1+Number((bits>>>(row*7+6))%5>1);
        const turnIndex=corner===row?(count>1 && phase>17.3?1:0):-1;
        for(let n=0;n<count;n++){
          const line=(row?12:-280)-sign*n*58;
          const turning=n===turnIndex;
          const release=green+.27+row*.34+n*.68+(turnIndex===0 && n?.68:0);
          const v={id:'cross-'+y+'-'+row+'-'+n,junction:y,line,release,stopTime:Math.min(arrival-2.8,green-.9),
            cruise,arrival,y:y+(row?18:-18),vy:0,speed:0,angle:sign*Math.PI/2,
            facing:'up',color:parkedPaint(line,y),model:(n+row)%3};
          if(turning){
            v.corner=true;v.runUp=18+58*n;v.cruise=sign*(43+(district>>>17)%6);
            v.signalSince=release-1.5;
            if((district>>>19)%3!==0){v.taxi=true;v.model=0;v.color='#c99542';}
          }
          Object.assign(v,crossingPose(v,t));game.crossings.push(v);
        }
      }
    }
    for(const v of game.crossings){
      if(v.wreck)slideWreck(v,t);
      else if(v.serviceAt!=null){Object.assign(v,curbPose(v,t));continue;}
      else Object.assign(v,crossingPose(v,t));
      v.brake=!v.wreck && t>=v.stopTime && t<v.release;
    }
    game.crossings=game.crossings.filter(v=>v.y>d-480);
  }
  // Keep a short uninterrupted stretch of sidewalk for each walking path.
  // The narrowing ramps and the wash beyond the freight yards have no walkers.
  const walkingBlocks=new Map();
  function walkingStart(index,side){
    if(walkingBlocks.has(index))return walkingBlocks.get(index);
    const centre=walkCenter(index);
    const posts=streetFixtures(centre-270,centre+270).filter(p=>p.side===-side);
    let start=null;
    for(const shift of centre<oldQuarterStart?[0,96,-96,180,-180]:[0,72,-72,127,-127]){
      const y=centre+shift;
      if(y<cityStart+880 || y>desertStart-1650 || Math.abs(y-cityJunction(y))<140)continue;
      if(posts.some(p=>Math.abs(p.y-y)<86))continue;
      start=y;break;
    }
    walkingBlocks.set(index,start);
    return start;
  }
  function walkCenter(i){
    const initial=Math.ceil((oldQuarterStart-cityStart-300)/560);
    return cityStart+300+Math.min(i,initial)*560+Math.max(0,i-initial)*315;
  }
  function movePedestrians(){
    const d=game.distance,t=game.elapsed;
    if(d<cityStart-180 || d>=desertStart){game.pedestrians.length=0;return;}
    // Workers and shoppers walking along the side streets stay on the
    // same continuous strip of paving. Keep the curb cuts clear and let
    // them move into view with the block, never spawn at the light.
    const wy=cityJunction(d);
    if(wy>d-260 && wy<d+730){
      for(const side of [-1,1]){
        const key=riderRoll(wy+side*803);
        if(key%100>(wy<oldQuarterStart?36:wy<coreStart?48:70))continue;
        const index=30000+2*junctions.indexOf(wy)+(side>0?1:0);
        if(game.pedestrians.some(p=>p.index===index))continue;
        const baseY=wy+(key&512?1:-1)*(61+(key>>>9)%5);
        const speed=10+(key>>>6)%5,pace=key&64?1:-1;
        const edge=side<0?-246:-22;
        const baseX=edge+side*(59+(key>>>12)%50);
        game.pedestrians.push({id:'sidewalk-'+wy+'-'+side,index,side,baseX,baseY,
          x:baseX,y:baseY,across:true,speed,pace,edge,arrival:timeAtDistance(baseY),
          phase:(key%478)*.01,coat:['#78868a','#9b7259','#666979','#a99776'][(key>>>18)%4],
          bag:(key>>>5)%3===0,angle:Math.PI*.5*pace});
      }
    }
    const initial=Math.ceil((oldQuarterStart-cityStart-300)/560);
    const first=d<walkCenter(initial)+550?Math.max(0,Math.floor((d-cityStart-520)/560)):
      initial+Math.floor((d-walkCenter(initial)-550)/315);
    for(let i=first;walkCenter(i)<d+1060;i++){
      if(walkCenter(i)<d-550)continue;
      const side=i%2?1:-1,baseY=walkingStart(i,side);
      if(baseY===null || baseY<d-360 || baseY>d+820 || game.pedestrians.some(p=>p.index===i))continue;
      const road=roads(baseY);
      const edge=side<0?road[0].left:road.at(-1).right;
      const pace=side<0?1:-1,speed=9+(riderRoll(i+293)%7);
      const person={id:'walker-'+i,index:i,side,x:edge+side*10,baseX:edge+side*10,baseY,
        y:baseY,pace,speed,arrival:timeAtDistance(baseY),phase:(riderRoll(i+771)%628)*.01,
        coat:i%4===0?'#75836f':i%4===1?'#a56e55':i%4===2?'#687985':'#a38a68',
        trousers:i%3===0?'#333f46':'#41454a',bag:i%5===2,angle:0};
      game.pedestrians.push(person);
      const pair=riderRoll(i+23192);
      if(baseY>=oldQuarterStart && pair%100<34 && Math.abs(baseY-cityJunction(baseY))>185){
        // Follow a few paces behind, in the same clear section of sidewalk.
        game.pedestrians.push({...person,id:person.id+'-friend',index:i+10000,
          baseX:edge+side*7,baseY:baseY-pace*20,phase:person.phase+1.93,
          coat:['#647e85','#92767b','#b49a69','#808467'][(pair>>>9)%4],bag:!person.bag});
      }
    }
    for(const p of game.pedestrians){
      const age=t-p.arrival;
      if(p.across){
        const extent=Math.max(27,p.side*(p.baseX-p.edge+p.pace*p.speed*age));
        p.x=p.edge+p.side*extent;
        p.y=p.baseY+Math.sin(age*1.12+p.phase)*.65;
        continue;
      }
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
      const body={x:p.x,y:p.y,angle:p.angle,halfWidth:4.2,halfLength:6};
      const hit=contactAxis(cart,body,true);if(!hit)continue;
      const side=Math.sign(game.x-p.x)||p.side,force=Math.hypot(game.velocity,game.forwardSpeed);
      game.pedestrianHit={id:p.id,x:p.x,y:p.y,time:game.elapsed,side,vx:game.velocity,vy:game.forwardSpeed,spin:side*(1.8+force/130)};
      p.fall=game.pedestrianHit;
      game.damage.people++;
      game.impact={kind:'pedestrian',vehicle:null,vehicleId:p.id,side:side<0?'left':'right',x:p.x,y:p.y,force,detached:false,
        vx:game.velocity,vy:game.forwardSpeed,carX:null,carY:null};
      game.crashReason='pedestrian';game.state='crash';return true;
    }
    return false;
  }
  // A strike belongs to the road. Once the hand commits, the target cannot
  // follow the cart. The artist and the collision solver share this path.
  function strikePoint(a,time,distance=game.distance){
    const age=time-a.warn;
    const drag=smooth((age-.018)/(a.hold-.018));
    return {x:a.target+a.sweep*drag,y:a.y,lead:a.y-distance,age};
  }
  function playbackShapes(a,time,distance=game.distance){
    const point=strikePoint(a,time,distance);
    if(point.age<0 || point.age>a.hold || a.blocked)return [];
    return [{...point,angle:0,halfWidth:7.4,halfLength:7}];
  }
  const damageLimit=40;
  function updateHand(dt){
    const h=game.damage;
    if(!game.creature){
      if(game.handPractice){
        if(game.distance<creatureStart-330)return;
      }else{
        // Keep the run totals intact. Every distinct wreck or person counts
        // once. Surplus from a pileup carries into the next visit.
        if(h.wrecks+h.people<damageLimit*(1+h.visits) || game.ufo || underpass(game.distance,220))return;
        h.visits++;
      }
    }
    moveCreature(dt);
  }
  function handCenter(){
    const lane=roads(game.distance).find(r=>game.x>=r.left && game.x<=r.right);
    return lane?(lane.left+lane.right)/2:game.x;
  }
  function moveCreature(dt){
    if(!game.creature){
      // Deep practice starts ease the hand in at the tempo for that stretch.
      const solo=game.handPractice;
      const prior=solo?Math.max(0,Math.floor((game.startDistance-creatureStart)/365)):0;
      game.creature={age:0,clock:0,count:prior,series:Math.floor(prior*.7),remaining:0,
        home:solo?-134:handCenter(),rest:.62,attack:null,marks:[],entry:0,leaving:false,
        limit:solo?Infinity:Math.min(7,3+game.damage.visits)};
    }
    const b=game.creature;
    b.age+=dt;b.clock+=dt;
    while(b.marks.length && b.marks[0].y<game.distance-600)b.marks.shift();
    if(b.leaving){
      b.entry=1-smooth(b.clock/1.1);
      if(b.entry<=0)game.creature=null;
      return;
    }
    if(b.entry<1){
      b.entry=smooth(b.age/1.32);b.clock=0;
      return;
    }
    if(!b.attack){
      if(b.count>=b.limit){b.leaving=true;b.remaining=0;b.clock=0;return;}
      if(b.clock<b.rest)return;
      if(underpass(game.distance+game.forwardSpeed*.85,game.forwardSpeed*.72+174))return;
      const heat=1-Math.exp(-b.count/14);
      // A single deliberate press teaches the dodge. Shorter follow-ups
      // acquire fresh targets only after the previous finger has lifted.
      const follow=b.remaining>0;
      const choice=riderRoll(0x682ea+b.series);
      if(follow)b.remaining--;
      else{
        b.series++;
        if(!game.handPractice){
          if(b.series>1 && !b.paired && choice%100<42)b.remaining=b.series>=7 && (choice&128)?2:1;
          b.paired=b.remaining>0;
        }else{
          if(b.series%3===2)b.remaining=b.series>=8?2:1;
          if(b.series>6 && b.series%5===1)b.remaining=1;
        }
      }
      b.remaining=Math.min(b.remaining,b.limit-b.count-1);
      const hook=!follow && (!game.handPractice?b.series>1 && !b.paired && !b.hooked && (choice>>>8)%100<58:b.series%3===0);
      if(!follow)b.hooked=hook;
      const style=follow?'tap':hook?'hook':'press';
      const warn=follow?.76-.14*heat:hook?1.19-.22*heat:1.10-.31*heat;
      const hold=hook?.24:follow?.119:.15;
      const power=follow?.71:hook?.94:1;
      const y=game.distance+game.forwardSpeed*warn+14;
      const open=spans(y),aim=game.x+Math.max(-26,Math.min(26,game.velocity*(follow?.15:.23)));
      const gap=p=>Math.max(0,p.left-aim,aim-p.right);
      const road=open.reduce((p,q)=>gap(p)<=gap(q)?p:q);
      const lo=road.left+8,hi=road.right-8,clamp=x=>Math.min(hi,Math.max(lo,x));
      const target=clamp(aim),middle=(lo+hi)/2;
      const side=target<lo+46?1:target>hi-46?-1:Math.abs(game.velocity)>19?
        Math.sign(game.velocity):target<middle?1:-1;
      const sweep=hook?clamp(target+side*(26+9*heat))-target:0;
      const recovery=b.remaining?.34:.58;
      b.attack={target,style,warn,hold,power,sweep,from:b.home,chained:b.remaining>0,
        y,recovery,home:blend(middle,target+sweep,b.remaining?.87:.36),
        serial:b.count,mark:null,blocked:false};
      b.clock=0;b.count++;
      return;
    }
    const a=b.attack;
    for(const body of playbackShapes(a,b.clock)){
      if(!a.mark){
        a.mark={x:body.x,y:body.y,from:a.target,sweep:a.sweep,time:b.age-body.age,
          power:a.power,hold:a.hold,serial:a.serial};
        b.marks.push(a.mark);
      }
      const cart={x:game.x,y:game.distance,angle:game.turn,halfWidth:7,halfLength:9.5};
      if(contactAxis(cart,body)){
        game.impact={kind:'boss',vehicle:null,vehicleId:'finger',side:body.x<game.x?'left':'right',
          x:body.x,y:body.y,force:170,detached:false,vx:game.velocity,vy:game.forwardSpeed,carX:null,carY:null};
        game.state='crash';game.crashReason='erased';return;
      }
      for(const v of [...game.traffic,...game.crossings,game.patrol,game.backup,...game.feds]){
        if(!v || Math.abs(v.y-body.y)>40 || !contactAxis(v,body))continue;
        const side=v.x<body.x?-1:1;
        if(!v.wreck)wreck(v,body.x,body.y,(v.vx||0)*.4+side*32,v.vy*.48,side*1.12,74*a.power);
        // A vehicle intercepts the fingertip. Lift off its roof instead
        // of cutting through the car and hitting the player underneath.
        a.blocked=true;a.mark.blocked=true;a.mark.sweep=0;
        a.hold=Math.max(.019,body.age);a.sweep=body.x-a.target;
        break;
      }
    }
    if(b.clock>=a.warn+a.hold+a.recovery){
      b.home=a.home;b.attack=null;b.clock=0;
      b.rest=b.remaining?0:.63-.35*(1-Math.exp(-b.count/12))+
        (!game.handPractice?(riderRoll(b.count+735)%22-8)*.01:0);
    }
  }
  function moveDesert(dt) {
    const d=game.distance,t=game.elapsed;
    const first=desertStart+950,spacing=535;
    const next=Math.floor((d+730-first)/spacing);
    if(next>=0 && next!==game.lastWeed && d+730<(game.lake?.out??Infinity)) {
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
    const gone=game.lake?.leaveAt??Infinity;
    if(d>=gone){game.ufo=null;return;}
    if(game.handPractice || d<ufoStart)return;
    if(game.creature){
      game.ufoStart=ufoStart=d+440;
      return;
    }
    if(!game.ufo)game.ufo={age:0,cycle:0,pass:0,aim:game.x,x:game.x-540,lead:450,
      approachX:game.x-540,entry:0,exposure:0,beam:false,locked:false};
    const u=game.ufo;
    if(u.entry===0 && d>=ufoStart+940){
      u.x=game.x;u.lead=112;u.entry=1;
      u.pass=Math.max(0,Math.floor((game.startDistance-ufoStart-940)/650));
    }
    const extinguishAt=gone-900,leaveAt=gone-730;
    if(d>=extinguishAt){
      // Shut down the same pass that was visible on the previous tick. Its
      // last light remains on its target while the craft eases out of hover.
      if(!u.shutdown){
        u.shutdown={beam:u.beam,locked:u.locked,warning:u.warning||0,level:u.recovering?0:1,
          x:u.x,lead:u.lead,vx:u.vx||0,vy:u.vy||0,time:t};
      }
      const last=u.shutdown,coast=(1-Math.exp(-3.2*(t-last.time)))/3.2;
      u.age+=dt;u.lightDecay=1-smooth((d-extinguishAt)/(leaveAt-extinguishAt));
      u.departure=Math.max(0,(d-leaveAt)/(gone-leaveAt));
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
    u.entry=1;
    u.age+=dt;u.cycle+=dt;
    const heat=.48+.52*(1-Math.exp(-u.pass/4));
    // The first pass teaches the lock. Later salvos alternate a stationary
    // column, a lateral sweep and a faster reacquisition between sweeps.
    const sweep=u.pass%3===1,quick=u.pass>1&&u.pass%3===2;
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
    if(u.exposure>=u.captureTime){game.state='crash';game.crashReason='abducted';return;}
    // Measure the dodge only at the trailing edge of a live beam.
    const lake=game.lake;
    if(lake && u.recovering && u.resolved!==u.pass){
      u.resolved=u.pass;
      if(Math.abs(game.x-u.aim)>=u.radius){
        const side=game.x<u.aim?1:2;
        lake.sides|=side;
        lake.dodges++;
        if(lake.sides===3 && lake.dodges>=4 && !Number.isFinite(lake.leaveAt)){
          lake.leaveAt=d+950;
          lake.out=lake.leaveAt+2500;
        }
      }
    }
    if(activeAge>=duration+.48-.16*heat){u.pass++;u.cycle=0;u.locked=false;u.beam=false;u.exposure=0;}
  }
  function advance(dt,direction) {
    game.elapsed+=dt;
    const t=game.elapsed;
    game.travelled=game.distance=distanceAt(t);
    roadProgress();
    updateWeather();
    // Even on a tall phone, clear a spill only after its furthest shard is
    // beyond the trailing edge. A restart clears the entire run in placeCart.
    const passed=game.distance-Math.max(600,(game.viewHeight||0)*.3+160);
    for(let i=game.debris.length-1;i>=0;i--) if(game.debris[i].y<passed) game.debris.splice(i,1);
    game.distanceMetres=Math.floor(game.distance/10);
    game.score=game.distanceMetres-Math.floor(game.startDistance/10);
    game.forwardSpeed=speedAt(t);
    game.phase=game.distance<exitStart?'lot':game.distance<roadStart?'exit':'road';
    moveTraffic(t);
    if(typeof Incidents!=='undefined')Incidents.step(game,dt,distanceAt);
    if(typeof MotorClub!=='undefined')MotorClub.step(game,dt);
    trafficReactions();moveDepartures(t);
    const flock=game.flock;
    if(flock && flock.at===null && flock.y-game.distance<125-Math.abs(game.x-flock.x)*.58){
      flock.at=t;
      flock.heading=flock.x<game.x?-1:1;
    }
    if(!game.lake && game.distance>=cityStart-200 && game.distance<desertStart){moveCrossings();movePedestrians();}
    updateDispatch(dt);movePatrol(dt);
    if(game.distance>=roadStart)streetContacts();
    const pace=Math.max(0,game.forwardSpeed-(lotCruise+roadGain+freewayGain))/longGain;
    const desired=(game.snagUntil>t?96:132+pace*10)*direction+17+6*Math.sin(t*9)+(game.incident?.wind||0);
    const grip=game.incident?.grip??1;
    game.velocity+=(desired-game.velocity)*(direction===0?2.8:2.15)*dt*(1+.14*pace)*grip;
    game.x+=game.velocity*dt;
    moveAir(dt);
    // Break into the broadcast when the first live federal unit closes on
    // this carriageway. Convoys can be scheduled far ahead of the camera.
    if(game.newsAt===null && game.air && game.distance<desertStart){
      const inPursuit=v=>v.federal && !v.wreck && v.phase!=='withdraw' &&
        Math.abs(v.x-game.x)<120 && Math.abs(v.y-game.distance)<82;
      if(game.feds.some(inPursuit) || game.traffic.some(inPursuit))game.newsAt=t;
    }
    game.turn=blend(Math.atan2(game.velocity,game.forwardSpeed),game.velocity/250,smooth(t/1.2))+
      (game.incident?.yaw||0);
    if(game.receipt)Receipt.step(game,dt);
    if(game.loose){
      moveLoose(dt);
      if(game.state!=='run')return;
    }
    if(!game.spilledOrange && t>=.24) {
      const ca=Math.cos(game.turn),sa=Math.sin(game.turn);
      game.spilledOrange={x:game.x+3*ca-11*sa,y:game.distance-3*sa-11*ca,time:t,vx:game.velocity*.32};
    }
    // Drivers can still cross the paint before the island starts. Track
    // the actual arm they enter, even after a late change of direction.
    const atFork=game.distance>=forkStart+12 && game.distance<forkEnd;
    const arm=atFork && roads(game.distance).find(r=>game.x>=r.left && game.x<r.right);
    if (arm && game.route!==arm.id){
      game.route=arm.id;
      game.motorway.land=game.route==='river'?1:0;
      game.interchanges.length=0;exitCount=0;game.exitNumber=7;roadKey=riderRoll(703);
      throughCount=0;
      planJunction(firstJunction());
    }
    let pan=132-44*smooth(game.distance/160)-208*smooth((game.distance-2070)/475);
    if (game.distance>=forkStart) {
      const paths=roads(game.distance);
      const route=game.route|| (game.x>=-78?'river':'market');
      const occupied=paths.find(r=>game.x>=r.left && game.x<=r.right);
      const branch=occupied || paths.find(r=>r.id===route) || paths.find(r=>r.id==='northbound');
      game.onService=branch.id==='service';
      let center=(branch.left+branch.right)/2;
      if (game.distance>=freewayStart && game.distance<freewayEnd) {
        if(route==='market')center=blend(-180,center,smooth((game.distance-freewayStart)/460));
        // By the last painted seam both ramps share the same centre. End
        // the camera blend there, before the road switches to one object.
        const north=freeway[1];
        center=blend(center,(north.left+north.right)/2,smooth((game.distance-freewayEnd+430)/430));
      }
      pan=blend(-120,center,smooth((game.distance-forkStart)/280));
      const follow=.73*smooth((game.distance-freewayStart)/(freewayEnd-freewayStart));
      const west=branch.id==='southbound';
      pan=game.onService ? game.x : blend(pan,game.x,west?smooth((game.distance-freewayStart)/380):follow);
      if(game.distance>=freewayEnd-430 && !game.onService) {
        const nearMedian=(1-smooth(Math.abs(game.x+134-highwayX(game.distance))/62))*
          smooth((game.distance-freewayEnd+430)/430);
        pan=blend(pan,game.x,nearMedian);
      }
    }
    // Frame the turnout itself. The cruiser can switch from stationary to
    // pursuit in a single tick, while the camera eases back to the cart.
    const bay=dispatch.layby;
    if(bay && game.distance<bay.at+156) {
      const delta=game.distance-bay.at;
      const reveal=smooth((440+delta)/240)*smooth((156-delta)/170);
      pan=blend(pan,(game.x+bay.x)*.5,reveal);
    }
    const targetCameraX=Math.max(game.x-88,Math.min(game.x+88,pan));
    game.cameraX+= (targetCameraX-game.cameraX)*Math.min(1,dt*8);
    const median=medianContact(game.x,game.distance,game.turn);
    moveRiders(dt);
    if(median){contact('curb',null,0,0,median);return;}
    const wall=staticContact({x:game.x,y:game.distance,angle:game.turn,halfWidth:7,halfLength:9.5});
    if(wall){contact(wall.headwall?'curb':'building',null,0,0,wall);return;}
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
    for(const v of game.staffCars){checkCar(v,'parked');if(game.state==='crash')return;}
    for (const car of game.lotTraffic) { checkCar(car,'lotTraffic'); if (game.state==='crash') return; }
    for (const car of game.traffic) { checkCar(car,'traffic'); if (game.state==='crash') return; }
    if(game.patrol) {
      checkCar(game.patrol,'traffic'); if(game.state==='crash') return;
    }
    if(game.backup) {checkCar(game.backup,'traffic'); if(game.state==='crash') return;}
    for(const van of game.feds){checkCar(van,'traffic');if(game.state==='crash')return;}
    if(!game.lake && game.distance>=cityStart-200 && game.distance<desertStart) {
      for(const v of game.crossings){checkCar(v,'traffic');if(game.state==='crash')return;}
      if(pedestrianContact())return;
    }
    if(game.dryLake && game.distance>=desertStart)moveDesert(dt);
    if(game.state==='run')updateHand(dt);
    if(game.state!=='run')return;
    const surface=terrainAt(game.x,game.distance);
    if(surface==='grass' || surface==='water') {rollOff();return;}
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
