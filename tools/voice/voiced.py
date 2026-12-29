# voiced.py dir|files : share of the speech that is really voiced (low = whisper), level and length, per line
import sys,glob,os,subprocess,numpy as np
from concurrent.futures import ThreadPoolExecutor as P
def f(p):
    x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar','16000','-f','f32le','-'],capture_output=True).stdout,np.float32)
    n,h=640,320;F=np.lib.stride_tricks.sliding_window_view(x,n)[::h];r=20*np.log10(np.sqrt((F**2).mean(1))+1e-9);on=r>r.max()-30
    G=F[on]*np.hanning(n);S=np.fft.rfft(G,2048);a=np.fft.irfft(abs(S)**2);w=np.fft.irfft(abs(np.fft.rfft(np.hanning(n),2048))**2);ac=a[:,32:230]/(a[:,:1]+1e-12)/(w[32:230]/w[0])
    hi=(abs(S[:,256:])**2).sum(1)/((abs(S)**2).sum(1)+1e-12)
    return os.path.basename(p)[:-4],(ac.max(1)>.6).mean(),np.percentile(r[on],90),len(x)/16000,hi.mean()
fs=sum([glob.glob(a+'/*.mp3') if os.path.isdir(a) else [a] for a in sys.argv[1:]],[])
with P(6) as e:R=sorted(e.map(f,fs),key=lambda t:(t[0][0],t[1]))
for g in sorted({t[0][0] for t in R}):
    q=[t for t in R if t[0][0]==g];print(g,'mean voiced %.2f'%np.mean([t[1] for t in q]));print('  '.join('%s %.2f/%.0f/%.2f'%(t[0],t[1],t[2],t[4]) for t in q))
