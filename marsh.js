// Shallow backwaters in the swales between causeways. All dimensions are in
// world pixels. These are off the road, behind a dry berm on both banks.
const Marsh=(()=>{
  'use strict';
  const plots=new Map(),spacing=451;
  function hash(a,b){
    let n=Math.imul(a^Math.imul(b+70001,0x9e3779b1),0xa24baed5);
    n=Math.imul(n^(n>>>16),0x85ebca6b);
    return (n^(n>>>13))>>>0;
  }
  const clip=x=>Math.max(0,Math.min(1,x));
  const ease=x=>clip(x)*clip(x)*(3-2*clip(x));
  function locate(c,k){
    const s=hash(c.seed,k),y=k*spacing+82+((s>>>12)%218);
    if(y<c.forkEnd+195 || y>c.cityStart-560 && (c.legacy || c.lake || y<c.desertStart+720))return;
    if(Math.abs(y-5715)<233 || Math.abs(y-12780)<225 || Math.abs(y-8610)<151 ||
       [c.freewayStart-95,c.freewayStart+1550,c.freewayEnd+230].some(at=>Math.abs(y-at)<162))return;
    const j=c.interchangeAt(y,300);
    if(j && (Math.abs(y-j.bridge)<610 || Math.abs(y-j.start+193)<187))return;
    const id=[s,c.route,c.landAt(y),j?.key,j?.decision,c.cityStart,c.desertStart].join('/');
    if(plots.has(id))return plots.get(id);
    if(plots.size>=32)plots.delete(plots.keys().next().value);
    plots.set(id,null);
    const roads=c.roads(y),east=roads.at(-1),across=roads.at(-2),shore=c.landscape(y,1);
    const gap=east.left-across.right;
    if(s%100>=(gap>108?20:shore>.7?16:10))return;
    // One marsh per low-lying reach. Each candidate competes with its
    // neighbours, so a cluster can't reform as old tiles scroll away.
    for(let r=-4;r<=4;r++){
      if(!r)continue;
      const h=hash(c.seed,k+r);
      if(h%100<s%100 || (r<0 && h%100===s%100))return;
    }
    const roots=[];
    const plant=(x,y)=>roots.push({x,y});
    if(typeof Palms!=='undefined')Palms.roots(c,y-151,y+151,plant);
    if(y>11940)c.roadsideTrees(y-155,y+155,plant);
    const sites=[];
    // Islands between the mainline and connector allow a glimpse from
    // either side of the interchange. The rail and river bank stay clear.
    if(gap>=104){
      const mid=(across.right+east.left)*.5;
      const offset=(s&8?1:-1)*Math.min(13,(gap-94)*.28);
      sites.push([mid+offset,0],[mid-offset,0],[mid,0]);
    }
    if((gap<104 || s>>>30<2) && (y<c.freewayStart || c.landscape(y,2)<.05)){
      const x=roads[0].left;
      sites.push([x-91-(s>>>20)%16,-1],[x-142,-1]);
    }
    for(const [cx,side] of sites){
      const x=Math.round(cx);
      const w=(side?27:19)+(s>>>18)%12, h=34+(s>>>9)%45;
      const a=w+12,b=h+13;
      if(roots.some(p=>Math.abs(p.x-x)<a+14 && Math.abs(p.y-y)<b+14))continue;
      if(c.streetFixtures(y-b-8,y+b+8).some(p=>Math.abs(p.x-x)<a+8))continue;
      let clear=true;
      for(let wy=y-b;wy<=y+b+3;wy+=4){
        const r=c.roads(wy);
        if(side){
          // Reserve the entire lay-by width even before dispatch decides
          // whether to put a unit or a mechanic here.
          if(x+a>r[0].left-46 || c.landscape(wy,2)>.14 && wy>=c.freewayStart){clear=false;break;}
        }else{
          const island=c.dividerAt(r,r.length-1,wy);
          if(!island || island.concrete || x-a<island.left+10 || x+a>island.right-10){clear=false;break;}
        }
        if(c.terrainAt(x,wy)!=='grass'){clear=false;break;}
      }
      if(!clear)continue;
      const bird=hash(s,13);
      const pond={x,y,w,h,a,b,s,side,flock:bird%100<52?1+((bird>>>9)%5===0):0};
      plots.set(id,pond);
      return pond;
    }
  }
  function survey(c,near,far,add){
    if(far<c.forkEnd+50)return;
    for(let k=Math.floor((near-410)/spacing);k<=Math.floor((far+30)/spacing);k++){
      const p=locate(c,k);
      if(p && p.y-p.b<=far && p.y+p.b>=near)add(p);
    }
  }
  function mark(g,x,y,w,h,color){
    g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function line(g,x,y,dx,dy,color){
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))));
    g.fillStyle=color;
    for(let i=0;i<=n;i++)g.fillRect(Math.round(x+dx*i/n),Math.round(y+dy*i/n),1,1);
  }
  function tuft(g,x,y,key,depth){
    const dry=key%4===1,rise=depth?3:1;
    const stems=dry?['#716c49','#9a8a55','#b9a56d']:['#546e48','#799052','#9eab62'];
    const r=2+(key>>>10)%4;
    mark(g,x-r+2,y,2*r+1,2,depth?'#385e56':'#4c644c');
    mark(g,x+2,y+2,r,1,depth?'#436762':'#526b53');
    for(let i=-r;i<=r;i++){
      const f=hash(key,i),len=rise+1+f%5;
      const u=x+i,dy=(f>>5)&1,lean=(f>>>9)%4-2;
      line(g,u+1,y+dy,lean,-len,'#425b43');
      line(g,u,y+dy,lean,-len,stems[(f>>>7)%2]);
      if(f%3===2)mark(g,u+lean,y+dy-len,1,2,stems[2]);
      if(depth && (f>>>8)%9===3){
        line(g,u,y,lean,-8,'#86914f');
        mark(g,u+lean,y-10,1,3,'#8c6741');mark(g,u+lean,y-10,1,1,'#c09960');
      }
    }
  }
  function paint(p){
    const {s,w,h,a,b}=p;
    const surface=document.createElement('canvas');
    const W=surface.width=a*2+1,H=surface.height=b*2+1;
    const g=surface.getContext('2d'),pixels=g.createImageData(W,H);
    const data=new Uint32Array(pixels.data.buffer);
    const pale=s%3===1;
    const colors=['5f725e','677a58','718458','788755','87905c','8e9160',
      '646f4d','52674c','4f6e58','547863','577d70',
      pale?'57817a':'4e776e',pale?'54807d':'48706a',pale?'507b7b':'446b68',
      pale?'4c7879':'406564','779280','9fa977'];
    const palette=colors.map(c=>parseInt('ff'+c.slice(4)+c.slice(2,4)+c.slice(0,2),16));
    const shoots=[],pads=[],waves=[],roosts=[];
    const f=(s%191)*.09,scale=(s>>>18)%21*.01;
    // Vary the path of the low ground and the width of the two banks
    // separately. Pocket channels, undercut mud and floating vegetation
    // follow the same shoreline rather than concentric rings.
    for(let v=-h-8;v<=h+8;v++){
      const z=v/h,mid=Math.sin(z*4+f)*(.09+scale*.6)+Math.sin(z*8.2-f)*.048;
      const wide=.66+.11*Math.cos(z*6.5+f)+.09*Math.sin(z*11.1+f);
      const sand=Math.sin(v*.182+f);
      let best=-Infinity;
      const stop=v===(p.flock===1?-2:-11) || (p.flock===2 && v===11);
      for(let u=-w-7;u<=w+7;u++){
        const k=hash(u+s,v),x=u/w-mid;
        const curl=z+.053*Math.sin(x*5.7+f)+.031*Math.sin(x*8.1+v*.105);
        const d=(1-Math.sqrt((x/wide)**2+(curl/.855)**2))*w;
        const small=Math.sin(u*.6-v*.31+f)*.67+Math.sin(v*.415+u*.32)*.56+
          Math.sin(u*.256+v*.119-f)*1.39;
        const edge=d+small+((k>>>12)%7-3)*.21;
        if(edge< -11 || edge< -6 && (k%13)<-edge-5)continue;
        if(stop){
          const score=Math.min(edge,11)-Math.abs(u-(v<0?-5:5))*.4;
          if(score>best){best=score;roosts[v>0?1:0]=[u,v];}
        }
        const light=Math.sin(u*.29+v*.24-f)+sand*.53;
        let index;
        if(edge< -2){
          index=light<-.53?0:light<.27?1:light<.85?2:3;
          if(k%23===2)index=4;
        }else if(edge<0)index=light>.57?5:light>.08?4:6;
        else if(edge<1.4)index=light>.97?9:7;
        else if(edge<3.2)index=8;
        else if(edge<5)index=9;
        else if(edge<8)index=10;
        else{
          const channel=d+small*.5+light;
          index=channel<10?11:channel<14?12:channel<19?13:14;
          if(k%91===0)index=11;
          if((k>>>12)%72===7)waves.push([a+u,b+v,k]);
        }
        if(edge<3 && edge>-8 && light>-.35 && k%59===3)
          shoots.push([a+u,b+v,k,edge>0]);
        if(edge>4 && edge<10 && light<-.55 && k%114===66)
          pads.push([a+u,b+v,k]);
        if(edge>1 && edge<4 && k%34===1)index=15;
        if(edge<0 && k%97===6)index=16;
        data[(b+v)*W+a+u]=palette[index];
      }
    }
    g.putImageData(pixels,0,0);
    for(const [x,y,n] of pads){
      for(let i=0;i<6;i++){
        const v=hash(n,i),dx=x+v%7-3,dy=y+(v>>>8)%8-4;
        mark(g,dx+1,dy+1,3,2,'#3d6153');mark(g,dx,dy,3,2,'#719051');
        mark(g,dx,dy,2,1,'#96a866');
        if(v%33===9)mark(g,dx,dy-1,2,2,'#ddd8a4');
      }
    }
    for(const args of shoots)tuft(g,...args);
    p.waves=waves;p.art=surface;p.roosts=roosts;
  }
  function ring(g,x,y,r,opacity){
    g.globalAlpha=opacity;
    const dy=Math.round(.39*r),inner=Math.round(.58*r);
    for(const dir of [-1,1]){
      mark(g,x-r,y-1,1,2,'#99b6a3');mark(g,x+r,y-1,1,2,'#99b6a3');
      mark(g,x-inner,y+dir*dy,inner,1,'#bbcfad');
      mark(g,x+1,y+dir*dy,inner,1,'#a8c2ac');
    }
    g.globalAlpha=1;
  }
  // Egrets spring forward, tuck the neck and trail both legs. The wrist
  // leads the primaries on each downstroke, then opens into a short glide.
  function wader(g,x,y,n,t,age,dir){
    const pink=(n>>>15)%12===2;
    const sun=pink?'#e7b39e':'#eeebd3',back=pink?'#cd8c81':'#c9d1bc';
    const shade=pink?'#995e55':'#93a9a0',dark=pink?'#804f51':'#607b77';
    const feet='#374b47',bill=pink?'#b6b195':'#e1b658';
    const lift=ease(age/.55),neck=ease((age-.18)/.49),up=ease(age/1.42);
    const start=Math.max(0,age),rise=24*up;
    const swim=clip((age+.36)/.44),phase=(t+n%48)*3.3;
    const spread=ease(age/.22),beat=start*(14.3+n%13*.12)-1;
    const flap=spread*(1-.8*ease((age-1.02)/.75));
    const wx=dir*(start*20*ease(age/.8)+lift*3),wy=-start*50*ease(age/.72);
    if(age<.5){
      const r=(t*1.34+n)%1;
      ring(g,x,y,2+Math.round(4*r),.54*(1-r)*(1-lift));
    }
    if(age>0 && age<.64){
      ring(g,x,y,Math.round(2+10*age),.85*(1-age/.64));
      if(age<.26)for(let j=0;j<6;j++){
        const i=hash(n,j);
        mark(g,x+age*(i%37-18),y+age*((i>>>9)%47-24)-2*Math.sin(age*12),1,1,'#c3c9a7');
      }
    }
    const px=Math.round(x+wx),py=Math.round(y+wy-rise*.33);
    for(let pass=0;pass<2;pass++){
      const shadow=!pass;
      g.save();
      g.translate(px+(shadow?2+Math.round(rise*.68):0),py+(shadow?1+Math.round(rise*.78):0));
      g.scale(dir,1);
      if(shadow)g.globalAlpha=.38-.2*up;
      const tone=color=>shadow?'#1c342f':color;
      const body=-3+Math.round(swim*(1-lift)*2+flap*Math.sin(beat)*.75);
      const wing=(side)=>{
        const bend=Math.sin(beat),wrist=Math.sin(beat-.53);
        const span=spread*(9-2.5*flap*bend*bend);
        for(let i=0;i<=Math.ceil(span);i++){
          const u=i/Math.max(1,span),xx=side*i;
          const yy=body+Math.round(u*u*2.4-u*(2+flap*(bend*(1-u)+wrist*u)*4));
          const length=Math.round(4.5-1.7*u);
          mark(g,xx,yy,1,length,tone(u<.6?back:shade));
          mark(g,xx,yy-1,1,2,tone(sun));
          if(i%2===0)mark(g,xx,yy+length-1,1,1,tone(dark));
          if(i>span-1.4)mark(g,xx+side,yy+1,1,2,tone(back));
        }
      };
      for(const side of [-1,1]){
        const dx=Math.round(side*(1-lift));
        line(g,side,body+1,dx,2+6*lift,tone(feet));
        mark(g,side+dx,body+3+6*lift,1,2,tone(feet));
      }
      if(spread>0)wing(-1);
      mark(g,-2,body,5,3,tone(shade));
      mark(g,-1,body-1,3,5,tone(back));
      mark(g,-1,body-1,2,4,tone(sun));
      if(spread>0)wing(1);
      const sway=Math.round((1-neck)*Math.sin(phase));
      const head=Math.round(body-5+neck*2+(1-lift)*swim*2);
      line(g,0,body-1,-1,(head-body)*.5,tone(back));
      line(g,-1,body-2,2+sway,head-body+2,tone(sun));
      mark(g,sway,head-1,3,2,tone(sun));
      mark(g,sway+2,head-1,1,1,tone(feet));
      line(g,sway+3,head,Math.round(2*(1-neck)),Math.round(-neck*3),tone(bill));
      g.restore();
    }
  }
  function draw(g,c,left,far,width,height,t){
    survey(c,far-height-164,far+36,p=>{
      if(p.x+p.a<left-88 || p.x-p.a>left+width+88)return;
      if(!p.art)paint(p);
      const x=p.x-left,y=far-p.y;
      g.save();
      g.drawImage(p.art,x-p.a,y-p.b);
      const gust=1+(c.weather?.rain||0)*.53;
      for(const [u,v,n] of p.waves){
        const phase=t*(2.45+(n%13)*.13)+(n%27);
        const alpha=Math.sin(phase);
        if(alpha<.12)continue;
        g.globalAlpha=.32*alpha*gust;
        mark(g,x-p.a+u+Math.cos(phase)*1.4,y-p.b+v,1+(n>>>7)%4,1,'#b5cebd');
      }
      g.globalAlpha=1;
      for(let i=0;i<p.flock;i++){
        const n=hash(p.s,812+i);
        const dir=p.flock===2?(i?1:-1):p.side || (p.s%2?1:-1);
        const [dx,dy]=p.roosts[i];
        const approach=102+(p.s>>>8)%19;
        const trigger=(c.distance-p.y+approach)/Math.max(104,c.forwardSpeed)-i*.27;
        // Let an already startled bird clear the scene during an impact.
        const age=trigger+(trigger>0?t-c.elapsed:0);
        wader(g,x+dx,y+dy,n,t,age,dir);
      }
      g.restore();
    });
  }
  return {draw,survey};
})();
