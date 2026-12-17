// One pop-up rotor on the shop lawn. The supply is beside the walk,
// aimed across the grass, with a stop on each end of its sweep.
const Sprinklers=(()=>{
  'use strict';
  function seed(c,roll){
    const key=roll(c.seed,90430);
    if(key%100>=25)return null;
    // Sidewalk ends at roadRight+14. The walkway to the shop begins
    // at y=2968. The furthest droplet stays clear of both.
    return {x:c.roadRight+19,y:2911+(key>>>12)%12,
      phase:(key>>>4)%97*.057,range:42+(key>>>20)%6};
  }
  function step(c){
    const s=c.sprinklers,dy=s.y-c.distance;
    if(dy< -520){c.sprinklers=null;return;}
    if(s.checked || dy>925)return;
    const f=c.weather.front;
    if(c.weather.wet>.1 || (f?.rain && f.start<c.elapsed+10 && f.stop>c.elapsed-10)){
      c.sprinklers=null;return;
    }
    s.checked=true;
  }
  // The time at which each drop left the nozzle determines its bearing.
  // The last few drops break up before reaching the lawn.
  function drop(s,t,i){
    const lane=i%4,u=(t/.43+i*.618034)%1;
    const scatter=Math.sin(i*31.3);
    const a=.84*Math.sin(s.phase+1.18*(t-u*.43))+scatter*.115*u;
    const reach=(s.range-lane*2.8+scatter*2)*u;
    return {x:s.x+reach*Math.cos(a),y:s.y+reach*Math.sin(a),
      z:(2.1+(29-2.2*lane)*u)*(1-u),u};
  }
  function draw(g,c,left,far,t){
    const s=c.sprinklers,x=s.x-left,y=far-s.y;
    if(!s.checked || y< -64 || y>g.canvas.height+74 || x< -82 || x>=g.canvas.width)return;
    g.save();
    // Sparse, uneven patches of denser grass near the landing zone.
    // The ground stays still as the head turns.
    for(let i=0;i<204;i++){
      const a=2.4*i,d=Math.sqrt(i/204);
      const dx=34+Math.round(Math.cos(a)*d*33);
      const dy=Math.round(Math.sin(a)*d*42);
      const px=x+dx,py=y+dy;
      g.globalAlpha=.15*(1-d*.84);
      g.fillStyle=i%4?'#275333':'#86984e';
      g.fillRect(px-3,py,6+i%5,3+i%6);
      g.globalAlpha=.24*(1-d*.65);
      g.fillStyle=i%3?'#384b3d':'#afba76';
      g.fillRect(px,py,1+i%3,1);
      if(i%6===0)g.fillRect(px+1,py-1,1,1);
    }
    g.globalAlpha=1;
    g.fillStyle='#39473a';g.fillRect(x-1,y,5,2);
    g.fillStyle='#243632';g.fillRect(x-1,y-2,2,3);
    g.fillStyle='#858c73';g.fillRect(x-1,y-2,2,1);
    const cx=g.canvas.width*.5,cy=g.canvas.height*.6+164;
    for(let i=0;i<58;i++){
      const p=drop(s,t,i),px=p.x-left,py=far-p.y,k=p.z/(405-p.z);
      g.globalAlpha=(.58-p.u*.31)*(i%4===0?1:.75);
      g.fillStyle=i%3?'#bcd3cd':'#e0f2e9';
      g.fillRect(Math.round(px+(px-cx)*k),Math.round(py+(py-cy)*k),1,1);
    }
    g.restore();
  }
  return {seed,step,draw};
})();
