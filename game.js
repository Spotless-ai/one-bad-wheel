(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const game = byId('game');
  const canvas = byId('world');
  const context = canvas.getContext('2d', {alpha:false});
  const overlay = byId('overlay'), start = byId('start');
  const full = byId('fullscreen'), sound = byId('sound');
  const keys = new Set(), fingers = new Map();
  const minHold = {left:0, right:0};
  const bestKey = 'one-bad-wheel.best-points.v2';
  let best = 0, paused = false, crashMenu = false, impactTime = 0;
  let readingHelp=false;
  let previous = null, idleTime = 0, visibleScore = -1, visibleArea = '';
  let previousWidth = 0;
  let lastBonus = null, remainder = 0;
  let needsSteeringHint = true;
  const tick = 1/120;
  try {
    const saved = Number(localStorage.getItem(bestKey));
    if (Number.isSafeInteger(saved) && saved > 0) best = saved;
    needsSteeringHint = !localStorage.getItem('one-bad-wheel.steered') && best === 0;
  } catch { /* Local-file play can use a session high score. */ }

  function areaName() {
    if (Course.phase === 'lot') return 'Market lot';
    if (Course.phase === 'exit') return 'Driveway';
    if (Course.onService) return Course.route==='river'?'Lock Road':'Foundry Road';
    if (Course.distance >= 14400) return Course.route === 'river' ? 'River Works' : 'Freight District';
    if (Course.distance >= Course.freewayStart) return 'Route 26';
    if (Course.route === 'market') return 'Millhaven';
    if (Course.route === 'river') return 'Port Alder';
    return 'Main Street';
  }
  function display() {
    const mode = readingHelp?'help':paused ? 'pause' : Course.state === 'crash' && !crashMenu ? 'impact' : Course.state;
    PixelDisplay.draw(mode,Course,best,areaName(),needsSteeringHint && Course.elapsed < 3);
  }
  function learnedSteering() {
    if (!needsSteeringHint) return;
    needsSteeringHint = false;
    try { localStorage.setItem('one-bad-wheel.steered','1'); } catch { /* Session only. */ }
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
    // Browser bars can resize the view during a hold. Only a changed steering
    // axis needs to discard that gesture (for example after a rotation).
    if (previousWidth && previousWidth !== width) clearInput();
    previousWidth = width;
    Scene.draw(context,Course,impactTime);
    PixelDisplay.resize();
    display();
  }
  function saveBest() {
    if (Course.score <= best) return;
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
    if (Course.lastBonus && Course.lastBonus !== lastBonus) {
      lastBonus = Course.lastBonus;
      byId('announce').textContent = 'Close call. Plus ' + lastBonus.amount + ' points.';
    }
  }
  function setSoundLabel() {
    sound.textContent = WheelSound.enabled ? 'Sound on' : 'Sound off';
    sound.setAttribute('aria-pressed',String(WheelSound.enabled));
  }
  function menu(mode) {
    overlay.hidden = false;
    byId('hud').hidden = true;
    byId('retry').hidden = mode !== 'pause';
    byId('help').hidden=mode!=='ready';
    sound.hidden = mode !== 'pause';
    full.hidden = mode !== 'pause' || !document.fullscreenEnabled;
    byId('results').hidden = mode !== 'crash';
    byId('start-text').textContent = {ready:'Tap to start',help:'Back to title',pause:'Resume',crash:'Retry'}[mode];
    byId('card-title').textContent = {ready:'One Bad Wheel',help:'How to play',pause:'Paused',crash:Course.impact?.vehicle?.unit?'Stopped':'Wrecked'}[mode];
    byId('status').textContent = mode === 'crash' ? 'Run finished.' : mode === 'pause' ? 'Run paused.' : '';
    if(mode==='help') byId('status').textContent='The cart pulls right. Skim traffic and pull away for 25 points. Evade the searchlight to delay reinforcements.';
    byId('run-distance').textContent = (Course.distanceMetres ?? Math.floor(Course.distance/10)) + ' m';
    byId('run-score').textContent = Course.score + ' points';
    byId('best').textContent = best + ' points';
    setSoundLabel();
    if (mode !== 'ready' && !document.hidden) start.focus({preventScroll:true});
    display();
  }
  function begin(fresh) {
    if(readingHelp) {toggleHelp();return;}
    if (Course.state === 'crash' && impactTime < .45) return;
    clearInput();
    if (fresh) {
      Course.start();
      remainder = 0;
      impactTime = 0;
      crashMenu = false;
      lastBonus = null;
    }
    WheelSound.start();
    paused = false;
    previous = null;
    overlay.hidden = true;
    byId('hud').hidden = false;
    start.blur();
    updateReadouts();
    Scene.draw(context,Course);
    display();
  }
  function pause() {
    clearInput();
    WheelSound.silence();
    if (Course.state !== 'run' || paused) return;
    paused = true;
    menu('pause');
  }
  function steering() {
    let left = keys.has('ArrowLeft') || keys.has('KeyA') || Course.elapsed < minHold.left;
    let right = keys.has('ArrowRight') || keys.has('KeyD') || Course.elapsed < minHold.right;
    for (const side of fingers.values()) {
      if (side === 'left') left = true; else right = true;
    }
    return Number(right)-Number(left);
  }
  function frame(now) {
    const dt = previous === null ? 0 : Math.max(0,Math.min(.08,(now-previous)/1000));
    previous = now;
    if (Course.state === 'run' && !paused) {
      remainder += dt;
      while (remainder >= tick && Course.state === 'run') {
        const direction = steering();
        Course.step(tick,direction);
        remainder -= tick;
      }
      updateReadouts();
      if (Course.state === 'crash') {
        impactTime = 0;
        clearInput();
        saveBest();
        WheelSound.crash(Course);
        byId('hud').hidden = true;
      } else WheelSound.move(Course);
      Scene.draw(context,Course,impactTime);
    } else if (Course.state === 'crash' && !document.hidden) {
      const previousImpact = impactTime;
      impactTime += dt;
      if (previousImpact < 3) Scene.draw(context,Course,impactTime);
      if (!crashMenu && impactTime >= 1.25) {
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

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    if (Course.state === 'crash') { begin(true); return; }
    if (paused || Course.state !== 'run') return;
    event.preventDefault();
    learnedSteering();
    canvas.setPointerCapture(event.pointerId);
    const bounds = canvas.getBoundingClientRect();
    const side = event.clientX-bounds.left < bounds.width/2 ? 'left' : 'right';
    fingers.set(event.pointerId,side);
    // Register even a short tap between display frames. Holding applies the
    // same torque as a held arrow key; the broken wheel always pulls right.
    minHold[side === 'left' ? 'right' : 'left'] = 0;
    minHold[side] = Course.elapsed + .105;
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
  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if(Course.state==='ready' && (event.key==='?' || readingHelp && event.code==='Escape')) {
      event.preventDefault();if(!event.repeat) toggleHelp();return;
    }
    if (steerKeys.has(event.code)) {
      if (Course.state === 'run' && !paused) { event.preventDefault(); learnedSteering(); keys.add(event.code); }
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      if (event.target instanceof HTMLButtonElement && event.target !== start) return;
      event.preventDefault();
      if (!event.repeat && (Course.state !== 'run' || paused)) begin(!paused);
    } else if (!event.repeat && (event.code === 'Escape' || event.code === 'KeyP') && Course.state === 'run') {
      event.preventDefault();
      if (paused) begin(false); else pause();
    } else if (!event.repeat && event.code === 'KeyR' && Course.state !== 'ready') {
      event.preventDefault();
      begin(true);
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  start.addEventListener('click', () => begin(!paused));
  overlay.addEventListener('click', event => {
    if (event.target === overlay && !readingHelp && !paused && Course.state !== 'run') begin(true);
  });
  byId('retry').addEventListener('click', () => begin(true));
  byId('pause').addEventListener('click', pause);
  sound.addEventListener('click', () => { WheelSound.toggle(); setSoundLabel(); display(); });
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
  Course.reset();
  resize();
  updateReadouts();
  menu('ready');
  requestAnimationFrame(frame);
})();
