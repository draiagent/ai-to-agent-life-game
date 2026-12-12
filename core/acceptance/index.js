function invented(out,text){
 const details=out.match(/筆電|電腦|手機|工作|加班|下班|散步|關機|郵件|會議|主管|同事|客戶|家人|孩子|伴侶|明天|今晚|今天早上|[0-9零一兩二三四五六七八九十]+(?:分鐘|小時|天|點鐘|點半|秒)/g)||[];
 return details.some(v=>!text.includes(v));
}
// Each selected chapter contributes to a single practice. Never publish an invalid draft.
const requirements=[
 '', '把上次與這次分開，在行動中寫出一個查證未知的具體問句。',
 '提出一份能先做的小成果，交代給誰或用來做什麼，不明的需求標為假設。',
 '原文概括詞若已列在本章依據，無需重複。否則啟示中逐字引用。行動必須用「」直接示範「一件有依據的具體事實，下次我可以做的事」，不可只要求改寫。',
 '確認通知與安全條件，建議一件收到消息即可暫停的小事。',
 '擬出「我…」的具體請求，明說可以拒絕，不要求真的發送。',
 '行動中寫出「既有跟進時間與事項，現在如何休息」，照抄原定時間。只驗收寫下約定，不要求情緒消失。',
 '用「我希望…」等私下自述表達期待並保留界線，不要求聯絡。',
 '提出低成本可隨時停的小試驗，追問可觀察的結果。',
 '用已證實的能力作提醒，從熟悉動作開始演練，驗收當下練習，不問未來表現。',
 '區分已知限制與推論，行動用第一人稱我，明說可做的小事。若有可用時間，逐字保留在行動中。'
];
function contextIssue(out,text){
 const who=out.match(/父母|爸媽|爸爸|媽媽|兒子|女兒|先生|太太|丈夫|妻子|男友|女友|朋友|老師|老闆|經理|同學|員工|夥伴|顧客|主管|同事|客戶|家人|孩子|伴侶/g)||[];
 if(who.some(p=>!text.includes(p)))return 'PERSON';
 if(/忽略了其他事實|你曾經成功|你以前成功|你過去成功/.test(out)&&!text.includes('成功'))return 'ASSUMPTION';
 const acts='上台|登台|演講|簡報|會面|再談|面試|考試|比賽|開會|提案';
 for(const m of text.matchAll(new RegExp('(昨天|今天|明天|後天|今晚|明晚|昨晚)(上午|下午|早上|晚上)?[^，。！？；\\n]{0,18}?('+acts+')','g'))){
   const [_,day,period,event]=m;
   const name=/上台|登台|演講/.test(event)?'上台|登台|演講':event;
   for(const v of out.matchAll(new RegExp('(昨天|今天|明天|後天|今晚|明晚|昨晚)(上午|下午|早上|晚上)?([^，。！？；\\n]{0,14}?)(?:'+name+')','g'))){
     if(/練|準備|寫|想|提醒|記下|擬|模擬|安排|為了|回顧/.test(v[3]))continue;
     const base=d=>({今晚:'今天',明晚:'明天',昨晚:'昨天'}[d]||d);
     if(base(day)!==base(v[1])||(period&&v[2]&&period!==v[2]))return 'TIME';
   }
 }
 if(/明天|後天/.test(text)&&/今天(?:要|在|的|是否|有|已經|已|順利|成功|能否|第一次|正式|會){0,4}(?:上台|演講|登台)/.test(out)&&!/今天.{0,6}(上台|演講|登台)/.test(text))return 'TIME';
 return '';
}
function allowance(text){
 const m=text.match(/(?:只剩下?|剩餘|還有|只有|僅有|可以用|可用)(?:了|約)?\s*([零一二兩三四五六七八九十百0-9半]+(?:分鐘|小時|秒))/);
 return m?.[1]||'';
}
function generalizations(text){
 return text.match(/每一次|每次|永遠|從來|總是|老是|一直都|全都|所有|再也|根本|都不|都會/g)||[];
}
function checkPractice(ids,text,x,quotes=[]){
 const {action:a,observation:q,insight:i}=x;
 const out=[i,a,q].join(' '),body=i+' '+a;
 const duration=allowance(text);
 if(/待回報|待驗收|已完成任務|請回報如下/.test(out))return 'LABEL';
 if(duration&&!a.includes(duration))return 'LIMIT';
 for(const n of ids){
  const v=n===ids[0]?a:body;
  switch(n){
   case 1:if(!/[？?]/.test(v)||!/上次|過去|之前|以前|當時|曾經|那次/.test(body))return 'S1_CHECK';break;
   case 2:if(!/稿|樣|清單|範例|草圖|一頁|一份|大綱|試作|簡介|提案|作品/.test(v)||!/給|讓|提供|用來|用於|供|以便|協助|幫助|展示|方便/.test(body))return 'S2_SAMPLE';break;
   case 3:{
     const words=generalizations(text);
     // The UI already renders both server-verified source excerpts for this chapter.
     const evidence=(quotes[ids.indexOf(3)]||'').split('」與「').filter(e=>e&&text.includes(e));
     if(words.length&&!words.some(w=>body.includes(w)||evidence.some(e=>e.includes(w))))return 'S3_QUOTE';
     if(!/[「『“"][^」』”"\n]{3,}(?:下次|下一次|接下來|之後|往後|現在我|這次我|我可以)[^」』”"\n]{2,}[」』”"]/.test(v))return 'S3_REWRITE';
     break;
   }
   case 4:if(!/暫停|停下|中斷|停手|放下/.test(v)||!/通知|消息|回覆|回電|來電|電話/.test(body))return 'S4_PAUSE';break;
   case 5:if(!/我/.test(v)||!/拒絕|不方便|不願意|不想|不勉強|不答應|你決定|你選擇|不也沒關係/.test(v)||!/[？?]/.test(v))return 'S5_CHOICE';break;
   case 6:{
     const when=(quotes[ids.indexOf(6)]||text).split("」與「")[0].match(/(?:明天|後天|下週[一二三四五六日天]|星期[一二三四五六日天])(?:早上|上午|中午|下午|晚上)?/);
     if((when&&!v.includes(when[0]))||!/休息|睡|歇|放鬆|暫停/.test(v)||!/寫|記下|記錄/.test(v))return 'S6_PLAN';
     if(/成功放下|不再擔心|睡著了嗎/.test(q))return 'S6_RESULT';
     break;
   }
   case 7:if(!/我(?:也|其實|很)?(?:想|希望|期待|需要|盼望|渴望)/.test(v)||!/私下|給自己|對自己|心裡|不必|不需|不寄|不傳|不送|界線/.test(body))return 'S7_BOUNDARY';break;
   case 8:if(!/試|探索|查|體驗/.test(v)||!/停止|停下|隨時停|可停|隨時結束|中止|隨時放下|隨時退出/.test(body)||!q)return 'S8_TRIAL';break;
   case 9:if(!/平常|平時|熟悉|練過|曾經|已經|原本|過去|能夠|會做|流暢|做過/.test(body)||!q)return 'S9_ABILITY';break;
   case 10:if(!/我/.test(a)||!/不等於|不代表|未必|不一定|未證實|尚未|還沒|不是|並非|不能|不意味|無法證明|推論|推測|猜測|預測|不足以|不表示|不必然/.test(body))return 'S10_FACT';break;
  }
 }
 if(ids.includes(9)&&ids.includes(10)&&!/演練|試講|講一|說一|練|試說|念一|唸一|試做|試跑|模擬|做一次/.test(a))return 'INTEGRATE';
 if(q){
   const observable=['寫','記下','改寫','練','試講','講','唸','念','朗讀','說','完成','試做','確認','列出','做到','觀察','發現','看到','注意到','結果','聽到','做了','做完','停下','收到','擬','試過'];
   if(!observable.some(w=>q.includes(w)))return 'OBS_ACTION';
   if(/寫下|改寫|記下/.test(a)&&!/寫|記|改|完成|那句|這句|這段/.test(q))return 'OBS_MATCH';
   if(/演練|練習|試講/.test(a)&&!/練|講|說|唸|念|完成|做到|做完/.test(q))return 'OBS_MATCH';
 }
 return '';
}

export function reject(x,ids,text,quotes){
    const {insight,action,observation,anchor}=x;
    if(x.kind!=='answer'||![insight,action,observation].every(t=>typeof t==='string')||!insight.trim()||!action.trim())return 'FORMAT';
    const out=[insight,action,observation].join(' ');
    if(out.length>302||/保證成功|一定成功|必定成功|一定會成功|https?:\/\//.test(out))return 'CONTENT';
    const mismatch=contextIssue(out,text);if(mismatch)return mismatch;
    if(invented(out,text))return 'UNSUPPORTED_DETAIL';
    if(/\n|第一步|第二步|接著再|然後再|[12][、.]/.test(action))return 'MULTIPLE_ACTIONS';
    if((observation||ids.some(i=>i===8||i===9))&&!/^[^？?\n]{1,80}[？?]$/.test(observation))return 'OBSERVATION';
    if(typeof anchor!=='string'||anchor.trim().length<2||anchor.length>24||!text.includes(anchor))return 'ANCHOR';
    const terms=text.match(/[\p{L}\d]{2,}/gu)||[];
    const overlap=terms.some(t=>Array.from(t.slice(1)).some((_,i)=>{
      const part=t.slice(i,i+2);
      return !/^(自己|現在|明天|今天|這個|已經|可以|一個|還是|就是|因為|所以|不要|一次|感覺|還有|對方)$/.test(part)&&action.includes(part);
    }));
    if(!overlap)return 'ACTION_LINK';
    if(!/草圖|製作|起草|撰|試講|試說|試跑|寫|記下|列|說|講|唸|讀|朗誦|練|試做|擬|畫|圈|標出|改成|改為|整理|完成|做出|製作|問|核對|確認|查詢|錄|打開|填|選出|挑出|傳達|回顧|排出|描述|複述|念|背誦|草擬/.test(action))return 'ABSTRACT';
    return checkPractice(ids,text,x,quotes);
  }

export {requirements, invented, contextIssue, allowance, generalizations};
