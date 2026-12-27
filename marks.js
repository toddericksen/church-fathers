/* Marks: highlights and saved passages, sorted with labels (each label is a notebook), with notes.
   Kept in this browser (localStorage "cfm-v1") and, once connected, synced to a private gist in the
   reader's GitHub account so every device sees the same notebooks.

   A mark is one of
     {k:'h', s:'lib', vol, sec, P:[{l,q,n}], x, w, m}   a highlight in the Library (line l of the section,
                                                       the words q, their n-th occurrence in that line)
     {k:'h', s:'pas', pid, r, P:[{q,n}], x}            a highlight inside a topic passage's quotation
     {k:'p', s:'pas', pid, r, t, x}                    a whole saved passage (the old Study list)
   plus note, L (label ids), c (created), u (updated); a deleted mark keeps only {id, d, u} so the
   deletion syncs. Labels are {id, n (name), c (color index), u}. Merging keeps the newer copy of each. */
(function(){
'use strict';
const KEY='cfm-v1',SYNC='cfm-sync',VIEW='cfm-view',OLD='cfi-saved',FILE='church-fathers-notebooks.json';
const COLORS=[['Gold','#e3b341'],['Sage','#86b96e'],['Sky','#6fa8d6'],['Rose','#de8797'],['Amber','#ec9b55'],['Lilac','#a68bd3'],['Teal','#4fb3a5'],['Stone','#ada397']];
const DEF='#e3b341';
const now=()=>Date.now();
const uid=()=>now().toString(36)+Math.random().toString(36).slice(2,8);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const lsGet=(k,d)=>{try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};

/* ---------- store */
let S=null;
function blank(){return {v:1,labels:{},marks:{}}}
function load(){S=lsGet(KEY,null);
  if(!S||typeof S!=='object'||!S.marks){S=blank();migrate();lsSet(KEY,S)}
  S.labels=S.labels||{};S.marks=S.marks||{}}
function migrate(){// the Study list: [{r, t, n, at}] saved passages with notes
  const old=lsGet(OLD,[]);if(!Array.isArray(old))return;
  old.forEach(it=>{if(!it||!it.r||it.r.id==null)return;const id='sl'+it.r.id,t=it.at||now();
    S.marks[id]={id,k:'p',s:'pas',pid:it.r.id,r:it.r,t:it.t||'',x:it.r.q||'',note:String(it.n||''),L:[],c:t,u:t}})}
load();
const subs=new Set();
function emit(why){subs.forEach(f=>{try{f(why)}catch(e){console.error(e)}});count()}
function persist(fromSync){if(!lsSet(KEY,S))toast('Your browser would not save this. Its storage may be full.');emit(fromSync?'sync':'local');if(!fromSync)schedule()}
const live=()=>Object.values(S.marks).filter(m=>!m.d);
const liveLabels=()=>Object.values(S.labels).filter(l=>!l.d).sort((a,b)=>a.n.localeCompare(b.n,undefined,{sensitivity:'base'}));
function add(m){m.id=m.id||uid();m.c=m.u=now();m.L=(m.L||[]).slice();m.note=m.note||'';S.marks[m.id]=m;persist();return m}
function update(id,patch){const m=S.marks[id];if(!m||m.d)return null;Object.assign(m,patch);m.u=now();persist();return m}
function remove(id){if(!S.marks[id])return;S.marks[id]={id,d:now(),u:now()};persist()}
function addLabel(name,color){name=String(name||'').trim();if(!name)return null;
  const ex=liveLabels().find(l=>l.n.toLowerCase()===name.toLowerCase());if(ex)return ex;
  const used=new Set(liveLabels().map(l=>l.c));const order=[1,2,3,4,5,6,7,0];let c=order.find(i=>!used.has(i));if(c==null)c=order[liveLabels().length%order.length];if(color!=null)c=color;
  const l={id:uid(),n:name,c,u:now()};S.labels[l.id]=l;persist();return l}
function updateLabel(id,patch){const l=S.labels[id];if(!l||l.d)return;Object.assign(l,patch);l.u=now();persist()}
function removeLabel(id){if(!S.labels[id])return;const t=now();S.labels[id]={id,d:t,u:t};
  live().forEach(m=>{if((m.L||[]).includes(id)){m.L=m.L.filter(x=>x!==id);m.u=t}});persist()}
const colorOf=m=>{const l=(m.L||[]).map(id=>S.labels[id]).find(l=>l&&!l.d);return l?(COLORS[l.c]||COLORS[0])[1]:DEF};
const labelColor=l=>(COLORS[l.c]||COLORS[0])[1];
const savedPassage=pid=>live().find(m=>m.k==='p'&&m.pid===pid)||null;
function togglePassage(r,topic){const m=savedPassage(r.id);if(m){remove(m.id);return null}
  return add({k:'p',s:'pas',pid:r.id,r,t:topic||((r.t||[])[0])||'',x:r.q||''})}
function count(){const n=live().length;document.querySelectorAll('#msc').forEach(e=>e.textContent=n?' ('+n.toLocaleString('en-US')+')':'')}

/* where a mark comes from, and a link back to it */
function linkFor(m){if(m.s==='lib')return 'read.html#'+m.vol+'/s'+m.sec+'/l'+((m.P&&m.P[0]&&m.P[0].l)||0)+'/m'+m.id;
  const t=(m.t||((m.r&&m.r.t)||[])[0]||'').toLowerCase();return 'index.html#'+(t||'')+'/'+m.pid}
function volName(v){const a=/^anf0?(\d+)$/.exec(v||'');if(a)return 'ANF '+a[1];const n=/^npnf([12])(\d\d)$/.exec(v||'');if(n)return 'NPNF '+n[1]+'.'+(+n[2]);return ''}
function whereOf(m){if(m.s==='lib')return {who:m.w||volName(m.vol)||'Library',meta:m.m||''};
  const r=m.r||{};const pg=r.pg?(', p. '+r.pg):'';return {who:r.w||'',meta:[r.k,(volName(r.v)||'')+pg].filter(Boolean).join(' · ')}}

/* view filter shared by the pages: which highlights to paint */
let V=Object.assign({label:'all',show:true},lsGet(VIEW,{}));
function setView(p){Object.assign(V,p);lsSet(VIEW,V);emit('view')}
function visible(m){if(!V.show)return false;if(V.label==='all')return true;if(V.label==='none')return !(m.L||[]).some(id=>S.labels[id]&&!S.labels[id].d);return (m.L||[]).includes(V.label)}

/* ---------- text anchoring: normalized text of an element, skipping footnote numbers and the like */
function textmap(el,skip){const s=[],map=[];let sp=null;
  const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode(n){if(skip){const p=n.parentElement&&n.parentElement.closest(skip);if(p&&el.contains(p))return NodeFilter.FILTER_REJECT}return NodeFilter.FILTER_ACCEPT}});
  let n;while((n=w.nextNode())){const d=n.data;for(let i=0;i<d.length;i++){const c=d.charCodeAt(i);
      if(c===32||c===10||c===9||c===13||c===160){if(s.length&&!sp)sp=[n,i];continue}
      if(sp){s.push(' ');map.push(sp);sp=null}s.push(d[i]);map.push([n,i])}}
  return {s:s.join(''),map}}
const norm=t=>String(t||'').replace(/\s+/g,' ').trim();
function findNth(str,q,n){let i=-1;for(let k=0;k<=n;k++){i=str.indexOf(q,i+1);if(i<0)return -1}return i}
function paint(el,q,n,m,skip){q=norm(q);if(!q)return 0;const tm=textmap(el,skip);let i=findNth(tm.s,q,n||0);if(i<0)i=tm.s.indexOf(q);if(i<0)return 0;
  const byNode=new Map();for(let k=i;k<i+q.length;k++){const [nd,off]=tm.map[k];const r=byNode.get(nd);if(!r)byNode.set(nd,[off,off+1]);else r[1]=off+1}
  let c=0;byNode.forEach(([a,b],nd)=>{if(!nd.parentNode)return;const r=document.createRange();r.setStart(nd,a);r.setEnd(nd,b);const sp=document.createElement('span');
    sp.className='um';sp.dataset.m=m.id;sp.style.setProperty('--um',colorOf(m));sp.title=(m.note?m.note.slice(0,120):'')||labelNames(m)||'Your highlight';try{r.surroundContents(sp);c++}catch(e){}});
  return c}
function unpaint(root){root.querySelectorAll('span.um').forEach(sp=>sp.replaceWith(...sp.childNodes));root.normalize()}
/* the selected words inside each block a range touches: [{block, q, n}] */
function capture(range,blocks,skip){const out=[];
  for(const b of blocks){if(!range.intersectsNode(b))continue;const tm=textmap(b,skip);let a=-1,z=-1;
    for(let i=0;i<tm.map.length;i++){const [nd,off]=tm.map[i];let inS;try{inS=range.comparePoint(nd,off)!==-1&&range.comparePoint(nd,off+1)!==1}catch(e){inS=false}
      if(inS){if(a<0)a=i;z=i+1}else if(a>=0)break}
    if(a<0)continue;while(a<z&&tm.s[a]===' ')a++;while(z>a&&tm.s[z-1]===' ')z--;if(z<=a)continue;
    const q=tm.s.slice(a,z);let n=0,j=tm.s.indexOf(q);while(j>=0&&j<a){n++;j=tm.s.indexOf(q,j+1)}
    out.push({block:b,q,n})}
  return out}
const labelNames=m=>(m.L||[]).map(id=>S.labels[id]).filter(l=>l&&!l.d).map(l=>l.n).join(', ');

/* ---------- styles for highlights, the selection bubble and the editor */
const css=`
span.um{background:color-mix(in srgb,var(--um,${DEF}) 38%,transparent);box-shadow:inset 0 -2px 0 color-mix(in srgb,var(--um,${DEF}) 85%,transparent);border-radius:2px;cursor:pointer;-webkit-box-decoration-break:clone;box-decoration-break:clone}
span.um:hover,span.um.on{background:color-mix(in srgb,var(--um,${DEF}) 60%,transparent)}
span.um.flash{animation:umf 1.6s ease-out 1}
@keyframes umf{0%,40%{outline:3px solid color-mix(in srgb,var(--um,${DEF}) 90%,transparent);outline-offset:1px}100%{outline:3px solid transparent}}
.mk-bub{position:absolute;z-index:60;display:flex;gap:4px;padding:4px;border-radius:999px;background:var(--ink,#2a211b);box-shadow:0 6px 20px rgba(0,0,0,.25)}
.mk-bub button{min-height:38px;padding:0 16px;border:0;border-radius:999px;background:transparent;color:var(--bg,#fff);font:600 15px var(--serif,Georgia,serif);cursor:pointer;display:inline-flex;align-items:center;gap:8px}
.mk-bub button:hover{background:color-mix(in srgb,var(--bg,#fff) 16%,transparent)}
.mk-bub button i{width:12px;height:12px;border-radius:50%;background:${DEF};box-shadow:0 0 0 2px color-mix(in srgb,var(--bg,#fff) 30%,transparent)}
.mk-ed{position:fixed;z-index:70;width:min(400px,calc(100vw - 24px));max-height:min(78vh,640px);overflow:auto;background:var(--bg,#fff);color:var(--ink,#2a211b);border:1px solid var(--rule,#e9e2d8);border-radius:10px;box-shadow:0 18px 50px rgba(0,0,0,.22);padding:16px 18px 14px;font:16px/1.45 var(--serif,Georgia,serif)}
.mk-ed .mk-k{font:400 13px/1.3 var(--caps,serif);letter-spacing:.1em;color:var(--acc,#9e3d22);margin:0 0 6px}
.mk-ed .mk-x{margin:0 0 12px;font-style:italic;color:var(--ink2,#4a3f36);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.mk-ed .mk-h{font:400 13px/1.3 var(--caps,serif);letter-spacing:.1em;color:var(--mut,#7a6d60);margin:10px 0 8px}
.mk-lbs{display:flex;flex-wrap:wrap;gap:6px}
.mk-lb{display:inline-flex;align-items:center;gap:7px;min-height:34px;padding:0 12px;border:1px solid var(--rule,#e9e2d8);border-radius:999px;background:var(--bg,#fff);color:var(--ink,#2a211b);font:15px var(--serif,Georgia,serif);cursor:pointer}
.mk-lb i{width:10px;height:10px;border-radius:50%;background:var(--c)}
.mk-lb.on{border-color:var(--c);background:color-mix(in srgb,var(--c) 22%,var(--bg,#fff))}
.mk-lb.on::after{content:"\\2713";font-size:13px;color:var(--ink2,#4a3f36)}
.mk-new{display:flex;gap:6px;margin-top:8px}
.mk-new input{flex:1;min-width:0;height:38px;border:1px solid var(--rule,#e9e2d8);border-radius:999px;padding:0 14px;font:15px var(--serif,Georgia,serif);background:var(--bg,#fff);color:var(--ink,#2a211b)}
.mk-new button,.mk-foot button,.mk-foot a{min-height:38px;padding:0 14px;border:1px solid var(--rule,#e9e2d8);border-radius:999px;background:var(--bg,#fff);color:var(--ink,#2a211b);font:15px var(--serif,Georgia,serif);cursor:pointer;display:inline-flex;align-items:center;text-decoration:none}
.mk-ed textarea{width:100%;min-height:84px;box-sizing:border-box;border:1px solid var(--rule,#e9e2d8);border-radius:8px;padding:10px 12px;font:15.5px/1.5 var(--serif,Georgia,serif);background:var(--bg,#fff);color:var(--ink,#2a211b);resize:vertical}
.mk-ed textarea:focus,.mk-new input:focus{outline:none;border-color:var(--acc,#9e3d22);box-shadow:0 0 0 1px var(--acc,#9e3d22)}
.mk-foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:12px}
.mk-foot .mk-del{border-color:transparent;color:var(--acc,#9e3d22);padding:0 4px;text-decoration:underline;text-underline-offset:3px}
.mk-foot .mk-done{margin-left:auto;background:var(--acc,#9e3d22);border-color:var(--acc,#9e3d22);color:var(--accink,#fff)}
.mk-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:80;background:var(--ink,#2a211b);color:var(--bg,#fff);padding:10px 18px;border-radius:999px;font:15px var(--serif,Georgia,serif);opacity:0;transition:opacity .2s;pointer-events:none}
.mk-toast.on{opacity:1}
@media(max-width:700px){.mk-ed{left:0!important;right:0!important;bottom:0!important;top:auto!important;width:100%;max-height:72vh;border-radius:14px 14px 0 0;padding-bottom:calc(14px + env(safe-area-inset-bottom))}}
`;
function injectCss(){if(document.getElementById('mk-css'))return;const st=document.createElement('style');st.id='mk-css';st.textContent=css;document.head.appendChild(st)}
injectCss();
let tt=null;function toast(msg){let t=document.querySelector('.mk-toast');if(!t){t=document.createElement('div');t.className='mk-toast';t.setAttribute('role','status');document.body.appendChild(t)}
  t.textContent=msg;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),1900)}

/* ---------- select to highlight */
const scopes=[];let bub=null,pending=null;
function selectable(sel,make){scopes.push({sel,make});ensureBubble()}
function ensureBubble(){if(bub)return;bub=document.createElement('div');bub.className='mk-bub';bub.hidden=true;
  bub.innerHTML='<button type="button" data-a="hl"><i></i>Highlight</button>';document.body.appendChild(bub);
  bub.addEventListener('mousedown',e=>e.preventDefault());bub.addEventListener('touchstart',e=>{},{passive:true});
  bub.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!pending)return;const {range,scope,el}=pending;
    let draft=null;try{draft=scope.make(range,el)}catch(err){console.error(err)}
    hideBubble();const sel=getSelection();if(sel)sel.removeAllRanges();
    if(!draft){toast('Select words inside one passage to highlight them.');return}
    const rect=range.getBoundingClientRect();const m=add(Object.assign({k:'h',L:[]},draft));
    if(V.label!=='all'||!V.show)setView({label:'all',show:true});
    edit(m.id,rect)});
  let t=null;const check=()=>{clearTimeout(t);t=setTimeout(onSel,140)};
  document.addEventListener('selectionchange',check);document.addEventListener('mouseup',check);document.addEventListener('touchend',check);
  window.addEventListener('scroll',()=>{if(!bub.hidden&&pending)place(pending.range)},{passive:true})}
function onSel(){const sel=getSelection();if(!sel||sel.isCollapsed||!sel.rangeCount){hideBubble();return}
  const range=sel.getRangeAt(0);if(!norm(range.toString())){hideBubble();return}
  const a=range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement,z=range.endContainer.nodeType===1?range.endContainer:range.endContainer.parentElement;
  for(const sc of scopes){const ea=a&&a.closest(sc.sel),ez=z&&z.closest(sc.sel);if(ea&&ea===ez){pending={range:range.cloneRange(),scope:sc,el:ea};place(range);bub.hidden=false;return}}
  hideBubble()}
function place(range){const r=range.getBoundingClientRect();const w=bub.offsetWidth||130;let x=r.left+r.width/2-w/2+scrollX;x=Math.max(scrollX+8,Math.min(x,scrollX+innerWidth-w-8));
  const touch=matchMedia('(pointer:coarse)').matches;let y=(touch?r.bottom+14:r.top-52)+scrollY;if(!touch&&r.top<70)y=r.bottom+10+scrollY;bub.style.left=x+'px';bub.style.top=y+'px'}
function hideBubble(){if(bub)bub.hidden=true;pending=null}

/* ---------- the editor: labels and a note for one mark */
let ed=null,edId=null,edT=null;
function edit(id,anchor){const m=S.marks[id];if(!m||m.d)return;closeEditor();edId=id;
  ed=document.createElement('div');ed.className='mk-ed';ed.setAttribute('role','dialog');ed.setAttribute('aria-label','Labels and note');document.body.appendChild(ed);
  renderEditor();positionEditor(anchor);
  document.querySelectorAll('span.um[data-m="'+id+'"]').forEach(s=>s.classList.add('on'));
  setTimeout(()=>{document.addEventListener('mousedown',outside,true);document.addEventListener('keydown',escKey)},0)}
function renderEditor(){const m=S.marks[edId];if(!m||m.d||!ed){closeEditor();return}
  const ls=liveLabels();const has=new Set(m.L||[]);
  ed.innerHTML='<p class="mk-k">'+(m.k==='p'?'Saved passage':'Highlight')+'</p><p class="mk-x">'+esc((m.k==='p'?'“':'“')+(m.x||'').slice(0,320)+'”')+'</p>'
    +'<p class="mk-h">Labels</p><div class="mk-lbs">'+(ls.length?ls.map(l=>'<button type="button" class="mk-lb'+(has.has(l.id)?' on':'')+'" data-l="'+l.id+'" style="--c:'+labelColor(l)+'" aria-pressed="'+has.has(l.id)+'"><i></i>'+esc(l.n)+'</button>').join(''):'<span style="color:var(--mut,#7a6d60);font-size:15px">No labels yet. Make your first one below.</span>')+'</div>'
    +'<form class="mk-new"><input type="text" placeholder="New label, like Temple" aria-label="New label" maxlength="60"><button type="submit">Add</button></form>'
    +'<p class="mk-h">Note</p><textarea placeholder="Your thoughts on this" aria-label="Note">'+esc(m.note||'')+'</textarea>'
    +'<div class="mk-foot"><button type="button" class="mk-del">'+(m.k==='p'?'Remove from notebooks':'Remove highlight')+'</button><a href="notebooks.html'+((m.L||[])[0]?'#'+m.L[0]:'')+'">Notebooks</a><button type="button" class="mk-done">Done</button></div>';
  ed.querySelectorAll('.mk-lb').forEach(b=>b.addEventListener('click',()=>{const cur=S.marks[edId];if(!cur)return;const L=new Set(cur.L||[]);
    if(L.has(b.dataset.l))L.delete(b.dataset.l);else L.add(b.dataset.l);update(edId,{L:[...L]});renderEditor()}));
  ed.querySelector('.mk-new').addEventListener('submit',e=>{e.preventDefault();const inp=e.target.querySelector('input');const l=addLabel(inp.value);if(!l)return;
    const cur=S.marks[edId];if(cur&&!(cur.L||[]).includes(l.id))update(edId,{L:(cur.L||[]).concat(l.id)});renderEditor();const ni=ed&&ed.querySelector('.mk-new input');if(ni)ni.focus()});
  const ta=ed.querySelector('textarea');ta.addEventListener('input',()=>{clearTimeout(edT);const v=ta.value,id=edId;edT=setTimeout(()=>update(id,{note:v}),400)});
  ed.querySelector('.mk-del').addEventListener('click',()=>{const id=edId;flushNote();closeEditor();remove(id);toast(m.k==='p'?'Removed from your notebooks':'Highlight removed')});
  ed.querySelector('.mk-done').addEventListener('click',()=>{flushNote();closeEditor()})}
function flushNote(){if(!ed)return;const ta=ed.querySelector('textarea');clearTimeout(edT);const m=S.marks[edId];if(ta&&m&&!m.d&&ta.value!==(m.note||''))update(edId,{note:ta.value})}
function positionEditor(anchor){if(!ed)return;if(matchMedia('(max-width:700px)').matches)return;
  let r=anchor&&anchor.getBoundingClientRect?anchor.getBoundingClientRect():anchor;if(!r||(!r.width&&!r.height&&!r.top))r={left:innerWidth/2-200,right:innerWidth/2+200,top:120,bottom:120};
  const w=ed.offsetWidth,h=ed.offsetHeight;let x=Math.min(Math.max(12,r.left),innerWidth-w-12);let y=r.bottom+10;if(y+h>innerHeight-12)y=Math.max(12,r.top-h-10);
  ed.style.left=x+'px';ed.style.top=y+'px'}
function outside(e){if(ed&&!ed.contains(e.target)&&!e.target.closest('span.um')){flushNote();closeEditor()}}
function escKey(e){if(e.key==='Escape'){flushNote();closeEditor()}}
function closeEditor(){document.removeEventListener('mousedown',outside,true);document.removeEventListener('keydown',escKey);
  if(ed)ed.remove();ed=null;document.querySelectorAll('span.um.on').forEach(s=>s.classList.remove('on'));edId=null}
document.addEventListener('click',e=>{const sp=e.target.closest('span.um');if(!sp)return;const sel=getSelection();if(sel&&!sel.isCollapsed)return;
  e.preventDefault();e.stopPropagation();edit(sp.dataset.m,sp)},true);
subs.add(why=>{if(ed&&edId){const m=S.marks[edId];if(!m||m.d)closeEditor();else if(why==='sync')renderEditor()}});

/* ---------- sync with a private gist */
let C=lsGet(SYNC,{});let busy=false,again=false,timer=null;const ssubs=new Set();
const syncState=()=>({on:!!C.t,login:C.login||'',busy,at:C.at||0,err:C.err||'',gist:C.g||''});
const semit=()=>ssubs.forEach(f=>{try{f(syncState())}catch(e){}});
const saveC=()=>lsSet(SYNC,C);
async function gh(path,opt){const r=await fetch('https://api.github.com'+path,Object.assign({cache:'no-store'},opt||{},{headers:Object.assign({'Authorization':'Bearer '+C.t,'Accept':'application/vnd.github+json'},opt&&opt.body?{'Content-Type':'application/json'}:{})}));
  if(r.status===401)throw new Error('GitHub refused the token. It may have expired or been revoked; paste a new one.');
  if(r.status===403||r.status===429){const rem=r.headers.get('x-ratelimit-remaining');throw new Error(rem==='0'?'GitHub’s hourly limit was reached. Sync will try again later.':'GitHub would not allow this. Check that the token has gist access.')}
  return r}
const canon=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((a,x)=>(a[x]=v[x],a),{}):v);
function merge(a,b){const out={v:1,labels:{},marks:{}};for(const part of ['labels','marks']){const A=(a&&a[part])||{},B=(b&&b[part])||{};
    for(const id of new Set([...Object.keys(A),...Object.keys(B)])){const x=A[id],y=B[id];out[part][id]=!x?y:!y?x:((y.u||0)>(x.u||0)?y:x)}}
  return out}
async function readGist(){const r=await gh('/gists/'+C.g);if(r.status===404)return null;if(!r.ok)throw new Error('GitHub answered '+r.status+' when reading your notebooks.');
  const g=await r.json();const f=g.files&&g.files[FILE];if(!f)return {v:1,labels:{},marks:{}};
  let txt=f.content;if(f.truncated&&f.raw_url){const rr=await fetch(f.raw_url,{cache:'no-store'});txt=await rr.text()}
  try{const d=JSON.parse(txt||'{}');return {v:1,labels:d.labels||{},marks:d.marks||{}}}catch(e){throw new Error('The notebooks file in your gist is not valid JSON.')}}
async function findGist(){for(let p=1;p<=10;p++){const r=await gh('/gists?per_page=100&page='+p);if(!r.ok)throw new Error('GitHub answered '+r.status+' when listing your gists.');
    const xs=await r.json();const g=xs.find(x=>x.files&&x.files[FILE]);if(g)return g.id;if(xs.length<100)break}return null}
async function createGist(data){const r=await gh('/gists',{method:'POST',body:JSON.stringify({description:'Church Fathers Study Index notebooks (highlights, labels and notes)',public:false,files:{[FILE]:{content:JSON.stringify(data)}}})});
  if(!r.ok)throw new Error('GitHub answered '+r.status+' when creating the notebooks gist.');return (await r.json()).id}
async function writeGist(data){const r=await gh('/gists/'+C.g,{method:'PATCH',body:JSON.stringify({files:{[FILE]:{content:JSON.stringify(data)}}})});
  if(!r.ok)throw new Error('GitHub answered '+r.status+' when saving your notebooks.')}
async function syncNow(){if(!C.t)return false;if(busy){again=true;return false}busy=true;C.err='';semit();
  try{const local={v:1,labels:S.labels,marks:S.marks};
    if(!C.g){C.g=await findGist();if(!C.g){C.g=await createGist(local);C.at=now();saveC();return true}saveC()}
    let remote=await readGist();if(remote===null){C.g=await createGist(local);C.at=now();saveC();return true}
    const merged=merge(local,remote);
    if(canon(merged)!==canon(local)){const cur={v:1,labels:S.labels,marks:S.marks};const m2=merge(merged,cur);S=Object.assign(blank(),m2);lsSet(KEY,S);emit('sync')}
    if(canon({labels:S.labels,marks:S.marks})!==canon({labels:remote.labels,marks:remote.marks}))await writeGist({v:1,app:'church-fathers-study-index',saved:new Date().toISOString(),labels:S.labels,marks:S.marks});
    C.at=now();saveC();return true}
  catch(e){C.err=e.message||String(e);saveC();return false}
  finally{busy=false;semit();if(again){again=false;schedule(400)}}}
function schedule(ms){if(!C.t)return;clearTimeout(timer);timer=setTimeout(syncNow,ms==null?2500:ms)}
async function connect(token){token=String(token||'').trim();if(!token)throw new Error('Paste the token first.');
  const prev=C;C={t:token};let r;try{r=await gh('/user')}catch(e){C=prev;throw e}
  if(!r.ok){C=prev;throw new Error('GitHub answered '+r.status+'. Check the token.')}
  const u=await r.json();C.login=u.login||'';saveC();semit();const ok=await syncNow();if(!ok)throw new Error(C.err||'Sync failed.');return syncState()}
function disconnect(){C={};lsSet(SYNC,C);semit()}
window.addEventListener('storage',e=>{if(e.key===KEY){load();emit('sync')}else if(e.key===SYNC){C=lsGet(SYNC,{});semit()}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&C.t&&now()-(C.at||0)>60000)syncNow()});
if(C.t)setTimeout(syncNow,900);

/* export and import (a file of every label and mark) */
function exportData(){return {app:'church-fathers-study-index',kind:'notebooks',v:1,exported:new Date().toISOString(),labels:S.labels,marks:S.marks}}
function importData(d){let add=0,upd=0;
  if(d&&Array.isArray(d.items)){// a Study list export
    d.items.forEach(it=>{if(!it||!it.r)return;const ex=savedPassage(it.r.id);if(ex){if(it.n&&!ex.note){ex.note=String(it.n);ex.u=now();upd++}return}
      const id='sl'+it.r.id+'-'+uid();S.marks[id]={id,k:'p',s:'pas',pid:it.r.id,r:it.r,t:it.t||'',x:it.r.q||'',note:String(it.n||''),L:[],c:it.at||now(),u:now()};add++})}
  else if(d&&d.marks){const before=Object.keys(S.marks).length;const merged=merge({labels:S.labels,marks:S.marks},{labels:d.labels||{},marks:d.marks||{}});
    add=Object.keys(merged.marks).length-before;S=Object.assign(blank(),merged)}
  else throw new Error('That file is not a notebooks or Study list export.');
  persist();return {add,upd}}

window.MK={COLORS,list:live,get:id=>S.marks[id]&&!S.marks[id].d?S.marks[id]:null,labels:liveLabels,label:id=>S.labels[id]&&!S.labels[id].d?S.labels[id]:null,
  add,update,remove,addLabel,updateLabel,removeLabel,savedPassage,togglePassage,colorOf,labelColor,labelNames,linkFor,whereOf,
  on:f=>{subs.add(f);return()=>subs.delete(f)},view:()=>Object.assign({},V),setView,visible,
  textmap,paint,unpaint,capture,norm,selectable,edit,closeEditor,toast,count,
  sync:{state:syncState,on:f=>{ssubs.add(f);return()=>ssubs.delete(f)},now:syncNow,connect,disconnect},
  exportData,importData};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',count);else count();
})();
