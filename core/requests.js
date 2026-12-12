import {createHash,createHmac} from 'node:crypto';
import {origin} from '../adapters/supabase.js';
import manifest from './manifest.json' with {type:'json'};
import {approvedModel} from './model.js';
import {check} from './guard.js';
const deployed=()=>!!process.env.VERCEL||process.env.NODE_ENV==='production';
export function revision(){
  const model=approvedModel(process.env);
  if(!model||!process.env.GEMINI_API_KEY?.trim())return null;
  return createHash('sha256').update(JSON.stringify([model,manifest,'G3.1',process.env.VERCEL_GIT_COMMIT_SHA])).digest('hex');
}
export function memoryClaims(){
  const table=new Map();
  return (account,id,digest,now=Date.now())=>{
    for(const [k,v] of table)if(now>=v.until)table.delete(k);
    const k=account+':'+id,prior=table.get(k);
    if(prior)return prior.digest===digest?'duplicate':'conflict';
    table.set(k,{digest,until:now+86400000});
    return 'new';
  };
}
const local=memoryClaims();
export async function claim(uid,body){
  const id=body.requestId;
  // Old offline fixtures lack a transport ID. Hosted traffic always requires it.
  if(id===undefined&&!deployed())return;
  check(typeof id==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id),'REQUEST_ID',400);
  const {G3_DIGEST_KEY:secret,G2_LEDGER_KEY:key}=process.env;
  if(deployed())check(secret?.length>=32&&key,'REQUEST_STORE',503);
  const digest=createHmac('sha256',secret||'local').update(JSON.stringify(
    [body.text,body.previous,body.report,body.cache])).digest('hex');
  let status;
  if(deployed()){
    const r=await fetch(origin+'/rest/v1/rpc/g3_claim',{method:'POST',redirect:'error',
      signal:AbortSignal.timeout(3000),headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({p_user:uid,p_id:id,p_digest:digest})});
    check(r.ok,'REQUEST_STORE',503);
    status=await r.json();
  }else status=local(uid,id.toLowerCase(),digest);
  check(status==='new',status==='duplicate'?'REQUEST_DUPLICATE':'REQUEST_CONFLICT',409);
}

// Hosted workers share leases. An interrupted worker cannot retain its slot indefinitely.
export async function withLease(uid,requestId,fn){
  if(!deployed())return fn();
  const key=process.env.G2_LEDGER_KEY;
  const rpc=async acquire=>{
    const r=await fetch(origin+'/rest/v1/rpc/g3_slot',{method:'POST',redirect:'error',
      signal:AbortSignal.timeout(2000),headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({p_user:uid,p_id:requestId,p_acquire:acquire})});
    return r.ok&&(await r.json())===true;
  };
  check(await rpc(true),'CAPACITY',429);
  try{return await fn()}
  finally{await rpc(false).catch(()=>false)}
}
