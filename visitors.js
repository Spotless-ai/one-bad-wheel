// Local traffic. A visitor is an existing commuter with its own paint,
// passengers and load. The opportunity stream never draws a traffic roll.
const Visitors=(()=>{
  'use strict';
  const colors={
    convertible:['#ac5144','#527f87','#c3b991','#648b76'],
    nursery:['#b7ae8e','#a06946','#7d9883','#537b87'],
    camper:['#5e9087','#b68251','#70909c','#985946'],
    fishing:['#7b969c','#c2b896','#54778b','#719284'],
    fastback:['#536f77','#a76044','#7d8351','#804646'],
    beachPatrol:['#ae4e40','#ad523c','#9e483e','#ab5546']
  };
  function hash(n){
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return (n^(n>>>16))>>>0;
  }
  function reset(c){
    const k=hash(c.seed^0xd73abf83);
    c.visitors={next:0,lastTime:-Infinity,last:null,previous:null,serial:0,birds:null,
      first:k%100<47?4390+(k>>>9)%2590:12700+(k>>>9)%5400};
  }
  function book(c){
    const s=c.visitors,now=c.elapsed,d=c.distance;
    if(!s || c.legacy || c.dryLake || now<s.next || d<s.first || c.onService || c.wanted>=3 ||
       d>c.cityStart-2600 && d<c.desertStart+980)return;
    s.next=now+.61;
    const local=d<c.freewayStart;
    if(!local && d<c.freewayEnd)return;
    const ahead=Math.max(492,(c.viewHeight||0)*.72+105);
    const club=c.motorClub;
    const k=hash(c.seed^Math.imul(s.serial+1,0x9adbb591));
    const available=[];
    for(const v of c.traffic){
      const t=v.encounterTime;
      if(v.club || v.visitor || v.incident || v.passWorks || v.wreck || v.rack || v.medic || v.unit || v.disabled ||
         Math.abs(t-c.hazards?.lastTime)<12 ||
         v.brake || v.ramp || v.laneChange || v.swerve || v.y<d+ahead ||
         t-now>11 || t-now<4 || !Number.isFinite(t) || Math.abs(t-c.lastMedicTime)<11 ||
         Math.abs(t-c.assistance?.time)<10 || Math.abs(t-club?.lastPass)<12)continue;
      if(local){
        if(v.district!==c.route || v.encounterY>c.freewayStart-420 || v.y>c.freewayStart-170)continue;
      }else{
        // The motor club books much closer to the camera. Only use a
        // window in which its clock is resting, well clear of an exit.
        if(club && t+10>club.next || c.interchangeAt(v.encounterY,360) ||
           v.encounterY>c.cityStart-1500 && v.encounterY<c.desertStart+880 ||
           Math.abs(v.x-c.x)>160)continue;
      }
      // Use the exact chassis length that was booked for this traffic slot.
      const coast=local?c.route==='river':c.landscape(v.encounterY,1)>.96;
      // A service truck only visits the coastal stretch. Rare trim
      // variants use the same appointment, lane and body as their donor.
      const type=v.model===0?((k>>>20)%100<27?'fastback':'convertible'):v.model===1?'camper':
        coast && (k>>>17)%100>=64?'beachPatrol':
        coast && v.speed>0 && (k&8 || s.last==='nursery')?'fishing':'nursery';
      const front=c.weather.front;
      if(type===s.last || type===s.previous || type==='convertible' && front?.rain &&
          front.start<t+5 && front.stop>now)continue;
      available.push({type,v});
    }
    if(!available.length)return;
    const {type,v}=available[(k>>>9)%available.length];
    v.visitor={type,shell:[3,4,5][v.model],k};
    v.color=colors[type][(k>>>14)%4];
    s.previous=s.last;s.last=type;s.lastTime=v.encounterTime;s.serial++;
    s.next=v.encounterTime+51+(k>>>16)%39;
    if(type==='fishing')s.birds={x:v.x,y:v.y,v:v.speed,start:now,at:v.encounterTime};
  }

  function convertible(g,v,ox,oy,time,{ink,trace,bevel,mix}){
    const k=v.visitor.k,paint=v.color;
    const tan=(k&16)?'#b48868':'#c7b999';
    const dark=mix(tan,'#362e2d',.54),bright=mix(tan,'#fff0cf',.42);
    const shine=mix(paint,'#f5e2bd',.51),chrome='#b2b7ab';
    // Hood spears, wraparound chrome trim and individual headlamp bowls.
    for(const side of [-1,1]){
      const x=side<0?-8:5;
      ink(g,x,-18,4,2,'#506367');ink(g,x+1,-18,2,2,'#e4dfbc');
      trace(g,side*3,-18,side*5,-10,shine);
      trace(g,side*6,13,side*4,17,shine);
    }
    ink(g,-4,-20,9,1,chrome);ink(g,-5,18,11,1,chrome);
    // A chrome rim and a rolled fabric hood enclosing the open tub.
    const dx=Math.round(ox*.48),dy=Math.round(oy*.48);
    g.save();g.translate(dx,dy);
    bevel(g,-8,-6,17,19,3,chrome);bevel(g,-8,-5,17,17,2,'#222f33');
    bevel(g,-7,-1,15,11,2,dark);
    ink(g,-6,5,13,4,tan);ink(g,-6,6,12,1,bright);
    for(const x of [-5,-3,2,4])ink(g,x,7,1,2,dark);
    bevel(g,-7,9,15,4,1,'#363e40');ink(g,-5,9,11,1,'#777975');
    const wind=ox-dx,lift=oy-dy;
    for(let row=0;row<5;row++){
      const shift=Math.round(wind*row/4);
      ink(g,shift-7,-7+row,15,1,['#293d45','#45636a','#6a8990','#85a0a0','#aec2bb'][row]);
      if(row===2||row===3)ink(g,shift-row-1,-7+row,3,1,'#becdc0');
    }
    for(const side of [-1,1]){
      const x=4*side,passenger=side>0;
      const clothes=passenger?'#aa5c43':(k&4)?'#476879':'#556761';
      const hair=passenger?'#693e30':'#3b3331';
      ink(g,x-2,1,5,5,dark);ink(g,x-2,2,5,2,tan);ink(g,x-2,4,5,1,bright);
      if(passenger && (k&32))continue;
      const nod=passenger?Math.round(Math.sin(time*3.4+k%50)*.6):0;
      bevel(g,x-2,0,5,4,1,clothes);
      if(!passenger){
        ink(g,x-2,-2,5,2,'#252f31');ink(g,x-1,-1,3,1,'#716150');
      }
      for(const hand of [-2,2])ink(g,x+hand,passenger?0:-1,1,2,'#c09472');
      bevel(g,x-1+nod,-2+lift,3,4,1,'#bc8e6c');
      bevel(g,x-1+nod,-1+lift,3,4,1,hair);
      ink(g,x-1+nod,lift,2,1,passenger?'#965c43':'#625144');
      if(passenger){
        // The loose end of the neck scarf snakes behind the seat.
        let prev=0;
        for(let j=0;j<6;j++){
          const a=Math.round(Math.sin(time*13-j*.8)*(.3+j*.18));
          trace(g,x+prev,2+j,x+a,3+j,j%3?'#da9d6b':'#d07b52');prev=a;
        }
      }
    }
    g.restore();
  }

  function camper(g,v,x,y,time,{ink,trace,bevel,mix}){
    const k=v.visitor.k;
    const bright='#ddd6b9',shade='#a29e89',trim='#475455';
    // Two-tone paint, split windscreen, curved cap, and folded canvas awning.
    trace(g,0,-16,x,-10+y,bright);
    for(const side of [-1,1]){
      ink(g,side<0?-9:8,-13,2,22,shade);
      ink(g,side*9,-12,1,21,bright);
      for(const j of [-8,0,6])ink(g,side*8,j,1,4,'#485e63');
    }
    g.save();g.translate(x,y);
    bevel(g,-8,-11,17,26,3,trim);
    bevel(g,-8,-11,16,25,2,shade);
    bevel(g,-7,-11,14,24,2,bright);
    ink(g,-5,-11,10,1,'#ede5ca');
    for(let i=-5;i<5;i+=3)ink(g,i,-8,1,13,'#c8c4ac');
    ink(g,7,-7,2,18,trim);ink(g,7,-7,1,17,'#c99c6b');
    for(const j of [-6,7])ink(g,7,j,2,1,'#848679');
    // Smoked roof vent and a shallow basket with leather cases and webbing.
    bevel(g,-4,-8,8,7,1,'#9d9982');bevel(g,-4,-9,8,7,1,'#ece3c8');
    ink(g,-3,-8,6,5,'#6a7876');ink(g,-2,-7,5,3,'#95a9a1');
    for(let i=0;i<3;i++)ink(g,-1-i,-7+i,2,1,'#bdc3b0');
    bevel(g,-6,2,13,11,1,'#6d6e62');
    for(const i of [2,6,11])ink(g,-6,i,13,1,'#a7aba0');
    const bag=(k&8)?'#95593c':'#617f86';
    bevel(g,-5,2,7,9,1,'#3c4444');ink(g,-5,3,6,7,bag);
    ink(g,-4,3,4,1,mix(bag,'#e7d4aa',.5));ink(g,-4,5,6,1,'#584e40');ink(g,-4,8,6,1,'#584e40');
    bevel(g,2,3,4,8,1,'#645239');ink(g,2,4,3,6,'#bb9654');
    for(const i of [4,8])ink(g,2,i,4,1,'#83673e');
    g.restore();
  }

  function pickup(g,v,x,y,time,{ink,trace,bevel}){
    const k=v.visitor.k;
    // Bed rails and a worn dark rubber liner. Cargo is tied inside the
    // wheel wells. Taller leaves lean away from the eye with the cab roof.
    const dx=Math.round(x*.5),dy=Math.round(y*.5);
    g.save();g.translate(dx,dy);
    bevel(g,-8,5,17,16,1,'#303f40');ink(g,-7,6,15,14,'#515a54');
    for(const j of [-8,8])ink(g,j,6,1,13,'#abb09c');
    if(v.visitor.type==='nursery'){
      // A nursery delivery. Two pots, a burlap root ball and a younger
      // plant underneath the swaying fronds of a young fan palm.
      for(const [i,j] of [[-4,8],[4,9],[-2,15]]){
        bevel(g,i-3,j-2,7,6,2,'#674737');bevel(g,i-2,j-2,5,4,1,'#b9774f');
        ink(g,i-1,j-1,3,2,'#513d31');
      }
      for(const j of [7,17])ink(g,-7,j,15,1,'#b4a47b');
      for(const [i,j] of [[-3,9],[2,15]]){
        for(let a=0;a<9;a++){
          const t=2.4*a;
          bevel(g,i+Math.cos(t)*3-1,j+Math.sin(t)*2-1,4,4,1,'#324736');
          ink(g,i+Math.cos(t)*3-1,j+Math.sin(t)*2-1,3,2,a%2?'#63784c':'#879058');
          ink(g,i+Math.cos(t)*3-1,j+Math.sin(t)*2-1,1,1,'#adab69');
        }
      }
      const root=4+x-dx,base=9+y-dy;
      trace(g,4,9,root-3,base+1,'#a88d5f');
      const canopy=['#374e3d','#4d6542','#748a50','#99a35d'];
      const wind=(v.wreck?.time!=null?v.wreck.time:time)*4.4+k%23;
      for(let i=0;i<10;i++){
        const a=i*2.4,l=5+i%4;
        const q=root-3,r=base+1;
        const tx=q+Math.cos(a)*l+Math.sin(wind+i)*.75;
        const ty=r+Math.sin(a)*l+2+Math.cos(wind+i)*.73;
        const mx=(q+tx)*.5-1.5*Math.sin(a),my=(r+ty)*.5+Math.cos(a);
        trace(g,q,r+1,mx,my+1,canopy[0]);trace(g,mx,my+1,tx,ty+1,canopy[0]);
        trace(g,q,r,mx,my,canopy[1+(i%2)]);trace(g,mx,my,tx,ty,canopy[2+(i%2)]);
      }
      ink(g,root-4,base,2,2,'#b5ab68');
    }else{
      // Insulated fish box, line floats, a bundle of net and a gaff.
      bevel(g,-6,6,11,8,1,'#273f48');ink(g,-6,7,10,6,'#557b85');
      bevel(g,-6,6,10,6,1,'#b6bbaa');ink(g,-5,6,8,5,'#d8d5bc');
      ink(g,-4,7,6,1,'#edebdc');ink(g,-2,11,2,2,'#707974');
      for(let j=0;j<15;j++){
        const tx=-5+j%5*2,ty=14+Math.floor(j/5)*2;
        ink(g,tx,ty,2,2,'#324e50');ink(g,tx,ty,1,1,'#889f8a');
      }
      for(let j=0;j<4;j++){
        const u=4+Math.round(Math.sin(j*2)),w=8+3*j;
        ink(g,u-1,w,3,3,'#814c31');ink(g,u-1,w,2,2,j%2?'#de8451':'#e3c078');
      }
      trace(g,-7,6,6,18,'#b3ae90');
      trace(g,6,2,6,18,'#313d3a');ink(g,6,15,1,4,'#bb8d5f');ink(g,5,2,2,1,'#abb5a8');
    }
    g.restore();
  }

  // A restored fastback. The stripe is continuous across the panels,
  // but the roof and louvres sit above the bonnet and short rear deck.
  function fastback(g,v,x,y,time,{ink,trace,bevel,mix}){
    const paint=v.color,k=v.visitor.k,cream=k&2?'#dfd7b5':'#d4d0bc';
    const stripe=mix(cream,paint,.2),edge=mix(paint,'#fff3d5',.35);
    const shadow=mix(paint,'#24323a',.52),steel='#9ca49e';
    for(const s of [-1,1]){
      const a=s<0?-3:1;
      ink(g,a,-19,3,11,stripe);ink(g,a+2,-19,1,11,mix(stripe,paint,.44));
      ink(g,a+x,-1+y,3,6,stripe);ink(g,a+x,-1+y,3,1,cream);
      ink(g,a+x,4+y,3,1,mix(stripe,shadow,.3));
      ink(g,a,15,3,4,stripe);
      // Flared arches and a thin chrome sill catch the passing light.
      trace(g,s*7,-15,s*9,-10,s<0?edge:shadow);
      trace(g,s*9,9,s*8,15,s<0?edge:shadow);
      ink(g,s*9,-1,1,9,shadow);ink(g,s*9,0,1,7,steel);
      ink(g,s*5,-13,1,3,shadow);
      ink(g,s*5,-14,1,1,edge);
      // Recessed headlamp bowl and a smaller amber driving lamp.
      const cx=s*6;
      bevel(g,cx-2,-19,5,4,1,'#303b40');
      ink(g,cx-1,-19,3,1,steel);ink(g,cx-1,-18,3,2,'#dedac1');
      ink(g,cx+1,-17,1,1,'#968971');
      ink(g,s*3-1,-21,3,2,'#414847');ink(g,s*3-1,-20,2,1,'#d9ac69');
    }
    // Louver blades follow the sloped rear glass, not the roof plane.
    for(let j=0;j<4;j++){
      const u=j/3,dx=Math.round(x*(1-u)),row=Math.round(5+y+(8-y)*u);
      const w=4+Math.round(2*u);
      ink(g,dx-w,row,2*w+1,2,'#253138');
      ink(g,dx-w,row,2*w+1,1,'#515d60');
      ink(g,dx-w+1,row,w,1,'#737f7b');
      for(const s of [-1,1])ink(g,dx+s*(w+1),row,1,2,s<0?edge:shadow);
    }
    // A shallow ducktail sits just ahead of the divided rear lamps.
    ink(g,-7,17,15,1,shadow);ink(g,-7,16,15,1,edge);
    for(const s of [-1,1])for(let j=0;j<3;j++){
      ink(g,s*(j+5),17,1,2,j===1?'#8f3730':'#c46b57');
    }
    ink(g,-4,19,9,1,steel);
  }

  // Ocean rescue truck passing between beaches. The long board rides
  // nose-forward on two padded crossbars, clear of the bed equipment.
  function beachPatrol(g,v,x,y,time,{ink,trace,bevel,mix}){
    const k=v.visitor.k,dx=Math.round(x*.55),dy=Math.round(y*.55);
    const stripe='#e2d9ba',dark='#29393d',red=mix(v.color,'#713727',.46);
    g.save();g.translate(dx,dy);
    bevel(g,-9,5,19,15,1,dark);ink(g,-7,6,15,13,'#4a5554');
    for(const s of [-1,1]){
      ink(g,s*9,-5,1,10,stripe);
      ink(g,s*8,6,1,13,'#b9b8a3');
      ink(g,s*9,7,1,9,red);
      for(let i=0;i<3;i++)ink(g,s*(3+i*2),20,1,1,stripe);
    }
    // An insulated first-aid chest and a coiled line sit below the rack.
    bevel(g,1,7,7,8,1,'#243234');bevel(g,1,6,7,7,1,'#96998a');
    bevel(g,1,6,6,6,1,stripe);ink(g,2,6,4,1,'#f0e9d8');
    ink(g,3,11,2,1,'#5b635e');
    bevel(g,2,13,5,5,1,'#a68352');ink(g,3,14,3,3,'#d5bc84');
    ink(g,4,15,1,1,dark);
    // Orange rescue tube clipped to the starboard bed rail.
    bevel(g,-6,7,6,11,2,'#8f4935');bevel(g,-6,7,5,10,2,'#d48345');
    ink(g,-5,9,1,6,'#efac68');ink(g,-3,10,1,4,'#ad5234');
    g.restore();
    g.save();g.translate(x,y);
    for(const row of [-4,10]){
      ink(g,-9,row,19,3,dark);ink(g,-8,row,17,1,'#a7afaa');
      for(const u of [-7,1,6])ink(g,u,row,2,2,'#586566');
    }
    // Faded fiberglass with a blunt nose and a squared-off tail.
    const sand=k&4?'#d5aa56':'#d2b565',sun='#edd18c',rail='#926438';
    for(let i=-16;i<17;i++){
      const w=i===-16?1:i< -13 || i>=15?2:3;
      ink(g,-3-w,i+2,2*w+2,1,'#16242d70');
      ink(g,-4-w,i,2*w+1,1,rail);
      ink(g,-4-w,i,2*w,1,sand);
      ink(g,-4-w,i,1,1,sun);
    }
    ink(g,-5,-15,2,2,sun);
    ink(g,-5,-11,2,22,'#edcc80');ink(g,-4,-10,1,21,'#c99951');
    for(const j of [-10,-8])ink(g,-7,j,6,1,'#b36539');
    for(const j of [-4,10]){
      ink(g,-7,j,7,1,dark);ink(g,-6,j,2,1,'#a9afab');
    }
    ink(g,-4,12,1,3,dark);ink(g,-3,13,1,2,'#687374');
    // Amber lenses remain unlit while travelling in regular traffic.
    ink(g,1,-5,7,3,dark);ink(g,2,-5,5,1,'#bea56b');
    ink(g,2,-4,2,1,'#d79355');ink(g,5,-4,2,1,'#d79355');
    g.restore();
  }
  function trim(g,v,x,y,t,brush){
    if(v.visitor.type==='convertible')convertible(g,v,x,y,t,brush);
    else if(v.visitor.type==='camper')camper(g,v,x,y,t,brush);
    else if(v.visitor.type==='fastback')fastback(g,v,x,y,t,brush);
    else if(v.visitor.type==='beachPatrol')beachPatrol(g,v,x,y,t,brush);
    else pickup(g,v,x,y,t,brush);
  }

  function gulls(g,c,left,far,t,{ink,trace}){
    // A pair of gulls trailing the fish truck glides out over the water
    // before the cart catches it. The birds keep flying if the truck stops.
    const b=c.visitors.birds;
    if(!b || t>b.at+8)return;
    for(let i=0;i<2;i++){
      const age=t-b.at+1.67-i*.31;
      const u=Math.min(1,Math.max(0,age/1.18)),turn=u*u*(3-2*u);
      const coast=age<=0?0:age<1.18?age*u*(1-.5*u):age-.59;
      const heading=turn*1.22;
      const x=b.x-left+14+i*14+Math.sin(age*2+i)*5+coast*82;
      const y=far-b.y-b.v*(t-b.start)+48+i*21+coast*36;
      if(y< -36 || y>g.canvas.height+36 || x< -25 || x>g.canvas.width+25)continue;
      const beat=age*10+i*2;
      const lift=(.4+.6*Math.cos(age*3.3))*Math.sin(beat);
      const spread=7.5-2.5*Math.max(0,lift),bend=3.5+lift*1.3;
      for(let shadow=1;shadow>=0;shadow--){
        g.save();
        g.translate(Math.round(x+shadow*9),Math.round(y+shadow*16));
        g.rotate(heading);
        if(shadow)g.globalAlpha=.22;
        const lower=shadow?'#202827':'#929f9c',upper=shadow?'#202827':'#dddccb';
        for(const side of [-1,1]){
          const tip=spread*side,joint=side*bend;
          trace(g,0,0,joint,-2,lower);trace(g,joint,-2,tip,2,'#394845');
          trace(g,0,-1,joint,-3,upper);trace(g,joint,-3,tip*.8,.4,upper);
        }
        ink(g,0,-3,1,6,upper);ink(g,1,-1,1,3,lower);ink(g,-1,2,3,1,upper);
        g.restore();
      }
    }
  }
  return {reset,book,trim,gulls};
})();
