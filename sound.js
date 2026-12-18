// Location recordings follow the moving cart, passing traffic and impact physics.
const WheelSound = (() => {
  const setting = 'one-bad-wheel.audio.v1';
  const effectsLevel = .77;
  const theme=document.getElementById('theme');
  let rolling=false,music=true;
  function playTheme() {
    if(enabled && music && rolling && theme.paused)theme.play().catch(()=>{ /* A later gesture can authorize playback. */ });
  }
  // Some media engines pause while seeking back to the first beat of a loop.
  theme.addEventListener('seeked',playTheme);
  let enabled = true;
  try { enabled = localStorage.getItem(setting) !== 'off'; } catch { /* Use the default. */ }
  try { music = localStorage.getItem('one-bad-wheel.music') !== 'off'; } catch { /* Use the default. */ }
  let ctx,master,reflections,hand,wind,lastContact,lastTakeover,landing;
  let mixFrame=0,nextMix=0,lastJoint=null,nextPileup=0,nextBike=0,lastPass=-1,lastMetal=0;
  let samples={},passes=[],heard=new WeakSet(),strikes=[];
  let nextRattle=0,nextScrub=0,lastTurn=0,loadedSide=0,launch=false;
  const engines=new WeakMap(),pulled=new WeakSet();
  const effects=new Set(),loops=new Map(),sirenKeys=new WeakMap();
  const clamp=x=>Math.max(0,Math.min(1,x));
  const range=(a,b)=>a+Math.random()*(b-a);
  const stereoX=(dx,span=68)=>Math.tanh(dx/span)*.78;
  const smallDent=()=>Math.random()<.5?'dent1':'dent2';
  function metal(){
    lastMetal=(lastMetal+1+Math.floor(Math.random()*3))%4;
    return 'metal'+(lastMetal+1);
  }

  // The recording channels are embedded as little-endian PCM. They work on file://
  // and the original sample rate is independent of the phone's output rate.
  function readSamples(){
    samples={};
    for(const [name,[rate,payload]] of Object.entries(RoadRecordings)){
      const bytes=atob(payload),count=bytes.length/2;
      const stereo=name==='rain0'||name==='rain1';
      const key=stereo?'rain':name;
      const buffer=samples[key]??=ctx.createBuffer(stereo?2:1,count,rate);
      const out=buffer.getChannelData(name==='rain1'?1:0);
      for(let i=0;i<count;i++){
        const word=bytes.charCodeAt(2*i)|(bytes.charCodeAt(2*i+1)<<8);
        out[i]=(word<<16>>16)/32768;
      }
    }
  }
  function voice(name,pan=0,hz=0){
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    const stereo=ctx.createStereoPanner?.();
    src.buffer=typeof name==='string'?samples[name]:name;
    const filter=hz?ctx.createBiquadFilter():null;
    if(filter){
      filter.type='lowpass';filter.Q.value=-3;
      filter.frequency.value=hz;
      src.connect(filter).connect(gain);
    }else src.connect(gain);
    if(stereo){
      stereo.pan.value=pan;
      gain.connect(stereo).connect(master);
    }else gain.connect(master);
    return {src,gain:gain.gain,pan:stereo?.pan,tone:filter?.frequency,dispose(){
      src.disconnect();filter?.disconnect();gain.disconnect();stereo?.disconnect();
    }};
  }
  function play(name,level,rate=1,pan=0,delay=0,skip=0,hz=0){
    const v=voice(name,pan,hz),start=ctx.currentTime+delay;
    v.src.playbackRate.value=rate;
    if(skip>0 && level>0){
      v.gain.setValueAtTime(0,start);
      v.gain.setTargetAtTime(level,start,.015);
    }else v.gain.value=level;
    effects.add(v);
    v.src.onended=()=>{effects.delete(v);v.dispose();};
    v.src.start(start,skip);
    return v;
  }
  function fade(v,now,release=.008){
    v.gain.cancelScheduledValues(now);
    v.gain.setTargetAtTime(0,now,release);
    v.src.stop(now+6*release);
    if(release<=.008)effects.delete(v);
    else effects.add(v); // A restart or mute can still silence the tail.
  }
  function releaseLoop(key,v,now,release){
    loops.delete(key);
    v.src.onended=()=>{effects.delete(v);v.dispose();};
    fade(v,now,release);
  }
  function position(v,level,pan,hz,smooth){
    const now=ctx.currentTime;
    v.gain.setTargetAtTime(level,now,smooth);
    v.pan?.setTargetAtTime(pan,now,Math.min(.048,smooth));
    v.tone?.setTargetAtTime(hz,now,Math.min(.06,smooth));
  }
  // A looping recording belongs to one actual source for its lifetime.
  // Several cars using the same take start at different points in the take.
  function bed(name,level,rate,pan=0,smooth=.083,hz=0,key=name){
    let v=loops.get(key);
    const now=ctx.currentTime;
    if(v&&v.name!==name){
      releaseLoop(key,v,now,.078);
      v=null;
    }
    if(!v){
      if(level<.001)return;
      v=voice(name,pan,hz);
      v.name=name;
      loops.set(key,v);
      v.gain.value=0;
      v.detune=typeof key==='string'?1:range(.965,1.035);
      v.src.loop=true;v.src.playbackRate.value=rate*v.detune;
      v.src.start(now,Math.random()*v.src.buffer.duration);
    }
    v.updated=mixFrame;
    if(level>=.001)v.last=now;
    if(now-v.last>1.15){releaseLoop(key,v,now);return;}
    if(level<=0){v.gain.setTargetAtTime(0,now,smooth);return;}
    position(v,level,pan,hz,smooth);
    v.src.playbackRate.setTargetAtTime(rate*v.detune,now,Math.max(smooth,.058));
  }
  function clip(seconds, sample) {
    const buffer = ctx.createBuffer(1,Math.ceil(seconds*ctx.sampleRate),ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i=0;i<data.length;i++) data[i] = sample(i/ctx.sampleRate);
    return buffer;
  }
  // Filter one turbulent source into pressure, road texture and fine grit.
  // Cutoffs are in Hz so the balance survives a phone's sample rate.
  function roadSound(seconds,shape){
    const pole=hz=>1-Math.exp(-2*Math.PI*hz/ctx.sampleRate);
    const bass=pole(170),body=pole(730),grit=pole(3800);
    let lo=0,mid=0,hi=0;
    return clip(seconds,t=>{
      const source=Math.random()*2-1;
      lo+=bass*(source-lo);mid+=body*(source-mid);hi+=grit*(source-hi);
      const envelope=Math.min(1,t/.002,(seconds-t)/.012);
      return envelope*Math.tanh(shape(t,lo,mid-lo,hi-mid));
    });
  }
  function makeHand(){
    const rush=roadSound(.31,(t,bass,air,dust)=>{
      const u=t/.31,pressure=u*u*Math.min(1,(1-u)*6);
      return pressure*(5.2*bass+(.99+u*1.25)*air+u*.22*dust);
    });
    function pebble(u,hz,grit){
      if(u<0 || u>.075)return 0;
      return Math.min(1,1500*u)*Math.exp(-100*u)*(.21*Math.sin(2*Math.PI*hz*u)+.82*grit);
    }
    function hit(tap){
      return roadSound(tap?.21:.46,(t,bass,road,grit)=>{
        const d=t*(tap?1.65:1);
        // One heavy impulse, the slab's brief recoil and loose aggregate.
        // The sharp upper edge carries the landing on smaller speakers.
        const phase=2*Math.PI*(d+.006*(1-Math.exp(-31*d)));
        const load=1.16*Math.sin(52*phase)*Math.exp(-16*d)+.57*Math.sin(102*phase)*Math.exp(-25*d)
          +.22*Math.sin(216*phase)*Math.exp(-48*d);
        const crack=(bass*4.3+road*1.95)*Math.exp(-13*d)+grit*1.4*Math.exp(-52*d);
        const scatter=pebble(d-.062,1363,grit)+.57*pebble(d-.144,1870,grit)+.37*pebble(d-.172,1479,grit);
        return load+crack+scatter;
      });
    }
    return {rush,press:hit(false),tap:hit(true)};
  }
  function streetReflections(compressor){
    // Two short, muffled reflections from opposite sides of the street.
    // Feed them forward once. The music and direct sound stay separate.
    const send=ctx.createGain(),wall=ctx.createBiquadFilter();
    send.gain.value=0;
    wall.type='lowpass';wall.frequency.value=3650;wall.Q.value=.32;
    master.connect(send).connect(wall);
    for(const side of [-1,1]){
      const bounce=ctx.createDelay(.1);
      bounce.delayTime.value=side<0?.034:.057;
      wall.connect(bounce);
      if(ctx.createStereoPanner){
        const pan=ctx.createStereoPanner();pan.pan.value=side*.68;
        bounce.connect(pan).connect(compressor);
      }else bounce.connect(compressor);
    }
    return send.gain;
  }
  function init(){
    readSamples();
    master=ctx.createGain();master.gain.value=effectsLevel;
    const compressor=ctx.createDynamicsCompressor();
    compressor.threshold.value=-15;compressor.knee.value=8;
    compressor.attack.value=.002;compressor.release.value=.18;compressor.ratio.value=5;
    master.connect(compressor).connect(ctx.destination);
    reflections=streetReflections(compressor);
    hand=makeHand();
  }
  function stopWind(){
    if(wind){fade(wind.voice,ctx.currentTime);wind=null;}
  }
  function handContact(attack){
    if(!attack || attack===lastContact)return;
    stopWind();lastContact=attack;
    const tap=attack.style==='tap',power=attack.power??1;
    play(tap?hand.tap:hand.press,(tap?.55:.73)*power,1+(1-power)*.26);
    play(tap?'dent1':'slam2',power*.52,tap?.91:.71);
    play('grass',.24*power,1.54,.16,.026);
    if(attack.style==='hook' && !attack.blocked)play('scuff',.47*power,1.24);
  }
  function handMotion(creature){
    if(creature && lastTakeover!==creature)play(hand.rush,.33,.46);
    lastTakeover=creature||null;
    const a=creature?.attack;
    if(!a){lastContact=null;stopWind();return;}
    if(lastContact===a)return;
    const left=a.warn-creature.clock;
    if(left<=0){handContact(a);return;}
    const duration=a.style==='tap'?.14:.31;
    if(left>duration || wind?.attack===a || left<.025)return;
    stopWind();
    const rush=play(hand.rush,.43*(a.power??1),hand.rush.duration/duration,0,0,hand.rush.duration*(1-left/duration));
    wind={attack:a,voice:rush};
    rush.src.onended=()=>{
      effects.delete(rush);rush.dispose();
      if(wind?.voice===rush)wind=null;
    };
  }
  function sessionType(type) {
    try {
      if(navigator.audioSession && navigator.audioSession.type!==type) navigator.audioSession.type=type;
    } catch { /* The embedding browser can manage routing itself. */ }
  }
  function unlock() {
    if(!enabled) return;
    sessionType('playback');
    playTheme();
    const Engine=window.AudioContext || window.webkitAudioContext;
    if(!Engine) return;
    try {
      if(!ctx)ctx=new Engine();
      // Resume inside the gesture, before unpacking the samples.
      if(ctx.state!=='running') ctx.resume().catch(() => {});
      if(!master)init();
    } catch {
      if(ctx)ctx.close().catch(()=>{});
      ctx=null;master=null;loops.clear();playTheme();
    }
  }
  function silence(impact=false){
    if(!master)return;
    const now=ctx.currentTime;
    landing=null;stopWind();
    reflections.setTargetAtTime(0,now,impact?.3:.02);
    for(const v of effects)fade(v,now,impact?.11:.008);
    passes=[];strikes=[];
    for(const [key,v] of loops){
      const tail=typeof key!=='string'||key==='rail'||key==='rotor'||key==='aircraft';
      releaseLoop(key,v,now,impact&&tail?.195:.008);
    }
    nextMix=0;
  }
  function start(fresh=true){
    if(fresh){
      silence();heard=new WeakSet();lastContact=lastTakeover=null;
      lastJoint=null;nextBike=nextPileup=lastTurn=0;launch=true;
      nextRattle=nextScrub=loadedSide=0;
    }
    rolling=true;nextMix=0;
    unlock();
    if(master)master.gain.setTargetAtTime(enabled?effectsLevel:0,ctx.currentTime,.024);
  }
  function toggle(){
    enabled=!enabled;
    if(enabled)unlock();
    else pause();
    if(master)master.gain.setTargetAtTime(enabled?effectsLevel:0,ctx.currentTime,.012);
    try{localStorage.setItem(setting,enabled?'on':'off');}catch{ /* Session-only sound setting. */ }
  }
  function toggleMusic(){
    music=!music;
    if(!music)theme.pause();
    else playTheme();
    try{localStorage.setItem('one-bad-wheel.music',music?'on':'off');}catch{ /* Session-only music setting. */ }
  }
  function pause(){
    rolling=false;theme.pause();silence();sessionType('auto');
  }
  // The listener travels with the basket. One lane is about 52 world units.
  // In mono, the changing spectrum and radial speed still carry distance.
  function space(dx,dy,vx=0,vy=0,height=0){
    const distance=Math.hypot(dx,dy,height);
    const behind=clamp(-dy/(distance+12));
    const pan=.76*dx/Math.hypot(dx,dy*.69,height,24);
    const hz=780+10000*(1-.48*behind)/(1+(distance/119)**2);
    const closing=-(dx*vx+dy*vy)/Math.max(distance,24);
    return {distance,pan,hz,pitch:1+.067*Math.tanh(closing/284),behind};
  }
  function falloff(s,near,limit){
    return (1-.22*s.behind)*clamp((limit-s.distance)/(.34*limit))/(1+(s.distance/near)**2);
  }
  function wheels(c){
    const speed=clamp((c.forwardSpeed-82)/148),corner=clamp(Math.abs(c.velocity)/109);
    const load=clamp((18-c.velocity)/105),lot=c.phase==='lot',wet=c.weather?.wet||0;
    const rough=lot?.84:.76,rate=.89+speed*.26;
    const surface=c.wheelSurface?.()||c.surface;
    const strip=surface?.strip||0,joint=surface?.joint;
    const turn=c.velocity/115,twist=clamp(Math.abs(turn-lastTurn)*9);
    const now=ctx.currentTime;
    // The steady sound is a rolling wheel. The basket loads in a turn,
    // then the loose caster clicks into its new position as it straightens.
    bed('rubber',.079+.057*speed,rate,0,.13,610+speed*220);
    bed('tread',(.013+.064*speed+.018*corner)*(1-.44*wet),.86+.22*speed,
      -.13*turn,.105,1280+1210*speed+480*corner);
    bed('basket',rough*(.024+.036*corner+.028*twist),rate,-.12,.11,2140+660*corner);
    // The bad wheel chatters when loaded or on a rumble strip. In a
    // straight line leave room for a passing vehicle to come into earshot.
    bed('caster',rough*.039*load*load+(strip?.081:0),rate+.03*load+(strip?.10:0),
      strip?strip*.36:.22,.084,2050+680*load);
    // A film of water on the road lingers when a shower has passed.
    bed('wetRoll',wet*(.026+.038*speed+.013*corner),.91+.13*speed,
      -.09*turn,.14,3020+1270*speed);
    if(Math.abs(turn)>.46)loadedSide=Math.sign(turn);
    if(loadedSide && turn*loadedSide<.08){
      if(now>nextRattle && twist>.28){
        play('flick',.013+.021*twist,range(.94,1.06),.2,0,0,2240);
        nextRattle=now+range(.64,1.17);
      }
      loadedSide=0;
    }
    if(corner>.73&&load>.7&&now>nextScrub){
      play('strain',.018+.019*corner,range(.95,1.04),.21,0,0,1950);
      nextScrub=now+range(1.67,3.05);
    }
    lastTurn=turn;
    if(joint!=null && lastJoint!=null && joint>lastJoint){
      // Each axle meets the same visible seam, fourteen units apart.
      play(joint%2?'joint1':'joint2',.106+.055*speed,range(.88,1.03),.12,0,0,4010);
      play('joint3',.062,1.05,-.08,14/c.forwardSpeed,0,2600);
    }
    lastJoint=joint;
  }
  function surroundings(c){
    const city=clamp(Math.min(c.distance-c.cityStart,c.desertStart-c.distance)/950)||0;
    const covered=c.deckCover||0;
    reflections.setTargetAtTime(.084*city+.217*covered,ctx.currentTime,.047);
    // Keep the same stereo take running through a flyover. The deck
    // blocks direct drops while the wet surface remains audible below.
    const shower=c.weather?.rain||0;
    bed('rain',(.124+.055*shower)*shower*(1-.86*covered),1,0,.124,7150-5550*covered);
    // Two independent sections of a distant road, widening as the lot
    // falls away. Reduce the open air at the lip of a concrete deck.
    const open=clamp((c.distance-1870)/2950);
    const airLevel=(.012+.065*open+.022*city+.00045*Math.abs(c.incident?.wind||0))*(1-.76*covered);
    bed('horizon',airLevel,.94,-.68,.12,2900-1300*covered,'trafficL');
    bed('horizon',airLevel*.87,1.05,.68,.14,3300-1450*covered,'trafficR');
    if(c.loose || loops.has('loose')){
      const v=c.loose;
      if(v){
        const s=space(v.x-c.x,v.y-c.distance,v.vx-c.velocity,v.vy-c.forwardSpeed);
        const pace=clamp(Math.hypot(v.vx,v.vy)/34);
        bed('basket',.20*pace*falloff(s,95,240),(.72+.22*pace)*s.pitch,s.pan,.057,s.hz,'loose');
      }else bed('basket',0,1,0,.06,0,'loose');
    }
    const f=c.flyby,r=c.railSound,a=c.air;
    const sky=1-.76*covered;
    if(a){
      const s=space(a.x-c.x,a.lead,0,0,112);
      bed('rotor',(.19+.072*clamp((a.exposure||0)/1.45))*falloff(s,211,570)*(a.fade??1)*sky,
        .98,s.pan,.155,420+s.hz*.56*sky);
    }else bed('rotor',0,1,0,.33);
    if(f){
      const s=space(f.dx,-54,(f.vx||0)-c.velocity,0,f.altitude||75);
      bed('aircraft',.39*falloff(s,152,480)*sky*f.opacity,s.pitch,s.pan,.099,580+s.hz*.74*sky);
    }else bed('aircraft',0,1,0,.21);
    if(r){
      bed('rail',.245*r.level*(1-.35*covered),.95,stereoX(r.dx,128),.148,650+4200*r.level**2);
    }else bed('rail',0,1,0,.27);
  }
  // Match the peak of each recorded tire rush to the closest point of the
  // two trajectories. The recordings already contain their own pitch sweep.
  const peaks={pass1:.79,pass2:.89,pass3:.88,pass4:.94,rev:.8,coupe:.95,bike:1.19,hiss:.7};
  const performanceCar=v=>v.club==='coupe'||(v.incident?.kind==='slingshot'&&v===v.incident.car);
  function rush(c,p){
    const {car,s,dx,dy,vx,vy}=p;
    if(heard.has(car)||passes.length>=3||p.speed<16||p.lot)return;
    // A lane change behind the cart never counts as an overtake. Only
    // vehicles on cross streets pass by on the transverse axis.
    const across=p.across&&Math.abs(car.vx)>Math.abs(car.vy||0);
    const relative=across?Math.hypot(vx,vy):Math.abs(vy);
    if(relative<35)return;
    const eta=across?-(dx*vx+dy*vy)/(relative*relative):-dy/vy;
    if(eta<-.024||eta>1.45||Math.hypot(dx+vx*eta,dy+vy*eta)>86)return;
    const bike=car.club==='bike',sport=performanceCar(car),wet=c.weather?.wet||0;
    const oncoming=car.vy< -12||across;
    const overtake=!oncoming&&!sport&&!bike&&vy<=90&&wet<.36;
    if(overtake&&Math.abs(dx+vx*eta)>55)return;
    const fast=clamp((relative-66)/208);
    const rate=bike?.98:overtake?.72+.25*clamp(relative/148):.9+.14*fast;
    if(eta>(bike?peaks.bike:sport?peaks.coupe:overtake?.68:.76)/rate)return;
    heard.add(car);
    let name;
    if(bike||sport)name=bike?'bike':'coupe';
    else if(vy>90&&!across)name='rev';
    else if(overtake)name='hiss';
    else{
      const takes=wet>.36?['pass3','pass4','pass1']:['pass1','pass2','pass4'];
      lastPass=(lastPass+1+Math.floor(Math.random()*2))%3;
      name=takes[lastPass];
    }
    const regular=oncoming && !sport && !bike;
    const large=car.model===2||car.federal||car.medic;
    const chassis=regular?(large?.94:car.model===0?1.045:1):1;
    const pitch=rate*chassis*range(.965,1.035),skip=Math.max(0,peaks[name]-eta*pitch);
    // Approaching a braking compact and meeting a truck at speed should
    // not produce the same rush. Most of the water belongs to the road.
    const tread=clamp((p.speed-19)/46);
    const body=large?1.09:car.model===0?.83:.97;
    const strength=regular?(.12+.156*fast)*(.64+.36*tread)*body*(1+.11*wet)*(name==='pass4'?.79:1):
      (bike?.28:sport?.32:.15+.14*fast)*(1+.18*wet);
    const voice=play(name,0,pitch,s.pan,0,skip,s.hz);
    passes.push({car,voice,strength,end:ctx.currentTime+(samples[name].duration-skip)/pitch});
  }
  function passingTraffic(c){
    const now=ctx.currentTime,nearby=new Map(),motors=[],sirens=[];
    function listen(car,lot=false,across=false){
      if(!car||car.wreck||car.disabled||car.boat||car.towed||nearby.has(car))return;
      const dx=car.x-c.x,dy=car.y-c.distance;
      if(Math.abs(dy)>510||Math.abs(dx)>510)return;
      const u=car.vx||0,v=car.vy??car.speed??0;
      const vx=u-c.velocity,vy=v-c.forwardSpeed;
      const s=space(dx,dy,vx,vy),speed=Math.hypot(u,v);
      if(s.distance>165&&s.pitch<1)heard.delete(car);
      const p={car,s,dx,dy,vx,vy,speed,lot,across};
      nearby.set(car,p);
      if(car.lights||car.medic){
        if(!sirenKeys.has(car))sirenKeys.set(car,{});
        p.key=sirenKeys.get(car);
        sirens.push(p);
      }
      if(s.distance>365)return;
      p.rank=s.distance*(loops.has(car)?.79:1);
      motors.push(p);
    }
    for(const v of c.traffic)listen(v);
    for(const v of c.lotTraffic)if(v.moving)listen(v,true);
    for(const v of c.crossings||[])listen(v,false,true);
    for(const v of [c.patrol,c.backup,c.ambulance,...c.feds])listen(v);
    // Keep the same engines playing across lane changes. A small priority
    // advantage prevents swapping voices repeatedly in dense traffic.
    motors.sort((a,b)=>a.rank-b.rank);
    for(const p of motors.slice(0,5)){
      const {s,car,speed}=p;
      const heavy=car.model===2||car.federal||car.medic;
      const bike=car.club==='bike',sport=performanceCar(car);
      const rpm=clamp(speed/178);
      let engine=engines.get(car);
      if(!engine){engine={speed,time:now,load:0};engines.set(car,engine);}
      const delta=now-engine.time;
      const load=delta>0 && delta<.18?clamp((speed-engine.speed)/delta/85):0;
      engine.load+=(load-engine.load)*.37;engine.speed=speed;engine.time=now;
      // A driver easing out of a parking space stays in first gear.
      // Keep one engine take through braking, the wait and pulling away.
      const name=p.lot||speed<9?'idle':heavy?'diesel':'motor';
      const rate=p.lot?.94+.30*rpm+.05*engine.load:
        (heavy?.76:bike?1.21:sport?1.02:.81)+.29*rpm+.105*engine.load;
      const weight=p.lot?.047+.058*rpm+.023*engine.load:
        (.124+.074*rpm+.108*engine.load)*(heavy?1.18:1);
      const blocked=car.screened?.56:1;
      bed(name,weight*falloff(s,68,350)*blocked,rate*s.pitch,s.pan,.054,s.hz*blocked,car);
      if(!pulled.has(car) && engine.load>.53 && s.distance<185 && (sport || car.strike)){
        pulled.add(car);
        const rate=sport?1:.78;
        const voice=play('pull',0,rate,s.pan,0,0,s.hz);
        passes.push({car,voice,strength:sport?.27:.14,end:now+samples.pull.duration/rate});
      }
      rush(c,p);
    }
    for(let i=passes.length-1;i>=0;i--){
      const p=passes[i],source=nearby.get(p.car);
      if(!source||now>=p.end){
        if(!source&&p.end>now)fade(p.voice,now,.04);
        passes.splice(i,1);continue;
      }
      const s=source.s;
      const tight=1+.26*clamp((39-s.distance)/19);
      position(p.voice,tight*p.strength*falloff(s,69,283),s.pan,s.hz*.93,.027);
    }
    // A second unit enters with its own siren at a different bearing. Never
    // relocate the first siren just because the two vehicles traded places.
    sirens.sort((a,b)=>a.s.distance*(loops.has(a.key)?.77:1)-b.s.distance*(loops.has(b.key)?.77:1));
    for(const {s,car,key} of sirens.slice(0,2)){
      const short=car.medic||car===c.backup;
      const covered=car.screened||car.retired;
      const level=(short?.123:.158)*falloff(s,110,488)*(covered?.4:1);
      bed(short?'yelp':'wail',level,(car.medic?1.045:.955)*s.pitch,s.pan,.088,Math.min(covered?1150:4650,s.hz*.8),key);
    }
    for(const [key,v] of loops){
      if(typeof key!=='string'&&v.updated!==mixFrame)releaseLoop(key,v,now,.093);
    }
  }
  // Roadside sources stay on the truck as it moves. Only the spray or
  // cargo that actually touches the cart makes a sound at the listener.
  function machinery(c,e){
    let water=0,brush=0,s=space(0,0),speed=1;
    if(e?.car && !e.car.wreck){
      const v=e.car,dx=v.x-c.x,dy=v.y-c.distance;
      if(e.spray){
        s=space(dx+11*e.spray.side,dy-14,0,v.vy-c.forwardSpeed);
        water=.38*e.spray.pressure;speed=1.12;
      }else if(e.sweep){
        s=space(dx,dy+8,0,v.vy-c.forwardSpeed);
        brush=.24+.042*Math.sin(c.elapsed*12);
      }else if(e.failure){
        s=space(dx,dy+18,0,v.vy-c.forwardSpeed);
        water=.145*clamp((c.elapsed-e.failure.t)*2);
      }
    }
    bed('mist',water*falloff(s,88,340),speed*s.pitch,s.pan,.064,s.hz,'waterJet');
    bed('tread',brush*falloff(s,76,290),.76*s.pitch,s.pan,.068,s.hz*.79,'brooms');
  }
  function move(c){
    if(!enabled || !rolling || ctx?.state!=='running')return;
    if(launch){
      launch=false;
      if(c.elapsed<.17){
        play('joint2',.068,.98,-.05,0,0,2600);
      }
    }
    handMotion(c.creature);
    const hazard=c.incident;
    if(hazard?.splashed!=null && !hazard.heard){
      hazard.heard=true;
      if(c.elapsed-hazard.splashed<.12)play('splash',hazard.spray?.42:.29,1.32,hazard.spray?.2:0);
    }
    if(hazard?.load?.cracked && !hazard.sounded){
      hazard.sounded=true;
      const box=hazard.kind==='cooler',car=hazard.car;
      const hit={x:car?.x??hazard.x,y:car?car.y-35:hazard.y};
      debris(hit,c,box?'joint2':'joint1',box?.32:.41,box?.84:.69);
      if(box)debris(hit,c,'fleck',.31,1.39,.065);
    }
    if(hazard?.thud!=null && hazard.played!==hazard.thud){
      hazard.played=hazard.thud;
      if(c.elapsed-hazard.thud<.12){
        if(hazard.kind==='sweeper'){
          const side=hazard.sweep?.touch?.side||-1;
          play('scuff',.21,1.33,-side*.34,0,0,4100);
          play('flick',.18,1.14,.1,.056);
        }else if(hazard.kind==='beachball'){
          const side=-Math.sign(hazard.ball.tug)*.18;
          play('joint3',.17,1.24,side,0,0,1850);
          play('flick',.08,1.17,side,.022,0,3800);
        }else if(hazard.kind==='cooler'){
          play('joint3',.29,.86,.13);play('fleck',.36,1.13,-.21,.039);
        }else if(hazard.kind==='water')play('splash',.53,1.2);
        else if(hazard.kind==='spill')play('fold',.35,1.25);
        else if(hazard.kind==='float')play('scuff',.16,.76);
        else play(smallDent(),.295,range(.9,1.28));
      }
    }
    if(ctx.currentTime<nextMix)return;
    mixFrame++;
    nextMix=ctx.currentTime+.026;
    wheels(c);passingTraffic(c);surroundings(c);machinery(c,hazard);
    // Other collisions stay at their point of contact as we roll past.
    for(let i=strikes.length-1;i>=0;i--){
      const p=strikes[i],now=ctx.currentTime;
      if(now>=p.end){strikes.splice(i,1);continue;}
      if(now<p.start)continue;
      const s=space(p.x-c.x,p.y-c.distance);
      position(p.voice,p.level*falloff(s,75,390),s.pan,s.hz,.046);
    }
  }
  function aftermath(c){
    const hit=c.impact,body=hit?.tumble;
    if(!landing || hit!==landing.hit || !body || rolling || !enabled)return;
    const h=landing,age=body.age,bounces=body.bounces||[];
    if(!Number.isFinite(age)||age<=h.age)return;
    h.age=age;
    if(age>3){landing=null;return;}
    const first=h.count;h.count=bounces.length;
    const spare=hit.second?.bounces;
    if(spare?.length && spare.length!==h.second){
      h.second=spare.length;
      const b=spare.at(-1);
      if(age-b.time<.10 && age>h.nextKnock && b.speed>16)
        play('joint3',.09+Math.min(.21,b.speed*.002),.94,-h.pan);
    }
    if(ctx.state!=='running' || document.hidden)return;
    let hard=0;
    for(let i=first;i<bounces.length;i++){
      const b=bounces[i];
      if(age-b.time<=.11 && b.time>.065)hard=Math.max(hard,Math.abs(b.speed));
    }
    if(hard>11 && age>=h.nextKnock && h.knocks<5){
      const force=clamp(hard/115);
      play(hard>38?metal():'joint2',.135+.48*force,range(.93,1.12)-.18*force,h.pan);
      if(hard>50)play(smallDent(),.33*force,.87,h.pan,.01);
      h.nextKnock=age+.092;h.knocks++;
    }
    const slip=Math.abs(body.slide);
    if(body.z<.8 && slip>23 && age>=h.nextSkid && h.skids<3){
      const speed=clamp(slip/156);
      play('scuff',.09+.25*speed,.8+.35*speed,h.pan);
      h.nextSkid=age+.31;h.skids++;
    }
  }
  function crash(c){
    rolling=false;theme.pause();silence(true);
    if(!enabled || ctx?.state!=='running')return;
    if(c.crashReason==='erased'){
      handContact(c.creature?.attack);play('metal4',.51,.72);return;
    }
    if(c.crashReason==='abducted'){
      play(hand.rush,.52,.4);
      play('pass2',.28,.65,0,.08);return;
    }
    if(c.runoff){play('grass',.82,range(.89,1.04));return;}
    const hit=c.impact,v=hit?.vehicle;
    const pan=hit?.side==='left'?-.32:hit?.side==='right'?.32:0;
    if(hit)landing={hit,pan,age:0,count:0,knocks:0,skids:0,nextKnock:0,nextSkid:pan?.41:.1};
    if(hit?.kind==='cart'){
      play('rattle',.72,.91,pan);play(smallDent(),.56,1.05);return;
    }
    const speed=hit?.force??c.forwardSpeed;
    const soft=c.distance<c.freewayEnd && v && hit.panelForce<=45 && (hit.kind!=='traffic'||speed<145);
    const power=clamp(speed/220);
    if(soft){
      play(smallDent(),.55+.25*power,range(.93,1.15),pan);
      play('joint2',.32,.93,0,.036);
      if(pan)play('scuff',.24,1.15,pan);
      return;
    }
    // First contact, crumpling sheet metal, then fragments hitting the road.
    // Reserve broken glass for a hard hit on a vehicle.
    play(Math.random()<.5?'slam1':'slam2',.58+.29*power,range(.88,1.03),pan);
    play(metal(),.36+.25*power,range(.76,1.06),-.09,.022);
    if(v){
      play(power>.66?'wreck':'fold',.28+.52*power,.98-.12*power,pan,.026);
      if(power>.8)play('glass',.44*power,range(.88,1.07),-pan,.104);
    }
    if(pan)play('slide',.28+.22*power,range(.89,1.17),pan,.048);
  }
  function debris(hit,c,name,level,rate,delay=0){
    const x=hit?.x??c.x,y=hit?.y??c.distance,s=space(x-c.x,y-c.distance);
    const start=ctx.currentTime+delay;
    const voice=play(name,level*falloff(s,75,390),rate,s.pan,delay,0,s.hz);
    strikes.push({voice,x,y,level,start,end:start+samples[name].duration/rate});
  }
  function bikeHit(hit,c){
    if(!enabled || !rolling || ctx?.state!=='running')return;
    nextBike=ctx.currentTime+.12;
    debris(hit,c,smallDent(),.62,1.07);
    debris(hit,c,'metal4',.51,range(.87,1.04),.042);
    debris(hit,c,'slide',.31,1.16,.119);
  }
  function pileup(hit,c){
    if(!enabled || !rolling || ctx?.state!=='running' || ctx.currentTime<Math.max(nextBike,nextPileup))return;
    if(Math.hypot(hit.x-c.x,hit.y-c.distance)>390 || hit.force<8)return;
    const force=clamp(hit.force/145);
    nextPileup=ctx.currentTime+.18;
    debris(hit,c,force<.29?smallDent():'slam1',.39+.41*force,range(.84,1.07));
    if(force>.3)debris(hit,c,force>.69?'wreck':'fold',.58*force,range(.9,1.11),.047);
  }
  return {start,unlock,pause,move,crash,aftermath,bikeHit,pileup,toggle,toggleMusic,
    get enabled(){return enabled;},get music(){return music;}};
})();
