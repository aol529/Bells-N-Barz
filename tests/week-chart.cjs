const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
require('../js/performance-stats.js');
const source=fs.readFileSync(__dirname+'/../js/performance.js','utf8');
const history=['2026-03-02','2026-03-07','2026-03-09'].map((dateIso,i)=>({dateIso,exercises:[
  {name:'Row',sets:[{done:true,wt:10*(i+1),reps:5}]}
]}));
const s=BNB_PERFORMANCE.analyse(history,[],()=>[],new Date(2026,2,10));
function node(dataset={}){
  const children={};
  return {dataset,style:{},classList:{toggle(k,v){this[k]=v}},
    querySelector:k=>children[k]??=node(),setAttribute(k,v){this[k]=v}};
}
const panel=node(),bars=[],dates=s.dates.map(date=>node({date})),units=['sets','days','volume'].map(unit=>node({unit}));
panel.querySelector('.pr-bars').append=b=>bars.push(b);
const all=q=>q==='[data-unit]'?units:q.includes('enabled')?dates.filter(b=>s.daily.has(b.dataset.date)):dates;
const fragment=source.slice(source.indexOf("    const days=all('[data-date]:enabled'"),source.indexOf('  function dashboard('));
vm.runInNewContext('(()=>{'+fragment+')()',{
  panel,all,document:{createElement:()=>node()},s,day:null,unit:null,previous:{},label:d=>d
});
a.equal(bars.length,4);
units[2].onclick();
a.match(panel.querySelector('.week-comparison').textContent,/\+100 kg volume/);
bars[2].onclick();
a.equal(bars[2]['aria-pressed'],'true');
a.match(panel.querySelector('.pr-detail').textContent,/2026-03-02/);
const mode=panel.querySelector('#pr-match');
mode.checked=false;mode.onchange();
a.equal(dates.filter(d=>d.classList['week-selected']).length,7);
a.match(panel.querySelector('.pr-detail').textContent,/2026-03-07/);
units[1].onclick();
a.match(panel.querySelector('.week-comparison').textContent,/2 active days/);
bars[0].onclick();
a.match(panel.querySelector('.pr-detail').textContent,/No working sets/);
console.log('Weekly bar selection, measure controls and calendar updates passed');
