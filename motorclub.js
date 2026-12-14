// Interstate visitors use the same encounter clock, traffic list and collision
// pass as commuter vehicles. A group occupies one slot, never an extra lane.
const MotorClub=(()=>{
  const bikeHull=[[-2,-14],[2,-14],[7,-5],[6,9],[2,14],[-2,14],[-6,9],[-7,-5]];
  const north=[[2,-100],[4,-48]],south=[[0,-220],[1,-168]];
  const lanes=v=>v.facing==='down'?south:north;
  const laneX=(v,lane)=>lanes(v).find(l=>l[0]===lane)[1];
  const shift=(c,y)=>c.highwayX?.(y)??0;
  const clamp=t=>Math.max(0,Math.min(1,t));
  const ease=t=>clamp(t)**2*(3-2*clamp(t));
  const bound=(n,m)=>Math.max(-m,Math.min(m,n));
  // The coupe's identity comes from its low stance, glass and rear wing.
  // Keep the paint in the same daylight as the rest of the traffic.
  const paints=[
    ['#814937','#b56948','#c98560','#dbab83','#995638'],
    ['#70373d','#a4484c','#bb6260','#cf8f7b','#893f44'],
    ['#846239','#be9349','#cda864','#dfc88e','#a57f43'],
    ['#355760','#497f83','#639798','#90afaa','#3e6d73'],
    ['#3a485e','#556b8b','#7889a3','#99a9b5','#495a74']
  ];
  const lacquer=['#651e2a','#24262b','#33393b','#512e25','#1d2b35'];

  function reset(c){
    c.motorClub={seed:c.seed^0x719bcf21,next:c.elapsed+1.5,last:null,count:0,serial:0};
    for(let k=0;k<4;k++)roll(c.motorClub);
    c.motorClub.first=c.freewayEnd+200+((c.motorClub.seed>>>9)%2380);
  }
  function roll(s){
    s.seed=(Math.imul(1664525,s.seed)+1013904223)>>>0;
    return s.seed/4294967296;
  }
  // Keep longitudinal clearance throughout the approach, including the
  // slower vehicles a faster coupe will be catching. A moving vehicle sweeps
  // the whole width of its lane change, even before its signal goes dark.
  function clear(c,v,x,y,vy,duration,margin){
    for(const other of c.traffic){
      if(other===v)continue;
      const to=other.laneChange?.to;
      const a=other.y-y,b=a+((other.vy??other.speed)-vy)*duration;
      if(Math.min(a,b)>=margin || Math.max(a,b)<=-margin)continue;
      if(Math.abs(other.x-shift(c,other.y)-x)<32 ||
        (to && lanes(other).some(l=>l[0]===to[0] && l[1]===x)))return false;
    }
    return true;
  }
  function book(c,s) {
    const now=c.elapsed;
    s.next=now+.57;
    const ahead=Math.max(530,(c.viewHeight||0)*.7+98);
    const cartX=c.x-shift(c,c.distance),west=cartX< -134;
    if(c.onService || c.traffic.some(v=>v.club && v.y>c.distance-420))return;
    if(!s.pending)s.pending=s.last?(s.last==='bike'?'coupe':'bike'):roll(s)<.55?'bike':'coupe';
    // Cruisers ride north. The oncoming carriageway can still see a
    // passing coupe even if the last roll was for a club ride.
    if(west && s.pending==='bike'){
      if(s.last==='coupe' && now-s.lastPass<114)return;
      s.pending='coupe';
    }
    const bike=s.pending==='bike';
    let pick=null,rank=Infinity;
    for(const v of c.traffic){
      const lead=v.y-c.distance,t=v.encounterTime-now;
      if(v.club || v.medic || v.visitor || v.incident || v.passWorks || v.disabled || v.wreck || v.unit || v.brake || v.swerve || v.laneChange || v.branchLane ||
        lead<ahead || lead>ahead+620 || t<2.1 || t>10 ||
        v.encounterY<c.freewayEnd+560 || Math.max(v.encounterY,v.y)>c.cityStart-1050)continue;
      if(v.ramp || c.interchangeAt(v.encounterY,180)?.decision===true ||
         c.interchanges.some(j=>Math.abs(v.encounterY-j.bridge)<510) || (bike && v.speed<0))continue;
      // Ambulances are booked farther up the road than visitors. Preserve
      // their approach and give a roadside stop time to leave the frame.
      if(Math.abs(v.encounterTime-c.hazards?.lastTime)<12 ||
         Math.abs(v.encounterTime-c.visitors?.lastTime)<12 ||
         Math.abs(v.encounterTime-c.lastMedicTime)<14 ||
         Math.abs(v.encounterTime-c.assistance?.time)<12)continue;
      const wrongSide=west!==(v.speed<0);
      const x=v.x-shift(c,v.y);
      if(bike && wrongSide || !bike && Math.abs(cartX-x)>177)continue;
      const cost=t+Math.abs(cartX-x)/38+roll(s)*2+(bike?0:(v.speed<0?-6:0));
      if(cost>=rank || !lanes(v).some(l=>l[0]===v.lane && Math.abs(x-l[1])<9))continue;
      if(bike&&!clear(c,v,laneX(v,v.lane),v.y,v.speed,t+3,112))continue;
      pick=v;rank=cost;
    }
    if(!pick)return;
    const time=pick.encounterTime-now,x=laneX(pick,pick.lane);
    const style=Math.floor(roll(s)*paints.length);
    const type=bike?'bike':'coupe';
    const n=bike?(roll(s)<.61?3:4):1;
    const group=++s.serial;
    // Preserve the original passing instant, even when a faster car replaces
    // the booked commuter. Recalculate its starting position off camera.
    if(!bike){
      const speed=pick.speed+Math.sign(pick.speed)*(30+roll(s)*28);
      const y=pick.encounterY-time*speed;
      if(y>c.distance+ahead-48 && y<c.cityStart-800 &&
          clear(c,pick,x,y,speed,time+5,64)){
        pick.y=y;pick.vy=pick.speed=speed;
      }
    }
    const hand=roll(s)<.5?-1:1,id=pick.id;
    const anchor=pick.encounterY,origin=pick.y;
    for(let i=0;i<n;i++){
      const v=i===0?pick:{...pick,id:id+'-wing'+i};
      const stagger=(i-(n-1)*.5)*45+(bike?Math.sin(style*9+i*2.4+group)*4:0);
      const offset=bike?(i%2?-hand:hand)*8:0;
      const paint=bike?(style+2*i)%paints.length:style;
      Object.assign(v,{model:0,rack:null,mergeCandidate:false,club:type,group,paint,color:bike?lacquer[paint]:paints[paint][1],
        x:x+offset,offset,homeOffset:offset,phaseOffset:roll(s)*6,hand,helmet:i,
        y:origin+stagger,encounterY:anchor+stagger,halfWidth:bike?7:11,halfLength:bike?14:21});
      if(i)c.traffic.push(v);
    }
    // A convoy gets a longer clear stretch behind it than a lone car.
    // A long-tail pause breaks up runs of evenly spaced encounters.
    const gap=roll(s);
    s.lastPass=pick.encounterTime;
    s.pending=null;s.next=pick.encounterTime+(bike?43:38)+gap*33+gap**4*21;
    s.count=s.last===type?s.count+1:1;s.last=type;
  }

  function indicate(c,v){
    v.checked=true;
    const row=lanes(v),from=row.findIndex(l=>l[0]===v.lane);
    const target=row[from+v.hand]||row[from-v.hand];
    if(!target || c.patrol?.plan || c.backup?.plan || c.air?.rowsLeft)return;
    const [lane,x]=target;
    if(!clear(c,v,x,v.y,v.speed,8,106))return;
    v.signalSince=c.elapsed;
    v.turnSignal=(x>row[from][1])===(v.speed>0)?'right':'left';
    v.laneChange={from:[v.lane,0],to:[lane,0],start:c.elapsed+.52,duration:2.25};
  }
  // Keep the tyres on a continuous line. Bar input leads the bank, then
  // the rider catches up with the frame and looks through the turn.
  function posture(c,v,oldX,oldY,dt){
    const pose=v.pose??={bank:0,steer:0,tuck:0,look:0,torso:0};
    const sideLoad=((v.vx-oldX)-(v.vy-oldY)*Math.sin(v.angle))/dt;
    const side=bound(sideLoad/154,1);
    const accel=bound((v.vy-oldY)/dt/140,1);
    const closing=v.y-c.distance,dx=c.x-v.x;
    const glance=ease((158-closing)/71)*ease((closing+33)/57)*ease((84-Math.abs(dx))/44);
    const check=v.retaliate && !v.retaliate.leave;
    const turn=check&&v.retaliate.aim!=null?v.retaliate.aim+shift(c,v.y)-v.x:dx;
    const look=check?bound(turn/18,1):bound(dx/17,1)*glance;
    const follow=(key,target,k)=>{pose[key]+=(target-pose[key])*(1-Math.exp(-k*dt));};
    follow('steer',side,15);
    follow('bank',side*.82+bound(v.vx/95,.32),7);
    follow('torso',pose.bank*.81+look*(check?.39:.19),5.8);
    follow('look',look,check?9:7);
    follow('tuck',bound(.84*accel+.46*Math.abs(pose.bank)+.36*glance,1),6.6);
  }
  function drive(c,v,dt){
    const t=c.elapsed,remaining=v.encounterTime-t;
    if(v.club==='coupe' && !v.checked && remaining<3.65 && remaining>3.15)indicate(c,v);
    let x=laneX(v,v.lane),vx=0;
    const turn=v.laneChange;
    if(turn){
      const u=clamp((t-turn.start)/turn.duration),span=laneX(v,turn.to[0])-x;
      x+=span*u*u*(3-2*u);
      vx=span*6*u*(1-u)/turn.duration;
      if(u===1){
        v.lane=turn.to[0];v.laneChange=null;v.turnSignal=null;
      }
    }
    let travel=0;
    if(v.club==='bike' && !v.brake){
      // Each rider picks a route through the lane. Open the formation
      // when the cart draws up, then close it at different rates.
      const phase=v.phaseOffset,side=Math.sign(v.homeOffset);
      const path=t-v.encounterTime+phase*.22;
      const drift=2.5*Math.sin(path*1.56+phase)+1.55*Math.sin(path*2.53-phase*.5);
      const space=ease((211-v.y+c.distance)/114)*ease((v.y-c.distance+53)/82);
      const avoid=bound((v.x-c.x)/12,1)*space*ease((56-Math.abs(v.x-c.x))/30);
      const aim=bound(v.homeOffset*.76+drift+space*2*side+avoid*4.5,14);
      const slip=v.slip||0;
      vx=slip+bound((aim-v.offset)*35-10*slip,84)*dt;
      v.slip=vx;
      v.offset+=vx*dt;
      travel=3.8*Math.sin(path*1.49+phase);
      v.vy=v.speed+5.662*Math.cos(path*1.49+phase);
    }
    v.x=x+v.offset+shift(c,v.y);
    if(!v.brake && v.y-c.distance<300){
      const dir=Math.sign(v.speed);
      for(const other of c.traffic){
        if(other===v || !(other.wreck||other.brake) || Math.abs(other.x-v.x)>22)continue;
        const gap=(other.y-v.y)*dir-v.halfLength-(other.halfLength||21)-6;
        if(gap<=0 || gap>75)continue;
        v.brake={speed:v.vy,y:v.y,x:x+v.offset,time:t,duration:Math.max(.22,2*gap/Math.max(1,Math.abs(v.vy)))};
        break;
      }
    }
    if(v.brake){
      const b=v.brake,u=clamp((t-b.time)/b.duration);
      v.y=b.y+b.speed*b.duration*u*(1-u*.5);v.vy=b.speed*(1-u);
      x=b.x-v.offset;vx=0;v.turnSignal=null;
    }else v.y=v.encounterY-v.speed*remaining+travel;
    const slope=(shift(c,v.y+1)-shift(c,v.y-1))*.5;
    v.x=x+v.offset+shift(c,v.y);
    v.vx=vx+slope*v.vy;
    const heading=Math.atan(slope)+Math.atan(vx/v.speed)*(v.club==='bike'?.86:.32);
    v.angle=v.club==='bike'?v.angle+(heading-v.angle)*(1-Math.exp(-dt*14)):heading;
  }
  // A rider never turns into a solid car because of a change in intent.
  // Side contact kicks the cart away and takes the bike out of formation.
  function contact(c,v,wreck){
    if(v.facing==='down')return false;
    const side=Math.sign(v.x-c.x)||v.hand;
    const relative=Math.max(0,c.forwardSpeed-v.vy);
    const force=clamp((relative+.48*Math.abs(c.velocity-v.vx))/125);
    const s=c.motorClub,first=s.incident!==v.group;
    v.scattered=true;v.fallSide=side;v.retaliate=null;
    wreck(v,v.x-side*4,v.y-8,side*(41+21*force)+c.velocity*.29,
      Math.max(60,v.vy*.77+force*38),side*(3.5+2*force),49+27*force);
    c.lastBikeHit={source:'cart',time:c.elapsed,x:v.x,y:v.y};
    c.velocity-=side*(12+8*force);
    c.snagUntil=c.elapsed+.16+.1*force;
    if(!first)return true;
    s.incident=v.group;
    // Only someone already out in front can see the spill in a mirror and
    // squeeze the cart's lane. No catching up from behind or second ambush.
    const lead=c.traffic.filter(b=>b.club==='bike' && b.group===v.group &&
      !b.wreck && !b.brake && b.y-c.distance>84 && b.y-c.distance<209)
      .sort((a,b)=>b.y-a.y)[0];
    if(!lead || c.onService || c.x<shift(c,c.distance)-126)return true;
    lead.retaliate={start:c.elapsed,home:lead.x-shift(c,lead.y),speed:lead.speed,
      check:.35+.035*lead.helmet,aim:null,leave:false};
    return true;
  }
  // Project the intended path into the road's own frame. If traffic
  // closes a gap, keep the bike on the near side of the occupied lane.
  function openLine(c,v,here,aim){
    let limit=aim;
    function avoid(other){
      if(!other || other===v)return;
      const dx=other.x-shift(c,other.y)-here;
      const dy=other.y-v.y,closing=v.vy-(other.vy??other.speed);
      if(Math.min(Math.abs(dy),Math.abs(dy-closing))>54 && dy*(dy-closing)>0)return;
      const safe=(other.club==='bike'?17:24)+Math.min(7,Math.abs(other.vx||0)*.28);
      if(dx>0 && limit>here)limit=Math.min(limit,here+Math.max(0,dx-safe));
      if(dx<0 && limit<here)limit=Math.max(limit,here+Math.min(0,dx+safe));
    }
    for(const other of c.traffic)avoid(other);
    avoid(c.patrol);avoid(c.backup);
    for(const unit of c.feds)avoid(unit);
    return limit;
  }
  function chase(c,v,dt){
    const r=v.retaliate,t=c.elapsed,age=t-r.start,gap=v.y-c.distance;
    const x0=shift(c,v.y),here=v.x-x0,cart=c.x-shift(c,c.distance);
    const section=c.roads(v.y)[1];
    const laneLimit=x=>Math.max(section.left-x0+12,Math.min(section.right-x0-12,x));
    if(c.onService || cart< -126 || c.distance>c.cityStart-570 || age>3.7 || gap< -25)r.leave=true;
    // The rider checks over one shoulder first. Commit to the last
    // sightline and indicate through the entire move, even if the cart dodges.
    if(!r.leave && r.aim===null && age>=r.check){
      const aim=laneLimit(cart+bound(c.velocity*.21,12));
      const target=openLine(c,v,here,aim);
      if(gap<47 || Math.abs(target-here)<10)r.leave=true;
      else{
        r.aim=target;r.from=here;r.signal=t;r.moveAt=t+.66;
        r.duration=.69+Math.abs(target-here)/124;
        v.turnSignal=target<here?'left':'right';v.signalSince=t;
      }
    }
    const u=r.aim===null?0:clamp((t-r.moveAt)/r.duration);
    if(u===1 || r.leave)v.turnSignal=null;
    // Ease off before the merge is complete. Keep the bike rolling rather
    // than trying to hold a fixed distance in front of a speeding cart.
    const pace=r.leave?r.speed:Math.min(c.forwardSpeed-13,r.speed+96);
    const desired=pace+(r.speed-pace)*ease((u-.34)/.66);
    v.vy+=bound((desired-v.vy)*4,desired<v.vy?89:107)*dt;
    v.speed=v.vy;v.y+=v.vy*dt;
    const aim=r.leave?here:r.aim===null?r.home:r.from+(r.aim-r.from)*ease(u);
    const goal=openLine(c,v,here,aim);
    const rate=r.leave?4.1:8;
    const slope=(shift(c,v.y+1)-shift(c,v.y-1))*.5;
    const slip=r.slip??v.slip??0;
    r.slip=bound(slip+bound((goal-here)*rate*rate-slip*1.9*rate,159)*dt,Math.min(57,v.vy*.39));
    const next=here+r.slip*dt,px=laneLimit(next);
    if(px!==next)r.slip=0;
    v.x=px+shift(c,v.y);
    v.vx=r.slip+slope*v.vy;
    v.angle+=(Math.atan2(v.vx,v.vy)*.84-v.angle)*(1-Math.exp(-dt*12));
    v.bikeBrakeUntil=!r.leave && u>.34 && v.vy>r.speed+6?t+.1:0;
    v.encounterY=v.y;v.encounterTime=t;
  }
  function step(c,dt){
    const s=c.motorClub;
    if(c.distance<c.freewayEnd+200 || c.legacy)return;
    if(c.elapsed>=s.next && c.distance>=s.first && c.distance<c.cityStart-1500)book(c,s);
    for(let i=c.traffic.length-1;i>=0;i--){
      const v=c.traffic[i];
      if(!v.club || v.wreck)continue;
      const oldX=v.vx,oldY=v.vy;
      if(v.retaliate)chase(c,v,dt);else drive(c,v,dt);
      if(v.club==='bike')posture(c,v,oldX,oldY,dt);
      if(v.y<c.distance-600)c.traffic.splice(i,1);
    }
  }
  // Preserve the rider's velocity at separation. A secondary impact on
  // the chassis must never restart the fall or drag the rider along with it.
  function dismount(c,v,vx,vy,spin){
    if(v.spill)return;
    const slide=v.fallSide||Math.sign(spin)||v.hand;
    // A fast lateral clip sweeps the chassis out from under the rider.
    // In a rear-end hit both initially carry in the same direction.
    const sweep=v.scattered && c.velocity*slide>37;
    const side=sweep?-slide:slide;
    const dx=bound(v.vx*.45+(sweep?side*22:vx*.34+side*34),84);
    const dy=bound(Math.max(v.vy*.9,vy*.57)+48,202);
    v.spill={x:v.x,y:v.y,vx:dx,vy:dy,angle:v.angle,side,slide,time:c.elapsed,
      duration:(sweep?.25:.31)+.012*v.helmet,roll:(sweep?1.2:1.88)+.36*v.helmet+Math.abs(spin)*.1};
  }
  function riderAt(c,v,time,left,far){
    const f=v.spill;
    if(!f)return null;
    const t=Math.max(0,time-f.time),u=t/f.duration;
    const flight=Math.min(t,f.duration);
    const slide=(1-Math.exp(-3.5*(t-flight)))/3.5;
    const travel=flight+.72*slide;
    const height=u<1?30*u*(1-u):u<1.52?24*(u-1)*(1.52-u):0;
    const y=f.y+f.vy*travel;
    const lane=c.roads(y)[1];
    const lo=Math.min(f.x,lane.left+6),hi=Math.max(f.x,lane.right+c.shoulderWidth(y,false)-6);
    const x=Math.max(lo,Math.min(hi,f.x+f.vx*travel));
    const angle=f.angle+f.side*f.roll*(1-Math.exp(-3*t));
    return {x:x-left,y:far-y,height,angle,u,t,side:f.side,slide:f.slide};
  }
  function shadow(g,v,x,y,angle,light,rider){
    const bike=v.club==='bike',night=light?.night||0;
    const depth=bike?14:21,width=bike?6:10,rise=bike?.84:.78;
    const cast=(dx,dy,alpha)=>{
      g.save();g.translate(Math.round(x+dx),Math.round(y+dy));g.rotate(angle);
      g.fillStyle='#14232b';g.globalAlpha*=alpha;
      if(bike){
        g.fillRect(-2,-12,4,25);g.fillRect(-4,-6,9,15);g.fillRect(-6,-4,13,7);
        g.restore();return;
      }
      g.fillRect(-width,4-depth,width*2+1,depth*2-8);
      for(const side of [-1,1]){
        g.fillRect(2-width,side<0?-depth:depth-4,width*2-3,4);
      }
      g.restore();
    };
    if(night<.95)cast((light?.dx??6)*rise,(light?.dy??4)*rise,.43*(1-night));
    cast(1,1,.45-.26*night);
    if(rider){
      const k=rider.height;
      g.save();g.translate(rider.x+1+k*.6,rider.y+1+k*.38);g.rotate(rider.angle);
      g.globalAlpha*=(.54-.025*k)*(1-.52*night);g.fillStyle='#12212a';
      g.fillRect(-4,-4,9,10);g.fillRect(-2,-7,5,3);
      g.fillRect(-5,4,4,6);g.fillRect(1,4,4,7);g.restore();
    }
    if(bike && night>.01 && !rider){
      g.save();g.translate(x,y);g.rotate(angle+(v.facing==='down'?Math.PI:0));
      g.fillStyle='#fff1bf';
      for(let i=0;i<9;i++){
        g.globalAlpha=night*(9-i)*.022;
        g.fillRect(-3-i,-15-i*4,7+2*i,4);
      }
      g.restore();
    }
  }
  // A short mid-engine coupe. The glasshouse shifts against the sill with
  // the overhead lens. The air intakes, rear wing and lights stay on the body.
  function coupe(g,v,brake,signal,rx,ry){
    const [dark,body,edge,sun,trim]=paints[v.paint],ink='#29363d',glass='#2d414c';
    const p=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h);};
    const band=(y,r,h,col)=>p(-r,y,r*2+1,h,col);
    band(-21,6,43,ink);band(-20,8,41,ink);band(-18,10,37,ink);
    band(-15,11,8,ink);band(8,11,9,ink);
    band(-20,6,40,dark);band(-19,8,39,dark);band(-17,9,35,dark);
    band(-20,5,38,body);band(-19,7,37,body);band(-16,9,32,body);
    band(-19,6,1,edge);band(-20,4,1,sun);
    for(const s of [-1,1]){
      const side=(x,y,w,h,col)=>p(s<0?1-w-x:x,y,w,h,col);
      side(9,-15,2,9,s<0?edge:body);
      side(10,-14,1,6,s<0?sun:dark);
      side(9,-5,1,12,s<0?edge:dark);
      side(9,7,2,9,s<0?edge:body);
      side(10,9,1,6,s<0?sun:dark);
      // Set back the lenses, then notch the hood and side scoops.
      side(5,-18,3,3,ink);side(7,-16,2,2,ink);
      side(5,-18,3,1,'#d1d3c3');side(7,-17,1,2,'#98aeb0');
      side(4,-15,1,6,edge);side(5,-14,1,4,dark);
      side(6,-13,2,1,ink);side(6,-11,2,1,ink);
      side(9,-6,3,2,ink);side(10,-6,2,1,signal===s?'#ffcb59':edge);
      side(8,3,2,3,ink);side(8,6,1,2,ink);
      side(8,8,1,6,dark);side(9,9,1,4,edge);
      side(6,18,3,2,brake?'#ff5941':'#a4322a');
      side(4,18,4,1,brake?'#ffc38d':'#bd6953');
      if(signal===s)side(8,18,2,2,'#ffbc52');
      side(5,20,2,1,'#a7afb0');
    }
    band(18,3,2,ink);band(19,1,1,'#c6b992');
    // Twin thin coach stripes continue across the roof.
    for(const s of [-1,1])p(2*s,-19,1,10,trim);
    band(-10,5,23,dark);band(-9,7,21,ink);band(-6,8,7,ink);
    band(-9,5,7,'#435c68');band(-8,6,5,'#587789');band(-6,7,4,'#3e5865');
    p(-5,-8,7,1,'#8aa6a9');p(-6,-7,5,1,'#76919c');
    p(-6,-6,4,1,'#688796');p(-6,-5,2,1,'#627e8c');p(4,-7,2,1,'#738f9b');
    band(4,6,7,glass);band(8,5,1,'#4b6772');band(10,5,1,'#415a64');
    p(-6,6,1,2,'#506976');p(5,8,1,3,'#324956');
    p(-5,7,5,1,'#405867');p(-4,9,3,1,'#415958');
    p(-7,0,2,5,'#48606c');p(6,0,2,4,glass);
    p(-6,5,1,3,'#7e999b');
    g.save();g.translate(rx,ry);
    band(-1,5,9,ink);band(-2,4,9,body);band(-1,5,7,body);
    band(-2,4,1,edge);p(-4,-2,3,1,sun);p(-5,-1,1,1,edge);
    p(-5,0,1,6,edge);p(5,0,1,6,dark);
    for(const s of [-1,1])p(2*s,-2,1,9,trim);
    g.restore();
    band(12,5,1,ink);band(14,5,1,ink);
    band(15,10,2,ink);band(15,9,1,'#43535c');
    for(const s of [-1,1])p(10*s,14,1,3,dark);
  }
  // Each horizontal run is a row of native pixels. The upper surfaces
  // shift separately with the camera, steering and rider's lean.
  const gear=[
    ['#ac9a76','#dbcba7','#756c5a','#57483f','#766151','#b38364'],
    ['#586472','#8c9aa4','#404954','#34414b','#53606b','#b8805f'],
    ['#81483c','#af725a','#593836','#383b40','#58575a','#916549'],
    ['#d0cbb7','#eee6cd','#938f83','#494c40','#64685b','#c29171']
  ];
  function brush(g){
    const ink=(x,y,w,h,color)=>{
      g.fillStyle=color;g.fillRect(Math.round(x*2)*.5,Math.round(y*2)*.5,w,h);
    };
    const band=(x,y,r,h,color)=>ink(x-r,y,r*2+1,h,color);
    const line=(x,y,X,Y,w,color)=>{
      const n=Math.max(1,Math.ceil(Math.max(Math.abs(x-X),Math.abs(y-Y))));
      for(let i=0;i<=n;i++)ink(x+(X-x)*i/n,y+(Y-y)*i/n,w,w,color);
    };
    return {ink,band,line};
  }
  function bike(g,v,brake,rx,ry,fall,blink){
    const variant=(v.helmet||0)%4;
    const tyre='#222a30',edge='#2a3338',hub='#626f72',chrome='#94a09c',sun='#b6b9ab';
    const enamel=['#803e39','#4e5c62','#655045','#344957'][variant];
    const loose=Math.abs(fall),side=Math.sign(fall)||1;
    const {ink,band,line}=brush(g);
    const lean=(v.pose?.bank||0)*(1-loose),steer=(v.pose?.steer||0)*(1-loose);
    const hip=rx*.45+lean*1.8+fall*2.3;
    const fork=steer*1.3-lean*.56+fall;
    // Long fork, a narrow front tyre and a much wider, partly covered rear.
    // As the machine lays down, the sidewalls and hubs come into view.
    for(const y of [-10,10]){
      const cx=y<0?fork:0;
      const w=(y<0?1:1.5)*(1-loose)+4*loose;
      for(let j=-4;j<=4;j++){
        const r=Math.round(w*Math.sqrt(1-j*j/20)*2)*.5;
        band(cx,y+j,r,1,tyre);
        if(r>2 && loose>.42)band(cx,y+j,r-1.5,1,hub);
      }
      if(loose>.45){
        band(cx,y-1,1,3,edge);ink(cx,y,1,1,sun);
        line(cx,y,cx-2,y+2,1,chrome);
      }else{
        ink(cx-1,y-2,1,5,'#49545a');ink(cx,y-2,1,4,enamel);
      }
    }
    for(const a of [-1,1]){
      line(fork+a,-11,hip+a*2,-6,1,hub);
      line(fork+a*2,-10,hip+a*2,-6,1,a<0?chrome:hub);
      ink(fork+a*2,-9,1,1,sun);
      line(a*2,-5,a*3,6,2,edge);
      // Footboards and V-twin cylinder fins behind the front down tubes.
      ink(a<0?-5:4,-2,2,5,edge);ink(a*4,-2,1,3,hub);
      ink(a*4,1,1,1,chrome);ink(a*4,3,1,1,hub);
    }
    const bobber=variant===1||variant===3;
    const tail=hip*.52+fall;
    band(hip,-7,1,16,edge);band(hip,-5,2,12,edge);
    band(hip,-6,1,4,enamel);ink(hip-1,-6,1,3,'#8c8073');
    // Cast headlight bucket, tank cap, matte saddle and rear mudguard.
    band(fork,-10,1,2,hub);band(fork,-10,1,1,loose?chrome:'#dfd5ac');
    ink(fork,-9,1,1,sun);band(hip,-8,1,1,edge);
    band(tail,4,2,5,'#3b3331');band(tail,6,1,5,enamel);
    ink(tail-1,7,1,2,'#927b69');band(tail,9,1,1,brake?'#ffbc77':'#c35c45');
    ink(tail-1,10,2,1,'#aca996');
    if(brake && !loose){
      band(tail,8,3,4,'#d94a383d');
      band(tail,9,2,2,'#fa5841');band(tail,9,1,1,'#ffc190');
    }
    for(const a of [-1,1]){
      const x=tail+(a<0?-5:3);
      if(!bobber){
        ink(x,5,3,5,edge);ink(x,5,3,3,'#474746');ink(x,5,3,1,'#706457');
        ink(x+1,7,1,1,'#9e9179');
      }
      ink(tail+a*3,9,1,1,'#8d5a43');
    }
    // Paired, offset silencers on the rider's right.
    ink(tail+4,3,2,8,edge);ink(tail+4,4,1,6,hub);
    ink(tail+5,3,1,6,chrome);ink(tail+5,9,1,1,tyre);
    if(bobber)ink(tail-3,4,1,4,hub);
    if(blink && !loose){
      const s=v.turnSignal==='left'?-1:1;
      const x=tail+s*4-1;
      ink(x-1,8,5,4,'#ffbe6357');ink(x,9,3,2,'#f4a13e');
      ink(x+1,9,1,1,'#fff4c1');ink(fork+s*3,-9,2,1,'#f8c679');
    }
    const bar=hip+steer*.8;
    for(const a of [-1,1]){
      const h=-6+steer*a;
      line(hip,-7,bar+5*a,h,1,chrome);
      line(bar+5*a,h,bar+6*a,h+2,1,hub);
      ink(bar+5*a,h-2,1,2,hub);ink(bar+5*a-(a<0?1:0),h-2,2,1,'#a3aba4');
      ink(bar+6*a-(a<0?1:0),h+1,2,2,edge);
    }
    if(loose>.3){
      // The low pipe drags, the tank and casing roll into profile.
      line(hip,-7,tail,7,2,enamel);
      line(-side*3,-4,-side*2,7,1,chrome);
      for(let k=-1;k<=1;k++)ink(-1,2*k,4,1,hub);
      ink(-1,1,2,1,sun);
    }
  }
  function jacket(g,v,rx,ry,rider){
    const variant=(v.helmet||0)%4;
    const [cap,shine,lip,leather,seam,skin]=gear[variant];
    const edge='#2a3338';
    const {ink,band,line}=brush(g);
    const pose=v.pose||{},u=rider?.u||0,side=rider?.side||1;
    const loose=ease(u/.67),tuck=(pose.tuck||0)*(1-loose);
    const lean=(pose.bank||0)*(1-loose),steer=(pose.steer||0)*(1-loose);
    const look=(pose.look||0)*(1-loose);
    const hip=rx*.45*(1-loose)+lean*1.8,bar=hip+steer*.8;
    const turn=(pose.torso||0)*(1-loose);
    // Weight moves from the hips to one shoulder before the rider
    // rolls across the pavement and slides. Legs trail the torso.
    const roll=Math.sin(Math.PI*ease((u-.18)/1.22)),kick=Math.sin(Math.PI*ease((u-.15)/1.5));
    const shoulder=hip+(rx*.45*(1-loose)+turn*1.64+look*.54)+side*roll;
    const settle=1+ry*.61-.94*tuck;
    const up=settle*(1-loose)-loose*2+roll*2;
    // Upper body, arms and knees use different pivots. The hands stay
    // planted on the swept bars until the rider leaves the saddle.
    for(const a of [-1,1]){
      const near=a===side;
      const bend=loose*(near?1:1.4);
      const knee=hip+a*(4+bend*.46)-.5-kick*side*2;
      const ky=-1+loose*(near?6:8)-kick*2;
      const foot=hip+a*(4+loose*(near?2:-1))-.5-kick*side*4;
      const fy=-2+loose*(near?10:13)-kick*(near?5:1);
      line(hip+a,3,knee,ky,2.5,'#394a56');line(knee,ky,foot,fy,2,edge);
      ink(knee,ky,1,2,'#596974');ink(foot,fy,2,2,'#292f35');
      const elbow=shoulder+a*(5.8+Math.abs(lean)*.4)-.5-loose*a*roll;
      const ey=up+look*a*.8+tuck*.6+loose*(near?2:-1);
      const grip=bar+a*5-(a<0?1:0);
      const handX=grip*(1-loose)+loose*(a*(near?6:7)-side*roll*1.5);
      const handY=(-5+steer*a)*(1-loose)+loose*(near?3:-5)+kick*(near?-6:3);
      line(shoulder+a*2,up,elbow,ey,2,edge);
      line(elbow,ey-1,handX,handY,2,skin);
      ink(elbow,ey-2,1,2,variant===2?'#b48667':'#d09c75');
      ink(handX,handY,2,2,'#292e33');
      ink(elbow,ey,2,2,leather);ink(elbow,ey,1,1,seam);
      ink(elbow-a,ey,2,2,seam);
    }
    const b=shoulder;
    band(b,up-1,3,7,edge);band(b,up,4,3,edge);
    band(b,up-1,3,5,leather);band(b,up+2,2,3,leather);
    ink(b-4,up,2,2,seam);ink(b+3,up,2,1,seam);
    ink(b-3,up+2,1,2,seam);ink(b+2,up+2,1,2,'#303638');
    // Stitched yoke and the small bone-coloured back patch.
    band(b,up+1,2,1,seam);ink(b-1,up+2,3,1,'#aba487');
    ink(b,up+3,1,1,'#886950');ink(b-2,up+4,2,1,seam);
    const head=b+turn*.83+look*1.28+side*roll,top=up-4-.55*tuck+roll;
    if(roll>.6)band(b,up+1,2,2,leather);
    band(head,top+1,2,4,'#272e32');band(head,top+2,3,2,edge);
    band(head,top-1,1,1,edge);band(head,top,2,1,lip);band(head,top+1,2,3,cap);
    band(head,top+4,1,1,lip);ink(head-1,top,3,1,shine);
    ink(head-2,top+1,2,1,shine);ink(head+2,top+2,1,2,lip);
    ink(head-1,top+3,3,1,lip);
    if(variant===1)ink(head,top+1,1,3,'#a6a598');
    if(Math.abs(look)>.48)ink(head+Math.sign(look)*2,top+1,1,2,'#414c52');
  }
  // Sparks leave a moving point on the pipe. Once shed they trail along
  // the slide on the asphalt, independent of how far the bike spins.
  function scrape(ctx,v,x,y,angle,rider){
    const {t,slide:side}=rider;
    if(t<.055 || t>.72)return;
    const {ink,line}=brush(ctx);
    const drag=Math.exp(-2.8*t);
    for(let i=0;i<21;i++){
      const age=t-.055-i*.022;
      const life=.092+(i%5)*.024;
      if(age<0||age>=life)continue;
      const heat=age/life;
      const a=angle-(v.wreck?.spin||0)*drag*age;
      const dx=-side*Math.cos(a)*3-4*Math.sin(a),dy=-side*Math.sin(a)*3+4*Math.cos(a);
      const vx=(v.vx||0)*.77+Math.sin(i*5)*39,vy=(v.vy||0)*.8+22+i%4*9;
      const px=x+dx-vx*age,py=y+dy+vy*age-2*Math.sin(heat*Math.PI);
      line(px,py,px+vx*.034*(1-heat),py-vy*.034*(1-heat),1,heat<.4?'#dc8a43':'#9b5c39');
      if(heat<.67)ink(px,py,1,1,heat<.21?'#fff2c4':'#ffc76c');
    }
  }
  // Pose and rotate on a half-pixel grid. Resolve only once into the
  // native game buffer, retaining crisp edges without the one-pixel hops.
  let surface,folded,riderLayer;
  function motorcycle(ctx,v,x,y,a,rx,ry,brake,blink,rider){
    if(!riderLayer){
      riderLayer=document.createElement('canvas');riderLayer.width=riderLayer.height=80;
    }
    const b=riderLayer.getContext('2d');
    const start=()=>{b.setTransform(2,0,0,2,40,40);b.clearRect(-20,-20,40,40);};
    function plot(px,py,angle){
      ctx.save();ctx.translate(px,py);ctx.rotate(angle);
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(riderLayer,-20,-20,40,40);ctx.restore();
    }
    const fall=rider?rider.slide*ease(rider.t/.19):0;
    start();
    bike(b,v,brake,rx,ry,fall,blink);
    if(!rider)jacket(b,v,rx,ry,null);
    plot(x,y,a);
    if(rider){
      scrape(ctx,v,x,y,a,rider);
      start();
      const roll=Math.sin(Math.PI*ease((rider.u-.15)/1.04));
      b.scale(1-roll*.24,1-.2*roll);
      jacket(b,v,rx,ry,rider);
      plot(rider.x,rider.y-rider.height,rider.angle);
    }
  }
  function draw(ctx,v,x,y,angle,light,time,damage,compressedSkin,rider){
    const small=v.club==='bike';
    const a=angle+(v.facing==='down'?Math.PI:0);
    const dx=x-ctx.canvas.width*.5,dy=y-(ctx.canvas.height*.60+164);
    const rx=bound((dx*Math.cos(a)+dy*Math.sin(a))*.008,1);
    const ry=bound((dy*Math.cos(a)-dx*Math.sin(a))*.008,2);
    const brake=!v.wreck && (v.brake || v.bikeBrakeUntil>time || time-v.flinchAt<.17);
    const blink=!v.wreck && v.turnSignal && Math.floor((time-v.signalSince)*(small?3.5:3))%2===0;
    if(small)return motorcycle(ctx,v,x,y,a,rx,ry,brake,blink,rider);
    const signal=blink?(v.turnSignal==='left'?-1:1):0;
    if(!surface){
      surface=document.createElement('canvas');surface.width=36;surface.height=60;
    }
    let sprite=surface;
    const g=sprite.getContext('2d'),mx=sprite.width/2,my=sprite.height/2;
    g.setTransform(1,0,0,1,mx,my);g.clearRect(-mx,-my,mx*2,my*2);
    coupe(g,v,brake,signal,Math.round(rx),Math.round(ry));
    if(damage && compressedSkin){
      if(!folded)folded=surface.cloneNode();
      const fg=folded.getContext('2d');fg.setTransform(1,0,0,1,18,30);
      fg.clearRect(-18,-30,36,60);fg.imageSmoothingEnabled=false;
      compressedSkin(fg,surface,damage,v.color,-21,21,11);
      sprite=folded;
    }
    ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.rotate(a);
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(sprite,-mx,-my);ctx.restore();
  }
  return {reset,step,contact,dismount,riderAt,bikeHull,draw,shadow};
})();
