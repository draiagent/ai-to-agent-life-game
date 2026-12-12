import {randomBytes} from 'node:crypto';
import {origin} from '../adapters/supabase.js';
import {run} from '../core/executor.js';
import {check} from '../core/guard.js';
import {errorRecord} from '../core/errors.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  try{
    const env=process.env,key=env.SUPABASE_PUBLISHABLE_KEY?.trim(),uid=env.AGENT_ALLOWED_USER_ID?.trim(),gemini=env.GEMINI_API_KEY?.trim();
    check(env.SUPABASE_URL?.trim().replace(/\/$/,'')===origin&&/^sb_publishable_[\w-]+$/.test(key||''),'CHECK_SUPABASE_CONFIG',503);
    check(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(uid||''),'CHECK_ALLOWED_UID',503);

    if(req.method==='GET'){
      const nonce=randomBytes(18).toString('base64');
      res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-"+nonce+"'; connect-src 'self' "+origin+"; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
      res.setHeader('Content-Type','text/html; charset=utf-8');
      return res.status(200).end(page(key,nonce));
    }
    check(req.method==='POST','METHOD',405);
    check(/^application\/json\b/i.test(req.headers['content-type']||''),'JSON_REQUIRED',415);
    const result=await run(req.body,req.headers.authorization,key,uid.toLowerCase(),gemini);
    return res.status(200).json(result);
  } catch(e) {
    const status=e.codeName?e.status:502;
    const code=[401,403].includes(status)?'AUTH01':e.stepCode||'SYS06';
    return res.status(status).json({kind:'blocked',...errorRecord(code,code!=='AUTH01'),
      calls:e.calls||0,error:e.codeName||(e.name==='TimeoutError'?'TIMEOUT':'CONNECTION_FAILED')});
  }
};
function page(key,nonce){
return `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>人生遊戲｜選章測試</title>
<style>
body{background:#eff5f2;color:#153e37;font:17px/1.65 system-ui;margin:0}
main{max-width:560px;margin:5vh auto;padding:6%;border-radius:22px;background:white}
h1{font-size:1.6em;margin:6px 0}small{letter-spacing:.12em;color:#86602a}
input,textarea,button{display:block;font:inherit;width:100%;box-sizing:border-box;border:1px solid #aac2bc;border-radius:10px;padding:10px;margin:4px 0 16px}
button{background:#125745;color:white;cursor:pointer}button:disabled{opacity:.55}output{white-space:pre-wrap;overflow-wrap:anywhere;font-weight:600}
</style><main><small>人生遊戲贏家法則 ・ 08D-16 原文取證</small><h1>雲端選章測試</h1>
<p>帳密直接送至 Supabase。驗證權限不呼叫模型。送出情境時會將文字與技能指引傳給 Gemini，請使用虛構案例。每次送出最多呼叫 3 次，503 重試與品質修正共用一次額外呼叫。</p>
<form id="login" method="post"><label>測試信箱<input id="mail" type="email" required></label><label>測試密碼<input id="pwd" type="password" required autocomplete="off"></label><button>驗證測試權限</button></form>
<section hidden id="panel"><label>練習情境（如需釐清，請在原文後加「補充：」及回答，再送出或登出）<textarea id="story" rows="4" maxlength="600">我平時能講完整段產品介紹，明天上台最想先練開頭，卻因只剩兩分鐘就認定一定練不了。</textarea></label>
<button id="send">送出情境給 Gemini</button><button id="leave">登出測試帳號</button></section>
<output id="out" role="status"></output></main>
<script nonce="${nonce}">
const root='${origin}',apikey='${key}',el=id=>document.getElementById(id);
let token='';
function busy(v){document.querySelectorAll('button,textarea').forEach(b=>b.disabled=v)}
async function logout(){
 const t=token;token='';el('story').value=el('story').defaultValue;el('panel').hidden=true;el('login').hidden=false;
 if(!t)return '';
 try{if((await fetch(root+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey,Authorization:'Bearer '+t}})).ok)return '已登出。'}catch{}
 return '已清除頁面憑證，未確認雲端登出。';
}
async function submit(mode){
 busy(true);const out=el('out');out.textContent='處理中…';
 try{
 if(mode==='verify'){
 const body=JSON.stringify({email:el('mail').value.trim(),password:el('pwd').value});el('login').reset();
 const r=await fetch(root+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey,'Content-Type':'application/json'},body});
 if(!r.ok)throw Error('LOGIN_FAILED');
 token=(await r.json()).access_token;if(!token)throw Error('LOGIN_FAILED');
 }
 const r=await fetch('/api/agent',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({mode,text:mode==='coach'?el('story').value:undefined})});
 const x=await r.json();if(!r.ok&&['COACH_503','ROUTE_503'].includes(x.error)){
 out.textContent='模型暫時忙碌，本輪已停止。請稍後再試。('+x.error+') '+await logout();return}
 if(!r.ok)throw Error(x.error);
 if(x.kind==='verified'){el('panel').hidden=false;el('login').hidden=true;out.textContent='PASS ・ UID 與總調度技能驗證通過，Gemini 呼叫 0 次。';return}
 const diag=x.diagnostic?'診斷 '+x.diagnostic:'本地規則';
 if(x.kind==='ask'||x.kind==='choice'){
 out.textContent=diag+' ・ '+x.question+' （本輪 Gemini 呼叫 '+x.calls+' 次，補充後送出會開始新一輪。）';
 el('story').focus();return}
 const lines=x.skills?.map((s,i)=>(i?'輔章 ':'主章 ')+s.chapter+'｜'+s.title+'「'+s.quote+'」')||[];
 out.textContent=[...lines,x.insight,x.action&&'現在試試看：'+x.action,x.observation,x.question,x.message,diag,'Gemini 呼叫 '+x.calls+' 次',await logout()].filter(Boolean).join('\\n');
 }catch(e){out.textContent=(/^[A-Z0-9_]+$/.test(e.message)?e.message:'連線失敗')+' '+await logout()}
 finally{busy(false)}
}
el('login').onsubmit=e=>{e.preventDefault();submit('verify')};
el('send').onclick=()=>{if(el('story').value.trim())submit('coach')};
el('leave').onclick=async()=>{busy(true);el('out').textContent=await logout();busy(false)};
</script></html>`;
}
