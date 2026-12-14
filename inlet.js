// Small craft live in the channel, in the same coordinate system as the road.
// A separate hash keeps water traffic independent of the traffic RNG.
const Inlet=(()=>{
  'use strict';
  function mix(n){
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return (n^(n>>>16))>>>0;
  }
  function ink(g,x,y,w,h,color){
    g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function stroke(g,x,y,X,Y,color){
    const steps=Math.ceil(Math.max(Math.abs(x-X),Math.abs(y-Y)))||1;
    for(let i=0;i<=steps;i++)ink(g,x+(X-x)*i/steps,y+(Y-y)*i/steps,1,1,color);
  }
  // Pairs of divergent crests break into short wind-streaked eddies.
  // Their phase travels astern with the flow instead of scrolling with the hull.
  function wake(g,time,key,swell){
    const wash=time*40+key%997;
    for(let row=-14;row<94;row++){
      const t=(row+14)/108;
      const phase=row-wash;
      const foam=(1-t)**1.6;
      const beam=7+Math.min(3.2,(row+14)*.52)+Math.max(0,row+7)*.216;
      const trail=row-20;
      if(trail>=0){
        const width=2.6+trail*.082;
        const mid=.85*Math.sin(phase*.24)+.45*Math.sin(phase*.6);
        g.globalAlpha=.38*foam;
        ink(g,mid-width-1,row,Math.floor(width*2+3),1,'#a6c4b9');
        const jet=Math.sin(phase*.9+Math.cos(phase*.32))+.6*Math.sin(phase*.31);
        if(jet>-.68){
          g.globalAlpha=foam*(.82+jet*.18);
          ink(g,mid-width*.55,row,Math.ceil(width),1,'#dce0c9');
        }
      }
      for(const s of [-1,1]){
        const x0=phase+s*9;
        const ripple=Math.sin(x0*.37)+.52*Math.sin(x0*.82+s*phase*.12);
        const x=s*(beam+ripple*(.35+1.3*t));
        const curl=.55+.26*Math.sin(x0*.25)+.17*Math.cos(x0*.9);
        g.globalAlpha=foam*.62;
        ink(g,x-s*2,row,2,1,'#3e696e');
        g.globalAlpha=foam*(.34+curl*.65)*swell;
        ink(g,x,row,curl>.38?2:1,1,'#bfd3c3');
        if(curl>.69)ink(g,x+s*2,row,1,1,'#dee2ca');
        if(row>1 && ripple<.83){
          g.globalAlpha=foam*.53;
          ink(g,x-s*(3+.065*row),row,curl>.68?2:1,1,'#a0c3bb');
        }
        // Water sheets away from the chine, catching the light in short
        // bursts. Tie the thin spray to the same advancing wave fronts.
        if(row<9 && curl>.4){
          g.globalAlpha=foam*(.34+.3*curl);
          ink(g,x+s*2,row,1,1,'#c2d7c8');
        }
        if(row>20 && row<39 && ripple>.27){
          g.globalAlpha=foam*.45;
          ink(g,s*(6+.12*trail+.82*ripple),row,2,1,'#aec6b8');
        }
      }
    }
    g.globalAlpha=1;
  }
  function skipper(g,x,y,shirt,cap){
    ink(g,x-2,y-1,6,5,'#475252');
    ink(g,x-3,y,7,3,shirt);ink(g,x-3,y-2,1,3,'#b18967');
    ink(g,x+3,y-2,1,3,'#916d51');ink(g,x-1,y,3,2,'#ac8063');
    ink(g,x-1,y-3,3,3,cap);ink(g,x-1,y-4,2,1,cap);
  }
  const livery=['#51737a','#a06b51','#405465','#8c8b6b'];
  function hull(g,key,slow,side,swell){
    const accent=livery[(key>>>9)%4],length=slow?32:42;
    const stern=slow?14:19,bow=stern-length;
    const edge='#344e53',gel='#d7d5bf',deck='#b6b99f';
    // Broad, nearly square transom, a long taper towards the bow.
    for(let i=0;i<=length;i++){
      const y=bow+i;
      const w=Math.min(slow?7:9,1+Math.floor(Math.sqrt(i*4.9)),length-i+(slow?5:7));
      ink(g,-w+2*side,y+side*2,w*2+1,2,'#3d6365');
    }
    for(let i=0;i<=length;i++){
      const y=bow+i;
      const w=Math.min(slow?7:9,1+Math.floor(Math.sqrt(i*4.9)),length-i+(slow?5:7));
      ink(g,-w,y,w*2+1,1,edge);
      ink(g,1-w,y,w*2-1,1,accent);
      if(i<2||i===length)continue;
      ink(g,2-w,y,w*2-3,1,gel);
      if(i>4&&i<length-2){
        ink(g,3-w,y,w*2-5,1,'#838f81');
        ink(g,3-w+Math.max(0,side),y,w*2-6,1,deck);
      }
      if(w>4&&i<length-1)ink(g,(2-w)*side,y,1,1,'#ece2c7');
    }
    // Anchor hatch and recessed deck cleats.
    ink(g,-1,bow+2,3,2,'#6c807c');
    ink(g,-3,bow+7,7,3,'#889181');ink(g,-3,bow+6,7,3,'#c8c6af');
    ink(g,-1,bow+8,2,1,'#767f75');
    for(const s of [-1,1]){
      ink(g,(slow?5:7)*s,stern-5,1,2,'#606e64');
      ink(g,(slow?5:7)*s,bow+12,1,2,'#84918a');
    }
    // Transom bracket and dark outboard cowling.
    ink(g,-2,stern-1,5,5,edge);ink(g,-2,stern+2,6,4,'#2b4046');
    ink(g,-1,stern+1,4,5,'#46565a');ink(g,-1,stern+1,3,1,'#798687');
    ink(g,0,stern+4,3,1,accent);
    if(!slow){
      // Curved windscreen in front of the helm, leaning post and cooler aft.
      ink(g,-5,-7,12,10,'#8a9688');
      ink(g,-5,-8,11,8,'#e0ddc5');ink(g,-4,-7,9,4,'#445f65');
      ink(g,-4,-8,9,2,'#60848b');ink(g,-4,-8,4,1,'#94a9a6');
      ink(g,-3,-7,3,1,'#799a99');ink(g,-1,-6,2,1,'#638789');
      ink(g,-5,-7,1,3,'#4c696a');ink(g,5,-7,1,3,'#4c696a');
      ink(g,-3,-3,2,1,'#778980');ink(g,1,-3,3,2,'#444c50');
      ink(g,-4,5,10,3,'#767f73');ink(g,-4,4,10,2,'#dfd8bf');
      ink(g,-3,11,7,4,'#697f7b');ink(g,-3,10,7,3,'#9da99a');
      ink(g,-3,10,7,1,'#d1d1b5');ink(g,-1,13,2,1,'#545f5c');
      ink(g,-5,-12,2,2,'#9ea38d');ink(g,4,-12,2,2,'#9ea38d');
      skipper(g,1,2+swell,accent,'#c7be94');
    }else{
      ink(g,-4,8,9,3,'#7d8473');ink(g,-4,7,9,2,'#d3ceb3');
      ink(g,-4,3,4,3,accent);ink(g,-4,3,4,1,'#baa582');
      ink(g,-4,-6,9,3,'#939475');ink(g,-4,-6,9,1,'#bda787');
      skipper(g,1,-2,'#a57955','#d4c599');
      stroke(g,4,-4,12,-9+swell,'#4b5651');
      stroke(g,12,-9+swell,19,-11+swell,'#7e8d83');
      g.globalAlpha=.5;
      stroke(g,19,-10+swell,23,-6,'#b6c4af');
      ink(g,21,-5,5,1,'#8ba9a4');g.globalAlpha=1;
      ink(g,23,-6,1,1,'#c78454');
    }
  }
  function pass(g,c,left,far,width,height,time,site,key){
    const approach=site<c.freewayStart;
    if(site<far-height-400||site>far+400||c.interchangeAt(site,420))return;
    if(!approach && (c.landscape(site,1)<.999 ||
        site>c.cityStart-1450 && (c.dryLake || site<c.desertStart+500)))return;
    const slow=key%5===0,side=key&32?1:-1;
    const phase=time*.81+(key>>>12)%238;
    // Keep the boat on a straight local channel. The wake and hull have
    // room to pass a police lay-by even when the bank moves out to meet it.
    const travel=c.distance-site+(time-c.elapsed)*c.forwardSpeed;
    const lead=slow?Math.sin(phase*.3)*6:250*Math.tanh(travel*(.3+(key%9)*.015)/250);
    const worldY=site+side*lead;
    const x=(approach?250:61)+(key>>>11)%18+Math.sin(phase)*1.8-left;
    const y=far-worldY;
    if(y< -102||y>height+102||x< -38||x>width+38)return;
    const wind=Math.sin(phase*2.76)*.7;
    g.save();
    g.translate(Math.round(x),Math.round(y));
    if(side<0)g.scale(-1,-1);
    if(!slow)wake(g,time,key,.89+.1*wind);
    else{
      for(let i=0;i<3;i++){
        const u=(phase*.28+i/3)%1;
        g.globalAlpha=(1-u)*.44;
        for(const s of [-1,1])ink(g,s*(7+u*8)-2,9-u*9,5,1,'#a9bfb3');
      }
      g.globalAlpha=1;
      g.rotate(.14+.05*Math.sin(phase*.5));
    }
    hull(g,key,slow,side,wind);
    g.restore();
  }
  function draw(g,c,left,far,width,height,time){
    if(far<4900||left+width<32)return;
    const near=far-height;
    if(near<8600){
      const key=mix(c.seed^0x86351);
      if(key%10<7)pass(g,c,left,far,width,height,time,5440+(key>>>12)%2500,key);
    }
    if(far<15400)return;
    if(near<17800){
      const key=mix(c.seed^0x931cdf);
      if(key%10<7)pass(g,c,left,far,width,height,time,16020+(key>>>12)%1340,key);
    }
    // Only a fraction of open reaches have boats. Reserve both the channel
    // and the footprint of every bridge, pumping station and timber pier.
    for(let i=Math.max(17,Math.floor((near-400)/1320));i<=Math.floor((far+400)/1320);i++){
      const key=mix(c.seed^Math.imul(1753,i));
      if(key%100<52)pass(g,c,left,far,width,height,time,i*1320+240+(key>>>12)%840,key);
    }
  }
  return {draw};
})();
