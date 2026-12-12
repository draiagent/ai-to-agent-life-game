export function sessionCache(clock=Date.now){
  let entry;
  const clear=()=>{entry=undefined};
  return {clear,
    put(owner,text,version,result){
      clear();
      if(owner&&text&&version&&result.kind==='answer')
        entry={owner,text,version,result,until:clock()+3600000};
    },
    get(owner,text,version){
      if(!entry||entry.owner!==owner||entry.text!==text||entry.version!==version||clock()>=entry.until){
        clear();return;
      }
      return {...entry.result,calls:0,diagnostic:'裝置快取'};
    }
  };
}
function transact(method,key){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('life-actions-v3',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('actions',{keyPath:'owner'});
    open.onerror=()=>reject(open.error);
    open.onblocked=()=>reject(Error('blocked'));
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('actions',method==='get'?'readonly':'readwrite');
      const req=tx.objectStore('actions')[method](key);
      tx.oncomplete=()=>{db.close();resolve(req.result)};
      tx.onabort=()=>{db.close();reject(tx.error)};
    };
  });
}
export function actionStore(io=transact){
  let current;
  return {
    clear(){current=undefined},
    async load(owner){
      if(!owner)return;
      if(current?.owner===owner)return current;
      const row=await io('get',owner);
      if(row?.owner===owner)return row;
    },
    async save(owner,result,version,consent){
      if(!owner||result.kind!=='answer'||!result.action)throw Error('invalid action');
      const row={owner,id:crypto.randomUUID(),action:result.action,condition:result.observation||result.action,
        version,time:Date.now(),progress:'未開始'};
      if(consent)await io('put',row);
      current=row;
      return row;
    },
    async update(row,progress){
      if(progress==='已完成')return this.remove(row.owner);
      const saved=await io('get',row.owner);
      if(saved?.id===row.id)await io('put',{...saved,progress});
      current={...row,progress};
    },
    async remove(owner){
      await io('delete',owner);
      current=undefined;
    }
  };
}
