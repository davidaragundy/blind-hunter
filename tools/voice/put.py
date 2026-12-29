# put.py : copies the finished takes into the game (voices.json with the phrases of long lines). PICK says which scene folder a line comes from, when more than one has it.
import json,glob,os,shutil,subprocess,numpy as np,sys
sys.path.insert(0,'/root/w')
from phrases import phrases
from concurrent.futures import ThreadPoolExecutor as P
G='/mnt/project-files/voice-auditions/gemini/finished/';D='/home/user/blind-hunter/public/assets/sounds/'
v=json.load(open(D+'voices.json'));L={}
DRAMA='hatch air comb-2 end stove-door siege recording-2 shave-2 deputy-b eric-2b supper-b barn-b upstairs-b out-b'.split()   # 29 Dec 2026: stronger acting
OLD='J15 A96 A97 A32 A36 A37 A85 R48 R18 D143 D19 A69 A66 N63 R52 R29 D13 D86 R36'.split()   # the older take is clearer or fuller
for s in ['shave','hatch','supper','randy-door','recording-and-door','comb','eric-2','barn-and-porch','deputy','siege','kayla-2','eric-3','lindsey','cody4','grief','dispatch-and-randy','stove','retakes','more','full-1','full-2']+['d-'+q for q in DRAMA]:   # later ones win
    for i,q in json.load(open(G+s+'/lines.json')).items():
        if not(s[:2]=='d-' and i in OLD):L[i]=(s,q)
new=[i for i in L if i not in v]
L.pop('O1',None);L.pop('D81',None)   # O1 keeps its older take; D81 belongs to no scene
def go(i):
    s,q=L[i];f=f'{G}{s}/{i}.mp3';shutil.copyfile(f,f'{D}voices/{i}.mp3')
    x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar','16000','-f','f32le','-'],capture_output=True).stdout,np.float32)
    p=phrases(q['says'],q['words'],x,16000);t={'f':'voices/'+i,'len':q['len'],'first':q['first']}
    if len(p)>1:t['says']=[[a,w] for a,b,w in p]
    if q['words']:t['words']=[[max(0,a),w.strip('"“”')] for a,w in q['words']]                 # for the mouths
    return i,[t]
with P(6) as e:R=dict(e.map(go,L))
v.update(R);v=dict(sorted(v.items()));open(D+'voices.json','w').write('{'+',\n'.join(json.dumps(k)+':'+json.dumps(q,ensure_ascii=False,separators=(',',':')) for k,q in v.items())+'}\n')
print(len(v),'voices; new',new);print(sum('says' in q[0] for q in v.values()),'with phrases')
for i in ('A89','A14','D144','C5','B1','A64'):print(i,v.get(i))
