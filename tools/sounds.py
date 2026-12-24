#!/usr/bin/env python3
"""Cuts every sound effect from free (CC0) recordings on freesound.org. It only cuts, fades, sets the level, takes out rumble below the sound and, here and there, plays it slower. Never denoise: that is what made the old ones grainy.

python3 tools/sounds.py [name ...]     needs python3 with numpy, ffmpeg and curl; recordings are kept in raw/freesound, which is not in the repository

One line per sound: loudness of its loudest twentieth of a second in dB, then its takes. snap: how loud, against its peak, the first thing you hear is; steps and blows start right at the hit. A take is recording@start+length, or several of those laid over each other as [take, starts at, dB]. ~ after a take slows it: 12@3+1~.8 is at .8 of the speed. keep: how much of the difference between takes stays, 0 to 1; nobody steps equally hard twice."""
import json, os, re, subprocess, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); RAW = os.path.join(HERE, '../raw/freesound'); OUT = os.path.join(HERE, '../public/assets/sounds'); RATE = 48000
SRC = json.load(open(os.path.join(HERE, 'freesound.json')))
sys.path.insert(0, HERE); from cuts import CUTS, LOOPS, TONES, BEATS
bufs = {}
def load(i):
    if i not in bufs:
        p = os.path.join(RAW, i + '.ogg'); os.makedirs(RAW, exist_ok=True)
        if not os.path.exists(p): subprocess.run(['curl', '-sfL', '-o', p, SRC[i]['url']], check=True)
        bufs[i] = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-af', 'pan=mono|c0=c0', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
    return bufs[i]
def lift(x, f):
    n = len(x); p = RATE // 4; y = np.concatenate([np.zeros(p, np.float32), x, np.zeros(p, np.float32)]); X = np.fft.rfft(y); w = np.fft.rfftfreq(len(y), 1 / RATE); return np.fft.irfft(X / np.sqrt(1 + (f / np.maximum(w, 1e-3)) ** 6), len(y))[p:p + n]
def loud(x): h = 2400; x = np.concatenate([x, np.zeros(h)]); n = len(x) // h; return 20 * np.log10(np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)).max() + 1e-9)
def fade(x, a=.002, b=.06):
    x = x.copy(); i, o = max(1, int(a * RATE)), min(len(x) // 2, int(b * RATE)); x[:i] *= np.linspace(0, 1, i); x[-o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2; return x
def one(t, hp, out, snap=.05):
    m = re.fullmatch(r'(\d+)@([\d.]+)\+([\d.]+)(?:~([\d.]+))?', t); i, s, n, slow = m[1], float(m[2]), float(m[3]), float(m[4] or 1); x = load(i); a = int(s * RATE)
    y = lift(x[max(0, a - RATE):a + int(n * RATE) + RATE // 2], hp); y = y[min(a, RATE):][:int(n * RATE)]
    if snap: # start right before the first thing you hear
        e = np.abs(y); k = int(np.argmax(e > e.max() * snap)); y = y[max(0, k - int(.004 * RATE)):]
    if slow != 1: y = np.interp(np.arange(0, len(y) - 1, slow), np.arange(len(y)), y)
    return fade(y, b=out)
def build(name):
    c = CUTS[name]; hp, out, snap = c.get('hp', 60), c.get('out', .06), c.get('snap', .05); made = []
    for k, t in enumerate(c['takes']):
        if isinstance(t, str): x = one(t, hp, out, snap)
        else:
            parts = [(one(p, hp, out, snap), int(o * RATE), g) for p, o, g in t]; x = np.zeros(max(len(p) + o for p, o, g in parts))
            for p, o, g in parts: x[o:o + len(p)] += p * 10 ** ((g - loud(p)) / 20)
        made.append(x)
    own = [loud(x) for x in made]; mid = float(np.median(own)); keep = c.get('keep', 0) # part of how much softer or harder each one was than the rest stays in
    return [save(f'{name}_{k + 1:02d}', x, c['db'] + max(-6, min(5, keep * (own[k] - mid))), c.get('br'), c.get('drive', 0)) for k, x in enumerate(made)]
def seam(t, hp): # its end melts into what came before its start
    m = re.fullmatch(r'(\d+)@([\d.]+)\+([\d.]+)', t); s, n, f = float(m[2]), float(m[3]), 1.5; x = lift(load(m[1])[int((s - f) * RATE):int((s + n) * RATE)], hp); q = int(f * RATE); body, head = x[q:].copy(), x[:q]; r = np.linspace(0, np.pi / 2, q); body[-q:] = body[-q:] * np.cos(r) + head * np.sin(r); return body
def loop(name):
    c = LOOPS[name]; made = []
    for k, t in enumerate(c['takes']):
        if isinstance(t, str): x = seam(t, c.get('hp', 60))
        else: # layers of one length: (cut, its highpass, dB on average)
            x = 0
            for p, hp, g in t: y = seam(p, hp); x = x + y * 10 ** (g / 20) / np.sqrt((y ** 2).mean())
        made.append(save(f'{name}_{k + 1:02d}', x, c['db'], '96k', c.get('drive', 0)))
    return made
def beat(name): # single ticks laid on an exact beat; what still rings at the end rings on into the beginning
    c = BEATS[name]; n = int(c['len'] * RATE); x = np.zeros(n)
    for p, at, g in c['parts']: y = one(p, c.get('hp', 60), c.get('out', .06)); x[(np.arange(len(y)) + int(at * RATE)) % n] += y * 10 ** ((g - loud(y)) / 20)
    return [save(f'{name}_01', np.roll(x, int(.02 * RATE)), c['db'], '128k')]
def tone(name):
    c = TONES[name]; t = np.arange(int(c['on'] * RATE)) / RATE; b = fade(sum(np.sin(2 * np.pi * f * t) for f in c['hz']), .006, .012); return [save(f'{name}_01', np.concatenate([np.concatenate([b, np.zeros(int(c['off'] * RATE))])] * c['n']), c['db'])]
def save(f, x, db, br=None, drive=0):
    if drive: x = x / np.abs(x).max() * .89; k = 10 ** (drive / 20); x = np.tanh(x * k) / np.tanh(k) # a shot is louder than any microphone takes: its tip is rounded, as the recorder would
    pk = np.abs(x).max(); g = min(10 ** ((db - loud(x)) / 20), .89 / pk); x = (x * g).astype(np.float32); pk *= g
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', br or ('96k' if len(x) > 5 * RATE else '128k'), os.path.join(OUT, f + '.mp3')], input=x.tobytes(), check=True)
    d = dict(f=f, len=round(len(x) / RATE, 4), first=round(int(np.argmax(np.abs(x) >= pk * .05)) / RATE, 4)); print(f"{f:18} {d['len']:6.2f} s  loud {loud(x):6.1f}  peak {20 * np.log10(pk):5.1f}  +{20 * np.log10(g):.0f}"); return d
if __name__ == '__main__':
    J = os.path.join(OUT, 'sounds.json'); L = json.load(open(J))
    for n in sys.argv[1:] or [*CUTS, *LOOPS, *TONES, *BEATS]:
        for t in L.get(n, []):
            p = os.path.join(OUT, t['f'] + '.mp3')
            if os.path.exists(p): os.remove(p)
        L[n] = (build if n in CUTS else tone if n in TONES else beat if n in BEATS else loop)(n)
    open(J, 'w').write(json.dumps(L, separators=(',', ':')).replace('],', '],\n')); print(len(L), 'sounds')
