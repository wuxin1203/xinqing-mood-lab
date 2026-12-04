// 数据与时间处理：同一条记录供日记、洞察和长河共同使用。
export const SCHEMA_VERSION=2;
export const DEFAULT_PROFILE={nickname:'',spaceName:'我的小天地',theme:'original',autoMood:true,reducedMotion:false};
export const MOODS=['低落','烦躁','平静','不错','开心'];
export const COLORS=['#bbc7e0','#e4bda9','#cbdabf','#ebd399','#e9c275'];
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const uid=()=>globalThis.crypto?.randomUUID?.()||'entry-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export function dayKey(date){const d=new Date(date);return Number.isFinite(+d)?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:''}
export function localInput(date=new Date()){const d=new Date(date);return dayKey(d)+'T'+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
function iso(value,label){const d=new Date(value);if(!value||!Number.isFinite(+d))throw new Error(label+'无效，请在预览前填写正确日期。');return d.toISOString()}
function bounded(value,max=20000){return String(value??'').slice(0,max)}
export function normalizeEntry(raw,{now=new Date().toISOString(),imported=false,sourceLabel='外部导入'}={}){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('发现无法识别的记录，请检查文件格式。');
 const occurredAt=iso(raw.occurredAt||raw.date||raw.createdAt,'发生时间');
 const fullText=String(raw.text??raw.content??'');if(fullText.length>100000)throw new Error('单条记录超过 10 万字，请拆分后导入，未截断原文。');
 if(Array.isArray(raw.reflections)&&raw.reflections.some(x=>String(x.text||'').length>5000))throw new Error('单条回看补充超过 5000 字，请拆分后导入。');
 const value=raw.mood===null||raw.mood===undefined||raw.mood===''?null:Number(raw.mood);
 if(value!==null&&(!Number.isInteger(value)||value<1||value>5))throw new Error('心情必须是 1–5 或空值。');
 const intensity=raw.intensity==null||raw.intensity===''?null:Number(raw.intensity);
 if(intensity!==null&&(!Number.isInteger(intensity)||intensity<1||intensity>5))throw new Error('感受强度必须是 1–5 或空值。');
 const reflections=Array.isArray(raw.reflections)?raw.reflections.map(x=>({id:bounded(x.id||uid(),150),date:iso(x.date||now,'回看时间'),text:bounded(x.text,5000)})).filter(x=>x.text.trim()):[];
 const source=raw.source&&typeof raw.source==='object'?{type:bounded(raw.source.type||'import',30),label:bounded(raw.source.label||sourceLabel,200)}:{type:imported?'import':'manual',label:imported?sourceLabel:'自己记录'};
 return {id:bounded(raw.id||uid(),150),occurredAt,createdAt:iso(raw.createdAt||raw.date||now,'创建时间'),updatedAt:iso(raw.updatedAt||raw.createdAt||raw.date||now,'修改时间'),mood:value,intensity,tags:Array.isArray(raw.tags)?[...new Set(raw.tags.map(x=>bounded(x,60)).filter(Boolean))].slice(0,30):[],text:fullText,important:raw.important===true,chapter:bounded(raw.chapter,80),reflections,source};
}
export function blankState(){return {schemaVersion:2,profile:{...DEFAULT_PROFILE},entries:[],careFeedback:[]}}
export function normalizeState(raw){const state=blankState();if(raw&&typeof raw==='object'){
 const p=raw.profile||{};state.profile={...DEFAULT_PROFILE,nickname:bounded(p.nickname,30),spaceName:bounded(p.spaceName||DEFAULT_PROFILE.spaceName,40),theme:['original','forest','sky','night'].includes(p.theme)?p.theme:'original',autoMood:p.autoMood!==false,reducedMotion:p.reducedMotion===true};
 if(!Array.isArray(raw.entries))throw new Error('日记数据格式不正确，原数据已保留。');
 state.entries=raw.entries.map(x=>normalizeEntry(x));state.careFeedback=Array.isArray(raw.careFeedback)?raw.careFeedback:[];
 }return state}
export function migrateLegacy(entries,feedback=[]){if(!Array.isArray(entries))throw new Error('旧版记录格式无效，未自动修改。');return {...blankState(),entries:entries.map(x=>normalizeEntry(x)),careFeedback:Array.isArray(feedback)?feedback:[]}}

// 备份与导入：先验证整个批次，重复项跳过，冲突项作为副本保留。
function signature(e){return JSON.stringify([e.occurredAt,e.mood,e.intensity,[...e.tags].sort(),e.text,e.important,e.chapter,e.reflections.map(r=>[r.date,r.text])])}
export function mergeEntries(existing,incoming){const seen=new Set(existing.map(signature)),ids=new Set(existing.map(x=>x.id)),bySignature=new Map(existing.map(x=>[signature(x),x.id])),idMap=Object.create(null),added=[];let duplicates=0,conflicts=0;
 for(const item of incoming){const e=normalizeEntry(item);const sig=signature(e);if(seen.has(sig)){duplicates++;idMap[item.id]=bySignature.get(sig);continue}if(ids.has(e.id)){e.id=uid();conflicts++}idMap[item.id]=e.id;ids.add(e.id);seen.add(sig);bySignature.set(sig,e.id);added.push(e)}
 return {entries:[...existing,...added].sort((a,b)=>+new Date(b.occurredAt)-+new Date(a.occurredAt)),added:added.length,duplicates,conflicts,idMap};
}
export function parseImport(text,{filename='',defaultDate,sourceLabel='外部导入',splitText=false}={}){
 if(typeof text!=='string'||!text.trim())throw new Error('请先粘贴内容或选择文件。');
 if(new TextEncoder().encode(text).length>3*1024*1024)throw new Error('单次导入上限为 3 MB，请分批导入。');
 const jsonFile=/\.json$/i.test(filename),maybeJSON=/^[\s\uFEFF]*[\[{]/.test(text);let raw,profile=null,careFeedback=[];
 if(jsonFile||maybeJSON){try{raw=JSON.parse(text.replace(/^\uFEFF/,''))}catch(e){if(jsonFile)throw new Error('JSON 格式无效，尚未导入任何内容。')}}
 let items;
 if(raw!==undefined){
  if(Array.isArray(raw))items=raw;
  else if(Array.isArray(raw.entries)){items=raw.entries;profile=raw.profile||null;careFeedback=Array.isArray(raw.careFeedback)?raw.careFeedback:[];}
  else if(Array.isArray(raw.messages)){const content=raw.messages.filter(m=>['user','assistant','system'].includes(m.role)&&typeof m.content==='string').map(m=>(m.role==='assistant'?'AI':m.role==='user'?'我':'背景')+'：'+m.content).join('\n\n');if(!content)throw new Error('没有识别到可导入的文字消息。');items=[{text:content,occurredAt:defaultDate,source:{type:'ai-import',label:sourceLabel||'AI 对话导入'}}]}
  else throw new Error('支持心晴备份、记录数组，或带 messages 数组的文字对话 JSON。');
  if(items.length>2000)throw new Error('单次最多导入 2000 条记录，请分批处理。');
 }else{const blocks=splitText?text.split(/\r?\n\s*---\s*\r?\n/):[text];items=blocks.filter(x=>x.trim()).map(t=>({text:t.trim(),occurredAt:defaultDate,source:{type:'import',label:sourceLabel}}))}
 if(!items.length)throw new Error('未找到记录。');
 const entries=items.map((x,i)=>{try{return normalizeEntry(x,{imported:true,sourceLabel})}catch(e){throw new Error('第 '+(i+1)+' 条：'+e.message)}});
 return {entries,profile,careFeedback};
}

// 时间与统计：未记录和未标记心情均保留为空值。
export function rangeFor(scale,anchor=new Date()){const d=new Date(anchor);let start,end;
 if(scale==='day'){start=new Date(d.getFullYear(),d.getMonth(),d.getDate());end=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1)}
 else if(scale==='week'){start=new Date(d.getFullYear(),d.getMonth(),d.getDate()-6);end=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1)}
 else if(scale==='month'){start=new Date(d.getFullYear(),d.getMonth(),1);end=new Date(d.getFullYear(),d.getMonth()+1,1)}
 else{start=new Date(d.getFullYear(),0,1);end=new Date(d.getFullYear()+1,0,1)}return {start,end};
}
export const inRange=(e,start,end)=>+new Date(e.occurredAt)>=+start&&+new Date(e.occurredAt)<+end;
export function chartBuckets(entries,mode,anchor=new Date()){const {start,end}=rangeFor(mode,anchor);if(mode==='day')return entries.filter(e=>inRange(e,start,end)).sort((a,b)=>+new Date(a.occurredAt)-+new Date(b.occurredAt)).map(e=>({date:e.occurredAt,label:new Date(e.occurredAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}),value:e.mood,entries:[e]}));
 return Array.from({length:7},(_,i)=>{let d=new Date(start);d.setDate(d.getDate()+i);const a=entries.filter(e=>dayKey(e.occurredAt)===dayKey(d)),m=a.filter(e=>e.mood!==null);return {date:dayKey(d),label:(d.getMonth()+1)+'/'+d.getDate(),value:m.length?m.reduce((s,e)=>s+e.mood,0)/m.length:null,entries:a}})
}
export function triggerStats(entries){const counts=new Map();for(const e of entries)for(const tag of e.tags){const row=counts.get(tag)||{tag,count:0,entries:[],moods:[]};row.count++;row.entries.push(e);if(e.mood!==null)row.moods.push(e.mood);counts.set(tag,row)}return [...counts.values()].sort((a,b)=>b.count-a.count)}
export function filterEntries(entries,{search='',mood='',date='',tag='',important=false}={}){const q=search.trim().toLowerCase();return entries.filter(e=>(!q||[e.text,e.chapter,...e.tags,...e.reflections.map(r=>r.text)].join(' ').toLowerCase().includes(q))&&(!mood||(mood==='unknown'?e.mood===null:e.mood===Number(mood)))&&(!date||dayKey(e.occurredAt)===date)&&(!tag||e.tags.includes(tag))&&(!important||e.important)).sort((a,b)=>+new Date(b.occurredAt)-+new Date(a.occurredAt))}
