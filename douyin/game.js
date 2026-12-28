'use strict';
// Douyin's screen canvas must be created before any offscreen canvas.
const B = require('../src/engine.js');
const screen = tt.createCanvas();
const g = screen.getContext('2d');
const KEY = 'berryGarden.native.v1', W = 390, H = 706;
const X = 27, Y = 208, D = 42, SIDE = 8*D, PI = Math.PI;
const ink = '#8c4734', rose = '#ed5278', dark = '#b84354', teal = '#138a86';
const images = {}, sounds = {};
const clone = o => JSON.parse(JSON.stringify(o));
const clamp = v => Math.min(1,Math.max(0,v));
const cx = i => X+(B.x(i)+.5)*D, cy = i => Y+(B.y(i)+.5)*D;
const day = () => {const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');};
let vw,vh,scale,ox,oy,dpr,ready=false,assetsDone=0,failed=[],hidden=false,activated=false;
let requestPending=false,rerender=true,time=0,idleAt=Date.now(),lastDraw=0;
let mode='home',sel=-1,magic=false,hint=null,tip='',tipUntil=0,back='play',chapter=0;
let gesture=null,buttons=[],queue=[],frame=null,startTime=0,duration=0,ratio=0;
let sidebar=false,viaSidebar=false,receipt='',toasts=[],toastUntil=0;
let profile={music:true,sound:true,motion:true,auto:true,best:{},high:{},bonus:0,claimed:'',game:null};
let storeOK=true;
try {
  const local=tt.getStorageSync(KEY);
  if(local) Object.assign(profile,typeof local==='string'?JSON.parse(local):local);
} catch(e) {storeOK=false;}
const unlocked=()=>{
  let k=0;
  while(k<B.levels.length-1 && profile.best[k]) k++;
  return k;
};
const valid=s=>s && B.levels[s.id] && s.id<=unlocked() && Array.isArray(s.board) &&
  s.board.length===B.SIZE && s.ice && s.ice.length===B.SIZE && s.left &&
  B.levels[s.id].goals.every(([k])=>Number.isInteger(s.left[k])) &&
  s.board.every(t=>t && B.art[t.c]) && Number.isInteger(s.moves);
let game=valid(profile.game)?profile.game:B.create(unlocked());
let display=clone(game);
function save(){
  try {
    profile.game=game;
    tt.setStorageSync(KEY,JSON.stringify(profile));
    storeOK=true;
  }catch(e){storeOK=false;}
}
function layout(){
  const s=tt.getSystemInfoSync();
  vw=s.windowWidth||s.screenWidth;vh=s.windowHeight||s.screenHeight;
  const safe=s.safeArea||{};
  let top=Math.max(s.statusBarHeight||0,safe.top||0)+42;
  try {
    const menu=tt.getMenuButtonBoundingClientRect();
    if(menu&&menu.bottom>0)top=menu.bottom+5;
  }catch(e){}
  const bottom=Math.max(5,safe.bottom?vh-safe.bottom:0);
  top=Math.min(vh*.19,top);
  scale=Math.min(vw/W,(vh-top-bottom)/H);
  ox=(vw-W*scale)*.5;oy=top+(vh-top-bottom-H*scale)*.44;
  dpr=Math.min(2.5,s.pixelRatio||1,2560/Math.max(vw,vh));
  screen.width=Math.round(vw*dpr);screen.height=Math.round(vh*dpr);
  gesture=null;rerender=true;
}
function want(){rerender=true;if(!requestPending&&!hidden){requestPending=true;requestAnimationFrame(loop);}}
function syncMusic(){
  const s=sounds.tea;
  if(!s)return;
  try { if(activated && profile.music && !hidden)s.play();else s.pause(); }catch(e){}
}
function fx(name='tap'){
  if(!profile.sound||hidden||!activated)return;
  const s=sounds[name];if(!s)return;
  try { if(s.currentTime>0 && s.seek)s.seek(0);s.play(); }catch(e){}
}
function audio(){
  if(activated)return;activated=true;
  for(const name of ['tea','tap','pop'])try{
    const a=tt.createInnerAudioContext();
    a.loop=name==='tea';a.volume=name==='tea' ? .36 : .6;
    a.src='assets/'+name+'.mp3';sounds[name]=a;
  }catch(e){}
  syncMusic();
}
function note(s){
  toasts=[s];toastUntil=Date.now()+2100;want();
}
function message(s,ms=2600){
  tip=s;tipUntil=Date.now()+ms;idleAt=Date.now();want();
}
function show(newMode){
  mode=newMode;gesture=null;buttons=[];sel=-1;magic=false;hint=null;
  tipUntil=0;idleAt=Date.now();want();
}
function onShow(opts){
  hidden=false;
  viaSidebar=!!opts && (opts.launchFrom||opts.launch_from)==='homepage' && opts.location==='sidebar_card';
  if(viaSidebar){
    sidebar=true;
    if(profile.claimed!==day()) {
      profile.claimed=day();profile.bonus++;
      save();
      receipt='从侧边栏回来啦，魔法棒 +1';
      if(mode!=='home') {note(receipt);receipt='';}
    }
  }
  syncMusic();want();
}
// Register synchronously, so even cold starts and resumes before image load count.
tt.onShow(onShow);
tt.onHide(()=>{hidden=true;gesture=null;syncMusic();save();});
if(tt.onWindowResize)tt.onWindowResize(()=>{layout();want();});
layout();
try {onShow(tt.getLaunchOptionsSync());}catch(e){}
if(tt.checkScene && tt.navigateToScene)try{
  tt.checkScene({scene:'sidebar',success(res){sidebar=viaSidebar||res.isExist!==false;want();},fail(){sidebar=viaSidebar;want();}});
}catch(e){}
function goSide(){
  show('play');
  try{tt.navigateToScene({scene:'sidebar',fail:()=>note('暂时无法打开侧边栏，请稍后再试')});}
  catch(e){note('当前环境暂不支持侧边栏');}
}
const keys=[...new Set(B.art.concat(['logo','garden','bunny','wand','hint','mix']))];
function loadArt(names){
  failed=[];
  for(const k of names){
    const img=tt.createImage();
    img.onload=()=>{images[k]=img;assetsDone++;want();};
    img.onerror=()=>{failed.push(k);want();};
    img.src='assets/'+k+(k==='garden'?'.jpg':'.png');
  }
  want();
}
function settled(){
  display=clone(game);frame=null;queue=[];
  const result=B.outcome(game);
  show(result);
  if(result==='win')fx('pop');
}
function begin(id){
  if(!B.levels[id]||id>unlocked())return;
  game=B.create(id);save();settled();
}
function enter(){
  save();settled();
  if(receipt){note(receipt);receipt='';}
}
function step(){
  frame=queue.shift();
  if(!frame){settled();return;}
  startTime=Date.now();ratio=0;
  duration=({invalid:222,swap:141,match:225,drop:237,mix:395})[frame.type];
  if(frame.type==='match'){
    fx('pop');frame.hitSet=new Set(frame.hits);
    if(frame.chain>1)duration+=24;
  }
  if(frame.type==='mix')fx('pop');
  if(!profile.motion)duration=frame.type==='invalid'?100:43;
  want();
}
function advance(){
  if(frame.board)display.board=frame.board;
  if(frame.type==='match'){
    display.score=frame.score;display.left=frame.left;display.ice=frame.ice;
  }
  step();
}
function act(action){
  if(frame||mode!=='play')return;
  const bonus=action.kind==='wand' && !game.wand && profile.bonus>0;
  if(bonus){game.wand=1;profile.bonus--;}
  queue=B.turn(game,action);
  if(!queue.length)return;
  hint=null;sel=-1;magic=false;gesture=null;tipUntil=0;
  if(queue[0].type==='invalid')note('这两颗不能消除，不扣步数');
  if(queue[0].type==='mix')note('糖果重新排好啦');
  if(B.outcome(game)==='win'){
    const k=game.id;
    profile.best[k]=Math.max(profile.best[k]||0,B.stars(game));
    profile.high[k]=Math.max(profile.high[k]||0,B.total(game));
  }
  // Store the final board before starting animation, including on mid-cascade exits.
  save();display.moves=game.moves;display.wand=game.wand;display.mix=game.mix;
  step();
}
function doHint(){
  sel=-1;magic=false;hint=B.choices(game)[0];
  if(hint)message('交换这两颗发光的糖果',3300);
}
function boost(k){
  if(k==='hint'){doHint();return;}
  if(k==='mix'){
    if(!game.mix)return note('本关的重排用完啦');
    act({kind:'mix'});return;
  }
  if(!game.wand&&!profile.bonus)return note('本关的魔法棒用完啦');
  magic=!magic;sel=-1;hint=null;tipUntil=0;want();
}
function pick(i){
  if(i<0)return;
  hint=null;idleAt=Date.now();
  if(magic){act({kind:'wand',a:i});return;}
  if(sel>=0 && B.neighbors(sel,i)){act({a:sel,b:i});return;}
  sel=sel===i?-1:i;fx();want();
}
let section=0;
function levels(){chapter=B.chapterOf(game.id);show('map');}
function directory(){section=Math.floor(chapter/10);show('directory');}
function latest(){chapter=B.chapterOf(unlocked());show('map');}
function returnToGame(){show(B.outcome(game));}
function playLevel(id){
  if(id>unlocked())return note('先通过第 '+(unlocked()+1)+' 关吧');
  if(id===game.id && B.outcome(game)==='play')return show('play');
  if(B.outcome(game)==='play' && (game.moves!==B.levels[game.id].moves||game.score||game.mix<2)){
    pendingLevel=id;back='map';show('confirm');
  } else begin(id);
}
let pendingLevel=0;
function retry(){pendingLevel=game.id;back='settings';show('confirm');}
function point(evt){
  const p=(evt.changedTouches&&evt.changedTouches[0])||(evt.touches&&evt.touches[0]);
  if(!p)return null;
  return {x:((p.clientX??p.pageX)-ox)/scale,y:((p.clientY??p.pageY)-oy)/scale,id:p.identifier};
}
function indexAt({x,y}){
  return x<X||x>=X+SIDE||y<Y||y>=Y+SIDE?-1:Math.floor((x-X)/D)+8*Math.floor((y-Y)/D);
}
function inside(p,b){return p.x>=b.x&&p.y>=b.y&&p.x<b.x+b.w&&p.y<b.y+b.h;}
tt.onTouchStart(e=>{
  if(hidden||frame||gesture)return;
  const p=point(e);if(!p)return;
  if(ready)audio();
  const target=buttons.find(b=>inside(p,b));
  gesture={...p,target,i:!target&&mode==='play'&&ready?indexAt(p):-1};idleAt=Date.now();want();
});
function slide(p){
  const a=gesture.i,dx=p.x-gesture.x,dy=p.y-gesture.y;
  if(a<0||magic||Math.max(Math.abs(dx),Math.abs(dy))<D*.32)return false;
  const b=a+(Math.abs(dx)>Math.abs(dy)?Math.sign(dx):8*Math.sign(dy));
  gesture=null;
  if(B.neighbors(a,b))act({a,b});
  else want();
  return true;
}
tt.onTouchMove(e=>{
  if(!gesture||frame)return;
  const p=point(e);if(p&&gesture.id===p.id)slide(p);
});
tt.onTouchEnd(e=>{
  if(!gesture||frame)return;
  const p=point(e)||gesture;
  if(p.id!==gesture.id||slide(p))return;
  const {target,i}=gesture;gesture=null;
  if(target&&inside(p,target)){fx();target.click();}
  else if(i>=0&&i===indexAt(p))pick(i);
  want();
});
tt.onTouchCancel(()=>{gesture=null;want();});
// Drawing helpers use logical coordinates. Avoid browser-only Path2D and roundRect.
function round(x,y,w,h,r,fill,stroke,lw=1){
  r=Math.min(w/2,h/2,r);
  g.beginPath();g.moveTo(x+r,y);g.lineTo(x+w-r,y);g.quadraticCurveTo(x+w,y,x+w,y+r);
  g.lineTo(x+w,y+h-r);g.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  g.lineTo(x+r,y+h);g.quadraticCurveTo(x,y+h,x,y+h-r);
  g.lineTo(x,y+r);g.quadraticCurveTo(x,y,x+r,y);g.closePath();
  if(fill){g.fillStyle=fill;g.fill();}
  if(stroke){g.lineWidth=lw;g.strokeStyle=stroke;g.stroke();}
}
function dot(x,y,r,c){
  g.beginPath();g.arc(x,y,r,0,2*PI);g.fillStyle=c;g.fill();
}
function line(x,y,x2,y2,width,color){
  g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.lineWidth=width;g.strokeStyle=color;g.lineCap='round';g.stroke();
}
function grad(y,h,c1,c2){
  const c=g.createLinearGradient(0,y,0,y+h);c.addColorStop(0,c1);c.addColorStop(1,c2);return c;
}
function word(text,x,y,size=15,color=ink,weight=true,outline=null,align='center'){
  g.font=(weight?'bold ':'')+size+'px sans-serif';
  g.textAlign=align;g.textBaseline='middle';
  if(outline){g.lineJoin='round';g.lineWidth=4;g.strokeStyle=outline;g.strokeText(String(text),x,y);}
  g.fillStyle=color;g.fillText(String(text),x,y);
}
function art(k,x,y,w,h=w,angle=0){
  const a=images[k];if(!a)return;
  if(!angle){g.drawImage(a,x-w*.5,y-h*.5,w,h);return;}
  g.save();g.translate(x,y);g.rotate(angle);g.drawImage(a,-w*.5,-h*.5,w,h);g.restore();
}
function star(x,y,r,active){
  g.beginPath();
  for(let i=0;i<10;i++){
    const a=PI*(i/5-.5),q=r*(i%2?.55:1);
    g[i?'lineTo':'moveTo'](x+q*Math.cos(a),y+q*Math.sin(a));
  }
  g.closePath();g.lineJoin='round';g.lineWidth=2.2;g.strokeStyle=active?'#d8852e':'#ce9c78';g.stroke();
  g.fillStyle=active?grad(y-r,r*2,'#fff878','#ffa616'):'#fff9e9';g.fill();
}
function glint(x,y,r,c){
  g.beginPath();g.moveTo(x,y-r);g.quadraticCurveTo(x,y,x+r*.8,y);g.quadraticCurveTo(x,y,x,y+r);
  g.quadraticCurveTo(x,y,x-r*.8,y);g.quadraticCurveTo(x,y,x,y-r);g.fillStyle=c;g.fill();
}
function plate(x,y,w,h,r=22,pink=false){
  round(x,y+6,w,h,r,'rgba(121,52,32,.19)');
  round(x,y+3.5,w,h,r,pink?'#df6478':'#ec9360');
  round(x,y,w,h,r,grad(y,h,pink?'#ffbbbc':'#fffef3',pink?'#ff949f':'#ffedce'),pink?'#f67891':'#ffaa74',1.5);
  round(x+2,y+2,w-4,h-4,r-2,null,'#fffefa',2);
}
function hit(x,y,w,h,click){buttons.push({x,y,w,h,click});}
function button(x,y,w,h,text,click,kind='light',size=16){
  hit(x-1,y-2,w+2,h+5,click);
  const pressed=gesture&&gesture.target&&gesture.target.x===x-1&&gesture.target.y===y-2;
  if(pressed)y+=2;
  const vivid=kind==='pink'||kind==='mint';
  const a=kind==='pink'?['#d33b64','#ff9d9d','#f64d7b','#f55c77']:
    kind==='mint'?['#258e83','#71e4c1','#23baab','#37b69d']:['#db8255','#fffef8','#ffeacd','#ed9a60'];
  const r=Math.min(h/2,22);
  round(x,y+(pressed?1:4),w,h,r,a[0]);round(x,y,w,h,r,grad(y,h,a[1],a[2]),a[3],1.4);
  round(x+2,y+2,w-4,h-4,r-2,null,'rgba(255,255,255,.9)',1.6);
  if(text)word(text,x+w/2,y+h/2+1,size,vivid?'#fffdf6':'#ab4d33',true,vivid?a[0]:null);
}
function background(){
  g.fillStyle='#c7f3fa';g.fillRect(0,0,vw,vh);
  if(images.garden){
    const q=Math.max(vw/1672,vh/941);
    g.drawImage(images.garden,(vw-1672*q)*.5,(vh-941*q)*.5,1672*q,941*q);
  }
}
function hud(){
  art('logo',89,33,152,59);
  if(sidebar){
    button(173,12,83,37,'',()=>show('side'));
    art('wand',190,30,22);word('侧边栏',224,31,13,dark);
    if(profile.claimed!==day())dot(249,13,5,'#fd4776');
  }
  button(264,12,65,37,'选关',levels,'light',14);
  button(337,12,39,37,'',()=>show('settings'));
  for(let i=0;i<8;i++){
    const a=PI*i/4;
    line(356.5+Math.cos(a)*7,30.5+Math.sin(a)*7,356.5+Math.cos(a)*9,30.5+Math.sin(a)*9,3.8,'#b05d3e');
  }
  dot(356.5,30.5,8,'#b05d3e');dot(356.5,30.5,5.2,'#fff3db');dot(356.5,30.5,2.7,'#b05d3e');
  plate(85,70,290,112);
  line(194,80,194,139,1,'#ffc59b');
  word('剩余步数',144,93,13);
  word(display.moves,144,121,34,display.moves<=5?'#e53436':rose,true,'#fff');
  word('本关目标',283,89,13);
  const level=B.levels[game.id];
  const span=level.goals.length===3?54:72;
  level.goals.forEach(([k,n],j)=>{
    const x=283+(j-(level.goals.length-1)/2)*span;
    art(B.art[k],x,113,30);
    if(k===B.CRAFT)star(x+11,121,7,true);
    const left=display.left[k]||0;
    word(left?(n-left)+'/'+n:'完成',x,137,12,left?ink:teal);
  });
  round(105,147,260,27,12,'#ffebcf','#ffd3b3');
  word('得分  '+display.score,149,161,12,'#b74c32');
  const t=clamp(display.score/level.par);
  round(196,156,153,8,4,'#da9d7b');
  if(t)round(196,156,153*t,8,4,'#ffb217');
  [.30,.64,1].forEach(v=>star(196+153*v,160,9,t>=v));
  round(14,144,91,33,11,'#df4765');round(14,141,91,33,11,grad(141,33,'#ff99a5','#fb4d76'),'#fff4c0',2);
  round(17,144,85,27,9,null,'#ffb9ad');
  word('第 '+(game.id+1)+' 关',59,159,game.id>=99?14:16,'#fff',true,'#d94a6a');
  art('bunny',59,113,101,75,profile.motion ? .025*Math.sin(time/780) : 0);
}
function candy(tile,x,y,a){
  if(a<=.01)return;
  const sz=36*a;
  if(tile.p==='bomb'){dot(x,y,sz*.55,'#ffaf34');dot(x,y,sz*.48,'#fff3b3');}
  art(B.art[tile.c],x,y,sz);
  if(tile.p==='bomb')star(x,y,sz*.24,true);
  if(tile.p==='col'||tile.p==='row'){
    g.save();g.translate(x,y);if(tile.p==='col')g.rotate(PI/2);
    for(const k of [-1,1])line(-sz*.37,k*sz*.08,sz*.37,k*sz*.08,sz*.085,'rgba(255,255,255,.94)');
    g.restore();
  }
}
function effects(f,t){
  g.save();
  for(const b of f.blasts){
    const x=cx(b.i),y=cy(b.i);
    g.globalAlpha=1-t;
    if(b.p==='row'||b.p==='col'){
      if(b.p==='col')line(x,Y,x,Y+SIDE,12,'#fffbdc');else line(X,y,X+SIDE,y,12,'#fffbdc');
    }else{
      g.beginPath();g.arc(x,y,(b.p==='bomb'?57:109)*t,0,PI*2);
      g.lineWidth=7;g.strokeStyle='#fff6b7';g.stroke();
    }
  }
  if(profile.motion)for(const i of f.hits){
    for(let j=0;j<5;j++){
      const a=j*PI*.4+i,d=(8+t*(21+j*2)),x=cx(i)+Math.cos(a)*d,y=cy(i)+Math.sin(a)*d+t*t*11;
      g.globalAlpha=1-t*t;
      if(j%2)dot(x,y,3.6-2*t,j===1?'#ffae5f':'#ff7097');
      else glint(x,y,8-4*t,j?'#fff8a6':'#fff');
    }
  }
  g.restore();
}
function grid(){
  plate(15,196,360,360,26,true);
  round(21,202,348,348,21,null,'#ffecd3',1.4);
  round(25,206,340,340,17,'#fff7d8','#eb865f',1.25);
  const f=frame,p=profile.motion?ratio:1,drop=f&&f.type==='drop',match=f&&f.type==='match';
  const pulse=profile.motion?Math.sin(time/233):0;
  g.save();round(X,Y,SIDE,SIDE,15,'#fff8df');g.clip();
  for(let i=0;i<B.SIZE;i++){
    const x=cx(i),y=cy(i);
    if((B.x(i)+B.y(i))%2){
      g.fillStyle='#ffe1c5';g.fillRect(x-21,y-21,42,42);
    }
    if(display.ice[i])art('ice',x,y,43);
    if(display.ice[i]===2){
      round(x-19,y-19,38,38,9,'rgba(71,116,255,.42)','#346ae1',3.2);
      round(x-16,y-16,32,32,7,null,'#dcf7ff',1.4);
    }
    if(sel===i||hint&&(hint.a===i||hint.b===i)){
      round(x-19,y-19,38,38,11,sel===i?'#ffbc98':'#fff174','#fff',5);
      round(x-19,y-19,38,38,11,null,sel===i?'#ef4772':'#ef962b',2.9);
    }
  }
  for(let i=0;i<B.SIZE;i++){
    let x=cx(i),y=cy(i),z=sel===i ? 1.13 : display.ice[i] ? .89 : 1,tile=display.board[i];
    if(hint&&(i===hint.a||i===hint.b)){
      const other=i===hint.a?hint.b:hint.a;
      const delta=(1+pulse)*.05;
      x+=(cx(other)-x)*delta;y+=(cy(other)-y)*delta;
      z=1+pulse*.08;
    }
    if(f){
      if((f.type==='swap'||f.type==='invalid')&&(f.a===i||f.b===i)){
        const q=f.type==='invalid'?Math.sin(p*PI)*.66:p*p*(3-2*p);
        const other=i===f.a?f.b:f.a;
        x+=(cx(other)-x)*q;y+=(cy(other)-y)*q;
      }else if(drop){
        const dy=y-cy(f.from[i]);
        y-=dy*(1-p)**2;
        if(dy>0)y+=Math.sin(p*PI*2.5)*(p>.8?2:0);
        tile=f.board[i];
      }else if(match&&f.hitSet.has(i)){
        z*=p<.22?1+.9*p:Math.max(0,1.2-1.6*(p-.22));
      }else if(f.type==='mix'){
        z*=Math.abs(2*p-1);
        if(p>=.5)tile=f.board[i];
      }
    }
    candy(tile,x,y,z);
    if(display.ice[i]===2){
      dot(cx(i)-13,cy(i)-13,7,'#3156bb');
      word('2',cx(i)-13,cy(i)-12.4,10,'#fff');
    }
  }
  if(match)effects(f,p);
  g.restore();
  for(const x of [26,364])for(const y of [207,545])art('flower',x,y,21);
  if(match){
    const center=f.hits.reduce((a,i)=>[a[0]+cx(i),a[1]+cy(i)],[0,0]);
    const xx=Math.max(96,Math.min(294,center[0]/f.hits.length));
    const yy=Math.max(221,center[1]/f.hits.length-26*p);
    word((f.chain>1?f.chain+' 连消  ':'')+'+'+f.points,xx,yy,23,'#ed4761',true,'#fffceb');
  }
}
function foot(){
  let guide=B.objective(display)||'滑动交换，连成 3 个相同图案即可消除';
  if(sel>=0)guide='再点一颗相邻的糖果进行交换';
  if(time<tipUntil)guide=tip;
  if(magic)guide='点选一格施放魔法，再点魔法棒取消';
  if(frame&&frame.auto)guide='没有可消除的组合，已自动重排';
  if(!storeOK)guide='存储空间不足，本次进度仅在当前会话保留';
  if(time>=toastUntil){
    round(45,567,300,27,14,'rgba(255,251,229,.94)','#ffc291');
    word(guide,195,581,13,magic?dark:ink);
  }
  ['wand','mix','hint'].forEach((key,j)=>{
    const x=92+j*103,y=633,active=j===0&&magic;
    const amount=[display.wand+profile.bonus,display.mix,null][j];
    hit(x-40,y-32,80,91,()=>boost(key));
    if(active)dot(x,y,35,'#fff894');
    plate(x-29,y-29,58,58,29,active);
    if(amount===0)g.globalAlpha=.46;
    art(key,x,y,46,46,active?Math.sin(time/155)*.15:0);g.globalAlpha=1;
    if(amount!==null){
      dot(x+21,y-22,12,'#fff7df');dot(x+21,y-22,10.7,amount?rose:'#bb9688');word(amount,x+21,y-21,13,'#fff');
    }
    word(['魔法棒','重排','提示'][j],x,683,15,ink,true,'#fff5da');
  });
}
function home(){
  const bob=profile.motion?Math.sin(time/560):0;
  for(let k=0;k<11;k++){
    const t=profile.motion?time%15000/15000:0;
    const px=(k*133+35)%W+13*Math.sin(t*PI*2+k),py=((t+k*.091)%1)*734-16;
    art('flower',px,py,12+k%3*5,12+k%3*5,k+PI*t*2);
  }
  art('logo',195,100+4*bob,325,127);
  art('star',60,230-5*bob,53,53,-.25);
  art('berry',324,256+5*bob,67,67,.36);
  art('heart',86,314+4*bob,49,49,-.25);
  for(let k=0;k<6;k++)glint([48,122,286,338,305,67][k],[297,185,189,207,323,178][k],8+3*bob,'#fffbe5');
  plate(34,335,322,286,30);
  art('bunny',195,265+3*bob,254,187);
  const won=B.outcome(game)==='win',lost=B.outcome(game)==='lose';
  const id=won&&game.id<B.levels.length-1?game.id+1:game.id;
  const fresh=game.moves===B.levels[game.id].moves&&!game.score;
  word(receipt||('第 '+(id+1)+' 关    ·    '+B.levels[id].name),195,380,17,dark);
  const btn=lost?'再试一次':won?(id===game.id?'查看成绩':'下一关'):!fresh?'继续游戏':'开始游戏';
  button(80,403,230,60,btn,()=>{
    if(lost||id!==game.id)begin(id);else enter();
    if(receipt){note(receipt);receipt='';}
  },'pink',25);
  word('健康游戏忠告',195,497,15,ink);
  ['抵制不良游戏，拒绝盗版游戏。','注意自我保护，谨防受骗上当。','适度游戏益脑，沉迷游戏伤身。','合理安排时间，享受健康生活。'].forEach((s,i)=>word(s,195,522+i*22,14,ink,false));
  word('第 '+(B.chapterOf(id)+1)+' 章    '+B.chapters[B.chapterOf(id)]+'    ·    共 '+B.levels.length+' 关',195,660,15,ink,true,'#fffae9');
}
function panel(title,h,close){
  buttons=[];
  g.save();g.fillStyle='rgba(71,36,58,.44)';
  g.fillRect(-ox/scale-1,-oy/scale-1,vw/scale+3,vh/scale+3);g.restore();
  const y=(H-h)/2;
  plate(25,y,340,h,27);
  round(92,y-15,206,50,22,'#c44c58');
  round(92,y-19,206,50,22,grad(y-19,50,'#ff9e9c','#f4587d'),'#fff2c8',2);
  word(title,195,y+7,22,'#fff',true,'#da4861');
  if(close)button(315,y+10,37,37,'×',close,'light',25);
  return y;
}
function firstId(ch){return ch*B.perChapter;}
function progressBar(y){
  const stars=Object.values(profile.best).reduce((a,b)=>a+b,0);
  star(75,y-1,9,true);
  word(stars+' / '+B.levels.length*3,122,y,14);
  word('已通关 '+Object.keys(profile.best).length+' / '+B.levels.length,254,y,14);
}
function mapPanel(){
  const y=panel('花园选关',536,returnToGame);
  word('第 '+(chapter+1)+' 章   '+B.chapters[chapter],195,y+73,18,dark);
  if(chapter)button(47,y+52,41,37,'‹',()=>{chapter--;},'light',26);
  if(chapter<B.chapters.length-1)button(302,y+52,41,37,'›',()=>{chapter++;},'light',26);
  const top=unlocked();
  for(let k=0;k<B.perChapter;k++){
    const x=43+(k%2)*156,yy=y+107+Math.floor(k/2)*65;
    const id=firstId(chapter)+k,active=game.id===id,locked=id>top;
    if(locked)round(x,yy,148,57,14,'#f8e3c9','#eac8a7',1.6);
    else plate(x,yy,148,56,15,active);
    const c=locked?'#9b6e59':active?'#fff':dark;
    if(!locked)dot(x+29,yy+28,19,active?'#e85373':'#ffe1cd');
    word(id+1,x+29,yy+29,id>=99?16:18,c);
    word(B.levels[id].name,x+95,yy+19,14,locked?'#966854':ink);
    if(locked){
      g.beginPath();g.arc(x+95,yy+38,4,PI,2*PI);g.lineWidth=2;g.strokeStyle='#bb8e73';g.stroke();
      round(x+88,yy+37,14,10,3,'#bb8e73');
    }else for(let j=0;j<3;j++)star(x+76+19*j,yy+39,7.6,j<(profile.best[id]||0));
    hit(x,yy,148,57,()=>playLevel(id));
  }
  progressBar(y+446);
  button(45,y+470,142,44,'章节目录',directory,'mint');
  button(203,y+470,142,44,'定位最新关',latest,'pink');
}
function chapterPanel(){
  const y=panel('章节目录',536,()=>show('map'));
  const top=B.chapterOf(unlocked());
  for(let k=0;k<B.chapters.length/10;k++){
    button(42+62*k,y+56,58,34,(10*k+1)+'–'+(10*k+10),()=>{section=k;},section===k?'pink':'light',13);
  }
  for(let k=0;k<10;k++){
    const i=section*10+k,start=firstId(i),x=43+(k%2)*156,yy=y+107+Math.floor(k/2)*65;
    const stars=B.levels.slice(start,start+B.perChapter).reduce((sum,l)=>sum+(profile.best[l.id]||0),0);
    if(i===chapter)plate(x,yy,148,56,14,true);
    else round(x,yy,148,57,14,i>top?'#f7e6d2':'#ffefc7','#ebc38b',1.3);
    word('第 '+(i+1)+' 章  '+B.chapters[i],x+74,yy+18,14,i<=top?dark:ink);
    word((start+1)+'–'+(start+B.perChapter)+' 关',x+49,yy+40,12,ink,false);
    if(i>top)word('待解锁',x+116,yy+40,11,'#986449',false);
    else {star(x+99,yy+39,6,true);word(stars+'/30',x+121,yy+40,11,ink);}
    hit(x,yy,148,57,()=>{chapter=i;show('map');});
  }
  progressBar(y+446);
  button(45,y+470,142,44,'返回选关',()=>show('map'),'light');
  button(203,y+470,142,44,'定位最新关',latest,'mint');
}
function settingsPanel(){
  const y=panel('游戏设置',427,()=>show('play'));
  [['music','背景音乐'],['sound','消除音效'],['auto','自动提示'],['motion','动态效果']].forEach(([k,t],j)=>{
    const yy=y+80+52*j;
    word(t,114,yy,16);
    round(239,yy-15,73,30,15,profile[k]?'#27b6a6':'#cbab96');
    dot(239+(profile[k]?57:16),yy,12.6,'#fffdf3');
    word(profile[k]?'开':'关',239+(profile[k]?23:50),yy,13,'#fff');
    hit(64,yy-23,260,46,()=>{profile[k]=!profile[k];if(k==='music')syncMusic();save();});
    if(j<3)line(61,yy+26,327,yy+26,1,'#f7d3ab');
  });
  button(53,y+282,133,47,'玩法说明',()=>show('help'));
  button(203,y+282,133,47,'重新开始',retry);
  button(85,y+351,220,49,'继续游戏',()=>show('play'),'pink',19);
}
function helpPanel(){
  const y=panel('消除小课堂',471,()=>show('settings'));
  const rows=[['berry','滑动或点相邻两格交换，凑齐三个消除。'],['star','特殊糖任务计入条纹糖、爆炸糖和彩虹糖。'],['rainbow','四连合成条纹糖，五连合成彩虹糖。'],['heart','摆成 T 或 L 形，合成能炸开一圈的糖果。'],['ice','消除冰上糖果，标 2 的深蓝冰要消两次。'],['flower','让樱花落到底行，差一格时可直接下滑。'],['wand','魔法棒可消除一格，使用道具不扣步数。']];
  rows.forEach(([k,t],j)=>{art(k,65,y+73+j*46,32);word(t,90,y+73+j*46,13,ink,false,null,'left');});
  button(100,y+398,190,46,'知道啦',()=>show('play'),'pink',18);
}
function confirmPanel(){
  const same=game.id===pendingLevel;
  const y=panel(same?'重新开始':'切换关卡',231,()=>show(back));
  word(same?'再试一次这一关吗？':'前往第 '+(pendingLevel+1)+' 关吗？',195,y+78,18);
  word('本局进度会清空，已获得的星星会保留。',195,y+112,14,ink,false);
  button(54,y+153,128,48,'取消',()=>show(back));
  button(207,y+153,128,48,'确定',()=>begin(pendingLevel),'pink');
}
function sidePanel(){
  const y=panel('侧边栏礼包',349,()=>show('play'));
  art('wand',195,y+104,98);
  const claimed=profile.claimed===day();
  word(claimed?'今天已领取 1 根魔法棒':'每天可领 1 根魔法棒',195,y+177,19,dark);
  word('打开抖音首页侧边栏，点击「莓莓消消」',195,y+214,14);
  word('返回游戏后自动领取，道具可跨关保留。',195,y+238,14);
  button(93,y+274,204,49,claimed?'回到游戏':'去侧边栏',claimed?()=>show('play'):goSide,claimed?'mint':'pink',18);
}
function resultPanel(){
  const won=mode==='win',last=game.id===B.levels.length-1;
  const y=panel(won?(last?'花园大通关':'闯关成功'):'就差一点啦',384);
  if(won){
    for(let j=0;j<3;j++)star(195+(j-1)*64,y+94+(j===1?-11:5),j===1?36:29,j<B.stars(game));
    if(profile.motion)for(let j=0;j<28;j++){
      const a=(time/2900+j*.37)%1;
      const x=j%2?44+j:346-j;
      glint(x+9*Math.sin(a*8+j),y+32+a*287,3+6*Math.sin(a*PI),['#fc7e89','#ffbc2f','#68cbaa'][j%3]);
    }
  }else art('bunny',195,y+95,133,98);
  word('第 '+(game.id+1)+' 关    '+B.levels[game.id].name,195,y+160,17);
  word(B.total(game)+' 分',195,y+203,29,dark);
  if(won)word('剩余 '+game.moves+' 步加分已计入    ·    最高分 '+profile.high[game.id],195,y+238,14,ink,false);
  else word('试试四连或五连，能一次清除更多糖果',195,y+238,14,ink,false);
  button(79,y+267,232,51,won?(last?'回到花园':'下一关'):'再试一次',()=>won&&last?levels():begin(game.id+(won?1:0)),'pink',20);
  if(won&&last)button(129,y+330,132,35,'重玩本关',()=>begin(game.id),'light',15);
  else button(129,y+330,132,35,'选关',levels,'light',15);
}
function draw(){
  buttons=[];g.save();g.scale(dpr,dpr);background();
  g.translate(ox,oy);g.scale(scale,scale);
  if(!ready){
    plate(52,250,286,153,23);
    const error=failed.length && (failed.length+assetsDone===keys.length);
    word(error?'有素材未加载成功':'莓莓消消',195,294,24,dark);
    if(error)button(104,330,182,43,'重新加载',()=>loadArt(failed.slice()),'pink');
    else{
      round(94,334,202,12,6,'#f5ccad');
      if(assetsDone)round(94,334,202*assetsDone/keys.length,12,6,rose);
      word('正在布置花园…',195,370,14);
    }
  }else if(mode==='home')home();
  else{
    hud();grid();foot();
    if(mode==='map')mapPanel();
    if(mode==='directory')chapterPanel();
    if(mode==='settings')settingsPanel();
    if(mode==='help')helpPanel();
    if(mode==='confirm')confirmPanel();
    if(mode==='side')sidePanel();
    if(mode==='win'||mode==='lose')resultPanel();
  }
  if(time<toastUntil){
    round(38,562,314,36,18,'#834938','#fff0bd',1.5);
    word(toasts[0],195,581,15,'#fff8e4');
  }
  g.restore();
}
function loop(){
  requestPending=false;
  if(hidden)return;
  time=Date.now();
  if(!ready && assetsDone===keys.length)ready=true;
  if(frame){
    ratio=clamp((time-startTime)/duration);
    if(ratio>=1)advance();
  } else if(mode==='play' && profile.auto && !gesture && !magic && !hint && sel<0 && time-idleAt>9200){
    doHint();
  }
  const moving=profile.motion&&(mode==='home'||mode==='win'||(mode==='play'&&(magic||hint)));
  if(rerender||frame||moving&&time-lastDraw>34){
    rerender=false;draw();lastDraw=time;
  }
  if(frame||moving)wantFrame();
  else if(!requestPending){
    // Wake only for an outstanding message, idle hint or a new input.
    const next=Math.min(toastUntil>time?toastUntil:Infinity,tipUntil>time?tipUntil:Infinity,
      mode==='play'&&profile.auto&&!hint&&!magic&&sel<0&&!gesture?idleAt+9201:Infinity);
    if(isFinite(next))schedule(next-time);
  }
}
let wakeup;
function schedule(ms){clearTimeout(wakeup);wakeup=setTimeout(want,Math.max(10,ms));}
function wantFrame(){if(!requestPending&&!hidden){requestPending=true;requestAnimationFrame(loop);}}
loadArt(keys);
