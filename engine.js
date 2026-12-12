import { checkBoundary } from './core/boundary.js';
export { titles, cues, ideas, samples };
const titles=['','人生是一場遊戲','富裕法則','語言的力量','不抵抗法則','因果報應法則與寬恕法則','拋下重擔','愛的法則','遵循直覺的指導','完美的自我表現','拒絕與認可'];
const cues=['','過去的畫面反覆出現，擔心這次也一樣','等機會來了才打算準備','用「永遠、從來、每次」概括經驗','等消息時，手邊的工作停了下來','出於擔心，想替別人做決定','已經約好下一步，仍然放不下','付出沒有得到期待的回應，心裡有怨','突然冒出一個想試試看的念頭','平時練過，上場時卻緊張','從眼前的限制推論一定做不到'];
const ideas=['','先找出這次仍能向對方確認的事。','先做一份小到今天就能完成的準備。','用能確認的事實，替換對未來的預言。','在能接到消息的前提下，先做一件能隨時停下的事。','說出你的關心，也把拒絕的權利留給對方。','保留跟進的責任，現在可以先休息。','你可以承認失落，也保留自己的界線。','用一次隨時能停的小嘗試，看看自己的感受。','從已練過的部分開始，緊張時也能試第一步。','限制確實存在，結果仍有待確認。'];
const samples=['','我一直想起上次被客戶嫌太貴的畫面，擔心新客戶也嫌貴。','我想教店長排班，卻一直等邀課才準備。','我今天寄錯一封信，就覺得自己總是寄錯。','我等客戶電話等到工作停擺，鈴聲開著，可以隨時停筆。','我擔心女兒選錯工作，硬要她去大公司。','已約好明早九點跟客戶確認報價，今晚仍怕被拒絕，想休息卻放不下。','我幫朋友搬家，他連謝謝都沒說，我心裡有怨。','我突然想試寫一首詩，不知道自己喜不喜歡。','平常我能講完開場白，一上台就緊張。','我只有五分鐘，覺得一定沒辦法準備簡報。'];
export function analyze(raw, fields = {}) {
  const blocked = checkBoundary(raw, fields);
  if (blocked) return { ...blocked, msg: blocked.message, calls: 0 };
  if (!raw.trim()) return {key:'detail', q:'你現在最想解決的一件事是什麼？'};
  return {kind:'handoff', title:'需要語意判斷', msg:'請至雲端測試入口登入，再自行提交情境。本機不會自動傳送。', calls:0};
}

// Unexported baseline retained for the G3 deletion review. No live caller.
function legacyAnalyze(raw,f={}){
 const t=raw.trim(),has=r=>r.test(t), ask=(key,q,opts)=>({key,q,opts}),stop=(title,msg)=>({title,msg});
 if(!t||/^啟動人生遊戲贏家法則/i.test(t))return ask('detail','你現在最想解決的一件事是什麼？');
 const known=has(/平時.{0,8}(?:能|會|可以|練|很熟)|平常.{0,8}(?:能|會|可以|練|很熟)|已練過|練習過|練過很多|平時都很順/);
 const time=t.match(/(?:明天|明早|明晚|後天|今天|今晚|下週[一二三四五六日]?|週[一二三四五六日]|星期[一二三四五六日])(?:上午|下午|晚上|早上)?[0-9一二三四五六七八九十兩:：點時分半]{0,8}/)?.[0];
 const mins=t.match(/[\d一二三四五六七八九十兩]+分鐘/)?.[0];
 const wait=has(/等.{0,9}(?:電話|通知|訊息|回覆|回信|消息|來電|結果|回應)|怕漏接|等不到回/);
 const stage=has(/上台|面試|上場|考試|臨場|比賽|開場白|上臺|當眾|演講/)&&has(/緊張|焦慮|害怕|怕|發抖|怯場|忘詞|腦袋空白/);
 const absol=has(/總是|永遠|從來|每次都|次次|老是|每一次都|總會/);
 const prep=has(/等.{0,12}(?:邀約|邀請|邀課|有人|機會|接到|來才|有客戶|確定再)|才備教材|才準備|才備課/);
 const rest=has(/放不下|想休息|睡不著|怕缺貨|約好|還是擔心|反覆擔心/);
 const anger=has(/有怨|怨氣|很怨|怨恨|不甘心|沒有回報|不領情|沒得到謝謝|沒說謝謝|沒聽到一句謝謝|付出.{1,15}(?:失望|難過|沒|卻)/);
 const force=has(/硬要|強迫|非要|逼他|逼她|要求.{0,6}照|替.{1,4}決定|要他照|要她照/);
 const past=has(/重播|那一幕|一直想起|反覆浮現|又想起上次|上次.{1,18}這次也/);
 const tryIt=has(/突然想|忽然想|直覺|冒出.{0,6}念頭|心血來潮/);
 const limit=has(/不可能|絕對.{0,5}不|沒辦法|一定.{0,6}(?:不|失敗|完蛋|輸|沒|不了)|肯定.{0,5}(?:不|失敗)|怎麼可能/);
 let found=[0,past,prep,absol,wait,force,rest,anger,tryIt,stage,limit].map((v,i)=>v?i:0).filter(Boolean);
 if(!found.length&&!f.pick)return ask('pick','哪一項最接近你現在想處理的事？',cues.slice(1).concat('都不符合'));
 if(f.pick==='都不符合')return stop('先保留這個問題','目前十個章節沒有對應的練習。你可以換一個更具體的情境再試。');
 let candidates=found.map(i=>cues[i]);
 if(found.length>1&&!f.pick&&(has(/一樣急|同樣重要|不知道先|都很急/)||((wait&&anger)||(force&&anger)||(rest&&wait))&&!has(/想先|最想/)))return ask('pick','這次想先處理哪一件？',candidates);
 let p=f.pick?cues.indexOf(f.pick):found[0];
 if(!f.pick){
 if(stage&&(!absol||!has(/先改|先調整|先修正/)))p=9;
 if(force)p=5;else if(anger)p=7;else if(rest&&!has(/先恢復|先工作/))p=6;else if(wait)p=4;
 if(tryIt&&limit)p=8;
 if(absol&&has(/先改掉|先改寫|先修正/))p=3;
 }
 let a=({1:[10],2:[10],3:[9],4:[2],5:[3],6:[3],7:[3],8:[10],9:[3,10]})[p]?.find(i=>found.includes(i));
 const uses=i=>p===i||a===i;
 if(uses(4)&&!f.safe&&!has(/隨時.{0,3}停|能中斷|可中斷/))return ask('safe','等通知時，你能安全地暫停手邊工作來接收消息嗎？',['能','不能','不確定']);
 let channel=has(/電話|來電/)?'電話':has(/簡訊|訊息|回覆|回信|郵件/)?'訊息':f.channel;
 if(uses(4)&&!channel)return ask('channel','通知會透過什麼管道來？',['電話','訊息','其他通知']);
 let who=has(/新人|新進/)?'新人':has(/店長/)?'店長':has(/學生|學員/)?'學員':has(/主管/)?'主管':has(/同事/)?'同事':f.who;
 if(uses(2)&&!who)return ask('who','這份準備想幫助哪一群人？');
 let topic=has(/請假/)?'請假':has(/報到/)?'報到':has(/排班/)?'排班':f.topic;
 if(uses(2)&&!topic)return ask('topic','你希望'+who+'學會哪件事？');
 let skill=f.skill||(known?(has(/離職原因/)?'回答離職原因':has(/開場|第一句/)?'講出開場第一句':null):null);
 if(uses(9)&&!skill)return ask('skill','哪一部分是你平常已經練過、能做到的？');
 if(uses(9)&&/沒練過|都不會|沒有|都沒/.test(skill))return stop('從第一次練習開始','目前還沒有練過的部分。先選一小段，照著範例試一次，之後再來回顧。');
 let next=f.next||(time&&has(/確認報價|對貨|核對|回電|回覆客戶|開會|追蹤/)?time+' '+t.match(/確認報價|對貨|核對|回電|回覆客戶|開會|追蹤/)[0]:null);
 if(p===6&&!next)return ask('next','你已經排定的下一步是什麼？',['還沒安排','填寫跟進安排']);
 if(p===6&&next==='還沒安排')return stop('先確認下一步','先為這件事排一個可行的跟進時間。緊急事項請立即處理。');
 if(p===6&&(next==='填寫跟進安排'||!/[朝早晚點時週分天日明:：]/.test(next)))return ask('next','請寫下具體的跟進安排，例如「明早九點確認報價」。');
 let goal=has(/謝謝|感謝|道謝/)?'一句謝謝':f.goal;
 if(p===7&&!goal)return ask('goal','你原本希望對方給你什麼回應？');
 let act='',idea=ideas[p],follow='',prefix=mins?'在這'+mins+'內，':'';
 if(p===1){let target=has(/客戶/)?'這位客戶':'這次的當事人';let question=has(/貴|價錢/)?'這次方便透露大概的預算範圍嗎？':has(/慢|交期/)?'這次希望最晚什麼時候完成？':'這次你最希望我注意哪一件事？';idea='上次的經驗值得參考，'+target+'的期待仍然未知。';act=prefix+'我先問'+target+'一句「'+question+'」'}
 if(uses(2)){let template=topic==='請假'?'請假時，請先向＿＿提出申請。':topic==='報到'?'報到當天，請到＿＿找＿＿。':topic==='排班'?'尖峰時段需要四人，目前有三人，還缺幾人？':topic+'的第一步是＿＿。';idea='假設'+who+'最需要'+(topic==='排班'?'練習估算人力缺口':'知道怎麼開始'+topic)+'，可以先備好一行教材。';act=prefix+'我先為'+who+'寫一張可重用的練習卡「'+template+'」'}
 if(p===3){idea='目前能確認的是這次經驗，還無法判定每次都會如此。';act=has(/寄錯/)?'把原話改寫成「我這次寄錯信，下次寄出前我會先核對收件人。」':'把原話改寫成「這一次發生了＿＿，下次我可以先＿＿。」只填能確認的事。'}
 if(p===4)act='保持'+channel+'提醒開啟，'+(act|| (has(/報價/)?'先看報價表的第一格。':'先在便條上寫一行待辦事項。'))+'一收到通知就停下。';
 if(p===5)act='試著對對方說「'+(a===3?'我剛才說得太絕對了，想先談這一次的事。':'')+'我很擔心，剛才想替你決定，對不起。你願意說說自己的想法嗎？不想談也可以，決定權在你。」';
 if(p===6)act='用這句話收工「'+(a===3?'上次的情況不代表每次都會發生。':'')+'我還是有點擔心，我會照安排在'+next+'，現在先閉眼休息。」';
 if(p===7)act='私下對自己說「'+(a===3?'這次沒得到回應，不代表從來沒人感謝我。':'')+'我期待'+goal+'，落空讓我不好受。我可以先照顧自己，不用勉強聯絡或祝福對方。」';
 if(p===8){let experiment=has(/漫畫/)?'試畫兩格漫畫':has(/寫詩|一首詩/)?'試寫一行詩':has(/畫/)?'隨手畫一個小圖':f.experiment;if(!experiment)return ask('experiment','這個念頭可以縮成哪個免費、隨時能停的小嘗試？');act=prefix+'我只試一次「'+experiment+'」，隨時可以停。';follow='試的時候有什麼感覺？沒有特別感覺也可以。'}
 if(uses(9)){let reminder=(uses(3)?(has(/忘詞/)?'上次忘詞一次':has(/卡/)?'上次卡了一次':'一次不順')+'，不代表以後都一樣。':'')+'我平時能'+skill+'，現在緊張也能先試一小段。';idea=reminder;act=prefix+'我先照平常的方式練一次「'+skill+'」的開頭。';if(skill==='講出開場第一句')act='我現在試說一次平常練過的開場第一句。';follow='剛才實際試到哪裡？'}
 if(p===10)act=has(/桌/)?'我今天先畫一張單桌展示草圖，只放一個最想讓人看懂的重點。':'我今天寫下一個在現有限制內能試的小步驟「即使＿＿，我仍可以先＿＿。」';
 if(a===10)idea=(mins?'只有'+mins:'時間有限')+'，還不能斷定做不到。'+idea;
 return {p,a,act,idea,follow};
}
