'use strict';

// Attempts have independent keys. A tab may only write the revision it opened.
// The small per-profile journal tracks changes since this tab's last read.
globalThis.StudyJournal = class {
  constructor(key) {
    this.key=key;
    this.prefix=key+':run:';
    this.base={};
    // Keep failed writes visible to this tab, including after going home.
    this.pending=new Map();
  }
  read(key){
    try { return JSON.parse(this.pending.get(key)?.value ?? localStorage.getItem(key)); }
    catch { return null; }
  }
  write(key,data){
    const value=JSON.stringify(data);
    if(this.pending.has(key)){
      this.pending.get(key).value=value;
      return;
    }
    let previous;
    try {
      previous=localStorage.getItem(key);
      localStorage.setItem(key,value);
    } catch {
      this.pending.set(key,{previous,value});
    }
  }
  mergeEntries(latest,before,data){
    // Apply just this tab's changed entries. In particular never replace another
    // lesson's progress or the entire day when recording a single answer.
    // A deferred write can meet a first answer committed by another tab
    // while storage was full. Keep its result, error state and counters together.
    const duplicates=new Set(Object.keys(data.results||{}).filter(k=>
      !before.results?.[k] && latest.results?.[k]));
    for(const name of ['guest','results','errors','history']){
      const dest=latest[name]??={};
      for(const [k,v] of Object.entries(data[name]||{})){
        if(duplicates.has(k))continue;
        const old=before[name]?.[k];
        if(JSON.stringify(old)===JSON.stringify(v))continue;
        if(name!=='history')dest[k]=v;
        else for(const [q,counts] of Object.entries(v)){
          if(duplicates.has(q)||JSON.stringify(old?.[q])===JSON.stringify(counts))continue;
          dest[k]??={};
          const now=dest[k][q]||[];
          dest[k][q]=counts.map((n,i)=>(now[i]||0)+n-(old?.[q]?.[i]||0));
        }
      }
      for(const k of Object.keys(before[name]||{}))if(!duplicates.has(k)&&!(k in (data[name]||{})))delete dest[k];
    }
    if(data.lastRegular!==before.lastRegular)latest.lastRegular=data.lastRegular;
  }
  flush(){
    for(const [key,{previous,value}] of this.pending){
      try {
        const current=localStorage.getItem(key);
        if(current!==value){
          // Attempts and grade have their own keys. Only the shared journal
          // can be rebased, and only while the profile still exists.
          if(previous===undefined)return false;
          if(previous===current)localStorage.setItem(key,value);
          else {
            if(key!==this.key || current===null)return false;
            const before=JSON.parse(previous)||{}, data=JSON.parse(value), latest=JSON.parse(current);
            this.mergeEntries(latest,before,data);
            if(JSON.stringify(data.run)!==JSON.stringify(before.run)){
              const mirror=latest.run;
              if(!mirror || JSON.stringify(mirror)===JSON.stringify(before.run) ||
                 (mirror.id===data.run?.id && mirror.revision<data.run.revision)){
                latest.run=data.run;
              }
            }
            latest.grade=this.read(this.key+':grade')??latest.grade??data.grade;
            localStorage.setItem(key,JSON.stringify(latest));
          }
        }
        this.pending.delete(key);
      } catch { break; }
    }
    return true;
  }
  runs(){
    const list=[];
    const keys=new Set(this.pending.keys());
    try { for(const key of Object.keys(localStorage))keys.add(key); } catch {}
    for(const key of keys) {
      if(!key.startsWith(this.prefix))continue;
      const attempt=this.read(key);
      if(attempt && this.prefix+attempt.id===key && Array.isArray(attempt.keys)) list.push(attempt);
    }
    const old=this.read(this.key)?.run;
    if(old && !list.some(a=>a.id===old.id))list.push(old);
    return list.sort((a,b)=>(b.updated||b.id)-(a.updated||a.id));
  }
  load(){
    const book={grade:4,guest:{},history:{},errors:{},results:{},...this.read(this.key)};
    // The previous UI reads and edits one inline attempt. Import its edits
    // only when they derive from the same revision, never over a newer run.
    const legacy=book.run;
    delete book.run;
    if(legacy && Array.isArray(legacy.keys)){
      const key=this.prefix+legacy.id;
      const saved=this.read(key);
      if(!saved) this.write(key,legacy);
      else if(!saved.submitted && legacy.revision===saved.revision &&
              JSON.stringify(legacy)!==JSON.stringify(saved)){
        this.write(key,{...legacy,revision:(saved.revision||0)+1,updated:Date.now()});
      }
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
  ensureLegacyCopy(run){
    if(!run)return;
    const latest=this.read(this.key)||{};
    if(!latest.run || (latest.run.id===run.id && latest.run.revision!==run.revision)){
      this.write(this.key,{...latest,run});
    }
  }
  changed(run){
    return (this.read(this.prefix+run.id)?.revision||0)!==(run.revision||0);
  }
  save(book,run){
    if(!this.flush())return false;
    let mirror=false;
    if(run && JSON.stringify(run)!==this.snapshot){
      const key=this.prefix+run.id;
      const existing=this.read(key);
      if((existing?.revision||0)!==(run.revision||0))return false;
      if(!existing?.submitted) {
        const meta={revision:(run.revision||0)+1,updated:Date.now()};
        this.write(key,{...run,...meta});
        mirror=true;
        Object.assign(run,meta);
      }
      this.snapshot=JSON.stringify(run);
    }
    const {run:ignore,grade,...data}=book;
    if(grade!==this.base.grade) {
      this.write(this.key+':grade',grade);
      this.base.grade=grade;
    }
    const {grade:prev,...before}=this.base;
    if(!mirror && JSON.stringify(data)===JSON.stringify(before))return true;
    const latest=this.read(this.key)||{};
    this.mergeEntries(latest,before,data);
    if(mirror){
      // Keep the most recent unfinished attempt available after a rollback.
      latest.run=run.submitted ? this.runs().find(a=>!a.submitted) || run : run;
      latest.grade=grade;
    }
    this.write(this.key,latest);
    this.base=structuredClone({grade,...data});
    return true;
  }
  clear(){
    this.pending.clear();
    for(const k of Object.keys(localStorage))if(k===this.key||k===this.key+':grade'||k.startsWith(this.prefix))localStorage.removeItem(k);
  }
};
