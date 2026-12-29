# say2.py OUT SCRIPT(id || direction || words) [model]: one take with every person in the scene, each in their own voice
import json,subprocess,sys,base64
V={'D':'voice_xlfpl81xkrhi','N':'voice_y8yvh0hletp1','A':'voice_3t9fsdku7dvj','R':'voice_e2vvjdsk50rm','B':'voice_kuoknvqoxu53','C':'voice_r5cngd1x2g0o','J':'voice_qmqiipbxdaxk','O':'voice_qnncxqg31fxr'}
NAME={'D':'Eric','N':'Kayla','A':'Arlie','R':'Randy','B':'Bragg','C':'Cody','J':'Lindsey','O':'Operator'}
out,tf=sys.argv[1:3];model=sys.argv[3] if len(sys.argv)>3 else 'gemini-3.8-flash-tts'
L=[l.rstrip('\n').split(' || ') for l in open(tf) if l.strip()];who=list(dict.fromkeys(i[0] for i,_,_ in L));text='';ann=[]
import re
def direct(st): # quiet words make this model whisper; say it as a full voice instead
    if 'whisper' in st:return st
    bits=[re.sub(r'\b(very quietly|quietly|very quiet|quiet|close|low|softly|soft|without voice)\b','',b).strip() for b in st.split(',')];bits=[re.sub(r'\s+(and|then)$','',b) for b in bits if b and b not in('and','then','again')]
    return ', '.join(bits)+(', full voice' if ', '.join(bits)!=st else '')
for i,st,w in L:
    pass
    a=len(text.encode());text+=w+' ';n={"type":"speech_metadata","start_index":a,"end_index":len(text.encode()),"style":st}
    if len(who)>1:n["speaker"]=NAME[i[0]]
    ann.append(n)
text=text.rstrip();ann[-1]["end_index"]=len(text.encode())
sc=[{"voice":V[k],"language":"en-US",**({"speaker":NAME[k]} if len(who)>1 else {})} for k in who]
b={"model":model,"input":[{"type":"text","text":text.strip(),"annotations":ann}],"store":False,"response_modalities":["audio"],"generation_config":{"speech_config":sc}}
r=subprocess.run(['curl','-sS','-m','290','-H','content-type: application/json','-d',json.dumps(b),'https://generativelanguage.googleapis.com/v1beta/interactions'],capture_output=True,text=True).stdout
try:d=json.loads(r)
except Exception:print(out,'BAD',r[:300]);sys.exit(1)
au=[]
def walk(x):
    if isinstance(x,dict):
        if isinstance(x.get('data'),str) and len(x['data'])>1000:au.append(base64.b64decode(x.pop('data')))
        for v in list(x.values()):walk(v)
    elif isinstance(x,list):
        for v in x:walk(v)
walk(d)
if not au:print(out,'FAIL',json.dumps(d)[:500]);sys.exit(1)
raw=b''.join(au);p=[] if raw[:4] in(b'RIFF',b'ID3\x03',b'ID3\x04') else ['-f','s16le','-ar','24000','-ac','1']
subprocess.run(['ffmpeg','-v','error','-y',*p,'-i','-',out+'.wav'],input=raw,check=True);print(out,round(len(raw)/48000,1),'s',d.get('status'),json.dumps(d.get('usage',{}))[:120])
