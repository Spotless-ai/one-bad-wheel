// The gull approaches from the water, matches the pickup for the grab
// and carries its prize back out over the inlet.
const LunchRun=(()=>{
  'use strict';
  const clamp=u=>Math.max(0,Math.min(1,u));
  function ease(u){u=clamp(u);return u*u*(3-2*u);}
  function start(c,e){
    e.release=null;
    e.bird={phase:(e.key%19)*.13,pass:null};
  }
  function step(c,e){
    const v=e.car,b=e.bird;
    if(b.pass || b.missed)return;
    if(v.wreck){b.missed=true;return;}
    const age=(103-(v.y-c.distance))/Math.max(48,c.forwardSpeed-v.vy);
    if(age> -3)b.approach={age,t:c.elapsed,x:v.x,y:v.y,speed:v.vy};
    if(v.y-c.distance>103)return;
    e.release=c.elapsed;
    b.pass={x:v.x,y:v.y,speed:v.vy};
  }
  function paint(g,x,y,w,h,color){
    g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function roll(g,x,y){
    const p=(dx,dy,w,h,color)=>paint(g,x+dx,y+dy,w,h,color);
    p(-3,-1,7,3,'#794730');p(-2,2,5,1,'#bc723a');
    p(-3,1,6,1,'#84a453');p(2,1,2,1,'#728c42');p(-2,1,2,1,'#bb4b34');
    p(-3,-1,7,2,'#d6964d');p(-2,-2,5,2,'#f3c776');
    p(-2,-2,2,1,'#f9e1a4');p(1,-2,1,2,'#df9c4c');
  }
  function trim(g,v,ox,oy,t){
    const e=v.incident;
    g.save();g.translate(Math.round(ox*.5),Math.round(oy*.5));
    // Ribbed bed with an open enamel cooler. The lid rests against the cab.
    const p=(...args)=>paint(g,...args);
    p(-7,6,15,14,'#324045');
    for(let x=-6;x<=6;x+=3)p(x,7,1,13,'#536164');
    for(const s of [-1,1])p(s*8,6,1,14,'#a9ada3');
    p(-5,10,12,10,'#253336');p(-6,10,12,9,'#813b30');
    p(-6,9,12,8,'#bd533e');p(-6,16,11,1,'#db694b');
    p(-5,9,10,7,'#d8cead');p(-4,10,8,5,'#49585a');
    p(-5,5,10,5,'#92a8a0');p(-4,6,8,3,'#e5ddc2');p(-5,5,10,1,'#faf0cb');
    p(-3,10,6,1,'#abbbb2');p(-4,11,2,3,'#829b9b');p(1,11,2,3,'#87a29f');
    p(-1,16,2,2,'#42494a');
    if(!e.release || t<e.release)roll(g,0,12);
    g.restore();
  }
  function gull(g,age,phase,shadow,carrying){
    const dark='#263337',p=(x,y,w,h,color)=>paint(g,x,y,w,h,shadow?dark:color);
    const effort=ease((age+.32)/.35)*(1-ease((age-.57)/.64));
    const bank=Math.exp(-3.6*(age-.19)**2);
    const stroke=Math.sin(age*16+phase)*(.29+.7*effort);
    const feather=Math.sin(age*16+phase-.85)*(.23+.76*effort);
    // Short forked tail, then articulated leading edges, elbow and primaries.
    p(-2,3,5,3,'#859497');p(-1,3,3,3,'#d7d9c9');
    for(const sign of [-1,1]){
      const span=1-.12*Math.abs(stroke)-bank*(sign>0?.29:.02);
      for(let j=0;j<14;j++){
        const u=j/13,outer=clamp((u-.44)/.56);
        const x=sign*(1+j*span);
        const y=-2.5*Math.sin(Math.PI*u)+3*outer*outer+u*(stroke+bank*sign*3)+feather*outer*2.6;
        const width=j<6?4:j<9?3:j<12?2:1;
        p(x,y-1,1,width+1,j>9?'#27353c':'#818f92');
        p(x,y-1,1,width,j>10?'#33414a':j>5?'#a8b7b8':'#c1ccc9');
        if(j<10 || j===12)p(x,y-1,1,1,j<6?'#f6f3dd':'#e6e9d9');
        if(j===10)p(x,y,1,1,'#526369');
      }
    }
    p(-1,-3,4,7,'#84949a');p(-2,-2,4,5,'#c2cdcb');
    p(-1,-4,3,7,'#efeede');p(-2,-5,4,3,'#fbf7e3');p(1,-4,1,1,dark);
    p(-1,-7,2,2,'#e7a23e');p(0,-7,1,1,'#b76632');
    if(!shadow && carrying)roll(g,0,-8);
  }
  let sheet=null;
  function layer(g,c,e,left,far,t,shadow){
    const v=e.car,b=e.bird;
    if(!b || !b.pass && !b.approach)return;
    const abort=!b.pass && (b.missed || c.state==='crash');
    const elapsed=abort?Math.max(0,t-b.approach.t):0;
    const age=b.pass?t-e.release:b.approach.age+elapsed;
    if(age< -2.95 || age>3.6)return;
    const curve=Math.sqrt(age*age+.0961);
    // A wreck makes the gull break off and climb, even during crash replay.
    const climb=ease(elapsed/.88);
    const dx=88*(curve-.31)+56*climb;
    const heading=Math.atan2(88*age/curve+98*Math.sin(Math.PI*clamp(elapsed/.88)),78);
    const along=b.pass?b.pass.y+b.pass.speed*age:abort?b.approach.y+b.approach.speed*elapsed:v.y;
    const x=(b.pass?.x??(abort?b.approach.x:v.x))+dx-left;
    const y=far-along+20-16*age;
    const z=5+44*ease(Math.abs(age)/1.23)+33*climb;
    const k=z/(405-z);
    const px=x+(shadow?z*.52:(x-g.canvas.width*.5)*k);
    const py=y+(shadow?z*.48:(y-g.canvas.height*.6-164)*k);
    if(px< -24 || px>g.canvas.width+24 || py< -24 || py>g.canvas.height+24)return;
    // Flatten the feathers into a tiny native sprite first. Rotating
    // individual strokes would blur the beak and darken the shadow.
    if(!sheet){
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=36;
      sheet=canvas.getContext('2d');sheet.translate(18,18);
    }
    sheet.clearRect(-18,-18,36,36);
    gull(sheet,age,b.phase,shadow,!!b.pass);
    g.save();g.translate(Math.round(px),Math.round(py));g.rotate(heading);
    if(shadow)g.globalAlpha=.37-.0036*z;
    else g.scale(1+k,1+k);
    g.imageSmoothingEnabled=false;
    g.drawImage(sheet.canvas,-18,-18);
    g.restore();
  }
  function ground(g,c,e,left,far,t){layer(g,c,e,left,far,t,true);}
  function draw(g,c,e,left,far,t){layer(g,c,e,left,far,t,false);}
  return {start,step,trim,ground,draw};
})();
