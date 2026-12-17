// Two misaligned lawn heads cast a moving fan just over the curb.
// All of the water in a given arc came from the same rotating nozzle.
const Sprinklers=(()=>{
  'use strict';
  const sat=u=>Math.max(0,Math.min(1,u));
  function seed(c,roll){
    const key=roll(c.seed,90430);
    if(key%100>=25)return null;
    const y=(key&512?3018:2767)+(key>>>12)%35;
    const heads=[0,1].map(i=>({x:c.roadRight+19,y:y+i*99,
      phase:(key>>>5)%37*.17+i*2.65,range:49+(key>>>(i?8:19))%9}));
    return {heads,y,grip:1,tracks:[],touch:null};
  }
  const angle=(head,t)=>.93*Math.sin(head.phase+1.84*t);
  function step(c){
    const s=c.sprinklers,d=c.distance;
    if(d>s.y+580){c.sprinklers=null;return;}
    if(!s.checked){
      if(d<s.y-920)return;
      const f=c.weather.front;
      if(c.weather.wet>.18 || f?.rain && f.start<c.elapsed+8 && f.stop>c.elapsed-10){
        c.sprinklers=null;return;
      }
      s.checked=true;
    }
    if(d<s.y-84 || d>s.y+254)return;
    let wet=false;
    for(const head of s.heads){
      const dx=head.x-c.x,dy=d-head.y;
      // Only touch the rolling cart on the falling, wheel-height part
      // of a stream. Passing under the middle of an arc is safe.
      if(dx<1||dx>head.range+9||Math.abs(dy)>57)continue;
      for(let i=0;i<7;i++){
        const u=.72+.047*i,a=angle(head,c.elapsed-u*.34);
        const x=Math.cos(a)*u*head.range,y=Math.sin(a)*u*head.range;
        if((x-dx)**2/100+(y-dy)**2/180<1){wet=true;break;}
      }
    }
    if(wet){
      if(s.touch==null||c.elapsed-s.last>.44)s.touch=c.elapsed;
      s.last=c.elapsed;
    }
    const age=c.elapsed-(s.last??-Infinity);
    s.grip=1-.26*sat(1-age/.43);
    if(age<.43 && Math.floor(d)!==s.row){
      s.row=Math.floor(d);
      s.tracks.push({y:s.row,x:c.x,turn:c.turn,time:c.elapsed,age});
    }
  }
  function ground(g,c,left,far,t){
    const s=c.sprinklers;
    if(!s.checked)return;
    g.save();
    for(const h of s.heads){
      const x=h.x-left,y=far-h.y;
      if(y< -75||y>g.canvas.height+95)continue;
      // The two radii leave feathered, scalloped edges on the dark
      // asphalt. Keep the paint and sidewalk seams visible through it.
      for(let j=-46;j<=46;j++){
        const grain=Math.sin(j*.57+h.phase)+Math.sin(j*1.68)*.69;
        const end=Math.round(Math.sqrt(Math.max(0,(h.range+grain)**2-j*j)));
        const from=Math.max(Math.round(Math.abs(j)*.61-grain*1.4-4),-4);
        if(end<=from)continue;
        g.fillStyle='#152a3180';
        g.globalAlpha=.36*sat((end-from)/12);
        g.fillRect(x-end,y+j,end-from,1);
        if(from<19){
          // Runoff collects in the gutter and breaks around the lip.
          g.globalAlpha=.42;
          g.fillStyle='#263b43';
          g.fillRect(x-21,y+j,grain>0?3:2,1);
          if(j%6===1 || j%7===-3){
            g.fillStyle='#91b1b3';g.fillRect(x-20,y+j,1,2);
          }
        }
        g.globalAlpha=.33;
        if(end>from+10 && j%3===0){
          g.fillStyle='#89a6a775';
          g.fillRect(x-end+2,y+j,Math.round(2+grain),1);
        }
      }
      // Darken the patch of turf beneath the sprinkler head.
      g.globalAlpha=.56;
      g.fillStyle='#405641';
      for(let i=0;i<23;i++){
        const u=(i*7)%11-4,v=(i*11)%23-11;
        if(u*u+v*v*.34<37)g.fillRect(x+u,y+v,1+i%3,1);
      }
      g.globalAlpha=1;
      g.fillStyle='#31443b';g.fillRect(x-2,y,7,2);
      g.fillStyle='#233438';g.fillRect(x-1,y-3,3,4);
      g.fillStyle='#b79e66';g.fillRect(x-2,y-4,4,2);
      g.fillStyle='#59584b';g.fillRect(x-1,y-4,2,1);
    }
    g.fillStyle='#13292c';
    for(const v of s.tracks){
      g.globalAlpha=.6*sat(1-v.age/.43)*sat(1-(t-v.time)/2);
      for(const side of [-1,1]){
        const x=v.x+side*5*Math.cos(v.turn)-7*Math.sin(v.turn);
        g.fillRect(Math.round(x-left),far-v.y+7,2,2);
      }
    }
    g.restore();
  }
  function draw(g,c,left,far,t){
    const s=c.sprinklers;
    if(!s.checked)return;
    const cx=g.canvas.width*.5,cy=g.canvas.height*.6+164;
    g.save();
    for(const h of s.heads){
      const x=h.x-left,y=far-h.y;
      if(y< -74||y>g.canvas.height+96)continue;
      for(let j=0;j<82;j++){
        // The leading drops are compressed into a bright jet, then
        // separate into small beads as the stream loses pressure.
        const strand=j%3,u=(t/.34+j*.618034)%1;
        const grain=Math.sin(j*31.3);
        const a=angle(h,t-u*.34)+(.042*grain+(strand-1)*.094)*u;
        const reach=(h.range+grain*4-strand*2)*u;
        const z=(4+(36+grain*6)*u)*(1-u);
        const px=x-Math.cos(a)*reach,py=y-Math.sin(a)*reach;
        const lift=z/(405-z);
        g.globalAlpha=(.8-u*.41)*(strand===0?1:.74);
        g.fillStyle=strand===1?'#8fbfc7':strand===0?'#e0f3e9':'#bcd9da';
        g.fillRect(Math.round(px+(px-cx)*lift),Math.round(py+(py-cy)*lift),u<.32?2:1,1);
      }
      const a=angle(h,t-.34);
      for(let i=0;i<12;i++){
        const age=(i*.618+t*5)%1,u=a+.14*Math.sin(i*14);
        const radius=h.range-2+i%6+age*5;
        g.globalAlpha=.62*(1-age);
        g.fillStyle='#c6e3e0';
        g.fillRect(Math.round(x-radius*Math.cos(u)),Math.round(y-radius*Math.sin(u)-age*(1-age)*9),i%2+1,1);
      }
    }
    g.restore();
  }
  return {seed,step,ground,draw};
})();
