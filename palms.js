// Cabbage palms in the wide grass between the two approach roads, on
// the upland side of the causeway and on the older interchange islands.
const Palms=(()=>{
  'use strict';
  const plots=new Map(),art=new Map();
  const spacing=266,eye=405;
  function hash(a,b){
    let n=Math.imul(a^Math.imul(b,0x9e3779b1),0x7feb352d);
    n=Math.imul(n^(n>>>16),0x846ca68b);
    return (n^(n>>>15))>>>0;
  }
  // Survey once per plot. The same grass test and root are used on a
  // roll-off as when the trunk is painted, regardless of camera width.
  function survey(c,k){
    const n=hash(c.seed,k),y=k*spacing+21+n%143;
    const j=c.interchangeAt(y,190);
    const id=[n,c.route,j?.key,j?.decision,c.landAt(y),c.cityStart,c.dryLake].join('/');
    if(plots.has(id))return plots.get(id);
    if(plots.size>=48)plots.delete(plots.keys().next().value);
    const group=[];
    plots.set(id,group);
    if(y<c.forkEnd+180 || y>c.cityStart-460 && (c.dryLake || y<c.desertStart+580))return group;
    if(Math.abs(y-5715)<206 || Math.abs(y-12780)<180 || Math.abs(y-8610)<108)return group;
    if([c.freewayStart-95,c.freewayStart+1550,c.freewayEnd+230].some(s=>Math.abs(y-s)<134))return group;
    if(j && (Math.abs(y-j.bridge)<516 || Math.abs(y-j.start+193)<152))return group;
    const r=c.roads(y),west=r[0].left,east=r.at(-1).right;
    const gap=r.at(-1).left-r.at(-2).right,shore=c.landscape(y,1);
    const meadow=gap>104;
    if((n>>>11)%100>(meadow?82:shore>.5?73:53))return group;
    const trees=[];
    if(y>11940)c.roadsideTrees(y-108,y+170,(x,y)=>trees.push({x,y}));
    const ground=(x,wy)=>{
      if(c.terrainAt(x,wy)!=='grass')return false;
      if(trees.some(t=>Math.hypot(x-t.x,wy-t.y)<42))return false;
      for(const dy of [-33,0,33]){
        const h=wy+dy,p=c.roads(h),right=p.at(-1).right;
        if(x< p[0].left){
          if(x>p[0].left-62 || c.landscape(h,2)>.23&&x>p[0].left-86)return false;
        }else if(x>right){
          if(x<right+53 || x>c.bankX(h,right)-21)return false;
          // Allow for the siding and the fence along the through line.
          // Skip the turn-in, where both the line and fence change course.
          if(h>=15000 && c.landscape(h,0)>.04){
            if(h<16400){if(x>right+96)return false;}
            else if(h<18100 || c.landscape(h,0)<.99 || h>c.cityStart-1350 || x<right+106)return false;
          }
          if(c.landscape(h,2)>.18 && x<right+71)return false;
        }else if(x<p.at(-2).right+42 || x>p.at(-1).left-42)return false;
      }
      return true;
    };
    const bend=(n>>>4)%32;
    const sites=[];
    if(meadow){
      const offset=Math.min(gap-94,85);
      const inset=47+((n>>>16)%offset);
      sites.push((n&512)?r.at(-1).left-inset:r.at(-2).right+inset);
    }
    if(n&4 || !meadow){
      sites.push(east+55+bend*.54);
      if(y>18100)sites.push(east+107+bend);
    }
    sites.push(west-65-bend,west-100-bend);
    for(const x of sites){
      const base=Math.round(x);
      if(!ground(base,y))continue;
      const count=1+((n>>>6)%10<6)+((n>>>16)%10<2);
      for(let i=0;i<count;i++){
        const s=hash(n,i+7);
        const dx=i?(i===1?-1:1)*(8+s%28):0;
        const a=base+dx,b=y+(i?i*26+(s>>>8)%17:0);
        if(i && (!ground(a,b)||group.some(t=>Math.hypot(a-t.x,b-t.y)<27)))continue;
        group.push({x:a,y:b,seed:s,z:(i?32:48)+(s>>>11)%19,lean:(s>>>4)%11-5});
      }
      break;
    }
    return group;
  }
  function roots(c,near,far,plant){
    if(far<c.forkEnd+180)return;
    for(let k=Math.floor((near-234)/spacing);k<=Math.floor(far/spacing);k++){
      for(const t of survey(c,k))if(t.y>=near && t.y<=far)plant(t.x,t.y,t.seed,t);
    }
  }
  function surface(size){
    const cv=document.createElement('canvas');cv.width=cv.height=size;
    return cv.getContext('2d');
  }
  function mark(g,x,y,color,w=1){
    g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,1);
  }
  function line(g,x,y,u,v,color,w=1){
    const steps=Math.max(1,Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))));
    g.fillStyle=color;
    for(let i=0;i<=steps;i++)g.fillRect(Math.round(x+(u-x)*i/steps),Math.round(y+(v-y)*i/steps),w,1);
  }
  const greens=[
    ['#2b423c','#354f40','#47654b','#5f7b51','#85945c','#acb374'],
    ['#2d423a','#435641','#536c46','#75854c','#96a15a','#babe77'],
    ['#29403b','#354f41','#43644d','#58795b','#799565','#a0ae79']
  ];
  function leaf(g,seed,angle,reach,breadth,tone,palette){
    const dx=Math.cos(angle),dy=Math.sin(angle);
    const bend=((seed>>>6)%13-6)*reach*.033;
    const tip=(t,w)=>[32+dx*t-dy*w,32+dy*t+dx*w];
    const root=tip(reach*.36,-bend*.22);
    line(g,32,32,...root,palette[tone+1]);
    // Pleats radiate from a common heel. A few split leaflets droop or
    // break short at the edge. Light catches only one side of each fold.
    for(let p=-breadth;p<=breadth;p++){
      const h=hash(seed,p),u=p/breadth;
      const shade=palette[tone+((p&1)?0:1)];
      const len=reach*(1-u*u*.32)-((h>>>5)%4===0?2:0);
      const elbow=tip(len*.78,p*.67+bend*.42),end=tip(len,p+bend);
      line(g,...root,...elbow,shade);line(g,...elbow,...end,shade);
      if((p&1)===0 && p*dx<=0)line(g,...root,...elbow,palette[tone+2]);
    }
    line(g,...root,...tip(reach*.82,bend*.38),palette[tone+2]);
  }
  function crown(seed){
    if(art.has(seed))return art.get(seed);
    const layers=[surface(64),surface(64),surface(64)],shadow=surface(64);
    const colors=greens[(seed>>>16)%3];
    const r=seed%61*.103;
    for(let i=0;i<16;i++){
      const h=hash(seed,i),top=i>=10,level=i<5?0:top?2:1;
      const a=r+i*2.4+(h%23-11)*.016;
      const light=Math.cos(a)+Math.sin(a)<-.2;
      const tone=level+(light?1:0);
      const length=(level===0?21:level===1?16:9)+(h>>>8)%6;
      const breadth=level===0?4:level===1?4:3;
      leaf(layers[level],h,a,length,breadth,tone,colors);
    }
    const g=layers[2];
    for(let j=0;j<5;j++){
      const a=r+j*2.4;
      line(g,32,32,32+Math.cos(a)*5,32+Math.sin(a)*5,colors[j%2?5:3]);
    }
    for(const l of layers)shadow.drawImage(l.canvas,0,0);
    shadow.globalCompositeOperation='source-in';shadow.fillStyle='#243832';shadow.fillRect(0,0,64,64);
    const result={leaves:layers.map(l=>l.canvas),silhouette:shadow.canvas};
    if(art.size>=28)art.delete(art.keys().next().value);
    art.set(seed,result);
    return result;
  }
  function tuft(g,x,y,s){
    const colors=greens[s%3];
    for(let i=0;i<10;i++){
      const h=hash(s,i),a=i*2.4;
      const dx=Math.cos(a)*(4+h%6),dy=Math.sin(a)*(2+(h>>>6)%4);
      line(g,x,y,x+dx,y+dy,colors[0],2);
      line(g,x,y,x+dx,y+dy-1,colors[2+i%2]);
      line(g,x+dx*.6,y+dy*.6-1,x+dx+Math.sin(a)*2,y+dy-2-Math.cos(a)*2,colors[3+i%2]);
    }
  }
  function rootsAndLitter(g,x,y,seed){
    for(let j=0;j<24;j++){
      const h=hash(seed,j),a=h%628*.01,r=2+(h>>>9)%11;
      const u=x+r*Math.cos(a),v=y+r*Math.sin(a)*.68;
      mark(g,u,v,h&4?'#536656':'#788367',1+(h>>>11)%3);
    }
    for(let k=-3;k<=3;k++){
      const size=Math.round(5*Math.sqrt(1-k*k/13));
      mark(g,x-size,y+k,k>1?'#52614b':'#706c51',size*2+1);
    }
    mark(g,x-3,y+2,'#99835f',2);mark(g,x-4,y,'#827653',3);
    mark(g,x-1,y-1,'#514e3d',4);mark(g,x,y,'#514e3d',4);
  }
  let cast;
  function draw(g,c,left,far,width,height,time,night=0,sunset=0,hit,age,market=[]){
    const trees=market.slice();
    roots(c,far-height-128,far+100,(x,y,seed,p)=>{
      if(x>=left-140 && x<left+width+64)trees.push(p);
    });
    if(!trees.length)return;
    // Draw the grove by elevation. Perspective can put the foot of
    // another palm directly over a crown many metres above the grass.
    trees.sort((a,b)=>a.z-b.z || a.y-b.y || a.x-b.x);
    const cx=width*.5,cy=height*.60+164;
    const sprite=(ctx,art,x,y,size,h=size)=>ctx.drawImage(art,Math.round(x-size/2),Math.round(y-h/2),size,h);
    cast??=surface(150);
    g.save();g.imageSmoothingEnabled=false;
    const poses=[];
    for(const t of trees){
      const {x,y,z,lean,seed}=t,dx=x-left,dy=far-y;
      const wind=Math.sin(time*1.93+y*.024)*.74+Math.sin(time*1.11+x*.17)*.35+
        (c.weather?.rain||0)*(c.weather?.wind||0)*(1.4+.75*Math.sin(time*4+y*.012));
      const shake=hit?.seed===seed && age>=0 && age<1?Math.sin(age*24)*Math.exp(-age*3.2)*9:0;
      const leanX=lean+wind+shake,leanY=seed%7-3;
      const {silhouette}=crown(seed),size=Math.round(40+z*.27+(seed>>>8)%8);
      const tx=z*(.69+.6*sunset)+leanX,ty=z*(.46+.25*sunset)+leanY;
      cast.clearRect(0,0,150,150);cast.imageSmoothingEnabled=false;
      line(cast,18,18,18+tx,18+ty,'#243832',3);
      line(cast,18,19,18+tx,19+ty,'#243832',3);
      sprite(cast,silhouette,18+tx,18+ty,size,Math.round(size*.9));
      g.globalAlpha=.49*(1-night*.72);g.drawImage(cast.canvas,dx-18,dy-18);g.globalAlpha=1;
      const at=h=>{
        const k=eye/(eye-h),s=h/z;
        return [cx+(dx+leanX*s*s-cx)*k,cy+(dy+leanY*s-cy)*k];
      };
      poses.push({dx,dy,z,seed,at,size,wind});
    }
    for(const {dx,dy,seed} of poses){
      rootsAndLitter(g,dx,dy,seed);
      if(seed%3)tuft(g,dx+4,dy+1,seed);
      if(seed%5===2)tuft(g,dx-7,dy+5,seed>>>4);
    }
    for(const {dx,dy,z,seed,at} of poses){
      // Fibrous leaf bases remain along the upper trunk, above the
      // sun-bleached, closely ringed lower shaft.
      const [ax,ay]=at(z);
      const steps=Math.ceil(Math.hypot(ax-dx,ay-dy))+2;
      const acrossX=(dy-ay)/steps,acrossY=(ax-dx)/steps;
      const light=acrossX+acrossY>0?-1:1;
      for(let i=0;i<=steps;i++){
        const q=i/steps,[x,y]=at(q*z),band=Math.floor(q*z)%6;
        const boot=q>.56,w=boot||q<.12?2.45:1.86;
        const p=(d,color)=>mark(g,x+acrossX*d*light,y+acrossY*d*light,color,2);
        p(-w,'#3d473f');p(-w+1,'#5b5546');
        p(0,band<2?'#706556':'#94896d');
        p(w-1,boot?'#927951':band<2?'#8b7f64':'#aca082');
        p(w,boot?'#a98f61':band<2?'#a5987c':'#bfb395');
        if(boot)p(band<3?0:1,'#544d3b');
      }
    }
    for(const {z,seed,at,size,wind} of poses){
      const {leaves}=crown(seed);
      for(let i=0;i<3;i++){
        const h=z+i*2-3,[x,y]=at(h);
        sprite(g,leaves[i],x+(i-1)*wind*.6,y,Math.round(size*eye/(eye-h)));
      }
    }
    g.restore();
  }
  return {draw,roots};
})();
