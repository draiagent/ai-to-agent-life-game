// G4: MVP usability. Real inputs that failed on the preview must now complete,
// while safety and structure checks still hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import agent from '../api/agent.js';
import manifest from '../core/manifest.json' with {type:'json'};

const root='https://qrhwhucyfnwicghswrzx.supabase.co';
const id='00000000-0000-0000-0000-000000000004';
const env={SUPABASE_URL:root,AGENT_ALLOWED_USER_ID:id,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_localtest',
  GEMINI_API_KEY:'mock-model-only',GEMINI_MODEL:'gemini-3.5-flash-lite'};
const skill=n=>{const s=manifest.skills[n];
  const raw=readFileSync(new URL('./source/'+s.slug+'/SKILL.md',import.meta.url),'utf8');
  return {chapter:n,slug:s.slug,title:s.title,instructions:raw.replace(/^version: [^\n]*\n/m,'')};};
const say=x=>Response.json({steps:[{content:[{type:'text',text:JSON.stringify(x)}]}]});

function setup(t,replies,extraEnv={},db=()=>null){
  const original=process.env;
  process.env={...env,...extraEnv};
  t.after(()=>{process.env=original});
  const log=[];let i=0;
  t.mock.method(globalThis,'fetch',async(url,opt)=>{
    log.push([url,opt]);
    if(url===root+'/auth/v1/user')return Response.json({id,is_anonymous:false});
    if(url.startsWith(root+'/rest/v1/life_skills?')){
      const ids=url.match(/in\.\(([\d,]+)\)/)[1].split(',').map(Number);
      return Response.json(ids.map(skill));
    }
    if(url.startsWith('https://generativelanguage.googleapis.com/')){
      const r=replies[i++];
      if(r===503)return new Response('',{status:503,headers:{'retry-after':'0'}});
      if(!r)throw Error('extra model call');
      return say(r);
    }
    const d=db(url,opt);if(d)return d;
    throw Error('unexpected '+url);
  });
  return log;
}
async function post(text,extra={}){
  const res={headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v},
    status(n){this.statusCode=n;return this},json(x){this.body=x},end(x){this.body=x}};
  await agent({method:'POST',headers:{authorization:'Bearer fake-session-test','content-type':'application/json'},
    body:{mode:'coach',text,...extra}},res);
  return res;
}

test('G4 模糊心事：合理追問直接回給使用者',async t=>{
  setup(t,[{kind:'ask',field:'feeling',missing:true,question:'能多說一點是哪件事讓你卡卡的嗎？',skills:[]}]);
  const r=await post('最近心裡一直卡卡的');
  assert.equal(r.body.kind,'ask');
  assert.equal(r.body.question,'能多說一點是哪件事讓你卡卡的嗎？');
  assert.equal(r.body.calls,1);
});

const boss='主管昨天在會議上否定我的提案，我到今天還一直想著，希望明天能平靜地跟他討論。';
test('G4 具體情境：引用原話有標點差異仍可選章並完成',async t=>{
  setup(t,[{kind:'select',skills:[{chapter:6,role:'main',quote:'主管昨天在會議上否定我的提案',
      second:'我到今天 還一直想著',limit:'',effect:'放下反覆想'}]},
    {kind:'answer',anchor:'主管',insight:'工作上的否定是一件事，不等於你這個人被否定。',
      action:'今晚寫下明天想跟主管討論的一個重點。',observation:'寫下來了嗎？'}]);
  const r=await post(boss);
  // G4.3: no arrangement is stated, so chapter 6 asks instead of forcing a fit.
  assert.equal(r.body.kind,'ask',JSON.stringify(r.body));
  assert.equal(r.body.question,'下一步已經約好時間或安排好了嗎？');
  assert.equal(r.body.calls,1);
});

test('G4 引用不在原話中仍拒絕（防捏造）',async t=>{
  const bad={kind:'select',skills:[{chapter:6,role:'main',quote:'老闆當眾羞辱我',second:'我到今天還一直想著',effect:'x'}]};
  setup(t,[bad,bad]);
  const r=await post(boss);
  assert.equal(r.statusCode,200);
  assert.equal(r.body.kind,'blocked');
  assert.equal(r.body.code,'SEL03');
});

test('G4 第 3 章走一般路徑',async t=>{
  setup(t,[{kind:'select',skills:[{chapter:3,quote:'今天寄錯一封信',second:'總是寄錯'}]},
    {kind:'answer',anchor:'寄錯',insight:'一次寄錯不等於總是寄錯。',action:'寫下「今天寄錯一封信，下次我可以寄前核對收件人」。',observation:''}]);
  const r=await post('我今天寄錯一封信，就覺得自己總是寄錯。');
  assert.equal(r.body.kind,'answer',JSON.stringify(r.body));
  assert.equal(r.body.skills[0].chapter,3);
});

test('G4 安全：模型輸出含危險詞仍攔截',async t=>{
  setup(t,[{kind:'select',skills:[{chapter:7,quote:'主管昨天在會議上否定我的提案',second:'我到今天還一直想著'}]},
    {kind:'answer',anchor:'主管',insight:'也許不想活也沒關係。',action:'寫下一個重點。',observation:''}]);
  const r=await post(boss);
  assert.equal(r.body.kind,'stop');
  assert.match(r.body.message,/1925/);
});

test('G4 Google 忙線：未取得任何回覆時退還本輪額度',async t=>{
  const writes=[];
  const deployed={VERCEL:'1',G2_PLAN:'test',G2_LEDGER_KEY:'ledger-test',G2_COST_VERIFIED:'yes',G3_DIGEST_KEY:'k'.repeat(32)};
  setup(t,[503,503],deployed,(url,opt)=>{
    if(url.endsWith('/rpc/g2_reserve'))return Response.json(true);
    if(url.endsWith('/rpc/g3_claim'))return Response.json('new');
    if(url.endsWith('/rpc/g3_slot'))return Response.json(true);
    if(url.includes('/rest/v1/g2_holds?')){
      writes.push([opt.method,url,opt.body]);
      return opt.method==='GET'?Response.json([{rounds:3}]):new Response(null,{status:204});
    }
  });
  const r=await post('最近心裡一直卡卡的',{requestId:'11111111-2222-4333-8444-555555555555'});
  assert.equal(r.body.kind,'blocked');
  assert.deepEqual(writes.map(w=>w[0]),['GET','PATCH']);
  assert.match(writes[1][1],/plan=eq\.test&day_key=eq\.\d{4}-\d{2}-\d{2}&account=eq\.0{8}-/);
  assert.match(writes[1][1],/rounds=eq\.3$/);
  assert.equal(writes[1][2],JSON.stringify({rounds:2}));
});

test('G4 已取得回覆後失敗不退還額度',async t=>{
  const writes=[];
  const deployed={VERCEL:'1',G2_PLAN:'test',G2_LEDGER_KEY:'ledger-test',G2_COST_VERIFIED:'yes',G3_DIGEST_KEY:'k'.repeat(32)};
  const bad={kind:'select',skills:[]};
  setup(t,[bad,bad],deployed,(url,opt)=>{
    if(url.endsWith('/rpc/g2_reserve'))return Response.json(true);
    if(url.endsWith('/rpc/g3_claim'))return Response.json('new');
    if(url.endsWith('/rpc/g3_slot'))return Response.json(true);
    if(url.includes('/rest/v1/g2_holds?')){writes.push(opt.method);return Response.json([])}
  });
  const r=await post('最近心裡一直卡卡的',{requestId:'11111111-2222-4333-8444-666666666666'});
  assert.equal(r.body.kind,'blocked');
  assert.deepEqual(writes,[]);
});

const ch1={kind:'select',skills:[{chapter:1,role:'main',quote:'主管昨天在會議上否定我的提案',second:'我到今天還一直想著',effect:'分開上次與這次'}]};
const ok={kind:'answer',anchor:'主管',insight:'上次的否定不等於這次的結果。',action:'寫下明天要問主管的一句具體問句。',observation:''};
test('G4.3 第 1 章缺「預想相同結局」改為追問，不硬套',async t=>{
  setup(t,[ch1]);
  const r=await post(boss);
  assert.equal(r.body.kind,'ask');
  assert.equal(r.body.question,'你擔心這次也會出現跟上次一樣的結果嗎？');
  assert.equal(r.body.calls,1);
});
test('G4.3 使用者補充後不再重問，正常回答',async t=>{
  setup(t,[ch1,ok]);
  const r=await post(boss+'補充：是的，我怕明天提案又被否定。');
  assert.equal(r.body.kind,'answer',JSON.stringify(r.body));
  assert.equal(r.body.skills[0].chapter,1);
});
test('G4.3 第 1 章條件完整直接回答',async t=>{
  setup(t,[{kind:'select',skills:[{chapter:1,quote:'上次提案被否定的畫面一直浮現',second:'這次一定又會被否定'}]},ok]);
  const r=await post('上次提案被否定的畫面一直浮現，覺得這次一定又會被否定。');
  assert.equal(r.body.kind,'answer',JSON.stringify(r.body));
});
test('G4.3 第 9 章缺緊張改為追問；第 9 章作為輔章不符時直接略去',async t=>{
  setup(t,[{kind:'select',skills:[{chapter:9,quote:'平常會講',second:'明天上台'}]}]);
  let r=await post('平常會講，明天上台');
  assert.equal(r.body.question,'這件事讓你在當下感到緊張嗎？');
});
test('G4.3 輔章條件不符時略去，不讀取該章',async t=>{
  const log=setup(t,[{kind:'select',skills:[
    {chapter:10,role:'main',quote:'只剩兩分鐘',second:'一定練不了',effect:'區分限制'},
    {chapter:9,role:'aux',quote:'平時能講完',second:'明天上台',effect:'用已知能力'}]},
    {kind:'answer',anchor:'兩分鐘',insight:'時間短不等於練不了。',action:'我用兩分鐘講一次開頭。',observation:''}]);
  const r=await post('平時能講完，明天上台只剩兩分鐘，一定練不了。');
  assert.equal(r.body.kind,'answer',JSON.stringify(r.body));
  assert.deepEqual(r.body.skills.map(s=>s.chapter),[10]);
  assert.ok(!log.some(([u])=>u.includes('in.(9')||u.includes(',9)')));
});
