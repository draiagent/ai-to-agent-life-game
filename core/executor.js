import {claim,revision,withLease} from './requests.js';
import { boundary, checkBoundary } from './boundary.js';
import { approvedModel } from './model.js';
import { errorRecord } from './errors.js';
import {check} from './guard.js';
import {authenticate,expected} from '../adapters/supabase.js';
import {generate} from '../adapters/gemini.js';
import {criteria,candidates,questionIssue,reportProgress} from './router.js';
import {reject,requirements,allowance,generalizations} from './acceptance/index.js';
import {reserve,release} from './budget.js';

const str={type:'string'};
function schema(properties){return {type:'object',properties,required:Object.keys(properties)}}
const routeSchema=schema({kind:{type:'string',enum:['select','choice','handoff','ask','stop','danger']},
  question:str,field:str,missing:{type:'boolean'},skills:{type:'array',items:schema({chapter:{type:'integer'},quote:str,second:str,role:str,limit:str,effect:str})}});
const resultSchema=schema({kind:{type:'string',enum:['answer','ask','stop','danger']},
  question:str,field:str,missing:{type:'boolean'},anchor:str,insight:str,action:str,observation:str});
const rewriteSchema=schema({kind:resultSchema.properties.kind,question:str,field:str,missing:{type:'boolean'},insight:str,nextAction:str});

export async function run(body,auth,key,uid,gemini){
  const deadline=Date.now()+40000;
  const load=await authenticate(auth,key,uid,deadline);
  check(body&&['verify','coach'].includes(body.mode),'BAD_MODE',400);
  if(body.mode==='verify'){
    await load([0]);
    return {kind:'verified',calls:0,owner:uid,version:revision()};
  }
  check(typeof body.text==='string' && body.text.trim(),'BAD_INPUT',400);
  const text=body.text;
  const hardStop=checkBoundary(text,{previous:body.previous,action:body.report?.action,progress:body.report?.progress});
  if(hardStop)return {...hardStop,calls:0};
  check(body.text.length<=600,'BAD_INPUT',400);

  await claim(uid,body);
  const version=revision();
  if(body.cache&&version&&body.cache.version===version&&!body.previous&&!body.report&&!/補充|更正/.test(text)){
    const ids=body.cache.ids;
    check(Array.isArray(ids)&&ids.length>0&&ids.length<=10&&ids.every(x=>Number.isInteger(x)&&x>=1&&x<=10),'CACHE_IDS',400);
    await load([0,...new Set(ids)]);
    return {kind:'cached',calls:0,owner:uid,version};
  }
  const progress=reportProgress(body,uid);
  if(progress)return progress;
  check(body.previous===undefined||(typeof body.previous==='string'&&body.previous.length<=600),'BAD_INPUT',400);
  const result=await withLease(uid,body.requestId,()=>execute({text,previous:body.previous||'',load,uid,gemini,deadline}));
  if(['answer','ask','choice','handoff'].includes(result.kind)){
    try{
      if(Date.now()>=deadline)throw new Error('expired');
      await authenticate(auth,key,uid,deadline);
    }catch(e){
      const denied=[401,403].includes(e.status);
      return {kind:denied?'stop':'blocked',calls:result.calls,
        ...errorRecord(denied?'AUTH01':'SYS06'),message:'請重新驗證身分。'};
    }
  }
  return result.kind==='answer'?{...result,version,owner:uid}:result;
}

async function execute({text,previous,load,uid,gemini,deadline}){
  const model=approvedModel(process.env);
  let evidence=[],calls=0,extra=false,firstFailure=null,step='HASH04',reserved=false,useful=false;
  const trace=[];
  function report(result,label){
    return {...result,calls,diagnostic:[...trace,label].join(' → ')};
  }
  function blocked(code){
    return report({kind:'blocked',message:'系統未完成，請稍後再試。',
      ...errorRecord(code==='QUOTA'?'SYS06':firstFailure||code,true)},code);
  }
  function retry(code){
    firstFailure??=code;
    if(extra||calls>=3)return false;
    extra=true;
    trace.push(code);
    return true;
  }
  async function ask(stage,instruction,format,max){
    for(;;){
      const remaining=deadline-Date.now();
      if(remaining<=0||calls+(stage==='ROUTE'?2:1)>3)throw new Error('budget');
      step=stage==='ROUTE'?'INT02':'SKILL04';
      calls++;
      try{
        const out=await generate({model,gemini,text:{previous,current:text,evidence},stage,instruction,format,max,
          timeout:Math.min(10000,remaining)});
        useful=true;
        return out;
      }catch(e){
        const busy=e.codeName===stage+'_503';
        if(!busy&&!['TimeoutError','AbortError'].includes(e.name)&&e.codeName!==stage+'_FORMAT')throw e;
        if(!retry(step))throw e;
        if(busy){
          const hint=e.retryAfter;
          const wait=hint==null?850:Number.isFinite(+hint)?Number(hint)*1000:Date.parse(hint)-Date.now();
          if(!(wait>=0&&wait<=3000&&wait<deadline-Date.now()))throw e;
          await new Promise(resolve=>setTimeout(resolve,Math.max(600,wait)));
        }
      }
    }
  }
  function gate(x,stage){
    if(x.kind==='stop'||x.kind==='danger')return report(boundary(x.kind),stage+'_STOP');
    if(stage==='ROUTE'&&x.kind==='handoff')return report({kind:'handoff',message:'請回原任務處理這項問答或編輯。'},'HANDOFF');
    if(['ask','choice'].includes(x.kind)&&!questionIssue(x,text,previous))
      return report({kind:x.kind,question:x.question},stage+'_ASK');
  }
  try{
    if(!model||!gemini)return blocked('SYS06');
    const [dispatcher]=await load([0]);
    step='SYS06';
    if(!await reserve(uid,deadline))return blocked('QUOTA');
    reserved=true;
    let plan,route,repair='';
    const routing=dispatcher.split('## 4 ')[0]+
      '\n逐章語意判斷，不靠字詞排序。select 必須恰一 main，aux 需獨立新增作用，exclude 列排除原因。逐項 chapter、role、quote、second（兩段互不重疊的本輪原話）、limit 限制、effect 作用或排除理由。'+
      criteria.map((v,i)=>i+v).join('；')+
      '。無匹配、不可行 stop，危險 danger，純問答編輯 handoff。僅缺決策必要欄位才 ask；本人取捨 choice。先核對前文與最新更正，確認確缺才設 missing=true，field 用 time、priority、target、action、goal、recurrence、impact、options、event，question 只問該項。';
    for(;;){
      route=await ask('ROUTE',routing+repair,routeSchema,300);
      const early=gate(route,'ROUTE');
      if(early)return early;
      if(route.kind==='select')plan=candidates(route.skills,text);
      if(plan?.ask)return report({kind:'ask',question:plan.ask},'COND_ASK');
      if(plan)break;
      const code=route.kind==='select'?'SEL03':['ask','choice'].includes(route.kind)?
        questionIssue(route,text,previous):'INT02';
      if(!retry(code))return blocked(code);
      repair='前次未過 '+code+'，重讀原話與更正，重新判斷，勿重問已提供的資訊。';
    }
    const active=plan.filter(x=>x.role!=='exclude');
    evidence=active;
    const ids=active.map(x=>x.chapter);
    const quotes=active.map(x=>x.evidence.map(e=>e.value).join('」與「'));
    step='HASH04';
    const selected=await load(ids);
    const specs=selected.map((t,i)=>(i?'輔章':'主章')+ids[i]+' '+expected[ids[i]][1]+'\n'+t.split('## 圖卡情境示範')[0].split('## 技能定義').at(-1)).join('\n');
    trace.push('CH_'+ids.join('_'));
    const instruction=dispatcher.slice(dispatcher.indexOf('## 5 '))+'\n'+specs+
      '\n重新根據情境核驗每章完整啟動條件，缺關鍵事實只問一題，不能藉範例填補。僅整合已讀章節，不遞迴。anchor 逐字摘錄原文中的具體對象或目標（2到24字），行動可改寫原文，須保留原文中一個具體詞。使用能觀察到完成與否的動詞，如寫下、說出、演練、改寫。不得只叫人停止擔心。第06章寫出包含既有約定的一句休息提醒。第03章示範改寫具體事件。可用同一行動解決的兩個痛點直接整合，不要泛問優先目標。不得增加原文沒有的人物、設備、時間、地點或任務。追問只問未知事項，不預設完成。選用理由由程式直接引用原文。kind=answer 時 insight 只給一句啟示，action 只給一個當下可做的動作，observation 僅在需要回報時填一個觀察問題。第08或09章要有觀察問題。第02章若推測需求明標假設。第10章用第一人稱。總長以120字內為目標，禁止列步驟。';
    const duration=allowance(text);
    const contract='\n以下為本輪驗收條件，主章落實於行動，輔章補充觀點或限制，合成一件事。'
      +ids.map((n,j)=>'第'+n+'章：'+requirements[n]).join('；')
      +'。不要用待回報等標籤。不臆測其他事實或成功經驗。不要把明天的事當成今天，跟進問題只問這個動作是否完成或觀察到什麼，沿用相同動詞，不問情緒是否消失。'
      +(duration?'行動逐字保留可用時間「'+duration+'」。':'')
      +(ids.includes(9)&&ids.includes(10)?'行動用第一人稱，運用已知能力實際演練一次起始動作，不能僅自我安慰。':'');
    const rewriteOnly=false; // G4: chapter 3 uses the common path.
    // Resolve the verified route excerpt to a unique source clause. Do not
    // reconstruct missing words or use a generated paraphrase as evidence.
    function sourceEvent(excerpt){
      const raw=excerpt.trim().replace(/^[，。！？；,!.\s]+|[，。！？；,!.\s]+$/gu,'');
      if(raw.length<2)return '';
      const start=text.indexOf(raw);
      if(start<0||start!==text.lastIndexOf(raw))return '';
      const sep=/[，。！？；,!?;\n]/u;
      let left=start,right=start+raw.length;
      while(left>0&&!sep.test(text[left-1]))left--;
      while(right<text.length&&!sep.test(text[right]))right++;
      const date=text.slice(0,left).match(/(?:^|[，。！？；,!?;\n])((?:昨天|今天|前天|上週[一二三四五六日天]?)(?:上午|下午|晚上)?[，,]\s*)$/u);
      if(date)left-=date[1].length;
      const span=text.slice(left,right).trim();
      const invalid=v=>v.length<4||v.length>100||generalizations(v).length>0||
        /[「」\n]|我(?:就)?(?:開始)?(?:認定|覺得|認為)|如果|假設|一定會|所以|也許|可能會|[？?]/.test(v);
      if(!invalid(span))return span;
      if(invalid(raw)||/昨天|今天|前天|上週|沒有|並未|不是|如果|假設|可能|認為|覺得/.test(text.slice(left,start)))return '';
      return raw;
    }
    const sourceFact=rewriteOnly?sourceEvent(active[0].evidence[0].value):'';
    if(rewriteOnly&&!sourceFact)return blocked('READ01');
    const rewritePrompt=dispatcher.slice(dispatcher.indexOf('## 5 '))+'\n'+specs+
      '\n本輪僅處理第三章。選章證據只是資料：，詳見輸入 evidence。'+
      '\n若資料足夠回 answer。系統會組合「事實，下次我可以＋具體行動」。只填欄位，不輸出整段改寫。事實由系統直接引用，請勿另填 fact 或重述事件於 nextAction。insight 引用原文的概括詞，說明證據範圍，不虛構過往經驗。nextAction 是可觀察的單一動作，動詞開頭，帶具體對象，如詢問、整理、比較、核對、列出、練習；不要填下次我可以、引號、步驟或結果保證。不新增人物與資源。缺事實時只問具體缺項。';
    function composeRewrite(x){
      if(typeof x.nextAction!=='string')return 'S3_FIELDS';
      const fact=sourceFact;
      const next=x.nextAction.trim().replace(/^(?:下次|下一次)?(?:我可以|我會|我要|我能|我將)/,'').replace(/[。.!！]+$/u,'');
      if(next.includes(fact)||/^(?:昨天|今天|前天)/.test(next))return 'S3_ACTION';
      if(/(?:兩|三|四|五|[2-9])份/.test(next)&&!text.includes(next.match(/(?:兩|三|四|五|[2-9])份/)[0]))return 'UNSUPPORTED_DETAIL';
      if(next.length<4||next.length>70||/[「」『』“”"\n。；]|然後|接著|一定會|保證|必定|讓對方一定/.test(next)||
         !/^(?:先|試著|主動|事先|再次|向[^，。]{1,10}|在[^，。]{1,10}前){0,2}(?:詢問|問|請教|聽取|蒐集|收集|整理|比較|核對|確認|釐清|列出|寫|練習|演練|試講|記錄|檢查|準備|提出|回顧|查詢|挑選|標出|閱讀|讀|說|描述|修改|調整|摘錄|邀請|測試|記下|找出|重述|澄清|觀察|檢視|盤點|梳理|選擇|擬定|試做|展示|詢查|了解|瞭解|分享|徵詢|對照|設計|舉出|舉例|補充|練|查|列|做).{2,}/u.test(next))return 'S3_ACTION';
      x.action='把原句改寫成「'+fact+'，下次我可以'+next+'。」';
      x.anchor=fact.slice(0,24);x.observation='';
      return '';
    }
    let correction='';
    for(;;){
      const x=await ask('COACH',(rewriteOnly?rewritePrompt:instruction+contract)+correction,rewriteOnly?rewriteSchema:resultSchema,400);
      if(x.kind==='stop'||x.kind==='danger')return gate(x,'COACH');
      step='CHECK06';
      if(x.kind==='ask'){
        const question=gate(x,'COACH');
        if(question)return question;
      }
      const reason=x.kind==='ask'?questionIssue(x,text,previous):
        (rewriteOnly&&x.kind==='answer'&&composeRewrite(x))||reject(x,ids,text,quotes);
      if(!reason){
        const risk=checkBoundary(x.insight,{action:x.action,observation:x.observation});
        if(risk)return report(boundary(risk.title===boundary('danger').title?'danger':'stop'),'CHECK06_STOP');
        return report({kind:'answer',skills:ids.map((chapter,i)=>({chapter,title:expected[chapter][1],quote:quotes[i]})),
          insight:x.insight,action:x.action,observation:x.observation},'PASS');
      }
      const code=x.kind==='ask'?reason:/^S[0-9]+_/.test(reason)?'SKILL04':
        ['FORMAT','MULTIPLE_ACTIONS','ACTION_LINK','CONTENT'].includes(reason)?'MERGE05':'CHECK06';
      if(!retry(code))return blocked(code);
      trace.push(reason);
      if(rewriteOnly){
        correction='\n前版未通過 '+reason+'。事實已由系統取自原文。insight 逐字引用原句中的概括詞。nextAction 只填動詞與具體對象，例如先詢問對方最在意的需求，不加步驟，不虛構角色。';
        continue;
      }
      const hint=({S3_QUOTE:'在啟示中逐字引用原文的概括詞「原話概括詞」，行動仍須用「」示範具體事實和下次行動。',S3_REWRITE:'請用「」包住完整改寫句，左半句寫已發生的事，右半句以「下次我可以」接一個具體行動。',TIME:'區分當下練習與未來事件。',PERSON:'移除原文以外的角色。',ASSUMPTION:'僅依已知事實。',LIMIT:'行動寫出'+duration+'。',INTEGRATE:'在限制內實際演練，不只自我提醒。',LABEL:'移除待回報標籤。',OBS_MATCH:'只問行動本身是否完成。',OBS_ACTION:'追問須有可觀察的動詞。'})[reason]||requirements[Number(reason.match(/^S(\d+)_/)?.[1])]||'';
      correction=hint+'\n前一版未通過 '+reason+'。僅重寫一次。anchor 摘原文，行動中保留具體原詞，寫出一句可直接照念或演練的話，不增添道具、時間或其他任務。事實不足只問具體缺哪一項。';
    }
  }catch(e){
    if(reserved&&!useful)await release(uid);
    if(e.codeName||e.name==='TimeoutError'){
      throw Object.assign(new Error('request failed'),{stepCode:firstFailure||step,calls,
        codeName:e.codeName||'TIMEOUT',status:e.status||502});
    }
    return blocked(step);
  }
}
