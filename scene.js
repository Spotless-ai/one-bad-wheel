/* Draw at native pixel resolution and cache the stationary landscape in tiles. */
const Scene = (() => {
  'use strict';
  const TILE = 192;
  const LATE_DISTRICT = 14400;
  const tiles = new Map();
  const tints = new Map();

  function ink(g, x, y, w, h, color) {
    if (w <= 0 || h <= 0) return;
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function mix(color, pigment, amount) {
    const key = color + pigment + amount;
    if (tints.has(key)) return tints.get(key);
    let result = '#';
    for (let i = 1; i <= 5; i += 2) {
      const a = parseInt(color.slice(i, i + 2), 16);
      const b = parseInt(pigment.slice(i, i + 2), 16);
      result += Math.round(a + (b - a) * amount).toString(16).padStart(2, '0');
    }
    tints.set(key, result);
    return result;
  }

  function hash(a, b = 0) {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return (n ^ (n >>> 16)) >>> 0;
  }

  function trace(g, x, y, endX, endY, color) {
    x = Math.round(x); y = Math.round(y);
    endX = Math.round(endX); endY = Math.round(endY);
    // A projected point outside the numeric grid has no reachable last pixel.
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) ||
        !Number.isSafeInteger(endX) || !Number.isSafeInteger(endY)) return;
    const dx = Math.abs(endX - x), dy = -Math.abs(endY - y);
    const sx = x < endX ? 1 : -1, sy = y < endY ? 1 : -1;
    let error = dx + dy;
    g.fillStyle = color;
    for (;;) {
      g.fillRect(x, y, 1, 1);
      if (x === endX && y === endY) break;
      const twice = error * 2;
      if (twice >= dy) { error += dy; x += sx; }
      if (twice <= dx) { error += dx; y += sy; }
    }
  }

  // Cut the corners in whole pixels to keep the sprites crisp.
  function bevel(g, x, y, w, h, radius, color) {
    ink(g, x + radius, y, w - 2 * radius, h, color);
    for (let i = 0; i < radius; i++) {
      ink(g, x + i, y + radius - i, 1, h - 2 * (radius - i), color);
      ink(g, x + w - i - 1, y + radius - i, 1, h - 2 * (radius - i), color);
    }
  }

  const letters = {
    A:'010101111101101', B:'110101110101110', C:'011100100100011',
    D:'110101101101110', E:'111100110100111', F:'111100110100100',
    G:'011100101101011', H:'101101111101101', I:'111010010010111',
    K:'101101110101101', L:'100100100100111', M:'101111111101101',
    N:'101111111111101', O:'010101101101010', P:'110101110100100',
    R:'110101110101101', S:'011100010001110', T:'111010010010010',
    U:'101101101101111', W:'101101111111101', X:'101101010101101',
    V:'101101101101010', Y:'101101010010010', J:'001001001101010',
    '0':'111101101101111', '1':'010110010010111', '2':'110001010100111',
    '3':'110001010001110', '4':'101101111001001', '5':'111100110001110',
    '8':'111101111101111','9':'111101111001110',
    '6':'011100111101111', '7':'111001010010010', "'":'010010000000000'
  };
  function label(g, text, x, y, color, size = 1) {
    for (let i = 0; i < text.length; i++) {
      const bits = letters[text[i]];
      if (!bits) continue;
      for (let k = 0; k < bits.length; k++) {
        if (bits[k] === '1') ink(g, x + (4 * i + k % 3) * size, y + Math.floor(k / 3) * size, size, size, color);
      }
    }
  }

  function beaconState(unit,time){
    if(!unit || unit.wreck || unit.lights===false)return 0;
    if(unit.federal){
      const beat=(time+(unit.encounterTime??0)*.3)%1;
      return beat<.2?1:beat>.48 && beat<.7?2:0;
    }
    if(!unit.lights)return 0;
    const beat=(time+(unit.unit===2 ? .37 : 0))%1.1;
    if(beat<.11 || beat>.18 && beat<.29)return 1;
    return beat>.55 && beat<.66 || beat>.74 && beat<.85?2:0;
  }
  // Camera centre expressed in the actor's coordinate system. This also
  // works when its parent is the tilted, lifted cart in the boss's fingers.
  // Project all raised edges with one lens, including props and actors drawn
  // in their own local coordinates. A longer lens keeps verticals more nearly
  // parallel at the outside of the frame. Ground pixels remain one to one.
  const lensHeight=405;
  function cameraFoot(height){return height*.60+164;}
  function spriteEye(g){
    const m=g.getTransform(),dx=g.canvas.width*.5-m.e,dy=cameraFoot(g.canvas.height)-m.f;
    const det=m.a*m.d-m.b*m.c;
    return [(dx*m.d-dy*m.c)/det,(dy*m.a-dx*m.b)/det];
  }
  function elevated(eye,x,y,z){
    const k=z/(lensHeight-z);
    return [x+(x-eye[0])*k,y+(y-eye[1])*k];
  }
  function surface(g,vertices,color){
    g.fillStyle=color;g.beginPath();
    vertices.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();
  }
  function vehicleLayer(){
    const canvas=document.createElement('canvas');
    canvas.width=36;canvas.height=60;
    const g=canvas.getContext('2d');
    g.translate(18,30);
    return g;
  }
  // Stamped sections are painted as whole-pixel trapezoids. Width can change
  // independently on either side, e.g. a reflection sweeping across glass.
  function panel(g,top,bottom,left,right,lowerLeft,lowerRight,color){
    for(let y=top;y<=bottom;y++){
      const t=bottom===top?0:(y-top)/(bottom-top);
      const x=Math.round(left+(lowerLeft-left)*t);
      ink(g,x,y,Math.round(right+(lowerRight-right)*t)-x+1,1,color);
    }
  }
  // Cowl and tailgate stay fixed. The glass spans the projected edge of the
  // roof and its seat on the body, even when a vehicle rotates through 180°.
  function glassPanel(g,top,bottom,w0,w1,night,x0,x1,rear=false){
    if(bottom<top)return;
    const edge=night?'#202d37':'#273b43',sky=night?'#627484':'#95aaad';
    const glass=night?'#425665':'#607d85',dark=night?'#2a3e4b':'#405c65';
    const depth=bottom-top;
    for(let y=top;y<=bottom;y++){
      const t=(y-top)/(depth || 1),x=x0+(x1-x0)*t,w=w0+(w1-w0)*t;
      const l=Math.round(x-w),r=Math.round(x+w);
      ink(g,l,y,r-l+1,1,edge);
      if(y===bottom || (y===top && depth>3))continue;
      const shade=rear?(t<.5?glass:dark):(t<.35?sky:glass);
      ink(g,l+1,y,r-l-1,1,shade);
      ink(g,r-3,y,3,1,night?'#334754':'#3f5860');
      if(depth>=4){
        const glint=Math.round(x+1-5*t);
        ink(g,glint-2,y,3,1,rear?glass:sky);
        if(!rear && t<.55)ink(g,l+2,y,2,1,night?'#778797':'#b5c4bf');
      }
    }
  }

  function glazing(g,shell,night,color,dx,dy){
    const {name,glass,roof,rear,deck}=shell;
    const van=name==='van',estate=name==='estate',coupe=name==='coupe',pickup=name==='pickup';
    const front=roof+dy,back=rear+dy;
    const fw=van?7:6,rw=coupe?5:van||estate?7:6;
    const upright=mix(color,'#d4cdb2',.32),shadow=mix(color,'#27343a',.42);
    const waist=van?9:8;
    for(const side of [-1,1]){
      // A-, B- and C-pillars meet the shoulder and roof rails. Only the
      // visible side widens. Far glass vanishes behind the upper shell.
      const edge=side*waist,lead=dx+side*fw,trail=dx+side*rw;
      const sill=side*(coupe?7:waist),lit=side<0;
      const pillar=lit?upright:shadow;
      const frontSeat=glass+2,tailSeat=van?deck-2:deck-1;
      const divider=roof+(coupe?5:6);
      const near=side*dx<0;
      const shade=night?'#253944':lit?'#516c74':'#314a55';
      const streak=night?'#455666':lit?'#82979c':'#536b73';
      for(let y=frontSeat;y<=tailSeat;y++){
        let inner;
        if(y<front)inner=edge+(lead-edge)*(y-glass)/(front-glass);
        else if(y<=back)inner=lead+(trail-lead)*(y-front)/(back-front);
        else inner=trail+(sill-trail)*(y-back)/(tailSeat-back);
        const outer=y>back?sill:edge;
        const ix=Math.round(inner);
        if(side*(outer-ix)<0)continue;
        const span=Math.abs(outer-ix)+1;
        const panelVan=van && y>divider;
        ink(g,Math.min(ix,outer),y,span,1,panelVan?(lit?color:shadow):shade);
        if(!panelVan && span>=3 && y>front && y<back){
          ink(g,outer-side,y,1,1,y===divider+2?shade:streak);
          if(near && y===front+1)ink(g,outer,y,1,1,streak);
        }
      }
      trace(g,side*8,glass+1,lead,front+1,pillar);
      trace(g,sill,tailSeat,trail,back-1,pillar);
      if(!coupe)trace(g,edge,divider,dx+side*(fw-1),divider+dy,van?pillar:'#2e3d42');
      if(estate)trace(g,edge,rear-4,trail,rear-4+dy,shadow);
      if(van)trace(g,edge,divider+2,edge,deck-4,pillar);
    }
    glassPanel(g,glass,front,8,fw,night,0,dx);
    if(van){
      panel(g,back,deck-1,dx-7,dx+7,-7,7,mix(color,'#28353a',.22));
      for(const x of [-6,1]){
        panel(g,back+1,deck-2,dx+x,dx+x+5,x,x+5,color);
        trace(g,dx+x,back+1,x,deck-1,upright);
      }
      trace(g,dx,back,0,deck-1,'#344348');
      ink(g,-4,deck-2,3,1,shadow);ink(g,-4,deck-2,1,1,upright);
    }else{
      glassPanel(g,back,deck-1,rw,coupe?7:6,night,dx,0,true);
      if((name==='hatch'||estate) && deck-back>3)trace(g,0,deck-2,4,deck-3,'#28393f');
    }
  }

  // Render one finished shell per pixel angle, so even rotated wrecks and
  // their emergency lights use the exact same sealed window outlines.
  function roofStamp(g,shell,paint,unit,dx,dy){
    const {name,roof,rear}=shell;
    const long=name==='van'||name==='estate',w=name==='coupe'?5:long?7:6;
    const nose=name==='van'?7:6;
    const base=unit===1?'#bdc2b6':paint;
    const shade=mix(base,'#283942',.32),light=mix(base,'#f3e9ce',.34);
    const highlight=mix(base,'#f2e6c8',.18);
    g.save();g.translate(dx,dy);
    panel(g,roof,rear-1,1-nose,nose-1,1-w,w-1,shade);
    panel(g,roof+1,rear-2,-nose,nose,-w,w,shade);
    panel(g,roof+1,rear-2,1-nose,nose-2,1-w,w-2,base);
    panel(g,roof+1,rear-3,1-nose,2-nose,1-w,1-w,highlight);
    // Curve the reflection around the top of the door opening. A broad
    // painted crown falls off into a narrow shadow along the rain gutter.
    panel(g,roof+1,rear-3,2-nose,0,2-w,3-w,mix(base,'#dce0d5',.105));
    panel(g,roof+2,rear-2,nose-2,nose-1,w-3,w-1,mix(base,'#293b45',.16));
    ink(g,2-nose,roof,2*nose-4,1,light);
    ink(g,1-nose,roof+1,1,Math.min(4,rear-roof-3),light);
    ink(g,3-w,rear-2,2*w-5,1,mix(base,'#737f78',.28));
    if(name==='hatch'||name==='estate'){
      ink(g,1-w,rear-1,2*w-1,1,shade);
      ink(g,-2,rear-1,5,1,'#8e5146');
      ink(g,-1,rear-1,3,1,'#bb735e');
    }
    if(name==='estate'){
      for(const x of [-5,5]){ink(g,x,roof+2,1,rear-roof-4,shade);ink(g,x,roof+2,1,2,'#acafa2');}
    }else if(name==='van'){
      for(const x of [-4,0,4]){
        ink(g,x,roof+3,1,rear-roof-7,highlight);
        ink(g,x+1,roof+4,1,rear-roof-8,mix(base,'#293941',.17));
      }
    }
    if(unit===1){
      bevel(g,-8,-4,17,4,1,'#344047');ink(g,-6,-4,12,1,'#8c9691');
      ink(g,-6,-3,4,2,'#895657');ink(g,3,-3,4,2,'#526a80');
      ink(g,-2,-3,5,1,'#a6aea8');
    }
    g.restore();
  }
  // A wheelbase stays on the road. The bonnet and belt line are a little
  // under half as high as the roof, revealing a sliver of sill or bumper.
  function waistOffset(n){return Math.sign(n)*Math.floor(Math.abs(n)*.49+.53);}
  function lowerShell(g,profile,color,dx,dy){
    const top=profile[0][0],bottom=profile.at(-1)[0];
    const low=mix(color,'#15232c',.68),rim=mix(color,'#334047',.48);
    for(let i=1;i<profile.length;i++){
      const [a,x]=profile[i-1],[b,y]=profile[i];
      panel(g,a,b,-x,x,-y,y,low);
    }
    if(dy){
      const visible=dy>0?top:bottom;
      const width=dy>0?profile[0][1]:profile.at(-1)[1];
      ink(g,1-width,visible,2*width-1,1,'#263036');
      if(Math.abs(dy)>1)ink(g,1-width,visible+Math.sign(dy),2*width-1,1,rim);
    }
    if(dx){
      const side=-Math.sign(dx);
      for(const y of [top+10,bottom-9])ink(g,side*10,y-2,1,5,'#212e33');
    }
    g.translate(dx,dy);
  }
  const federalProfile=[[-25,7],[-21,11],[-7,11],[-4,12],[22,12],[26,8]];
  const federalSprites=new Map();
  function federalSprite(night,command,dx,dy){
    const key=(Number(night)*2+Number(command))*50+(dy+3)*5+dx+2;
    if(federalSprites.has(key))return federalSprites.get(key);
    const g=vehicleLayer(),r=g;
    const trim='#202d32',side='#3a4748',body='#4e5a58';
    const bx=waistOffset(dx),by=waistOffset(dy);
    lowerShell(g,federalProfile,body,bx,by);
    dx-=bx;dy-=by;
    // The grille and mudguards sit lower than the bonnet and the split screen.
    bevel(g,-11,-25,23,26,4,trim);bevel(g,-11,-22,23,19,2,side);
    ink(g,-7,-25,15,2,'#39464b');ink(g,-7,-25,15,1,'#7f8880');
    panel(g,-23,-15,-7,6,-8,8,body);
    panel(g,-22,-16,-5,-1,-6,-3,'#718077');
    trace(g,-6,-21,-7,-16,'#a2a699');trace(g,4,-21,7,-16,'#313f43');
    ink(g,-4,-23,9,2,trim);ink(g,-3,-23,7,1,'#70817c');
    for(const x of [-9,6]){
      ink(g,x,-22,4,3,trim);ink(g,x+1,-22,2,2,'#c4c7b5');
      ink(g,x,-20,4,1,'#536368');
    }

    ink(g,-13,-10,3,3,side);ink(g,11,-10,2,3,trim);
    // Recessed crew doors and rear bumper remain under the projecting roof.
    bevel(g,-12,-7,25,33,3,trim);bevel(g,-11,-6,23,29,2,side);
    for(const x of [-11,10]){
      ink(g,x,-3,2,9,'#263b43');ink(g,x,0,2,1,'#687c7c');
      ink(g,x,8,2,7,body);ink(g,x,15,2,1,'#879287');
    }
    ink(g,-8,21,17,3,body);ink(g,0,20,1,5,trim);
    ink(g,-8,25,17,2,'#273436');ink(g,-7,25,15,1,'#818980');
    for(const x of [-10,8]){ink(g,x,21,2,4,'#8f4e47');ink(g,x,21,2,1,'#df9d74');}
    // A beveled shell casts a shadow across the door tops. Its broad planes
    // carry the light, leaving a quiet patch of paint around the service hatch.
    // The windshield divider and door frames meet the raised armored cap.
    panel(g,-12,3,-10,10,-10,10,side);
    for(const sign of [-1,1]){
      const sill=sign*11;
      trace(g,sign*9,-14,dx+sign*8,-6+dy,'#84908b');
      trace(g,sill,-6,dx+sign*9,-6+dy,'#a4a99b');
      panel(g,-4,3,sill-1,sill+1,dx+sign*9-1,dx+sign*9+1,'#30444b');
      trace(g,sill,4,dx+sign*9,4+dy,'#7b8881');
    }
    glassPanel(g,-15,-7+dy,8,7,night,0,dx);
    trace(g,0,-15,dx,-7+dy,'#273940');
    trace(g,dx,19+dy,0,24,'#263538');
    r.save();r.translate(dx,dy);
    bevel(r,-10,-7,21,29,3,'#29383c');
    panel(r,-7,-4,-7,7,-9,9,'#879083');
    panel(r,-5,18,-8,8,-8,8,body);
    panel(r,-4,16,-9,-6,-9,-7,'#718078');
    panel(r,-4,17,6,9,7,9,'#38494c');
    ink(r,-7,18,16,2,'#44534f');ink(r,-6,18,12,1,'#798377');
    if(command){
      bevel(r,-4,1,10,11,3,'#344447');bevel(r,-4,0,9,10,3,'#7e887c');
      bevel(r,-3,1,7,8,2,'#5b6962');ink(r,1,6,2,1,'#303e41');
      ink(r,-4,1,2,1,'#aab0a0');ink(r,-4,3,1,3,'#434f4d');
      ink(r,2,2,2,1,'#92998b');ink(r,-5,13,9,1,'#6e7b71');
    }else{
      bevel(r,-5,4,11,7,1,'#304045');
      for(const y of [4,6,8])ink(r,-4,y,9,1,'#76827b');
      ink(r,-6,-1,3,2,'#697970');trace(r,-5,-1,-4,-4,'#a6ab97');
    }
    ink(r,-7,-6,15,2,'#263438');
    ink(r,-6,-6,4,1,'#5c7783');ink(r,3,-6,4,1,'#5c7783');
    r.restore();
    federalSprites.set(key,g.canvas);
    return g.canvas;
  }

  function carShadow(g,x,y,angle,model,federal,light) {
    const night=light?.night||0,profile=shells[model].profile;
    const length=federal?50:profile.at(-1)[0]-profile[0][0];
    const half=federal?12:10,rise=federal?1.55:model===4?1.32:1;
    // Offset the sunlit silhouette in world space. The close contact shadow
    // follows the tires, even when the body turns across the light.
    function cast(dx,dy,span,depth,opacity){
      g.save();
      g.translate(Math.round(x+dx),Math.round(y+dy));
      g.rotate(angle);g.globalAlpha*=opacity;
      bevel(g,-span,-Math.floor(depth/2),2*span+1,depth,4,'#14232b');
      g.restore();
    }
    if(night<.96)cast((light?.dx??6)*rise,(light?.dy??4)*rise,half-1,length-3,.43*(1-night));
    cast(1,1,half+1,length,.45-night*.26);
  }

  // All six shells fit the three existing vehicle footprints. Each profile lists
  // the half-width at the bumper, fender, doors and rear quarter in local pixels.
  const shells=[
    {name:'sedan', profile:[[-22,5],[-20,8],[-16,10],[-8,10],[0,10],[11,10],[18,9],[21,5]],glass:-11,roof:-4,rear:7,deck:13},
    {name:'hatch', profile:[[-20,4],[-18,7],[-13,9],[-7,10],[6,10],[15,9],[18,7],[19,5]],glass:-13,roof:-6,rear:8,deck:15},
    {name:'estate',profile:[[-22,7],[-19,9],[-15,10],[12,10],[20,10],[23,7]],glass:-12,roof:-5,rear:13,deck:20},
    {name:'coupe', profile:[[-22,3],[-19,7],[-14,10],[-8,10],[0,9],[8,10],[15,10],[19,8],[21,4]],glass:-8,roof:-1,rear:5,deck:15},
    {name:'van',   profile:[[-22,6],[-19,9],[-14,10],[-8,10],[15,10],[18,9],[20,7]],glass:-16,roof:-10,rear:13,deck:17},
    {name:'pickup',profile:[[-22,7],[-20,10],[-9,10],[-6,9],[1,9],[4,10],[19,10],[23,8]],glass:-12,roof:-6,rear:2,deck:5}
  ];
  const tallLenses=model=>model===1 || model===2 || model===4;
  const trafficSprites=new Map();
  function vehicleModel(v,index) {
    if(v.incident?.kind==='diner')return 0;
    if(v.incident?.kind==='recovery')return v.towed?0:5;
    if(['cooler','spray','beachball','linecrew'].includes(v.incident?.kind))return 5;
    if(v.incident?.kind==='slingshot')return v===v.incident.car?3:2;
    if(v.incident?.kind==='sweeper')return 4;
    if(v.incident?.kind==='lunch' || v.incident?.kind==='spill' || v.incident?.kind==='float' || v.incident?.kind==='works' || v.incident?.kind==='skiff')return 5;
    if(v.incident?.kind==='pass' && !v.delivery)return 3;
    if(v.incident?.kind==='wrongExit' || v.incident?.kind==='mattress')return 2;
    if(v.incident?.kind==='hat')return 3;
    if(v.taxi)return 0;
    if(v.delivery)return 4;
    if(v.visitor)return v.visitor.shell;
    if(v.medic)return 4;
    if(v.rescue)return 5;
    if(v.rack)return v.rack==='kayak'?2:4;
    if(v.unit)return 0;
    const base=v.model??index%3;
    if(!v.id)return base;
    // A city's queue positions repeat at every light. Include the junction
    // so the same two bodies don't lead traffic at every intersection.
    const style=v.junction!==undefined?hash(v.junction,v.line):
      hash(v.id.charCodeAt(v.id.length-1),v.id.charCodeAt(v.id.length-2));
    return base+3*((style>>>8)&1);
  }
  function trafficSprite(model,color,night,unit,dx,dy){
    const key=model+color+Number(night)+unit+':'+dx+','+dy;
    if(trafficSprites.has(key))return trafficSprites.get(key);
    const g=vehicleLayer();
    const {name,profile,glass,deck}=shells[model];
    const bx=waistOffset(dx),by=waistOffset(dy);
    lowerShell(g,profile,color,bx,by);
    dx-=bx;dy-=by;
    const end=profile.at(-1)[0],trim=mix(color,'#27343a',.46),edge=mix(color,'#d6c9a5',.40);
    const paintLight=mix(color,'#d4cbb8',.17),paintShade=mix(color,'#28353a',.19);
    const black='#303c40';
    let section=1;
    for(let row=profile[0][0];row<=end;row++){
      while(row>profile[section][0])section++;
      const [y0,w0]=profile[section-1],[y1,w1]=profile[section];
      const w=Math.round(w0+(w1-w0)*(row-y0)/(y1-y0));
      // The rubber sits inside the arch. The sill under the near edge is the
      // only underbody line visible from an overhead camera.
      ink(g,-w,row,w*2+1,1,trim);
      if(row===end||row===profile[0][0])continue;
      ink(g,1-w,row,w*2-2,1,color);ink(g,1-w,row,1,1,paintLight);
      ink(g,w-2,row,2,1,paintShade);
    }
    const wideNose=name==='pickup'||name==='van';
    const bonnetLight=mix(color,'#e8dbc0',.24);
    panel(g,-18,glass-1,-5,-2,-7,-4,bonnetLight);
    panel(g,-18,glass-1,3,4,4,7,paintShade);
    if(name==='coupe')panel(g,-18,-10,-2,3,-4,4,paintLight);
    const lampY=wideNose?-19:-18;
    // A hood has a crown and two shoulder planes. Leave narrow, connected
    // highlights on those planes and keep the centre in the paint colour.
    for(let row=lampY+2;row<glass;row++){
      const spread=Math.min(6,4+Math.floor((row-lampY)/4));
      ink(g,-spread-1,row,2,1,paintLight);
      ink(g,spread,row,2,1,paintShade);
    }
    for(const side of [-1,1]){
      const x=side<0?-8:5, lens=night?'#f4e5b7':'#d8dcce';
      if(name==='coupe' || name==='hatch'){
        // Swept headlamps wrap around the curved front quarter.
        ink(g,side*6,lampY,2,1,lens);
        ink(g,side<0?-8:7,lampY+1,2,1,lens);
        ink(g,side<0?-9:8,lampY+2,2,2,'#b3997c');
      }else{
        ink(g,x,lampY,4,2,'#83918c');ink(g,x,lampY,wideNose?4:3,1,lens);
        if(wideNose)ink(g,x+1,lampY,1,2,'#697776');
      }
      trace(g,side*7,glass-2,side*5,lampY+3,side<0?edge:trim);
      ink(g,side<0?-12:9,glass+6,3,2,trim);ink(g,side<0?-11:9,glass+6,2,1,paintLight);
      // Pressed shoulder and recess for the door handle.
      if(name!=='van'){
        ink(g,side*9,glass+8,1,4,side<0?edge:trim);
        ink(g,side*9,glass+12,1,2,trim);
      }
    }
    if(wideNose || unit){
      ink(g,-5,-21,11,2,black);ink(g,-4,-21,9,1,'#969c93');
      ink(g,-2,-20,4,1,'#6d7c7f');
    }else if(name!=='hatch'){
      ink(g,-3,-20,7,1,black);ink(g,-2,-20,2,1,'#88938f');
    }
    if(name==='pickup'){
      bevel(g,-8,deck,17,end-deck-2,1,trim);
      ink(g,-6,deck+2,13,end-deck-6,'#465354');
      for(let x=-5;x<=5;x+=2)ink(g,x,deck+3,1,end-deck-8,'#596561');
      for(const x of [-7,5])bevel(g,x,deck+7,3,5,1,trim);
      ink(g,-7,end-2,15,1,edge);
    }else if(name==='van'){
      ink(g,0,deck,1,end-deck-1,trim);
    }else{
      if(name==='coupe')ink(g,-6,deck+1,13,1,edge);
      if(name==='sedan'||name==='coupe'){
        trace(g,-7,deck,-5,deck+2,trim);trace(g,7,deck,5,deck+2,trim);
        ink(g,-4,deck+2,9,1,paintLight);
      }
    }
    const tallLights=tallLenses(model);
    const lampW=tallLights?2:4,lampH=tallLights?4:2;
    for(const side of [-1,1]){
      const x=side<0?-8:9-lampW;
      ink(g,x,end-5,lampW,lampH,'#793e40');
      ink(g,x,end-5,lampW,1,'#aa5c51');
      ink(g,x+(side<0?lampW-1:0),end-4,1,1,'#b69271');
    }
    ink(g,-2,end-3,5,1,'#b5b5a2');ink(g,-5,end-1,11,1,trim);
    if(unit===1){
      // Enamel doors, smoked rear glass and a steel push bar distinguish the
      // patrol car even with its lights off on the highway shoulder.
      for(const side of [-1,1]){
        const door=side<0?-10:8;
        ink(g,door,-3,3,11,'#bec3b9');ink(g,door,4,3,1,'#767e79');
        ink(g,side*9,-1,1,2,'#8f805d');
        ink(g,side*5,-22,2,5,black);ink(g,side*5,-21,1,3,'#8c9998');
      }
      ink(g,-6,-22,13,1,'#344146');ink(g,-4,14,9,2,paintShade);
      ink(g,3,16,2,1,trim);
      trace(g,4,16,6,12,'#778582');
    }else if(unit===2){
      // The second cruiser carries its flashers inside the glass, with a
      // narrow whip on the trunk and a pair of lamps behind the grille.

      ink(g,5,16,2,1,trim);trace(g,6,16,8,10,'#81918f');
      ink(g,-6,-21,2,1,'#aeaba1');ink(g,5,-21,2,1,'#aeaba1');
    }
    glazing(g,shells[model],night,color,dx,dy);
    if(unit===2){
      ink(g,-6,-12,5,2,'#394750');ink(g,2,-12,5,2,'#35414b');
      ink(g,-5,11,4,1,'#744e50');ink(g,3,11,4,1,'#526776');
    }
    roofStamp(g,shells[model],color,unit,dx,dy);
    if(trafficSprites.size>=288)trafficSprites.delete(trafficSprites.keys().next().value);
    trafficSprites.set(key,g.canvas);
    return g.canvas;
  }

  // Crossbars are fixed to the roof rails and share the roof's parallax.
  // Small salt stains, tie-downs and asymmetric fins read at road speed.
  function beachRack(g,rack,dx,dy){
    const kayak=rack.rack==='kayak';
    const tone=['#ba7846','#a45441','#518a83','#c1a269'][rack.livery];
    const edge=mix(tone,'#fff1c2',.42),deep=mix(tone,'#213641',.44);
    g.save();g.translate(dx,dy);
    for(const y of [-4,7]){
      ink(g,-8,y,17,2,'#243238');ink(g,-7,y,14,1,'#839296');
    }
    if(kayak){
      for(let y=-14;y<=16;y++){
        const w=Math.round(1+3*(1-((y-1)/15)**2));
        ink(g,1-w,y+2,2*w+1,1,'#1c2a3590');
        ink(g,-w,y,2*w+1,1,deep);
        ink(g,1-w,y,w*2-1,1,tone);
        ink(g,1-w,y,1,1,edge);
      }
      bevel(g,-3,-3,7,10,2,deep);
      bevel(g,-2,-2,5,8,1,'#2d4143');
      ink(g,-1,2,3,2,'#586667');ink(g,-1,4,3,1,'#888577');
      ink(g,-1,-10,3,2,deep);
      for(const y of [-8,10,13])ink(g,-1,y,3,1,deep);
    }else{
      for(const s of [-1,1]){
        const x=s*3,paint=s<0?'#dfd3ad':edge;
        const base=s<0?'#938d72':tone,end=s<0?12:14;
        for(let i=-12;i<=end;i++){
          const w=i< -10?0:i< -8||i>end-2?1:2;
          ink(g,x-w+1,i+2,w*2+1,1,'#14202c93');
          ink(g,x-w,i,2*w+1,1,base);
          ink(g,x-w,i,2*w,1,paint);
        }
        ink(g,x-2,-8,1,13,'#e7dbb5');ink(g,x,0,1,10,base);
        ink(g,x-s,end-3,2,3,'#364a50');ink(g,x-s,end-3,1,2,'#879992');
        ink(g,x-2,-7,4,1,tone);
      }
    }
    for(const y of [-4,7]){
      ink(g,kayak?-5:-6,y,kayak?11:13,1,'#3d4649');
      ink(g,-5,y,2,1,'#a9aaa2');
    }
    g.restore();
  }
  // Low cloud shadows, reflected light and spray are separate from the
  // drops. The last sunlit stretch of wet bitumen has no falling rain.
  function wetRoad(g,c,left,far,width,height,w,clock){
    if(!w || w.wet<.01)return;
    g.save();
    // Sky light catches wet pavement. Sample the road
    // limits at each glint, including the curved lanes of an off-ramp.
    for(let i=Math.floor((far-height)/7);i<=Math.floor(far/7);i++){
      const n=hash(i,c.seed),wy=i*7+n%7,py=far-wy;
      const paths=c.roads(wy);
      if(wy>0 && wy<c.exitStart){
        const x=52+(n>>>10)%63;
        g.globalAlpha=w.wet*(.036+.03*Math.sin(wy*.06));
        ink(g,x-left,py,5+n%19,1,'#acbec2');
      }
      for(const road of paths){
        if(road.left>left+width || road.right<left || !road.lanes.length)continue;
        const phase=Math.sin(wy*.031+road.left*.07)+.64*Math.sin(wy*.014);
        const glow=(.25+.75*eased((phase+.93)/2))*(1+w.sun*.6);
        const lane=road.lanes[(n>>>7)%road.lanes.length];
        const x=Math.round(lane.x+(n>>>13)%20-10);
        const length=5+(n>>>8)%17;
        if(x<road.left+4 || x+length>road.right-3)continue;
        g.globalAlpha=w.wet*glow*.085;
        ink(g,x-left,py,length,1,'#aec6cd');
        if(n%3===1)ink(g,x-left+3,py+2,length*.55,1,'#e3d2ac');
      }
    }
    g.restore();
  }
  function tyreSpray(g,v,x,y,angle,weather,time,cart=false){
    if(!weather || weather.wet<.02 || v.wreck || v.disabled || v.phase==='parked')return;
    const speed=Math.abs(v.vy??v.speed??0);
    if(speed<12)return;
    const bike=v.club==='bike',spread=bike?1:cart?5:8;
    const rear=bike?13:cart?10:v.federal?23:18;
    const strength=weather.wet*Math.min(1,speed/98)*(cart?.58:1);
    g.save();g.translate(Math.round(x),Math.round(y));g.rotate(angle+(v.facing==='down'?Math.PI:0));
    for(const side of [-1,1]){
      // Light caught in the water at the contact patch. All spray
      // stays behind the tyres even while the car is changing lanes.
      const sx=side*spread;
      if(!bike && !cart){
        for(let j=0;j<8;j++){
          const shimmer=Math.sin(.42*y+j*3.1+time*4);
          g.globalAlpha=strength*(1-j/8)*(.15+.05*shimmer);
          ink(g,sx-3,-23-j*2,6-j*.5,1,'#ffefbc');
        }
      }
      const mist=cart?10:bike?12:19;
      for(let i=0;i<13;i++){
        const u=(time*(3.6+(i%3)*.42)+i*.39+side*.07+23)%1;
        const px=sx+side*u*((i*7)%11-2);
        g.globalAlpha=strength*(1-u)*(.21+i%3*.045);
        ink(g,px,rear+u*mist,1+(i%3===1?1:0),i%3?1:2,'#cae1df');
      }
    }
    g.restore();
  }
  // A wet road picks up two broken, narrow streaks. Keep them on the
  // pavement, aligned with the actual bumper even on turns and at a stop.
  function wetTailLights(g,v,x,y,angle,model,wet,night,braking,time){
    if(!(wet>.04) || v.wreck || v.disabled || v.boat || v.club==='bike' || v.phase==='parked' ||
       !braking && !v.vy && !v.speed)return;
    const distance=v.federal?26:shells[model].profile.at(-1)[0];
    const span=v.federal?9:tallLenses(model)?7:6;
    const strength=wet*(braking?.245:.048)*(1+.32*night);
    const length=braking?6+Math.round(wet*5):6;
    g.save();g.translate(Math.round(x),Math.round(y));g.rotate(angle+(v.facing==='down'?Math.PI:0));
    for(const s of [-1,1]){
      const phase=s*3.7+time*4;
      for(let i=0;i<length;i++){
        const ripple=Math.sin(phase+i*2.35);
        const power=strength*(1-i/length)**1.45*(.76+.24*ripple);
        if(power<.025 || i>2 && ripple<-.66)continue;
        const sx=s*span+Math.round(.58*Math.cos(i*1.9+phase)),sy=distance+i;
        g.globalAlpha=power*.32;
        ink(g,sx-2,sy,5,1,'#9a3938');
        g.globalAlpha=power;
        ink(g,sx-1,sy,i<3?3:2,1,i<3?'#de4e3e':'#b03e36');
      }
    }
    g.restore();
  }
  function sky(g,c,left,far,width,height,w,time,night,quiet){
    if(!w || c.legacy || c.lake && c.distance>=c.desertStart && c.distance<c.lake.out)return;
    g.save();
    // Soft pockets of sun travel across both levels of the road.
    const interval=1690,drift=time*5.4;
    const shadeStrength=(.11+.075*w.cloud)*(1-night)*eased(c.distance/900)*
      (c.lake?Math.max(eased((c.desertStart-c.distance)/2300),eased((c.distance-c.lake.out)/940)):1);
    for(let n=Math.floor((far-height-drift-650)/interval);n<=Math.ceil((far-drift+650)/interval);n++){
      const k=hash(n,c.seed),cy=far-(n*interval+k%888+drift);
      if(k%4===2 || cy< -620 || cy>height+620)continue;
      const x=(k>>>13)%420-250-left+35*Math.sin(n+time*.12);
      const shade=g.createRadialGradient(x,cy,34,x,cy,334+(k>>>7)%177);
      shade.addColorStop(0,'#172e42');shade.addColorStop(.54,'#162c3ed0');shade.addColorStop(1,'#192c3c00');
      g.globalAlpha=shadeStrength;
      g.fillStyle=shade;g.fillRect(0,0,width,height);
    }
    if(w.cloud>.002){
      g.globalAlpha=w.cloud*(.195-.11*night);
      ink(g,0,0,width,height,'#142942');
    }
    if(w.sun>.005 || w.warm>.005){
      const glow=g.createLinearGradient(0,0,width,height*.37);
      glow.addColorStop(0,'#ffda8f');glow.addColorStop(1,'#ecbb6400');
      g.globalAlpha=(.138*w.sun+.17*w.warm)*(1-night);
      g.fillStyle=glow;g.fillRect(0,0,width,height);
    }
    if(w.mist>.003){
      // Ground-hugging mist, broken up horizontally so the headlights
      // remain legible and a bank never fills the whole screen.
      g.save();
      g.scale(1,.39);
      const base=Math.floor(far/117);
      for(let k=base-Math.ceil(height/117)-2;k<=base+2;k++){
        const h=hash(k,c.seed^2774),y=(far-k*117-h%68)/.39;
        const x=(h>>>7)%650-402-left+57*Math.sin(time*.17+k);
        const r=224+(h>>>16)%203;
        if(x+r<0 || x-r>width)continue;
        const fog=g.createRadialGradient(x,y,0,x,y,r);
        fog.addColorStop(0,night>.5?'#93a2b6':'#cfdfda');
        fog.addColorStop(1,'#c3d3d300');
        g.globalAlpha=w.mist*.215;
        g.fillStyle=fog;g.fillRect(x-r,y-r,2*r,2*r);
      }
      g.restore();
    }
    // A drop has an individual speed and lifetime. Its last few frames
    // break into little ripples at a fixed point on the ground.
    if(w.rain>.01){
      const amount=w.rain*(quiet?.48:1);
      const gust=w.wind*(1+.13*Math.sin(time*2.2));
      for(let i=0;i<Math.ceil(width*height/810);i++){
        const key=hash(i+437,c.seed);
        const timer=time*(2.18+key%75*.017)+(key>>>8)%577*.01;
        const step=Math.floor(timer),p=timer-step,h=hash(key,step);
        const length=4+(key>>>10)%6;
        const x=((h%8192-left)%(width+50)+width+50)%(width+50)-25;
        const y=(((h>>>14)%8192+far)%(height+172))-23;
        if(x< -14 || x>width+28)continue;
        const visible=amount*(.44+(h>>>6)%51*.01);
        if(p<.82){
          const walk=.82-p;
          const x0=x-walk*gust*34,y0=y-walk*136;
          if(y0>height+12)continue;
          g.globalAlpha=visible*(.19+.15*(key%3===1))*eased(p*7);
          trace(g,x0,y0,x0-gust*length*.28,y0-length,'#b7d1da');
        }else if(y>=0 && y<height){
          const ripple=(p-.82)/.18;
          g.globalAlpha=visible*(1-ripple)*.47;
          ink(g,x-3*ripple,y,1,1,'#c9dbd8');
          ink(g,x+3*ripple,y,1,1,'#d4ddd7');
        }
      }
    }
    g.restore();
  }
  function serviceBody(g,x,y,t){
    // Ribbed cabinet doors, hose coil and a low amber bar behind the cab.
    for(const side of [-1,1]){
      const u=side<0?-9:5;
      ink(g,u,6,5,14,'#495453');
      ink(g,u,6,4,13,'#b9b7a4');
      for(const row of [7,13]){
        ink(g,u,row,4,1,'#e3dcc3');
        ink(g,u+1,row+2,2,1,'#646d66');
        ink(g,u,row+4,4,1,'#767c74');
      }
    }
    ink(g,-4,7,9,12,'#414c50');
    bevel(g,-3,9,7,7,2,'#1e2d32');
    bevel(g,-2,10,5,5,1,'#ac6745');ink(g,-1,11,3,3,'#534d42');
    ink(g,-3,17,7,1,'#849290');
    ink(g,x-8,y+1,17,4,'#2d363a');ink(g,x-6,y+2,13,1,'#8b8c79');
    for(const s of [-1,1]){
      const u=x+(s<0?-7:3);
      const lit=(Math.floor(t*8)+Number(s<0)*4)%8;
      ink(g,u,y+2,5,2,'#aa642c');
      if(lit===0||lit===2){
        bevel(g,u-3,y-1,11,8,3,'#ffab4248');
        ink(g,u,y+2,5,2,'#ffad43');ink(g,u+1,y+2,3,1,'#fff5b5');
      }
    }
  }
  function rescuePulse(t){
    const beat=Math.floor(t*12)%10;
    return beat===0 || beat===2?-1:beat===5 || beat===7?1:0;
  }
  // A short-wheelbase rescue engine. Two folded lengths of hose sit
  // below the alloy rails. The cab and rear deck have separate heights.
  function rescueRoof(g,x,y,time,live){
    const flash=live?rescuePulse(time):0;
    g.save();g.translate(x,y);
    bevel(g,-10,-9,21,27,2,'#70342f');
    bevel(g,-10,-10,20,26,2,'#a13d34');
    bevel(g,-9,-10,18,10,1,'#c3bfac');
    ink(g,-8,-9,16,7,'#ded9c4');
    ink(g,-8,-7,16,1,'#a7493e');
    ink(g,-7,-1,14,1,'#68302b');
    ink(g,-8,1,16,14,'#633b32');
    for(const side of [-1,1]){
      const rail=side<0?-9:7;
      ink(g,rail,0,2,15,'#a19e91');
      ink(g,rail,0,1,15,'#d9cdb6');
      for(const v of [1,7,13])ink(g,rail,v,2,1,'#686761');
      const bar=side<0?-8:2;
      for(const v of [-10,15]){
        ink(g,bar-1,v,8,3,'#653c38');
        ink(g,bar,v,6,2,'#be4a37');
        if(flash===side){
          ink(g,bar,v,6,2,'#f57650');ink(g,bar+1,v,4,1,'#fff1c4');
          ink(g,bar,v-1,6,1,'#ff9b704b');
        }
      }
    }
    for(const v of [2,5,8,11]){
      ink(g,1,v,6,2,'#a87c4c');ink(g,1,v,5,1,'#d2ae72');
    }
    ink(g,3,1,1,13,'#533f35');
    ink(g,-7,-3,7,18,'#343f40');
    for(let i=-2;i<15;i+=3)ink(g,-6,i,5,1,'#a3a799');
    for(const rail of [-7,-2]){
      ink(g,rail,-4,2,18,'#8e958f');ink(g,rail,-4,1,18,'#d7d8c4');
    }
    for(const i of [-3,11])ink(g,-7,i,7,1,'#725247');
    ink(g,-1,-6,3,3,'#505b59');ink(g,-1,-6,2,2,'#cec7a9');
    g.restore();
  }
  function paramedicRoof(g,x,y,time,live){
    // A raised box behind the cab. The ribbed air unit, sealed roof hatch
    // and thin vermilion waist stripe leave the windscreen exposed.
    bevel(g,x-10,y-9,21,27,2,'#545b56');
    bevel(g,x-10,y-10,20,26,2,'#aaa996');
    bevel(g,x-9,y-10,18,25,1,'#d8d4bc');
    ink(g,x-8,y-9,15,1,'#eeead6');
    for(const s of [-1,1]){
      ink(g,x+s*9,y-6,1,20,'#ab473b');
      ink(g,x+s*8,y-4,1,14,s<0?'#e8e6d4':'#c1bfaa');
      const u=x+(s<0?-8:3);
      const tick=(Math.floor(time*10)+(s<0?4:0))%8;
      for(const v of [y-10,y+13]){
        const lit=live && (tick===0||tick===2);
        ink(g,u-1,v,7,3,'#88443a');
        ink(g,u,v,5,2,'#ba5042');
        if(lit){
          bevel(g,u-4,v-3,13,9,4,'#f67a5445');
          ink(g,u,v,5,2,'#f98556');ink(g,u+1,v,3,1,'#fff0c8');
        }
      }
    }
    bevel(g,x-5,y-4,11,8,1,'#93988d');
    bevel(g,x-5,y-5,10,8,1,'#e5dec6');
    for(const dy of [-4,-2,0])ink(g,x-3,y+dy,6,1,'#7b847e');
    ink(g,x-3,y+6,6,5,'#9c9e90');ink(g,x-3,y+6,5,4,'#eae5cd');
    ink(g,x-1,y+6,1,3,'#bebfac');
    ink(g,x-3,y+16,6,1,'#515959');
  }
  // A shallow-water skiff on a galvanized single-axle bunk trailer.
  // The eye of the trailer follows the hitch through both yaw and impact.
  function towBoat(g,v,x,y,a,hit,left,far,settled){
    const truck=v.incident.car,t=settled?.poses.get(truck)||truck;
    const tx=t.x-left-23*Math.sin(t.angle),ty=far-t.y+23*Math.cos(t.angle);
    if(Math.hypot(x-tx,y-ty)<37){
      trace(g,x,y,tx,ty,'#303b40');trace(g,x+1,y,tx+1,ty,'#959e96');
      ink(g,tx-1,ty-1,3,3,'#394449');ink(g,tx,ty-1,2,1,'#a7aea3');
    }
    g.save();g.translate(Math.round(x),Math.round(y));g.rotate(a);
    const eye=spriteEye(g),[dx,dy]=elevated(eye,0,0,6);
    const crush=hit?hit.force*hit.compression:0;
    const cream='#d1cdb7',shade='#898e85',trim=v.color;
    for(const s of [-1,1]){
      const u=s*10;
      trace(g,0,-26,7*s,-7,'#343d41');trace(g,0,-25,7*s,-6,'#89918d');
      bevel(g,u-1,1,3,10,1,'#172328');ink(g,u-1,2,3,8,'#555f61');
      ink(g,u-1,2,2,7,'#89918c');ink(g,u-1,2,2,1,'#acb3ad');
      ink(g,7*s,8,1,13,'#7a8888');
    }
    ink(g,-10,19,21,2,'#333f43');ink(g,-9,19,19,1,'#9ca6a0');
    for(const u of [-10,7]){
      ink(g,u,18,4,3,'#443735');ink(g,u,19,3,2,'#9d4a3e');ink(g,u,19,2,1,'#e16d4e');
    }
    g.translate(Math.round(dx),Math.round(dy));
    // Curved gunwales narrow toward the bow. Crush only the edge hit.
    for(let i=-22;i<=17;i++){
      const k=(i+22)/39,b=Math.min(9,1+Math.round(8*Math.sin(1.57*Math.min(1,k*2.16))));
      const dent=hit?Math.round(3*crush*Math.max(0,1-Math.abs(i-hit.y)/9)):0;
      const l=-b+(hit?.x<0?dent:0),w=2*b+1-dent;
      ink(g,l-1,i,w+2,1,'#26383c');ink(g,l,i,w,1,shade);
      ink(g,l,i,w-1,1,cream);ink(g,l+1,i,1,1,'#e2dcc6');
      if(i>=-16 && i<16)ink(g,l+2,i,w-4,1,trim);
      if(i>=-9 && i<15)ink(g,l+3,i,w-6,1,'#485d60');
      if(i>=-8 && i<14)ink(g,l+4,i,w-7,1,'#949f94');
    }
    ink(g,-1,-21,2,4,'#7c827b');
    trace(g,-5,-12,5,-12,'#a7beb6');ink(g,-3,-14,6,1,'#395460');
    for(const b of [-6,10]){
      ink(g,-6,b+2,13,3,'#54656a');ink(g,-6,b,13,3,'#d0c3a6');
      ink(g,-5,b,11,1,'#e3d8bd');
    }
    // Tinted windscreen and wheel on the offset center console.
    bevel(g,0,-1,6,8,1,'#495758');ink(g,0,-2,5,7,'#dad6bf');
    ink(g,0,-2,5,3,'#344f58');ink(g,1,-2,3,1,'#87abae');
    ink(g,1,3,3,2,'#465458');ink(g,-6,2,3,6,'#7c5841');ink(g,-6,2,2,5,'#b58652');
    for(const cy of [-8,13]){
      ink(g,-9,cy+1,19,1,'#2b3435');ink(g,-9,cy,19,1,'#806848');ink(g,5,cy,2,1,'#c7b797');
    }
    const rear=17-Math.round((hit?.y>12?crush:0)*4);
    bevel(g,-3,rear,7,8,2,'#243034');ink(g,-2,rear+1,5,4,'#435158');
    ink(g,-1,rear+1,3,1,'#76878a');ink(g,-2,rear+4,5,1,'#794b43');
    g.restore();
  }
  let wreckSkin,foldedSkin;
  function stopLenses(g,bx,y,tall,federal=false){
    // The red diffuser and a single brighter facet fit inside the housing.
    const w=tall?2:4,h=tall?4:2;
    for(const side of [-1,1]){
      const x=bx+(federal?(side<0?-10:8):(side<0?-8:9-w));
      ink(g,x,y,w,h,'#a62e30');
      ink(g,x,y,w,tall?3:1,'#db4135');
      ink(g,x+(side<0?w-1:0),y+(tall?1:0),1,1,'#ed6852');
    }
  }
  // A complete out-and-back stroke has a short pause at the cowl.
  // Rain changes the pause between strokes. Integrate the weather ramp
  // so a shower easing off never makes a blade run backwards.
  function wipeGlass(g,shell,dx,dy,v,time,w,night){
    const depth=shell.roof+dy-shell.glass;
    if(depth<4 || !v?.id || v.unit || v.medic || v.disabled || v.visitor || v.wreck ||
       v.rack || v.incident || v.towed || !(v.speed || v.junction!=null || v.moving))return;
    const f=w.front;
    const t=Math.max(0,time-f.start),tail=Math.max(0,time-f.stop+3.6);
    const integral=u=>u<1?u*u*u*(1-u*.5):u-.5;
    const water=f.rain*(3.3*integral(t/3.3)-3.6*integral(tail/3.6));
    const key=hash(v.id.charCodeAt(v.id.length-1),f.key^Math.round(v.encounterY??v.junction??v.startY));
    const rate=.24+.075*((key>>>8)%3);
    const phase=(rate*t+.75*water+(key%541)/541)%1;
    const u=phase/(.72*(rate+.75*w.rain));
    if(u>=1)return;
    const swing=Math.sin(Math.PI*u)**2;
    const angle=swing*1.59;
    const rise=Math.round(Math.sin(angle)*(depth-3));
    const tip=4.9*Math.cos(angle)+dx*(1+rise)/depth;
    const base=shell.glass+1;
    g.save();
    g.globalAlpha*=Math.min(.64,w.rain*2.8)*Math.min(1,4*swing);
    for(const pivot of [-4,1]){
      trace(g,pivot,base,pivot+tip,base+rise,night?'#15232d':'#22353c');
    }
    if(u>.15 && u<.37){
      g.globalAlpha*=.65*Math.sin((u-.15)/.22*Math.PI);
      ink(g,tip,base+rise,1,1,night?'#9dadb9':'#e4eee5');
    }
    g.restore();
  }
  function vehicleSkin(g,color,model,patrol,beacons,signal,braking,light,offsetX,offsetY,rack,time,weather){
    const night=(light?.night??0)>.48;
    const sprite=patrol?.federal?
      federalSprite(night,patrol.id?.startsWith('pursuit-van-')?patrol.unit===4:patrol.lane%2===0,offsetX,offsetY):
      trafficSprite(model,color,night,patrol?.unit??0,offsetX,offsetY);
    g.drawImage(sprite,-18,-30);
    if(weather?.rain>.035 && weather.front)
      wipeGlass(g,shells[model],offsetX,offsetY,rack,time,weather,night);
    if(rack?.taxi){
      // A small enamel checker strip and a raised, backlit roof lamp.
      for(const side of [-1,1]){
        const x=side*8+waistOffset(offsetX);
        for(let y=-5;y<9;y+=2){
          ink(g,x-1,y,2,2,'#714825');
          ink(g,x-1+((y+5)/2%2),y,1,2,'#d2b069');
        }
      }
      const x=offsetX,y=offsetY;
      bevel(g,x-5,y,11,5,1,'#674934');
      bevel(g,x-5,y-2,10,5,1,'#393f3d');
      ink(g,x-4,y-2,8,3,rack.wreck?'#b39d6d':'#f3de9a');
      ink(g,x-4,y-2,8,1,'#e7c982');
      for(const u of [-3,-1,1,2])ink(g,x+u,y,1,1,'#695c49');
      if(night && !rack.wreck)bevel(g,x-6,y-3,12,6,2,'#ffd56d26');
    }
    if(rack?.delivery){
      const x=offsetX,y=offsetY;
      // Insulated roof with a raised condenser, slotted cover and a
      // pair of narrow door catches below the rain gutter.
      bevel(g,x-8,y-8,16,22,2,mix(color,'#e9ddc5',.24));
      for(const u of [-5,-2,2,5])ink(g,x+u,y+2,1,9,mix(color,'#4a5958',.23));
      bevel(g,x-5,y-6,12,8,1,'#5e6968');
      bevel(g,x-6,y-7,12,8,2,'#c9c8b7');
      ink(g,x-5,y-7,10,1,'#e6dec8');
      for(let v=-5;v<=-2;v+=2)ink(g,x-4,y+v,8,1,'#6d7975');
      for(const u of [-5,4])ink(g,x+u,y+13,2,2,'#596667');
    }
    if(rack?.rack)beachRack(g,rack,offsetX,offsetY);
    if(rack?.rescue)serviceBody(g,offsetX,offsetY,time);
    if(rack?.fireRescue)rescueRoof(g,offsetX,offsetY,time,!rack.wreck);
    else if(rack?.medic)paramedicRoof(g,offsetX,offsetY,time,!rack.wreck);
    if(rack?.visitor)Visitors.trim(g,rack,offsetX,offsetY,time,{ink,bevel,trace,mix});
    if(rack?.incident)rack.incident.asset.trim?.(g,rack,offsetX,offsetY,time,{ink,trace,bevel,mix});
    const bx=waistOffset(offsetX),by=waistOffset(offsetY);
    if(patrol?.federal){
      for(const [bit,x] of [[1,-6],[2,3]]){
        if(beacons&bit){
          ink(g,x+offsetX,-6+offsetY,4,2,'#89bee3');
          ink(g,x+offsetX+1,-6+offsetY,2,1,'#daebed');
        }
      }
      if(braking){
        stopLenses(g,bx,21+by,true,true);
        ink(g,offsetX-2,17+offsetY,5,1,'#c74137');
      }
      if(signal){
        const edge=signal<0?-11:8;
        for(const y of [-22,20]){
          bevel(g,bx+edge-2,by+y-2,8,6,2,'#ff9b3845');
          ink(g,bx+edge,by+y,4,2,'#ed993b');ink(g,bx+edge+1,by+y,2,1,'#ffe3a3');
        }
      }
      return;
    }
    const tail=shells[model].profile.at(-1)[0]-5;
    if(braking){
      const high=tallLenses(model);
      stopLenses(g,bx,tail+by,high);
      const sx=high?offsetX:bx;
      const sy=high?shells[model].rear-1+offsetY:shells[model].deck-1+by;
      ink(g,sx-1,sy,3,1,'#ce4236');
    }
    for(const direction of signal===2?[-1,1]:signal?[signal]:[]){
      const x=bx+(direction<0?-9:7);
      const front=model===4 || model===5?-19:-18;
      for(const y of [front+by,tail+by]){
        bevel(g,x-2,y-2,7,6,2,'#ff9b3838');
        ink(g,x,y,3,2,'#ff9d30');
        ink(g,x+(direction>0?1:0),y,2,1,'#fff0a3');
      }
    }
    if(patrol && beacons){
      const interior=patrol.unit===2;
      const x=(interior?bx:offsetX)+(beacons===1?-7:3),y=interior?-12+by:offsetY-3;
      ink(g,x,y,5,2,beacons===1?'#e78877':'#8eb8dc');
      ink(g,x+1,y,2,1,'#f0e9d9');
      if(interior)ink(g,x+1,11+by,3,1,beacons===1?'#dc8477':'#8ab3dd');
    }
  }

  // Resample only the impacted end or side of the finished paintwork.
  // Each narrow strip meets the untouched sheet metal at the same seam,
  // carrying the lamp, bumper, reflection and outer contour into the fold.
  function compressedSkin(g,skin,hit,color,front,rear,width){
    const x=Math.min(width,Math.max(-width,hit.x)),y=Math.min(rear,Math.max(front,hit.y));
    const load=Math.min(1,Math.max(0,hit.force))*Math.min(1,Math.max(0,hit.compression));
    const endHit=hit.panel==='front'||hit.panel==='rear'||(!hit.panel&&Math.abs(y)>14);
    const side=(endHit?Math.sign(y):Math.sign(x))||1;
    const sourceEnd=endHit?(side<0?front:rear):side*width;
    const inward=-side;
    if(hit.force<.24){
      // Leave the body shape intact on a rub. Clip the short paint transfer
      // to the body so it follows the rounded corners of each model.
      g.drawImage(skin,-18,-30);
      if(load<.012)return;
      const edge=sourceEnd+inward*(endHit && Math.abs(x)>5?3:1);
      const along=Math.round(endHit?x:Math.max(front+5,Math.min(rear-5,y)));
      g.save();
      g.globalCompositeOperation='source-atop';
      const scuff=mix(color,'#d5d2bc',.6);
      if(endHit)ink(g,along-1,edge,3,1,scuff);
      else ink(g,edge,along-2,1,4,scuff);
      g.restore();
      return;
    }
    const maxDepth=(endHit?5.8:3.5)*load;
    const radius=endHit?18:14,along=endHit?x:y;
    const reach=endHit?15:9,hinge=sourceEnd+inward*reach;
    const boundary=endHit?(side<0?-30:30):(side<0?-18:18);
    const stripStart=endHit?-18:-30,stripEnd=-stripStart;
    const halfSpan=endHit?30:18;
    const fixedStart=side<0?hinge:-halfSpan,fixedEnd=side<0?halfSpan:hinge;
    if(endHit)g.drawImage(skin,0,fixedStart+30,36,fixedEnd-fixedStart,-18,fixedStart,36,fixedEnd-fixedStart);
    else g.drawImage(skin,fixedStart+18,0,fixedEnd-fixedStart,60,fixedStart,-30,fixedEnd-fixedStart,60);
    for(let i=stripStart;i<stripEnd;i++){
      const dist=Math.min(1,Math.max(0,(Math.abs(i-along)-2)/radius));
      const bow=1-dist*dist*(3-2*dist);
      const fold=Math.round(maxDepth*bow),from=Math.min(boundary,hinge),to=Math.max(boundary,hinge);
      // Include transparent padding beyond the bumper, transformed with the skin.
      const retreat=Math.round(fold*(to-from)/reach);
      const dest=side<0?from+retreat:from;
      if(endHit)g.drawImage(skin,i+18,from+30,1,to-from,i,dest,1,to-from-retreat);
      else g.drawImage(skin,from+18,i+30,to-from,1,dest,i,to-from-retreat,1);
    }
    if(maxDepth<1.1)return;
    const k=Math.max(1,Math.round(maxDepth)),tip=sourceEnd+inward*(k+2);
    const mid=Math.max(endHit?-6:front+5,Math.min(endHit?6:rear-5,Math.round(along)));
    const crease=mix(color,'#27353a',.46),ridge=mix(color,'#c3b9a5',.48);
    const stroke=(a,b,c,d,inkColor)=>endHit?trace(g,a,b,c,d,inkColor):trace(g,b,a,d,c,inkColor);
    const wing=mid>=0?-1:1;
    stroke(mid-2*wing,tip,mid,tip+inward,crease);
    stroke(mid,tip+inward,mid+3*wing,tip+inward*3,crease);
    stroke(mid+wing,tip+inward,mid+3*wing,tip+inward*2,ridge);
    if(load>.69)stroke(mid+3*wing,tip+inward*3,mid+5*wing,tip+inward*3,crease);
  }
  function car(g,cx,cy,color,facing='up',model=0,angle=0,impact=null,signal=false,patrol=null,time=0,braking=false,light=null,ride=null,rack=null,weather=null){
    const beacons=beaconState(patrol,time);
    g.save();g.translate(Math.round(cx),Math.round(cy));
    if(ride){g.translate(0,-ride.lift);g.scale(1,ride.pitch);}
    g.rotate(angle+(facing==='down'?Math.PI:0));g.imageSmoothingEnabled=false;
    const eye=spriteEye(g),rise=patrol?.federal?7:model===4?6:model===3?3.5:4.5;
    const [rx,ry]=elevated(eye,0,0,rise);
    const offsetX=Math.round(Math.max(-2,Math.min(2,rx)));
    // Reserve the short rear window on the pickup, even when it faces us.
    const rearLimit=patrol?.federal?2:Math.min(3,shells[model].deck-shells[model].rear-2);
    const offsetY=Math.round(Math.max(-3,Math.min(rearLimit,ry)));
    if(impact && Number.isFinite(impact.x) && Number.isFinite(impact.y) && Number.isFinite(impact.force) && Number.isFinite(impact.compression)){
      if(!wreckSkin){
        wreckSkin=document.createElement('canvas');wreckSkin.width=36;wreckSkin.height=60;
        foldedSkin=wreckSkin.cloneNode();
      }
      const wg=wreckSkin.getContext('2d');wg.setTransform(1,0,0,1,18,30);wg.clearRect(-18,-30,36,60);
      vehicleSkin(wg,color,model,patrol,beacons,signal,braking,light,offsetX,offsetY,rack,time);
      const federal=patrol?.federal;
      // Assemble the fold at sprite resolution before rotating the car. Adjacent
      // strips otherwise leave transparent slivers at oblique crash angles.
      const fg=foldedSkin.getContext('2d');fg.setTransform(1,0,0,1,18,30);
      fg.clearRect(-18,-30,36,60);fg.imageSmoothingEnabled=false;
      compressedSkin(fg,wreckSkin,impact,color,federal?-25:-22,federal?26:shells[model].profile.at(-1)[0],federal?12:10);
      g.drawImage(foldedSkin,-18,-30);
    }else vehicleSkin(g,color,model,patrol,beacons,signal,braking,light,offsetX,offsetY,rack,time,weather);
    g.restore();
  }
  // Paint from shadow to highlights in one native-resolution crown so
  // the bright leaves never crawl relative to the silhouette in motion.
  const sprays=[
    [
      '.....44...4.....',
      '..4.44554444....',
      '..44445444444.3.',
      '.44444434444333.',
      '3444433333333333',
      '.33333333333233.',
      '.33344333333222.',
      '3333333222332.2.',
      '.222332222212...',
      '...22222211.....',
      '....2..11.......'
    ],[
      '...44.333.....',
      '..445544333...',
      '.44444443333..',
      '.444344333333.',
      '44433333333443',
      '.333333323333.',
      '333332222222..',
      '.23332222112..',
      '..222222111...',
      '..2..21.......'
    ],[
      '....4......',
      '..5544.3...',
      '444444333..',
      '.44443333.3',
      '44333333333',
      '3333322223.',
      '.222222122.',
      '..2222.1...'
    ],[
      '..44..3..',
      '.5544333.',
      '444333333',
      '.3333332.',
      '33222222.',
      '..2212...'
    ]
  ];
  // Spreading limbs, a lopsided windward crown and a two-leader tree.
  // Entries are offsets from the fork, spray index and value adjustment.
  const liveOaks=[
    [[[-13,2,1,-1],[13,-3,0,-1],[8,7,0,-2],[-6,9,0,-1],[-15,8,3,-1],[1,4,1,-1]],
     [[-7,-6,0,0],[3,-7,1,0],[12,1,2,0],[-13,-2,2,0],[-6,3,1,0],[3,3,0,0]],
     [[-1,-10,1,1],[-9,-4,2,1],[6,-5,2,0],[-1,-1,1,1],[1,4,3,0]]],
    [[[-15,-2,1,-1],[-11,5,1,-1],[-1,8,0,-1],[11,6,1,-2],[14,-1,1,-1],[9,-6,2,-1]],
     [[-10,-4,0,0],[-1,-7,1,0],[9,-3,0,0],[4,3,1,0],[-5,6,2,0],[-16,1,3,0]],
     [[-6,-9,1,0],[4,-7,2,1],[9,-4,3,0],[-4,-2,0,1],[-9,2,3,0]]],
    [[[1,8,0,-1],[-9,6,1,-2],[-14,0,2,-1],[11,3,1,-1],[11,-7,1,-1],[5,12,3,-1]],
     [[-10,-5,1,0],[0,-7,0,0],[6,3,0,0],[-6,2,1,0],[13,-1,2,-1],[-2,9,3,0]],
     [[5,-11,1,0],[-8,-5,2,1],[4,-4,0,1],[-4,1,2,1],[5,4,3,0]]]
  ];
  const vergeCrowns=[
    [[[-5,4,1,-1],[5,5,1,-2],[9,0,2,-1],[-8,-3,2,-1]],
     [[-5,-2,1,0],[4,-4,1,0],[2,3,2,0],[-8,5,3,-1]],
     [[-5,-5,2,1],[2,-3,2,0],[-3,0,3,0]]],
    [[[4,7,2,-1],[-5,5,2,-1],[6,0,1,-2],[-5,-3,1,-1]],
     [[0,-5,0,0],[-6,1,2,0],[3,2,1,0],[9,-2,3,0]],
     [[-4,-7,2,1],[3,-3,1,0],[-3,1,3,0]]],
    [[[-6,4,1,-1],[5,3,1,-1],[-8,0,3,-1],[2,8,2,-1]],
     [[2,-5,0,0],[8,1,2,-1],[-5,-2,1,0],[-1,4,2,0]],
     [[2,-8,2,1],[-5,-4,3,1],[1,0,2,1]]]
  ];

  const foliage=new Map();
  function canopy(seed,dusk,mature) {
    const n=hash(seed,29),layout=n%3,variant=(n>>>8)%3,flip=(n>>>17)&1;
    const key=[mature,layout,variant,flip,dusk].join(',');
    if(foliage.has(key))return foliage.get(key);
    const colors=[
      ['#32493c','#405943','#506946','#627b4e','#748959','#87995f','#a6ac73'],
      ['#344e44','#405d4b','#4f6e51','#5d7d59','#708e62','#829d69','#a3af7a'],
      ['#354d42','#405c4a','#506c51','#637c57','#768a5b','#8c9e67','#a3ad70']
    ][variant].map(s=>dusk?mix(s,'#253647',dusk*.09):s);
    function plane(){
      const canvas=document.createElement('canvas');
      canvas.width=52;canvas.height=42;
      return canvas;
    }
    const leaves=plane(),ctx=leaves.getContext('2d');
    for(const limbs of (mature?liveOaks:vergeCrowns)[layout]){
      for(const [x,y,id,shade] of limbs){
        const rows=sprays[id],x0=26+(flip?-x:x)-(rows[0].length>>1),y0=21+y-(rows.length>>1);
        rows.forEach((row,j)=>{
          for(let i=0;i<row.length;i++){
            if(row[i]!=='.')ink(ctx,x0+i,y0+j,1,1,colors[Math.max(0,+row[i]+shade)]);
          }
        });
      }
    }
    const shadow=plane(),cast=shadow.getContext('2d');
    cast.imageSmoothingEnabled=false;
    cast.drawImage(leaves,0,5,52,32);
    cast.globalCompositeOperation='source-in';
    ink(cast,0,0,52,42,'#253832');
    // Small breaks in the shade near the ends of the branches.
    for(let i=0;i<44;i++){
      const k=hash(i,layout+variant*7);
      cast.clearRect(k%46+3,(k>>>9)%26+8,1+(k>>>25)%3,1);
    }
    const crown={leaves,shadow};
    foliage.set(key,crown);return crown;
  }

  function vergeTrees(c,left,far,width,height){
    const trees=[],near=far-height-64,end=far+72;
    trees.palms=[];
    // Only the parallax uses the fractional part of camera movement.
    trees.scroll=c.distance-Math.round(c.distance);
    const pan=left+width/2-c.cameraX;
    trees.pan=Math.abs(pan)<=.5?pan:0;
    if(near>=c.cityStart && end<c.desertStart-230)return trees;
    function plant(x,y,seed){
      if(x<left-96 || x>left+width+32 || y<near || y>end || c.terrainAt(x,y)!=='grass')return;
      if(c.buildings.some(b=>x>b.left-3 && x<b.right+3 && y>b.near-3 && y<b.far+3))return;
      const mature=y<c.exitStart && x>c.roadRight && x<12;
      if(typeof Palms!=='undefined' && mature && y>=0 && (seed===19 || hash(seed,c.seed)%3===0)){
        trees.palms.push({x,y,z:37+hash(seed,7)%9,lean:-2,seed});
        return;
      }
      trees.push({x:x-left,y:far-y,seed,z:(mature?37:25)+hash(seed,7)%8,mature});
    }
    for(let i=Math.floor((near-240)/330);i<=Math.floor(Math.min(end,c.forkStart)/330);i++){
      const n=hash(i),west=i*330+35+n%85,east=i*330+147+(n>>>8)%85;
      if(west<c.forkStart)plant(c.roadLeft-36-(n>>>16)%19,west,i);
      if(east<c.forkStart && (east<c.exitStart-42 || east>c.roadStart+42))
        plant(c.roadRight+(east<=c.lotEnd?32:38+n%16),east,i+19);
    }
    if(near<5750 && end>5670){
      plant(-58,5739,33);plant(-38,5734,41);plant(1,5674,23);
    }
    for(let i=Math.floor((Math.max(near,c.forkEnd)-130)/290);i<=Math.ceil(Math.min(end,c.freewayStart)/290);i++){
      const wy=i*290+hash(i,2)%130;
      if(wy<c.forkEnd+12 || wy>=c.freewayStart-95 || Math.abs(wy-c.forkEnd-360)<=74)continue;
      const river=c.roads(wy)[1];if(river)plant(Math.round(river.right)+29,wy,i);
    }
    if(end>12100)c.roadsideTrees(near,end,plant);
    return trees;
  }

  let treeCast;
  function drawTrees(g,trees,ground,night,sunset=0,hit=null,crashSeconds=0){
    const cx=g.canvas.width*.5,cy=cameraFoot(g.canvas.height);
    for(const {x,y,z,seed,mature} of trees){
      const {leaves,shadow}=canopy(seed,Math.round(night*4),mature);
      const lean=hash(seed,5)%5-2;
      const age=hit&&hit.seed===seed?crashSeconds:Infinity;
      const sway=age>=0 && age<1.05?Math.sin(age*24)*Math.exp(-age*3.25)*z*.20:0;
      if(ground){
        if(!treeCast){
          treeCast=document.createElement('canvas');treeCast.width=96;treeCast.height=72;
        }
        const sg=treeCast.getContext('2d'),sx=.70+.54*sunset,sy=.46+.25*sunset;
        sg.clearRect(0,0,96,72);
        const ox=12,oy=10,fx=ox+sx*z*.41,fy=oy+sy*z*.41;
        const tx=Math.round(ox+sx*z*.88+lean+sway),ty=Math.round(oy+sy*z*.88-sway*.21);
        trace(sg,ox,oy,fx,fy,'#253832');trace(sg,ox+1,oy,fx+1,fy,'#253832');
        for(const side of [-1,1])trace(sg,fx,fy,tx+side*5,ty-side*3,'#253832');
        sg.drawImage(shadow,tx-26,ty-21);
        g.save();g.globalAlpha=.44*(1-night*.78);
        g.drawImage(treeCast,Math.round(x)-ox,Math.round(y)-oy);g.restore();
        ink(g,x-2,y,5,1,'#485341');ink(g,x-1,y+1,3,1,'#57604b');
        continue;
      }
      const dx=x+(trees.pan||0)-cx,dy=y+(trees.scroll||0)-cy;
      const lift=h=>h/(lensHeight-h);
      // Share the road's snapped origin. Rounding a second absolute
      // camera position made the crown reverse a pixel against the trunk.
      const k=lift(.80*z);
      const midX=x+Math.round(dx*k+lean+sway),midY=y+Math.round(dy*k-sway*.21);
      const fx=Math.round(x+dx*lift(.39*z)+lean*.35+sway*.15),fy=Math.round(y+dy*lift(.39*z));
      trace(g,x+1,y,fx+1,fy,'#444a3d');
      trace(g,x,y,fx,fy,'#74644e');
      trace(g,x-1,y,fx-1,fy,'#938063');
      ink(g,x-1,y,3,1,'#554e3f');
      for(const side of [-1,1]){
        const ax=midX+side*(mature?9:5),ay=midY+2-side*2;
        const bx=fx+(ax-fx)*.69,by=fy+(ay-fy)*.46;
        if(mature)trace(g,fx+1,fy,bx+1,by,'#44483b');
        trace(g,fx,fy,bx,by,side<0?'#806e54':'#554e3f');
        trace(g,bx,by,ax,ay,'#605847');
      }
      g.drawImage(leaves,midX-26,midY-21);
    }
  }

  function arrow(g, x, y, dx, dy, color) {
    const headX = x + dx * 5, headY = y + dy * 5;
    for (let i = 0; i < 2; i++) {
      trace(g, x - dx * 5 + i, y - dy * 5, headX + i, headY, color);
      trace(g, headX + i, headY, headX - dx * 4 - dy * 4 + i, headY - dy * 4 + dx * 4, color);
      trace(g, headX + i, headY, headX - dx * 4 + dy * 4 + i, headY - dy * 4 - dx * 4, color);
    }
  }

  // Keep each unit's painted lid in the roof texture. The equipment pass
  // samples that same rectangle at its installed height and closes the sides.
  const roofFittings=new WeakMap();
  function markFitting(g,x,y,w,h,rise,housing='metal'){
    const list=roofFittings.get(g);if(!list)return;
    const m=g.getTransform();
    list.push({x:x*m.a+m.e,y:y*m.d+m.f,w:w*m.a,h:h*m.d,rise,housing});
  }
  function hvac(g,x,y,w) {
    const h=w>23?13:9, fan=w>23?8:5;
    markFitting(g,x,y,w,h,5);
    // A low curb-mounted condenser: broad sheet-metal casing, recessed
    // intake, service lid and only a pair of visible louvers.
    ink(g,x+2,y+4,w,10,'#59615d');
    bevel(g,x,y,w,h,2,'#68716c');
    ink(g,x+2,y+1,w-4,1,'#c0bdab');
    ink(g,x+2,y+2,w-4,Math.max(3,h-5),'#92998e');
    const grilleY=y+3,grilleH=Math.max(3,h-6),grilleW=Math.max(4,w-fan-8);
    bevel(g,x+3,grilleY,grilleW,grilleH,1,'#596863');
    for(let row=1;row<grilleH-1;row+=2)ink(g,x+4,grilleY+row,grilleW-2,1,'#a3a696');
    const fx=x+w-fan-3,fy=y+3,fh=h-6;
    bevel(g,fx,fy,fan,fh,1,'#53635f');
    ink(g,fx+2,fy+1,1,fh-2,'#aeb09b');ink(g,fx+4,fy+2,1,Math.max(1,fh-4),'#7a8981');
    ink(g,x+2,y+h-1,w-4,1,'#454f4d');
    if(w>23){
      // Pipework terminates at the casing and follows the roof curb.
      trace(g,x+w-4,y+h,x+w+3,y+h+2,'#777d72');
      ink(g,x+w+2,y+h+1,2,1,'#b3a987');
    }
  }

  function building(g,x,y,w,h,seed,name) {
    const roofs=['#9d9e89','#a19a83','#8b9690','#b0a28c'];
    const awnings=['#97765d','#6c8983','#ab725d','#858857'];
    const id=hash(seed), roof=roofs[id%4], awning=name==='MARKET'?'#995c48':awnings[(id>>>3)%4];
    const front=y+h-15;
    ink(g,x+5,y+7,w+2,h+2,'#4d5850');
    ink(g,x,front-3,w,21,'#666c60');
    ink(g,x+2,front,w-4,16,'#a79f85');
    for(let wx=x+5;wx<x+w-12;wx+=17) {
      ink(g,wx,front+3,13,11,'#485d60'); ink(g,wx+1,front+4,11,7,'#728a89');
      ink(g,wx+1,front+8,11,1,'#4f6567');
      if(name==='MARKET') {
        const bay=Math.floor((wx-x-5)/17);
        // A shallow shop interior behind each pane. One continuous shelf,
        // warm ends of aisles, cold glass and a partly lowered blind.
        ink(g,wx+1,front+7,11,6,'#4b615e');
        ink(g,wx+1,front+10,11,1,'#b09b73');
        if(bay%4===0){
          ink(g,wx+1,front+7,11,2,'#bcae8b');ink(g,wx+3,front+9,1,3,'#978f76');
        }else{
          const jars=['#aa795a','#c4a676','#838f78','#b79b78'];
          for(let k=0;k<3;k++)ink(g,wx+2+3*k,front+8+(k+bay)%2,2,2,jars[(k+bay)%4]);
          ink(g,wx+2,front+12,5,1,'#786f5c');
        }
        trace(g,wx+11,front+7,wx+8,front+10,'#8da39b');
      }
      trace(g,wx+5,front+4,wx+1,front+8,'#93a398'); ink(g,wx+6,front+4,1,9,'#596e6e');
      ink(g,wx-1,front+14,15,1,'#c1b597');
    }
    const door=x+Math.floor(w*.55);
    ink(g,door,front+3,11,15,'#40565a'); ink(g,door+1,front+4,4,8,'#759194');
    ink(g,door+6,front+4,4,8,'#759194'); ink(g,door-1,front+17,13,2,'#c2b49a');
    if(name==='MARKET'){
      ink(g,door+1,front+10,9,1,'#9eaaa0');ink(g,door+4,front+11,1,3,'#c7c4a7');
      ink(g,door+6,front+11,1,3,'#c7c4a7');ink(g,door+1,front+15,9,1,'#364b4d');
    }
    ink(g,x,y,w,h-13,'#676f68'); ink(g,x+1,y+1,w-2,h-17,'#c1b9a0');
    ink(g,x+3,y+3,w-6,h-21,roof);
    for(let k=18;k<h-25;k+=24) ink(g,x+5,y+k,w-10,1,mix(roof,'#606b66',.20));
    for(let k=25;k<w-12;k+=40) ink(g,x+k,y+5,1,h-25,mix(roof,'#dad3b7',.15));
    // The roof membrane turns up at the parapet. Water stains gather at its outlet.
    ink(g,x+3,y+3,w-6,2,mix(roof,'#394946',.32));
    ink(g,x+3,y+5,2,h-24,mix(roof,'#495954',.22));
    if(w>100) {
      const drainX=x+w-10,drainY=front-10;
      trace(g,drainX-12,drainY-2,drainX-1,drainY,mix(roof,'#586456',.24));
      ink(g,drainX-2,drainY,6,2,'#687367');ink(g,drainX,drainY,3,1,'#535f57');
      ink(g,x+w-6,front+4,2,12,'#837f6e');ink(g,x+w-6,front+4,1,12,'#b2ad94');
    }
    if(name==='MARKET' && w>100){
      // The cold cabinets downstairs share a paired roof condenser. Its
      // insulated lines turn together and enter through the same flashing.
      const u=x+10,v=y+9;
      markFitting(g,u,v,34,14,8);
      ink(g,u+2,v+4,34,15,'#898474');
      bevel(g,u,v,34,16,2,'#69716c');ink(g,u+1,v+1,32,12,'#a7aa98');
      ink(g,u+2,v,29,1,'#d0c9b3');ink(g,u+1,v+13,32,2,'#738078');
      for(const cx of [u+9,u+24]){
        bevel(g,cx-6,v+2,13,11,3,'#758076');bevel(g,cx-5,v+2,11,10,3,'#475652');
        for(let blade=0;blade<4;blade++){
          const a=blade*Math.PI/2+.45;
          trace(g,cx+Math.cos(a),v+7+Math.sin(a),cx+4*Math.cos(a+.42),v+7+3*Math.sin(a+.42),'#929b8a');
        }
        ink(g,cx-1,v+6,3,2,'#b2b4a0');ink(g,cx-4,v+3,8,1,'#839083');
      }
      for(const offset of [0,3]){
        const px=u+7+offset,py=v+24-offset;
        ink(g,px+1,v+16,2,py-v-14,'#918d7c');ink(g,px,py,u+28-px,2,'#7c8070');
        ink(g,px,v+15,1,py-v-14,'#c1baa4');
      }
      bevel(g,u+26,v+19,7,8,1,'#74786d');ink(g,u+28,v+20,3,6,'#a09f8c');
    }else if(name!=='DINER')hvac(g,x+8+(id%3)*5,y+9,18+(id%7));
    if (w>100) {
      if(name!=='MARKET'){
        // The second roof object is a capped exhaust and a short service
        // run, so large buildings don't repeat pairs of identical boxes.
        markFitting(g,x+36,y+11,8,7,5);
        bevel(g,x+36,y+11,8,7,2,'#6f7973');
        ink(g,x+38,y+12,4,1,'#c2bba6');ink(g,x+38,y+13,4,3,'#859085');
        ink(g,x+37,y+17,6,1,'#4a5653');
        trace(g,x+13,y+22,x+16,y+35,'#7d877e');ink(g,x+15,y+33,17,2,'#778178');
      }
      bevel(g,x+w-41,y+13,26,13,2,'#707f7b');
      markFitting(g,x+w-41,y+13,26,12,3,'glass');
      for(let p=0;p<3;p++) { ink(g,x+w-38+p*7,y+15,6,8,'#91a8a1'); ink(g,x+w-37+p*7,y+15,4,2,'#b6c3b1'); }
    }
    ink(g,x,front+3,w,4,'#4e514b');
    ink(g,x-1,front-3,w+2,6,awning);
    for (let p=x+2;p<x+w-3;p+=8) ink(g,p,front-3,4,6,mix(awning,'#d6c8a0',.43));
    ink(g,x,front-3,w,1,mix(awning,'#e2d4ae',.35));
    for(let p=x+3;p<x+w-5;p+=8) ink(g,p,front+5,3,1,mix(awning,'#484a41',.32));
    ink(g,x-1,front+3,w+2,2,mix(awning,'#334b4d',.45));

  }

  function grate(g,x,y,w,h) {
    ink(g,x,y,w,h,'#26373b'); ink(g,x,y,w,1,'#69756f');
    for(let k=2;k<h-1;k+=3) ink(g,x+1,y+k,w-2,1,'#63716d');
  }

  function bollard(g,x,y) {
    ink(g,x+1,y+1,4,5,'#596459'); ink(g,x,y-4,3,8,'#a68b5c');
    ink(g,x,y-4,3,2,'#d4bd80'); ink(g,x,y,3,2,'#4c5853');
  }

  function depot(g,x,y,store,seed=0) {
    const w=store ? 128 : 96;
    ink(g,x+5,y+7,w,74,'#49554e');
    ink(g,x,y,w,75,'#7c7161'); ink(g,x+1,y+60,w-2,14,'#9f8d74');
    ink(g,x+1,y,w-2,61,'#beb49a'); ink(g,x+3,y+2,w-6,55,'#8e9385');
    for(let k=6;k<w-6;k+=8) {
      ink(g,x+k,y+4,1,50,'#9da293'); ink(g,x+k+1,y+4,1,50,'#838f81');
    }
    const unitX=x+9+(seed%2)*8;
    hvac(g,unitX,y+8,24);
    // One independent roof exhaust, offset from the condenser instead of a
    // second cloned appliance. Its curb, cap and short duct read as one unit.
    markFitting(g,x+43,y+10,9,8,4);
    bevel(g,x+43,y+10,9,8,2,'#66716b');
    ink(g,x+45,y+11,5,1,'#c2bba5');ink(g,x+45,y+12,5,3,'#808b7f');
    ink(g,x+44,y+16,7,1,'#485451');trace(g,x+47,y+17,x+48,y+19,'#98927e');
    // Low, dusty rooflights break up the long metal runs; the frame and
    // gasket stay visible from the player's overhead camera.
    for(let n=0;n<(store?2:1);n++){
      const sx=x+16+n*(store?54:49)+(seed+n*7)%7,sy=y+34+(n%2)*7;
      bevel(g,sx-2,sy-1,15,9,2,'#6b7168');
      ink(g,sx,sy,11,1,'#c3b69a');ink(g,sx,sy+1,10,5,n%2?'#60716c':'#697873');
      ink(g,sx+1,sy+2,4,1,'#89958a');ink(g,sx+5,sy+1,1,5,'#505e5b');
      ink(g,sx+1,sy+6,10,1,'#475653');
    }
    for(const px of [x+2,x+w-4]){
      ink(g,px,y+4,2,50,'#747b70');ink(g,px+1,y+5,1,49,'#b0a890');
      ink(g,px-1,y+53,4,3,'#555f59');
    }
    for(let d=0;d<2;d++) {
      const door=x+10+d*31;
      ink(g,door,y+58,27,17,'#4d5a56'); ink(g,door+1,y+59,25,15,'#879089');
      for(let k=0;k<14;k+=3) ink(g,door+1,y+61+k,24,1,'#687970');
      bollard(g,door-4,y+74); bollard(g,door+27,y+74);
      ink(g,door+3,y+54,3,2,'#c1a677');ink(g,door+20,y+54,3,2,'#c1a677');
      ink(g,door+5,y+56,1,2,'#e1bf83');ink(g,door+21,y+56,1,2,'#e1bf83');
    }
    ink(g,x-1,y+55,w+2,4,'#596962'); ink(g,x-1,y+55,w+2,1,'#a4a890');
    for(let p=0;p<2;p++) {
      ink(g,x+w-28+p*10,y+65,9,8,'#836f54');
      ink(g,x+w-27+p*10,y+65,7,2,'#ad916c');
      ink(g,x+w-23+p*10,y+67,1,6,'#655d4d');
    }
  }

  function shelter(g,x,y) {
    ink(g,x+2,y+4,20,24,'#536659'); ink(g,x,y,18,22,'#536b68');
    ink(g,x+1,y+2,16,17,'#839c93'); ink(g,x+3,y+3,1,12,'#a3b2a1');
    ink(g,x-1,y-2,20,5,'#51716c'); ink(g,x-1,y-2,20,1,'#a4b4a2');
    ink(g,x+2,y+20,2,5,'#445a56'); ink(g,x+14,y+20,2,5,'#445a56');
    ink(g,x+21,y+7,1,11,'#4f645c'); ink(g,x+19,y+5,6,6,'#b7b99e');
    ink(g,x+20,y+6,4,3,'#607b72');
  }

  function boathouse(g,x,y) {
    // The winch bay opens onto the landing. Two roof planes meet at a
    // ridge, with standing seams on the lee side and a patched sheet.
    ink(g,x+4,y+7,77,44,'#495d58');
    ink(g,x+1,y+27,76,20,'#726d57');
    for(let board=3;board<76;board+=5) ink(g,x+board,y+28,2,18,'#928972');
    ink(g,x+12,y+29,29,18,'#394b48');ink(g,x+13,y+30,26,2,'#2f3f3e');
    for(const post of [10,41,69]) ink(g,x+post,y+28,3,20,'#a39c80');
    ink(g,x+48,y+31,13,9,'#42585a');ink(g,x+49,y+32,11,4,'#849e98');ink(g,x+54,y+32,1,7,'#5b6c64');
    ink(g,x-2,y,81,15,'#8e8c78');ink(g,x-2,y+15,81,13,'#74796c');
    for(let seam=2;seam<78;seam+=9) {
      ink(g,x+seam,y+1,1,13,'#aba591');ink(g,x+seam,y+16,1,10,'#8a9080');
    }
    ink(g,x+46,y+17,16,8,'#7f8779');ink(g,x+47,y+17,14,1,'#969d89');
    ink(g,x-2,y+13,81,2,'#b3ac94');ink(g,x-2,y+27,81,2,'#515f58');
    for(const post of [3,70]){ink(g,x+post,y+46,3,8,'#525e51');ink(g,x+post,y+46,1,6,'#a19577');}
    bevel(g,x+63,y+32,6,6,1,'#b87352');ink(g,x+65,y+34,2,2,'#646551');
    ink(g,x+64,y+32,2,1,'#d5c4a3');ink(g,x+65,y+37,2,1,'#d5c4a3');
  }

  function surfaceWear(g,x,y,n) {
    // A sealed hairline crack, a single flake and sunken road patches.
    const sign=n%2?1:-1;
    trace(g,x,y,x+sign*4,y+4,'#303e43');
    trace(g,x+sign*4,y+4,x+sign*3,y+11,'#303e43');
    trace(g,x+sign*3,y+8,x+sign*7,y+12,'#344247');
    ink(g,x-3,y+13,2,1,'#54605e');
  }

  function utilityCover(g,x,y) {
    bevel(g,x-6,y-6,13,13,4,'#354144');
    bevel(g,x-5,y-5,11,11,3,'#505b58');bevel(g,x-4,y-4,9,9,3,'#424d4b');
    for(let row=-2;row<=2;row+=2) {
      ink(g,x-2+(row===0?0:1),y+row,2,1,'#606760');
      ink(g,x+1,y+row,2,1,'#535e58');
    }
    ink(g,x-3,y-3,1,1,'#2f3a3b');ink(g,x+3,y+3,1,1,'#303b3a');
  }

  function cartCorral(g,left,y) {
    // Open diagonally into the aisle, with the closed end against the store-side curb.
    const parked={state:'ready',turn:-.84,elapsed:0};
    g.save();g.translate(-left,0);
    for(let i=2;i>=0;i--)cartGroundShadow(g,148+i*5,y+14+i*4,parked.turn,0);
    for(let i=2;i>=0;i--) cart(g,148+i*5,y+14+i*4,parked);
    for(const side of [-1,1]) {
      const x=145+side*8, top=y+10-side*9;
      trace(g,x+2,top+5,x+25,top+25,'#354341');
      trace(g,x,top,x+23,top+20,'#acb5a9');
      for(const d of [0,23]) ink(g,x+d,top+Math.round(d*.87),2,5,'#718078');
    }
    trace(g,160,y+39,176,y+21,'#a4b0a2');
    g.restore();
  }

  function marketFrontage(g,y){
    // The footpath crosses the island at a flush curb cut. The sidewalk
    // turns along the storefront to the sliding doors at x=286.
    bevel(g,197,y-9,158,143,7,'#535e59');
    bevel(g,197,y-10,158,141,7,'#c2b99e');
    bevel(g,199,y-8,154,137,6,'#a49e8b');
    ink(g,180,y+107,30,18,'#aaa58f');
    for(let i=0;i<4;i++){
      ink(g,180+i,y+104+i,1,3,'#c2baa1');
      ink(g,180+i,y+124,1,4-i,'#837f70');
    }
    for(let x=182;x<350;x+=17){
      const top=x<198?107:94,bottom=x<198?125:129;
      ink(g,x,y+top,1,bottom-top,'#858474');
      ink(g,x+1,y+top,1,bottom-top,'#b1ab95');
    }
    for(let v=4;v<104;v+=17){
      ink(g,199,y+v,153,1,'#8e8b7b');
    }
    ink(g,199,y+110,154,1,'#8b8979');
    ink(g,199,y+111,154,1,'#b5ac93');
    ink(g,201,y+129,147,1,'#cfbea0');
    for(let x=206;x<348;x+=29)ink(g,x,y+129,1,2,'#777b70');
    // Awnings and parapet cast in the same direction as vehicles and trees.
    for(let row=0;row<14;row++){
      const dx=Math.round(row*1.4);
      ink(g,207+dx,y+94+row,134,1,'#73756c');
    }
    ink(g,341,y+8,16,96,'#656b64');
    for(let i=0;i<16;i++)ink(g,341+i,y+Math.floor(i*.6),1,10,'#656b64');
    ink(g,208,y+94,134,3,'#565f5c');
    ink(g,277,y+94,18,9,'#444e4a');
    for(let i=1;i<8;i+=2)ink(g,278,y+94+i,16,1,'#5c6057');
    for(const x of [213,242,272,298,335]){
      trace(g,x+1,y+105,x+6,y+109,'#696f64');
      ink(g,x,y+104,3,2,'#525b54');
      ink(g,x,y+100,2,5,'#906335');
      ink(g,x,y+100,1,4,'#d49a4e');
      ink(g,x,y+100,2,1,'#efd184');
    }
    // Worn diagonal paint reserves a pedestrian approach beside the rails.
    for(let i=0;i<5;i++){
      const x=143+i*7;
      trace(g,x,y+108,x+4,y+114,'#b5a375');
      trace(g,x+5,y+116,x+8,y+121,'#9b906c');
    }
    ink(g,143,y+107,34,1,'#a19973');
    ink(g,151,y+122,28,1,'#a19973');
    for(let i=0;i<44;i++){
      const n=hash(i,102),x=202+n%145;
      ink(g,x,y+112+(n>>>12)%15,n%4===0?2:1,1,n%3?'#9a9686':'#b9af97');
    }
  }

  function parkingSurface(g,tile,screen,end,driveway){
    // Dressed gutters frame the darker, repeatedly resurfaced drive aisle.
    const top=Math.max(0,screen(end));
    const open=row=>{
      const d=driveway && driveway(tile.far-row);
      return d && Math.round(d.left)<12 && Math.round(d.right)>=12;
    };
    for(const x of [12,177,199]){
      let start=top;
      function gutter(stop){
        if(stop<=start)return;
        ink(g,x,start,3,stop-start,'#52605d');
        ink(g,x+2,start,1,stop-start,'#313e40');
      }
      if(x===12 && driveway){
        for(let row=top;row<TILE;row++)if(open(row)){gutter(row);start=row+1;}
      }
      gutter(TILE);
    }
    for(let k=Math.floor(tile.near/36);k<=Math.ceil(tile.far/36);k++){
      const y=screen(k*36);
      if(y<top)continue;
      for(const x of [10,177,197])if(x!==10 || !open(y))ink(g,x,y,5,1,'#65726a');
    }
    for(let k=Math.floor((tile.near-22)/17);k<=Math.ceil(tile.far/17);k++){
      const n=hash(75,k),wy=k*17+(n>>>17)%13;
      if(wy>end-100 || wy>0 && wy<27 || driveway && driveway(wy))continue;
      for(const x of [-18+(n>>>7)%23,184+(n>>>13)%10]){
        const y=screen(wy);
        ink(g,x,y,3,1,'#586955');ink(g,x+1,y-1,1,1,'#929066');
        if(n%4===0){
          ink(g,x+2,y+3,1,2,'#4e6656');ink(g,x+3,y+3,1,1,'#899465');
          ink(g,x-1,y+6,2,1,'#7f875e');
        }
      }
    }
    for(let k=Math.floor((tile.near-90)/104);k<=Math.ceil((tile.far+85)/104);k++){
      const n=hash(k,63),y=screen(k*104+33);
      if(y<top-44 || k*104>end-88)continue;
      // Irregular patches around old repairs and a few individual tar seams.
      const x=56+(n%70);
      const length=16+(n>>>16)%24;
      if(n%3===0){
        for(let row=0;row<length;row++){
          const chips=hash(k,Math.floor(row/4));
          ink(g,x+chips%2,y+row,8+(chips>>>5)%4,1,'#394449');
        }
        trace(g,x+1,y,x-1,y+length-1,'#344145');
        ink(g,x+2,y,5,1,'#4b5555');
      }else{
        const side=n%2?170:22,dir=side<90?1:-1;
        trace(g,side,y,side+dir*9,y+2,'#2e3d43');
        trace(g,side+dir*9,y+2,side+dir*14,y+1,'#303e41');
        trace(g,side+dir*14,y+1,side+dir*21,y+6,'#2e3d43');
        trace(g,side+dir*10,y+2,side+dir*14,y+9,'#354143');
      }
    }
  }

  function localPlaces(g,c,t) {
    const sy=y=>t.far-y;
    function visible(y,r) {return y>=t.near-r && y<=t.far+r;}
    // Each structure belongs to a particular part of the trip.
    if(visible(129,165)) {
      marketFrontage(g,sy(129));
    }
    if(visible(909,165)) {
      const y=sy(909);
      ink(g,200,y-7,150,127,'#8e9586');
      ink(g,219,y+6,128,75,'#5f685e');
      for(let k=0;k<4;k++) trace(g,202+k*5,y+92,208+k*5,y+81,'#b2a575');
    }
    if(visible(1310,110)) {
      const x=c.roadLeft-139,y=sy(1310);
      ink(g,x+4,y+74,71,16,'#7b847a');ink(g,x+60,y+85,c.roadLeft-14-x-60,13,'#7b847a');
      ink(g,x+4,y+5,96,75,'#5b665c');
    }
    if(visible(545,48)) {
      const x=c.roadLeft-48,y=sy(545);
      ink(g,x,y+17,34,11,'#979b8a');ink(g,x+3,y+3,18,23,'#5e6961');
    }
    if(visible(3040,140)) {
      const x=c.roadRight+48,y=sy(3040);
      ink(g,c.roadRight+14,y+64,x+69-c.roadRight-14,8,'#999d8c');
      for(let p=c.roadRight+25;p<x+50;p+=16) ink(g,p,y+64,1,8,'#828b7e');
      ink(g,x+51,y+58,17,9,'#a3a592');ink(g,x+4,y+5,96,61,'#58655a');
    }
    if(visible(3260,48)) {
      const x=c.roadRight+35,y=sy(3260);
      ink(g,c.roadRight+14,y+17,44,11,'#9b9f8e');ink(g,x+3,y+3,18,23,'#5e6961');
    }
    for(const [x,wy] of [[152,114],[42,1584],[-88,2780],[-146,3320]]) {
      if(visible(wy,8)) utilityCover(g,x,sy(wy));
    }
    for(let k=Math.floor((t.near-80)/246);k<=Math.ceil(t.far/246);k++) {
      const wy=k*246+67;
      grate(g,c.roadLeft,sy(wy),5,14);
      if(wy<c.exitStart-50) {
        grate(g,175,sy(wy-24),5,11);
        surfaceWear(g,63+(hash(k)%69),sy(wy),hash(k));
      }
      surfaceWear(g,c.roadLeft+22+hash(k,13)%100,sy(wy-32),hash(k,9));
    }
  }

  function riverBank(g,bank,row,tileRight,wy) {
    if (bank>=tileRight) return;
    ink(g,bank,row,tileRight-bank,1,'#507377');
    const shelf=13+Math.round(3*Math.sin(wy/23)+2*Math.sin(wy/7));
    const deepEdge=shelf+17+Math.round(9*Math.sin(wy/57)+4*Math.sin(wy/19));
    const outer=deepEdge+25+Math.round(11*Math.sin(wy/78)+6*Math.sin(wy/34));
    ink(g,bank,row,outer,1,'#54777a');
    ink(g,bank,row,deepEdge,1,'#5b7c7b');
    ink(g,bank,row,shelf,1,'#66827c');
    // Narrow shelves of wet gravel trace the high-water line. The bank
    // position itself stays shared with the terrain and water animation.
    const grit=hash(wy,46),shingle=3+Math.round(1.6*Math.sin(wy/12)+.9*Math.sin(wy/4));
    ink(g,bank,row,shingle+2,1,'#76897b');
    ink(g,bank,row,shingle,1,'#777e6e');
    if(grit%3===0)ink(g,bank+(grit>>>8)%3,row,1+(grit>>>2)%3,1,'#8d917b');
    if(grit%7===0)ink(g,bank+shingle,row,2,1,'#536e68');
    // Sand and gravel show through the shallow shelf in current-aligned streaks.
    const bar=Math.sin(wy/21)+.55*Math.sin(wy/9);
    if(bar>.4)ink(g,bank+shelf-4,row,Math.round(2*bar)+1,1,'#708b80');
  }

  function shoreStones(g,c,t,wy,seed){
    // At the inside of a bend, larger rocks sit against the bank and
    // smaller half-submerged ones fan out into the shallows.
    const length=12+seed%30;
    for(let i=0;i<length;i+=3){
      const n=hash(seed,i),y=wy+i;
      const bank=c.bankX(y,c.roads(y).at(-1).right);
      const x=bank-2+(n>>>9)%5,py=t.far-y+(n>>>18)%3;
      const width=3+n%4;
      bevel(g,x+1,py+1,width+1,4,1,'#4f665f');
      bevel(g,x,py,width,4,1,n%3?'#7c8172':'#656d62');
      ink(g,x+1,py,width-2,1,n%3?'#a2a18a':'#909481');
      if(n%4===0)continue;
      const spread=Math.sin(Math.PI*i/length);
      const toe=x+width-1+Math.round(spread*((n>>>12)%6));
      const size=2+(n>>>6)%4;
      ink(g,toe,py+2,size,1,'#516b67');
      ink(g,toe,py+1,size,1,'#7c8779');
      ink(g,toe,py,size-1,1,'#a4a389');
      if(n%2)ink(g,toe+1,py+3,size,1,'#869e8d');
    }
  }

  function bankReeds(g,c,t,wy,seed) {
    for(let i=0;i<4+seed%5;i++) {
      const n=hash(seed,i),y=wy+(n%23),right=c.roads(y).at(-1).right;
      const shore=c.bankX(y,right),root=Math.max(shore+(n>>>8)%4,right+c.shoulderWidth(y,false)+3);
      if(root>shore+4)continue;
      const x=Math.round(root),py=t.far-y,h=3+(n>>>16)%5;
      // The half-submerged stalks cluster along the toe of the bank.
      ink(g,x,py+1,3,1,'#486460');
      trace(g,x,py,x-2,py-h+2,'#4c624e');
      trace(g,x,py,x+1,py-h,'#9fa571');
      if(n%3===0)ink(g,x+1,py-h,1,2,'#a09670');
    }
  }

  function riverCurrent(g,c,left,far,width,height,time){
    const near=far-height;
    if(far<c.forkStart || near>=c.cityStart+4400 || left+width<0)return;
    const cityFade=1-eased((near-(c.cityStart+2200))/2200);
    // Sparse, offset ripples drift with the current; each keeps its place in
    // world space so the surface never crawls with the camera.
    const obstructions=[];
    const landing=c.forkEnd+410;
    if(landing>=near-20 && landing<=far+95){
      obstructions.push([-Infinity,289,landing-65,landing+3],[224,241,landing-89,landing-62]);
    }
    if(c.route==='river')for(const site of [15340,21850]){
      if(site<near-40 || site>far+40)continue;
      const edge=Math.ceil(Math.max(...[-48,0,48].map(d=>c.roads(site+d).at(-1).right)));
      const reach=c.bankX(site,edge)+(site===15340?55:46);
      obstructions.push([-Infinity,reach,site-27,site+22]);
    }
    for(let row=Math.floor((near-42)/37);row<=Math.ceil((far+42)/37);row++){
      const rowSeed=hash(row,731),wy=row*37+(rowSeed>>>8)%31;
      if(wy<c.forkStart || wy+28>=c.cityStart+4400)continue;
      const bank=c.bankX(wy,c.roads(wy).at(-1).right);
      if(bank>left+width+38)continue;
      const start=Math.floor(Math.max(left-54,bank-52)/53);
      for(let col=start;col<=Math.floor((left+width)/53);col++){
        const seed=hash(col,row),wx=col*53+seed%49;
        const phase=(time*(.075+(seed%5)*.006)+(seed>>>8)%997/997)%1;
        const crest=Math.sin(Math.PI*phase);
        if(crest<.2)continue;
        const y=Math.round(wy+(seed>>>12)%25-phase*7);
        const shore=c.bankX(y,c.roads(y).at(-1).right);
        const depth=wx-shore;
        if(depth<15 || obstructions.some(([x0,x1,y0,y1])=>wx+28>x0 && wx-3<x1 && y>=y0-4 && y<=y1+4))continue;
        const wind=.5+.5*Math.sin(wx/83+y/117+time*.09);
        const span=Math.round((depth<32?4:8+(seed>>>18)%17)*crest);
        const x=wx-left+phase*2,py=far-y;
        const sunlight=(c.weather?.sun||0)*wind;
        const alpha=cityFade*crest*(.18+.32*wind+.23*sunlight);
        const first=Math.max(1,Math.round(span*.23)),middle=Math.max(1,span-2*first);
        g.globalAlpha=alpha*.72;
        ink(g,x+first,py+2,middle,1,depth<32?'#426264':'#38565a');
        g.globalAlpha=alpha;
        ink(g,x,py,first,1,'#728c83');
        ink(g,x+first,py-1,middle,1,depth<32?'#8fa99a':'#9aafa3');
        ink(g,x+first+middle,py,first,1,'#6f8a82');
        if(span>12 && (seed&3)!==0){
          g.globalAlpha=alpha*.62;
          ink(g,x+first+2,py-2,Math.max(2,first),1,sunlight>.32?'#ffdfae':'#afbaaa');
        }
      }
    }
    g.globalAlpha=1;
    // The current splits around the two outer pilings. Each tail starts in
    // their lee, widens, and loses contrast before it reaches the next pier.
    if(landing>near-10 && landing<far+101){
      for(const post of [204,285])for(let k=0;k<3;k++){
        const phase=(time*.49+k/3+post*.13)%1,d=phase*22;
        const x=post-left,y=far-landing+64+d,w=1+d*.23;
        g.globalAlpha=(1-phase)*.65;
        ink(g,x-w,y,2,1,'#98aaa0');ink(g,x+w,y+1,2,1,'#86a394');
      }
      g.globalAlpha=1;
    }
  }

  // Gulls circle familiar stretches of open water. Their paths are tied to
  // the river rather than to the camera, including when the player doubles
  // back across the expressway. The outer primaries fold later than the elbow.
  function riverBirds(g,c,left,far,width,height,time){
    if(c.landscape(c.distance,1)<.5 || far<c.forkEnd || far-height>=c.cityStart+4400)return;
    const near=far-height;
    const flock=hash(c.seed,1428);
    for(const [site,count] of [[4620+flock%248,1+(flock>>>4)%3],[6850+(flock>>>8)%990,flock%3],[14950+(flock>>>12)%420,(flock>>>16)%4],...c.interchanges.map(j=>[j.end+330+j.key%658,(j.key>>>9)%4])]){
      if(site<near-185 || site>far+185)continue;
      for(let i=0;i<count;i++){
        const angle=time*.46+site*.037+2.05-i*.36;
        const y=site+104*Math.sin(angle)-i*19;
        const shore=c.bankX(y,c.roads(y).at(-1).right);
        const x=shore+29+15*Math.cos(angle)+i*17;
        const sx=x-left,sy=far-y;
        if(sx< -28 || sx>width+28 || sy< -34 || sy>height+34)continue;

        const heading=Math.atan2(-15*Math.sin(angle),104*Math.cos(angle));
        const beat=time*(12+i*.37)+site+i*1.8;
        const effort=eased((Math.sin(time*1.14+site+i*.31)+.23)*2);
        gull(g,sx,sy,width,height,15+3*Math.cos(angle),heading,beat,effort,.32*Math.cos(angle));
      }
    }
  }
  function gull(g,sx,sy,width,height,alt,heading,beat,effort,bank,spread=1,layer=0){
    const cx=width*.5,cy=cameraFoot(height);
    const zoom=lensHeight/(lensHeight-alt),px=cx+(sx-cx)*zoom,py=cy+(sy-cy)*zoom;
    const stroke=Math.sin(beat)*effort,tip=Math.sin(beat-.50)*effort;
    // Sun-side feathers read pale, while the dark tips keep a silhouette
    // over both the deep channel and pale water near the bank.
    function silhouette(shadow){
      g.save();g.translate(Math.round(shadow?sx+alt*.40:px),Math.round(shadow?sy+alt*.28:py));
      g.rotate(heading);g.scale(.28+.72*spread,1);
      const point=(a,b)=>[Math.round(a),Math.round(b)];
      function feather(points,color){
        g.beginPath();points.forEach(([a,b],j)=>{if(j)g.lineTo(a,b);else g.moveTo(a,b);});
        g.closePath();g.fillStyle=shadow?'#324e51':color;g.fill();
      }
      for(const side of [-1,1]){
        const extension=1-side*bank*.23;
        const elbow=point(side*(4.7+.45*stroke)*extension,-.9-1.05*stroke+side*bank);
        const wingtip=point(side*(9.2-1.7*tip*tip)*extension,1.7-2.6*tip+side*bank*2);
        const joint=point(elbow[0]*.42+wingtip[0]*.58,elbow[1]*.42+wingtip[1]*.58+.4);
        feather([[0,-1.4],elbow,wingtip,[joint[0],joint[1]+1.2],[side*3,2],[0,.6]],
          side<0?'#c4c7b8':'#abb7ad');
        feather([joint,wingtip,[wingtip[0]-side,wingtip[1]+1.2],[joint[0],joint[1]+1.2]],'#495b5c');
      }
      feather([[0,-3],[-1.2,-1.5],[-1,2.1],[-1.9,3.8],[1.5,3.8],[.9,2],[1.1,-1.6]],'#dcdaca');
      if(!shadow)ink(g,0,-3,1,1,'#a79870');
      g.restore();
    }

    if(layer<=0){g.save();g.globalAlpha=.37;silhouette(true);g.restore();}
    if(layer>=0)silhouette(false);
  }
  function marketGulls(g,c,left,far,width,height,time,layer){
    const f=c.flock;
    if(!f || f.y>far+32 || f.y<far-height-410)return;
    for(let i=0;i<f.count;i++){
      const phase=f.phase+i*4.28;
      const age=f.at===null?-1:time-f.at-i*.087;
      if(age>3.65)continue;
      const u=Math.max(0,age),side=f.heading||1;
      const rise=eased(u/1.35),flap=eased((u+.02)/.18);
      const speedUp=u-.31*(1-Math.exp(-u/.31));
      const x=f.x+Math.sin(phase)*6+side*(66+i*14)*speedUp;
      const y=f.y+10*(i-.75)+(52+i*9)*speedUp;
      const sx=x-left,sy=far-y;
      const head=1.3*Math.sin(phase+.72*(time-u));
      const heading=head*(1-flap)+side*(.84+.19*rise)*flap;
      const altitude=2+rise*(27+5*i)+1.3*flap*Math.sin(u*17+i);
      g.save();g.globalAlpha*=1-eased((u-2.85)/.8);
      gull(g,sx,sy,width,height,altitude,heading,u*(19+i*.73)-1.1,flap*(1-.83*rise),side*.36*flap,flap,layer);
      g.restore();
    }
  }

  function eased(value) {
    const t=Math.max(0,Math.min(1,value));
    return t*t*(3-2*t);
  }

  const trackStart=15120, points=15620, sidingEnd=16260;
  function trackX(y) {
    return Course.trackX(y);
  }
  function rails(g,x,py,y) {
    if(y%8<2) ink(g,x-3,py,20,1,y%8===0?'#766e60':'#635e53');
    for(const rail of [x,x+12]) {
      ink(g,rail,py,2,1,'#716958'); ink(g,rail,py,1,1,y%132<2?'#7c7e72':'#acae9f');
    }
  }
  function trackBed(g,y,py) {
    const x=trackX(y),spur=y>points && y<=sidingEnd;
    if(x+32>=Course.bankX(y,Course.roads(y).at(-1).right)){
      // Ballast gives way to an open steel girder deck across the estuary.
      ink(g,x-8,py,29,1,'#303f42');ink(g,x-6,py,25,1,'#657173');
      ink(g,x-4,py,21,1,'#3e4747');ink(g,x-7,py,1,1,'#adb09f');
      if(y%58<3)ink(g,x-9,py,31,1,'#85887c');
      rails(g,x,py,y);return;
    }
    const offset=spur?Math.round(33*eased((y-points)/240)):0;
    ink(g,x-6,py,26+offset,1,'#817f71');
    const stone=hash(y,91);
    ink(g,x-7+stone%4,py,3,1,'#747769');
    ink(g,x-4+(stone>>>8)%(22+offset),py,2,1,'#939082');
    if(offset>1) rails(g,x+offset,py,y);
    rails(g,x,py,y);
  }
  function exitIslandRow(g,c,roads,index,y,py,pavement) {
    const left=Math.round(roads[index-1].right),right=Math.round(roads[index].left);
    const width=right-left;
    if(width<=0) {
      // On the service ramp, wait until the new lane has room for a car.
      if((width===0 || (roads[index].id==='service' && width>=-18)) && (y%52===0 || y%52>34))
        ink(g,left,py,2,1,'#a8afa2');
      return;
    }
    ink(g,left,py,width,1,pavement);
    ink(g,left,py,1,1,'#a8afa2');
    ink(g,right-1,py,1,1,'#a8afa2');
    const island=c.dividerAt(roads,index,y);
    // Short paired diagonals lead into the nose, then give way to the curb.
    if(width>4 && width<30) {
      const step=Math.floor((y%29)/2);
      const reach=Math.min(7,Math.floor((width-2)/2),30-width);
      if(step>0 && step<reach) {
        ink(g,left+step,py,1,1,'#939b91');
        ink(g,right-1-step,py,1,1,'#939b91');
      }
    }
    if(!island) return;
    const span=island.right-island.left;
    const embankment=y>c.freewayEnd?Math.round(16*c.landscape(y,2))/16:0;
    ink(g,island.left,py,span,1,mix('#687667','#596c5c',embankment));
    if(span>6 && y>c.freewayEnd){
      // The outside connector climbs onto an embankment. A darker toe,
      // a concrete crown and staggered reflectors follow the actual curve.
      const rise=eased((span-8)/72),toe=Math.ceil((6+Math.sin(y*.018))*rise);
      ink(g,island.left+1,py,toe,1,'#59695e');
      ink(g,island.right-toe,py,toe,1,'#5f705f');
      if(span>22){
        for(const x of [island.left+2,island.right-3]){
          ink(g,x,py,2,1,'#505f59');ink(g,x,py,1,1,y%76<2?'#697673':'#a5aa96');
          if(y%38<3)ink(g,x-1,py,3,1,y%38===0?'#d0cdb2':'#65716a');
        }
      }
    }
    ink(g,island.left,py,Math.min(2,span),1,'#a6aa99');
    ink(g,island.right-1,py,1,1,span>2?'#889483':'#a6aa99');
  }

  function concreteMedianRow(g,wall,y,py,endDistance){
    const {left,right}=wall,width=right-left;
    const section=Math.floor(y/76),along=y%76,grain=hash(section,17);
    // A Jersey barrier has a broad toe, sloping flanks and a narrow flat crown.
    // Roll the crown down into the end shoe without changing the solid footprint.
    const end=Math.max(0,Math.min(1,endDistance/13));
    const flank=Math.floor(Math.min(5,width*.33)*end);
    const crown=left+flank,crownWidth=width-2*flank;
    const face=['#9b9d96','#979b96','#9a9d98'][grain%3];
    const top=['#a9aaa1','#a7a8a0','#aaaca4'][grain%3];
    ink(g,left,py,width,1,'#676f6c');
    ink(g,left,py,flank,1,face);
    ink(g,crown,py,crownWidth,1,top);
    ink(g,crown+crownWidth,py,flank,1,'#848b87');
    if(width>=6){
      ink(g,left,py,1,1,'#78807b');ink(g,right-1,py,1,1,'#656e6c');
      if(flank>=3)ink(g,left+1,py,1,1,'#8b908a');
    }
    if(endDistance<3){
      // The bevel ends on a blunt concrete face, with one inset reflector.
      ink(g,left,py,width,1,endDistance<2?'#757c78':'#939991');
      if(width>=9 && endDistance>=1)ink(g,left+Math.floor(width/2)-1,py,2,1,'#c4a66c');
    }else if(along===0){
      ink(g,left+1,py,width-2,1,'#838983');
    }else if(width>=9 && endDistance>14){
      const chip=10+(grain>>>7)%48;
      if(along===chip || along===chip+1)ink(g,crown-1,py,along===chip?2:1,1,'#939892');
      if(section%3===0 && along>=62 && along<=64){
        ink(g,right-3,py,2,1,along===63?'#bd9e69':'#727972');
      }
    }
  }

  function highwayRow(g,c,t,py,roads) {
    const y=t.far-py;
    const opening=eased((y-c.freewayStart)/(c.freewayEnd-c.freewayStart));
    const tint=Math.round(opening*32)/32;
    const left=Math.round(roads[0].left),right=Math.round(roads[roads.length-1].right);
    const beyond=eased((y-LATE_DISTRICT)/640),destTone=Math.round(beyond*16)/16;
    const westWidth=c.shoulderWidth(y,true),eastWidth=c.shoulderWidth(y,false);
    const setting=c.landscape(y,1),ridge=c.landscape(y,2);
    const woods=Math.round(ridge*24)/24;
    const asphalt=mix(mix('#49474b','#414e57',Math.round(setting*24)/24),'#494c4b',woods);
    if(woods>0)ink(g,t.left,py,TILE,1,mix('#687667','#596c5c',woods));
    const approach=Math.round(24*eased((y-c.cityStart+620)/610)*(c.lake?eased((c.lake.out+620-y)/610):eased((c.desertStart+320-y)/420)))/24;
    const shoulder=mix(mix('#929888','#697571',tint),'#707379',approach);
    riverBank(g,c.bankX(y,right),py,t.left+TILE,y);
    ink(g,left-westWidth,py,westWidth,1,shoulder);
    ink(g,right,py,eastWidth,1,shoulder);
    if(y<c.freewayStart+500) {
      const west=c.walkWidth(y,true),east=c.walkWidth(y,false);
      ink(g,left-westWidth,py,westWidth,1,'#79857a');ink(g,right,py,eastWidth,1,'#79857a');
      ink(g,left-west,py,west,1,shoulder);ink(g,right,py,east,1,shoulder);
    }
    for(const west of [false,true]){
      const apron=c.laybyWidth(y,west);
      if(apron>0)ink(g,west?left-apron:right,py,apron,1,'#555f60');
    }
    if(y>=c.freewayEnd && y<c.cityStart || y>=c.desertStart-100 && !c.dryLake || c.lake && y>=c.lake.out) {
      // Weathered edge beyond the rumble strip, drainage swale and small
      // staggered reflectors. Everything tracks the moving edge of the deck.
      for(const side of [-1,1]){
        const verge=side<0?left-westWidth:right+eastWidth;
        if(side>0 && setting>.86)continue;
        const groove=Math.round((8+2*Math.sin(y*.048)+3*Math.sin(y*.014))*(1-approach));
        if(!groove)continue;
        const stain=hash(y>>1,side+9),roadside=mix('#55655e','#43534c',woods);
          // A mown shoulder falls away into taller grass. Follow the verge
          // through bends and let the cut end at pullouts, water and railings.
          if(woods<.18 && setting<.65){
            const reach=side<0?48:Math.min(48,c.bankX(y,right)-verge-6);
            const lip=groove+2,roll=Math.sin(y/57+side*2)+.6*Math.sin(y/21);
            const span=Math.min(reach-lip,Math.round(16+roll*5.5+(stain>>>7)%3));
            const amount=(1-approach)*(1-woods/.18)*(1-setting/.65);
            if(span>1 && amount>0){
              const turf=(d,w,col)=>ink(g,verge+side*(lip+d)-(side<0?w:0),py,w,1,col);
              g.globalAlpha=.32*amount;
              turf(0,span,'#808666');
              const edge=span-1-Math.round((2+Math.sin(y/9))*span*.17);
              turf(edge,span-edge,'#707f5a');
              if(stain%3===0)turf(edge,Math.min(span-edge,1+(stain>>>9)%4),'#959969');
              g.globalAlpha=1;
            }
          }
        ink(g,verge+(side<0?-groove:0),py,groove,1,mix('#627065','#4f6255',woods));
        ink(g,verge+side*(groove-1),py,1+stain%2,1,roadside);
        if(stain%6===1)ink(g,verge+side*(groove+2),py,2+stain%3,1,mix('#7c856e','#768a69',woods));
        if(woods>.18){
          // The wooded parkway has a shallow grass bank behind a steel
          // guardrail. Rolled ends and post spacing follow the shoulder.
          const relief=eased((woods-.18)/.82)*(1-approach);
          const toe=26+Math.round(Math.sin(y/54)*3+Math.sin(y/23)*1.5);
          const width=Math.ceil((15+5*Math.cos(y*.019))*relief);
          const out=(d,w,color)=>ink(g,verge+side*(toe+d)-(side<0?w:0),py,w,1,color);
          out(0,width,'#536356');out(1,width*.55,'#647460');
          out(width-1,1+stain%2,'#75816a');
          if(stain%7===2)out(2+stain%11,2,'#7e876f');
          if(woods>.66 && approach<.79){
            const line=verge+side*(14+Math.round(5*eased((approach-.6)/.2)));
            ink(g,line+2,py,4,1,'#43574e');
            ink(g,line,py,3,1,'#53615f');ink(g,line+1,py,1,1,'#949f99');
            if(y%17<2)ink(g,line+(side<0?-1:2),py,2,1,'#66756f');
            if(y%85<2)ink(g,line,py,2,1,'#d3c9a5');
          }
        }
      }
    }
    if(y%45===0) {
      ink(g,left-13,py,12,1,mix('#7c887d','#5e6b66',tint));
      ink(g,right+2,py,Math.min(11,eastWidth-2),1,mix('#7c887d','#5e6b66',tint));
    }
    for(const r of roads) {
      const l=Math.round(r.id==='service'?Math.max(roads[1].right,r.left):r.left),rr=Math.round(r.right);
      if(rr<=l) continue;
      const approach=r.id==='river'?'#424d50':'#3a454a';
      const finished=asphalt;
      const pavement=mix(mix(approach,'#40494e',tint),finished,destTone);
      ink(g,l,py,rr-l,1,pavement);
      // A few lanes have old resurfacing cuts. Keep the paint on top.
      const repair=hash(Math.floor(y/278),r.id==='southbound'?21:43);
      const along=y%278-48-repair%117,length=22+(repair>>>6)%38;
      if(r.lanes.length && repair%4===0 && along>=0 && along<length) {
        const lane=r.lanes[(repair>>>12)%r.lanes.length],x=Math.round(lane.x)-12;
        const nick=along<2 || along>length-4?3:0;
        if(x>l+4 && x+26<rr-3) {
          ink(g,x+nick,py,25-nick,1,mix(pavement,'#293338',.23));
          if(along>3 && along<length-4) ink(g,x+24,py,1,1,mix(pavement,'#858a7f',.10));
        }
      }
      for(let i=1;i<r.lanes.length;i++) {
        const a=r.lanes[i-1],b=r.lanes[i];
        if(Math.abs(a.x-b.x)<28) continue;
        const mid=Math.round((a.x+b.x)*.5);
        const dash=y%52,wear=hash(Math.floor(y/52),i+Math.round(r.left/52));
        if(dash===0||dash>34) {
          const chip=(wear%3===0 && dash>=40+wear%6 && dash<44+wear%6)?1:0;
          ink(g,mid+chip,py,2-chip,1,mix(r.id==='river'?'#a7b2a1':'#a4a79a','#c5c6ac',tint));
        }
      }
    }
    // Both district road edges join the motorway at the same world coordinates.
    const curb=mix('#adae96','#90998c',tint);
    ink(g,left-2,py,2,1,curb); ink(g,right,py,2,1,curb);
    ink(g,left+2,py,1,1,mix('#8e998d','#bebfa5',tint));
    ink(g,right-3,py,1,1,mix('#8e998d','#bebfa5',tint));
    if(y>=c.freewayEnd && y%83<5){
      const north=right+3,south=left-6;
      for(const x of [north,south]){
        ink(g,x,py,3,1,y%83===0?'#b5b9a8':'#505e5c');
        if(y%83===1)ink(g,x+1,py,2,1,'#f3df9e');
      }
    }
    if(opening>.18 && y%9<3) {
      const width=Math.round(4*opening*(1-approach));
      ink(g,left-3-width,py,width,1,'#819087'); ink(g,right+3,py,width,1,'#819087');
    }
    const southEnd=Math.round(roads[0].right),northStart=Math.round(roads[1].left);
    const medianWidth=northStart-southEnd;
    const clearance=c.crossoverClearance(y);
    const deck=mix(mix('#3a454a','#40494e',tint),asphalt,destTone);
    ink(g,southEnd,py,medianWidth,1,deck);
    if(clearance>=0) {
      if(y>=c.cityStart-100 && y<c.desertStart){
        const approach=eased((y-c.cityStart+100)/100);
        ink(g,Math.round(southEnd-3+9*approach),py,1,1,'#b49c71');
        ink(g,Math.round(northStart+2-9*approach),py,1,1,'#b49c71');
      }else if(clearance<6) {
        ink(g,southEnd-3,py,1,1,'#bc9e6e'); ink(g,northStart+2,py,1,1,'#bc9e6e');
      }
    } else {
      const offset=medianWidth>=8?3:2;
      ink(g,southEnd-offset,py,1,1,'#bc9e6e'); ink(g,northStart+offset-1,py,1,1,'#bc9e6e');
      const wall=c.dividerAt(roads,1,y);
      if(wall)concreteMedianRow(g,wall,y,py,Math.min(-clearance,y>=c.desertStart-100?Infinity:c.cityStart-100-y));
    }
    if(roads.length===3) exitIslandRow(g,c,roads,2,y,py,deck);
    if(beyond>0 && c.landscape(y,0)>.08) {
      if(y>=trackStart) trackBed(g,y,py);
      if(y>=trackStart) {
        const fence=trackX(y)-12;
        ink(g,fence,py,1,1,'#69746b');if(y%33<2) ink(g,fence-1,py,3,1,'#8a9182');
      }
    }
    if(c.deckAt(y,setting)) {
      // On the causeway, short expansion joints cross the deck in staggered pairs.
      for(let i=0;i<2;i++){
        if(c.jointLine(y,i)===c.jointLine(y-1,i))continue;
        const road=roads[i];
        ink(g,road.left+3,py,road.right-road.left-6,1,i?'#536265':'#535f64');
      }
      if(c.riverWall(y)) {
        const wall=right+eastWidth-2;
        ink(g,wall-1,py,4,1,'#5b6d69');ink(g,wall-1,py,2,1,y%56<2?'#819087':'#afb4a2');
        if(y%80<3) ink(g,wall-1,py,2,1,'#c5ad7e');
      }
    }
  }

  const guideFaces=new Map();
  function guideFace(name) {
    if(guideFaces.has(name))return guideFaces.get(name);
    const route=name==='MILLHAVEN',fork=route || name==='PORT ALDER',advance=name==='RTE 26';
    const tab=name.startsWith('EXIT ');
    if(name.includes('|')){
      const [id,heading,town,side]=name.split('|');
      const face=document.createElement('canvas'),w=face.width=Math.max(53,town.length*4+16),h=face.height=21;
      const b=face.getContext('2d'),paper='#f4efd5';
      bevel(b,0,0,w,h,2,'#becaba');bevel(b,1,1,w-2,h-2,1,'#225747');
      ink(b,3,2,w-6,1,'#32634e');
      // Red crown and fluted blue shield, retroreflective white legend.
      bevel(b,4,3,13,9,2,'#e4dfcc');ink(b,5,4,11,7,'#2f5075');ink(b,5,4,11,1,'#b6574b');
      ink(b,7,11,7,1,'#465e77');label(b,id,id.length===1?9:7,6,paper);
      label(b,heading,21,6,paper);label(b,town,4,14,paper);
      const x=w-8;
      if(side==='turn'){
        trace(b,x-2,17,x+3,12,paper);trace(b,x-1,17,x+3,13,paper);
        ink(b,x,12,4,1,paper);ink(b,x+3,12,1,4,paper);
      }else{
        ink(b,x,11,2,7,paper);ink(b,x-2,13,6,1,paper);ink(b,x-1,12,4,1,paper);
      }
      guideFaces.set(name,face);return face;
    }
    const face=document.createElement('canvas');
    const w=face.width=tab?Math.max(29,name.length*4+5):fork?55:advance?37:name.length*4+15;
    const h=face.height=fork?20:advance?18:tab?9:12;
    const b=face.getContext('2d'),letter='#e9ebd7';
    ink(b,0,0,w,h,'#adbaaa');ink(b,1,1,w-2,h-2,'#345b4c');
    if(route){
      bevel(b,4,2,12,8,2,'#dae1d1');label(b,'26',6,3,'#40504a');
      label(b,'NORTH',20,4,letter);
    }
    if(advance)label(b,'NORTH',4,10,letter);
    label(b,name,tab?3:4,fork?12:advance?3:tab?2:4,letter);
    if(!tab){
      const right=name==='PORT ALDER'||name.endsWith(' RD'),left=name==='EXIT';
      arrow(b,w-7,fork?12:advance?11:6,right?.48:left?-.48:0,-.56,letter);
    }
    guideFaces.set(name,face);return face;
  }

  function visibleRoadSigns(c,near,far) {
    const signs=[];
    const visible=y=>y>=near-72 && y<=far+72;
    const panel=(x,z,name,h)=>({x,z,name,h});
    const add=(y,posts,panels,dir=1)=>signs.push({y,posts,panels,dir});
    // Centres of the concrete feet coincide with the fixture contact points.
    if(visible(c.gate-72))add(c.gate-72,[-17,1],[panel(-23,11,'EXIT',15)]);
    if(visible(c.forkStart-197))add(c.forkStart-197,[-11],[
      panel(-142,32,'MILLHAVEN',25),panel(-85,32,'PORT ALDER',25),panel(-59,57,'EXIT 4',10)]);
    const advance=c.freewayStart-390;
    if(visible(advance-9)){
      const post=Math.round(c.roads(advance)[0].right)+14;
      add(advance-9,[post],[panel(post-4,14,'RTE 26',22)]);
    }
    for(const y of [c.freewayStart-95,c.freewayStart+1550,c.freewayEnd+230]){
      if(!visible(y))continue;
      const roads=c.roads(y),west=Math.round(roads[0].left)-c.shoulderWidth(y,true)-12;
      const east=Math.round(roads.at(-1).right)+c.shoulderWidth(y,false)+26;
      add(y,[west],[panel(west-4,21,'SOUTH',16)],-1);
      add(y+8,[east],[panel(east-31,21,'NORTH',16)]);
    }
    for(const j of c.interchanges){
      const y=j.start-193;
      if(!visible(y))continue;
      const route=(r,turn)=>[r.id,r.dir,r.name.toUpperCase(),turn?'turn':'thru'].join('|');
      const through=route(j.from,false),exit=route(j.to,true),tab='EXIT '+j.number;
      const right=-26-guideFace(exit).width;
      add(y,[-7],[panel(right-guideFace(through).width-4,30,through,30),panel(right,30,exit,30),
        panel(-26-guideFace(tab).width,60,tab,12)]);
    }
    return signs;
  }

  function roadSign(g,sign,left,far,shadow) {
    const {y,posts,panels,dir}=sign;
    const eye=lensHeight,cx=g.canvas.width*.5,cy=cameraFoot(g.canvas.height);
    function project(x,v,z){
      if(shadow)return [Math.round(x-left+.39*z),Math.round(far-v+.28*z)];
      const scale=eye/(eye-z);
      return [Math.round(cx+(x-left-cx)*scale),Math.round(cy+(far-v-cy)*scale)];
    }
    function bar(x1,y1,z1,x2,y2,z2,tint){
      trace(g,...project(x1,y1,z1),...project(x2,y2,z2),shadow?'#344341':tint);
    }
    function quad(points,tint){
      g.fillStyle=shadow?'#344341':tint;
      g.beginPath();points.forEach(([x,v,z],i)=>{
        const p=project(x,v,z);if(i)g.lineTo(...p);else g.moveTo(...p);
      });g.closePath();g.fill();
    }
    const low=panels[0].z,arm=low+5;
    const x1=Math.min(...posts,...panels.map(p=>p.x+3));
    const x2=Math.max(...posts,...panels.map(p=>p.x+guideFace(p.name).width-3));
    const long=x2-x1>55;
    for(const post of posts){
      const [bx,by]=project(post,y,0);
      if(!shadow){
        bevel(g,bx-3,by-3,7,6,1,'#92988b');
        ink(g,bx-2,by-2,5,3,'#b6b6a3');ink(g,bx-1,by-1,3,2,'#596963');
      }
      for(let k=-1;k<=1;k++)bar(post+k,y,0,post+k,y,arm+2,k===-1?'#bbc3b5':k===0?'#85958b':'#52635f');
    }
    function frame(){
      bar(x1,y,arm,x2,y,arm,'#8c9b90');
      if(long){
        bar(x1,y,arm-5,x2,y,arm-5,'#677b74');
        for(let x=x1;x<x2;x+=12)bar(x,y,arm-5,Math.min(x+12,x2),y,arm,'#87968b');
      }
    }
    // Both exit tabs are part of their parent's plane. A small rake gives
    // the sheeting a visible edge as the camera moves directly overhead.
    const back=far-cy>y+(eye-low)*.12*dir;
    const front=dir>0?!back:back;
    if(front || shadow)frame();
    for(const p of panels){
      const face=guideFace(p.name),l=p.x,r=l+face.width,lo=p.z,hi=lo+p.h;
      const fy=z=>y+dir*(-2+(z-low)*.12),by=z=>fy(z)+dir*2;
      const sy=z=>front?fy(z):by(z);
      quad([[l,fy(lo),lo],[l,by(lo),lo],[l,by(hi),hi],[l,fy(hi),hi]],'#68776e');
      quad([[r,fy(lo),lo],[r,by(lo),lo],[r,by(hi),hi],[r,fy(hi),hi]],'#68776e');
      if(shadow || !front){
        quad([[l,sy(lo),lo],[r,sy(lo),lo],[r,sy(hi),hi],[l,sy(hi),hi]],'#89968b');
        for(const f of [.28,.71]){
          const z=lo+p.h*f;bar(l+1,by(z),z,r-1,by(z),z,'#6b7b73');
        }
      }else{
        const [lx,top]=project(l,fy(hi),hi),[rx]=project(r,fy(hi),hi);
        const [bx,bottom]=project(l,fy(lo),lo),[ex]=project(r,fy(lo),lo);
        g.save();
        if(dir<0)g.scale(-1,1);
        for(let py=Math.max(0,Math.min(top,bottom));py<Math.min(g.canvas.height,Math.max(top,bottom));py++){
          const t=(py+.5-top)/(bottom-top),x=Math.round(lx+(bx-lx)*t),end=Math.round(rx+(ex-rx)*t);
          const row=Math.min(face.height-1,Math.floor(t*(eye-hi)/(eye-lo-t*(hi-lo))*face.height));
          g.drawImage(face,0,row,face.width,1,dir>0?x:-end,py,end-x,1);
        }
        g.restore();
      }
      quad([[l,fy(hi),hi],[r,fy(hi),hi],[r,by(hi),hi],[l,by(hi),hi]],'#b9c1b1');
    }
    if(!front && !shadow)frame();
  }

  let signShadowLayer;
  function roadSignShadows(g,signs,left,far,opacity){
    if(!signShadowLayer)signShadowLayer=document.createElement('canvas');
    if(signShadowLayer.width!==g.canvas.width || signShadowLayer.height!==g.canvas.height){
      signShadowLayer.width=g.canvas.width;signShadowLayer.height=g.canvas.height;
    }
    const sg=signShadowLayer.getContext('2d');
    sg.clearRect(0,0,signShadowLayer.width,signShadowLayer.height);
    for(const sign of signs)roadSign(sg,sign,left,far,true);
    g.save();g.globalAlpha=opacity;g.drawImage(signShadowLayer,0,0);g.restore();
  }

  function brickShed(g,x,y,seed) {
    ink(g,x+4,y+5,76,57,'#555a50');
    ink(g,x,y,76,57,'#82675c');
    for(let yy=0;yy<55;yy+=4) {
      ink(g,x+1,y+yy,73,1,'#a08871');
      for(let xx=3+(yy%8);xx<74;xx+=9) ink(g,x+xx,y+yy+1,1,3,'#a08871');
    }
    ink(g,x+3,y+1,71,39,'#888c7f');ink(g,x+4,y+2,68,1,'#b1ad97');
    for(let xx=5;xx<72;xx+=9) ink(g,x+xx,y+4,1,33,'#979989');
    hvac(g,x+8,y+9,17);
    for(let yy=0;yy<2;yy++) {
      const stackX=x+46+yy*12,stackY=y+6+yy*3;
      markFitting(g,stackX,stackY,8,6,12,'brick');
      bevel(g,stackX+2,stackY+3,8,13,2,'#696e62');
      bevel(g,stackX,stackY,8,11,2,'#9e7b65');
      ink(g,stackX+1,stackY+1,6,3,'#4c5852');ink(g,stackX,stackY+6,7,1,'#bb9b79');
    }
    for(let bax=0;bax<2;bax++) {
      ink(g,x+5+bax*25,y+43,21,14,'#4e5752');
      for(let slat=1;slat<14;slat+=3) ink(g,x+6+bax*25,y+43+slat,19,1,'#7a8375');
    }
    ink(g,x-1,y+39,77,3,'#6b7567');
    for(let i=0;i<8;i++) {
      const n=hash(seed,i); ink(g,x+n%67,y+7+(n>>>6)%28,2+n%4,1,'#7d8376');
    }
  }

  function latePlaces(g,c,t) {
    if(t.far<LATE_DISTRICT-125 || !c.route) return;
    const sy=y=>t.far-y;
    const visible=(wy,radius)=>wy>t.near-radius && wy<t.far+radius;
    if(c.landAt(t.near)===0) {
      // A single freight house serves the blind end of the siding.
      if(visible(sidingEnd,110)) {
        const y=sy(sidingEnd), x=trackX(sidingEnd)+53;
        ink(g,x,y-39,86,101,'#828475');
        ink(g,x-3,y-12,9,66,'#b0aa94');ink(g,x-3,y-12,1,66,'#d0c6aa');
        ink(g,x+11,y-15,76,57,'#575d55');
        for(let step=0;step<4;step++) ink(g,x-3+step,y+54+step*2,9-step,2,'#9c9984');
      }
      // Wheel stops at the two stub ends. The through line runs clear.
      for(const wy of [trackStart,sidingEnd]) {
        if(!visible(wy,14)) continue;
        const x=trackX(wy)+(wy===sidingEnd?33:0), y=sy(wy), dir=wy===sidingEnd?1:-1;
        for(const xx of [x,x+12]) {
          trace(g,xx,y+dir*8,xx+2,y,'#555b53');
          ink(g,xx,y-1,3,3,'#65675a');
        }
        ink(g,x-3,y-2,20,3,'#665e50');ink(g,x-3,y-3,20,1,'#a39376');
      }
      if(visible(points+48,18)) {
        const x=trackX(points+48)+24,y=sy(points+48);
        ink(g,x-8,y+1,10,1,'#6d7268');ink(g,x,y,4,4,'#454f49');
        trace(g,x+2,y,x+5,y-5,'#677367');ink(g,x+4,y-6,3,2,'#b3a387');
      }
      return;
    }
    // Reeds follow the waterline. Landmarks occur at specific places on the bank.
    for(let patch=Math.floor((t.near-175)/207);patch<=Math.ceil((t.far+48)/207);patch++) {
      const seed=hash(patch,64),wy=patch*207+seed%125;
      if(wy<LATE_DISTRICT || c.landscape(wy,1)<.96) continue;
      bankReeds(g,c,t,wy,seed);
    }
    for(const wy of [15340,21850]) {
      if(!visible(wy,65) || c.landscape(wy,1)<.98 || c.interchangeAt(wy)) continue;
      const y=sy(wy),right=Math.ceil(Math.max(...[-48,0,48].map(d=>c.roads(wy+d).at(-1).right)));
      const x=c.bankX(wy,right)+4;
      if(wy===15340) {
        ink(g,right+7,y+7,x-right+31,11,'#9b9980');
        ink(g,x-4,y-20,41,43,'#717e71');ink(g,x-1,y-19,34,38,'#a3a38a');
        bevel(g,x+2,y-17,27,27,2,'#82998d');ink(g,x+3,y-16,23,2,'#b6bba4');
        hvac(g,x+5,y-12,17);
        for(let pipe=0;pipe<2;pipe++) {
          const xx=x+33,yy=y-10+pipe*17;
          ink(g,xx,yy+2,15,5,'#5e7978');ink(g,xx,yy,14,5,'#82968a');
          ink(g,xx+2,yy,10,1,'#b5b6a1');ink(g,xx+12,yy-1,3,7,'#566f6c');
          ink(g,xx+17,yy+3,9,1,'#99aaa0');
        }
      } else {
        // A bank abutment supports the gate operator's walkway.
        ink(g,right+6,y-3,x-right+36,10,'#817d68');
        for(let plank=right+7;plank<x+39;plank+=4) ink(g,plank,y-3,3,7,'#a49674');
        ink(g,right+6,y-8,x-right+35,1,'#b4b6a0');
        for(let post=right+7;post<x+41;post+=12) ink(g,post,y-8,1,6,'#758579');
        for(const xx of [x-1,x+16,x+33]){
          bevel(g,xx,y+5,6,20,2,'#637d78');ink(g,xx+1,y+5,4,16,'#a1a58e');
          ink(g,xx+1,y+5,4,2,'#bdbaa0');ink(g,xx+3,y+9,2,9,'#808c7e');
          if(xx===x+33)break;
          ink(g,xx+6,y+12,11,7,'#536e6c');ink(g,xx+6,y+12,11,2,'#8a9584');
          for(let k=0;k<3;k++)ink(g,xx+7+k*3,y+21+(k%2),2,1,'#8fa69a');
        }
      }
    }
  }

  function freewayPlaces(g,c,t) {
    if(!Number.isFinite(c.freewayStart)||t.far<c.freewayStart-620) return;
    const sy=y=>t.far-y;
    const starts=c.freewayStart;
    for(let k=Math.floor((t.near-170)/340);k<=Math.ceil((t.far+170)/340);k++) {
      const wy=k*340+45;
      if(wy<starts+240) continue;
      const roads=c.roads(wy),left=Math.round(roads[0].left),right=Math.round(roads[roads.length-1].right);
      const y=sy(wy),dy=k%2===0?0:14;
      grate(g,left-8,y+15,4,12); grate(g,right+5,y+dy+15,4,12);
      if(k%5===0 && wy<LATE_DISTRICT)bankReeds(g,c,t,wy,hash(k,41));
    }
  }

  function dinerForecourt(g,c,t){
    if(t.far<5658 || t.near>5825 || t.left> -252 || t.left+TILE< -380)return;
    const sy=y=>t.far-y;
    for(let wy=5659;wy<=5824;wy++){
      const {left,right}=c.dinerLot(wy),y=sy(wy);
      if(y<0 || y>=TILE)continue;
      const walk=wy>=5744;
      ink(g,left,y,right-left+1,1,walk?'#98988a':'#50595a');
      ink(g,left,y,1,1,'#727c71');
      ink(g,right-1,y,2,1,walk?'#737e70':'#859080');
      if(wy===5659 || wy===5660)ink(g,left+1,y,right-left,1,wy===5659?'#798277':'#646c67');
    }
    // Three nose-in spaces face the outer edge. The unmarked aisle is wide
    // enough to turn out of a stall and join the street through the curb cut.
    for(const centre of [-369,-343,-317,-291]){
      for(let wy=5666;wy<5713;wy++){
        const x=centre+Math.round((wy-5691)*.235),lot=c.dinerLot(wy);
        if(x<=lot.left+1 || x>=lot.right-1)continue;
        const wear=hash(x,Math.floor(wy/2));
        if(wear%17!==0)ink(g,x,sy(wy),1,1,wear%5?'#a2a393':'#7d857b');
      }
      ink(g,centre+3,sy(5713),5,1,'#a4a697');
    }
    for(let i=0;i<135;i++){
      const n=hash(i,73),x=-375+n%91,wy=5663+(n>>>11)%80;
      const lot=c.dinerLot(wy);
      if(x>lot.left+1 && x<lot.right-2)ink(g,x,sy(wy),1+(n%13===0),1,n%3?'#555e5d':'#465052');
    }
    // Patched tar at the ends of the parking stalls, with two old tyre
    // arcs trace the turning wheels across the asphalt apron.
    trace(g,-372,sy(5667),-357,sy(5668),'#404c4e');
    trace(g,-357,sy(5668),-351,sy(5672),'#444f51');
    for(const wy of [5745,5746])ink(g,-376,sy(wy),91,1,wy===5745?'#69736b':'#b1ae99');
    for(const x of [-358,-337,-316,-295])ink(g,x,sy(5751),1,6,'#818579');
    for(let x=-302;x<=-255;x++){
      const {near,far}=c.dinerEntry(x);
      const street=eased((x+269)/14);
      ink(g,x,sy(far),1,far-near+1,mix('#50595a','#3a454a',Math.round(street*12)/12));
      // Return each curb back into the parcel. The pedestrian slabs end
      // on the outside of these curves and the asphalt reaches the gutter.
      if(x>=c.dinerLot(far).right && x<=-259){
        ink(g,x,sy(far+2),1,2,'#acaf9d');ink(g,x,sy(far),1,1,'#646e67');
      }
      if(x>=c.dinerLot(near).right && x<=-259){
        ink(g,x,sy(near-1),1,2,'#979f8f');ink(g,x,sy(near),1,1,'#636d65');
      }
      for(const offset of [-1,10]){
        const wheel=Math.round((near+far)/2)-6+offset;
        if(x< -264 && hash(x,offset)%5!==0)ink(g,x,sy(wheel),1,1,'#4a5455');
      }
    }
    ink(g,-327,sy(5750),16,4,'#777c72');ink(g,-326,sy(5749),14,2,'#b2b09c');
  }

  // Fan of wiregrass, seed heads, and two low spreading plants. The leaves
  // share the light direction of the trees and grow from a common root.
  const vergePlants=[
    ['..h...l..','..l.sm..l','s..lm..m.','.mlmm.m..','..smms...','...sss...'],
    ['.....h..','..h..l..','..l.m..h','l.m.m.l.','.mmsmm..','..sss...'],
    ['....ll....','..lmml..l.','.lmmmsllm.','mmssmmms..','..sssss...'],
    ['...l...','..lm.ll','lmmsmm.','.ssms..']
  ];
  const vergeHues=[
    {h:'#b7ae79',l:'#989e68',m:'#737f51',s:'#4d634c'},
    {h:'#9da36a',l:'#83955e',m:'#627b50',s:'#425f4b'},
    {h:'#a49e6f',l:'#8e965e',m:'#697a52',s:'#50654a'}
  ];
  function vergeGrass(g,c,t){
    if(t.far<c.forkEnd)return;
    for(let row=Math.floor((t.near-34)/54);row<=Math.ceil((t.far+34)/54);row++){
      for(let col=Math.floor((t.left-40)/66);col<=Math.ceil((t.left+TILE+40)/66);col++){
        const k=hash(col^c.seed,row+741),y=row*54+(k>>>11)%46,x=col*66+k%59;
        if(k%6<3 || y<c.forkEnd+96 || Math.abs(y-5715)<90 || y>c.cityStart-440 && y<c.desertStart+530)continue;
        const roads=c.roads(y),last=roads.at(-1);
        const inner=roads.length>1 && x>roads.at(-2).right+33 && x<last.left-33;
        const open=y>c.freewayEnd+640 && (x<roads[0].left-79 ||
          x>last.right+83 && x<c.bankX(y,last.right)-51 && c.landscape(y,0)<.01);
        if(!inner && !open)continue;
          const py=t.far-y,dry=(k>>>5)%5===0;
        g.save();
          const reach=10+(k>>>15)%13,depth=3+(k>>>6)%9;
          const lean=((k>>>19)%11-5)*.17;
          const hue=vergeHues[dry?0:1+(k>>>9)%2];
          // Three offset, tapering patches of shorter growth feather into
          // the ground. Draw in world coordinates across tile boundaries.
          for(let i=0;i<3;i++){
            const v=hash(k,43+i),offset=i?(i===1?-1:1)*reach*.5:0;
            const r=i?reach*.54:reach*.79,h=i?Math.ceil(depth*.64):depth;
            const cy=py+offset*lean+(i?(v>>>3)%7-3:0);
            for(let j=-h+1;j<h;j++){
              const w=r*Math.sqrt(1-(j/h)**2),edge=hash(v,j>>1);
              const x0=x+offset-w+edge%4-1,dy=cy+j;
              g.globalAlpha=i?.11:.16;
              ink(g,x0,dy,w*2-(edge>>>6)%3,1,dry?'#bba168':'#436448');
              if(edge%3===2 && !(j%2)){
                g.globalAlpha=.29;
                ink(g,x0-1,dy,2+(edge>>>14)%5,1,hue.l);
              }
            }
          }
          const count=(k>>>8)%5;
          for(let i=0;i<count;i++){
            const v=hash(k,i+398),offset=i?((v%25)-12)*reach/17:0;
            const px=Math.round(x+offset),base=Math.round(py+offset*lean+(v>>>8)%7-3);
            const sprite=vergePlants[(v>>>15)%4],flip=(v&8)?1:-1;
            g.globalAlpha=.34;
            ink(g,px-2,base+1,7,1,'#394f44');ink(g,px,base+2,4,1,'#394f44');
            g.globalAlpha=.83;
            for(let j=0;j<sprite.length;j++){
              const line=sprite[j];
              for(let p=0;p<line.length;p++)if(line[p]!=='.')
                ink(g,px+flip*(p-(line.length>>1)),base+1-sprite.length+j,1,1,hue[line[p]]);
          }
        }
        g.restore();
      }
    }
  }
  function forkScene(g,c,t) {
    const sy=y=>t.far-y, nose=c.forkStart;
    if(!Number.isFinite(nose)||t.far<nose-1000) return;
    // The shoreline is continuous. The feeder road approaches the river
    // obliquely before the riverside branch turns to follow the bank.
    for(let py=Math.max(0,sy(nose));py<TILE;py++) {
      riverBank(g,c.bankX(t.far-py,c.roadRight),py,t.left+TILE,t.far-py);
    }
    const limit=Math.min(TILE,sy(nose));
    if(limit<=0||!c.roads) return;
    g.save();g.beginPath();g.rect(t.left,0,TILE,limit);g.clip();
    ink(g,t.left,0,TILE,limit,'#687667');
    for(let py=0;py<limit;py++) {
      const wy=t.far-py, roads=c.roads(wy);
      if(wy>=c.freewayStart) {
        highwayRow(g,c,t,py,roads);
        continue;
      }
      const blend=Math.round(Math.min(1,(wy-nose)/480)*24)/24;
      for(const r of roads) {
        const river=r.id==='river', left=Math.round(r.left), right=Math.round(r.right);
        if(river) {
          riverBank(g,c.bankX(wy,right),py,t.left+TILE,wy);
          ink(g,right,py,c.walkWidth(wy,false),1,'#929888');
        } else {
          const walk=c.walkWidth(wy,true);
          ink(g,left-walk,py,walk,1,'#929888');
        }
        if(wy%45===0) {
          const seam=c.walkWidth(wy,!river)-3;
          if(river) ink(g,right+2,py,seam,1,'#7c887d');
          else ink(g,left-seam-1,py,seam,1,'#7c887d');
        }
        ink(g,left,py,right-left,1,mix('#3c484b',river?'#424d50':'#3a454a',blend));
        if(!river) {ink(g,left-2,py,2,1,'#adae96');ink(g,left+2,py,1,1,'#8e998d');}
        else {ink(g,right,py,2,1,'#adae96');ink(g,right-3,py,1,1,'#8e998d');}
        for(let i=1;i<r.lanes.length;i++) {
          const a=r.lanes[i-1],b=r.lanes[i],mid=Math.round((a.x+b.x)*.5);
          if(Math.abs(a.x-b.x)<30) continue;
          if(a.facing!==b.facing) {
            ink(g,mid-2,py,1,1,'#c0a06e'); ink(g,mid+1,py,1,1,'#c0a06e');
          } else if(wy%52===0 || wy%52>34) ink(g,mid,py,2,1,river?'#a7b2a1':'#a4a79a');
        }
      }
      exitIslandRow(g,c,roads,1,wy,py,mix('#3c484b','#3a454a',blend));
    }
    for(let gx=Math.floor((t.left-12)/10);gx<=Math.floor((t.left+TILE)/10);gx++) {
      for(let gy=Math.floor((t.near-10)/10);gy<=Math.ceil(t.far/10);gy++) {
        const n=hash(gx,gy),x=gx*10+n%10,y=gy*10+(n>>>8)%10;
        if(y<nose) continue;
        const r=c.roads(y),street=r.find(lane=>x>lane.left+5&&x<lane.right-4);
        const inCrossover=c.crossoverClearance(y)>=0 && x>=r[0].right-4 && x<=r[1].left+5;
        if(street || inCrossover) ink(g,x,sy(y),n%4===0?2:1,1,street?.id==='river'?'#485454':'#414e51');
        else if(x>c.bankX(y,r[r.length-1].right)+9) {
          // Broken crests form in wind lanes, with quiet water between them.
          const gust=Math.sin(x/36+y/47)+.65*Math.sin(x/17-y/68);
          if(gust>.12 && n%4===0){
            const span=3+(n>>>8)%7,py=sy(y);
            ink(g,x,py,span,1,'#668382');
            ink(g,x+span,py-1,2,1,'#637f7f');
            if(gust>.83)ink(g,x+1,py,2+(n>>>16)%3,1,'#83988f');
          }
        } else if(n%3===0 && c.terrainAt(x-2,y)==='grass' && c.terrainAt(x+3,y)==='grass')
          ink(g,x,sy(y),2,1,'#73816e');
      }
    }
    vergeGrass(g,c,t);
    const forkEnd=c.forkEnd;
    // A worn shortcut crosses the green between the lunch counter and the levee.
    const greenY=sy(5750);
    if(greenY>-108 && greenY<TILE+26) {
      const x=-64,y=greenY+39;
      for(let r=0;r<10;r++) ink(g,x+7+Math.round(r*.45),y+5+r,9,1,'#969780');
      const parkRoads=c.roads(5750),green=c.dividerAt(parkRoads,1,5750);
      // The eight-pixel path meets a lowered kerb on each side. Leave
      // the asphalt shoulders and their white edge paint uninterrupted.
      for(let x=green.left;x<green.right;x++) {
        const y=sy(c.parkPathY(x));
        const grit=hash(x,11);
        const inset=Math.min(x-green.left,green.right-1-x);
        if(inset<10){
          const wing=Math.max(0,4-inset);
          ink(g,x,y-wing,1,8+wing*2,'#666f65');
          ink(g,x,y+1-wing,1,6+wing*2,inset<4?'#a4a391':'#acaa95');
          if(inset===4 || inset===9)ink(g,x,y+1,1,6,'#828677');
          if(inset===1 || inset===2)ink(g,x,y+1,1,6,'#b1976b');
          if(inset===1)for(let d=1;d<7;d+=2)ink(g,x,y+d,1,1,'#d1b77e');
        }else{
          ink(g,x,y,1,8,'#83836f');
          ink(g,x,y+1,1,5,'#a09c83');
          if(grit%5===0)ink(g,x,y+(grit%2?0:7),1,1,'#75826c');
          if(grit%7===0)ink(g,x,y+2+(grit>>>4)%3,1,1,'#91947c');
        }
      }
      bevel(g,x-3,y-6,27,13,3,'#898b76');
      // Backrest and seat cast separate slatted shadows down the slope.
      for(const post of [3,18]){
        trace(g,x+post,y-4,x+post+7,y+1,'#565e50');
        trace(g,x+post,y+3,x+post+4,y+5,'#565e50');
      }
      for(const slat of [-1,1])ink(g,x+6,y+slat,23,1,'#606857');
      bevel(g,x+3,y+2,23,5,1,'#616957');
      ink(g,x+4,y+4,22,1,'#737963');
    }
    dinerForecourt(g,c,t);
    for(const wy of [4265,4938,5241,5656,5769,6178,7080,7630,7855,8410]){
      if(wy<t.near-45 || wy>t.far+8) continue;
      shoreStones(g,c,t,wy,hash(wy,84));
    }
    if(t.near<5800 && t.far>5640){
      bankReeds(g,c,t,5670,hash(41,2));
      bankReeds(g,c,t,5758,hash(83,6));
    }
    for(let i=Math.floor((t.near-300)/290);i<=Math.ceil(t.far/290);i++) {
      const wy=i*290+hash(i,2)%130;
      if(wy<forkEnd+12||wy>=c.freewayStart-95) continue;
      const [market,river]=c.roads(wy);
      if(!river) continue;
      const marketL=Math.round(market.left);
      if(i%3!==0)bankReeds(g,c,t,wy-62,hash(i,37));
      grate(g,marketL+1,sy(wy-9),5,11);
      surfaceWear(g,marketL+48,sy(wy+23),i);
    }
    if(t.near<forkEnd+600 && t.far>forkEnd+285) {
      // The boathouse sits on pilings, with a plank landing back to the riverbank.
      const y=sy(forkEnd+410);
      const walk=c.roads(forkEnd+410)[1].right+14;
      ink(g,walk,y+51,198-walk,9,'#827b64');
      for(let board=walk;board<198;board+=4) ink(g,board,y+51,3,8,'#a19270');
      ink(g,196,y+39,91,21,'#6b6c5d');
      for(let board=0;board<89;board+=4) ink(g,197+board,y+41,3,14,'#988a6d');
      for(const post of [204,232,260,285]) ink(g,post,y+58,2,6,'#576257');
      ink(g,202,sy(forkEnd+410)+4,77,53,'#495d58');
      const boatY=y+69;
      trace(g,226,y+57,231,boatY-4,'#b5ac8b');
      for(let row=0;row<23;row++){
        const half=Math.min(5,2+Math.floor(row/2),2+Math.floor((22-row)/2));
        ink(g,232-half,boatY-5+row,half*2+1,1,'#364e51');
        ink(g,232-half,boatY-6+row,half*2,1,'#aa7058');
        if(row>2&&row<20) ink(g,233-half,boatY-6+row,half*2-3,1,'#655e50');
      }
      for(const yy of [1,9]) ink(g,229,boatY+yy,6,2,'#b49a76');
    }
    freewayPlaces(g,c,t);
    latePlaces(g,c,t);
    g.restore();
  }

  function cityFront(g,x,y,w,h,kind,seed) {
    const roofs=['#484856','#464e58','#57505a','#444d51'],rim='#73717a';
    ink(g,x+5,y+6,w+2,h+3,'#282e36');
    ink(g,x,y,w,h,'#383943');
    ink(g,x+1,y+1,w-2,h-28,rim);ink(g,x+3,y+3,w-6,h-32,roofs[kind]);
    ink(g,x+5,y+5,w-10,2,'#383d49');
    if(kind===1 || kind===2) {
      const skylight=x+w-34;
      markFitting(g,skylight,y+10,24,12,3,'glass');
      ink(g,skylight,y+12,24,13,'#383e48');
      for(let i=0;i<3;i++){ink(g,skylight+i*8,y+10,7,11,'#69777d');ink(g,skylight+i*8+1,y+11,4,8,'#4e616d');}
    }
    // Tar seams, downpipes and raised stairheads break up the roof planes.
    const edge=kind%2?x+9:x+w-33;
    const roof=roofs[kind];
    for(let yy=22;yy<h-33;yy+=21)ink(g,x+5,y+yy,w-10,1,mix(roof,'#242e37',.36));
    for(let xx=30+seed%12;xx<w-12;xx+=55)ink(g,x+xx,y+4,1,h-34,mix(roof,'#a2a19d',.13));
    if(kind===1 || kind===3){
      const plant=kind===3?28:16;
      markFitting(g,edge,y+15,plant,12,7);
      ink(g,edge+3,y+19,plant+2,12,'#343a43');ink(g,edge,y+15,plant,13,'#696e6d');
      ink(g,edge+1,y+15,plant-2,1,'#92918a');
      for(let i=2;i<plant-2;i+=3)ink(g,edge+i,y+18,1,7,'#434950');
    }
    if(kind===0 || kind===2){
      const roomX=x+Math.floor(w*.44),roomY=y+Math.floor(h*.34);
      markFitting(g,roomX,roomY,32,18,10,'stair');
      ink(g,roomX+3,roomY+5,33,19,'#303640');ink(g,roomX,roomY,32,19,'#626365');
      ink(g,roomX+2,roomY+1,28,13,'#807c78');ink(g,roomX+4,roomY+14,7,5,'#393e46');
      ink(g,roomX+18,roomY+18,2,12,'#86817d');ink(g,roomX+19,roomY+29,9,2,'#636465');
    }
    const front=y+h-26;
    ink(g,x,front-3,w,2,kind===1?'#969093':'#827d7d');
    ink(g,x+1,front-1,w-2,2,'#272f3b');
    for(let row=0;row<2;row++)for(let i=0;i<Math.floor((w-8)/11);i++){
      const xx=x+5+i*11,yy=front+row*11;
      ink(g,xx,yy,7,8,'#242e38');
      const light=hash(seed+i,row)%5>1;
      ink(g,xx+1,yy+1,5,5,light?(i%3?'#b99273':'#d3b68a'):'#4c5864');
      ink(g,xx+3,yy+1,1,5,'#5a5456');
    }
    const door=x+(kind%2?11:w-28);
    ink(g,door-2,front+11,17,15,'#32353e');ink(g,door+1,front+13,10,12,'#8a8271');
    ink(g,door+5,front+13,2,12,'#4e4d50');ink(g,door-3,front+25,18,2,'#8b8782');
    if(kind===2){
      const bx=x+Math.floor(w*.55);
      for(const yy of [front+2,front+13]){
        ink(g,bx,yy,26,2,'#252e35');ink(g,bx,yy-5,26,1,'#777b7a');
        for(let j=0;j<26;j+=5)ink(g,bx+j,yy-4,1,4,'#545d61');
      }
      trace(g,bx+3,front+13,bx+17,front+3,'#727a7b');
    }
    if(kind===0 || kind===1){
      // Street-level glazing spans structural bays. Some shops are closed
      // while the lit lobby and upper apartments stay occupied.
      for(let bx=x+7;bx<x+w-23;bx+=24){
        if(bx<door+14 && bx+19>door-3)continue;
        ink(g,bx-2,front+12,21,12,'#37404a');
        const closed=hash(seed,bx)%4===0;
        ink(g,bx,front+13,16,9,closed?'#60626a':kind?'#878e91':'#af9076');
        if(closed){for(let i=0;i<8;i+=3)ink(g,bx,front+14+i,16,1,'#47515c');}
        else{
          ink(g,bx,front+13,16,2,'#c5b79e');ink(g,bx+8,front+15,1,7,'#4b515d');
          ink(g,bx+2,front+19,4,3,'#5e6165');ink(g,bx+12,front+20,3,2,'#6e6765');
        }
      }
    }
  }

  // The pavement is the reference plane for both the camera and collisions.
  // Storeys rise from that plane toward the lens. A strip at constant height
  // is parallel to the ground, so it can be sampled without splitting quads.
  const towerArt=new Map();
  function towerMaterial(parcel,z,span,base,stone,shade,sideFace,hotel){
    const canvas=document.createElement('canvas');
    canvas.width=sideFace?z:span;canvas.height=sideFace?span:z;
    const b=canvas.getContext('2d');
    // Paint in elevation coordinates, with the lobby at level zero.
    if(sideFace)b.transform(0,1,1,0,0,0);
    // The lens rarely sees all 45 floors. Add five floors to the cached
    // elevation at a time as the camera reveals them.
    const batch=hotel===null?45:60;
    let painted=0;
    return visible=>{
      if(painted<visible && painted<z){
        const top=Math.min(z,Math.ceil(visible/batch)*batch);
        if(hotel===null)towerFloors(b,parcel,span,base,stone,shade,sideFace,painted,top,top===z);
        else midtownFloors(b,parcel,span,base,hotel,shade,sideFace,painted,top,top===z);
        painted=top;
      }
      return canvas;
    };
  }
  // Midtown grew up around hotels. Room bays meet full-height
  // limestone fins or recessed, shaded loggias. Floor
  // heights and the cast shadow under each slab wrap the building corners.
  function midtownFloors(b,p,span,base,hotel,shade,sideFace,start,z,last){
    const seed=p.seed,profile=hotel===0,balcony=hotel===1;
    const palette=profile?['#baa184','#dac6a0','#6e5549','#7d6654']:
      balcony?['#aba38b','#cec4ab','#484945','#615349']:
      ['#708a85','#a3b8a5','#364747','#47827b'];
    const [stone,edge,recess,trim]=palette.map(color=>mix(color,'#20283b',shade));
    const sky=mix(profile?'#645859':balcony?'#58646a':'#3e726e','#192a37',shade);
    const count=Math.max(1,Math.round((span-6)/(profile?19:balcony?29:24)));
    const spacing=(span-6)/count;
    const face=seed+(sideFace?0:401);
    const light=['#d8ab74','#d7c7a3','#b38a6a','#d29b6a','#a3ae9e'];
    ink(b,0,start,span,z-start,stone);
    for(let y=start;y<z;y+=12){
      const floor=(y+base)/12,lobby=floor<2;
      if(!profile || lobby){
        ink(b,0,y,span,11,recess);
        ink(b,0,y,span,2,stone);
        ink(b,0,y+1,span,1,edge);
        ink(b,0,y+9,span,2,'#273337');
      }
      for(let i=0;i<count;i++){
        const x=3+Math.round(i*spacing),w=3+Math.round((i+1)*spacing)-x;
        const n=hash(face+i*17,floor),sun=hash(face,i);
        const lit=n%100<(lobby?56:balcony?25:19);
        const tint=lit?light[(n>>>9)%light.length]:
          floor<5+sun%9?sky:(n&128?'#354950':'#2d414c');
        if(lobby){
          // Bronze-framed double-height storefront glazing.
          ink(b,x,y+1,w-2,10,'#192f38');
          ink(b,x+1,y+2,w-4,8,tint);
          ink(b,x+1,y+7,w-4,3,'#24313e55');
          ink(b,x+(w>>1)-1,y+1,1,10,trim);
          ink(b,x-2,y,3,12,stone);ink(b,x-2,y,1,12,edge);
          if(!floor)ink(b,x+2,y+2,w-5,2,'#322d3266');
        }else if(profile){
          // Pairs of narrow hotel windows behind fluted piers.
          ink(b,x+3,y,w-9,12,recess);
          ink(b,x+3,y+1,w-9,10,'#293740');
          ink(b,x+4,y+2,w-11,8,tint);
          if(lit)ink(b,x+4,y+2,2+n%2,8,'#775745a8');
          ink(b,x+Math.floor((w-3)/2),y+1,1,10,trim);
          ink(b,x+3,y,w-9,1,trim);
          ink(b,x-2,y,1,12,edge);ink(b,x+2,y,1,12,trim);
          if(i%3===1){
            ink(b,x-3,y,1,12,edge);
            ink(b,x-4,y,1,12,'#594c44');
          }
          if(floor%6===2){
            ink(b,x,y,w-3,2,stone);ink(b,x,y+1,w-3,1,edge);
            ink(b,x+4,y+2,w-11,1,trim);
          }
        }else if(balcony){
          // Deep balcony shadow, open sliding doors and iron rails.
          ink(b,x,y+2,w-2,8,'#21313b');
          ink(b,x+2,y+2,w-7,7,tint);
          const curtain=2+((n>>>8)%7);
          ink(b,x+2,y+2,curtain,7,lit?'#8d614e':'#3f4f53');
          ink(b,x+w-7,y+2,2,7,lit?'#906658':'#4b5657');
          ink(b,x+(w>>1),y+2,1,7,'#303e42');
          ink(b,x+1,y+7,w-4,3,'#17283855');
          ink(b,x-2,y+2,2,9,stone);ink(b,x-2,y+2,1,9,edge);
          ink(b,x,y+2,w-2,2,'#704f3ec6');
          for(let k=3;k<w-2;k+=5)ink(b,x+k,y+2,1,3,'#2f4144');
          ink(b,x,y+4,w-2,1,'#998679');
        }else{
          // Ribbon windows with oxidised copper spandrels.
          ink(b,x,y+1,w,3,trim);
          ink(b,x,y+3,w-1,6,tint);
          ink(b,x,y+8,w-1,1,'#192c3766');
          for(let fn=5;fn<w-1;fn+=6)ink(b,x+fn,y+3,1,6,'#243440');
          if(i%3===0){
            ink(b,x-2,y,6,12,stone);ink(b,x-2,y,1,12,edge);
            ink(b,x+4,y,1,12,recess);
          }
          if(floor%5===0)ink(b,x,y+10,w,1,edge);
        }
      }
    }
    // The street side stays in the shadow of the hotel opposite. Upper
    // floors catch a little more of the remaining light over the roofs.
    for(let y=start;y<z && y+base<108;y+=6){
      b.globalAlpha=.3*(1-eased((y+base)/108));
      ink(b,0,y,span,6,'#1a2434');
    }
    b.globalAlpha=1;
    if(!base && !start){
      const door=Math.floor(span*.52);
      ink(b,door-14,0,28,18,'#332f31');ink(b,door-12,1,24,15,'#dfb077');
      ink(b,door-12,1,24,4,'#9a6644');
      for(let u=-6;u<=6;u+=6)ink(b,door+u,0,1,16,'#694f3c');
      ink(b,door-13,12,26,1,'#866341');
    }
    if(last){
      ink(b,0,z-4,span,2,trim);ink(b,0,z-2,span,2,edge);
    }
  }
  function towerFloors(b,parcel,span,base,stone,shade,sideFace,start,z,last){
    const seed=parcel.seed;
    const brick=parcel.kind===2,skin=(seed>>>13)%3;
    const face=stone?(brick?['#765853','#685454','#795c50']:['#827b70','#76736d','#897f72']):
      ['#3a535b','#334956','#40515f'];
    const surface=mix(face[skin],'#182435',shade);
    ink(b,0,start,span,z-start,surface);
    const bay=stone?12:(parcel.seed&32?11:15),floor=9;
    for(let y=start,row=start/floor;y<z;y+=floor,row++){
      const storey=row+base/floor,lobby=storey<2;
      const floorUse=hash(seed,storey);
      const plant=!stone && storey>7 && (storey+(seed>>>18)%5)%14===0;
      for(let x=2,i=0;x<span-3;x+=bay,i++){
        const suite=hash(seed+Math.floor(i/3)*37,storey),pane=hash(i,floorUse);
        const light=!plant && suite%100<(lobby?51:floorUse%7===0?53:14) && pane%11!==0;
        // Each column sees the same opposite building across several
        // floors. The stepped rooflines continue through the mullions.
        const column=Math.floor((x+seed%17)/27),silhouette=hash(column,seed);
        const reflection=3+silhouette%14+(sideFace?2:0);
        const glass=stone?'#374855':storey<reflection?
          ['#48686f','#4b6477','#526876'][skin]:['#2b474f','#2e4254','#354654'][skin];
        const w=Math.min(span-x-2,bay-(stone?4:1));
        const tint=light?['#a0b6b2','#b1aca0','#c5a885','#929f9e','#debf91'][suite%5]:glass;
        ink(b,x,y+1,w,7,'#263440');
        ink(b,x+1,y+2,w-1,lobby?5:4,mix(tint,'#172638',shade*.56));
        if(plant){
          // A recessed mechanical floor interrupts the run of glass.
          ink(b,x+1,y+2,w-1,5,'#243544');
          for(let j=2;j<7;j+=2)ink(b,x+1,y+j,w-1,1,'#485860');
        }else if(light){
          if(suite%2)ink(b,x+1,y+5,w-1,1,'#877a6e');
          const blind=(pane>>>9)%7;
          if(blind<3)ink(b,x+1,y+5-blind,w-1,1+blind,'#766d62aa');
          if(w>6 && (i+row)%3===0){
            ink(b,x+3,y+3,2,2,'#645e59');ink(b,x+2,y+5,4,1,'#786c60');
          }
        }else if(!stone && w>5 && Math.abs(storey-reflection)<1){
          ink(b,x+1,y+2,Math.min(w-2,5+silhouette%4),1,'#728493');
          ink(b,x+w-3,y+3,2,2,'#3c5465');
        }else if(w>5){
          // Window wells catch the sill above. Reflections from lit
          // offices across the street stay dimmer than an occupied suite.
          ink(b,x+1,y+5,w-1,1,stone?'#1d29384f':'#7a92a033');
          if(!stone && storey<reflection && pane%9===0)
            ink(b,x+2,y+3,2+(pane>>>6)%3,1,'#bdad864d');
        }
        if(!stone || lobby)ink(b,x+Math.floor(w*.5),y+1,1,6,'#354350');
        if(stone){
          ink(b,x,y,w,1,brick?'#423b4059':'#a3a09570');
          if(i%3===0){
            ink(b,x-2,y,2,9,mix(brick?'#98776b':'#a19881','#293540',shade));
            ink(b,x-3,y,1,9,'#232e3959');
          }
        }else if(skin===2 && i%4===0)ink(b,x-1,y,1,9,'#7f8e9188');
      }
      if(!stone)ink(b,0,y+8,span,1,mix('#6d7980','#28394b',shade+.12));
    }
    if(base===0 && !start){
      const door=Math.floor(span*.52);
      ink(b,door-12,0,26,15,'#34414a');ink(b,door-9,1,20,11,'#ba9c76');
      ink(b,door,0,2,12,'#4b5053');ink(b,door-13,13,28,2,'#a89c82');
    }
    if(!stone){
      // Reflected sky high on the glass, with a dark podium in the
      // shadow of the next block. The tint continues through setbacks.
      for(let i=start;i<z && base+i<99;i+=3){
        b.globalAlpha=.26*(1-eased((base+i)/99));
        ink(b,0,i,span,3,'#142130');
      }
      b.globalAlpha=1;
    }
    if(last)ink(b,0,z-2,span,2,stone?'#908a7f':'#647780');
  }
  // The podium has one street entrance. Use the same door centre as
  // the pavement below and project a glass canopy over the front steps.
  function lobbyCanopy(g,p,project,hotel){
    const side=p.side,edge=side>0?p.left:p.right;
    const center=p.far-Math.floor((p.far-p.near)*.52);
    const span=14+(p.seed>>>6)%7,depth=9+(p.seed>>>12)%6;
    const q=(u,y,z)=>project(edge-side*u,center+y,z);
    const line=(u,v,z,x,y,h,col)=>trace(g,...q(u,v,z),...q(x,y,h),col);
    if(hotel!=null){
      // Cantilevered marquees with rolled corners and a double brass
      // fascia. Warm lobby light falls across the pavement at the door.
      const [cx,cy]=q(2,0,0);
      g.save();
      g.translate(cx,cy);g.scale(.75,1);
      const glow=g.createRadialGradient(0,0,0,0,0,27);
      glow.addColorStop(0,'#ffca7670');glow.addColorStop(.64,'#e2a45626');glow.addColorStop(1,'#faac4f00');
      g.fillStyle=glow;g.fillRect(-27,-27,54,54);g.restore();
      const dark=['#503838','#47292e','#224446'][hotel];
      const light=['#836344','#794346','#386063'][hotel];
      const e=hotel===1?span-2:span+4,w=hotel===1?depth-3:depth+1;
      const radius=hotel===2?3:6;
      const curve=v=>{
        const r=Math.max(0,Math.abs(v)-e+radius);
        return w-radius+Math.sqrt(Math.max(0,radius*radius-r*r));
      };
      for(let i=-e;i<=e;i++){
        const d=curve(i);
        line(d,i,12,d,i,16,dark);
        line(d,i,13,d,i,13,'#eebd78');
        line(0,i,16,d,i,16,Math.abs(i)===e?'#e2b879':
          hotel===1 && Math.floor((i+e)/4)%2?'#bfa78a':i%8?light:dark);
        line(d-1,i,16,d,i,16,'#a2896c');
      }
      const front=Math.sign(cy-cameraFoot(g.canvas.height))||1;
      for(let h=12;h<16;h++)line(0,front*e,h,w-radius,front*e,h,h===13?'#e1b16b':dark);
      for(const v of [4-e,e-4]){
        line(0,v,23,w-3,v,16,'#463d39');
        line(0,v+1,23,w-3,v+1,16,'#a28c6c');
      }
      return;
    }
    const brass=p.kind%2===0;
    const dark=brass?'#594b46':'#283743',rim=brass?'#af9473':'#728b90';
    for(let i=depth;i>=0;i--){
      const z=16-i*.12;
      line(i,span,z,i,-span,z,brass?(i%3===0?'#726454':'#92816a'):(i%4===2?'#718386':'#526b73'));
    }
    for(let y=-span;y<=span;y+=8)line(0,y,16,depth,y,15,dark);
    line(depth,-span,13,depth,span,13,dark);
    line(depth,-span,14,depth,span,14,rim);
    for(const y of [span-4,4-span]){
      line(0,y,23,depth,y,15,rim);
      line(depth,y-1,13,depth,y+1,13,'#f6d695');
    }
  }
  function towerModel(p,c){
    if(towerArt.has(p))return towerArt.get(p);
    const stone=p.kind%2===0,w=p.right-p.left,h=p.far-p.near;
    // The avenue's towers continue above the lens. Only build what the
    // camera can see, with an articulated podium and occasional setbacks.
    const highRise=p.rise>=.56 || p.far>c.coreStart-190 && p.rise>.29;
    const hotel=c.midtown?hash(p.seed,83)%3:null;
    const floor=c.midtown?12:9;
    const total=highRise?lensHeight:Math.round((36+p.rise*(151+p.seed%88))/floor)*floor;
    const setback=highRise?9*(10+(p.seed>>>7)%9):Math.round(total*.69/9)*9;
    const levels=c.midtown?(hotel===0?[0,24,60,120]:hotel===1?[0,24]:[0,24,84])
      .filter(z=>z<total).concat(total):stone?[0,27,setback,total]:[0,18,total];
    // Deco towers step in from their ends. The ribbon towers run almost
    // the length of a block but recede farther back from the street.
    const setbackX=[[0,7,14,22],[0,5],[0,11,22]][hotel];
    const setbackY=[[0,12,26,43],[0,4],[0,5,10]][hotel];
    const model=[];
    for(let i=0;i<levels.length-1;i++){
      const inset=c.midtown?setbackX[i]:i===0?0:i===1?(stone?7:4):16;
      const ends=c.midtown?Math.min(Math.floor((h-35)/2),setbackY[i]):inset;
      const width=w-inset*2,length=h-ends*2,z=levels[i+1]-levels[i];
      const tier={inset,ends,hotel,low:levels[i],high:levels[i+1],
        sideAt:towerMaterial(p,z,length,levels[i],stone,p.side>0?.12:.31,true,hotel),
        endAt:towerMaterial(p,z,width,levels[i],stone,.24,false,hotel)};
      model.push(tier);
      if(tier.high===lensHeight)continue;
      const roof=document.createElement('canvas');roof.width=width;roof.height=length;
      const r=roof.getContext('2d'),fittings=[];roofFittings.set(r,fittings);
      ink(r,0,0,width,length,stone?'#6a6663':'#57636c');
      ink(r,2,2,width-4,length-4,stone?'#515257':'#404c57');
      for(let line=17;line<length-4;line+=22)ink(r,4,line,width-8,1,'#39434b');
      for(let yy=8;yy<length-7;yy+=7)for(let xx=6;xx<width-6;xx+=8){
        const bit=hash(xx+p.seed,yy);
        if(bit%3===0)ink(r,xx+bit%5,yy+(bit>>>8)%4,1+(bit>>>16)%3,1,stone?'#58595c':'#46535c');
      }
      ink(r,0,0,width,2,'#9c9c91');ink(r,0,0,2,length,'#828888');
      ink(r,width-3,2,2,length-4,'#323e47');ink(r,2,length-3,width-4,2,'#35414a');
      if(c.midtown && i<levels.length-2){
        // Narrow rain channels shadow the foot of the next setback.
        const dx=setbackX[i+1]-inset,dy=Math.min(Math.floor((h-35)/2),setbackY[i+1])-ends;
        ink(r,dx-2,dy-2,width-dx*2+4,length-dy*2+4,'#26313a');
        ink(r,dx-4,dy-3,width-dx*2,2,'#2a333a85');
        ink(r,dx-4,dy-2,2,length-dy*2,'#2b384280');
        if(hotel===0){
          for(const y of [3,length-6]){
            ink(r,3,y,width-6,1,'#8b8174');ink(r,3,y+1,width-6,1,'#453e3c');
          }
        }
      }
      if(i===levels.length-2 && length>=54){
        const variant=hash(p.near,p.seed)%7,px=(p.side>0?14:width-50)+(p.seed%13)-6;
        const py=Math.min(length-46,Math.floor(length*(.20+(p.seed%29)*.012)));
        if(variant===0 || variant===2){
          const unitW=variant===0?31:23,unitX=variant===0?px:px+13;
          markFitting(r,unitX,py,unitW,16,variant===0?8:6);
          ink(r,unitX+4,py+5,unitW,16,'#323d46');ink(r,unitX,py,unitW,17,'#667078');
          ink(r,unitX+1,py+1,unitW-2,1,'#949892');
          for(let dx=3;dx<unitW-3;dx+=2)ink(r,unitX+dx,py+4,1,8,'#424f58');
          if(variant===0){
            bevel(r,unitX+17,py+3,11,11,3,'#47535b');
            for(const [dx,dy] of [[18,7],[19,5],[21,4],[24,4],[26,6],[26,9],[24,11],[20,11],[18,9]])ink(r,unitX+dx,py+dy,2,1,'#748087');
            trace(r,unitX+19,py+6,unitX+24,py+10,'#879194');ink(r,unitX+22,py+7,2,2,'#a4a59d');
          }
          const ductX=unitX+Math.floor(unitW*.55);
          ink(r,ductX,py+17,5,19,'#333e47');ink(r,ductX-1,py+17,4,18,'#798489');
          for(const dy of [21,29])ink(r,ductX-1,py+dy,4,1,'#49565e');
          ink(r,ductX-8,py+32,11,4,'#727d81');ink(r,ductX-10,py+30,4,8,'#4e5c64');
        }else if(variant===1){
          const tx=px+9,ty=py+10;
          markFitting(r,tx,ty,22,22,27,'tank');
          for(const xx of [tx+4,tx+17])ink(r,xx,ty+2,2,18,'#313e46');
          trace(r,tx+11,ty+11,tx+11,ty+25,'#889392');
          trace(r,tx+11,ty+25,tx+2,ty+25,'#657278');
        }else if(variant===3){
          for(const [ox,oy] of [[8,10],[25,27]]){
            markFitting(r,px+ox,py+oy,18,13,4,'glass');
            bevel(r,px+ox,py+oy,18,13,3,'#59676a');ink(r,px+2+ox,py+oy+2,13,8,'#758b89');
            ink(r,px+3+ox,py+oy+2,2,5,'#a3aaa0');ink(r,px+ox+1,py+oy+10,16,1,'#38464b');
          }
          trace(r,px+18,py+20,px+24,py+27,'#727a78');
        }else if(variant===4){
          // Clerestory over a stair core.
          const x=p.side>0?11:width-36,y=10+(p.seed>>>5)%9;
          const len=Math.min(length-y-8,68+(p.seed>>>7)%39);
          ink(r,x-3,y-3,31,len+6,'#343c42');
          ink(r,x-2,y-2,29,len+4,'#607174');
          markFitting(r,x,y,25,len,6,'glass');
          ink(r,x,y,25,len,'#323f4b');
          for(let u=0;u<2;u++)for(let k=1;k<len-7;k+=8){
            ink(r,x+1+12*u,y+k,11,7,u?'#466170':'#788f93');
            ink(r,x+1+12*u,y+k,11,1,'#9ca6a2');
            ink(r,x+4+12*u,y+k+1,2,6,'#7d939a');
          }
        }else if(variant===5){
          // Rainwater marks running into a scupper on the low side.
          const x=p.side>0?6:width-7;
          for(const y of [13,length-17]){
            for(let k=-8;k<=8;k++){
              const w=2+Math.round((8-Math.abs(k))*(1+hash(y,k)%4*.6));
              ink(r,x+(p.side>0?0:-w),y+k,w,1,'#1c26362f');
            }
            ink(r,x-2,y-2,5,5,'#686f72');ink(r,x-1,y-1,3,3,'#28323b');
            ink(r,x,y-1,1,3,'#525b61');
          }
        }
        const stairX=p.side>0?Math.min(width-36,Math.max(62,width*.39)):Math.max(4,Math.min(width-94,width*.29)),stairY=Math.min(length-31,length*.68);
        markFitting(r,stairX,stairY,32,24,13,'stair');
        ink(r,stairX+4,stairY+7,32,23,'#333c44');ink(r,stairX,stairY,32,25,'#697075');
        ink(r,stairX+2,stairY+2,28,18,'#888981');ink(r,stairX+13,stairY+19,8,6,'#404950');
        const vents=[[11,68],[30],[11,47],[],[],[],[11,38]][variant];
        for(const vent of vents){
          const vx=width*.37+vent,vy=length*.24;
          if(vx>width-15 || Math.abs(vx-px-18)<32 || vy+10>=stairY)continue;
          markFitting(r,vx,vy,7,8,3);
          bevel(r,vx,vy+2,7,5,1,'#38444a');
          ink(r,vx+1,vy,5,3,'#727f80');ink(r,vx+2,vy+1,3,1,'#c0bdab');
          ink(r,vx+1,vy+6,5,1,'#303b42');
        }
      }
      splitFittings(roof,fittings,true);
      tier.roof=roof;tier.fittings=fittings;
    }
    if(towerArt.size>=18)towerArt.delete(towerArt.keys().next().value);
    towerArt.set(p,model);return model;
  }
  const lowBuildings=new WeakMap(),shopSigns=new Map();
  // Condensed enamel sign lettering with wider counters for steep views.
  const signLetters={
    A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],D:[30,17,17,17,17,17,30],
    E:[31,16,16,30,16,16,31],I:[31,4,4,4,4,4,31],K:[17,18,20,24,20,18,17],
    L:[16,16,16,16,16,16,31],M:[17,27,21,21,17,17,17],N:[17,25,25,21,19,19,17],
    O:[14,17,17,17,17,17,14],R:[30,17,17,30,20,18,17],S:[15,16,16,14,1,1,30],
    T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],"'":[4,4,8,0,0,0,0]
  };
  function roofSign(g,p,project,groundY,z,eye){
    const diner=p.style==='counter';
    const name=diner?"LOU'S DINER":"BELL'S MARKET";
    let face=shopSigns.get(name);
    if(!face){
      face=document.createElement('canvas');face.width=name.length*8+5;face.height=19;
      const b=face.getContext('2d'),w=face.width;
      ink(b,0,0,w,19,diner?'#a19989':'#a5ae95');
      ink(b,1,1,w-2,17,diner?'#8e503e':'#34564b');
      ink(b,2,2,w-4,1,diner?'#c99372':'#688274');
      ink(b,2,16,w-4,1,diner?'#653b34':'#263f38');
      for(let i=0;i<name.length;i++){
        if(name[i]===' ')continue;
        const glyph=signLetters[name[i]];
        for(let row=0;row<11;row++){
          const bits=glyph[Math.floor((row+.5)*7/11)];
          for(let col=0;col<5;col++){
            if(bits&(16>>col))ink(b,4+i*8+col,4+row,2,1,diner?'#fff0c9':'#fff1c9');
          }
        }
      }
      for(const x of [3,w-4])ink(b,x,14,1,1,'#b9b9a4');
      shopSigns.set(name,face);
    }
    const span=diner?78:96,cx=(p.left+p.right)*.5;
    const l=cx-span/2,r=cx+span/2,y=p.near+14;
    const low=z+5,high=low+(diner?17:14),thick=2,rake=diner?9:11;
    const front=groundY<y+(eye-low)*rake/(high-low);
    const plane=(points,color)=>{
      g.fillStyle=color;g.beginPath();
      points.forEach(([x,v,h],i)=>{const [px,py]=project(x,v,h);if(i)g.lineTo(px,py);else g.moveTo(px,py);});
      g.closePath();g.fill();
    };
    const beam=(a,b,color)=>trace(g,...project(...a),...project(...b),color);
    // Steel feet sit on the parapet, with a raker running back onto the roof.
    // Clip the cast shadow to the roof plane at the building's footprint.
    g.save();g.beginPath();
    [[p.left,p.near],[p.left,p.far],[p.right,p.far],[p.right,p.near]].forEach(([x,v],i)=>{
      const [px,py]=project(x,v,z);if(i)g.lineTo(px,py);else g.moveTo(px,py);
    });g.closePath();g.clip();
    plane([[l+3,y-2,z],[r+3,y-2,z],[r+12,y-9,z],[l+12,y-9,z]],'rgba(51,49,44,.28)');
    g.restore();
    for(const post of [l+8,r-8]){
      plane([[post-2,y-1,z],[post+2,y-1,z],[post+2,y+2,z],[post-2,y+2,z]],'#686e64');
      beam([post,y+9,z],[post,y+2,low+5],'#6a736c');
      beam([post,y,z],[post,y,low+1],'#505c56');
      beam([post-1,y,z],[post-1,y,low+1],'#bdbea8');
    }
    const sideY=front?y:y+thick;
    const [tx,ty]=project(l,sideY+rake,high),[bx,by]=project(l,sideY,low);
    const [tr]=project(r,sideY+rake,high),[br]=project(r,sideY,low);
    plane([[l,y,low],[l,y+thick,low],[l,y+thick+rake,high],[l,y+rake,high]],'#5f685e');
    plane([[r,y,low],[r,y+thick,low],[r,y+thick+rake,high],[r,y+rake,high]],'#5f685e');
    if(front && by>ty){
      const start=Math.max(0,Math.ceil(ty-.5)),end=Math.min(g.canvas.height,Math.ceil(by-.5));
      for(let sy=start;sy<end;sy++){
        const t=(sy+.5-ty)/(by-ty),x=Math.round(tx+(bx-tx)*t),ex=Math.round(tr+(br-tr)*t);
        const row=Math.min(face.height-1,Math.floor(t*face.height));
        g.drawImage(face,0,row,face.width,1,x,sy,Math.max(1,ex-x),1);
      }
    }else if(!front){
      plane([[l,sideY,low],[r,sideY,low],[r,sideY+rake,high],[l,sideY+rake,high]],'#748078');
      for(const post of [l+8,r-8])beam([post,sideY,low],[post,sideY+rake,high],'#535e59');
    }
    plane([[l,y+rake,high],[r,y+rake,high],[r,y+thick+rake,high],[l,y+thick+rake,high]],'#c3c4aa');
    beam([l,y+rake,high],[r,y+rake,high],'#d0cbb3');
  }
  function dinerExhaust(g,p,project,z){
    const x=p.left+9,y=p.far-20;
    const point=(u,v,h)=>project(x+u,y+v,z+h).map(Math.round);
    function metal(points,color){
      g.fillStyle=color;g.beginPath();
      points.forEach((v,i)=>{const pos=point(...v);if(i)g.lineTo(...pos);else g.moveTo(...pos);});
      g.closePath();g.fill();
    }
    function line(a,b,color){trace(g,...point(...a),...point(...b),color);}
    // The sheet-metal curb is flashed into the membrane. A raised rain hood
    // overhangs the louver opening on the street side.
    metal([[1,-9,0],[22,-9,0],[22,6,0],[1,6,0]],'#898774');
    metal([[-1,-7,0],[20,-7,0],[20,7,0],[-1,7,0]],'#767c6f');
    const corners=[[1,-5],[18,-5],[18,5],[1,5]];
    const shade=['#67766f','#566860','#879287','#7f8b7c'];
    for(let i=0;i<4;i++){
      const a=corners[i],b=corners[(i+1)%4];
      metal([[...a,0],[...b,0],[...b,9],[...a,9]],shade[i]);
    }
    for(const h of [3,6])line([18,-4,h],[18,4,h],'#a7af9c');
    metal([[0,-6,9],[19,-6,9],[19,6,9],[0,6,9]],'#75847a');
    metal([[0,-6,9],[19,-6,9],[18,0,11],[1,0,11]],'#9da796');
    metal([[1,0,11],[18,0,11],[19,6,9],[0,6,9]],'#b6baa7');
    line([1,0,11],[18,0,11],'#c6c8b4');
  }
  function parkBench(g,left,far){
    const bx=-64-left,by=far-5711;
    if(bx<-34 || bx>g.canvas.width+15 || by<-25 || by>g.canvas.height+25)return;
    const cx=g.canvas.width*.5,cy=cameraFoot(g.canvas.height);
    const point=(x,y,z)=>{const k=lensHeight/(lensHeight-z);return [cx+(bx+x-cx)*k,cy+(by+y-cy)*k];};
    const beam=(a,b,color)=>trace(g,...point(...a),...point(...b),color);
    for(const x of [3,18]){
      beam([x,3,0],[x,3,5],'#4f574d');beam([x,-3,0],[x,-4,10],'#485248');
    }
    for(const y of [-1,1,3]){
      beam([0,y,5],[22,y,5],'#927c60');beam([0,y+1,5],[22,y+1,5],'#75634f');
    }
    for(const z of [7,9]){
      beam([0,-4,z],[22,-4,z],'#89755c');
      beam([0,-4,z+1],[22,-4,z+1],'#b49e7e');
    }
  }
  function lowBuilding(p){
    if(lowBuildings.has(p))return lowBuildings.get(p);
    const w=p.right-p.left,h=p.far-p.near,style=p.style||(p.freight?'loading':'block');
    const depth={market:34,shop:23,counter:21,warehouse:27,depot:22,freight:21,boathouse:18,shelter:11,loading:27,block:34}[style];
    const z=depth+(style==='block'?(p.seed%3)*8:0);
    function surface(width,height){
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;return canvas;
    }
    // Reuse the painted shopfronts, roof equipment and dock doors. Separate
    // the front elevation from its roof before projecting the two planes.
    const art=surface(w,h+5),g=art.getContext('2d'),fittings=[];let roofHeight;
    roofFittings.set(g,fittings);
    if(style==='block'){
      cityFront(g,0,0,w,h,p.kind,p.seed%893);roofHeight=h-27;
    }else if(['depot','warehouse','loading'].includes(style)){
      const loading=style==='loading';
      g.save();g.scale(loading?w/128:1,loading?h/75:1);depot(g,0,0,style!=='depot',p.seed);g.restore();roofHeight=Math.round(h*.75);
    }else if(style==='boathouse'){
      boathouse(g,0,0);roofHeight=27;
    }else if(style==='freight'){
      brickShed(g,0,0,7);roofHeight=39;
    }else if(style==='shelter'){
      shelter(g,0,0);roofHeight=4;
    }else{
      building(g,0,0,w,h-3,style==='market'?27:style==='counter'?83:61,style==='market'?'MARKET':style==='counter'?'DINER':null);
      roofHeight=h-20;
    }
    const roof=surface(w,h),rg=roof.getContext('2d');rg.imageSmoothingEnabled=false;
    rg.drawImage(art,0,0,w,roofHeight,0,0,w,h);
    const front=surface(w,z),fg=front.getContext('2d');fg.imageSmoothingEnabled=false;
    fg.translate(0,z);fg.scale(1,-1);fg.drawImage(art,0,roofHeight,w,h-roofHeight,0,0,w,z);
    const side=surface(z,h),sg=side.getContext('2d'),back=surface(w,z),bg=back.getContext('2d');
    function masonry(b,length){
      const metal=['depot','warehouse','boathouse','freight','loading'].includes(style);
      const city=style==='block',base=city?'#625b5a':metal?'#7f8174':style==='market'?'#998d79':'#938a7c';
      ink(b,0,0,length,z,base);
      if(style==='shelter'){
        ink(b,0,2,length,z-4,'#708f87');ink(b,1,3,length-2,2,'#adc2ad');
      }else if(metal){
        for(let x=3;x<length;x+=5)ink(b,x,1,1,z-2,'#6e746d');
        ink(b,3,4,9,12,'#4c5e5c');ink(b,4,5,7,7,'#98aaa0');
      }else{
        for(let y=3;y<z;y+=4){
          ink(b,0,y,length,1,city?'#5a5354':'#827b6d');
          for(let x=(y%8<4?3:8);x<length;x+=11)ink(b,x,y+1,1,3,city?'#6e6260':'#a19581');
        }
        for(let x=10;x<length-9;x+=city?17:29){
          for(let yy=city?7:z-12;yy<z-5;yy+=13){
            const lit=city && hash(x+yy,p.seed)%5>=2;
            ink(b,x,yy,8,8,'#464e50');ink(b,x+1,yy+2,6,5,lit?'#cba47f':city?'#586974':'#849a96');
            ink(b,x+4,yy+2,1,5,'#5c6261');ink(b,x-1,yy-1,10,2,city?'#807977':'#b7a992');
          }
        }
      }
      ink(b,0,0,length,2,city?'#444851':'#676e66');
      ink(b,0,z-3,length,3,metal?'#939b91':city?'#96918b':'#b4af9e');
      if(style==='market'){
        ink(b,8,2,13,13,'#60685f');ink(b,9,3,11,11,'#7c8276');ink(b,17,6,2,1,'#c3baa2');
        ink(b,25,3,5,6,'#727b71');ink(b,27,9,1,7,'#aba891');
      }
    }
    sg.transform(0,1,1,0,0,0);masonry(sg,h);masonry(bg,w);
    if(!p.style)for(const canvas of [roof,front,side,back]){
      const b=canvas.getContext('2d');b.save();b.setTransform(1,0,0,1,0,0);
      b.fillStyle='rgba(18,27,46,.22)';b.fillRect(0,0,canvas.width,canvas.height);b.restore();
    }
    for(const f of fittings){f.y*=h/roofHeight;f.h*=h/roofHeight;}
    splitFittings(roof,fittings,!p.style);
    const model=[{inset:0,low:0,high:z,side,end:front,back,roof,fittings}];lowBuildings.set(p,model);return model;
  }
  // Separate the cap artwork once. Painting it on the roof and again at
  // height leaves a second fan, vent or skylight exposed at oblique angles.
  function splitFittings(roof,fittings,city){
    const r=roof.getContext('2d');
    for(const f of fittings){
      f.x=Math.round(f.x);f.y=Math.round(f.y);
      f.w=Math.min(roof.width-f.x,Math.round(f.w));
      f.h=Math.min(roof.height-f.y,Math.round(f.h));
      if(f.housing==='tank' || f.w<1 || f.h<1)continue;
      const cap=f.cap=document.createElement('canvas');
      cap.width=f.w;cap.height=f.h;
      cap.getContext('2d').drawImage(roof,f.x,f.y,f.w,f.h,0,0,f.w,f.h);
    }
    for(const f of fittings){
      if(!f.cap)continue;
      ink(r,f.x,f.y,f.w,f.h,city?'#313c47':'#575c55');
      ink(r,f.x-1,f.y+1,1,f.h-1,city?'#747771':'#a49e8d');
      ink(r,f.x+1,f.y+f.h,f.w,1,city?'#283741':'#535c57');
    }
  }
  function roofTank(g,x,y,z,eyeX,eyeY,project){
    // Four braced legs carry a timber cylinder with steel hoops. Facing
    // staves and the shallow cap converge toward the same eye as the tower.
    const q=(u,v,h)=>project(x+u,y+v,z+h).map(Math.round);
    const center=q(0,0,10);
    if(center[0]<-70||center[0]>g.canvas.width+70||center[1]<-70||center[1]>g.canvas.height+70)return;
    const corners=[[-6,-6],[6,-6],[6,6],[-6,6]];
    for(let i=0;i<4;i++){
      const [a,b]=corners[i],[c,d]=corners[(i+1)%4];
      trace(g,...q(a,b,0),...q(a,b,10),'#323e44');
      trace(g,...q(a+1,b,0),...q(a+1,b,10),'#86908c');
      trace(g,...q(a,b,1),...q(c,d,9),'#5b686e');
      trace(g,...q(c,d,1),...q(a,b,9),'#48525b');
    }
    const rim=(i,r,h)=>q(Math.cos(i*Math.PI/8)*r,Math.sin(i*Math.PI/8)*r,h);
    const peak=q(0,0,27);
    for(let i=0;i<16;i++){
      const a=(i+.5)*Math.PI/8,dx=Math.cos(a),dy=Math.sin(a);
      if(dx*(eyeX-x)+dy*(eyeY-y)<10)continue;
      const bright=.5+.5*(-.78*dx+.6*dy);
      const wood=mix('#4a4142','#a3866c',Math.round(bright*8)/10+(i%3)*.05);
      surface(g,[rim(i,10,9),rim(i+1,10,9),rim(i+1,10,23),rim(i,10,23)],wood);
      for(const h of [10,15,21])trace(g,...rim(i,10,h),...rim(i+1,10,h),'#3b4449');
    }
    for(let i=0;i<16;i++){
      const a=(i+.5)*Math.PI/8,light=Math.round(5-4*Math.cos(a)+3*Math.sin(a))/10;
      const edge=rim(i,11,23);
      surface(g,[edge,rim(i+1,11,23),peak],mix('#47545c','#a8aca3',light));
      if(i%4===0)trace(g,...edge,...peak,'#69787c');
    }
    ink(g,peak[0]-1,peak[1]-1,3,2,'#c0bca4');
  }
  function drawFittings(g,tier,left,far,eyeX,eyeY,project,city){
    for(const f of tier.fittings){
      const x=left+f.x,y=far-f.y,w=Math.min(f.w,tier.roof.width-f.x),h=Math.min(f.h,tier.roof.height-f.y);
      if(w<=0 || h<=0)continue;
      const base=tier.high,top=base+f.rise;
      if(f.housing==='tank'){
        roofTank(g,x+w/2,y-h/2,base,eyeX,eyeY,project);
        continue;
      }
      const a=project(x,y,top),b=project(x+w,y-h,top);
      if(a[0]>g.canvas.width+30 || b[0]<-30 || a[1]>g.canvas.height+30 || b[1]<-30)continue;
      const metal=f.housing==='metal',brick=f.housing==='brick';
      const tint=city?'#47515b':brick?'#876d5c':'#788579';
      const plane=(points,color)=>{
        g.fillStyle=color;g.beginPath();
        points.forEach(([u,v,z],i)=>{const [px,py]=project(u,v,z);if(i)g.lineTo(px,py);else g.moveTo(px,py);});
        g.closePath();g.fill();
      };
      const line=(u,v,z,ex,ey,ez,color)=>trace(g,...project(u,v,z),...project(ex,ey,ez),color);
      if(eyeX<x || eyeX>x+w){
        const edge=eyeX<x?x:x+w;
        plane([[edge,y,top],[edge,y-h,top],[edge,y-h,base],[edge,y,base]],mix(tint,'#253237',.29));
        if(metal)for(let v=3;v<h-1;v+=4)line(edge,y-v,base+1,edge,y-v,top-1,tint);
      }
      if(eyeY>y || eyeY<y-h){
        const edge=eyeY>y?y:y-h;
        plane([[x,edge,top],[x+w,edge,top],[x+w,edge,base],[x,edge,base]],tint);
        if(metal || brick)for(let z=2;z<f.rise-1;z+=3)line(x+2,edge,base+z,x+w-2,edge,base+z,mix(tint,'#283138',.37));
        if(f.housing==='stair')plane([[x+4,edge,base],[x+10,edge,base],[x+10,edge,top-2],[x+4,edge,top-2]],'#39454e');
      }
      const px=Math.round(a[0]),py=Math.round(a[1]);
      g.drawImage(f.cap,px,py,Math.round(b[0])-px,Math.round(b[1])-py);
    }
  }
  function drawArchitecture(g,c,left,far,width,height){
    const eye=lensHeight,cx=width*.5,cy=cameraFoot(height);
    const groundX=left+cx,groundY=far-cy;
    // The nearest bases occlude farther faces. Only camera-facing walls
    // can be seen; the back of a block never draws through its roof.
    const parcels=(c.buildings||[]).filter(p=>(!p.route || p.route===c.route) && p.far>far-height-45 && p.near<far+45 && p.left<left+width+4 && p.right>left-4);
    if(far>=c.cityStart-1030 && far-height<c.desertStart+(c.dryLake?0:1050)){
      for(const p of c.cityParcels(far-height-220,far+110))if(p.left<left+width+2 && p.right>left-2)parcels.push(p);
    }
    if(!parcels.length)return;
    const depth=p=>Math.hypot(Math.max(p.left-groundX,0,groundX-p.right),Math.max(p.near-groundY,0,groundY-p.far));
    parcels.sort((a,b)=>depth(b)-depth(a));
    for(const p of parcels){
      const project=(x,y,z)=>{
        const scale=eye/(eye-z);
        return [cx+(x-left-cx)*scale,cy+(far-y-cy)*scale];
      };
      // Keep the original City Limits brick blocks along Midtown's straight
      // approach. Corner shops still wrap around the newer crossing ramps.
      const oldBlock=c.midtown && p.near<c.oldQuarterStart && !p.corner && !p.edgeSite;
      const local=!oldBlock && typeof Neighborhood!=='undefined' && Neighborhood.frontage(p,c);
      for(const tier of (local?Neighborhood.model(p,c,splitFittings):
          !p.depth && !p.freight && p.rise>.15?towerModel(p,c):lowBuilding(p))){
        const ends=tier.ends??tier.inset;
        const a=p.left+tier.inset,b=p.right-tier.inset,n=p.far-ends,s=p.near+ends;
        // Clip a continuing wall at its last visible storey. Evaluating a
        // point at lens height directly would divide by zero. Preserve the
        // original texture scale so the windows stay put when steering.
        let high=tier.high;
        if(!tier.roof){
          const clip=Math.max((a-groundX)/(cx+2),(groundX-b)/(cx+2),
            (s-groundY)/(cy+2),(groundY-n)/Math.max(1,height-cy+2),.001);
          high=eye*(1-clip);
          if(high<=tier.low)continue;
        }
        const textureScale=(high-tier.low)/(tier.high-tier.low);
        const [x0,y0]=project(a,n,tier.low),[x1,y1]=project(b,s,tier.low);
        const [x2,y2]=project(a,n,high),[x3,y3]=project(b,s,high);
        if(Math.min(x0,x2)>width || Math.max(x1,x3)<0 || Math.min(y0,y2)>height || Math.max(y1,y3)<0)continue;
        if(groundX<a || groundX>b){
          const side=tier.sideAt?tier.sideAt(high-tier.low):tier.side;
          const lo=groundX<a?x0:x1,hi=groundX<a?x2:x3,delta=hi-lo;
          for(let x=Math.max(0,Math.ceil(Math.min(lo,hi)-.5));x<Math.min(width,Math.ceil(Math.max(lo,hi)-.5));x++){
            const t=(x+.5-lo)/delta,top=Math.round(y0+(y2-y0)*t),bottom=Math.round(y1+(y3-y1)*t);
            const u=t*(eye-tier.low)/(eye-high+t*(high-tier.low))*textureScale;
            const sx=Math.min(side.width-1,Math.max(0,Math.floor(u*side.width)));
            g.drawImage(side,sx,0,1,side.height,x,top,1,bottom-top);
          }
        }
        if(groundY>=n || groundY<=s){
          const face=tier.endAt?tier.endAt(high-tier.low):groundY>=n && tier.back?tier.back:tier.end;
          const lo=groundY>=n?y0:y1,hi=groundY>=n?y2:y3,delta=hi-lo;
          for(let y=Math.max(0,Math.ceil(Math.min(lo,hi)-.5));y<Math.min(height,Math.ceil(Math.max(lo,hi)-.5));y++){
            const t=(y+.5-lo)/delta,l=Math.round(x0+(x2-x0)*t),r=Math.round(x1+(x3-x1)*t);
            const u=t*(eye-tier.low)/(eye-high+t*(high-tier.low))*textureScale;
            const sy=Math.min(face.height-1,Math.max(0,Math.floor(u*face.height)));
            g.drawImage(face,0,sy,face.width,1,l,y,r-l,1);
          }
        }
        if(!tier.roof)continue;
        const lx=Math.round(x2),ty=Math.round(y2);
        g.drawImage(tier.roof,lx,ty,Math.round(x3)-lx,Math.round(y3)-ty);
        drawFittings(g,tier,a,n,groundX,groundY,project,!p.style);
        if(local)Neighborhood.canopy(g,p,tier,project);
        if(!p.depth && p.rise>.15 && !p.freight && !tier.low && p.near>=c.freightStart)
          lobbyCanopy(g,p,project,tier.hotel);
        if(p.style==='counter')dinerExhaust(g,p,project,tier.high);
        if(p.style==='market' || p.style==='counter')roofSign(g,p,project,groundY,tier.high,eye);
      }
    }
  }
  function cityBlocks(g,c,t) {
    if(typeof Neighborhood!=='undefined')Neighborhood.paving(g,c,t);
    for(const wy of c.junctions){
      if(wy<t.near-88 || wy>t.far+88)continue;
      intersection(g,c,t,wy);
      if(typeof Neighborhood!=='undefined')Neighborhood.returns(g,c,t);
    }
    // Parcels share party walls along the avenue. Keep the cross streets
    // continuous all the way out to the edge of the camera.
    for(const p of c.cityParcels(t.near-12,t.far+12)){
      const x=p.left,w=p.right-x,roofY=p.far,height=roofY-p.near;
      if(roofY<t.near-12 || p.near>t.far+12)continue;
      if(!p.depth && p.freight && typeof Neighborhood==='undefined'){
        const r=c.roads(p.near),edge=p.side<0?r[0].left:r[1].right;
        const face=p.side<0?p.right:p.left,lo=Math.min(edge,face),span=Math.abs(face-edge);
        ink(g,lo,t.far-p.far,span,height,'#626469');
        ink(g,lo,t.far-p.near-6,span,2,'#777772');
      }
      ink(g,x,t.far-roofY,w,height,'#343c45');
    }
  }

  // Construct the whole crossing in world space. Each corner starts at
  // the projected intersection of its two curb lines, with +u going out
  // along the cross street and +v down that block of the avenue.
  function intersection(g,c,t,wy){
    const y=t.far-wy,seed=hash(wy,c.seed);
    const busy=wy>=c.freightStart,stone=busy?'#737375':'#787875';
    const mark=busy?'#afafa5':'#b9b8aa';
    const deck='#303946';
    const left=c.roads(wy)[0].left,right=c.roads(wy)[1].right;
    for(const side of [-1,1]){
      const edge=side<0?left:right;
      const start=Math.max(0,side<0?edge-t.left-TILE:t.left-edge);
      const end=side<0?edge-t.left: t.left+TILE-edge;
      if(end<=-6)continue;
      g.save();g.translate(edge,y);g.scale(side,1);
      // One lane each way. The front bumpers stop short of the zebra.
      const n=hash(seed,side),out=Math.max(0,end);
      ink(g,0,-49,out,99,n%3===0?'#3c444b4a':'#252f3c42');
      ink(g,12,side>0?-44:1,2,43,mark);
      if(busy){
        ink(g,16,-1,out-16,1,'#ae956c');ink(g,16,1,out-16,1,'#a58d65');
      }else{
        for(let u=17;u<out;u+=39)ink(g,u,0,17,2,'#a6906e');
      }
      // Ironwork in the lane, slightly proud of the surrounding patch.
      if(n%3!==0){
        const u=51+(n>>>9)%73,v=n&8?19:-26;
        bevel(g,u-7,v-6,14,14,5,'#212c36');bevel(g,u-6,v-6,12,12,4,'#566068');
        bevel(g,u-5,v-5,10,10,3,'#2d3640');
        for(let a=-3;a<=3;a+=2)ink(g,u-3,v+a,6,1,'#485058');
        ink(g,u-4,v,1,1,'#202634');ink(g,u+3,v,1,1,'#202634');
      }
      for(let v=-42;v<=40;v+=9)ink(g,2,v,8,4,mark);
      for(const dir of [-1,1]){
        g.save();g.translate(0,dir>0?50:-49);g.scale(1,dir);
        const k=hash(n,dir),slab=19+(k>>>7)%6;
        // The back of the walk meets the actual ground-floor masonry.
        // Lay each slab from a fixed corner datum, even across map tiles.
        const depth=dir<0?25:26;
        ink(g,0,0,out,depth,stone);
        ink(g,0,depth-2,out,2,'#494d55');
        for(let x=19+Math.max(0,Math.floor((start-19)/slab))*slab;x<out;x+=slab){
          const h=hash(k,x);
          ink(g,x,2,slab,depth-4,h%2?'#2e343e12':'#b8b29b0d');
          ink(g,x,2,1,depth-4,'#5e6064');
          ink(g,x+1,3,1,depth-6,'#b0aea02b');
          ink(g,x,6,slab,1,'#616468');
          if(x===19+slab*(2+(k>>>12)%3) && (k&4)){
            ink(g,x+5,9,9,8,'#444d55');ink(g,x+6,10,7,6,'#64696a');
            ink(g,x+8,11,1,4,'#50545a');ink(g,x+10,11,1,4,'#50545a');
          }
          for(let j=0;j<6;j++){
            const q=hash(h,j);
            ink(g,x+2+q%(slab-4),3+(q>>>6)%(depth-7),1+(q&1),1,q&4?'#cbbda330':'#30354042');
          }
        }
        // Narrow concrete gutter, catch basins and a rolled granite lip.
        ink(g,10,-5,out-10,5,'#242e39');ink(g,10,-4,out-10,3,'#46505a');
        ink(g,10,0,out-10,2,dir>0?'#92938b':'#858889');
        for(let u=22;u<out;u+=26)ink(g,u,-4,1,6,'#474f56');
        for(let u=29+(k>>>11)%36;u<out;u+=169){
          ink(g,u-1,-5,14,6,'#1b242e');
          for(let j=0;j<=10;j+=2)ink(g,u+j,-4,1,4,'#596166');
          ink(g,u,0,11,1,'#757673');
        }
        // Quarter-circle curb return with a dropped, fan-shaped apron.
        // Matching light and dark runs extend into both straight gutters.
        for(let v=0;v<19;v++){
          const turn=v<10?10-Math.round(Math.sqrt(100-(10-v-.5)**2)):0;
          ink(g,-4,v,turn+4,1,deck);
          ink(g,turn-3,v,3,1,'#232d37');
          ink(g,turn,v,19-turn,1,v<15?'#85847e':stone);
          ink(g,turn,v,2,1,v<9?'#a39f92':'#898b86');
        }
        trace(g,2,15,15,2,'#656768');trace(g,3,16,16,3,'#95958a');
        for(let a=0;a<8;a++){
          ink(g,3+a,10-a,4,1,'#b09a69');
          if(a%2===0)ink(g,4+a,10-a,1,1,'#796d52');
        }
        // Shade where the raised facade meets the sidewalk. Leave an
        // open concrete corner pad under the signal pole and its button.
        ink(g,19,depth-5,out-19,3,'#17233338');
        if(dir===side){
          ink(g,10,16,8,8,'#5d6165');ink(g,11,17,6,6,'#969386');
        }
        g.restore();
      }
      g.restore();
    }
    for(const side of [-1,1]){
      const sy=side>0?54:-63;
      for(let x=left+5;x<=right-7;x+=10)ink(g,x,y+sy,4,10,mark);
      ink(g,side>0?-132:left+4,y+(side>0?67:-69),106,3,mark);
    }
  }

  function roadsideStone(g,x,y,n) {
    const w=7+n%14,h=3+(n>>>5)%6;
    bevel(g,x+2,y+3,w+2,h,2,'#7d6860');
    bevel(g,x,y,w,h+2,2,'#87756b');ink(g,x+2,y,w-5,2,'#b09b82');
    trace(g,x+w-5,y+2,x+w-8,y+h,'#786860');
  }
  let streetGlow;
  function lampReach(type){return type==='mast'?29:type==='lamp'?19:43;}
  function lampPool(g,x,y,reach,strength){
    if(!streetGlow){
      streetGlow=document.createElement('canvas');streetGlow.width=92;streetGlow.height=84;
      const ctx=streetGlow.getContext('2d'),pool=ctx.createRadialGradient(38,34,1,42,39,43);
      pool.addColorStop(0,'rgba(250,214,168,.31)');pool.addColorStop(.3,'rgba(223,178,128,.19)');
      pool.addColorStop(.72,'rgba(161,151,139,.055)');pool.addColorStop(1,'rgba(141,158,160,0)');
      ctx.fillStyle=pool;ctx.fillRect(0,0,92,84);
    }
    // An asymmetric street lens throws most of its light beyond the curb.
    const side=Math.sign(reach),head=x+reach;
    g.save();g.globalAlpha=strength;g.translate(head,y);g.scale(side,1);
    g.beginPath();g.rect(-Math.abs(reach)-8,-44,105,88);g.clip();
    g.drawImage(streetGlow,-29,-35,82,70);g.restore();
  }
  function windPumps(g,c,left,far,width,height,clock){
    for(const k of [5,16]){
      const wy=c.desertStart+540+k*450,y=far-wy;
      if(c.lake && wy>c.lake.out-300)continue;
      if(y< -50 || y>height+55)continue;
      const bits=hash(k,83),x=(k%3!==1?7+bits%19:-322-bits%22)+10-left;
      if(x< -65 || x>width+65)continue;
      const cx=width*.5,cy=cameraFoot(height);
      function project(u,v,z){
        const scale=lensHeight/(lensHeight-z);
        return [cx+(x+u-cx)*scale,cy+(y+v-cy)*scale];
      }
      function strut(a,b,color){trace(g,...project(...a),...project(...b),color);}
      const steel='#585e58',sun='#acaa98',shade='#91816d';
      // A galvanized stock tank at the outlet makes the pump's scale legible.
      const away=k===5?1:-1,tx=x+away*27,ty=y+15;
      for(let j=-9;j<=9;j++){
        const half=Math.round(13*Math.sqrt(1-(j/9)**2));
        ink(g,tx-half+2,ty+j+3,2*half+1,1,'#93816d');
        ink(g,tx-half,ty+j+2,2*half+1,1,'#7a7b70');
        ink(g,tx-half,ty+j,2*half+1,1,'#b4b4a1');
        if(half>3 && Math.abs(j)<8)ink(g,tx-half+1,ty+j,half*2-1,1,j< -4?'#576c68':'#738580');
      }
      trace(g,x,y,x+away*12,y+1,steel);trace(g,x+away*12,y+1,tx,ty-7,steel);
      ink(g,tx-3,ty-6,5,1,'#9bada1');ink(g,tx-2,ty-4,3,1,'#879b92');
      for(const s of [-1,1])for(const d of [-1,1]){
        const a=[s*7,d*6,0],b=[s*1.8,d*1.4,46];
        strut(a,[21+s,10+d,0],shade);strut(a,b,d<0?steel:sun);
        strut([s*7,d*6,2],[-s*4,d*3.6,22],steel);
        strut([s*4,d*3.6,22],[-s*2,d*1.4,42],steel);
        ink(g,x+s*7-1,y+d*6,3,2,'#888176');
      }
      strut([0,0,44],[18,-2,45],steel);
      for(let i=14;i<=22;i++)strut([i,-2,44],[i,-2,47+(i-14)*.35],i<16?steel:'#aa947a');
      const phase=clock*.94+k;
      for(let i=0;i<14;i++){
        const a=phase+i*Math.PI/7;
        const tip=(r,offset)=>[-3+away*(r*Math.cos(a+offset)*.16+r*Math.sin(a+offset)*.14),r*Math.cos(a+offset)*.98,46+r*Math.sin(a+offset)];
        strut(tip(2,0),tip(13,0),steel);
        for(let j=6;j<=13;j++)strut(tip(j,0),tip(j,.25),Math.sin(a)<-.25?'#8b8b81':'#c6bfaa');
      }
      const hub=project(-3,0,46);
      bevel(g,hub[0]-2,hub[1]-2,5,4,1,'#716d63');ink(g,hub[0]-1,hub[1]-2,2,1,'#d8c5a7');
    }
  }
  function sandstoneLedges(g,c,left,far,width,height){
    const cx=width*.5,cy=cameraFoot(height);
    const first=Math.max(0,Math.floor((far-height-c.desertStart-620)/450));
    for(let k=first;k<=Math.ceil((far-c.desertStart-460)/450);k++){
      const n=hash(k,83),wy=c.desertStart+540+k*450,east=k%3!==1;
      if(c.lake && wy>c.lake.out-260)continue;
      const wx=east?7+n%19:-322-n%22;
      if(k===5 || k===16 || n%3===0 || east && wx+35>lakeShore(wy))continue;
      const x=wx-left,y=far-wy;
      if(x>width+50 || x< -80)continue;
      const w=23+n%22,h=10+(n>>>4)%9,z=6+(n>>>9)%8;
      const outline=[[.03,.28],[.28,-.06],[.67,.02],[.93,.16],[1,.54],[.68,.89],[.34,1],[0,.79]]
        .map(([u,v],i)=>{
          const chips=hash(n,i+31);
          return [u+((chips%13)-6)*.014,v+(((chips>>>8)%11)-5)*.018];
        });
      function ring(scale,elevation,offset){
        return outline.map(([u,v],i)=>{
          const lift=elevation*(.86+.15*v+.09*Math.sin(i+n%8)),perspective=lensHeight/(lensHeight-lift);
          return [Math.round(cx+(x+w*(.5+scale*(u-.5))+offset-cx)*perspective),
            Math.round(cy+(y+h*(.5+scale*(v-.5))+offset*.46-cy)*perspective)];
        });
      }
      function plane(points,color){
        g.fillStyle=color;g.beginPath();g.moveTo(...points[0]);for(let i=1;i<points.length;i++)g.lineTo(...points[i]);g.closePath();g.fill();
      }
      const base=ring(1.05,0,0),seam=ring(.90,z*.58,0),cap=ring(.94,z,0);
      plane(ring(1.02,0,3),'#9e8975');plane(base,'#92806f');
      const faces=base.map((p,i)=>({i,d:Math.hypot((p[0]+base[(i+1)%8][0])*.5-cx,(p[1]+base[(i+1)%8][1])*.5-cy)}));
      for(const {i} of faces.sort((a,b)=>b.d-a.d)){
        const j=(i+1)%8,tone=i%3;
        plane([base[i],base[j],seam[j],seam[i]],['#9c826f','#8e786b','#a58b75'][tone]);
        plane([seam[i],seam[j],cap[j],cap[i]],['#b49880','#9e8372','#ac8e78'][tone]);
        trace(g,...seam[i],...seam[j],'#8e786c');
        if((i+n)%3===0 && Math.abs(cap[j][0]-cap[i][0])>7){
          const mid=[0,1].map(axis=>Math.round((seam[i][axis]+seam[j][axis])*.5));
          const end=[0,1].map(axis=>Math.round((2*seam[j][axis]+cap[j][axis])/3));
          trace(g,mid[0],mid[1]-1,...end,'#c0a48b');
        }
      }
      plane(cap,'#bda48a');
      const cleft=[Math.round((cap[2][0]+cap[6][0])*.5),Math.round((cap[2][1]+cap[6][1])*.5)];
      plane([cap[0],cap[1],cap[2],cleft,cap[7]],'#c6ad92');
      trace(g,...cap[2],...cleft,'#a78f7c');trace(g,...cap[5],...cap[6],'#cbb298');
    }
  }

  function waterTower(g,c,left,far,width,height){
    const wy=c.freewayEnd+780,y=far-wy;
    if(y< -60 || y>height+90)return;
    const x=Math.round(c.roads(wy)[0].left)-59-left;
    if(x< -70 || x>width+70)return;
    const eyeX=width*.5,eyeY=cameraFoot(height);
    function project(u,v,z){
      const scale=lensHeight/(lensHeight-z);
      return [Math.round(eyeX+(x+u-eyeX)*scale),Math.round(eyeY+(y+v-eyeY)*scale)];
    }
    function beam(a,b,color){trace(g,...project(...a),...project(...b),color);}
    // The legs spread onto four concrete shoes; the riser meets the bowl
    // at its lowest point. The shadow projects onto the ground separately.
    const legs=[[-13,-13],[13,-13],[-13,13],[13,13]]
      .sort((a,b)=>Math.hypot(x+b[0]-eyeX,y+b[1]-eyeY)-Math.hypot(x+a[0]-eyeX,y+a[1]-eyeY));
    const shadow='#59685d';
    for(let row=-18;row<=18;row++){
      const radius=Math.round(19*Math.sqrt(1-(row/18)**2));
      ink(g,x+21-radius,y+14+row,radius*2+1,1,shadow);
    }
    for(const [u,v] of legs)trace(g,x+u,y+v,x+u*.82+18,y+v*.82+12,shadow);
    beam([0,0,0],[0,0,34],'#586961');beam([1,0,0],[1,0,34],'#8e9d8d');
    for(const [u,v] of legs){
      bevel(g,x+u-2,y+v-2,5,5,1,'#909385');
      for(const [a,b] of [[u,-v],[-u,v]]){
        beam([u,v,2],[a*.90,b*.90,23],'#7d897a');
        beam([u*.90,v*.90,23],[a*.81,b*.81,42],'#738278');
        if(u+v<a+b)beam([u*.90,v*.90,22],[a*.90,b*.90,22],'#697b70');
      }
      beam([u,v,0],[u*.81,v*.81,43],'#56685f');
      beam([u-1,v,0],[u*.81-1,v*.81,43],'#a0aa98');
    }
    const ladderX=z=>z<34?13-2*z/34:11+2.7*(z-34)/7;
    for(const offset of [-1,1]){
      beam([13+offset,13-offset,0],[11+offset,11-offset,34],'#738478');
      beam([11+offset,11-offset,34],[13.7+offset,13.7-offset,41],'#738478');
    }
    for(let z=2;z<41;z+=4){
      const d=ladderX(z);beam([d-1,d+1,z],[d+1,d-1,z],'#9da794');
    }
    // Lathed shell: a dished underside, a rolled waist and a shallow roof.
    // Cull back faces before drawing so the far side never shows through.
    const profile=[[2,31],[10,33],[16,37],[19,41],[19,54],[19.7,55],[19,56],[15,59],[8,61],[2,62],[0,62]];
    const pieces=24,tau=Math.PI*2;
    for(let j=1;j<profile.length;j++){
      const [r0,z0]=profile[j-1],[r1,z1]=profile[j],rise=z1-z0,slope=r0-r1,len=Math.hypot(rise,slope);
      for(let i=0;i<pieces;i++){
        const a=i*tau/pieces,b=(i+1)*tau/pieces,m=(a+b)/2;
        const nx=Math.cos(m)*rise/len,ny=Math.sin(m)*rise/len,nz=slope/len;
        if(nx*(eyeX-x-r0*Math.cos(m))+ny*(eyeY-y-r0*Math.sin(m))+nz*(lensHeight-z0)<=0)continue;
        const light=-.49*nx-.41*ny+.76*nz;
        const tone=Math.round(Math.max(0,Math.min(1,(light+.72)*.61))*16)/16;
        const paint=mix(j===5?'#60766f':'#637b74',j===5?'#aab4a0':'#b7c0ac',tone);
        const face=[project(r0*Math.cos(a),r0*Math.sin(a),z0),project(r0*Math.cos(b),r0*Math.sin(b),z0),
          project(r1*Math.cos(b),r1*Math.sin(b),z1),project(r1*Math.cos(a),r1*Math.sin(a),z1)];
        const rows=face.map(p=>p[1]);
        // Cover each pixel exactly once. Antialiasing each small plate apart
        // produces pinhole seams that crawl as the tank changes perspective.
        for(let py=Math.min(...rows);py<Math.max(...rows);py++){
          const mid=py+.5;let lo=Infinity,hi=-Infinity;
          for(let e=0;e<4;e++){
            const p=face[e],q=face[(e+1)%4];
            if((p[1]>mid)===(q[1]>mid))continue;
            const hit=p[0]+(q[0]-p[0])*(mid-p[1])/(q[1]-p[1]);
            lo=Math.min(lo,hit);hi=Math.max(hi,hit);
          }
          if(lo<hi){const start=Math.ceil(lo-.5);ink(g,start,py,Math.ceil(hi-.5)-start,1,paint);}
        }
      }
    }
    // Shallow rolled roof seams run out from the vent. A service ladder on
    // the east leg climbs the shell to a small hatch at the eave.
    for(const a of [.35,1.85,3.42,4.89]){
      const u=Math.cos(a),v=Math.sin(a);
      beam([4*u,4*v,61.8],[13*u,13*v,59.8],u+v<0?'#aab4a0':'#9aa998');
    }
    if(eyeX-x+eyeY-y>28) {
      for(const offset of [-1,1]){
        beam([13.7+offset,13.7-offset,41],[13.7+offset,13.7-offset,56],'#687c73');
        beam([13.7+offset,13.7-offset,56],[10.6+offset,10.6-offset,59],'#87988a');
      }
      for(let z=42;z<=54;z+=3)beam([12.7,14.7,z],[14.7,12.7,z],'#bac1ac');
      const hatch=project(9,9,60);
      bevel(g,hatch[0]-2,hatch[1]-2,5,4,1,'#788a7e');
      ink(g,hatch[0]-1,hatch[1]-2,3,1,'#b1b9a6');
    }
    const cap=project(0,0,63);
    bevel(g,cap[0]-2,cap[1]-2,5,4,1,'#708279');ink(g,cap[0]-1,cap[1]-2,3,1,'#b9c1ac');
  }
  function lakeShore(y){
    const approach=eased((y-Course.desertStart-6900)/5600);
    return 8+470*(1-approach)+14*Math.sin(y/205)+6*Math.sin(y/83)+3*Math.sin(y/23);
  }
  // The change in soil follows the drainage patterns, including on the
  // way back to the interstate. Keep the intermediate swatches per game.
  let scrubTints;
  function desertFloor(g,t,py,y,lo,hi,ground,sand,drying) {
    // A shallow wash cuts across the fan; deposits vary over broad patches.
    const step=2;
    const colors=['#a28d76','#aa937c','#b39c81','#b9a286','#bda78c','#c5af92',
      '#ac9b87','#c6b69e','#d6c9b1','#d0c1aa'];
    if(drying && !scrubTints){
      scrubTints=Array.from({length:65},(_,i)=>colors.map(color=>mix('#596c5c',color,i/64))).flat();
    }
    const palette=drying?scrubTints:colors.map(color=>mix(ground,color,sand));
    let start=Math.max(lo,t.left),end=Math.min(hi,t.left+TILE);
    const shore=y>Course.desertStart+6900?lakeShore(y):Infinity;
    let last=-1,run=start;
    for(let wx=Math.floor(start/step)*step;wx<end;wx+=step){
      const bank=52*Math.sin(wx/139)+14*Math.sin(wx/43);
      const cut=((y+wx*.27-bank+54000)%574)-280,channel=Math.abs(cut);
      const patch=Math.sin(wx/49+y/93)+.63*Math.sin(wx/87-y/46)+.37*Math.sin(wx/15+y/19);
      let tone=patch>1.1?4:patch>.1?3:2;
      const edge=8+2*Math.sin(wx/13);
      if(channel<edge)tone=cut>edge-2?0:1;
      else if(cut<0 && channel<edge+3)tone=5;
      else if(channel<15 && patch>.25)tone=4;
      // Fan deposits end in a darker mud margin, then a pale bed of evaporites.
      // The shoreline meanders along the east of the highway.
      const inland=wx-shore;
      if(inland>0){
        if(inland<7+patch*2)tone=6;
        else if(inland<16+patch*3)tone=7;
        else tone=patch>.22 || inland<21?8:9;
      }
      if(drying){
        const ripple=.09*patch+.041*Math.sin(wx*.29-y*.074)+.008*(hash(wx>>2,y>>2)%7-3);
        tone+=10*Math.round(64*Math.min(1,Math.max(0,sand+3*sand*(1-sand)*ripple)));
      }
      if(tone!==last){
        if(last>=0)ink(g,run,py,wx-run,1,palette[last]);
        run=Math.max(start,wx);last=tone;
      }
    }
    if(last>=0)ink(g,run,py,end-run,1,palette[last]);
  }
  function yucca(g,x,y,n) {
    const spread=6+n%5;
    for(let j=0;j<12;j++){
      const a=j*2.4+n%19,r=spread-(j%4),dx=Math.cos(a)*r,dy=Math.sin(a)*r;
      trace(g,x,y,x+dx+8,y+dy*.46+4,'#9a856c');
    }
    for(let j=0;j<12;j++){
      const a=j*2.4+n%19,r=spread-(j%4),dx=Math.cos(a)*r,dy=Math.sin(a)*r;
      const midX=x+dx*.52,midY=y+dy*.39-4,tipY=y+dy*.64-4-(j%4);
      trace(g,x,y,midX,midY,dy<0?'#686e59':'#83886a');
      trace(g,x+1,y,midX+1,midY,dy<0?'#7f8468':'#919776');
      trace(g,midX,midY,x+dx,tipY,dx>0?'#858970':'#a4a382');
    }
    if(n%3===0){
      trace(g,x,y-2,x+2,y-16,'#857d65');
      for(let j=0;j<3;j++)ink(g,x+1+j%2,y-17+j*2,2,2,'#c5ae89');
    }
  }
  // Place patchwork and
  // utility covers in world coordinates so a tile boundary can't cut them.
  function avenueFinish(g,c,t){
    if(t.far<c.oldQuarterStart || t.near>c.desertStart-1200 || t.left>5 || t.left+TILE< -267)return;
    const sy=y=>t.far-y;
    const lanes=[-220,-168,-100,-48];
    g.save();
    const start=Math.max(t.near,c.oldQuarterStart),end=Math.min(t.far,c.desertStart-1200);
    g.beginPath();g.rect(-266,sy(end),264,end-start+1);g.clip();
    for(let y=start;y<=end;y++){
      const py=sy(y),distance=Math.abs(y-c.cityJunction(y));
      if(distance<51)continue;
      const n=hash(y,c.seed);
      for(const edge of [-246,-24]){
        ink(g,edge,py,2,1,'#151b2580');
        if(n%5===0)ink(g,edge,py,2,1,'#98998b40');
      }
      if(y%52===26 && distance>72){
        for(const x of [-194,-74]){
          ink(g,x,py,2,2,'#172534');ink(g,x,py,2,1,'#858e8d');
        }
        ink(g,-134,py,1,2,'#c5904b');
      }
    }
    for(let i=Math.floor((t.near-80)/153);i<=Math.floor((t.far+75)/153);i++){
      const n=hash(i,c.seed+46),wy=i*153+n%75,y=sy(wy);
      if(Math.abs(wy-c.cityJunction(wy))<209)continue;
      const lane=lanes[(n>>>6)%4],x=lane+((n>>>12)%21)-10;
      if((n>>>8)%4===0){
        // Recessed iron lid, casting ring and two lifting eyes.
        bevel(g,x-7,y-6,15,15,5,'#202a36');
        bevel(g,x-6,y-6,13,13,4,'#626769');
        bevel(g,x-5,y-5,11,11,3,'#2b3540');
        for(let k=-3;k<=3;k+=2)ink(g,x-3,y+k,7,1,'#414b51');
        ink(g,x-4,y-1,1,2,'#171e28');ink(g,x+4,y-1,1,2,'#171e28');
      }else if(n%3){
        const w=9+(n>>>11)%15,h=15+(n>>>16)%42;
        const left=Math.round(x-w/2);
        for(let k=0;k<h;k++){
          const edge=hash(n,k>>2),inset=k===0||k===h-1?3:0;
          const l=left+edge%3+inset,r=left+w-((edge>>>8)%3)-inset;
          ink(g,l,y+k,r-l,1,'#18243160');
          if(k>0&&k<h-1)ink(g,l+1,y+k,r-l-2,1,n%2?'#3e495598':'#2a323cd0');
        }
      }
    }
    // Loose aggregate and small pinholes in the paint, sparse enough that
    // they read as a surface rather than moving screen noise.
    for(let i=0;i<310;i++){
      const n=hash(t.far+i,c.seed+154),x=-245+n%222;
      ink(g,x,(n>>>12)%TILE,(n>>>23)%6===0?2:1,1,n&2?'#b6b9aa16':'#0d172130');
    }
    g.restore();
  }
  function lateTerrain(g,c,t) {
    const sy=y=>t.far-y;
    const limit=Math.min(TILE,Math.max(0,sy(c.cityStart)+1));
    if(!limit)return;
    g.save();g.beginPath();g.rect(t.left,0,TILE,limit);g.clip();
    for(let py=0;py<limit;py++){
      const y=t.far-py,r=c.roads(y),l=Math.round(r[0].left),right=Math.round(r[1].right);
      const margin=c.lake?Math.min(y-c.desertStart,c.lake.out-y):y-c.cityStart;
      const dusk=Math.round(48*eased(margin/500))/48;
      const sand=c.lake?Math.round(128*eased(margin/1380))/128:c.dryLake?Math.round(32*eased((y-c.desertStart+2500)/4250))/32:0;
      const ground=mix(c.lake?'#596c5c':mix('#687667','#494751',dusk*(c.dryLake?1:Math.round(24*eased((c.desertStart-y-100)/1450))/24)),'#ad987f',sand);
      const deck=mix(c.lake?'#494c4b':c.landAt(y)===1?'#414e57':'#49474b','#303946',dusk*(c.dryLake?1:Math.round(24*eased((c.desertStart-y-100)/1390))/24));
      const sidewalk=mix('#707379','#9a8876',sand),near=c.cityJunction(y);
      const delta=y-near,junction=Math.abs(delta)<=49;
      ink(g,t.left,py,TILE,1,ground);
      const wide=c.shoulderWidth(y,true);
      if(sand>0){
        const drying=c.lake && sand<1;
        desertFloor(g,t,py,y,t.left,l-wide,ground,sand,drying);
        desertFloor(g,t,py,y,right+wide,t.left+TILE,ground,sand,drying);
      }
      // At the end of the curb network the storm drain discharges into a
      // gravel wash. Its two mouths line up across the road embankment.
      const mouth=c.desertStart+(c.lake?750:-200),dist=y-mouth;
      if(c.dryLake && Math.abs(dist)<200){
        for(const side of [-1,1]){
          const edge=side<0?l-wide:right+wide;
          const start=Math.max(t.left,side<0?t.left:edge),end=Math.min(t.left+TILE,side<0?edge:t.left+TILE);
          for(let x=Math.floor(start/2)*2;x<end;x+=2){
            const span=(x-edge)*side;
            const bed=dist-(x-edge)*.27-6*Math.sin(span/42)*Math.min(1,span/50);
            if(Math.abs(bed)>8+Math.min(8,span*.045))continue;
            const grit=hash(Math.floor(x/3),Math.floor(y/2));
            const px=Math.max(start,x);
            ink(g,px,py,Math.min(end,x+2)-px,1,Math.abs(bed)<5?'#807e74':bed<0?'#838076':grit%4?'#999688':'#a6a293');
          }
          if(Math.abs(dist)<12){
            const x=side<0?edge-5:edge;
            ink(g,x,py,5,1,Math.abs(dist)>8?'#9e9e91':'#6b726c');
            if(Math.abs(dist)<6)ink(g,side<0?x:x+3,py,2,1,'#444f50');
          }
        }
      }
      ink(g,l-wide,py,right-l+wide+c.shoulderWidth(y,false),1,sidewalk);
      if(junction)ink(g,t.left,py,TILE,1,deck);
      else {
        ink(g,l,py,right-l,1,deck);
        ink(g,l-2,py,2,1,'#91928d');ink(g,right,py,2,1,'#878984');
        if(!c.lake && y%38===0 && sand<.85){
          ink(g,l-wide,py,wide-2,1,'#5a6066');ink(g,right+2,py,c.shoulderWidth(y,false)-2,1,'#5a6066');
        }
        for(const road of r)for(let i=1;i<road.lanes.length;i++){
          if(Math.abs(delta)>71 && (y%52>34||y%52===0))ink(g,(road.lanes[i-1].x+road.lanes[i].x)/2,py,2,1,'#a7a59b');
        }
        ink(g,l+2,py,1,1,'#a5a39a');ink(g,right-3,py,1,1,'#a5a39a');
        if(Math.abs(delta)>66){
          const split=c.lake?Math.round(9*eased((y-c.lake.out+105)/105)):c.dryLake?0:Math.round(9*eased((y-c.desertStart+420)/320));
          ink(g,-136-split,py,1,1,'#b49c71');ink(g,-133+split,py,1,1,'#b49c71');
        }
      }
      // Pavement stays a continuous, clean material through the transition.
    }
    for(let k=Math.floor((t.near-40)/172);k<=Math.ceil((t.far+40)/172);k++){
      const wy=k*172+38,n=hash(k,31);
      if(wy<c.cityStart+370 || Math.abs(wy-c.cityJunction(wy))<90)continue;
      const r=c.roads(wy),edge=n%2?r[1].right:r[0].left,side=n%2?1:-1;
      if(wy<c.desertStart-1400){
        grate(g,edge-side*3-2,sy(wy),4,9);
      } else if(k%3===1) {
        const x=n%2?-80:-191;
        trace(g,x,sy(wy),x+3,sy(wy)+6,'#45464a');
        trace(g,x+3,sy(wy)+6,x+1,sy(wy)+11,'#45464a');
      }
    }
    if(!c.lake){
      avenueFinish(g,c,t);
      cityBlocks(g,c,t);
    }
    for(let k=Math.floor((t.near-65)/101);k<=Math.ceil((t.far+65)/101);k++){
      const n=hash(k,663),wy=k*101+n%39,side=k%2?1:-1;
      if(wy<c.desertStart+60)continue;
      const edge=side>0?-22:-246,x=edge+side*(27+(n>>>7)%101),y=sy(wy);
      const root=x-(side<0?21:0);
      if(root>lakeShore(wy)-12)continue;
      if(n%3)roadsideStone(g,root,y,n);else yucca(g,root,y,n);
      if(n%6===0) {roadsideStone(g,root+side*18,y+7,n>>>5);yucca(g,root+side*24,y-6,n);}
    }
    for(let gy=Math.floor(t.near/12)-1;gy<=Math.ceil(t.far/12);gy++)
      for(let gx=Math.floor(t.left/12)-1;gx<=Math.ceil((t.left+TILE)/12);gx++){
        const n=hash(gx,gy),x=gx*12+n%12,y=gy*12+(n>>>7)%12;
        if(c.lake && (y<c.cityStart+600 || y>c.lake.out-600) && (x< -260 || x> -8)){
          const v=eased(Math.min(y-c.cityStart,c.lake.out-y)/900);
          ink(g,x,sy(y),1+n%3,1,mix(n%2?'#728065':'#475e52',n%2?'#b8a185':'#8d8165',Math.round(24*v)/24));continue;
        }
        if(y<c.cityStart+200)continue;
        if(y<c.desertStart+600){
          const r=c.roads(y),cross=Math.abs(y-c.cityJunction(y))<40;
          if(cross || r.some(p=>x>p.left+6 && x<p.right-6)){
            // Fine exposed aggregate and a few worn patches below the grade.
            if(n%4!==0)ink(g,x,sy(y),n%6===2?3:1,1,n%2?'#39424b':'#2c3540');
          }
          continue;
        }
        if(x>lakeShore(y)+12){
          if(n%5===0)trace(g,x,sy(y),x+2+n%4,sy(y)+(n%2),'#bdaf9a');
        }else if(x< -263 || x> -4)ink(g,x,sy(y),n%3+1,1,n%2?'#ab937b':'#b8a185');
      }
    for(let gy=Math.floor((t.near-30)/50);gy<=Math.ceil((t.far+30)/50);gy++)
      for(let gx=Math.floor((t.left-20)/43);gx<=Math.ceil((t.left+TILE+20)/43);gx++){
        const n=hash(gx,gy+83),x=gx*43+n%31,y=gy*50+(n>>>8)%39;
        if(y<c.desertStart+280 || n%7>2 || x> -270 && x<0 || x>lakeShore(y)-5)continue;
        const z=sy(y);
        for(let branch=0;branch<5;branch++){
          const pick=hash(n,branch),dx=pick%13-6,dy=(pick>>>7)%6-3;
          ink(g,x+dx+1,z+dy+2,4,2,'#9c8a74');
          trace(g,x,z+2,x+dx,z+dy,'#807965');
          ink(g,x+dx-1,z+dy-1,3,2,'#85866d');ink(g,x+dx,z+dy-2,2,1,'#a0a083');
        }
      }
    for(let k=Math.max(0,Math.floor((t.near-c.desertStart-630)/450));k<=Math.ceil((t.far-c.desertStart-450)/450);k++){
      const n=hash(k,83),wy=c.desertStart+540+k*450;
      if(wy<t.near-90||wy>t.far+90)continue;
      const east=k%3!==1,x=east?7+(n%19):-322-(n%22);
      if(k===5 || k===16 || east && x+35>lakeShore(wy))continue;
      if(n%3!==0)roadsideStone(g,x+22+n%22,sy(wy)+11,n>>>4);
      else {yucca(g,x+7,sy(wy),n);yucca(g,x+21,sy(wy)+9,n>>>3);}
    }
    g.restore();
  }
  function tileWorld(g, course, tile) {
    const resume=course.lake?.out??(course.dryLake?Infinity:course.desertStart-100);
    if(tile.near>=resume){forkScene(g,course,tile);return;}
    if(tile.far>=course.cityStart) {
      if(tile.near<course.cityStart)forkScene(g,course,tile);
      lateTerrain(g,course,tile);
      if(tile.far>=resume){
        g.save();g.beginPath();g.rect(tile.left,0,TILE,tile.far-resume+1);g.clip();
        forkScene(g,course,tile);g.restore();
      }
      return;
    }
    if (tile.near >= course.forkStart) {
      forkScene(g,course,tile);
      return;
    }
    const screen = worldY => tile.far - worldY;
    const from = (period, margin = 0) => Math.floor((tile.near - margin) / period);
    const to = (period, margin = 0) => Math.ceil((tile.far + margin) / period);
    const roadL = course.roadLeft, roadR = course.roadRight;
    const lotL = 12, lotR = 180, outerL = 199, outerR = 415;
    const asphalt = '#3c484b', lawn = '#687667', concrete = '#929888';
    const curb = '#adae96', curbShade = '#768274';

    function ground(left, right, south, north, color) {
      const bottom = Math.max(tile.near, south);
      const top = Math.min(tile.far, north);
      if (top > bottom) ink(g, left, screen(top), right - left, top - bottom, color);
    }

    function band(left, right, color) {
      ink(g, left, 0, right - left, TILE, color);
    }

    ink(g, tile.left, 0, TILE, TILE, lawn);
    band(roadL - 14, roadL, concrete);
    band(roadR, roadR + 14, concrete);
    band(roadL, roadR, asphalt);
    ground(lotL, lotR, -Infinity, course.lotEnd, asphalt);
    ground(outerL, outerR, -Infinity, course.lotEnd, asphalt);
    for(const [l,r] of [[lotL-2,lotR+2],[outerL-2,outerR+2]]) {
      ground(l,r,course.lotEnd,course.lotEnd+3,curb);
      ground(l,r,course.lotEnd+2,course.lotEnd+3,curbShade);
    }

    // Narrow footpaths frame the public street on both sides of the driveway.
    for (let slab = from(45, 2); slab <= to(45, 2); slab++) {
      const y = screen(slab * 45);
      ink(g, roadL - 13, y, 12, 1, '#7c887d');
      ink(g, roadR + 2, y, 11, 1, '#7c887d');
    }
    band(roadL - 2, roadL, curb);
    band(roadR, roadR + 2, curb);
    band(roadL + 2, roadL + 3, '#8e998d');
    band(roadR - 3, roadR - 2, '#8e998d');
    ground(lotL - 2, lotL, -Infinity, course.lotEnd, curb);
    ground(lotR, lotR + 2, -Infinity, course.lotEnd, curb);
    ground(outerL - 2, outerL, -Infinity, course.lotEnd, curb);
    ground(outerR, outerR + 2, -Infinity, course.lotEnd, curb);

    // Draw only the opening through the verge. Both mouths use the same
    // asphalt and their curb ends follow the simulation's exact driveway.
    const nearDrive = tile.near < course.roadStart && tile.far >= course.exitStart;
    if (nearDrive) {
      for (let row = 0; row < TILE; row++) {
        const drive = course.driveway(tile.far - row);
        if (!drive) continue;
        const left = Math.round(drive.left), right = Math.round(drive.right);
        const start = Math.max(roadR - 3, left), end = Math.min(lotL, right);
        ink(g, start, row, end - start, 1, asphalt);
        if (left >= roadR && left < lotL) ink(g, left - 2, row, 2, 1, curb);
        if (right > roadR && right <= lotL) ink(g, right, row, 2, 1, curb);
      }
    }

    // Sample in world coordinates so flecks and shadows continue across tiles.
    for (let gx = Math.floor((tile.left - 2) / 12); gx <= Math.floor((tile.left + TILE) / 12); gx++) {
      for (let gy = from(12, 12); gy <= to(12); gy++) {
        const n = hash(gx, gy);
        const x = gx * 12 + n % 12, wy = gy * 12 + (n >>> 8) % 12;
        const onStreet = x >= roadL + 4 && x < roadR - 4;
        const onLot = wy < course.lotEnd && ((x >= lotL && x < lotR) || (x >= outerL && x < outerR));
        const drive = nearDrive && course.driveway(wy);
        if (onStreet || onLot || (drive && x > drive.left + 1 && x < drive.right - 2)) {
          ink(g, x, screen(wy), n % 7 === 0 ? 2 : 1, 1, n % 2 ? '#3b4b50' : '#314147');
        } else if (n % 6 === 0 && (x < roadL - 16 || x > roadR + 16)) {
          const onLotEdge = wy < course.lotEnd + 4 && x >= lotL - 3 && x < outerR + 3;
          const onDrive = drive && x > drive.left - 4 && x < drive.right + 4;
          if (!onLotEdge && !onDrive) {
            ink(g, x, screen(wy), 2, 1, '#6d7f71');
            if (n % 4 === 0) ink(g, x + 1, screen(wy) - 1, 1, 1, '#617163');
          }
        }
      }
    }

    const center = (roadL + roadR) / 2;
    band(center - 2, center - 1, '#bd9b69');
    band(center + 1, center + 2, '#bd9b69');
    for (let dash = from(52, 22); dash <= to(52, 22); dash++) {
      const y = screen(dash * 52);
      ink(g, center - 42, y, 2, 18, '#9ca79c');
      ink(g, center + 42, y, 2, 18, '#9ca79c');
    }


    if (tile.near < course.lotEnd + 30 && tile.left < outerR + 3 && tile.left + TILE > lotL) {
      parkingSurface(g,tile,screen,course.lotEnd,nearDrive && course.driveway);
      for (let bay = from(78, 55); bay <= to(78, 55); bay++) {
        const wy = bay * 78, y = screen(wy);
        if (wy > course.gate) continue;
        if (wy < course.exitStart+10) {
          ink(g,13,y,30,1,'#939a89');
          ink(g,42,y-3,1,7,'#a5a890');
        }
        const stripeY=bay===0?y+46:y;
        ink(g,148,stripeY,32,1,'#9a9e89');
        ink(g,148,stripeY-3,1,7,'#a8a990');
        const wear=hash(bay,14);
        const chip=150+wear%25;
        ink(g,chip,stripeY,2+(wear>>>6)%3,1,'#69736a');
        if(bay>0 && wear%3!==0) {
          const sx=wear%2?164:28,sy=y+13+(wear>>>8)%22;
          bevel(g,sx-6,sy,11,5,2,'#384447');bevel(g,sx-4,sy+1,7,3,1,'#354246');
          ink(g,sx+6,sy-2,2,1,'#354246');
        }
        for (const col of [219, 283, 320, 385]) {
          const end=col<300?col-14:col+14;
          ink(g,col-14,y,29,1,'#8e9587');
          ink(g,end,y-3,1,7,'#a8a997');
          ink(g,col-10+hash(col,bay)%19,y,3,1,'#677571');
        }
      }
      for (let k = from(102, 50); k <= to(102, 50); k++) {
        const wy = k * 102 + 40;
        if (wy < course.exitStart-250) {
          if(k%3===0) arrow(g,97,screen(wy),0,-1,'#758173');
        } else if(wy<course.gate-125 && k%2===0) {
          // Aisle traffic turns left here. The arrow is visible ahead of the
          // roadside sign even when a phone only shows the inside of the bend.
          const y=screen(wy);
          ink(g,95,y,3,11,'#a7a68d');ink(g,87,y-2,10,3,'#a7a68d');
          for(let i=0;i<5;i++) ink(g,84+i,y-1-i,1,1+i*2,'#a7a68d');
          ink(g,96,y+6,2,1,'#758078');
        }
      }
    }

    if (!Number.isFinite(course.forkStart) || tile.near < course.forkStart) localPlaces(g,course,tile);
    if(tile.near<course.lotEnd){
      // A low sun warms exposed concrete. Lay this into the ground tiles
      // before the cooler building, vehicle and tree shadows pass over it.
      const light=g.createLinearGradient(-32,screen(-60),240,screen(90));
      light.addColorStop(0,'#e6ab661d');
      light.addColorStop(.66,'#efbe7310');
      light.addColorStop(1,'#e7b26900');
      g.fillStyle=light;g.fillRect(tile.left,0,TILE,TILE);
    }
    forkScene(g,course,tile);
  }

  // A tidal drain disappears beneath the causeway just before the first
  // town block. Its riprap, bank and concrete wings follow the same water
  // level on both sides. Only the outer headwalls rise above the sidewalk.
  function townDrain(g,c,t){
    if(c.lake)return;
    if(t.near>c.cityStart+36 || t.far<c.cityStart-48)return;
    for(const side of [-1,1]){
      const edge=side>0?-3:-265,mid=t.far-c.cityStart+10;
      const start=Math.max(0,side>0?t.left-edge:edge-t.left-TILE);
      const end=side>0?t.left+TILE-edge:edge-t.left;
      if(end<=0)continue;
      g.save();g.translate(edge,mid);g.scale(side,1);
      for(let u=start;u<end;u++){
        const n=hash(u>>2,c.seed+side),stone=hash(u,side);
        const line=c.cityStart-10-c.canalY(edge+side*u);
        const water=12+Math.round(2*Math.sin(u/31)+1.3*Math.cos(u/14));
        const column=(v,h,col)=>ink(g,u,line+v,1,h,col);
        column(-28-n%4,56+n%4+(n>>>5)%4,'#59695c');
        column(-25-(stone%3),50+(stone%4),'#485c51');
        column(-21,42,'#6e7364');
        column(-20,40,'#565f57');
        column(-water-4,2*water+8,'#47534d');
        column(-water,2*water+1,'#456267');
        column(4-water,2*water-6,'#506f72');
        column(-water,2,'#364e54');column(water-1,1,'#698178');
        if(u<14){
          column(-water,2*water+1,u<7?'#263e47':'#38565e');
          column(5-water,water, u<9?'#2d464d':'#415d61');
        }
        for(const s of [-1,1]){
          const key=hash(n,s),r=key%6;
          column(s*(water+r+3),2,stone%3?'#686e60':'#828372');
          column(s*21,1+(key>>>10)%3,s<0?'#444f48':'#90927a');
          if(stone%4===0)column(s*24,3,stone&4?'#63735e':'#68785e');
        }
      }
      // Broken glints along the flow, shaded pockets behind reeds.
      for(let u=Math.max(14,start-13);u<end+8;u+=1){
        const k=hash(u,c.seed+side);
        if(k%13===0){
          const y=c.cityStart-10-c.canalY(edge+side*u)+(k>>>8)%13-5;
          ink(g,u,y,3+(k>>>14)%7,1,'#75908b');
          if(k&64)ink(g,u-2,y+2,4,1,'#607f7f');
        }
        if(k%29===0 && u>22){
          const v=c.cityStart-10-c.canalY(edge+side*u)+(k&2?1:-1)*(16+(k>>>6)%7);
          for(let i=0;i<10;i++){
            const a=hash(k,i),x=u+(a>>>8)%10-4,y=v+(a>>>17)%7-3;
            ink(g,x+1,y+1,3,2,'#334f49');
            trace(g,x,y,x+a%4-2,y-2-(a>>>15)%3,a%3?'#637651':'#90905e');
          }
        }
      }
      for(const s of [-1,1])for(let i=0;i<14;i++){
        const v=s*(15+Math.floor(i*.61));
        ink(g,4+i,v-2,1,6,'#374444');ink(g,4+i,v-3,1,4,'#86897e');
        ink(g,4+i,v-3,1,1,'#a3a697');
      }
      ink(g,4,-14,3,29,'#273738');
      for(let v=-13;v<=13;v+=3)ink(g,4,v,3,1,'#58625d');
      ink(g,0,-28,5,56,'#484f50');ink(g,1,-28,3,55,'#a5a69a');
      ink(g,1,-27,1,53,'#c0bead');
      for(let v=-28;v<28;v+=13){
        ink(g,0,v,5,3,'#656a68');ink(g,1,v,4,2,'#9b9d90');
      }
      g.restore();
    }
  }
  function staffLots(g,c,t){
    for(const p of c.courts){
      if(p.near>t.far+5 || p.far<t.near-5)continue;
      const {n,front,s,dir,base,bays}=p,end=front+bays*32+6;
      g.save();g.translate(0,t.far-base);g.scale(s,-dir);
      const surface=n&4?'#51595c':'#495257';
      for(let row=0;row<102;row++){
        const l=c.lotLip(p,base+dir*row),r=end-(l-p.lip);
        const k=hash(n,row);
        ink(g,l-2,row,r-l+4,1,'#475751');
        ink(g,l,row,r-l,1,row===101?'#8b8c80':surface);
        ink(g,l,row,1,1,'#97998b');ink(g,r-2,row,1,1,'#767d77');
        ink(g,l+1,row,2,1,'#3c4749');
        if(row%21===0 && row>0)ink(g,l+1,row,2,1,'#737c77');
        for(let j=0;j<4;j++){
          const q=hash(k,j);
          ink(g,l+3+q%(r-l-8),row,1+(q>>>8)%3,1,q&256?'#27353c47':'#94917b30');
        }
      }
      // An uninterrupted access aisle wraps the corner to a small
      // staff lot. Worn stall ends sit beyond the service door.
      ink(g,front,0,bays*32+1,5,'#6d7473');
      ink(g,front,5,bays*32+2,1,'#39464b');
      for(let j=1;j<=bays;j++)ink(g,front+j*32-19,0,1,5,'#555d62');
      for(let j=0;j<=bays;j++){
        const x=front+32*j;
        ink(g,x,48,1,48,'#a7a696');ink(g,x,46,1,2,'#797f79');
        if(j===bays)continue;
        ink(g,x+7,95,19,3,'#353f42');ink(g,x+7,94,18,2,'#86897f');
        ink(g,x+8,94,16,1,'#acaa97');
        const h=hash(n,j);
        if(h%3)ink(g,x,54+(h>>>15)%33,1,2+h%5,'#626969');
        if(h%2){
          const u=x+13+h%6;
          bevel(g,u-5,72,11,6,2,'#28303550');bevel(g,u-2,70,6,5,2,'#212e343e');
        }
      }
      ink(g,front-12,32,8,7,'#343e44');
      for(let i=-11;i< -4;i+=2)ink(g,front+i,33,1,5,'#636e6d');
      g.restore();
    }
  }
  function edgeYards(g,c,t){
    if(!(t.far>c.cityStart-1040 && t.near<c.cityStart ||
      !c.dryLake && t.far>c.desertStart && t.near<c.desertStart+1050))return;
    for(const p of c.cityParcels(t.near-12,t.far+12)){
      if(!p.edgeSite || p.far<t.near-12 || p.near>t.far+12)continue;
      const s=p.side,front=s>0?p.left:-p.right;
      g.save();g.scale(s,1);
      const h=p.far-p.near,w=p.right-p.left,top=t.far-p.far;
      // Some old workshops sit behind a service drive as the divided
      // road approaches the street grid. The openings miss lamp bases.
      for(let y=Math.max(p.near,t.near);y<=Math.min(t.far,p.far);y++){
        const py=t.far-y,along=y-p.near,n=hash(y,p.seed);
        const lip=Math.round(c.apronEdge(p,y)),mouth=Math.abs(y-(p.drive??Infinity));
        const line=front-lip;
        ink(g,lip,py,line,1,'#545b60');
        if(mouth>15){
          ink(g,lip,py,1,1,'#989a8d');ink(g,lip-2,py,2,1,'#4e5d53');
          if(n%5===1)ink(g,lip-3-n%3,py,3,1,'#788366');
          if(mouth<27){
            const curb=Math.round((s>0?-22:246)+s*c.highwayX(y))+c.shoulderWidth(y,s<0);
            const flare=Math.min(lip,Math.round(c.apronMouth(p,y)));
            ink(g,curb,py,flare-curb,1,'#606765');
            ink(g,flare,py,1,1,'#929889');
          }
        }else{
          ink(g,lip,py,3,1,'#515960');
          if(mouth>14)ink(g,lip,py,line,1,'#414a51');
        }
        if(along%29===0 && mouth>18)ink(g,lip+1,py,line-1,1,'#444c54');
        if(mouth<15){
          const sidewalk=c.shoulderWidth(y,s<0);
          ink(g,lip+4,py,sidewalk-4,1,'#676d66');
          ink(g,lip+sidewalk-1,py,1,1,'#788076');
        }
        ink(g,front-4,py,4,1,'#3b444c');
        if(n%4)ink(g,lip+2+(n>>>7)%(line-5),py,2,1,n&4?'#697072':'#444d50');
      }
      // Front drainage channel and a cast shadow along the service wall.
      for(let row=12;row<h-10;row+=42){
        ink(g,front-7,top+row,4,9,'#343f49');
        for(let i=1;i<8;i+=2)ink(g,front-7,top+row+i,4,1,'#69706f');
      }
      ink(g,front,top,w,h,'#343b42');
      for(let i=0;i<7;i++)ink(g,front+i,top+h+i,w-i,1,'#25353c69');
      g.restore();
    }
    staffLots(g,c,t);
  }
  function staticTile(g,c,column,row) {
    const y=row*TILE+96,j=c.interchangeAt(y,1500);
    const key=column+','+row+':'+(y>10800?[c.seed,c.landAt(y),j?.key,j?.decision,c.cityStart,c.dryLake,c.midtown,c.lake?.out,
      Math.abs(y-c.bayAt)<960?c.bayAt:0,Math.abs(y-c.assistance?.at)<450?c.assistance.at:0,
      Math.abs(y-c.incident?.stop)<360?c.incident.stop:0].join('/'):y>3900?c.seed:':');
    if(tiles.has(key)) return tiles.get(key);
    let tile;
    if(typeof OffscreenCanvas==='function') tile=new OffscreenCanvas(TILE,TILE);
    else {
      tile=g.canvas.ownerDocument.createElement('canvas');
      tile.width=TILE; tile.height=TILE;
    }
    const ctx=tile.getContext('2d',{alpha:false});
    ctx.imageSmoothingEnabled=false;
    const left=column*TILE,near=row*TILE,far=near+TILE;
    ctx.translate(-left,0);
    tileWorld(ctx,c,{left,near,far});
    edgeYards(ctx,c,{left,near,far});
    townDrain(ctx,c,{left,near,far});
    // A small ring of recent map tiles bounds memory on endless runs.
    if(tiles.size>=64) tiles.delete(tiles.keys().next().value);
    tiles.set(key,tile);
    return tile;
  }

  // The bent fork stays bolted to the chassis. Only the outboard tire swivels.
  function casterTire(g,skew) {
    for(let row=0;row<5;row++) {
      const offset=Math.round((row-2)*skew*.7);
      const width=row===0||row===4?2:3;
      ink(g,-1+offset,row-2,width,1,'#192426');
      if(row>0&&row<4) ink(g,offset,row-2,1,1,'#47504f');
    }
    ink(g,0,0,1,1,'#87938a');
  }
  function cartGroundShadow(g,x,y,angle,night){
    g.save();g.translate(Math.round(x),Math.round(y));g.rotate(Math.round(angle*28)/28);
    g.scale(cartScale,cartScale);
    const shade=1-.55*night;
    // Two muted stepped layers soften the contact edge while keeping the
    // shadow crisp enough to belong in the low-bit art style.
    g.globalAlpha=shade*.32;bevel(g,-5,-5,14,19,2,'#283536');
    g.globalAlpha=shade*.36;bevel(g,-3,-4,10,16,2,'#1f2b2e');
    g.restore();
  }
  const cartScale=.88;
  function cartDamage(c){
    const hit=c.impact;if(!hit)return null;
    const dx=hit.x-c.x,dy=hit.y-c.distance,a=c.turn||0,co=Math.cos(a),si=Math.sin(a);
    const x=Math.max(-8,Math.min(8,dx*co-dy*si));
    const y=Math.max(-10,Math.min(12,-dx*si-dy*co));
    const force=Math.min(1,hit.force/180);
    const wheel=Math.hypot(x-5,y+8)<4.6 && force>.38;
    return {x,y,force,wheel,panel:y< -4?'front':y>6?'rear':x<0?'left':'right'};
  }
  function cart(g,x,y,c,angle=c.turn,broken=false,crashAge=0) {
    const rolling=c.state==='run';
    const shimmy=rolling ? Math.sin(c.elapsed*28)*.75+Math.sin(c.elapsed*13)*.25 : .6;
    const damage=cartDamage(c),wheelX=6,wheelY=-7;
    g.save(); g.translate(Math.round(x),Math.round(y));
    g.scale(cartScale,cartScale);
    g.rotate(Math.round(angle*28)/28);
    if(rolling) {
      // Tiny, intermittent hot flecks leap from the caster in its local frame.
      const beat=Math.floor(c.elapsed*5), cycle=c.elapsed*5-beat;
      for(let i=0;i<3;i++) {
        const n=hash(beat,i+11),age=cycle-i*.095;
        if(n%6===0||age<0||age>.56) continue;
        const dx=(1+n%7-c.turn*4)*age, dy=14*age+8*age*age;
        const sx=wheelX+1+dx,sy=wheelY+1+dy;
        ink(g,sx,sy,1,1,age<.21?'#f5d992':'#cf965f');
        if(age>.19 && age<.42) ink(g,sx,sy-1,1,1,'#b88455');
      }
    }
    ink(g,-7,-9,2,5,'#17252a');
    ink(g,-7,6,2,5,'#17252a'); ink(g,5,6,2,5,'#17252a');
    if(!broken) {
      // The swivel pin stays bolted under the front lip. The trailing tire
      // sweeps around that pin and is partly hidden by the basket drawn next.
      const swivel=rolling?.32+shimmy*.52:.24;
      g.save();g.translate(5,-8);g.rotate(-swivel);
      ink(g,0,0,2,3,'#788a82');ink(g,1,0,2,5,'#1d282b');
      ink(g,2,2,1,2,'#495454');
      if(damage?.wheel){trace(g,0,1,2,2,'#bc8051');ink(g,2,3,1,2,'#a4aaa0');}
      g.restore();
    }
    ink(g,-5,8,1,5,'#718480');ink(g,5,8,1,5,'#718480');
    ink(g,-5,12,11,1,'#899994');
    if(c.spilledOrange===null && !broken) {
      bevel(g,1,8,4,5,1,'#bd763e');ink(g,2,11,2,1,'#de9b54');
    }
    const eye=spriteEye(g);
    const floor=[[-4,-6,3],[4,-6,3],[5,6,3],[-5,6,3]];
    const rim=[[-6.5,-8,14],broken?[4,-5,8]:[6.5,-8,14],[7.5,8,15],[-7.5,8,15]];
    if(damage && c.impact.vehicle){
      // Bend the wire at the point of contact. The bottom frame travels
      // less than the rim, so the cage crushes without shrinking the axles.
      const depth=eased((c.impact.force-85)/130)*eased(crashAge/.105);
      const frontal=damage.panel==='front';
      for(let i=0;i<4;i++){
        const point=rim[i];
        const reach=Math.max(0,1-Math.hypot(point[0]-damage.x,point[1]-damage.y)/17);
        const load=depth*reach;
        if(frontal)point[1]+=load*5;
        else if(damage.panel==='rear')point[1]-=load*3;
        else point[0]-=Math.sign(damage.x)*load*4;
        point[2]-=load*5;
        floor[i][0]-=Math.sign(damage.x)*load;
        floor[i][1]+=load*(frontal?2:-1);
      }
    }
    const point=v=>elevated(eye,...v);
    const wire=(a,b,color)=>trace(g,...point(a),...point(b),color);
    const between=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
    surface(g,floor.map(point),'#475752');
    for(const u of [-3,0,3])wire([u,-5,3],[u,6,3],'#788982');
    for(const v of [-4,0,4])wire([-4,v,3],[4,v,3],'#83948c');
    if(c.sunhat)Sunhat.ride(g,c,point);
    // Far wall first, then the two sides and near lip. All four uprights
    // lean out from the chassis; the basket has an open mouth and a floor.
    const faces=[0,1,2,3].sort((i,j)=>{
      const mid=n=>between(rim[n],rim[(n+1)%4],.5);
      const [ax,ay]=mid(i),[bx,by]=mid(j);
      return Math.hypot(bx-eye[0],by-eye[1])-Math.hypot(ax-eye[0],ay-eye[1]);
    });
    for(const i of faces){
      const j=(i+1)%4,A=floor[i],B=floor[j],C=rim[i],D=rim[j];
      surface(g,[A,B,D,C].map(point),'rgba(83,105,100,.19)');
      wire(A,C,'#768882');
      for(const t of [.25,.53,.78])wire(between(A,B,t),between(C,D,t),i===2?'#a3b2a5':'#80948a');
      wire(between(A,C,.53),between(B,D,.53),'#7f938a');
      wire(C,D,i===0?'#c2c8b3':i===2?'#c4cbb8':'#9baea3');
    }
    if(damage && damage.force>.18){
      const dent=Math.max(1,Math.round(damage.force*3)),along=Math.max(-6,Math.min(6,damage.panel==='left'||damage.panel==='right'?damage.y:damage.x));
      if(damage.panel==='left'||damage.panel==='right'){
        const side=damage.panel==='left'?-1:1,rail=side*7;
        wire([rail,along-2,11],[rail-side*dent*.48,along,9-dent*.32],'#465550');
        wire([rail-side*dent*.48,along,9-dent*.32],[rail,along+2,11],'#c3c3ad');
        if(dent>2)wire([rail,along+1,7],[rail-side,along+2,8],'#576762');
      }else{
        const end=damage.panel==='front'?-1:1,edge=end*7;
        wire([along-2,edge,11],[along,edge+end*dent*.35,9-dent*.32],'#465550');
        wire([along,edge+end*dent*.35,9-dent*.32],[along+2,edge,11],'#c3c3ad');
        if(dent>2)wire([along+1,edge,7],[along+2,edge+end,8],'#576762');
      }
    }
    for(const side of [-1,1])wire([side*7,7.5,14],[side*7.5,10.5,16],'#939f90');
    const handleX=damage?.panel==='rear'?Math.sign(damage.x||1)*Math.round(damage.force*2):0;
    wire([-8,10.5,16],[handleX,10.5,16],c.spare?'#b75d48':'#e5aa58');
    wire([handleX,10.5,16],[8,10.5,broken?13:16],c.spare?'#a6503e':'#d99d50');
    wire([-8,9.8,16],[-3,9.8,16],c.spare?'#db8970':'#f0ca83');
    g.restore();
  }

  // Project the actual wire basket and undercarriage about the axle frame.
  // Both the shadow and the detached wheel use this same local transform.
  function tumblePoint(r,x,y,z){
    const co=Math.cos(r.angle),si=Math.sin(r.angle),up=z-7/cartScale;
    const along=x*r.ux-y*r.uy,delta=along*(co-1)+up*si;
    return [x+delta*r.ux,y-delta*r.uy,r.h/cartScale+up*co-along*si];
  }
  function rollingBasket(g,c,x,y,pose,broken){
    const r=pose.roll;
    g.save();g.translate(Math.round(x),Math.round(y));g.scale(cartScale,cartScale);
    g.rotate(pose.angle);
    const eye=spriteEye(g),edges=[];
    function wire(a,b,color,weight=1){
      const v=tumblePoint(r,...a),w=tumblePoint(r,...b);
      const depth=(v[2]+w[2])*lensHeight+(v[0]+w[0])*eye[0]+(v[1]+w[1])*eye[1];
      edges.push({a:elevated(eye,...v),b:elevated(eye,...w),depth,color,weight});
    }
    const point=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
    const rim=r.corners;
    const floor=[[-4,-6,4],[4,-6,4],[5,6,4],[-5,6,4]];
    // The tray underneath the mesh has its own depth and shadow.
    const tray=floor.map(p=>tumblePoint(r,...p));
    edges.push({face:tray.map(p=>elevated(eye,...p)),color:'#3c504f',
      depth:tray.reduce((sum,v)=>sum+v[2]*lensHeight+v[0]*eye[0]+v[1]*eye[1],0)*.5-40});
    const sheen=Math.cos(r.angle);
    for(let i=0;i<4;i++){
      const j=(i+1)%4,A=floor[i],B=floor[j],C=rim[i],D=rim[j];
      wire(A,C,'#a9b5a9');wire(A,B,'#536564',1.45);
      for(const t of [.25,.52,.77])wire(point(A,B,t),point(C,D,t),i%2?'#748784':'#94a7a0');
      for(const u of [.38,.69])wire(point(A,C,u),point(B,D,u),u>.4?'#889b90':'#647671');
      wire(C,D,sheen>0?'#c6cbb5':'#909f97',1.4);
    }
    for(const u of [-3,0,3])wire([u,-5,4],[u,5,4],'#718780');
    for(const v of [-4,0,4])wire([-4,v,4],[4,v,4],'#81978e');
    for(const s of [-1,1]){
      const bar=s*5.6;
      wire([bar,-6,2],floor[s>0?1:0],'#899b96',1.45);
      wire([bar,6,2],floor[s>0?2:3],'#677c7b',1.45);
      wire([bar,-7,2],[bar,10,2],sheen>0?'#526560':'#b4bcb1',1.65);
      wire([bar,7,2],[bar,10.5,16],'#9eaca2',1.5);
      wire([bar,10.5,16],rim[s>0?2:3],'#b6bdaa');
      wire([bar,9,2],[bar,-4,4],'#738b86');
      for(const b of [-7,8]){
        if(b<0 && s>0 && broken)continue;
        wire([bar,b,3],[bar,b,.6],'#687a78',2);
        wire([bar,b-1.85,.85],[bar,b+1.85,.85],'#182426',2.6);
        wire([bar+s*.77,b-.65,.86],[bar+s*.77,b+.65,.86],'#687472');
      }
    }
    for(const v of [-7,3,9])wire([-5.6,v,2],[5.6,v,2],'#839591');
    wire([-8,10.5,15],[8,10.5,15],pose.spare?'#853e35':'#aa673b',2.25);
    wire([-8,10.5,16],[8,10.5,16],pose.spare?'#b75d48':'#e2a755',1.45);
    wire([-7.7,9.9,16],[-2.7,9.9,16],pose.spare?'#db8970':'#f1cc87');
    edges.sort((a,b)=>a.depth-b.depth);
    for(const e of edges){
      if(e.face){surface(g,e.face,e.color);continue;}
      if(e.weight>1.2)trace(g,e.a[0]+.6,e.a[1]+.6,e.b[0]+.6,e.b[1]+.6,'#314043');
      if(e.weight>2)trace(g,e.a[0]-.7,e.a[1]-.6,e.b[0]-.7,e.b[1]-.6,e.color);
      trace(g,...e.a,...e.b,e.color);
    }
    g.restore();
  }
  function skidAndShade(g,c,pose,left,far,night){
    const r=pose.roll,x=pose.x-left,y=far-pose.y;
    for(let i=1;i<r.scuffs.length;i++){
      const a=r.scuffs[i-1],b=r.scuffs[i];
      if(b.time-a.time>.05 || Math.hypot(b.x-a.x,b.y-a.y)>8)continue;
      trace(g,a.x-left,far-a.y,b.x-left,far-b.y,b.metal?'#686b6380':'#1e272c88');
      if(!b.metal || i%2 || r.age-b.time>.19 || Math.hypot(b.vx,b.vy)<38)continue;
      const p=(r.age-b.time)/.19;
      const sx=b.x-left-p*(b.vx*.056+4*Math.sin(i));
      const sy=far-b.y+p*b.vy*.054;
      ink(g,sx,sy-3*p*(1-p),1+p,1,p<.35?'#f6c26f':'#b37c4e');
    }
    for(const b of r.bounces){
      const t=r.age-b.time;
      if(t<0 || t>.29 || !b.metal)continue;
      for(let i=0;i<Math.min(11,Math.floor(b.speed*.13));i++){
        const angle=i*2.39+b.time,speed=30+23*Math.sin(i*13);
        const elapsed=t*(1-1.6*t),u=elapsed*Math.cos(angle)*speed,v=elapsed*Math.sin(angle)*speed;
        const h=Math.max(0,(.21-t)*t*221);
        if(t<.13+i%4*.045)trace(g,b.x-left+u*.75,far-b.y+v*.75-h,b.x-left+u,far-b.y+v-h,t<.08?'#f7ce83':'#c98349');
      }
    }
    // Project the deformed chassis onto the asphalt. A skidding basket
    // rests on its rim, while a flying one casts a softer offset shadow.
    const ca=Math.cos(pose.angle),sa=Math.sin(pose.angle);
    const hull=r.points.map(p=>{
      const [u,v,h]=tumblePoint(r,...p),z=Math.max(0,h)*cartScale;
      return [Math.round(x+(u*ca-v*sa)*cartScale+z*(.41-.23*night)),
        Math.round(y+(v*ca+u*sa)*cartScale+z*(.38-.26*night))];
    }).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const half=()=>{
      const stack=[];
      for(const q of hull){
        while(stack.length>1){
          const a=stack.at(-2),b=stack.at(-1);
          if((b[0]-a[0])*(q[1]-a[1])>(q[0]-a[0])*(b[1]-a[1]))break;
          stack.pop();
        }
        stack.push(q);
      }
      stack.pop();return stack;
    };
    const lower=half();hull.reverse();
    g.save();g.globalAlpha=(.45-.21*night)/(1+r.z*.048);
    surface(g,lower.concat(half()),'#12202a');
    if(r.z<2){
      g.globalAlpha=.53*(1-r.z/2);
      bevel(g,x+r.toeX*ca+r.toeY*sa-3,y+r.toeX*sa-r.toeY*ca-2,7,4,1,'#19282b');
    }
    g.restore();
  }
  function tornCaster(g,left,far,release,t,motion,airborne){
    if(!release)return;
    const a=release.angle,r=release.roll;
    const [u,v,h]=r?tumblePoint(r,5,-7,1):[5,-7,1];
    const x=release.x-left+cartScale*(u*Math.cos(a)-v*Math.sin(a));
    const y=far-release.y+cartScale*(u*Math.sin(a)+v*Math.cos(a));
    const age=Math.max(0,t-11/120),p=Math.min(1,age/.98),slide=p*(2-p);
    const side=motion.nx<0?-1:1;
    const sx=x+(motion.nx*18+side*11+release.vx*.21)*slide;
    const sy=y+(motion.ny*15+7-release.vy*.21)*slide;
    const rise=age<.53?h*(1-age/.53)+115*age*(.53-age):
      age<.80?130*(age-.53)*(.8-age):age<.94?115*(age-.80)*(.94-age):0;
    const flying=rise>1.2;
    if(!airborne)ink(g,sx-1+rise*.37,sy+1+rise*.3,4,2,'#273436');
    if(airborne!==flying)return;
    const [px,py]=elevated([g.canvas.width*.5,cameraFoot(g.canvas.height)],sx,sy,rise);
    g.save();g.translate(Math.round(px),Math.round(py));g.rotate(side*slide*11+a);
    ink(g,-3,-1,3,2,'#75857f');ink(g,-3,-1,2,1,'#a1afa4');
    casterTire(g,0);g.restore();
  }

  const debrisArt=new WeakMap();
  function piecesFor(spill) {
    if(debrisArt.has(spill)) return debrisArt.get(spill);
    const seed=hash(Math.round(spill.sourceX*13+spill.x),Math.round(spill.sourceY*7+spill.time*60));
    const ca=Math.cos(spill.heading),sa=Math.sin(spill.heading);
    const lateral=(spill.x-spill.sourceX)*ca-(spill.y-spill.sourceY)*sa;
    const side=Math.sign(lateral)||(seed%2?1:-1);
    const curb=spill.panel==='curb',rear=spill.panel==='rear';
    const post=spill.panel==='post';
    const kinds=spill.bike?['metal','rubber','paint','lens']:post?['paint','metal']:curb?['stone','stone','metal','stone']:['paint','metal','glass','paint'];
    if(!spill.bike && !curb && !post && spill.force>45) kinds.push(rear?'lens':'glass','rubber');
    if(!spill.bike && spill.motorway && spill.force>48)kinds.push('metal','metal','rubber',curb?'stone':'glass','paint');
    if(spill.detached) kinds.push('bumper');
    const pieces=kinds.map((kind,i)=>{
      const n=hash(seed,i),large=kind==='bumper';
      // A torn corner peels off the fender. Lighter chips fan out on either
      // side of the contact, carrying a little of the car's incoming speed.
      const across=large?side*(19+n%9):((n%31)-15)*(spill.motorway?1.85:curb?.8:1)+side*6;
      const along=(rear?-1:1)*(large?4+(n>>>8)%6:2+(n>>>8)%15);
      const carry=large?.12:Math.min(.16,.055+i*.016);
      let dx=ca*across+sa*along+Math.max(-24,Math.min(24,spill.vx*carry));
      let dy=sa*across-ca*along-Math.max(-28,Math.min(28,spill.vy*carry));
      if(spill.normal){
        const {x,y}=spill.normal,inward=Math.min(0,dx*x+dy*y);
        dx+=x*(2-inward*1.3);dy+=y*(2-inward*1.3);
      }
      return {kind,dx,dy,rear,hop:large?5+n%3:2+(n>>>10)%5,
        duration:large?.88+(n%9)*.015:.46+((n>>>16)%30)*.01,
        start:spill.heading+(large?0:(n%628)*.01),spin:side*(large?2.2+(n%17)*.12:1+(n%40)*.16),
        paint:spill.color,edge:mix(spill.color,'#c6c4ad',.36),bright:n%3===0};
    });
    debrisArt.set(spill,pieces);
    return pieces;
  }

  function drawPart(g,p,x,y,angle,inAir) {
    const co=Math.cos(angle),si=Math.sin(angle);
    // Rasterize directly on the native pixel grid so diagonal trim stays
    // stepped and a resting piece keeps the same silhouette on every frame.
    const stroke=(u,v,s,t,color)=>trace(g,x+u*co-v*si,y+u*si+v*co,x+s*co-t*si,y+s*si+t*co,color);
    switch(p.kind) {
      case 'bumper':
        // Broken mounting tab, bent painted skin and the exposed black liner.
        stroke(-5,0,-5,2,'#5d6460');stroke(-4,2,2,2,'#292f33');
        stroke(2,2,5,0,'#2d3436');stroke(-4,1,2,1,p.paint);
        stroke(2,1,5,-1,p.paint);stroke(-4,0,1,0,p.paint);
        stroke(1,0,4,-2,p.edge);stroke(-3,0,-1,0,p.edge);
        stroke(2,1,3,0,p.rear?'#985c52':'#4a5151');
        stroke(-3,2,-2,2,'#7c8682');
        break;
      case 'metal':
        stroke(-1,0,2,0,'#526064');stroke(-1,-1,0,-1,inAir?'#c9cfbc':'#9ca69e');break;
      case 'paint':
        stroke(-1,0,1,0,p.paint);stroke(0,-1,1,-1,p.bright?p.edge:p.paint);break;
      case 'glass':
        stroke(-1,0,1,0,'#6c8386');ink(g,x,y-1,1,1,inAir?'#c8d5c7':'#a2b5ac');break;
      case 'lens':
        stroke(-1,0,1,0,'#985750');ink(g,x,y-1,1,1,'#b37960');break;
      case 'rubber':
        stroke(-1,0,1,0,'#303739');stroke(1,0,2,1,'#424a49');break;
      default:
        ink(g,x,y,p.bright?2:1,1,p.bright?'#aaa791':'#858779');
    }
  }

  function drawDebris(g,spills,left,far,clock,airborne) {
    for(const spill of spills) {
      const x=spill.x-left,y=far-spill.y,age=clock-spill.time;
      if(age<0 || airborne && age>1.05 || x< -72 || x>g.canvas.width+72 || y< -72 || y>g.canvas.height+72) continue;
      if(airborne && spill.masonry && age<.5){
        const normal=spill.normal,u=age*2;
        g.save();g.globalAlpha=.46*(1-u);
        for(let i=0;i<7;i++){
          const drift=2+u*(5+i%3*2),spread=(i-3)*u*2;
          const dx=normal.x*drift-normal.y*spread,dy=normal.y*drift+normal.x*spread;
          bevel(g,x+dx-2,y+dy-2-u*4,3+Math.floor(u*3),3+Math.floor(u*2),1,i%2?'#b6aa98':'#898580');
        }
        g.restore();
      }else if(airborne && age<.34 && spill.force>45 && spill.panel!=='tree') {
        // Brief incandescent fragments leave across the buckling panel.
        // Longer, faster fragments cool at the tip as the fan opens.
        const force=eased((spill.force-45)/90);
        const axis=Math.atan2(spill.sourceY-spill.y,spill.x-spill.sourceX);
        for(let i=0;i<3+Math.floor((spill.motorway?14:6)*force);i++){
          const n=hash(Math.floor(spill.time*120),i);
          const t=age-(n%5)*.008,life=.105+((n>>>6)%17)*.009+.06*force;
          if(t<0 || t>=life)continue;
          const angle=axis+((n>>>12)%221-110)*.014;
          const speed=(48+(n>>>20)%94)*(.63+.51*force);
          const reach=speed*t*(1-.95*t),tail=Math.max(0,reach-speed*.029*(1-t/life));
          const sx=Math.cos(angle),sy=Math.sin(angle),drop=75*t*t;
          const endX=x+sx*reach,endY=y+sy*reach+drop;
          trace(g,x+sx*tail,y+sy*tail+drop,endX,endY,t<life*.42?'#e5a04b':'#ab6540');
          if(t<life*.68)ink(g,endX,endY,1,1,t<.08?'#fff0bc':'#ffc266');
        }
      }
      for(const p of piecesFor(spill)) {
        const u=Math.min(1,age/p.duration);
        const progress=u*(2-u),px=x+p.dx*progress,py=y+p.dy*progress;
        const hop=u<.48?Math.sin(Math.PI*u/.48)*p.hop:u<.76?Math.sin(Math.PI*(u-.48)/.28)*p.hop*.3:0;
        const lifted=hop>=.7,angle=p.start+p.spin*progress;
        if(!airborne && p.kind!=='stone') {
          const r=p.kind==='bumper'?3:1;
          const reach=Math.cos(angle)*r,depth=Math.sin(angle)*r;
          trace(g,px+1-reach,py+1-depth,px+1+reach,py+1+depth,lifted?'#384042':'#30383b');
        }
        if(airborne===lifted) drawPart(g,p,px,py-hop,angle,lifted);
      }
    }
  }
  const jerseys=['#b26749','#588b91','#c39d56','#7983a2'];
  function bicycle(g,tilt,pedal,rotation=0) {
    // A wheel seen from above starts as a narrow tire. As the frame lays
    // over, the open rims, spokes and the two triangles become visible.
    const spread=1+Math.round(tilt*3);
    for(const axle of [-7,7]) {
      for(let row=-4;row<=4;row++) {
        const edge=Math.max(0,Math.round(spread*Math.sqrt(1-row*row/17)));
        ink(g,-edge,axle+row,1,1,'#222c30');ink(g,edge,axle+row,1,1,'#222c30');
        if(edge>1) ink(g,-edge+1,axle+row,1,1,'#93a6a2');
      }
      if(tilt>.36){
        const dx=Math.round(spread*Math.sin(rotation)),dy=Math.round(3*Math.cos(rotation));
        trace(g,-dx,axle-dy,dx,axle+dy,'#879593');
        trace(g,-Math.round(spread*Math.cos(rotation)),axle+Math.round(3*Math.sin(rotation)),
          Math.round(spread*Math.cos(rotation)),axle-Math.round(3*Math.sin(rotation)),'#677776');
      }
      ink(g,0,axle,1,2,'#a2aaa1');
    }
    const crank=Math.round(tilt*4)+1;
    trace(g,0,-8,-1,-3,'#afa683');trace(g,-1,-3,crank,2,'#b97d49');
    trace(g,crank,2,0,7,'#cec09a');trace(g,0,7,-2,0,'#576c71');
    trace(g,-2,0,-1,-4,'#e2b97d');
    ink(g,-3,0,4,2,'#333d3f');
    trace(g,-4,-6,4,-5,'#b9c4b7');
    ink(g,-5,-6,2,2,'#344146');ink(g,4,-5,2,2,'#344146');
    ink(g,crank-2,2+pedal,4,1,'#687876');
  }
  function cyclist(g,wx,wy,b,clock,poses) {
    const f=poses?.fall||b.fall,t=f?Math.max(0,clock-f.time):0;
    const heading=(b.angle||0)+(b.west?Math.PI:0);
    const pedal=Math.sin((f?f.time:clock)*10+b.phase),side=f?.side||1;
    const style=f?.style||0;
    const travel=(rate)=>(1-Math.exp(-rate*t))/rate;
    const force=f?.force??.6;
    const ride=travel(1.65), slide=travel(2.25);
    const bx=wx+(poses?poses.bike.x-b.x:f?f.vx*ride:0),by=wy-(poses?poses.bike.y-b.y:f?f.vy*ride:0);
    const rx=poses?wx+(poses.person||poses.bike).x-b.x:wx+(f?(f.vx*.4-side*(21+force*29))*slide:0);
    const ry=poses?wy-(poses.person||poses.bike).y+b.y:wy-(f?f.vy*1.27*slide:0);
    const hop=(start,duration,height)=>{
      const u=(t-start)/duration;
      return u>0 && u<1 ? 4*height*u*(1-u) : 0;
    };
    const landing=.26+.10*force;
    const bikeLift=style===1
      ? hop(0,.29,5+force*9)+hop(.29,.18,1+force*2)
      : style===2
        ? hop(0,.20,2+force*3)+hop(.20,.16,force)
        : hop(0,.26,3+force*7)+hop(.26,.19,1+force*2)+hop(.45,.13,force);
    const riderLift=style===1
      ? hop(0,landing+.07,7+force*11)+hop(landing+.07,.23,1+force*3)
      : style===2
        ? hop(0,landing*.72,2+force*4)+hop(landing*.72,.18,1)
        : hop(0,landing,4+force*9)+hop(landing,.22,1+force*3);
    const lean=eased(t/.28)*(1-.29*hop(.26,.19,1));
    const bikeAngle=poses?.bike.angle??(heading+(f?.spin??side*4)*ride+side*.22*hop(.26,.19,1));
    const riderAngle=poses?(poses.person||poses.bike).angle:
      heading-side*((style===1?3.8:style===2?1.5:2.4+force*2)*slide+.6*lean)+
        (style===1?-side*1.05*eased(t/.12)*(1-eased((t-.24)/.28)):0);
    g.save();g.globalAlpha=.35;
    g.save();g.translate(Math.round(bx+1),Math.round(by+1));g.rotate(bikeAngle);
    bevel(g,-2,-9,5+Math.round(3*lean),19,2,'#18282a');g.restore();
    bevel(g,rx-4,ry-1,10,7,3,'#18282a');g.restore();
    g.save();g.translate(Math.round(bx),Math.round(by-bikeLift));g.rotate(bikeAngle);
    if(f)g.scale(1,1-(.18+.30*force)*hop(0,.31,1));
    bicycle(g,lean,Math.round(pedal),pedal+travel(1.85)*26);g.restore();
    if(f && t>.22 && t<.76) {
      // Flecks start at the grounded pedal during each of two frame strikes.
      for(let i=0;i<5;i++) {
        const start=.23+i*.058+(i>2?.07:0),age=t-start;
        if(age<0 || age>.21) continue;
        const n=hash(i,Math.floor(f.time*30)),p=age/.21;
        const emission=travel(1.65)-((1-Math.exp(-1.65*start))/1.65);
        const x=bx-f.vx*emission+side*(3+p*(4+n%5));
        const y=by+f.vy*emission+p*5-3*p*(1-p);
        trace(g,x-side,y-1,x,y,p<.48?'#f4cf83':'#bf8957');
      }
    }
    g.save();g.translate(Math.round(rx),Math.round(ry-riderLift));g.rotate(riderAngle);
    const loose=Math.min(1,t*7),tuck=f?hop(landing-.12,.42,1):0;
    if(f){
      // Foreshorten the body through the forward roll. The darker back
      // crosses the shoulders at ground contact, then the knees unfold.
      const pitch=eased((t-.07)/(.47+.14*force))*Math.PI;
      g.scale(1,1-Math.sin(pitch)*(.29+force*.21)*(style===1?1.12:style===2?.64:1));
    }
    // Bent knees tuck on landing, then the outside boot and forearm settle.
    for(const s of [-1,1]) {
      const knee=Math.round(s*(2+loose*(3-2*tuck)));
      const foot=Math.round(4+s*pedal*(1-loose)*2+loose*(s===side?5:1)-3*tuck);
      trace(g,s,2,knee,3,'#303e4b');trace(g,s+1,2,knee+1,3,'#48596a');
      trace(g,knee,3,knee-s,foot,'#566675');ink(g,knee-s-1,foot,3,2,'#d0c9af');
      const elbow=s*(4+loose*(2-tuck)),hand=s*(4+loose*(3-3*tuck));
      trace(g,s*2,-2,elbow,-1+s*loose,'#374850');
      trace(g,elbow,-1+s*loose,hand,-5+loose*(s===side?6:1),'#b58f72');
    }
    const roll=f?Math.sin(eased((t-.07)/.51)*Math.PI):0;
    const width=7-Math.round(Math.abs(roll)*2);
    bevel(g,-3,-4,width,8,1,'#31414a');bevel(g,-3,-4,width-1,6,1,jerseys[b.paint]);
    ink(g,-2,-3,1,4,'#d1b998');ink(g,-2,1,width-2,1,'#48565a');
    if(b.road) ink(g,-2,-2,width-2,1,'#d9cf9f');
    const head=Math.round(roll*2);
    bevel(g,head-2,-8,5,5,1,'#495660');bevel(g,head-2,-9,5,4,1,'#d7d6bf');
    ink(g,head-1,-9,1,3,'#819394');ink(g,head+1,-8,1,2,'#9ca8a0');
    g.restore();
  }
  function streetWalker(g,x,y,p,clock,hit){
    const fall=hit?.id===p.id?hit:null,age=fall?Math.max(0,clock-fall.time):0;
    const skid=fall?1-Math.exp(-age*3.4):0;
    const stride=Math.sin(clock*7+p.phase);
    const px=x+(fall?fall.side*8*skid:0),py=y+(fall?2*skid:0);
    g.save();g.translate(Math.round(px),Math.round(py));
    if(fall)g.rotate((p.angle||0)+fall.spin*skid);
    g.globalAlpha=.34;g.beginPath();g.ellipse(1,5,5,3,-.08,0,Math.PI*2);g.fillStyle='#172123';g.fill();
    g.globalAlpha=1;
    if(p.across && !fall){
      // Side view, feet under the hips, head still above the shoulders.
      const foot=Math.round(stride*3),jacket=mix(p.coat,'#242b34',.34);
      g.scale(p.pace,1);g.translate(0,Math.round(Math.abs(stride)*.72));
      trace(g,-1,1,-foot,5,'#29363d');ink(g,-foot,5,3,2,'#262d34');
      trace(g,0,1,foot,5,'#444b53');ink(g,foot,5,3,2,'#2e3133');
      bevel(g,-3,-3,6,6,1,jacket);ink(g,-2,-3,5,5,p.coat);
      trace(g,-1,-2,-foot,1,jacket);ink(g,-foot,2,2,1,'#b39776');
      if(p.bag)bevel(g,-5,-2,3,5,1,'#4d4a42');
      bevel(g,-2,-8,5,5,1,'#b69779');ink(g,-2,-8,5,2,'#554339');
      ink(g,-2,-7,2,3,'#423b38');ink(g,2,-6,1,1,'#433d39');
      g.restore();return;
    }
    if(fall){
      trace(g,-7,-3,-3,-1,'#303b40');trace(g,-3,-1,1,0,p.coat);trace(g,1,0,6,3,'#303b40');
      trace(g,-5,4,-2,1,'#4b5559');trace(g,1,-1,5,-4,'#4b5559');
      trace(g,-4,-2,-7,-5,'#998674');trace(g,2,1,6,5,'#998674');
      bevel(g,-4,-2,7,5,2,p.coat);bevel(g,3,-1,5,5,2,'#96745e');
      ink(g,4,0,2,2,'#c0a68b');
      if(age<.35){g.globalAlpha=1-age/.35;trace(g,-9,-5,-12,-8,'#dbc18d');trace(g,8,5,11,7,'#dbc18d');}
    }else{
      const leg=Math.round(stride*1.5),arm=Math.round(-stride),variant=p.index%4;
      const pants=p.trousers||'#41484a',skin='#b99d80',hair=variant===1?'#4a4140':'#51483f';
      // Small readable silhouette with separate shoes, articulated limbs,
      // neck and a coat that varies in cut between pedestrians.
      trace(g,-1,2,-2+leg,7,pants);trace(g,1,2,2-leg,7,pants);
      ink(g,-3+leg,6,3,1,'#292f32');ink(g,1-leg,6,3,1,'#292f32');
      trace(g,-2,-1,-4+arm,2,skin);trace(g,2,-1,4-arm,2,skin);
      ink(g,-4+arm,1,2,2,p.coat);ink(g,3-arm,1,2,2,mix(p.coat,'#302f2d',.18));
      if(variant===2){
        // Longer open coat with a darker centre seam.
        bevel(g,-4,-3,8,8,2,p.coat);ink(g,-1,-2,2,7,mix(p.coat,'#303638',.48));
        ink(g,-3,4,2,2,mix(p.coat,'#dad0b5',.25));
      }else if(variant===3){
        // Short jacket and a light shirt front.
        bevel(g,-4,-3,8,7,2,p.coat);ink(g,-1,-2,3,5,'#c4b89b');ink(g,-1,-1,1,4,'#6d6c5f');
        ink(g,-3,3,6,1,mix(p.coat,'#343c3d',.3));
      }else{
        bevel(g,-4,-3,8,7,2,p.coat);ink(g,-3,-2,6,2,mix(p.coat,'#e0c9a2',.18));
        if(variant===1)ink(g,-2,2,4,1,'#c5ae88');
        else ink(g,-1,-1,1,4,mix(p.coat,'#343c3d',.42));
      }
      ink(g,-1,-4,2,2,skin);bevel(g,-3,-9,6,6,2,skin);
      ink(g,-2,-8,4,2,hair);ink(g,-3,-7,1,3,hair);ink(g,2,-7,1,2,hair);
      ink(g,1,-5,1,1,'#343638');
      if(p.bag){
        bevel(g,-6,-3,3,6,1,'#4b5854');ink(g,-5,-2,1,3,'#92866b');
        trace(g,-4,-3,-2,-2,'#555d56');
      }
    }
    g.restore();
  }
  const heatColors=['#913c29','#c65029','#ec752c','#f9a740','#ffd978','#fff2bc'];
  function engineFire(g,x,y,t,seed,vx,vy,angle,smokeOnly) {
    if(t<.09) return;
    const growth=eased((t-.38)/1.05),clock=t+seed*.17;
    const windX=10-vx*.13,windY=-17+vy*.13;
    const co=Math.cos(angle),si=Math.sin(angle);
    g.save();
    if(!smokeOnly && growth>0) {
      // The folded hood seam chars first. Reflected light follows its bent
      // lip and the body angle even when the vehicle spins.
      g.save();g.translate(Math.round(x),Math.round(y));g.rotate(angle);
      g.globalAlpha=.86*growth;
      bevel(g,-5,-2,11,6,2,'#3e3936');trace(g,-5,1,-1,-1,'#6c4936');
      trace(g,-1,-1,4,1,'#533b31');trace(g,-5,2,-1,0,'#cb7950');
      trace(g,-1,0,4,2,'#e29654');g.restore();
      // Sample hot gas escaping along the seam. Turbulence travels up the
      // plume, opening holes and peeling small tips off its downwind edge.
      const roll=Math.sin(clock*5.3+.8*Math.sin(clock*2.6));
      const reach=growth*(9+2.8*roll),spread=growth*(4.3+.65*Math.sin(clock*6.5));
      const bend=Math.max(-.5,Math.min(.75,.34-vx*.006));
      const tail=Math.max(-.55,Math.min(.6,vy*.004));
      for(let row=0;row<=Math.ceil(reach+3);row++){
        const u=row/Math.max(1,reach);
        const ripple=Math.sin(clock*9-row*.63)+.6*Math.sin(clock*13.7-row*.88);
        const center=row*bend+u*(1.3*ripple)+si*1.3;
        for(let dx=-10;dx<=15;dx++){
          const d=dx-center;
          const edge=Math.abs(d)/(spread+.25);
          const wave=Math.sin(d*1.19+clock*2.2+.55*ripple);
          const fold=Math.sin(row*.83+d*.52-clock*11);
          const heat=1-u*.90-edge*(.87+.13*u)+(.02+.26*u)*fold+.18*wave;
          if(heat<=0 || u>1.4) continue;
          const k=Math.min(5,Math.floor(heat*5.5));
          ink(g,x+dx,y-row+row*tail+d*si*.28,1,tail<-.15?2:1,heatColors[k]);
        }
      }
      trace(g,x-3*co,y-3*si,x,y-1,roll>0?'#ffe6a4':'#f5b564');
    }
    // Puffs expand into overlapping lobes. The rising edge catches daylight,
    // the underside stays dark, and the lowest smoke can veil the flame tips.
    for(let i=8;i>=0;i--){
      const birth=Math.floor((t-.09)/.165)-i;
      if(birth<0 || smokeOnly && birth>10) continue;
      const age=t-.09-birth*.165,p=age/1.42;
      if(p<0 || p>=1) continue;
      const n=hash(seed,birth),phase=(n%628)*.01;
      const r=(smokeOnly?1.1:2)+p*(smokeOnly?4:7);
      const px=x+windX*age+Math.sin(phase+age*2.7)*r*.64;
      const py=y-1+windY*age-age*age*5;
      const opacity=(smokeOnly?.42:.85)*Math.min(1,age*5)*(1-p*p);
      for(let row=-Math.ceil(r);row<=r;row++) {
        const h=row/r;
        if(Math.abs(h)>=1) continue;
        const width=r*Math.sqrt(1-h*h)*(1+.24*Math.sin(phase+h*4.3));
        const left=px-width+h*r*.31;
        g.globalAlpha=opacity;
        ink(g,left,py+row,width*2+1,1,smokeOnly?'#899093':'#343437');
        g.globalAlpha=opacity*.85;
        ink(g,left+.3*width,py+row,width*(1.2-.7*h),1,smokeOnly?'#afb2aa':'#514e4d');
        if(h<-.28) ink(g,left+width*.55,py+row,width*.74,1,smokeOnly?'#bec0b7':'#6c6761');
      }
    }
    g.restore();
  }
  let lightPool;
  function airLight(g,a,left,anchor,time) {
    // A high lamp leaves a bright core and a feathered edge on every surface below.
    if(!lightPool) {
      lightPool=document.createElement('canvas');
      lightPool.width=61;lightPool.height=77;
      const brush=lightPool.getContext('2d');
      brush.translate(30.5,38.5);brush.scale(30,38);
      const light=brush.createRadialGradient(-.04,-.06,0,0,0,1);
      light.addColorStop(0,'rgba(255,249,223,.48)');
      light.addColorStop(.54,'rgba(253,245,214,.38)');
      light.addColorStop(.74,'rgba(247,237,204,.29)');
      light.addColorStop(.85,'rgba(233,224,195,.12)');
      light.addColorStop(1,'rgba(233,224,195,0)');
      brush.fillStyle=light;brush.fillRect(-1,-1,2,2);
    }
    const age=time-(a.answered??-Infinity);
    const focus=eased(age/.14)*(1-eased((age-1.1)/1.45));
    const x=Math.round(a.beamX-left),y=Math.round(anchor-a.beamLead);
    g.save();g.globalAlpha=(a.fade??1)*(.76+.24*focus);g.drawImage(lightPool,x-30,y-38);
    if(focus>0){
      g.globalAlpha=focus*(a.fade??1)*.94;
      g.drawImage(lightPool,x-23,y-30,47,61);
    }
    g.restore();
  }
  let headlightPool;
  const lightSpills=new Map();
  function roadGlow(g,x,y,color,strength) {
    if(strength<.01)return;
    if(!lightSpills.has(color)){
      const s=document.createElement('canvas');s.width=65;s.height=37;
      const b=s.getContext('2d');b.scale(32,18);
      const gradient=b.createRadialGradient(1,1,.05,1,1,1);
      gradient.addColorStop(0,color+'bd');gradient.addColorStop(.45,color+'57');gradient.addColorStop(1,color+'00');
      b.fillStyle=gradient;b.fillRect(0,0,2.04,2.06);lightSpills.set(color,s);
    }
    g.save();g.globalAlpha=strength;g.drawImage(lightSpills.get(color),Math.round(x)-32,Math.round(y)-18);g.restore();
  }
  function headlights(g,v,x,y,strength) {
    if(v.towed)return;
    if(!headlightPool) {
      headlightPool=document.createElement('canvas');
      headlightPool.width=46;headlightPool.height=32;
      const brush=headlightPool.getContext('2d');
      for(let row=0;row<32;row++) {
        const near=row/31,spread=Math.round(2+(1-near)*11);
        for(const lamp of [15,30]) {
          brush.fillStyle='rgba(222,227,193,'+(.105*near*near)+')';
          brush.fillRect(lamp-spread,row,spread*2+1,1);
          brush.fillStyle='rgba(241,226,181,'+(.12*near**3)+')';
          brush.fillRect(lamp-Math.ceil(spread/2),row,spread+1,1);
        }
      }
    }
    g.save();g.translate(Math.round(x),Math.round(y));
    g.rotate((v.angle||0)+(v.facing==='down'?Math.PI:0));
    g.globalAlpha=strength;g.drawImage(headlightPool,-23,v.federal?-56:-51);g.restore();
  }
  function overheadFixtures(g,c,left,far,fixtures,seconds,night) {
    const cx=g.canvas.width*.5,cy=cameraFoot(g.canvas.height);
    for(const f of fixtures){
      const signal=f.type==='signal',mast=f.type==='mast',side=f.side;
      const x=f.x+1-left,y=far-f.y+3;
      const hit=c.impact?.wall?.post && c.impact.x===f.x+1 && c.impact.y===f.y-3;
      const wobble=hit?Math.sign(c.impact.vx || -side)*Math.sin(seconds*23)*Math.exp(-seconds*4.8)*.07:0;
      const height=mast?43:signal?27:30,reach=lampReach(f.type);
      function point(across,along,z){
        const k=lensHeight/(lensHeight-z);
        return [Math.round(cx+(x+side*across+z*wobble-cx)*k),Math.round(cy+(y+along-cy)*k)];
      }
      function beam(a,b,tint){trace(g,...a,...b,tint);}
      const base=point(0,0,0),collar=point(0,0,5),top=point(0,0,height);
      const head=point(reach,0,height+4),elbow=point(signal?2:4,0,height+2);
      const shadow=night>.55?'#424853':'#586461',edge=night>.55?'#899495':'#b1b6aa';
      bevel(g,x-3,y-2,7,6,1,shadow);ink(g,x-2,y-2,4,1,edge);
      beam([base[0]+1,base[1]],[top[0]+1,top[1]],shadow);
      beam(base,top,edge);beam([base[0]-1,base[1]],collar,'#6c7876');
      ink(g,collar[0]-1,collar[1],3,1,'#89918b');
      beam(top,elbow,edge);beam(elbow,head,edge);
      if(signal || mast)beam(point(0,0,height-6),point(signal?17:11,0,height+3),'#71817f');
      if(!signal){
        const [hx,hy]=head;
        // From above the metal hood is visible, with only a sliver of lens below it.
        const lx=hx+(side<0?-5:0);
        bevel(g,lx-1,hy-2,8,4,1,'#495656');ink(g,lx,hy-2,5,1,edge);
        ink(g,lx+1,hy-1,4,1,'#798481');ink(g,lx+1,hy+1,4,1,night>.3?'#efdab2':'#b5b6a6');
        continue;
      }
      const junction=c.cityJunction(f.y),color=c.signalColor(junction,c.elapsed);
      const cross=c.signalColor(junction,c.elapsed,true);
      // The cross street has its own head, cantilevered from the same
      // corner post. Its lens faces traffic arriving from the far curb.
      const crossHead=point(0,side*51,29);
      beam(point(0,0,24),crossHead,edge);
      beam(point(0,0,18),point(0,side*15,25),shadow);
      const [ax,ay]=crossHead,depth=Math.min(9,Math.round(Math.abs(ax-cx)*.067));
      if(depth>0){
        const face=ax<cx?ax+1:ax-depth-1;
        bevel(g,face,ay-4,depth+1,9,1,'#283235');
        if((cx-ax)*side>0 && depth>=4){
          const lens=cross==='red'?0:cross==='amber'?1:2;
          const width=depth>6?2:1;
          const dx=Math.round((depth-2-width)*lens/2);
          const fx=ax<cx?face+1+dx:face+depth-1-width-dx;
          ink(g,fx,ay-1,width,3,['#e46e51','#edb869','#78cda4'][lens]);
          ink(g,fx,ay,1,1,'#f9edc8');
        }
      }
      bevel(g,ax-2,ay-6,4,12,1,'#434d52');ink(g,ax-2,ay-4,1,9,edge);
      const [hx,hy]=head;
      const toward=side<0?1:-1;
      const faceHeight=Math.min(12,Math.round(Math.abs(cy-hy)/12));
      const below=cy>=hy,faceY=below?hy+1:hy-faceHeight-1;
      const facing=(cy-hy)*toward>0;
      if(faceHeight){
        bevel(g,hx-5,faceY,11,faceHeight+1,1,'#303a3c');
        if(facing && faceHeight>=4){
          // The visor hides the top two rows. Divide the remaining face
          // into three projected cells and preserve the lit lens edge-on.
          const rows=faceHeight-2,depth=rows>=8?2:1;
          for(const [i,lens,tint] of [[0,'red','#ed7664'],[1,'amber','#f0bc69'],[2,'green','#8ed4ac']]){
            const active=color===lens;
            if(rows<3 && !active)continue;
            const inset=2+Math.round(i*(rows-depth)/2);
            const yy=below?faceY+inset:faceY+faceHeight-inset-depth+1;
            ink(g,hx-1,yy,3,depth,active?tint:'#424e4d');
            if(active)ink(g,hx,yy,1,1,'#fff0cb');
          }
        }
      }
      bevel(g,hx-7,hy-2,15,4,1,'#495253');ink(g,hx-6,hy-2,12,1,'#8a8c80');
      for(const dx of [-4,4])ink(g,hx+dx,hy-2,1,3,'#68726d');
      const [bx,by]=point(2,0,13);
      bevel(g,bx-2,by-2,5,6,1,'#343e40');
      if(cross==='green'){
        // Walk icon: head, torso and two separated feet.
        ink(g,bx,by-1,1,1,'#c3c9b2');trace(g,bx,by,bx+1,by+2,'#84ba99');
        trace(g,bx+1,by+2,bx-1,by+4,'#84ba99');trace(g,bx+1,by+2,bx+2,by+4,'#84ba99');
      }else{
        // A red stop hand is a familiar pedestrian signal, not a colored dot.
        ink(g,bx,by+1,2,2,'#c88070');ink(g,bx,by-1,1,2,'#c88070');ink(g,bx+1,by-2,1,3,'#c88070');
      }
    }
  }
  // A dry plant has a broken root and crooked, forked stems around an open
  // crown. Keep those branches attached as the wind turns the plant over.
  const brushModels=Array.from({length:8},(_,seed)=>{
    const stems=[];
    for(let i=0;i<7;i++){
      const bits=hash(i+27,seed+50),a=i*2.4+(bits%31)/55;
      const point=(angle,r,z)=>[Math.cos(angle)*r,Math.sin(angle)*r*.87,z];
      const root=[-1,.5,-5],knee=point(a,3,-3.5),elbow=point(a+.21,6.1,.2);
      const tip=point(a+.49,4.7,3.5+(bits>>>9)%5);
      const fork=point(a-.55,6.1+(bits>>>18)%4,1+(bits>>>16)%4);
      stems.push([[root,knee],[knee,elbow],[elbow,tip],[elbow,fork],
        [fork,point(a-.75,6.5,4.2+(bits>>>13)%3)],
        [tip,point(a+.68,3.4,tip[2]+1.1)],
        [knee,point(a-.46,6.3,-3.2)]]);
      if(i===0)stems[i].push([root,[-2.4,1,-7.4]]);
    }
    return stems;
  });
  function tumbleweed(g,w,left,far,clock) {
    if(!Number.isFinite(w.x))return;
    const age=w.hit===null?0:Math.max(0,clock-w.hit),variant=hash(w.y,12)%8;
    const size=1+variant*.049,stems=brushModels[variant];
    const center=(w.hitX??w.x)-left;
    const spin=w.spin+((w.hitX??w.x)-w.at)/(7.4*size);
    const lift=1.8*Math.max(0,Math.sin(spin*1.85+w.spin))**2;
    const y=far-w.y;
    // At impact the individual stems inherit the wind, then skid to rest.
    const drag=1-Math.exp(-3.8*age),pieces=[];
    for(let i=0;i<stems.length;i++){
      const bits=hash(i+3,variant+1),a=spin+drag*((bits%9)-4);
      const ca=Math.cos(a),sa=Math.sin(a),yaw=.56+.29*Math.sin(a*.54+w.spin);
      const cy=Math.cos(yaw),sy=Math.sin(yaw);
      const px=center+drag*(w.vx*.19+(bits%25)-12);
      const py=y+drag*(15+(bits>>>7)%20);
      const h=(1-drag)*(lift+4)+drag*1.4+Math.max(0,age*(.42-age))*100;
      function vertex([u,v,z]){
        const along=(ca*u+sa*z)*size,up=(ca*z-sa*u)*size;
        const depth=along*sy+v*cy;
        return [px+along*cy-v*sy,py+depth*.88-up*(.47-.15*drag)-h,depth*.43+up];
      }
      for(const [index,[start,end]] of stems[i].entries()){
        const p=vertex(start),q=vertex(end);
        pieces.push({p,q,index,light:(p[2]+q[2])*.5});
      }
      if(age || i===0){
        g.fillStyle='rgba(38,30,28,.26)';
        const span=age?3:Math.round(6*size);
        g.fillRect(Math.round(px-span+1),Math.round(py),2*span,2);
        if(!age)g.fillRect(Math.round(px-span+3),Math.round(py-1),2*span-4,1);
      }
    }
    pieces.sort((a,b)=>a.light-b.light);
    for(const {p,q,index,light} of pieces){
      const color=light< -2?'#5f4e44':light<1?'#816d57':light<4?'#ac8e69':'#c7ac83';
      trace(g,p[0],p[1],q[0],q[1],color);
      if(index===1 && light>0)ink(g,p[0],p[1],2,1,'#997c5d');
    }
  }
  let hullSprite,beamFoot;
  function makeHull() {
    const sprite=document.createElement('canvas');sprite.width=71;sprite.height=38;
    const ctx=sprite.getContext('2d'),pixels=ctx.createImageData(71,38);
    for(let y=0;y<38;y++)for(let x=0;x<71;x++){
      const px=x-35,py=y-20;
      const u=px/32,v=py/12,rad=Math.hypot(u,v);
      const below=Math.hypot(px/30,(py-3)/11);
      const cu=(px+2)/14,cv=(py+6)/9,dome=cu*cu+cv*cv;
      if(rad>1 && below>1 && dome>=1)continue;
      let r=55,b=62,green=60;
      if(rad<=1){
        // A brushed, shallow lens reflecting desert light on its sunward rim.
        const angle=Math.atan2(v,u);
        const facing=-u*.56-v*.77;
        const sheen=31*Math.max(0,facing)+43*Math.exp(-((u+.42)**2/.10+(v+.42)**2/.07));
        const cut=rad>.91?18:rad>.86?-11:rad>.78?6:0;
        const seam=rad>.48 && rad<.87 && Math.abs(Math.sin(angle*7+.23))<.048?11:0;
        const value=Math.round((91+sheen+facing*29+cut-seam)/7)*7;
        r=value+5;green=value+4;b=value;
      } else if(py>9) {r=44;green=48;b=50;}
      if(dome<1){
        const z=Math.sqrt(1-dome),glint=Math.exp(-((cu+.36)**2/.09+(cv+.48)**2/.035));
        const sky=Math.round((34*z-21*cv-12*cu+63*glint)/8)*8;
        r=49+sky;green=66+sky;b=71+sky;
        if(dome>.79 && cv>0){r=54;green=57;b=59;}
      }
      const i=(y*71+x)*4;pixels.data[i]=r;pixels.data[i+1]=green;pixels.data[i+2]=b;pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    for(const [x,y] of [[12,26],[18,29],[44,31],[51,30]])ink(ctx,x,y,4,1,'#373e3d');
    ink(ctx,30,33,9,1,'#a6ae9c');
    return sprite;
  }
  function saucer(g,c,left,anchor,clock,front) {
    const u=c.ufo;if(!u)return;
    const x=Math.round(u.x-left),y=Math.round(anchor-u.lead),tx=Math.round(u.aim-left);
    const entry=u.entry??1;
    const light=u.shutdown||u,decay=u.lightDecay??1;
    const charge=decay*(light.level??1),beam=light.beam,locked=light.locked;
    g.save();
    if(!front) {
      for(let i=0;i<4;i++){
          const scale=.35+.65*entry;
          g.fillStyle='rgba(38,33,37,.045)';g.beginPath();g.ellipse(x+17,y+59,(34-i*2)*scale,(13-i)*scale,.10,0,Math.PI*2);g.fill();
      }
      if(u.departure>0 || charge<=0 || u.recovering || entry<1){g.restore();return;}
      if(!beamFoot){
        beamFoot=document.createElement('canvas');beamFoot.width=54;beamFoot.height=32;
        const ctx=beamFoot.getContext('2d');ctx.scale(27,16);
        const light=ctx.createRadialGradient(1,1,.05,1,1,1);
        light.addColorStop(0,'rgba(204,240,207,.79)');light.addColorStop(.6,'rgba(151,211,169,.49)');
        light.addColorStop(1,'rgba(144,202,164,0)');ctx.fillStyle=light;ctx.fillRect(0,0,2,2);
      }
      const radius=u.radius??18,foot=Math.round(radius*1.5*(.66+.34*charge));
      g.globalAlpha=charge;
      const active=charge*eased(u.age/1.1)*(beam?.89:locked?.48+.35*light.warning:.27);
      g.globalAlpha=active;
      g.drawImage(beamFoot,tx-foot,anchor-16,foot*2,32);
      g.globalAlpha=charge;
      if(beam){
        for(let i=0;i<6;i++){
          const w=(radius+4-3*i)*(.66+.34*charge);
          g.fillStyle='rgba(139,211,159,.045)';g.beginPath();
          g.moveTo(x-4+i*.5,y+10);g.lineTo(tx-w,anchor);g.quadraticCurveTo(tx,anchor+w*.6,tx+w,anchor);
          g.lineTo(x+4-i*.5,y+10);g.closePath();g.fill();
        }
      }
    } else {
      if(!hullSprite)hullSprite=makeHull();
      g.translate(x,y);
      g.scale(.35+.65*entry,.35+.65*entry);
      const bank=Math.max(-.105,Math.min(.105,(u.aim-(u.shutdown?.x??u.x))*.0024));
      g.rotate(bank+.17*eased((u.departure||0)*2));
      g.drawImage(hullSprite,-35,-20);
      g.globalAlpha=charge;
      if(locked)ink(g,-4,13,8,1,beam?'#c2d4be':'#b8ac8f');
      if(beam)ink(g,-2,14,4,1,'#e1e5cc');
    }
    g.restore();
  }
  function distantSaucers(g,c,left,anchor,clock){
    if(c.handPractice || c.creature)return;
    if(c.lake || !c.legacy){
      const j=c.interchanges.find(j=>j.lake && c.distance>j.start-1040 && c.distance<j.start+380);
      if(j){
        // A distant silver glint banks towards the turnoff just before
        // the exit sign appears. Keep the road and the cart unobstructed.
        const p=(c.distance-j.start+1040)/1420,hop=eased((p-.36)/.58);
        const px=-91+68*p+88*hop-left,py=anchor*(.34-.54*hop)+4*Math.sin(p*9);
        if(!hullSprite)hullSprite=makeHull();
        g.save();g.globalAlpha=eased(p*5)*.92;
        g.translate(Math.round(px),Math.round(py));g.rotate(-.23*hop);
        const w=16-9*hop;
        g.drawImage(hullSprite,-w/2,-w/4,w,w/2);
        if(!quietMotion && p>.22 && p<.46) {
          const a=Math.sin((p-.22)*Math.PI/.24);
          g.globalAlpha=a*.77;ink(g,-3-6*a,-2,12*a,1,'#fff5c7');
          ink(g,-3,-2-3*a,1,6*a,'#fffde4');
        }
        g.restore();
      }
      if(!c.ufo || !c.lake || c.ufo.entry<1)return;
      if(!hullSprite)hullSprite=makeHull();
      for(let i=0;i<2;i++){
        const a=eased((c.ufo.age-9-i*5)/3)*(1-eased((c.ufo.departure||0)*2.2));
        if(!a)continue;
        const sign=i?1:-1,x=-134+sign*(105+63*(1-a))+12*Math.sin(clock*.67+i)-left;
        const y=anchor*(.12+i*.13)+6*Math.sin(clock*.49+3*i);
        g.save();g.globalAlpha=a*.78;
        g.drawImage(hullSprite,Math.round(x)-9,Math.round(y)-5,18,10);g.restore();
      }
      return;
    }
    const d=c.distance,stageLength=6500;
    if(d<=c.ufoStart+stageLength)return;
    if(!hullSprite)hullSprite=makeHull();
    for(let i=0;i<4;i++){
      const at=c.ufoStart+Math.max(1,i)*stageLength;
      const alpha=eased((d-at)/1800);if(alpha<.01)continue;
      const side=i%2?1:-1,slot=Math.floor(i/2),phase=clock*.11+i*1.73+at*.00003;
      const wx=-134+side*(116+slot*46)+Math.sin(phase)*13;
      const y=anchor*(.16+slot*.21+(i%2)*.12)+Math.sin(phase*.7)*5;
      const x=wx-left;
      g.save();g.globalAlpha=alpha*(.64-slot*.12);g.translate(Math.round(x),Math.round(y));
      g.scale(.24-slot*.035,.24-slot*.035);g.rotate(Math.sin(phase)*.035);
      g.drawImage(hullSprite,-35,-20);
      ink(g,-12,0,24,2,'#81908c');
      g.restore();
    }
  }
  let signalFrame;
  const takeoverGrades=new WeakMap();
  const quietMotion=typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  let handShadow,handExposure,erasure;
  const handImage=typeof document==='undefined'?null:document.getElementById?.('playback-hand');

  function gripPose(c,left,anchor,crashSeconds){
    const b=c.creature,a=b?.attack,median=-134-left;
    const arrival=b.entry;
    const hover=Math.min(119,anchor*.54);
    const restX=(b?.home??-134)-left;
    // In a quick pair the hand bounces off the pad without uncurling.
    const neutral=-.61,restGrip=(a?a.style==='tap':b?.remaining>0)?.73:.22;
    let x=restX,y=anchor-hover,roll=neutral,grip=restGrip;
    let recoil=0,tension=0,altitude=.75,bend=0,contact=0,load=0;
    let shadeX=x,shadeY=y+18;
    if(arrival<1){
      const u=arrival;
      // The fingers close as the wrist drops into the camera's field.
      x-=(b.leaving?-1:1)*((restX+99)*(1-u)+22*Math.sin(Math.PI*u));
      y-=(y+134)*(1-u)+18*Math.sin(Math.PI*u);
      roll-=.30*(1-u);bend=-9*Math.sin(Math.PI*u);
      grip=restGrip*eased((u-.39)/.61);
      shadeX=x;shadeY=y+18;
    }else if(!a){
      const u=Math.min(1,b.clock/Math.max(.01,b.rest));
      const breath=Math.sin(u*Math.PI)**2;
      grip+=.08*breath;y-=4*breath;shadeY=y+18;
    }else{
      const erased=c.crashReason==='erased';
      const t=b.clock,q=c.strikePoint(a,t,c.distance),age=q.age;
      const wind=eased(t/(a.warn*.61)),hook=a.style==='hook',tap=a.style==='tap';
      const drop=tap?.245:.345;
      const down=Math.min(1,Math.max(0,(age+drop)/drop));
      const drive=down*down*(.76+.24*down);
      const ground=anchor-q.lead;
      const height=hover+(tap?-16:hook?8:21)*Math.sin(Math.PI*t/a.warn)**2;
      const side=Math.min(1,Math.max(-1,(a.target+134)/84));
      const direction=hook?Math.sign(a.sweep):side;
      const committed=-.41-.22*side+(hook?.31:.08)*direction;
      const arc=Math.sin(Math.PI*wind);
      x=a.from-left+(a.target-a.from)*wind-(hook?32:11)*arc*direction+(q.x-a.target);
      y=anchor-height+(ground-anchor+height)*drive;
      // A diffuse shadow first catches the fingers. It converges on the
      // exact pavement target before the descending fingertip gets there.
      const shadowLead=eased((age+.76)/.33);
      shadeX=x;shadeY=y+18+(ground-y-18)*shadowLead;
      grip=restGrip+(.97-restGrip)*wind+.03*drive;
      tension=wind*(1-drive);
      bend=-6*arc+10*direction*wind-7*direction*drive;
      roll=neutral+(committed-neutral)*wind-.08*arc+.08*direction*drive;
      if(hook)roll-=direction*.30*eased(age/a.hold);
      altitude=(.75+.42*arc)*(1-drive);
      if(age>=0){
        const since=age+(erased?crashSeconds:0),retreat=erased?crashSeconds-.21:age-a.hold;
        const u=Math.max(0,Math.min(1,retreat/a.recovery)),returning=eased(u);
        const lift=1-(1-u)**2.15;
        const stop=erased?ground:anchor-14+c.forwardSpeed*a.hold;
        const spring=3.5*Math.sin(since*32)*Math.exp(-since*13);
        contact=1-eased(u/.31);
        load=eased(since/.082)*(1-eased((retreat+.024)/.109))*a.power;
        recoil=Math.exp(-since*10)*a.power;
        bend=direction*(3+12*Math.sin(since*18)*Math.exp(-since*7))*(1-returning);
        grip=1-(a.chained?.27:.78)*returning;
        x+=(a.home-left-x)*returning;
        y=(retreat>0?stop:ground)+spring*contact+(anchor-hover-stop)*lift-10*Math.sin(Math.PI*u)**2;
        if(erased){
          const crush=eased(crashSeconds/.134)*(1-returning);
          y+=(anchor-ground)*crush*.72;
          x+=(c.x-left-x)*crush*.65;
        }
        y-=a.blocked?5*contact:0;
        shadeX=x;shadeY=y+18*lift;
        roll+=(neutral-roll)*returning+.055*Math.sin(since*20)*Math.exp(-since*7);
        altitude=.75*lift+.25*Math.sin(Math.PI*u);
      }
    }
    return {x,y,shadeX,shadeY,median,arrival,roll,grip,altitude,tension,bend,recoil,contact,load};
  }

  // Sand and grit gather under the dropping finger. Light grazes the low
  // edge of the disturbed road, giving the player a cue even on dark paint.
  function landingDust(g,c,left,anchor){
    const b=c.creature,a=b?.attack;
    if(!a || b.clock>a.warn)return;
    const q=c.strikePoint(a,b.clock,c.distance);
    const u=eased((q.age+.72)/.65);
    if(u<=0)return;
    const x=Math.round(q.x-left),y=Math.round(anchor-q.lead);
    g.save();
    g.globalAlpha=.64*u;
    for(let row=-10;row<=6;row++){
      const extent=Math.round((14-7*u)*Math.sqrt(1-(row+2)**2/68));
      g.globalAlpha=u*.27;
      ink(g,x-extent+row*.34-3,y+row,2*extent+6,1,'#070915');
      g.globalAlpha=u*.48;
      ink(g,x-extent+row*.34,y+row,2*extent,1,'#070915');
    }
    g.globalAlpha*=u;
    for(let i=0;i<19;i++){
      const n=hash(i,a.serial+341),angle=n%627*.01;
      const r=10+(n>>>9)%10+(quietMotion?0:(1-u)*22);
      const dx=Math.round(Math.cos(angle)*r),dy=Math.round(Math.sin(angle)*r*.64);
      ink(g,x+dx,y+dy,1+(i%4===1),1,i%3?'#ab9680':'#dfc495');
    }
    g.restore();
  }

  function takeoverLight(g,pose){
    const {width,height}=g.canvas;
    let grade=takeoverGrades.get(g);
    if(!grade || grade.height!==height){
      const tint=g.createLinearGradient(0,0,0,height);
      tint.addColorStop(0,'#686987');tint.addColorStop(.50,'#9d9aaa');tint.addColorStop(1,'#c9aaa1');
      grade={height,tint};takeoverGrades.set(g,grade);
    }
    g.save();g.globalCompositeOperation='multiply';g.fillStyle=grade.tint;g.globalAlpha=pose.arrival;
    g.fillRect(0,0,width,height);g.restore();
  }

  // Let the pad leave a shallow bruise in the asphalt. Its aggregate is
  // thrown from the same spot, not from the player's moving screen position.
  function palmPrint(g,c,m,left,anchor,seconds,source){
    const age=c.creature.age-m.time+seconds;
    const drag=eased((age-.018)/Math.max(.001,m.hold-.018));
    const x0=Math.round(m.from-left),x=Math.round(x0+m.sweep*drag);
    const y=Math.round(anchor+c.distance-m.y);
    if(y>g.canvas.height+54 || age<0)return;
    if(!m.blocked){
      const nx=Math.min(x0,x),w=Math.abs(x0-x);
      for(let k=-7;k<w+8;k++){
        const n=hash(k,m.serial+991);
        const width=5-Math.max(0,Math.max(-k,k-w)-4)+(n%3)-1;
        ink(g,nx+k,y-width,1,width*2,'#161b25');
        ink(g,nx+k,y-width+1,1,width*2-3,'#282a33');
        if(n%4)ink(g,nx+k,y+width-1,1,1,'#555258');
      }
      for(let k=0;k<12+w*.4;k++){
        const n=hash(m.serial*17+k,401),row=n%9-4;
        const col=nx-6+(n>>>6)%(w+13);
        ink(g,col,y+row,1+(n>>>12)%3,1,k%3?'#383a41':'#161b23');
      }
      if(w>3){
        const side=Math.sign(m.sweep);
        for(let k=0;k<w;k+=3){
          const n=hash(m.serial+166,k);
          const px=x0+k*side;
          ink(g,px,y+(n%5)-3,1+k%4,1,'#555258');
          ink(g,px,y+4-(n>>>6)%3,2,1,'#706865');
        }
      }
    }
    if(quietMotion || age>.88)return;
    // Rolling dust catches a warm reflection on its outer shoulder, then
    // breaks apart. It dissipates in place as the road scrolls past.
    if(!m.blocked && age<.57){
      g.save();
      for(let i=0;i<15;i++){
        const n=hash(i+71,m.serial),th=i*2.4;
        const local=age-(n%4)*.012;
        if(local<=0)continue;
        const life=local/(.31+(n>>>8)%24*.01);
        if(life>=1)continue;
        const d=7+(9+(n>>>11)%18)*(1-(1-life)**3)*m.power;
        const sx=x0+Math.cos(th)*d+m.sweep*drag*.52,sy=y+Math.sin(th)*d*.64-life*6;
        const size=Math.round(2+life*(5+(n>>>17)%6));
        const fade=Math.min(1,life*7)*(1-life)**1.4*m.power;
        g.globalAlpha=.32*fade;
        bevel(g,sx-size,sy-size*.66,size*2,size*1.35,Math.round(size*.5),'#91877e');
        g.globalAlpha=.25*fade;
        ink(g,sx-size*.54,sy-size*.67,size,1,'#c5b098');
      }
      g.restore();
    }
    // A few narrow tears copy the actual pavement across the shock front.
    // Only the travelling edge breaks registration and the HUD stays fixed.
    if(age<.21){
      const u=age/.21,kick=(1-u)*m.power;
      // The strike tears a short wave through the rendered pavement.
      // Pixels outside the moving crest stay registered with the road.
      const radius=Math.round(10+m.power*59*(1-(1-u)**2));
      for(let dy=-radius;dy<=radius;dy+=2){
        const span=Math.round(Math.sqrt(radius*radius-dy*dy));
        const v=Math.round(y+dy*.62);
        for(const side of [-1,1]){
          const px=x+span*side-5;
          const offset=Math.round(5*kick*span/radius)*side;
          g.drawImage(source,px-offset,v-Math.round(3*kick*dy/radius),10,2,px,v,10,2);
        }
      }
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6+.19,dx=Math.cos(a),dy=Math.sin(a);
        const xx=Math.round(x+dx*(11+34*u)),yy=Math.round(y+dy*(6+19*u));
        g.drawImage(source,xx-5,yy-1,11,2,xx-5+Math.round(6*kick*dx),yy-1+Math.round(3*kick*dy),11,2);
      }
    }
    for(let i=0;i<24;i++){
      const n=hash(i+37,m.serial+76),a=(n%628)*.01;
      const delay=m.sweep?m.hold*i/26:0,t=age-delay;
      if(t<0)continue;
      const size=1+(n>>>16)%3,life=.25+(n>>>7)%26*.01;
      const u=Math.min(1,t/life),fall=4*u*(1-u);
      const range=7+m.power*(7+(n>>>10)%24)*(1-(1-u)**2);
      const px=x0+m.sweep*eased((delay-.018)/Math.max(.001,m.hold-.018))+Math.cos(a)*range;
      const py=y+Math.sin(a)*range*.56;
      const up=fall*(3+(n>>>19)%14);
      if(t>life+.15)continue;
      if(up>1)ink(g,px+1,py+1,size,1,'#151923');
      ink(g,px,py-up,size,1+(i%3===0),m.blocked?'#c48054':'#292932');
      if(up>1)ink(g,px,py-up,1,1,i%5===0?'#ffd48a':'#88817b');
    }
    if(m.sweep && !m.blocked && age<.43){
      // Short, incandescent streaks peel off the trailing edge of the nail.
      for(let i=0;i<17;i++){
        const n=hash(i+3,m.serial+508),start=.04+i*.011;
        const p=(age-start)/(.10+(n%9)*.012);
        if(p<0||p>=1)continue;
        const origin=x0+m.sweep*eased((start-.018)/(m.hold-.018));
        const run=-Math.sign(m.sweep)*(10+n%24);
        const lift=(n>>>4)%17,across=(n>>>7)%19-8;
        const tail=Math.max(0,p-.17*(1-p));
        const yAt=u=>y+u*across-lift*4*u*(1-u);
        trace(g,origin+tail*run,yAt(tail),origin+p*run,yAt(p),p<.32?'#ffdfa2':p<.7?'#df9c61':'#956353');
      }
    }
  }

  // Capture just the cart into native pixels. Its topmost wirework is the
  // first part swallowed by the fingertip and the caster is the last to go.
  function drawGrip(g,pose,source,clock,ground){
    if(!handImage?.naturalWidth || pose.arrival<=0)return;
    const width=handImage.naturalWidth/8,height=256,pressure=Math.round(pose.load*16);
    const frame=pressure?47+pressure:Math.round(pose.grip*47);
    const sx=frame%8*width,sy=Math.floor(frame/8)*height;
    if(ground && !handShadow){
      handShadow=document.createElement('canvas');
      handShadow.width=handImage.naturalWidth;handShadow.height=handImage.naturalHeight;
      const ctx=handShadow.getContext('2d');ctx.drawImage(handImage,0,0);
      ctx.globalCompositeOperation='source-in';ctx.fillStyle='#11101b';ctx.fillRect(0,0,handShadow.width,handShadow.height);
    }
    if(!ground){
      if(!handExposure){
        handExposure=document.createElement('canvas');handExposure.width=width;handExposure.height=height;
      }
      const glass=handExposure.getContext('2d');
      glass.clearRect(0,0,width,height);
      glass.drawImage(handImage,sx,sy,width,height,0,0,width,height);
      // Broken rows of the running game show through the skin. Map them
      // along the extensor tendon so the reflection bends with the index.
      glass.save();glass.globalCompositeOperation='source-atop';
      const viewport=source.width,high=source.height;
      for(let row=42;row<227;row+=2){
        const u=(row-42)/185;
        const cx=111-67*u-11*u*u;
        const spread=1+6*Math.sin(Math.PI*u)**2;
        const curve=Math.round(cx+3*Math.sin(u*6+.5));
        const wy=Math.max(0,Math.min(high-1,Math.round((.8-u*.63)*high)));
        const ww=Math.round(2*spread);
        glass.globalAlpha=(row%8===0?.54:.29)*(.65+.35*pose.tension);
        glass.drawImage(source,Math.round(pose.median)-45,wy,90,2,curve, row,ww,2);
        if(row%12===0 && u>.18 && u<.9){
          glass.globalAlpha=.5;
          ink(glass,curve+ww,row,2,1,'#a6b7b0');
        }
      }
      // The exposed image travels along the wrist as the pad touches down.
      if(pose.recoil>.04 && !quietMotion){
        glass.globalAlpha=pose.recoil*.66;
        const pos=128+Math.round((clock*90)%65);
        for(const dy of [-5,0,2])glass.drawImage(source,0,Math.max(0,Math.min(high-1,pos)),viewport,1,0,pos+dy,width,1);
      }
      glass.restore();
    }
    // The sculpt rotates about the last index joint. Wrist extension
    // bends the forearm rows only; the contact point stays planted.
    const f=pressure/16;
    const pivotX=43.6+4.1*eased((pose.grip-.42)/.53)-Math.sin(pose.grip*Math.PI)*.96-2.1*(2*f-f*f);
    const pivotY=244-1.8*eased((pose.grip-.43)/.55)-2.6*f-5.3*f*f;
    const scale=1.32+.13*pose.altitude;
    const strips=[0,48,76,98,116,129,141,154,256];
    for(let layer=ground?0:2;layer<(ground?2:3);layer++){
      const shadow=layer<2,soft=layer===0;
      const sheet=shadow?handShadow:handExposure;
      const ox=shadow?sx:0,oy=shadow?sy:0;
      g.save();
      g.globalAlpha=shadow?(soft?.11:.32+.20*pose.contact):1;
      g.translate(Math.round(shadow?pose.shadeX:pose.x),Math.round(shadow?pose.shadeY:pose.y));
      g.rotate(pose.roll);g.scale(scale,scale);
      const shape=row=>{
        const u=eased((149-row)/116);
        const cast=shadow?(pose.altitude*4+(soft?3:0)+u*11):0;
        // Cast daylight down/right in world space even as the hand rotates.
        const cx=(.48*Math.cos(pose.roll)+Math.sin(pose.roll))*cast;
        const cy=(Math.cos(pose.roll)-.48*Math.sin(pose.roll))*cast;
        return [pose.bend*u+cx,cy];
      };
      const [dx,dy]=shape(0);
      // Continue the tangent of the forearm above the crop on tall screens.
      // The elbow is wider than the wrist. Its outline meets the sculpt at
      // the same angle, even during the recoil after a sideways drag.
      g.save();g.translate(dx-pivotX,dy-pivotY);
      g.transform(1,0,-.41,1,0,0);
      g.drawImage(sheet,ox,oy,width,4,0,-260,width,261);
      g.restore();
      for(let i=1;i<strips.length;i++){
        const lo=strips[i-1],hi=strips[i],h=hi-lo;
        const [lx,ly]=shape(lo),[hx,hy]=shape(hi);
        g.save();g.translate(-pivotX+lx,lo-pivotY+ly);
        g.transform(1,0,(hx-lx)/h,1+(hy-ly)/h,0,0);
        g.drawImage(sheet,ox,oy+lo,width,h,0,0,width,h+.25);g.restore();
      }
      g.restore();
    }
    // Only the contact fails to register. Fragments come directly out of
    // the rendered fingers and retain the rim light and nail detail.
    if(!ground && !quietMotion && pose.recoil>.08){
      for(let i=0;i<4;i++){
        const xx=Math.round(pose.x-26+i*3),yy=Math.round(pose.y-22+i*5);
        g.drawImage(g.canvas,xx,yy,31,2,xx+Math.round((i%2?1:-1)*pose.recoil*15),yy,31,2);
      }
    }
  }
  function drawPlayback(g,c,left,anchor,crashSeconds,ground=false){
    const world=g.canvas;
    if(!signalFrame)signalFrame=document.createElement('canvas');
    if(signalFrame.width!==world.width || signalFrame.height!==world.height){
      signalFrame.width=world.width;signalFrame.height=world.height;
    }
    const pose=gripPose(c,left,anchor,crashSeconds);
    if(ground){
      takeoverLight(g,pose);
      const saved=signalFrame.getContext('2d');
      saved.drawImage(world,0,0);
      landingDust(g,c,left,anchor);
      for(const m of c.creature?.marks||[])palmPrint(g,c,m,left,anchor,crashSeconds,signalFrame);
    }
    // When a curled finger passes high over the player, let a little of
    // the live picture through its skin. The descending pad stays opaque.
    const clear=!ground && c.state==='run' && pose.y>anchor-50 && Math.abs(c.x-left-pose.x)<88;
    if(clear){
      g.save();
      const x=Math.round(c.x-left),y=Math.round(anchor);
      const saved=signalFrame.getContext('2d');
      saved.drawImage(world,x-19,y-22,38,44,x-19,y-22,38,44);
      drawGrip(g,pose,signalFrame,c.elapsed,false);
      const visibility=eased((pose.y-anchor+50)/34);
      for(let j=0;j<6;j++){
        g.globalAlpha=visibility*(.08+.14*(j===5));
        const w=19-j*2,h=22-j*2;
        g.drawImage(signalFrame,x-w,y-h,w*2,h*2,x-w,y-h,w*2,h*2);
      }
      g.restore();
    }else drawGrip(g,pose,signalFrame,c.elapsed+crashSeconds,ground);
  }
  function draw(g,c,crashSeconds=0,view=null) {
    const width=g.canvas.width,height=g.canvas.height;
    const impact=c.state==='crash'?c.impact:null;
    const path=c.runoff;
    // Real time from first contact through the last bounce.
    const realAge=crashSeconds;
    // Follow the chassis through the first rebound, then settle the camera.
    // Nothing in the lot can trigger the high-speed camera move.
    const motorwayHit=impact && c.distance>=c.freewayEnd && !c.legacy;
    const hitSpeed=motorwayHit?Math.max(impact.force||0,impact.panelForce||0):
      impact?.vehicle && impact.kind==='traffic'?Math.max(impact.panelForce,impact.force-95):impact?.wall?
      Math.abs(impact.vx*impact.wall.nx+impact.vy*impact.wall.ny)*.58:0;
    const intensity=quietMotion || c.distance<c.roadStart || !Number.isFinite(hitSpeed)?0:eased((hitSpeed-40)/84);
    const settled=(impact || path)?c.aftermath?.(crashSeconds):null;
    const cartPose=settled?.cart;
    const dx=cartPose?cartPose.x-c.x:0,dy=cartPose?c.distance-cartPose.y:0;
    const angle=cartPose?.angle??c.turn;
    const n=Math.min(30,Math.floor(crashSeconds*30));
    const normalX=impact?.wall?.nx??(c.x-(impact?.x??c.x)),normalY=impact?.wall?-impact.wall.ny:(impact?.y??c.distance)-c.distance;
    const length=Math.hypot(normalX,normalY)||1;
    const motion={nx:normalX/length,ny:normalY/length};
    const follow=cartPose?.roll?settled.camera:null;
    // Preserve the sight line as the closing speeds build on a long run.
    const ahead=Math.min(24,height*.077)*Math.max(0,Math.min(1,(c.forwardSpeed-186)/72));
    // Uncover a little more of the pursuing car at the split on short
    // displays. Follow the road station so a change of stars can't snap
    // the camera back, and preserve the normal view on tall phones.
    const fork=c.interchangeAt(c.distance,580);
    const mirror=fork?.chaseAt!=null && !quietMotion?
      Math.min(20,Math.max(0,111-height*.3))*eased((c.distance-fork.chaseAt)/320)*
      eased((fork.start+930-c.distance)/450):0;
    const anchor=view?Math.round(height*.5+view.lead):Math.round(height*.7+ahead-mirror+(follow?follow.y:-dy*.45));
    const lead=path?eased(crashSeconds/.95)*.45*(c.x-c.cameraX):0;
    const cameraX=view?.x??c.cameraX;
    const left=Math.round(cameraX-width/2+(follow?follow.x:dx*(path?.73:.45))+lead);
    const far=Math.round(c.distance)+anchor;
    g.imageSmoothingEnabled=false;
    g.save();
    for(let row=Math.floor((far-height)/TILE);row<=Math.floor((far-1)/TILE);row++) {
      for(let col=Math.floor(left/TILE);col<=Math.floor((left+width-1)/TILE);col++) {
        g.drawImage(staticTile(g,c,col,row),col*TILE-left,far-(row+1)*TILE);
      }
    }

    if(typeof Marsh!=='undefined' && !(c.lake && far>c.desertStart))Marsh.draw(g,c,left,far,width,height,c.elapsed+crashSeconds);
    riverCurrent(g,c,left,far,width,height,c.elapsed+crashSeconds);
    if(typeof Inlet!=='undefined')Inlet.draw(g,c,left,far,width,height,c.elapsed+crashSeconds);
    if(typeof Pier!=='undefined')Pier.draw(g,c,left,far,width,height,c.elapsed+crashSeconds);
    riverBirds(g,c,left,far,width,height,c.elapsed+crashSeconds);
    marketGulls(g,c,left,far,width,height,c.elapsed+crashSeconds,-1);
    waterTower(g,c,left,far,width,height);
    c.railSound=null;
    if(typeof Rail!=='undefined')Rail.draw(g,c,left,far,width,height,c.elapsed+crashSeconds,trackX);
    if(c.dryLake && far>c.desertStart){
      sandstoneLedges(g,c,left,far,width,height);
      windPumps(g,c,left,far,width,height,c.elapsed+crashSeconds);
    }
    const sunset=Math.max(.72*(c.weather?.warm||0),eased((c.distance-(c.cityStart-4800))/11600)*(1-eased((c.distance-(c.desertStart-6100))/(c.dryLake?8100:6100))));
    const night=c.lake?0:eased((c.distance-(c.cityStart-2100))/11500)*(1-eased((c.distance-(c.desertStart-7000))/(c.dryLake?11600:7000)));
    const trees=vergeTrees(c,left,far,width,height);
    const treeHit=impact?.wall?.tree?impact.wall:c.runoffTree;
    if(typeof Palms!=='undefined')Palms.draw(g,c,left,far,width,height,c.elapsed+crashSeconds,night,sunset,treeHit,crashSeconds-(treeHit?.delay??0),trees.palms);
    drawTrees(g,trees,true,night,sunset,treeHit,crashSeconds-(treeHit?.delay??0));
    if(sunset>0 || night>0){
      g.save();
      // Keep the air color subtle; street lamps and lit windows carry the
      // night mood, not a heavy blue sheet over the whole image.
      g.globalAlpha=.09*sunset;ink(g,0,0,width,height,'#cd916b');
      g.globalAlpha=.21*night;ink(g,0,0,width,height,'#10192c');
      g.restore();
    }
    wetRoad(g,c,left,far,width,height,c.weather,c.elapsed+crashSeconds);
    const happening=c.incident;
    happening?.asset.ground?.(g,c,happening,left,far,c.elapsed+crashSeconds,settled);
    if(c.receipt)Receipt.ground(g,c,left,far,c.elapsed+crashSeconds);
    if(typeof Flyovers!=='undefined')Flyovers.ground(g,c,left,far,width,height,c.elapsed+crashSeconds);
    const flyby=typeof Seaplane!=='undefined' && !c.lake && Seaplane.shadow(g,c,left,far,width,height,c.elapsed+crashSeconds,quietMotion);
    c.flyby=flyby?{dx:flyby.x+left-c.x,vx:flyby.vx,altitude:flyby.altitude,opacity:flyby.opacity}:null;
    if(!c.lake && !quietMotion && far>c.cityStart-43 && far-height<c.cityStart+28){
      const now=c.elapsed+crashSeconds;
      g.save();
      for(const s of [-1,1])for(let i=0;i<26;i++){
        const k=hash(c.seed+i,s),cycle=(now*.54+(k%973)*.001)%1;
        const x=(s<0?-265:-3)+s*(23+(k>>>8)%318)+Math.round(13*cycle);
        if(x<left-10 || x>left+width)continue;
        const y=c.canalY(x)+(k>>>17)%13-6;
        g.globalAlpha=.36*Math.sin(cycle*Math.PI)**2;
        ink(g,x-left,far-y,3+(k>>>13)%6,1,'#adc6ba');
      }
      g.restore();
    }
    const signs=visibleRoadSigns(c,far-height,far);
    if(signs.length && night<.86)roadSignShadows(g,signs,left,far,.28*(1-night));
    const fixtures=far>=c.freewayStart?c.streetFixtures(far-height-96,far+96)
      .filter(f=>f.type==='mast' || f.type==='lamp' || f.type==='signal'):[];
    for(const f of fixtures){
      const x=f.x+1-left,y=far-f.y+3;
      if(night<.86){
        g.save();g.globalAlpha=.22*(1-night);
        const length=f.type==='mast'?1.4:1;
        const sx=x+(12+15*sunset)*length,sy=y+(8+5*sunset)*length;
        trace(g,x,y,sx,sy,'#263237');trace(g,sx,sy,sx+f.side*lampReach(f.type),sy,'#263237');g.restore();
        if(f.type==='signal'){
          g.save();g.globalAlpha=.18*(1-night);
          trace(g,sx-1,sy-1,sx,sy+f.side*51,'#263237');g.restore();
        }
      }
      if(f.type!=='signal' && night>.03){
        lampPool(g,x,y,f.side*lampReach(f.type),night*(f.type==='mast'?.72:f.y<c.oldQuarterStart?.9:1));
        if(f.type==='lamp' && f.y>=c.oldQuarterStart){
          const cool=hash(f.y,62)%5===0;
          g.save();g.translate(x+f.side*33,y);g.scale(1.3,2.3);
          roadGlow(g,0,0,cool?'#95c8d4':'#ffc887',night*(cool?.18:.12));
          g.restore();
        }
      }else if(f.type==='signal'){
        const junction=c.cityJunction(f.y);
        const color=c.signalColor(junction,c.elapsed),cross=c.signalColor(junction,c.elapsed,true);
        const tint={red:'#e56348',amber:'#f6ad56',green:'#60dfa7'};
        const strength=.05+.19*night+.14*(c.weather?.wet||0);
        // Spill follows the active lens. The cross street casts its own
        // much shorter reflection at the corner of the zebra crossing.
        g.save();g.translate(x+f.side*43,y+f.side*16);g.scale(.79,1.82);
        roadGlow(g,0,0,tint[color],strength);g.restore();
        roadGlow(g,x+f.side*9,y+f.side*51,tint[cross],strength*.65);
      }
    }
    if(typeof Neighborhood!=='undefined')Neighborhood.air(g,c,left,far,width,height,c.elapsed+crashSeconds,quietMotion,hash,elevated,cameraFoot(height));
    const cartHit=cartDamage(c);
    const broken=cartHit?.wheel && cartHit.force>.68 && (!impact.vehicle || impact.panelForce>30) && crashSeconds>.09;
    // At dusk the paired lamps pick out lane paint ahead of each vehicle.
    // Cast onto the ground before drawing any vehicle or its shadow.
    const lamps=Math.max(night+.52*sunset*(1-night),(c.weather?.wet||0)*.95,(c.weather?.mist||0)*.84);
    if(lamps>0) {
      for(const v of [...c.traffic,...(c.crossings||[]),...(c.feds||[]),c.patrol,c.backup]) {
        if(!v || v.phase==='parked' || v.wreck?.fire) continue;
        const pose=settled?.poses.get(v)||v;
        const x=pose.x-left,y=far-pose.y;
        if(x<-55 || x>width+55 || y< -60 || y>height+60)continue;
        if(v.club!=='bike' && !v.boat)headlights(g,pose===v?v:{...v,angle:pose.angle},x,y,lamps);
        if(v.fireRescue && !v.wreck && night>.02){
          const pulse=rescuePulse(c.elapsed+crashSeconds);
          if(pulse){
            g.save();g.translate(x,y);g.rotate(pose.angle);
            roadGlow(g,pulse*12,-9,'#ef6041',night*.56);
            roadGlow(g,pulse*10,15,'#e45138',night*.35);
            g.restore();
          }
        }
        if(v.unit && !v.wreck && v.lights!==false && night>.02){
          const beacons=beaconState(v,c.elapsed+crashSeconds);
          g.save();g.translate(x,y);g.rotate((pose.angle||0)+(v.facing==='down'?Math.PI:0));
          if(beacons&1)roadGlow(g,-11,-6,v.federal?'#74b4ea':'#c96459',night*.48);
          if(beacons&2)roadGlow(g,11,-6,v.federal?'#74b4ea':'#729cd9',night*.48);
          g.restore();
        }
      }
    }
    if(path) {
      for(const offset of [-5,5]){
        for(let i=2;i<=Math.min(n,19);i+=3){
          const p=path[i-1],q=path[i];
          const x0=p.x+offset*Math.cos(p.angle),y0=p.y-offset*Math.sin(p.angle);
          const x1=q.x+offset*Math.cos(q.angle),y1=q.y-offset*Math.sin(q.angle);
          if(c.terrainAt(x1,y1)==='grass' && Math.hypot(x1-x0,y1-y0)>1) {
            ink(g,x1-left,far-y1,2,1,offset<0?'#5e6e5f':'#607060');
            ink(g,x1-left+1,far-y1-1,1,1,'#79836b');
          }
        }
      }
    }
    for(const v of [...c.traffic,...(c.feds||[]),c.patrol,c.backup]) {
      if(!v) continue;
      const w=v.wreck;
      if(!w || Math.abs(v.y-c.distance)>height+70) continue;
      const travel=(1-Math.exp(-2.8*Math.max(0,c.elapsed-w.time)))/2.8;
      for(const offset of v.club==='bike'?[0]:[-8,8]) {
        let px,py;
        for(let i=0;i<=4;i++) {
          const step=travel*i/4,a=w.angle+w.spin*step;
          const x=w.x-left+w.vx*step+offset*Math.cos(a)-11*Math.sin(a);
          const y=far-w.y-w.vy*step+offset*Math.sin(a)+11*Math.cos(a);
          if(i) trace(g,px,py,x,y,'#383d3e');
          px=x;py=y;
        }
      }
    }
    const takeover=c.creature;
    if(takeover)drawPlayback(g,c,left,anchor,crashSeconds,true);
    if(c.crashReason==='abducted'){
      const lift=eased(crashSeconds/1.1);
      if(lift<1){
        g.save();g.translate(c.x-left+(c.ufo.x-c.x)*lift,anchor-c.ufo.lead*lift*.45);
        g.scale(1-.65*lift,1-.65*lift);cartGroundShadow(g,0,0,angle+lift*.65,lift);g.restore();
      }
    }else if(cartPose?.roll)skidAndShade(g,c,cartPose,left,far,night);
    else cartGroundShadow(g,c.x-left+dx,anchor+dy,angle,night);
    const spare=c.loose && (settled?.poses.get(c.loose)||c.loose);
    if(spare?.roll)skidAndShade(g,c,spare,left,far,night);
    else if(spare)cartGroundShadow(g,spare.x-left,far-spare.y,spare.angle,night);
    if(c.state==='run')tyreSpray(g,{vy:c.forwardSpeed},c.x-left,anchor,angle,c.weather,c.elapsed,true);
    // Project every vehicle onto the road before painting any sheet metal.
    // A wreck's settled body and contact shadow use the same ground position.
    if(far>=-60 && far-height<=68){
      cartCorral(g,left,far);
    }
    const vehicles=[];
    function queueVehicle(v,index) {
      let pose=settled?.poses.get(v)||v;
      // A driver already facing the cart responds in the simulation.
      // Never slide its rendered body sideways after it has passed.
      const startleAge=v.speed<0?Infinity:c.elapsed+crashSeconds-(v.flinchAt??-Infinity);
      if(startleAge>=0 && startleAge<.46){
        pose={...pose,x:pose.x+v.flinchSide*1.6*Math.sin(Math.PI*startleAge/.46)};
      }
      const x=pose.x-left,y=far-(v.club==='bike'?pose.y:Math.round(pose.y));
      const rider=v.club==='bike' && v.spill?MotorClub.riderAt(c,v,c.elapsed+crashSeconds,left,far):null;
      if((x< -36 || x>width+36 || y< -36 || y>height+36) &&
        (!rider || rider.x< -24 || rider.x>width+24 || rider.y< -24 || rider.y>height+32))return;
      const angle=pose.angle||0;
      // Choose the coachwork once from the vehicle's identity. The fork in the
      // traffic simulation still uses its original compact / standard / long class.
      const model=vehicleModel(v,index);
      const light=sunset>0 || night>0?{night,dx:Math.round(2+3*sunset+(pose.x< -134?1:-1)*night*1.5),
        dy:Math.round(3+3*sunset-2*night)}:null;
      tyreSpray(g,pose,x,y,angle,c.weather,c.elapsed+crashSeconds);
      if(v.club)MotorClub.shadow(g,v,x,y,angle,light,rider);
      else carShadow(g,x,y,angle,model,v.federal,light);
      const time=c.elapsed+crashSeconds;
      const braking=!!(!v.wreck && !(impact?.vehicle===v && crashSeconds>.12) &&
        (pose.braking || v.phase==='brake' || v.bikeBrakeUntil>time || v.brake || v.lampsUntil>time ||
         startleAge>=0 && startleAge<.14 || v.swerve && time-v.swerve.start<v.swerve.out));
      wetTailLights(g,v,x,y,angle,model,c.weather?.wet,night,braking,time);
      vehicles.push({v,pose,x,y,angle,model,light,rider,braking});
    }
    if(c.distance<c.lotEnd+height){
      for(const {x,y,row,color} of c.marketBays){
        if(x<left-36 || x>left+width+36 || y<far-height-36 || y>far+36) continue;
        const style=hash(row,x^c.seed);
        if(style%6) queueVehicle({x,y,color,facing:x===283?'down':'up',model:(style>>>4)%6},0);
      }
      c.parked.forEach(queueVehicle);
      c.obstacles?.forEach(queueVehicle);
      c.lotTraffic?.forEach(queueVehicle);
    }
    if(c.dinerCar)queueVehicle(c.dinerCar,0);
    c.staffCars.forEach(queueVehicle);
    c.traffic.forEach(queueVehicle);
    c.feds?.forEach(queueVehicle);
    c.crossings?.forEach(queueVehicle);
    const patrolStart=vehicles.length;
    if(c.patrol)queueVehicle(c.patrol,0);
    if(c.backup)queueVehicle(c.backup,1);
    const fruit=c.spilledOrange;
    if(fruit && c.distance<height+160) {
      const age=c.elapsed+crashSeconds-fruit.time,roll=1-Math.exp(-age*2.6);
      const x=fruit.x-left+fruit.vx*.8*roll,y=far-fruit.y-27*roll;
      const lift=age<.34?5*Math.sin(Math.PI*age/.34):age<.54?2*Math.sin(Math.PI*(age-.34)/.2):0;
      ink(g,x,y+2,4,1,'#2e3938');
      bevel(g,x-1,y-lift-2,4,4,1,'#bc733c');ink(g,x,y-lift-2,2,1,'#e3aa61');
    }
    drawDebris(g,c.debris,left,far,c.elapsed+crashSeconds,false);
    if(broken)tornCaster(g,left,far,settled?.release,crashSeconds,motion,false);
    for(const b of c.riders||[]) {
      if(b.y>far+165 || b.y<far-height-165 || Math.abs(b.x-cameraX)>width/2+96) continue;
      cyclist(g,b.x-left,far-b.y,b,c.elapsed+crashSeconds,settled?.cyclists.get(b));
    }
    function actor({v,pose,x,y,angle,model,light,rider,braking}) {
      const face=v.facing||'up';
      const struck=impact&&v===impact.vehicle;
      const w=v.wreck,age=w?c.elapsed+crashSeconds-w.time:0;
      const freshDent=struck && crashSeconds>.045 && (!w || impact.panelForce>w.force);
      let damage=null;
      if(freshDent) {
        const a=(v.angle||0)+(face==='down'?Math.PI:0),dx=impact.x-(impact.carX??v.x),dy=(impact.carY??v.y)-impact.y;
        damage={x:Math.round(Math.max(-9,Math.min(9,dx*Math.cos(a)+dy*Math.sin(a)))),
          y:Math.round(Math.max(-24,Math.min(24,dy*Math.cos(a)-dx*Math.sin(a)))),panel:impact.side};
      }
      if(w && !w.towed && !damage) {
        const a=w.angle+(face==='down'?Math.PI:0),dx=w.hitX-w.x,dy=w.y-w.hitY;
        damage={x:w.panelX??Math.round(dx*Math.cos(a)+dy*Math.sin(a)),
          y:w.panelY??Math.round(dy*Math.cos(a)-dx*Math.sin(a)),panel:w.panel};
      }
      if(damage) {
        const force=freshDent?impact.panelForce:w.force;
        damage.force=Math.min(1,force/125);
        const dentAge=freshDent?crashSeconds:c.elapsed+crashSeconds-(w.damageTime??w.time);
        damage.age=dentAge;damage.compression=eased(dentAge/.14);
      }
      const blinkTime=c.elapsed+crashSeconds-(v.signalSince??0);
      const blinking=v.turnSignal && !struck && !w && blinkTime>=0 && Math.floor(blinkTime*3)%2===0;
      const signal=blinking?(v.turnSignal==='hazards'?2:v.turnSignal==='left'?-1:1):0;
      if(v.boat){
        towBoat(g,v,x,y,angle,damage,left,far,settled);
        return;
      }
      if(v.club)MotorClub.draw(g,v,x,y,angle,light,c.elapsed+crashSeconds,damage,compressedSkin,rider);
      else car(g,x,y,v.color,face,model,angle,damage,signal,v.unit?v:null,c.elapsed+crashSeconds,braking,light,null,v,struck?null:c.weather);
      if(v.club==='bike')return;
      if(v.disabled && !v.rescue && !v.incident && !w && !struck){
        const front=v.facing==='down'?1:-1;
        engineFire(g,x+2,y+17*front,c.elapsed+crashSeconds-v.encounterTime+1.35,v.y,0,0,front>0?Math.PI:0,true);
      }
      const headOn=struck && impact.side==='front' && impact.panelForce>92;
      const breached=headOn && impact.detached && impact.panelForce>146 && Math.abs(damage?.x??11)<=7;
      const steaming=w && damage?.y < -11 && w.force>70 && age<3.3;
      if(w?.fire || breached || headOn && crashSeconds<3.3 || steaming) {
        const a=angle+(face==='down'?Math.PI:0);
        const corner=Math.max(-5,Math.min(5,damage?.x||0));
        const heatAge=w?.fire?c.elapsed+crashSeconds-(w.ignition??w.time):w?age:crashSeconds;
        const seed=hash(Math.round(w?.y??v.y),Math.round(w?.x??v.x))%377;
        const drift=w?Math.exp(-2.8*age):Math.exp(-2.5*crashSeconds);
        engineFire(g,x+15*Math.sin(a)+corner*Math.cos(a),y-15*Math.cos(a)+corner*Math.sin(a),
          heatAge,seed,(w?.vx??v.vx??0)*drift,(w?.vy??v.vy??0)*drift,a,!w?.fire && !breached);
      }
    }
    for(let i=0;i<patrolStart;i++)actor(vehicles[i]);
    for(const w of c.weeds||[])tumbleweed(g,w,left,far,c.elapsed+crashSeconds);
    for(let i=patrolStart;i<vehicles.length;i++)actor(vehicles[i]);
    if(spare?.roll)rollingBasket(g,c,spare.x-left,far-spare.y,spare,false);
    else if(spare)cart(g,spare.x-left,far-spare.y,{spare:true,turn:spare.angle,elapsed:c.elapsed});
    if(happening)happening.asset.draw(g,c,happening,left,far,c.elapsed+crashSeconds);
    if(c.receipt && (c.receipt.caught==null || c.receipt.released!=null || broken))
      Receipt.draw(g,c,left,far,c.elapsed+crashSeconds);
    // The loose orange rolls out on the turn. Its shadow stays on the asphalt.
    saucer(g,c,left,anchor,c.elapsed+crashSeconds,false);
    if(c.crashReason==='abducted'){
      const lift=eased(crashSeconds/1.1);
      if(lift<1) {
        g.save();g.translate(c.x-left+(c.ufo.x-c.x)*lift,anchor-c.ufo.lead*lift);
        g.scale(1-.9*lift,1-.9*lift);cart(g,0,0,c,angle+lift*.65,false);g.restore();
      }
    } else if(cartPose?.roll){
      rollingBasket(g,c,c.x-left+dx,anchor+dy,cartPose,broken);
      if(c.sunhat)Sunhat.spill(g,c,left,far,crashSeconds);
    } else {
      const bounce=crashSeconds<.32?Math.sin(Math.PI*crashSeconds/.32):0;
      const lift=intensity*bounce*(motorwayHit?7:3);
      cart(g,c.x-left+dx,anchor+dy-lift,c,angle,broken,crashSeconds);
    }
    if(!broken && c.receipt?.caught!=null && c.receipt.released==null)
      Receipt.draw(g,c,left,far,c.elapsed+crashSeconds);
    for(const p of c.pedestrians||[]){
      const px=p.x-left,py=far-p.y;
      if(px<-24||px>width+24||py<-24||py>height+24)continue;
      streetWalker(g,px,py,p,c.elapsed+crashSeconds,c.pedestrianHit);
    }
    drawDebris(g,c.debris,left,far,c.elapsed+crashSeconds,true);
    // Keep the reaching hand in front of the cart at contact depth; it can no
    // longer appear as a flat decal the cart simply drives over.
    if(takeover)drawPlayback(g,c,left,anchor,crashSeconds);
    if(broken)tornCaster(g,left,far,settled?.release,crashSeconds,motion,true);
    if(c.air) airLight(g,c.air,left,anchor,c.elapsed+crashSeconds);
    parkBench(g,left,far);drawTrees(g,trees,false,night,sunset,treeHit,crashSeconds-(treeHit?.delay??0));
    overheadFixtures(g,c,left,far,fixtures,crashSeconds,night);
    drawArchitecture(g,c,left,far,width,height);
    saucer(g,c,left,anchor,c.elapsed+crashSeconds,true);
    distantSaucers(g,c,left,anchor,c.elapsed+crashSeconds);
    for(const sign of signs)roadSign(g,sign,left,far,false);
    if(typeof Flyovers!=='undefined')Flyovers.over(g,c,left,far,width,height,c.elapsed+crashSeconds,{car,carShadow});
    marketGulls(g,c,left,far,width,height,c.elapsed+crashSeconds,1);
    if(c.visitors?.birds)Visitors.gulls(g,c,left,far,c.elapsed+crashSeconds,{ink,trace});
    if(flyby)Seaplane.over(g,flyby);
    // Progressive late light warms the district; river air cools the open bank.
    const twilight=Math.min(1,Math.max(0,(c.distance-(c.forkStart||3600))/6500));
    const freewayDusk=Number.isFinite(c.freewayStart)?eased((c.distance-c.freewayStart)/6200):0;
    if(twilight>0&&c.route) {
      g.save(); g.globalAlpha=twilight*.075*(1-freewayDusk);
      ink(g,0,0,width,height,c.route==='river'?'#9db4bd':'#d1a076');
      if(freewayDusk>0) {
        g.globalAlpha=freewayDusk*.028;
        ink(g,0,0,width,height,'#495879');
      }
      g.restore();
    }
    sky(g,c,left,far,width,height,c.weather,c.elapsed+crashSeconds,night,quietMotion);
    g.restore();
    const slam=c.creature?.marks.at(-1);
    if(slam && !quietMotion){
      // A single short impulse, shared by the camera and everything in it.
      const t=c.creature.age+crashSeconds-slam.time;
      if(t>=0 && t<.22){
        const punch=slam.power*Math.exp(-t*16)*Math.sin(t*57);
        const scale=Math.max(0,punch)*.038;
        const kx=Math.round(width*scale),ky=Math.round(height*scale);
        const shift=Math.round(4*punch);
        if(kx || ky || shift)g.drawImage(g.canvas,0,0,width,height,-Math.round(kx*.5),-Math.round(ky*.7)-Math.max(0,shift),width+kx,height+ky+Math.abs(shift));
      }
    }
    if(intensity>0 && realAge>0){
      // Reframe the completed pixel scene around the collision. This keeps
      // the scoreboard fixed and avoids resampling individual sprite layers.
      const approach=1-(1+realAge*10)*Math.exp(-realAge*10);
      const zoom=intensity*approach*((motorwayHit?.185:.145)-.045*eased((realAge-.47)/.85));
      const landing=cartPose?.roll?.bounces.at(-1);
      const age=landing?crashSeconds-landing.time:10;
      const rebound=landing&&age>=0?Math.min(2.7,landing.speed*.026)*Math.sin(age*39)*Math.exp(-age*16):0;
      const kick=intensity*(Math.sin(realAge*30)*Math.exp(-realAge*11)*(motorwayHit?3:2)+rebound);
      const focusX=c.x-left+dx*.83,focusY=anchor+dy*.83;
      const cropX=width*zoom,cropY=height*zoom;
      const sx=Math.min(cropX,Math.max(0,zoom*(focusX+(focusX-width*.5)*.56)+kick*motion.nx));
      const sy=Math.min(cropY,Math.max(0,zoom*(focusY+height*.10)+kick*motion.ny));
      g.drawImage(g.canvas,sx,sy,width-cropX,height-cropY,0,0,width,height);
    }
  }
  return {draw};
})();
