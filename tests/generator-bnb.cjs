const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={window:{},document:{getElementById:()=>null}};vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/../js/bells-n-barz-program-generator.js','utf8'),ctx);
const build=ctx.window.bnbBuildProgram;let n=0;
for(const days of ['2','3','4','5','4phul','5phat','nrolBT1','nrolSP2'])for(const goal of ['muscle','strength','fitness','power','conditioning'])for(const equipment of [[],['db','bench'],['db','bench','bb','cable','bar']]){
 const p=build({days,goal,equipment,minutes:60,method:'manual',progress:'auto',pairing:'template',warmup:true,hold:true,recovery:true,shuffle:0});assert(p.days.length);for(const d of p.days){assert(d.blocks.length);for(const b of d.blocks)for(const e of b.exercises)assert(e.name);if(d.key!=='sun')assert(!d.blocks[0].exercises[0].reps.includes('hard'));}if(goal==='power'&&['2','3','4','5'].includes(days))assert(p.days[0].blocks[1].exercises.every(e=>e.reps==='2–5'));if(goal==='conditioning'&&['2','3','4','5'].includes(days))assert.equal(p.days[0].blocks[1].exercises[0].rest,'10 sec');n++;
}console.log(n+' generator combinations passed');
