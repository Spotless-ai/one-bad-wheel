// A public fishing landing on the low, walkable stretch of Port Alder.
// Positions share the same world units as the sidewalk, bank and boats.
const Pier=(()=>{
  'use strict';
  function mix(n){
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return (n^(n>>>16))>>>0;
  }
  function treeAt(i){
    let n=Math.imul(i,374761393)+Math.imul(2,668265263);
    n=Math.imul(n^(n>>>13),1274126177);
    return i*290+((n^(n>>>16))>>>0)%130;
  }
  function locate(c){
    const key=mix(c.seed^0x50696572);
    if(key%4!==0)return null;
    // Exclude the entire working lane of a passing skiff, including the
    // wake. The higher banks and the railway further north have no steps.
    const k=mix(c.seed^0x86351),boat=k%10<7?5440+(k>>>12)%2500:Infinity;
    for(let i=0;i<28;i++){
      const y=5020+((key>>>4)+i*797)%3370;
      if(Math.abs(boat-y)<472 || Math.abs(y-5715)<207)continue;
      if([4938,5241,6178,7080,7630,7855,8410].some(h=>y>h-31&&y<h+65))continue;
      let free=true;
      for(let j=Math.floor(y/290)-1;j<=Math.ceil(y/290);j++){
        const h=treeAt(j);
        if(Math.abs(h-y)<79 || j%3 && Math.abs(h-51-y)<25)free=false;
      }
      if(!free || c.interchangeAt(y,130))continue;
      const road=c.roads(y).at(-1);
      if(road.id!=='river')continue;
      const walk=road.right+c.walkWidth(y,false),bank=c.bankX(y,road.right);
      if(bank-walk<16 || c.streetFixtures(y-55,y+55).some(p=>p.x>walk-21))continue;
      if(typeof Palms!=='undefined')Palms.roots(c,y-80,y+80,x=>{if(x>walk-42)free=false;});
      if(free)return {walk,bank,y,key};
    }
    return null;
  }
  function put(g,x,y,w,h,color){
    g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function line(g,x,y,X,Y,color){
    const n=Math.ceil(Math.max(Math.abs(x-X),Math.abs(y-Y)))||1;
    for(let i=0;i<=n;i++)put(g,x+(X-x)*i/n,y+(Y-y)*i/n,1,1,color);
  }
  const boards=['#988368','#968369','#97866d','#a18c6e','#8e806b','#a18d72'];
  const trim=['#466778','#a26348','#497571','#7d4942'];
  const edge='#394e51',rail='#dad9c3',gunwale='#aeb7a7';
  function stair(g,west,key){
    // A crushed-shell apron starts level with the pavement and narrows to
    // the width of the first plank, with two worn treads over the berm.
    for(let x=west;x<1;x++){
      const h=5+Math.round(3*Math.exp((west-x)*.31));
      put(g,x,1-h,1,h*2,'#777966');
      put(g,x,2-h,1,h*2-2,'#9d9980');
      const v=mix(x^key);
      if(v%3)put(g,x,3-h+(v>>>8)%(2*h-4),1,1,v%2?'#b1ab8c':'#887f6c');
      if(v%2)put(g,x,h+1,1,1,'#757c62');
    }
    for(const x of [-9,-6]){
      put(g,x,-4,3,10,'#696e5f');put(g,x,-4,2,9,'#aaa58e');
      put(g,x,-4,2,1,'#b6b499');
    }
  }
  function dock(g,west,key,t){
    stair(g,west,key);
    const side='#564f41';
    // Shadow of the T-shaped deck and gaps between the stringers.
    g.globalAlpha=.45;
    put(g,3,0,37,12,'#283f43');put(g,35,-18,14,49,'#253f43');
    g.globalAlpha=1;
    for(const x of [1,16,31,42])for(const y of x>20?[-23,21]:[-5,5]){
      put(g,x,y,3,6,'#384e4a');
      for(let i=0;i<2;i++){
        const a=(t*.67+i*.5+x*.11)%1;
        g.globalAlpha=.68*(1-a);
        put(g,x-1-3*a,y+5+a*5,3+Math.round(5*a),1,'#9daea0');
      }
      g.globalAlpha=1;
    }
    put(g,-3,-4,36,11,side);put(g,-3,6,36,1,'#76654e');
    put(g,31,-23,14,49,side);put(g,31,25,13,1,'#706046');
    for(let i=0;i<11;i++){
      const n=mix(i+key),x=i*3-3;
      put(g,x,-4,3,10,'#7e6e58');put(g,x,-4,2,9,boards[n%6]);
      put(g,x,-4,2,1,'#b3a284');
      if(n%3)put(g,x+1,-2+(n>>>9)%4,1,3,'#a89778');
    }
    for(let i=0;i<16;i++){
      const n=mix(i+key+201),y=i*3-24;
      put(g,30,y,13,3,'#756951');
      put(g,30,y,13,2,boards[(n>>>7)%6]);put(g,30,y,1,2,'#b3a17d');
      put(g,31+n%8,y+1,3,1,n&4?'#b1a084':'#8b785f');
      if(i%2===0)put(g,40,y,1,1,'#73614d');
    }
    for(const x of [0,15,30,41])for(const y of x>20?[-23,22]:[-5,5]){
      put(g,x+1,y,4,2,'#5b5848');
      put(g,x-1,y-2,3,5,'#4b473c');put(g,x-1,y-2,1,4,'#826e55');
      put(g,x-1,y-3,3,2,'#bba680');put(g,x,y-3,1,1,'#d1bd92');
    }
    // Rubber fenders and a reel of sun-bleached line on the cap.
    for(const y of [-10,9]){
      put(g,43,y-2,3,6,'#33474a');put(g,43,y-2,2,4,'#596460');
      put(g,42,y-1,2,1,'#a4906a');
    }
    g.save();
    if(key&1024)g.scale(1,-1);
    if(key&2048){
      // Cork ring, faded rescue orange with strips of white canvas.
      put(g,33,-17,8,5,'#625440');
      put(g,32,-18,8,4,'#9c5038');put(g,34,-20,4,8,'#b85f42');
      put(g,33,-19,6,6,'#c6794c');put(g,34,-18,4,4,'#6d5b48');
      put(g,35,-17,2,2,'#958164');
      for(const x of [33,37])for(const y of [-19,-14])put(g,x,y,2,1,'#d6caae');
    }else{
      put(g,34,-17,6,5,'#705b42');put(g,33,-17,6,3,'#bea878');
      put(g,34,-18,4,5,'#d0b581');put(g,35,-17,2,2,'#837356');
      line(g,36,-14,39,-11,'#ceba8e');
    }
    if(key&65536){
      put(g,32,11,7,5,'#5c5546');put(g,32,10,6,5,'#546b6e');
      put(g,32,10,6,3,'#c6c4ae');put(g,35,12,1,1,'#6b736d');
    }
    g.restore();
  }
  function skiff(g,key,t){
    const stripe=trim[(key>>>12)%4],wave=Math.sin(t*2.63);
    // Displacement shadow and little arcs of current under the chine.
    g.globalAlpha=.45;
    for(let r=0;r<41;r++){
      const w=Math.min(9,1+Math.floor(Math.sqrt(r*3.5)),46-r);
      put(g,4-w,r-18,2*w+1,1,'#243f44');
    }
    g.globalAlpha=1;
    for(let i=0;i<6;i++){
      const p=(i/6+.12*t)%1;
      g.globalAlpha=.6*Math.sin(p*Math.PI);
      put(g,9+Math.sin(i+t*1.9),-16+35*p,2+i%3,1,'#a8bdb1');
    }
    g.globalAlpha=1;
    for(let r=0;r<=39;r++){
      const w=Math.min(8,1+Math.floor(Math.sqrt(r*3.53)),45-r),y=r-21;
      put(g,-w,y,w*2+1,1,edge);
      if(!r||r===39)continue;
      put(g,1-w,y,w*2-1,1,stripe);
      if(r<=1||r===38)continue;
      put(g,2-w,y,w*2-3,1,rail);
      if(r<7||r>=36)continue;
      put(g,3-w,y,w*2-5,1,'#7a8d84');
      put(g,4-w,y,w*2-6,1,gunwale);
      put(g,2-w,y,1,1,'#e8e1c3');
    }
    // Bow anchor well, folded rail and recessed casting deck.
    put(g,-1,-18,3,2,'#70817c');put(g,-3,-14,7,3,'#d7d3bc');
    put(g,-4,-11,9,2,'#8d8064');put(g,-4,-12,9,2,'#c1ab80');
    put(g,-3,-12,2,1,'#d8c298');
    // Small shade canopy suspended on struts above the helm.
    put(g,-3,-5,9,12,'#72827b');put(g,-4,-6,9,9,rail);
    put(g,-4,-6,9,2,'#3f6269');put(g,-3,-6,5,1,'#86a6a3');
    for(const x of [-5,5])put(g,x,-4,1,9,'#606d67');
    put(g,-5,-4,11,7,stripe);put(g,-4,-5,9,1,gunwale);
    put(g,-5,-4,11,1,'#a4a78f');put(g,-5,2,11,1,'#36494e');
    put(g,-4,-3,1,5,'#97a193');put(g,4,-3,1,5,'#586662');
    put(g,-3,6,7,2,'#687771');put(g,-3,5,7,2,rail);
    put(g,-4,12,9,3,'#898977');put(g,-4,12,9,2,'#c6b694');
    put(g,-3,17,7,4,edge);put(g,-2,18,5,6,'#2e454d');
    put(g,-2,18,4,5,'#4b5b60');put(g,-2,18,4,1,'#84908b');
    put(g,-1,22,3,1,stripe);
    put(g,6,Math.round(5+wave*5),1,3,'#e2e1c5');
  }
  function draw(g,c,left,far,width,height,time){
    if(c.route!=='river' || far<4960 || far-height>8460 || left+width<163)return;
    const p=locate(c);
    if(!p || p.y<far-height-46 || p.y>far+46)return;
    const {key,bank,y,walk}=p,t=time+(key>>>8)%573;
    g.save();g.translate(bank-left,far-y);
    dock(g,walk-bank,key,t);
    const ripple=t*1.98,dx=55+Math.round(.9*Math.sin(ripple)),dy=Math.round(1.32*Math.sin(t*1.57));
    const reverse=key&8?-1:1,angle=.06*Math.sin(ripple-.6);
    g.save();g.translate(dx,dy);g.rotate(angle);g.scale(1,reverse);
    skiff(g,key,t);g.restore();
    // Fixed cross-cleats on the dock, moving endpoints on the gunwale.
    for(const sign of [-1,1]){
      const u=-6,v=sign*13,x=dx+u*Math.cos(angle)-v*Math.sin(angle),yy=dy+u*Math.sin(angle)+v*Math.cos(angle);
      line(g,41,sign*21,x,yy,'#c9bd96');
      put(g,x-1,yy,3,1,edge);
    }
    g.restore();
  }
  return {draw,locate,treeAt};
})();
