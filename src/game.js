(() => {
  'use strict';
  const B = Berry, $ = id => document.getElementById(id);
  const {N,SIZE,x,y,names,art,levels}=B;
  const KEY='berry-bloom.v1', board=$('board'), popup=$('popup'), music=$('music');
  function img(c){
    const name=typeof c==='number'?art[c]:c;
    return typeof embeddedSprites!=='undefined' && embeddedSprites[name] || 'assets/'+name+'.webp';
  }
  const icon = id=>`<svg aria-hidden="true"><use href="#${id}-icon"/></svg>`;
  const rect = el=>el.getBoundingClientRect();
  const colors=['#ff5975','#ffcf27','#39b3ff','#6fe573','#d989ff','#ff9934','#fff1be','#84efff','#ff8bbc'];
  const settings={music:true,sound:true,reduced:matchMedia('(prefers-reduced-motion:reduce)').matches,hints:true};
  const record={best:[],settings,rounds:{},level:0};
  let game, locked=false, chosen=-1, cursor=0, aiming=false, drag=null, hover=-1, hinted=[];
  let hintTimer, messageTimer, queued=null, page='play', chapter=0, soundContext, activated=false;
  let disk=true;
  try {
    const old=JSON.parse(localStorage.getItem(KEY));
    if (old && Array.isArray(old.best) && levels[old.level]) {
      record.best=old.best; record.level=old.level; record.rounds=old.rounds||{};
      Object.keys(settings).forEach(k=>{if(typeof old.settings?.[k]==='boolean') settings[k]=old.settings[k];});
    }
  } catch { disk=false; }
  const unlocked=()=>Math.min(record.best.length,levels.length-1);
  function save(){
    if (!game) return;
    record.level=game.id;
    record.rounds[game.id]=game;
    if(B.outcome(game)==='win'){
      const old=record.best[game.id]||{};
      record.best[game.id]={score:Math.max(old.score||0,B.total(game)),stars:Math.max(old.stars||0,B.stars(game))};
    }
    try {localStorage.setItem(KEY,JSON.stringify(record)); disk=true;} catch {disk=false;}
  }
  // Music begins on the first user gesture. Synthesised pops follow actual matches.
  music.volume=.48;
  function syncSound(){
    const audible=settings.music||settings.sound;
    $('sound').innerHTML=icon(audible?'audio':'mute');
    $('sound').title=audible?'关闭声音':'打开声音';
    $('sound').setAttribute('aria-label',$('sound').title);
    if (activated && settings.music && !document.hidden) {
      if(music.paused) music.play().catch(()=>{});
    } else music.pause();
  }
  function wake(){
    if(!activated){ activated=true; syncSound(); }
    if(!settings.sound) return;
    try {
      if(!soundContext) soundContext=new (window.AudioContext||window.webkitAudioContext)();
      if(soundContext.state==='suspended') soundContext.resume().catch(()=>{});
    }catch{}
  }
  document.addEventListener('visibilitychange',syncSound);
  document.addEventListener('pointerdown',wake,{capture:true});
  document.addEventListener('keydown',wake,{capture:true});
  function pop(start=480,end=820,len=.08,power=.048,delay=0){
    const ctx=soundContext;
    if(!ctx||!settings.sound||document.hidden) return;
    const at=ctx.currentTime+delay, o=ctx.createOscillator(), v=ctx.createGain();
    o.type='sine';
    o.frequency.setValueAtTime(start,at); o.frequency.exponentialRampToValueAtTime(end,at+len);
    v.gain.setValueAtTime(.0001,at); v.gain.exponentialRampToValueAtTime(power,at+.008);
    v.gain.exponentialRampToValueAtTime(.0001,at+len);
    o.connect(v); v.connect(ctx.destination); o.start(at);o.stop(at+len+.02);
  }
  function chime(step=1,big=false){
    const f=500*Math.pow(1.11,Math.min(step,7));
    pop(f*.72,f*1.49,.13,.072);
    pop(f*1.12,f*1.72,.16,.042,.035);
    if(big) {pop(f*1.3,f*2,.21,.045,.095);pop(260,95,.23,.06);}
  }
  function make(kind,cls,parent){
    const el=document.createElement(kind);el.className=cls;parent.append(el);return el;
  }
  const squares=[], gems=[];
  for(let i=0;i<SIZE;i++){
    const base=make('div','square'+((x(i)+y(i))%2?' alt':''),$('squares'));
    const gem=make('div','gem',$('pieces'));
    gem.id='gem'+i;
    gem.setAttribute('role','gridcell');
    gem.setAttribute('aria-rowindex',y(i)+1); gem.setAttribute('aria-colindex',x(i)+1);
    gem.innerHTML='<img alt="" draggable="false">';
    gems.push(gem);squares.push(base);
  }
  for(let i=0;i<20;i++){
    const p=make('i','petal',document.querySelector('.petals'));
    Object.assign(p.style,{left:Math.random()*100+'%',animationDuration:9+Math.random()*12+'s',
      animationDelay:-Math.random()*17+'s',opacity:Math.random()*.55+.4,scale:.45+Math.random()*.95});
  }
  art.forEach((_,i)=>{const preload=new Image();preload.src=img(i);});
  const specialNames = {
    row:'横条纹',col:'竖条纹',bomb:'爆炸', '':''
  };
  function draw(tiles,ice){
    tiles.forEach((t,i)=>{
      const el=gems[i];
      if(el.dataset.c!==String(t.c)){
        el.firstChild.src=img(t.c);el.dataset.c=t.c;
      }
      el.dataset.p=t.p;
      el.setAttribute('aria-label',`第${y(i)+1}行第${x(i)+1}列 ${ice[i]?'冰冻':''}${specialNames[t.p]}${names[t.c]}`);
      squares[i].classList.toggle('iced',!!ice[i]);
      squares[i].classList.toggle('double',ice[i]===2);
      if(ice[i]===2)el.setAttribute('aria-label',el.getAttribute('aria-label').replace('冰冻','双层冰'));
    });
  }
  function pulse(el){
    el.classList.remove('flash');
    void el.offsetWidth;el.classList.add('flash');
  }
  function updateHUD(s,init=false){
    $('level').textContent=`第 ${s.id+1} 关`;
    $('level').classList.toggle('long',s.id>=99);
    if($('moves').textContent!==String(s.moves) && !init) pulse($('moves'));
    $('moves').textContent=s.moves;
    $('moves').classList.toggle('low',s.moves<=5);
    $('score').textContent=s.score.toLocaleString('zh-CN');
    $('fill').style.width=Math.min(100,100*s.score/levels[s.id].par)+'%';
    document.querySelectorAll('.track img').forEach((star,i)=>star.classList.toggle('lit',s.score>=levels[s.id].par*[.30,.64,1][i]));
    $('wandCount').textContent=s.wand;$('mixCount').textContent=s.mix;
    $('wand').disabled=!s.wand;$('mix').disabled=!s.mix;
    if(init) $('goals').innerHTML=levels[s.id].goals.map(([c])=>
      `<div class="goal" id="goal${c}"><img src="${img(c)}" alt="${names[c]}"><strong></strong></div>`).join('');
    for(const [c,n] of levels[s.id].goals){
      const el=$('goal'+c), left=s.left[c];
      if(!init && el.dataset.left!==String(left)) pulse(el);
      el.dataset.left=left;el.classList.toggle('done',!left);
      el.lastChild.innerHTML=left?`${n-left}<small>/${n}</small>`:'✓';
      el.setAttribute('aria-label',names[c]+(left?'还差 '+left+' 个':'已完成'));
    }
  }
  function guide(){
    if(aiming) return '点一颗糖果消除，再点魔法棒取消';
    if(!disk) return '当前浏览器无法保存，进度仅本次有效';
    const task=B.objective(game);
    if(task)return task;
    if(game.board.some(t=>t.c===B.RAINBOW)) return '交换彩虹糖，消除所有同色糖果';
    if(game.id===0 && game.moves>20) return '滑动交换，连成 3 个相同糖果即可消除';
    return ['四个连成一线，合成条纹糖','五个连成一线，合成彩虹糖','遇到难题，点亮灯泡看提示','交换两颗特殊糖果，触发双重魔法'][game.id%4];
  }
  function say(text='',duration=0){
    clearTimeout(messageTimer);
    $('guideText').textContent=text||guide();$('guide').classList.toggle('alert',!!text||aiming);
    if(duration) messageTimer=setTimeout(()=>say(),duration);
  }
  function highlight(){
    for(let i=0;i<SIZE;i++){
      gems[i].classList.toggle('selected',i===chosen);
      gems[i].classList.toggle('cursor',i===cursor);
      gems[i].setAttribute('aria-selected',i===chosen);
    }
    board.setAttribute('aria-activedescendant',gems[cursor].id);
    board.classList.toggle('targeting',aiming);
    $('wand').classList.toggle('active',aiming);
    $('wand').setAttribute('aria-pressed',aiming);
  }
  function clearHints(){
    clearTimeout(hintTimer);
    for (const i of hinted) gems[i].classList.remove('suggest');
    hinted=[];
  }
  function showHint(manual=false){
    if(locked || popup.open || drag || aiming || chosen!==-1) return;
    clearHints();
    const pick=B.choices(game)[0];if(!pick) return;
    const {a,b}=pick;
    for(const [i,j] of [[a,b],[b,a]]) {
      gems[i].style.setProperty('--dx',(x(j)-x(i))*13+'%');
      gems[i].style.setProperty('--dy',(y(j)-y(i))*13+'%');
      gems[i].classList.add('suggest');
    }
    hinted=[a,b];
    if(manual) {
      cursor=a;highlight();
      say('交换发光的两颗糖果',2500);pop();
      $('announce').textContent=`第${y(a)+1}行第${x(a)+1}列，向${x(b)===x(a)?'下':'右'}交换`;
    }
    hintTimer=setTimeout(()=>{clearHints();scheduleHint();},manual?4500:2300);
  }
  function scheduleHint(){
    clearTimeout(hintTimer);
    if(settings.hints && !popup.open && !locked && !aiming && chosen<0)
      hintTimer=setTimeout(()=>showHint(),10000);
  }
  function resetSelection(){
    chosen=-1;aiming=false;clearHints();highlight();
    if(hover>=0) gems[hover].classList.remove('hovered');hover=-1;
  }
  function openLevel(id){
    const saved=record.rounds[id];
    start(id,!!saved && B.outcome(saved)!=='play');
  }
  function start(id,fresh=false){
    popup.close();page='play';
    game=!fresh && record.rounds[id] || B.create(id);
    if(!Array.isArray(game.board) || game.board.length!==SIZE || game.id!==id) game=B.create(id);
    chapter=B.chapterOf(id);
    document.body.dataset.chapter=chapter%5;
    document.body.classList.toggle('reduced',settings.reduced);
    document.title='莓莓消消乐 · '+levels[id].name;
    $('effects').replaceChildren();$('bursts').replaceChildren();
    cursor=0;drag=null;queued=null;locked=false; resetSelection();
    draw(game.board,game.ice);updateHUD(game,true);
    syncSound();say();save();
    if(B.outcome(game)!=='play') result(false);
    else scheduleHint();
  }
  // Motion follows each simulation snapshot, with the final state already saved.
  const wait = ms=>new Promise(r=>setTimeout(r,settings.reduced?Math.min(32,ms):ms));
  function tween(el,frames,ms,extra={}){
    if(settings.reduced || !el.animate) return;
    return el.animate(frames,{duration:ms,easing:'ease-out',...extra});
  }
  function effect(el,frames,ms,extra={}){
    const run=tween(el,frames,ms,extra);
    if(!run){el.remove();return;}
    run.onfinish=run.oncancel=()=>el.remove();
  }
  function at(cls,X,Y){
    const el=make('div',cls,$('effects'));el.style.left=X+'px';el.style.top=Y+'px';return el;
  }
  const center=(r,i)=>[r.left+(x(i)+.5)*r.width/N,r.top+(y(i)+.5)*r.height/N];
  function confetti(X,Y,c,count=6,distance=42){
    if(settings.reduced)return;
    for(let k=0;k<count;k++){
      const p=at(k%2?'spark':'sparkle',X,Y),angle=(k+Math.random())*Math.PI*2/count;
      const radius=distance*(.65+.66*Math.random()), dx=radius*Math.cos(angle),dy=radius*Math.sin(angle);
      p.style.backgroundColor=k%3===0?'white':colors[c];
      const size=(k%2?8:19)*(.6+Math.random()*.65);
      p.style.width=p.style.height=size+'em';
      effect(p,[{transform:'translate(-50%,-50%) scale(.25)'},{transform:`translate(${dx*.6}px,${dy*.6}px) scale(1)`,offset:.38},
        {transform:`translate(${dx}px,${dy+radius*.65}px) scale(.1) rotate(90deg)`,opacity:0}],330+Math.random()*150);
    }
  }
  function collect(X,Y,c,size){
    const target=$('goal'+c);
    if(settings.reduced || !target || target.dataset.left==='0')return;
    const end=rect(target.firstChild);
    const tx=end.left+end.width/2-X,ty=end.top+end.height/2-Y;
    const p=make('img','fly',$('effects'));
    Object.assign(p.style,{width:size+'px',left:X-size/2+'px',top:Y-size/2+'px'});
    p.src=img(c);
    effect(p,[{transform:'scale(.72)'},{transform:`translate(${tx*.5}px,${ty*.5-47}px) scale(.85)`,offset:.5},
      {transform:`translate(${tx}px,${ty}px) scale(.35)`,opacity:.25}],378,{easing:'ease-in-out'});
  }
  function bursts(f,visible){
    if(settings.reduced)return;
    const r=rect(board),w=r.width/N, flyCount={};
    for(const {i,p} of f.blasts){
      if(p==='row'||p==='col'){
        const beam=make('i','beam '+p,$('bursts'));
        beam.style[p==='row'?'top':'left']=((p==='row'?y(i):x(i))+.1)*100/N+'%';
        effect(beam,[{transform:'scale(.1)',opacity:.6},{transform:'scale(1)',opacity:.95,offset:.6},{opacity:0}],270);
      }else{
        const halo=make('i','halo',$('bursts'));
        halo.style.top=y(i)*100/N+'%';halo.style.left=x(i)*100/N+'%';
        effect(halo,[{transform:'scale(.3)'},{transform:'scale(3.25)',opacity:0}],310);
      }
    }
    for(const i of f.hits){
      const [X,Y]=center(r,i), c=visible[i].c;
      confetti(X,Y,c,f.hits.length>15?4:8,w*.75);
      if((flyCount[c]||0)<2) {collect(X,Y,c,w*.8);flyCount[c]=(flyCount[c]||0)+1;}
    }
    const [X,Y]=center(r,f.hits[Math.floor(f.hits.length/2)]);
    const score=at('float',X,Y);score.textContent='+'+f.points;
    effect(score,[{scale:.5,opacity:.7},{scale:1.16,offset:.22,opacity:1},{scale:1,translate:'0 -1.7em',opacity:0}],625);
    if(f.chain>1 || f.born.length || f.blasts.length){
      const label=at('combo',r.left+r.width/2,r.top+r.height*.39);
      label.textContent=f.chain>1?`${f.chain} 连消！`:f.blasts.length?'甜蜜爆发！':
        ({row:'条纹糖！',col:'条纹糖！',bomb:'爆炸糖！'})[f.born[0].t.p]||'彩虹糖！';
      effect(label,[{scale:.6,opacity:0},{scale:1.1,opacity:1,offset:.2},{scale:.98,opacity:1,offset:.65},{opacity:0,translate:'0 -1em'}],545);
      tween(document.querySelector('.rabbit'),[{translate:'0 0'},{translate:'0 -10%'},{translate:'0 0'}],380);
    }
  }
  function slide(i,j){
    return `translate(${100*(x(j)-x(i))}%,${100*(y(j)-y(i))}%)`;
  }
  async function play(action) {
    if (locked || popup.open || B.outcome(game)!=='play') return;
    locked=true;drag=null;resetSelection();say();
    board.classList.add('waiting');
    const hud={...game,board:game.board.slice(),ice:game.ice.slice(),left:{...game.left}};
    const frames=B.turn(game,action);
    save();hud.moves=game.moves;hud.wand=game.wand;hud.mix=game.mix;
    updateHUD(hud);
    try{
      for(const f of frames){
        if(f.type==='invalid'){
          pop(370,125,.16);
          for(const [i,j] of [[f.a,f.b],[f.b,f.a]]) tween(gems[i],
            [{transform:'none'},{transform:slide(i,j),offset:.46},{transform:'none'}],265,{easing:'ease-in-out'});
          say('这一步没有消除，不扣步数',1650);await wait(270);
        }else if(f.type==='swap'){
          pop(410,740);
          for(const [i,j] of [[f.a,f.b],[f.b,f.a]]) tween(gems[i],[{transform:'none'},{transform:slide(i,j)}],145,{easing:'ease-in-out',fill:'forwards'});
          await wait(145);
          for(const i of [f.a,f.b]) gems[i].getAnimations().forEach(t=>t.cancel());
          hud.board=f.board;draw(f.board,hud.ice);
        }else if(f.type==='match'){
          chime(f.chain,!!(f.born.length||f.blasts.length));
          bursts(f,hud.board);
          for(const i of f.hits) tween(gems[i],[{transform:'scale(1)'},{transform:'scale(1.17)',offset:.32},{transform:'scale(0)',opacity:0}],175,{fill:'forwards'});
          await wait(172);
          Object.assign(hud,{left:f.left,ice:f.ice,score:f.score});updateHUD(hud);
        }else if(f.type==='drop'){
          hud.board=f.board;draw(f.board,hud.ice);
          let longest=0;
          f.from.forEach((j,i)=>{
            const wasHit=gems[i].getAnimations().length;
            gems[i].getAnimations().forEach(t=>t.cancel());
            if(i===j) {
              if(wasHit) tween(gems[i],[{scale:.35},{scale:1.15},{scale:1}],190);
              return;
            }
            const ms=163+Math.sqrt((i-j)/N)*39;
            longest=Math.max(longest,ms);
            tween(gems[i],[{transform:slide(i,j),easing:'cubic-bezier(.3,.06,.7,.38)'},
              {transform:'translateY(3%) scale(1.05,.94)',offset:.78},{transform:'none'}],ms);
          });
          await wait(longest);
        }else if(f.type==='mix'){
          say(f.auto?'没有可交换的糖果，已免费重排':'重排完成，试试新的组合吧',2050);
          pop(350,1300,.25);
          for(const gem of gems) tween(gem,[{scale:1},{scale:.12,rotate:'65deg',opacity:0}],165);
          await wait(158);
          hud.board=f.board;draw(f.board,hud.ice);
          for(const gem of gems) tween(gem,[{scale:.1,rotate:'-65deg'},{scale:1.06},{scale:1}],218);
          await wait(218);
        }
      }
    }finally{
      locked=false;board.classList.remove('waiting');
      draw(game.board,game.ice);updateHUD(game);
      if(!frames.some(f=>f.type==='invalid'||f.type==='mix')) say();
      $('announce').textContent=`剩余 ${game.moves} 步，得分 ${game.score}`;
      const next=queued;queued=null;
      if(B.outcome(game)!=='play') result(true);
      else if(next) next();
      else scheduleHint();
    }
  }
function choose(i){
    if(locked || popup.open || i<0 || i>=SIZE) return;
    clearHints();cursor=i;
    if(aiming) return play({kind:'wand',a:i});
    if(chosen!==-1 && B.neighbors(chosen,i)) return play({a:chosen,b:i});
    chosen=chosen===i?-1:i;highlight();pop(560,730,.067,.034);say();scheduleHint();
  }
  function squareAt(e){
    const r=rect(board), col=Math.floor((e.clientX-r.left)*N/r.width), row=Math.floor((e.clientY-r.top)*N/r.height);
    return col<0 || col>=N || row<0 || row>=N?-1:row*N+col;
  }
  board.addEventListener('pointerdown',e=>{
    if(locked || drag || e.button!==0 || !e.isPrimary)return;
    const i=squareAt(e);if(i<0)return;
    clearHints();board.setPointerCapture(e.pointerId);
    drag={i,x:e.clientX,y:e.clientY,id:e.pointerId};
    tween(gems[i],[{scale:1},{scale:.88},{scale:1}],140);
  });
  function swipe(e){
    if(!drag || drag.id!==e.pointerId || aiming) return false;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y,a=drag.i;
    if(Math.max(Math.abs(dx),Math.abs(dy)) < Math.max(7,rect(board).width/N*.28)) return false;
    const b=a+(Math.abs(dx)>Math.abs(dy)?Math.sign(dx):Math.sign(dy)*N);
    if(!B.neighbors(a,b))return false;
    cursor=b;drag=null;play({a,b});return true;
  }
  board.addEventListener('pointermove',e=>{
    if(locked || swipe(e)) return;
    if(e.pointerType!=='mouse' || drag)return;
    const i=squareAt(e);if(hover===i)return;
    if(hover>=0) gems[hover].classList.remove('hovered');
    hover=i;if(i>=0) gems[i].classList.add('hovered');
  });
  board.addEventListener('pointerleave',()=>{
    if(hover>=0)gems[hover].classList.remove('hovered');hover=-1;
  });
  board.addEventListener('pointerup',e=>{
    if(!drag || drag.id!==e.pointerId || swipe(e)) return;
    const i=drag.i;drag=null;
    if(squareAt(e)===i)choose(i);else scheduleHint();
  });
  board.addEventListener('lostpointercapture',e=>{
    if(drag?.id===e.pointerId){drag=null;scheduleHint();}
  });
  board.addEventListener('keydown',e=>{
    const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-N,ArrowDown:N}[e.key];
    if(locked)return;
    if(step){
      e.preventDefault();clearHints();
      if(B.neighbors(cursor,cursor+step)) {
        cursor+=step;highlight();
        if(e.shiftKey)play({a:cursor-step,b:cursor});
      }
    } else if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(cursor);}
  });
  $('sound').onclick=()=>{
    const mute=settings.music||settings.sound;
    settings.music=settings.sound=!mute;wake();syncSound();pop();save();
  };
  $('wand').onclick=()=>{
    if(locked||popup.open)return;
    const next=!aiming;resetSelection();aiming=next;highlight();say();pop(420,910);
    if(!aiming)scheduleHint();
  };
  $('mix').onclick=()=>play({kind:'mix'});
  $('hint').onclick=()=>{if(!locked){resetSelection();showHint(true);}};
  $('map').onclick=()=>openWhenReady(()=>{chapter=B.chapterOf(game.id);picker();});
  $('settings').onclick=()=>openWhenReady(options);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!popup.open){
      e.preventDefault();
      if(chosen>=0 || aiming){resetSelection();say();scheduleHint();}
      else openWhenReady(options);
    }
    if(e.key.toLowerCase()==='h' && !popup.open && !e.ctrlKey && !e.altKey && !e.metaKey) $('hint').click();
  });
  function openWhenReady(op){
    if(locked){queued=op;return;}
    resetSelection();say();pop();op();
  }
  function btn(command,label,style='',before=''){
    return `<button class="action ${style}" data-cmd="${command}">${before}<span>${label}</span></button>`;
  }
  function stars(n){
    return `<div class="rating" aria-label="${n} 星">${[1,2,3].map(i=>
      `<img alt="" draggable="false" class="${i>n?'empty':''}" src="${img(1)}">`).join('')}</div>`;
  }
  function modal(id,title,html,canClose=true){
    clearHints();page=id;
    popup.innerHTML=`<section class="sheet ${id}">${canClose?' <button class="close" data-cmd="back" aria-label="返回">'+icon('close')+'</button>':''}
      <h1 id="heading">${title}</h1>${html}</section>`;
    if(!popup.open) popup.showModal();
    (popup.querySelector('.primary,.current') || popup.querySelector('button'))?.focus({preventScroll:true});
    popup.scrollTop=0;
  }
  function mapFooter(dir=false){
    const sum=record.best.reduce((a,b)=>a+(b?.stars||0),0);
    return `<p>已收集 ${sum} / ${levels.length*3} 颗星 · 已通关 ${record.best.length} / ${levels.length} 关</p>
      <div class="actions">${dir?btn('back','返回选关'):btn('directory','章节目录')}${btn('latest','定位最新关','primary')}</div>`;
  }
  function directory(section){
    const first=section*10,latest=B.chapterOf(unlocked());
    const tabs=Array.from({length:Math.ceil(B.chapters.length/10)},(_,i)=>
      `<button data-cmd="section-${i}" aria-label="第 ${i*10+1} 至 ${(i+1)*10} 章" aria-pressed="${i===section}"><span>${i*10+1}–${(i+1)*10}</span></button>`);
    const cards=B.chapters.slice(first,first+10).map((name,j)=>{
      const i=first+j,lo=i*B.perChapter,hi=lo+B.perChapter;
      const score=record.best.slice(lo,hi).reduce((a,b)=>a+(b?.stars||0),0);
      return `<button class="chapter-card ${i===chapter?'current':''} ${i>latest?'future':''}" data-cmd="tab-${i}">
        <strong>第 ${i+1} 章　${name}</strong><span>${lo+1}–${hi} 关　${i>latest?'待解锁':'★ '+score+'/'+B.perChapter*3}</span>
      </button>`;
    });
    modal('directory','章节目录',`<div class="tabs">${tabs.join('')}</div><div class="levels">${cards.join('')}</div>${mapFooter(true)}`);
    popup.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  }
  function picker(){
    const first=chapter*B.perChapter;
    modal('picker','选择关卡',`
      <div class="chapter-nav">
        <button data-cmd="tab-${chapter-1}" aria-label="上一章" ${chapter===0?'disabled':''}><span>‹</span></button>
        <strong>第 ${chapter+1} 章 · ${B.chapters[chapter]}</strong>
        <button data-cmd="tab-${chapter+1}" aria-label="下一章" ${chapter===B.chapters.length-1?'disabled':''}><span>›</span></button>
      </div>
      <div class="levels">${levels.slice(first,first+B.perChapter).map(l=>{
        const best=record.best[l.id], lock=l.id>unlocked();
        return `<button class="level-card ${l.id===game.id?'current':''}" data-cmd="level-${l.id}" ${lock?'disabled':''}
          title="${lock?'通过上一关即可解锁':best?'最高分 '+best.score:'进入本关'}">
          <strong class="level-num">${l.id+1}</strong><span>${l.name}</span>
          ${lock?'<div class="rating" aria-label="未解锁">'+icon('lock')+'</div>':stars(best?.stars||0)}
        </button>`;
      }).join('')}</div>
      ${mapFooter()}`);
  }
  function options(){
    const list=[['music','背景音乐'],['sound','消除音效'],['hints','自动提示'],['reduced','减少动态效果']];
    modal('options','游戏设置',list.map(([k,label])=>
      `<button class="switch" role="switch" data-cmd="toggle-${k}" aria-checked="${settings[k]}"><span>${label}</span><i></i></button>`).join('')+
      `<div class="actions">${btn('help','玩法说明')}${btn('restart','重新开始','',icon('restart'))}</div>
       <div class="actions">${btn('back','继续游戏','primary')}</div>`);
  }
  function help(){
    const tips=[
      [0,'交换相邻糖果','横向或竖向连成 3 个即可。完成所有目标就能过关，余下每步奖励 90 分。'],
      [1,'合成特殊糖','四连清一行或一列，T 形或 L 形清一片。再次消除特殊糖或互换两颗来触发。'],
      [6,'彩虹糖','五连合成。交换时清除同色糖果，两颗彩虹糖交换可清全屏。'],
      [7,'打碎冰块','消除冰上的糖果。标 2 的深蓝冰需要消除两次，每次计一层。'],
      [8,'收集樱花','让花落到底行。差一格就能直接下滑收集，也可用特效或魔法棒。'],
      [9,'特殊糖任务','彩虹糖带星标表示合成任务。每合成一颗条纹糖、爆炸糖或彩虹糖都计一次。'],
      ['wand','魔法棒和重排','魔法棒点掉一格，重排打乱糖果。都不扣步数，每关重新补满。灯泡提示不限次。'],
    ];
    modal('help-page','玩法说明',tips.map(([c,t,d])=>`<div class="help"><img alt="" src="${img(c)}"><p><b>${t}</b>　${d}</p></div>`).join('')+
      `<div class="actions">${btn('back','明白了','primary')}</div>`);
  }
  function confirmRestart(){
    modal('restart','重新开始？',`<p>本关将从头开始，已获得的星星和最高分都会保留。</p>
      <div class="actions">${btn('back','取消')}${btn('retry','重新开始','primary')}</div>`);
  }
  function result(celebrate){
    const won=B.outcome(game)==='win', last=game.id===levels.length-1, best=record.best[game.id];
    if(celebrate) {
      if(won){chime(3,true);pop(740,1550,.42,.063,.18);}
      else pop(410,160,.37);
    }
    const missing=Object.entries(game.left).filter(([,n])=>n).map(([c,n])=>n+' 个'+names[c]).join('、');
    modal('result',won?(last?'花园全通关！':'闯关成功！'):'差一点点',`
      <h3>第 ${game.id+1} 关 · ${levels[game.id].name}</h3>
      ${won?stars(B.stars(game)):'<img class="tiny" src="'+img('bunny')+'" alt="莓莓兔">'}
      <div class="result-score">${B.total(game).toLocaleString('zh-CN')}</div>
      <p>${won?`剩余 ${game.moves} 步，奖励 ${game.moves*90} 分`:`还差 ${missing}`}</p>
      <p class="summary">${best?'本关最高分 '+best.score.toLocaleString('zh-CN'):'试试用魔法棒完成最后几个目标吧'}</p>
      <div class="actions">${btn('picker','选关')}${won&&!last?btn('next','下一关','primary'):btn('retry','再玩一次','primary')}</div>
      ${won&&!last?'<button data-cmd="retry" class="text">重玩本关</button>':''}`,false);
  }
  function back(){
    if(page==='result')return;
    if(page==='directory')return picker();
    if(page==='help-page' || page==='restart') return options();
    if(page==='picker' && B.outcome(game)!=='play') return result(false);
    page='play';popup.close();scheduleHint();
  }
  popup.addEventListener('cancel',e=>{e.preventDefault();back();});
  popup.addEventListener('click',e=>{
    if(e.target===popup) return back();
    const button=e.target.closest('button');if(!button || button.disabled)return;
    const [cmd,k]=button.dataset.cmd.split('-');
    pop(460,780);
    switch(cmd){
      case 'toggle':
        settings[k]=!settings[k];button.setAttribute('aria-checked',settings[k]);
        document.body.classList.toggle('reduced',settings.reduced);wake();syncSound();save();break;
      case 'back':back();break;
      case 'picker':chapter=B.chapterOf(game.id);picker();break;
      case 'directory':directory(Math.floor(chapter/10));break;
      case 'section':directory(Number(k));break;
      case 'latest':chapter=B.chapterOf(unlocked());picker();break;
      case 'tab':if(B.chapters[k]){chapter=Number(k);picker();}break;
      case 'level':
        if(Number(k)<=unlocked()) openLevel(Number(k));
        break;
      case 'retry':start(game.id,true);break;
      case 'next':if(game.id<levels.length-1)openLevel(game.id+1);break;
      case 'restart':confirmRestart();break;
      case 'help':help();break;
    }
  });
  // Use the same focus order and actions for keyboard and standard gamepads.
  let padFrame,lastKeys=[];
  function pollPad(){
    const pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean);
    if(!pad){padFrame=0;return;}
    const keys=pad.buttons.map(b=>b.pressed);
    keys[12]||=pad.axes[1]<-.58;keys[13]||=pad.axes[1]>.58;
    keys[14]||=pad.axes[0]<-.58;keys[15]||=pad.axes[0]>.58;
    const focused=document.activeElement;
    const list=[...(popup.open?popup:document).querySelectorAll('button:enabled,[tabindex="0"]')].filter(el=>!el.closest('dialog:not([open])'));
    keys.forEach((down,i)=>{
      if(!down||lastKeys[i])return;
      if(i===1 || i===9){
        if(popup.open)back();else if(chosen>=0||aiming){resetSelection();say();}else openWhenReady(options);
      }else if(i===0){
        if(focused===board || focused===document.body){board.focus();choose(cursor);}
        else focused.click();
      }else if(i===4 || i===5 || i>=12 && i<=15){
        if(!popup.open && i>=12 && (focused===board || focused===document.body)){
          board.focus();board.dispatchEvent(new KeyboardEvent('keydown',{key:['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'][i-12]}));
        }else{
          const next=(list.indexOf(focused)+([4,12,14].includes(i)?-1:1)+list.length)%list.length;
          list[next]?.focus();
        }
      }
    });
    lastKeys=keys;padFrame=requestAnimationFrame(pollPad);
  }
  window.addEventListener('gamepadconnected',()=>{if(!padFrame)pollPad();});
  start(Math.min(unlocked(),record.level));
})();
