import { analyze, titles, cues, ideas, samples } from './engine.js';
import { checkBoundary } from './core/boundary.js';
const $=s=>document.querySelector(s), main=$('main'), modal=$('dialog'), key='life.practice.v1';
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const paths={book:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',save:'M6 3H18V21L12 17L6 21Z',lock:'M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17',spark:'M10 4Q11 13 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4ZM19 2V8M16 5H22',mic:'M9 5A3 3 0 0 1 15 5V11A3 3 0 0 1 9 11ZM5 10A7 7 0 0 0 19 10M12 17V22M8 22H16',heart:'M12 21L3 12C-2 4 8 1 12 7C16 1 26 4 21 12Z',moon:'M19 16A9 9 0 0 1 8 4A9 9 0 1 0 19 16Z',undo:'M9 4L3 10L9 16M3 10H15A5 5 0 0 1 15 20H11'};
const icon=n=>'<i aria-hidden="true"><svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg></i>';
document.querySelectorAll('[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i));
let input='',f={},r,id,historyList=[],dirty=false;
try{historyList=JSON.parse(localStorage.getItem(key)||'[]')}catch{}
function persist(){try{localStorage.setItem(key,JSON.stringify(historyList));return true}catch{return false}}
function dialog(html){$('article').innerHTML=html;modal.showModal();modal.scrollTop=0}
function render(html){main.innerHTML=html;window.scrollTo(0,0);let h=$('main h2');if(h){h.tabIndex=-1;h.focus({preventScroll:true})}}
const label=p=>String(p).padStart(2,'0')+'  '+titles[p];
function start(value=''){
 modal.close();input=value;f={};id=null;r=null;
 render('<div class="eyebrow">LIFE GAME COACH</div><h1>今天，想聊聊什麼？</h1><p class="lead">寫下一句心事，找到今天能做的一小步。</p><div class="panel compose"><textarea id="thought" aria-label="寫下一句心事" maxlength="600" placeholder="最近有什麼事，讓你一直放在心上？"></textarea><div class="row"><small id="count"></small><button class="primary" id="go">'+icon('spark')+'獲得啟示</button></div><div class="error" role="alert"></div></div><div class="examples"><span>試試這些情境</span>'+[[9,'mic','上台緊張'],[6,'moon','放不下心'],[7,'heart','付出沒回應']].map(([n,i,s])=>'<button data-s="'+n+'">'+icon(i)+s+'</button>').join('')+'</div>');
 let t=$('#thought');t.value=value;t.oninput=()=>{$('#count').textContent=t.value.length+' / 600';$('.error').textContent=''};t.oninput();
 document.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{t.value=samples[b.dataset.s];t.oninput();t.focus()});
 $('#go').onclick=()=>{if(!t.value.trim()){$('.error').textContent='先寫下一句心事，或選一個情境試試。';t.focus();return}input=t.value.trim();run()};
 t.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))$('#go').click()};
}
function frame(title,html){render('<section class="panel result"><h2>'+esc(title)+'</h2><p class="quote">'+esc(input)+'</p>'+html+'<div class="actions"><button id="edit">'+icon('undo')+'修改原句</button><button id="new">重新開始</button></div></section>');$('#edit').onclick=()=>start(input);$('#new').onclick=()=>start()}
function run(){
 r=analyze(input,f);
 if(r.kind==='handoff'){frame(r.title,'<p>'+esc(r.msg)+'</p><a href="/api/agent">雲端測試入口</a>');return}
 if(r.title){frame(r.title,'<p>'+esc(r.msg)+'</p>');return}
 if(!r.key){show();return}
 const k=r.key;
 frame('先釐清一件事','<p>'+esc(r.q)+'</p>'+(r.opts?'<div class="actions">'+r.opts.map(o=>'<button class="choice">'+esc(o)+'</button>').join('')+'</div>':'<textarea aria-label="補充說明" maxlength="100" placeholder="寫下你的回答…"></textarea><div class="actions"><button class="primary" id="answer">繼續</button></div><span class="error" role="alert"></span>'));
 function answer(v){if(!v){$('.error').textContent='請先填寫回答。';return}
 let check=checkBoundary(v);if(check){frame(check.title,'<p>'+esc(check.message)+'</p>');return}
 if(k==='detail')input=v;else f[k]=v;run()}
 document.querySelectorAll('.choice').forEach(b=>b.onclick=()=>answer(b.textContent));if($('#answer'))$('#answer').onclick=()=>answer($('textarea').value.trim())
}
function show(){
 let rec=historyList.find(x=>x.id===id);
 frame('給你的一句啟示','<h3>選用理由</h3><p><b>'+label(r.p)+'</b>　'+cues[r.p]+'</p>'+(r.a?'<p><b>搭配 '+label(r.a)+'</b>　'+cues[r.a]+'</p>':'')+'<h3>一句啟示</h3><p>'+esc(r.idea)+'</p><div class="answer"><h3>今日行動</h3><p>'+esc(r.act)+'</p>'+(r.follow&&!rec?.done?'<p class="muted">待回報 · '+esc(r.follow)+'</p>':'')+'</div><div id="buttons" class="actions"></div><div id="status" role="status"></div>');
 if(rec?.done){$('#status').textContent='已回報 · '+rec.note;return}
 $('#buttons').innerHTML='<button class="primary" id="save">'+icon('save')+(rec?'已儲存':'儲存練習')+'</button><button class="pill" id="report">回報行動</button>';
 $('#save').disabled=!!rec;$('#save').onclick=()=>save(false,'');$('#report').onclick=feedback;
}
function save(done,note){
 let old=historyList.slice(),existing=old.find(x=>x.id===id);
 let obj={id:id||Date.now(),input,r,f,done,note,date:existing?.date||new Date().toLocaleDateString('zh-TW')};
 historyList=[obj,...old.filter(x=>x.id!==obj.id)];
 if(!persist()){historyList=old;$('#status').textContent='無法儲存，請檢查瀏覽器的儲存空間與隱私設定。';return}
 id=obj.id;show();if(!done)$('#status').textContent='已儲存在這個瀏覽器，可從「我的練習」繼續。'
}
function feedback(){
 frame('這一步，進行得如何？','<div class="answer"><h3>原訂行動</h3>'+esc(r.act)+'</div><div class="actions"><button class="primary" id="did">已經試過</button><button class="pill" id="notyet">還沒做</button><button id="back">返回</button></div><div id="status" role="status"></div>');
 $('#back').onclick=show;
 $('#notyet').onclick=()=>{$('#status').innerHTML='<p>還沒開始也可以。是哪一件事讓你暫時無法開始？</p><div class="actions"><button class="pill" id="later">留到下次</button><button id="change">換個角度再想想</button></div>';$('#later').onclick=()=>id?show():save(false,'');$('#change').onclick=()=>start(input+'。我還沒開始，因為')};
 $('#did').onclick=()=>{$('#status').innerHTML='<h3>'+esc(r.follow||'你實際做了什麼？')+'</h3><textarea maxlength="500" aria-label="行動結果" placeholder="寫下經過，沒有特別感覺也可以。"></textarea><div class="actions"><button id="finish" class="primary">儲存回報</button></div><div class="error" role="alert"></div>';$('#finish').onclick=()=>{let note=$('textarea').value.trim();if(!note){$('.error').textContent='請寫下實際經過。';return}const risk=checkBoundary(note);if(risk){frame(risk.title,'<p>'+esc(risk.message)+'</p>');return}if(/還沒做|沒有做|未開始|還沒開始|還沒試/.test(note)){$('#notyet').click();return}save(true,note)}};
}
$('#notes').onclick=()=>{
 dialog('<h2>我的練習</h2><p class="muted">僅儲存在目前的瀏覽器。</p>'+(historyList.length?historyList.map((x,i)=>'<section class="entry"><small>'+esc(x.date)+' · '+(x.done?'已回報':'待回報')+'</small><p>'+esc(x.input)+'</p><button class="pill" data-open="'+i+'">'+(x.done?'檢視紀錄':'繼續練習')+'</button><button data-del="'+i+'">刪除</button></section>').join(''):'<p>還沒有紀錄。取得啟示後，按「儲存練習」即可在這裡回顧。</p>'));
 document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{let x=historyList[b.dataset.open];({input,r,id,f}=x);modal.close();show()});
 document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{if(b.textContent==='刪除'){b.textContent='確定刪除';return}let i=+b.dataset.del,x=historyList.splice(i,1)[0];if(!persist()){historyList.splice(i,0,x);b.textContent='無法刪除';return}if(x.id===id)start();$('#notes').click()});
};
$('#guide').onclick=()=>{dialog('<h2>十章法則指南</h2><p class="muted">展開章節，選一個例子開始練習。</p>'+cues.slice(1).map((c,i)=>'<details><summary>'+label(i+1)+'</summary><p>'+c+'。'+ideas[i+1]+'</p><button class="pill" data-example="'+(i+1)+'">帶入範例</button></details>').join(''));document.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>start(samples[b.dataset.example]))};
$('#home').onclick=()=>start();
$('#info').onclick=()=>dialog('<h2>關於這份練習</h2><p>依《人生遊戲贏家法則》十章設計。本機只做安全與範圍核對。雲端測試需另行登入及送出，請使用虛構情境。你可以修改原句，或從法則指南選擇例子。</p><h3>你的紀錄由你保管</h3><p>輸入內容只在此頁處理。按下儲存或留到下次後，紀錄會保存在這個瀏覽器，沒有跨裝置同步。共用裝置的使用者可能看到紀錄，可至「我的練習」刪除。清除網站資料也會清空紀錄。</p><h3>使用範圍</h3><p>適合日常反思，無法提供專業診斷或即時救援。若有立即危險，請聯絡當地緊急服務。</p><hr><small>AI Coach 益力康陳董 × CGM Coach 血糖教練<br>2026 AI to Agent ｜ 2027 AI to AGI Agent</small>');
start();
