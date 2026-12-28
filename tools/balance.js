// Usage: node tools/balance.js [runs per level] [number of good moves to sample from]
const B = require('../src/engine');
const n=Number(process.argv[2] || 50), variety=Number(process.argv[3] || 3);
let seed=2903;
const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
for(const level of B.levels){
  let clears=0, remaining=0, stars=0, afterWand=0;
  for(let i=0;i<n;i++) {
    const s=B.create(level.id,rng);
    while(B.outcome(s)==='play'){
      const useful=s.board.map((t,j)=>s.ice[j] || s.left[t.c]>0 ? j : -1).filter(j=>j>=0);
      const deficit=Object.values(s.left).reduce((a,b)=>a+b,0);
      if (s.moves===1 && s.wand && deficit<=3 && useful.length) {
        B.turn(s,{kind:'wand',a:useful[0]},rng);
      } else {
        const choices=B.choices(s);
        B.turn(s,choices[Math.floor(rng()*Math.min(choices.length,variety))],rng);
      }
    }
    if (B.outcome(s)==='win'){
      if (s.wand===3) clears++;
      afterWand++; remaining+=s.moves; stars+=B.stars(s);
    }
  }
  console.log(level.id+1,level.name, 'no items', clears+'/'+n,'with wand',afterWand+'/'+n,
      'avg left',(remaining/afterWand).toFixed(1),'stars',(stars/afterWand).toFixed(1));
}
