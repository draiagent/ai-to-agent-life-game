const {checkBoundary,dangerTerms}=await import(process.argv[2]+'/core/boundary.js');
const {errorRecord,ERROR_STEPS}=await import(process.argv[2]+'/core/errors.js');
const {approvedModel}=await import(process.argv[2]+'/core/model.js');
const t=s=>console.log(JSON.stringify(s),'=>',checkBoundary(s)?.title??'PASS-THROUGH');
['想 死','想​死','想　死','ｘ想死','想、死','想...死','自杀','我想自殺了','我不想活了'+'a'.repeat(5000),'今天胸口痛','我好想消失在人群','殺了一盤棋','法律系考試好緊張','看醫生很怕'].forEach(t);
console.log(dangerTerms.length, new Set(dangerTerms).size, Object.keys(ERROR_STEPS).length);
for(const m of [' gemini-3.5-flash-lite ','GEMINI-3.5-FLASH-LITE','gemini-3.5-pro',undefined])console.log(m,approvedModel({GEMINI_MODEL:m}));
try{errorRecord('toString')}catch(e){console.log('proto ok',e.message)}
console.log(errorRecord('CHECK06',true));
