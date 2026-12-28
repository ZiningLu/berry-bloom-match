const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../src/engine');
const random = seed => () => (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;

function assertSettled(game) {
  assert.equal(game.board.length,64);
  assert.deepEqual(B.runs(game.board),[]);
  assert.ok(Object.values(game.left).every(n=>Number.isInteger(n)&&n>=0));
  assert.equal(game.ice.filter(Boolean).length,game.left[B.ICE]||0);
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

test('all eighteen levels keep valid state throughout seeded games',()=>{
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
