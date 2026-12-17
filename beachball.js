// A loose beach ball catches the wake behind a pickup. A volley can send
// it back toward the truck, or bank it off a concrete centre divider.
const BeachBall=(()=>{
  'use strict';
  const radius=6.16,gravity=148;
  const clamp=t=>Math.max(0,Math.min(1,t));
  const glide=(t,k)=>-Math.expm1(-t*k)/k;
  function start(c,e){
    e.ball={loose:0,phase:(e.key%251)*.025,flight:null};
  }
  // z is clearance under the shell. Restart the same trajectory at each
  // impact so debris keeps moving when the player crashes mid-volley.
  function pose(a,t){
    const age=Math.max(0,t-a.t),u=glide(age,a.drag);
    let z=a.z,up=a.up,dt=age,squash=0;
    for(let i=0;i<9;i++){
      const land=(up+Math.sqrt(up*up+2*gravity*z))/gravity;
      if(dt<land){
        z+=dt*(up-gravity*.5*dt);up-=gravity*dt;
        break;
      }
      up=.64*(gravity*land-up);z=0;dt-=land;
      squash=.19*clamp(up/25)*Math.sin(Math.PI*clamp(dt/.087));
      if(up<5){up=0;break;}
    }
    const slow=Math.exp(-age*a.drag);
    return {x:a.x+a.vx*u,y:a.y+a.vy*u,vx:a.vx*slow,vy:a.vy*slow,
      z,up,squash,spin:a.spin+a.twist*glide(age,.52)};
  }
  function contact(c,e,p,v,player){
    const dx=p.x-v.x,dy=p.y-(player?c.distance:v.y);
    if(Math.abs(dx)>32||Math.abs(dy)>42)return false;
    const h=player?6.4:v.model===2?12:8;
    if(p.z>=h)return false;
    const angle=(player?c.turn:v.angle)||0,ca=Math.cos(angle),sa=Math.sin(angle);
    const u=dx*ca-dy*sa,w=dx*sa+dy*ca;
    const sx=Math.max(0,Math.abs(u)-(player?6.2:v.halfWidth??10));
    const sy=Math.max(0,Math.abs(w)-(player?8.6:v.halfLength??21));
    const sz=Math.max(0,p.z+radius-h);
    if(sx*sx+sy*sy+sz*sz>radius*radius)return false;
    // A corner gives a glancing blow. A trailing ball cannot hit the
    // cart a second time, even if the air slows it back into our lane.
    const vx=player?c.velocity:v.vx||0,vy=player?c.forwardSpeed:v.vy||0;
    const closing=(vx-p.vx)*dx+(vy-p.vy)*dy;
    if(closing<=0)return false;
    const side=Math.sign(u)||1,edge=clamp(Math.abs(u)/11);
    const speed=Math.hypot(vx-p.vx,vy-p.vy);
    const b=e.ball;
    b.flight={...p,t:c.elapsed,vx:vx*.36+side*(43+edge*55),
      vy:vy+Math.sign(dy)*speed*(.65-.57*edge),up:42+clamp(speed/165)*30,
      twist:side*(8+edge*5),drag:1.92};
    if(player){
      e.hit=c.elapsed;
      b.tug=-side*(13+7*edge);
      e.kick(c,b.tug);
    }else{
      b.carHit=v;
      if(!v.wreck)v.lampsUntil=c.elapsed+.28;
    }
    return true;
  }
  function step(c,e){
    const b=e.ball,v=e.car,t=c.elapsed;
    if(!b.flight){
      if(v.wreck||v.brake||v.laneChange||v.swerve)return;
      const gap=v.y-c.distance,release=Math.min(181,148+Math.max(0,c.forwardSpeed-145)*.38);
      b.loose=clamp(1-(gap-release)/40);
      if(gap>release)return;
      const late=(release-gap)/Math.max(1,c.forwardSpeed-v.vy);
      const vy=Math.max(9,v.vy-29),x=v.x-3;
      // Fit the crosswind to the actual closing speed. Vary the landing
      // line within the passing lane, leaving clear asphalt to either side.
      let span=(release-33)/c.forwardSpeed;
      for(let i=0;i<3;i++)span=(release-33+vy*glide(span,.95))/c.forwardSpeed;
      const aim=e.safeX+(e.key>>>11)%10;
      b.release=t-late;
      b.flight={t:b.release,x,y:v.y-20-v.vy*late,z:6,up:36,
        vx:(aim-x)/glide(span,.95),vy,spin:b.phase-.69,twist:-6.2,drag:.95};
    }
    if(e.hit!=null){
      const u=clamp((t-e.hit)/.35),load=Math.sin(Math.PI*u)*(1-u);
      e.grip=1-.23*load;e.yaw=b.tug*.007*load;
    }
    const a=b.flight,p=pose(a,t);
    if(c.distance-p.y>180)return;
    // Only the raised concrete can reflect a ball, never paint or water.
    if(p.vx<0 && p.z<4 && p.y>=c.freewayEnd && c.crossoverClearance(p.y)<-8){
      const wall=c.roads(p.y)[1].left+radius;
      if(p.x<=wall&&p.x>wall-3){
        b.flight={...p,t,x:wall,vx:-p.vx*.7,up:Math.max(12,p.up),twist:5,drag:a.drag};
        return;
      }
    }
    if(e.hit==null && contact(c,e,p,c,true))return;
    if(p.z>=12 || b.carHit)return;
    for(const other of [...c.traffic,c.patrol,c.backup,...c.feds]){
      if(!other||other.disabled||other.club||other===v&&e.hit==null)continue;
      if(contact(c,e,p,other,false))break;
    }
  }

  // The panel seams are meridians on a rotating sphere. The vinyl glint
  // stays on the sunlit side as the six coloured panels turn under it.
  const cream=['#747975','#aaa99a','#d8d2b9','#efe7ce'];
  const panels=[['#733f3c','#a74d40','#c75a47','#da6653'],cream,
    ['#35515c','#386e80','#4b95aa','#5caec5'],cream,
    ['#84603d','#ba823c','#dea446','#f1c05f'],cream];
  function paint(g,x,y,z,spin,squash=0){
    const h=z+radius*(1-squash),scale=405/(405-h);
    const cx=Math.round(x+(x-g.canvas.width*.5)*(scale-1));
    const cy=Math.round(y+(y-g.canvas.height*.6-164)*(scale-1));
    const width=radius*scale*(1+squash*.55),depth=radius*scale*(1-squash);
    const tilt=.18+.31*Math.sin(spin*.61),s=Math.sin(tilt),c=Math.cos(tilt);
    const ca=Math.cos(spin),sa=Math.sin(spin);
    for(let j=-7;j<=7;j++)for(let i=-7;i<=7;i++){
      const u=i/width,v=j/depth,q=1-u*u-v*v;
      if(q<0)continue;
      const n=Math.sqrt(q),a=u*ca+v*sa,b=v*ca-u*sa;
      const pole=n*c+b*s;
      const index=Math.floor((Math.atan2(b*c-n*s,a)+Math.PI)*3/Math.PI)%6;
      const tones=pole>.984?cream:panels[index];
      const light=.71*n-.43*u-.53*v;
      const shade=q<.16?0:light<.10?0:light<.37?1:light<.74?2:3;
      g.fillStyle=light>.982?'#fff1d7':tones[shade];
      g.fillRect(cx+i,cy+j,1,1);
    }
  }
  function trim(g,v,ox,oy,t,{ink,trace}){
    const b=v.incident.ball,x=Math.round(ox*.5),y=Math.round(oy*.5);
    // Folded striped chair across the bed, with a canvas tie-down
    // fluttering loose at the corner of the tailgate.
    ink(g,x-6,y+6,13,5,'#243638');ink(g,x-6,y+6,12,3,'#49777a');
    for(const j of [-5,-1,3])ink(g,x+j,y+6,2,3,'#c0b99b');
    ink(g,x-6,y+5,13,1,'#9daba1');ink(g,x-6,y+9,13,1,'#8b9690');
    const flap=b.loose*Math.sin(t*23);
    trace(g,x+6,y+11,x+5-flap,y+15,'#b6925e');
    trace(g,x+5-flap,y+15,x+6+flap*2,y+18+b.loose*4,'#937146');
    if(b.flight)return;
    const u=b.loose*b.loose,m=g.getTransform(),dx=-3*u,dy=14+6*u;
    ink(g,x-4,y+13,10,5,'#273537');
    g.save();g.resetTransform();
    paint(g,m.e+m.a*dx+m.c*dy,m.f+m.b*dx+m.d*dy,3.6+2.4*u,b.phase-.69*u);
    g.restore();
  }
  function ground(g,c,e,left,far,t){
    const a=e.ball.flight;if(!a)return;
    const p=pose(a,t),h=p.z+radius;
    const x=Math.round(p.x-left+h*.51),y=Math.round(far-p.y+h*.56);
    g.save();g.globalAlpha=.46*clamp((t-e.ball.release)/.15)/(1+p.z*.058);
    g.fillStyle='#14242b';
    for(let j=-4;j<=4;j++){
      const w=Math.round(5.6*Math.sqrt(1-j*j/21));
      g.fillRect(x-w,y+j,2*w+1,1);
    }
    g.restore();
  }
  function draw(g,c,e,left,far,t){
    const a=e.ball.flight;if(!a)return;
    const p=pose(a,t);
    paint(g,p.x-left,far-p.y,p.z,p.spin,p.squash);
  }
  return {start,step,trim,ground,draw};
})();
