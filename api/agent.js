import {page} from '../web/page.js';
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
      res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-"+nonce+"' 'strict-dynamic'; connect-src 'self' "+origin+"; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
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
