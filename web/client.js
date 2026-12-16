import {sessionCache,actionStore} from './device.js';
import {checkBoundary} from '../core/boundary.js';

export function start(root,apikey){
  const el=id=>document.getElementById(id),cache=sessionCache(),store=actionStore();
  let token,owner,version,row,last,busy=false;
  function display(value){
    row=value;
    el('record').hidden=!row;
    el('action').textContent=row?.action||'';
    el('progress').value=row?.progress||'未開始';
    el('save').hidden=!last;
  }
  async function logout(){
    const t=token;
    token=owner=version=last=undefined;
    store.clear();cache.clear();display();
    el('panel').hidden=true;el('login').hidden=false;
    el('story').value='';el('reuse').checked=false;el('out').textContent='';
    if(t)try{
      await fetch(root+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey,Authorization:'Bearer '+t}});
    }catch{}
  }
  async function post(body){
    const r=await fetch('/api/agent',{method:'POST',headers:{Authorization:'Bearer '+token,
      'Content-Type':'application/json'},body:JSON.stringify(body)});
    const x=await r.json();
    if([401,403].includes(r.status)||x.code==='AUTH01'){
      await logout();
      throw Error('AUTH01');
    }
    if(!r.ok)throw Error([x.code,x.error].filter(Boolean).join(' / ')||'HTTP_'+r.status);
    return x;
  }
  async function login(){
    const body=JSON.stringify({email:el('mail').value.trim(),password:el('pwd').value});
    el('login').reset();
    const r=await fetch(root+'/auth/v1/token?grant_type=password',{method:'POST',
      headers:{apikey,'Content-Type':'application/json'},body});
    if(!r.ok)throw Error('LOGIN_FAILED');
    token=(await r.json()).access_token;
    const x=await post({mode:'verify'});
    if(x.kind!=='verified'||!x.owner)throw Error('AUTH01');
    owner=x.owner;version=x.version;
    el('login').hidden=true;el('panel').hidden=false;
    display(await store.load(owner).catch(()=>undefined));
    return '已驗證。登出後清除本次快取。';
  }
  async function submit(reporting){
    const text=reporting?el('progress').value:el('story').value;
    if(!text.trim())return '請輸入情境。';
    const hard=checkBoundary(text,{action:reporting?row.action:''});
    const reuse=!hard&&!reporting&&el('reuse').checked&&!/補充|更正/.test(text);
    if(!reuse)cache.clear();
    last=undefined;el('save').hidden=true;
    if(hard)return hard.message;
    const hit=cache.get(owner,text,version);
    const report=reporting?{owner,id:row.id,actionId:row.id,action:row.action,progress:text,newRequest:false}:undefined;
    const body={mode:'coach',requestId:crypto.randomUUID(),text,report,
      cache:hit?{version,ids:hit.skills.map(s=>s.chapter)}:undefined};
    let x=await post(body);
    if(x.kind==='cached'){
      if(!hit||owner!==x.owner||x.version!==version||!cache.get(owner,text,version))throw Error('CACHE_EXPIRED');
      x=hit;
    }else{
      cache.clear();
      if(reuse&&x.kind==='answer'&&x.owner===owner){
        version=x.version;
        cache.put(owner,text,version,x);
      }
    }
    if(x.kind==='answer'){
      last=x;
      display(await store.save(owner,x,x.version,false));
    }else if(x.kind==='report'&&reporting){
      await store.update(row,text);
      display(await store.load(owner));
    }
    if(x.kind==='blocked'&&x.diagnostic==='QUOTA')return '今天的 AI 使用次數已用完，明天會自動恢復。';
    if(x.kind==='blocked')return '這次沒有順利完成，請換個說法或稍後再試。\n（代碼：'+[x.code,x.diagnostic,x.error].filter(Boolean).join(' / ')+'）';
    return [(x.skills||[]).map(s=>'【'+s.title+'】').join(''),x.insight,x.action&&'今天的小行動：'+x.action,x.observation,
      x.question,x.kind!=='answer'&&x.message,x.diagnostic==='裝置快取'&&'（沿用一小時內的相同回答，未再呼叫 AI）'].filter(Boolean).join('\n');
  }
  async function act(fn){
    if(busy)return;
    busy=true;
    const controls=document.querySelectorAll('button,textarea,select,input');
    controls.forEach(c=>c.disabled=true);
    el('out').textContent='處理中…';
    try{el('out').textContent=await fn()}
    catch(e){
      cache.clear();
      el('out').textContent=/^(?:LOGIN|AUTH01$|UID)/.test(e.message)?'請重新登入測試帳號。':'這次沒有順利完成，請換個說法或稍後再試。\n（代碼：'+e.message+'）';
    }finally{busy=false;controls.forEach(c=>c.disabled=false)}
  }
  el('login').onsubmit=e=>{e.preventDefault();act(login)};
  el('reuse').onchange=()=>cache.clear();
  el('progress').onchange=()=>cache.clear();
  el('story').oninput=()=>{cache.clear();last=undefined;el('save').hidden=true};
  el('send').onclick=()=>act(()=>submit(false));
  el('report').onclick=()=>act(()=>submit(true));
  el('leave').onclick=()=>act(async()=>{await logout();return '已清除本頁登入狀態。'});
  el('save').onclick=()=>act(async()=>{
    const saved=await store.save(owner,last,last.version,true);
    last=undefined;display(saved);return '已儲存行動。';
  });
  el('remove').onclick=()=>act(async()=>{
    await store.remove(owner);cache.clear();last=undefined;display();return '已刪除。';
  });
  window.addEventListener('pagehide',()=>{cache.clear();store.clear();token=owner=last=undefined;display();el('out').textContent='';el('panel').hidden=true;el('login').hidden=false});
}
