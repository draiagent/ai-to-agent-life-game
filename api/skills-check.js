// ai-to-agent-life-game | STEP 08C. Only a publishable key may reach the browser.
const origin = "https://qrhwhucyfnwicghswrzx.supabase.co";
const expected = [
  [
    "life-game-agent",
    "人生遊戲贏家法則Agent",
    "cd3e90ec950f28216b51752efabc991b48353aba9e6fa552f15b8edcfe3cbb6f"
  ],
  [
    "life-game",
    "人生是一場遊戲",
    "04c832c37113b6971fb6b184e095c0abf17b4b97a2d7f34807e04c42fd4914c6"
  ],
  [
    "prosperity",
    "富裕法則",
    "aa9694daeace328c63a4255e40056b68ac330b272a339792ca974bc60b1d6417"
  ],
  [
    "power-of-words",
    "語言的力量",
    "e18ed6196c1e3e8c3724a6d1b85750b63311674af6f3559581c553890e4427dc"
  ],
  [
    "non-resistance",
    "不抵抗法則",
    "14279823a8932eb8003f70135433e00403350e2314602e89e6926187e26ccd4d"
  ],
  [
    "karma-forgiveness",
    "因果報應法則與寬恕法則",
    "f33c4cdd0bbb8c7fb40302cf9b183f4cdb73d9c6b0645d56d469ca5a2c6c8a6d"
  ],
  [
    "release-burden",
    "拋下重擔",
    "da2200e4df9386f2aabb12a2b38a73fb7ea0ff9f7351febb1b948d314a7c191e"
  ],
  [
    "law-of-love",
    "愛的法則",
    "6dd0c8c44684b90b543795a49c30f185c8fd78e24ddbd9b4a002f9d56bcdf384"
  ],
  [
    "intuition",
    "遵循直覺的指導",
    "7dcd9f0851fe03938c0965dd71dceefc00fd27d7e5fbeac25b8971443b5a7029"
  ],
  [
    "self-expression",
    "完美的自我表現",
    "8ba2215dfc529985242bc1bf78516f7401448e4fbc07b5a64cafd2d8a0182562"
  ],
  [
    "denial-affirmation",
    "拒絕與認可",
    "944b5157a96d6267a97900d4045734b993c93775832231d40971fbc8c34bf8ba"
  ]
];
import { randomBytes } from 'node:crypto';
export default function handler(req, res) {
  const nonce = randomBytes(18).toString('base64');
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Referrer-Policy","no-referrer");
  res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'nonce-" + nonce + "'; style-src 'unsafe-inline'; connect-src "+origin+"; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
  res.setHeader("Content-Type","text/html; charset=utf-8");
  if(req.method !== 'GET') return res.status(405).end();
  const key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim();
  if((process.env.SUPABASE_URL||'').trim().replace(/\/$/,'')!==origin)
    return res.status(503).end("PROJECT_URL_MISMATCH");
  if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))
    return res.status(503).end("CHECK_PUBLISHABLE_KEY");
  res.status(200).end(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>人生遊戲贏家法則｜技能驗收</title>
<style>*{box-sizing:border-box}body{background:#eff4ec;color:#184e43;font:17px/1.65 system-ui;margin:0}main{max-width:530px;margin:7vh auto;padding:28px;background:white;border-radius:22px}small{color:#765027}h1{font-size:26px;margin:10px 0}input,button{display:block;width:100%;font:inherit;margin:6px 0 14px;padding:10px;border:1px solid #789e8e;border-radius:9px}button{background:#16584b;color:white;cursor:pointer}button:disabled{opacity:.6}output{white-space:pre-wrap;display:block;font-weight:600}p{font-size:15px}</style>
<main><small>人生遊戲贏家法則 · STEP 08C</small><h1>雲端技能讀取測試</h1>
<p>只用本專案的測試帳號。帳密由瀏覽器直接送到 Supabase Auth，測試頁不保存密碼。只查詢技能表，結束時嘗試登出這次工作階段。</p>
<form autocomplete="off"><label>測試信箱<input type="email" id="mail" required autocomplete="off"></label>
<label>測試密碼<input type="password" id="pwd" required autocomplete="off"></label>
<button>登入並驗證 11 份技能</button></form>
<output role="status"></output></main>
<script nonce="${nonce}">
const root='${origin}', key='${key}', expected=${JSON.stringify(expected)};
const form=document.querySelector('form'), btn=document.querySelector('button'), out=document.querySelector('output');
const url='/rest/v1/life_skills?select=chapter,slug,title,instructions&order=chapter.asc';
const request=(path,token,body,post=false)=>fetch(root+path,{
 method:post?'POST':'GET',redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000),
 headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body
});
async function matches(row,i){
 if(!expected[i]||row.chapter!==i||row.slug!==expected[i][0]||row.title!==expected[i][1]||typeof row.instructions!=='string')return false;
 const bytes=new TextEncoder().encode(row.instructions);
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===expected[i][2];
}
form.onsubmit=async e=>{
 e.preventDefault();if(btn.disabled)return;btn.disabled=true;
 let token='',step='匿名權限',status='';
 out.textContent='檢查中…';
 const mail=document.querySelector('#mail'),pwd=document.querySelector('#pwd');
 let body=JSON.stringify({email:mail.value.trim(),password:pwd.value});pwd.value='';mail.value='';
 try{
 const anon=await request(url+'&limit=1');
 status=anon.status;
 if(anon.ok){const a=await anon.json();if(!Array.isArray(a)||a.length){out.textContent='停止 · 匿名可讀取技能或回應異常';return}}
 else if(![401,403].includes(anon.status)||(await anon.json()).code!=='42501'){out.textContent='匿名檢查未完成 · HTTP '+anon.status;return}
 step='登入';status='';
 const auth=await request('/auth/v1/token?grant_type=password','',body,true);body='';
 status=auth.status;
 if(!auth.ok){out.textContent='登入未通過 · HTTP '+status;return}
 token=(await auth.json()).access_token;
 if(!token){out.textContent='未取得登入憑證';return}
 step='技能讀取';status='';
 const read=await request(url,token);status=read.status;
 if(!read.ok){out.textContent='技能讀取失敗 · HTTP '+status;return}
 const rows=await read.json();
 step='內容比對';
 const ok=await Promise.all(rows.map(matches));
 const count=ok.slice(1).filter(Boolean).length;
 const pass=rows.length===11&&ok.every(Boolean);
 out.textContent=(pass?'PASS':'請檢查技能版本')+' · 匿名讀取已阻擋，登入成功'+
 '\\n總調度 '+(ok[0]?1:0)+'/1 · 章節 '+count+'/10'+
 '\\n內容符合 '+ok.filter(Boolean).length+'/11 · 實際讀到 '+rows.length+' 筆';
 }catch{out.textContent=step+'未完成 · '+(status?'HTTP '+status:'請確認連線或稍後重試')}
 finally{
 body='';
 if(token){let ended=false;try{ended=(await request('/auth/v1/logout?scope=local',token,undefined,true)).ok}catch{}
 out.textContent+=ended?'\\n測試已登出':'\\n無法確認登出，請關閉此頁';token=''}
 btn.disabled=false;
 }
};
</script></html>`);
};
