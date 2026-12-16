// Location recordings follow the moving cart, passing traffic and impact physics.
const WheelSound = (() => {
  const setting = 'one-bad-wheel.audio.v1';
  const effectsLevel = .69;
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
  const effects=new Set(),loops=new Map(),sirenKeys=new WeakMap();
  const clamp=x=>Math.max(0,Math.min(1,x));
  const range=(a,b)=>a+Math.random()*(b-a);
  const stereoX=(dx,span=68)=>Math.tanh(dx/span)*.78;
  const smallDent=()=>Math.random()<.5?'dent1':'dent2';
  function metal(){
    lastMetal=(lastMetal+1+Math.floor(Math.random()*3))%4;
    return 'metal'+(lastMetal+1);
  }

  // Short mono takes are embedded as little-endian PCM. They work on file://
  // and the original sample rate is independent of the phone's output rate.
  function readSamples(){
    samples={};
    for(const [name,[rate,payload]] of Object.entries(RoadRecordings)){
      const bytes=atob(payload),count=bytes.length/2;
      const buffer=ctx.createBuffer(1,count,rate),out=buffer.getChannelData(0);
      for(let i=0;i<count;i++){
        const word=bytes.charCodeAt(2*i)|(bytes.charCodeAt(2*i+1)<<8);
        out[i]=(word<<16>>16)/32768;
      }
      samples[name]=buffer;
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
    wall.type='lowpass';wall.frequency.value=2900;wall.Q.value=.32;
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
    compressor.threshold.value=-13;compressor.knee.value=9;
    compressor.attack.value=.003;compressor.release.value=.17;compressor.ratio.value=4;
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
      lastJoint=null;nextBike=nextPileup=0;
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
    const hz=610+8200*(1-.57*behind)/(1+(distance/100)**2);
    const closing=-(dx*vx+dy*vy)/Math.max(distance,24);
    return {distance,pan,hz,pitch:1+.067*Math.tanh(closing/284),behind};
  }
  function falloff(s,near,limit){
    return (1-.22*s.behind)*clamp((limit-s.distance)/(.34*limit))/(1+(s.distance/near)**2);
  }
  function wheels(c){
    const speed=clamp((c.forwardSpeed-94)/158),corner=clamp(Math.abs(c.velocity)/122);
    const load=clamp((12-c.velocity)/113),lot=c.phase==='lot',wet=c.weather?.wet||0;
    const rough=lot?1:.61,rate=.87+speed*.29;
    const surface=c.wheelSurface?.()||c.surface;
    const strip=surface?.strip||0,joint=surface?.joint;
    // The wire basket only chatters under load. On the open road leave
    // some space between wheel ticks for the traffic to come through.
    bed('rubber',.083+speed*.041,rate,0,.14,320+speed*175);
    bed('basket',rough*(.022+.055*corner),rate*.96,-.065,.118,2200+810*corner);
    bed('caster',rough*(.019+.076*load)+(strip?.106:0),rate+.044*load+(strip?.17:0),
      strip?strip*.32:.18,.063,2450+760*load);
    bed('wires',rough*(.027+.026*speed+.02*corner),rate*.84,.04,.11,2480);
    bed('wash',.13*wet+.089*(c.weather?.rain||0)+.0007*Math.abs(c.incident?.wind||0),.78+.26*speed,0,.17,2950);
    if(joint!=null && lastJoint!=null && joint>lastJoint){
      // Each axle meets the same visible seam, fourteen units apart.
      play(joint%2?'joint1':'joint2',.062+.033*speed,range(.94,1.03),.12,0,0,3300);
      play('joint3',.034,1.05,-.08,14/c.forwardSpeed,0,2380);
    }
    lastJoint=joint;
  }
  function surroundings(c){
    const city=clamp(Math.min(c.distance-c.cityStart,c.desertStart-c.distance)/950)||0;
    const covered=c.deckCover||0;
    reflections.setTargetAtTime(.058*city+.145*covered,ctx.currentTime,.061);
    const f=c.flyby,r=c.railSound,a=c.air;
    const sky=1-.76*covered;
    if(a){
      const s=space(a.x-c.x,a.lead,0,0,112);
      bed('rotor',.15*falloff(s,211,570)*(a.fade??1)*sky,1,s.pan,.245,420+s.hz*.48*sky);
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
  const peaks={pass1:.77,pass2:.84,pass3:.86,pass4:.91,rev:.79,coupe:.94,bike:1.27};
  function rush(c,p){
    const {car,s,dx,dy,vx,vy}=p;
    if(heard.has(car)||passes.length>=3||p.speed<16||p.lot)return;
    // A lane change behind the cart never counts as an overtake. Only
    // vehicles on cross streets pass by on the transverse axis.
    const across=p.across&&Math.abs(car.vx)>Math.abs(car.vy||0);
    const relative=across?Math.hypot(vx,vy):Math.abs(vy);
    if(relative<66)return;
    const eta=across?-(dx*vx+dy*vy)/(relative*relative):-dy/vy;
    if(eta<-.024||eta>1.45||Math.hypot(dx+vx*eta,dy+vy*eta)>86)return;
    const bike=car.club==='bike',sport=car.club==='coupe',wet=c.weather?.wet||0;
    const oncoming=car.vy< -12||across;
    const fast=clamp((relative-66)/208);
    const rate=bike?.98:.9+.14*fast;
    if(eta>(bike?peaks.bike:sport?peaks.coupe:.76)/rate)return;
    heard.add(car);
    let name;
    if(bike||sport)name=bike?'bike':'coupe';
    else if(vy>90&&!across)name='rev';
    else if(!oncoming&&wet<.36)return; // The engine and rolling tires carry routine passes.
    else{
      const takes=wet>.36?['pass3','pass4','pass1']:['pass1','pass2','pass4'];
      lastPass=(lastPass+1+Math.floor(Math.random()*2))%3;
      name=takes[lastPass];
    }
    const pitch=rate*range(.965,1.035),skip=Math.max(0,peaks[name]-eta*pitch);
    const strength=(bike?.22:sport?.29:oncoming?.12+.18*fast:.074+.08*fast)*(1+.24*wet);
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
      const bike=car.club==='bike',sport=car.club==='coupe';
      const rpm=clamp(speed/178);
      const name=speed<9?'idle':heavy?'diesel':'motor';
      const rate=(heavy?.69:bike?1.13:sport?.97:.79)+.33*rpm;
      const weight=(.143+.091*rpm)*(heavy?1.13:1);
      bed(name,weight*falloff(s,65,330),rate*s.pitch,s.pan,.065,s.hz,car);
      rush(c,p);
    }
    for(let i=passes.length-1;i>=0;i--){
      const p=passes[i],source=nearby.get(p.car);
      if(!source||now>=p.end){
        if(!source&&p.end>now)fade(p.voice,now,.04);
        passes.splice(i,1);continue;
      }
      const s=source.s;
      position(p.voice,p.strength*falloff(s,61,250),s.pan,s.hz*.79,.045);
    }
    // A second unit enters with its own siren at a different bearing. Never
    // relocate the first siren just because the two vehicles traded places.
    sirens.sort((a,b)=>a.s.distance*(loops.has(a.key)?.77:1)-b.s.distance*(loops.has(b.key)?.77:1));
    for(const {s,car,key} of sirens.slice(0,2)){
      const short=car.medic||car===c.backup;
      const level=(short?.119:.151)*falloff(s,98,488);
      bed(short?'yelp':'wail',level,(car.medic?1.045:.955)*s.pitch,s.pan,.082,Math.min(4600,s.hz*.72),key);
    }
    for(const [key,v] of loops){
      if(typeof key!=='string'&&v.updated!==mixFrame)releaseLoop(key,v,now,.093);
    }
  }
  function move(c){
    if(!enabled || !rolling || ctx?.state!=='running')return;
    handMotion(c.creature);
    const hazard=c.incident;
    if(hazard?.splashed!=null && !hazard.heard){
      hazard.heard=true;
      if(c.elapsed-hazard.splashed<.12)play('splash',.29,1.4);
    }
    if(hazard?.load?.cracked && !hazard.sounded){
      hazard.sounded=true;play('joint2',.33,.69);
    }
    if(hazard?.thud!=null && hazard.played!==hazard.thud){
      hazard.played=hazard.thud;
      if(c.elapsed-hazard.thud<.12){
        if(hazard.kind==='water')play('splash',.53,1.2);
        else if(hazard.kind==='spill')play('fold',.35,1.25);
        else if(hazard.kind==='float')play('scuff',.16,.76);
        else play(smallDent(),.295,range(.9,1.28));
      }
    }
    if(ctx.currentTime<nextMix)return;
    mixFrame++;
    nextMix=ctx.currentTime+.026;
    wheels(c);passingTraffic(c);surroundings(c);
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
