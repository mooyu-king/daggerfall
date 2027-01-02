import * as T from '/rescue/lib/three.module.min.js'
const config={
  "name": "Build a Monster Engine",
  "slug": "build-a-monster-engine",
  "kicker": "HARBOR PILOT",
  "intro": "Pull the crate into the bay on the left. Bring the rocket in without driving across either oil slick.",
  "hint": "Space to hook or drop · Q to boost",
  "shop": "Garage",
  "money": "Scrap"
}
// Orthographic diorama. Bake stationary meshes into one vertex-colour batch.
const ui=Object.fromEntries([...document.querySelectorAll('[id]')].map(el=>[el.id,el]))
const renderer=new T.WebGLRenderer({antialias:true,alpha:false})
const canvas=renderer.domElement
canvas.setAttribute('aria-label',config.name+' play field')
canvas.tabIndex=0
ui.stage.prepend(canvas)
const scene=new T.Scene(), cam=new T.OrthographicCamera(-14,14,8,-8,.1,140)
const staticSet=new T.Group(), pi=Math.PI, tau=2*pi
const solids=new Map(), shapes=new Map()
const rand=(()=>{let s=781;return ()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)})()
const limit=(n,a,b)=>Math.max(a,Math.min(b,n))
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function group(parent=scene,x=0,y=0,z=0){
  const g=new T.Group()
  parent.add(g);g.position.set(x,y,z);return g
}
function shape(g,c,x,y,z,w,h,d,kind='box'){
  if(!shapes.has(kind)) shapes.set(kind,kind==='box'?new T.BoxGeometry():kind==='cone'?new T.CylinderGeometry(.03,.5,1,7):kind==='ring'?new T.TorusGeometry(.5,.025,5,40):new T.CylinderGeometry(.5,.5,1,kind==='rod'?6:14))
  if(!solids.has(c)) solids.set(c,new T.MeshStandardMaterial({color:c,roughness:.85,flatShading:true}))
  const m=new T.Mesh(shapes.get(kind),solids.get(c))
  m.position.set(x,y,z);m.scale.set(w,h,d);g.add(m);return m
}
const box=shape
const disc=(g,c,x,y,z,w,h,d=w)=>shape(g,c,x,y,z,w,h,d,'disc')
function ring(g,c,x,y,z,d){
  const m=shape(g,c,x,y,z,d,d,d,'ring');m.rotation.x=pi/2;return m
}
const vertexMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,flatShading:true})
function bake(root){
  const verts=[],norms=[],colors=[],p=new T.Vector3(),n=new T.Vector3()
  // Each batch has local coordinates, so actors can still move independently.
  for (const child of root.children) {
    child.updateMatrixWorld(true)
    child.traverse(m=>{
      if(!m.isMesh)return
      const geo=m.geometry,a=geo.attributes,mat=new T.Matrix3().getNormalMatrix(m.matrixWorld)
      for(let i=0;i<(geo.index?.count??a.position.count);i++){
        const j=geo.index?geo.index.getX(i):i
        p.fromBufferAttribute(a.position,j).applyMatrix4(m.matrixWorld)
        n.fromBufferAttribute(a.normal,j).applyNormalMatrix(mat)
        verts.push(p.x,p.y,p.z);norms.push(n.x,n.y,n.z)
        const color=m.material.color;colors.push(color.r,color.g,color.b)
      }
    })
  }
  const geo=new T.BufferGeometry()
  for(const [k,v] of [['position',verts],['normal',norms],['color',colors]]) geo.setAttribute(k,new T.Float32BufferAttribute(v,3))
  root.clear();root.add(new T.Mesh(geo,vertexMat))
  return root
}
const shadowMat=new T.MeshBasicMaterial({color:0x101831,transparent:true,opacity:.3,depthWrite:false})
const circle=new T.CircleGeometry(.5,20)
function shadow(g,x,z,w,d=w){
  const m=new T.Mesh(circle,shadowMat)
  g.add(m);m.position.set(x,.055,z);m.rotation.x=-pi/2;m.scale.set(w,d,1);return m
}
const hero=group(),body=group(hero)
const player=hero.position
const tether=new T.Mesh(new T.CylinderGeometry(.052,.052,1,7),new T.MeshBasicMaterial({color:0xffea83}))
scene.add(tether);tether.visible=false
const v1=new T.Vector3(),v2=new T.Vector3(),up=new T.Vector3(0,1,0)
function tie(o,height,length,dt){
  const d=gap(o,player)
  if(d>length){
    const pull=(1-length/d)*(1-Math.exp(-14*dt))
    o.x+=(player.x-o.x)*pull;o.z+=(player.z-o.z)*pull
  }
  v1.set(player.x,height,player.z);v2.set(o.x,.48,o.z)
  tether.position.lerpVectors(v1,v2,.5)
  tether.scale.y=v2.distanceTo(v1)
  tether.quaternion.setFromUnitVectors(up,v2.sub(v1).normalize())
  tether.visible=true
}
const fx=Array.from({length:52},()=>{const m=box(scene,0xffda61,0,0,0,.1,.1,.1);m.visible=false;return {m,t:0}})
let ix=0
function burst(o,c,count=14){
  if(reduced)count=3
  for(let i=0;i<count;i++){
    const f=fx[ix++%fx.length]
    f.m.visible=true;f.m.position.set(o.x,.5,o.z)
    if(!solids.has(c))solids.set(c,new T.MeshBasicMaterial({color:c}))
    f.m.material=solids.get(c)
    f.t=.42+rand()*.35;f.vx=rand()*5-2.5;f.vz=rand()*5-2.5;f.vy=rand()*4+1
  }
}
function label(){
  const el=document.createElement('div');el.className='tag';ui.markers.append(el);return el
}
function mark(el,o,h,text,hot=false,ratio=0){
  const pos=v1.set(o.x,h,o.z).project(cam)
  el.hidden=!text||Math.abs(pos.x)>.98||Math.abs(pos.y)>.96
  if(el.hidden)return
  const content=text+(ratio>0?'<em style="width:'+Math.ceil(100*ratio)+'%"></em>':'')
  if(el.innerHTML!==content)el.innerHTML=content
  el.classList.toggle('hot',hot)
  el.style.left=limit((pos.x+1)*innerWidth/2,40,innerWidth-40)+'px'
  el.style.top=((1-pos.y)*innerHeight/2)+'px'
}
let aspect,viewH,viewW
const tilt=.84, yaw=.107
function resize(){
  aspect=innerWidth/Math.max(1,innerHeight)
  viewH=Math.max(15.5,Math.min(22,27/aspect))
  viewW=viewH*aspect
  if(viewW<16){viewW=16;viewH=16/aspect}
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7))
  renderer.setSize(innerWidth,innerHeight)
  Object.assign(cam,{top:viewH/2,bottom:-viewH/2,left:-viewW/2,right:viewW/2})
  cam.updateProjectionMatrix()
}
window.addEventListener('resize',resize);resize()
const aim=new T.Vector3()
function camera(){
  const x=limit(player.x,-Math.max(0,13.5-viewW/2),Math.max(0,13.5-viewW/2))
  aim.set(x,.55,0)
  cam.position.set(x+Math.sin(yaw)*Math.cos(tilt)*42,.55+Math.sin(tilt)*42,Math.cos(yaw)*Math.cos(tilt)*42)
  cam.lookAt(aim);cam.updateMatrixWorld()
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const keys=new Set()
let mode='intro', stick=null,target=null,moveX=0,moveZ=0, time=0, hold=false, attached=null, noticeTime=0
const record=config.slug+'-run-1'
function notify(text,duration=2){
  ui.notice.textContent=text;noticeTime=duration
}
function load(){
  try{return JSON.parse(localStorage.getItem(record))}catch{return null}
}
function save(){
  try{localStorage.setItem(record,JSON.stringify(snapshot()))}catch{/* Playable with storage disabled. */}
}
function clearInputs(){
  keys.clear();stick=null;target=null;hold=false;ui.pad.firstElementChild.style.transform='';ui.act.classList.remove('on')
}
function dialog(state,title,text,button,tip='',reset=false){
  mode=state;clearInputs();ui.shade.hidden=false;ui.start.disabled=false
  ui.title.textContent=title;ui.desc.textContent=text;ui.start.textContent=button
  ui.tip.textContent=tip;ui.reset.hidden=!reset;ui.offers.replaceChildren()
  ui.series.textContent=config.kicker
  ui.stage.querySelectorAll('header,#moves,#pad').forEach(e=>e.inert=true)
  ui.shade.scrollTop=0
}
function resume(){
  mode='play';ui.shade.hidden=true;ui.stage.querySelectorAll('[inert]').forEach(e=>e.inert=false)
  clearInputs();canvas.focus({preventScroll:true})
}
function pause(){
  if(mode==='play'){save();dialog('pause','Paused',objective(),'Resume',config.hint,true)}
  else if(mode==='pause'||mode==='shop')resume()
}
function win(text){
  save();dialog('win','Shift complete',text+' · '+(wet===0?'Dry route · No oil':wet.toFixed(1)+'s on oil · Try a dry crossing'),'Play again','Time · '+Math.floor(time/60)+'m '+Math.floor(time%60)+'s')
}
function store(title,cash,lines){
  dialog('shop',title,cash+' '+config.money,'Back to game','U closes this menu')
  for(const [label,cost,buy] of lines){
    const b=document.createElement('button')
    b.textContent=label+' · '+(cost===Infinity?'Max':cost+' '+config.money.toLowerCase())
    b.disabled=cash<cost
    b.onclick=()=>{buy();save();shop()}
    ui.offers.append(b)
  }
}
ui.pause.onclick=pause;ui.shop.onclick=()=>{if(mode==='play')shop()}
ui.reset.onclick=()=>{
  if(mode==='confirm'){ui.reset.textContent='New run';resume();return}
  dialog('confirm','Start over?','This clears the current run.','Start over','',true)
  ui.reset.textContent='Cancel'
}
ui.start.onclick=()=>{
  if(mode==='intro'&&parent!==window)parent.postMessage(config.slug+'-play',window.origin)
  if(mode==='win'||mode==='confirm'){
    ui.reset.textContent='New run';reset();time=0;attached=null;tether.visible=false;notify('');save()
  }
  resume()
}
function control(e,down){
  const k=e.code
  if(!['ArrowUp','ArrowRight','ArrowDown','ArrowLeft','KeyW','KeyA','KeyS','KeyD','Space','KeyE','KeyQ','KeyU','KeyP','Escape','Enter'].includes(k))return
  if(!down){keys.delete(k);return}
  if(mode!=='play'&&e.target.tagName==='BUTTON'&&['Space','Enter'].includes(k))return
  e.preventDefault()
  if(e.repeat)return
  if(k==='KeyP'||k==='Escape'){if(mode==='confirm'){ui.reset.textContent='New run';resume()}else pause();return}
  if(k==='KeyU'){if(mode==='play')shop();else if(mode==='shop')resume();return}
  if(mode!=='play'){if(k==='Enter'||(mode==='intro'&&k==='Space'))ui.start.click();return}
  keys.add(k)
  if(k==='Space'||k==='KeyE')action()
  if(k==='KeyQ')special()
}
addEventListener('keydown',e=>control(e,true))
addEventListener('keyup',e=>control(e,false))
addEventListener('blur',clearInputs)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause()})
function bind(el,fn){
  el.onpointerdown=e=>{if(mode!=='play')return;e.preventDefault();el.setPointerCapture(e.pointerId);el.classList.add('on');if(el===ui.act)hold=true;fn()}
  el.onlostpointercapture=()=>{el.classList.remove('on');if(el===ui.act)hold=false}
  el.onclick=e=>{if(!e.detail&&mode==='play')fn()}
}
bind(ui.act,action);bind(ui.special,special)
function steer(e){
  const b=ui.pad.getBoundingClientRect(),x=e.clientX-b.x-b.width/2,z=e.clientY-b.y-b.height/2
  const d=Math.max(18,Math.hypot(x,z))
  stick={x:x/d,z:z/d}
  ui.pad.firstElementChild.style.transform='translate('+x/d*23+'px,'+z/d*23+'px)'
}
ui.pad.onpointerdown=e=>{ui.pad.setPointerCapture(e.pointerId);steer(e)}
ui.pad.onpointermove=e=>{if(ui.pad.hasPointerCapture(e.pointerId))steer(e)}
ui.pad.onlostpointercapture=()=>{stick=null;ui.pad.firstElementChild.style.transform=''}
function guide(e){
  const dx=(e.clientX/innerWidth-.5)*viewW,dz=(e.clientY/innerHeight-.5)*viewH/Math.sin(tilt)-.55/Math.tan(tilt)
  target={x:aim.x+dx*Math.cos(yaw)+dz*Math.sin(yaw),z:dz*Math.cos(yaw)-dx*Math.sin(yaw)}
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);guide(e)}
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))guide(e)}
canvas.onlostpointercapture=()=>{target=null}
function direction(){
  moveX=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'))
  moveZ=Number(keys.has('ArrowDown')||keys.has('KeyS'))-Number(keys.has('ArrowUp')||keys.has('KeyW'))
  if(stick){moveX=stick.x;moveZ=stick.z}
  else if(target){moveX=target.x-player.x;moveZ=target.z-player.z;if(gap(target,player)<.2)moveX=moveZ=0}
  const d=Math.hypot(moveX,moveZ)
  if(d>1||target&&d>.25){moveX/=d;moveZ/=d}
}
function text(el,value){if(el.textContent!==value)el.textContent=value}
function run(){
  const previous=load()
  reset(previous?.won?null:previous)
  time=previous&&!previous.won?previous.time||0:0
  scene.add(bake(staticSet))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{left:-17,right:17,top:16,bottom:-16,near:.25,far:50})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=.045
  sun.shadow.bias=-.0007
  scene.traverse(m=>{
    if(m.isMesh&&m.material===vertexMat){m.castShadow=m.receiveShadow=true}
  })
  dialog('intro',config.name,config.intro,previous&&!previous.won?'Continue':'Start game','WASD, arrows or drag to move · '+config.hint,!!previous&&!previous.won)
  let dirty=true,last=performance.now(),saved=time
  new MutationObserver(()=>{dirty=true}).observe(ui.shade,{attributes:true,attributeFilter:['hidden']})
  window.addEventListener('resize',()=>{dirty=true})
  function frame(now){
    requestAnimationFrame(frame)
    let dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now
    if(mode!=='play'&&!dirty)return
    dirty=false
    if(mode==='play'){
      direction()
      while(dt>0&&mode==='play'){
        const step=Math.min(dt,1/60)
        time+=step;dt-=step;tick(step)
        if(noticeTime>0&&(noticeTime-=step)<=0)notify('')
        for(const f of fx)if(f.m.visible){
          const m=f.m;f.t-=step;f.vy-=13*step
          m.position.x+=f.vx*step;m.position.z+=f.vz*step;m.position.y+=f.vy*step
          m.rotation.y+=step*11;m.rotation.x+=step*5;m.visible=f.t>0&&m.position.y>0
        }
      }
      if(Math.abs(time-saved)>4){save();saved=time}
    }
    camera();hud();renderer.render(scene,cam)
  }
  requestAnimationFrame(frame)
  addEventListener('pagehide',()=>{if(mode!=='intro')save()})
}

scene.background=new T.Color(0x53b5c2)
scene.add(new T.HemisphereLight(0xfff6df,0xc1d9ff,2.14))
const sun=new T.DirectionalLight(0xfff0ce,2.05);sun.position.set(-11,16,9);scene.add(sun)
const S=staticSet,steel=0x38495e,white=0xfff3cd,yellow=0xffba2c,black=0x182439,orange=0xff541c
box(S,0x289aa9,0,-1.35,0,88,.32,65)
for(let i=0;i<235;i++)box(S,0x77d8d9,rand()*44-22,-1.17,rand()*32-16,.1+rand()*1.3,.03,.09)
box(S,0x936c5c,0,-.62,0,25.6,1.14,15.3)
box(S,0x677289,0,-.08,0,25.9,.16,15.5)
for(let i=-12;i<=12;i++){
  for(const z of [-7.5,7.5])box(S,i%2?white:orange,i,.1,z,.91,.23,.38)
  if(i%2===0)for(const z of [-2.4,2.4]) box(S,0xc3c0b5,i,.012,z,1,.02,.095)
  box(S,0x596375,i,.01,0,.018,.02,14)
}
for(let z=-6;z<=6;z+=2)box(S,0x596375,0,.01,z,25,.02,.022)
for(let i=0;i<145;i++){
  const x=rand()*24-12,z=rand()*14-7
  box(S,i%2?0x5e6678:0x768095,x,.018,z,.06+rand()*.32,.01,.05+rand()*.12)
}
for(let j=0;j<3;j++){
  const x=-6+j*2.2
  for(const r of [-1,1])box(S,yellow,x,.03,r*.23,.13,.03,.62).rotation.y=r*.8
}
function container(x,y,z,c){
  box(S,c,x,y+.72,z,3.55,1.44,1.42)
  for(let i=-1.58;i<1.7;i+=.31){
    box(S,c,x+i,y+.73,z+.72,.13,1.29,.09)
    box(S,c,x+i,y+1.45,z,.13,.07,1.27)
  }
  for(const k of [-1,1])box(S,steel,x+k*1.74,y+.73,z+.72,.06,1.47,.09)
}
for(const [x,c] of [[-10,0x2789b8],[-6,0xc1482a],[6,0x2f948b],[10,0xffac23]])container(x,0,-7.35,c)
container(9,1.48,-7.4,0xd54f40)
for(const x of [-12.56,12.56]){
  for(const z of [-6,-3,0,3,6]){
    disc(S,black,x,.1,z,.44,.49)
    disc(S,yellow,x,.37,z,.46,.1)
    if(z>0||x<0)box(S,steel,x,.29,z-1.5,.09,.12,3)
  }
}
for(const x of [-3.85,3.85]){
  box(S,steel,x,1.95,-7.24,.43,3.9,.42)
  for(let i=0;i<4;i++)box(S,yellow,x,i+.33,-7.24,.48,.47,.47)
}
box(S,yellow,0,4,-7.3,8.3,.49,.66)
box(S,black,1.7,3.58,-7.2,1,.4,.69)
disc(S,steel,1.7,2.82,-7.2,.075,1.3)
ring(S,orange,1.7,2.2,-7.2,.54).rotation.x=0
// Crusher apron and hazard bars
box(S,0x253347,-9.74,.025,0,4.9,.04,5.2)
for(let i=0;i<11;i++)box(S,i%2?0x596772:0x77838b,-11.9+.41*i,.06,0,.33,.04,4.2)
for(const r of [-1,1]){
  box(S,yellow,-9.65,.14,r*2.46,5,.27,.55)
  for(let i=0;i<8;i++)box(S,black,-11.9+.63*i,.29,r*2.46,.32,.04,.56).rotation.y=.35
  box(S,orange,-11.57,.9,r*1.93,.79,1.79,.53)
  disc(S,white,-11.57,1.84,r*1.93,.29,.23)
}
box(S,orange,-11.76,1.5,0,.66,.55,4.1)
for(const r of [-1,1])box(S,0x73e1c7,-7.3,.08,r*1.27,.12,.09,2.4)
for(const z of [-4.1,4.1]){
  for(let j=0;j<5;j++)disc(S,0x334457,(rand()-.5)*1,.035,z+(rand()-.5)*1.3,1+rand(),.03,1.2)
  for(const x of [-1.67,1.67]){
    box(S,white,x,.08,z,.48,.16,.48)
    shape(S,orange,x,.43,z,.45,.78,.45,'cone')
    disc(S,white,x,.48,z,.25,.11)
  }
}
// The vehicle has independent wheel hubs, boom and rotating beacon.
shadow(hero,0,0,2.9,1.96)
box(body,black,0,.47,0,2.52,.45,1.22)
box(body,orange,.07,.84,0,2.47,.49,1.38)
box(body,0x245076,.37,1.34,0,1.07,.63,1.24)
box(body,yellow,.37,1.71,0,1.25,.16,1.4)
for(const z of [-.64,.64]){
  for(const x of [-.15,.86])box(body,orange,x,1.34,z,.09,.66,.08)
  box(body,white,.36,.87,z*1.1,1,.14,.05)
  box(body,steel,-.7,1.06,z,.96,.21,.17)
  box(body,white,1.32,.93,z*.73,.13,.21,.32)
  box(body,0xe02d29,-1.2,.86,z*.69,.14,.24,.3)
}
box(body,steel,1.32,.5,0,.24,.24,1.49)
box(body,black,-.81,1.42,0,1.43,.17,.21).rotation.z=-.58
box(body,yellow,-1.4,1.54,0,.11,.51,.13)
bake(body)
const wheels=[]
for(const z of [-.74,.74])for(const x of [-.82,.82]){
  const w=group(hero,x,.39,z);wheels.push(w)
  disc(w,black,0,0,0,.79,.41).rotation.x=pi/2
  disc(w,white,0,0,Math.sign(z)*.22,.43,.06).rotation.x=pi/2
  box(w,steel,0,0,Math.sign(z)*.26,.13,.31,.08)
}
const beacon=box(hero,orange,.18,1.87,0,.26,.22,.56)
const upgrades=Array.from({length:3},(_,i)=>disc(hero,yellow,-.41-i*.24,1.27,.39,.18,.45+i*.16))
const loads=[
  ['Crate',1,12,2,0,1.55],['Reel',2,24,4.2,4.5,1.75],['Cab',4,46,6,-3.9,1.6],['Rocket',7,110,10,.7,2]
].map(([name,weight,value,x,z,h],i)=>{
  const node=group(),mesh=group(node)
  shadow(node,0,0,i===3?4:2,i===3?1.9:1.56)
  if(!i){
    box(mesh,0xbb7040,0,.75,0,1.55,1.48,1.5)
    for(const k of [-1,1]){
      box(mesh,0xffb865,k*.57,.77,0,.19,1.55,1.6)
      box(mesh,0xffcc89,0,1.54,0,.15,.08,1.6).rotation.y=k*.69
      box(mesh,0xffcc89,0,.81,.76,.16,1.5,.1).rotation.z=k*.69
    }
  }else if(i===1){
    disc(mesh,white,0,.8,0,1.32,1.57)
    for(let j=0;j<6;j++)disc(mesh,orange,0,.27+j*.19,0,1.43,.167)
    for(const y of [.11,1.57])disc(mesh,steel,0,y,0,1.97,.21)
    disc(mesh,black,0,1.68,0,.65,.05)
  }else if(i===2){
    box(mesh,0x21bbbc,0,.6,0,2.7,.69,1.42);box(mesh,steel,-.1,1.07,0,1.38,.65,1.39);box(mesh,0x85e4d2,-.1,1.46,0,1.44,.16,1.53)
    for(const sign of [-1,1])for(const side of [-1,1])disc(mesh,black,sign*.85,.36,side*.72,.68,.28).rotation.x=pi/2
  }else{
    disc(mesh,white,0,.88,0,1.42,2.9).rotation.z=-pi/2
    shape(mesh,0xfe3a25,1.94,.88,0,1.43,1.18,1.43,'cone').rotation.z=-pi/2
    for(const n of [-1,1]){
      disc(mesh,orange,n*.98,.88,0,1.48,.27).rotation.z=pi/2
      box(mesh,0xfa4025,-1.12,.88,n*.82,1.25,.23,.93).rotation.y=n*.3
    }
    disc(mesh,steel,-1.64,.88,0,1.25,.55).rotation.z=pi/2
    disc(mesh,0x1577ba,.4,1.58,0,.62,.095)
  }
  bake(mesh)
  return {node,pos:node.position,el:label(),name,weight,value,x,z,h}
})
const apron=label(),ratios=[1,2,4,7],prices=[12,24,46]
let wet=0
let level,grip,cash,boost,cool,vx,vz,won,jobs,kit
function reset(s){
  wet=s?.wet??0;kit=s?.kit??0;cash=s?.cash??0;level=s?.level??0;grip=s?.grip??0;jobs=s?.jobs??0
  vx=vz=boost=cool=0;won=false;player.set(-3.85,0,0);hero.rotation.y=0
  for(const a of loads){a.pos.set(a.x,0,a.z);a.node.rotation.y=0}
}
function snapshot(){return {wet,cash,level,grip,jobs,time,won,kit}}
function shop(){
  store('Garage',cash,[
    [level===3?'Pull 7 t':'Engine → '+ratios[level+1]+' t',prices[level]??Infinity,()=>{cash-=prices[level++]}],
    [kit?'Fit turbo · longer boost':'Fit winch · shorter cable',0,()=>{kit=1-kit}],
    ['Grip '+grip+'/2 · faster on oil',grip===2?Infinity:10,()=>{cash-=10;grip++}]
  ])
}
function nearest(){return loads.slice().sort((a,b)=>gap(a.pos,player)-gap(b.pos,player))[0]}
function action(){
  if(attached){attached=null;tether.visible=false;notify('Cable released');return}
  const a=nearest()
  if(gap(a.pos,player)>3){notify('Drive closer to a load');return}
  if(a.weight>ratios[level]){notify(a.name+' needs '+a.weight+' t · upgrade in Garage');return}
  attached=a;notify('Pull left into the striped bay');burst(a.pos,yellow,6)
}
function special(){if(cool<=0){cool=4;boost=kit?.74:1.48;burst(player,white,8)}}
function objective(){
  if(won)return 'Rocket recycled'
  if(attached)return attached.name+' ◀ Tow into bay'
  if(cash>=prices[level])return 'Upgrade engine · Garage'
  return 'Hook the '+loads[level].name.toLowerCase()+' →'
}
function tick(dt){
  boost-=dt;cool-=dt
  const oily=Math.abs(player.x)<1.65&&Math.abs(Math.abs(player.z)-4.1)<1.25
  if(oily)wet+=dt
  const speed=(boost>0?11.6:7.6)*(attached?1-.31*attached.weight/ratios[level]:1)*(oily?.42+grip*.27:1)
  const damp=1-Math.exp(-dt*(oily?2.6+grip*4:8))
  vx+=(speed*moveX-vx)*damp;vz+=(speed*moveZ-vz)*damp
  player.x=limit(player.x+vx*dt,-11.38,11.37);player.z=limit(player.z+vz*dt,-5.93,5.93)
  if(Math.hypot(vx,vz)>.25){
    const angle=Math.atan2(-vz,vx)-hero.rotation.y
    hero.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(dt*11,1)
    for(const w of wheels)w.rotation.z-=dt*Math.hypot(vx,vz)*2.5
  }
  beacon.rotation.y+=dt*5;beacon.material=solids.get(kit?white:orange)
  if(!attached)return
  const a=attached
  tie(a.pos,1,(a.name==='Rocket'?3.36:2.67)-(kit?.67:0),dt)
  const diff=Math.atan2(a.pos.z-player.z,player.x-a.pos.x)-a.node.rotation.y
  a.node.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*dt*5
  if(a.pos.x< -7.14&&Math.abs(a.pos.z)<2.35){
    cash+=a.value;jobs++;burst(a.pos,yellow,28)
    a.pos.set(a.x,0,a.z);a.node.rotation.y=0;attached=null;tether.visible=false
    notify('+'+a.value+' scrap · '+a.name+' recycled',2.2)
    if(a===loads[3]){won=true;win('Rocket recycled · '+jobs+' loads delivered · '+cash+' scrap left')}
    save()
  }
}
let lastStatus=''
function publishStatus(){
  if(parent===window)return
  const state={game:config.slug,won,seconds:Math.floor(time),cash:Math.floor(cash),jobs,grip,level,kit,wet:Math.round(wet*10)/10}
  const next=JSON.stringify(state)
  if(lastStatus!==next){parent.postMessage(state,window.origin);lastStatus=next}
}
function hud(){
  publishStatus()
  text(ui.funds,cash+' scrap');text(ui.stat,ratios[level]+' t · '+(kit?'Winch':'Turbo')+' · '+jobs)
  text(ui.goal,objective());text(ui.act,attached?'Drop':'Hook');text(ui.special,cool>0?Math.ceil(cool)+'s':'Boost')
  ui.special.disabled=cool>0
  upgrades.forEach((u,i)=>u.visible=i<level)
  const near=nearest()
  for(const a of loads)mark(a.el,a.pos,a.h+.29,attached===a?'':a.name+' · '+a.weight+' t',!attached&&near===a&&a.weight<=ratios[level])
  mark(apron,{x:-9.8,z:-2.3},.6,'Crusher',!!attached)
}
run()
