/* Full-text search over the static index in idx/ (built by build_search.py).
   Two corpora: 'l' = every paragraph of the Library, 'p' = every passage in the topic index.
   Query syntax: words (all must appear; plurals match too), "exact phrases", prefix* and -excluded.
   Tokenizer, stopwords (from meta) and the shard hash must match build_search.py. */
(function(){
const W=typeof window!=='undefined'?window:globalThis;
const CFS=W.CFS=W.CFS||{};
const E=W.CFSEngine={};
const A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const AV=new Int8Array(128).fill(-1);for(let i=0;i<64;i++)AV[A.charCodeAt(i)]=i;

/* ---------- loading: every index file is a script that fills window.CFS[key] */
const pend={};
E.base='idx/';
E.loader=key=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=E.base+key+'.js';s.async=true;
  s.onload=()=>{s.remove();CFS[key]!==undefined?ok(CFS[key]):no(new Error('empty '+key))};s.onerror=()=>{s.remove();no(new Error('missing '+key))};document.head.appendChild(s)});
const get=key=>{if(CFS[key]!==undefined)return Promise.resolve(CFS[key]);return pend[key]||(pend[key]=E.loader(key).finally(()=>{delete pend[key]}))};
E.get=get;

/* ---------- text */
const norm=s=>String(s).replace(/æ/g,'ae').replace(/Æ/g,'Ae').replace(/œ/g,'oe').replace(/Œ/g,'Oe').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
const tokens=s=>(norm(String(s).replace(/\{p\. [^}]*\}|\[\^[^\]]*\]|[*\\]/g,'').replace(/[#|]/g,' ')).match(/[a-z0-9]+/g)||[]).filter(t=>t.length>1||/^\d$/.test(t));
E.norm=norm;E.tokens=tokens;
const fnv=w=>{let h=2166136261;for(let i=0;i<w.length;i++){h^=w.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return h};
function vints(s){const out=[];let v=0,sh=0;for(let i=0;i<s.length;i++){const c=AV[s.charCodeAt(i)];v|=(c&31)<<sh;if(c&32)sh+=5;else{out.push(v);v=0;sh=0}}return out}

/* ---------- meta */
let M=null,STOP=null,SEC0=null,PLEN=null,PCOLL=null,PVOL=null,PYEAR=null;
E.meta=async()=>{if(M)return M;M=await get('meta');STOP=new Set(M.stop);
  SEC0=Int32Array.from(M.secs,s=>s[2]);PLEN=Uint16Array.from(vints(M.plen));PCOLL=M.pcoll;PVOL=Int32Array.from(vints(M.pvol));PYEAR=Int32Array.from(vints(M.pyear),y=>y-1000);
  return M};
E.secOf=line=>{let lo=0,hi=SEC0.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(SEC0[m]<=line)lo=m;else hi=m-1}return lo};
E.lineColl=line=>M.vols[M.secs[E.secOf(line)][0]][1];
E.lineVol=line=>M.secs[E.secOf(line)][0];
E.passColl=n=>PCOLL[n];E.passVol=n=>PVOL[n];E.passYear=n=>PYEAR[n];

/* ---------- query parsing */
E.parse=function(q){const out={must:[],not:[],ignored:[],raw:q};const re=/(-?)"([^"]*)"?|(-?)(\S+)/g;let m;
  while((m=re.exec(q))){const neg=!!(m[1]||m[3]);let cl=null;
    if(m[2]!==undefined){const ts=tokens(m[2]);if(ts.length===1)cl=STOP.has(ts[0])?null:{type:'word',w:ts[0],exact:true};else if(ts.length)cl=phrase(ts);if(!cl&&m[2].trim())out.ignored.push('"'+m[2].trim()+'"')}
    else{const raw=m[4];
      if(/\*$/.test(raw)){const p=(norm(raw).match(/[a-z0-9]+/g)||[]).join('');if(p.length>=3)cl={type:'prefix',p};else out.ignored.push(raw)}
      else{const ts=tokens(raw);if(ts.length>1)cl=phrase(ts);else if(ts.length===1){if(STOP.has(ts[0]))out.ignored.push(raw);else cl={type:'word',w:ts[0]}}}}
    if(cl&&!(cl.type==='phrase'&&!cl.content.length))(neg?out.not:out.must).push(cl);else if(cl&&cl.type==='phrase')out.ignored.push(cl.toks.join(' '))}
  return out};
function phrase(ts){return {type:'phrase',toks:ts,content:ts.map((w,i)=>[w,i]).filter(([w])=>!STOP.has(w))}}

/* ---------- vocabulary */
/* plain words also match their plural: +s, +es after s/x/z/ch/sh/o, y -> ies; never for 1-2 letter words */
E.forms=(w,exact)=>exact||w.length<3||/^\d+$/.test(w)?[w]:[w,w+'s'].concat(/(s|x|z|ch|sh|o)$/.test(w)?[w+'es']:[],/[^aeiou]y$/.test(w)?[w.slice(0,-1)+'ies']:[]);
const vocab=async w=>{const b=M.vb[w.slice(0,2)];if(b==null)return null;return get('v/'+b)};
async function variants(cl,C){const k=C==='l'?0:1;
  if(cl.type==='prefix'){const d=await vocab(cl.p);if(!d)return [];
    const ws=Object.keys(d).filter(w=>w.startsWith(cl.p)&&d[w][k]>0).sort((a,b)=>d[b][k]-d[a][k]);cl.more=Math.max(cl.more||0,ws.length-60);return ws.slice(0,60)}
  const w=cl.w;const d=await vocab(w);if(!d)return [];
  const c=E.forms(w,cl.exact);
  return c.filter(x=>d[x]&&d[x][k]>0)}

/* ---------- postings */
const N_=C=>C==='l'?M.NL:M.NP,NX_=C=>C==='l'?(M.NLX||M.NL):(M.NPX||M.NP);
const cacheP={},cacheX={};
async function postings(w,C){const k=C+w;if(cacheP[k])return cacheP[k];const sh=await get(C+'i/'+(fnv(w)%N_(C)));const s=sh[w]||'';
  const v=vints(s);const ids=[],tf=[];let prev=-1;
  for(let i=0;i<v.length;){const a=v[i++];prev+=(a>>1)+1;ids.push(prev);tf.push(a&1?v[i++]+2:1)}
  return cacheP[k]={ids:Int32Array.from(ids),tf:Uint16Array.from(tf)}}
async function positions(w,C){const k=C+w;if(cacheX[k])return cacheX[k];const p=await postings(w,C);const sh=await get(C+'x/'+(fnv(w)%NX_(C)));
  const v=vints(sh[w]||'');const off=new Int32Array(p.ids.length+1);const pos=new Int32Array(v.length);let j=0;
  for(let i=0;i<p.ids.length;i++){off[i]=j;let a=0;for(let t=0;t<p.tf[i];t++){a+=v[j];pos[j]=a;j++}}off[p.ids.length]=j;
  return cacheX[k]={ids:p.ids,off,pos}}
function union(list){if(list.length===1)return list[0];const m=new Map();for(const p of list)for(let i=0;i<p.ids.length;i++)m.set(p.ids[i],(m.get(p.ids[i])||0)+p.tf[i]);
  const ids=Int32Array.from([...m.keys()].sort((a,b)=>a-b));const tf=new Uint16Array(ids.length);ids.forEach((id,i)=>tf[i]=Math.min(65535,m.get(id)));return {ids,tf}}
function inter(a,b){const ids=[],ta=[],tb=[];let i=0,j=0;while(i<a.ids.length&&j<b.ids.length){const x=a.ids[i],y=b.ids[j];if(x===y){ids.push(x);ta.push(i);tb.push(j);i++;j++}else if(x<y)i++;else j++}return {ids,ta,tb}}
const bsearch=(arr,x)=>{let lo=0,hi=arr.length-1;while(lo<=hi){const m=(lo+hi)>>1;if(arr[m]===x)return m;if(arr[m]<x)lo=m+1;else hi=m-1}return -1};

/* one clause -> {ids, tf, df, words, verify} */
async function clauseDocs(cl,C){
  if(cl.type!=='phrase'){const ws=await variants(cl,C);cl.words=(cl.words||[]).concat(ws.filter(w=>!(cl.words||[]).includes(w)));
    if(!ws.length)return {ids:new Int32Array(0),tf:new Uint16Array(0),df:0};const u=union(await Promise.all(ws.map(w=>postings(w,C))));return {ids:u.ids,tf:u.tf,df:u.ids.length}}
  const cw=cl.content;
  const ps=await Promise.all(cw.map(([w])=>postings(w,C)));
  let cand={ids:ps[0].ids,idx:[Array.from(ps[0].ids.keys())]};
  for(let k=1;k<ps.length;k++){const r=inter({ids:cand.ids},ps[k]);cand={ids:Int32Array.from(r.ids),idx:cand.idx.map(ix=>r.ta.map(t=>ix[t])).concat([r.tb])}}
  cl.verify=cw.length<cl.toks.length;   // stopwords inside the phrase are checked against the text later
  if(cw.length===1){const p=ps[0];return {ids:p.ids,tf:p.tf,df:p.ids.length}}
  const X=await Promise.all(cw.map(([w])=>positions(w,C)));
  const ids=[],tf=[];
  for(let d=0;d<cand.ids.length;d++){const lists=cw.map((_,k)=>{const i=cand.idx[k][d];return X[k].pos.subarray(X[k].off[i],X[k].off[i+1])});
    let hits=0;const o0=cw[0][1];
    for(const p of lists[0]){const st=p-o0;let ok=true;for(let k=1;k<cw.length&&ok;k++){if(bsearch(lists[k],st+cw[k][1])<0)ok=false}if(ok)hits++}
    if(hits){ids.push(cand.ids[d]);tf.push(hits)}}
  return {ids:Int32Array.from(ids),tf:Uint16Array.from(tf),df:ids.length}}

/* ---------- run a parsed query on one corpus: ranked doc numbers with scores */
E.run=async function(Q,C){await E.meta();const N=C==='l'?M.nlines:M.np;
  if(!Q.must.length)return {docs:[],total:0};
  const sets=await Promise.all(Q.must.map(cl=>clauseDocs(cl,C)));
  const order=sets.map((s,i)=>i).sort((a,b)=>sets[a].ids.length-sets[b].ids.length);
  let ids=sets[order[0]].ids;
  for(const i of order.slice(1)){if(!ids.length)break;ids=Int32Array.from(inter({ids},sets[i]).ids)}
  if(Q.not.length&&ids.length){const nots=await Promise.all(Q.not.map(cl=>clauseDocs(cl,C)));const bad=new Set();for(const s of nots)for(const x of s.ids)bad.add(x);ids=ids.filter(x=>!bad.has(x))}
  const sc=new Float64Array(ids.length);const k1=1.2,b=C==='l'?0.75:0.3,avg=C==='l'?M.avgl:60;
  for(const s of sets){const idf=Math.log(1+(N-s.df+0.5)/(s.df+0.5));let j=0;
    for(let i=0;i<ids.length;i++){while(s.ids[j]<ids[i])j++;const tf=s.tf[j];const len=C==='l'?Math.max(1,PLEN[ids[i]]):avg;sc[i]+=idf*tf*(k1+1)/(tf+k1*(1-b+b*len/avg))}}
  const docs=Array.from(ids,(id,i)=>[id,sc[i]]);
  return {docs,total:docs.length,verify:Q.must.some(c=>c.type==='phrase'&&(c.verify||c.content.length===1))}};

/* exact check of every phrase against a text (used for phrases with common words in them) */
E.phraseOk=function(Q,text){const ph=Q.must.filter(c=>c.type==='phrase');if(!ph.length)return true;const ts=tokens(text);
  return ph.every(c=>{const L=c.toks.length;outer:for(let i=0;i+L<=ts.length;i++){for(let k=0;k<L;k++)if(ts[i+k]!==c.toks[k])continue outer;return true}return false})};

/* regex that marks the query's words in display text */
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const GAP="[^A-Za-z0-9]+(?:[A-Za-z][^A-Za-z0-9]+)?";
E.markRe=function(Q){const parts=[];
  for(const c of Q.must){if(c.type==='phrase')parts.push(c.toks.map(reEsc).join(GAP));else if(c.type==='prefix')parts.push(reEsc(c.p)+'[a-z0-9]*');else (c.words&&c.words.length?c.words:[c.w]).forEach(w=>parts.push(reEsc(w)))}
  if(!parts.length)return null;parts.sort((a,b)=>b.length-a.length);
  return new RegExp('(?<![A-Za-z0-9])(?:'+parts.join('|')+')(?![A-Za-z0-9])','gi')};
})();
