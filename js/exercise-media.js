/* Only the open card runs a sequence. Coach-supplied photos stay still
   unless they are the known, ordered pair from the bundled library. */
(()=>{
  function mediaFor(live,starter){
    const photos=(live?.images||[]).filter(u=>typeof u==='string'&&/^https:\/\//i.test(u));
    const same=starter&&photos.length===starter.images.length&&photos.every((u,i)=>u.endsWith('/'+starter.images[i]));
    const bundled=!!starter&&(!photos.length||same);
    const video=live?.video_url;
    const remote=typeof video==='string'&&/^https:\/\//i.test(video)?video:'';
    return {photos:bundled?starter.images:photos,loop:bundled&&starter.images.length>1,
      clip:remote?'':starter?.clip||'',remote,breathing:starter?.name==='Box Breathing'};
  }
  function mount(root,name,media){
    let timer=0,index=0;
    const stop=()=>{clearInterval(timer);timer=0;root.querySelector('video')?.pause()};
    const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
    const nav=el('div'),stage=el('div'),note=el('small');
    nav.className='em-nav';stage.className='em-stage';root.append(nav,stage,note);
    const modes=[];
    if(media.loop)modes.push('Animation');
    if(media.photos.length)modes.push('Stills');
    if(media.clip||media.remote)modes.push('Video');
    if(!modes.length){root.hidden=true;return stop}
    const buttons=modes.map(label=>{
      const b=el('button',label);b.type='button';b.onclick=()=>show(label);nav.append(b);return b;
    });
    function image(url,i){
      const n=el('img');n.alt=name+' · position '+(i+1);n.src=url;
      n.onerror=()=>{if(stage.contains(n)){stop();note.textContent='Image unavailable. Follow the written cues below.'}};
      return n;
    }
    function show(mode){
      stop();stage.replaceChildren();stage.dataset.mode=mode;note.textContent='';
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===mode)));
      if(mode==='Stills'){
        media.photos.forEach((u,i)=>stage.append(image(u,i)));
      }else if(mode==='Animation'){
        const frames=media.photos.map(image);
        const pause=el('button','Pause');pause.type='button';
        function draw(){frames.forEach((n,i)=>n.hidden=i!==index)}
        function play(){
          pause.textContent='Pause';
          timer=setInterval(()=>{
            if(!root.isConnected){stop();return}
            if(!document.hidden){index=(index+1)%frames.length;draw()}
          },media.breathing?4000:1350);
        }
        pause.onclick=()=>{if(timer){stop();pause.textContent='Resume'}else play()};
        stage.append(...frames,pause);draw();play();
        note.textContent=media.breathing?'Four counts per phase.':'Looping position reference · '+frames.length+' frames. Use the written cues for technique.';
      }else if(media.remote&&!/\.(mp4|webm|m4v)(?:[?#]|$)/i.test(media.remote)){
        const a=el('a','Open coach video ↗');a.href=media.remote;a.target='_blank';a.rel='noopener noreferrer';stage.append(a);
      }else{
        const v=el('video');v.controls=true;v.playsInline=true;v.preload='metadata';
        v.setAttribute('aria-label',name+' instruction');v.src=media.remote||media.clip;
        v.onerror=()=>{if(stage.contains(v))note.textContent='Video unavailable. The written guide is below.'};
        stage.append(v);
        note.textContent=media.remote?'Coach video':'Illustrated lesson · silent with on-screen cues.';
      }
    }
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion=()=>{if(reduced.matches&&stage.dataset.mode==='Animation')show('Stills')};
    reduced.addEventListener?.('change',onMotion);
    show((reduced.matches||globalThis.document?.documentElement?.classList?.contains('ps-still'))&&media.photos.length?'Stills':modes[0]);
    return ()=>{stop();reduced.removeEventListener?.('change',onMotion);stage.replaceChildren()};
  }
  window.BNB_MEDIA={mediaFor,mount};
})();
