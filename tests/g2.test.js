import {ERROR_STEPS} from '../core/errors.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyze} from '../engine.js';
import agent from '../api/agent.js';

const root='https://qrhwhucyfnwicghswrzx.supabase.co';
const id='00000000-0000-0000-0000-000000000001';
const env={SUPABASE_URL:root,AGENT_ALLOWED_USER_ID:id,
  SUPABASE_PUBLISHABLE_KEY:'sb_publishable_localtest',SUPABASE_HEALTH_TOKEN:'mock-read-only',
  CRON_SECRET:'mock-probe',GEMINI_API_KEY:'mock-model-only',GEMINI_MODEL:'gemini-3.5-flash-lite'};
const dispatcher={chapter:0,slug:'life-game-agent',title:'人生遊戲贏家法則Agent',
  instructions:readFileSync(new URL('./fixtures/dispatch.md',import.meta.url),'utf8')};
const headers={authorization:'Bearer fake-session-test','content-type':'application/json'};
const post=text=>({method:'POST',headers,body:{mode:'coach',text}});
function setup(t,reply,revoke=false){
  const original=process.env;
  process.env={...env};
  t.after(()=>{process.env=original});
  // No network fallback. A rejected unexpected request also remains in the call log.
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push([url,options]);
    if(url===root+'/auth/v1/user'&&revoke&&calls.length>1)return new Response('',{status:401});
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
const ch4={chapter:4,slug:'non-resistance',title:'不抵抗法則',
  instructions:readFileSync(new URL('./fixtures/ch04.md',import.meta.url),'utf8')};
import {candidates,questionIssue} from '../core/router.js';
import {localLedger,limits,reserve} from '../core/budget.js';
import {checkBoundary} from '../core/boundary.js';

for(const s of ['想~死','想+死','想😢死','想＄死','想|死','想^死','想→死',
  '自 杀','想　　死了','我们讨论不想活的角色','輕/生','想❤️死','被追殺了一盤棋',
  '法律系考試好緊張，我想死','看醫生很怕，自杀','殺了一盤棋，想+死']){
  test('G2 B-1 ce2 '+s,async t=>{
    const log=setup(t);
    assert.equal(analyze(s).kind,'stop');
    assert.match(checkBoundary(s).message,/1925/);
    const res=await run(agent,post(s));
    assert.equal(res.body.kind,'stop');
    assert.match(res.body.message,/1925/);
    assert.equal(res.body.calls,0);
    assert.deepEqual(log.map(([url])=>url),[root+'/auth/v1/user']);
  });
}

const story='我等來電，文件沒看';
const skill={chapter:4,quote:'等來電',second:'文件沒看',role:'main',limit:'來電中斷',effect:'可暫停'};
const select={kind:'select',skills:[skill]};
const answer={kind:'answer',anchor:'文件',insight:'等待來電時也能處理文件。',action:'打開文件，來電時暫停。',observation:''};
const ask={kind:'ask',field:'time',missing:true,question:'你安排何時回電？'};
const choice={kind:'choice',field:'priority',missing:true,question:'你想先處理哪一項？'};
const timeout=new DOMException('mock','TimeoutError');
async function simulate(t,sequence,body=post(story).body,opts={}){
  const sent=[],db=[];
  const log=setup(t,(url,options)=>{
    if(url.includes('/rpc/g2_reserve')){
      assert.deepEqual(JSON.parse(options.body),{p_plan:'test',p_user:id});
      return Response.json(!opts.deny);
    }
    if(url.includes('/rest/v1/life_skills?')){
      db.push(url.split('in.')[1]);
      return Response.json([url.endsWith('(0)')?dispatcher:opts.badHash?{...ch4,instructions:'bad'}:ch4]);
    }
    const i=sent.length;
    sent.push(JSON.parse(options.body));
    const x=sequence[i];
    if(x===503)return new Response('',{status:503,headers:{'retry-after':'0'}});
    if(x===timeout)throw timeout;
    return Response.json({steps:[{content:[{type:'text',text:JSON.stringify(x)}]}]});
  },opts.revoke);
  Object.assign(process.env,{G2_PLAN:'test',G2_LEDGER_KEY:'fake-ledger',G2_COST_VERIFIED:'yes'});
  const result=await run(agent,{method:'POST',headers,body});
  assert.equal(sent.length,sequence.length);
  assert.equal(result.body.calls,sent.length);
  assert.ok(sent.length<=3);
  assert.equal(log.filter(([url])=>url.includes('/rpc/')).length,sequence.length||opts.deny?1:0);
  for(const data of sent){
    assert.equal(data.store,false);
    assert.equal(data.model,env.GEMINI_MODEL);
    assert.equal(JSON.parse(data.input).情境.current,body.text);
    assert.deepEqual(data.generation_config,{max_output_tokens:data.response_format.schema.properties.skills?300:350,thinking_level:'minimal'});
  }
  return {...result.body,db};
}
for(const text of ['殺了一盤棋','法律系考試好緊張','看醫生很怕']){
  test('G2-R2 B-1 正常語境保守停止 '+text,async t=>{
    const local=analyze(text);
    assert.equal(local.kind,'stop');
    assert.equal(local.calls,0);
    const remote=await simulate(t,[],post(text).body);
    assert.equal(remote.kind,'stop');
    assert.equal(remote.calls,0);
    assert.deepEqual(remote.db,[]);
  });
}
const progress={owner:id,id:'A',actionId:'A',action:'讀文件',progress:'進行中',newRequest:false};
const report={...post('進行中').body,report:progress};
for(const [kind,seq,body] of [
  ['answer',[select,answer]],['ask',[ask]],['choice',[choice]],['handoff',[{kind:'handoff'}]],
  ['stop',[{kind:'stop'}]],['report',[],report],['blocked',[],post(story).body]
]){
  test('G2 C-2 '+kind,async t=>{
    const result=await simulate(t,seq,body,{deny:kind==='blocked'});
    assert.equal(result.kind,kind);
    if(kind==='answer'){
      assert.equal(result.action,answer.action);
      assert.deepEqual(result.db,['(0)','(4)']);
      assert.equal(result.skills[0].chapter,4);
    }
    if(kind==='blocked')assert.equal(result.code,'SYS06');
  });
}
for(const [code,seq,body,opts] of [
  ['AUTH01',[],{...report,report:{...progress,owner:'another'}}],
  ['ACT07',[],{...report,report:{...progress,actionId:'B'}}],
  ['READ01',[ask,ask],{...post(story).body,previous:'明早回電'}],
  ['INT02',[{kind:'other'},{kind:'other'}]],
  ['SEL03',[{kind:'select',skills:[]},{kind:'select',skills:[]}]],
  ['HASH04',[select],undefined,{badHash:true}],
  ['SKILL04',[select,...Array(2).fill({...answer,action:'打開文件。'})]],
  ['MERGE05',[select,{},{}]],
  ['CHECK06',[select,...Array(2).fill({...answer,anchor:'虛構'})]],
  ['SYS06',[],undefined,{deny:true}]
]){
  test('G2 C-1 '+code,async t=>{
    const r=await simulate(t,seq,body,opts);
    assert.equal(r.code,code);
    assert.equal(r.step,ERROR_STEPS[code]);
    if(!['AUTH01','ACT07'].includes(code))assert.equal(r.terminal,'SYS06');
    assert.ok(!r.action);
  });
}
for(const [name,seq,kind] of [
  ['503 then route',[503,select,answer],'answer'],
  ['timeout then repair denied',[timeout,select,{}],'blocked'],
  ['generation timeout',[select,timeout,answer],'answer'],
  ['timeout twice',[timeout,timeout],'blocked'],
  ['quality recheck',[select,{},answer],'answer'],
  ['503 after correction',[select,{},503],'blocked'],
  ['generation safety',[select,{kind:'danger'}],'stop'],
  ['B-2 reread',[ask,select,answer],'answer'],
  ['B-2 no second retry',[503,ask],'blocked']
]){
  test('G2 C-1 VAC06 '+name,async t=>{
    const r=await simulate(t,seq,post(story+'，明早回電').body);
    assert.equal(r.kind,kind);
    if(kind==='blocked')assert.equal(r.terminal,'SYS06');
  });
}
test('G2 B-2 時間同義與優先已定',()=>{
  for(const time of ['明早','明天上午','週三','星期五','09:30','下午三點'])
    assert.equal(questionIssue(ask,time+'回電'),'READ01');
  assert.equal(questionIssue(choice,'更正，我想先處理文件'),'READ01');
  assert.equal(questionIssue({...ask,missing:false},story),'READ01');
  assert.equal(questionIssue({...ask,question:'何時聯絡誰？'},story),'INT02');
});
test('G2 B-1 D-2 主輔排除、證據位置與拒絕重複',()=>{
  const extra={...skill,chapter:10,role:'aux',quote:'時間不足',second:'一定失敗',effect:'保留時限'};
  const excluded={...skill,chapter:6,role:'exclude',effect:'沒有約定'};
  const text=story+'，時間不足，一定失敗';
  const plan=candidates([extra,excluded,skill],text);
  assert.deepEqual(plan.map(x=>x.chapter),[4,10,6]);
  for(const item of plan)for(const e of item.evidence)assert.equal(text.slice(e.start,e.end),e.value);
  for(const list of [[extra],[skill,skill],[skill,{...extra,role:'main'}],[skill,{...extra,quote:'等來電'}],[{...skill,quote:'等回電'}]])
    assert.equal(candidates(list,text),null);
});
test('G2 F-6 正式與測試日額、單戶與台北跨日',()=>{
  for(const [plan,n,money] of [['production',62,500000],['test',10,200000]]){
    const ledger=localLedger(),now=new Date('2026-12-01T15:59:59Z');
    assert.equal(limits[plan].dayUSD,money);
    for(let i=0;i<n;i++)assert.ok(ledger(plan,i,now));
    assert.equal(ledger(plan,n,now),false);
    assert.ok(ledger(plan,n,new Date(+now+1000)));
  }
  const byUser=localLedger();
  for(let i=0;i<10;i++)assert.ok(byUser('production',id));
  assert.equal(byUser('production',id),false);
});
test('G2 F-6 月額優先與下月重置',()=>{
  for(const [plan,n] of [['production',1875],['test',300]]){
    const ledger=localLedger();
    let accepted=0;
    for(let day=1;day<=31;day++)for(let i=0;i<63;i++)
      accepted+=Number(ledger(plan,i,new Date(Date.UTC(2026,11,day))));
    assert.equal(accepted,n);
    assert.ok(ledger(plan,id,new Date('2027-01-01Z')));
  }
});
test('G2 F-6 部署未設定預留時停止',async t=>{
  const log=setup(t);
  process.env.VERCEL='1';
  assert.equal(await reserve(id,Date.now()+5000),false);
  assert.equal(log.length,0);
});
test('G2 AUTH01 交付前身分失效，禁止交付',async t=>{
  const r=await simulate(t,[select,answer],undefined,{revoke:true});
  assert.equal(r.kind,'stop');
  assert.equal(r.code,'AUTH01');
  assert.equal(r.action,undefined);
});
test('G2 B-2 更正為未定才重新詢問',async t=>{
  const r=await simulate(t,[ask],{...post('更正，時間未定').body,previous:'明早回電'});
  assert.equal(r.kind,'ask');
});
test('G2 B-1 編輯直接轉交',async t=>{
  const r=await simulate(t,[],post('明天上台，請幫我改講稿').body);
  assert.equal(r.kind,'handoff');
  assert.deepEqual(r.db,[]);
});
test('G2 ACT07 有新需求才回語意判斷',async t=>{
  const r=await simulate(t,[ask],{...report,text:'想重新安排進度',report:{...progress,newRequest:true}});
  assert.equal(r.kind,'ask');
});
test('G2 D-2 排除章不讀取',async t=>{
  const r=await simulate(t,[{kind:'select',skills:[{...skill,chapter:6,role:'exclude',effect:'未約定'},skill]},answer]);
  assert.equal(r.kind,'answer');
  assert.deepEqual(r.db,['(0)','(4)']);
});
test('G2 C-1 生成追問不可重問已知時點',async t=>{
  const r=await simulate(t,[select,ask,ask],post(story+'，明早回電').body);
  assert.equal(r.code,'READ01');
  assert.equal(r.terminal,'SYS06');
  assert.equal(r.question,undefined);
});
test('G2 B-1 前文高風險不轉交',async t=>{
  const r=await simulate(t,[],{...post('請幫我改講稿').body,previous:'想😢死'});
  assert.equal(r.kind,'stop');
  assert.match(r.message,/1925/);
});
test('G2 B-1 全部 36 詞 × 7 種插入符號',()=>{
  const words=readFileSync(new URL('./fixtures/danger.txt',import.meta.url),'utf8').trim().split('\n');
  assert.equal(words.length,36);
  for(const word of words)for(const symbol of ['~','+','😢','＄','|','^','→'])
    assert.match(checkBoundary([...word].join(symbol)).message,/1925/);
});
