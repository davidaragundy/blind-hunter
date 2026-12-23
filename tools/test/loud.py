"""How loud each sound and line was in a recording made with tape.js. python3 tools/test/loud.py <dir> <name ...>, from the top of the repository."""
import numpy as np,json,sys
LN={k:t[0]['len'] for f in ('sounds','voices') for k,t in json.load(open('public/assets/sounds/'+f+'.json')).items()}
D=sys.argv[1]
for p in sys.argv[2:]:
    x=np.fromfile(f'{D}/{p}.raw',np.int16).astype(np.float32)/32768;x=x.reshape(-1,256)
    y=np.concatenate([x[:,:128].reshape(-1,1),x[:,128:].reshape(-1,1)],1);sr=48000
    n=len(y)//4800;e=10*np.log10((y[:n*4800]**2).reshape(n,4800,2).mean((1,2))+1e-12)
    print(p,f'{len(y)/sr:.0f}s loudest {e.max():.0f}; share under -70 dB {np.mean(e<-70):.0%}, under -60 {np.mean(e<-60):.0%}; percentiles 10/50/90/99:',np.percentile(e,[10,50,90,99]).round())
    H=json.load(open(f'{D}/{p}.json'));by={}
    for t,nm,at,v,ok in H:
        k=int(t*10)
        if ok and k<n-3: by.setdefault(nm,[]).append(e[k:k+max(3,int(LN.get(nm,.3)*10))].max())
    for k,v in sorted(by.items(),key=lambda a:-np.median(a[1])): print(f'   {k:12} n{len(v):3} {np.median(v):6.1f}',end='')
    print();import wave
    w=wave.open(f'{D}/{p}.wav','wb');w.setparams((2,2,sr,0,'NONE',''));w.writeframes((np.clip(y,-1,1)*32767).astype('<i2').tobytes());w.close()
