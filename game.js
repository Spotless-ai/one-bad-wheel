(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const game = byId('game');
  const canvas = byId('world');
  const context = canvas.getContext('2d', {alpha:false});
  const overlay = byId('overlay'), start = byId('start');
  const full = byId('fullscreen'), sound = byId('sound'), music = byId('music');
  const keys = new Set(), fingers = new Map();
  const minHold = {left:0, right:0};
  const bestKey = 'one-bad-wheel.best-distance.v1';
  const guideKey = 'one-bad-wheel.controls-seen';
  const query=new URLSearchParams(location.search);
  function readNumber(key,max) {
    const value=query.get(key);
    if(!/^\d{1,10}$/.test(value)) return null;
    const number=Number(value);
    return number<=max ? number : null;
  }
  const seed=readNumber('seed',0xffffffff), target=readNumber('target',9999999999);
  const challenge=seed!==null && target!==null ? {seed,target} : null;
  let recordGain=0, shareLabel='', resultId=0;
  let best = 0, paused = false, crashMenu = false, impactTime = 0;
  let readingHelp=false;
  let guiding=false,guideTouch=false,guideSeen=false,guideAge=1;
  let lastMenuPointer='';
  let previous = null, idleTime = 0, visibleScore = -1, visibleArea = '';
  let previousWidth = 0;
  let lastPileup=null, lastBikeHit=null, remainder = 0;
  const tick = 1/120;
  try {
    const saved = Number(localStorage.getItem(bestKey));
    if (Number.isSafeInteger(saved) && saved > 0) best = saved;
    guideSeen = !!localStorage.getItem(guideKey) || !!localStorage.getItem('one-bad-wheel.steered') || best>0;
  } catch { /* Local-file play can use a session high score. */ }

  function areaName() {
    if(Course.lake && Course.distance>=Course.lake.out)return 'I-'+Course.lake.exit.id+' '+Course.lake.exit.dir;
    if(Course.dryLake && Course.distance>=Course.desertStart)return 'Dry Lake Road';
    const j=Course.interchangeAt(Course.distance);
    if(Course.onService && j)return j.city||j.lake?j.to.name:j.to.name+' / '+j.to.id;
    if(Course.lake)return 'Dry Lake Road';
    if(Course.distance>=Course.freewayEnd && (Course.distance<Course.cityStart || Course.distance>=Course.desertStart)){
      const r=Course.motorway;
      return r.id===26?'Route 26':'I-'+r.id+' '+r.dir;
    }
    if(Course.distance>=Course.coreStart)return Course.midtown?'Central Avenue':'Grand Avenue';
    if(Course.distance>=Course.freightStart)return Course.route === 'river' ? 'River Works' : 'Freight District';
    if(Course.distance>=Course.oldQuarterStart)return 'Old Quarter';
    if(Course.distance>=Course.cityStart)return 'City Limits';
    if (Course.phase === 'lot') return 'Market lot';
    if (Course.phase === 'exit') return 'Driveway';
    if (Course.distance >= Course.freewayStart) return 'Route 26';
    if (Course.route === 'market') return 'Millhaven';
    if (Course.route === 'river') return 'Port Alder';
    return 'Main Street';
  }
  function display() {
    const mode = guiding?'guide':readingHelp?'help':paused ? 'pause' : Course.state === 'crash' && !crashMenu ? 'impact' : Course.state;
    PixelDisplay.draw(mode,Course,best,areaName(),Course.practice?null:challenge,recordGain,shareLabel,guideTouch,guideAge);
  }
  function clearInput() {
    keys.clear();
    minHold.left = 0; minHold.right = 0;
    for (const id of fingers.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    fingers.clear();
  }
  function resize() {
    const {width,height} = canvas.getBoundingClientRect();
    const viewWidth = width < height && width <= 640 ? 246 : 212;
    const scale = Math.max(.75,Math.round(Math.min(width/viewWidth,height/278)*4)/4);
    canvas.width = Math.max(1,Math.round(width/scale));
    canvas.height = Math.max(1,Math.round(height/scale));
    Course.viewHeight=canvas.height;
    // Browser bars can resize the view during a hold. Only a changed steering
    // axis needs to discard that gesture (for example after a rotation).
    if (previousWidth && previousWidth !== width) clearInput();
    previousWidth = width;
    Scene.draw(context,Course,impactTime);
    PixelDisplay.resize();
    display();
  }
  function saveBest() {
    if(Course.practice)return;
    if (Course.score <= best) return;
    recordGain=Course.score-best;
    best = Course.score;
    try { localStorage.setItem(bestKey,String(best)); } catch { /* Session-only best. */ }
  }
  function updateReadouts() {
    if (visibleScore !== Course.score) {
      visibleScore = Course.score;
      byId('score').textContent = String(visibleScore);
    }
    const name = areaName();
    if (name !== visibleArea) {
      byId('location').textContent = visibleArea = name;
      if (Course.state === 'run') byId('announce').textContent = name;
    }
    if(Course.lastBikeHit && Course.lastBikeHit!==lastBikeHit) {
      lastBikeHit=Course.lastBikeHit;WheelSound.bikeHit(lastBikeHit,Course);
    }
    if(Course.lastPileup && Course.lastPileup!==lastPileup) {
      lastPileup=Course.lastPileup;
      WheelSound.pileup(lastPileup,Course);
    }
  }
  function setSoundLabel() {
    sound.textContent = WheelSound.enabled ? 'Sound on' : 'Sound off';
    sound.setAttribute('aria-pressed',String(WheelSound.enabled));
    music.textContent = WheelSound.music ? 'Music on' : 'Music off';
    music.setAttribute('aria-pressed',String(WheelSound.music));
  }
  function menu(mode) {
    overlay.hidden = false;
    byId('hud').hidden = true;
    byId('retry').hidden = mode !== 'pause';
    byId('help').hidden=mode!=='ready';
    byId('share').textContent=Course.practice?'Change practice start':'Challenge a friend';
    byId('show-guide').hidden=mode!=='help';
    music.hidden = sound.hidden = mode !== 'pause';
    full.hidden = mode !== 'pause' || !document.fullscreenEnabled;
    byId('results').hidden = mode !== 'crash';
    byId('share').hidden = mode !== 'crash';
    byId('rematch').hidden=mode!=='crash'||Course.practice||!!challenge;
    byId('start-text').textContent = {ready:'Tap to start',help:'Back to title',guide:'Start the run',pause:'Resume',crash:'Retry'}[mode];
    byId('card-title').textContent = {ready:'One Bad Wheel',help:'How to play',guide:'Steering',pause:'Paused',crash:Course.crashReason==='erased'?'Crushed':Course.crashReason==='abducted'?'Taken':Course.crashReason==='pedestrian'?'Collision':Course.runoff?'Off road':Course.impact?.vehicle?.unit?'Stopped':'Wrecked'}[mode];
    byId('status').textContent = mode === 'crash' ? 'Run finished.' : mode === 'pause' ? 'Run paused.' : '';
    if(mode==='ready' && challenge) byId('status').textContent='Challenge. Beat '+challenge.target+' m on this run.';
    if(mode==='crash') byId('status').textContent=(recordGain?'New personal best. ':'')+
      (Course.practice?'Practice run.':challenge?'Target distance '+challenge.target+' m.':'');
    if(mode==='crash' && !Course.practice){
      if(!challenge){
        byId('start-text').textContent='Start a new road';
        byId('rematch').textContent='Retry the same road and beat '+Math.max(Course.score,Course.roadBest||0)+' metres';
      }
      const next=Course.nextLandmark();
      byId('status').textContent+=' '+(next.metres-Course.distanceMetres)+' metres to '+next.name+'.';
    }
    if(mode==='help') byId('status').textContent='The cart pulls right. Take an exit to lose a star. Put other cars between you and the police to break their line of sight. Clean driving also lowers your wanted level.';
    if(mode==='guide') byId('status').textContent=guideTouch?'Tap the left half to go left or the right half to go right. Your first tap starts the run.':'Steer with A and D or the left and right arrows. Press a steering key to start.';
    byId('run-distance').textContent = (Course.distanceMetres ?? Math.floor(Course.distance/10)) + ' m';
    byId('run-score').textContent = Course.score + ' m';
    byId('best').textContent = best + ' m';
    setSoundLabel();
    if (mode !== 'ready' && !document.hidden) start.focus({preventScroll:true});
    display();
  }
  function showGuide(event) {
    const compactTouch=navigator.maxTouchPoints>0 && Math.min(screen.width,screen.height)<=640;
    guideTouch=event?.type!=='keydown' && (lastMenuPointer==='touch' || lastMenuPointer==='pen' ||
      event?.pointerType==='touch' || event?.pointerType==='pen' || event?.sourceCapabilities?.firesTouchEvents ||
      matchMedia('(pointer:coarse)').matches || compactTouch || navigator.userAgentData?.mobile===true);
    WheelSound.unlock();
    guiding=true;readingHelp=false;guideAge=0;
    menu('guide');
  }
  function begin(fresh,event,sameRoad=false) {
    if(readingHelp) {toggleHelp();return;}
    if(fresh && Course.state==='ready' && !guideSeen && !guiding){showGuide(event);return;}
    const fromGuide=guiding;
    if(fromGuide){
      guiding=false;guideSeen=true;guideAge=0;
      try {localStorage.setItem(guideKey,'1');} catch { /* Remember for this page session. */ }
    }
    if (Course.state === 'crash' && impactTime < .45) return;
    clearInput();
    if (fresh) {
      if(!fromGuide)guideAge=1;
      const roadBest=sameRoad?Math.max(Course.score,Course.roadBest||0):null;
      if(sameRoad)Course.start(Course.seed);
      else Course.start(challenge?.seed);
      Course.roadBest=roadBest;
      resultId++;
      recordGain=0;
      shareLabel='';
      remainder = 0;
      impactTime = 0;
      crashMenu = false;
      lastPileup=null;lastBikeHit=null;
    }
    WheelSound.start(fresh);
    paused = false;
    previous = null;
    overlay.hidden = true;
    byId('status').textContent='';
    byId('hud').hidden = false;
    start.blur();
    updateReadouts();
    Scene.draw(context,Course);
    display();
  }
  function pause() {
    clearInput();
    WheelSound.pause();
    if (Course.state !== 'run' || paused) return;
    paused = true;
    menu('pause');
  }
  function steering() {
    // During a thumb change the new thumb lands before the old one lifts.
    // Give the latest touch immediate control, then return to the held side.
    if(Course.elapsed<minHold.left) return -1;
    if(Course.elapsed<minHold.right) return 1;
    let held;
    for(const side of fingers.values()) held=side;
    if(held) return held==='left'?-1:1;
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    return Number(right)-Number(left);
  }
  function frame(now) {
    const dt = previous === null ? 0 : Math.max(0,Math.min(.08,(now-previous)/1000));
    previous = now;
    guideAge=Math.min(1,guideAge+dt);
    if (Course.state === 'run' && !paused) {
      remainder += dt;
      while (remainder >= tick && Course.state === 'run') {
        const direction = steering();
        Course.step(tick,direction);
        remainder -= tick;
      }
      updateReadouts();
      if (Course.state === 'crash') {
        // Contact may be partway through a display frame. Finish that
        // frame with the wreck instead of discarding its remaining time.
        impactTime = remainder;
        remainder = 0;
        clearInput();
        saveBest();
        WheelSound.crash(Course);
        byId('hud').hidden = true;
      } else {
        WheelSound.move(Course);
      }
      Scene.draw(context,Course,impactTime);
    } else if (Course.state === 'crash' && !document.hidden) {
      const previousImpact = impactTime;
      impactTime += dt;
      if (previousImpact < 4 || Math.floor(previousImpact*12)!==Math.floor(impactTime*12) &&
          (Course.impact?.vehicle && Course.impact.side==='front' || Course.lastPileup && Course.elapsed-Course.lastPileup.time<2))
        Scene.draw(context,Course,impactTime);
      WheelSound.aftermath(Course);
      if (!crashMenu && impactTime >= (Course.impact?.tumble?1.96:1.25)) {
        crashMenu = true;
        menu('crash');
      }
    } else if (Course.state === 'ready' && !document.hidden) {
      idleTime += dt;
      if (idleTime >= 1/20) {
        Course.idle(idleTime);
        idleTime = 0;
        Scene.draw(context,Course);
      }
    }
    display();
    requestAnimationFrame(frame);
  }

  function steerPointer(event) {
    if (event.button !== 0) return;
    // A fresh tap can skip the remainder of the wreck, just like Space.
    // A second thumb arriving while steering must not start a new run.
    if (Course.state === 'crash' && !crashMenu) {
      event.preventDefault();
      if (event.isPrimary) begin(true,event);
      return;
    }
    if (paused || Course.state !== 'run') return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const bounds = canvas.getBoundingClientRect();
    const side = event.clientX-bounds.left < bounds.width/2 ? 'left' : 'right';
    fingers.set(event.pointerId,side);
    // Register even a short tap between display frames. Holding applies the
    // same torque as a held arrow key; the broken wheel always pulls right.
    minHold[side === 'left' ? 'right' : 'left'] = 0;
    minHold[side] = Course.elapsed + .105;
  }
  canvas.addEventListener('pointerdown',steerPointer);
  overlay.addEventListener('pointerdown',event=>{lastMenuPointer=event.pointerType;},true);
  overlay.addEventListener('touchstart',()=>{lastMenuPointer='touch';},{capture:true,passive:true});
  // A touch release can authorize audio even when its pointerdown could not.
  // The guide transfers pointer capture to the canvas during that first press.
  function resumeTouchAudio(event) {
    const entering=Course.state==='ready' && !readingHelp && event.target.closest('#start');
    if(!paused && (entering || guiding || Course.state==='run'))WheelSound.unlock();
  }
  game.addEventListener('touchend',resumeTouchAudio,{capture:true,passive:true});
  game.addEventListener('pointerup',resumeTouchAudio,true);
  start.addEventListener('pointerdown',event=>{
    if(!guiding || event.button!==0)return;
    begin(true);steerPointer(event);
  });
  canvas.addEventListener('pointerup', event => fingers.delete(event.pointerId));
  function cancelFinger(event) {
    const side = fingers.get(event.pointerId);
    if (side) minHold[side] = 0;
    fingers.delete(event.pointerId);
  }
  for (const type of ['pointercancel','lostpointercapture']) canvas.addEventListener(type,cancelFinger);
  // A long press belongs to steering or the menu. Keep native button and
  // screen-reader activation by leaving normal click events intact.
  for (const type of ['contextmenu','selectstart','dragstart']) {
    game.addEventListener(type, event => event.preventDefault());
  }
  const steerKeys = new Set(['ArrowLeft','ArrowRight','KeyA','KeyD']);
  function toggleHelp() {
    readingHelp=!readingHelp;
    menu(readingHelp?'help':'ready');
    if(!readingHelp) byId('help').focus({preventScroll:true});
  }
  byId('help').addEventListener('click',toggleHelp);
  byId('show-guide').addEventListener('click',showGuide);
  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    lastMenuPointer='';
    if(guiding && event.code==='Escape'){
      event.preventDefault();guiding=false;menu('ready');start.focus({preventScroll:true});return;
    }
    if(!guiding && Course.state==='ready' && (event.key==='?' || readingHelp && event.code==='Escape')) {
      event.preventDefault();if(!event.repeat) toggleHelp();return;
    }
    if (steerKeys.has(event.code)) {
      if(guiding && !event.repeat)begin(true);
      if (Course.state === 'run' && !paused) { event.preventDefault(); keys.add(event.code); }
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      if (event.target instanceof HTMLButtonElement && event.target !== start) return;
      event.preventDefault();
      if (!event.repeat && (Course.state !== 'run' || paused)) begin(!paused,event);
    } else if (!event.repeat && (event.code === 'Escape' || event.code === 'KeyP') && Course.state === 'run') {
      event.preventDefault();
      if (paused) begin(false); else pause();
    } else if(!event.repeat && event.code==='KeyF' && crashMenu && !Course.practice && !challenge){
      event.preventDefault();begin(true,event,true);
    } else if (!event.repeat && event.code === 'KeyR' && Course.state !== 'ready') {
      event.preventDefault();
      begin(true);
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  start.addEventListener('click', event => {if(Course.state!=='run'||paused)begin(!paused,event);});
  overlay.addEventListener('click', event => {
    if (event.target === overlay && !readingHelp && !paused && Course.state !== 'run') begin(true,event);
  });
  byId('retry').addEventListener('click', () => begin(true));
  byId('rematch').addEventListener('click',event=>{
    if(crashMenu && !Course.practice && !challenge)begin(true,event,true);
  });
  byId('share').addEventListener('click', async () => {
    if(!crashMenu) return;
    const id=resultId;
    // A file or localhost copy still produces a link another player can open.
    const hosted=location.protocol==='https:' && !['localhost','127.0.0.1','[::1]'].includes(location.hostname);
    const url=hosted ? new URL('.',location.href) :
      new URL('https://spotless-ai.github.io/one-bad-wheel/');
    url.searchParams.set('seed',Course.seed);
    url.searchParams.set('target',Course.score);
    if(navigator.share) {
      try {
        await navigator.share({title:'One Bad Wheel',text:'Can you beat my '+Course.score+' m?',url:url.href});
        return;
      } catch(error) { if(error.name==='AbortError' || id!==resultId) return; }
    }
    try {
      await navigator.clipboard.writeText(url.href);
      if(id!==resultId) return;
      shareLabel='LINK COPIED';
      byId('announce').textContent='Challenge link copied.';
      display();
    } catch {
      if(id===resultId) window.prompt('Copy your challenge link',url.href);
    }
  });
  byId('pause').addEventListener('click', pause);
  sound.addEventListener('click', () => { WheelSound.toggle(); setSoundLabel(); display(); });
  music.addEventListener('click', () => { WheelSound.toggleMusic(); setSoundLabel(); display(); });
  full.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      PixelDisplay.fullscreenHint(true);
      byId('announce').textContent = 'Use the full-screen command in your browser menu.';
    }
  });
  document.addEventListener('fullscreenchange', () => {
    PixelDisplay.fullscreenHint(false);
    full.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  });
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(game);
  else window.addEventListener('resize',resize);
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); previous = null; });
  Course.reset(challenge?.seed);
  resize();
  updateReadouts();
  menu('ready');
  requestAnimationFrame(frame);
})();
