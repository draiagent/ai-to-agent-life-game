import {origin} from '../adapters/supabase.js';
export function page(key,nonce){
return `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>人生遊戲｜選章測試</title>
<style>
body{background:#eff5f2;color:#153e37;font:17px/1.65 system-ui;margin:0}
main{max-width:560px;margin:5vh auto;padding:6%;border-radius:22px;background:white}
h1{font-size:1.6em;margin:6px 0}small{letter-spacing:.12em;color:#86602a}
input,textarea,button{display:block;font:inherit;width:100%;box-sizing:border-box;border:1px solid #aac2bc;border-radius:10px;padding:10px;margin:4px 0 16px}
button{background:#125745;color:white;cursor:pointer}button:disabled{opacity:.55}output{white-space:pre-wrap;overflow-wrap:anywhere;font-weight:600}
[hidden]{display:none!important} input[type=checkbox]{display:inline;width:auto;margin-right:8px} select{font:inherit;padding:8px}</style><main><small>人生遊戲贏家法則 ・ G3 練習</small><h1>雲端選章測試</h1>
<p>帳密直接送至 Supabase。驗證權限不呼叫模型。送出情境時會將文字與技能指引傳給 Gemini，請使用虛構案例。每次送出最多呼叫 3 次，503 重試與品質修正共用一次額外呼叫。</p>
<form id="login" method="post"><label>測試信箱<input id="mail" type="email" required></label><label>測試密碼<input id="pwd" type="password" required autocomplete="off"></label><button>驗證測試權限</button></form>
<section hidden id="panel"><label>練習情境（如需釐清，請在原文後加「補充：」及回答，再送出或登出）<textarea id="story" rows="4" maxlength="600">我平時能講完整段產品介紹，明天上台最想先練開頭，卻因只剩兩分鐘就認定一定練不了。</textarea></label>
<button id="send">送出情境給 Gemini</button><label><input type="checkbox" id="reuse">允許本次登入重用相同回答一小時</label>
<p>預設只保留本頁行動。登出會清除本頁暫存。裝置只保存一筆，儲存會取代舊紀錄。</p>
<button hidden id="save">同意將這筆行動存到此裝置</button>
<div hidden id="record"><p id="action"></p>
<select id="progress"><option>未開始</option><option>進行中</option><option>已完成</option></select>
<button id="report">送出所選行動與進度（完成後清除）</button><button id="remove">刪除此帳戶的裝置紀錄</button></div>
<button id="leave">登出測試帳號</button></section>
<output id="out" role="status"></output></main>
<script nonce="${nonce}">import("/web/client.js").then(m=>m.start("${origin}","${key}"))</script></html>`;
}
