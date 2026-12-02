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
    '6':'011100111101111', '7':'111001010010010'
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

  function federalVan(g,van,time,hit) {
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
    const pulse=(time+van.encounterTime*.3)%1;
    ink(g,-8,-7,17,3,'#243337');
    ink(g,-7,-7,5,2,pulse<.20?'#c0e9f1':'#668192');
    ink(g,3,-7,5,2,pulse>.48&&pulse<.70?'#abd9ed':'#526e80');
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
    ink(g,-8,20,16,1,'#74837e');ink(g,0,21,1,4,dark);
    for(const x of [-9,8]) {
      ink(g,x,22,2,3,'#a65448');ink(g,x,22,2,1,'#e29168');
    }
    ink(g,-8,25,17,2,'#293337');ink(g,-6,25,13,1,'#889088');
    if(hit) {
      const x=hit.x,y=hit.y,side=x<0?-1:1;
      trace(g,x-side*3,y-2,x,y+2,'#233139');trace(g,x,y+2,x+side*2,y,'#a5afa3');
      if(y<0) trace(g,side*7,-13,side*3,-9,'#beccc3');
    }
  }

  function car(g, cx, cy, color, facing = 'up', model = 0, angle = 0, impact = null, signal = false, patrol=null, time=0) {
    const trim = mix(color, '#192a33', .4);
    const lit = mix(color, '#ebdfae', .34);
    const body = model % 3, stretch = body === 2 ? 2 : 0;
    const pulse=(time+(patrol?.unit===2?.37:0))%1.1;
    const red=patrol?.lights && (pulse<.11 || pulse>.18 && pulse<.29);
    const blue=patrol?.lights && (pulse>.55 && pulse<.66 || pulse>.74 && pulse<.85);
    g.save();
    g.translate(Math.round(cx), Math.round(cy));
    g.save(); g.translate(2,3); g.rotate(angle);
    if(patrol?.federal) bevel(g,-12,-24,25,51,4,'#293439');
    else bevel(g, -10, -21, 23, 43 + stretch, 3, '#293439');
    g.restore();
    g.rotate(angle + (facing === 'down' ? Math.PI : 0));
    if(red || blue) {
      const edge=red?-18:10;
      ink(g,edge,-7,8,4,red?'#654b4c':'#455c71');
      ink(g,edge+2,-6,5,2,red?'#855855':'#57768d');
    }
    if (impact) {
      // Cut a kink out of the actual struck panel (the ground shows through).
      g.beginPath(); g.rect(-18,-28,36,56);
      if (Math.abs(impact.y) > 15) {
        const front = impact.y < 0;
        const lip=patrol?.federal?(front?-26:23):(front?-23:19+stretch);
        g.rect(impact.x - 3, lip, 6, 4);
      } else {
        g.rect(impact.x < 0 ? -13 : 9, impact.y - 3, 5, 6);
      }
      g.clip('evenodd');
    }
    if(patrol?.federal) {
      federalVan(g,patrol,time,impact);g.restore();return;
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
    const top = body === 1 ? -9 : -11;
    bevel(g, -8, top, 17, body === 2 ? 29 : 25, 2, '#314853');
    ink(g, -6, top + 1, 13, 3, '#97aca8');
    ink(g, -7, top + 4, 15, 3, '#647f87');
    trace(g, -3, top + 1, -6, top + 4, '#bec6b3');
    trace(g, -1, top + 1, -4, top + 4, '#879d9c');
    // The pillars, door glass and rear quarter windows follow the cabin taper.
    for(const side of [-1,1]) {
      const x=side<0?-8:7;
      ink(g,x,top+6,2,5,side<0?'#779498':'#425d67');
      ink(g,x,top+13,2,body===2?7:4,side<0?'#637e82':'#39545e');
      ink(g,x,top+11,2,1,trim);
    }
    bevel(g, -6, top + 7, 13, body === 2 ? 15 : 12, 1, color);
    ink(g, -5, top + 8, 10, 1, lit);
    ink(g, -6, top + 9, 1, 7, lit);
    ink(g, 6, top + 9, 1, 8, trim);
    ink(g, -8, top + 12, 2, 2, color);
    ink(g, 7, top + 12, 2, 2, color);
    if (body === 1) {
      bevel(g, -3, top + 10, 8, 5, 1, '#4b626b');
      ink(g, -2, top + 10, 5, 1, '#809596');
    } else if (body === 2) {
      ink(g, -5, top + 8, 1, 13, '#646d69');
      ink(g, 5, top + 8, 1, 13, '#566565');
    }
    ink(g, -6, top + (body === 2 ? 23 : 20), 13, 3, '#526c76');
    ink(g, -5, top + (body === 2 ? 26 : 23), 10, 1, '#829593');
    ink(g,-5,top+(body===2?24:21),5,1,'#728b8b');
    ink(g,-8,14+stretch,5,1,lit);ink(g,4,14+stretch,3,1,trim);
    ink(g, -12, -6, 3, 2, color); ink(g, 10, -6, 3, 2, color);
    ink(g, -8, 16 + stretch, 4, 2, '#b7594d'); ink(g, 5, 16 + stretch, 3, 2, '#b7594d');
    ink(g, -8, 16 + stretch, 2, 1, '#e59a70'); ink(g, 6, 16 + stretch, 2, 1, '#e59a70');
    ink(g, -2, 18 + stretch, 5, 2, '#ccbf99');
    ink(g, -5, 20 + stretch, 11, 1, '#596664');
    if(patrol) {
      ink(g,-9,-4,3,13,'#b5bbaf');ink(g,8,-4,2,13,'#b5bbaf');
      ink(g,-6,-4,13,11,'#cad0c4');
      ink(g,-8,-6,16,3,'#202c34');
      ink(g,-7,-6,6,2,red?'#ff7b65':'#8e4e50');ink(g,1,-6,6,2,blue?'#8bcbff':'#456884');
      if(red || blue) {
        const lens=red?-7:1;
        ink(g,lens,-7,6,1,red?'#d66958':'#6697bd');
        ink(g,lens+1,-6,3,1,red?'#ffe1be':'#e1f5ff');
        ink(g,red?-8:6,-9,3,2,red?'#c58d7c':'#8dabbc');
      }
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
      const creaseX=bumper?x:side*8;
      const creaseY=bumper?(y<0?-17:16):y;
      trace(g,creaseX-2,creaseY-2,creaseX+2,creaseY+2,'#4c5857');
      trace(g,creaseX+2,creaseY+2,creaseX+side,creaseY+4,'#a9aa96');
      if (bumper) {
        ink(g,side<0?-8:5,y<0?-19:16+stretch,4,2,'#354549');
        ink(g,side<0?-8:6,y<0?-19:16+stretch,1,1,'#bdc4b1');
      } else {
        trace(g,side*9,y,side*6,y+4,'#bcc1ae');
        ink(g,side*9,y+2,1,2,'#56635d');
      }
      const glassY=y<2?top+4:top+(body===2?25:22);
      trace(g,side*6,glassY-2,side*3,glassY+1,'#c5d5c7');
      trace(g,side*3,glassY+1,side*1,glassY-1,'#b0c4b9');
      ink(g,side*3,glassY+2,1,1,'#d1ddc9');
    }
    g.restore();
  }

  function tree(g, x, y, seed) {
    const warm = hash(seed) % 3 === 0;
    const shade = warm ? '#414e44' : '#394d48';
    const leaf = warm ? '#657050' : '#566e5a';
    const light = warm ? '#919264' : '#849677';
    // A single stepped canopy and its offset shadow read at the scale of the cars.
    bevel(g, x - 8, y - 5, 24, 20, 6, '#506455');
    ink(g, x + 2, y + 6, 3, 6, '#545e4e');
    bevel(g, x - 12, y - 11, 24, 21, 6, shade);
    bevel(g, x - 13, y - 10, 22, 17, 5, leaf);
    bevel(g, x - 9, y - 13, 15, 14, 4, leaf);
    bevel(g, x - 11, y - 8, 9, 8, 2, light);
    bevel(g, x - 6, y - 12, 9, 8, 2, light);
    ink(g, x - 7, y - 10, 3, 1, '#91a185');
    const lean=hash(seed,8)%6-3;
    bevel(g,x+lean+3,y-10,9,8,3,leaf);
    trace(g,x+lean-8,y-5,x+lean-4,y-7,light);
    ink(g,x+lean-2,y-5,3,2,light);
    ink(g, x - 2, y + 2, 4, 1, shade);
    ink(g, x + 5, y - 2, 2, 1, shade);
    const crown=mix(leaf,light,.45);
    for(let i=0;i<5;i++) {
      const n=hash(seed,i+31),cx=x-9+n%15,cy=y-8+(n>>>9)%13;
      bevel(g,cx,cy,4+(n>>>6)%3,4,1,cy<y?crown:leaf);
      ink(g,cx+1,cy,2,1,cy<y?light:crown);
      ink(g,cx+3,cy+3,2,1,cy<y?leaf:shade);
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

  function hvac(g,x,y,w) {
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
        ink(g,wx+2,front+7,3,2,'#9b8467');ink(g,wx+8,front+7,2,2,'#a09978');
        ink(g,wx+1,front+11,11,1,'#596a61');
      }
      trace(g,wx+5,front+4,wx+1,front+8,'#93a398'); ink(g,wx+6,front+4,1,9,'#596e6e');
      ink(g,wx-1,front+14,15,1,'#c1b597');
    }
    const door=x+Math.floor(w*.55);
    ink(g,door,front+3,11,15,'#40565a'); ink(g,door+1,front+4,4,8,'#759194');
    ink(g,door+6,front+4,4,8,'#759194'); ink(g,door-1,front+17,13,2,'#c2b49a');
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
    hvac(g,x+8,y+9,21);
    if (w>100) {
      hvac(g,x+33,y+9,15);
      ink(g,x+11,y+22,4,14,'#818b81'); ink(g,x+14,y+33,14,2,'#818b81');
      bevel(g,x+w-41,y+13,26,13,2,'#707f7b');
      for(let p=0;p<3;p++) { ink(g,x+w-38+p*7,y+15,6,8,'#91a8a1'); ink(g,x+w-37+p*7,y+15,4,2,'#b6c3b1'); }
    }
    ink(g,x,front+3,w,4,'#4e514b');
    ink(g,x-1,front-3,w+2,6,awning);
    for (let p=x+2;p<x+w-3;p+=8) ink(g,p,front-3,4,6,mix(awning,'#d6c8a0',.43));
    ink(g,x,front-3,w,1,mix(awning,'#e2d4ae',.35));
    for(let p=x+3;p<x+w-5;p+=8) ink(g,p,front+5,3,1,mix(awning,'#484a41',.32));
    ink(g,x-1,front+3,w+2,2,mix(awning,'#334b4d',.45));
    if (name) {
      const width=name.length*4+7, signX=x+Math.floor((w-width)/2);
      ink(g,signX+1,front-14,width,10,'#687168');
      ink(g,signX,front-15,width,10,'#344e4c'); ink(g,signX,front-15,width,1,'#b6b8a0');
      label(g,name,signX+4,front-12,'#eadfbb');
    }
  }

  function grate(g,x,y,w,h) {
    ink(g,x,y,w,h,'#26373b'); ink(g,x,y,w,1,'#69756f');
    for(let k=2;k<h-1;k+=3) ink(g,x+1,y+k,w-2,1,'#63716d');
  }

  function bollard(g,x,y) {
    ink(g,x+1,y+1,4,5,'#596459'); ink(g,x,y-4,3,8,'#a68b5c');
    ink(g,x,y-4,3,2,'#d4bd80'); ink(g,x,y,3,2,'#4c5853');
  }

  function depot(g,x,y,store) {
    const w=store ? 128 : 96;
    ink(g,x+5,y+7,w,74,'#49554e');
    ink(g,x,y,w,75,'#7c7161'); ink(g,x+1,y+60,w-2,14,'#9f8d74');
    ink(g,x+1,y,w-2,61,'#beb49a'); ink(g,x+3,y+2,w-6,55,'#8e9385');
    for(let k=6;k<w-6;k+=8) {
      ink(g,x+k,y+4,1,50,'#9da293'); ink(g,x+k+1,y+4,1,50,'#838f81');
    }
    hvac(g,x+8,y+8,22); hvac(g,x+34,y+8,15);
    for(let d=0;d<2;d++) {
      const door=x+10+d*31;
      ink(g,door,y+58,27,17,'#4d5a56'); ink(g,door+1,y+59,25,15,'#879089');
      for(let k=0;k<14;k+=3) ink(g,door+1,y+61+k,24,1,'#687970');
      bollard(g,door-4,y+74); bollard(g,door+27,y+74);
    }
    ink(g,x-1,y+55,w+2,4,'#596962'); ink(g,x-1,y+55,w+2,1,'#a4a890');
    label(g,store?'DELIVERY':'REPAIRS',x+10,y+46,'#3e5553');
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

  function cartCorral(g,y) {
    // Open diagonally into the aisle, with the closed end against the store-side curb.
    const parked={state:'ready',turn:-.84,elapsed:0};
    for(let i=2;i>=0;i--) cart(g,148+i*5,y+14+i*4,parked);
    for(const side of [-1,1]) {
      const x=145+side*8, top=y+10-side*9;
      trace(g,x+2,top+5,x+25,top+25,'#354341');
      trace(g,x,top,x+23,top+20,'#acb5a9');
      for(const d of [0,23]) ink(g,x+d,top+Math.round(d*.87),2,5,'#718078');
    }
    trace(g,160,y+39,176,y+21,'#a4b0a2');
  }

  function localPlaces(g,c,t) {
    const sy=y=>t.far-y;
    function visible(y,r) {return y>=t.near-r && y<=t.far+r;}
    if(visible(0,68)) cartCorral(g,sy(0));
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
      building(g,207,y,134,91,27,'MARKET');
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
      depot(g,215,y+1,true);
      for(let k=0;k<4;k++) trace(g,202+k*5,y+92,208+k*5,y+81,'#b2a575');
    }
    if(visible(1310,110)) depot(g,c.roadLeft-139,sy(1310),false);
    if(visible(545,32)) shelter(g,c.roadLeft-31,sy(545));
    if(visible(3040,140)) building(g,c.roadRight+30,sy(3040),96,58,61,'CAFE');
    if(visible(3260,30)) shelter(g,c.roadRight+14,sy(3260));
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

  function shoreline(worldY, roadRight, forkEnd) {
    const inland = Math.max(0,(forkEnd-worldY)/470);
    return roadRight+36+Math.round(170*inland*inland+5*Math.sin(worldY/118));
  }

  function riverBank(g,bank,row,tileRight,wy) {
    if (bank>=tileRight) return;
    ink(g,bank,row,tileRight-bank,1,'#587879');
    const shelf=13+Math.round(3*Math.sin(wy/23)+2*Math.sin(wy/7));
    ink(g,bank,row,shelf,1,'#627e79');
    ink(g,bank,row,5+Math.round(2*Math.sin(wy/11)),1,'#778a7c');
    ink(g,bank+1,row,2,1,'#929780');
    const stone=hash(Math.floor(wy/11),13);
    if(wy%11<2) ink(g,bank+2+(stone%5),row,2+(stone>>>4)%4,1,'#a0a38d');
  }

  function eased(value) {
    const t=Math.max(0,Math.min(1,value));
    return t*t*(3-2*t);
  }

  function highwayBank(c,y,edge) {
    const change=eased((y-c.freewayStart)/(c.freewayEnd-c.freewayStart));
    // The river follows the outside shoulder, then bends across the floodplain.
    const floodplain=change*(36+28*Math.sin((y-c.freewayStart)/630));
    const beyond=eased((y-LATE_DISTRICT)/640);
    const existing=shoreline(y,edge,c.forkEnd)+floodplain;
    if(c.route==='market') return Math.round(existing+380*beyond);
    if(c.route==='river') return Math.round(existing+(edge+12+4*Math.sin(y/89)-existing)*beyond);
    return Math.round(existing);
  }

  function highwayRow(g,c,t,py,roads) {
    const y=t.far-py;
    const opening=eased((y-c.freewayStart)/(c.freewayEnd-c.freewayStart));
    const tint=Math.round(opening*32)/32;
    const left=Math.round(roads[0].left),right=Math.round(roads[roads.length-1].right);
    const beyond=eased((y-LATE_DISTRICT)/640),destTone=Math.round(beyond*16)/16;
    const westWidth=19+Math.round(5*opening),eastWidth=14+Math.round(10*opening)-Math.round(16*beyond);
    const shoulder=mix('#929888','#697571',tint);
    riverBank(g,highwayBank(c,y,right),py,t.left+TILE,y);
    ink(g,left-westWidth,py,westWidth,1,shoulder);
    ink(g,right,py,eastWidth,1,shoulder);
    if(y>12010 && y<14450) {
      const apron=Math.round(34*eased((y-12010)/100)*eased((14450-y)/120));
      ink(g,right,py,apron,1,'#555f60');ink(g,left-apron,py,apron,1,'#555f60');
    }
    if(y%45===0) {
      ink(g,left-13,py,12,1,mix('#7c887d','#5e6b66',tint));
      ink(g,right+2,py,11,1,mix('#7c887d','#5e6b66',tint));
    }
    for(const r of roads) {
      const l=Math.round(r.left),rr=Math.round(r.right);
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
    if(clearance>=0) {
      const deck=mix('#40494e',c.route==='market'?'#49474b':'#414e57',destTone);
      ink(g,southEnd,py,medianWidth,1,deck);
      if(clearance<6) {
        ink(g,southEnd-3,py,1,1,'#bc9e6e'); ink(g,northStart+2,py,1,1,'#bc9e6e');
      }
    } else if(medianWidth<=5) {
      const stripe=Math.round((southEnd+northStart)*.5);
      ink(g,stripe-2,py,1,1,'#c0a06e'); ink(g,stripe+1,py,1,1,'#c0a06e');
    } else {
      // The concrete median rises from the previous double yellow center line.
      ink(g,southEnd,py,medianWidth,1,'#5c6965');
      ink(g,southEnd,py,2,1,'#a2a494'); ink(g,northStart-2,py,2,1,'#485853');
      if(medianWidth>=7) {
        const spine=Math.round((southEnd+northStart)*.5);
        ink(g,spine-2,py,4,1,y%42===0?'#8c9284':'#a8a998');
        ink(g,spine+2,py,2,1,'#7e897f');
        if(y%81<3) ink(g,spine-1,py,2,1,'#cdb181');
        if(beyond>.04) ink(g,spine-2,py,4,1,mix('#a8a998',c.route==='market'?'#977866':'#93aaa5',destTone));
      }
      ink(g,southEnd-3,py,1,1,'#bc9e6e'); ink(g,northStart+2,py,1,1,'#bc9e6e');
      if(clearance>=-8) {
        const spine=Math.round((southEnd+northStart)*.5);
        ink(g,spine-4,py,8,1,clearance>=-2?'#777663':'#a7a18b');
        if(clearance===-3 || clearance===-6) ink(g,spine-3,py,6,1,'#e0bc75');
      }
    }
    if(roads.length===3 && roads[2].id==='service') {
      const start=roads[2].left,end=roads[1].right;
      if(start>end) {
        ink(g,end,py,2,1,curb); ink(g,start-2,py,2,1,curb);
        if(start-end<28 && y%16<2) ink(g,end+2,py,start-end-4,1,'#a7a387');
      }
    } else if(roads.length===3) {
      const west=Math.round(roads[1].right),east=Math.round(roads[2].left);
      const width=east-west;
      if(width>5) {
        ink(g,west,py,2,1,curb); ink(g,east-2,py,2,1,curb);
        ink(g,west-3,py,1,1,'#8e998d'); ink(g,east+2,py,1,1,'#8e998d');
        if(width<34 && y%29<3) ink(g,west+2,py,width-4,1,'#b8ad88');
      } else if(y%52===0 || y%52>34) ink(g,Math.round((east+west)*.5),py,2,1,'#c5c6ac');
    }
    if(beyond>0 && c.route==='market') {
      // The sidings come in alongside the east shoulder as the river bends away.
      const ballast=right+16+Math.round(270*(1-beyond)*(1-beyond)+5*Math.sin(y/168));
      ink(g,ballast-3,py,25,1,'#847f70');
      const stone=hash(y,91);
      ink(g,ballast-3+stone%23,py,2,1,stone%2?'#939080':'#777367');
      if(y%8<2) {
        ink(g,ballast,py,18,1,y%8===0?'#736a5b':'#625b50');
        ink(g,ballast+2,py,4,1,'#5e5d54');ink(g,ballast+13,py,4,1,'#5e5d54');
      }
      for(const rail of [ballast+3,ballast+14]) {
        ink(g,rail,py,3,1,'#7d7060');ink(g,rail,py,1,1,'#b0afa2');
        if(y%132<4) ink(g,rail+1,py,2,1,'#595c56');
      }
      if(beyond>.6) {
        const fence=right+eastWidth+3;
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
      if(y%24<2) ink(g,right+3,py,4,1,'#a0aba0');
    }
  }

  function lightMast(g,x,y,side) {
    ink(g,x+1,y+1,5,5,'#59675f');
    trace(g,x+2,y+3,x+14,y+11,'#69756a');
    ink(g,x,y-15,2,19,'#596a67'); ink(g,x,y-15,1,17,'#99a397');
    trace(g,x+1,y-15,x+side*8,y-20,'#8f9e94');
    ink(g,x+side*8-3,y-21,7,3,'#5d6a68');
    ink(g,x+side*8-2,y-20,5,1,'#e7cea0');
  }

  function gantry(g,x,y,west) {
    // A short cantilever puts the sign over the shoulder and leaves the lanes clear.
    const signX=west?x-29:x-4,post=west?x:x+22;
    ink(g,post+3,y+4,5,6,'#4f6058');
    ink(g,post,y-13,3,18,'#677977'); ink(g,post,y-13,1,17,'#a5ad9f');
    ink(g,signX,y-18,34,3,'#71837a');
    ink(g,signX+1,y-18,32,1,'#bec5ad');
    for(let i=0;i<3;i++) trace(g,signX+3+i*9,y-15,signX+10+i*9,y-19,'#8c9b8e');
    ink(g,signX+1,y-28,31,12,'#536860');
    ink(g,signX,y-29,31,12,'#345952'); ink(g,signX,y-29,31,1,'#a6b7a0');
    label(g,west?'SOUTH':'NORTH',signX+3,y-26,'#e2e2bd');
    arrow(g,signX+25,y-23,0,west?.6:-.6,'#e2e2bd');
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
    // Sample the whole footprint, including the approach curve and painted shoulder.
    const vergeAt=(wy)=>Math.max(...[-100,-50,0,50,100].map(d=>c.roads(wy+d).at(-1).right));
    const median=c.roads(LATE_DISTRICT)[1].left-8;
    const river=c.route==='river';
    // Cross-braced girders on the freight viaduct, pale guards at the floodgates.
    for(let i=Math.floor((t.near-LATE_DISTRICT-200)/137);i<=Math.ceil((t.far-LATE_DISTRICT+130)/137);i++) {
      if(i<0) continue;
      const wy=LATE_DISTRICT+82+i*137,y=sy(wy),right=vergeAt(wy);
      if(river) {
        const bank=highwayBank(c,wy,right);
        for(let k=0;k<8;k++) {
          const n=hash(i,k),x=bank-1+n%6,yy=y+k*3;
          ink(g,x,yy,1,4,'#879272'); ink(g,x+1,yy-1,1,3,'#b0ac80');
        }
        if(i%3===1) {
          const x=bank+13;
          ink(g,x+1,y+3,5,2,'#526f71'); ink(g,x,y,3,4,'#aa7760');ink(g,x+1,y-1,1,2,'#d9b17d');
          ink(g,x-3,y+7,7,1,'#718f88');
        }
        ink(g,median-4,y,7,7,'#798e89'); ink(g,median-4,y,7,2,'#aebbae');
        ink(g,median-5,y+4,9,2,'#586e6b');
      } else {
        ink(g,median-5,y+2,10,10,'#5a6057'); ink(g,median-6,y-3,11,11,'#89705e');
        ink(g,median-6,y-3,11,2,'#b39779');ink(g,median-2,y-2,3,10,'#5d5e52');
        ink(g,median-5,y,1,1,'#bfac88');ink(g,median+3,y+4,1,1,'#bfac88');
      }
    }
    for(let block=Math.floor((t.near-LATE_DISTRICT-170)/534);block<=Math.ceil((t.far-LATE_DISTRICT+170)/534);block++) {
      if(block<0) continue;
      const wy=LATE_DISTRICT+156+block*534+(hash(block,9)%79),y=sy(wy),style=hash(block,43)%6,right=vergeAt(wy);
      if(river) {
        const bank=highwayBank(c,wy,right),x=Math.round(bank+4);
        if(style===0) {
          // A pumping station feeds two screened culverts through the levee.
          ink(g,right+7,y+7,x-right+31,11,'#9b9980');
          ink(g,x-4,y-20,41,43,'#717e71');ink(g,x-1,y-19,34,38,'#a3a38a');
          bevel(g,x+2,y-17,27,27,2,'#82998d'); ink(g,x+3,y-16,23,2,'#b6bba4');
          hvac(g,x+5,y-12,17);
          for(let pipe=0;pipe<2;pipe++) {
            const xx=x+33,yy=y-10+pipe*17;
            ink(g,xx,yy+2,15,5,'#5e7978');
            ink(g,xx,yy,14,5,'#82968a');ink(g,xx+2,yy,10,1,'#b5b6a1');
            ink(g,xx+12,yy-1,3,7,'#566f6c');ink(g,xx+17,yy+3,9,1,'#99aaa0');
          }
        } else if(style===2) {
          // Weathered sluice gates step out from the bank.
          for(let gate=0;gate<3;gate++) {
            const xx=x+2+gate*13;
            ink(g,xx,y-5,4,24,'#8c9a88');ink(g,xx,y-5,4,2,'#bcbca2');
            ink(g,xx+4,y-1,9,8,'#657c77');
            for(let slat=0;slat<3;slat++) ink(g,xx+5,y+slat*3,7,1,'#99a396');
          }
        }
      } else {
        const x=right+56+Math.round(190*(1-eased((wy-LATE_DISTRICT)/490)));
        if(style===0||style===3) {
          ink(g,x-9,y-34,104,101,'#797b6c');
          brickShed(g,x+5,y-24,block);
          for(let crate=0;crate<3;crate++) {
            const xx=x+7+crate*11;ink(g,xx+1,y+42,10,9,'#716756');
            ink(g,xx,y+40,9,9,'#ad936f');trace(g,xx,y+41,xx+7,y+47,'#89765c');
          }
        } else if(style===1||style===4) {
          // A short run of weathered freight wagons on the siding.
          const rail=right+25+Math.round(270*(1-eased((wy-LATE_DISTRICT)/640))**2+5*Math.sin(wy/168));
          for(let wagon=0;wagon<2;wagon++) {
            const yy=y+wagon*41;
            bevel(g,rail-9,yy,19,36,2,'#504f45');bevel(g,rail-8,yy-1,17,33,2,'#94735f');
            for(let rib=0;rib<6;rib++) ink(g,rail-6,yy+2+rib*5,13,1,'#af8d71');
            ink(g,rail-1,yy+33,2,6,'#4e554e');
          }
        }
      }
    }
  }

  function freewayPlaces(g,c,t) {
    const signY=t.far-18330;
    if(signY>-20 && signY<TILE+20) {
      ink(g,84,signY,3,13,'#849085'); ink(g,24,signY,63,2,'#97a598');
      ink(g,24,signY-11,62,12,'#34584e'); ink(g,24,signY-11,62,1,'#a4b39a');
      ink(g,58,signY-19,28,8,'#365c4c');label(g,'EXIT 7',60,signY-18,'#e9dcc1');
      label(g,c.route==='river'?'LOCK RD':'FOUNDRY RD',27,signY-8,'#e9dcc1');
      arrow(g,80,signY-6,.55,-.55,'#e9dcc1');
    }
    if(!Number.isFinite(c.freewayStart)||t.far<c.freewayStart-620) return;
    const sy=y=>t.far-y;
    const starts=c.freewayStart,ends=c.freewayEnd;
    // Directional guidance belongs on the verge, before the divided highway.
    for(const lead of [500,190]) {
      const wy=starts-lead;
      if(wy<t.near-38||wy>t.far+40) continue;
      const [market]=c.roads(wy),y=sy(wy);
      {
        const x=Math.round(market.right)+5;
        ink(g,x+2,y+2,2,8,'#617066'); ink(g,x,y-11,39,17,'#405f55');
        ink(g,x,y-11,39,1,'#b8bda1'); label(g,'RTE 26',x+3,y-8,'#e0d6af');
        label(g,'NORTH',x+3,y-1,'#d4d8b7'); arrow(g,x+32,y-1,0,-.55,'#d4d8b7');
      }
    }
    // Driver-facing signs arrive from the opposite shoulders of each approach.
    for(const offset of [-95,1550,ends-starts+230]) {
      const wy=starts+offset;
      if(wy<t.near-40||wy>t.far+40) continue;
      const roads=c.roads(wy),west=Math.round(roads[0].left),east=Math.round(roads[roads.length-1].right);
      const setback=wy>12010 && wy<14450?34:0;
      gantry(g,west-9-setback,sy(wy),true); gantry(g,east+6+setback,sy(wy+8),false);
    }
    for(let k=Math.floor((t.near-170)/340);k<=Math.ceil((t.far+170)/340);k++) {
      const wy=k*340+45;
      if(wy<starts+240) continue;
      const roads=c.roads(wy),left=Math.round(roads[0].left),right=Math.round(roads[roads.length-1].right);
      const y=sy(wy),dy=k%2===0?0:14;
      const setback=wy>12010 && wy<14530?34:0;
      lightMast(g,left-12-setback,y,1); lightMast(g,right+12+setback,y+dy,-1);
      grate(g,left-8,y+15,4,12); grate(g,right+5,y+dy+15,4,12);
      if(k%4===1) gantry(g,right+6+setback,y+82,false);
      if(k%4===3) tree(g,left-54,y-57,k+6);
      if(k%5===0) {
        const bank=highwayBank(c,wy,right);
        for(let n=0;n<6;n++) {
          ink(g,bank-6+(n%3)*2,y+4*n,1,6,'#899371');
          ink(g,bank-5+(n%3)*2,y+4*n,1,2,'#b1a778');
        }
      }
    }
    // A municipal water tower is a single landmark on the far western edge.
    const towerY=ends+780;
    if(t.near<towerY+70&&t.far>towerY-70) {
      const left=Math.round(c.roads(towerY)[0].left),x=left-59,y=sy(towerY);
      bevel(g,x-14,y+15,47,24,8,'#526156');
      for(const px of [-17,13]) {
        trace(g,x+px,y-8,x+px*1.4,y+25,'#677870');
        trace(g,x+px+1,y-8,x+px*1.4+1,y+25,'#a4a995');
        trace(g,x+px,y-5,x-px,y+20,'#819084');
      }
      bevel(g,x-21,y-36,44,31,8,'#647c79');
      bevel(g,x-23,y-38,44,27,7,'#91a59a'); bevel(g,x-19,y-39,35,10,4,'#a9b6a3');
      ink(g,x-20,y-23,38,2,'#748b82'); ink(g,x-6,y-41,9,3,'#747f72');
      label(g,'WATER',x-11,y-20,'#546f6c');
    }
  }

  function forkScene(g,c,t) {
    const sy=y=>t.far-y, nose=c.forkStart;
    if(!Number.isFinite(nose)||t.far<nose-1000) return;
    // The shoreline is continuous. The feeder road approaches the river
    // obliquely before the riverside branch turns to follow the bank.
    for(let py=Math.max(0,sy(nose));py<TILE;py++) {
      riverBank(g,shoreline(t.far-py,c.roadRight,c.forkEnd),py,t.left+TILE,t.far-py);
    }
    if(t.near<nose) {
      const noseY=sy(nose);
      ink(g,-78,noseY,1,22,'#a3aa96');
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
          riverBank(g,shoreline(wy,right,c.forkEnd),py,t.left+TILE,wy);
          ink(g,right,py,14,1,'#929888');
        } else {
          const walk=Math.round(14+blend*5);
          ink(g,left-walk,py,walk,1,'#929888');
        }
        if(wy%45===0) {
          if(river) ink(g,right+2,py,11,1,'#7c887d');
          else ink(g,left-13,py,12,1,'#7c887d');
        }
        ink(g,left,py,right-left,1,mix('#3c484b',river?'#424d50':'#3a454a',blend));
        const width=roads[1].left-roads[0].right;
        if(!river||width>5) {ink(g,left-2,py,2,1,'#adae96');ink(g,left+2,py,1,1,'#8e998d');}
        if(river||width>5) {ink(g,right,py,2,1,'#adae96');ink(g,right-3,py,1,1,'#8e998d');}
        if(river&&width<=5) ink(g,Math.round((left+roads[0].right)*.5),py,Math.max(1,Math.round(width)),1,'#a3aa96');
        for(let i=1;i<r.lanes.length;i++) {
          const a=r.lanes[i-1],b=r.lanes[i],mid=Math.round((a.x+b.x)*.5);
          if(Math.abs(a.x-b.x)<30) continue;
          if(a.facing!==b.facing) {
            ink(g,mid-2,py,1,1,'#c0a06e'); ink(g,mid+1,py,1,1,'#c0a06e');
          } else if(wy%52===0 || wy%52>34) ink(g,mid,py,2,1,river?'#a7b2a1':'#a4a79a');
        }
      }
    }
    for(let gx=Math.floor((t.left-12)/10);gx<=Math.floor((t.left+TILE)/10);gx++) {
      for(let gy=Math.floor((t.near-10)/10);gy<=Math.ceil(t.far/10);gy++) {
        const n=hash(gx,gy),x=gx*10+n%10,y=gy*10+(n>>>8)%10;
        if(y<nose) continue;
        const r=c.roads(y),street=r.find(lane=>x>lane.left+5&&x<lane.right-4);
        const inCrossover=c.crossoverClearance(y)>=0 && x>=r[0].right-4 && x<=r[1].left+5;
        if(street || inCrossover) ink(g,x,sy(y),n%4===0?2:1,1,street?.id==='river'?'#485454':'#414e51');
        else if(x>(y>=c.freewayStart?highwayBank(c,y,r[r.length-1].right):
          shoreline(y,r[r.length-1].right,c.forkEnd))+9) {
          if(n%7===0) {
            const span=3+(n>>>5)%7;
            ink(g,x,sy(y),span,1,'#698684');
            ink(g,x+1,sy(y),2,1,'#80958d');
            if(n%2) ink(g,x+2,sy(y)+2,span-2,1,'#526f73');
          }
        } else if(n%3===0) ink(g,x,sy(y),2,1,'#73816e');
      }
    }
    const forkEnd=c.forkEnd;
    // The block between the market frontage and the levee has a single
    // fenced half-court. Repairs in the asphalt follow its original key.
    const courtY=sy(5750);
    if(courtY>-100 && courtY<TILE+20) {
      const x=-90,y=courtY;
      ink(g,x-12,y+65,14,12,'#959481');
      ink(g,x-8,y+65,1,12,'#777c72');
      ink(g,x+3,y+4,78,85,'#4a544c'); ink(g,x,y,78,85,'#74756a');
      ink(g,x+3,y+3,72,78,'#585c5b');
      ink(g,x+9,y+8,60,1,'#b1ab90'); ink(g,x+9,y+8,1,65,'#a6a58e');
      ink(g,x+68,y+8,1,65,'#aba994'); ink(g,x+9,y+72,60,1,'#aca992');
      ink(g,x+29,y+9,20,24,'#8a6658');
      for(const xx of [28,49]) ink(g,x+xx,y+9,1,25,'#c2b898');
      trace(g,x+28,y+34,x+33,y+40,'#bcb198'); ink(g,x+34,y+40,10,1,'#bcb198');
      trace(g,x+44,y+40,x+49,y+34,'#bcb198');
      ink(g,x+38,y+3,2,11,'#323d3e'); ink(g,x+31,y+10,16,2,'#c6c1a7');
      bevel(g,x+36,y+12,6,5,1,'#b97653');ink(g,x+37,y+13,4,2,'#4d5350');
      for(let p=0;p<78;p+=13) ink(g,x+p,y-1,2,5,'#4d5b55');
      ink(g,x,y,78,1,'#9aa599'); surfaceWear(g,x+60,y+51,6);
    }
    const blockY=sy(5820);
    if(blockY>-190 && blockY<TILE+20) {
      // Across from the court: a corner lunch counter, back steps and a service alley.
      const x=-375,y=blockY;
      ink(g,x-4,y-4,107,177,'#939184');
      building(g,x,y,88,67,83,'LUNCH');
      ink(g,x+7,y+48,69,6,'#994f3f');
      for(let p=0;p<68;p+=10) ink(g,x+7+p,y+48,4,5,'#c8a184');
      ink(g,x+7,y+54,69,2,'#664d4a');
      ink(g,x,y+79,97,15,'#59595b');
      ink(g,x+5,y+97,85,64,'#675854');
      ink(g,x+7,y+99,81,49,'#7e7572');
      for(let p=0;p<3;p++) {
        ink(g,x+11+p*23,y+108,15,24,'#645f60');
        ink(g,x+10+p*23,y+106,15,22,'#4b5960');
        ink(g,x+11+p*23,y+107,13,1,'#bab2a0');
        for(let k=0;k<3;k++) ink(g,x+11+p*23,y+109+k*6,13,2,'#79878a');
      }
      for(let step=0;step<4;step++) ink(g,x+64,y+158+step*2,17,1,'#a09a86');
    }
    // A tied-up skiff belongs to the boathouse landing.
    const boatY=sy(forkEnd+410)+65;
    if(boatY>-30 && boatY<TILE+20) {
      trace(g,227,boatY-11,231,boatY-4,'#b5ac8b');
      for(let row=0;row<23;row++){
        const half=Math.min(5,2+Math.floor(row/2),2+Math.floor((22-row)/2));
        ink(g,232-half,boatY-5+row,half*2+1,1,'#364e51');
        ink(g,232-half,boatY-6+row,half*2,1,'#aa7058');
        if(row>2&&row<20) ink(g,233-half,boatY-6+row,half*2-3,1,'#655e50');
      }
      for(const yy of [1,9]) ink(g,229,boatY+yy,6,2,'#b49a76');
    }
    for(let i=Math.floor((t.near-300)/290);i<=Math.ceil(t.far/290);i++) {
      const wy=i*290+hash(i,2)%130;
      if(wy<forkEnd+12||wy>=c.freewayStart-95) continue;
      const [market,river]=c.roads(wy);
      if(!river) continue;
      const marketL=Math.round(market.left), riverR=Math.round(river.right);
      tree(g,riverR+21,sy(wy),i);
      if(i%3===0) {
        // Short timber jetties run through reeds into the water.
        ink(g,riverR+24,sy(wy)+48,41,8,'#6e6857');
        for(let p=0;p<38;p+=4) ink(g,riverR+25+p,sy(wy)+47,3,7,'#9c8e71');
        ink(g,riverR+62,sy(wy)+45,2,12,'#5b6054');
      } else {
        for(let p=0;p<5;p++) {
          const xx=riverR+32+p%3*2,yy=sy(wy)+52+3*p;
          ink(g,xx,yy,1,4,'#82916c');ink(g,xx+1,yy-1,1,2,'#9d9d75');
        }
      }
      grate(g,marketL+1,sy(wy-9),5,11);
      surfaceWear(g,marketL+48,sy(wy+23),i);
    }
    if(t.near<forkEnd+600 && t.far>forkEnd+285) {
      // The boathouse sits on pilings, with a plank landing back to the riverbank.
      const y=sy(forkEnd+410);
      ink(g,176,y+29,30,9,'#827b64');
      for(let board=0;board<30;board+=4) ink(g,176+board,y+28,3,8,'#a19270');
      ink(g,196,y+39,91,21,'#6b6c5d');
      for(let board=0;board<89;board+=4) ink(g,197+board,y+41,3,14,'#988a6d');
      for(let post=0;post<4;post++) ink(g,196+post*29,y+53,2,10,'#576257');
      building(g,198,sy(forkEnd+410),82,47,76,'BOAT HOUSE');
      depot(g,-391,sy(forkEnd+476),false);
    }
    freewayPlaces(g,c,t);
    latePlaces(g,c,t);
    g.restore();
  }

  function tileWorld(g, course, tile) {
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
    ground(lotL, outerR, course.lotEnd, course.lotEnd + 3, curb);
    ground(lotL, outerR, course.lotEnd + 2, course.lotEnd + 3, curbShade);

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

    // Distribute individual verge trees with long open sightlines.
    for (let group = from(330, 320); group <= to(330, 18); group++) {
      const n = hash(group);
      const westY = group * 330 + 35 + n % 85;
      const eastY = group * 330 + 147 + (n >>> 8) % 85;
      tree(g, roadL - 36 - (n >>> 16) % 19, screen(westY), group);
      if (eastY < course.exitStart - 42 || eastY > course.roadStart + 42) {
        const x = eastY <= course.lotEnd ? roadR + 32 : roadR + 38 + n % 16;
        tree(g, x, screen(eastY), group + 19);
      }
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
      for (const {x, y, row} of course.marketBays) {
        if (y < tile.near - 27 || y > tile.far + 27) continue;
        const style = hash(row, x);
        if (style % 6 !== 0) car(g, x, screen(y), colors[hash(row + 2, x) % 6], x === 283 ? 'down' : 'up', style % 3);
      }
    }

    if (tile.near <= course.roadStart + 30 && tile.far >= course.exitStart - 85) {
      // This sign sits wholly on the verge before the mouth of the driveway.
      const signY = screen(course.gate - 62);
      ink(g, -17, signY, 2, 7, '#506154');
      ink(g, -3, signY, 2, 7, '#506154');
      ink(g,-34,signY-13,40,15,'#385653');
      ink(g,-34,signY-13,40,1,'#a6ad95');
      label(g,'EXIT',-31,signY-10,'#e3d9b5',2);
      arrow(g,1,signY-6,-.5,-.5,'#e3d9b5');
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
  function cart(g,x,y,c,angle=c.turn,broken=false) {
    const rolling=c.state==='run';
    const shimmy=rolling ? Math.sin(c.elapsed*28)*.75+Math.sin(c.elapsed*13)*.25 : .6;
    const wheelX=6, wheelY=-7;
    g.save(); g.translate(Math.round(x),Math.round(y));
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
    bevel(g,-5,-5,15,20,2,'#263336');
    ink(g,-7,-9,2,5,'#17252a');
    ink(g,-7,6,2,5,'#17252a'); ink(g,5,6,2,5,'#17252a');
    if(!broken) {
      // The swivel pin stays bolted under the front lip. The trailing tire
      // sweeps around that pin and is partly hidden by the basket drawn next.
      const swivel=rolling?.32+shimmy*.52:.24;
      g.save();g.translate(5,-8);g.rotate(-swivel);
      ink(g,0,0,2,3,'#788a82');ink(g,1,0,2,5,'#1d282b');
      ink(g,2,2,1,2,'#495454');g.restore();
    }
    ink(g,-5,8,1,5,'#718480');ink(g,5,8,1,5,'#718480');
    ink(g,-5,12,11,1,'#899994');
    if(c.spilledOrange===null && !broken) {
      bevel(g,1,8,4,5,1,'#bd763e');ink(g,2,11,2,1,'#de9b54');
    }
    if(broken) {
      // The leading corner folds inward where the caster tears out.
      for(let row=-8;row<7;row++) {
        const dent=Math.max(0,Math.ceil((-row-2)/2));
        ink(g,-6,row,12-dent,1,'#647978');
        if(row>-8&&row<5) ink(g,-5,row,10-dent,1,'#37494d');
      }
      for(let i=-4;i<=2;i+=3) trace(g,i-1,-7,i,5,'#9eada4');
      trace(g,1,-7,3,-3,'#c7c9b3'); trace(g,3,-3,5,-2,'#9aa89f');
      for(let row=-5;row<5;row+=3) trace(g,-5,row,4,row+1,'#99a69b');
      trace(g,-6,-8,1,-7,'#bdc4b1'); ink(g,4,-4,2,2,'#515957');
    } else {
      ink(g,-6,-8,12,15,'#647978'); ink(g,-5,-7,10,12,'#37494d');
      for(let i=-4;i<=4;i+=3) ink(g,i,-7,1,13,'#a7b6ab');
      for(let i=-6;i<=4;i+=3) ink(g,-5,i,11,1,'#92a49c');
      ink(g,-6,-8,12,1,'#c2c6aa');
    }
    ink(g,-7,6,14,2,'#d4ceab');
    if(c.state==='crash') {
      ink(g,-8,9,9,2,'#e5aa58'); ink(g,1,10,6,2,'#cc914e'); ink(g,6,11,2,2,'#c1a770');
    } else ink(g,-8,9,16,2,'#e5aa58');
    ink(g,-8,9,3,1,'#f1c679');
    g.restore();
  }

  function recoil(c,seconds) {
    const hit=c.impact;
    const dx=c.x-hit.x, dy=hit.y-c.distance;
    const norm=Math.hypot(dx,dy) || 1;
    const nx=dx/norm,ny=dy/norm;
    const t=Math.max(0,Math.min(1,(seconds-.075)/.78));
    const slow=1-Math.pow(1-t,2.8);
    const curb=hit.kind==='curb';
    const clipped=hit.vehicle?.phase==='pit' || hit.vehicle?.phase==='disengage';
    const travel=curb?13:clipped?27:19;
    const spin=(nx<0?-1:1)*(curb?.92:clipped?4.2:1.7)+c.turn*.3;
    return {nx,ny,dx:nx*slow*travel,dy:ny*slow*travel+3*Math.sin(t*Math.PI),
      spin:spin*slow, carJolt:-Math.sin(Math.PI*t*4)*Math.exp(-7*t)*3};
  }

  function tornCaster(g,x,y,c,t,motion) {
    const a=c.turn, baseX=x+5*Math.cos(a)+8*Math.sin(a), baseY=y+5*Math.sin(a)-8*Math.cos(a);
    const flight=Math.max(0,Math.min(1,(t-.09)/.74));
    const progress=1-(1-flight)*(1-flight);
    const side=motion.nx<0?-1:1;
    const px=baseX+(motion.nx*26+side*11)*progress;
    const floor=baseY+(motion.ny*20+8)*progress;
    const hop=flight<.62 ? Math.sin(Math.PI*flight/.62)*9 : Math.sin(Math.PI*(flight-.62)/.38)*3;
    ink(g,px-1,floor+1,4,2,'#2e3b3d');
    g.save();g.translate(Math.round(px),Math.round(floor-hop));
    g.rotate(Math.round(side*progress*13)*Math.PI/6);
    ink(g,-3,-1,3,2,'#75857f');ink(g,-3,-1,2,1,'#a1afa4');
    casterTire(g,0);g.restore();
  }

  function fragments(g,x,y,hit,seconds,motion) {
    const seed=hash(Math.round(hit.x*13),Math.round(hit.y));
    const curb=hit.kind==='curb';
    // The first few frames hold the two bodies together at the point of impact.
    if(seconds<.12) {
      const r=seconds<.075?2:4;
      ink(g,x-r,y,2*r+1,1,'#efc780'); ink(g,x,y-r,1,2*r+1,'#f8e4ad');
    }
    const t=Math.max(0,seconds-.07);
    if(!t) return;
    for(let i=0;i<(curb?13:19);i++) {
      const n=hash(seed,i),spark=i%3===0,life=.4+(n%40)/100;
      if((spark&&t>.34)||(!spark&&i%2===0&&t>life)) continue;
      const a=(n%628)/100, pace=9+((n>>>8)%16);
      const p=Math.min(1,t/life),run=1-(1-p)*(1-p);
      const dx=Math.cos(a)*pace+motion.nx*6,dy=Math.sin(a)*pace*.7+motion.ny*5;
      const groundX=x+dx*run,groundY=y+dy*run;
      const hop=p<.66 ? Math.sin(p/.66*Math.PI)*7 : Math.sin((p-.66)/.34*Math.PI)*2;
      const yy=groundY-hop;
      if(spark) {
        trace(g,groundX-dx*.085,yy-dy*.06,groundX,yy,t<.17?'#f7d591':'#d4945c');
      } else {
        if(p<.9) ink(g,groundX,groundY,2,1,'#314043');
        const shade=curb ? ['#b0ab94','#929786','#c0b495'] :
          ['#afc7bb','#7f9f9d','#bdc4ab','#946e55'];
        ink(g,groundX,yy,i%4===1?2:1,1,shade[i%shade.length]);
        if(i===1&&!curb) ink(g,groundX+1,yy+1,2,1,'#c4ac7e');
      }
    }
  }

  let lightPool;
  function airLight(g,a,left,anchor) {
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
    const x=Math.round(a.beamX-left),y=Math.round(anchor-a.beamLead);
    g.save();g.drawImage(lightPool,x-30,y-38);
    if(a.exposure>.18) {
      g.globalAlpha=.65;g.fillStyle='#e2c177';
      const marks=Math.min(12,Math.ceil(a.exposure*8));
      for(let i=0;i<marks;i++) {
        const angle=i*Math.PI/6;
        g.fillRect(x+Math.round(23*Math.sin(angle)),y-Math.round(29*Math.cos(angle)),2,2);
      }
    }
    g.restore();
  }
  let headlightPool;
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
  function draw(g,c,crashSeconds=0) {
    const width=g.canvas.width,height=g.canvas.height;
    const anchor=Math.round(height*.7);
    const left=Math.round(c.cameraX-width/2);
    const far=Math.round(c.distance)+anchor;
    g.imageSmoothingEnabled=false;
    for(let row=Math.floor((far-height)/TILE);row<=Math.floor((far-1)/TILE);row++) {
      for(let col=Math.floor(left/TILE);col<=Math.floor((left+width-1)/TILE);col++) {
        g.drawImage(staticTile(g,c,col,row),col*TILE-left,far-(row+1)*TILE);
      }
    }

    const impact=c.state==='crash'?c.impact:null;
    const motion=impact?recoil(c,crashSeconds):null;
    const broken=impact&&impact.vehicle&&crashSeconds>.09;
    function coast(v) {
      if(!impact) return 0;
      return v===impact.vehicle ? .34*(1-Math.exp(-4*Math.max(0,crashSeconds-.06))) : Math.min(2,crashSeconds)*.55;
    }
    // At dusk the paired lamps pick out lane paint ahead of each vehicle.
    // Cast onto the ground before drawing any vehicle or its shadow.
    const lamps=eased((c.distance-c.freewayStart)/4700);
    if(lamps>0) {
      for(const v of [...c.traffic,c.patrol,c.backup]) {
        if(!v || v.phase==='parked') continue;
        const slide=coast(v);
        const x=v.x-left+(v.vx||0)*slide,y=far-v.y-(v.vy||v.speed||0)*slide;
        if(x>=-55 && x<=width+55 && y>=-60 && y<=height+60) headlights(g,v,x,y,lamps);
      }
    }
    if(motion&&crashSeconds>.10) {
      const x=c.x-left, y=anchor+6;
      trace(g,x,y,x+motion.dx*.86,y+motion.dy*.86,'#303a3d');
      trace(g,x+1,y,x+motion.dx*.45+1,y+motion.dy*.45,'#6e736b');
    }
    function actor(v,index) {
      const x=v.x-left,y=far-Math.round(v.y);
      if(x<-28||x>width+28||y<-30||y>height+30) return;
      const angle=v.angle||0, face=v.facing||'up';
      const struck=impact&&v===impact.vehicle;
      let damage=null;
      if(struck && crashSeconds>.045) {
        const a=angle+(face==='down'?Math.PI:0),dx=impact.x-v.x,dy=v.y-impact.y;
        damage={x:Math.round(Math.max(-9,Math.min(9,dx*Math.cos(a)+dy*Math.sin(a)))),
          y:Math.round(Math.max(-20,Math.min(20,dy*Math.cos(a)-dx*Math.sin(a))))};
      }
      const jolt=struck?motion.carJolt:0;
      // Traffic coasts during the impact beat. The struck vehicle brakes.
      const slide=coast(v);
      const signal=v.turnSignal&&Math.floor((c.elapsed+crashSeconds)*3)%2===0?(v.turnSignal==='left'?-1:1):0;
      car(g,x+(struck?motion.nx*jolt:0)+(v.vx||0)*slide,y+(struck?motion.ny*jolt:0)-(v.vy||v.speed||0)*slide,
        v.color,face,v.model??(index%3),angle,damage,signal,v.unit?v:null,c.elapsed+crashSeconds);
    }
    if(c.distance<c.lotEnd+height) {
      c.parked.forEach(actor);
      if(c.obstacles) c.obstacles.forEach(actor);
      if(c.lotTraffic) c.lotTraffic.forEach(actor);
    }
    c.traffic.forEach(actor);
    if(c.patrol) actor(c.patrol,0);
    if(c.backup) actor(c.backup,1);
    // The loose orange rolls out on the turn. Its shadow stays on the asphalt.
    const fruit=c.spilledOrange;
    if(fruit && c.distance<height+160) {
      const age=c.elapsed-fruit.time,roll=1-Math.exp(-age*2.6);
      const x=fruit.x-left+fruit.vx*.8*roll,y=far-fruit.y-27*roll;
      const lift=age<.34?5*Math.sin(Math.PI*age/.34):age<.54?2*Math.sin(Math.PI*(age-.34)/.2):0;
      ink(g,x,y+2,4,1,'#2e3938');
      bevel(g,x-1,y-lift-2,4,4,1,'#bc733c');ink(g,x,y-lift-2,2,1,'#e3aa61');
    }
    cart(g,c.x-left+(motion?motion.dx:0),anchor+(motion?motion.dy:0),c,
      c.turn+(motion?motion.spin:0),broken);
    if(impact) fragments(g,impact.x-left,far-impact.y,impact,crashSeconds,motion);
    if(broken) tornCaster(g,c.x-left,anchor,c,crashSeconds,motion);
    if(c.air) airLight(g,c.air,left,anchor);
    // The sign is mounted over the two approach lanes; traffic passes underneath.
    const signY=far-(c.forkStart-175), sx=-142-left;
    if(signY>=-18 && signY<height+36) {
      ink(g,sx+110,signY-1,3,12,'#84948b');
      ink(g,sx,signY,112,2,'#7d8c82');
      for(const [offset,dest] of [[0,'MILLHAVEN'],[53,'PORT ALDER']]) {
        const x=sx+offset;
        ink(g,x,signY-21,51,20,'#bac6b2');ink(g,x+1,signY-20,49,18,'#335947');
        if(offset===0) {
          bevel(g,x+3,signY-19,12,8,2,'#d9dfce');label(g,'26',x+5,signY-18,'#344339');
          label(g,'NORTH',x+18,signY-17,'#e1e6d7');
        } else {
          ink(g,x+21,signY-30,30,10,'#bac6b2');ink(g,x+22,signY-29,28,8,'#335947');
          label(g,'EXIT 4',x+24,signY-27,'#edf0df');
        }
        label(g,dest,x+4,signY-9,'#f1ecd8');
        arrow(g,x+44,signY-15,offset?.55:0,-.6,'#ede7d3');
      }
    }
    // Progressive late light warms the district; river air cools the open bank.
    const twilight=Math.min(1,Math.max(0,(c.distance-(c.forkStart||3600))/6500));
    const freewayDusk=Number.isFinite(c.freewayStart)?eased((c.distance-c.freewayStart)/6200):0;
    if(twilight>0&&c.route) {
      g.save(); g.globalAlpha=twilight*.075*(1-freewayDusk);
      ink(g,0,0,width,height,c.route==='river'?'#9db4bd':'#d1a076');
      if(freewayDusk>0) {
        g.globalAlpha=freewayDusk*.105;
        ink(g,0,0,width,height,'#495879');
      }
      g.restore();
    }
  }
  return {draw};
})();
