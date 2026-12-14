// A patch of standing water and a passing sea breeze. The painter and
// tyre contacts sample the same small, world-anchored depth map.
const Squall=(()=>{
  'use strict';
  function mix(h,i){
    h=Math.imul(h^Math.imul(i,0x9e3779b1),0x45d9f3b);
    h=Math.imul(h^(h>>>16),0x45d9f3b);
    return (h^(h>>>16))>>>0;
  }
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>clamp(x)**2*(3-2*clamp(x));
  const W=54,H=180;
  function ink(g,x,y,w,h,col){
    g.fillStyle=col;g.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function start(c,e){
    e.grip=1;e.wind=0;
    const key=e.key>>>0,dir=Math.sign(c.weather?.wind)||((key&1)?1:-1);
    if(e.kind==='wind'){
      e.gust={dir,force:48+(key>>>4)%7};
      return;
    }
    const side=Math.sign(e.safeX-e.x)||1;
    const p=e.pool={x:Math.round(e.x+side*9)-W/2,y:Math.round(e.y)+H/2,
      depth:new Uint8Array(W*H),foam:[],tracks:[],tyres:new Map(),flicks:[],serial:0};
    // A low spot between two worn tyre grooves. Deep water covers the
    // seam in places, with smaller broken fingers along the falling edge.
    const phase=(key%301)*.02;
    for(let j=0;j<H;j++){
      const v=j-H*.5,k=mix(key,j);
      const meander=2.7*Math.sin(.052*v+phase)+1.7*Math.cos(.146*v+phase);
      for(let i=0;i<W;i++){
        const u=(i-W*.5)*side-meander;
        const wave=.035*Math.cos(.5*u+.2*v)+.028*Math.sin(.38*v+.23*u)
          +.02*Math.cos(.68*u-.59*v)+((mix(k,i)%101)-50)*.0009;
        const main=1-(u/24)**2-(v/59)**2;
        const rut=.67-((u-8)/12)**2-((v+7)/94)**2;
        const shoulder=.52-((u+11)/12)**2-((v-14)/93)**2;
        const rim=Math.min(i,W-1-i,j,H-1-j)*.17;
        const d=Math.min(rim,Math.max(main,rut,shoulder)+wave*2.8+
          .10*Math.sin(v*.104-u*.193+phase));
        p.depth[j*W+i]=Math.round(255*clamp(d));
        if(d>.43 && mix(i,k+2)%64===1)p.flicks.push([i,j,k]);
      }
    }
  }
  const depthAt=(p,x,y)=>{
    const i=Math.round(x-p.x),j=Math.round(p.y-y);
    return i<0||i>=W||j<0||j>=H?0:p.depth[j*W+i]/255;
  };
  function wheel(c,e,body,side,cart){
    const p=e.pool,t=c.elapsed,v=cart?c.forwardSpeed:body.vy??body.speed;
    if(!Number.isFinite(v)||Math.abs(v)<9)return 0;
    const dir=Math.sign(v),axle=cart?7:body.club==='bike'?9:14;
    const angle=cart?c.turn:body.angle||0,co=Math.cos(angle),si=Math.sin(angle);
    const span=side*(cart?5:body.club==='bike'?1:8);
    const x=body.x+span*co+dir*axle*si,y=(cart?c.distance:body.y)-span*si+dir*axle*co;
    const d=smooth(depthAt(p,x,y)*2.7);
    let wheels=p.tyres.get(body);
    if(!wheels){if(!d)return 0;wheels={};p.tyres.set(body,wheels);}
    const tyre=wheels[side]??={last:t,when:-Infinity,d:0};
    if(d>0)tyre.last=t;
    const wet=clamp(1-(t-tyre.last)*1.21);
    if(!wet)return d;
    if(t-tyre.when>1.65/Math.abs(v)){
      const k=mix(e.key,p.serial++);
      // A rising sheet on entry, then a smaller steady wake along each
      // wheel. All droplets keep their launch point after the cart turns.
      if(d>.04){
        const rush=Math.min(1,Math.abs(v)/152);
        const fan=(.57+.43*d)*(.54+.46*rush)*(tyre.d<.15?1.28:1);
        const vx=(cart?c.velocity:body.vx||0)*.43;
        p.foam.push({x,y,t,side,vx,vy:v*.31,fan,k});
      }
      p.tracks.push({x,y,t,dir,wet,d,k});
      tyre.d=d;tyre.when=t;
    }
    return d;
  }
  function step(c,e,dt){
    if(e.gust){
      const d=c.distance-e.y,g=e.gust;
      const pressure=smooth((d+165)/95)*smooth((185-d)/116);
      e.wind=g.dir*g.force*pressure*(.93+.07*Math.sin(d*.057));
      return;
    }
    const p=e.pool;
    // Skip the traffic walk when both ends of the pool are off screen.
    if(Math.abs(c.distance-e.y)>720)return;
    for(const v of [...c.traffic,c.patrol,c.backup,...(c.feds||[])]){
      if(!v||v.wreck||Math.abs(v.y-e.y)>202||Math.abs(v.x-e.x)>69)continue;
      for(const s of [-1,1])wheel(c,e,v,s,false);
    }
    const a=wheel(c,e,c,-1,true),b=wheel(c,e,c,1,true),wet=Math.max(a,b);
    if(wet>.2 && !p.entered){
      // Differential drag pulls towards the wet caster. The seized
      // right wheel wins on an even entry. Never take steering away.
      p.entered=true;e.hit=c.elapsed;
      const sign=b+.10>=a?1:-1;
      e.kick(c,sign*(14+Math.min(10,Math.abs(a-b)*12)));
    }
    e.grip+=(1-.70*wet-e.grip)*(1-Math.exp(-dt*(wet>.08?23:7)));
    if(e.grip>.999)e.grip=1;
    if(p.foam.length && c.elapsed-p.foam[0].t>.55)p.foam=p.foam.filter(f=>c.elapsed-f.t<.4);
    if(p.tracks.length && c.elapsed-p.tracks[0].t>2)p.tracks=p.tracks.filter(f=>c.elapsed-f.t<1.8);
  }
  // Paint this surface once. The paint stripe underneath stays faintly
  // visible through shallow water. Dark margins give way to reflected sky.
  function waterSkin(p,key){
    const cv=document.createElement('canvas');cv.width=W;cv.height=H;
    const b=cv.getContext('2d'),data=b.createImageData(W,H);
    for(let j=0;j<H;j++){
      const k=mix(key,j);
      for(let i=0;i<W;i++){
        const index=j*W+i,d=p.depth[index]/255;
        if(!d)continue;
        const core=smooth((d-.05)/.42);
        const light=.5+.21*Math.sin(j*.087+i*.047)+.16*Math.cos(j*.183-i*.04)
          +.13*Math.sin(i*.45+j*.058+(key%51)*.23);
        const v=(k%13)-6+(mix(i,k)%7)-3;
        const level=core*(40+40*light+v);
        const rim=j>0&&p.depth[index-W]===0&&k%3===0?26:0;
        const n=index*4;
        data.data[n]=30+level+rim;
        data.data[n+1]=48+level*1.05+rim;
        data.data[n+2]=55+level*1.13+rim;
        data.data[n+3]=Math.round(55+140*smooth(d*3.9));
      }
    }
    b.putImageData(data,0,0);
    return cv;
  }
  function ground(g,c,e,left,far,time){
    if(e.gust){blow(g,c,e,left,far,time,false);return;}
    const p=e.pool;
    if(!p)return;
    const ox=p.x-left,oy=far-p.y;
    g.save();
    if(oy>=-H && oy<g.canvas.height){
      p.tile??=waterSkin(p,e.key);
      g.drawImage(p.tile,Math.round(ox),Math.round(oy));
      const rain=c.weather?.rain||0;
      for(const [x,y,k] of p.flicks){
        const phase=(time*(.66+(k%9)*.097)+(k>>>9)%37*.31)%1;
        const shimmer=Math.sin(phase*Math.PI);
        g.globalAlpha=(.15+.38*shimmer)*shimmer;
        ink(g,ox+x,oy+y,1+Math.floor(shimmer*(2+k%5)),1,'#c4d5d9');
        if(rain>.1 && k%3===0){
          const r=1+Math.round(phase*4);
          g.globalAlpha=rain*.76*(1-phase);
          ink(g,ox+x-r,oy+y,1,1,'#dbe3d7');
          ink(g,ox+x+r,oy+y,1,1,'#dbe3d7');
          ink(g,ox+x-1,oy+y+Math.round(r*.5),3,1,'#adcace');
        }
      }
    }
    for(const a of p.tracks){
      const age=time-a.t;
      if(age<0||age>1.8)continue;
      const x=a.x-left,y=far-a.y;
      g.globalAlpha=(1-age/1.8)*a.wet*(.19+.28*(1-a.d));
      ink(g,x-1,y,2+(a.k&1),2,'#172730');
      if(a.k%4===0)ink(g,x+1,y,1,1,'#829fa6');
      if(a.d && age<.43){
        g.globalAlpha=(.43-age)*a.d;
        const w=1+Math.round(age*17);
        ink(g,x-w,y,1,1,'#a8c7cf');ink(g,x+w,y,1,1,'#a8c7cf');
      }
    }
    g.restore();
  }
  const leaves=[
    ['#5e623d','#afb16c','#d4c57d'],['#825238','#b17c46','#deaf61'],
    ['#584b38','#897049','#b9975f'],['#545d43','#878956','#aab072']
  ];
  // A gust lifts several pockets of leaf litter. They cross the player's
  // line before the wind reaches full strength, and spill into the lee.
  function blow(g,c,e,left,far,time,high){
    const dir=e.gust.dir,origin=e.x-left;
    const age=time-e.at;
    const weight=smooth((age+2.68)/.71)*smooth((2.36-age)/1.09);
    if(!weight)return;
    g.save();
    for(let j=0;j<7;j++){
      const seed=mix(e.key+851,j),row=-226+j*68+(seed%21);
      const drift=age-row/174+.30+.18*Math.sin(j*1.53);
      if(drift< -1.64 || drift>1.91)continue;
      const breeze=dir*(164+((seed>>>8)%54));
      const px=origin+breeze*drift,py=far-e.y-row+12*Math.sin(drift*4+j*1.4);
      for(let i=0;i<17;i++){
        const k=mix(seed,i+219),rate=13+((k>>>21)%10);
        const angle=drift*rate+(k%76)*.1;
        const xx=px+((k>>>11)%149-74)*(1+drift*.24)+5*Math.sin(angle*.55);
        if(xx< -32 || xx>g.canvas.width+32)continue;
        const yy=py+((k>>>3)%52-26)+8*Math.cos(angle*.31);
        if(yy< -12 || yy>g.canvas.height+42)continue;
        const flutter=Math.cos(angle);
        const lift=(1+.96*Math.sin(angle*.54))*(2+((k>>>16)%6));
        const fade=weight*smooth((drift+1.64)/.46)*smooth((1.91-drift)/.55);
        if(!high){
          g.globalAlpha=fade*.26*(1-lift/24);
          ink(g,xx+1+lift*.36,yy+1+lift*.26,i===0?9:4,1,'#1f2824');
          if(i>7){
            // Fine grains stay on the road and move faster in the gust.
            g.globalAlpha=fade*.32;
            ink(g,xx-dir*6,yy-1,2,1,'#cbbea1');ink(g,xx-dir*14,yy+3,1,1,'#aaac93');
          }
          continue;
        }
        const y=yy-lift*.74;
        const [dark,mid,light]=leaves[(k>>>17)%4];
        g.globalAlpha=fade*.96;
        if(!i){
          // Curved centre rib with individual bladelets rolling edge-on.
          const bend=Math.sin(angle*.29);
          for(let n=0;n<13;n++){
            const x=xx+n*dir,h=y+bend*(n-6)*.55+Math.sin(n*.26)*flutter*2.7;
            ink(g,x,h,1,1,n<3?dark:mid);
            if(n%2 && n>1){
              const edge=n<7?2:1;
              ink(g,x+dir,h-edge*flutter,2,1,flutter>0?light:mid);
              ink(g,x+dir,h+edge*flutter,2,1,dark);
            }
          }
        }else if(i<10){
          const rise=Math.sin(angle*.64);
          ink(g,xx-dir,y,2,1,dark);
          ink(g,xx,y+rise,3,1,flutter>0?light:mid);
          if(i%3===0 || Math.abs(flutter)>.51)ink(g,xx,y+rise-flutter,2,1,mid);
          if(i%3===0){
            ink(g,xx+dir*2,y+2*rise,2,1,mid);
            ink(g,xx+dir*4,y+2*rise+flutter,1,1,light);
          }
        }else ink(g,xx,y,k%2+1,1,flutter>0?mid:light);
      }
    }
    g.restore();
  }
  function draw(g,c,e,left,far,time){
    if(e.gust){blow(g,c,e,left,far,time,true);return;}
    const p=e.pool;
    if(!p || !p.foam.length)return;
    g.save();
    for(const a of p.foam){
      const t=time-a.t;
      if(t<0||t>.38)continue;
      for(let i=0;i<3;i++){
        const k=mix(a.k,i),life=(.13+(k%102)*.002)*a.fan;
        const f=t/life;
        if(f>1)continue;
        const spread=a.side*(38+((k>>>10)%61))*a.fan;
        const x=a.x-left+t*(spread*(1-f*.22)+a.vx);
        const y=far-a.y-t*a.vy*(.58+((k>>>18)%9)*.11);
        const z=204*t*(life-t);
        g.globalAlpha=(1-f*f)*.24*a.fan;
        ink(g,x-1,y-z,3,3,'#9dbecc');
        g.globalAlpha=(1-f*f)*.88*a.fan;
        ink(g,x,y-z,1+(k%3===2?1:0),1,t<.15?'#e2f1e6':'#afced7');
      }
    }
    g.restore();
  }
  return {start,step,ground,draw};
})();
