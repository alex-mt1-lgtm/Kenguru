'use strict';

// Attempts have independent keys. A tab may only write the revision it opened.
// The small per-profile journal tracks changes since this tab's last read.
globalThis.StudyJournal = class {
  constructor(key) {
    this.key=key;
    this.prefix=key+':run:';
    this.base={};
  }
  read(key){
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  runs(){
    let list=[];
    try {
      for(const key of Object.keys(localStorage)) {
        if(!key.startsWith(this.prefix))continue;
        const attempt=this.read(key);
        if(attempt && this.prefix+attempt.id===key && Array.isArray(attempt.keys)) list.push(attempt);
      }
    } catch {}
    const old=this.read(this.key)?.run;
    if(old && !list.some(a=>a.id===old.id))list.push(old);
    return list.sort((a,b)=>(b.updated||b.id)-(a.updated||a.id));
  }
  load(){
    const book={grade:4,guest:{},history:{},errors:{},results:{},...this.read(this.key)};
    if(book.run){
      const id=this.prefix+book.run.id;
      try {
        if(!localStorage.getItem(id)) localStorage.setItem(id,JSON.stringify(book.run));
        delete book.run;
        localStorage.setItem(this.key,JSON.stringify(book));
      } catch {}
    }
    this.base=structuredClone(book);
    book.grade=this.read(this.key+':grade')??book.grade;
    this.base.grade=book.grade;
    // Old versions treated opening an explanation as a wrong answer.
    for(const [k,e] of Object.entries(book.errors)){
      if(e.first!=null)continue;
      const count=book.history[e.day]?.[k];
      if(count && count[0]>count[1]){
        count[0]--;
        count[2]=(count[2]||0)+1;
      }
      delete book.errors[k];
    }
    return book;
  }
  changed(run){
    return (this.read(this.prefix+run.id)?.revision||0)!==(run.revision||0);
  }
  save(book,run){
    if(run && JSON.stringify(run)!==this.snapshot){
      const key=this.prefix+run.id;
      const existing=this.read(key);
      if((existing?.revision||0)!==(run.revision||0))return false;
      if(!existing?.submitted) {
        const meta={revision:(run.revision||0)+1,updated:Date.now()};
        localStorage.setItem(key,JSON.stringify({...run,...meta}));
        Object.assign(run,meta);
      }
      this.snapshot=JSON.stringify(run);
    }
    const {run:ignore,grade,...data}=book;
    if(grade!==this.base.grade) {
      localStorage.setItem(this.key+':grade',JSON.stringify(grade));
      this.base.grade=grade;
    }
    const {grade:prev,...before}=this.base;
    if(JSON.stringify(data)===JSON.stringify(before))return true;
    const latest=this.read(this.key)||{};
    // Apply just this tab's changed entries. In particular never replace another
    // lesson's progress or the entire day when recording a single answer.
    for(const name of ['guest','results','errors','history']){
      const dest=latest[name]??={};
      for(const [k,v] of Object.entries(data[name])){
        const old=before[name]?.[k];
        if(JSON.stringify(old)===JSON.stringify(v))continue;
        if(name!=='history'||!dest[k])dest[k]=v;
        else for(const [q,counts] of Object.entries(v)){
          if(JSON.stringify(old?.[q])===JSON.stringify(counts))continue;
          const now=dest[k][q]||[];
          dest[k][q]=counts.map((n,i)=>(now[i]||0)+n-(old?.[q]?.[i]||0));
        }
      }
      for(const k of Object.keys(before[name]||{}))if(!(k in data[name]))delete dest[k];
    }
    if(data.lastRegular!==before.lastRegular)latest.lastRegular=data.lastRegular;
    localStorage.setItem(this.key,JSON.stringify(latest));
    this.base=structuredClone({grade,...data});
    return true;
  }
  clear(){
    for(const k of Object.keys(localStorage))if(k===this.key||k===this.key+':grade'||k.startsWith(this.prefix))localStorage.removeItem(k);
  }
};
