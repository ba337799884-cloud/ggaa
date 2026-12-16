import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

const $ = id => document.getElementById(id);
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const mix = (a,b,t) => a+(b-a)*t;
const smooth = (a,b,x) => { const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
const damp = (a,b,k,dt) => mix(a,b,1-Math.exp(-k*dt));
const approach = (a,b,step) => a<b?Math.min(b,a+step):Math.max(b,a-step);
const rand = (()=>{let s=7919;return()=>{s=(s*16807)%2147483647;return(s-1)/2147483646;};})();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bb8c3);
scene.fog = new THREE.Fog(0x9bb8c3, 500, 2400);
const camera = new THREE.PerspectiveCamera(63, innerWidth/innerHeight, .1, 4200);
const renderer = new THREE.WebGLRenderer({canvas:$('world'),antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.45));
renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

scene.add(new THREE.HemisphereLight(0xdcefff,0x50604a,2.0));
const sun = new THREE.DirectionalLight(0xffe6bd,2.0);
sun.position.set(-420,720,330);
scene.add(sun);

function terrainHeight(x,z){
  const distance = Math.hypot(x,z);
  const hills = 10 + 12*Math.sin(x*.00135)*Math.cos(z*.0011) + 8*Math.sin((x+z)*.00062) + 5*Math.cos(z*.0021);
  const mountain = 24*smooth(650,1550,Math.max(0,z+700))*Math.max(0,Math.sin((x+900)*.0011));
  return mix(hills+mountain,10,1-smooth(260,740,distance));
}
function makeTerrain(){
  const size=3600,segments=150;
  const geo=new THREE.PlaneGeometry(size,size,segments,segments);
  const p=geo.attributes.position, colors=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=-p.getY(i),h=terrainHeight(x,z);
    p.setY(i,h);
    let c;
    if(h>34)c=new THREE.Color(0x777c76);
    else if(h>22)c=new THREE.Color(0x72816c);
    else if(Math.abs(x)>1350||Math.abs(z)>1350)c=new THREE.Color(0x9b9a79);
    else c=new THREE.Color(0x557b56);
    const variation=.94+rand()*.12;
    c.multiplyScalar(variation);
    colors.push(c.r,c.g,c.b);
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.rotateX(-Math.PI/2);
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  mesh.position.y=0;
  scene.add(mesh);

  const water=new THREE.Mesh(new THREE.PlaneGeometry(9000,9000),new THREE.MeshStandardMaterial({color:0x397e91,roughness:.32,metalness:.12}));
  water.rotation.x=-Math.PI/2;water.position.y=-7;scene.add(water);
}
makeTerrain();

const roadDefs=[
  [[-1660,0],[-1120,0],[-580,-28],[0,0],[560,24],[1110,0],[1660,0]],
  [[0,-1660],[0,-1120],[28,-560],[0,0],[-26,560],[0,1120],[0,1660]],
  [[-1380,-950],[-990,-790],[-610,-820],[-270,-680],[70,-735],[470,-650],[900,-480],[1370,-300]],
  [[-1360,850],[-900,780],[-450,930],[0,790],[430,870],[910,760],[1360,900]],
  [[-980,-1380],[-850,-800],[-920,-250],[-820,300],[-690,850],[-620,1380]],
  [[980,-1380],[890,-800],[1030,-230],[910,330],[1040,850],[1130,1380]]
];
const roads=[];
function createRoad(points,width){
  const curve=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(v[0],terrainHeight(v[0],v[1])+.12,v[1])),false,'centripetal');
  const samples=280,verts=[],indices=[],center=[];
  for(let i=0;i<=samples;i++){
    const t=i/samples,p=curve.getPointAt(t),tan=curve.getTangentAt(t);
    const side=new THREE.Vector3(tan.z,0,-tan.x).normalize();
    const left=p.clone().addScaledVector(side,width*.5);
    const right=p.clone().addScaledVector(side,-width*.5);
    verts.push(left.x,left.y,left.z,right.x,right.y,right.z);
    center.push(p);
    if(i<samples){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  const road=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x343a3c,roughness:.96,side:THREE.DoubleSide}));
  scene.add(road);

  const dashPoints=[];
  for(let i=0;i<samples;i+=10){
    const a=center[i],b=center[Math.min(i+4,samples)];
    dashPoints.push(a.x,a.y+.035,a.z,b.x,b.y+.035,b.z);
  }
  const dashGeo=new THREE.BufferGeometry();
  dashGeo.setAttribute('position',new THREE.Float32BufferAttribute(dashPoints,3));
  scene.add(new THREE.LineSegments(dashGeo,new THREE.LineBasicMaterial({color:0xe5d7a8})));
  const edgePoints=[];
  for(let i=0;i<samples;i+=1){
    const a=center[i],b=center[i+1];
    const tangent=curve.getTangentAt(i/samples);
    const side=new THREE.Vector3(tangent.z,0,-tangent.x).normalize();
    for(const sign of [-1,1]){
      const p1=a.clone().addScaledVector(side,sign*(width*.5-.55));
      const p2=b.clone().addScaledVector(side,sign*(width*.5-.55));
      edgePoints.push(p1.x,p1.y+.045,p1.z,p2.x,p2.y+.045,p2.z);
    }
  }
  const edgeGeo=new THREE.BufferGeometry();
  edgeGeo.setAttribute('position',new THREE.Float32BufferAttribute(edgePoints,3));
  scene.add(new THREE.LineSegments(edgeGeo,new THREE.LineBasicMaterial({color:0xaeb6ad,transparent:true,opacity:.58})));
  roads.push({curve,points:center,width});
}
roadDefs.forEach(p=>createRoad(p,14));

function distanceToRoad(x,z){
  let best=1e9;
  for(const road of roads){
    const pts=road.points;
    for(let i=0;i<pts.length-1;i++){
      const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z;
      const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
      const px=a.x+dx*t,pz=a.z+dz*t;
      best=Math.min(best,Math.hypot(x-px,z-pz));
    }
  }
  return best;
}

function makeCity(){
  const geo=new THREE.BoxGeometry(1,1,1);
  const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.88});
  const mesh=new THREE.InstancedMesh(geo,material,180);
  const dummy=new THREE.Object3D();
  let count=0;
  for(let i=0;i<1800&&count<180;i++){
    const x=(rand()-.5)*650,z=(rand()-.5)*650;
    if(Math.abs(x)<37||Math.abs(z)<37||distanceToRoad(x,z)<26)continue;
    const w=13+rand()*22,d=13+rand()*24,h=12+Math.pow(rand(),1.7)*65;
    dummy.position.set(x,terrainHeight(x,z)+h*.5,z);
    dummy.rotation.y=(rand()-.5)*.14;
    dummy.scale.set(w,h,d);dummy.updateMatrix();
    mesh.setMatrixAt(count,dummy.matrix);
    const col=new THREE.Color().setHSL(.52+rand()*.07,.09,.27+rand()*.2);
    mesh.setColorAt(count,col);count++;
  }
  mesh.count=count;scene.add(mesh);
}

function makeForest(){
  const trunkGeo=new THREE.CylinderGeometry(.35,.62,4.4,6);
  const leafGeo=new THREE.ConeGeometry(3.6,10,7);
  const trunk=new THREE.InstancedMesh(trunkGeo,new THREE.MeshStandardMaterial({color:0x69533c}),1050);
  const leaves=new THREE.InstancedMesh(leafGeo,new THREE.MeshStandardMaterial({color:0x426b45,roughness:1}),1050);
  const d1=new THREE.Object3D(),d2=new THREE.Object3D();
  let count=0;
  for(let i=0;i<1050;i++){
    const x=(rand()-.5)*3150,z=(rand()-.5)*3150;
    if(Math.hypot(x,z)<470||distanceToRoad(x,z)<26)continue;
    const scale=.65+rand()*.85,h=terrainHeight(x,z);
    d1.position.set(x,h+2*scale,z);d1.scale.setScalar(scale);d1.rotation.y=rand()*6.28;d1.updateMatrix();
    d2.position.set(x,h+8.1*scale,z);d2.scale.setScalar(scale);d2.rotation.y=rand()*6.28;d2.updateMatrix();
    trunk.setMatrixAt(count,d1.matrix);leaves.setMatrixAt(count,d2.matrix);
    leaves.setColorAt(count,new THREE.Color().setHSL(.29+rand()*.1,.28,.25+rand()*.16));
    count++;
  }
  trunk.count=count;leaves.count=count;scene.add(trunk,leaves);
}

function makeDetails(){
  makeCity();makeForest();
  const eventData=[
    {x:-1120,z:0,name:'COAST SPEED ZONE',detail:'Set your highest speed on the highway.',type:'speed'},
    {x:0,z:-1030,name:'HIGHLAND SPRINT',detail:'Cover as much distance as you can.',type:'sprint'},
    {x:1080,z:800,name:'DRIFT PARK',detail:'Build points with smooth controlled slides.',type:'drift'}
  ];
  const ringGeo=new THREE.TorusGeometry(7,.55,8,28);
  eventData.forEach((e,i)=>{
    const group=new THREE.Group();
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.16,.2,8,8),new THREE.MeshStandardMaterial({color:0xd6bd78,metalness:.4}));
    pole.position.y=4;group.add(pole);
    const ring=new THREE.Mesh(ringGeo,new THREE.MeshStandardMaterial({color:i===0?0x73d4bb:i===1?0xf4d275:0xe28b67,emissive:i===0?0x17483d:i===1?0x4a3710:0x4a2118,metalness:.18,roughness:.28}));
    ring.position.y=8.2;group.add(ring);
    group.position.set(e.x,terrainHeight(e.x,e.z),e.z);
    scene.add(group);e.group=group;e.seen=false;
  });
  return eventData;
}
const events=makeDetails();

function vehicleModel(id,colorOverride){
  const specs=[
    {name:'VELOCE GT',color:0xb94735,top:89,accel:17.2,grip:8.7,wheelbase:2.72},
    {name:'TRAILHAWK X',color:0x4e8c74,top:70,accel:14.8,grip:6.8,wheelbase:2.86},
    {name:'NOVA R',color:0xd3b45e,top:105,accel:20.5,grip:9.4,wheelbase:2.68}
  ];
  const spec=specs[id];
  const root=new THREE.Group(),body=new THREE.Group();
  const paint=new THREE.MeshStandardMaterial({color:colorOverride??spec.color,metalness:.55,roughness:.32});
  const glass=new THREE.MeshStandardMaterial({color:0x17282e,metalness:.25,roughness:.16});
  const dark=new THREE.MeshStandardMaterial({color:0x101416,roughness:.85});
  const bodyMesh=new THREE.Mesh(new THREE.BoxGeometry(2.04,.56,4.28),paint);
  bodyMesh.position.y=.75;body.add(bodyMesh);
  const hood=new THREE.Mesh(new THREE.BoxGeometry(1.94,.22,1.13),paint);hood.position.set(0,.97,-1.38);body.add(hood);
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.55,.67,1.83),glass);cabin.position.set(0,1.26,.05);body.add(cabin);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(1.48,.12,1.13),paint);roof.position.set(0,1.63,.13);body.add(roof);
  const bumperF=new THREE.Mesh(new THREE.BoxGeometry(2.02,.19,.2),dark);bumperF.position.set(0,.56,-2.13);body.add(bumperF);
  const bumperR=new THREE.Mesh(new THREE.BoxGeometry(2.02,.18,.2),dark);bumperR.position.set(0,.56,2.13);body.add(bumperR);
  const lampMat=new THREE.MeshStandardMaterial({color:0xffedc5,emissive:0x8a6c3c});
  for(const x of [-.68,.68]){
    const head=new THREE.Mesh(new THREE.BoxGeometry(.36,.12,.07),lampMat);head.position.set(x,.83,-2.17);body.add(head);
    const tail=new THREE.Mesh(new THREE.BoxGeometry(.4,.12,.07),new THREE.MeshStandardMaterial({color:0xff4734,emissive:0x58140d}));tail.position.set(x,.83,2.17);body.add(tail);
  }
  root.add(body);
  const wheels=[];
  for(const x of [-.99,.99])for(const z of [-1.37,1.37]){
    const pivot=new THREE.Group();pivot.position.set(x,.4,z);
    const tire=new THREE.Mesh(new THREE.CylinderGeometry(.41,.41,.28,16),dark);
    tire.rotation.z=Math.PI/2;pivot.add(tire);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.29,12),new THREE.MeshStandardMaterial({color:0xb8b9ad,metalness:.8,roughness:.25}));
    hub.rotation.z=Math.PI/2;pivot.add(hub);
    root.add(pivot);wheels.push({pivot,tire,front:z<0});
  }
  root.add(body);root.userData={body,wheels,spec,id};
  return root;
}

const player=vehicleModel(0);
scene.add(player);
let selectedCar=0,speed=0,sideSpeed=0,yawRate=0,steer=0,yaw=0;
let posX=0,posZ=70,cameraMode=0,paused=true;
const keySet=new Set(),touchSet=new Set();
const forward=new THREE.Vector3(),right=new THREE.Vector3(),desiredCamera=new THREE.Vector3(),lookTarget=new THREE.Vector3();
const menu=$('menu'),hud=$('hud');
let lastTime=performance.now(),toastUntil=0;
function showToast(message){
  $('toast').textContent=message;$('toast').classList.add('show');toastUntil=performance.now()+2600;
}
function resetCar(){
  posX=0;posZ=70;speed=sideSpeed=yawRate=steer=yaw=0;
  player.position.set(posX,terrainHeight(posX,posZ)+.12,posZ);player.rotation.set(0,0,0);
  showToast('CAR RECOVERED · BACK ON THE ROAD');
}
function chooseCar(id){
  selectedCar=(id+3)%3;
  const old=player.userData;
  const next=vehicleModel(selectedCar);
  scene.remove(player);
  player.clear();
  player.add(...next.children);
  player.userData=next.userData;
  player.position.set(posX,terrainHeight(posX,posZ)+.12,posZ);
  player.rotation.y=yaw;
  scene.add(player);
  $('car-name').textContent=player.userData.spec.name;
  showToast('GARAGE · '+player.userData.spec.name);
}

function inputState(){
  let turn=(keySet.has('KeyD')||keySet.has('ArrowRight')?1:0)-(keySet.has('KeyA')||keySet.has('ArrowLeft')?1:0);
  let throttle=keySet.has('KeyW')||keySet.has('ArrowUp')?1:0;
  let brake=keySet.has('KeyS')||keySet.has('ArrowDown')?1:0;
  let hand=keySet.has('Space')?1:0;
  for(const c of touchSet){
    if(c==='left')turn-=1;if(c==='right')turn+=1;
    if(c==='throttle')throttle=1;if(c==='brake')brake=1;if(c==='hand')hand=1;
  }
  try{
    const pads=navigator.getGamepads?.();
    if(pads)for(const p of pads)if(p&&p.connected){
      const axis=p.axes[0]||0;
      if(Math.abs(axis)>.12)turn=axis;
      throttle=Math.max(throttle,p.buttons[7]?.value||0);
      brake=Math.max(brake,p.buttons[6]?.value||0);
      hand=Math.max(hand,p.buttons[0]?.value||0);
      break;
    }
  }catch{}
  return {turn:clamp(turn,-1,1),throttle,brake,hand};
}

function updatePhysics(input,dt){
  const spec=player.userData.spec;
  const roadDistance=distanceToRoad(posX,posZ);
  const onRoad=roadDistance<9.3;
  const surface=$('surface');
  surface.textContent=onRoad?'ASPHALT':'OFF ROAD';
  let desiredSpeed=speed;
  if(input.brake>.01){
    if(desiredSpeed>.25)desiredSpeed=approach(desiredSpeed,0,25*input.brake*dt);
    else desiredSpeed=approach(desiredSpeed,-11,8.5*input.brake*dt);
  }else if(input.throttle>.01){
    if(desiredSpeed<-.25)desiredSpeed=approach(desiredSpeed,0,18*input.throttle*dt);
    else{
      const traction=onRoad?1:.73;
      const engine=spec.accel*traction*input.throttle*(1-.55*smooth(spec.top*.58,spec.top,desiredSpeed));
      desiredSpeed=Math.min(spec.top,desiredSpeed+engine*dt);
    }
  }else{
    const drag=(onRoad ? .28 : .95)+Math.abs(desiredSpeed)*.018;
    desiredSpeed=approach(desiredSpeed,0,drag*dt);
  }
  speed=clamp(desiredSpeed,-11,spec.top);
  steer=damp(steer,input.turn,11.5,dt);
  const steeringLock=mix(.57,.08,smooth(2,70,Math.abs(speed)));
  const steerAngle=steer*steeringLock;
  const targetYawRate=(speed/spec.wheelbase)*Math.tan(steerAngle)*mix(1,.62,smooth(45,95,Math.abs(speed)));
  const grip=onRoad?spec.grip:spec.grip*.42;
  yawRate=damp(yawRate,targetYawRate,input.hand?3.2:7.8,dt);
  yaw+=yawRate*dt;
  const driftTarget=input.hand?input.turn*Math.abs(speed)*.24:-yawRate*.1;
  sideSpeed=damp(sideSpeed,driftTarget,input.hand?1.6:grip,dt);
  forward.set(Math.sin(yaw),0,-Math.cos(yaw));
  right.set(Math.cos(yaw),0,Math.sin(yaw));
  posX+=(forward.x*speed+right.x*sideSpeed)*dt;
  posZ+=(forward.z*speed+right.z*sideSpeed)*dt;
  posX=clamp(posX,-1740,1740);posZ=clamp(posZ,-1740,1740);
  const ground=terrainHeight(posX,posZ);
  player.position.set(posX,ground+.12,posZ);
  player.rotation.y=yaw;
  const body=player.userData.body;
  body.rotation.z=damp(body.rotation.z,-steer*clamp(Math.abs(speed)*.0019,0,.075),8,dt);
  body.rotation.x=damp(body.rotation.x,clamp(-input.throttle*.024+input.brake*.055,-.06,.06),6,dt);
  for(const w of player.userData.wheels){
    w.pivot.rotation.y=w.front?steerAngle*.78:0;
    w.tire.rotation.x-=speed*dt/.41;
  }
  return onRoad;
}

function updateTraffic(dt){
  for(const car of trafficCars){
    car.userData.phase=(car.userData.phase+car.userData.speed*dt/trafficCurve.getLength())%1;
    const p=trafficCurve.getPointAt(car.userData.phase);
    const t=trafficCurve.getTangentAt(car.userData.phase);
    car.position.set(p.x,terrainHeight(p.x,p.z)+.12,p.z);
    car.rotation.y=Math.atan2(t.x,-t.z);
  }
}
function createTraffic(){
  const loop=new THREE.CatmullRomCurve3([
    new THREE.Vector3(-620,0,-620),new THREE.Vector3(-620,0,620),
    new THREE.Vector3(620,0,620),new THREE.Vector3(620,0,-620)
  ],true,'centripetal');
  return loop;
}
const trafficCurve=createTraffic();
const trafficCars=[];
for(let i=0;i<12;i++){
  const car=vehicleModel(i%3,new THREE.Color().setHSL(rand(),.48,.38));
  car.scale.setScalar(.83);
  car.userData.phase=i/12;car.userData.speed=15+rand()*12;
  trafficCars.push(car);scene.add(car);
}

function makeEventLocations(){
  return events.map(e=>({x:e.x,z:e.z,seen:false,name:e.name}));
}
const eventLocations=makeEventLocations();
let activeChallenge=null;
function checkEvents(dt){
  if(!activeChallenge){
    for(const e of eventLocations){
      if(!e.seen&&Math.hypot(posX-e.x,posZ-e.z)<46){
        e.seen=true;
        activeChallenge={event:e,time:0,best:0,score:0};
        showToast('CHALLENGE STARTED · '+e.name);
        break;
      }
    }
  }
  if(!activeChallenge)return;
  const c=activeChallenge;
  c.time+=dt;
  if(c.event.type==='speed')c.best=Math.max(c.best,Math.abs(speed)*3.6);
  else if(c.event.type==='drift')c.score+=Math.max(0,Math.abs(sideSpeed)-1.8)*Math.abs(speed)*dt*4;
  else c.score+=Math.max(0,speed)*dt;
  const remaining=Math.max(0,20-c.time);
  const progress=c.event.type==='speed'?'BEST '+Math.round(c.best)+' KM/H':
    c.event.type==='drift'?'DRIFT SCORE '+Math.round(c.score):
    'DISTANCE '+Math.round(c.score)+' M';
  $('challenge').hidden=false;
  $('challenge-title').textContent=c.event.name;
  $('challenge-progress').textContent=progress+'  ·  '+remaining.toFixed(1)+'s';
  if(c.time>=20){
    const result=c.event.type==='speed'?Math.round(c.best)+' KM/H':
      c.event.type==='drift'?Math.round(c.score)+' POINTS':Math.round(c.score)+' M';
    showToast('CHALLENGE COMPLETE · '+result);
    activeChallenge=null;
    $('challenge').hidden=true;
  }
}

function updateCamera(dt){
  forward.set(Math.sin(yaw),0,-Math.cos(yaw));
  if(cameraMode===0){
    desiredCamera.set(posX,terrainHeight(posX,posZ),posZ).addScaledVector(forward,-11.5);
    desiredCamera.y+=4.8+Math.min(2,Math.abs(speed)*.025);
    camera.position.lerp(desiredCamera,1-Math.exp(-5.5*dt));
    lookTarget.set(posX,terrainHeight(posX,posZ)+1.15,posZ).addScaledVector(forward,6);
    lookTarget.y+=.35;
  }else{
    desiredCamera.set(posX,terrainHeight(posX,posZ)+1.45,posZ).addScaledVector(forward,1.05);
    camera.position.lerp(desiredCamera,1-Math.exp(-12*dt));
    lookTarget.set(posX,terrainHeight(posX,posZ)+1.4,posZ).addScaledVector(forward,35);
  }
  camera.lookAt(lookTarget);
  camera.fov=60+Math.min(9,Math.abs(speed)*.12);
  camera.updateProjectionMatrix();
}

function updateMap(){
  const canvas=$('map'),ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#142126';ctx.fillRect(0,0,w,h);
  const scale=w/3600;
  ctx.save();ctx.translate(w/2,h/2);
  ctx.lineWidth=2.2;ctx.strokeStyle='#7b8983';
  for(const road of roads){
    ctx.beginPath();
    road.points.forEach((p,i)=>{const x=p.x*scale,y=p.z*scale;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});
    ctx.stroke();
  }
  ctx.fillStyle='#e7c775';ctx.beginPath();ctx.arc(posX*scale,posZ*scale,4.5,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.beginPath();ctx.arc(posX*scale,posZ*scale,8,0,Math.PI*2);ctx.stroke();
  ctx.restore();
}

function updateHud(){
  $('speed').textContent=String(Math.round(Math.abs(speed)*3.6)).padStart(3,'0');
  const gears=[0,32,56,82,111,145,184];
  let gear=1;for(let i=1;i<gears.length;i++)if(Math.abs(speed)*3.6>gears[i])gear=i+1;
  $('gear').textContent=speed<-.2?'R':String(Math.min(6,gear));
  $('rpm').textContent=Math.round(950+Math.min(6500,Math.abs(speed)*82))+' RPM';
  if(Math.abs(posX)<430&&Math.abs(posZ)<430)$('location').textContent='CENTRAL CITY';
  else if(posZ< -750)$('location').textContent='NORTH HIGHLANDS';
  else if(posZ>750)$('location').textContent='SOUTH COAST';
  else if(posX< -700)$('location').textContent='WEST FOREST';
  else if(posX>700)$('location').textContent='EAST VALLEY';
  else $('location').textContent='COASTLINE REGION';
  if(performance.now()>toastUntil)$('toast').classList.remove('show');
  updateMap();
}

function toggleMenu(force){
  paused=force??!paused;
  menu.classList.toggle('hidden',!paused);
  hud.hidden=paused;
  if(!paused){$('touch').hidden=false;$('start').textContent='RESUME DRIVING';}
  else{$('touch').hidden=true;$('start').textContent='START DRIVING';}
}
$('start').addEventListener('click',()=>toggleMenu(false));
$('pause').addEventListener('click',()=>toggleMenu(true));

addEventListener('keydown',e=>{
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  if(e.code==='Escape'){toggleMenu();return;}
  if(e.repeat)return;
  if(e.code==='KeyC'){cameraMode=(cameraMode+1)%2;showToast(cameraMode?'HOOD CAMERA':'CHASE CAMERA');}
  if(e.code==='KeyR')resetCar();
  if(e.code==='Digit1')chooseCar(0);
  if(e.code==='Digit2')chooseCar(1);
  if(e.code==='Digit3')chooseCar(2);
  keySet.add(e.code);
});
addEventListener('keyup',e=>keySet.delete(e.code));
addEventListener('blur',()=>keySet.clear());

document.querySelectorAll('[data-control]').forEach(button=>{
  const name=button.dataset.control;
  button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);touchSet.add(name);button.classList.add('pressed');});
  const release=()=>{touchSet.delete(name);button.classList.remove('pressed');};
  button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',release);
});

let frames=0,fpsTime=performance.now();
function animate(now){
  requestAnimationFrame(animate);
  const dt=Math.min(.04,Math.max(0,(now-lastTime)/1000));lastTime=now;
  if(!paused){
    const input=inputState();
    updatePhysics(input,dt);
    updateTraffic(dt);
    checkEvents(dt);
    updateHud();
  }
  updateCamera(Math.max(dt,.001));
  renderer.render(scene,camera);
  frames++;
  if(now-fpsTime>1100){document.title='Strada: Open Roads';frames=0;fpsTime=now;}
}
addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.45));renderer.setSize(innerWidth,innerHeight);
});
player.position.set(posX,terrainHeight(posX,posZ)+.12,posZ);
camera.position.set(-8,7,84);camera.lookAt(0,1,50);
updateMap();
requestAnimationFrame(animate);
