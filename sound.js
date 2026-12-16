// Location recordings follow the moving cart, passing traffic and impact physics.
const WheelSound = (() => {
  const setting = 'one-bad-wheel.audio.v1';
  const effectsLevel = .69;
  const theme=document.getElementById('theme');
  let rolling=false;
  function playTheme() {
    if(enabled && rolling && theme.paused)theme.play().catch(()=>{ /* A later gesture can authorize playback. */ });
  }
  // Some media engines pause while seeking back to the first beat of a loop.
  theme.addEventListener('seeked',playTheme);
  let enabled = true;
  try { enabled = localStorage.getItem(setting) !== 'off'; } catch { /* Use the default. */ }
  let ctx,master,reflections,hand,wind,lastContact,lastTakeover,landing;
  let nextMix=0,nextJoint=0,nextPileup=0,nextBike=0,lastPass=-1,lastMetal=0;
  let samples={},loops={},passes=[],heard=new WeakSet();
  const effects=new Set();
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
  function voice(name,pan=0){
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    const stereo=ctx.createStereoPanner?.();
    src.buffer=typeof name==='string'?samples[name]:name;
    src.connect(gain);
    if(stereo){
      stereo.pan.value=pan;
      gain.connect(stereo).connect(master);
    }else gain.connect(master);
    return {src,gain:gain.gain,pan:stereo?.pan,dispose(){
      src.disconnect();gain.disconnect();stereo?.disconnect();
    }};
  }
  function play(name,level,rate=1,pan=0,delay=0,skip=0){
    const v=voice(name,pan),start=ctx.currentTime+delay;
    v.src.playbackRate.value=rate;
    if(skip>0){
      v.gain.setValueAtTime(0,start);
      v.gain.setTargetAtTime(level,start,.015);
    }else v.gain.value=level;
    effects.add(v);
    v.src.onended=()=>{effects.delete(v);v.dispose();};
    v.src.start(start,skip);
    return v;
  }
  function fade(v,now){
    v.gain.cancelScheduledValues(now);
    v.gain.setTargetAtTime(0,now,.008);
    v.src.stop(now+.05);
    effects.delete(v);
  }
  // Keep the rolling layers independent. Their recorded variations drift
  // past each other, without a click or an audible beat at the loop point.
  function bed(name,level,rate,pan=0,smooth=.083){
    let v=loops[name];
    const now=ctx.currentTime;
    if(!v){
      if(level<.001)return;
      v=loops[name]=voice(name,pan);
      v.gain.value=0;
      v.src.loop=true;v.src.playbackRate.value=rate;
      v.src.start(now,['wail','yelp','aircraft'].includes(name)?0:Math.random()*v.src.buffer.duration);
    }
    v.gain.setTargetAtTime(level,now,smooth);
    v.src.playbackRate.setTargetAtTime(rate,now,.13);
    v.pan?.setTargetAtTime(pan,now,.085);
    if(level>.001)v.last=now;
    else if(now-v.last>1.15){
      v.src.onended=v.dispose;
      fade(v,now);delete loops[name];
    }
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
      ctx=null;master=null;loops={};playTheme();
    }
  }
  function silence(){
    if(!master)return;
    const now=ctx.currentTime;
    landing=null;stopWind();
    reflections.setTargetAtTime(0,now,.02);
    for(const v of effects)fade(v,now);
    passes=[];
    for(const v of Object.values(loops)){
      v.src.onended=v.dispose;
      fade(v,now);
    }
    loops={};nextMix=0;
  }
  function start(fresh=true){
    if(fresh){
      silence();heard=new WeakSet();lastContact=lastTakeover=null;
      nextJoint=nextBike=nextPileup=0;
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
  function pause(){
    rolling=false;theme.pause();silence();sessionType('auto');
  }
  function wheels(c){
    const speed=clamp((c.forwardSpeed-94)/158),corner=clamp(Math.abs(c.velocity)/122);
    const load=clamp((12-c.velocity)/113),lot=c.phase==='lot',wet=c.weather?.wet||0;
    const rough=lot?1:.71,rate=.83+speed*.39;
    bed('rubber',.21+speed*.15,rate,0);
    bed('basket',rough*(.21+.115*corner),rate*.98,-.12);
    bed('caster',rough*(.12+.22*load),rate+.06*load,.27,.05);
    bed('wires',rough*(.034+.092*corner),rate*.79,.06);
    bed('wash',.28*wet+.15*(c.weather?.rain||0)+.001*Math.abs(c.incident?.wind||0),.78+.26*speed);
    if(c.distance>=nextJoint){
      if(nextJoint){
        const hit='joint'+(1+Math.floor(Math.random()*3));
        play(hit,(.074+load*.092+corner*.025)*rough,range(.76,1.02),.21);
      }
      nextJoint=c.distance+range(67,172)*(lot?.67:1.27);
    }
  }
  function surroundings(c){
    const city=clamp(Math.min(c.distance-c.cityStart,c.desertStart-c.distance)/950);
    const bridge=c.interchanges?.find(j=>Math.abs(c.distance-j.bridge)<205);
    const covered=bridge?clamp((205-Math.abs(c.distance-bridge.bridge))/95):0;
    reflections.setTargetAtTime(.09*(city||0)+.17*covered,ctx.currentTime,.093);
    const f=c.flyby,r=c.railSound,a=c.air;
    const rotor=a?clamp(1-Math.hypot(a.x-c.x,a.lead)/420):0;
    bed('rotor',.234*rotor,.97,a?stereoX(a.x-c.x,154):0,.21);
    const fly=f?f.opacity/(1+(f.dx/118)**2):0;
    bed('aircraft',.47*fly,f?1-.105*Math.tanh(f.t*3):1,f?stereoX(f.dx,102):0,.075);
    const axles=r?.85+.15*Math.cos(r.axles*Math.PI*2)**2:0;
    bed('rail',.42*(r?.level||0)*axles,.91,r?stereoX(r.dx,126):0,.085);

    let driver=null,best=475;
    for(const v of [c.patrol,c.backup,c.ambulance,...c.feds]){
      if(!v||v.wreck||!(v.lights||v.medic))continue;
      const d=Math.hypot(v.x-c.x,v.y-c.distance);
      if(d<best){driver=v;best=d;}
    }
    const pan=driver?stereoX(driver.x-c.x,109):0;
    const urgent=driver && (driver.medic||['intercept','brake','flank','pit'].includes(driver.phase));
    const weight=(1-best/475)**1.35;
    // One closest unit carries the siren. Cut between its actual long
    // wail and short yelp, with distance and direction following the car.
    bed('wail',weight*(urgent?.012:.248),.96,pan,.17);
    bed('yelp',weight*(urgent?.233:0),driver?.medic?1.06:.966,pan,.115);
  }
  function passingTraffic(c){
    const now=ctx.currentTime;
    function level(p){
      const dx=p.car.x-c.x,dy=p.car.y-c.distance;
      const side=p.across?dy:dx;
      return p.strength/(1+(side/67)**2);
    }
    for(let i=passes.length-1;i>=0;i--){
      const p=passes[i];
      if(p.end<=now){passes.splice(i,1);continue;}
      if(p.car.wreck){
        fade(p.voice,now);passes.splice(i,1);continue;
      }
      p.voice.gain.setTargetAtTime(level(p),now,.052);
      p.voice.pan?.setTargetAtTime(stereoX(p.car.x-c.x,48),now,.047);
    }
    // Match the natural pitch change in each take to the moment the car
    // passes the cart. A car can sound once, even if it changes lanes.
    function listen(car,across=false){
      if(car.wreck || car.disabled || car.brake && car.vy===0 || heard.has(car))return;
      const dx=car.x-c.x,dy=car.y-c.distance;
      const relative=across?-(car.vx||0):c.forwardSpeed-(car.vy??car.speed??0);
      if(Math.abs(relative)<35)return;
      const eta=(across?dx:dy)/relative;
      if(eta<-.05 || eta>1.37)return;
      const gap=across?dy-c.forwardSpeed*eta:dx+(car.vx||0)*eta;
      if(Math.abs(gap)>140)return;
      const bike=car.club==='bike',sport=car.club==='coupe';
      const speed=clamp(Math.abs(relative)/245);
      const peak=bike?1.08:.78;
      const rate=bike?.94:.83+.22*speed;
      if(eta>peak/rate)return;
      if(passes.filter(p=>now<p.peak+.21).length>=3)return;
      heard.add(car);
      const take=lastPass=(lastPass+1+Math.floor(Math.random()*2))%3;
      const name=bike?'bike':sport?'coupe':car.vy>0 && Math.random()<.27?'rev':'pass'+(take+1);
      const pitch=rate*range(.966,1.034);
      const skip=Math.max(0,peak-Math.max(0,eta)*pitch);
      const p={car,across,peak:now+eta,end:now+(samples[name].duration-skip)/pitch,
        strength:(bike?.62:sport?.68:.22+.28*speed)*(passes.length>1?.77:1)};
      p.voice=play(name,level(p),pitch,stereoX(dx,48),0,skip);
      passes.push(p);
    }
    for(const v of c.traffic)listen(v);
    for(const v of c.lotTraffic)if(v.moving)listen(v);
    for(const v of c.crossings||[])listen(v,true);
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
    nextMix=ctx.currentTime+.041;
    wheels(c);passingTraffic(c);surroundings(c);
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
    rolling=false;theme.pause();silence();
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
  function bikeHit(){
    if(!enabled || !rolling || ctx?.state!=='running')return;
    nextBike=ctx.currentTime+.12;
    play(smallDent(),.62,1.07);play('metal4',.51,range(.87,1.04),.16,.042);
    play('slide',.31,1.16,.2,.119);
  }
  function pileup(hit,c){
    if(!enabled || !rolling || ctx?.state!=='running' || ctx.currentTime<Math.max(nextBike,nextPileup))return;
    const dx=c?hit.x-c.x:0,dy=c?hit.y-c.distance:0;
    const gain=clamp(1-Math.hypot(dx,dy)/350);
    if(gain<.05 || hit.force<8)return;
    const force=clamp(hit.force/145),pan=stereoX(dx);
    nextPileup=ctx.currentTime+.18;
    play(force<.29?smallDent():'slam1',gain*(.39+.41*force),range(.84,1.07),pan);
    if(force>.3)play(force>.69?'wreck':'fold',.58*gain*force,range(.9,1.11),pan,.047);
  }
  return {start,unlock,pause,move,crash,aftermath,bikeHit,pileup,toggle,get enabled(){return enabled;}};
})();
