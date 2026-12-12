import {createHash} from 'node:crypto';
import {check} from '../core/guard.js';
export const origin = "https://qrhwhucyfnwicghswrzx.supabase.co";
export const expected = [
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

export async function authenticate(auth,key,uid,deadline){
  check(typeof auth==='string'&&/^Bearer [A-Za-z0-9._-]{10,8192}$/.test(auth),'LOGIN_REQUIRED',401);
  const headers={apikey:key,Authorization:auth};
  async function read(path,stage){
    const response=await fetch(origin+path,{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(Math.max(1,Math.min(6000,deadline-Date.now())))});
    check(response.ok,stage+'_'+response.status,stage==='AUTH'?401:502);
    return response.json();
  }
  const user=await read('/auth/v1/user','AUTH');
  check(user.id===uid&&!user.is_anonymous,'UID_DENIED',403);
  async function load(ids){
    const rows=await read('/rest/v1/life_skills?select=chapter,slug,title,instructions&chapter=in.('+ids.join(',')+')','SKILLS');
    check(Array.isArray(rows)&&rows.length===ids.length,'SKILLS_MISSING');
    return ids.map(id=>{
      const row=rows.find(x=>x.chapter===id);
      check(row&&typeof row.instructions==='string'&&row.slug===expected[id][0]&&row.title===expected[id][1]&&
        createHash('sha256').update(row.instructions).digest('hex')===expected[id][2],'SKILL_CHANGED_'+id);
      return row.instructions;
    });
  }

  return load;
}
