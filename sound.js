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
  let rotor, passSound, replayCue, takeoverSound, lastTakeover, lastPlayback, caster, casterLevel, sirenPan, backupPan;
  let releasePass=0,stoneTick,asphaltRip,roadScrape;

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
    // Reverse the same wire-basket taps the player hears while steering.
    const catchSamples=catches[1].getChannelData(0);
    replayCue=clip(.36,t=>{
      let value=0;
      for(const start of [0,.11,.20]){
        const i=catchSamples.length-1-Math.floor((t-start)*ctx.sampleRate);
        if(i>=0 && i<catchSamples.length)value+=catchSamples[i]*(1-start*2);
      }
      return value;
    });
    // The basket resonance winds in reverse, then strikes its normal pitch
    // as the road folds. Keep the impact short under the recorded theme.
    takeoverSound=clip(.92,t=>{
      const wind=Math.min(1,t/.46),tail=Math.max(0,t-.46);
      const body=Math.sin(2*Math.PI*(81*t-20*t*t));
      const wire=Math.sin(2*Math.PI*(185*t+175*t*t));
      return t<.46?wind**3*(.38*body+.19*wire):
        Math.exp(-tail*9)*(.52*Math.sin(2*Math.PI*(87*tail-34*tail*tail))+
        .21*Math.sin(2*Math.PI*334*tail)*Math.exp(-tail*15));
    });
    let gravel=0;
    stoneTick=clip(.16,t=>{
      gravel+=.42*(Math.random()*2-1-gravel);
      return Math.min(1,t/.002)*Math.exp(-39*t)*(.72*gravel+.29*Math.sin(2*Math.PI*128*t));
    });
    roadScrape=clip(.87,t=>{
      gravel+=.28*(Math.random()*2-1-gravel);
      return gravel*Math.sin(Math.PI*t/.87)**.8*(.56+.24*Math.sin(81*t+34*t*t));
    });
    asphaltRip=clip(.41,t=>{
      gravel+=.21*(Math.random()*2-1-gravel);
      const edge=Math.min(1,t/.014)*Math.exp(-10*t);
      return edge*(gravel*(1+.56*Math.sin(55*t))+.33*Math.sin(2*Math.PI*(68*t+1.1*(1-Math.exp(-14*t)))));
    });
    strikes={car:makeStrike('car'),curb:makeStrike('curb')};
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
  function play(buffer,volume,rate=1) {
    const src=ctx.createBufferSource(), level=ctx.createGain();
    src.buffer=buffer; src.playbackRate.value=rate; level.gain.value=volume;
    src.connect(level).connect(master);
    src.onended=() => {src.disconnect();level.disconnect();};
    src.start();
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
  function start(fresh) {
    if(fresh){
      theme.currentTime=0;
    }
    rolling=true;
    nextSeam=0; nextMix=0;
    unlock();
    if(enabled && master)master.gain.setTargetAtTime(effectsLevel,ctx.currentTime,.025);
  }
  function silence() {
    if(!ctx || !engineLevel) return;
    for(const param of [tire.level,air.level,rotor.level,casterLevel.gain,traffic.level,engineLevel.gain,sirenLevel.gain,backupLevel.gain])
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
    if(!enabled)return;
    if(!ctx || ctx.state!=='running' || ctx.currentTime<nextMix) return;
    const now=ctx.currentTime;
    nextMix=now+.045;
    if(c.ufo?.departure>.16 && lastTakeover!==c.ufo){
      play(takeoverSound,.75);lastTakeover=c.ufo;
    }
    if(!c.ufo)lastTakeover=null;
    const attack=c.creature?.attack;
    if(attack && attack!==lastPlayback){play(replayCue,.61,1+attack.kind*.07);lastPlayback=attack;releasePass=0;}
    if(attack && releasePass<(attack.kind<2?1:2)){
      const elapsed=c.creature.clock-attack.warn-releasePass*attack.delay;
      if(elapsed>=0){
        if(elapsed<.14)play(attack.kind===0?roadScrape:attack.kind===2?stoneTick:asphaltRip,.71,releasePass?.89:1);
        releasePass++;
      }
    }
    if(!attack)lastPlayback=null;
    const overhead=c.air?Math.max(0,1-Math.hypot(c.air.x-c.x,c.air.lead)/400):0;
    rotor.level.setTargetAtTime(.56*overhead,now,.20);
    const nearestFed=(c.feds||[]).filter(v=>v.lights && !v.wreck).sort((a,b)=>Math.abs(a.y-c.distance)-Math.abs(b.y-c.distance))[0];
    const p=nearestFed||c.patrol, audible=p?.lights;
    const proximity=audible?Math.max(0,1-Math.hypot(p.x-c.x,p.y-c.distance)/430):0;
    const blocking=p?.phase==='intercept' || p?.phase==='brake' || p?.phase==='flank' || p?.phase==='pit';
    if(audible) {
      const age=c.elapsed-p.trigger;
      const sweep=blocking?Math.sin(age*7.6):Math.sin(age*2.7);
      siren.frequency.setTargetAtTime(590+205*sweep,now,.08);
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
    tire.level.setTargetAtTime((.14+.11*speed)*rough,now,.08);
    tire.frequency.setTargetAtTime(270+speed*195+load*60,now,.10);
    air.level.setTargetAtTime(.011+speed**2*.023+(c.route==='river'?.014:0),now,.18);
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
  function crash(c) {
    rolling=false;
    theme.pause();
    silence();
    if(!enabled || ctx?.state!=='running') return;
    if(c.crashReason==='abducted' || c.crashReason==='erased'){
      const erased=c.crashReason==='erased';
      for(const hz of erased?[174,261]:[220,330]) {
        const tone=ctx.createOscillator(),level=ctx.createGain(),now=ctx.currentTime;
        tone.frequency.setValueAtTime(hz,now);tone.frequency.exponentialRampToValueAtTime(hz*(erased?.26:1.5),now+.85);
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
    const closing=side?Math.abs(c.velocity-(v?.vx||0)):Math.abs(c.forwardSpeed-(v?.vy||0));
    const force=Math.min(1,closing/165);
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
  return {start,unlock,pause,move,crash,closeCall,bikeHit,pileup,toggle,get enabled(){return enabled;}};
})();
