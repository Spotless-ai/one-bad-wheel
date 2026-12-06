/* Draw at native pixel resolution and cache the stationary landscape in tiles. */
const Scene = (() => {
  'use strict';
  const TILE = 192;
  const LATE_DISTRICT = 14400;
  const tiles = new Map();
  const colors = ['#68818c', '#a76659', '#c29563', '#526a7d', '#83956b', '#b8a897'];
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
      if(unit.strike && time<unit.strike.end)return 3;
      const beat=(time+unit.encounterTime*.3)%1;
      return beat<.2?1:beat>.48 && beat<.7?2:0;
    }
    if(!unit.lights)return 0;
    const beat=(time+(unit.unit===2 ? .37 : 0))%1.1;
    if(beat<.11 || beat>.18 && beat<.29)return 1;
    return beat>.55 && beat<.66 || beat>.74 && beat<.85?2:0;
  }
  // Camera centre expressed in the actor's coordinate system. This also
  // works when its parent is the tilted, lifted cart in the boss's fingers.
  function spriteEye(g){
    const m=g.getTransform(),dx=g.canvas.width*.5-m.e,dy=g.canvas.height*.53+95-m.f;
    const det=m.a*m.d-m.b*m.c;
    return [(dx*m.d-dy*m.c)/det,(dy*m.a-dx*m.b)/det];
  }
  function elevated(eye,x,y,z){
    const k=z/(345-z);
    return [x+(x-eye[0])*k,y+(y-eye[1])*k];
  }
  function surface(g,vertices,color){
    g.fillStyle=color;g.beginPath();
    vertices.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();
  }
  function federalVan(g,van,beacons,hit) {
    const dark='#202b30',edge='#88968f',panel='#506268';
    // The cab sits lower and narrower than the riveted carrier behind it.
    for(const y of [-18,13]) {
      bevel(g,-13,y,4,8,1,dark);bevel(g,10,y,4,8,1,dark);
      ink(g,-13,y+2,1,4,'#4c5655');
    }
    bevel(g,-10,-25,21,27,4,dark);
    bevel(g,-9,-23,19,19,3,panel);
    ink(g,-8,-23,17,2,'#7e8d86');
    ink(g,-5,-24,11,2,'#29373b');ink(g,-4,-24,9,1,'#9ca59b');
    for(const x of [-8,6]) {
      ink(g,x,-23,3,2,'#e6d9ad');ink(g,x,-21,2,1,'#ab8356');
    }
    bevel(g,-6,-21,13,7,2,'#697b7c');
    trace(g,-6,-16,-4,-20,'#91a09a');trace(g,6,-16,4,-20,'#425356');
    bevel(g,-10,-15,21,10,2,'#1f313b');
    ink(g,-8,-14,16,2,'#8ba5a5');ink(g,-8,-12,16,4,'#4d6c7c');
    trace(g,-3,-13,-7,-10,'#95adb0');ink(g,0,-14,1,7,'#293a40');
    ink(g,-13,-9,3,3,panel);ink(g,10,-9,3,3,panel);
    // Raised roof, recessed sides, door hinges and a separate rear step.
    bevel(g,-12,-7,25,33,2,dark);bevel(g,-11,-6,23,30,2,'#35464b');
    bevel(g,-10,-6,20,28,2,panel);ink(g,-9,-6,18,1,edge);
    ink(g,-10,-3,1,23,'#8c9a93');ink(g,9,-4,1,25,'#283a40');
    ink(g,-12,1,2,11,'#b8b9a5');ink(g,11,1,1,11,'#7e897f');
    for(const y of [-2,7,17]) {
      ink(g,-9,y,1,1,'#bec5b6');ink(g,8,y,1,1,'#8d9c94');
    }
    g.save();
    bevel(g,-9,-7,19,29,1,'#506268');
    ink(g,-8,-7,17,3,'#243337');
    ink(g,-7,-7,5,2,beacons&1?'#b2dcfa':'#596b78');
    ink(g,3,-7,5,2,beacons&2?'#b2dcfa':'#4c606e');
    if(beacons===3){
      // The unit taking the call switches on its steady forward-facing lamps.
      for(const x of [-8,6])ink(g,x,-23,3,2,'#fff3d3');
      for(const x of [-7,3])ink(g,x,-7,5,2,'#c2e6ec');
    }
    // Pressed reinforcing beads run across the front half of the roof.
    for(const y of [-2,2]) {
      ink(g,-6,y,13,1,'#64767a');ink(g,-5,y+1,11,1,'#405256');
    }
    ink(g,6,4,2,2,'#2c3b3f');trace(g,7,4,8,1,'#9ca8a0');
    bevel(g,-6,7,12,11,2,'#2b3a3f');bevel(g,-5,7,10,9,1,'#798984');
    if(van.lane%2===0) {
      bevel(g,-4,8,8,7,1,'#56696a');ink(g,-3,8,5,1,'#9aa69b');
      ink(g,1,13,3,1,'#27373c');
    } else {
      for(let y=9;y<=13;y+=2) ink(g,-3,y,6,1,'#35484c');
    }
    ink(g,-8,20,16,1,'#74837e');g.restore();ink(g,0,21,1,4,dark);
    for(const x of [-9,8]) {
      ink(g,x,22,2,3,'#a65448');ink(g,x,22,2,1,'#e29168');
    }
    ink(g,-8,25,17,2,'#293337');ink(g,-6,25,13,1,'#889088');
    if(hit) {
      const x=hit.x,y=hit.y,side=x<0?-1:1;
      const py=Math.max(-20,Math.min(20,Math.round(y))),push=Math.round((hit.compression??1)*(hit.force??.5)*2);
      ink(g,Math.round(x)-2,py+push,5,2,'#334146');
      trace(g,Math.round(x)-3,py-2,Math.round(x)-1,py-1,'#a5afa3');
      trace(g,Math.round(x)-1,py-1,Math.round(x)+2,py-2,'#233139');
      if(hit.heavy)trace(g,Math.round(x)+1,py+2,Math.round(x)+4,py+3,'#89948b');
    }
  }

  function carShadow(g,x,y,angle,model,federal,light) {
    g.save();
    g.translate(Math.round(x)+(light?.dx??2),Math.round(y)+(light?.dy??3));
    g.rotate(angle);
    if(light) g.globalAlpha*=1-light.night*.54;
    const shade=light && light.night>.5?'#17202a':'#293439';
    if(federal) bevel(g,-12,-24,25,51,4,shade);
    else bevel(g,-10,-21,23,model%3===2?48:model%3===1?40:45,3,shade);
    g.restore();
  }

  function car(g, cx, cy, color, facing = 'up', model = 0, angle = 0, impact = null, signal = false, patrol=null, time=0, braking=false, light=null, ride=null) {
    const trim = mix(color, '#192a33', .4);
    const lit = mix(color, '#ebdfae', .34);
    const body = model % 3, stretch = body===1?-3:body===2?3:0;
    const beacons=beaconState(patrol,time);
    const red=beacons===1 && !patrol?.federal,blue=beacons===2 && !patrol?.federal;
    g.save();
    g.translate(Math.round(cx), Math.round(cy));
    if(ride){g.translate(0,-ride.lift);g.scale(1,ride.pitch);}
    g.rotate(angle + (facing === 'down' ? Math.PI : 0));
    const eye=spriteEye(g);
    if(patrol?.federal) {
      federalVan(g,patrol,beacons,impact);g.restore();return;
    }
    // Wheels, tapering fenders, reflective bonnet, glass and distinct boot.
    for (const axle of [-12, 10]) {
      ink(g, -11, axle, 3, 7, '#202a30');
      ink(g, 9, axle, 3, 7, '#202a30');
    }
    bevel(g, -10, -22, 21, 43 + stretch, 4, '#26333a');
    bevel(g, -10, -20, 21, 39 + stretch, 3, trim);
    bevel(g, -9, -21, 19, 40 + stretch, 3, color);
    ink(g, -6, -21, 11, 1, lit);
    ink(g, -8, -18, 2, 6, lit);
    ink(g, 7, -18, 1, 7, trim);
    trace(g,-6,-17,-4,-19,lit);trace(g,6,-17,4,-19,trim);
    ink(g, -8, -19, 4, 2, '#e8d9ae');
    ink(g, 5, -19, 4, 2, '#e8d9ae');
    ink(g, -2, -20, 5, 1, '#485657');
    ink(g, -10, -4, 2, 18, trim);
    ink(g, 9, -4, 1, 18, trim);
    const top = body===1?-8:body===2?-11:-10;
    const roofLength=body===2?29:body===1?22:25;
    bevel(g, -8, top, 17, roofLength, 2, '#314853');
    const darkGlass=light && light.night>.48;
    const glass=darkGlass?'#455868':'#647f85',sky=darkGlass?'#6a7784':'#93a8a6';
    // A steady broad reflection keeps the glass readable without animation
    // that can look like texture crawling on a small pixel sprite.
    for(let row=0;row<6;row++){
      const edge=row<2?6:7;
      const tint=row<2?sky:row<4?glass:darkGlass?'#415963':'#587079';
      ink(g,-edge,top+1+row,edge*2+1,1,tint);
    }
    // A fixed, broad reflection reads as glass in motion without the skyline
    // sliding across the tiny roof and making the paint feel animated.
    ink(g,-4,top+1,7,1,darkGlass?'#82909a':'#b0bfba');
    ink(g,-6,top+2,3,1,darkGlass?'#71818b':'#a1b5b2');
    ink(g,-5,top+6,4,1,'#425963');ink(g,2,top+6,4,1,'#425963');
    // The pillars, door glass and rear quarter windows follow the cabin taper.
    for(const side of [-1,1]) {
      const x=side<0?-8:7;
      ink(g,x,top+6,2,5,side<0?'#779498':'#425d67');
      ink(g,x,top+13,2,body===2?7:body===1?3:4,side<0?'#637e82':'#39545e');
      ink(g,x,top+11,2,1,trim);
    }
    g.save();
    const cabinHeight=body===2?7.5:body===1?5.5:6.5;
    bevel(g, -6, top + 7, 13, body===2?15:body===1?10:12, 1, color);
    ink(g, -5, top + 8, 10, 1, lit);
    ink(g, -6, top + 9, 1, body===1?6:7, lit);
    ink(g, 6, top + 9, 1, body===1?6:8, trim);
    ink(g, -8, top + 12, 2, 2, color);
    ink(g, 7, top + 12, 2, 2, color);
    if (body === 1) {
      bevel(g, -3, top + 10, 8, 5, 1, '#4b626b');
      ink(g, -2, top + 10, 5, 1, '#809596');
    } else if (body === 2) {
      ink(g, -5, top + 8, 1, 13, '#646d69');
      ink(g, 5, top + 8, 1, 13, '#566565');
    }
    g.restore();
    const rearGlass=body===2?23:body===1?17:20;
    ink(g, -6, top + rearGlass, 13, 3, '#526c76');
    ink(g, -5, top + rearGlass+3, 10, 1, '#829593');
    ink(g,-5,top+rearGlass+1,5,1,'#728b8b');
    if(body===2){
      trace(g,-8,13,-6,16,trim);trace(g,8,13,6,16,trim);
      ink(g,-2,top+25,5,1,'#364954');
    }else if(body===1){
      ink(g,-6,15,13,1,trim);ink(g,-5,14,11,1,lit);
    }else{
      trace(g,-8,13,-6,15,trim);trace(g,8,13,6,15,trim);ink(g,-5,15,10,1,lit);
    }
    ink(g, -12, -6, 3, 2, color); ink(g, 10, -6, 3, 2, color);
    ink(g, -8, 16 + stretch, 4, 2, '#b7594d'); ink(g, 5, 16 + stretch, 3, 2, '#b7594d');
    ink(g, -8, 16 + stretch, 2, 1, '#e59a70'); ink(g, 6, 16 + stretch, 2, 1, '#e59a70');
    ink(g, -2, 18 + stretch, 5, 2, '#ccbf99');
    if(braking) {
      for(const x of [-8,5]) ink(g,x,16+stretch,4,2,'#ff8267');
      ink(g,-2,13+stretch,5,1,'#ee765e');
    }
    ink(g, -5, 20 + stretch, 11, 1, '#596664');
    if(patrol) {
      ink(g,-9,-4,3,13,'#b5bbaf');ink(g,8,-4,2,13,'#b5bbaf');
      g.save();
      const [roofX,roofY]=elevated(eye,0,0,cabinHeight);
      g.translate(roofX,roofY);g.scale(345/(345-cabinHeight),345/(345-cabinHeight));
      ink(g,-6,-4,13,11,'#cad0c4');
      ink(g,-8,-6,16,3,'#202c34');
      ink(g,-7,-6,6,2,red?'#ff7b65':'#8e4e50');ink(g,1,-6,6,2,blue?'#8bcbff':'#456884');
      if(red || blue) {
        const lens=red?-7:1;
        ink(g,lens,-7,6,1,red?'#d66958':'#6697bd');
        ink(g,lens+1,-6,3,1,red?'#ffe1be':'#e1f5ff');
        ink(g,red?-8:6,-9,3,2,red?'#c58d7c':'#8dabbc');
      }
      g.restore();
      ink(g,-8,-20,16,1,'#212c30');ink(g,-6,-22,2,4,'#677375');ink(g,4,-22,2,4,'#677375');
      if(patrol.phase==='brake') {ink(g,-8,17,4,2,'#fd745a');ink(g,5,17,4,2,'#fd745a');}
    }
    if (signal) {
      const side = signal < 0 ? -9 : 7;
      ink(g,side,-18,3,2,'#f3bd65'); ink(g,side,16+stretch,3,2,'#f3bd65');
    }
    if (impact) {
      const x=impact.x, y=impact.y, side=x<0?-1:1;
      const bumper=Math.abs(y)>15;
      const force=Math.max(.25,Math.min(1,impact.force??(impact.heavy?1:.45)));
      const squeeze=Math.round((impact.compression??1)*(1+force*4));
      if (bumper) {
        const cx=Math.max(-6,Math.min(6,Math.round(x))),cy=y<0?-19:16+stretch;
        const width=3+Math.round(force*4),height=2+Math.round(force*1.5);
        ink(g,cx-2,cy+squeeze,5,2,'#354044');
        if(force>.55)ink(g,cx-Math.floor(width/2),cy+squeeze,width,height,'#293438');
        trace(g,cx-3,cy-2,cx-1,cy-1,lit);
        trace(g,cx-1,cy-1,cx+2,cy-2,trim);
        trace(g,cx-2,cy+2,cx+2,cy+1,'#89918a');
        if(impact.heavy){
          trace(g,cx-3,cy-4,cx-1,cy-2,'#414b4a');
          trace(g,cx+2,cy-2,cx+4,cy-4,trim);
        }
        if(impact.detached){
          ink(g,cx-3,cy-2,7,4,'#202a2e');
          trace(g,cx-4,cy-3,cx-2,cy-2,'#92958a');
          trace(g,cx+2,cy+2,cx+4,cy+3,'#606966');
        }
      } else {
        const edge=side*8,py=Math.max(-8,Math.min(12,Math.round(y)));
        const dent=side*(7-squeeze);
        if(force>.55)ink(g,dent,py-1,Math.max(1,Math.round(force*3)),2,'#293438');
        trace(g,edge,py-3,dent,py-1,'#3b4949');
        trace(g,dent,py-1,edge,py+1,lit);
        trace(g,side*9,py-2,side*7,py-1,'#bac0aa');
        ink(g,side*8,py+2,1,2,'#56635d');
      }
      if(Math.abs(y-top-3)<4){
        const gx=side*4,gy=top+4;
        trace(g,gx-1,gy-1,gx,gy,'#bac8be');trace(g,gx,gy,gx+side*2,gy+1,'#61777a');
        trace(g,gx,gy,gx-1,gy+2,'#839694');
      }
    }
    g.restore();
  }

  // Native two-pixel foliage clusters. Keep the outer contour, branch gaps
  // and sunlit crown together when the tree casts its shadow across a verge.
  const crowns=[
    ['.....mm.......','...mhhmm.mm...','..mhhhmmhmmm..','.mhhmmlhhhmm..',
     'mhhmmlmhhmmmg.','.mmlgmmmmmggg.','mmllmhhmmggmgg','mllmmhhmmgmmgg',
     '.mmgmmmlgmmmgd','..ggmmllggmggd','..ggggmggggdd.','....dgggddgd..','.....dd..dd...'],
    ['.....lm....','....mhlm...','...mhhmm...','...mhmlmg..','..lmmlmmg..',
     '..mmlmmmg..','.mhmmlmmgg.','.lmmmlmmgd.','..mmlmmggd.',
     '..gmlmggd..','...ggmggd..','...dggdd...','....dd.....'],
    ['...mm.........','..mhlmm..lm...','.mhhmlmmhhlm..','mhhmlmghhhmmm.',
     'mmlmmgmmmmlmgg','.mgggmlmmlmmgd','...gmmhlmmmggd','..mhlmmmgmmgd.',
     '..mmlggmgmgd..','...ggggggdd...','....ddggdd....','......dd......']
  ];
  const foliage=new Map();
  function canopy(seed,dusk) {
    const n=hash(seed),rows=crowns[n%crowns.length];
    const warm=(n>>>8)%3===0;
    const key=[n%crowns.length,warm,dusk].join(',');
    if(foliage.has(key))return foliage.get(key);
    const colors=warm?{d:'#424e43',g:'#56624b',m:'#687550',l:'#83905f',h:'#999c70'}:
      {d:'#394d47',g:'#4c6555',m:'#607b61',l:'#7d9273',h:'#96a585'};
    const layers=[];
    for(let layer=0;layer<3;layer++){
      const cv=document.createElement('canvas');cv.width=rows[0].length*2;cv.height=rows.length*2;
      const ctx=cv.getContext('2d');layers.push(cv);
      for(let r=0;r<rows.length;r++)for(let i=0;i<rows[r].length;i++){
        const tone=rows[r][i];
        if(tone==='.' || (layer===2 && tone!=='l' && tone!=='h'))continue;
        const shade=layer===0?'#394b40':colors[tone];
        ink(ctx,i*2,r*2,2,2,dusk?mix(shade,'#253647',dusk*.07):shade);
      }
    }
    foliage.set(key,layers);return layers;
  }

  function vergeTrees(c,left,far,width,height){
    const trees=[],near=far-height-55,end=far+55;
    if(near>=c.cityStart)return trees;
    function plant(x,y,seed){
      if(x<left-75 || x>left+width+28 || y<near || y>end || c.terrainAt(x,y)!=='grass')return;
      if(c.buildings.some(b=>x>b.left-3 && x<b.right+3 && y>b.near-3 && y<b.far+3))return;
      trees.push({x:x-left,y:far-y,seed,z:25+hash(seed,7)%11});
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
    for(let k=Math.floor((Math.max(c.freewayStart+240,near)-102)/340);k<=Math.ceil(Math.min(end,c.cityStart)/340);k++){
      const wy=k*340+45;
      if(k%4===3 && wy>=c.freewayStart+240 && wy+57<c.cityStart)
        plant(Math.round(c.roads(wy)[0].left)-54,wy+57,k+6);
    }
    return trees;
  }

  let treeCast;
  function drawTrees(g,trees,ground,night,sunset=0){
    const cx=g.canvas.width*.5,cy=g.canvas.height*.53+95;
    for(const {x,y,z,seed} of trees){
      const layers=canopy(seed,Math.round(night*4)),w=layers[0].width,h=layers[0].height;
      const lean=hash(seed,5)%5-2,fork=z*.43;
      if(ground){
        // The bole, forks and leaf silhouette interrupt the same light.
        // Compose them once so intersecting shadow shapes share a density.
        if(!treeCast){
          treeCast=document.createElement('canvas');treeCast.width=84;treeCast.height=64;
        }
        const sg=treeCast.getContext('2d'),sx=.69+.60*sunset,sy=.46+.25*sunset;
        sg.clearRect(0,0,84,64);sg.imageSmoothingEnabled=false;
        const ox=4,oy=4,fx=ox+sx*fork+lean*.4,fy=oy+sy*fork;
        const crownX=ox+sx*z+lean,crownY=oy+sy*z;
        trace(sg,ox,oy,fx,fy,'#34443f');trace(sg,ox+1,oy,fx+1,fy,'#34443f');
        for(const side of [-1,1]){
          const ax=ox+sx*z*.74+lean+side*3,ay=oy+sy*z*.74-side*2;
          trace(sg,fx,fy,ax,ay,'#34443f');
          trace(sg,ax,ay,crownX+side*6,crownY-side*3,'#34443f');
        }
        sg.drawImage(layers[0],Math.round(crownX-w*.47),Math.round(crownY-h*.44),Math.round(w*.94),Math.round(h*.88));
        g.save();g.globalAlpha=.53*(1-night*.72);
        g.drawImage(treeCast,Math.round(x)-ox,Math.round(y)-oy);g.restore();continue;
      }
      const project=(rise,dx=0,dy=0)=>{const k=345/(345-rise);return [cx+(x+dx-cx)*k,cy+(y+dy-cy)*k];};
      const [forkX,forkY]=project(fork,lean*.4);
      trace(g,x+1,y,forkX+1,forkY,'#514e40');trace(g,x,y,forkX,forkY,'#81795f');
      for(const side of [-1,1]){
        const [ax,ay]=project(z*.74,lean+side*3,-side*2),[tx,ty]=project(z,lean+side*6,-side*3);
        trace(g,forkX,forkY,ax,ay,'#625e4c');trace(g,ax,ay,tx,ty,'#665f4e');
      }
      for(const [layer,rise,size] of [[0,z*.62,.91],[1,z,.99],[2,z+3,.88]]){
        const [px,py]=project(rise,lean),k=size*345/(345-rise);
        const sw=Math.round(w*k),sh=Math.round(h*k);
        g.drawImage(layers[layer],Math.round(px-sw/2),Math.round(py-sh/2),sw,sh);
      }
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
    markFitting(g,x,y,w,10,5);
    ink(g,x+2,y+3,w,11,'#666e66');
    ink(g,x,y,w,11,'#727d75'); ink(g,x,y,w,1,'#c1beaa');
    ink(g,x+1,y+1,w-2,8,'#a7aa98');
    bevel(g,x+2,y+2,7,6,1,'#596b65');
    ink(g,x+3,y+4,5,1,'#8b9889'); ink(g,x+5,y+3,1,4,'#859284');
    for (let i=10;i<w-2;i+=2) ink(g,x+i,y+2,1,6,'#7b867c');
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
    }else if(name!=='DINER')hvac(g,x+8,y+9,21);
    if (w>100) {
      if(name!=='MARKET'){
        hvac(g,x+33,y+9,15);
        ink(g,x+11,y+22,4,14,'#818b81');ink(g,x+14,y+33,14,2,'#818b81');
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
    hvac(g,x+8,y+8,22); hvac(g,x+34,y+8,15);
    // Low, dusty rooflights break up the long metal runs; the frame and
    // gasket stay visible from the player's overhead camera.
    for(let n=0;n<(store?3:2);n++){
      const sx=x+13+n*(store?34:37)+(seed+n*7)%7,sy=y+32+(n%2)*5;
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

  function localPlaces(g,c,t) {
    const sy=y=>t.far-y;
    function visible(y,r) {return y>=t.near-r && y<=t.far+r;}
    // Each structure belongs to a particular part of the trip.
    if(visible(129,165)) {
      const y=sy(129);
      // A footpath across the planting strip links the return bay to the shop apron.
      ink(g,182,y+110,18,16,'#9e9f8e');
      for(const x of [184,193]) ink(g,x,y+110,1,16,'#858b7e');
      for(let stripe=0;stripe<4;stripe++) {
        trace(g,143+stripe*9,y+105,150+stripe*9,y+114,'#a9a482');
      }
      ink(g,200,y-10,197,143,'#a1a38d');
      ink(g,210,y+5,134,94,'#59645b');
      ink(g,214,y+96,28,7,'#838c78');
      for(let k=0;k<3;k++) {
        ink(g,215+k*9,y+94,8,7,'#997e59');
        ink(g,216+k*9,y+94,6,4,k===1?'#aa7c58':'#839156');
      }
      bollard(g,257,y+96); bollard(g,281,y+96);
      for(let k=0;k<4;k++) ink(g,200+k*8,y+113,4,13,'#c7bda1');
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
    ink(g,bank,row,5+Math.round(2*Math.sin(wy/11)),1,'#778a7c');
    ink(g,bank+1,row,2,1,'#929780');
    const stone=hash(Math.floor(wy/11),13);
    if(wy%11<2) ink(g,bank+2+(stone%5),row,2+(stone>>>4)%4,1,'#a0a38d');
    // Sand and gravel show through the shallow shelf in current-aligned streaks.
    const bar=Math.sin(wy/21)+.55*Math.sin(wy/9);
    if(bar>.4)ink(g,bank+shelf-4,row,Math.round(2*bar)+1,1,'#708b80');
  }

  function bankReeds(g,c,t,wy,seed) {
    for(let i=0;i<4+seed%5;i++) {
      const n=hash(seed,i),y=wy+(n%23),right=c.roads(y).at(-1).right;
      const shore=c.bankX(y,right),root=Math.max(shore+(n>>>8)%4,right+c.shoulderWidth(y,false)+3);
      if(root>shore+4)continue;
      const x=Math.round(root),py=t.far-y,h=3+(n>>>16)%5;
      // The half-submerged stalks cluster along the toe of the bank.
      ink(g,x,py+1,3,1,'#637c70');
      trace(g,x,py,x-2,py-h+2,'#707d66');
      trace(g,x,py,x+1,py-h,'#879473');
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
        const alpha=cityFade*crest*(.18+.32*wind);
        const first=Math.max(1,Math.round(span*.23)),middle=Math.max(1,span-2*first);
        g.globalAlpha=alpha*.72;
        ink(g,x+first,py+2,middle,1,depth<32?'#426264':'#38565a');
        g.globalAlpha=alpha;
        ink(g,x,py,first,1,'#728c83');
        ink(g,x+first,py-1,middle,1,depth<32?'#8fa99a':'#9aafa3');
        ink(g,x+first+middle,py,first,1,'#6f8a82');
        if(span>12 && (seed&3)!==0){
          g.globalAlpha=alpha*.62;
          ink(g,x+first+2,py-2,Math.max(2,first),1,'#afbaaa');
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
    if(c.route!=='river' || far<c.forkEnd || far-height>=c.cityStart+4400)return;
    const near=far-height;
    for(const [site,count] of [[4680,2],[7240,1],[15205,2],[22010,1],[28870,2],[39200,1]]){
      if(site<near-185 || site>far+185)continue;
      for(let i=0;i<count;i++){
        const angle=time*.46+site*.037+2.05-i*.36;
        const y=site+104*Math.sin(angle)-i*19;
        const shore=c.bankX(y,c.roads(y).at(-1).right);
        const x=shore+29+15*Math.cos(angle)+i*17;
        const sx=x-left,sy=far-y;
        if(sx< -28 || sx>width+28 || sy< -34 || sy>height+34)continue;
        const cx=width*.5,cy=height*.53+95,alt=15+3*Math.cos(angle);
        const zoom=345/(345-alt),px=cx+(sx-cx)*zoom,py=cy+(sy-cy)*zoom;
        const heading=Math.atan2(-15*Math.sin(angle),104*Math.cos(angle));
        const beat=time*(12+i*.37)+site+i*1.8;
        const effort=eased((Math.sin(time*1.14+site+i*.31)+.23)*2);
        const stroke=Math.sin(beat)*effort,tip=Math.sin(beat-.50)*effort;
        const bank=.32*Math.cos(angle);
        // Sun-side feathers read pale, while the dark tips keep a silhouette
        // over both the deep channel and pale water near the bank.
        function silhouette(shadow){
          g.save();g.translate(Math.round(shadow?sx+alt*.40:px),Math.round(shadow?sy+alt*.28:py));
          g.rotate(heading);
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
        g.save();g.globalAlpha=.37;silhouette(true);g.restore();silhouette(false);
      }
    }
  }

  function eased(value) {
    const t=Math.max(0,Math.min(1,value));
    return t*t*(3-2*t);
  }

  const trackStart=15120, points=15620, sidingEnd=16260;
  function trackX(y) {
    // The railway takes a long curve around the entire Foundry Road junction.
    return 126+Math.round(146*eased((y-17200)/1500)*eased((23900-y)/1400)+420*eased((y-(Course.cityStart-1300))/1300));
  }
  function rails(g,x,py,y) {
    if(y%8<2) ink(g,x-3,py,20,1,y%8===0?'#766e60':'#635e53');
    for(const rail of [x,x+12]) {
      ink(g,rail,py,2,1,'#716958'); ink(g,rail,py,1,1,y%132<2?'#7c7e72':'#acae9f');
    }
  }
  function trackBed(g,y,py) {
    const x=trackX(y),spur=y>points && y<=sidingEnd;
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
    ink(g,island.left,py,span,1,'#687667');
    ink(g,island.left,py,Math.min(2,span),1,'#a6aa99');
    ink(g,island.right-1,py,1,1,span>2?'#889483':'#a6aa99');
  }

  function concreteMedianRow(g,wall,y,py,endDistance){
    const {left,right}=wall,width=right-left;
    const section=Math.floor(y/76),along=y%76,grain=hash(section,17);
    // A Jersey barrier has a broad toe, sloping flanks and a narrow flat crown.
    // Roll the crown down into the end shoe without changing the solid footprint.
    const end=Math.min(1,endDistance/13);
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
    const shoulder=mix('#929888','#697571',tint);
    riverBank(g,c.bankX(y,right),py,t.left+TILE,y);
    ink(g,left-westWidth,py,westWidth,1,shoulder);
    ink(g,right,py,eastWidth,1,shoulder);
    if(y<c.freewayStart+500) {
      const west=c.walkWidth(y,true),east=c.walkWidth(y,false);
      ink(g,left-westWidth,py,westWidth,1,'#79857a');ink(g,right,py,eastWidth,1,'#79857a');
      ink(g,left-west,py,west,1,shoulder);ink(g,right,py,east,1,shoulder);
    }
    if(y>12010 && y<14450) {
      const apron=Math.round(34*eased((y-12010)/100)*eased((14450-y)/120));
      ink(g,right,py,apron,1,'#555f60');ink(g,left-apron,py,apron,1,'#555f60');
    }
    if(y%45===0) {
      ink(g,left-13,py,12,1,mix('#7c887d','#5e6b66',tint));
      ink(g,right+2,py,Math.min(11,eastWidth-2),1,mix('#7c887d','#5e6b66',tint));
    }
    for(const r of roads) {
      const l=Math.round(r.id==='service'?Math.max(roads[1].right,r.left):r.left),rr=Math.round(r.right);
      if(rr<=l) continue;
      const approach=r.id==='river'?'#424d50':'#3a454a';
      const finished=c.route==='market'?'#49474b':'#414e57';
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
    if(opening>.18 && y%9<3) {
      const width=Math.round(4*opening);
      ink(g,left-3-width,py,width,1,'#819087'); ink(g,right+3,py,width,1,'#819087');
    }
    const southEnd=Math.round(roads[0].right),northStart=Math.round(roads[1].left);
    const medianWidth=northStart-southEnd;
    const clearance=c.crossoverClearance(y);
    const deck=mix(mix('#3a454a','#40494e',tint),c.route==='market'?'#49474b':'#414e57',destTone);
    ink(g,southEnd,py,medianWidth,1,deck);
    if(clearance>=0) {
      if(y>=c.cityStart-100){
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
      if(wall)concreteMedianRow(g,wall,y,py,Math.min(-clearance,c.cityStart-100-y));
    }
    if(roads.length===3) exitIslandRow(g,c,roads,2,y,py,deck);
    if(beyond>0 && c.route==='market') {
      if(y>=trackStart) trackBed(g,y,py);
      if(y>=trackStart) {
        const fence=trackX(y)-12;
        ink(g,fence,py,1,1,'#69746b');if(y%33<2) ink(g,fence-1,py,3,1,'#8a9182');
      }
    }
    if(beyond>.45 && c.route==='river') {
      // On the causeway, short expansion joints cross the deck in staggered pairs.
      if(y%173===0||y%173===2) {
        const nearEdge=y%173===0?0:1;
        const road=roads[nearEdge];
        ink(g,road.left+3,py,road.right-road.left-6,1,nearEdge?'#536265':'#535f64');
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
    const tab=name==='EXIT 4' || name==='EXIT 7';
    const face=document.createElement('canvas');
    const w=face.width=tab?29:fork?55:advance?37:name.length*4+15;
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
    if(visible(18317)){
      const name=c.route==='river'?'LOCK RD':'FOUNDRY RD';
      const right=24+guideFace(name).width;
      add(18317,[c.route==='river'?92:105],[panel(24,32,name,18),panel(right-29,50,'EXIT 7',10)]);
    }
    return signs;
  }

  function roadSign(g,sign,left,far,shadow) {
    const {y,posts,panels,dir}=sign;
    const eye=345,cx=g.canvas.width*.5,cy=g.canvas.height*.53+95;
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
    if(c.route==='market') {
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
      if(wy<LATE_DISTRICT) continue;
      bankReeds(g,c,t,wy,seed);
    }
    for(const wy of [15340,21850]) {
      if(!visible(wy,65)) continue;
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
    const forkEnd=c.forkEnd;
    // A worn shortcut crosses the green between the lunch counter and the levee.
    const greenY=sy(5750);
    if(greenY>-108 && greenY<TILE+26) {
      const x=-64,y=greenY+39;
      for(let r=0;r<10;r++) ink(g,x+7+Math.round(r*.45),y+5+r,9,1,'#969780');
      const parkRoads=c.roads(5750),green=c.dividerAt(parkRoads,1,5750);
      for(let x=parkRoads[0].right;x<parkRoads[1].left;x++) {
        const y=sy(c.parkPathY(x));
        const grit=hash(x,11);
        const landing=x<green.left+4 || x>=green.right-4;
        ink(g,x,y,1,8,landing?'#7c847c':'#858773');
        ink(g,x,y+1,1,5,landing?'#a7aa99':'#a09c83');
        if(!landing && grit%5===0)ink(g,x,y+(grit%2?0:7),1,1,'#75826c');
        if(grit%7===0)ink(g,x,y+2+(grit>>>4)%3,1,1,'#91947c');
      }
      bevel(g,x-3,y-6,27,13,3,'#898b76');
      ink(g,x+4,y+2,22,4,'#727965');
    }
    dinerForecourt(g,c,t);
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
  function towerMaterial(parcel,z,span,base,stone,shade,sideFace){
    const canvas=document.createElement('canvas');
    canvas.width=sideFace?z:span;canvas.height=sideFace?span:z;
    const b=canvas.getContext('2d'),seed=parcel.seed;
    // Paint in elevation coordinates, with the lobby at level zero.
    if(sideFace)b.transform(0,1,1,0,0,0);
    const brick=parcel.kind===2,face=stone?(brick?'#765853':'#827b70'):'#334956';
    const surface=mix(face,'#182435',shade);
    ink(b,0,0,span,z,surface);
    const bay=stone?12:15,floor=9;
    for(let y=0,row=0;y<z;y+=floor,row++){
      const lobby=base===0 && row<2;
      for(let x=2,i=0;x<span-3;x+=bay,i++){
        const suite=hash(seed+Math.floor(i/3)*37,row+base);
        const light=suite%10<3 && (i+row+seed)%7!==0;
        // Each column sees the same opposite building across several
        // floors. The stepped rooflines continue through the mullions.
        const column=Math.floor((x+seed%17)/27),silhouette=hash(column,seed);
        const reflection=3+silhouette%14+(sideFace?2:0);
        const glass=stone?'#374855':row+base/9<reflection?'#4b6777':'#2e4254';
        const w=Math.min(span-x-2,bay-(stone?4:1));
        const tint=light?(suite%3?'#c6a783':'#b1b3a1'):glass;
        ink(b,x,y+1,w,7,'#263440');
        ink(b,x+1,y+2,w-1,lobby?5:4,mix(tint,'#172638',shade*.56));
        if(light){
          if(suite%2)ink(b,x+1,y+5,w-1,1,'#877a6e');
          if((suite>>>5)%4===0)ink(b,x+1,y+2,w-1,2,'#a89b86');
          if(w>6 && (i+row)%3===0){
            ink(b,x+3,y+3,2,2,'#645e59');ink(b,x+2,y+5,4,1,'#786c60');
          }
        }else if(!stone && w>5 && Math.abs(row+base/9-reflection)<1){
          ink(b,x+1,y+2,Math.min(w-2,5+silhouette%4),1,'#728493');
          ink(b,x+w-3,y+3,2,2,'#3c5465');
        }
        if(!stone || lobby)ink(b,x+Math.floor(w*.5),y+1,1,6,'#354350');
        if(stone && i%3===0)ink(b,x-2,y,2,9,mix(brick?'#98776b':'#a19881','#293540',shade));
      }
      if(!stone)ink(b,0,y+8,span,1,mix('#6d7980','#28394b',shade+.12));
    }
    if(base===0){
      const door=Math.floor(span*.52);
      ink(b,door-12,0,26,15,'#34414a');ink(b,door-9,1,20,11,'#ba9c76');
      ink(b,door,0,2,12,'#4b5053');ink(b,door-13,13,28,2,'#a89c82');
    }
    ink(b,0,z-2,span,2,stone?'#aaa18e':'#7b8c93');
    return canvas;
  }
  function towerModel(p){
    if(towerArt.has(p))return towerArt.get(p);
    const stone=p.kind%2===0,w=p.right-p.left,h=p.far-p.near;
    const total=Math.round((36+p.rise*(105+p.seed%72))/9)*9;
    const levels=stone?[0,27,Math.round(total*.69/9)*9,total]:[0,18,total];
    const model=[];
    for(let i=0;i<levels.length-1;i++){
      const inset=i===0?0:i===1?(stone?7:4):16;
      const width=w-inset*2,length=h-inset*2,z=levels[i+1]-levels[i];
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
      if(i===levels.length-2){
        const px=p.side>0?14:width-50,py=Math.floor(length*(.23+(p.seed%29)*.01));
        markFitting(r,px,py,31,16,8);
        ink(r,px+4,py+5,31,16,'#323d46');ink(r,px,py,31,17,'#667078');
        ink(r,px+1,py+1,29,1,'#949892');
        for(let dx=3;dx<14;dx+=2)ink(r,px+dx,py+4,1,8,'#424f58');
        bevel(r,px+17,py+3,11,11,3,'#47535b');
        for(const [dx,dy] of [[18,7],[19,5],[21,4],[24,4],[26,6],[26,9],[24,11],[20,11],[18,9]]){
          ink(r,px+dx,py+dy,2,1,'#748087');
        }
        trace(r,px+19,py+6,px+24,py+10,'#879194');ink(r,px+22,py+7,2,2,'#a4a59d');
        const ductX=px+15;
        ink(r,ductX,py+17,5,19,'#333e47');ink(r,ductX-1,py+17,4,18,'#798489');
        for(const dy of [21,29])ink(r,ductX-1,py+dy,4,1,'#49565e');
        ink(r,ductX-8,py+32,11,4,'#727d81');ink(r,ductX-10,py+30,4,8,'#4e5c64');
        const stairX=p.side>0?width*.52:width*.30,stairY=length*.68;
        markFitting(r,stairX,stairY,32,24,13,'stair');
        ink(r,stairX+4,stairY+7,32,23,'#333c44');ink(r,stairX,stairY,32,25,'#697075');
        ink(r,stairX+2,stairY+2,28,18,'#888981');ink(r,stairX+13,stairY+19,8,6,'#404950');
        for(const vent of [11,30,68]){
          const vx=width*.37+vent,vy=length*.24;
          ink(r,vx,vy+2,5,4,'#353e46');ink(r,vx,vy,3,4,'#8d918b');ink(r,vx,vy,3,1,'#4a5155');
        }
      }
      model.push({inset,low:levels[i],high:levels[i+1],roof,fittings,
        side:towerMaterial(p,z,length,levels[i],stone,p.side>0?.12:.31,true),
        end:towerMaterial(p,z,width,levels[i],stone,.24,false)});
    }
    if(towerArt.size>=18)towerArt.delete(towerArt.keys().next().value);
    towerArt.set(p,model);return model;
  }
  const lowBuildings=new WeakMap(),shopSigns=new Map();
  function roofSign(g,p,project,groundY,z,eye){
    const diner=p.style==='counter';
    const name=diner?"LOU'S DINER":"BELL'S MARKET";
    let face=shopSigns.get(name);
    if(!face){
      face=document.createElement('canvas');face.width=name.length*8+8;face.height=19;
      const b=face.getContext('2d'),w=face.width;
      ink(b,0,0,w,19,diner?'#a19989':'#a5ae95');
      ink(b,1,1,w-2,17,diner?'#8e503e':'#34564b');
      ink(b,2,2,w-4,1,diner?'#c99372':'#688274');
      ink(b,2,16,w-4,1,diner?'#653b34':'#263f38');
      label(b,name,5,5,diner?'#fff0c9':'#f1e8c7',2);
      for(const x of [3,w-4])ink(b,x,14,1,1,'#b9b9a4');
      shopSigns.set(name,face);
    }
    const span=diner?65:79,cx=(p.left+p.right)*.5;
    const l=cx-span/2,r=cx+span/2,y=p.near+14;
    const low=z+5,high=low+(diner?29:33),thick=2.5,rake=(high-low)*.21;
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
    const cx=g.canvas.width*.5,cy=g.canvas.height*.53+95;
    const point=(x,y,z)=>{const k=345/(345-z);return [cx+(bx+x-cx)*k,cy+(by+y-cy)*k];};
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
    const depth={market:29,shop:21,counter:17,warehouse:27,depot:22,freight:21,boathouse:18,shelter:11,loading:27,block:34}[style];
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
    const model=[{inset:0,low:0,high:z,side,end:front,back,roof,fittings}];lowBuildings.set(p,model);return model;
  }
  function drawFittings(g,tier,left,far,eyeX,eyeY,project,city){
    for(const f of tier.fittings){
      const x=left+f.x,y=far-f.y,w=Math.min(f.w,tier.roof.width-f.x),h=Math.min(f.h,tier.roof.height-f.y);
      if(w<=0 || h<=0)continue;
      const base=tier.high,top=base+f.rise;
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
      g.drawImage(tier.roof,f.x,f.y,w,h,px,py,Math.round(b[0])-px,Math.round(b[1])-py);
    }
  }
  function drawArchitecture(g,c,left,far,width,height){
    const eye=345,cx=width*.5,cy=height*.53+95;
    const groundX=left+cx,groundY=far-cy;
    // The nearest bases occlude farther faces. Only camera-facing walls
    // can be seen; the back of a block never draws through its roof.
    const parcels=(c.buildings||[]).filter(p=>(!p.route || p.route===c.route) && p.far>far-height-45 && p.near<far+45 && p.left<left+width+4 && p.right>left-4);
    if(far>=c.cityStart && far-height<c.desertStart){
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
      for(const tier of (!p.depth && !p.freight && p.rise>.15?towerModel(p):lowBuilding(p))){
        const a=p.left+tier.inset,b=p.right-tier.inset,n=p.far-tier.inset,s=p.near+tier.inset;
        const [x0,y0]=project(a,n,tier.low),[x1,y1]=project(b,s,tier.low);
        const [x2,y2]=project(a,n,tier.high),[x3,y3]=project(b,s,tier.high);
        if(Math.min(x0,x2)>width || Math.max(x1,x3)<0 || Math.min(y0,y2)>height || Math.max(y1,y3)<0)continue;
        if(groundX<a || groundX>b){
          const lo=groundX<a?x0:x1,hi=groundX<a?x2:x3,delta=hi-lo;
          for(let x=Math.max(0,Math.ceil(Math.min(lo,hi)-.5));x<Math.min(width,Math.ceil(Math.max(lo,hi)-.5));x++){
            const t=(x+.5-lo)/delta,top=Math.round(y0+(y2-y0)*t),bottom=Math.round(y1+(y3-y1)*t);
            const u=t*(eye-tier.low)/(eye-tier.high+t*(tier.high-tier.low));
            const sx=Math.min(tier.side.width-1,Math.max(0,Math.floor(u*tier.side.width)));
            g.drawImage(tier.side,sx,0,1,tier.side.height,x,top,1,bottom-top);
          }
        }
        if(groundY>=n || groundY<=s){
          const lo=groundY>=n?y0:y1,hi=groundY>=n?y2:y3,delta=hi-lo;
          for(let y=Math.max(0,Math.ceil(Math.min(lo,hi)-.5));y<Math.min(height,Math.ceil(Math.max(lo,hi)-.5));y++){
            const t=(y+.5-lo)/delta,l=Math.round(x0+(x2-x0)*t),r=Math.round(x1+(x3-x1)*t);
            const u=t*(eye-tier.low)/(eye-tier.high+t*(tier.high-tier.low));
            const sy=Math.min(tier.end.height-1,Math.max(0,Math.floor(u*tier.end.height)));
            const face=groundY>=n && tier.back?tier.back:tier.end;
            g.drawImage(face,0,sy,face.width,1,l,y,r-l,1);
          }
        }
        const lx=Math.round(x2),ty=Math.round(y2);
        g.drawImage(tier.roof,lx,ty,Math.round(x3)-lx,Math.round(y3)-ty);
        drawFittings(g,tier,a,n,groundX,groundY,project,!p.style);
        if(p.style==='counter')dinerExhaust(g,p,project,tier.high);
        if(p.style==='market' || p.style==='counter')roofSign(g,p,project,groundY,tier.high,eye);
      }
    }
  }
  function cityBlocks(g,c,t) {
    // Parcels share party walls along the avenue. Keep the cross streets
    // continuous all the way out to the edge of the camera.
    for(const p of c.cityParcels(t.near-12,t.far+12)){
      const x=p.left,w=p.right-x,roofY=p.far,height=roofY-p.near;
      if(roofY<t.near-12 || p.near>t.far+12)continue;
      if(!p.depth && p.freight){
        const r=c.roads(p.near),edge=p.side<0?r[0].left:r[1].right;
        const face=p.side<0?p.right:p.left,lo=Math.min(edge,face),span=Math.abs(face-edge);
        ink(g,lo,t.far-p.far,span,height,'#626469');
        ink(g,lo,t.far-p.near-6,span,2,'#777772');
        // Rubbed tire arcs lead from the dropped curb into the loading yard.
        for(const offset of [0,9])for(let j=0;j<22;j++){
          const a=j/21*Math.PI*.5;
          ink(g,face-p.side*(13+offset)*Math.sin(a),t.far-p.near-16-(13+offset)*(1-Math.cos(a)),2,1,'#565b60');
        }
      }
      ink(g,x,t.far-roofY,w,height,'#343c45');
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
      if(y< -50 || y>height+55)continue;
      const bits=hash(k,83),x=(k%3!==1?7+bits%19:-322-bits%22)+10-left;
      if(x< -65 || x>width+65)continue;
      const cx=width*.5,cy=height*.53+95;
      function project(u,v,z){
        const scale=345/(345-z);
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
    const cx=width*.5,cy=height*.53+95;
    const first=Math.max(0,Math.floor((far-height-c.desertStart-620)/450));
    for(let k=first;k<=Math.ceil((far-c.desertStart-460)/450);k++){
      const n=hash(k,83),wy=c.desertStart+540+k*450,east=k%3!==1;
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
          const lift=elevation*(.86+.15*v+.09*Math.sin(i+n%8)),perspective=345/(345-lift);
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
    const eyeX=width*.5,eyeY=height*.53+95;
    function project(u,v,z){
      const scale=345/(345-z);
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
        if(nx*(eyeX-x-r0*Math.cos(m))+ny*(eyeY-y-r0*Math.sin(m))+nz*(345-z0)<=0)continue;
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
  function desertFloor(g,t,py,y,lo,hi,ground,sand) {
    // A shallow wash cuts across the fan; deposits vary over broad patches.
    const step=2;
    const colors=['#a28d76','#aa937c','#b39c81','#b9a286','#bda78c','#c5af92',
      '#ac9b87','#c6b69e','#d6c9b1','#d0c1aa'];
    const palette=colors.map(color=>mix(ground,color,sand));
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
  function lateTerrain(g,c,t) {
    const sy=y=>t.far-y;
    const limit=Math.min(TILE,Math.max(0,sy(c.cityStart)+1));
    if(!limit)return;
    g.save();g.beginPath();g.rect(t.left,0,TILE,limit);g.clip();
    for(let py=0;py<limit;py++){
      const y=t.far-py,r=c.roads(y),l=Math.round(r[0].left),right=Math.round(r[1].right);
      const dusk=Math.round(24*eased((y-c.cityStart)/500))/24;
      const sand=Math.round(32*eased((y-c.desertStart+2500)/4250))/32;
      const ground=mix(mix('#687667','#494751',dusk),'#ad987f',sand);
      const deck=mix(mix(c.route==='river'?'#414e57':'#49474b','#303946',dusk),'#4f4c50',sand);
      const sidewalk=mix('#707379','#9a8876',sand),near=c.cityJunction(y);
      const delta=y-near,junction=Math.abs(delta)<=49;
      ink(g,t.left,py,TILE,1,ground);
      const wide=c.shoulderWidth(y,true);
      if(sand>0){
        desertFloor(g,t,py,y,t.left,l-wide,ground,sand);
        desertFloor(g,t,py,y,right+wide,t.left+TILE,ground,sand);
      }
      // At the end of the curb network the storm drain discharges into a
      // gravel wash. Its two mouths line up across the road embankment.
      const mouth=c.desertStart-200,dist=y-mouth;
      if(Math.abs(dist)<200){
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
      ink(g,l-wide,py,right-l+2*wide,1,sidewalk);
      if(junction)ink(g,t.left,py,TILE,1,deck);
      else {
        ink(g,l,py,right-l,1,deck);
        ink(g,l-2,py,2,1,mix('#91928d','#80766b',sand));ink(g,right,py,2,1,mix('#878984','#877c70',sand));
        if(y%38===0 && sand<.85){ink(g,l-wide,py,wide-2,1,'#5a6066');ink(g,right+2,py,wide-2,1,'#5a6066');}
        for(const road of r)for(let i=1;i<road.lanes.length;i++){
          if(y%52<17)ink(g,(road.lanes[i-1].x+road.lanes[i].x)/2,py,2,1,'#a7a59b');
        }
        ink(g,l+2,py,1,1,'#a5a39a');ink(g,right-3,py,1,1,'#a5a39a');
        if(Math.abs(delta)>51 && Math.abs(delta)<62){
          for(let x=l+5;x<right-4;x+=10)ink(g,x,py,4,1,'#aaa99f');
        }
        if(delta===-66||delta===-65)ink(g,-124,py,right+121,1,'#c2c0ad');
        if(delta===65||delta===66)ink(g,l+3,py,-145-l,1,'#c2c0ad');
        if(Math.abs(delta)>63){
          ink(g,-136,py,1,1,'#b49c71');ink(g,-133,py,1,1,'#b49c71');
        }
        if(sand>.08 && y%49<3){
          ink(g,right+2,py,4,1,'#898078');ink(g,l-6,py,4,1,'#898078');
        }
      }
      if(junction) {
        for(const edge of [l-7,right+5])if(Math.abs(delta)<43 && (y+200)%11<5)ink(g,edge,py,7,1,'#9b9ea0');
        if(Math.abs(delta)<=1)for(let x=Math.floor(t.left/37)*37;x<t.left+TILE;x+=37){
          if(x+16<l-15 || x>right+15)ink(g,x,py,16,1,'#aa956f');
        }
      }
      // Gravel bleeds from the sandy verge into the graded shoulder.
      if(sand>.04 && !junction){
        const n=hash(y,35);
        ink(g,right+wide-2-n%3,py,3+n%4,1,mix(sidewalk,'#b49c83',sand));
        ink(g,l-wide-2,py,3+(n>>>8)%5,1,mix(sidewalk,'#ae9881',sand));
        // Sand catches against the leeward pavement lip in tapering drifts.
        const reach=Math.sin(y/71)+.58*Math.sin(y/23);
        if(sand>.8 && reach>.86){
          const toe=Math.round((reach-.86)*10),jitter=(n>>>7)%3;
          ink(g,right-toe,py,toe+wide-1,1,'#998777');
          if(toe>2)ink(g,right-toe-jitter-1,py,2,1,'#706961');
          if(toe>4 && n%3===0)ink(g,right-toe-3-n%6,py,1,1,'#8b7e6f');
        }
      }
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
    cityBlocks(g,c,t);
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
        if(y<c.cityStart+200)continue;
        if(y<c.desertStart+600){
          const r=c.roads(y),cross=Math.abs(y-c.cityJunction(y))<40;
          if(cross || r.some(p=>x>p.left+6 && x<p.right-6)){
            // Fine exposed aggregate and a few worn patches below the grade.
            if(n%4!==0)ink(g,x,sy(y),n%6===2?3:1,1,n%2?'#39424b':'#2c3540');
          }
          continue;
        }
        if(x>-244 && x< -25){
          if(n%3===0 && Math.abs(x%52)>4)ink(g,x,sy(y),1+n%2,1,n%2?'#525053':'#48494d');
        } else if(x>lakeShore(y)+12){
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
    if(tile.far>=course.cityStart) {
      if(tile.near<course.cityStart)forkScene(g,course,tile);
      lateTerrain(g,course,tile);return;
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
      for (let bay = from(78, 55); bay <= to(78, 55); bay++) {
        const wy = bay * 78, y = screen(wy);
        if (wy > course.exitStart + 18) continue;
        if (wy+30 < course.exitStart) {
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
          trace(g, col - 14, y, col + 14, y + 2, '#7f8e80');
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
    forkScene(g,course,tile);
  }

  function staticTile(g,c,column,row) {
    const key=column+','+row+((row+1)*TILE>=LATE_DISTRICT-180?','+(c.route||'approach'):'');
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
    const force=Math.min(1,Math.hypot(hit.vx-(hit.vehicle?.vx||0),hit.vy-(hit.vehicle?.vy||0))/180);
    const wheel=Math.hypot(x-5,y+8)<4.6 && force>.38;
    return {x,y,force,wheel,panel:y< -4?'front':y>6?'rear':x<0?'left':'right'};
  }
  function cart(g,x,y,c,angle=c.turn,broken=false,pickupEye=null) {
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
    const eye=pickupEye||spriteEye(g);
    const floor=[[-4,-6,3],[4,-6,3],[5,6,3],[-5,6,3]];
    const rim=[[-6.5,-8,14],broken?[4,-5,8]:[6.5,-8,14],[7.5,8,15],[-7.5,8,15]];
    const point=v=>elevated(eye,...v);
    const wire=(a,b,color)=>trace(g,...point(a),...point(b),color);
    const between=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
    surface(g,floor.map(point),'#475752');
    for(const u of [-3,0,3])wire([u,-5,3],[u,6,3],'#788982');
    for(const v of [-4,0,4])wire([-4,v,3],[4,v,3],'#83948c');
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
    wire([-8,10.5,16],[handleX,10.5,16],'#e5aa58');
    wire([handleX,10.5,16],[8,10.5,broken?13:16],'#d99d50');
    wire([-8,9.8,16],[-3,9.8,16],'#f0ca83');
    g.restore();
  }

  function tornCaster(g,x,y,c,t,motion) {
    const a=c.turn, baseX=x+cartScale*(5*Math.cos(a)+8*Math.sin(a)), baseY=y+cartScale*(5*Math.sin(a)-8*Math.cos(a));
    const flight=Math.max(0,Math.min(1,(t-.09)/.74));
    const progress=1-(1-flight)*(1-flight);
    const side=motion.nx<0?-1:1;
    const px=baseX+(motion.nx*26+side*11)*progress;
    const floor=baseY+(motion.ny*20+8)*progress;
    const hop=flight<.62 ? Math.sin(Math.PI*flight/.62)*9 : Math.sin(Math.PI*(flight-.62)/.38)*3;
    ink(g,px-1,floor+1,4,2,'#2e3b3d');
    g.save();g.translate(Math.round(px),Math.round(floor-hop));g.scale(cartScale,cartScale);
    g.rotate(Math.round(side*progress*13)*Math.PI/6);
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
    const kinds=post?['paint','metal']:curb?['stone','stone','metal','stone']:['paint','metal','glass','paint'];
    if(!curb && !post && spill.force>45) kinds.push(rear?'lens':'glass','rubber');
    if(spill.detached) kinds.push('bumper');
    const pieces=kinds.map((kind,i)=>{
      const n=hash(seed,i),large=kind==='bumper';
      // A torn corner peels off the fender. Lighter chips fan out on either
      // side of the contact, carrying a little of the car's incoming speed.
      const across=large?side*(19+n%9):((n%31)-15)*(curb?.8:1)+side*6;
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
      }else if(airborne && age<.24) {
        const spread=age*61,sign=spill.sourceX<spill.x?1:-1;
        for(let i=0;i<3;i++) {
          const sx=sign*(1-i*.75),sy=i===1?.85:-.65;
          trace(g,x+sx*spread,y+sy*spread,x+sx*(spread+2),y+sy*(spread+2)-1,age<.1?'#f0ce8d':'#b88253');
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
    if(fall){
      trace(g,-7,-3,-3,-1,'#303b40');trace(g,-3,-1,1,0,p.coat);trace(g,1,0,6,3,'#303b40');
      trace(g,-5,4,-2,1,'#4b5559');trace(g,1,-1,5,-4,'#4b5559');
      trace(g,-4,-2,-7,-5,'#998674');trace(g,2,1,6,5,'#998674');
      bevel(g,-4,-2,7,5,2,p.coat);bevel(g,3,-1,5,5,2,'#96745e');
      ink(g,4,0,2,2,'#c0a68b');
      if(age<.35){g.globalAlpha=1-age/.35;trace(g,-9,-5,-12,-8,'#dbc18d');trace(g,8,5,11,7,'#dbc18d');}
    }else{
      const leg=Math.round(stride*1.4),arm=Math.round(-stride);
      trace(g,-1,2,-2+leg,6,'#343d43');trace(g,1,2,2-leg,6,'#485259');
      trace(g,-2,0,-4+arm,-1,'#a28b75');trace(g,2,0,4-arm,-1,'#a28b75');
      bevel(g,-3,-3,6,7,2,p.coat);ink(g,-2,-2,4,2,mix(p.coat,'#c9b895',.18));
      bevel(g,-2,-7,5,5,2,'#9e7d65');ink(g,-1,-6,3,2,'#c0a58a');
      if(p.bag){bevel(g,-5,-2,3,4,1,'#505d57');ink(g,-4,-1,1,2,'#988568');}
      ink(g,-2,3,1,2,'#c9b895');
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
    const cx=g.canvas.width*.5,cy=g.canvas.height*.53+95;
    for(const f of fixtures){
      const signal=f.type==='signal',mast=f.type==='mast',side=f.side;
      const x=f.x+1-left,y=far-f.y+3;
      const hit=c.impact?.wall?.post && c.impact.x===f.x+1 && c.impact.y===f.y-3;
      const wobble=hit?Math.sign(c.impact.vx || -side)*Math.sin(seconds*23)*Math.exp(-seconds*4.8)*.07:0;
      const height=mast?43:signal?27:30,reach=lampReach(f.type);
      function point(across,along,z){
        const k=345/(345-z);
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
      const [hx,hy]=head;
      const toward=side<0?1:-1;
      const faceHeight=Math.min(4,Math.round(Math.abs(cy-hy)/38));
      const below=cy>=hy,faceY=below?hy+1:hy-faceHeight-1;
      bevel(g,hx-7,faceY,15,faceHeight+1,1,'#303a3c');
      if(faceHeight && (cy-hy)*toward>0){
        for(const [i,lens,tint] of [[0,'red','#ed7664'],[1,'amber','#f0bc69'],[2,'green','#8ed4ac']]){
          const xx=hx-5+4*i,yy=below?faceY+1:faceY;
          ink(g,xx,yy,3,Math.min(2,faceHeight),color===lens?tint:'#47504e');
          if(color===lens && faceHeight>2)ink(g,xx+1,yy,1,1,'#f8efc4');
        }
      }
      bevel(g,hx-7,hy-2,15,4,1,'#495253');ink(g,hx-6,hy-2,12,1,'#8a8c80');
      for(const dx of [-4,4])ink(g,hx+dx,hy-2,1,3,'#68726d');
      const [bx,by]=point(2,0,13);
      bevel(g,bx-2,by-2,5,6,1,'#343e40');
      ink(g,bx-1,by,2,2,cross==='green'?'#84ba99':cross==='amber'?'#c6ad75':'#c88070');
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
      if(rad>1 && below>1)continue;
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
      const cu=(px+2)/14,cv=(py+6)/9,dome=cu*cu+cv*cv;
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
    const d=c.distance,stages=[{at:350000,n:2},{at:400000,n:3},{at:450000,n:4}];
    if(!hullSprite)hullSprite=makeHull();
    for(const stage of stages){
      const arrive=eased((d-stage.at)/1800),leave=eased((c.creatureStart-70000-d)/3600);
      const alpha=arrive*leave;if(alpha<.01)continue;
      for(let i=0;i<stage.n;i++){
        const side=i%2?1:-1,slot=Math.floor(i/2),phase=clock*.11+i*1.73+stage.at*.00003;
        const wx=(side*(156+slot*84))+Math.sin(phase)*13;
        const y=anchor-(290+slot*150+(i%2)*28)+Math.sin(phase*.7)*5;
        const x=wx-left;
        g.save();g.globalAlpha=alpha*(.64-slot*.12);g.translate(Math.round(x),Math.round(y));
        g.scale(.24-slot*.035,.24-slot*.035);g.rotate(Math.sin(phase)*.035);
        g.drawImage(hullSprite,-35,-20);
        ink(g,-12,0,24,2,'#81908c');
        g.restore();
      }
    }
  }
  let signalFrame;
  const takeoverGrades=new WeakMap();
  const quietMotion=typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function attackGround(g,c,a,t,grip,left,anchor,strength){
    sourceScars(g,c,a,t,left,anchor);
    if(a.kind===0){fingerRake(g,c,a,t,left,anchor);return;}
    for(let pass=0;pass<(a.kind<2?1:2);pass++){
      const clock=t-pass*a.delay;
      if(clock<0 || clock>a.warn+a.travel)continue;
      const hit=a.impacts?.[pass];
      if(hit){
        const age=t-hit.time;
        if(age>=.48)continue;
        for(let k=0;k<4;k++){
          const x=hit.x-left+hit.side*age*(8+k*13),y=anchor+c.distance-hit.y+age*(k-1)*11;
          const z=3.6*(k+1)*Math.sin(Math.PI*age/.48);
          g.save();g.globalAlpha*=1-eased((age-.31)/.17);
          roadChip(g,x,y,age*(k-2)*7,z,.18+k*.06,k===1);g.restore();
        }
      }else if(a.kind===2)skippedStone(g,c,a,pass,clock,grip,left,anchor);
      else for(const [lo,hi] of a.cuts[pass])faultPlate(g,c,a,pass,lo,hi,left,anchor,clock,strength);
    }
  }

  function sourceScars(g,c,a,t,left,anchor){
    const sources=a.sources||[];
    for(let pass=0;pass<sources.length;pass++)for(const source of(Array.isArray(sources[pass])?sources[pass]:[sources[pass]])){
      const age=t-a.warn-pass*a.delay;if(age<0||age>1.8)continue;
      const x=Math.round(source.x-left),y=Math.round(anchor+c.distance-source.y),fade=1-eased((age-1.1)/.7);
      if(x<-16||x>g.canvas.width+16||y<-14||y>g.canvas.height+14)continue;
      g.save();g.globalAlpha*=fade;
      // A sharp impact fractures the top layer of asphalt; keep the center
      // intact and show displaced aggregate at the ends instead of a dark pit.
      trace(g,x-9,y+1,x-5,y-1,'#272b31');trace(g,x-5,y-1,x-1,y+1,'#24282e');
      trace(g,x-1,y+1,x+4,y-2,'#24282e');trace(g,x+4,y-2,x+8,y-1,'#2a2c30');
      trace(g,x-6,y-3,x-3,y-4,'#777166');trace(g,x+3,y+2,x+6,y+3,'#777166');
      trace(g,x-4,y,x-7,y+3,'#34383c');trace(g,x+1,y-1,x+3,y-4,'#34383c');
      ink(g,x-10,y-3,1,1,'#a79a7e');ink(g,x+9,y+2,1,1,'#a79a7e');
      g.restore();
    }
  }


  const handImage=typeof document==='undefined'?null:document.getElementById?.('playback-hand');
  function roadChip(g,x,y,spin,height,size,paint,tumble=0){
    // A splinter has a jagged painted face, an aggregate edge, and a contact shadow.
    g.save();g.translate(Math.round(x+height*.32),Math.round(y+height*.22));
    g.rotate(spin);g.scale(size,size);g.globalAlpha*=.34;
    bevel(g,-8,-5,17,10,3,'#171a20');g.restore();
    g.save();g.translate(Math.round(x),Math.round(y-height));g.rotate(spin);g.scale(size,size);
    const poly=(points,tint)=>{g.fillStyle=tint;g.beginPath();
      points.forEach(([u,v],i)=>i?g.lineTo(u,v):g.moveTo(u,v));g.closePath();g.fill();};
    const side=Math.sin(tumble),face=Math.cos(tumble),rim=2+2*Math.abs(side);
    const corners=[[-9,-5],[-4,-9],[6,-7],[10,-3],[7,2],[0,5],[-8,2]];
    const top=corners.map(([u,v])=>[u,v*face-rim*.5]);
    for(let i=0;i<top.length;i++){
      const a=top[i],b=top[(i+1)%top.length];
      if((b[0]-a[0])*face>0)continue;
      poly([a,b,[b[0],b[1]+rim],[a[0],a[1]+rim]],i%3?'#383a3b':'#65615d');
    }
    poly(top,face>=0?'#52555a':'#3e3a37');
    g.translate(0,-rim*.5);g.scale(1,face);
    trace(g,-8,-5,-4,-8,'#858484');trace(g,-7,2,0,5,'#666463');
    if(paint && face>0)poly([[-3,-8],[0,-8],[3,4],[0,5]],'#b39b72');
    for(const [u,v] of [[-5,-4],[5,-2],[2,-5],[-4,1],[5,3]])ink(g,u,v,1,1,'#838078');
    g.restore();
  }
  function contactGrit(g,x,y,t,side,strength){
    if(quietMotion || strength<=0)return;
    for(let i=0;i<8;i++){
      const age=(t*(1.3+i*.054)+i*.317)%1,n=hash(i,81);
      const dx=side*(5+n%17)*age,dy=(5+(n>>>8)%15)*age;
      const h=(4+n%8)*4*age*(1-age);
      g.save();g.globalAlpha*=strength*(1-age);
      ink(g,x+dx,y+dy-h,i%3?1:2,1,i%3?'#96958e':'#ccb992');g.restore();
    }
  }
  function faultPlate(g,c,a,pass,lo,hi,left,anchor,clock,strength=1){
    const p=(clock-a.warn)/a.travel;
    const stress=eased((clock-.12)/(.67*a.warn));
    const rise=stress*(.04+.96*eased((clock-a.warn+.08)/.31))*(1-eased((p-.79)/.23))*strength;
    if(stress<=0)return;
    const west=lo===a.left;
    // A narrow fracture crawls across the asphalt from the touched edge.
    const reach=(hi-lo)*eased(clock/(a.warn*.66));
    const low=west?hi-reach:lo,high=west?hi:lo+reach;
    for(let wx=Math.ceil(Math.max(low,left));wx<Math.min(high,left+g.canvas.width);wx+=3){
      const width=Math.min(2,Math.ceil(high-wx)),edge=Math.min(1,(wx-low+1)/9,(high-wx)/9);
      const slip=hash(Math.floor(wx/9),pass)%3;
      const ground=Math.round(anchor-c.faultLead(a,p,wx)),screen=wx-left;
      const lip=Math.round((1.5+.6*Math.sin(wx*.053)+slip*.18)*rise*edge);
      const beat=Math.floor((wx-low)/11+pass*3),skip=hash(beat,pass+39)%7===0;
      if(stress>.12){
        if(!skip){
          ink(g,screen,ground-slip*.43,width,1,'#252830');
          if(beat%4===1){
            const dx=hash(beat,pass+72)%2?1:-1,down=2+hash(beat,pass+91)%3;
            trace(g,screen,ground,screen+dx*2,ground+down,'#34353a');
          }
        }
      }
      if(lip<1)continue;
      const top=ground-lip;
      if(!skip){
        ink(g,screen,ground-slip*.43,width,1,'#20242b');
        if(beat%5!==2)ink(g,screen,top,width,1,'#777166');
        if(beat%4===0)ink(g,screen+1,top-1,1,1,'#aaa18a');
      }
      if(lip>.5 && beat%3===0)ink(g,screen,top+1,width,1,'#34383b');
    }
  }
  function wheelLift(c,car){
    const b=c.creature,a=b?.attack;if(!a || a.kind%2===0)return null;
    let nose=0,tail=0;
    for(let pass=0;pass<a.cuts.length;pass++){
      const p=(b.clock-a.warn-pass*a.delay)/a.travel;
      if(p<0 || p>1 || !a.cuts[pass].some(([l,r])=>car.x+8>l && car.x-8<r))continue;
      const seam=c.distance+c.faultLead(a,p,car.x),axle=15*Math.cos(car.angle||0)*(car.facing==='down'?-1:1);
      const height=y=>2*eased(1-Math.abs(y-seam)/18);
      nose=Math.max(nose,height(car.y+axle));tail=Math.max(tail,height(car.y-axle));
    }
    return nose+tail>.01?{lift:(nose+tail)*.5,pitch:1-Math.abs(nose-tail)*.009}:null;
  }
  function fingerRake(g,c,a,t,left,anchor){
    const p=Math.min(1,Math.max(0,(t-a.warn)/a.travel));
    const stop=a.impacts?.[0],end=stop?Math.max(0,(stop.time-a.warn)/a.travel):p;
    if(t<a.warn)return;
    // Positions already scratched are fixed in world space and scroll away.
    const sample=u=>{
      const q=c.strikePoint(a,u);
      return [q.x-left,anchor-q.lead+(p-u)*a.travel*a.speed];
    };
    const count=Math.ceil(end*42);
    for(let i=0;i<count;i++){
      const u=i/42,next=Math.min(end,(i+1)/42),[rawX,rawY]=sample(u),[rawNX,rawNY]=sample(next);
      const seed=hash(i,317),jag=(seed%5)-2,nextJag=(hash(i+1,317)%5)-2;
      const x=rawX+jag*.42,y=rawY+(seed>>>8)%3-1;
      const nx=rawNX+nextJag*.42,ny=rawNY+(hash(i+1,193)>>>8)%3-1;
      const dx=nx-x,dy=ny-y,length=Math.hypot(dx,dy)||1,sideX=-dy/length,sideY=dx/length;
      const weight=Math.min(1,(u+.035)*2.8),skip=seed%13===0;
      if(!skip){
        // A single heavy scrape: dark groove and one worn aggregate lip.
        trace(g,x,y,nx,ny,'#20242b');
        if(weight>.22 && seed%3!==1){
          const lip=(.8+(seed>>>12)%2*.5)*weight;
          trace(g,x+sideX*lip,y+sideY*lip,nx+sideX*lip,ny+sideY*lip,'#776f63');
        }
      }
      if(i%9===1 && seed%3!==0){
        const chipX=x+sideX*((seed&1)?3:-3),chipY=y+sideY*((seed&1)?3:-3);
        ink(g,chipX,chipY,1,1,'#81796b');
      }
    }
    if(!stop){const [x,y]=sample(end);contactGrit(g,x,y,t,1,1);}
  }
  function skippedStone(g,c,a,pass,clock,grip,left,anchor){
    const t=clock-a.warn;
    if(t<0){
      const load=eased((clock-.18)/(.68*a.warn));
      if(load>0 && (!pass || c.creature.clock>a.warn))roadChip(g,grip.x+2,grip.y+4,-.42+load*.32,0,.08+load*.88,true);
      return;
    }
    const p=t/a.travel,q=c.strikePoint(a,p,pass),x=q.x-left,y=anchor-q.lead;
    const side=pass?-1:1;
    // Three decreasing ballistic hops; it strikes the road at each zero.
    const bounds=[0,.39,.70,1],apex=[17,9,4];
    const leg=p<bounds[1]?0:p<bounds[2]?1:2;
    const f=(p-bounds[leg])/(bounds[leg+1]-bounds[leg]),lift=apex[leg]*4*f*(1-f);
    roadChip(g,x,y,side*(p*2.6-.1),lift,1,true,side*p*8.7);
    if(f<.24 && leg>0)contactGrit(g,x,y,t*2,side,1-f/.24);
  }
  let handShadow,handExposure;

  function gripPose(c,left,anchor){
    const b=c.creature,a=b?.attack,median=-134-left;
    const arrival=b?1:eased(((c.ufo?.departure||0)-.09)/.91);
    const pickup=anchor-72,release=anchor-146;
    let x=median,y=pickup,grip=.14,tension=0,recoil=0;
    let roll=-.99,bend=0,altitude=0,seamX=median,seamY=pickup;
    if(!b){
      // Begin with even the nearest fingertip beyond the top of the lens.
      // Sweep down along a single arc, braking the wrist before it plants.
      const reach=arrival,arc=Math.sin(Math.PI*reach);
      x-=(106+Math.min(44,anchor*.12))*(1-reach)+19*arc;
      y-=(pickup+112)*(1-reach)+14*arc;
      grip=.14+.24*(1-eased(reach/.88));
      roll-=.20*(1-reach)+.09*arc;bend=11*arc;
      altitude=1-eased((reach-.4)/.6);
    }else if(!a){
      const t=b.clock,closing=eased((t-.15)/.68),load=eased((t-.58)/.65);
      // The heel settles first. The stripe only lifts once the pads meet.
      const press=3*Math.sin(Math.PI*Math.min(1,t/.67))**2;
      grip=.14+.84*closing;tension=load;
      y+=press-12*load;roll+=.09*load;
      bend=-7*load;altitude=.19*load;
      seamY=y;
    }else{
      const t=b.clock,rake=a.kind===0,stone=a.kind===2,twice=a.kind>=2;
      const pass=twice?eased((t-a.warn)/a.delay):0;
      const last=a.warn+(twice?a.delay:0),end=last+a.travel+.14;
      const reach=eased(t/(a.warn*.86)),returning=eased((t-end+.46)/.46);
      const cutPoint=i=>{
        const cs=a.cuts[i];
        return cs.length===2?(i?cs[1][0]:cs[0][1]):cs[0][0]===a.left?cs[0][1]:cs[0][0];
      };
      const target=i=>rake || stone?c.strikePoint(a,0,i).x:cutPoint(i);
      const aim=target(0)+(twice?(target(1)-target(0))*pass:0);
      const side=Math.sign(aim+134)||1;
      x=median+(aim+134)*reach;
      y=pickup-12+(release-pickup+12)*reach-10*Math.sin(Math.PI*reach);
      grip=.98;tension=1-reach;roll+=.09;altitude=.19+.42*Math.sin(Math.PI*reach);
      if(rake){
        const hit=a.impacts?.[0],drag=Math.max(0,Math.min(1,((hit?hit.time:t)-a.warn)/a.travel));
        const tip=c.strikePoint(a,drag),catchUp=eased((t-a.warn+.12)/.12);
        const rest=hit?eased((t-hit.time)/.4):0;
        x+=(tip.x-left-x)*catchUp;y+=(anchor-tip.lead-y)*catchUp;
        roll-=.28*reach+.17*drag;
        bend=-7-17*Math.sin(Math.PI*reach)+12*drag;
        grip=.98-.13*reach-.37*rest;
        altitude*=1-catchUp;altitude+=rest*.48;y-=rest*24;
      }else if(stone){
        const release1=eased((t-a.warn)/.14),reload=eased((t-a.warn-.13)/(a.delay*.62));
        const release2=eased((t-last)/.14),swing=Math.sin(Math.PI*pass);
        const age=t-(t>=last?last:a.warn),snap=age>0?Math.sin(age*17)*Math.exp(-age*9):0;
        y-=swing*17+snap*11;
        grip=.98-.84*release1+.84*reload*(1-release2);
        roll-=.21*side*Math.sin(Math.PI*reach)+.31*snap;
        bend=-7+17*swing-13*snap;altitude+=.48*swing;
      }else{
        // Fingers lever the inner corner upward, letting go before the
        // edge reaches the cart. A paired fault changes banks in midair.
        let weight=0,pull=0;
        for(let i=0;i<(twice?2:1);i++){
          const local=t-i*a.delay,age=local-a.warn;
          const latch=eased((local-a.warn*.45)/(a.warn*.55))*(1-eased((age-.07)/.35));
          const sy=anchor-c.faultLead(a,age/a.travel,target(i));
          y+=(sy-y-10)*latch;weight+=latch;pull+=eased(local/a.warn)*latch;
        }
        const arcing=Math.sin(Math.PI*pass);
        grip=.98-.79*eased((t-a.warn)/.23)*(1-Math.min(1,weight));
        y-=18*arcing;roll+=.28*pull;bend=-7-14*pull+12*arcing;
        altitude=.19*(1-reach)+.56*Math.sin(Math.PI*reach)+.38*reach*(1-weight)+.32*arcing;
      }
      x+=(median-x)*returning;y+=(pickup-y)*returning;
      grip+=(.14-grip)*returning;altitude*=1-returning;
      roll+=(-.99-roll)*returning;bend*=1-returning;
      seamX=x;seamY=y;
    }
    return {x,y,median,pickup,arrival,grip,tension,recoil,roll,bend,altitude,seamX,seamY};
  }

  function snagPicture(g,c,source,pose,anchor){
    const {seamX:x,seamY:y,median,pickup,arrival,grip,tension}=pose;
    const width=source.width,height=source.height;
    let grade=takeoverGrades.get(g);
    if(!grade || grade.height!==height){
      const tint=g.createLinearGradient(0,0,0,height);
      tint.addColorStop(0,'#717b93');tint.addColorStop(.52,'#a3a1a8');tint.addColorStop(1,'#cdbaae');
      grade={height,tint};takeoverGrades.set(g,grade);
    }
    g.save();g.globalCompositeOperation='multiply';g.fillStyle=grade.tint;g.globalAlpha=arrival;
    g.fillRect(0,0,width,height);g.restore();
    if(tension<.015)return;

    // The fingers lift one narrow piece of the image. Its ends stay welded
    // to the original centre stripe. Sample it from the current road so
    // the local paint and pavement travel with the fold.
    const attack=c.creature?.attack,clock=c.creature?.clock;
    const memory=attack && clock<attack.warn && !quietMotion
      ?attack.tape[Math.round((attack.tape.length-1)*(1-clock/attack.warn))]:null;
    const top=pickup-105,base=pickup+39;
    const start=Math.max(0,Math.floor(Math.min(top,y))),end=Math.ceil(base);
    for(let row=start;row<end;row++){
      const upper=row<y;
      const u=upper?(row-top)/Math.max(1,y-top):(base-row)/Math.max(1,base-y);
      if(u<=0)continue;
      const bend=eased(u),lift=tension*bend;
      const px=Math.round(median+(x-median)*bend);
      const radius=Math.max(1,Math.round((3+8*Math.sin(Math.PI*Math.min(1,u)))*lift));
      const srcY=Math.round(row+(pickup-y)*bend);
      const dark=Math.round(Math.abs(px-median)*.27*lift+radius);
      const side=px<median?1:-1;
      const lip=px+side*radius;
      if(Math.abs(px-median)>radius+2){
        // A torn marking leaves a narrow groove in its original position.
        // Shade that groove with its adjacent asphalt at the current grade.
        g.drawImage(g.canvas,Math.round(median)+5,row,5,1,Math.round(median)-2,row,5,1);
        ink(g,median-1,row,2,1,'#282a33');
      }
      ink(g,side>0?lip:lip-dark,row,dark,1,'#171821');
      // An exposed back edge picks up the same copper light as the sparks.
      if(dark>2)ink(g,lip,row,1,1,upper?'#7b655a':'#ba8d70');
      if(memory){
        const far=Math.round(memory.road)+anchor,band=Math.floor((far-srcY-1)/TILE),col=Math.floor(-134/TILE);
        const texture=staticTile(g,c,col,band);
        g.drawImage(texture,-134-col*TILE-radius,(band+1)*TILE-far+srcY,radius*2+1,1,px-radius,row,radius*2+1,1);
      }else g.drawImage(source,Math.round(median)-radius,srcY,radius*2+1,1,px-radius,row,radius*2+1,1);
      if(grip>.55 && u>.15)ink(g,px-radius,row,1,1,upper?'#637581':'#b5b9aa');
    }
  }

  function drawGrip(g,pose,source,clock,ground){
    if(!handImage?.naturalWidth || pose.arrival<=0)return;
    const width=160,height=256,frame=Math.round(pose.grip*47);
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
      // The exposed image travels along the wrist into the pinch on release.
      if(pose.recoil>.04 && !quietMotion){
        glass.globalAlpha=pose.recoil*.66;
        const pos=128+Math.round((clock*90)%65);
        for(const dy of [-5,0,2])glass.drawImage(source,0,Math.max(0,Math.min(high-1,pos)),viewport,1,0,pos+dy,width,1);
      }
      glass.restore();
    }
    // The opposed pads meet here in the closed sculpt. Wrist extension
    // bends the forearm rows only; the contact point stays planted.
    const pivotX=27,pivotY=233;
    const scale=1.27+.045*pose.altitude;
    const strips=[0,48,76,98,116,129,141,154,256];
    for(let layer=ground?0:2;layer<(ground?2:3);layer++){
      const shadow=layer<2,soft=layer===0;
      const sheet=shadow?handShadow:handExposure;
      const ox=shadow?sx:0,oy=shadow?sy:0;
      g.save();
      g.globalAlpha=shadow?(soft?.075:.29):1;
      g.translate(Math.round(pose.x),Math.round(pose.y));g.rotate(pose.roll);g.scale(scale,scale);
      const shape=row=>{
        const u=eased((149-row)/116);
        const cast=shadow?(1.4+pose.altitude*11+(soft?4:0)+u*10):0;
        // Cast daylight down/right in world space even as the hand rotates.
        const cx=(.48*Math.cos(pose.roll)+Math.sin(pose.roll))*cast;
        const cy=(Math.cos(pose.roll)-.48*Math.sin(pose.roll))*cast;
        return [pose.bend*u+cx,cy];
      };
      const [dx,dy]=shape(0);
      // Continue the forearm above the crop on tall and ultrawide displays.
      g.drawImage(sheet,ox,oy,width,2,-pivotX+dx,-pivotY-220+dy,width,221);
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
    const b=c.creature,a=b?.attack,t=b?.clock,world=g.canvas;
    if(!signalFrame)signalFrame=document.createElement('canvas');
    if(signalFrame.width!==world.width || signalFrame.height!==world.height){
      signalFrame.width=world.width;signalFrame.height=world.height;
    }
    const grip=gripPose(c,left,anchor);
    if(ground){
      const saved=signalFrame.getContext('2d');
      saved.drawImage(world,0,0);
      snagPicture(g,c,signalFrame,grip,anchor);
      if(a?.kind%2===1)saved.drawImage(world,0,0);
    }
    if(c.crashReason==='erased'){
      if(ground && a && crashSeconds<.26){
        g.save();g.globalAlpha=1-eased(crashSeconds/.26);
        attackGround(g,c,a,t,grip,left,anchor,g.globalAlpha);g.restore();
      }
      // The print makes contact first. Two beats later the hand removes
      // the original from the frame, in full view, including the bad wheel.
      const reach=eased(crashSeconds/.32),lift=eased((crashSeconds-.43)/.67);
      const px=c.x-left,py=anchor,oldGrip=grip.grip;
      const angle=Math.round(c.turn*28)/28,co=Math.cos(angle),si=Math.sin(angle);
      const ex=g.canvas.width*.5-px,ey=g.canvas.height*.53+95-py;
      const pickupEye=[ex*co+ey*si,-ex*si+ey*co];
      const [u,v]=elevated(pickupEye,6.5,-8,14);
      const handleX=u*co-v*si,handleY=u*si+v*co;
      const catchX=px+handleX,catchY=py+handleY;
      grip.x+=(catchX-grip.x)*reach;grip.y+=(catchY-grip.y)*reach;
      const load=eased((crashSeconds-.28)/.16);
      const lag=Math.max(0,crashSeconds-.43);
      const swing=.38*Math.sin(lag*8)*Math.exp(-lag*2.5)-.22*lift;
      const rise=-lift*(anchor+39),sweep=-92*lift-12*Math.sin(lift*Math.PI);
      grip.x+=sweep;grip.y+=rise;
      grip.grip=oldGrip+(.12-oldGrip)*eased(crashSeconds/.15)+.86*load;
      grip.roll+=.12*reach-.41*lift;grip.bend+=13*Math.sin(Math.PI*reach)-16*Math.sin(Math.PI*lift);
      grip.altitude=.6*Math.sin(Math.PI*reach)+lift;
      grip.recoil=0;grip.tension=0;
      // Swing the entire basket around the captured rim; its leading
      // corner and the fingertips share the same point through the lift.
      if(ground && lift===0)cartGroundShadow(g,px,py,c.turn,0);
      if(ground && lift>0){
        g.save();g.globalAlpha=.68*(1-lift);
        g.translate(Math.round(px+sweep+lift*16),Math.round(py+rise*.54+lift*13));
        g.rotate(c.turn+swing);
        bevel(g,-6,-5,15+Math.round(3*lift),20,3,'#272b33');g.restore();
      }
      if(!ground){
        g.save();g.translate(Math.round(catchX+sweep),Math.round(catchY+rise));
        g.rotate(swing);g.scale(1+.07*lift,1-.16*lift);
        cart(g,-handleX,-handleY,c,c.turn,false,pickupEye);g.restore();
      }
      drawGrip(g,grip,signalFrame,c.elapsed+crashSeconds,ground);
      return;
    }
    if(!ground || !b){
      drawGrip(g,grip,signalFrame,c.elapsed,ground);return;
    }
    if(a)attackGround(g,c,a,t,grip,left,anchor,1);
    drawGrip(g,grip,signalFrame,c.elapsed,true);
  }
  function draw(g,c,crashSeconds=0) {
    const width=g.canvas.width,height=g.canvas.height;
    const impact=c.state==='crash'?c.impact:null;
    const path=c.runoff;
    const settled=(impact || path)?c.aftermath?.(crashSeconds):null;
    const cartPose=settled?.cart;
    const dx=cartPose?cartPose.x-c.x:0,dy=cartPose?c.distance-cartPose.y:0;
    const angle=cartPose?.angle??c.turn;
    const n=Math.min(30,Math.floor(crashSeconds*30));
    const normalX=impact?.wall?.nx??(c.x-(impact?.x??c.x)),normalY=impact?.wall?-impact.wall.ny:(impact?.y??c.distance)-c.distance;
    const length=Math.hypot(normalX,normalY)||1;
    const motion={nx:normalX/length,ny:normalY/length};
    const anchor=Math.round(height*.7-dy*.45);
    const lead=path?eased(crashSeconds/.95)*.45*(c.x-c.cameraX):0;
    const left=Math.round(c.cameraX-width/2+dx*(path ? .73 : .45)+lead);
    const far=Math.round(c.distance)+anchor;
    g.imageSmoothingEnabled=false;
    const strikeForce=impact?Math.min(1,Math.hypot(impact.vx-(impact.vehicle?.vx||0),impact.vy-(impact.vehicle?.vy||0))/190):0;
    const shake=strikeForce*1.05*Math.exp(-crashSeconds*10)*(1-Math.exp(-crashSeconds*34));
    g.save();g.translate(Math.round(-motion.nx*shake),Math.round(motion.ny*shake*.55));
    for(let row=Math.floor((far-height)/TILE);row<=Math.floor((far-1)/TILE);row++) {
      for(let col=Math.floor(left/TILE);col<=Math.floor((left+width-1)/TILE);col++) {
        g.drawImage(staticTile(g,c,col,row),col*TILE-left,far-(row+1)*TILE);
      }
    }

    riverCurrent(g,c,left,far,width,height,c.elapsed+crashSeconds);
    riverBirds(g,c,left,far,width,height,c.elapsed+crashSeconds);
    waterTower(g,c,left,far,width,height);
    if(far>c.desertStart){
      sandstoneLedges(g,c,left,far,width,height);
      windPumps(g,c,left,far,width,height,c.elapsed+crashSeconds);
    }
    const sunset=eased((c.distance-(c.cityStart-10000))/30000)*(1-eased((c.distance-(c.desertStart-15000))/18000));
    const night=eased((c.distance-(c.cityStart-5000))/25000)*(1-eased((c.distance-(c.desertStart+25000))/30000));
    const trees=vergeTrees(c,left,far,width,height);
    drawTrees(g,trees,true,night,sunset);
    if(sunset>0 || night>0){
      g.save();
      // Keep the air color subtle; street lamps and lit windows carry the
      // night mood, not a heavy blue sheet over the whole image.
      g.globalAlpha=.09*sunset;ink(g,0,0,width,height,'#cd916b');
      g.globalAlpha=.21*night;ink(g,0,0,width,height,'#10192c');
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
      }
      if(f.type!=='signal' && night>.03){
        lampPool(g,x,y,f.side*lampReach(f.type),night*(f.type==='mast'?.72:.90));
      }
    }
    const cartHit=cartDamage(c);
    const broken=cartHit?.wheel && cartHit.force>.68 && crashSeconds>.09;
    // At dusk the paired lamps pick out lane paint ahead of each vehicle.
    // Cast onto the ground before drawing any vehicle or its shadow.
    const lamps=night+.52*sunset*(1-night);
    if(lamps>0) {
      for(const v of [...c.traffic,...(c.crossings||[]),...(c.feds||[]),c.patrol,c.backup]) {
        if(!v || v.phase==='parked' || v.wreck?.fire) continue;
        const pose=settled?.poses.get(v)||v;
        const x=pose.x-left,y=far-pose.y;
        if(x<-55 || x>width+55 || y< -60 || y>height+60)continue;
        headlights(g,pose===v?v:{...v,angle:pose.angle},x,y,lamps);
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
      for(const offset of [-8,8]) {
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
    const takeover=c.creature || c.ufo?.departure>.09;
    if(takeover)drawPlayback(g,c,left,anchor,crashSeconds,true);
    if(c.crashReason==='abducted'){
      const lift=eased(crashSeconds/1.1);
      if(lift<1){
        g.save();g.translate(c.x-left+(c.ufo.x-c.x)*lift,anchor-c.ufo.lead*lift*.45);
        g.scale(1-.65*lift,1-.65*lift);cartGroundShadow(g,0,0,angle+lift*.65,lift);g.restore();
      }
    }else if(c.crashReason!=='erased')cartGroundShadow(g,c.x-left+dx,anchor+dy,angle,night);
    // Project every vehicle onto the road before painting any sheet metal.
    // A wreck's settled body and contact shadow use the same ground position.
    if(far>=-60 && far-height<=68)cartCorral(g,left,far);
    const vehicles=[];
    function queueVehicle(v,index) {
      let pose=settled?.poses.get(v)||v;
      const startleAge=c.elapsed-(v.flinchAt??-Infinity);
      if(startleAge>=0 && startleAge<.46){
        pose={...pose,angle:(pose.angle||0)+v.flinchSide*.15*Math.sin(Math.PI*startleAge/.46)};
      }
      const x=pose.x-left,y=far-Math.round(pose.y);
      if(x< -36 || x>width+36 || y< -36 || y>height+36) return;
      const angle=pose.angle||0,model=v.model??index%3;
      const light=sunset>0 || night>0?{night,dx:Math.round(2+3*sunset+(pose.x< -134?1:-1)*night*1.5),
        dy:Math.round(3+3*sunset-2*night)}:null;
      carShadow(g,x,y,angle,model,v.federal,light);
      vehicles.push({v,pose,x,y,angle,model,light});
    }
    if(c.distance<c.lotEnd+height){
      for(const {x,y,row} of c.marketBays){
        if(x<left-36 || x>left+width+36 || y<far-height-36 || y>far+36) continue;
        const style=hash(row,x);
        if(style%6) queueVehicle({x,y,color:colors[hash(row+2,x)%6],facing:x===283?'down':'up',model:style%3},0);
      }
      c.parked.forEach(queueVehicle);
      c.obstacles?.forEach(queueVehicle);
      c.lotTraffic?.forEach(queueVehicle);
    }
    if(c.dinerCar)queueVehicle(c.dinerCar,0);
    c.traffic.forEach(queueVehicle);
    c.feds?.forEach(queueVehicle);
    c.crossings?.forEach(queueVehicle);
    const patrolStart=vehicles.length;
    if(c.patrol)queueVehicle(c.patrol,0);
    if(c.backup)queueVehicle(c.backup,1);
    drawDebris(g,c.debris,left,far,c.elapsed+crashSeconds,false);
    for(const b of c.riders||[]) {
      if(b.y>far+165 || b.y<far-height-165 || Math.abs(b.x-c.cameraX)>width/2+96) continue;
      cyclist(g,b.x-left,far-b.y,b,c.elapsed+crashSeconds,settled?.cyclists.get(b));
    }
    function actor({v,pose,x,y,angle,model,light}) {
      const face=v.facing||'up';
      const struck=impact&&v===impact.vehicle;
      const w=v.wreck,age=w?c.elapsed+crashSeconds-w.time:0;
      let damage=null;
      if(struck && crashSeconds>.045) {
        const a=angle+(face==='down'?Math.PI:0),dx=impact.x-v.x,dy=v.y-impact.y;
        damage={x:Math.round(Math.max(-9,Math.min(9,dx*Math.cos(a)+dy*Math.sin(a)))),
          y:Math.round(Math.max(-20,Math.min(20,dy*Math.cos(a)-dx*Math.sin(a))))};
      }
      if(w && !damage) {
        const a=w.angle+(face==='down'?Math.PI:0),dx=w.hitX-w.x,dy=w.y-w.hitY;
        damage={x:Math.round(dx*Math.cos(a)+dy*Math.sin(a)),y:Math.round(dy*Math.cos(a)-dx*Math.sin(a))};
      }
      if(damage) {
        const force=w?.force??Math.hypot(impact.vx-(v.vx||0),impact.vy-(v.vy||0));
        damage.force=Math.min(1,force/125);
        damage.compression=eased((w?age:crashSeconds)/.14);
        damage.heavy=force>55;
        damage.detached=!!(struck&&impact.detached || w?.lostParts);
      }
      const signal=v.turnSignal&&Math.floor((c.elapsed+crashSeconds)*3)%2===0?(v.turnSignal==='left'?-1:1):0;
      const flinchAge=c.elapsed-(v.flinchAt??-Infinity);
      car(g,x,y,v.color,face,model,angle,damage,signal,v.unit?v:null,c.elapsed+crashSeconds,
        !!(v.bikeBrakeUntil>c.elapsed || v.brake || flinchAge>=0&&flinchAge<.14 || v.swerve&&c.elapsed-v.swerve.start<v.swerve.out),light,wheelLift(c,pose));
      const headOn=struck && impact.side==='front' && Math.abs(impact.vy-(v.vy||0))>154;
      const steaming=w && damage?.y < -11 && w.force>70 && age<3.3;
      if(w?.fire || headOn && crashSeconds<3.3 || steaming) {
        const a=angle+(face==='down'?Math.PI:0);
        const corner=Math.max(-5,Math.min(5,damage?.x||0));
        const heatAge=w?.fire?c.elapsed+crashSeconds-(w.ignition??w.time):w?age:crashSeconds;
        const seed=hash(Math.round(w?.y??v.y),Math.round(w?.x??v.x))%377;
        const drift=w?Math.exp(-2.8*age):Math.exp(-2.5*crashSeconds);
        engineFire(g,x+15*Math.sin(a)+corner*Math.cos(a),y-15*Math.cos(a)+corner*Math.sin(a),
          heatAge,seed,(w?.vx??v.vx??0)*drift,(w?.vy??v.vy??0)*drift,a,!w?.fire);
      }
    }
    for(let i=0;i<patrolStart;i++)actor(vehicles[i]);
    for(const w of c.weeds||[])tumbleweed(g,w,left,far,c.elapsed+crashSeconds);
    for(let i=patrolStart;i<vehicles.length;i++)actor(vehicles[i]);
    // The loose orange rolls out on the turn. Its shadow stays on the asphalt.
    const fruit=c.spilledOrange;
    if(fruit && c.distance<height+160) {
      const age=c.elapsed-fruit.time,roll=1-Math.exp(-age*2.6);
      const x=fruit.x-left+fruit.vx*.8*roll,y=far-fruit.y-27*roll;
      const lift=age<.34?5*Math.sin(Math.PI*age/.34):age<.54?2*Math.sin(Math.PI*(age-.34)/.2):0;
      ink(g,x,y+2,4,1,'#2e3938');
      bevel(g,x-1,y-lift-2,4,4,1,'#bc733c');ink(g,x,y-lift-2,2,1,'#e3aa61');
    }
    saucer(g,c,left,anchor,c.elapsed+crashSeconds,false);
    if(c.crashReason==='abducted'){
      const lift=eased(crashSeconds/1.1);
      if(lift<1) {
        g.save();g.translate(c.x-left+(c.ufo.x-c.x)*lift,anchor-c.ufo.lead*lift);
        g.scale(1-.9*lift,1-.9*lift);cart(g,0,0,c,angle+lift*.65,false);g.restore();
      }
    } else if(c.crashReason!=='erased')cart(g,c.x-left+dx,anchor+dy,c,angle,broken);
    for(const p of c.pedestrians||[]){
      const px=p.x-left,py=far-p.y;
      if(px<-24||px>width+24||py<-24||py>height+24)continue;
      streetWalker(g,px,py,p,c.elapsed+crashSeconds,c.pedestrianHit);
    }
    drawDebris(g,c.debris,left,far,c.elapsed+crashSeconds,true);
    // Keep the reaching hand in front of the cart at contact depth; it can no
    // longer appear as a flat decal the cart simply drives over.
    if(takeover)drawPlayback(g,c,left,anchor,crashSeconds);
    if(broken) tornCaster(g,c.x-left,anchor,c,crashSeconds,motion);
    if(c.air) airLight(g,c.air,left,anchor,c.elapsed+crashSeconds);
    parkBench(g,left,far);drawTrees(g,trees,false,night);
    overheadFixtures(g,c,left,far,fixtures,crashSeconds,night);
    drawArchitecture(g,c,left,far,width,height);
    saucer(g,c,left,anchor,c.elapsed+crashSeconds,true);
    distantSaucers(g,c,left,anchor,c.elapsed+crashSeconds);
    for(const sign of signs)roadSign(g,sign,left,far,false);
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
    g.restore();
  }
  return {draw};
})();
