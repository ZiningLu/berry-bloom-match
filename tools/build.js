// Inline all runtime files. Requires only Node.js, no third-party packages.
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const file=name=>path.join(root,name);
const text=name=>fs.readFileSync(file(name),'utf8');
const assets={};
for(const filename of fs.readdirSync(file('assets'))){
  const type={'.mp3':'audio/mpeg','.webp':'image/webp'}[path.extname(filename)];
  if(!type)continue;
  assets[filename]=`data:${type};base64,${fs.readFileSync(file('assets/'+filename)).toString('base64')}`;
}
const inline=(_match,name)=>{
  if(!assets[name])throw new Error('Missing asset '+name);
  return assets[name];
};
const css=text('src/game.css').replace(/\.\.\/assets\/([\w.-]+)/g,inline);
const code=text('src/game.js');
const standalone=text('index.html')
  .replace(/assets\/([\w.-]+)/g,inline)
  .replace('<link rel="stylesheet" href="src/game.css">',()=>'<style>'+css+'</style>')
  .replace('<script src="src/campaign.js"></script>',()=>'<script>'+text('src/campaign.js')+'</script>')
  .replace('<script src="src/engine.js"></script>',()=>'<script>'+text('src/engine.js')+'</script>')
  .replace('<script src="src/game.js"></script>',()=>{
    const sprites=Object.fromEntries([...require('../src/engine').art,'wand'].map(name=>[name,assets[name+'.webp']]));
    return '<script>const embeddedSprites='+JSON.stringify(sprites)+';\n'+code+'</script>';
  })
  .replace('</html>',()=>`<!--\n${text('LICENSE')}\n-->\n</html>`);
fs.mkdirSync(file('dist'),{recursive:true});
const output='dist/莓莓消消乐.html';
fs.writeFileSync(file(output),standalone);
console.log(output,Buffer.byteLength(standalone),'bytes');
