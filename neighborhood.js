// Low buildings share their ground plan with the collision and pedestrian maps.
// Paint the surfaces once; the same projection as the towers changes the view
// of each wall, canopy and roof fitting as the cart passes.
const Neighborhood=(()=>{
  'use strict';
  const models=new WeakMap(),roofs=new WeakMap();
  const hash=(n,k=0)=>{
    n=Math.imul(n^Math.imul(k,0x9e3779b9),0x45d9f3b);
    n=Math.imul(n^(n>>>16),0x45d9f3b);
    return (n^(n>>>16))>>>0;
  };
  const floor=Math.floor;
  function ink(g,x,y,w,h,tint){
    if(w<=0||h<=0)return;
    g.fillStyle=tint;
    g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function canvas(w,h){
    const b=document.createElement('canvas');b.width=w;b.height=h;return b;
  }
  // Stucco, dark brick, glazed tile, limestone, and painted steel.
  const walls=[
    ['#8e7c6d','#70625d','#b19b82','#554f50'],
    ['#795952','#644949','#986959','#494349'],
    ['#627577','#505d64','#81918a','#394452'],
    ['#8a8479','#726b63','#a49a88','#494c52'],
    ['#595c66','#4a4e59','#747980','#414551']
  ];
  const fabrics=[
    ['#385454','#587672','#91a399'],['#76443f','#a35a48','#ca8763'],
    ['#8b6847','#ba9160','#d4b684'],['#384954','#536575','#778892'],
    ['#643f47','#8c5454','#bc7c64']
  ];
  function frontage(p,c){
    if(p.edgeSite)return true;
    return (p.depth===0 || p.near>=c.coreStart && p.depth===1) &&
      p.rise<=.15 && p.near>=c.cityStart && p.near<c.desertStart;
  }
  // Plan both sides together in road order. Starting in the middle of the
  // district or looking farther ahead on a phone must leave the same skyline.
  function roofType(p,c){
    if(!roofs.has(p)){
      const blocks=[...c.cityParcels(c.oldQuarterStart,c.desertStart)]
        .filter(b=>!b.depth && frontage(b,c)).sort((a,b)=>a.near-b.near || a.side-b.side);
      const recent=[];
      for(const b of blocks){
        const pool=b.freight || b.near>=c.freightStart && b.near<c.coreStart?[1,2,4,5,7,8]:[0,1,2,3,4,5,6,7,8];
        const picks=pool.filter(k=>!recent.includes(k));
        const kind=picks[hash(b.seed^b.near,c.seed)%picks.length];
        roofs.set(b,kind);
        recent.push(kind);
        if(recent.length>4)recent.shift();
      }
    }
    return roofs.get(p)??8;
  }
  function plan(p,c){
    const f=p.near-c.cityStart,n=hash(p.seed,c.seed),h=p.far-p.near;
    const mill=p.freight || p.near>=c.freightStart && p.near<c.coreStart;
    const block=mill?4:n%5;
    const arrival=!p.edgeSite && p.near<c.oldQuarterStart;
    const brick=arrival?block===1:mill?(n&8)===0:block!==3;
    const shade=arrival?walls[block]:mill?walls[[4,2,1,4,3][(n>>>12)%5]]:walls[[0,1,1,3,4][block]];
    const height=mill?37+(n>>>15)%19:38+floor(Math.min(1,f/2200)*13)+(n>>>11)%31;
    let entry=Math.round((.32+(n>>>5)%33*.01)*h);
    if(p.freight && !p.depth){
      const posts=c.streetFixtures(p.near-14,p.far+14).filter(a=>a.side===-p.side);
      // Place a shutter between light poles, clear of the curved apron.
      if(posts.some(a=>Math.abs(a.y-3-(p.far-entry))<24)){
        const clear=[21,h-21].find(y=>!posts.some(a=>Math.abs(a.y-3-(p.far-y))<24));
        if(clear!=null)entry=clear;
      }
    }
    const store=!mill && !p.depth;
    const awning=arrival?((n>>>12)%3===0?0:block===3?11:Math.min(23,floor(h*.26))):
      store && h>59 && (n>>>8)%4===0?11+(n>>>4)%5:0;
    const escape=!arrival && store && !awning && h>=78 && height>=55 && (n>>>14)%3===0;
    const roof=arrival?(n>>>23)%6:p.depth?[2,4,8,5,1,7][n%6]:roofType(p,c);
    const loading=mill && (!p.freight || (n>>>14)%4!==0);
    return {n,h,shade,height,entry,brick,awning,roof,mill,arrival,escape,loading,
      lit:(n>>>5)%(mill?4:3)===0};
  }
  // The later districts have taller masonry piers and long unlit party
  // walls. Light is shared by a suite of windows rather than random panes.
  function avenueFace(g,length,a,side,corner){
    const {height:z,n,mill,entry,brick,lit}=a;
    const [base,grout,trim,foot]=a.shade;
    ink(g,0,0,length,z,base);
    if(brick){
      for(let y=2;y<z;y+=3){
        ink(g,0,y,length,1,grout);
        for(let x=y%2*4;x<length;x+=9){
          const b=hash(n+x,y);
          ink(g,x,y+1,1,2,grout);
          if(b%5===0)ink(g,x+1,y+1,8,2,b&8?'#ada39332':'#302b3236');
        }
      }
    }else{
      const step=mill?4:19;
      for(let x=3;x<length;x+=step){
        ink(g,x,1,1,z-3,grout);ink(g,x+1,1,1,z-3,'#c0bca620');
      }
      for(let y=17;y<z;y+=14)ink(g,0,y,length,1,grout);
    }
    // Water darkens the mortar just below coping stones and downpipes.
    for(let x=3;x<length;x+=7){
      const k=hash(n,x);
      ink(g,x,z-4-k%9,2+k%4,k%9+2,'#1b27302b');
    }
    ink(g,0,0,length,4,foot);ink(g,0,z-4,length,3,grout);
    ink(g,0,z-2,length,2,trim);
    const count=Math.max(2,Math.round((length-6)/(mill?22:16)));
    const bay=(length-6)/count;
    const entryHalf=a.loading?14:9;
    for(let i=0;i<count;i++){
      const x=3+Math.round(i*bay),w=Math.round((i+1)*bay)+2-x;
      const open=side && (x+w<=entry-entryHalf || x>=entry+entryHalf);
      if(open && !mill){
        ink(g,x+1,1,w-1,15,'#28333f');
        const glow=lit && Math.abs(x-entry)<39;
        ink(g,x+2,4,w-3,10,glow?'#9d8064':'#3e505d');
        ink(g,x+2,4,w-3,3,glow?'#665850':'#303b48');
        ink(g,x+2,13,w-3,1,glow?'#d7bf90':'#656d6e');
        ink(g,x+floor(w*.56),4,1,10,'#29323b');
      }
      if(!side && !corner && (mill || i<2 || i>count-3))continue;
      for(let y=21;y+9<=z-4;y+=14){
        const suite=hash(n+floor(i/2),y),bright=(side||corner) && suite%(mill?8:5)===0;
        const pane=mill?w-2:Math.min(w-4,8+n%3),u=x+floor((w-pane)/2);
        const ph=mill?6:9;
        ink(g,u-1,y-1,pane+2,1,trim);
        ink(g,u,y,pane,ph,'#2b323e');
        ink(g,u+1,y+1,pane-2,ph-2,bright?(suite&8?'#ac9776':'#adb2a0'):
          (suite&4?'#435766':'#394956'));
        ink(g,u+1,y+ph-3,pane-2,1,bright?'#756b61':'#62717a');
        if(!mill && suite%3===0)ink(g,u+1,y+5,pane-2,3,'#777372');
        for(let j=4;j<pane-1;j+=5)ink(g,u+j,y+1,1,ph-2,'#343e47');
      }
    }
    if(side){
      const door=entry-entryHalf;
      ink(g,door,0,entryHalf*2,18,'#2d343c');
      if(a.loading || !mill && !lit && n%3===0){
        for(let j=1;j<17;j+=2){
          ink(g,door+2,j,entryHalf*2-4,1,'#707779');
          ink(g,door+2,j+1,entryHalf*2-4,1,'#505961');
        }
        if(mill)for(let j=-10;j<=6;j+=5)
          ink(g,entry+j,12,4,2,lit?'#b09572':'#3a4752');
      }else{
        ink(g,door+2,1,14,14,lit?'#c29a6b':'#4a5c68');
        ink(g,door+3,2,11,3,lit?'#7b6857':'#3b4750');
        ink(g,entry-1,0,2,14,'#303b43');
        ink(g,door+1,11,16,1,'#353c45');
      }
      ink(g,door,18,entryHalf*2,1,trim);
      if(lit)ink(g,entry-4,18,8,1,'#ffe0ac');
    }
    ink(g,1,1,2,z-4,'#383e44');ink(g,3,1,1,z-4,'#88887f');
    if(!corner)ink(g,0,0,length,z,side?'#11223336':'#09182663');
  }
  function face(g,length,a,side,corner=false){
    if(!a.arrival)return avenueFace(g,length,a,side,corner);
    const {height:z,entry,n,mill,brick}=a;
    const [base,grout,trim,foot]=a.shade;
    ink(g,0,0,length,z,base);
    if(brick){
      for(let row=0;row<z/3;row++){
        ink(g,0,row*3,length,1,grout);
        for(let x=(row%2)*5;x<length;x+=10){
          ink(g,x,row*3,1,3,grout);
          if(hash(n+x,row)%5===0)ink(g,x+1,row*3+1,9,2,'#ffffff0d');
        }
      }
    }else{
      for(let k=13;k<z;k+=14)ink(g,0,k,length,1,grout);
      for(let x=7;x<length;x+=22)ink(g,x,0,1,z,grout);
    }
    ink(g,0,0,length,3,foot);
    ink(g,0,18,length,2,grout);ink(g,0,20,length,2,trim);
    ink(g,0,z-5,length,1,foot);ink(g,0,z-3,length,3,trim);
    const count=Math.max(2,Math.round(length/(mill?30:20))),bay=(length-8)/count;
    for(let i=0;i<count;i++){
      const x=Math.round(i*bay+4),w=Math.round(bay)-3,b=hash(n,i);
      const door=side && i===Math.min(count-1,floor((entry-4)/bay));
      const shut=(mill && (door || !a.workshop || (n&8)===0)) || (!door && b%6===0);
      ink(g,x,door?0:3,w,door?17:14,'#333b45');
      if(shut){
        for(let j=3;j<16;j+=2)ink(g,x+1,j,w-2,2,j%4===1?'#646971':'#555963');
        ink(g,x+w/2-2,5,4,2,'#393e46');
      }else{
        const glow=b%4===1?'#889895':b%3?'#d2a475':'#a47f65';
        ink(g,x+1,4,w-2,11,glow);
        if(!door){
          ink(g,x+1,4,w-2,3,'#635a59');ink(g,x+3,7,4,3,'#605659');
          ink(g,x+w-6,6,3,5,'#7f6c5d');
        }else ink(g,x+1,1,w-2,3,'#8a8172');
        ink(g,x+1,11,w-2,1,'#464652');
        ink(g,x+floor(w/2),door?1:3,1,12,'#3a4451');
        ink(g,x+2,14,w-4,1,'#eed3a2');
      }
      for(let y=24;y+10<=z-4;y+=14){
        const c=hash(b,y);
        for(let j=0;j<(mill?2:1);j++){
          const u=x+floor(w*(mill?(j?.74:.26):.5))-5;
          ink(g,u-1,y-1,12,2,trim);ink(g,u,y,10,10,foot);
          ink(g,u+1,y+1,8,7,c%5>=3?(c%2?'#d2aa79':'#b78365'):'#475864');
          ink(g,u+5,y+1,1,7,'#475155');ink(g,u+1,y+6,8,1,'#625c5b');
          if(c%7===0)ink(g,u+1,y+5,8,3,'#a59680');
        }
      }
    }
    if(!corner)ink(g,0,0,length,z,side?'#121d3234':'#121d322c');
  }
  // This wall runs back from the avenue along an actual sidewalk. Draw
  // from the corner pier inward, with the bottom of the facade at y=0.
  function streetBays(w,a){
    const {n,mill}=a;
    const bays=Math.max(3,Math.round((w-8)/(mill?28:20))),span=(w-8)/bays;
    const shop=mill?0:Math.min(bays,2+(n>>>8)%4);
    const door=mill?1+n%(bays-2):shop-1;
    const lit=a.lit || a.arrival && (n&2);
    return {bays,span,shop,door,lit};
  }
  function crossFront(g,w,a,p){
    if(p.side<0)g.transform(-1,0,0,1,w,0);
    face(g,w,a,false,true);
    const {n,mill,height:z}=a,[base,grout,trim,foot]=a.shade;
    const {bays,span,shop,door,lit}=streetBays(w,a);
    const pane=lit?(n&8?'#b08a63':'#949783'):'#475863';
    ink(g,0,0,w,18,base);
    ink(g,0,0,w,4,foot);
    ink(g,0,16,w,2,grout);
    ink(g,0,18,w,1,trim);
    for(let i=0;i<bays;i++){
      const x=Math.round(4+i*span),r=Math.round(4+(i+1)*span),b=r-x;
      ink(g,x-2,1,2,17,grout);
      ink(g,x-1,1,1,17,trim);
      if(i===door){
        // Recessed pair of glazed doors, or a steel personnel entrance.
        const u=x+floor((b-14)/2);
        ink(g,u-1,0,15,16,'#242e38');
        ink(g,u+1,1,11,12,mill?'#596266':pane);
        ink(g,u+1,1,11,3,'#354046');
        if(mill){
          ink(g,u+4,7,5,5,'#2a3641');ink(g,u+5,8,3,3,'#788782');
        }else{
          ink(g,u+1,11,11,2,'#27384372');
          ink(g,u+6,1,1,13,'#2b3941');
          ink(g,u+8,6,1,3,'#b8ab92');
        }
        ink(g,u+4,6,1,3,'#b8ab92');
        ink(g,u,0,13,1,'#9b978c');
        ink(g,u+2,15,9,1,lit?'#e6c592':'#687071');
      }else if(i<shop){
        // Mullions wrap the corner. The transom carries reflected sky,
        // while the darker lower panes sit behind a continuous stone sill.
        ink(g,x,2,b-3,14,'#28343d');
        ink(g,x+1,4,b-5,11,pane);
        ink(g,x+1,4,b-5,3,'#19293770');
        ink(g,x+2,7,2+n%3,4,'#2e3c4448');
        ink(g,x+1,12,b-5,1,'#33404b');
        ink(g,x+1,13,b-5,2,lit?'#d4b888':'#657985');
        ink(g,x+floor((b-3)/2),3,1,12,'#31404c');
        ink(g,x,2,b-3,1,trim);
      }else{
        // High factory windows leave a solid wall at pavement level.
        const h=mill?6:9,y=15-h;
        ink(g,x+1,y-1,b-5,1,trim);
        ink(g,x+1,y,b-5,h,'#293543');
        ink(g,x+2,y+1,b-7,h-2,lit && i===door+1?pane:'#495e69');
        for(let u=6;u<b-5;u+=5)ink(g,x+u,y,1,h,'#323f48');
        ink(g,x+2,3,b-7,1,grout);
      }
    }
    // Drain stack at the alley end, with saddles aligned to floor slabs.
    ink(g,w-4,1,4,z-3,'#333d46');ink(g,w-3,2,1,z-5,'#878883');
    for(let y=7;y<z-3;y+=14)ink(g,w-5,y,5,1,foot);
    ink(g,0,0,w,z,p.corner==='south'?'#0c1d3240':'#0c1d325e');
  }
  // Real door centres carry through to the threshold, pool of light,
  // and wet edging on the paving. Draw after the corner slabs.
  function returns(g,c,t){
    for(const p of c.cityParcels(t.near-32,t.far+32)){
      if(!p.corner || p.left>t.left+220 || p.right<t.left-28 || !frontage(p,c))continue;
      const top=p.corner==='south',y=t.far-(top?p.near:p.far);
      if(y< -30 || y>222)continue;
      const a=plan(p,c),w=p.right-p.left;
      const {span,door,lit,shop}=streetBays(w,a);
      const u=Math.round(4+(door+.5)*span);
      g.save();g.translate(p.side>0?p.left:p.right,y);g.scale(p.side,top?1:-1);
      ink(g,0,0,w,3,'#1d273467');ink(g,0,3,w,2,'#202a343a');
      ink(g,u-8,0,16,4,'#99958a');ink(g,u-7,0,14,3,'#4d5053');
      ink(g,u-5,3,10,1,'#b7b0a0');
      if(lit){
        const glass=a.n&8?'#f7c783':'#e7dfaf';
        const pool=g.createRadialGradient(u,0,0,u,1,22);
        pool.addColorStop(0,glass+'8a');pool.addColorStop(.48,glass+'40');pool.addColorStop(1,glass+'00');
        ink(g,u-22,0,44,23,pool);
        for(let i=0;i<shop-1;i++){
          const x=Math.round(6+i*span);
          for(let j=0;j<8;j++)ink(g,x-j,1+j*2,span-7+j*2,2,glass+['45','37','30','26','1a','13','0c','05'][j]);
        }
      }
      g.restore();
    }
  }
  function model(p,c,split){
    if(models.has(p))return models.get(p);
    const a=plan(p,c),w=p.right-p.left,{h,height:z,n,roof:kind}=a;
    const side=canvas(z,h),end=canvas(w,z),back=canvas(w,z);
    const sg=side.getContext('2d');sg.transform(0,1,1,0,0,0);face(sg,h,a,true);
    for(const [wall,normal] of [[end,'south'],[back,'north']]){
      const g=wall.getContext('2d');
      if(p.corner===normal)crossFront(g,w,a,p);
      else face(g,w,a,false);
    }
    const roof=canvas(w,h),r=roof.getContext('2d'),fittings=[];
    // Work from the street inward, even on the opposite side.
    const rect=(x,y,dx,dy,color)=>ink(r,p.side>0?x:w-x-dx,y,dx,dy,color);
    function lift(x,y,dx,dy,rise,housing){
      fittings.push({x:p.side>0?x:w-x-dx,y,w:dx,h:dy,rise,housing});
      rect(x+3,y+4,dx,dy,'#1c283776');
    }
    const deck=a.arrival?['#555359','#4c5058','#47565b','#524d54','#454954','#4f5153'][kind]:
      ['#555359','#4c5058','#47565b','#665d57',n&128?'#5c6666':'#71635e',
      '#4f5153','#575860','#454954',n&16?'#666667':'#505557'][kind];
    rect(0,0,w,h,'#2f3742');rect(1,1,w-2,h-2,a.shade[2]);rect(3,3,w-6,h-6,deck);
    rect(3,3,w-6,2,'#2b374170');rect(3,5,2,h-8,'#28323b80');
    for(let x=6;x<w-7;x+=6)for(let y=6;y<h-7;y+=5){
      const k=hash(n+x,y);
      if(k%3!==0)rect(x+k%4,y+(k>>>5)%3,1+(k>>>8)%3,1,k%2?'#a291851f':'#1e2b371c');
    }
    if(a.arrival){
      for(let x=11;x<w-5;x+=kind===4?7:19){
        rect(x,5,1,h-9,'#19243344');
        if(kind===4)rect(x+1,5,1,h-9,'#82868138');
      }
    }else{
      // Patched flashing, shadows and stains follow the low parapet.
      rect(1,1,w-2,2,'#27323b4a');rect(1,2,2,h-4,'#2f343d49');
      for(let i=0;i<8;i++){
        const k=hash(n+52,i),y=5+k%(h-17);
        rect(4,y,2+(k>>>5)%6,5+k%7,'#202a361e');
        rect(1,y,1,2,'#222d394c');
        rect(6+k%(w-24),h-7,k%12+3,4,'#25334624');
      }
      if(kind!==3 && kind!==4)for(let x=11+n%10;x<w-5;x+=17+(n>>>11)%12)
        rect(x,5,1,h-9,'#19243344');
    }
    // A narrow maintenance way from the roof hatch to the parapet.
    const ty=h-23;
    if(a.arrival?[0,1,3].includes(kind):(kind===0 || kind===1) && h>=74){
      const sx=w-39;
      rect(sx-15,ty+2,14,8,'#646363');
      lift(sx,ty,24,13,9,'stair');
      rect(sx,ty,24,13,'#383f48');rect(sx+1,ty+1,22,10,'#746f6b');
      rect(sx+2,ty+2,20,1,'#a29a88');rect(sx+6,ty+3,2,8,'#6a6663');
      rect(sx+3,ty+11,8,2,'#5b5d60');
    }
    if(kind===0 || a.arrival && kind===3){
      // Recessed shared terrace, cedar boards and raised planting troughs.
      const th=Math.min(h-17,a.arrival?(kind===3?45+(n>>>7)%30:79):49+(n>>>7)%42);
      const tw=Math.min(w-52,a.arrival?(kind===3?34:56):40+(n>>>5)%20);
      rect(8,8,tw,th,'#353c46');rect(9,9,tw-2,th-2,'#79665b');
      for(let y=10;y<7+th;y+=3)rect(9,y,tw-2,1,'#625451');
      for(let y=11;y<4+th;y+=9)rect(14+hash(n,y)%(tw-11),y-1,1,8,'#584f4e');
      for(let y=12;y<th;y+=19){
        const length=Math.min(th+4-y,14);
        if(length<6)break;
        lift(11,y,8,length,3,'brick');
        rect(11,y,8,length,'#b58a67');rect(12,y+1,6,length-2,'#4d544c');
        for(let i=1;i<length-2;i+=2){
          const u=hash(y+i,n),x=12+u%3;
          rect(x,y+i,4,3,'#355354');rect(x+1,y+i,3,2,'#618069');
          if(u%2)rect(x,y+i,2,1,'#95a26e');
          if(u%7===0)rect(x+2,y+i+1,1,1,'#d49d6f');
        }
      }
      if(tw>=37 && th>=32){
        const bx=tw-14,by=15;
        for(const k of [0,12]){
          lift(bx+k,by+1,4,10,3,'brick');
          rect(bx+k,by+1,4,10,'#503f3e');rect(bx+k+1,by+2,2,8,'#c1a17c');
        }
        lift(bx+5,by,6,12,5,'brick');rect(bx+5,by,6,12,'#d1ab7d');rect(bx+6,by+1,4,10,'#aa7c5a');
      }
    }else if(kind===3){
      // Limestone pavers with an L-shaped hedge sheltering a bench.
      const length=Math.min(56,w-29),depth=Math.min(58,h-18),y=n&128?9:h-depth-9;
      rect(9,y,length,depth,'#504f52');
      for(let i=1;i<length;i+=7)for(let j=1;j<depth;j+=7)
        rect(9+i,y+j,Math.min(6,length-i),Math.min(6,depth-j),hash(n+i,j)%4?'#857970':'#928373');
      for(const [x,v,dx,dy] of [[12,y+3,length-7,7],[12,y+11,7,depth-14]]){
        lift(x,v,dx,dy,5,'brick');
        rect(x,v,dx,dy,'#564842');
        rect(x,v,dx,1,'#bd9671');
        rect(x+1,v+1,dx-2,dy-2,'#354948');
        for(let i=1;i<dx-3;i+=3)for(let j=1;j<dy-3;j+=3){
          const leaf=hash(n+i,j);
          rect(x+i,v+j,3,3,leaf%2?'#516958':'#42605a');
          rect(x+i,v+j,2,1,leaf%3?'#778464':'#8d996a');
        }
      }
      const bx=9+length-27;
      lift(bx,y+14,20,6,3,'brick');
      rect(bx,y+14,20,6,'#5e4941');
      for(let i=0;i<3;i++)rect(bx+1,y+14+i*2,18,1,i?'#a87857':'#d4a678');
    }else if(kind===2 || a.arrival && kind===4){
      // Rows of inward facing factory rooflights.
      const length=Math.min(w-42,20+8*((n>>>4)%6)),start=a.arrival?(kind===4?12:19):13+n%12;
      const stride=kind===2?26+(n>>>13)%18:37+(n>>>13)%24;
      for(let y=11+n%9;y<h-20;y+=stride){
        lift(start,y,length,12,4,'glass');
        rect(start,y,length,12,'#353f4c');
        for(let x=start+2;x<start+length-6;x+=8){
          rect(x,y+1,7,10,'#657d81');rect(x,y+2,7,5,'#496371');
          rect(x,y+1,7,1,'#97a599');rect(x,y+8,7,2,'#7e9391');
          if(hash(x+y,n)%3===0)rect(x,y+3,7,2,'#8e8b7a');
        }
      }
    }else if(kind===4){
      // Two zinc slopes drain away from a raised standing seam. Low
      // dormers face the street, with lead flashing on their uphill edge.
      const ridge=floor(w*.44),spacing=6+(n>>>8)%4;
      rect(ridge,5,w-ridge-4,h-9,'#202c3840');
      for(let y=7;y<h-6;y+=spacing){
        rect(5,y,w-10,1,'#2629375e');
        rect(5,y+1,ridge-5,1,'#d1c5a648');
        rect(ridge+1,y+1,w-ridge-6,1,'#c3ba9e2c');
      }
      lift(ridge-1,6,3,h-14,3,'metal');rect(ridge-1,6,3,h-14,'#484b50');
      rect(ridge-1,6,2,h-14,'#9b9989');
      for(let y=10+(n>>>6)%9;y<h-20;y+=31+n%17){
        const x=11+n%5;
        rect(x-2,y-2,21,17,'#485056');
        lift(x,y,18,12,6,'metal');rect(x,y,18,12,'#787b74');
        rect(x,y,18,1,'#aaa390');rect(x+1,y+1,5,10,'#344953');
        rect(x+2,y+2,3,8,'#6f8685');rect(x+1,y+6,5,1,'#3c545b');
        rect(x+6,y+1,1,10,'#b5b299');rect(x+7,y+6,11,1,'#606869');
      }
    }else if(kind===5){
      // Some older buildings keep the original roof tank. Others have only
      // an access hatch and the sealed bases of former chimney stacks.
      const x=14+(n>>>6)%14,y=10+(n>>>18)%Math.min(32,h-36);
      if(!a.mill && n%3!==0){
        lift(x,y,22,22,27,'tank');
        rect(x+8,y+11,6,14,'#41484b');
        rect(x+9,y+11,2,14,'#7c7e76');
      }else{
        lift(x,y,21,15,3,'metal');
        rect(x,y,21,15,'#7e8080');rect(x+1,y+1,19,13,'#595d61');
        rect(x+2,y+2,17,10,'#686d6d');rect(x+15,y+6,4,2,'#343e48');
      }
      for(let i=0;i<3;i++){
        const px=w-29,py=7+i*11;
        lift(px,py,10,7,4,'brick');rect(px,py,10,7,'#847067');
        rect(px+1,py+1,8,5,'#5f5e5e');rect(px+1,py+1,7,2,'#44494e');
      }
    }else if(kind===6){
      const x=10+n%12,dx=26+((n>>>7)%3)*6,dy=Math.min(25+10*((n>>>12)%5),h-20);
      const y=10+(n>>>3)%(h-dy-19);
      rect(x+6,y+7,dx,dy,'#15203252');
      lift(x,y,dx,dy,4,'glass');rect(x,y,dx,dy,'#a29e8c');
      rect(x+1,y+1,dx-2,dy-2,'#394755');
      a.atrium={x,y,dx,dy};
    }else if(kind===7){
      // Paired panel banks with an open grating between them for access.
      const cols=3+(n>>>8)%3,rows=Math.min(3,floor((h-23)/22));
      const y=floor((h-rows*22-7)/2),x=10+n%8,dx=cols*11;
      for(let side=0;side<2;side++){
        const v=y+side*(rows*11+7);
        lift(x,v,dx,rows*11,3,'metal');rect(x,v,dx,rows*11,'#858986');
        for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
          const u=x+i*11,t=v+j*11;
          rect(u,t,10,10,'#293d54');
          for(let k=1;k<10;k+=2)rect(u+1,t+k,8,1,'#38526b');
          rect(u,t+4,10,1,'#52647a');rect(u+4,t,1,10,'#52647a');
          if((i+j+side)%4===0)rect(u+1,t+1,8,3,'#bacbd02d');
        }
      }
      const v=y+rows*11+1;
      lift(x-2,v,dx+10,5,2,'metal');rect(x-2,v,dx+10,5,'#949384');
      for(let i=-1;i<dx+7;i+=2)rect(x+i,v+1,1,3,'#4f555a');
    }else if(kind===8){
      // Quiet stretches of membrane, a few repairs and two drain baskets.
      for(let i=0;i<2+n%4;i++){
        const k=hash(n,i),x=8+k%(w-33),y=8+(k>>>11)%(h-26);
        rect(x,y,8+k%11,5+k%6,k%3?'#1f263127':'#938d883d');
      }
      for(const y of [8,h-13]){
        rect(8,y,5,5,'#888782');rect(9,y+1,3,3,'#323e48');rect(10,y+1,1,3,'#535a5e');
      }
    }else{
      const cx=14+n%12;
      for(const [x,y] of [[cx,11],[cx+18,11]]){
        lift(x,y,14,16,5,'metal');rect(x,y,14,16,'#767a79');rect(x+1,y+1,12,13,'#353e48');
        for(let u=2;u<13;u+=2)rect(x+u,y+2,1,11,'#58646a');
        rect(x+1,y,11,1,'#929486');
        rect(x+4,y+16,5,10,'#6d7778');rect(x+4,y+20,5,1,'#454e55');
      }
      rect(cx+4,36,23,4,'#727a7a');
    }
    if(!a.arrival){
      rect(1,1,w-2,h-2,a.mill?'#12242e2f':'#1d2b3828');
      rect(3,h-4,w-7,1,'#8b867c3c');
    }
    split(roof,fittings,true);
    const model=[{inset:0,low:0,high:z,side,end,back,roof,fittings,shop:a}];
    models.set(p,model);
    return model;
  }
  function atrium(g,p,tier,project){
    const {x,y,dx,dy}=tier.shop.atrium;
    const edge=p.side>0?p.left:p.right;
    const q=(u,v,z)=>project(edge+(x+u)*p.side,p.far-y-v,tier.high+4+z);
    const a=q(1,1,0),b=q(dx-1,dy-1,0);
    if(Math.min(a[0],b[0])>g.canvas.width+8 || Math.max(a[0],b[0])<-8 ||
      a[1]>g.canvas.height+8 || b[1]<-8)return;
    const plane=(pts,color)=>{
      g.beginPath();g.moveTo(...pts[0]);
      for(let i=1;i<pts.length;i++)g.lineTo(...pts[i]);
      g.closePath();g.fillStyle=color;g.fill();
    };
    const line=([u,v],[x,y],color)=>{
      const steps=Math.max(1,Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v))));
      for(let i=0;i<=steps;i++)ink(g,u+(x-u)*i/steps,v+(y-v)*i/steps,1,1,color);
    };
    // A continuous pitched skylight. The gable and each pane share the
    // same projected ridge, so the two slopes change as the camera passes.
    const peak=v=>q(dx/2,v,8);
    for(const v of [1,dy-1])plane([q(1,v,0),peak(v),q(dx-1,v,0)],'#39434c');
    for(const u of [1,dx-1]){
      const near=u===1,base=v=>q(u,v,0),mid=v=>q((u+dx/2)/2,v,4);
      plane([base(1),peak(1),peak(dy-1),base(dy-1)],near?'#698483':'#405563');
      plane([mid(1),peak(1),peak(dy-1),mid(dy-1)],near?'#7f9691':'#4b6370');
      line(mid(1),mid(dy-1),'#3d515c');
      const panes=Math.round(dy/8);
      for(let i=0;i<=panes;i++){
        const v=1+(dy-2)*i/panes;
        if(i && near)line(base(v-1),peak(v-1),'#a6afa0');
        line(base(v),peak(v),'#344853');
      }
    }
    line(peak(1),peak(dy-1),'#bebaa7');
  }
  // All brackets, landings and rails use the same wall origin as the door.
  // A dark shop gets a shallow steel hood; older walk-ups sometimes have
  // an exterior stair against the upper windows instead.
  function steelwork(g,p,tier,project){
    const {n,height,entry,escape,awning,mill,lit}=tier.shop;
    const half=tier.shop.loading?15:mill?10:awning;
    if(p.depth || !escape && (!half || mill && (n>>>10)%3))return;
    const s=p.side,edge=s>0?p.left:p.right,cy=p.far-entry;
    const point=(x,y,z)=>project(edge-s*x,cy-y,z);
    const anchor=point(0,0,19);
    if(anchor[0]<-23 || anchor[0]>g.canvas.width+23 || anchor[1]>g.canvas.height+90 ||
      anchor[1]<-60)return;
    const wire=([x,y],[u,v],color)=>{
      const d=Math.max(1,Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))));
      for(let i=0;i<=d;i++)ink(g,x+(u-x)*i/d,y+(v-y)*i/d,1,1,color);
    };
    const dark='#242f3a',rim='#676c6a';
    if(escape){
      for(let z=20,level=0;z+10<=height-4;z+=14,level++){
        const f=(x,y,h)=>point(x,y,z+h);
        for(let i=0;i<7;i++)wire(f(i,-13,0),f(i,13,0),i%2?'#474d50':'#303b45');
        for(const v of [-12,12]){
          wire(f(0,v,-5),f(6,v,0),dark);
          wire(f(0,v,5),f(6,v,5),dark);
        }
        for(let j=-12;j<=12;j+=6)wire(f(6,j,0),f(6,j,5),dark);
        wire(f(6,-13,5),f(6,13,5),rim);
        wire(f(6,-13,4),f(6,13,4),dark);
        wire(f(6,-13,0),f(6,13,0),dark);
        if(z+24<=height-4){
          const dir=level%2?-1:1;
          for(let i=1;i<7;i++)wire(f(1,dir*(-9+i*2.5),i*2),f(5,dir*(-9+i*2.5),i*2),rim);
          for(const j of [0,4])wire(f(6,-9*dir,j),f(6,9*dir,14+j),dark);
        }
      }
      return;
    }
    const depth=tier.shop.loading?10+n%4:6+n%3;
    for(let x=depth;x>=0;x--){
      const z=20-x*.17;
      wire(point(x,-half,z),point(x,half,z),x%4?'#46515a':'#606965');
    }
    for(const y of [2-half,half-2])wire(point(0,y,24),point(depth,y,18),dark);
    wire(point(depth,-half,17),point(depth,half,17),dark);
    wire(point(depth,-half,18),point(depth,half,18),rim);
    if(lit)wire(point(depth,-4,17),point(depth,4,17),'#d6b98a');
  }
  function canopy(g,p,tier,project){
    if(tier.shop.atrium)atrium(g,p,tier,project);
    if(!tier.shop.arrival)return steelwork(g,p,tier,project);
    const {n,entry,awning:half}=tier.shop;
    if(!half)return;
    const edge=p.side>0?p.left:p.right,lip=edge-p.side*8,cy=p.far-entry;
    const shade=fabrics[(n>>>16)%fabrics.length];
    const [wall,top]=project(edge,cy+half,18).map(Math.round);
    const [front,start]=project(lip,cy+half,14).map(Math.round);
    const end=Math.round(project(lip,cy-half,14)[1]);
    if(start>=g.canvas.height || end<0 || Math.min(wall,front)>g.canvas.width || Math.max(wall,front)<0)return;
    // Tile the sloping cover in screen columns, then turn the hem down.
    const span=Math.abs(front-wall),step=Math.sign(front-wall);
    for(let i=0;i<span;i++){
      const x=wall+(step===1?i:-i-1),t=(i+.5)/span;
      const a=Math.round(top+(start-top)*t);
      const b=Math.round(project(edge,cy-half,18)[1]*(1-t)+end*t);
      ink(g,x,a,1,b-a,i===0?shade[2]:shade[1]);
      if((n&4)!==0)for(let y=a+3;y<b-2;y+=6)ink(g,x,y,1,2,'#baa889');
    }
    ink(g,front,start,1,end-start,shade[0]);
    ink(g,front+step,start+1,1,end-start-2,'#232e3973');
  }
  // Frontage drawings share a kerb origin. Positive x is toward the wall
  // on either side of the avenue. Doors and ramps use the façade's bay.
  function pavement(g,p,t){
    const s=p.side,edge=s>0?-22:-246,face=s>0?p.left:p.right;
    const w=Math.abs(face-edge),h=p.far-p.near;
    g.save();g.translate(edge,t.far-p.far);g.scale(s,1);
    g.beginPath();g.rect(-3,0,w+3,h);g.clip();
    return {w,h,n:hash(p.seed,41)};
  }
  function cover(g,x,y,w,h){
    ink(g,x,y,w,h,'#39434b');
    ink(g,x+1,y+1,w-2,h-2,'#5e6567');
    for(let j=2;j<h-1;j+=2)ink(g,x+1,y+j,w-2,1,'#3b464c');
  }
  // Keep the pavement continuous up to the lobby. Doors and the light
  // falling across the stone steps follow the entrance in the tower mesh.
  function forecourt(g,p,t){
    const {w,h,n}=pavement(g,p,t),door=floor(h*.52);
    const warm=p.kind%2===0;
    ink(g,2,0,w-2,h,warm?'#716f6d':'#676c71');
    const step=warm?17+(n>>>9)%4:24;
    for(let dx=3;dx<w;dx+=13)for(let j=-n%11;j<h;j+=step){
      const b=hash(dx+n,j);
      ink(g,dx,j,12,step-1,b%3===0?'#1a26301f':'#232c3514');
      if(b%5===0)ink(g,dx+1,j+1,6,1,'#b2b4a821');
    }
    ink(g,w-4,0,4,h,'#1c283773');
    ink(g,w-10,0,6,h,'#1b273634');
    ink(g,3,0,1,h,'#969283');ink(g,4,0,1,h,'#4d5861');
    const spread=Math.min(w,26),pool=g.createRadialGradient(w-1,door,0,w-1,door,spread);
    pool.addColorStop(0,warm?'#f7c88d7a':'#c9dacf53');pool.addColorStop(1,'#eabd7600');
    ink(g,1,door-28,w,56,pool);
    ink(g,w-9,door-14,9,28,'#484f56');
    for(let j=0;j<3;j++)ink(g,w-8+j*3,door-13+j,2,26-j*2,warm?'#8f8371':'#73797b');
    ink(g,w-4,door-9,4,18,'#3f4548');
    ink(g,w-1,door-8,1,16,warm?'#d2b58a':'#a5aca2');
    if(n%3===0){
      const at=n&4?9:h-21;
      cover(g,7,at,6,11);
    }
    if((n>>>4)%5===0){
      const start=door+27;
      // Recessed stairwell behind a length of darkened metal grating.
      const run=Math.min(48,h-start-9);
      if(run>=20)cover(g,w-10,start,9,run);
    }
    if(n%4===0)ink(g,0,door-19,2,38,'#916f5c');
    g.restore();
  }
  function loadingBay(g,p,t,a){
    const door=a.entry;
    const {w,h,n}=pavement(g,p,t);
    const tar=n&8,slab=tar?'#555c60':'#66696a';
    ink(g,2,0,w-2,h,slab);
    ink(g,w-8,0,8,h,'#202d3a3e');ink(g,w-3,0,3,h,'#2e3b48');
    if(!tar){
      for(let y=0;y<h;y+=21+n%10)ink(g,3,y,w-7,1,'#40495487');
      for(let x=15;x<w-7;x+=21)ink(g,x,0,1,h,'#40495487');
    }else{
      const start=n&4?5:door+19;
      ink(g,20,start,Math.max(6,w-31),12,'#26354230');
      ink(g,21,start+1,Math.max(4,w-34),11,'#26354224');
    }
    for(let i=0;i<w*h/42;i++){
      const b=hash(n,i);
      ink(g,3+b%(w-6),(b>>>12)%h,b&2?1:2,1,b&4?'#29364060':'#9b94813a');
    }
    if(!a.loading){
      // Staff entrances face a continuous curb and a narrow concrete walk.
      ink(g,2,0,14,h,'#707275');
      for(let y=8;y<h;y+=22)ink(g,2,y,14,1,'#565e65');
      ink(g,16,0,1,h,'#898983');
      ink(g,16,door-8,w-16,16,'#747475');
      for(let x=16;x<w;x+=18)ink(g,x,door-8,1,16,'#50595e');
      ink(g,w-5,door-8,5,16,'#444b52');
      ink(g,w-2,door-6,2,12,a.lit?'#ae9471':'#5f6563');
      if(h>86)cover(g,20,door<43?h-19:9,7,10);
      g.restore();
      return;
    }
    // The footpath crosses a dropped, flared kerb. The two wheel paths
    // continue to the shutter. Keep the crossing clear of yard paint.
    const half=15+(n>>>8)%5;
    for(let j=0;j<h;j++){
      const d=Math.abs(j-door),mouth=Math.max(0,7-Math.floor((d-half+1)/1.25));
      if(d<=half){
        ink(g,-3,j,w-2,1,tar?'#66696ac5':'#78757154');
        ink(g,2,j,14,1,'#89877f34');
        if(d===half)ink(g,0,j,w-2,1,'#424d54');
        if(d===9||d===8)ink(g,-1,j,w-4,1,'#4a53584a');
      }else{
        ink(g,2,j,14,1,j%22?'#747474':'#596066');
        ink(g,16,j,1,1,'#9d9b8a');
        if(mouth>0)ink(g,0,j,mouth,1,'#686d70');
      }
    }
    for(const side of [-1,1]){
      const at=door+side*14;
      if((n>>>11)%3===0)ink(g,20,at,w-25,1,'#9f926e');
      ink(g,w-4,at-2,4,4,'#242f39');ink(g,w-3,at-1,2,2,'#b89b62');
      const space=side<0?door-20:h-door-20;
      const start=side<0?1:door+20;
      const b=hash(n,side);
      if(space>19 && b%5===0){
        cover(g,w-19,start+4,11,10);
      }else if(space>23 && (b>>>7)%5===0){
        // Black rubber scuffs arc in from the apron. No fixed objects
        // obstruct the path of a truck backing toward the roller door.
        for(let i=0;i<24;i++){
          const r=i/23*Math.PI*.5;
          for(const off of [0,8]){
            const d=10+off;
            const x=17+d*Math.sin(r),y=door+side*(19+off+d*(Math.cos(r)-1));
            ink(g,x,y,2,1,'#25313c18');
          }
        }
      }else if(space>16 && b%6===2){
        for(let y=start+1;y<start+space-6;y+=9)
          for(let j=0;j<6;j++)ink(g,18+j,y+j,2,1,'#a39370');
      }
    }
    ink(g,w-4,door-12,4,24,'#262f39');
    for(let j=-10;j<10;j+=5)ink(g,w-2,door+j,2,3,'#ac9062');
    if(a.lit){
      const light=g.createRadialGradient(w,door,1,w,door,25);
      light.addColorStop(0,n&1?'#e5ba8266':'#bed1d24c');light.addColorStop(1,'#eaaa5300');
      ink(g,w-25,door-25,25,50,light);
    }
    g.restore();
  }
  function paving(g,c,t){
    if(t.far<c.cityStart || t.near>c.desertStart-100)return;
    const py=y=>t.far-y;
    // Keep the entrance apron tied to the arterial, with a pedestrian
    // walk through two planted verges on the way to the first corner.
    if(t.near<c.cityStart+140){
      for(const s of [-1,1]){
        const edge=s>0?-22:-246;
        const gate=72;
        for(let i=0;i<125;i++){
          const v=py(c.cityStart+i),x=edge+s*19;
          if(v<0 || v>=192)continue;
          // Taper the verge naturally into the preceding roadside.
          const fade=Math.min(1,i*.036,(125-i)*.11);
          g.save();g.globalAlpha=fade;
          ink(g,x+(s>0?0:-730),v,730,1,'#606d60');
          for(let j=2;j<260;j+=5){
            const q=hash(c.seed+j+s,floor(i/3));
            if(q%4===0)ink(g,x+s*j,v,1+(q>>>13)%4,1,q%7?'#58675a':'#687362');
          }
          g.restore();
          // Leave a clear mouth at the pavement and a sawn joint every slab.
          const d=Math.abs(i-gate);
          if(d<=7){
            ink(g,x+(s>0?0:-730),v,730,1,d===7?'#636962':'#85847b');
            for(let j=15;j<360;j+=17)ink(g,x+s*j,v,1,1,'#716f69');
          }else if(d<12){
            const apron=12-d;
            ink(g,s>0?x:x-apron,v,apron,1,'#85847b');
          }
        }
        // Shrubs follow the two banks in offset, wind-shaped clusters.
        // Keep individual crowns clear of both pavement and entrance.
        const verge=edge+s*19;
        for(let k=0;k<8;k++){
          const b=hash(c.seed+k,s),near=k%2===1?gate+13:25;
          const span=k%2===1?117-near:gate-13-near;
          if(k>1 && (b>>>4)%4===0)continue;
          const rx=6+b%18,ry=5+(b>>>6)%8;
          const dist=12+rx+floor(k/2)*43+(b>>>10)%24;
          const center=near+ry+(b>>>9)%Math.max(1,span-2*ry);
          const x=verge+s*dist,y=py(c.cityStart+center);
          for(let j=-ry;j<=ry;j++){
            const r=Math.round(rx*Math.sqrt(1-j*j/(ry*ry)));
            ink(g,x-r+4,y+j+5,r*2,1,'#263b3e73');
            ink(g,x-r,y+j,r*2,1,j<0?'#485f4c':'#374e46');
          }
          for(let i=0;i<28;i++){
            const q=hash(b,i),a=q%360*Math.PI/180,r=.19+((q>>>10)%76)*.01;
            const u=x+Math.round(rx*Math.cos(a)*r),v=y+Math.round(ry*Math.sin(a)*r);
            const w=3+(q>>>13)%5,lit=u+v<x+y;
            ink(g,u-2,v,w+1,4,'#354b42');
            ink(g,u-2,v-1,w,4,lit?'#556b52':'#42584a');
            ink(g,u-1,v-2,w-1,3,lit?'#677956':'#526952');
            if(i%3)ink(g,u-2,v-2,2,1,lit?'#859363':'#64775a');
          }
        }
      }
    }
    for(const p of c.cityParcels(t.near-18,t.far+18)){
      if(p.depth || p.far<t.near-10 || p.near>t.far+10)continue;
      if(!frontage(p,c)){
        if(p.rise>.15 && p.near>=c.freightStart)forecourt(g,p,t);
        continue;
      }
      const a=plan(p,c),{n,entry,awning:half,h,mill}=a,s=p.side;
      const edge=s>0?-22:-246,face=s>0?p.left:p.right;
      if(p.freight){loadingBay(g,p,t,a);continue;}
      const width=Math.abs(face-edge)-2,y=py(p.far);
      if(Math.max(face,edge)<t.left-3 || Math.min(face,edge)>t.left+195)continue;
      const put=(u,v,w,dy,color)=>ink(g,face+(s>0?-u-w:u),y+v,w,dy,color);
      // Staggered slab joints, rubbed thresholds and a couple of flush covers.
      put(0,0,width,h,mill?'#67696b':'#777575');
      put(0,0,3,h,'#514f54');put(3,0,3,h,'#666366');
      for(let i=12+(n%13);i<h;i+=23)put(2,i,width-2,1,'#626367');
      put(width-4,0,1,h,'#6d6c6b');
      for(let k=0;k<h/3;k++){
        const b=hash(n,k);
        put(5+b%(width-8),(b>>>8)%h,1+(b%2),1,k%2?'#686869':'#828080');
      }
      if(!(n%3)){
        const v=entry>h/2?9:h-16;
        put(width-12,v,7,9,'#484e53');put(width-11,v+1,5,7,'#616266');
        for(const j of [2,4,6])put(width-10,v+j,3,1,'#414a51');
      }
      if(mill){
        for(let i=0;i<6;i++){
          put(0,entry-12+i*4,width+2,2,'#635f5f');
          put(width,entry-12+i*4,2,4,'#777573');
        }
      }else{
        put(0,entry-8,4,16,'#999184');put(3,entry-8,1,16,'#a99d86');
        put(0,entry-6,4,12,'#44494e');
        if(half)put(0,entry-half+3,8,2*half,'#26304252');
        if(a.arrival?n%4!==3:a.lit){
          const shine=g.createRadialGradient(face,y+entry,0,face,y+entry,20);
          shine.addColorStop(0,'#ffd99779');shine.addColorStop(1,'#f4a65900');
          put(0,entry-20,20,40,shine);
        }
      }
      if((n>>>13)%3===0){
        const start=entry<h/2?h-26:4;
        put(width,start,2,21,'#975f51');put(width,start+1,1,19,'#b97962');
      }
    }
  }
  function plume(g,eye,elevated,x,y,n,t,wind,still){
    // The steam comes from the drainage grate itself and dissipates
    // within a few feet. Perspective carries it away from traffic.
    const age=still?n%499:t+n%499;
    for(let i=0;i<2;i++)for(let k=0;k<19;k++){
      const u=k/18,phase=age*(1.7+i*.14)-u*4.8+i*2.16;
      const dx=u*(wind*2.3+Math.sin(phase)*1.25);
      const dy=(i*3-1.5)+u*(2*Math.sin(phase*.61)-4);
      const [px,py]=elevated(eye,x+dx,y+dy,u*(18+i*4));
      const w=1.4+u*3.7;
      g.globalAlpha=.046*(1-u)*(.82+.17*Math.cos(phase*2));
      ink(g,px-w*.5,py-1,w,2+u*2,'#c5ccce');
      g.globalAlpha*=.34;
      ink(g,px-w,py-2,w*2,4+u*3,'#a6b4c0');
    }
  }
  function air(g,c,left,far,width,height,time,still,roadHash,elevated,foot){
    if(far<c.oldQuarterStart || far-height>c.desertStart-1250)return;
    const eye=[width/2,foot];
    const base=Math.ceil(c.oldQuarterStart/172);
    // Reserve one grate in a group, then leave at least five more quiet.
    const start=Math.floor(((far-height-110)/172-base)/12);
    const end=Math.floor(((far+100)/172-base)/12);
    for(let i=Math.max(0,start);i<=end;i++){
      const bits=hash(c.seed^c.cityStart,i+2323),k=base+i*12+3+bits%7;
      const wy=k*172+38,sy=far-wy+4;
      if(wy>=c.desertStart-1400 || sy< -95 || sy>height+95 ||
          Math.abs(c.cityJunction(wy)-wy)<105)continue;
      const side=roadHash(k,31)%2?1:-1,roads=c.roads(wy);
      const x=(side>0?roads[1].right:roads[0].left)-side*3-left;
      g.save();
      const local=(bits&4096?1:-1)*(.65+(bits>>>5)%9*.06);
      const cloud=c.weather?.cloud||0;
      const wind=local*(1-cloud)+(c.weather?.wind||0)*cloud;
      plume(g,eye,elevated,x,sy,bits,time,wind,still);
      g.restore();
    }
  }
  return {frontage,model,canopy,paving,returns,air};
})();
