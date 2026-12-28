// Offline balance measurements. No player data is used. Each level and trial has its own seed.
'use strict';
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const B=require('../src/engine');
const {availableParallelism}=require('node:os');
const trials=Number(process.argv[2]||96),seed=Number(process.argv[3]||241028);
const random=key=>()=>((key=Math.imul(key,1664525)+1013904223>>>0)/4294967296);
const quantile=(xs,p)=>xs.slice().sort((a,b)=>a-b)[Math.floor((xs.length-1)*p)];
function run(id,n,seed){
  const rng=random(seed+id*1634731+n*104729);
  const s=B.create(id,rng);
  const score=[0];
  s.moves=75;
  let one=Infinity,three=Infinity;
  for(let turn=1;turn<=75;turn++){
    const choices=B.choices(s);
    if(!choices.length)throw Error('Deadlock on stage '+(id+1));
    const rank=rng();
    const action=choices[Math.min(choices.length-1,rank<.56?0:rank<.84?1:2)];
    B.turn(s,action,rng);
    score.push(s.score);
    const left=Object.values(s.left).reduce((a,b)=>a+b,0);
    if(!s.left[B.CRAFT]){
      if(left<=3&&three===Infinity)three=turn;
      if(left<=1&&one===Infinity)one=turn;
    }
    if(!left)break;
  }
  return {turn:B.outcome(s)==='win'?score.length-1:76,one,three,score};
}
function analyze(id,n,seed){
  const runs=Array.from({length:n},(_,i)=>run(id,i,seed));
  const position=id%10,tier=(id-18)/482;
  const target=[.80,.71,.61,.69,.60,.64,.57,.65,.56,.45][position]-.21*tier;
  const raw=quantile(runs.map(r=>r.turn),target);
  const assist=quantile(runs.map(r=>r.one),target+.075);
  const moves=Math.max(16,Math.min(42,1+raw,1+Math.ceil((raw+assist*2)/3)));
  const clears=runs.filter(r=>r.turn<=moves).map(r=>r.score[r.turn]+90*(moves-r.turn));
  const par=Math.round(quantile(clears.length?clears:[6200],.59)/100)*100;
  const limit=B.levels[id].moves;
  const rate=key=>Math.round(100*runs.filter(r=>r[key]<=limit).length/n);
  return {id,moves,par,raw,win:rate('turn'),wand:rate('one'),all:rate('three'),stars:runs.filter(r=>r.turn<=limit&&r.score[r.turn]+90*(limit-r.turn)>=B.levels[id].par).length};
}
if(isMainThread){
  const count=Math.max(1,Math.min(6,(availableParallelism?availableParallelism():4)-1));
  const work=Array.from({length:count},(_,k)=>new Promise((resolve,reject)=>{
    const w=new Worker(__filename,{workerData:{count,k,trials,seed}});
    w.on('message',resolve);w.on('error',reject);
  }));
  Promise.all(work).then(parts=>{
    const results=parts.flat().sort((a,b)=>a.id-b.id);
    if(process.argv.includes('--write')){
      const fs=require('node:fs'),file=require('node:path').join(__dirname,'../src/campaign.js');
      const rows=[];
      for(let i=18;i<results.length;i+=10){
        const row=results.slice(i,i+10).map(r=>'['+r.moves+','+r.par+']').join(',');
        rows.push('    '+row+',');
      }
      const changed=fs.readFileSync(file,'utf8').replace(/const tuning=\[[\s\S]*?\];/,'const tuning=[\n'+rows.join('\n')+'\n  ];');
      fs.writeFileSync(file,changed);
    }
    console.log(JSON.stringify({trials,seed,results}));
  });
}else{
  const {count,k,trials,seed}=workerData,data=[];
  for(let i=k;i<B.levels.length;i+=count)data.push(analyze(i,trials,seed));
  parentPort.postMessage(data);
}
