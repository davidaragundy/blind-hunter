# scene.py SCENE TAKE.wav : cuts a take into its lines, slows Eric 5%, sets levels, writes finished/SCENE/ID.mp3 and lines.json {id: {len, first, words, loud}}. Look at what words.py prints before using them.
import sys,json,os,re,subprocess,numpy as np
sc,take=sys.argv[1:3];G='/mnt/project-files/voice-auditions/gemini/';S=G+f'drama/{sc}.txt';raw=f'/root/w/cut-d-{sc}';out=G+f'finished/d-{sc}/';os.makedirs(out,exist_ok=True)
print(subprocess.run(['python3','/root/w/words.py',S,take,raw],capture_output=True,text=True).stdout)
R=48000;W=json.load(open(raw+'/words.json'));J={}
def level(x,h=4800):n=max(1,len(x)//h);return 20*np.log10(np.sqrt((x[:n*h].reshape(n,h)**2).mean(1)).max()+1e-9) if len(x)>h else -60
for l in open(S):
    q=l.rstrip('\n').split(' || ')
    if len(q)<3 or not os.path.exists(f'{raw}/{q[0]}.raw'):continue
    i,d,w=q;x=np.fromfile(f'{raw}/{i}.raw',np.float32)
    k=1
    if i[0]=='D':k=1/.95;x=np.interp(np.arange(0,len(x)-1,.95),np.arange(len(x)),x)
    # silences longer than this many seconds are shortened to it, where the player waits or everybody is in a hurry
    most=dict(D19=1.2,D8=1.,D8b=1.,D114=.9).get(i,{'hatch':.9,'stove-door':1.2}.get(sc,1.8));h=480;e=np.sqrt((x[:len(x)//h*h].reshape(-1,h)**2).mean(1));on=e>e.max()*.02;keep=np.ones(len(e),bool);z=np.flatnonzero(on)
    for p,q2 in zip(z,z[1:]):
        m=int(most*100)
        if q2-p>m:keep[p+m//2:q2-(m-m//2)]=False
    if not keep.all():
        ed=np.flatnonzero(np.diff(np.r_[0,keep.astype(int),0]));P=[]
        for p,q2 in zip(ed[::2],ed[1::2]):y=x[p*h:q2*h].copy();y[:240]*=np.linspace(0,1,240);y[-240:]*=np.linspace(1,0,240);P.append(y)
        x=np.concatenate(P);left=np.cumsum(keep)/100;W[i]=[[float(left[min(len(left)-1,max(0,int(t*k*100)))])/k,p] for t,p in W.get(i,[])]
    caps=len(re.findall(r'\b[A-Z]{4,}\b',w))
    want=-26 if 'whisper' in d else -9 if re.search('scream|roar|top of his lungs|exploding',d) else -12 if caps or re.search('shout|panic|fury|rage|calling his family',d) else -17
    g=min(want-level(x),-1-20*np.log10(abs(x).max()+1e-9));x=x*10**(g/20);x[:240]*=np.linspace(0,1,240);m=min(2880,len(x));x[-m:]*=np.cos(np.linspace(0,np.pi/2,m))**2
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar','48000','-ac','1','-i','-','-b:a','96k',f'{out}{i}.mp3'],input=x.astype(np.float32).tobytes(),check=True)
    say=re.sub(r'\s*<[^>]+>\s*',' ',w).replace('Dreema','Drema').replace("'",'’').strip();say=re.sub(r'^\.\.\. ','',say)
    J[i]={'len':round(len(x)/R,4),'first':round(float(np.argmax(abs(x)>=abs(x).max()*.05))/R,4),'loud':round(float(level(x)),1),'says':say,'words':[[round(t*k,2),p.split()[0]] for t,p in W.get(i,[])]}
json.dump(J,open(out+'lines.json','w'),ensure_ascii=False,indent=0);print({i:(v['len'],v['loud']) for i,v in J.items()})
