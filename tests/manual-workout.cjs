const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../js/performance.js','utf8');
const events=[],window={bnbViews:{resume:()=>events.push('focus')}};
let active='mon',free=false,allow=false;
const tc={resumeDay:()=>active,isFreeformDay:()=>free,resumeHomeDay:d=>events.push(d)};
vm.runInNewContext(source.slice(source.indexOf('  window.bnbManualWorkout='),source.indexOf("  $('wf-start').onclick")),{
  window,tc,names:{mon:'Monday',wed:'Wednesday',fri:'Friday'},lifts:d=>d==='wed'?[]:[1],
  confirm:()=>allow,begin:d=>events.push('begin '+d),go:k=>events.push(k),requestAnimationFrame:f=>f()
});
const action=window.bnbManualWorkout;
assert.equal(action.label('mon'),'Resume Monday workout');
action.open('mon');assert.deepEqual(events,['mon','session','focus']);
events.length=0;
action.open('wed');assert.equal(events.length,0);
action.open('fri');assert.deepEqual(events,['begin fri']);
free=true;events.length=0;
action.open('mon');assert.equal(events.length,0);
allow=true;action.open('mon');assert.deepEqual(events,['begin mon']);
console.log('Manual start, resume, rest day and freeform cancellation passed');
