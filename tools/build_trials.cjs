// Bundle the production solver, artwork and textures without a web server.
const fs = require('node:fs');
const { TRIALS, LEVELS } = require('../.test-output/core/Levels.js');
const { PAINTINGS } = require('../.test-output/core/SeasonData.js');
const used = [...TRIALS, LEVELS[0]].map(l=>l.regions[0].artwork || l.regions.map(r=>r.id).join(','));
const paintings = Object.fromEntries(used.map(k=>[k,PAINTINGS[k]]));
const parts = ['Palette','Random','Board','Ledger','Levels','Mechanics','Game','NapData','SeasonCanvas','Artwork','GravityPour'].map(name =>
    '"./'+name+'":function(exports,require){\n'+fs.readFileSync('.test-output/core/'+name+'.js','utf8')+'\n}');
const images = {};
for (const key of ['sand-red','sand-yellow','sand-blue','sand-green','sand-orange','sand-purple',
    'special-row','special-column','special-cross','special-burst','special-rainbow']) {
    images[key] = 'data:image/png;base64,'+fs.readFileSync('assets/resources/art/blocks/'+key+'.png').toString('base64');
}
const html = fs.readFileSync('tools/trials.html','utf8')
    .replace(/\/\*ASSET:([a-z/-]+)\*\//g, (_,key)=>fs.readFileSync('assets/resources/art/'+key+'.png').toString('base64'))
    .replace('/*FONT*/',fs.readFileSync('assets/resources/KuaiLe.ttf').toString('base64'))
    .replace('/*TITLE*/',fs.readFileSync('assets/resources/art/buttons/sand-title.png').toString('base64'))
    .replace('/*MODULES*/',()=>parts.join(','))
    .replace('/*PICTURES*/',()=>JSON.stringify(paintings))
    .replace('/*TEXTURES*/',()=>JSON.stringify(images));
fs.writeFileSync('彩砂物语-六关试玩.html',html);
fs.mkdirSync('build', {recursive:true});
fs.writeFileSync('build/彩砂物语-午睡的小猫.html', html.replace('/*START*/', "if(!location.hash)start(TRIALS.findIndex(l=>l.trial==='nap'));"));
