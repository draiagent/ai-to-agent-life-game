import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const list=JSON.parse(readFileSync(new URL('catalog.json',import.meta.url)));
const pinned='f27a5287b3dab54240afefb3fc66a7c0e6d18d2c';
const sha=x=>createHash('sha256').update(x).digest('hex');
const assert=ok=>{if(!ok)throw Error('HASH04')};
export function build(read,commit=pinned){
  assert(/^[0-9a-f]{40}$/.test(commit)&&list.length===11);
  const rows=list.map(({slug,title},chapter)=>{
    const bytes=read(slug);
    const raw=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(bytes);
    const header=raw.match(/^---\n([\s\S]*?)\n---\n/);
    assert(header&&!raw.includes('\r')&&!raw.includes('\0'));
    const lines=header[1].split('\n');
    const versions=lines.filter(l=>/^version\s*:/.test(l));
    assert(versions.length===1&&lines.filter(l=>/^name\s*:/.test(l)).length===1&&lines.includes('name: '+slug));
    const version=versions[0].match(/^version: ([0-9]+\.[0-9]+\.[0-9]+)$/)?.[1];
    assert(version);
    const instructions=raw.replace(/^version: [^\n]*\n/m,'');
    return {chapter,slug,title,version,source_sha:sha(bytes),hash:sha(instructions),instructions};
  });
  const manifest={commit,skills:rows.map(({instructions,...meta})=>meta)};
  return {manifest,rows,batch:sha(JSON.stringify(manifest))};
}
export async function stage(pack,request){
  const {rows,batch}=pack;
  await request('POST',rows.map(r=>({...r,batch})));
  const got=await request('GET',batch);
  assert(got.length===11);
  for(const row of rows){
    const x=got.find(v=>v.chapter===row.chapter);
    assert(x&&x.batch===batch&&typeof x.instructions==='string'&&sha(x.instructions)===row.hash&&
      ['slug','title','version','source_sha','hash'].every(k=>x[k]===row[k]));
  }
  return batch;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [dir,commit=pinned,mode='offline']=process.argv.slice(2);
  if(!dir&&commit!==pinned)throw Error('Git checkout required');
  const pack=build(slug=>dir?execFileSync('git',['-C',dir,'show',commit+':examples/life-game/skills/'+slug+'/SKILL.md']):
    readFileSync(new URL('../tests/source/'+slug+'/SKILL.md',import.meta.url)),commit);
  if(mode==='stage'){
    const token=process.env.SKILL_STAGE_TOKEN,key=process.env.SUPABASE_PUBLISHABLE_KEY;
    assert(token&&key&&dir);
    await stage(pack,async(method,data)=>{
      const url='https://qrhwhucyfnwicghswrzx.supabase.co/rest/v1/g3_stage'+(method==='GET'?'?batch=eq.'+data:'');
      const res=await fetch(url,{method,redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:method==='POST'?JSON.stringify(data):undefined});
      assert(res.ok);
      if(method==='GET')return res.json();
    });
  }else assert(mode==='offline');
  writeFileSync('candidate.json',JSON.stringify(pack.manifest,null,2)+'\n',{flag:'wx'});
  console.log(mode,pack.batch);
}
