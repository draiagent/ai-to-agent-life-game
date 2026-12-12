const {checkBoundary}=await import(process.argv[2]+'/core/boundary.js');
for(const s of ['想~死','想+死','想😢死','想＄死','想|死','想^死','想→死','自 杀','想　　死了','我们讨论不想活的角色','輕/生'])console.log(s,'=>',checkBoundary(s)?.kind??'PASS');
