# caps.py : gives every line in the game's code the words of its take
import json,re,glob,sys
sys.path.insert(0,'/root/w');src=open('/root/w/put.py').read();ns={};exec('\n'.join(l for l in src.split('\n') if l.startswith(('DRAMA','OLD'))),ns)
G='/mnt/project-files/voice-auditions/gemini/drama/';W={}
for s in ns['DRAMA']:
    for l in open(f'{G}{s}.txt'):
        q=l.rstrip('\n').split(' || ')
        if len(q)==3 and q[0] not in ns['OLD']:W[q[0]]=re.sub(r'\s+',' ',re.sub(r'<[^>]+>','',q[2])).strip().replace('Dreema','Drema').replace("'",'’')
used=set();left=[]
for f in glob.glob('src/**/*.ts',recursive=True):
    t=open(f).read()
    def r(m):
        i,c=m[2],m[4]
        if i not in W or not c or re.fullmatch(r'[A-Z]\d+',c):return m[0]
        used.add(i);w=W[i]
        if '"' in w:
            w=re.sub(r'"([^"]*)"',r'“\1”',w)
        if re.sub(r'\W','',c).lower()!=re.sub(r'\W','',w).lower():print(f.split('/')[-1],i,'|',c,'->',w)
        return f"{m[1]}'{i}'{m[3]}'{w}'"
    n=re.sub(r"()'([A-Z]\d+[ab]?)'(,\s*)'((?:[^'\\]|\\.)*)'",r,t)
    if n!=t:open(f,'w').write(n)
print('new takes whose words are not next to their id in the code:',sorted(set(W)-used))
