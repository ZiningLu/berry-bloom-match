'use strict';
const fs=require('node:fs'),path=require('node:path'),esbuild=require('esbuild');
const root=path.dirname(__dirname),dist=path.join(root,'dist'),dir=path.join(dist,'minigame');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const json=(name,obj)=>fs.writeFileSync(path.join(dir,name),JSON.stringify(obj,null,2)+'\n');
const appid=process.env.DOUYIN_APP_ID||'';
fs.mkdirSync(path.join(dir,'assets'),{recursive:true});
const source=path.join(__dirname,'assets');
const assets={};
for(const name of fs.readdirSync(source)){
  const ext=path.extname(name),mime={'.png':'image/png','.jpg':'image/jpeg','.mp3':'audio/mpeg'}[ext];
  if(!mime)continue;
  const bytes=fs.readFileSync(path.join(source,name));
  fs.writeFileSync(path.join(dir,'assets',name),bytes);
  assets['assets/'+name]='data:'+mime+';base64,'+bytes.toString('base64');
}
const build=esbuild.buildSync({
  entryPoints:[path.join(__dirname,'game.js')],bundle:true,platform:'neutral',format:'iife',
  charset:'utf8',target:['es2017'],legalComments:'inline',write:false,
  banner:{js:'/*!\n'+read('LICENSE').trim()+'\n*/'},
  define:{'Object.fromEntries':'makeGoalMap'},
  inject:[path.join(__dirname,'goals.js')]
});
const js=build.outputFiles[0].text;
fs.writeFileSync(path.join(dir,'game.js'),js);
json('game.json',{deviceOrientation:'portrait'});
json('project.config.json',{appid,projectname:'莓莓消消',description:'莓莓消消 · 春日花园消除闯关',compileType:'game',setting:{es6:true,minified:true,urlCheck:true}});
const html=read('douyin/preview.html').replace('/*INLINE_ASSETS*/{}',()=>JSON.stringify(assets))
  .replace('/*INLINE_GAME*/',()=>js.replace(/<\/script/gi,'<\\/script'));
fs.writeFileSync(path.join(dist,'莓莓消消-双击试玩.html'),html);
console.log('Native build and offline preview ready:',Object.keys(assets).length,'assets,',Buffer.byteLength(js),'bytes of JS.');
