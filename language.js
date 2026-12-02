'use strict';
window.LuckyLanguage = (() => {
  const catalog=window.LuckyTranslations;
  const storageKey='luckyRunLanguages';
  let language='en',custom=Object.create(null),listener=()=>{};
  const messages=new Map(),editorInputs=new Map();
  try {
    const saved=JSON.parse(localStorage.getItem(storageKey));
    if(saved){if(['en','bm','kd'].includes(saved.language))language=saved.language;
      if(saved.custom&&typeof saved.custom==='object')for(const [key,value] of Object.entries(saved.custom))if(Object.hasOwn(catalog,key)&&typeof value==='string')custom[key]=value;
    }
  }catch{}
  const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const patterns=Object.keys(catalog).filter(key=>/\{\w+\}/.test(key)).map(key=>{
    const names=[];let cursor=0,pattern='^';
    for(const match of key.matchAll(/\{(\w+)\}/g)){pattern+=escape(key.slice(cursor,match.index))+'(.+?)';names.push(match[1]);cursor=match.index+match[0].length;}
    pattern+=escape(key.slice(cursor))+'$';return {key,names,regex:new RegExp(pattern)};
  });
  function translation(key){return language==='en'?key:language==='kd'?(custom[key]||catalog[key]||key):(catalog[key]||key);}
  function text(source){
    source=String(source);
    if(language==='en')return source;
    if(Object.hasOwn(catalog,source))return translation(source);
    for(const pattern of patterns){const match=source.match(pattern.regex);if(match){const values=Object.fromEntries(pattern.names.map((name,i)=>[name,match[i+1]]));return translation(pattern.key).replace(/\{(\w+)\}/g,(token,name)=>values[name]??token);}}
    return source;
  }
  function set(id,source){messages.set(id,source);const element=document.getElementById(id);if(element)element.textContent=text(source);}
  function apply(){
    document.documentElement.lang=language==='bm'?'ms':language==='kd'?'und':'en';
    document.querySelectorAll('[data-i18n]').forEach(element=>{element.textContent=text(element.dataset.i18n);});
    for(const [id,source] of messages)set(id,source);
    for(const [id,key] of [['playerName','Enter player name'],['newEventName','e.g. Annual Dinner']])document.getElementById(id).placeholder=text(key);
    document.getElementById('languageSelect').value=language;
  }
  function persist(){try{localStorage.setItem(storageKey,JSON.stringify({language,custom}));return true;}catch{document.getElementById('languageMessage').textContent='Browser storage unavailable. Language changes last only while this page is open.';return false;}}
  function renderEditor(){
    const editor=document.getElementById('kdEditor');editor.replaceChildren();editorInputs.clear();
    for(const [key,bm] of Object.entries(catalog)){
      const row=document.createElement('label'),english=document.createElement('strong'),reference=document.createElement('small'),input=document.createElement('input');
      english.textContent=key;reference.textContent='BM: '+bm;input.type='text';input.value=custom[key]||'';input.placeholder=bm;input.setAttribute('aria-label','KD: '+key);
      row.append(english,reference,input);editor.append(row);editorInputs.set(key,input);
    }
  }
  const tokens=source=>[...source.matchAll(/\{\w+\}/g)].map(m=>m[0]).sort().join('|');
  function saveKD(){
    const next=Object.create(null);
    for(const [key,input] of editorInputs){const value=input.value.trim();if(value&&tokens(value)!==tokens(key)){
      document.getElementById('languageMessage').textContent='Keep the same {placeholders} for: '+key;input.focus();return;
    }if(value)next[key]=value;}
    custom=next;apply();listener();if(persist())set('languageMessage','KD translations saved.');
  }
  document.getElementById('languageSelect').onchange=event=>{
    const next=event.target.value;if(!['en','bm','kd'].includes(next))return;
    language=next;apply();listener();persist();
  };
  document.getElementById('saveKD').onclick=saveKD;
  apply();renderEditor();
  return {text,set,onChange:callback=>{listener=callback;},saveKD};
})();
