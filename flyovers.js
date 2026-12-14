// The flyovers share the world camera with the road below. Each is a one-way
// connector at a fixed elevation, with its own stream of traffic. Measure u
// from the freeway centre, positive east; d is normal to the bend, southward.
const Flyovers = (() => {
  'use strict';
  const paint=['#be6549','#aaa997','#536e82','#858b71','#c2bba4','#4a575d','#885255','#568384'];
  const tiles=new Map(), span=192;
  let receiver;
  function hash(x){
    const n=Math.imul(x^(x>>>16),0x45d9f3b);
    return (Math.imul(n^(n>>>16),0x45d9f3b)>>>0);
  }
  function ramp(x,y,angle,curve,z,lanes,dir,id) {
    // A continuous, bounded bank. The arc-length integral spaces the markings
    // and keeps wheel speed steady as cars round the turn.
    const rise=u=>angle*u+curve*(Math.sqrt(129600+u*u)-360);
    const slope=u=>angle+curve*u/Math.sqrt(129600+u*u);
    const normal=u=>Math.sqrt(1+slope(u)**2);
    const arc=u=>u*(normal(0)+4*normal(u*.5)+normal(u))/6;
    return {x,y,z,lanes,dir,id,rise,slope,normal,arc,half:lanes===2?49:30,
      key:[id,lanes,angle,curve,dir].join('/')};
  }
  function visible(c,left,far,width,height) {
    const decks=[];
    for(const j of c.interchanges||[]) {
      if(!Number.isFinite(j.bridge) || j.bridge<far-height-width-760 || j.bridge>far+width+760)continue;
      const exit=j.decision && c.roads(j.bridge)[2];
      const x=exit?(exit.left+exit.right)*.5:-134+(c.highwayX?.(j.bridge)||0);
      const id=hash(c.seed^Math.round(j.bridge));
      const a=j.angle,dir=(id&8)?1:-1,stacked=id%3===0;
      const curve=(id&4?1:-1)*(.2+(id%16)*.014);
      const add=deck=>{
        // Clip the actual curved span, including the projection offset above
        // the horizon and the pier/shadow on the far side of the deck.
        let low=Infinity,high=-Infinity;
        for(let u=left-x-64;u<=left-x+width+128;u+=64){
          const y=deck.y+deck.rise(u);
          low=Math.min(low,y);high=Math.max(high,y);
        }
        const margin=deck.half*1.45+54;
        if(high>=far-height-margin-height*.1 && low<=far+margin)decks.push(deck);
      };
      const lower=ramp(x,j.bridge,a,curve,31+id%6,stacked || (id&16)?2:1,dir,id);
      add(lower);
      if(stacked){
        // Cross at the edge of a carriageway, leaving the middle of the
        // interchange open. Keep both bridge feet clear of the level below.
        const side=id&32?1:-1;
        const upper=ramp(x,j.bridge+side*a*255,-a*.94,-curve*.78,61,1,-dir,hash(id+53));
        upper.below=lower;
        add(upper);
      }
    }
    return decks;
  }

  // Rasterize the curved deck once in world pixels. The paint, drainage
  // slots, repairs and concrete joints then scroll together without crawling.
  function tile(r,i) {
    const key=r.key+'/'+i;
    if(tiles.has(key))return tiles.get(key);
    const x=i*span,mid=-Math.round(r.rise(x+span/2));
    const top=mid-184,canvas=document.createElement('canvas');
    canvas.width=span;canvas.height=368;
    const g=canvas.getContext('2d'),image=g.createImageData(span,canvas.height);
    for(let col=0;col<span;col++){
      const u=x+col,center=-r.rise(u),slope=r.slope(u),scale=r.normal(u),arc=r.arc(u);
      const edge=r.half*scale;
      for(let y=Math.ceil(center-edge);y<center+edge;y++){
        const d=(y-center)/scale,t=r.half-Math.abs(d),n=Math.floor(arc-slope*d)+65536;
        const grain=hash((u+y*1031)^r.id),joint=n%156;
        let color=0x485357;
        if(grain%57===0)color=grain&1?0x505b5d:0x404b51;
        if(r.lanes===2 && Math.abs(d)<1 && n%53<18)color=0xcdcdb6;
        if(t<11)color=d*r.dir<0?0xd0ac69:0xd7d6c6;
        if(t<9)color=0x3c484c;
        if(t<7 && d<0)color=0x323e43;
        if(t<7 && d>0 && n%78<9)color=n%3===1?0x596061:0x253138;
        if(joint<2)color=joint===0?0x323d42:0x5d6665;
        if(t<5){
          color=t<1?0x495458:t<2.2?0xc1c3b3:t<3.6?0x989f94:0x5f6c69;
          if(n%39===0)color=0x6b7874;
          if(n%39>34 && t>1 && t<4)color=n%39===35?0x525f60:0xb3b9ab;
          if(n%78>74 && t>2 && t<4)color=0xe2b169;
        }
        const index=((y-top)*span+col)*4;
        image.data[index]=color>>16;
        image.data[index+1]=color>>8&255;
        image.data[index+2]=color&255;
        image.data[index+3]=255;
      }
    }
    g.putImageData(image,0,0);
    const entry={x,top,canvas};
    tiles.set(key,entry);
    if(tiles.size>18)tiles.delete(tiles.keys().next().value);
    return entry;
  }
  function camera(r,left,far,w,h,z) {
    const k=405/(405-z),cx=w*.5,cy=h*.6+164;
    return {k,x:Math.round(cx+(r.x-left-cx)*k),y:Math.round(cy+(far-r.y-cy)*k)};
  }

  // A swept shape projects both onto the ground and, for the high span,
  // onto the surface of the lower road.
  function strip(g,r,p,from,to,color) {
    const w=g.canvas.width;
    g.fillStyle=color;g.beginPath();
    for(let j=0;j<2;j++){
      const d=j?to:from;
      for(let i=0;i<=w+8;i+=8){
        const x=j?w-i:i,u=(x-p.x)/p.k;
        const y=Math.round(p.y+p.k*(d*r.normal(u)-r.rise(u)));
        if(!i && !j)g.moveTo(x,y);else g.lineTo(x,y);
      }
    }
    g.closePath();g.fill();
  }
  function shade(g,r,p,dz) {
    const cast={k:p.k,x:p.x+dz*.7*p.k,y:p.y+dz*.5*p.k};
    const edge=dz*.13;
    strip(g,r,cast,-r.half-edge,r.half+edge,'#17263413');
    strip(g,r,cast,-r.half-1,r.half+1,'#0e1e2c26');
    strip(g,r,cast,-r.half+1,r.half-1,'#11243244');
    strip(g,r,cast,-r.half+edge,r.half-edge,'#0d203119');
    strip(g,r,cast,r.half-9,r.half-6,'#12223022');
    strip(g,r,cast,6-r.half,9-r.half,'#12223022');
  }
  function piers(g,c,r,p,q){
    const roads=c.roads(r.y);
    const exit=roads[2] && r.x>roads[1].right;
    for(const side of [-1,1]){
      // Use the island between parallel roads for the inner supports. Test
      // each footing against the actual bends, siding and any lower deck.
      const edge=side<0?roads[exit?2:0].left:roads[exit?2:1].right;
      const room=exit?54:66;
      let u=edge-r.x+side*(room+(r.below?68:0)),x,y;
      for(let step=0;step<4;step++,u+=side*48){
        const px=Math.round(p.x+u);
        if(px<-48 || px>g.canvas.width+48)break;
        const offset=r.rise(u)-(r.half-7)*r.normal(u);
        const at=r.y+offset,low=r.below;
        if(low && Math.abs(at-low.y-low.rise(u))<low.half*low.normal(u)+30)continue;
        if([-26,0,26].some(dy=>c.roads(at+dy).some(lane=>
          r.x+u>lane.left-44 && r.x+u<lane.right+44)))continue;
        x=px;y=Math.round(p.y-offset);break;
      }
      if(x===undefined)continue;
      const dx=Math.round(q.x+u*q.k)-x,dy=Math.round(q.y+(y-p.y)*q.k)-y;
      const steps=Math.max(1,Math.abs(dx),Math.abs(dy));
      g.fillStyle='#13212b54';g.fillRect(x-9,y-3,31,13);g.fillRect(x-5,y+10,23,3);
      g.fillStyle='#525e60';g.fillRect(x-11,y-7,22,15);
      g.fillStyle='#737d79';g.fillRect(x-12,y-7,24,13);
      g.fillStyle='#9ea59a';g.fillRect(x-12,y-7,22,12);
      for(let i=0;i<=steps;i++){
        const xx=x+Math.round(dx*i/steps),yy=y+Math.round(dy*i/steps);
        const cap=i>steps*.65,w=cap?13:8;
        g.fillStyle=cap?'#434f53':'#5d6968';g.fillRect(xx-w,yy-5,w*2,10);
        g.fillStyle=cap?'#596666':'#78837d';g.fillRect(xx-w,yy-5,w,10);
        g.fillStyle='#969e92';g.fillRect(xx-w,yy-5,2,10);
        if(!cap){
          g.fillStyle='#495759';g.fillRect(xx+4,yy-5,2,10);
          g.fillStyle='#8e978e';g.fillRect(xx-5,yy-5,1,10);
        }
      }
      // Cast concrete cap and the bearings that carry the steel stringers.
      const cx=x+dx,cy=y+dy;
      g.fillStyle='#37464a';g.fillRect(cx-14,cy-6,28,12);
      g.fillStyle='#79837e';g.fillRect(cx-14,cy-6,28,10);
      g.fillStyle='#acafa0';g.fillRect(cx-14,cy-6,27,1);
      g.fillStyle='#515e60';g.fillRect(cx-12,cy-3,24,5);
      for(const a of [-1,1]){
        g.fillStyle='#303e44';g.fillRect(cx+7*a-3,cy-4,6,6);
        g.fillStyle='#606a67';g.fillRect(cx+7*a-3,cy-4,5,4);
      }
    }
  }
  // A pair of recessed shoulder lights locates the underpass when its
  // roadway is above the lens. The housings follow the actual lane edge.
  function lightWells(g,c,r,p){
    const lanes=c.roads(r.y),service=lanes[2] && r.x>lanes[1].right;
    for(const sign of [-1,1]){
      const i=service?2:sign<0?0:1;
      let u=0,y;
      for(let j=0;j<4;j++){
        y=r.y+r.rise(u-r.z*.7)-r.z*.5;
        const bank=c.roads(y)[i];
        if(!bank)break;
        const verge=sign<0?(service?7:c.shoulderWidth(y,true)):c.shoulderWidth(y,false);
        u=(sign>0?bank.right:bank.left)+sign*(verge+6)-r.x;
      }
      const x=Math.round(p.x+u),top=Math.round(p.y+r.y-y);
      if(x< -42 || x>g.canvas.width+42)continue;
      // Join the lamps with a concrete wing wall just beyond the shoulder.
      const t=r.lanes===2?22:12,len=t+12;
      g.save();g.translate(x,top);g.scale(sign,1);
      g.fillStyle='#15263355';g.fillRect(-3,-len+2,12,len*2+2);
      g.fillStyle='#28373d';g.fillRect(-2,-len,9,len*2);
      g.fillStyle='#505c5c';g.fillRect(-1,-len,7,len*2-2);
      g.fillStyle='#79817a';g.fillRect(2,-len,4,len*2-2);
      g.fillStyle='#9a9f93';g.fillRect(2,-len,1,len*2-2);
      for(const dy of [1-len,0,len-3]){
        g.fillStyle='#3c4b50';g.fillRect(-1,dy,7,2);
        g.fillStyle='#81897d';g.fillRect(2,dy,4,1);
      }
      g.restore();
      for(const dy of [-t,t]){
        const py=top+dy;
        g.save();g.translate(x,py);
        const a=g.createRadialGradient(0,0,0,0,0,38);
        a.addColorStop(0,'#ffcf8060');a.addColorStop(.38,'#e7a66326');a.addColorStop(1,'#d6995300');
        g.fillStyle=a;g.fillRect(-38,-38,76,76);
        g.fillStyle='#263438';g.fillRect(-2,-5,5,10);
        g.fillStyle='#846f50';g.fillRect(-1,-4,3,8);
        g.fillStyle='#e7b269';g.fillRect(-1,-3,3,6);
        g.fillStyle='#f8dca0';g.fillRect(-sign,-3,1,6);
        g.restore();
      }
    }
  }
  function ground(g,c,left,far,width,height){
    for(const r of visible(c,left,far,width,height)){
      const p=camera(r,left,far,width,height,0);
      shade(g,r,p,r.z);
      piers(g,c,r,p,camera(r,left,far,width,height,r.z-5));
      lightWells(g,c,r,p);
    }
  }
  function traffic(g,r,p,clock,{car,carShadow}){
    const cars=[];
    for(let lane=0;lane<r.lanes;lane++){
      const d=r.lanes===1?0:(lane?19:-19),period=160+(r.id>>>3)%61+lane*17;
      const move=r.dir*clock*(98+(r.id%23)+(lane===(r.dir>0?0:1)?13:0))+hash(r.id+lane)%period;
      const start=Math.floor((r.arc(-p.x/p.k-70)-move)/period);
      const end=Math.ceil((r.arc((g.canvas.width-p.x)/p.k+70)-move)/period);
      for(let i=start;i<=end;i++) {
        const seed=hash(r.id^hash(i*3+lane)),s=move+i*period+seed%58;
        let u=s/r.normal(0);
        for(let j=0;j<2;j++)u+=(s-r.arc(u))/r.normal(u);
        const slope=r.slope(u),offset=d/r.normal(u);
        const x=u+slope*offset,y=-r.rise(u)+offset;
        if(x*p.k+p.x< -48 || x*p.k+p.x>g.canvas.width+48 ||
           y*p.k+p.y< -48 || y*p.k+p.y>g.canvas.height+48)continue;
        const angle=r.dir*Math.PI/2-Math.atan(slope);
        const model=(seed>>>5)%6,color=paint[(seed>>>11)%paint.length];
        carShadow(g,x,y,angle,model,false,null);
        cars.push({x,y,color,angle,model});
      }
    }
    for(const v of cars)car(g,v.x,v.y,v.color,'up',v.model,v.angle);
  }
  function surface(canvas,w,h){
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const b=canvas.getContext('2d');
    b.clearRect(0,0,w,h);b.imageSmoothingEnabled=false;
    return b;
  }
  function over(g,c,left,far,width,height,clock,helpers){
    const decks=visible(c,left,far,width,height);
    if(!decks.length)return;
    if(!receiver)receiver=document.createElement('canvas');
    const stack=surface(receiver,width,height);
    let last;
    for(const r of decks){
      const p=camera(r,left,far,width,height,r.z);
      // The deck stays above the entire lower road, including the cart.
      // Only the projected shadow moves across traffic as it emerges.
      const spot=camera(r,left,far,width,height,0);
      spot.x+=r.z*.7;spot.y+=r.z*.5;
      strip(g,r,spot,-r.half-2,r.half+2,'#192f3c0d');
      strip(g,r,spot,-r.half+1,r.half-1,'#1123331f');
      if(last && last.z<r.z){
        stack.globalCompositeOperation='source-atop';
        shade(stack,r,camera(r,left,far,width,height,last.z),r.z-last.z);
        stack.globalCompositeOperation='source-over';
      }
      const base=camera(r,left,far,width,height,r.z-11);
      strip(stack,r,base,-r.half+1,r.half,'#25353d');
      strip(stack,r,base,-r.half+2,r.half-1.5,'#526060');
      strip(stack,r,base,r.half-4,r.half-2,'#374a51');
      // Snap shared tile boundaries in screen space. WebKit antialiases
      // fractional image edges even with smoothing disabled, exposing a
      // narrow seam over the traffic below if each tile scales separately.
      for(let i=Math.floor(-p.x/p.k/span);i*span<(width-p.x)/p.k;i++){
        const t=tile(r,i);
        const x=Math.round(t.x*p.k),y=Math.round(t.top*p.k);
        const w=Math.round((t.x+span)*p.k)-x,h=Math.round((t.top+t.canvas.height)*p.k)-y;
        stack.drawImage(t.canvas,p.x+x,p.y+y,w,h);
      }
      stack.save();stack.translate(p.x,p.y);stack.scale(p.k,p.k);
      traffic(stack,r,p,clock,helpers);
      stack.restore();
      last=r;
    }
    g.drawImage(receiver,0,0);
  }
  return {ground,over};
})();
