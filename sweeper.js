// A curbside vacuum truck. The steel body uses the regular van collision
// and damage model. The two soft side brooms can only deflect a caster.
const Sweeper=(()=>{
  'use strict';
  const speed=30,radius=5,arm=12,front=8;
  function hash(n){
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return (n^(n>>>16))>>>0;
  }
  function start(c,e){
    const lane=c.roads(e.y).find(r=>r.id===(e.y<c.freewayStart?c.route:'northbound'));
    const x=lane.right-18;
    const s=e.sweep={x,leaves:[],touch:null,stop:null};
    const v=e.car;
    Object.assign(v,{speed,model:1,mergeCandidate:false,rack:null,color:'#a79662'});
    move(e,c.elapsed,v);
    // A few windrows on the gutter ahead of the truck. Leave clear road
    // behind each pass. Each leaf is carried by a particular brush stroke.
    for(let i=-3;i<=9;i++){
      const seed=hash(e.key+i*331),mid=e.y+29*i+(seed%15);
      for(let j=0;j<4+seed%5;j++){
        const k=hash(seed+j*31),y=mid+(k>>>6)%19-9;
        const side=k%7?1:-1;
        s.leaves.push({x:x+side*(10+(k>>>8)%7),y,side,k,
          at:e.at+(y-e.y-front-radius)/speed});
      }
    }
  }
  function move(e,t,v){
    v.x=e.sweep.x;v.y=e.y+(t-e.at)*speed;
    v.vx=0;v.vy=speed;v.angle=0;
  }
  function step(c,e){
    const s=e.sweep,v=e.car;
    if(v.wreck){s.stop??=c.elapsed;return;}
    const dx=c.x-v.x,side=Math.sign(dx),dy=c.distance-v.y-front;
    if(s.touch || Math.abs(dy)>16 || Math.abs(dx)<17)return;
    // Disc against the oriented basket. A graze gives way under the rim
    // rather than widening the hard collision box for the entire truck.
    const x=dx-side*arm,cs=Math.cos(c.turn),sn=Math.sin(c.turn);
    const a=Math.max(0,Math.abs(x*cs-dy*sn)-6.7);
    const b=Math.max(0,Math.abs(x*sn+dy*cs)-9.7);
    if(a*a+b*b>radius*radius)return;
    s.touch={at:c.elapsed,side};
    e.kick(c,side*(side>0?6:22));
  }

  // Short steel levers and flexible bristles sit at road height, below
  // the split cab and the hopper. The discs feed litter toward the centre.
  function brush(g,side,t,fold,{ink,trace,bevel}){
    const x=side*(arm-fold),y=-front+fold;
    bevel(g,x-4,y-3,11,10,3,'#15232d7a');
    bevel(g,x-5,y-5,11,11,3,'#2f3938');
    bevel(g,x-5,y-5,10,10,3,'#625744');
    const spin=side*t*8.5;
    for(let i=0;i<11;i++){
      const a=i*Math.PI*2/11+spin;
      const p=Math.cos(a),q=Math.sin(a),reach=i%3===2?5.35:4.84;
      const tone=p+q<-.3?(i%2?'#b7a676':'#a7946d'):p+q>.55?'#685c49':'#92805f';
      trace(g,x+2*p,y+2*q,x+reach*p,y+reach*q,tone);
    }
    bevel(g,x-3,y-3,7,7,2,'#434b48');
    bevel(g,x-2,y-2,5,5,1,'#889087');
    ink(g,x-1+2*Math.cos(spin),y-1+2*Math.sin(spin),2,1,'#d0cab0');
    trace(g,x,y+1,side*8,-3,'#283436');
    trace(g,x-1,y,side*8,-4,'#8b9484');
    ink(g,x-1,y-1,3,3,'#4b5650');
    ink(g,x-1,y-1,2,1,'#a8ae9c');
  }
  function trim(g,v,dx,dy,t,tools){
    const {ink,bevel,trace}=tools,s=v.incident.sweep;
    const stop=s.stop??v.wreck?.time;
    const sweepT=stop==null?t:stop+.16*(1-Math.exp(-6.25*Math.max(0,t-stop)));
    for(const side of [-1,1]){
      const hit=s.touch?.side===side?t-s.touch.at:-1;
      brush(g,side,sweepT,hit<0?0:Math.round(3*Math.sin(Math.min(1,hit/.37)*Math.PI)),tools);
    }
    // Recessed throat and lower doors. Add the raised fittings in the
    // same projected coordinate system as the van shell and its windshield.
    const bx=Math.round(dx*.5),by=Math.round(dy*.5);
    bevel(g,bx-10,by-5,21,20,1,'#424e4e');
    ink(g,bx-9,by-2,2,14,'#717a6c');ink(g,bx+8,by-3,2,16,'#313f40');
    ink(g,bx-9,by+14,18,1,'#485655');
    g.save();g.translate(dx,dy);
    // Warm enamel cab, rolled visor and a rotating amber beacon.
    bevel(g,-8,-10,17,9,2,'#655d48');
    bevel(g,-8,-10,16,8,2,'#c4a25d');
    ink(g,-6,-10,12,1,'#dfc384');ink(g,-7,-9,2,6,'#d1b374');
    ink(g,-6,-3,13,1,'#a47f45');
    ink(g,-3,-7,7,3,'#786644');
    bevel(g,-3,-8,7,3,1,'#424b45');
    ink(g,-2,-8,5,2,'#bb752c');
    if(stop==null){
      const phase=t*10.1,glint=Math.cos(phase);
      ink(g,-2,-8,5,1,glint>0?'#e3a345':'#c68539');
      ink(g,Math.round(Math.sin(phase)*1.6)-1,-8,2,2,glint>.62?'#f6d282':'#d8983a');
    }
    // The vacuum hose runs up the passenger side and loops back into
    // the steel hopper. A grille and two ribs break up the curved lid.
    bevel(g,-8,0,17,16,2,'#394849');
    bevel(g,-8,0,16,15,2,'#88978a');
    ink(g,-7,1,2,12,'#afb5a0');ink(g,-5,1,6,12,'#9ea997');
    ink(g,5,1,2,13,'#73857e');ink(g,-6,0,12,1,'#c0c5ad');
    ink(g,-6,13,12,1,'#78877a');
    for(const y of [3,10]){
      ink(g,-7,y,14,1,'#657369');ink(g,-7,y-1,11,1,'#b7bda8');
    }
    ink(g,-5,4,8,5,'#bdc2ab');
    for(const y of [4,6])ink(g,-5,y,8,2,'#48595b');
    ink(g,-5,5,8,1,'#788578');ink(g,-5,7,8,1,'#788578');
    ink(g,6,0,3,14,'#303f40');ink(g,6,1,1,12,'#656f67');
    trace(g,7,1,4,-1,'#394542');trace(g,7,13,5,15,'#394542');
    for(const y of [2,7,12])ink(g,6,y,3,1,'#8f988b');
    g.restore();
    // Red and cream reflective chevrons on the low rear apron.
    ink(g,bx-6,by+15,13,3,'#83493c');
    for(const i of [-1,1])for(let j=0;j<3;j++){
      ink(g,bx+i*j,by+15+j,1,1,'#d6c9a2');
      ink(g,bx+i*(3+j),by+15+j,1,1,'#d6c9a2');
    }
  }
  const tones=['#a08751','#b4975d','#938355','#b18451','#957054'];
  function ground(g,c,e,left,far,t){
    const s=e.sweep,stop=s.stop??e.car.wreck?.time??c.elapsed;
    if(t<e.at-10 || t>e.at+7)return;
    g.save();
    for(const leaf of s.leaves){
      const {k,side}=leaf;
      const age=leaf.at>stop?0:Math.max(0,t-leaf.at);
      const u=Math.min(1,age/(.29+(k%9)*.023)),escape=k%6===2;
      if(!escape && u>=1)continue;
      const lift=Math.sin(u*Math.PI);
      const travel=1-(1-u)**2;
      const x=Math.round(leaf.x-left+side*((escape?8:2)*lift-(escape?-5:10)*travel));
      const y=Math.round(far-leaf.y+travel*(escape?5:-4));
      if(y< -4 || y>g.canvas.height+9)continue;
      g.fillStyle='#29363276';g.fillRect(x+1,y+1,2,1);
      const py=y-Math.round(lift*(escape?7:2));
      g.fillStyle=tones[k%tones.length];g.fillRect(x,py,2,1);
      if(k&32)g.fillRect(x+(u>.46?1:0),py-1,1,1);
    }
    g.restore();
  }
  function draw(g,c,e,left,far,t){
    const s=e.sweep,stop=s.stop??e.car.wreck?.time??c.elapsed;
    if(t-stop>.68)return;
    const x=s.x-left,y=far-e.y-(t-e.at)*speed-front;
    if(y< -34 || y>g.canvas.height+10)return;
    g.save();
    // A short, low fan of dust follows each lip. Keep the road paint and
    // the brush heads visible through it, even on a wet verge.
    for(const side of [-1,1])for(let i=0;i<13;i++){
      const k=hash(e.key+i*127+side);
      const age=(t+k%211*.01)%.68;
      if(t-age>stop)continue;
      const u=age/.68,drift=1-(1-u)**3;
      const puff=Math.round(u*2);
      const px=x+side*(arm+1.5+((k>>>11)%6-2)*drift);
      const py=y+3+age*(speed-(k>>>7)%13);
      g.globalAlpha=(side>0?.19:.10)*Math.sin(Math.PI*u)*(1-(c.weather?.wet||0));
      g.fillStyle='#b8ad8d';g.fillRect(Math.round(px)-puff,Math.round(py),2+puff*2,2+puff);
    }
    g.restore();
  }
  return {start,move,step,ground,trim,draw};
})();
