// Run after build with node --test douyin/native.test.cjs.
// Tests the deployable game.js exactly as shipped, using only touch and lifecycle callbacks.
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const B=require('../src/engine.js'),dir=path.resolve(__dirname,'../dist/minigame');
const code=fs.readFileSync(path.join(dir,'game.js'),'utf8');
function instance(seed=531,existing='',launch={},notSupported=false){
  let store=existing,events={},frame=null,now=30000,nav=0,depth=0,words=[],timer=null;
  const sys={pixelRatio:2,windowWidth:390,windowHeight:756,statusBarHeight:0,safeArea:{bottom:748}};
  const g={save(){depth++;},restore(){assert.ok(--depth>=0);},
    drawImage(img){assert.ok(img.data);},
    fillText(text,x,y){assert.ok(Number.isFinite(x+y));words.push(text);},
    createLinearGradient:()=>({addColorStop(){}})};
  for(const k of ['moveTo','lineTo','quadraticCurveTo','beginPath','closePath','fill','stroke','fillRect','strokeText','translate','rotate','scale','arc','clip'])g[k]=()=>{};
  const tt={createCanvas:()=>({getContext:k=>{assert.equal(k,'2d');return g;}}),
    getSystemInfoSync:()=>sys,getLaunchOptionsSync:()=>launch,
    createImage(){return {set src(p){assert.ok(fs.existsSync(path.join(dir,p)));this.data=p;this.onload();}};},
    getStorageSync:()=>store,setStorageSync(k,s){assert.equal(k,'berryGarden.native.v1');store=s;},
    createInnerAudioContext(){return {set src(p){assert.ok(fs.existsSync(path.join(dir,p)));},play(){},pause(){}};},
    checkScene(o){assert.equal(o.scene,'sidebar');o.success({isExist:!notSupported});},
    navigateToScene(o){assert.equal(o.scene,'sidebar');nav++;}};
  for(const k of ['Show','Hide','WindowResize','TouchStart','TouchMove','TouchEnd','TouchCancel'])tt['on'+k]=cb=>events[k]=cb;
  const math=Object.create(Math);math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  vm.runInNewContext(code,{tt,Math:math,Date:class extends Date {static now(){return now;}},
    requestAnimationFrame(cb){frame=cb;},setTimeout(cb,delay){timer={cb,at:now+delay};return 1;},clearTimeout(){timer=null;}});
  function tick(ms=32){
    now+=ms;
    if(timer&&timer.at<=now){const t=timer;timer=null;t.cb();}
    if(frame){const previous=words;words=[];const f=frame;frame=null;f(now);if(!words.length)words=previous;assert.equal(depth,0);}
  }
  function wait(){
    for(let i=0;i<180 && frame&&!words.includes('闯关成功')&&!words.includes('花园大通关');i++)tick(450);
  }
  function fire(type,x,y){events['Touch'+type]({changedTouches:[{identifier:1,clientX:x,clientY:y+42}]});}
  function tap(x,y){fire('Start',x,y);fire('End',x,y);tick();}
  const pos=i=>[48+42*B.x(i),229+42*B.y(i)];
  function swap({a,b},drag=true){
    if(drag){fire('Start',...pos(a));fire('Move',...pos(b));fire('End',...pos(b));tick();}
    else {tap(...pos(a));tap(...pos(b));}
  }
  tick();
  return {tick,tap,swap,wait,events,has:s=>words.includes(s),count:()=>nav,serial:()=>store,data:()=>JSON.parse(store),game:()=>JSON.parse(store).game};
}
test('save on swap before animation, free invalid swaps, resume, settings and retry',()=>{
  const m=instance(54,'',{},true);
  m.tap(195,432);assert.ok(!m.has('侧边栏'));
  const s=m.game(),choices=B.choices(s);
  const i=s.board.findIndex((_,j)=>B.x(j)<7&&!choices.some(o=>o.a===j&&o.b===j+1));
  m.swap({a:i,b:i+1});m.wait();assert.deepEqual(m.game(),s);
  m.swap(choices[0],false);assert.equal(m.game().moves,s.moves-1);
  m.events.Hide();
  const r=instance(463,m.serial());
  assert.ok(r.has('继续游戏'));r.tap(195,431);assert.deepEqual(r.game(),m.game());
  r.tap(357,30);r.tap(260,222);assert.equal(r.data().music,false);
  r.tap(275,444);assert.ok(r.has('确定'));r.tap(274,415);assert.equal(r.game().moves,s.moves);
});
test('sidebar gift, cold and hot return, daily idempotence, no unsupported entry',()=>{
  const entry={launchFrom:'homepage',location:'sidebar_card'};
  const m=instance(18);m.tap(195,431);assert.ok(m.has('侧边栏'));
  m.tap(213,30);assert.ok(m.has('去侧边栏'));m.tap(195,480);assert.equal(m.count(),1);
  m.events.Hide();m.events.Show({});m.tick();assert.equal(m.data().bonus,0);
  m.events.Show(entry);m.tick();assert.equal(m.data().bonus,1);
  m.events.Show(entry);m.tick();assert.equal(m.data().bonus,1);
  const cold=instance(72,m.serial(),entry);cold.tap(195,430);assert.equal(cold.data().bonus,1);
  for(let i=0;i<4;i++){cold.tap(92,633);cold.tap(48,229);cold.wait();}
  assert.equal(cold.game().wand,0);assert.equal(cold.data().bonus,0);
  const first=instance(314,'',entry);first.tap(195,432);assert.equal(first.data().bonus,1);
});
test('loss screen and replay',()=>{
  const m=instance(15);m.tap(195,430);
  const p=m.data();p.game.moves=1;
  const r=instance(51,JSON.stringify(p));r.tap(195,430);r.swap(B.choices(r.game())[0]);r.wait();
  assert.ok(r.has('再试一次'));r.tap(195,453);assert.equal(r.game().moves,24);
});
test('play and unlock 500 levels with alternating swipes and tap pairs, no test hooks',()=>{
  const m=instance(3592);m.tap(195,431);
  let turns=0,retries=0;
  for(let id=0;id<B.levels.length;id++){
    assert.equal(m.game().id,id);
    while(true){
      const s=m.game();
      if(B.outcome(s)==='win')break;
      if(B.outcome(s)==='lose'){
        assert.ok(m.has('再试一次'));assert.ok(++retries<1700,'Too many retries at '+id);m.tap(195,453);continue;
      }
      const v=B.choices(s)[0];assert.ok(v);
      m.swap(v,turns%2===0);m.wait();turns++;
      assert.ok(turns<65000);
      const after=m.game();
      assert.equal(after.moves,s.moves-1);assert.equal(B.runs(after.board).length,0);
      assert.equal(B.layers(after.ice),after.left[B.ICE]||0);
      assert.equal(after.board.filter(t=>t.c===B.FLOWER).length,after.left[B.FLOWER]||0);
    }
    assert.ok(m.has(id===B.levels.length-1?'花园大通关':'闯关成功'));assert.ok(m.data().best[id]>0);
    m.tap(195,453);
  }
  assert.equal(Object.keys(m.data().best).length,500);
  assert.ok(m.has('花园选关'));
  console.log('500 levels,',turns,'moves,',retries,'retries.');
});
