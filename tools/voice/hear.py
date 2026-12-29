# hear.py SCENES... : every new line heard by itself, kept in /tmp/heard.json; prints how much of the script was understood
import sys,json,base64,subprocess,re,time,difflib,os
from concurrent.futures import ThreadPoolExecutor as P
G='/mnt/project-files/voice-auditions/gemini/finished/d-';K='/tmp/heard.json';H=json.load(open(K)) if os.path.exists(K) else {}
n=lambda s:re.sub(r'[^a-z0-9 ]','',re.sub(r'\bpaul\b','pa',s.lower().replace('’','').replace("'",'').replace('...',' ').replace('going to','gonna').replace('want to','wanna'))).split()
J=[(s,i,q['says']) for s in sys.argv[1:] for i,q in json.load(open(G+s+'/lines.json')).items() if s+'/'+i not in H]
def f(a):
    s,i,t=a;b=json.dumps({"contents":[{"role":"user","parts":[{"inlineData":{"mimeType":"audio/mpeg","data":base64.b64encode(open(G+s+'/'+i+'.mp3','rb').read()).decode()}}]}]})
    for k in range(5):
        r=subprocess.run(['curl','-sS','-m','30','-H','content-type: application/json','-d','@-','https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent'%('gemini-transcribe-1','gemini-3.5-transcribe')[k%2]],input=b,capture_output=True,text=True).stdout
        try:h=' '.join(p['text'].strip() for p in json.loads(r)['candidates'][0]['content']['parts']);H[s+'/'+i]=[round(difflib.SequenceMatcher(None,n(t),n(h)).ratio(),2),t,h];return
        except Exception:time.sleep(6)
end=time.time()+100
with P(8) as e:list(e.map(lambda a:f(a) if time.time()<end else None,J))
json.dump(H,open(K,'w'));print(len(H),'heard,',len([1 for s,i,_ in J if s+'/'+i not in H]),'left')
