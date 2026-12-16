const criteria=[
'','反覆出現的舊場景／預期同一結局重演','具體目標／等邀請才準備','具體經歷／概括成永遠如此',
'等待消息／手邊的事因此停擺','擔心對方／替對方決定','已有明確時間與跟進事項／仍擔心後果',
'付出未獲回應／因此不滿','突然冒出的念頭／想探索','平常會做的證據／臨場緊張怕錯','具體限制／推斷必敗'];
// G4: chapter fit is the model's semantic judgment. Only structure is checked here.
function supported(n,a,b){return !!a&&!!b&&a!==b}

// G4.3: chapters whose start condition has two parts. When the second part is
// missing from the whole input, ask one question instead of forcing the chapter.
// Once the user has added a 補充, trust the model to avoid an endless loop.
export const conditions={
  1:[/又|再|重演|一樣|也會|還會|重蹈|恐怕|肯定|一定|(?:怕|擔心).{0,12}(?:這次|明天|下次|以後|之後)/u,'你擔心這次也會出現跟上次一樣的結果嗎？'],
  6:[/約好|約了|已約|預約|排定|排好|安排好|已安排|定好|訂好|已經跟.{0,8}說好/u,'下一步已經約好時間或安排好了嗎？'],
  9:[/緊張|怕|擔心|發抖|焦慮|空白|怯場|慌|不安/u,'這件事讓你在當下感到緊張嗎？']
};
function conditionMet(n,text){
  return !conditions[n]||/補充[：:]/u.test(text)||conditions[n][0].test(text);
}

import {errorRecord} from './errors.js';
import {invented,contextIssue} from './acceptance/index.js';
import {checkBoundary} from './boundary.js';
export {criteria};

// The model supplies roles. Reject the entire plan instead of silently promoting a helper.
const squash=v=>v.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'');
function locate(text,value){
  const start=text.indexOf(value);
  if(start>=0)return {start,end:start+value.length,value};
  const key=squash(value);
  if(key.length<2)return null;
  const map=[];let flat='';
  for(let i=0;i<text.length;i++){const c=squash(text[i]);if(c){flat+=c;for(const _ of c)map.push(i)}}
  const at=flat.indexOf(key);
  if(at<0)return null;
  const s0=map[at],e0=map[at+key.length-1]+1;
  return {start:s0,end:e0,value:text.slice(s0,e0)};
}

export function candidates(skills,text){
  if(!Array.isArray(skills)||!skills.length||skills.length>10)return null;
  const seen=new Set(), spans=[], result=[];
  for(const item of skills){
    const {chapter:n,quote:a,second:b,limit='',effect,role}=item||{};
    if(!Number.isInteger(n)||n<1||n>10||seen.has(n))return null;
    seen.add(n);
    // Legacy single-chapter responses have one unambiguous model selection.
    const single=skills.length===1&&role===undefined;
    const r=single?'main':role;
    if(!['main','aux','exclude'].includes(r)||typeof limit!=='string')return null;
    if(!single&&(typeof effect!=='string'||!effect.trim()))return null;
    const evidence=[];
    for(const value of r==='exclude'?[a]:[a,b]){
      if(typeof value!=='string'||value.trim().length<2||value.length>80)return null;
      // G4: tolerate spacing and punctuation differences; show only text found in the source.
      const found=locate(text,value);
      if(!found)return null;
      evidence.push(found);
    }
    if(r!=='exclude'&&!supported(n,a,b))return null;
    result.push({chapter:n,role:r,evidence,condition:criteria[n],limit,effect:single?criteria[n]:effect});
  }
  if(result.filter(x=>x.role==='main').length!==1)return null;
  const main=result.find(x=>x.role==='main');
  if(!conditionMet(main.chapter,text))return {ask:conditions[main.chapter][1]};
  const kept=result.filter(x=>x.role!=='aux'||conditionMet(x.chapter,text));
  return ['main','aux','exclude'].flatMap(role=>kept.filter(x=>x.role===role));
}

const fields={
  recurrence:[/一再|反覆|重演/,/一再|反覆|每次|重演/],
  impact:[/影響|耽誤/,/因此|所以|停擺|耽誤|不敢|沒看/],
  options:[/選項|選擇有哪些/,/選項是|還是|或是/],
  event:[/哪一次|具體經歷|試了什麼/,/昨天|上次曾|試了[^但卻，。]{2,}/],
  time:[/何時|什麼時候|哪天|幾點|時間|多久|哪一天/,/明早|明晚|明天|後天|今天|今晚|今早|週.|星期.|禮拜.|[一二三四五六七八九十零兩0-9]+(?:點|月|日|號|分鐘|小時)|\d+:\d+|上午|下午|中午/],
  priority:[/先|優先|哪一(?!次)/,/優先|先處理|我選|想先|先做|先解決/],
  target:[/誰|對象/,/同事|主管|父母|家人|客戶|朋友|老師|同學/],
  action:[/做什麼|做了什麼|哪個行動|哪件事|原行動|什麼事/,/已經|做了|原行動|回電|聯絡|寫下/],
  goal:[/目標|希望|想要|改善|想改變/,/希望|目標|想要|想改善/]
};
export function questionIssue(x,text,previous=''){
  // G4: structural checks only. Whether a question is worth asking is the model's judgment.
  const q=x.question;
  if(typeof q!=='string'||!/^[^？?\n]{1,70}[？?]$/u.test(q.trim())||checkBoundary(q)||
     /以及|並且|還有|順便/.test(q))return 'INT02';
  return null;
}

export function reportProgress(body,uid){
  const r=body.report;
  if(!r)return null;
  if(r.owner!==uid)return {kind:'stop',calls:0,...errorRecord('AUTH01'),message:'請重新選擇本人紀錄。'};
  if(typeof r.id!=='string'||!r.id||r.id!==r.actionId||typeof r.action!=='string'||!r.action.trim()||
     !['未開始','進行中','已完成'].includes(r.progress))
    return {kind:'stop',calls:0,...errorRecord('ACT07'),message:'回報未匹配，請核對所選行動及進度。'};
  if(r.newRequest!==false)return null;
  if(body.text.trim()!==r.progress)return {kind:'stop',calls:0,...errorRecord('ACT07'),message:'回報和所選進度不一致，請重新核對。'};
  return {kind:'report',calls:0,message:'依你本次回報，這項行動的進度是「'+r.progress+'」。'};
}
