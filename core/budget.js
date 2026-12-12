import {origin} from '../adapters/supabase.js';
// Integer micro-USD. Reserve the entire round, including its one shared retry.
export const limits=Object.freeze({
  test:Object.freeze({daily:10,dayUSD:200000,monthly:300,monthUSD:6000000}),
  production:Object.freeze({daily:62,dayUSD:500000,monthly:3000,monthUSD:15000000})
});
export const hold=8000;
export function localLedger(){
  let month,day,m=0,d=0,accounts=new Map();
  const fn=(plan,uid,now=new Date())=>{
    const stamp=now.toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'});
    if(month!==stamp.slice(0,7)){month=stamp.slice(0,7);m=0}
    if(day!==stamp){day=stamp;d=0;accounts.clear()}
    const l=limits[plan],count=accounts.get(uid)||0;
    if(!Object.hasOwn(limits,plan)||!l||count>=10||d>=l.daily||m>=l.monthly||
      (d+1)*hold>l.dayUSD||(m+1)*hold>l.monthUSD)return false;
    d++;m++;accounts.set(uid,count+1);
    return true;
  };
  fn.undo=(plan,uid)=>{const c=accounts.get(uid)||0;if(c>0){accounts.set(uid,c-1);d--;m--}};
  return fn;
}
const local=localLedger();
export async function reserve(uid,deadline){
  const {VERCEL,NODE_ENV,G2_PLAN,G2_LEDGER_KEY}=process.env;
  if(!VERCEL&&NODE_ENV!=='production'&&!G2_LEDGER_KEY&&!G2_PLAN)return local('test',uid);
  if(!G2_LEDGER_KEY||!Object.hasOwn(limits,G2_PLAN)||process.env.G2_COST_VERIFIED!=='yes')return false;
  const res=await fetch(origin+'/rest/v1/rpc/g2_reserve',{
    method:'POST',redirect:'error',cache:'no-store',
    headers:{apikey:G2_LEDGER_KEY,Authorization:'Bearer '+G2_LEDGER_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({p_plan:G2_PLAN,p_user:uid}),
    signal:AbortSignal.timeout(Math.max(1,Math.min(3000,deadline-Date.now())))
  });
  return res.ok&&(await res.json())===true;
}

// G4: return a reserved round when the model produced nothing usable (busy or timeout).
export async function release(uid){
  const {VERCEL,NODE_ENV,G2_PLAN,G2_LEDGER_KEY:key}=process.env;
  if(!VERCEL&&NODE_ENV!=='production'&&!key&&!G2_PLAN){local.undo?.('test',uid);return true}
  if(!key||!Object.hasOwn(limits,G2_PLAN))return false;
  const day=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'});
  const url=origin+'/rest/v1/g2_holds?plan=eq.'+G2_PLAN+'&day_key=eq.'+day+'&account=eq.'+encodeURIComponent(uid);
  const headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
  const opt=x=>({redirect:'error',cache:'no-store',signal:AbortSignal.timeout(2000),headers,...x});
  try{
    const rows=await (await fetch(url+'&select=rounds',opt({method:'GET'}))).json();
    const n=rows?.[0]?.rounds;
    if(!Number.isInteger(n)||n<1)return false;
    const r=n>1?await fetch(url+'&rounds=eq.'+n,opt({method:'PATCH',body:JSON.stringify({rounds:n-1})}))
               :await fetch(url+'&rounds=eq.1',opt({method:'DELETE'}));
    return r.ok;
  }catch{return false}
}
