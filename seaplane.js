// A little high-wing floatplane on a coastal hop. Distances are in the
// same world units as traffic. Flight never advances the road's random stream.
const Seaplane=(()=>{
  'use strict';
  const clamp=t=>Math.min(1,Math.max(0,t));
  function mix(seed,i){
    let h=seed^0x55fae173^Math.imul(i+1,0x9e3779b1);
    h=Math.imul(h^(h>>>16),0x7feb352d);
    h=Math.imul(h^(h>>>15),0x846ca68b);
    return (h^(h>>>16))>>>0;
  }

  // The two early corridors share a flight. Once out of town there's a
  // chance of seeing another crossing in a quiet gap between interchanges.
  // Reserve each pass before it enters the frame. If a pursuit clears while
  // the plane would already be overhead, don't suddenly pop one into view.
  let trip;
  function pose(c,left,far,width,height,clock){
    const d=c.distance;
    if(d<4360 || c.legacy || c.creature || c.ufo || c.onService ||
       d>c.cityStart-1010 && d<c.desertStart+1020)return null;
    const run=Math.floor((d-4000)/8950);
    const h=mix(c.seed,run);
    const site=5480+run*8950+h%2550;
    if(Math.abs(site-d)>825 || c.interchangeAt(site,900))return null;
    const coastal=run?c.landAt(site)===1:c.route==='river';
    const chance=run>1?(coastal?74:36):run?(coastal?21:10):(coastal?29:9);
    if((h>>>13)%100>=chance)return null;
    if(run===1 && (mix(c.seed,0)>>>13)%100<(c.route==='river'?29:9))return null;

    const pursuit=c.wanted>0 || c.air || c.backup || c.patrol && Math.abs(c.patrol.y-d)<600;
    if(!trip || trip.run!==run || trip.weather!==c.weather || trip.h!==h || clock<trip.start){
      trip={run,weather:c.weather,h,start:clock,
        blocked:pursuit || c.weather?.rain>.22 || c.state!=='run',hide:Infinity};
    }
    if(trip.blocked)return null;
    if(pursuit || c.state==='crash' || c.weather?.rain>.29)trip.hide=Math.min(trip.hide,clock);
    const opacity=clamp(1-(clock-trip.hide)*3.6);
    if(opacity<=0)return null;

    // The track just crosses the cart's wake. A slow climbing turn bends it
    // away on either side of the road. Derive the yaw from its tangent so the
    // floats follow the same curve as the wing, even when flying westbound.
    const t=(d-site)/Math.max(120,c.forwardSpeed)+clock-c.elapsed;
    const dir=h&128?1:-1,side=h&512?1:-1;
    const vx=dir*(159+(h>>>7)%73);
    const bend=side*(3+(h>>>11)%4),drift=(h>>>18)%5-2;
    const origin=run?-134:coastal?79:-172;
    const x=origin-left+vx*t;
    if(x< -194 || x>width+153)return null;
    const yaw=Math.atan2(vx,c.forwardSpeed+drift+bend*t);
    const bank=dir*side*(.12+.37*Math.cos(t*1.66+((h>>>19)%23-11)*.061));
    const altitude=65+9*Math.sin(t*.82+run)+8*Math.cos(t*.38);
    // Leave the cart clear and both wingtips in frame on short viewports.
    // A banked pass needs up to 70 pixels of the space behind the cart.
    const fit=clamp((height*.3-18)/70);
    const room=clamp((height-296)/124);
    const y=far-Math.round(d)+18+34*fit+room*20-drift*t-.5*bend*t*t;
    const scale=(.81+room*.105+altitude*.001)*fit;
    return {x,y,vx,bank,yaw,altitude,opacity,clock,t,tilt:.81+.19*room,
      sun:1-.7*(c.weather?.cloud||0),scale};
  }

  // Rasterise the airframe on the road's pixel grid. Local coordinates
  // point to starboard (u), aft (v) and upwards (z). The two pontoons,
  // upper wing and vertical fin move about the same roll axis at different
  // heights. Their silhouettes open and close as the pilot levels the wings.
  let layer,ctx,raster,rgba;
  const size=128,half=size/2;
  const ink=0x243638,blue=0x294458,slate=0x43606b,glass=0x7f9da0,
    glint=0xf5e8bb,salt=0xdad7b9,pale=0xc6cbc0,alloy=0x929f99,
    bronze=0x916135,ochre=0xb27b3d,amber=0xd8a64d,gold=0xe5b95e,light=0xeacb81;
  const packed=n=>0xff000000 | ((n&255)<<16) | (n&65280) | n>>>16;
  function render(p){
    if(!layer){
      layer=document.createElement('canvas');layer.width=layer.height=size;
      ctx=layer.getContext('2d');
      raster=ctx.createImageData(size,size);rgba=new Uint32Array(raster.data.buffer);
    }
    rgba.fill(0);
    const angle=p.yaw,cs=Math.cos(angle),sn=Math.sin(angle);
    const co=Math.cos(p.bank),si=Math.sin(p.bank);
    const k=p.scale;
    const proj=(u,v,z=0)=>{
      const xx=u*co+z*si,zz=z*co-u*si-.026*v;
      return [half+k*(xx*cs-v*sn),half+k*p.tilt*(xx*sn+v*cs-zz*.35)];
    };
    // Only convex panels. Fill half-open horizontal spans so shared seams
    // don't tear as the plane rolls between two native pixels.
    function panel(color,vertices){
      const points=vertices.map(a=>proj(...a)),col=packed(color);
      let lo=128,hi=0;
      for(const a of points){lo=Math.min(lo,a[1]);hi=Math.max(hi,a[1]);}
      for(let y=Math.ceil(lo);y<hi;y++){
        let l=128,r=0;
        for(let i=0,j=points.length-1;i<points.length;j=i++){
          const a=points[i],b=points[j];
          if((y<a[1])===(y<b[1]))continue;
          const x=a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);
          l=Math.min(l,x);r=Math.max(r,x);
        }
        if(l<r)rgba.fill(col,y*size+Math.ceil(l),y*size+Math.ceil(r));
      }
    }
    function seam(color,a,b){
      const [x,y]=proj(...a),[X,Y]=proj(...b);
      const steps=Math.ceil(Math.max(Math.abs(x-X),Math.abs(y-Y)))||1;
      const col=packed(color);
      for(let i=0;i<=steps;i++)rgba[Math.round(y+(Y-y)*i/steps)*size+Math.round(x+(X-x)*i/steps)]=col;
    }
    const sides=[-1,1];
    // Cross-braces, twin floats, and the narrow water rudders.
    for(const v of [-10,9]){
      seam(ink,[-11,v,-9],[11,v,-9]);
      seam(alloy,[-11,v-1,-8],[11,v-1,-8]);
    }
    for(const s of sides){
      const X=10*s,A=(u,v,z=-9)=>[X+u*s,v,z];
      panel(ink,[A(0,-24),A(3,-18),A(3,5),A(1,22),A(-1,22),A(-3,5),A(-3,-18)]);
      panel(slate,[A(.2,-23),A(2.1,-17),A(2,4),A(.6,20),A(-1,20),A(-2,1),A(-2,-16)]);
      panel(pale,[A(0,-22,-8),A(1.55,-16,-8),A(1.5,4,-8),A(0,19,-8),A(-1.7,5,-8),A(-1.6,-17,-8)]);
      seam(blue,A(0,20),A(0,23));
      seam(salt,A(-1,-17,-8),A(-1,7,-8));
      seam(ink,A(0,-9,-8),[s*4,-5,-1]);
      seam(ink,A(0,9,-8),[s*4,-4,-1]);
      seam(alloy,A(0,9,-8),[s*4,7,-2]);
      seam(slate,[0,-1,-3],[s*32,-4,4]);
      seam(slate,[0,4,-3],[s*32,0,4]);
      seam(alloy,A(-2,-12,-8),A(2,-12,-8));
      seam(alloy,A(-2,11,-8),A(1,11,-8));
      seam(blue,A(-2,-16,-8),A(2,-16,-8));
    }
    // Rounded tailplane with dark tips and separate elevators.
    for(const s of sides){
      const A=(u,v,z=1)=>[u*s,v,z];
      panel(ink,[A(0,25),A(14,27),A(17,29),A(17,33),A(15,36),A(0,36)]);
      panel(ochre,[A(0,26),A(14,28),A(16,30),A(16,33),A(14,35),A(0,35)]);
      panel(gold,[A(0,26),A(13,28),A(14,34),A(0,34)]);
      panel(blue,[A(11,27),A(14,28),A(16,30),A(16,33),A(14,35),A(11,35)]);
      seam(salt,A(10,28),A(10,34));seam(bronze,A(3,32),A(9,32));
    }
    // Tapered monocoque, cowling and cockpit.
    panel(ink,[[-5,-21],[-2,-23],[2,-23],[5,-21],[7,-10],[7,6],[2,36],[0,39],[-2,36],[-7,6],[-7,-10]]);
    panel(blue,[[-4,-21],[4,-21],[6,-9],[6,6],[1,36],[-1,36],[-6,6],[-6,-9]]);
    panel(ochre,[[-4,-21,1],[4,-21,1],[5,-9,2],[5,6,2],[1,34],[-1,34],[-5,6,2],[-5,-9,2]]);
    panel(amber,[[-4,-21,2],[3,-21,2],[4,-14,2],[4,6,3],[.5,33],[-1,33],[-4,6,3]]);
    panel(gold,[[-3,-21,2],[2,-21,2],[3,-13,2],[-3,-13,2]]);
    for(const s of sides){
      seam(salt,[s*5,7,2],[s,31,1]);
      seam(blue,[s*4,-20,1],[s*5,-11,1]);
    }
    seam(ink,[-4,-16,2],[4,-16,2]);seam(salt,[-4,-15,2],[3,-15,2]);
    panel(ink,[[-4,-14,3],[4,-14,3],[6,-7,3],[-6,-7,3]]);
    panel(slate,[[-3,-13,3],[3,-13,3],[5,-8,3],[-5,-8,3]]);
    seam(glass,[-3,-12,3],[3,-12,3]);seam(pale,[-3,-11,3],[-1,-11,3]);
    seam(blue,[0,-13,3],[0,-8,3]);
    seam(ochre,[-3,19,2],[2,19,2]);seam(light,[-3,20,2],[1,20,2]);
    seam(ink,[-2,11,4],[0,12,5]);
    panel(blue,[[0,22,1],[0,30,10],[0,34,11],[0,36,0]]);
    seam(gold,[0,22,1],[0,31,10]);seam(salt,[0,31,10],[0,34,11]);
    seam(ink,[0,34,11],[0,36,0]);

    // Broad high wing with a shallow dihedral. Rib caps and inspection
    // covers stay attached to the top skin through the entire turn.
    for(const s of sides){
      const A=(u,v)=>[s*u,v,5+Math.max(0,u-5)*.048];
      const lit=s*p.bank<0;
      panel(ink,[A(0,-9),A(39,-9),A(45,-7.5),A(48,-4),A(48,2),A(44,5),A(9,8),A(0,8)]);
      panel(ochre,[A(0,-8),A(40,-8),A(45,-6),A(47,-3),A(47,2),A(44,4),A(10,7),A(0,7)]);
      panel(lit?gold:amber,[A(0,-8),A(40,-8),A(43,2),A(11,6),A(0,6)]);
      panel(blue,[A(36,-8),A(40,-8),A(45,-6),A(47,-3),A(47,2),A(44,4),A(36,5)]);
      panel(salt,[A(33,-8),A(35,-8),A(35,5),A(33,5)]);
      panel(slate,[A(36,-8),A(40,-8),A(45,-6),A(46,-4),A(36,-5)]);
      seam(lit?salt:light,A(1,-8),A(33,-8));
      seam(glass,A(37,-8),A(42,-7));
      seam(bronze,A(6,3),A(33,1));seam(slate,A(36,1),A(46,0));
      seam(ochre,A(21,2),A(21,6));
      seam(ochre,A(8,-7),A(8,2));
      seam(amber,A(18,-5),A(18,1));seam(light,A(23,-6),A(23,1));
      seam(bronze,A(11,-4),A(12,-4));seam(light,A(11,-5),A(12,-5));
      seam(s>0?0x85ac91:0xcb6650,A(47,-3),A(47,-1));
    }
    seam(light,[-5,-7,5],[-5,4,5]);
    seam(ochre,[5,-7,5],[5,5,5]);seam(salt,[0,0,6],[0,2,7]);
    const wink=Math.exp(-((p.t+.27)**2)*85)*p.sun;
    if(wink>.15){
      const x=(p.bank>0?-1:1)*(16+p.t*29);
      const w=Math.ceil(8*wink);
      seam(glint,[x-w,-8,5],[x+w,-8,5]);
      if(wink>.61)seam(0xfff9d8,[x,-9,5],[x,-7,5]);
    }
    // A blurred prop disc seen edge-on with two polished blade tips.
    const blade=(a,n)=>[a*Math.cos(n),-24,a*Math.sin(n)];
    for(let i=0;i<2;i++){
      const n=p.clock*39+i*Math.PI;
      for(let j=3;j>=0;j--){
        const a=n-.13*j;
        const [x,y]=proj(...blade(10,a)),[X,Y]=proj(...blade(1.5,a));
        for(let m=0;m<10;m++){
          const ix=Math.round(x+(X-x)*m/10)+size*Math.round(y+(Y-y)*m/10);
          if(rgba[ix]>>>24===255)continue;
          const col=m===0?glint:m<4?pale:blue;
          rgba[ix]=(packed(col)&0xffffff)|((j?40:150)<<24);
        }
      }
    }
    seam(ink,[-1,-23],[1,-23]);seam(alloy,[-1,-24],[1,-24]);seam(glint,[-1,-25],[0,-25]);
    ctx.putImageData(raster,0,0);
  }
  function shadow(g,c,left,far,width,height,clock,quietMotion){
    if(quietMotion)return null;
    const p=pose(c,left,far,width,height,clock);
    if(!p)return null;
    // At flying height only a soft band of shade under the broad wing
    // reaches the ground. Keep it close on narrow screens and let it
    // contract as the wing banks. This pass falls underneath traffic.
    g.save();
    g.translate(p.x+p.altitude*.17,p.y+p.altitude*.12);
    g.scale(p.scale,p.scale*p.tilt);
    g.rotate(p.yaw);
    g.scale(48*Math.cos(p.bank),18);
    const shade=g.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'rgba(20,37,50,.20)');
    shade.addColorStop(.5,'rgba(20,37,50,.13)');
    shade.addColorStop(1,'rgba(20,37,50,0)');
    g.globalAlpha=p.opacity*p.sun;
    g.fillStyle=shade;
    g.fillRect(-1,-1,2,2);
    g.restore();
    return p;
  }
  function over(g,p){
    render(p);
    g.save();g.globalAlpha=p.opacity;
    g.drawImage(layer,Math.round(p.x)-half,Math.round(p.y)-half);
    g.restore();
  }
  return {shadow,over};
})();
