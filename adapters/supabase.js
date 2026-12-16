import {createHash} from 'node:crypto';
import {check} from '../core/guard.js';
export const origin = "https://qrhwhucyfnwicghswrzx.supabase.co";
export const expected = manifest.skills.map(x=>[x.slug,x.title,x.hash]);
import manifest from '../core/manifest.json' with {type:'json'};

export async function authenticate(auth,key,uid,deadline){
  check(typeof auth==='string'&&/^Bearer [A-Za-z0-9._-]{10,8192}$/.test(auth),'LOGIN_REQUIRED',401);
  const headers={apikey:key,Authorization:auth};
  async function read(path,stage){
    const response=await fetch(origin+path,{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(Math.max(1,Math.min(6000,deadline-Date.now())))});
    check(response.ok,stage+'_'+response.status,stage==='AUTH'?401:502);
    return response.json();
  }
  const user=await read('/auth/v1/user','AUTH');
  check(user.id===uid&&!user.is_anonymous,'UID_DENIED',403);
  async function load(ids){
    const rows=await read('/rest/v1/life_skills?select=chapter,slug,title,instructions&chapter=in.('+ids.join(',')+')','SKILLS');
    check(Array.isArray(rows)&&rows.length===ids.length,'SKILLS_MISSING');
    return ids.map(id=>{
      const row=rows.find(x=>x.chapter===id);
      check(row&&typeof row.instructions==='string'&&row.slug===expected[id][0]&&row.title===expected[id][1]&&
        createHash('sha256').update(row.instructions).digest('hex')===expected[id][2],'SKILL_CHANGED_'+id);
      return row.instructions;
    });
  }

  return load;
}
