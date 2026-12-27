"""Build the scripture lookup data for scripture.html.

For every Bible verse, the Library lines that cite it:
  - references in the text itself, e.g. "(Isa. xi. 6 ff.)"          kind 0: char offset and length in the line
  - references in an editor's footnote, e.g. note "Ps. lxxxii. 6"     kind 1: footnote id (its marker sits in the line)
  - Augustine's Expositions on the Psalms, "(ver. 6)" inside Psalm N  kind 0
plus commentaries: headings that open a homily, tractate or section on a passage
  (from nt.js for the New Testament, and Augustine's Expositions for every Psalm).

Line ids are the global Library line numbers used by the search index (idx/meta.js secs).
Output: sx/i.js (books, aliases, files) and sx/<n>.js (per-book data), filling window.CFX.
Usage: python3 build_scripture.py <site dir>"""
import sys,os,re,json,glob,collections
SITE=sys.argv[1]; READ=os.path.join(SITE,'read'); OUT=os.path.join(SITE,'sx')
A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
def vint(n,out):
    while n>=32: out.append(A[32|(n&31)]); n>>=5
    out.append(A[n])
HEAD=re.compile(r'\(window\.(?:CFR|CFS)=window\.(?:CFR|CFS)\|\|\{\}\)\["([^"]+)"\]=')
_JC={}
def jsload_cached(path):
    if path not in _JC: _JC[path]=jsload(path)
    return _JC[path]
def jsload(path):
    s=open(path,encoding='utf-8').read();ms=list(HEAD.finditer(s));out={}
    for i,m in enumerate(ms):
        end=ms[i+1].start() if i+1<len(ms) else len(s)
        out[m.group(1)]=json.loads(s[m.end():end].strip().rstrip(';').strip())
    return out
ROM={'i':1,'v':5,'x':10,'l':50,'c':100}
def rom(s):
    s=s.lower();t=0
    for i,ch in enumerate(s):
        v=ROM[ch];n=ROM[s[i+1]] if i+1<len(s) else 0
        t+=-v if v<n else v
    return t
def num(s): return int(s) if s.isdigit() else rom(s)

# ---------- books: name, group, chapters, text patterns (short forms that need a period end in '.'), query aliases
N1=r'(?:1|I|First|1st)\s*';N2=r'(?:2|II|Second|2nd)\s*';N3=r'(?:3|III|Third|3rd)\s*';N4=r'(?:4|IV|Fourth|4th)\s*'
BOOKS=[
('Genesis','ot',50,[r'Gen(?:esis)?'],['gen','gn','ge']),('Exodus','ot',40,[r'Exod(?:us)?',r'Ex\.'],['ex','exo','exod']),
('Leviticus','ot',27,[r'Lev(?:it(?:icus)?)?'],['lev','lv']),('Numbers','ot',36,[r'Num(?:b(?:ers)?)?'],['num','nm','nb']),
('Deuteronomy','ot',34,[r'Deut(?:er(?:onomy)?)?'],['deut','dt','deu']),('Joshua','ot',24,[r'Josh(?:ua)?'],['josh','jos']),
('Judges','ot',21,[r'Judg(?:es)?'],['judg','jdg']),('Ruth','ot',4,[r'Ruth'],['ru','rth']),
('1 Samuel','ot',31,[N1+r'Sam(?:uel)?',N1+r'Kingdoms'],['1 sam','1sam','1 sa','1sa','i samuel','1st samuel','first samuel']),
('2 Samuel','ot',24,[N2+r'Sam(?:uel)?',N2+r'Kingdoms'],['2 sam','2sam','2 sa','2sa','ii samuel','2nd samuel','second samuel']),
('1 Kings','ot',22,[N1+r'K(?:in)?gs',N3+r'K(?:in)?gs'],['1 kgs','1kgs','1 ki','1ki','1 kings','i kings','1st kings','first kings']),
('2 Kings','ot',25,[N2+r'K(?:in)?gs',N4+r'K(?:in)?gs'],['2 kgs','2kgs','2 ki','2ki','ii kings','2nd kings','second kings']),
('1 Chronicles','ot',29,[N1+r'Chr(?:on(?:icles)?)?',N1+r'Paral(?:ip(?:omenon)?)?'],['1 chr','1chr','1 chron','1chron','i chronicles','first chronicles']),
('2 Chronicles','ot',36,[N2+r'Chr(?:on(?:icles)?)?',N2+r'Paral(?:ip(?:omenon)?)?'],['2 chr','2chr','2 chron','2chron','ii chronicles','second chronicles']),
('Ezra','ot',10,[r'Ezra'],['ezr']),('Nehemiah','ot',13,[r'Neh(?:em(?:iah)?)?'],['neh','ne']),('Esther','ot',10,[r'Esth(?:er)?'],['esth','est']),
('Job','ot',42,[r'Job'],['jb']),('Psalms','ot',150,[r'Ps(?:a(?:lm)?s?|alms?|s)?'],['ps','psa','psalm','pss','psalms','pslm']),
('Proverbs','ot',31,[r'Prov(?:erbs)?'],['prov','pr','prv']),('Ecclesiastes','ot',12,[r'Eccl(?:es(?:iastes)?)?'],['eccl','eccles','ecc','qoh','qoheleth']),
('Song of Solomon','ot',8,[r'Cant(?:icles?)?',r'Song(?: of (?:Songs|Solomon|Sol\.?))?'],['song','song of songs','sos','canticles','cant','song of sol']),
('Isaiah','ot',66,[r'Isa(?:iah)?',r'Is\.',r'Esai(?:as)?'],['isa','is','esaias']),('Jeremiah','ot',52,[r'Jer(?:em(?:iah|ias)?)?'],['jer','je','jeremias']),
('Lamentations','ot',5,[r'Lam(?:ent(?:ations)?)?'],['lam','la']),('Ezekiel','ot',48,[r'Ezek(?:iel)?',r'Ezech(?:iel)?',r'Ez\.'],['ezek','eze','ezk','ez']),
('Daniel','ot',12,[r'Dan(?:iel)?'],['dan','dn','da']),('Hosea','ot',14,[r'Hos(?:ea)?',r'Osee'],['hos','ho','osee']),('Joel','ot',3,[r'Joel'],['jl']),
('Amos','ot',9,[r'Amos'],['am']),('Obadiah','ot',1,[r'Obad(?:iah)?',r'Abd(?:ias)?\.'],['obad','ob']),('Jonah','ot',4,[r'Jon(?:ah|as)?\.',r'Jonah',r'Jonas'],['jon','jnh','jonas']),
('Micah','ot',7,[r'Mic(?:ah)?',r'Mich(?:eas)?\.'],['mic','mi','micheas']),('Nahum','ot',3,[r'Nah(?:um)?'],['nah','na']),('Habakkuk','ot',3,[r'Hab(?:akkuk)?'],['hab','hb']),
('Zephaniah','ot',3,[r'Zeph(?:aniah)?'],['zeph','zep']),('Haggai','ot',2,[r'Hag(?:gai)?'],['hag','hg']),('Zechariah','ot',14,[r'Zech(?:ariah)?',r'Zach(?:arias)?\.'],['zech','zec','zach']),
('Malachi','ot',4,[r'Mal(?:achi)?'],['mal','ml']),
('Tobit','ap',14,[r'Tob(?:it|ias)?'],['tob','tb']),('Judith','ap',16,[r'Judith',r'Jdt'],['jdt','jth']),('Wisdom','ap',19,[r'Wisd(?:om)?(?: of Sol(?:omon)?\.?)?',r'Wis\.'],['wis','wisd','wisdom of solomon']),
('Sirach','ap',51,[r'Ecclus',r'Ecclesiasticus',r'Sirach',r'Sir\.'],['sir','ecclus','ecclesiasticus','ben sira']),('Baruch','ap',6,[r'Baruch',r'Bar\.'],['bar']),
('1 Maccabees','ap',16,[N1+r'Macc?(?:abees)?'],['1 macc','1macc','1 mac','1mac','i maccabees','first maccabees']),('2 Maccabees','ap',15,[N2+r'Macc?(?:abees)?'],['2 macc','2macc','2 mac','2mac','ii maccabees','second maccabees']),
('1 Esdras','ap',9,[N1+r'Esd(?:ras)?'],['1 esd','1esd','i esdras']),('2 Esdras','ap',16,[N2+r'Esd(?:ras)?',N4+r'Esd(?:ras)?'],['2 esd','2esd','ii esdras','4 ezra']),
('Susanna','ap',1,[r'Susanna',r'Sus\.'],['sus']),('Bel and the Dragon','ap',1,[r'Bel and the Dragon'],['bel']),
('Matthew','nt',28,[r'Matt(?:h(?:ew)?)?',r'Mat\.',r'Mt\.'],['matt','mt','mat']),('Mark','nt',16,[r'Mark',r'Mk\.',r'Marc\.'],['mk','mrk','mar']),
('Luke','nt',24,[r'Luke',r'Lk\.',r'Luc\.'],['lk','luk']),('John','nt',21,[r'John',r'Joh\.',r'Jn\.'],['jn','jhn','joh']),('Acts','nt',28,[r'Acts'],['ac','act']),
('Romans','nt',16,[r'Rom(?:ans)?'],['rom','ro','rm']),('1 Corinthians','nt',16,[N1+r'Cor(?:inth(?:ians)?)?'],['1 cor','1cor','1 co','1co','i corinthians','1st corinthians','first corinthians']),
('2 Corinthians','nt',13,[N2+r'Cor(?:inth(?:ians)?)?'],['2 cor','2cor','2 co','2co','ii corinthians','2nd corinthians','second corinthians']),
('Galatians','nt',6,[r'Gal(?:at(?:ians)?)?'],['gal','ga']),('Ephesians','nt',6,[r'Eph(?:es(?:ians)?)?'],['eph','ephes']),
('Philippians','nt',4,[r'Phil(?:ip(?:p(?:ians)?)?)?(?!em)'],['phil','php','pp','philip']),('Colossians','nt',4,[r'Col(?:oss(?:ians)?)?'],['col','co']),
('1 Thessalonians','nt',5,[N1+r'Th(?:es(?:s(?:al(?:onians)?)?)?)?'],['1 thess','1thess','1 th','1th','i thessalonians','first thessalonians']),
('2 Thessalonians','nt',3,[N2+r'Th(?:es(?:s(?:al(?:onians)?)?)?)?'],['2 thess','2thess','2 th','2th','ii thessalonians','second thessalonians']),
('1 Timothy','nt',6,[N1+r'Tim(?:othy)?'],['1 tim','1tim','1 ti','1ti','i timothy','first timothy']),('2 Timothy','nt',4,[N2+r'Tim(?:othy)?'],['2 tim','2tim','2 ti','2ti','ii timothy','second timothy']),
('Titus','nt',3,[r'Tit(?:us)?'],['tit','ti']),('Philemon','nt',1,[r'Philem(?:on)?',r'Phm\.'],['philem','phm','phlm']),('Hebrews','nt',13,[r'Heb(?:r(?:ews)?)?'],['heb','he']),
('James','nt',5,[r'James',r'Jas\.',r'Jac\.'],['jas','jm']),('1 Peter','nt',5,[N1+r'Pet(?:er)?'],['1 pet','1pet','1 pe','1pe','i peter','first peter']),
('2 Peter','nt',3,[N2+r'Pet(?:er)?'],['2 pet','2pet','2 pe','2pe','ii peter','second peter']),
('1 John','nt',5,[N1+r'(?:John|Joh\.|Jn\.)'],['1 jn','1jn','1 john','1john','i john','first john']),('2 John','nt',1,[N2+r'(?:John|Joh\.|Jn\.)'],['2 jn','2jn','2john','ii john','second john']),
('3 John','nt',1,[N3+r'(?:John|Joh\.|Jn\.)'],['3 jn','3jn','3john','iii john','third john']),('Jude','nt',1,[r'Jude'],['jud']),
('Revelation','nt',22,[r'Rev(?:elation)?',r'Apoc(?:alypse)?'],['rev','re','rv','apoc','apocalypse','revelations']),
]
BI={b[0]:i for i,b in enumerate(BOOKS)}
# verse counts from the KJV (66 books, in order), so a reference to a verse that does not exist is dropped
KJV=os.environ.get('KJV','/tmp/kjv/kjv.json')
VC={}
_k=json.load(open(KJV,encoding='utf-8-sig'))
for b,kb in zip([b for b in BOOKS if b[1]!='ap'],_k):
    for ci,chap in enumerate(kb['chapters']): VC[(b[0],ci+1)]=len(chap)
def vmax(b,ch): return VC.get((b,ch),80)
NCH={b[0]:b[2] for b in BOOKS}
SINGLE={b[0] for b in BOOKS if b[2]==1}
# numbered books first so "1 John" wins over "John"
order=sorted(range(len(BOOKS)),key=lambda i:(0 if re.match(r'\d',BOOKS[i][0]) else 1))
alts=[];gmap={}
for i in order:
    for j,p in enumerate(BOOKS[i][3]):
        g='b%d_%d'%(i,j);gmap[g]=BOOKS[i][0]
        if p.endswith(r'\.'): alts.append('(?P<%s>%s)'%(g,p))          # short form, period required
        else: alts.append(r'(?P<%s>%s)\.?'%(g,p))
BK=r'(?<![A-Za-z])(?:St\.\s+)?(?:'+'|'.join(alts)+')'
CHN=r'(?P<ch>[ivxlc]+|[IVXLC]+|\d{1,3})'
VN=r'\d{1,3}(?!\s?(?:Cor|Thess|Th|Tim|Pet|John|Joh|Kings|Kgs|Sam|Chron|Macc|Esd)\b)'   # "xv. 291 Cor." is "xv. 29" + "1 Cor."
VS=r'(?P<vs>'+VN+r'(?:\s*[-–—]\s*'+VN+r')?(?:\s*,\s*'+VN+r'(?:\s*[-–—]\s*'+VN+r')?)*)'
REF=re.compile(BK+r'\s+'+CHN+r'(?:\.\s*|:\s*|,\s*)'+VS)
REFCH=re.compile(BK+r'\s+(?P<ch>[ivxlc]+|[IVXLC]+)\.?(?![\s.]*\d)(?![A-Za-z])')
REFSG=re.compile(BK+r'\s+(?:ver\.?\s*)?(?P<v>\d{1,2})(?![\d:.,]\s*\d)(?!\d)')
CONT=re.compile(r'\s*;\s*(?P<ch>[ivxlc]+|\d{1,3})(?:\.\s*|:\s*)'+VS)
def bookof(m):
    for g,v in m.groupdict().items():
        if v is not None and g.startswith('b'): return gmap[g]
def verses(vs):
    out=set()
    for part in re.split(r'\s*,\s*',vs):
        p=re.split(r'\s*[-–—]\s*',part);a=int(p[0]);z=int(p[1]) if len(p)>1 and p[1] else a
        if z<a or z-a>60: z=a
        out.update(range(a,z+1))
    return out
def refs_in(text):
    for b,ch,vs,a,z in _refs_in(text):
        if vs!={0}:
            vs={v for v in vs if 1<=v<=vmax(b,ch)}
            if not vs: continue
        yield (b,ch,vs,a,z)
def _refs_in(text):
    """yield (book, chapter, set(verses) or {0}, start, end)"""
    taken=[]
    for m in REF.finditer(text):
        b=bookof(m);ch=num(m.group('ch'))
        if b in SINGLE and m.group('ch').isdigit() and int(m.group('ch'))!=1:   # "Jude 12, 13" read as verses
            v=verses(m.group('ch')+','+m.group('vs')) if ',' in text[m.start('ch'):m.end('ch')+2] else {int(m.group('ch'))}
            yield (b,1,v,m.start(),m.end());taken.append((m.start(),m.end()));continue
        if not 1<=ch<=NCH[b]: continue
        yield (b,ch,verses(m.group('vs')),m.start(),m.end());taken.append((m.start(),m.end()))
        e=m.end()
        while True:
            c=CONT.match(text,e)
            if not c: break
            ch2=num(c.group('ch'))
            if not 1<=ch2<=NCH[b]: break
            yield (b,ch2,verses(c.group('vs')),c.start('ch'),c.end());e=c.end();taken[-1]=(taken[-1][0],e)
    for m in REFCH.finditer(text):
        if any(a<=m.start()<z for a,z in taken): continue
        b=bookof(m);ch=num(m.group('ch'))
        if b in SINGLE or not 1<=ch<=NCH[b]: continue
        yield (b,ch,{0},m.start(),m.end())
    for m in REFSG.finditer(text):
        b=bookof(m)
        if b not in SINGLE or any(a<=m.start()<z for a,z in taken): continue
        yield (b,1,{int(m.group('v'))},m.start(),m.end())

# ---------- walk the Library
meta=jsload(os.path.join(SITE,'idx','meta.js'))['meta']
lib=jsload(os.path.join(READ,'lib.js'))['lib']
START={(meta['vols'][vi][0],s):(start,n) for vi,s,start,n in meta['secs']}
hits=collections.defaultdict(set)   # (book,ch,v) -> {(line,kind,a,b)}
FNM=re.compile(r'\[\^([^\]]+)\]')
PSH=re.compile(r'^#{1,6}\s*Psalm\s+([IVXLC]+)\b')
# "ver. 6", "vers. 7, 8", "(v. 24)"; but not "c. v. 8" or "...; v. 3" where v is the Roman numeral 5
VER=re.compile(r'(?<!c\.\s)(?<!ch\.\s)(?<!chap\.\s)(?<![;,]\s)(?<![;,])\b(?:ver(?:se)?s?|vv?)\.\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?(?:\s*,\s*(\d{1,3}))?',re.I)
TOC={}
for f in glob.glob(os.path.join(READ,'t*.js')): TOC.update(jsload(f))
nt=open(os.path.join(SITE,'nt.js'),encoding='utf-8').read();nt=json.loads(nt[nt.index('{'):nt.rstrip().rstrip(';').rindex('}')+1])
# commentary regions: a homily or tractate on a chapter runs from its heading to the next commentary heading.
# "ver. N" inside it is resolved to that chapter only when the region stays inside one chapter.
SEG=re.compile(r'(\d{1,3}):(\d{1,3})(?:\s*[-–]\s*(?:(\d{1,3}):)?(\d{1,3}))?((?:\s*,\s*\d{1,3}(?:\s*[-–]\s*\d{1,3})?)*)')
def title_span(title,ch):
    segs=list(SEG.finditer(title));chs=set()
    v1=v2=0
    for sg in segs:
        c1=int(sg.group(1));c2=int(sg.group(3)) if sg.group(3) else c1
        chs.update(range(c1,c2+1))
    for sg in segs:
        c1,a=int(sg.group(1)),int(sg.group(2));c2=int(sg.group(3)) if sg.group(3) else c1;z=int(sg.group(4)) if sg.group(4) else a
        if sg.group(5):
            for q in re.findall(r'\d{1,3}',sg.group(5)): z=max(z,int(q))
        if c1<=ch<=c2: v1=a if c1==ch else 1;v2=z if c2==ch else 999;break
    return v1,v2,chs
HEADS=collections.defaultdict(list)   # vol -> [(sec, k, book, ch, v1, nkeys, author)]
keys_of=collections.defaultdict(set)
for key,entries in nt['c'].items():
    bk,ch=key.split('|')
    for e in entries:
        m=re.match(r'read\.html#([^/]+)/s(\d+)/h(\d+)',e[3])
        if m: keys_of[(m.group(1),int(m.group(2)),int(m.group(3)))].add((bk,int(ch),e[2],e[0]))
for (vol,sec,k),ks in keys_of.items():
    bk,ch,title,auth=sorted(ks)[0]
    v1,v2,chs=title_span(title,ch)
    HEADS[vol].append((sec,k,bk,ch,v1,2 if (len({c for _,c,_,_ in ks})>1 or len(chs)>1) else 1,auth))
REG=collections.defaultdict(list)   # (vol,sec) -> [(k, book, ch, reliable)]
for vol,hs in HEADS.items():
    hs.sort()
    for i,(sec,k,bk,ch,v1,nk,auth) in enumerate(hs):
        if not auth: continue                      # headings in other works that only name a passage
        nxt=hs[i+1] if i+1<len(hs) else None
        rel=nk==1 and ((nxt is None or nxt[2]!=bk) and ch==NCH[bk] or nxt is not None and nxt[2]==bk and (nxt[3]==ch or (nxt[3]==ch+1 and nxt[4] in (0,1))))
        REG[(vol,sec)].append((k,bk,ch,rel))
def vset(m,b,ch):
    a=int(m.group(1));z=int(m.group(2)) if m.group(2) else a
    if z<a or z-a>20: z=a
    out=set(range(a,z+1))
    if m.group(3): out.add(int(m.group(3)))
    return {v for v in out if 1<=v<=vmax(b,ch)}
files=sorted(glob.glob(os.path.join(READ,'c*.js')),key=lambda p:int(re.findall(r'\d+',os.path.basename(p))[0]))
psalm=None;cnt=collections.Counter();sec_cache={}
for f in files:
    for key,d in jsload(f).items():
        vol,s=key.rsplit('/',1);s=int(s)
        if (vol,s) not in START: continue
        start,n=START[(vol,s)];x=d.get('x','');lines=x.split('\n')
        if len(lines)!=n: print('line count mismatch',key,len(lines),n);continue
        if vol=='npnf108': sec_cache[s]=(start,lines,d.get('h0'))
        notes=d.get('f') or {}
        reg=sorted(REG.get((vol,s),[]));h0=d.get('h0');hcount=-1;comm=None
        last_any=None;last_text=None;last_fn=None;seen_fn=set()
        for ln,L in enumerate(lines):
            gid=start+ln
            if re.match(r'^#{1,6}\s',L):
                hcount+=1
                if h0 is not None:
                    for k,bk,ch,rel in reg:
                        if k==h0+hcount: comm=(bk,ch) if rel else None
            if vol=='npnf108':
                m=PSH.match(L)
                if m: psalm=rom(m.group(1))
            ctx_comm=('Psalms',psalm) if (vol=='npnf108' and psalm) else comm
            ev=[]
            for r in refs_in(L): ev.append((r[3],0,r))
            if not L.startswith('#'):
                for m in VER.finditer(L): ev.append((m.start(),1,m))
            for m in FNM.finditer(L): ev.append((m.start(),2,m.group(1)))
            ev.sort(key=lambda e:(e[0],e[1]))
            taken=[]
            for pos,t,obj in ev:
                if t==0:
                    b,ch,vs,a,z=obj;taken.append((a,z))
                    for v in vs: hits[(b,ch,v)].add((gid,0,a,z-a))
                    last_any=(b,ch);last_text=(b,ch,gid);cnt['text']+=1
                elif t==1:
                    if any(a<=pos<z for a,z in taken): continue
                    # inside a commentary only its own chapter counts; elsewhere only a reference earlier in the same line
                    ctx=ctx_comm
                    if not ctx or not 1<=ctx[1]<=NCH[ctx[0]]: continue
                    for v in vset(obj,*ctx): hits[(ctx[0],ctx[1],v)].add((gid,0,obj.start(),obj.end()-obj.start()))
                    cnt['text ver']+=1
                else:
                    fid=obj
                    if fid in seen_fn or fid not in notes or not fid.isdigit(): continue
                    seen_fn.add(fid);txt=notes[fid];fr=list(refs_in(txt));spans=[(r[3],r[4]) for r in fr]
                    fev=[(r[3],0,r) for r in fr]+[(m.start(),1,m) for m in VER.finditer(txt) if not any(a<=m.start()<z for a,z in spans)]
                    fev.sort(key=lambda e:(e[0],e[1]))
                    for fp,ft,fo in fev:
                        if ft==0:
                            b,ch,vs,a,z=fo
                            for v in vs: hits[(b,ch,v)].add((gid,1,int(fid),0))
                            last_fn=(b,ch);last_any=(b,ch);cnt['note']+=1
                        else:
                            ctx=last_fn or ctx_comm
                            if not ctx or not 1<=ctx[1]<=NCH[ctx[0]]: continue
                            for v in vset(fo,*ctx): hits[(ctx[0],ctx[1],v)].add((gid,1,int(fid),0))
                            cnt['note ver']+=1
print(dict(cnt),'verse keys',len(hits))

# ---------- commentaries
com=collections.defaultdict(list)   # (book,ch) -> [line, heading k, title, v1, v2]
def headline(vol,s,k):
    start,_=START[(vol,s)]
    if vol=='npnf108' and s in sec_cache: _,lines,h0=sec_cache[s]
    else:
        tg=TOC[vol+'/toc']['ck'][s];d=jsload(os.path.join(READ,'c%d.js'%tg))[vol+'/'+str(s)];lines=d['x'].split('\n');h0=d.get('h0')
    if h0 is None: return start
    want=k-h0;c=-1
    for ln,L in enumerate(lines):
        if re.match(r'^#{1,6}\s',L):
            c+=1
            if c==want: return start+ln
    return start
cache={}
def hline(vol,s,k):
    if (vol,s,k) not in cache: cache[(vol,s,k)]=headline(vol,s,k)
    return cache[(vol,s,k)]
nt=open(os.path.join(SITE,'nt.js'),encoding='utf-8').read();nt=json.loads(nt[nt.index('{'):nt.rstrip().rstrip(';').rindex('}')+1])
SEG=re.compile(r'(\d{1,3}):(\d{1,3})(?:\s*[-–]\s*(?:(\d{1,3}):)?(\d{1,3}))?((?:\s*,\s*\d{1,3}(?:\s*[-–]\s*\d{1,3})?)*)')
for key,entries in nt['c'].items():
    b,ch=key.split('|');ch=int(ch)
    for e in entries:
        m=re.match(r'read\.html#([^/]+)/s(\d+)/h(\d+)',e[3])
        if not m: continue
        vol,s,k=m.group(1),int(m.group(2)),int(m.group(3))
        v1=v2=0
        for sg in SEG.finditer(e[2]):
            c1,a=int(sg.group(1)),int(sg.group(2));c2=int(sg.group(3)) if sg.group(3) else c1;z=int(sg.group(4)) if sg.group(4) else a
            extra=sg.group(5)
            if extra:
                for p in re.findall(r'\d{1,3}',extra): z=max(z,int(p))
            if c1<=ch<=c2:
                v1=a if c1==ch else 1;v2=z if c2==ch else 999
                break
        title=e[2] if not e[0] else (e[0].split()[-1] if e[0]!='John Chrysostom' else 'Chrysostom')+', '+e[2]
        com[(b,ch)].append([hline(vol,s,k),k,title,v1,v2])
# Augustine on every Psalm
t=TOC['npnf108/toc']
for k,h in enumerate(t['h']):
    m=re.match(r'^Psalm\s+([IVXLC]+)\b(.*)$',h[1].strip())
    if not m or h[0]<2: continue
    p=rom(m.group(1));s=h[2];rest=m.group(2).strip(' .')
    com[('Psalms',p)].append([hline('npnf108',s,k),k,'Augustine, Exposition of Psalm %d'%p+(' ('+rest+')' if rest else ''),0,0])
for kk in com: com[kk].sort()
print('commentary entries',sum(len(v) for v in com.values()))

# ---------- write
def enc(items):
    out=[];prev=-1
    for gid,kind,a,b in sorted(items):
        vint(gid-prev if prev>=0 else gid,out);prev=gid
        vint(kind,out)
        if kind==0: vint(a,out);vint(b,out)
        elif kind==1: vint(a,out)
    return ''.join(out)
per=collections.defaultdict(lambda:collections.defaultdict(dict))
for (b,ch,v),items in hits.items(): per[b][str(ch)][str(v)]=enc(items)
if os.path.isdir(OUT):
    for p in glob.glob(os.path.join(OUT,'*.js')): os.remove(p)
os.makedirs(OUT,exist_ok=True)
sizes={b[0]:sum(len(s) for c in per[b[0]].values() for s in c.values())+len(json.dumps([com[k] for k in com if k[0]==b[0]])) for b in BOOKS}
# pack books into files of about 120 KB, in Bible order
fileof={};cur=0;acc=0
for b in BOOKS:
    if acc and acc+sizes[b[0]]>120000: cur+=1;acc=0
    fileof[b[0]]=cur;acc+=sizes[b[0]]
def write(path,key,obj):
    open(path,'w',encoding='utf-8').write('(window.CFX=window.CFX||{})[%s]=%s;\n'%(json.dumps(key),json.dumps(obj,ensure_ascii=False,separators=(',',':'))))
for n in range(cur+1):
    obj={}
    for b in BOOKS:
        if fileof[b[0]]!=n: continue
        obj[b[0]]={'h':per[b[0]],'c':{str(k[1]):v for k,v in com.items() if k[0]==b[0]}}
    write(os.path.join(OUT,'%d.js'%n),'f%d'%n,obj)
# chapter totals for the browser: distinct lines per chapter
def chap_total(b,ch):
    s=set()
    for v,items in ((k[2],it) for k,it in hits.items() if k[0]==b and k[1]==ch):
        s.update(i[0] for i in items)
    return len(s)
byc=collections.defaultdict(set)
for (b,ch,v),items in hits.items(): byc[(b,ch)].update(i[0] for i in items)
books=[[b[0],b[1],b[2],fileof[b[0]],[VC.get((b[0],c),0) for c in range(1,b[2]+1)],[len(byc.get((b[0],c),())) for c in range(1,b[2]+1)],[len(com.get((b[0],c),())) for c in range(1,b[2]+1)]] for b in BOOKS]
# KJV verse text for the 66 books, packed into files of about 450 KB, for showing the verse being looked up
kfile={};kobj=collections.defaultdict(dict);cur=0;acc=0
for b,kb in zip([b for b in BOOKS if b[1]!='ap'],_k):
    sz=sum(len(v) for c in kb['chapters'] for v in c)
    if acc and acc+sz>450000: cur+=1;acc=0
    kobj[cur][b[0]]=[[re.sub(r'\s*\{[^}]*\}\s*',' ',v).strip() for v in c] for c in kb['chapters']];kfile[b[0]]=cur;acc+=sz
for n,o in kobj.items(): write(os.path.join(OUT,'k%d.js'%n),'k%d'%n,o)
for row in books: row.append(kfile.get(row[0],-1))
alias={}
for b in BOOKS:
    for a in [b[0].lower()]+b[4]: alias[a]=b[0]
write(os.path.join(OUT,'i.js'),'i',{'books':books,'alias':alias,'built':__import__('time').strftime('%Y-%m-%d')})
tot=sum(os.path.getsize(p) for p in glob.glob(os.path.join(OUT,'*.js')))
print('files',cur+2,'KB',round(tot/1024))
