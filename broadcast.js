// A short local television cut-in. The sky camera films the same course
// state as the player from its own position. Neither camera steps the game.
const PursuitNews = (() => {
  'use strict';
  const duration = 12, width = 144, picture = 54;
  const airCut = 2.92, secondReport = 5.92, studioReturn = 8.92;
  function isAerial(age) { return age>=airCut && age<studioReturn; }
  let program, studio, sky, frameNumber = -1, lastStart = null, subject = null;
  let cameraX = 0, cameraLead = 0;
  // Poses in the studio shot have a different cadence for each presenter.
  const shots=[
    {speaker:0,start:.32,beats:[.06,.34,.62,.83,1.13,1.44,1.66,1.98]},
    {speaker:1,start:airCut,beats:[.11,.39,.60,.84,1.20,1.50,1.84,2.14]},
    {speaker:1,start:secondReport,beats:[.12,.32,.55,.88,1.12,1.53,1.76,2.05,2.34]},
    {speaker:0,start:studioReturn,beats:[.11,.39,.83,1.20,1.44,1.85]}
  ];
  let cue=shots[0];
  function surface(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', {alpha:false});
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }
  function rect(g,x,y,w,h,color) {
    g.fillStyle=color; g.fillRect(x,y,w,h);
  }
  function shape(g,color,points) {
    g.fillStyle=color; g.beginPath();
    g.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    g.closePath();g.fill();
  }
  // Hand-pixelled three-quarter portraits. Each face has its own hairline,
  // brow, jaw, and key light; the dark strokes hold up at inset size.
  const faces = [
    [
      '     hhhhhh','   hhtttttth','  hattthhhhth','  hthhhrrrhsh',' hhtrrgggggshh',
      ' hhsggglllgshh',' hhsglllgllgsh',' hssgddglddgsh',' hssgblgllbgsh',' hssgggllgggsh',
      ' hssrgglglgssh',' hhsrgggrggsh','  hhsgrmmsgsh','  hssrgglgssh','  hhsrrggrshh',
      '   hhsrrrshhh','    hsrrgsh','     srggs'
    ],
    [
      '     aaahhh','   aaattthhh','  aatttttthhh','  aathhhtthhhh','  aahrrrhhrrhh',
      '  aarrrgggggsh','  hsgggglllgsh','  ssgddglddgsh','  rsgblgllbgss','  rrggrgllggsr',
      '   rggglglgssr','   rgggrrggsr','   rggmmmgss','    rgglggrs','    rrggrrs',
      '     srrrs','     srrgs','     srggs'
    ]
  ];
  const palettes = [
    {h:'#30272b',t:'#63403a',a:'#8c6150',s:'#704641',r:'#b26f56',g:'#d0916d',l:'#eab38a',d:'#64443e',b:'#382d31',m:'#994f4c'},
    {h:'#3a3334',t:'#8b8173',a:'#b2a590',s:'#774f46',r:'#a87963',g:'#c99779',l:'#e0b698',d:'#67534c',b:'#38383a',m:'#905f56'}
  ];
  function presenter(g,id,x,y,age) {
    g.save(); g.translate(x,y);
    const face=faces[id], pal=palettes[id];
    const suit=id?'#344555':'#824c46',lit=id?'#526577':'#a96859';
    const shade=id?'#283440':'#5b3b3b';
    // Shoulder line turns down into the forearm that rests on the desk.
    shape(g,shade,[-18,35,-16,24,-12,21,-5,19,-3,16,4,16,7,19,14,21,17,25,20,36]);
    shape(g,suit,[-17,34,-14,24,-5,20,-1,21,5,18,13,22,16,27,16,35]);
    shape(g,lit,[-15,31,-14,24,-6,20,-2,21,-8,26,-11,33]);
    shape(g,id?'#d0c8b8':'#d8c3a3',[-5,18,0,20,5,17,3,26,0,31]);
    if(id){
      shape(g,'#92564e',[-1,21,2,21,2,23,3,29,1,32,-1,29,0,24]);
    }else{
      shape(g,'#433a39',[-4,20,0,23,4,20,2,26,0,30]);
      rect(g,2,21,1,1,'#d0ae77');
    }
    shape(g,lit,[5,18,11,21,7,23,8,25,0,32]);
    shape(g,shade,[-5,18,-11,22,-7,23,-8,25,0,32]);
    rect(g,6,23,2,1,'#262c30'); // clip microphone on the lapel
    for(let row=0;row<face.length;row++){
      const line=face[row];
      for(let col=0;col<line.length;col++){
        const color=pal[line[col]];
        if(color)rect(g,col-8,row,1,1,color);
      }
    }
    if((age+id*1.6+.73)%3.7<.13){
      rect(g,-4,8,2,1,pal.r);rect(g,1,8,2,1,pal.r);
    }
    if(cue.speaker===id){
      const time=age-cue.start;
      const pulse=cue.beats.findIndex(beat=>time>=beat-.04 && time<beat+.14);
      if(pulse>=0){
        const x=id?-2:-1;
        const narrow=pulse%3===1;
        rect(g,x,12,narrow?2:3,1,'#5b322e');
        if(!narrow && time-cue.beats[pulse]<.08){
          rect(g,x+1,13,1,1,'#8f5246');
          rect(g,x+1,12,1,1,'#dcc0a3');
        }
      }
    }
    // One palm steadies the script. The other person listens with hands folded.
    shape(g,shade,[-17,32,-12,29,-6,32,-3,34,-16,35]);
    shape(g,pal.g,[-8,32,-4,31,-1,32,1,34,-5,34]);
    rect(g,-5,32,4,1,pal.l);
    g.restore();
  }
  function studioSet() {
    const g=surface(width,picture);
    rect(g,0,0,width,picture,'#283543');
    // Three panes look out on the city behind the desk. Reflected dusk light
    // continues across the mullions at the same height.
    for(let y=0;y<35;y++){
      const p=y/35;
      rect(g,0,y,width,1,'rgb('+Math.round(57+63*p)+','+Math.round(70+37*p)+','+Math.round(86+18*p)+')');
    }
    const blocks=[[0,21,11],[8,16,9],[17,22,14],[29,18,6],[35,23,12],[46,13,12],[59,20,14],[74,17,7],[80,21,11],[90,12,10],[101,17,4],[106,20,12],[121,14,8],[128,22,16]];
    for(const [x,y,w] of blocks){
      rect(g,x,y,w,38-y,'#414d58');
      for(let row=y+3;row<33;row+=4)for(let col=x+2;col<x+w-1;col+=3){
        if((row+col)%4===0)rect(g,col,row,1,1,'#a39579');
      }
    }
    for(const x of [18,72,125]){
      rect(g,x,0,2,39,'#273544');rect(g,x+2,0,1,39,'#59616a');
    }
    rect(g,0,36,width,3,'#242f39');rect(g,0,39,width,1,'#90786a');
    return g.canvas;
  }
  function deskShot(g,x,w,age) {
    g.save();g.beginPath();g.rect(x,0,w,picture);g.clip();g.translate(x,0);
    g.drawImage(studio,0,0,w,picture);
    const tight=w<80;
    if(tight){
      g.save();g.translate(-7,-9);g.scale(1.25,1.25);
      presenter(g,1,27,11,age);
      g.restore();
    }else{
      presenter(g,0,Math.round(w*.30),11,age);
      presenter(g,1,Math.round(w*.70),12,age);
    }
    const top=tight?43:45;
    shape(g,'#9c8174',[0,top, w,top, w,picture,0,picture]);
    rect(g,0,top,w,1,'#c5a595');rect(g,0,top+4,w,2,'#463b3d');rect(g,0,top+6,w,5,'#514248');
    for(const p of tight?[.5]:[.3,.7]){
      const px=Math.round(w*p)-4;
      shape(g,'#d0c5ad',[px,top,px+10,top,px+8,top+2,px-3,top+2]);
      rect(g,px+1,top+1,5,1,'#a79b8a');
    }
    g.restore();
  }
  function skyShot(g,course,age,step,reducedMotion) {
    // Follow the cart and the nearest federal vehicle with a damped pan.
    // Retain the subject through a swerve so the camera doesn't hunt.
    if(!subject || subject.wreck || Math.abs(subject.y-course.distance)>160){
      let closest=Infinity;subject=null;
      for(const v of [...course.feds,...course.traffic]){
        if(!v.federal || v.wreck)continue;
        const range=Math.hypot(v.x-course.x,v.y-course.distance);
        if(range<closest && range<180){closest=range;subject=v;}
      }
    }
    const aimX=course.x+((subject?.x??course.x)-course.x)*.42;
    const aimLead=Math.max(-80,Math.min(80,((subject?.y??course.distance)-course.distance)*.5));
    cameraX+=(aimX-cameraX)*step;cameraLead+=(aimLead-cameraLead)*step;
    Scene.draw(sky,course,0,{x:cameraX,lead:cameraLead});
    const left=54,span=width-left;
    g.save();g.beginPath();g.rect(left,0,span,picture);g.clip();
    g.translate(left+span*.5,picture*.5);
    g.rotate(-.19+(reducedMotion?0:.023*Math.sin(age*.61)));
    g.drawImage(sky.canvas,-57,-43,114,86);
    g.restore();
    rect(g,left,0,span,picture,'#788e9716');
    rect(g,left,0,1,picture,'#15212a');
  }
  function draw(g,course,age,safe,reducedMotion,letters,areaName) {
    if(age<0 || age>=duration)return;
    if(!program){
      program=surface(width,picture);studio=studioSet();sky=surface(348,262);
    }
    const frame=Math.floor(age*12);
    const onAir=isAerial(age);
    if(lastStart!==course.newsAt || frame<frameNumber || frameNumber<0){
      lastStart=course.newsAt;frameNumber=-1;subject=null;cameraX=course.x;cameraLead=0;
    }
    if(frame!==frameNumber){
      const elapsedFrames=frameNumber<0?12:frame-frameNumber;
      frameNumber=frame;
      const index=age<airCut?0:age<secondReport?1:age<studioReturn?2:3;
      cue=shots[index];
      const p=program;
      deskShot(p,0,onAir?54:width,age);
      if(onAir)skyShot(p,course,age,1-Math.exp(-elapsedFrames/3),reducedMotion);
    }
    const available=g.canvas.width-safe.left-safe.right-12;
    const w=Math.min(available,width,Math.max(112,Math.round(available*.36)));
    const h=Math.round(w*picture/width);
    const x=safe.left+6,y=g.canvas.height-safe.bottom-h-20;
    g.save();
    g.globalAlpha=Math.max(0,Math.min(1,age/.24,(duration-age)/.42));
    g.imageSmoothingEnabled=false;
    rect(g,x-1,y-1,w+2,h+15,'#152028');
    g.drawImage(program.canvas,x,y,w,h);
    // Set type on the final HUD grid. Shrinking a five-pixel glyph with
    // the studio picture drops entire strokes on portrait phones.
    rect(g,x,y+h,w,14,'#243946');
    rect(g,x,y+h,w,1,'#7d9296');
    rect(g,x,y+h,15,14,'#ad4035');
    letters(g,'8',x+5,y+h+4,'#fff5dc');
    letters(g,areaName.toUpperCase(),x+20,y+h+4,'#f7ead5');
    rect(g,x+w-29,y+h+1,29,13,'#172834');
    letters(g,'LIVE',x+w-26,y+h+4,'#f59a73');
    g.restore();
  }
  return {draw,duration,isAerial};
})();
