// Procedural foley. Rolling rubber, a vibrating basket and passing tires use
// filtered noise and decaying metal resonances rather than pitched game cues.
const WheelSound = (() => {
  const setting = 'one-bad-wheel.audio.v1';
  let enabled = true;
  try { enabled = localStorage.getItem(setting) !== 'off'; } catch { /* Use the default. */ }
  let ctx, master, tire, air, traffic, engine, engineLevel, pan, siren, sirenLevel, backupSiren, backupLevel;
  let nextMix = 0, nextSeam = 0;
  let catches = [], strikes = {};
  let rotor, passSound;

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
    const Engine=window.AudioContext || window.webkitAudioContext;
    if (!Engine) return false;
    ctx=new Engine();
    master=ctx.createGain(); master.gain.value=.42;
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
    pan=ctx.createStereoPanner?ctx.createStereoPanner():ctx.createGain();
    pan.connect(master);
    traffic=noiseVoice(noise,'lowpass',850,.56,pan);
    engine=ctx.createOscillator(); engine.type='sine'; engine.frequency.value=64;
    engineLevel=ctx.createGain(); engineLevel.gain.value=0;
    engine.connect(engineLevel).connect(pan); engine.start();
    siren=ctx.createOscillator(); siren.type='triangle';sirenLevel=ctx.createGain();
    sirenLevel.gain.value=0;siren.connect(sirenLevel).connect(master);siren.start();
    backupSiren=ctx.createOscillator();backupSiren.type='sine';
    backupLevel=ctx.createGain();backupLevel.gain.value=0;
    backupSiren.connect(backupLevel).connect(master);backupSiren.start();
    catches=Array.from({length:4},(_,i) => clip(.085,t => {
      const envelope=Math.exp(-t*(70+i*8))*Math.min(1,t/.002);
      return ((Math.random()*2-1)*.16+Math.sin(t*2*Math.PI*(670+i*83))*.17
        + Math.sin(t*2*Math.PI*(1130+i*19))*.09)*envelope;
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
    strikes={car:makeStrike('car'),curb:makeStrike('curb')};
    return true;
  }
  function play(buffer,volume,rate=1) {
    const src=ctx.createBufferSource(), level=ctx.createGain();
    src.buffer=buffer; src.playbackRate.value=rate; level.gain.value=volume;
    src.connect(level).connect(master);
    src.onended=() => {src.disconnect();level.disconnect();};
    src.start();
  }
  function start() {
    nextSeam=0; nextMix=0;
    if(!enabled) return;
    try {
      if(!ctx && !init()) return;
      if(ctx.state!=='running') ctx.resume().catch(() => {});
      master.gain.setTargetAtTime(.42,ctx.currentTime,.025);
    } catch { /* The game also runs on devices without audio output. */ }
  }
  function silence() {
    if(!ctx || !engineLevel) return;
    for(const param of [tire.level,air.level,rotor.level,traffic.level,engineLevel.gain,sirenLevel.gain,backupLevel.gain])
      param.setTargetAtTime(0,ctx.currentTime,.026);
    nextMix=0;
  }
  function toggle() {
    enabled=!enabled;
    if(enabled) start();
    else { silence(); if(ctx) master.gain.setTargetAtTime(0,ctx.currentTime,.015); }
    try {localStorage.setItem(setting,enabled?'on':'off');} catch { /* Session setting. */ }
  }
  function move(c) {
    if(!enabled || !ctx || ctx.state!=='running' || ctx.currentTime<nextMix) return;
    const now=ctx.currentTime;
    nextMix=now+.045;
    const overhead=c.air?Math.max(0,1-Math.hypot(c.air.x-c.x,c.air.lead)/400):0;
    rotor.level.setTargetAtTime(.94*overhead,now,.20);
    const p=c.patrol, audible=p?.lights;
    const proximity=audible?Math.max(0,1-Math.hypot(p.x-c.x,p.y-c.distance)/430):0;
    const blocking=p?.phase==='intercept' || p?.phase==='brake' || p?.phase==='flank' || p?.phase==='pit';
    if(audible) {
      const age=c.elapsed-p.trigger;
      const sweep=blocking?Math.sin(age*7.6):Math.sin(age*2.7);
      siren.frequency.setTargetAtTime(590+205*sweep,now,.08);
    }
    sirenLevel.gain.setTargetAtTime((blocking?.072:.044)*proximity,now,.12);
    const b=c.backup;
    const distance=b?Math.hypot(b.x-c.x,b.y-c.distance):Infinity;
    if(b) {
      const rate=b.phase==='flank' || b.phase==='pit'?8.6:3.6;
      backupSiren.frequency.setTargetAtTime(720+185*Math.sin((c.elapsed-b.trigger)*rate),now,.07);
    }
    backupLevel.gain.setTargetAtTime(.048*Math.max(0,1-distance/550),now,.12);
    const speed=Math.min(1,c.forwardSpeed/165), skid=Math.min(1,Math.abs(c.velocity)/165);
    tire.level.setTargetAtTime(.23+speed*.22,now,.07);
    tire.frequency.setTargetAtTime(290+speed*240+skid*110,now,.10);
    air.level.setTargetAtTime(.019+skid*.027+(c.route==='river'?.019:0),now,.18);
    let presence=0, side=0, approaching=0;
    for(const car of c.traffic) {
      const dy=car.y-c.distance, dx=car.x-c.x;
      const intensity=Math.max(0,1-Math.hypot(dx*1.6,dy)/185);
      if(intensity>presence) { presence=intensity; side=Math.max(-1,Math.min(1,dx/55)); approaching=dy; }
    }
    traffic.level.setTargetAtTime(presence*presence*.50,now,.12);
    traffic.frequency.setTargetAtTime(500+presence*600,now,.16);
    engine.frequency.setTargetAtTime(55+presence*17+Math.max(-7,Math.min(7,approaching*.09)),now,.15);
    engineLevel.gain.setTargetAtTime(.05*presence*presence,now,.17);
    if(pan.pan) pan.pan.setTargetAtTime(side,now,.08);
    if(c.distance>=nextSeam) {
      const index=Math.floor(c.distance/37)%4;
      play(catches[index],.12+skid*.22,.84+speed*.14);
      nextSeam=c.distance+29+index*7;
    }
  }
  function crash(c) {
    silence();
    if(enabled && ctx && ctx.state==='running') play(c.crashReason==='curb'?strikes.curb:strikes.car,.9);
  }
  function closeCall(multiplier) {
    if(enabled && ctx?.state==='running' && passSound) play(passSound,.72,1+(multiplier-1)*.1);
  }
  return {start,silence,move,crash,closeCall,toggle,get enabled(){return enabled;}};
})();
