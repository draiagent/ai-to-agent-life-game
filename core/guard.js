export function check(ok,code,status=502){if(!ok)throw Object.assign(new Error(code),{codeName:code,status})}
