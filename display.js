// Lettering is rasterized on a separate pixel grid so it stays sharp over the camera.
const PixelDisplay = (() => {
  'use strict';
  const screen = document.getElementById('glass');
  const world = document.getElementById('world');
  const g = screen.getContext('2d');
  const touch = matchMedia('(pointer:coarse)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const ink = '#192126', bone = '#efe5d0', silver = '#c8cec3', red = '#ff6456';
  const font = {
    A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], C:[14,17,16,16,16,17,14],
    D:[30,17,17,17,17,17,30], E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16],
    G:[14,17,16,23,17,17,15], H:[17,17,17,31,17,17,17], I:[14,4,4,4,4,4,14],
    J:[7,2,2,2,2,18,12], K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31],
    M:[17,27,21,21,17,17,17], N:[17,25,25,21,19,19,17], O:[14,17,17,17,17,17,14],
    P:[30,17,17,30,16,16,16], Q:[14,17,17,17,21,18,13], R:[30,17,17,30,20,18,17],
    S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4], U:[17,17,17,17,17,17,14],
    V:[17,17,17,17,17,10,4], W:[17,17,17,21,21,21,10], X:[17,17,10,4,10,17,17],
    Y:[17,17,10,4,4,4,4], Z:[31,1,2,4,8,16,31],
    '0':[14,17,19,21,25,17,14], '1':[4,12,4,4,4,4,14], '2':[14,17,1,2,4,8,31],
    '3':[30,1,1,14,1,1,30], '4':[2,6,10,18,31,2,2], '5':[31,16,16,30,1,1,30],
    '6':[14,16,16,30,17,17,14], '7':[31,1,2,4,8,8,8], '8':[14,17,17,14,17,17,14],
    '9':[14,17,17,15,1,1,14], '.':[0,0,0,0,0,0,4], '/':[1,1,2,4,8,16,16],
    '-':[0,0,0,14,0,0,0], ':':[0,0,4,0,4,0,0]
  };
  const heavy = {
    O:[14,27,27,27,27,27,14], N:[99,115,123,111,103,99,99], E:[31,24,24,30,24,24,31],
    B:[30,27,27,30,27,27,30], A:[14,27,27,31,27,27,27], D:[30,27,27,27,27,27,30],
    W:[195,195,195,219,219,126,102], H:[27,27,27,31,27,27,27], L:[24,24,24,24,24,24,31]
  };

  Object.assign(heavy, {
    '0':[14,27,27,27,27,27,14], '1':[6,14,6,6,6,6,15],
    '2':[30,3,3,14,24,24,31], '3':[30,3,3,14,3,3,30],
    '4':[27,27,27,31,3,3,3], '5':[31,24,24,30,3,3,30],
    '6':[15,24,24,30,27,27,14], '7':[31,3,6,6,12,12,24],
    '8':[14,27,27,14,27,27,14], '9':[14,27,27,15,3,3,30],
    R:[30,27,27,30,28,30,27], C:[15,24,24,24,24,24,15],
    K:[27,27,30,28,30,27,27], S:[15,24,24,14,3,3,30],
    U:[27,27,27,27,27,27,14], P:[30,27,27,30,24,24,24]
  });
  font['+'] = [0,4,4,31,4,4,0];
  font["'"] = [4,4,8,0,0,0,0];
  font['?'] = [14,17,1,2,4,0,4];
  font["'"] = [4,4,8,0,0,0,0];
  const buttons = Object.fromEntries([...document.querySelectorAll('.layer button')].map(el => [el.id, el]));
  const safe = {top:0,bottom:0,left:0,right:0};
  let scaleX = 1, scaleY = 1, lastKey = '', hover = '', deniedFull = false;

  for (const [id, button] of Object.entries(buttons)) {
    button.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') hover = id; });
    button.addEventListener('pointerleave', () => { if (hover === id) hover = ''; });
  }

  function widthOf(ch, bold) {
    if (ch === ' ') return 3;
    if (bold && ch === 'W') return 8;
    if (bold && ch === 'N') return 7;
    return 5;
  }
  function measure(word, size, bold) {
    return [...word].reduce((w,ch) => w+(widthOf(ch,bold)+1)*size,-size);
  }
  function letters(word, x, y, color, size, bold, slant,ctx=g) {
    ctx.fillStyle = color;
    for (const ch of word) {
      const glyph = (bold && heavy[ch]) || font[ch];
      const width = widthOf(ch,bold);
      if (glyph) for (let row=0; row<7; row++) {
        const offset = Math.round((6-row)*size*slant);
        for (let col=0; col<width; col++) {
          if (glyph[row] & (1 << (width-col-1))) ctx.fillRect(x+col*size+offset,y+row*size,size,size);
        }
      }
      x += (width+1)*size;
    }
  }
  function print(word,x,y,color=bone,size=1,bold=false,slant=0.16) {
    x=Math.round(x); y=Math.round(y);
    // A one-pixel keyline follows each letter. The road shows through its counters.
    for (const [dx,dy] of [[0,-1],[-1,0],[1,0],[0,1],[1,2]]) letters(word,x+dx,y+dy,ink,size,bold,slant);
    letters(word,x,y,color,size,bold,slant);
  }
  function centered(word,y,color,size,bold=false,slant=.2) {
    const x=Math.floor((screen.width-measure(word,size,bold)-2*size)/2);
    print(word,x,y,color,size,bold,slant);
    return x;
  }
  function active(id) {
    return hover===id || (document.activeElement===buttons[id] && buttons[id].matches(':focus-visible'));
  }
  function target(id,x,y,w,h) {
    Object.assign(buttons[id].style,{left:x*scaleX+'px',top:y*scaleY+'px',width:w*scaleX+'px',height:h*scaleY+'px'});
  }
  function centeredTarget(id,y,w,h) { target(id,(screen.width-w)/2,y,w,h); }

  function title(challenge) {
    const w=screen.width, h=screen.height;
    const topSize=Math.max(2,Math.min(5,Math.floor((w-36)/42)));
    const lowerSize=Math.max(3,Math.min(6,Math.floor((w-31)/34)));
    const height=7*(topSize+lowerSize)+topSize;
    const y=Math.round(h*.42-height/2);
    const firstX=Math.floor((w-measure('ONE BAD',topSize,true))/2)-topSize;
    print('ONE',firstX,y,bone,topSize,true,.29);
    print('BAD',firstX+measure('ONE ',topSize,true)+topSize,y,red,topSize,true,.29);
    centered('WHEEL',y+8*topSize,bone,lowerSize,true,.29);
    centered(touch.matches?'TAP TO START':'PRESS SPACE TO START',y+height+14,bone,1,false,0);
    if(challenge) centered('BEAT '+challenge.target+' M',y+height+29,'#ffd36b',1);
    target('start',0,0,w,h);
    const hit=Math.max(23,Math.ceil(44/scaleX));
    print('?',w-safe.right-hit/2-5,safe.top+8,active('help')?red:bone,2,true,0);
    target('help',w-safe.right-hit,safe.top,hit,Math.max(26,Math.ceil(44/scaleY)));
  }
  function instructions() {
    const y=Math.floor((screen.height-152)/2);
    centered('HOW TO PLAY',y,bone,2,true,.18);
    centered('THE CART PULLS RIGHT',y+23,silver,1);
    centered('TAP OR HOLD EITHER SIDE',y+36,bone,1);
    centered('OR STEER WITH A/D OR ARROWS',y+48,bone,1);
    centered('DISTANCE IS YOUR SCORE',y+62,silver,1);
    centered('TAKE AN EXIT TO LOSE A STAR',y+79,'#ffd36b',1);
    centered('USE TRAFFIC AS COVER',y+92,'#a1c8c9',1);
    const pitch=Math.max(22,Math.ceil(44/scaleY));
    centered('STEERING CONTROLS',y+115,active('show-guide')?red:bone,1,true);
    centeredTarget('show-guide',y+108,116,pitch);
    centered('BACK',y+115+pitch,active('start')?red:bone,1,true);
    centeredTarget('start',y+108+pitch,80,pitch);
  }
  function steeringArrow(x,y,direction,size,color) {
    g.fillStyle=color;
    for(let row=-3;row<=3;row++){
      const tip=4-Math.abs(row);
      const tail=Math.abs(row)<=1?-4:0;
      g.fillRect(x+(direction>0?tail:-tip)*size,y+row*size,(tip-tail+1)*size,size);
    }
  }
  function keycap(x,y,label,direction) {
    g.fillStyle='#1c292b';g.fillRect(x+1,y+1,21,21);
    g.fillStyle='#8c9992';g.fillRect(x,y,21,18);
    g.fillStyle='#374548';g.fillRect(x+1,y+1,19,16);
    g.fillStyle='#63716e';g.fillRect(x+1,y+18,19,2);
    if(label)letters(label,x+8,y+6,bone,1,false,0);
    else steeringArrow(x+10,y+8,direction,1,bone);
  }
  function steeringGuide(onTouch,alpha,entering=false) {
    const w=screen.width,h=screen.height,mid=Math.round(w/2);
    const cy=Math.round((h+safe.top-safe.bottom)*.5);
    g.save();g.globalAlpha=entering ? .31+.35*alpha : .66*alpha;
    g.fillStyle='#111b20';g.fillRect(0,0,w,h);
    g.globalAlpha=alpha;
    if(onTouch) {
      const reach=Math.round((h-safe.top-safe.bottom)*.34);
      for(let y=cy-reach;y<cy+reach;y+=9){
        g.fillStyle=Math.abs(cy-y)>reach*.75?'#b8b6a352':'#c8c6aa99';
        g.fillRect(mid,y,1,4);
      }
    }
    const separation=onTouch?0:Math.min(63,Math.floor(w*.22));
    for(const side of [-1,1]){
      const x=onTouch?Math.round(side<0?(safe.left+mid)/2:(mid+w-safe.right)/2):mid+side*separation;
      const word=side<0?'LEFT':'RIGHT';
      if(onTouch){
        steeringArrow(x+1,cy-17,side,2,ink);steeringArrow(x,cy-19,side,2,red);
        print('TAP TO GO',x-measure('TAP TO GO',1,false)/2,cy,silver,1,false,0);
        print(word,x-measure(word,2,true)/2-2,cy+13,bone,2,true,.25);
      }else{
        keycap(x-25,cy-21,side<0?'A':'D',side);keycap(x+3,cy-21,'',side);
        print(word,x-measure(word,2,true)/2-2,cy+9,bone,2,true,.25);
      }
    }
    if(!onTouch)centered('PRESS A STEERING KEY TO ROLL',cy+46,silver,1,false,0);
    g.restore();
  }
  function instruments(mode,course,areaName,best) {
    const w=screen.width, y=safe.top+7, right=w-safe.right-7;
    const hasPause=mode==='run';
    const space=hasPause?21:0;
    const str=String(course.score).padStart(3,'0'), size=2;
    const scoreX = right-space-measure(str,size,true)-4;
    const label = areaName.toUpperCase();
    const left = safe.left+7;
    const available = Math.max(1, scoreX-left-9);
    // Keep lettering on the same pixel grid as the score, including narrow phones.
    const short = {'MARKET DISTRICT':'MARKET', 'MARKET EXPRESS':'EXPRESS', 'RIVERSIDE LOCAL':'LOCAL',
      'FREIGHT DISTRICT':'FREIGHT', 'RIVER WORKS':'RIVER WORKS', 'MAIN STREET':'MAIN ST'};
    const caption = measure(label,1,false)>available ? (short[label] || label) : label;
    g.save();
    g.translate(left,y+4);
    g.scale(Math.min(1,available/measure(caption,1,false)),1);
    letters(caption,0,1,ink,1,false,0);
    letters(caption,0,0,bone,1,false,0);
    g.restore();
    if(course.wanted){
      // Draw the stars on the native pixel grid, with the same dark
      // dropped edge as the place name. The last star cools first.
      const shape=[0x010,0x038,0x038,0x1ff,0x0fe,0x07c,0x07c,0x0ee,0x082];
      for(let i=0;i<5;i++){
        const x=left+12*i,lit=i<course.wanted,dim=course.cooling && i===course.wanted-1;
        const gold=dim?(course.shielded?'#a1c8c9':'#c6aa7e'):'#ffce55';
        for(let row=0;row<9;row++)for(let bit=0;bit<9;bit++)if(shape[row]&(1<<bit)){
          g.fillStyle='#141e24df';g.fillRect(x+bit,y+17+row,1,2);
          g.fillStyle=lit?(row<4&&!dim?'#ffe298':gold):'#536064';
          g.fillRect(x+bit,y+16+row,1,1);
        }
      }
    }
    print(str,scoreX,y,red,size,true,.40);
    // A brief split under the odometer gives a returning player their own
    // finish line. It uses the saved full-run record and disappears just past it.
    const local=course.roadBest!=null && course.roadBest!==best && course.score<=course.roadBest+16;
    const mark=local?course.roadBest:best,split=course.score-mark;
    if(mode==='run' && !course.practice && mark>0 && (local||course.score>=10) && split>=-25 && split<=23){
      const note=local?(split>0?'ROAD BEST':split===0?'TIED':'BEAT '+mark+' M'):
        split>0?'NEW BEST':split===0?'BEST TIED':'BEST IN '+(-split)+' M';
      const noteRight=right-space-2;
      const noteLeft=noteRight-measure(note,1,false);
      print(note,noteLeft,y+18,split>0?'#ffd36b':bone,1,false,0);
    }
    if (hasPause) {
      const x=right-8;
      g.fillStyle=ink; g.fillRect(x-1,y+2,5,10); g.fillRect(x+5,y+2,5,10);
      g.fillStyle=active('pause')?'#ffffff':silver;
      g.fillRect(x,y+3,2,7); g.fillRect(x+6,y+3,2,7);
      const span=Math.max(17,Math.ceil(44/scaleX));
      target('pause',w-safe.right-span,safe.top,span,Math.max(22,Math.ceil(44/scaleY)));
    }
  }
  function afterRun(course,best,challenge,recordGain,shareLabel,areaName) {
    const h=screen.height, size=screen.width>250?3:2;
    const pitch=Math.max(20,Math.ceil(44/scaleY));
    const actionY=h-safe.bottom-pitch*2-3;
    const y=Math.max(safe.top+2,Math.min(Math.round(h*.26),actionY-size*7-55));
    centered(course.crashReason==='erased'?'CRUSHED':course.crashReason==='abducted'?'TAKEN':course.crashReason==='pedestrian'?'COLLISION':course.runoff?'OFF ROAD':course.impact?.vehicle?.unit?'STOPPED':'WRECKED',y,bone,size,true,.35);
    centered(course.score+' M',y+size*7+10,red,2,true,.37);
    const recordY=y+size*7+29;
    if(recordGain && !course.practice){
      const gain=best>recordGain?' BY '+recordGain+' M':'';
      const record='NEW BEST'+gain;
      centered(record,recordY,'#ffd36b',1,false,0);
    }else if(course.roadBest!=null && !course.practice){
      const gain=course.score-course.roadBest;
      centered(gain>0?'ROAD BEST BY '+gain+' M':'ROAD BEST '+course.roadBest+' M',recordY,gain>0?'#ffd36b':silver,1);
    }else centered(course.practice?'PRACTICE':'BEST '+best+' M',recordY,silver,1);
    const next=course.nextLandmark(), remaining=next.metres-course.distanceMetres;
    // The score already says how far the cart went. Use this line for the
    // next real place along this route, or the next kilometre on a long road.
    const destination=remaining+' M TO '+next.name.toUpperCase();
    const row=y+size*7+41;
    if(course.practice)centered(areaName.toUpperCase()+' / '+course.distanceMetres+' M',row,silver,1);
    else centered(destination,row,bone,1,false,0);
    if(challenge) {
      const delta=course.score-challenge.target;
      centered(delta===0?'TARGET TIED':delta>0?'TARGET BEATEN BY '+delta+' M':Math.abs(delta)+' M SHORT OF TARGET',
        y+size*7+53,'#ffd36b',1);
    }
    const choice=!course.practice&&!challenge;
    const action=(touch.matches?'TAP':'SPACE')+(choice?' FOR NEW ROAD':' TO RETRY');
    centered(action,actionY+(pitch-7)/2,bone,1,true);
    target('start',0,0,screen.width,screen.height);
    const edge=actionY+pitch,base=edge+(pitch-7)/2;
    if(choice){
      const space=Math.min(226,screen.width-safe.left-safe.right-8);
      const mid=Math.round((screen.width+safe.left-safe.right)/2);
      const compact=space<210;
      const again=touch.matches||compact?'SAME ROAD':'F / SAME ROAD';
      const share=shareLabel||(compact?'CHALLENGE':'CHALLENGE A FRIEND');
      const split=mid-(compact?0:12),start=mid-space/2,end=mid+space/2;
      print(again,(start+split-measure(again,1,false))/2,base,active('rematch')?bone:silver,1);
      print(share,(split+end-measure(share,1,false))/2,base,active('share')?bone:silver,1);
      target('rematch',start,edge,split-start,pitch);
      target('share',split,edge,end-split,pitch);
    }else{
      centered(course.practice?'CHANGE START':shareLabel || 'CHALLENGE A FRIEND',base,active('share')?bone:silver,1);
      centeredTarget('share',edge,132,pitch);
    }
  }
  function pause() {
    const audible=buttons.sound.getAttribute('aria-pressed')==='true';
    const items=[['start','RESUME'],['retry','RESTART'],['sound',audible?'MUTE ALL':'UNMUTE'],
      ['music',buttons.music.getAttribute('aria-pressed')==='true'?'MUSIC ON':'MUSIC OFF']];
    if (!buttons.fullscreen.hidden) items.push(['fullscreen',deniedFull?'USE BROWSER MENU':document.fullscreenElement?'EXIT FULL SCREEN':'FULL SCREEN']);
    const room=screen.height-safe.top-safe.bottom;
    const pitch=Math.min(Math.floor((room-30)/items.length),Math.max(17,Math.ceil(44/scaleY)));
    const y=safe.top+Math.round((room-24-pitch*items.length)/2);
    centered('PAUSED',y,bone,2,true,.26);
    items.forEach(([id,lbl],i) => {
      const top=y+24+i*pitch;
      centered(lbl,top+Math.floor((pitch-7)/2),active(id)?red:bone,1);
      centeredTarget(id,top,Math.min(128,screen.width-16),pitch);
    });
  }
  function resize() {
    const {width,height}=screen.getBoundingClientRect();
    const scale=width<690||height<540?Math.min(2,width/158,height/158):Math.min(3,Math.max(2,Math.round(height/290)));
    screen.width=Math.round(width/scale); screen.height=Math.round(height/scale);
    scaleX=width/screen.width; scaleY=height/screen.height;
    const style=getComputedStyle(document.documentElement);
    for (const side of Object.keys(safe)) safe[side]=Math.ceil((parseFloat(style.getPropertyValue('--safe-'+side))||0)/(side==='top'||side==='bottom'?scaleY:scaleX));
    lastKey='';
  }
  function draw(mode,course,best,areaName,challenge,recordGain,shareLabel,guideTouch,guideAge) {
    const fade=reduced.matches?1:Math.min(1,Math.floor(guideAge*60)/12);
    const newsAge=mode==='run' && course.newsAt!=null ? course.elapsed-course.newsAt : -1;
    const newsFrame=newsAge>=0 && newsAge<PursuitNews.duration ? Math.floor(newsAge*12) : -1;
    const key=[mode,course.score,course.wanted,course.cooling,course.shielded,areaName,best,fade,guideTouch,recordGain,shareLabel,challenge?.target,newsFrame,
      course.roadBest,hover,document.activeElement?.id,
      buttons.sound.getAttribute('aria-pressed'),buttons.music.getAttribute('aria-pressed'),deniedFull,document.fullscreenElement!==null,touch.matches].join('|');
    if(key===lastKey) return;
    lastKey=key;
    g.clearRect(0,0,screen.width,screen.height);
    if(mode==='ready' || mode==='pause' || mode==='crash' || mode==='help') {
      if(mode==='ready'){
        const shade=g.createLinearGradient(0,0,0,screen.height);
        shade.addColorStop(0,'#13232439');
        shade.addColorStop(.41,'#121c2069');
        shade.addColorStop(.68,'#1621260c');
        shade.addColorStop(1,'#16212655');
        g.fillStyle=shade;
      }else g.fillStyle=mode==='help'?'#101819bb':'#10181940';
      g.fillRect(0,0,screen.width,screen.height);
    }
    if(mode==='guide'){
      steeringGuide(guideTouch,fade,true);
      target('start',0,0,screen.width,screen.height);
    }
    else if(mode==='ready') title(challenge);
    else if(mode==='help') instructions();
    else if(mode==='crash') afterRun(course,best,challenge,recordGain,shareLabel,areaName);
    else if(mode==='pause') pause();
    else {
      instruments(mode,course,areaName,best);
      if(newsFrame>=0)PursuitNews.draw(g,course,newsAge,safe,reduced.matches,
        (ctx,word,x,y,color)=>letters(word,x,y,color,1,false,0,ctx),areaName);
      if(mode==='run' && fade<1)steeringGuide(guideTouch,1-fade);
    }
  }
  function fullscreenHint(value) {deniedFull=value; lastKey='';}
  return {resize,draw,fullscreenHint};
})();
