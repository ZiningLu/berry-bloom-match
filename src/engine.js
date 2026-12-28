// A turn produces a settled state and a list of frames. Rendering never drives the rules.
const Berry = (() => {
  'use strict';
  const N = 8, SIZE = N * N, RAINBOW = 6, ICE = 7, FLOWER = 8;
  const CRAFT=9;
  const names = ['草莓', '星糖', '蓝莓', '四叶草', '爱心', '香橙', '彩虹糖', '冰块', '樱花','特殊糖'];
  const art = ['berry', 'star', 'blue', 'leaf', 'heart', 'orange', 'rainbow', 'ice', 'flower','rainbow'];
  const campaign=typeof BerryCampaign!=='undefined'?BerryCampaign:require('./campaign.js');
  const {chapters,perChapter}=campaign;
  const chapterOf=id=>Math.floor(id/perChapter);
  const layers=ice=>ice.reduce((n,v)=>n+Number(v),0);
  function objective(s){
    if(s.left[FLOWER]&&s.board.slice(48,56).some(t=>t.c===FLOWER)) return '倒数第二行的樱花可直接向下滑动收集';
    if(s.left[CRAFT])return '合成特殊糖，四连、五连或 T、L 形都算';
    if(s.ice.includes(2))return '深蓝色双层冰需要在同一格消除两次';
    if(s.left[FLOWER])return '消除花朵下方的糖果，让樱花落到底部';
    if(s.left[ICE])return '消除冰块上的糖果，就能打碎冰块';
    return '';
  }
  const all = Array.from({ length: SIZE }, (_, i) => i);
  const x = i => i % N, y = i => Math.floor(i / N);
  const inBounds = i => Number.isInteger(i) && i >= 0 && i < SIZE;
  const neighbors = (a, b) => inBounds(a) && inBounds(b) && Math.abs(x(a)-x(b)) + Math.abs(y(a)-y(b)) === 1;
  const line = (start, step) => Array.from({length:N}, (_, i) => start + step*i);
  const lines = Array.from({length:2*N}, (_, i) => i<N ? line(i*N,1) : line(i-N,N));
  const masks = {
    pond: ['........','........','..####..','..####..','..####..','..####..','........','........'],
    bow:  ['........','.#....#.','.##..##.','.######.','.######.','.##..##.','.#....#.','........'],
    path: ['...##...','..#..#..','.#....#.','#......#','#......#','.#....#.','..#..#..','...##...'],
    love: ['........','.##..##.','########','########','.######.','..####..','...##...','........'],
    hill: ['........','........','........','........','#......#','##....##','###..###','########'],
    cross:['...##...','...##...','...##...','########','########','...##...','...##...','...##...'],
    pond2:['........','.######.','.######.','.######.','.######.','.######.','.######.','........'],
  };
  // Name, moves, number of colours, collection targets, ice layout, initial flower cells.
  const levels = [
    ['初遇莓莓', 24, 5, [[0,12],[1,12]]],
    ['蓝莓松饼', 23, 5, [[2,18],[4,16]]],
    ['薄荷奶霜', 24, 5, [[3,16]], 'pond'],
    ['樱花来信', 22, 5, [[0,18]], '', [26,29]],
    ['甜心礼盒', 25, 5, [[4,20],[1,14]], 'bow'],
    ['莓园派对', 26, 5, [[0,22]], 'pond', [17,22]],
    ['香橙苏打', 24, 6, [[5,16],[1,16]]],
    ['浮冰汽水', 26, 6, [[2,18]], 'path'],
    ['花瓣茶杯', 26, 6, [[4,16],[5,12]], '', [25,20,30]],
    ['双层蛋糕', 28, 6, [[0,18]], 'hill'],
    ['午后心愿', 26, 5, [[1,24],[4,24]], 'love'],
    ['云中茶宴', 28, 6, [[5,18]], 'pond', [18,21]],
    ['心动时刻', 25, 6, [[4,18]], 'love'],
    ['满园星光', 26, 6, [[1,23],[3,18]], '', [19,20]],
    ['露珠花径', 28, 6, [[3,20]], 'path', [25,30]],
    ['糖霜舞会', 25, 6, [[2,20],[5,15]], 'cross'],
    ['花海寻莓', 27, 5, [[0,26]], 'hill', [9,19,21,15]],
    ['星糖花宴', 30, 6, [[1,23]], 'pond2', [18,27,21]],
  ].map(([name, moves, colors, goals, mask, flowers=[]], id) => {
    const ice = mask ? masks[mask].join('').split('').map(c=>c==='#') : all.map(()=>false);
    if (mask) goals.push([ICE, ice.filter(Boolean).length]);
    if (flowers.length) goals.push([FLOWER, flowers.length]);
    return {id, name, moves, colors, goals, ice, flowers, par: 4500 + id*125 + (mask ? 800 : 0)};
  });
  campaign.extend(levels,{ICE,FLOWER,CRAFT});
  const item = (c, p='') => ({c,p});
  function swap(board, a, b) { [board[a], board[b]] = [board[b], board[a]]; }
  function runs(board) {
    const matches = [];
    for (let k=0; k<lines.length; k++) {
      const l = lines[k];
      for (let i=0; i<N;) {
        const c = board[l[i]].c;
        let j = i+1;
        while (j<N && board[l[j]].c===c) j++;
        if (c<RAINBOW && j-i>=3) matches.push({cells:l.slice(i,j), dir:k<N?'row':'col'});
        i = j;
      }
    }
    return matches;
  }
  // Merge intersecting runs into a single T/L/cross group before spawning specials.
  function groups(matches, preferred=[]) {
    const pool = matches.slice(), result = [];
    while (pool.length) {
      const first = pool.pop(), seen = new Set(first.cells);
      let cross = -1, longest = first;
      for (let j=pool.length-1; j>=0; j--) {
        const part = pool[j];
        const joint = part.cells.find(i=>seen.has(i));
        if (joint===undefined) continue;
        cross = joint;
        if (part.cells.length>longest.cells.length) longest=part;
        part.cells.forEach(i=>seen.add(i));
        pool.splice(j,1);
        j=pool.length;
      }
      let p = '';
      if (longest.cells.length>=5) p='rainbow';
      else if (cross>=0) p='bomb';
      else if (longest.cells.length===4) p=first.dir;
      const anchor = preferred.find(i=>seen.has(i)) ?? (cross>=0?cross:first.cells[Math.floor(first.cells.length/2)]);
      result.push({cells:[...seen],anchor,p});
    }
    return result;
  }
  const special = t => !!t.p || t.c===RAINBOW;
  // A blossom one row above the exit can be delivered directly for one move.
  const delivers=(a,b)=>y(a)===N-2&&b===a+N;
  function combo(a,b) {
    if (a.c===FLOWER || b.c===FLOWER) return false;
    return a.c===RAINBOW || b.c===RAINBOW || (special(a) && special(b));
  }
  // A swap on a settled board can only create a run through one of its two endpoints.
  function connects(b,i){
    const c=b[i].c;
    if(c>=RAINBOW)return false;
    for(const step of [1,N]){
      const k=step===1?x(i):y(i);
      const left=k>0&&b[i-step].c===c,right=k<7&&b[i+step].c===c;
      if((left&&right)||(left&&k>1&&b[i-2*step].c===c)||(right&&k<6&&b[i+2*step].c===c))return true;
    }
    return false;
  }
  function choices(state, firstOnly=false) {
    const {board,ice,left} = state, moves = [];
    for (let a=0; a<SIZE; a++) for(const b of [a+1,a+N]) {
      if (!neighbors(a,b)) continue;
      const u=board[a], v=board[b];
      if(u.c===FLOWER && delivers(a,b)){
        moves.push({a,b,weight:55});
      } else if (combo(u,v)) {
        moves.push({a,b,weight:u.c===v.c && u.c===RAINBOW ? 1000 : 70});
      } else if (u.c!==v.c) {
        swap(board,a,b);
        if(!connects(board,a)&&!connects(board,b)){swap(board,a,b);continue;}
        const matches = runs(board);
        let weight = 0;
        for(const m of matches) {
          if (m.cells.length>=4) weight+=(m.cells.length===4?14:45)+(left[CRAFT]?22:0);
          for (const i of m.cells) {
            weight+=1 + (left[board[i].c]>0?2:0) + (ice[i]?6:0) + (special(board[i])?12:0);
            if (left[FLOWER]) for(let j=i-N; j>=0; j-=N) if(board[j].c===FLOWER) weight+=10;
          }
        }
        swap(board,a,b);
        if (matches.length) moves.push({a,b,weight});
      }
      if (firstOnly && moves.length) return moves;
    }
    return moves.sort((a,b)=>b.weight-a.weight);
  }
  function randomPiece(state, random) {
    return item(Math.floor(random()*levels[state.id].colors));
  }
  function fill(state, random) {
    const b = state.board;
    for (let i=0; i<SIZE; i++) {
      if (b[i]?.c===FLOWER) continue;
      let t = randomPiece(state,random);
      const avoid = c => (x(i)>1 && c===b[i-1].c && c===b[i-2].c) ||
        (y(i)>1 && c===b[i-N].c && c===b[i-2*N].c);
      while (avoid(t.c)) t.c=(t.c+1)%levels[state.id].colors;
      b[i]=t;
    }
  }
  function create(id=0, random=Math.random) {
    const l=levels[id], board=Array(SIZE).fill(null);
    for (const i of l.flowers) board[i]=item(FLOWER);
    const state={id,board,ice:l.ice.slice(),left:Object.fromEntries(l.goals),score:0,moves:l.moves,wand:3,mix:2};
    do {
      fill(state,random);
      for(const [i,p] of l.gifts||[])board[i]=p==='rainbow'?item(RAINBOW):item(board[i].c,p);
    } while(!choices(state,true).length);
    return state;
  }
  function shuffle(state,random) {
    const b=state.board, movable=all.filter(i=>b[i].c!==FLOWER);
    for(let n=0;n<150;n++) {
      for(let k=movable.length-1;k>0;k--) swap(b,movable[k],movable[Math.floor(random()*(k+1))]);
      if (!runs(b).length && choices(state,true).length) return;
    }
    // A very skewed bag can make a match-free permutation impossible.
    const keep = b.filter(special);
    do {
      fill(state,random);
      for (const t of keep) {
        const i=b.findIndex(s=>!special(s) && (s.c===t.c || t.c===RAINBOW));
        if (i!==-1) b[i]=t;
      }
    } while(!choices(state,true).length);
  }
  function collapse(state, removed, random) {
    const from=all.slice(), b=state.board;
    for(let col=0;col<N;col++) {
      let dest=SIZE-N+col;
      for(let i=dest;i>=0;i-=N) {
        if (removed.has(i)) continue;
        from[dest]=i;
        b[dest]=b[i];
        dest-=N;
      }
      for(let i=dest;i>=0;i-=N) {
        from[i]=i-dest-N+col;
        b[i]=randomPiece(state,random);
      }
    }
    return {type:'drop',board:b.slice(),from};
  }
  function outcome(s) {
    if(Object.values(s.left).every(v=>v===0)) return 'win';
    return s.moves<=0 ? 'lose' : 'play';
  }
  const total = s => s.score + (outcome(s)==='win' ? s.moves*90 : 0);
  const stars = s => {
    const ratio=total(s)/levels[s.id].par;
    return ratio>=1?3:ratio>=.64?2:ratio>=.30 || outcome(s)==='win'?1:0;
  };
  function turn(state, action, random=Math.random) {
    const {a,b,kind='swap'}=action, board=state.board, frames=[];
    if (outcome(state)!=='play') return frames;
    let preferred=[], trigger=[], combined=false;
    if (kind==='mix') {
      if (!state.mix) return frames;
      state.mix--;
      shuffle(state,random);
      return [{type:'mix',board:board.slice()}];
    }
    if (kind==='wand') {
      if(!state.wand || !inBounds(a)) return frames;
      state.wand--;
      trigger=[a];
    } else {
      if (!neighbors(a,b)) return frames;
      swap(board,a,b);
      combined=combo(board[a],board[b]);
      const delivery=(board[b].c===FLOWER && delivers(a,b)) || (board[a].c===FLOWER && delivers(b,a));
      if(!combined && !delivery && !runs(board).length) {
        swap(board,a,b);
        return [{type:'invalid',a,b}];
      }
      preferred=[b,a];
      if (combined) trigger=[a,b];
      state.moves--;
      frames.push({type:'swap',board:board.slice(),a,b});
    }
    let chain=0;
    while (true) {
      const hits=new Set(trigger), born=[], blasts=[];
      for (const g of groups(runs(board),preferred)) {
        for (const i of g.cells) hits.add(i);
        if (g.p && !combined) {
          const t=g.p==='rainbow'?item(RAINBOW):item(board[g.anchor].c,g.p);
          born.push({i:g.anchor,t});
        }
      }
      for(let i=SIZE-N;i<SIZE;i++) if(board[i].c===FLOWER) hits.add(i);
      if (!hits.size) break;
      chain++;
      const add=i=>hits.add(i);
      function fire(i,p) {
        blasts.push({i,p});
        if(p==='row') lines[y(i)].forEach(add);
        if(p==='col') lines[N+x(i)].forEach(add);
        if(p==='bomb') all.forEach(j=>{if(Math.abs(x(j)-x(i))<=1 && Math.abs(y(j)-y(i))<=1) add(j);});
      }
      // Set iteration includes new cells appended by secondary explosions.
      for(const i of hits) {
        const t=board[i];
        if(t.c===RAINBOW) {
          let target;
          if(combined && trigger.includes(i)) target=board[i===a?b:a].c;
          else {
            const counts=Array(levels[state.id].colors).fill(0);
            for(const tile of board) if(tile.c<RAINBOW) counts[tile.c]++;
            target=counts.indexOf(Math.max(...counts));
          }
          all.forEach(j=>{if(target===RAINBOW || board[j].c===target) add(j);});
          blasts.push({i,p:'rainbow'});
        } else if (t.p) fire(i,t.p);
      }
      for (const i of hits) {
        const c=board[i].c;
        if (state.left[c]) state.left[c]--;
        if (state.ice[i]) { state.ice[i]=state.ice[i]===2; state.left[ICE]--; }
      }
      if(state.left[CRAFT])state.left[CRAFT]=Math.max(0,state.left[CRAFT]-born.length);
      const points = Math.round((hits.size*40+born.length*70+blasts.length*90)*(1+.25*Math.min(6,chain-1)));
      state.score+=points;
      frames.push({type:'match',hits:[...hits],born,blasts,points,chain,left:{...state.left},score:state.score,ice:state.ice.slice()});
      for (const {i,t} of born) { board[i]=t; hits.delete(i); }
      frames.push(collapse(state,hits,random));
      preferred=[]; trigger=[]; combined=false;
    }
    if(outcome(state)==='play' && !choices(state,true).length) {
      shuffle(state,random);
      frames.push({type:'mix',auto:true,board:board.slice()});
    }
    return frames;
  }
  return {N, SIZE, RAINBOW, ICE, FLOWER, CRAFT, art, names, chapters, levels, perChapter, chapterOf, layers, objective, x, y, neighbors, groups, runs,
          create, choices, turn, outcome, total, stars};
})();
if (typeof module!=='undefined') module.exports = Berry;
