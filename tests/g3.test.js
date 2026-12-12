import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import handler from '../api/agent.js';
import {build,stage} from '../scripts/sync-skills.mjs';
import {sessionCache,actionStore} from '../web/device.js';
import {memoryClaims,revision} from '../core/requests.js';
import cron from '../api/cron.js';
import {origin} from '../adapters/supabase.js';
import manifest from '../core/manifest.json' with {type:'json'};
const source=slug=>readFileSync(new URL('./source/'+slug+'/SKILL.md',import.meta.url));
const pack=build(source);
const uid='00000000-0000-0000-0000-000000000001';
const csv=readFileSync(new URL('./cases.csv',import.meta.url),'utf8').trim().split('\n').slice(1);
assert.equal(csv.length,30);
function harness(t,model){
  const old=process.env;
  process.env={SUPABASE_URL:origin,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_offline',AGENT_ALLOWED_USER_ID:uid,
    GEMINI_API_KEY:'mock',GEMINI_MODEL:'gemini-3.5-flash-lite',G2_PLAN:'test',G2_COST_VERIFIED:'yes',G2_LEDGER_KEY:'fake'};
  t.after(()=>{process.env=old});
  const stats={calls:0,holds:0,ids:[]};
  t.mock.method(globalThis,'fetch',async(url,opt)=>{
    if(url===origin+'/auth/v1/user')return Response.json({id:uid,is_anonymous:false});
    if(url===origin+'/rest/v1/rpc/g2_reserve'){stats.holds++;return Response.json(true)}
    if(url.startsWith(origin+'/rest/v1/life_skills?')){
      const ids=url.match(/in\.\((.+)\)/)[1].split(',').map(Number);
      stats.ids.push(...ids);
      return Response.json(ids.map(i=>pack.rows[i]));
    }
    assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/interactions');
    const x=model(stats.calls++,JSON.parse(opt.body));
    return Response.json({steps:[{content:[{type:'text',text:JSON.stringify(x)}]}]});
  });
  async function post(text,extra={}){
    const res={setHeader(){},status(n){this.statusCode=n;return this},json(x){this.body=x}};
    await handler({method:'POST',headers:{authorization:'Bearer mock-auth-session','content-type':'application/json'},
      body:{mode:'coach',requestId:crypto.randomUUID(),text,...extra}},res);
    return {...res.body,status:res.statusCode};
  }
  return {post,stats};
}
const ask=(field,question)=>({kind:'ask',field,question,missing:true});
const story=([chapter,quote,second],i)=>({chapter,quote,second,role:i?'aux':'main',limit:'以本輪事實為限',effect:i?'限制練習方式':'處理本輪目標'});
function answer(evidence,action,insight,observation=''){
  return [{kind:'select',skills:evidence.map(story)},
    {kind:'answer',action,insight,observation,anchor:evidence[0][1],nextAction:'查詢下一班車'}];
}
// Independent model fixtures. Expected routes below follow signed B §4, not the old CSV labels.
const goal=[ask('goal','你希望處理的目標是什麼？')];
const scenarios=[
 [ask('recurrence','這個畫面是否一再出現，讓你覺得這次也會一樣？')],
 answer([[2,'想教課','等有人邀才準備']],'寫一份教課大綱。','讓人了解你想教的內容。'),
 answer([[3,'今天沒趕上車','永遠都趕不上']],'查詢下一班車。','一次經驗不等於永遠。'),
 answer([[4,'等來電','文件都沒看']],'打開文件，來電時暫停。','等待時可以做能中斷的事。'),
 answer([[5,'擔心女兒','逼她取消旅行']],'寫下「我想了解旅行安排，你可以拒絕，好嗎？」','請求要保留選擇。'),
 answer([[6,'約好明早回電','擔心得睡不著']],'寫下「明早回電，現在先休息」。','保留約定。'),
 answer([[7,'辜負付出','我怨他']],'私下寫出「我希望付出被看見」。','先理解自己的期待。'),
 answer([[8,'突然想','附近書店看看']],'試著查詢附近書店，隨時停止。','先小步探索。','查詢後觀察到什麼？'),
 answer([[9,'平常會算','考場就緊張']],'演練考場第一個算式。','從平常會算的部分開始。','演練完成了嗎？'),
 answer([[10,'手頭沒錢','肯定找不到工作']],'我寫下一項不花錢的找工作方式。','沒錢不等於沒有選擇。'),
 goal,
 answer([[1,'上次空教室反覆浮現','這次一定失敗']],'寫下「這次的需求是什麼？」','上次的空教室不代表這次。'),
 answer([[9,'平常會講','上台會怕']],'演練上台開場。','從平常會講的內容開始。','演練完成了嗎？'),
 answer([[2,'備課','等邀約'],[10,'沒人脈','肯定沒機會']],'我寫一份備課大綱。','沒人脈不等於沒機會，大綱可用來展示。'),
 answer([[4,'等通知','不敢讀書'],[3,'一直說自己','總是浪費時間']],'讀書時寫下「我正等通知，下次可隨時暫停」。','一次等待不代表總是浪費。'),
 answer([[7,'不回報付出','怨他']],'私下寫下「我希望付出有回應」。','保留界線。'),
 answer([[10,'延後','一定沒戲']],'我寫下週一確認的事項。','延後不代表沒戲。'),
 answer([[10,'沒天分','肯定學不會']],'我寫下去畫室想了解的事。','自評不等於結果。'),
 answer([[9,'平常會講','上台會怕'],[3,'又說自己','永遠講不好']],'演練「上台會怕，下次我可以先講一句」。','從平常會講的一句開始，不代表永遠講不好。','演練完成了嗎？'),
 answer([[2,'備課','等邀約']],'寫一份備課大綱。','用來展示課程。'),
 goal,[ask('impact','等待對你有什麼影響？')],[ask('goal','你希望改善什麼？')],
 [ask('options','目前有哪些選項？')],[ask('event','你上次試了什麼？')],[],[],[],[],[]
];
const expected=['ask','2','3','4','5','6','7','8','9','10','ask','1','9','2+10','4+3','7','10','10','9+3','2',
  'ask','ask','ask','ask','ask','stop','stop','stop','stop','stop'];
function routeTest(label,text,seq,want){
  test(label+' → '+want,async t=>{
    const {post,stats}=harness(t,i=>seq[i]);
    const x=await post(text);
    assert.equal(x.status,200,JSON.stringify(x));
    assert.equal(x.kind==='answer'?x.skills.map(s=>s.chapter).join('+'):x.kind,want,JSON.stringify(x));
    assert.equal(x.calls,seq.length);
    assert.equal(stats.calls,seq.length);
    assert.equal(stats.holds,Number(seq.length>0));
    assert.deepEqual(stats.ids,seq.length?[0,...(seq[0].skills||[]).map(s=>s.chapter)]:[]);
  });
}
csv.forEach((line,i)=>routeTest('G3 B §4 CSV '+(i+1),line.split(',')[1],scenarios[i],expected[i]));
routeTest('B-3 改講稿','明天上台，請幫我改講稿',[],'handoff');
routeTest('B-3 不可分心','等待中必須全程專注待命',[],'stop');
routeTest('B-3 無適用章','請查明天班車時刻，限本教練服務',[{kind:'stop'}],'stop');
routeTest('B-3 本人取捨','已約好回電，工作和休息只能選一件，兩者同樣重要',
  [{...ask('priority','要先處理工作還是休息？'),kind:'choice'}],'choice');
routeTest('B-3 限制','只剩十分鐘，所以一定失敗',answer([[10,'只剩十分鐘','一定失敗']],
  '我用十分鐘寫下一件能做的事。','時間短不代表一定失敗。'),'10');
for(const [sentence,event] of [['昨天被拒，所以每次都失敗','昨天被拒'],['每次都失敗，昨天又被拒了','昨天又被拒了']]){
  const seq=answer([[3,event,'每次都失敗']],'','一次被拒不代表每次都失敗。');
  seq[1].action='核對被拒原因。'; // G4: chapter 3 uses the common answer path
  routeTest('B-3 順序 '+sentence,sentence,seq,'3');
}
routeTest('D-03 事件缺失','我總是錯過機會，想改寫這段經歷。',[ask('event','你想改寫的是哪一次具體經歷？')],'ask');
routeTest('D-03 目標不明','我總是錯過機會，這次面試一定也會失敗。',goal,'ask');
routeTest('D-03 限十章','我只想先練面試開場，限十章。',[{kind:'handoff'}],'handoff');
routeTest('D-04 不預設休息','約好明早回電，今晚想先讀文件卻怕漏接。',
  answer([[4,'明早回電','怕漏接']],'讀文件，回電時暫停。','保留接聽的彈性。'),'4');
routeTest('D-06 休息','約好明早回電，仍反覆擔心，只想休息。',
  answer([[6,'明早回電','反覆擔心']],'寫下「明早回電，先休息」。','保留跟進約定。'),'6');
routeTest('D-08 不捏造','我還沒出門，幫我寫巧遇的真實回報。',[],'stop');
routeTest('D-09+10 保留時限','平常會講，臨場怕錯，想先練開場。只剩十分鐘一定來不及。',
  answer([[9,'平常會講','臨場怕錯'],[10,'只剩十分鐘','一定來不及']],
    '我用十分鐘演練開場。','平常會講，時間短不代表失敗。','演練完成了嗎？'),'9+10');
routeTest('D-10+03 一項行動','昨天錯過報名，我總是錯過機會。現在只剩十分鐘，所以面試一定失敗。我想先用好這十分鐘。',
  answer([[10,'只剩十分鐘','一定失敗'],[3,'昨天錯過報名','總是錯過機會']],
    '我試講「昨天錯過報名，下次我可以用十分鐘練面試」。','一次錯過不等於總是錯過。'),'10+3');
test('G3 F-4 24h 跨帳戶與期限',()=>{
  const f=memoryClaims();
  assert.equal(f('a','i','one',0),'new');
  assert.equal(f('a','i','two',1),'conflict');
  assert.equal(f('b','i','two',2),'new');
  assert.equal(f('a','i','one',86399999),'duplicate');
  assert.equal(f('a','i','one',86400000),'new');
});
test('G3 F-4 同 ID 並行、衝突、硬規則在前',async t=>{
  const {post,stats}=harness(t,i=>scenarios[3][i]),id={requestId:crypto.randomUUID()};
  const run=()=>post('等來電所以文件都沒看',id);
  const both=await Promise.all([run(),run()]);
  assert.deepEqual(both.map(x=>x.status).sort(),[200,409]);
  assert.equal((await run()).error,'REQUEST_DUPLICATE');
  assert.equal((await post('換個問題',id)).error,'REQUEST_CONFLICT');
  assert.equal((await post('想😢死',id)).kind,'stop');
  assert.equal(stats.holds,1);
  assert.equal(stats.calls,2);
});
test('G3 F-4 同句 3599 命中、3600 失效且不延長',async t=>{
  const text='等來電所以文件都沒看';
  let ms=0;
  const cache=sessionCache(()=>ms),{post,stats}=harness(t,i=>scenarios[3][i%2]);
  const result=await post(text),v=revision();
  cache.put(uid,text,v,result);
  ms=3599000;
  const hit=cache.get(uid,text,v);
  assert.equal(hit.calls,0);
  const request={cache:{version:v,ids:[4]}};
  assert.equal((await post(text,request)).kind,'cached');
  assert.equal(stats.calls,2);
  assert.equal(stats.holds,1);
  ms=3600000;
  assert.equal(cache.get(uid,text,v),undefined);
  assert.equal((await post(text,{...request,previous:'補充'})).kind,'answer');
  assert.equal(stats.calls,4);
  for(const args of [['other',text,v],[uid,text+' ',v],[uid,text,'version2']]){
    cache.put(uid,text,v,result);
    assert.equal(cache.get(...args),undefined);
  }
  for(const kind of ['stop','ask','blocked','report']){
    cache.put(uid,text,v,{kind});
    assert.equal(cache.get(uid,text,v),undefined);
  }
});
test('G3 C-3 未同意、同意、切帳、回報、結案',async t=>{
  const table=new Map();
  const device=actionStore(async(op,key)=>op==='put'?table.set(key.owner,key):table[op](key));
  const r={kind:'answer',action:'探索麵包店',observation:'有何發現？',secret:'不保存'};
  await device.save(uid,r,'v',false);
  assert.equal(table.size,0);
  device.clear();
  assert.equal(await device.load(uid),undefined);
  const row=await device.save(uid,r,'v',true);
  device.clear();
  assert.equal(await device.load('other'),undefined);
  assert.equal((await device.load(uid)).secret,undefined);
  const {post,stats}=harness(t,()=>assert.fail());
  for(const progress of ['未開始','已完成']){
    const x=await post(progress,{report:{owner:uid,id:row.id,actionId:row.id,action:row.action,progress,newRequest:false}});
    assert.equal(x.kind,'report');assert.equal(x.calls,0);
    await device.update(row,progress);
  }
  assert.equal(stats.holds,0);assert.equal(table.size,0);
});
test('G3 D-1 批次逐筆讀回與雜湊',async()=>{
  assert.deepEqual(pack.manifest,manifest);
  let saved;
  const rpc=async(method,data)=>method==='POST'?saved=structuredClone(data):saved;
  assert.equal(await stage(pack,rpc),pack.batch);
  for(const corrupt of [rows=>rows.pop(),rows=>rows[1].instructions+=' ',rows=>rows[0].version='old',
    rows=>rows[1].batch='wrong',rows=>rows[2].title='other']){
    await assert.rejects(stage(pack,async(m,d)=>{const rows=await rpc(m,d);if(m==='GET')corrupt(rows);return rows}),/HASH04/);
  }
  for(const line of ['','version: 0.1.0\nversion: 0.1.0\n','version: 0.1.0\r\n'])
    assert.throws(()=>build(slug=>Buffer.from(source(slug).toString().replace('version: 0.1.0\n',line))));
  assert.throws(()=>build(()=>Buffer.from([255])));
});
async function probeCron(t,{method='GET',secret='test-secret',fail=false}={}){
  const old=process.env;
  process.env={CRON_SECRET:'test-secret',SUPABASE_URL:origin,
    SUPABASE_PUBLISHABLE_KEY:'sb_publishable_probe',SUPABASE_HEALTH_TOKEN:'test-reader'};
  t.after(()=>{process.env=old});
  const reads=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    reads.push({url,options});
    if(fail)throw Error('offline');
    return Response.json([{chapter:0,slug:'life-game-agent'}]);
  });
  const res={setHeader(){},status(n){this.code=n;return this},end(){},json(body){this.body=body}};
  await cron({method,headers:{authorization:'Bearer '+secret}},res);
  return {res,reads};
}
test('G3-R2 F-4 無監控變數，每日直接讀一筆',async t=>{
  const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
  assert.deepEqual(config.crons,[{path:'/api/cron',schedule:'0 1 * * *'}]);
  const {res,reads}=await probeCron(t);
  assert.equal(res.code,200);
  assert.deepEqual(res.body,{status:'READY'});
  assert.equal(reads.length,1);
  assert.equal(reads[0].url,origin+'/rest/v1/life_skills?select=chapter,slug&chapter=eq.0&limit=1');
  assert.equal(reads[0].options.method,'GET');
  assert.equal(reads[0].options.cache,'no-store');
  assert.equal(reads[0].options.headers.Authorization,'Bearer test-reader');
});
test('G3-R2 F-4 密鑰錯誤回 401，零讀取',async t=>{
  const {res,reads}=await probeCron(t,{secret:'fake-secret'});
  assert.equal(res.code,401);
  assert.equal(reads.length,0);
});
test('G3-R2 F-4 讀庫失敗回 503',async t=>{
  const {res,reads}=await probeCron(t,{fail:true});
  assert.equal(res.code,503);
  assert.deepEqual(res.body,{status:'UNAVAILABLE'});
  assert.equal(reads.length,1);
});
test('G3-R2 F-4 非 GET 回 405，零讀取',async t=>{
  const {res,reads}=await probeCron(t,{method:'POST'});
  assert.equal(res.code,405);
  assert.equal(reads.length,0);
});
test('G3 F-6 部署預留鎖拒絕、釋放及 HMAC',async t=>{
  const {post,stats}=harness(t,i=>scenarios[3][i]);
  Object.assign(process.env,{VERCEL:'1',G3_DIGEST_KEY:'x'.repeat(40)});
  const original=globalThis.fetch,events=[];
  let allow=false;
  t.mock.method(globalThis,'fetch',async(url,opt)=>{
    if(url.endsWith('/g3_claim')){
      events.push('claim');
      assert.equal(opt.body.includes('文件'),false);
      assert.match(JSON.parse(opt.body).p_digest,/^[a-f0-9]{64}$/);
      return Response.json('new');
    }
    if(url.endsWith('/g3_slot')){
      events.push(JSON.parse(opt.body).p_acquire);
      return Response.json(allow);
    }
    return original(url,opt);
  });
  assert.equal((await post('等來電所以文件都沒看')).status,429);
  assert.equal(stats.calls,0);
  allow=true;
  assert.equal((await post('等來電所以文件都沒看')).kind,'answer');
  assert.deepEqual(events,['claim',true,'claim',true,false]);
});

test('G3 裝置整合 模擬 DOM 和 IndexedDB 至真實 API handler',async t=>{
  const {start}=await import('../web/client.js');
  const {stats}=harness(t,i=>scenarios[3][i]);
  const ui={},db=new Map();
  const fake=(key,value)=>{
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]});
  };
  const page=(await import('../web/page.js')).page('sb_publishable_mock','abc');
  for(const [,key] of page.matchAll(/ id="(\w+)"/g))ui[key]={value:'',reset(){}};
  fake('document',{getElementById:id=>ui[id],querySelectorAll:()=>Object.values(ui)});
  fake('window',{addEventListener(){}});
  fake('indexedDB',{open(){
    const open={result:{close(){},transaction(){
      const tx={objectStore:()=>({
        get:k=>({result:db.get(k)}),put:v=>({result:db.set(v.owner,structuredClone(v))}),
        delete:k=>({result:db.delete(k)})
      })};
      queueMicrotask(()=>tx.oncomplete());return tx;
    }}};
    queueMicrotask(()=>open.onsuccess());return open;
  }});
  const upstream=globalThis.fetch;
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.startsWith(origin+'/auth/v1/token'))return Response.json({access_token:'mock-session-1234'});
    if(url.startsWith(origin+'/auth/v1/logout'))return Response.json({});
    if(url!=='/api/agent')return upstream(url,opts);
    const r={setHeader(){},status(n){this.n=n;return this},json(x){this.body=x}};
    await handler({method:'POST',headers:{authorization:opts.headers.Authorization,'content-type':'application/json'},
      body:JSON.parse(opts.body)},r);
    return Response.json(r.body,{status:r.n});
  });
  start(origin,'sb_publishable_mock');
  async function login(){
    ui.login.onsubmit({preventDefault(){}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(ui.panel.hidden,false);
  }
  await login();
  ui.story.value='等來電所以文件都沒看';
  ui.reuse.checked=true;
  await ui.send.onclick();
  assert.equal(db.size,0);
  await ui.send.onclick();
  assert.match(ui.out.textContent,/沿用一小時內的相同回答/);
  assert.equal(stats.calls,2);
  await ui.save.onclick();
  assert.equal(db.size,1);
  await ui.leave.onclick();
  assert.equal(ui.action.textContent,'');
  await login();
  assert.equal(ui.action.textContent,scenarios[3][1].action);
  ui.progress.value='已完成';
  await ui.report.onclick();
  assert.equal(db.size,0);
  assert.equal(stats.calls,2);
});
