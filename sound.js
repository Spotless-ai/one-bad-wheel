// Procedural foley. Rolling rubber, a vibrating basket and passing tires use
// filtered noise and decaying metal resonances rather than pitched game cues.
const WheelSound = (() => {
  const setting = 'one-bad-wheel.audio.v1';
  const effectsLevel = .18;
  const theme=document.getElementById('theme');
  let rolling=false;
  function playTheme() {
    if(enabled && rolling && theme.paused)theme.play().catch(()=>{ /* A later gesture can authorize playback. */ });
  }
  // Some media engines pause while seeking back to the first beat of a loop.
  theme.addEventListener('seeked',playTheme);
  let enabled = true;
  try { enabled = localStorage.getItem(setting) !== 'off'; } catch { /* Use the default. */ }
  let ctx, master, tire, air, traffic, engine, engineLevel, pan, siren, sirenLevel, backupSiren, backupLevel;
  let nextMix = 0, nextSeam = 0;
  let catches = [], strikes = {};
  let rotor, passSound, lastTakeover, caster, casterLevel, sirenPan, backupPan;
  let byway,bywayPan,propeller,propLevel;
  let hand, lastContact, wind;
  let landing;

  function clip(seconds, sample) {
    const buffer = ctx.createBuffer(1,Math.ceil(seconds*ctx.sampleRate),ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i=0;i<data.length;i++) data[i] = sample(i/ctx.sampleRate);
    return buffer;
  }
  function noiseVoice(noise,type,freq,q,dest) {
    const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
    src.buffer=noise; src.loop=true;
    filter.type=type; filter.frequency.value=freq; filter.Q.value=q;
    gain.gain.value=0;
    src.connect(filter).connect(gain).connect(dest);
    src.start(0,Math.random()*noise.duration);
    return {level:gain.gain,frequency:filter.frequency};
  }
  function stereo(dest) {
    const node=ctx.createStereoPanner?ctx.createStereoPanner():ctx.createGain();
    node.connect(dest);
    return node;
  }
  function makeCaster() {
    // Four uneven rotations in one loop. The dry rub is strongest when the
    // caster trails across the direction of travel during a left correction.
    const duration=.83;
    let grain=0;
    const buffer=clip(duration,t=>{
      grain+=.23*(Math.random()*2-1-grain);
      const phase=t/duration*4, lap=Math.floor(phase), u=phase-lap;
      const rub=Math.sin(Math.PI*u)**4;
      const knock=Math.max(0,u-.69)*duration/4;
      return grain*rub*(lap%3===0?.85:.55)
        + Math.sin(knock*2*Math.PI*217)*Math.exp(-knock*145)*.15;
    });
    caster=ctx.createBufferSource();caster.buffer=buffer;caster.loop=true;
    casterLevel=ctx.createGain();casterLevel.gain.value=0;
    caster.connect(casterLevel).connect(master);caster.start();
  }
  function makeStrike(kind) {
    let smooth=0, previous=0;
    const car=kind==='car';
    return clip(car?.93:.65,t => {
      const white=Math.random()*2-1;
      smooth += .15*(white-smooth);
      const bright=white-previous; previous=white;
      const attack=Math.min(1,t/.003), knock=Math.exp(-t*(car?18:26));
      const thud=Math.sin(2*Math.PI*(46*t+.52*(1-Math.exp(-18*t))))*.56*knock;
      const crunch=smooth*(car?2.2:1.35)*Math.exp(-t*17);
      const basket=(Math.sin(t*2*Math.PI*319)*.105+Math.sin(t*2*Math.PI*837)*.046)*Math.exp(-t*10);
      // Two quieter, later transients mark loose parts striking the road.
      let loose=0;
      for(const at of [.115,.276,.412]) if(t>at) {
        const d=t-at;
        loose+=(bright*.13+Math.sin(d*2*Math.PI*(car?1439:514))*.12)*Math.exp(-d*48)*(1-at);
      }
      return Math.tanh((thud+crunch+basket+loose)*1.15)*attack;
    });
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
    const drag=roadSound(.24,(t,bass,road,grit)=>{
      const u=t/.24;
      const pressure=Math.sin(Math.PI*u)**.86;
      const catchEdge=.54+.34*Math.cos(2*Math.PI*(36*t-61*t*t))+.12*Math.cos(362*t);
      return pressure*catchEdge*(3.1*bass+1.7*road+.51*grit);
    });
    // A caught basket folds in two stages, with a last kick of grit.
    const crush=roadSound(.54,(t,bass,road,grit)=>{
      let value=0;
      for(const at of [0,.058,.161,.284]){
        const d=t-at;
        if(d>=0)value+=(2.5*bass+1.8*road+1.34*grit)*Math.min(1,d/.002)*Math.exp(-33*d-at*4);
      }
      const wire=Math.max(0,t-.09);
      return value+.24*Math.exp(-18*wire)*(Math.sin(wire*2*Math.PI*351)+.37*Math.sin(wire*2*Math.PI*844));
    });
    return {rush,press:hit(false),tap:hit(true),drag,crush};
  }
  function init() {
    master=ctx.createGain(); master.gain.value=effectsLevel;
    const compressor=ctx.createDynamicsCompressor();
    compressor.threshold.value=-15; compressor.ratio.value=2.6;
    master.connect(compressor).connect(ctx.destination);
    const noise=clip(2.5,() => Math.random()*2-1);
    tire=noiseVoice(noise,'lowpass',430,.58,master);
    air=noiseVoice(noise,'bandpass',1200,.39,master);
    const blades=ctx.createGain(),beat=ctx.createOscillator(),depth=ctx.createGain();
    blades.gain.value=.58;blades.connect(master);beat.frequency.value=13;depth.gain.value=.40;
    beat.connect(depth).connect(blades.gain);beat.start();
    rotor=noiseVoice(noise,'lowpass',420,1.1,blades);
    bywayPan=stereo(master);
    byway=noiseVoice(noise,'lowpass',320,1.2,bywayPan);
    propeller=ctx.createOscillator();
    propeller.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(7),new Float32Array([0,.53,.28,.37,.24,.13,.07])));
    propLevel=ctx.createGain();propLevel.gain.value=0;
    propeller.connect(propLevel).connect(bywayPan);propeller.start();
    makeCaster();
    pan=stereo(master);
    traffic=noiseVoice(noise,'lowpass',850,.56,pan);
    engine=ctx.createOscillator();
    engine.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(6),new Float32Array([0,.65,.34,.16,.07,.03])));
    engine.frequency.value=71;
    engineLevel=ctx.createGain(); engineLevel.gain.value=0;
    engine.connect(engineLevel).connect(pan); engine.start();
    siren=ctx.createOscillator(); siren.type='triangle';sirenLevel=ctx.createGain();
    sirenPan=stereo(master);backupPan=stereo(master);
    sirenLevel.gain.value=0;siren.connect(sirenLevel).connect(sirenPan);siren.start();
    backupSiren=ctx.createOscillator();backupSiren.type='sine';
    backupLevel=ctx.createGain();backupLevel.gain.value=0;
    backupSiren.connect(backupLevel).connect(backupPan);backupSiren.start();
    catches=Array.from({length:4},(_,i) => clip(.14,t => {
      const attack=Math.min(1,t/.003),hub=Math.sin(t*2*Math.PI*(155+8*i))*Math.exp(-t*78);
      const wire=Math.max(0,t-.021-i*.002);
      return attack*.48*hub+Math.sin(wire*2*Math.PI*(405+23*i))*Math.exp(-wire*60)*.18;
    }));
    // A short rush of air, followed by two wire-basket taps as the vehicle clears.
    let wash=0;
    passSound=clip(.31,t=>{
      wash+=.24*(Math.random()*2-1-wash);
      const gust=Math.sin(Math.PI*Math.min(1,t/.24))**2;
      const strike=Math.max(0,t-.105), echo=Math.max(0,t-.153);
      return wash*gust*.7 + Math.sin(2*Math.PI*768*strike)*Math.exp(-strike*48)*.21
        + Math.sin(2*Math.PI*1152*echo)*Math.exp(-echo*64)*.12;
    });
    hand=makeHand();
    strikes={car:makeStrike('car'),curb:makeStrike('curb')};
    // A frame corner catches first. The caster and the lighter wire basket
    // ring at different rates as the load comes off the wheel.
    strikes.corner=roadSound(.21,(t,bass,road,grit)=>{
      const a=2*Math.PI*t;
      const knock=(2*bass+1.3*road+.78*grit+.48*Math.sin(143*a))*Math.exp(-57*t);
      const wire=(.24*Math.sin(319*a)+.13*Math.sin(837*a)+.08*Math.sin(1351*a))*Math.exp(-21*t);
      const u=Math.max(0,t-.018);
      return knock+wire+.15*Math.sin(2*Math.PI*493*u)*Math.exp(-43*u);
    });
    strikes.skid=roadSound(.14,(t,bass,road,grit)=>{
      const pulse=.7+.3*Math.cos(2*Math.PI*(49*t-82*t*t));
      return Math.sin(Math.PI*t/.14)*pulse*(.54*bass+1.12*road+.84*grit);
    });
    strikes.splash=roadSound(.46,(t,bass,road,grit)=>{
      const crest=Math.min(1,t/.024)*Math.exp(-6*t);
      return crest*(3*bass+1.3*road+grit*(.9+Math.sin(t*81)*.23));
    });
    strikes.crate=roadSound(.21,(t,bass,road,grit)=>{
      const clack=u=>u<0?0:Math.exp(-50*u)*(1.6*road+3*bass+.23*Math.sin(1090*u));
      return clack(t)+.58*clack(t-.041)+.29*clack(t-.106);
    });
    // A shallow panel tap and the basket rattling once against its frame.
    strikes.tap=clip(.34,t=>{
      const hit=Math.sin(2*Math.PI*126*t)*Math.exp(-t*43);
      const rattle=Math.max(0,t-.026);
      const wire=Math.sin(2*Math.PI*319*rattle)+.43*Math.sin(2*Math.PI*837*rattle);
      return .56*hit+.18*wire*Math.exp(-rattle*22);
    });
    let rustle=0;
    strikes.grass=clip(.84,t=>{
      rustle+=.16*(Math.random()*2-1-rustle);
      const speed=(1-t/.84)**2;
      return rustle*speed*Math.min(1,t/.038)*(.56+.44*Math.sin(76*t-35*t*t)**2);
    });
    let spokeNoise=0;
    strikes.bike=clip(.61,t=>{
      spokeNoise+=.29*(Math.random()*2-1-spokeNoise);
      let value=0;
      for(const at of [0,.26,.45]){
        const d=t-at;if(d<0) continue;
        const ring=Math.sin(d*2*Math.PI*487)+.36*Math.sin(d*2*Math.PI*918);
        value+=(at===0?.64:at===.26?.85:.33)*Math.min(1,d/.002)*
          (spokeNoise*Math.exp(-d*65)+.28*ring*Math.exp(-d*34));
      }
      return value;
    });
    let grit=0,previousGrit=0;
    strikes.scrape=clip(.38,t=>{
      previousGrit=grit;grit+=.18*(Math.random()*2-1-grit);
      const pressure=Math.sin(Math.PI*t/.38)**1.7;
      const chatter=.6+.4*Math.cos(2*Math.PI*(31*t-20*t*t));
      return pressure*chatter*(grit*.82+(grit-previousGrit)*.9);
    });
  }
  function play(buffer,volume,rate=1,tail=null) {
    const src=ctx.createBufferSource(), level=ctx.createGain();
    src.buffer=buffer; src.playbackRate.value=rate; level.gain.value=volume;
    src.connect(level).connect(master);
    if(tail)tail.add(level.gain);
    src.onended=() => {src.disconnect();level.disconnect();tail?.delete(level.gain);};
    src.start();
  }
  function stopWind(){
    if(!wind)return;
    const now=ctx.currentTime;
    wind.gain.setTargetAtTime(0,now,.005);
    wind.source.stop(now+.024);
    wind=null;
  }
  function handContact(attack){
    if(!attack || attack===lastContact)return;
    stopWind();
    lastContact=attack;
    const tap=attack.style==='tap',power=attack.power??1;
    play(tap?hand.tap:hand.press,(tap?1.02:1.36)*power,1+(1-power)*.26);
    if(attack.style==='hook' && !attack.blocked)play(hand.drag,.85*power);
  }
  function handMotion(creature){
    const a=creature?.attack;
    if(!a){lastContact=null;stopWind();return;}
    if(lastContact===a)return;
    const left=a.warn-creature.clock;
    if(left<=0){handContact(a);return;}
    const duration=a.style==='tap'?.14:.31;
    if(left>duration || wind?.attack===a || left<.025)return;
    stopWind();
    const source=ctx.createBufferSource(),level=ctx.createGain();
    source.buffer=hand.rush;source.playbackRate.value=hand.rush.duration/duration;
    level.gain.value=0;level.gain.setTargetAtTime(.50*(a.power??1),ctx.currentTime,.006);
    source.connect(level).connect(master);
    source.onended=()=>{source.disconnect();level.disconnect();if(wind?.source===source)wind=null;};
    // Resume in the middle of a wind-up without moving the contact beat.
    source.start(0,hand.rush.duration*(1-left/duration));
    wind={attack:a,source,gain:level.gain};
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
      // Request playback inside the gesture, before synthesizing any buffers.
      if(ctx.state!=='running') ctx.resume().catch(() => {});
      if(!master)init();
    } catch {
      if(ctx)ctx.close().catch(()=>{});
      ctx=null;master=null;engineLevel=null;playTheme();
    }
  }
  function start() {
    // Let quick retries pick up the song where the last run left off.
    stopLanding();
    rolling=true;
    nextSeam=0; nextMix=0;
    unlock();
    if(enabled && master)master.gain.setTargetAtTime(effectsLevel,ctx.currentTime,.025);
  }
  function silence() {
    if(!ctx || !engineLevel) return;
    stopLanding();
    stopWind();
    for(const param of [byway.level,propLevel.gain,tire.level,air.level,rotor.level,casterLevel.gain,traffic.level,engineLevel.gain,sirenLevel.gain,backupLevel.gain])
      param.setTargetAtTime(0,ctx.currentTime,.026);
    nextMix=0;
  }
  function toggle() {
    enabled=!enabled;
    if(enabled) {unlock();if(master)master.gain.setTargetAtTime(effectsLevel,ctx.currentTime,.025);}
    else { pause(); if(ctx) master.gain.setTargetAtTime(0,ctx.currentTime,.015); }
    try {localStorage.setItem(setting,enabled?'on':'off');} catch { /* Session setting. */ }
  }
  function pause() {
    rolling=false;
    theme.pause();
    silence();
    sessionType('auto');
  }
  function move(c) {
    if(!enabled || !ctx || ctx.state!=='running')return;
    // Track each contact on the render frame, ahead of the slower road mix.
    handMotion(c.creature);
    const hazard=c.incident;
    if(hazard?.splashed!=null && !hazard.heard){
      hazard.heard=true;
      if(c.elapsed-hazard.splashed<.12)play(strikes.splash,.18,1.25);
    }
    if(hazard?.load?.cracked && !hazard.sounded){
      hazard.sounded=true;
      play(strikes.crate,.21);
    }
    if(hazard?.thud!=null && hazard.played!==hazard.thud){
      hazard.played=hazard.thud;
      if(c.elapsed-hazard.thud<.12){
        if(hazard.kind==='water')play(strikes.splash,.34);
        else if(hazard.kind==='tread')play(strikes.scrape,.105,1.54);
        else if(hazard.kind==='spill')play(strikes.crate,.42,.81);
        else if(hazard.kind==='float')play(strikes.scrape,.14,.68);
        else play(strikes.tap,.22,.69);
      }
    }
    if(ctx.currentTime<nextMix)return;
    const now=ctx.currentTime;
    nextMix=now+.045;
    if(c.creature && lastTakeover!==c.creature){
      play(hand.rush,.66,.46);lastTakeover=c.creature;
    }
    if(!c.creature)lastTakeover=null;
    const overhead=c.air?Math.max(0,1-Math.hypot(c.air.x-c.x,c.air.lead)/400):0;
    rotor.level.setTargetAtTime(.56*overhead,now,.22);
    const fly=c.flyby,rail=c.railSound;
    const pass=fly?fly.opacity/(1+(fly.dx/118)**2):0;
    // A two-bladed prop dips in pitch as the aircraft passes behind.
    if(fly)propeller.frequency.setTargetAtTime(86-10*Math.tanh(fly.t*3),now,.07);
    propLevel.gain.setTargetAtTime(pass*.105,now,.11);
    const joints=rail?Math.pow(Math.cos(rail.axles*Math.PI*2),8):0;
    const track=rail?rail.level*(.26+.23*joints):0;
    byway.level.setTargetAtTime(track+.38*pass,now,.056);
    byway.frequency.setTargetAtTime(rail?219+748*joints:630,now,.05);
    if(bywayPan.pan)bywayPan.pan.setTargetAtTime(Math.tanh((fly?.dx??rail?.dx??0)/142)*.74,now,.12);
    const nearestFed=(c.feds||[]).filter(v=>v.lights && !v.wreck).sort((a,b)=>Math.abs(a.y-c.distance)-Math.abs(b.y-c.distance))[0];
    const p=nearestFed||(c.patrol?.lights?c.patrol:c.ambulance), audible=p?.lights||p?.medic;
    const proximity=audible?Math.max(0,1-Math.hypot(p.x-c.x,p.y-c.distance)/430):0;
    const blocking=p?.phase==='intercept' || p?.phase==='brake' || p?.phase==='flank' || p?.phase==='pit';
    if(audible) {
      const age=c.elapsed-(p.medic?p.encounterTime:p.trigger);
      const sweep=blocking?Math.sin(age*7.6):Math.sin(age*2.7);
      const pitch=p.medic?692+165*Math.sin(age*4.7)-76*Math.tanh(age*5):590+205*sweep;
      siren.frequency.setTargetAtTime(pitch,now,.08);
      if(sirenPan.pan) sirenPan.pan.setTargetAtTime(Math.tanh((p.x-c.x)/98)*.7,now,.12);
    }
    sirenLevel.gain.setTargetAtTime((blocking?.072:.044)*proximity,now,.12);
    const b=c.backup?.lights?c.backup:null;
    const distance=b?Math.hypot(b.x-c.x,b.y-c.distance):Infinity;
    if(b) {
      const rate=b.phase==='flank' || b.phase==='pit'?8.6:3.6;
      backupSiren.frequency.setTargetAtTime(720+185*Math.sin((c.elapsed-b.trigger)*rate),now,.07);
      if(backupPan.pan) backupPan.pan.setTargetAtTime(Math.tanh((b.x-c.x)/98)*.7,now,.12);
    }
    backupLevel.gain.setTargetAtTime(.048*Math.max(0,1-distance/550),now,.12);
    const speed=c.forwardSpeed/150, load=Math.min(1,Math.max(0,20-c.velocity)/115);
    const rough=c.phase==='lot'?1:.68;
    caster.playbackRate.setTargetAtTime(.76*speed+.18*load,now,.07);
    casterLevel.gain.setTargetAtTime((.11+.49*load)*rough,now,.045);
    const spray=c.weather?.wet||0,rain=c.weather?.rain||0;
    tire.level.setTargetAtTime((.14+.11*speed)*rough+.026*spray,now,.08);
    tire.frequency.setTargetAtTime(270+speed*195+load*60+230*spray,now,.10);
    air.level.setTargetAtTime(.011+speed**2*.023+(c.route==='river'?.014:0)+rain*.044+
      Math.abs(hazard?.wind||0)*.00135,now,.18);
    let presence=0, side=0, relative=0;
    function hear(car) {
      const dy=car.y-c.distance, dx=car.x-c.x;
      const range=Math.hypot(dx*1.5,dy),intensity=Math.max(0,1-range/178);
      if(intensity<=presence) return;
      presence=intensity;side=Math.tanh(dx/44);
      relative=(c.forwardSpeed-(car.vy??car.speed??0))*dy/Math.max(24,range);
    }
    for(const car of c.traffic) if(!car.wreck && !(car.brake && car.vy===0)) hear(car);
    for(const car of c.lotTraffic) if(car.moving) hear(car);
    traffic.level.setTargetAtTime(presence*presence*.65,now,.075);
    traffic.frequency.setTargetAtTime(480+presence*760+relative*.75,now,.09);
    engine.frequency.setTargetAtTime(86+relative*.12,now,.08);
    engineLevel.gain.setTargetAtTime(.092*presence*presence,now,.11);
    if(pan.pan) pan.pan.setTargetAtTime(side,now,.08);
    if(c.distance>=nextSeam) {
      const index=Math.floor(c.distance/37)%4;
      play(catches[index],(.17+load*.10)*rough,.85+speed*.12);
      nextSeam=c.distance+53+index*18+(1-rough)*82;
    }
  }
  function stopLanding(){
    if(!landing)return;
    for(const gain of landing.active)gain.setTargetAtTime(0,ctx.currentTime,.005);
    landing=null;
  }
  function aftermath(c){
    const hit=c.impact,body=hit?.tumble;
    if(!landing || hit!==landing.hit || !body || rolling || !enabled)return;
    const age=body.age,bounces=body.bounces||[];
    if(!Number.isFinite(age) || age<=landing.age)return;
    landing.age=age;
    if(age>3){stopLanding();return;}
    const first=landing.count;
    const spare=hit.second?.bounces;
    if(spare?.length && spare.length!==(landing.second||0)){
      landing.second=spare.length;
      const b=spare.at(-1);
      if(age-b.time<.1 && age>landing.nextKnock && b.speed>16)
        play(strikes.corner,.08+Math.min(.22,b.speed*.002),1.24,landing.active);
    }
    landing.count=bounces.length;
    if(ctx.state!=='running' || document.hidden)return;
    // Physics may record several contacts between paints. Play only the
    // strongest fresh one, with a short lockout for a rattling caster.
    let hard=0;
    for(let i=first;i<bounces.length;i++){
      const b=bounces[i];
      if(age-b.time<=.11 && b.time>.065)hard=Math.max(hard,Math.abs(b.speed));
    }
    if(hard>11 && age>=landing.nextKnock && landing.knocks<5){
      const force=Math.min(1,hard/115);
      play(strikes.corner,.10+.32*force,1.11-.24*force,landing.active);
      landing.nextKnock=age+.077;
      landing.knocks++;
    }
    // Short scuffs follow the moving contact patch. No looping sound
    // persists if the basket lifts, settles or leaves the screen.
    const slip=Math.abs(body.slide);
    if(body.z<.8 && slip>23 && age>=landing.nextSkid && landing.skids<4){
      const speed=Math.min(1,slip/156);
      play(strikes.skid,.08+.23*speed,.85+.3*speed,landing.active);
      landing.nextSkid=age+.16;
      landing.skids++;
    }
  }
  function crash(c) {
    rolling=false;
    theme.pause();
    silence();
    if(!enabled || ctx?.state!=='running') return;
    if(c.crashReason==='erased'){
      handContact(c.creature?.attack);
      play(hand.crush,.90);
      return;
    }
    if(c.crashReason==='abducted'){
      for(const hz of [220,330]) {
        const tone=ctx.createOscillator(),level=ctx.createGain(),now=ctx.currentTime;
        tone.frequency.setValueAtTime(hz,now);tone.frequency.exponentialRampToValueAtTime(hz*1.5,now+.85);
        level.gain.setValueAtTime(.001,now);level.gain.exponentialRampToValueAtTime(.18,now+.1);
        level.gain.exponentialRampToValueAtTime(.001,now+.94);
        tone.connect(level).connect(master);tone.start(now);tone.stop(now+.95);
        tone.onended=()=>{tone.disconnect();level.disconnect();};
      }
      return;
    }
    if(c.runoff){play(strikes.grass,.82);return;}
    const hit=c.impact, v=hit?.vehicle;
    const side=hit?.side==='left'||hit?.side==='right';
    if(hit){
      landing={hit,active:new Set(),age:0,count:0,knocks:0,skids:0,nextKnock:0,nextSkid:side?.32:.09};
    }
    if(hit?.kind==='cart'){
      play(strikes.tap,.42,1.16);
      play(strikes.corner,.28,.83,landing.active);
      return;
    }
    if(c.distance<c.freewayEnd && v && hit.panelForce<=45 && (hit.kind!=='traffic' || hit.force<145)){
      const pressure=Math.min(1,hit.force/140);
      play(strikes.tap,.28+.42*pressure,1.08-.14*pressure);
      if(side)play(strikes.scrape,.32,1.22);
      return;
    }
    const closing=side?Math.abs(c.velocity-(v?.vx||0)):Math.abs(c.forwardSpeed-(v?.vy||0));
    const force=Math.min(1,Math.max(.14,(hit?.force??closing)/165));
    play(v?strikes.car:strikes.curb,.55+.41*force,1.08-.18*force);
    if(side) play(strikes.scrape,.48+.25*force,v ? .96 : .8);
  }
  function closeCall(multiplier) {
    if(enabled && ctx?.state==='running' && passSound) play(passSound,.72,1+(multiplier-1)*.1);
  }
  function bikeHit() {
    if(!enabled || ctx?.state!=='running') return;
    play(strikes.bike,.92);play(strikes.scrape,.66,1.15);
  }
  function pileup(hit) {
    if(enabled && ctx?.state==='running') play(strikes.car,.42+Math.min(1,hit.force/115)*.43,.84);
  }
  return {start,unlock,pause,move,crash,aftermath,closeCall,bikeHit,pileup,toggle,get enabled(){return enabled;}};
})();
