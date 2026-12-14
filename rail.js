// Coastal freight. A train belongs to a stretch of track, independent of
// traffic generation. The cart can encounter either end of the same consist.
const Rail=(()=>{
  'use strict';
  function mix(n) {
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return (n^(n>>>16))>>>0;
  }
  // The blind end at the freight shed always receives a southbound train.
  // Later stretches can also host a northbound local the player overtakes.
  function schedule(j){
    if(j.from.land!==0)return null;
    const key=mix(j.key^0xd71958bc),early=j.start<20800;
    if(key%100>=(early?52:62))return null;
    const north=!early && ((key>>>8)%3===2);
    const count=4+(key>>>12)%(north?2:4);
    const anchor=j.start-(north?1170:864)-(key>>>17)%234;
    const ratio=(north?-.2:.29)+(north?-1:1)*((key>>>9)%11)*.01;
    return {key,north,count,anchor,ratio};
  }
  function box(g,x,y,w,h,col){
    g.fillStyle=col;g.fillRect(x,y,w,h);
  }
  function bevel(g,x,y,w,h,n,col){
    box(g,x+n,y,w-n*2,h,col);
    for(let i=0;i<n;i++){
      const k=n-i;
      box(g,x+i,y+k,1,h-k*2,col);box(g,x+w-i-1,y+k,1,h-k*2,col);
    }
  }
  const dark='#253033',steel='#566163',rim='#a9aaa0',gleam='#c6c4aa';
  const liveries=[
    ['#8c472f','#aa5938','#c3754c','#d69b6c','#e3bb76'],
    ['#38505c','#476579','#547489','#7494a0','#d3ae62'],
    ['#8f622d','#af7d36','#c69545','#d6aa61','#ded3ab'],
    ['#324f4d','#3e635d','#557e73','#749588','#e5c282']
  ];
  function frame(g,last,time){
    box(g,-2,-50,4,100,'#4b4940');
    for(const i of [-1,1]){
      box(g,-3,i*48-1,6,3,dark);
      for(const s of [-1,1]){
        // Triple axle trucks and the strips of daylight outside the frame.
        const x=s*7-2;
        box(g,x,i*33-9,4,19,'#292f2f');
        for(let a=-7;a<=7;a+=7)box(g,x-1,i*33+a-1,6,3,'#151f22');
      }
    }
    bevel(g,-11,-45,22,90,2,dark);
    box(g,-10,-42,20,84,'#424949');
    box(g,-10,-42,1,84,'#81847d');
    for(let y=-38;y<=38;y+=19)box(g,9,y,1,3,'#b99c6a');
    if(last){
      box(g,-3,-48,6,3,dark);
      box(g,-2,-48,3,2,time%1.2<.25?'#f08b6e':'#9c5144');
    }
  }
  function fan(g,x,y,time){
    bevel(g,x-6,y-6,13,13,4,'#747d76');
    bevel(g,x-5,y-5,11,11,3,dark);
    for(let a=0;a<6;a++){
      const t=time+a*Math.PI/3;
      for(let i=2;i<5;i++)box(g,x+Math.round(i*Math.sin(t)),y+Math.round(i*Math.cos(t)),1,1,steel);
    }
    box(g,x-1,y-1,3,3,'#929287');
  }
  function diesel(g,key,time,cloud){
    const [shade,paint,light,edge,cream]=liveries[(key>>>4)%4];
    // Twin ditch lights rake the ballast in the shadow of a passing cloud.
    g.save();
    for(let y=0;y<35;y+=2){
      g.globalAlpha=(.13+.18*cloud)*(1-y/35)**2;
      const half=3+(y>>2);
      for(const x of [-7,7])box(g,x-half,43+y,2*half,2,'#f3d99c');
    }
    g.restore();
    // Narrow hood, paired radiator fans, open walkways and the exhaust stack.
    bevel(g,-13,-45,26,90,2,dark);
    bevel(g,-12,-44,24,87,2,steel);
    for(const s of [-1,1]){
      const x=s*12-1;
      box(g,x,-40,1,80,rim);
      for(let y=-35;y<=36;y+=10)box(g,x-1,y,3,1,'#494e49');
      for(let i=0;i<3;i++)box(g,x-1,-44+i*2,3,1,gleam);
    }
    box(g,-8,-42,18,69,dark);
    box(g,-9,-43,17,65,shade);box(g,-9,-43,15,64,paint);
    box(g,-9,-43,2,64,edge);box(g,-8,-43,15,1,light);
    box(g,-8,-42,15,29,'#494f4b');
    for(const y of [-35,-21])fan(g,-1,y,time*4.2);
    box(g,-5,-11,10,7,shade);box(g,-6,-12,10,7,steel);
    box(g,-4,-10,6,3,'#151f22');
    for(let y=-2;y<15;y+=4){
      box(g,-6,y,11,1,shade);box(g,-6,y+1,11,1,light);
    }
    // Short hood, front glass, visor, air horn and pilot.
    bevel(g,-10,29,20,12,2,shade);box(g,-8,30,16,9,cream);
    box(g,-7,30,14,7,paint);box(g,-3,35,6,2,light);
    bevel(g,-13,17,26,19,3,dark);
    for(const x of [-11,1]){
      box(g,x,26,10,7,'#45626b');
      box(g,x,26,9,4,'#62818a');
      box(g,x+2,30,4,1,'#88a09b');
    }
    bevel(g,-13,14,25,14,2,shade);bevel(g,-13,13,24,13,2,light);
    box(g,-11,13,20,1,edge);box(g,-12,25,22,2,cream);
    box(g,-5,15,8,6,paint);box(g,-4,15,7,5,edge);
    for(let n=0;n<3;n++)box(g,5+n*2,18,1,3+n%2,dark);
    for(const x of [-10,8])box(g,x,39,3,2,'#ffe6a9');
    box(g,-2,38,4,2,'#fff1cc');
    for(let x=-10;x<10;x+=6)box(g,x,43,3,1,cream);
    g.save();
    for(let i=0;i<8;i++){
      const t=(time*1.8+i*.125)%1;
      const x=Math.round(-1+t*(1+3*Math.sin(time*3-t))),y=Math.round(-8-t*35);
      const r=1+Math.floor(5*t);
      g.globalAlpha=.18*(1-t);
      bevel(g,x-r,y-r,2*r+1,2*r+1,r>>1,'#283435');
    }
    g.restore();
  }
  function tanker(g,key){
    const tones=(key&8)?['#333d3f','#465052','#505c5f','#646e6d','#74807b']:
      ['#505758','#7f8580','#939992','#a8aa9d','#bbbcb2'];
    bevel(g,-12,-43,24,86,7,dark);
    bevel(g,-12,-44,23,85,7,tones[0]);
    bevel(g,-12,-44,20,84,7,tones[1]);
    bevel(g,-11,-44,16,83,6,tones[2]);
    bevel(g,-9,-44,8,81,4,tones[3]);box(g,-7,-41,3,77,tones[4]);
    for(const y of [-31,-17,15,29]){
      box(g,-11,y,22,1,tones[1]);box(g,-10,y+1,15,1,tones[3]);
      box(g,-12,y,2,3,'#c4a660');
    }
    box(g,-7,-8,15,16,dark);box(g,-6,-8,12,14,steel);
    bevel(g,-5,-7,10,10,3,dark);bevel(g,-4,-7,8,8,2,rim);
    bevel(g,-3,-6,6,6,2,'#6b766f');
    for(const x of [-8,7])box(g,x,-9,1,16,rim);
    box(g,-8,-9,16,1,gleam);
    for(let x=7;x<=12;x+=2)box(g,x,-4,1,7,dark);
  }
  function hopper(g,key){
    const [shade,paint,light,edge]=(key&4)?['#796e58','#a59c83','#bcb499','#cfc8ac']:['#656b65','#838c85','#a0a89e','#c3c5b7'];
    box(g,-12,-43,24,85,shade);box(g,-12,-44,22,84,paint);
    box(g,-9,-43,15,82,light);box(g,-11,-43,1,83,edge);
    for(let i=0;i<4;i++){
      const y=-42+i*20;
      box(g,-11,y,21,1,edge);box(g,-8,y+1,16,1,paint);
      box(g,-5,y+3,10,16,shade);box(g,-5,y+3,9,14,edge);
      box(g,-4,y+4,8,13,paint);box(g,-3,y+5,6,10,light);
      for(const x of [-6,4])box(g,x,y+8,2,3,steel);
      box(g,-10,y+3,2,3,'#a18059');
    }
    for(let i=0;i<8;i++)box(g,-12+i*3,39,1,5,dark);
  }
  function lumber(g,key){
    box(g,-11,-43,22,86,'#775c42');
    for(let i=0;i<3;i++){
      const y=-43+i*28;
      for(let k=0;k<7;k++){
        const h=mix(key+i*7+k);
        const color=['#b39770','#bca377','#968262','#ac8760'][h%4];
        const x=-11+k*3;
        box(g,x,y,3,26,color);box(g,x,y,1,25,'#ceaf83');
        box(g,x+1,y+3+(h>>>3)%16,1,3,'#917354');
      }
      for(const k of [4,20]){
        box(g,-11,y+k,22,2,'#4d5352');box(g,-10,y+k,19,1,'#778280');
      }
    }
    for(let y=-41;y<=42;y+=13)for(const x of [-12,10])box(g,x,y,2,2,'#be9653');
  }
  function gravel(g,key){
    const [shade,paint,light,edge]=liveries[(key>>>6)%4];
    box(g,-12,-44,24,86,shade);box(g,-12,-44,23,84,paint);
    box(g,-10,-42,19,80,'#3b403e');box(g,-8,-40,16,78,'#716d5e');
    for(let i=0;i<158;i++){
      const h=mix(key+i),x=(h>>>9)%16-8,y=(h>>>16)%76-40;
      const lit=(Math.abs(x+4)<4 && y%31<23);
      box(g,x,y,1+h%2,1+(h>>>2)%3,lit?(h&8?'#9d9680':'#b1a791'):(h&2?'#575954':'#827967'));
    }
    box(g,-12,-43,1,81,edge);
    for(let y=-44;y<=40;y+=28)box(g,-11,y,21,1,light);
  }
  function cargo(key,n) {
    // One of the three possible circular orders, starting at any car and
    // facing either way. The final two or three cars form a separate cut.
    const cut=n>4?mix(key):key;
    const order=orders[(cut>>>9)%orders.length];
    return order[((cut>>>1)+n*((cut&8)?1:3))%4];
  }
  const orders=[[tanker,lumber,hopper,gravel],[tanker,lumber,gravel,hopper],[tanker,hopper,lumber,gravel]];
  function draw(g,c,left,far,w,h,time,trackX){
    if(c.legacy||far<15700||c.creature||c.ufo)return;
    for(const j of c.interchanges){
      if(c.distance<j.start-2070 || c.distance>j.start+390)continue;
      const s=schedule(j);if(!s)continue;
      const {anchor,ratio,north,count,key}=s;
      const end=anchor+(anchor-c.distance-(time-c.elapsed)*c.forwardSpeed)*ratio;
      if(end>far+82||end+count*100<far-h-82)continue;
      const local=Math.max(end,Math.min(end+count*100,c.distance));
      const dx=trackX(local)+6-c.x;
      const range=Math.hypot(dx*.67,local-c.distance);
      if(range<395)c.railSound={dx,level:1-range/395,axles:(end-c.distance)/100};
      // Each car follows the chord between its own two trucks. Rounding the
      // rail bed once per row keeps the same one-pixel ties as the terrain.
      const poses=[];
      for(let i=0;i<=count;i++){
        const y=end+i*100, py=far-Math.round(y);
        if(py< -82 || py>h+82 || y<15240)continue;
        const a=trackX(y-34),b=trackX(y+34);
        const x=Math.round((a+b)*.5)+6-left;
        if(x< -28 || x>w+28)continue;
        const theta=Math.atan2(b-a,68);
        poses.push({x,y:py,theta,n:north?count-i:i});
      }
      for(const {x,y,theta} of poses){
        g.save();g.translate(x,y);g.rotate(theta);
        g.globalAlpha=.31;bevel(g,-6,-39,26,92,3,'#19272c');
        g.globalAlpha=.55;bevel(g,-11,-43,24,91,3,'#1c282b');g.restore();
      }
      for(const {x,y,theta,n} of poses){
        g.save();g.translate(x,y);g.rotate(theta);if(north)g.scale(1,-1);
        frame(g,n===count,time);
        if(n===0)diesel(g,key,time,c.weather?.cloud||0);
        else cargo(key,n)(g,mix(key+n));
        g.restore();
      }
    }
  }
  return {schedule,draw};
})();
