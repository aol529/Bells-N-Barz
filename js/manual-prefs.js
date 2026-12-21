(()=>{
  const owner=()=>String(window.BNB_USERS?.getSelf()?.id||'guest');
  let current=owner();
  const listeners=new Set(),cache=new Map();
  function read(id){
    if(cache.has(id))return cache.get(id);
    try{
      const data=JSON.parse(localStorage.getItem('bnb.manual.v1:'+id));
      if(data&&typeof data==='object'&&!Array.isArray(data))return data;
    }catch{}
    return {};
  }
  let state=read(current);
  document.addEventListener('bnb-auth-changed',()=>{
    if(current===owner())return;
    current=owner();
    state=read(current);
    listeners.forEach(fn=>fn());
  });
  window.bnbManualPrefs={
    get:()=>state,
    subscribe:fn=>listeners.add(fn),
    save(patch){
      if(current!==owner())return false;
      state={...state,...patch};
      cache.set(current,state);
      try{localStorage.setItem('bnb.manual.v1:'+current,JSON.stringify(state));return true}
      catch{return false}
    }
  };
})();
