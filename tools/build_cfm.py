"""Build cfm/2027.js, the data behind cfm.html, from two hand-editable files:

  cfm/2027.json          the Come, Follow Me index: one entry per week, with its dates, reading and sections.
                         Each section has a topic, the key scriptures, and the id of its heading in the lesson
                         at ChurchofJesusChrist.org ("anchor").
  cfm/2027-fathers.json  quotations from the Fathers, keyed by section id ("06.2" is the third section of lesson 06).
                         "vol", "sec" and "line" say where the words are in the Library (read.html#vol/s<sec>/l<line>).
                         "on" = [book, chapter, first verse, last verse] when the writer is treating one of the
                         section's own verses; without it the quotation is on the section's theme.

Every quotation is checked against the Library text, and the build fails if one doesn't match.
For another year, add cfm/<year>.json and cfm/<year>-fathers.json and pass the year.
Usage: python3 tools/build_cfm.py <site dir> [year]"""
import sys,os,re,json
SITE=sys.argv[1];YEAR=sys.argv[2] if len(sys.argv)>2 else '2027'
P=lambda *a:os.path.join(SITE,*a)
HEAD=re.compile(r'\(window\.CFR=window\.CFR\|\|\{\}\)\["([^"]+)"\]=')
cache={}
def jsload(path):
    if path not in cache:
        s=open(path,encoding='utf-8').read();ms=list(HEAD.finditer(s))
        cache[path]={m.group(1):json.loads(s[m.end():ms[i+1].start() if i+1<len(ms) else len(s)].strip().rstrip(';').strip()) for i,m in enumerate(ms)}
    return cache[path]
lib=jsload(P('read','lib.js'))['lib'];tg={v['v']:v['tg'] for v in lib['vols']}
def line(vol,sec,n):
    ck=jsload(P('read','t%d.js'%tg[vol]))[vol+'/toc']['ck'][sec]
    return jsload(P('read','c%d.js'%ck))[vol+'/'+str(sec)]['x'].split('\n')[n]
def plain(s):
    s=re.sub(r'\{p\. [^}]*\}|\[\^[^\]]*\]','',s)
    s=re.sub(r'\([^()]{1,70}\)|\[[\d, .]+\]','',s)           # printed references and verse numbers are left out of quotations
    return re.sub(r'[^a-z]','',s.lower())
index=json.load(open(P('cfm',YEAR+'.json'),encoding='utf-8'));quotes=json.load(open(P('cfm',YEAR+'-fathers.json'),encoding='utf-8'))
ids=[s['id'] for l in index['lessons'] for s in l['sections']];bad=[]
if len(ids)!=len(set(ids)): bad.append('a section id is used twice')
for k in quotes:
    if k not in ids: bad.append('quotations for an unknown section: '+k)
n=0
for k,qs in quotes.items():
    for q in qs:
        n+=1;src=plain(line(q['vol'],q['sec'],q['line']))
        for part in re.split(r'…|(?<=[.?!])["”’\')\]]*\s+(?=[“"‘(\[]?[A-Z])',q['text']):
            t=plain(part)
            if t and t not in src: bad.append('%s %s: not in the Library: %s'%(k,q['writer'],part[:80]))
if bad: sys.exit('\n'.join(bad))
with open(P('cfm',YEAR+'.js'),'w',encoding='utf-8') as f:
    f.write('window.CFM='+json.dumps({'index':index,'quotes':quotes},ensure_ascii=False,separators=(',',':'))+';\n')
print('lessons',len(index['lessons']),'sections',len(ids),'quotations',n,'KB',os.path.getsize(P('cfm',YEAR+'.js'))//1024)
