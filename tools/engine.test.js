const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../src/engine');
const random = seed => () => (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;

function assertSettled(game) {
  assert.equal(game.board.length,64);
  assert.deepEqual(B.runs(game.board),[]);
  assert.ok(Object.values(game.left).every(n=>Number.isInteger(n)&&n>=0));
  assert.equal(B.layers(game.ice),game.left[B.ICE]||0);
  assert.equal(game.board.filter(t=>t.c===B.FLOWER).length,game.left[B.FLOWER]||0);
  if(B.outcome(game)==='play') assert.ok(B.choices(game,true).length);
}

test('every level opens without free matches or deadlocks',()=>{
  const rng=random(32);
  for(const l of B.levels) for(let n=0;n<10;n++) assertSettled(B.create(l.id,rng));
});

test('moves cannot wrap around the board and a failed exchange is free',()=>{
  const s=B.create(0,random(102)), original=structuredClone(s);
  assert.deepEqual(B.turn(s,{a:7,b:8}),[]);
  const legal=B.choices(s);
  const a=s.board.findIndex((_,i)=>B.x(i)<7&&!legal.some(m=>m.a===i&&m.b===i+1));
  assert.equal(B.turn(s,{a,b:a+1})[0].type,'invalid');
  assert.deepEqual(s,original);
});

test('four, five, and intersecting lines spawn the expected specials',()=>{
  const row={cells:[8,9,10,11],dir:'row'};
  const col={cells:[2,10,18],dir:'col'};
  assert.equal(B.groups([row],[11])[0].anchor,11);
  assert.equal(B.groups([row])[0].p,'row');
  assert.equal(B.groups([{cells:[1,9,17,25],dir:'col'}])[0].p,'col');
  assert.equal(B.groups([{cells:[8,9,10,11,12],dir:'row'}])[0].p,'rainbow');
  const [group]=B.groups([row,col]);
  assert.equal(group.p,'bomb');
  assert.equal(group.cells.length,6);
});

test('two rainbow pieces clear the board and resolve secondary blasts',()=>{
  const rng=random(12),s=B.create(2,rng);
  s.board[0]={c:6,p:''};
  s.board[1]={c:6,p:''};
  s.board[12]={c:2,p:'row'};
  const frames=B.turn(s,{a:0,b:1},rng);
  assert.equal(frames[1].hits.length,64);
  assert.equal(frames[1].blasts.length,3);
  assert.equal(s.left[B.ICE],0);
  assertSettled(s);
});

test('shuffle preserves flowers, wand collects a flower, neither costs a move',()=>{
  const rng=random(99),s=B.create(3,rng),n=s.moves, i=B.levels[3].flowers[0];
  B.turn(s,{kind:'mix'},rng);
  assert.equal(s.board[i].c,B.FLOWER);
  B.turn(s,{kind:'wand',a:i},rng);
  assert.equal(s.left[B.FLOWER],1);
  assert.equal(s.wand,2);
  assert.equal(s.mix,1);
  assert.equal(s.moves,n);
  assertSettled(s);
});

test('the final move can win, losses freeze the board, bonus points count once',()=>{
  const rng=random(101),s=B.create(0,rng);
  s.moves=1;
  s.left={0:99};
  B.turn(s,B.choices(s)[0],rng);
  assert.equal(B.outcome(s),'lose');
  assert.deepEqual(B.turn(s,{kind:'mix'},rng),[]);
  s.left[0]=0;
  assert.equal(B.outcome(s),'win');
  assert.ok(B.stars(s)>=1);
  s.moves=3;
  assert.equal(B.total(s),s.score+270);
  assert.equal(B.total(s),s.score+270);
});

test('all 500 levels keep valid state throughout seeded games',()=>{
  const rng=random(455);
  for (const l of B.levels) {
    const s=B.create(l.id,rng);
    for(let n=0;n<l.moves && B.outcome(s)==='play';n++){
      const choice=B.choices(s)[0], before=s.score;
      const frames=B.turn(s,choice,rng);
      assert.equal(frames[0].type,'swap');
      assert.ok(s.score>before);
      assert.equal(s.moves,l.moves-n-1);
      assertSettled(s);
    }
    assert.notEqual(B.outcome(s),'play');
  }
});
test('50 chapters, 500 unique names and 500 distinct objective/layout combinations',()=>{
  assert.equal(B.chapters.length,50);
  assert.equal(B.levels.length,500);
  assert.equal(new Set(B.levels.map(l=>l.name)).size,500);
  const seen=new Set();
  for(const [index,l] of B.levels.entries()){
    assert.equal(l.id,index);
    assert.equal(B.chapterOf(index),Math.floor(index/10));
    assert.ok(l.goals.length>=1 && l.goals.length<=3);
    assert.equal(new Set(l.goals.map(g=>g[0])).size,l.goals.length);
    assert.ok(l.goals.every(([c,n])=>(c<l.colors||[B.ICE,B.FLOWER,B.CRAFT].includes(c))&&n>0));
    assert.ok(l.ice.length===64 && l.ice.every(x=>typeof x==='boolean'||x===2));
    assert.equal(l.flowers.length,new Set(l.flowers).size);
    assert.ok(l.flowers.every(i=>i>=0&&i<56));
    const goals=l.goals.slice().sort((a,b)=>a[0]-b[0]);
    const signature=JSON.stringify([goals,l.ice,l.flowers.slice().sort((a,b)=>a-b)]);
    assert.ok(!seen.has(signature),'Duplicate stage '+(index+1));
    seen.add(signature);
    assert.ok(l.moves>=15&&l.moves<=45&&l.par>0);
  }
});
test('every layer counts, including a wand hit on double ice',()=>{
  const rng=random(1001),s=B.create(B.levels.find(l=>l.ice.includes(2)).id,rng);
  const a=s.ice.findIndex((v,i)=>v===2&&!s.board[i].p&&s.board[i].c<6);
  const old=s.left[B.ICE];
  const first=B.turn(s,{kind:'wand',a},rng)[0];
  assert.equal(first.ice[a],true);
  assert.equal(first.left[B.ICE],old-1);
  if(s.ice[a])B.turn(s,{kind:'wand',a},rng);
  assert.equal(s.ice[a],false);
  assertSettled(s);
});
test('an adjacent blossom can exit downwards and costs one move, even without a match',()=>{
  const rng=random(3100),s=B.create(0,rng);
  s.board[51]={c:B.FLOWER,p:''};
  s.left={[B.FLOWER]:1};
  assert.ok(B.choices(s).some(({a,b})=>a===51&&b===59));
  B.turn(s,{a:59,b:51},rng);
  assert.equal(s.moves,23);
  assert.equal(B.outcome(s),'win');
  assertSettled(s);
});
test('special goals count newly made candy, never a starting gift or reshuffle',()=>{
  const rng=random(320),s=B.create(18,rng);
  assert.equal(s.left[B.CRAFT],2);
  B.turn(s,{kind:'mix'},rng);
  assert.equal(s.left[B.CRAFT],2);
  let crafted=0;
  for(let i=0;i<12 && !crafted;i++){
    const fs=B.turn(s,B.choices(s)[0],rng);
    crafted+=fs.reduce((n,f)=>n+(f.born||[]).length,0);
  }
  assert.ok(crafted>0);
  assert.equal(s.left[B.CRAFT],Math.max(0,2-crafted));
});
test('a fixed seed reproduces every opening in separate Node sessions',()=>{
  const {execFileSync}=require('node:child_process');
  const cmd="const B=require('./src/engine');let t=19173;const roll=()=>((t=Math.imul(1664525,t)+1013904223>>>0)/4294967296);const tag=B.levels.map(l=>[l.goals,l.moves,l.ice,l.par,B.create(l.id,roll).board.map(o=>o.c+o.p).join('')]);process.stdout.write(JSON.stringify(tag))";
  const samples=()=>execFileSync(process.execPath,['-e',cmd],{cwd:require('node:path').join(__dirname,'..'),encoding:'utf8'});
  const a=samples(),b=samples();
  assert.equal(a,b);
  assert.equal(new Set(JSON.parse(a).map(o=>o[4])).size,500);
});
