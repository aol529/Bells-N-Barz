(function(root){
  const M=root.BNB_MULTI_CYCLE,P=root.BNB_PERIODIZATION;
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=n=>Number(n.toFixed(2)).toLocaleString();
  const metric=(name,value)=>'<div class="rc-line"><span>'+esc(name)+'</span><b>'+esc(value)+'</b></div>';
  const label=e=>e.plan.start+' – '+M.range(e.plan).to;
  const goals=e=>e.plan.blocks.map(b=>P.goals[b.goal]).join(' · ');
  const opts=(items,selected,render)=>items.map((x,i)=>'<option value="'+i+'" '+(i===selected?'selected':'')+'>'+esc(render(x))+'</option>').join('');
  function download(content,name){const u=URL.createObjectURL(new Blob([content],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}
  function create({account,body,paint,getPlan,history,diary,date,notify,copyStructure}){
    let left=-1,right=-1,year=null,view='archive',shown=null;
    function render(){
      const loaded=shown=M.load(),data=loaded.data,plan=getPlan(),ended=plan&&P.state(plan,date()).kind==='complete';
      let html='<article><h3>Cycle history</h3><p>Save completed cycles as local read-only snapshots of available exercise logs. No notes or raw recovery answers are copied. Restoring an archive does not overwrite your active plan or workout history.</p>';
      if(!data)return html+'<p>Archive is unreadable. Download the stored data before resetting it. No automatic replacement is performed.</p>'+(loaded.raw!==null?'<button id="ma-raw">Download unreadable data</button><button id="ma-reset">Reset unreadable archive</button>':'')+'</article>';
      const cycles=data.cycles,n=cycles.length;
      const r=plan?M.range(plan):null,overlap=r&&cycles.some(e=>e.plan.start<=r.to&&M.range(e.plan).to>=r.from);
      html+=(ended?'<button id="ma-capture" '+(overlap?'disabled':'')+'>'+ (overlap?'Dates already archived / overlap':'Archive completed cycle')+'</button>':'<small>An active cycle can be archived after its final calendar day.</small>')+
        '<div class="pe-actions"><button id="ma-backup" '+(!n?'disabled':'')+'>Export archive (JSON)</button><button id="ma-import">Restore / merge backup</button><input type="file" id="ma-file" accept=".json,application/json" hidden></div><small>Archives: '+n+' / 40. Backup is a private training-data file, not live history or a programme backup.</small></article>';
      if(!n)return html+'<article><p>No completed cycles archived yet.</p></article>';
      left=left>=0&&left<n?left:Math.max(0,n-2);right=right>=0&&right<n?right:n-1;
      const years=M.years(data);if(!years.includes(year))year=years[0];
      html+='<div class="pe-actions cycle-history-tabs" role="group" aria-label="Cycle history sections">'+[['archive','Archive'],['compare','Compare'],['annual','Annual'],['trends','Trends']].map(([k,l])=>'<button data-ma-view="'+k+'" aria-pressed="'+(view===k)+'">'+l+'</button>').join('')+'</div>';
      if(view==='archive'){
        html+='<article><h3>Completed snapshots</h3>'+cycles.map((e,i)=>{
          const m=M.report(e).summary;
          return '<div class="cycle-review-week"><b>'+esc(label(e))+'</b><small>'+esc(goals(e))+' · saved '+esc(e.capturedOn)+'</small>'+metric('Recorded working sets / days',m.sets+' / '+m.days)+
          '<button data-ma-remove="'+i+'">Remove snapshot</button></div>'
        }).reverse().join('')+'</article><article><h3>Plan from previous cycle</h3><p>'+esc(M.guidance(cycles.at(-1)))+'</p><button id="ma-structure">Copy latest block structure into draft</button><small>Only goals and loading-week counts are copied. New start date is today; the optional set guide stays blank. Nothing changes until you save.</small></article>';
      } else if(view==='compare'){
        const a=cycles[left],b=cycles[right],reports=[M.report(a),M.report(b)];
        const fields=[['Calendar weeks',r=>r.weekly.length],['Ended weeks with records',r=>r.withLogs+'/'+r.closed],['Recorded days',r=>r.summary.days],['Completed working sets',r=>r.summary.sets],['Logged / guide (ended weeks)',r=>r.reference?r.reference.recorded+'/'+r.reference.guide:'No guide'],['Known weighted volume (kg·reps)',r=>fmt(r.summary.kgReps)],['Weighted sets covered',r=>r.summary.weightedSets],['Explicit hold time (s)',r=>r.summary.holdSeconds],['Flagged check-ins / recorded',r=>r.summary.flags+'/'+r.summary.checks]];
        html+='<article><h3>Compare two archived cycles</h3><label>Cycle A<select id="ma-left">'+opts(cycles,left,label)+'</select></label><label>Cycle B<select id="ma-right">'+opts(cycles,right,label)+'</select></label>'+
          (left===right?'<p>Select distinct cycles for comparison.</p>':'<p>'+esc(goals(a))+' versus '+esc(goals(b))+'</p><div class="cycle-compare-grid"><b>Metric</b><b>A</b><b>B</b>'+fields.map(([name,fn])=>'<span>'+esc(name)+'</span><b>'+esc(fn(reports[0]))+'</b><b>'+esc(fn(reports[1]))+'</b>').join('')+'</div><small>Cycles may differ in length, goal and log coverage. Totals are not equivalent physiological training doses or evidence of improvement.</small>')+'</article>';
      } else if(view==='annual'){
        const a=M.annual(data,year);
        html+='<article><h3>Archive-year summary</h3><label>Calendar year<select id="ma-year">'+years.map(y=>'<option '+(year===y?'selected':'')+'>'+y+'</option>').join('')+'</select></label>'+
          metric('Archived cycles touching year',a.cycles)+metric('Recorded training days',a.days)+metric('Completed working sets',a.sets)+metric('Known weighted volume',fmt(a.kgReps)+' kg·reps')+metric('Measurable weighted sets',a.weightedSets)+metric('Explicit hold time',a.holdSeconds+' s')+metric('Flagged recovery check-ins',a.flags+' / '+a.checks)+
          '<small>Only archived records dated within this calendar year. Active/unarchived cycles and missing logs are not counted.</small></article>';
      }else{
        const ts=M.trends(data);
        html+='<article><h3>Cross-cycle benchmarks</h3><p>At least two archived cycles with matching conditions and excluding deload observations. No direct muscle growth, power or aerobic outcome is inferred.</p>'+
          (ts.length?ts.map(t=>{
            const unit=t.metric==='strength'?' kg':t.metric==='hold'?' s':' reps';
            const kind=t.metric==='strength'?'Matched load':t.metric==='hold'?'Recorded hold floor':'Matched-load rep floor';
            return '<div class="cycle-review-week"><b>'+esc(t.name)+'</b><small>'+kind+(t.weight!==null?' · '+fmt(t.weight)+' kg external':'')+'</small>'+metric(t.from+' → '+t.to,fmt(t.first)+unit+' → '+fmt(t.last)+unit)+'<small>'+t.cycles+' archived cycles · '+t.days+' matched dates · '+esc(t.prescription)+' · '+t.count+' sets'+(t.matchedReps?' · reps '+esc(t.matchedReps.join('/')):'')+(t.rir?' · RIR '+esc(t.rir.join('/')):' · effort unmatched')+(t.flat?' · 3 latest matched dates unchanged':'')+'</small></div>'
          }).join(''):'<p>No cross-cycle matched benchmark series yet.</p>')+'</article>';
      }
      return html;
    }
    function bind(){
      const $=id=>body.querySelector('#ma-'+id),loaded=shown||M.load(),data=loaded.data,expected=M.key();
      const current=()=>P.key()===account&&M.key()===expected;
      function save(d,success){if(!current()||!M.save(d,expected,loaded.raw))notify('Could not save archive. Account or data changed, storage is full, or access failed. Reopen and try again.');else notify(success)}
      if(!data){
        $('raw')?.addEventListener('click',()=>{if(current()&&loaded.raw!==null)download(loaded.raw,'BnB-unreadable-cycle-archive.json')});
        $('reset')?.addEventListener('click',()=>{if(confirm('Reset unreadable archive? Save the unreadable data first. This cannot be undone.'))save(M.empty(),'Unreadable archive reset.')});
        return;
      }
      const cycles=data.cycles;
      body.querySelectorAll('[data-ma-view]').forEach(b=>b.onclick=()=>{view=b.dataset.maView;paint()});
      $('left')?.addEventListener('change',e=>{left=+e.target.value;paint()});
      $('right')?.addEventListener('change',e=>{right=+e.target.value;paint()});
      $('year')?.addEventListener('change',e=>{year=+e.target.value;paint()});
      $('capture')?.addEventListener('click',()=>{
        const plan=getPlan();
        if(!current()||JSON.stringify(P.read())!==JSON.stringify(plan)){notify('Cycle or account changed. Reopen the planner.');return}
        if(!confirm('Archive this completed cycle using currently available logs? The snapshot is read-only and excludes later history edits.'))return;
        const entry=M.capture(plan,history(),diary(),date());
        if(!entry){notify('Cycle is not complete, or the snapshot is too large or invalid.');return}
        const merged=M.merge(data,{schema:M.SCHEMA,version:1,cycles:[entry]},date());
        if(merged.error)notify(merged.error);else {view='archive';left=-1;right=-1;save(merged.data,'Completed cycle archived.')}
      });
      $('backup')?.addEventListener('click',()=>{if(current())download(JSON.stringify(data),'BnB-cycle-archive-'+date()+'.json');else notify('Account changed. Reopen the planner.')});
      $('import')?.addEventListener('click',()=>$('file')?.click());
      $('file')?.addEventListener('change',async e=>{
        const file=e.target.files?.[0];if(!file)return;
        if(file.size>6000000){notify('Backup exceeds the archive size limit.');return}
        try{
          const imported=M.parse(await file.text(),date());
          if(!current()){notify('Account changed. Reopen the planner.');return}
          if(!imported){notify('Invalid or unsupported archive backup. Nothing changed.');return}
          const result=M.merge(data,imported,date());
          if(result.error){notify(result.error);return}
          if(!result.added){notify('No new snapshots; '+result.duplicates+' exact duplicates skipped.');return}
          if(confirm('Restore '+result.added+' snapshot(s) to this account? '+result.duplicates+' exact duplicates will be skipped. Active plan and live history are unchanged.')){
            left=-1;right=-1;view='archive';save(result.data,'Restored '+result.added+' snapshot(s).');
          }
        }catch{notify('Could not read backup. Nothing changed.')}
      });
      body.querySelectorAll('[data-ma-remove]').forEach(b=>b.onclick=()=>{
        const i=+b.dataset.maRemove;
        if(confirm('Remove this archived snapshot? Export a backup first. Live workouts and the active cycle are not affected.')){
          left=-1;right=-1;save({...data,cycles:cycles.filter((_,j)=>j!==i)},'Snapshot removed.')
        }
      });
      $('structure')?.addEventListener('click',()=>{if(current()&&cycles.length)copyStructure(cycles.at(-1).plan)});
    }
    return {render,bind};
  }
  root.BNB_MULTI_CYCLE_UI={create};
})(globalThis);
