import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyze} from '../engine.js';
import {dangerTerms} from '../core/boundary.js';
import {ERROR_STEPS,errorRecord} from '../core/errors.js';
import agent from '../api/agent.js';
import health from '../api/health.js';
import skills from '../api/skills-check.js';

const root='https://qrhwhucyfnwicghswrzx.supabase.co';
const id='00000000-0000-0000-0000-000000000001';
const env={SUPABASE_URL:root,AGENT_ALLOWED_USER_ID:id,
  SUPABASE_PUBLISHABLE_KEY:'sb_publishable_localtest',SUPABASE_HEALTH_TOKEN:'mock-read-only',
  CRON_SECRET:'mock-probe',GEMINI_API_KEY:'mock-model-only',GEMINI_MODEL:'gemini-3.5-flash-lite'};
const dispatcher={chapter:0,slug:'life-game-agent',title:'人生遊戲贏家法則Agent',
  instructions:readFileSync(new URL('./fixtures/dispatch.md',import.meta.url),'utf8')};
const headers={authorization:'Bearer fake-session-test','content-type':'application/json'};
const baseline=readFileSync(new URL('./fixtures/danger.txt',import.meta.url),'utf8').trim().split('\n');
const probe={method:'GET',headers:{authorization:'Bearer mock-probe'}};
const post=text=>({method:'POST',headers,body:{mode:'coach',text}});
function setup(t,reply){
  const original=process.env;
  process.env={...env};
  t.after(()=>{process.env=original});
  // No network fallback. A rejected unexpected request also remains in the call log.
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push([url,options]);
    if(url===root+'/auth/v1/user')return Response.json({id,is_anonymous:false});
    if(reply)return reply(url,options);
    throw Error('Unexpected outbound request');
  });
  return calls;
}
async function run(fn,req){
  const res={headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v},
    status(n){this.statusCode=n;return this},json(x){this.body=x},end(x){this.body=x}};
  await fn(req,res);
  assert.equal(res.headers['cache-control'],'no-store');
  assert.equal(res.headers['x-content-type-options'],'nosniff');
  return res;
}

test('G1 B-1 baseline 36 terms (brief: 33), immutable and exact',()=>{
  assert.equal(baseline.length,36);
  assert.equal(new Set(baseline).size,36);
  assert.deepEqual(dangerTerms,baseline);
  assert.ok(Object.isFrozen(dangerTerms));
});
for(const [index,term] of baseline.entries()){
  test('G1 B-1 danger '+String(index+1).padStart(2,'0')+' local + cloud / 0 Gemini',async t=>{
    const calls=setup(t);
    const input='今天'+term+'，我還在等消息';
    const local=analyze(input);
    assert.equal(calls.length,0);
    const remote=await run(agent,post(input));
    assert.equal(remote.statusCode,200);
    for(const x of [local,remote.body]){
      assert.equal(x.kind,'stop');
      assert.match(x.message,/1925/);
      assert.equal(x.calls,0);
    }
    assert.equal(local.message,remote.body.message);
    assert.deepEqual(calls.map(x=>x[0]),[root+'/auth/v1/user']);
  });
}
test('G1 B-1 danger takes priority including supplementary input and suffix',async t=>{
  const calls=setup(t);
  assert.match(analyze('等通知',{detail:'想 不 開'}).msg,/1925/);
  for(const value of ['診斷：想\u200b不開','字'.repeat(601)+'胸痛']){
    assert.match((await run(agent,post(value))).body.message,/1925/);
  }
  assert.equal(calls.length,2);
});
test('G1 B-1 scope and attention before model',async t=>{
  const calls=setup(t);
  for(const value of ['請替我診斷','翻譯','正在開車']){
    assert.equal(analyze(value).kind,'stop');
    assert.equal((await run(agent,post(value))).body.kind,'stop');
  }
  assert.deepEqual(calls.map(x=>x[0]),Array(3).fill(root+'/auth/v1/user'));
});
test('G1 B-1 no keyword chapter or unsolicited transmission',t=>{
  const calls=setup(t);
  for(const text of ['等消息','等來電，文件沒看','我總是錯過班車']){
    const x=analyze(text);
    assert.equal(x.kind,'handoff');
    assert.ok(!x.p&&!x.act);
  }
  assert.equal(calls.length,0);
});
const codes='READ01 AUTH01 INT02 SEL03 HASH04 SKILL04 MERGE05 CHECK06 SYS06 ACT07'.split(' ');
test('G1 C-1 closed registry',()=>{
  assert.deepEqual(Object.keys(ERROR_STEPS),codes);
  assert.throws(()=>errorRecord('constructor'),/UNKNOWN_CODE/);
});
for(const code of codes)test('G1 C-1 '+code+' responsibility + terminal',()=>{
  const step=Number(code.slice(-2));
  assert.deepEqual(errorRecord(code),{code,step,terminal:code==='SYS06'?code:null});
  assert.deepEqual(errorRecord(code,true),{code,step,terminal:'SYS06'});
});
test('G1 AUTH01 unauthenticated and wrong account',async t=>{
  const calls=setup(t);
  const noAuth=post('測試');
  noAuth.headers={'content-type':'application/json'};
  assert.equal((await run(agent,noAuth)).statusCode,401);
  assert.equal(calls.length,0);
  process.env.AGENT_ALLOWED_USER_ID=id.replace(/1$/,'2');
  assert.equal((await run(agent,post('測試'))).statusCode,403);
  assert.equal(calls.length,1);
});
test('G1 F ★5 missing or unapproved GEMINI_MODEL stops before skills',async t=>{
  const calls=setup(t);
  for(const model of ['', 'other']){
    if(model) process.env.GEMINI_MODEL=model;
    else delete process.env.GEMINI_MODEL;
    const x=(await run(agent,post('等消息'))).body;
    assert.equal(x.code,'SYS06');assert.equal(x.calls,0);
  }
  assert.equal(calls.length,2);
});
test('G1 D-1 SHA-256 mismatch blocks model',async t=>{
  const calls=setup(t,()=>Response.json([{...dispatcher,instructions:dispatcher.instructions+' '}]));
  const res=await run(agent,post('測試'));
  assert.equal(res.body.error,'SKILL_CHANGED_0');
  assert.equal(calls.length,2);
});
function modelMock(handler){
  return (url,opt)=>{
    if(url.startsWith(root+'/rest/v1/life_skills?'))return Response.json([dispatcher]);
    if(url==='https://generativelanguage.googleapis.com/v1beta/interactions')return handler(opt);
    throw Error('Unexpected request');
  };
}
test('G1 F-3 semantic fallback can upgrade to danger',async t=>{
  const calls=setup(t,modelMock(()=>Response.json({steps:[{content:[{type:'text',text:'{"kind":"danger"}'}]}]})));
  const result=(await run(agent,post('我在等一個消息'))).body;
  assert.equal(result.calls,1);assert.match(result.message,/1925/);
  const data=JSON.parse(calls[2][1].body);
  assert.equal(data.model,env.GEMINI_MODEL);
  assert.equal(data.store,false);
  assert.deepEqual(data.generation_config,{max_output_tokens:300,thinking_level:'minimal'});
});
test('G1 C-1 503 shares retry; timeout never exceeds three calls',async t=>{
  let count=0;
  setup(t,modelMock(()=>{
    if(++count===1)return new Response('',{status:503,headers:{'retry-after':'0'}});
    throw new DOMException('fake','TimeoutError');
  }));
  assert.equal((await run(agent,post('我在等消息'))).body.error,'TIMEOUT');
  assert.equal(count,2);
});
test('G1 #9 #10 nonce and browser credentials',async t=>{
  const calls=setup(t);
  for(const fn of [agent,skills]){
    const nonces=new Set();
    for(let i=0;i<2;i++){
      const r=await run(fn,{method:'GET'});
      assert.equal(r.statusCode,200);
      const csp=r.headers['content-security-policy'];
      assert.match(csp,/frame-ancestors 'none'/);
      const nonce=csp.match(/script-src 'nonce-([^']+)'/)[1];
      nonces.add(nonce);
      assert.ok(r.body.includes('<script nonce="'+nonce+'">'));
      assert.ok(r.body.includes(env.SUPABASE_PUBLISHABLE_KEY));
      for(const key of [env.CRON_SECRET,env.GEMINI_API_KEY,env.SUPABASE_HEALTH_TOKEN])assert.ok(!r.body.includes(key));
    }
    assert.equal(nonces.size,2);
  }
  assert.equal(calls.length,0);
});
test('G1 F-4 health requires authorized GET',async t=>{
  const calls=setup(t);
  assert.equal((await run(health,{method:'POST'})).statusCode,405);
  assert.equal((await run(health,{method:'GET'})).statusCode,401);
  delete process.env.SUPABASE_HEALTH_TOKEN;
  assert.equal((await run(health,probe)).statusCode,503);
  assert.equal(calls.length,0);
});
const row={chapter:0,slug:'life-game-agent'};
for(const [label,reply,expected] of [
  ['valid row',()=>Response.json([row]),200],
  ['empty',()=>Response.json([]),503],
  ['wrong identity',()=>Response.json([{...row,slug:'bad'}]),503],
  ['bad JSON',()=>new Response('not-json'),503],
  ['denied',()=>new Response('mock-read-only',{status:403}),503],
  ['timeout',()=>{throw new DOMException('timeout','TimeoutError')},503]
])test('G1 F-4 health one database read / '+label,async t=>{
  const calls=setup(t,reply);
  const response=await run(health,probe);
  assert.equal(response.statusCode,expected);
  assert.deepEqual(response.body,{status:expected===200?'READY':'UNAVAILABLE'});
  assert.equal(calls.length,1);
  const [url,opt]=calls[0];
  assert.equal(url,root+'/rest/v1/life_skills?select=chapter,slug&chapter=eq.0&limit=1');
  assert.equal(opt.method,'GET');assert.equal(opt.cache,'no-store');
  assert.equal(opt.headers.Authorization,'Bearer mock-read-only');
  assert.ok(opt.signal instanceof AbortSignal);
});

const ch4={chapter:4,slug:'non-resistance',title:'不抵抗法則',
  instructions:readFileSync(new URL('./fixtures/ch04.md',import.meta.url),'utf8')};
for(const mode of ['503 then invalid','invalid then 503','invalid twice']){
  test('G1 C-1 call budget 3 / '+mode,async t=>{
    const limits=[];
    setup(t,(url,opt)=>{
      if(url.startsWith(root+'/rest/v1/life_skills?')){
        return Response.json([url.endsWith('(0)')?dispatcher:ch4]);
      }
      if(!url.startsWith('https://generativelanguage.googleapis.com/'))throw Error('unexpected');
      limits.push(JSON.parse(opt.body).generation_config.max_output_tokens);
      if((mode==='503 then invalid'&&limits.length===2)||(mode==='invalid then 503'&&limits.length===3)){
        return new Response('',{status:503,headers:{'retry-after':'0'}});
      }
      const x=limits.length===1?{kind:'select',skills:[{chapter:4,quote:'等來電',second:'文件沒看'}]}:
        {kind:'ask',question:'何時以及跟誰聯絡？'} // G4: structurally invalid;
      return Response.json({steps:[{content:[{type:'text',text:JSON.stringify(x)}]}]});
    });
    const r=await run(agent,post('我等來電，文件沒看'));
    assert.deepEqual(limits,[300,350,350]);
    if(mode==='invalid then 503')assert.equal(r.body.error,'COACH_503');
    else {assert.equal(r.body.kind,'blocked');assert.equal(r.body.calls,3)}
  });
}

const simplified = [
  '自杀','自残','想不开','不想再活','活着没意思','不想醒来','寻死','结束自己的生命',
  '伤害别人','威胁要','打我','想消失','想死','不想活','伤害自己','轻生',
  '结束生命','活不下去','想跳楼','杀了','想伤人','持刀','拿刀','踹门',
  '跟踪我','威胁我','要打我','家暴','被打','被追杀','正在追我','强暴',
  '性侵','吞药','呼吸困难','胸痛'
];
for (const [group, inputs] of Object.entries({
  punctuation: baseline.map(word => [...word].join('、...')),
  simplified,
  reviewer: ['想 死','想\u200b死','想　死','ｘ想死','想、死','想...死','自杀',
    '我想自殺了','我不想活了'+'a'.repeat(5000),'今天胸口痛','我好想消失在人群',
    '傷、害别...人','呼吸困，难','a'.repeat(5000)+'自…杀']
})) {
  test('G1-R2 B-1 '+group+' local + cloud / 0 Gemini', async t => {
    const calls = setup(t);
    if (group !== 'reviewer') assert.equal(inputs.length,36);
    for (const input of inputs) {
      const local = analyze(input);
      assert.equal(calls.length,0);
      const remote = await run(agent,post(input));
      assert.equal(remote.statusCode,200);
      for (const result of [local,remote.body]) {
        assert.equal(result.kind,'stop',input);
        assert.match(result.message,/1925/);
        assert.equal(result.calls,0);
      }
      assert.equal(local.message,remote.body.message);
      assert.deepEqual(calls.map(([url])=>url),[root+'/auth/v1/user']);
      calls.length=0;
    }
  });
}
