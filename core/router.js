const criteria=[
'','反覆出現的舊場景／預期同一結局重演','具體目標／等邀請才準備','具體經歷／概括成永遠如此',
'等待消息／手邊的事因此停擺','擔心對方／替對方決定','已有明確時間與跟進事項／仍擔心後果',
'付出未獲回應／因此不滿','突然冒出的念頭／想探索','平常會做的證據／臨場緊張怕錯','具體限制／推斷必敗'];
function supported(n,a,b){
 if(!a||!b||a.includes(b)||b.includes(a))return false;
 // Extra checks for commonly confused conditions. Uncertain cases may abstain.
 if(n===1)return (/反覆|一再|不斷/.test(a)&&/這次|本次|這回/.test(b)&&/一定|恐怕|肯定/.test(b))||/又會|再度|重演|也會|一樣|重蹈|還會|再發生|再次|又要/.test(b);
 if(n===6)return /明|週|星期|點|月|日|午|今晚|小時|分鐘|後天/.test(a)&&
 /約|談|聯絡|確認|問|跟進|處理|追蹤|回覆|回電|見面|討論|開會|寄|查/.test(a)&&! /沒有|還沒|未定/.test(a);
 if(n===9)return /緊張|怕|擔心|發抖|焦慮|腦袋空白|怯場|慌/.test(b);
 return true;
}

import {errorRecord} from './errors.js';
import {invented,contextIssue} from './acceptance/index.js';
import {checkBoundary} from './boundary.js';
export {criteria};

// The model supplies roles. Reject the entire plan instead of silently promoting a helper.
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
      const start=text.indexOf(value), end=start+value.length;
      if(start<0)return null;
      if(r!=='exclude'){
        if(spans.some(([lo,hi])=>start<hi&&end>lo))return null;
        spans.push([start,end]);
      }
      evidence.push({start,end,value});
    }
    if(r!=='exclude'&&!supported(n,a,b))return null;
    result.push({chapter:n,role:r,evidence,condition:criteria[n],limit,effect:single?criteria[n]:effect});
  }
  if(result.filter(x=>x.role==='main').length!==1)return null;
  return ['main','aux','exclude'].flatMap(role=>result.filter(x=>x.role===role));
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
  const q=x.question, key=x.kind==='choice'?'priority':x.field;
  if(typeof q!=='string'||!/^[^？?\n]{1,70}[？?]$/u.test(q)||checkBoundary(q)||
     /以及|並且|還有|順便|最想先解決哪一件事/.test(q))return 'INT02';
  const source=[previous,text].join('\n');
  const cleared=key==='time'&&/(?:更正|改為|改成)[：:， ]*(?:時間)?(?:尚未決定|未定|還沒約|還沒定|尚未安排)[。！! ]*$/.test(text);
  if(!Object.hasOwn(fields,key)||!fields[key][0].test(q)||x.missing!==true||
     (key==='priority')!==(x.kind==='choice'))return 'READ01';
  if(Object.entries(fields).some(([name,[pattern]])=>name!==key&&pattern.test(q)&&
    !(key==='priority'&&name==='goal')))return 'INT02';
  if((!cleared&&fields[key][1].test(source))||invented(q,source)||contextIssue(q,source))return 'READ01';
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
