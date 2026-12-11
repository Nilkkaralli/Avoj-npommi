// AIR DODGE 75 • Joulupukin kahdeksikko - original 3D mini-game
// Uses locally bundled Three.js; no licensed game assets or music.
import * as T from "./vendor/three.module.js";

export function createSantaMode({fx,onNotice,onFinish}) {
  const scene=new T.Scene();scene.background=new T.Color(0x09223b);scene.fog=new T.FogExp2(0x173d55,.006);
  const camera=new T.PerspectiveCamera(73,1,.1,360);
  scene.add(new T.HemisphereLight(0xc3ddff,0x354763,2.1));
  const moonlight=new T.DirectionalLight(0xd3eaff,2.9);moonlight.position.set(-25,38,5);scene.add(moonlight);
  const moon=new T.Mesh(new T.SphereGeometry(7,20,16),new T.MeshBasicMaterial({color:0xe9f7ff}));moon.position.set(44,59,-82);scene.add(moon);
  const mat={
    snow:new T.MeshStandardMaterial({color:0xb4e3eb,roughness:.89}),
    fir:new T.MeshStandardMaterial({color:0x0b644f,roughness:.96,flatShading:true}),
    fir2:new T.MeshStandardMaterial({color:0x155345,roughness:.96,flatShading:true}),
    wood:new T.MeshStandardMaterial({color:0x966448,roughness:.8}),
    red:new T.MeshStandardMaterial({color:0xc41d2e,metalness:.27,roughness:.41}),
    ruby:new T.MeshStandardMaterial({color:0xff5353,emissive:0x9a071d,emissiveIntensity:.75}),
    gold:new T.MeshStandardMaterial({color:0xffc653,metalness:.6,roughness:.26}),
    white:new T.MeshStandardMaterial({color:0xf8faf5,roughness:.87}),
    beige:new T.MeshStandardMaterial({color:0xf4cbb3,roughness:.8}),
    brown:new T.MeshStandardMaterial({color:0x906543,roughness:.84}),
    tan:new T.MeshStandardMaterial({color:0xb88c63,roughness:.8}),
    dark:new T.MeshStandardMaterial({color:0x24485b,roughness:.46}),
    black:new T.MeshStandardMaterial({color:0x131f25,roughness:.44}),
    ice:new T.MeshStandardMaterial({color:0x4db8d9,metalness:.4,roughness:.3,transparent:true,opacity:.76,side:T.DoubleSide,depthWrite:false}),
    beam:new T.MeshBasicMaterial({color:0x62dcec,transparent:true,opacity:.84}),
    light:new T.MeshBasicMaterial({color:0xffeb9e}),
    yellow:new T.MeshBasicMaterial({color:0xffa64a}),
    blue:new T.MeshBasicMaterial({color:0x98f1ff})
  };
  const m=(g,mt,p,x=0,y=0,z=0)=>{const a=new T.Mesh(g,mt);a.position.set(x,y,z);p.add(a);return a};
  const sphere=(p,mt,r,x,y,z)=>m(new T.SphereGeometry(r,10,8),mt,p,x,y,z);
  const box=(p,mt,xs,ys,zs,x,y,z)=>m(new T.BoxGeometry(xs,ys,zs),mt,p,x,y,z);
  const tube=(p,mt,pts,rad=.08)=>m(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>new T.Vector3(...a))),20,rad,6,false),mt,p);
  const floor=m(new T.PlaneGeometry(230,220),mat.snow,scene,0,-1.7,0);floor.rotation.x=-Math.PI/2;
  const lake=m(new T.CircleGeometry(22,52),new T.MeshStandardMaterial({color:0x1e6a90,roughness:.2,metalness:.4}),scene,0,-1.62,0);lake.rotation.x=-Math.PI/2;
  // A true 3D lemniscate: the two lanes cross at different heights.
  const TWOPI=2*Math.PI, TRACK_WIDTH=4.15,PATH_SAMPLES=520;
  function point(t){
    const u=((t%TWOPI)+TWOPI)%TWOPI;
    return new T.Vector3(24*Math.sin(u),8.8+3.0*Math.cos(u)+.85*Math.sin(2*u),38*Math.sin(2*u));
  }
  function frame(t){
    const p=point(t),ahead=point(t+.0025),behind=point(t-.0025);
    const tangent=ahead.sub(behind).normalize();
    const lateral=new T.Vector3(-tangent.z,0,tangent.x).normalize();
    return {p,tangent,lateral};
  }
  function locate(t,lane=0,alt=0){
    const f=frame(t);return f.p.addScaledVector(f.lateral,lane).add(new T.Vector3(0,alt,0));
  }
  const routeVerts=new Float32Array((PATH_SAMPLES+1)*2*3),routeIdx=[];
  for(let i=0;i<PATH_SAMPLES;i++){const j=i*2;routeIdx.push(j,j+1,j+2,j+1,j+3,j+2)}
  for(let i=0;i<=PATH_SAMPLES;i++){const f=frame(i/PATH_SAMPLES*TWOPI);
    for(let k=0;k<2;k++){const a=f.p.clone().addScaledVector(f.lateral,k===0?-TRACK_WIDTH:TRACK_WIDTH);
      const n=(i*2+k)*3;routeVerts[n]=a.x;routeVerts[n+1]=a.y;routeVerts[n+2]=a.z}}
  const roadGeo=new T.BufferGeometry();roadGeo.setAttribute("position",new T.BufferAttribute(routeVerts,3));roadGeo.setIndex(routeIdx);roadGeo.computeVertexNormals();
  m(roadGeo,mat.ice,scene);
  const centerLine=[],edgeLeft=[],edgeRight=[];
  for(let i=0;i<=400;i++){const t=i/400*TWOPI,f=frame(t);
    centerLine.push(f.p.clone().add(new T.Vector3(0,.12,0)));
    edgeLeft.push(f.p.clone().addScaledVector(f.lateral,-TRACK_WIDTH).add(new T.Vector3(0,.14,0)));
    edgeRight.push(f.p.clone().addScaledVector(f.lateral,TRACK_WIDTH).add(new T.Vector3(0,.14,0)))}
  for(const [a,mt,thick] of [[edgeLeft,mat.blue,.1],[edgeRight,mat.blue,.1],[centerLine,mat.gold,.045]]){
    const path=new T.CatmullRomCurve3(a,false,"centripetal");
    m(new T.TubeGeometry(path,450,thick,5,false),mt,scene);
  }
  // Lit pylons make the flying track visible without filling the whole screen.
  for(let i=0;i<44;i++){const t=i/44*TWOPI,f=frame(t);
    for(const dir of [-1,1]){const v=f.p.clone().addScaledVector(f.lateral,dir*(TRACK_WIDTH+.25));
      const pole=m(new T.CylinderGeometry(.085,.085,1.3,6),mat.gold,scene,v.x,v.y+.6,v.z);
      sphere(scene,i%3?mat.blue:mat.yellow,.22,v.x,v.y+1.3,v.z);}}
  const trees=[];
  for(let i=0;i<72;i++){
    const a=i*2.399963,rad=42+Math.sqrt(i/72)*52,x=Math.cos(a)*rad,z=Math.sin(a)*rad;
    const g=new T.Group();box(g,mat.wood,.39,1.4,.39,0,.7,0);
    for(let k=0;k<3;k++){const h=2.2-k*.37,cone=m(new T.ConeGeometry(1.75-k*.3,h,7),k%2?mat.fir2:mat.fir,g,0,1.4+k*.85,0);cone.rotation.y=k*.3}
    g.position.set(x,-1.6,z);scene.add(g);trees.push(g)
  }
  for(let i=0;i<18;i++){
    const a=i*2.4,r=29+i%4*11,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const house=new T.Group();box(house,i%2?mat.wood:mat.dark,3.8,3,3.4,0,1.5,0);
    const roof=m(new T.ConeGeometry(3.4,2.2,4),mat.red,house,0,4.0,0);roof.rotation.y=Math.PI/4;
    for(const xx of [-1,1])box(house,mat.light,.8,.8,.08,xx,1.9,1.75);
    house.position.set(x,-1.5,z);house.rotation.y=a;scene.add(house)
  }
  const snowfall=new T.BufferGeometry(),dots=new Float32Array(400*3);
  for(let i=0;i<400;i++){dots[i*3]=(Math.random()-.5)*95;dots[i*3+1]=Math.random()*65;dots[i*3+2]=(Math.random()-.5)*105}
  snowfall.setAttribute("position",new T.BufferAttribute(dots,3));
  const snow=new T.Points(snowfall,new T.PointsMaterial({color:0xffffff,size:.38,transparent:true,opacity:.7,sizeAttenuation:true}));scene.add(snow);
  function sleigh(parent,scale=1){
    const g=new T.Group();parent.add(g);g.scale.setScalar(scale);
    box(g,mat.red,2.7,.78,3.9,0,0,.75);box(g,mat.gold,2.8,.22,.21,0,.37,-1.1);box(g,mat.gold,2.8,.22,.21,0,.37,2.45);
    for(const side of [-1,1]){
      tube(g,mat.gold,[[side*1.04,-.75,-1.7],[side*1.04,-.91,-.4],[side*1.07,-.92,1.6],[side*1.1,-.68,2.85],[side*1.1,-.3,3]],.13);
      box(g,mat.gold,.13,.65,.13,side*1.02,-.26,-.6);
      box(g,mat.gold,.13,.65,.13,side*1.02,-.26,1.8);
    }
    const rider=new T.Group();rider.position.set(0,.8,1.05);g.add(rider);
    sphere(rider,mat.red,.82,0,.55,0);sphere(rider,mat.beige,.49,0,1.38,-.16);sphere(rider,mat.white,.48,0,1.15,-.48);
    const hat=m(new T.ConeGeometry(.53,.95,10),mat.red,rider,0,2.12,-.15);hat.rotation.z=-.22;sphere(rider,mat.white,.21,.21,2.55,-.15);
    for(const side of [-1,1]){sphere(rider,mat.white,.36,side*.54,1.39,-.07);
      const glove=sphere(rider,mat.black,.27,side*.91,.72,-.25);}
    const gifts=[[-.62,.65,2.1],[.55,.65,1.96],[0,1.17,2.22]];for(let i=0;i<3;i++){const [x,y,z]=gifts[i];box(g,i%2?mat.gold:mat.ruby,.8,.67,.8,x,y,z);box(g,mat.white,.12,.7,.82,x,y,z)}
    // Two stylised reindeer flying in front of the sleigh.
    const reindeer=[];
    for(const side of [-1,1]){
      const deer=new T.Group();deer.position.set(side*.78,.17,-3.3);g.add(deer);
      const torso=sphere(deer,mat.tan,.7,0,0,-.55);torso.scale.set(.7,.57,1.4);
      sphere(deer,mat.tan,.42,0,.35,-1.55);
      const neck=box(deer,mat.brown,.35,1,.35,0,.28,-1.46);neck.rotation.x=.38;
      for(const sx of [-1,1]){
        tube(deer,mat.brown,[[sx*.2,.75,-1.7],[sx*.48,1.35,-1.82],[sx*.8,1.61,-2.02]],.065);
        for(const z of [-1.0,.1]){const foot=box(deer,mat.brown,.15,.85,.16,sx*.28,-.65,z);foot.userData.leg=true;foot.userData.legphase=z}
      }
      sphere(deer,mat.ruby,.16,0,.29,-2.02);
      reindeer.push(deer);
    }
    g.userData.deer=reindeer;
    return g;
  }
  const player=new T.Group();scene.add(player);const sleighMesh=sleigh(player,.8);
  const crowd=[],crowdTypes=["hanhi","tonttureki","drone","porokärry"];
  function makeGoose(group){
    const torso=sphere(group,mat.white,.65,0,0,0);torso.scale.set(.75,.7,1.4);
    sphere(group,mat.white,.3,0,.43,-.72);m(new T.ConeGeometry(.19,.62,8),mat.gold,group,0,.35,-1.16).rotation.x=-Math.PI/2;
    for(const dir of [-1,1]){const wing=box(group,mat.white,1.4,.11,.5,dir*.87,.18,.1);wing.userData.wing=true;wing.userData.dir=dir}
  }
  function makeCrowd(type){
    const group=new T.Group();if(type==="hanhi")makeGoose(group);
    else if(type==="tonttureki"){const s=sleigh(group,.48);s.position.y=.2;}
    else if(type==="porokärry"){const s=sleigh(group,.55);s.position.y=.3;s.scale.z*=.8}
    else {sphere(group,mat.dark,.75,0,0,0);const eye=sphere(group,mat.ruby,.34,0,0,-.5);
      for(const d of [-1,1]){box(group,mat.gold,1.1,.15,.28,d*.9,.05,.22);sphere(group,mat.blue,.18,d*1.45,.05,.22)}}
    return group
  }
  function initTraffic(){
    for(const o of crowd)scene.remove(o.g);crowd.length=0;
    for(let i=0;i<27;i++){
      const type=crowdTypes[i%crowdTypes.length],dir=i%4===0?-1:1;
      const obj={g:makeCrowd(type),type,dir,t:(i/27*TWOPI+.18)%TWOPI,speed:(dir===-1?.085:.10)+Math.random()*.09,
        lane:(Math.random()-.5)*6.5,hit:false,prevDist:99,bob:Math.random()*7,passed:false};
      obj.g.scale.multiplyScalar(type==="hanhi"?1.05:type==="drone"?1:.92);
      scene.add(obj.g);crowd.push(obj);
    }
  }
  const fxParticles=[],fireGeo=new T.OctahedronGeometry(.15,0),smokeGeo=new T.IcosahedronGeometry(.4,0);
  function pop(pos,big=true){
    for(let i=0;i<(big?47:23);i++){
      const color=[0xffdca8,0xf64b52,0xf9ffff,0x9ce5ff][i%4];
      const mt=new T.MeshBasicMaterial({color,transparent:true,opacity:.92,depthWrite:false});
      const p=m(fireGeo,mt,scene,pos.x,pos.y,pos.z);
      fxParticles.push({p,v:new T.Vector3((Math.random()-.5)*15,(Math.random()-.15)*14,(Math.random()-.5)*15),life:.6+Math.random()*.7,total:1.3,smoke:false});
    }
    if(big)for(let i=0;i<15;i++){
      const mt=new T.MeshBasicMaterial({color:i%2?0xa9d0d5:0x687a84,transparent:true,opacity:.36,depthWrite:false});
      const p=m(smokeGeo,mt,scene,pos.x+(Math.random()-.5),pos.y+(Math.random()-.5),pos.z);
      fxParticles.push({p,v:new T.Vector3((Math.random()-.5)*2,1.3+Math.random()*2,(Math.random()-.5)*2),life:1.3+Math.random()*.9,total:2.2,smoke:true});
    }
  }
  const scoreKey="air_dodge_75_santa_top5";
  let top5=[];try{top5=JSON.parse(localStorage.getItem(scoreKey)||"[]").filter(x=>Number.isFinite(x.score)).slice(0,5)}catch(e){}
  let t=0,lane=0,wantedLane=0,lives=3,score=0,lap=0,invuln=0,cooldown=0,timeInPlay=0,lastNear=0,shake=0,ended=false,trafficTick=0;
  function start(){
    t=.10;lane=0;wantedLane=0;lives=3;score=0;lap=0;invuln=0;cooldown=0;timeInPlay=0;lastNear=0;shake=0;ended=false;trafficTick=0;
    initTraffic();for(const f of fxParticles){scene.remove(f.p);f.p.material.dispose()}fxParticles.length=0;
    update(0,0,false,null);
  }
  function record(){
    const entry={score:Math.floor(score),time:new Date().toLocaleDateString("fi-FI",{day:"2-digit",month:"2-digit"})};
    top5.push(entry);top5.sort((a,b)=>b.score-a.score);top5=top5.slice(0,5);
    try{localStorage.setItem(scoreKey,JSON.stringify(top5))}catch(e){}
  }
  function standings(){return [...top5]}
  function impact(why){
    if(invuln>0||ended)return;
    lives--;invuln=1.5;shake=.45;pop(player.position,true);fx("sleighhit");
    onNotice(why,lives);if(lives===0){ended=true;record();onFinish(score);}
  }
  function update(dt,clock,playing,control){
    if(playing&&!ended){
      timeInPlay+=dt;invuln=Math.max(0,invuln-dt);cooldown=Math.max(0,cooldown-dt);
      const last=t;const angularSpeed=.20+Math.min(score*.000015,.075);
      t+=dt*angularSpeed;score+=dt*16;
      if(Math.floor(t/TWOPI)>Math.floor(last/TWOPI)){lap++;score+=150;fx("santalap");onNotice("KIERROS "+lap+" · +150",lives);}
      if(control){
        if(control.drag)wantedLane=T.MathUtils.clamp(control.targetX/10.5*4.85,-5.5,5.5);
        else if(control.tilt&&control.sensorSeen)wantedLane=control.tiltX*4.85;
        else if(control.keyboard)wantedLane+=control.keyboard*dt*7;
      }
      wantedLane=T.MathUtils.clamp(wantedLane,-5.5,5.5);
      lane=T.MathUtils.damp(lane,wantedLane,10,dt);
      if(Math.abs(lane)>3.92&&cooldown===0){impact("ULOS RADALTA!");cooldown=1.1;wantedLane=Math.sign(lane)*2.1;lane=wantedLane}
      trafficTick-=dt;if(trafficTick<=0){trafficTick=.43;fx("santahoof");}
    }
    const position=locate(t,lane,0.28);
    player.position.copy(position);const ahead=locate(t+.009,lane,0),f=frame(t);
    player.rotation.y=Math.atan2(-f.tangent.x,-f.tangent.z);
    const bank=T.MathUtils.clamp((wantedLane-lane)*-.12,-.32,.32);
    player.rotation.z=T.MathUtils.damp(player.rotation.z,bank,5,dt);
    sleighMesh.position.y=.14+Math.sin(clock*6)*.12;
    const deer=sleighMesh.userData.deer||[];
    deer.forEach((g,i)=>{g.position.y=.17+Math.sin(clock*7+i)*.15;g.rotation.z=Math.sin(clock*6.8+i)*.03});
    player.visible=!(invuln>0&&Math.floor(clock*15)%2===0);
    for(const o of crowd){
      if(playing&&!ended)o.t+=o.dir*o.speed*dt;
      const world=locate(o.t,o.lane,Math.sin(clock*3.1+o.bob)*.25);
      o.g.position.copy(world);
      const direction=frame(o.t).tangent.multiplyScalar(o.dir);
      o.g.rotation.y=Math.atan2(-direction.x,-direction.z);
      if(o.type==="hanhi")for(const child of o.g.children)if(child.userData.wing)child.rotation.z=Math.sin(clock*8+o.bob)*.55*child.userData.dir;
      if(playing&&!ended){
        const dist=world.distanceTo(player.position);
        if(dist<2.0&&invuln===0)impact(o.dir===-1?"VASTAANTULIJA!":"TÖRMÄYS!");
        if(dist<4.2&&dist>2&&!o.passed&&timeInPlay-lastNear>1.3){o.passed=true;lastNear=timeInPlay;score+=35;fx("santawhoosh");onNotice("LÄHELTÄ PITI +35",lives)}
        if(dist>15)o.passed=false;
      }
    }
    for(let i=fxParticles.length-1;i>=0;i--){
      const f=fxParticles[i];f.life-=dt;f.p.position.addScaledVector(f.v,dt);
      if(f.smoke){f.p.scale.multiplyScalar(1+dt*.9);f.p.material.opacity=Math.max(0,f.life/f.total)*.4}
      else {f.v.y-=dt*8;f.p.material.opacity=Math.max(0,f.life/f.total)}
      if(f.life<=0){scene.remove(f.p);f.p.material.dispose();fxParticles.splice(i,1)}
    }
    const snowCoords=snowfall.attributes.position.array;
    if(playing)for(let i=0;i<400;i++){const j=i*3;snowCoords[j+1]-=dt*(4.5+(i%13)*.4);snowCoords[j]+=Math.sin(clock*2+i)*dt*.12;
      if(snowCoords[j+1]<-1)snowCoords[j+1]=45+Math.random()*20}
    snowfall.attributes.position.needsUpdate=true;
    const camTarget=position.clone().addScaledVector(f.tangent,-13).add(new T.Vector3(0,5.5,0));
    const look=position.clone().addScaledVector(f.tangent,19).add(new T.Vector3(0,1.15,0));
    shake=Math.max(0,shake-dt*1.3);
    if(dt===0)camera.position.copy(camTarget);else camera.position.lerp(camTarget,Math.min(1,dt*4));
    camera.position.x+=(Math.random()-.5)*shake*.25;
    camera.lookAt(look);
    return {score:Math.floor(score),lives,lap,traffic:crowd.length,progress:t,ended}
  }
  start();
  return {scene,camera,point,frame,start,update,standings,snapshot:()=>({score:Math.floor(score),lives,lap,traffic:crowd.length,progress:t,ended}),getTop5:standings};
}
