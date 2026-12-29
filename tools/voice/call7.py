"""The whole kidnapping call, from the solo to his car starting. Every sound hangs on a word: see call-cues.md.
python3 call4.py TAKES OUT     TAKES holds ID.raw (48 kHz float mono) and, once recorded, words.json {id: [[seconds, "sentence or word"], ...]}
Writes OUT.wav, OUT-phone.wav and OUT.json (when each line starts and ends, for the captions)."""
import sys, os, json
from call import *
sys.path.insert(0, '/mnt/project-files/sound/call')
from phoneline import line as game
from phone import env, opus, bp

TAKES, OUT = sys.argv[1], sys.argv[2]
C = '/mnt/project-files/sound/call/'
W = json.load(open(TAKES + '/words.json')) if os.path.exists(TAKES + '/words.json') else {}
T = 260
hand, out, near, net = (Bus(T) for _ in range(4))  # at her phone; outside her car; his room; dial tones and rings
cap, marks, missing, bits_ = {}, [], [], {}  # bits_: which seconds of a line were laid where

def phone(x):
    e = env(x, .004, .12); x = x * np.clip((e / .02) ** 1.2, .55, 1); y = game(x); w = env(x, .01, .35)
    y = y * np.clip(w / .09, .12, 2.2) ** .38; return bp(opus(y * .8 / max(1e-6, abs(y).max())), 320, 3350, 3)
def K(n, a=0, b=None): return rd(C + n + '.wav', a, b)
def fade(x, i, o):
    x = x.copy(); i, o = int(i * R), int(o * R); x[:i] *= np.linspace(0, 1, i); x[len(x) - o:] *= np.linspace(1, 0, o); return x
def walk(x, *m):  # metres from the phone, changing while it sounds: quieter and duller, never an echo
    d = np.interp(np.linspace(0, 1, len(x)), np.linspace(0, 1, len(m)), m); g = (.35 / np.maximum(d, .35)) ** .72
    lo = filt(x, 1700, n=1); k = np.clip((d - 1) / 9, 0, .8); return (x * (1 - k) + lo * k) * g
def say(n, t): marks.append((n, round(t, 2))); return t
clips = {i: ends(np.fromfile(f'{TAKES}/{i}.raw', np.float32)) for i in (f[:-4] for f in os.listdir(TAKES) if f.endswith('.raw'))}
# He is losing her by the second: long silences inside a line are shortened to this many seconds, everything else stays as it was played.
GAP = dict(A1=.9, A2=.9, A45=.5, A42=.6, A43=.45, A44=1.1, D61=.7, D53=.7, D59=.7, D55=.6, D3=.9, D57=1.0, N3=.7, N6=.6, N33=.7, N36=.45, N31=.6, N30=.6)
def tighten(i):
    x = clips[i]; h = R // 100; e = np.sqrt((x[:len(x) // h * h].reshape(-1, h) ** 2).mean(1)); q = e < e.max() * .02; keep = np.ones(len(e), bool); k = 0
    while k < len(q):
        if q[k]:
            j = k
            while j < len(q) and q[j]: j += 1
            m = int(GAP[i] * 100)
            if j - k > m and k > 0 and j < len(q): keep[k + m // 2:j - (m - m // 2)] = False
            k = j
        else: k += 1
    if keep.all(): return
    parts, k = [], 0; edges = np.flatnonzero(np.diff(np.r_[0, keep.astype(int), 0])); f = R // 200
    for a, b in zip(edges[::2], edges[1::2]): y = x[a * h:b * h].copy(); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); parts.append(y)
    clips[i] = np.concatenate(parts); left = np.cumsum(keep) / 100; W[i] = [[round(float(left[min(len(left) - 1, max(0, int(t * 100)))]), 2), w] for t, w in W.get(i, [])]
for i in GAP:
    if i in clips: tighten(i)
def dur(i): return len(clips[i]) / R
def at(i, phrase, guess, last=False):
    """Seconds into line i where the phrase is said, moved to where the voice really starts. guess (0 to 1) stands in until there are word times."""
    x = clips[i]; key = lambda s: ''.join(c for c in s.lower() if c.isalnum() or c == ' ').strip()
    hits = [t for t, s in W.get(i, []) if (key(s) + ' ').startswith(key(phrase) + ' ')]
    if not hits: missing.append((i, phrase)); return guess * dur(i)
    t = hits[-1 if last else 0]; h = R // 100; e = np.sqrt((x[:len(x) // h * h].reshape(-1, h) ** 2).mean(1)); on = e > e.max() * .06
    starts = [k / 100 for k in range(3, len(on)) if on[k] and not on[k - 3:k].any()]; near_ = [s for s in starts if abs(s - t) < .35]
    return min(near_, key=lambda s: abs(s - t)) if near_ else t
def put(bus, i, t, l, *m, a=0, b=None):
    x = clips[i][int(a * R):None if b is None else int(b * R)].copy(); x[:240] *= np.linspace(0, 1, 240); x[-480:] *= np.linspace(1, 0, 480); x = db(x, l)
    e = bus.add(t, walk(x, *m) if m else x); bits_.setdefault(i, []).append((t, a, len(x) / R)); s = cap.setdefault(i, [t, e]); s[1] = max(s[1], e); return e
grav = [S('gravel', i) for i in range(9)]; glass = [K(f'glass-step-{i}') for i in range(1, 10)]
def steps(bus, t0, n, gap, m0, m1, kind, l):
    for i in range(n):
        m = m0 + (m1 - m0) * i / max(1, n - 1); t = t0 + i * gap + .06 * rng.random(); bus.add(t, walk(db(kind[i % len(kind)], l + rng.uniform(-2, 2)), m))
        if kind is glass: bus.add(t, walk(db(grav[i % 9], l - 5), m))

# 1. Driving. The solo, the tolls, the bang.
t = put(hand, 'N1', .7, -13)
t = put(hand, 'N2', t + .9, -14); t = put(near, 'D1', t + .3, -17); pop = say('tire', t + .5)
hand.add(0, fade(K('her-car-driving', 0, pop + 2.2), .6, 1.6), -27); hand.add(pop, K('tire-pop'), -5); hand.add(pop + .12, K('phone-handling', 0, 1.3), -17)
hand.add(pop + .5, fade(K('car-stops-on-gravel'), .3, .2), -20); cut = at('N3', 'Flat tire', .6)
e = put(hand, 'N3', pop + .3, -10, b=cut); still = pop + 5.2; hand.add(still - 1.2, fade(K('engine-off-inside', 3.5, 10), .5, 1), -28)
t = put(hand, 'N3', max(e + .1, still + .4), -14, a=cut); t = put(near, 'D2', t + .2, -17)
# 2. Somebody stops. All of it is outside her closed car.
out.add(t - 2.5, fade(K('pickup-arrives', 21, 30), 1.2, .8), -17); t = put(hand, 'N4', t + 3.6, -14); out.add(t + .1, walk(db(K('pickup-door'), -10), 7))
d61 = put(near, 'D61', t + .25, -16); steps(out, t + 1.3, 7, .58, 7, 1.3, grav, -5); a1 = max(d61 + .4, t + 5); t = put(out, 'A1', a1, -1, 1.5, 1.1)
opened = say('she opens her door', t + .1); hand.add(opened, K('car-door-opens-inside'), -15); steps(hand, opened + .8, 2, .55, .9, .7, grav, -17)
t = put(hand, 'N5', opened + .9, -14); steps(out, t - .4, 2, .6, 1.3, .8, grav, -15); t = put(out, 'A2', t + .2, -6, 1, .6)
# 3. He takes her arm.
n6 = t + .15; put(hand, 'N6', n6, -10); grab = say('he grabs her', n6 + at('N6', 'let go', .3) - .25)
for d, s, i, l in [(0, 'jacket', 3, -17), (.8, 'jacketTurn', 1, -18), (1.6, 'jacket', 5, -17), (2.3, 'jacketTurn', 2, -17), (3.1, 'jacketTurn', 0, -16)]:
    if grab + d < cap['N6'][1]: hand.add(grab + d, S(s, i), l)
put(near, 'D53', grab + .5, -11); near.add(grab + 1.2, S('chairScrape', 1), -24)
loose = cap['N6'][1]; hand.add(loose - .3, K('phone-handling'), -17); steps(hand, loose - .1, 3, .3, .5, .4, grav, -14)
shut = say('car door', max(loose + .8, cap['D53'][1] - 1.2)); hand.add(shut, K('car-door-shut'), -8); hand.add(shut + .6, K('car-locks'), -12)
# 4. Locked in. The world outside goes dull until the window breaks.
n33 = shut + 1.0; put(hand, 'N33', n33, -11, a=0); there = n33 + at('N33', "he's right there", .3)
for i, n in enumerate(['door-handle-locked', 'door-handle-locked-2', 'door-handle-locked-3']): hand.add(there + .5 + i * .5, K(n), -17 + i)
cry = n33 + at('N33', "he's crying", .75); out.add(max(there + 1, cry - 1.1), walk(db(clips['A42'][:int(1.1 * R)], -9), .8))
d59 = put(near, 'D59', cap['N33'][1] + .15, -14); out.add(cap['D59'][0] + .8, walk(db(clips['A42'][:int(1.1 * R)], -5), .7)); hand.add(cap['D59'][0] + 2.6, K('door-handle-locked-2'), -17); out.add(cap['D59'][0] + 3.4, K('palm-slides-glass'), -12); key = say('starter', cap['D59'][0] + at('D59', 'start the car', .5) + .75)
hand.add(key, fade(K('her-car-start'), .02, .8), -19); go = max(key + 2.2, cap['D59'][0] + at('D59', 'drive', .9, True) + .35)
say('wheels spin', go); hand.add(go, fade(filt(K('her-car-revs'), 1400), .05, .6), -17); out.add(go + .25, K('wheel-spins'), -4)
n34 = go + 1.3; put(hand, 'N34', n34, -10); hand.add(max(cap['N34'][1] - .8, go + 3.9), fade(K('engine-off-inside', 4, 9), .2, 1), -25)
a45 = cap['N34'][1] - .3; put(out, 'A45', a45, 2, .6); out.add(a45 - .2, K('palm-slides-glass'), -12); out.add(a45 + 1.6, K('palm-slides-glass-2'), -14)
h1 = say('first blow', a45 + at('A45', 'open it', .92, True) + .45); hand.add(h1, K('window-hit-1'), -11)
n36 = h1 + .35; put(hand, 'N36', n36, -9); h2 = say('second blow', n36 + at('N36', "he's hitting the", .3, True) + .75); hand.add(h2, K('window-hit-2'), -9)
put(near, 'D60', h2 + .3, -11)
c1 = say('glass cracks', n36 + at('N36', "it's cracking", .4) - .3); hand.add(c1 - .06, K('window-hit-3'), -8); hand.add(c1, K('window-cracks-1'), -9)
c2 = n36 + at('N36', "it's cracking", .55, True) + .55; hand.add(c2 - .06, K('window-hit-1'), -8); hand.add(c2, K('window-cracks-2'), -8)
sm = say('window goes', max(c2 + .5, n36 + at('N36', 'no', .93, True) + .12)); hand.add(sm, K('window-smash'), -4); hand.add(sm + .02, K('window-shatters-close'), -5); hand.add(sm + .4, K('glass-falls', 0, 1.2), -22)
# 5. Out through the window. The phone falls.
n35 = sm + .45; hair = n35 + at('N35', "he's got my hair", .45); fall = say('phone falls', n35 + at('N35', 'dad daddy', .7, True)); fall = min(max(fall, hair + .6), n35 + dur('N35') - .6)
put(hand, 'N35', n35, -8, b=fall - n35); e = put(hand, 'N35', fall + .03, -4, .7, 1.2, 1.5, a=fall - n35)
hand.add(hair - .1, S('jacketTurn', 0), -15); hand.add(hair + .4, S('jacket', 5), -15); hand.add(fall, K('phone-falls-hard'), -4); hand.add(fall + .28, K('phone-falls'), -9)
hand.add(fall + .5, glass[0], -13); hand.add(fall + .2, K('glass-falls'), -27); put(near, 'D54', max(sm + .7, cap['D60'][1] + .12), -9)
pull = max(e + .1, fall + 1.2); say('dragged past the phone', pull); n30 = pull + .2; e30 = put(hand, 'N30', n30, -4, 1.2, .7, 1.8, 2.8)
for i in range(int((e30 - pull) / .75)): hand.add(pull + i * .75, walk(db(K(f'drag-{i % 5 + 1}'), -16), 1.3 + .35 * i if i > 2 else 1.3 - .3 * i))
steps(hand, pull + .2, 5, .52, 1.7, .7, glass, -17); steps(hand, pull + 2.9, 3, .5, .9, 2.2, glass, -12); steps(hand, pull + 4.4, 14, .6, 2.4, 8, grav, -13)
put(near, 'D55', max(e30 - 2.5, cap['D54'][1] + .3), -12); t = put(hand, 'A42', max(e30 - .4, cap['D55'][0] + 2), -5, 3.2, 4.2); t = put(hand, 'A43', t + .1, -5, 4.4, 5.2)
hand.add(t - .2, walk(db(K('pickup-door', 0, .8), -8), 6)); n31 = t - .2; shutin = at('N31', 'help me', .8, True) + .35; put(hand, 'N31', n31, -3, 5, 6.5, b=shutin)
slam = say('truck door', n31 + shutin); hand.add(slam - .05, walk(db(K('pickup-door-slam'), -5), 6)); hand.add(slam + .05, filt(clips['N31'][int(shutin * R):], 600), -24); put(near, 'D3', slam - .3, -9)
# 6. He comes back over the glass, and everything is close.
b = max(slam + 2.3, cap['D3'][1] - 2.5); steps(hand, b, 7, .62, 6.5, 1.2, grav, -13); steps(hand, b + 4.3, 3, .58, 1.1, .45, glass, -11); p = say('he picks it up', b + 6.1)
hand.add(p, K('phone-from-gravel'), -11); hand.add(p + .35, K('phone-handling', 0, 1.2), -15); u = put(hand, 'A44', p + 1.3, -11) + .3; hand.add(u, K('phone-in-pocket'), -11); end = say('line dies', u + 1.6)
idle = fade(np.concatenate([K('pickup-idle', 0, 19)] * 12), 1.5, .1); i0 = cap['N4'][0]; out.add(i0, walk(db(idle[:int((end - i0) * R)], -10), 8)); out.add(still, np.tile(K('roadside'), 6)[:int((end - still) * R)], -34)
# Closed car: only the low half gets in, and less of it.
n = len(out.o); g = np.interp(np.arange(n) / R, [0, opened + .1, opened + .5, shut, shut + .08, sm, sm + .05, T], [0, 0, 1, 1, 0, 0, 1, 1])
hand.o += out.o * g + filt(out.o, 1150) * .5 * (1 - g)
L = phone(hand.o[:int(end * R)]); hiss = bp(np.random.default_rng(7).standard_normal(len(L)), 350, 2600, 2); L = L + db(hiss, lv(L) - 40); L = np.pad(L, (0, n - len(L)))  # the faint hiss of an open line, so it is never dead while she is there
for a, d in [(fall + 3.4, .09), (fall + 3.56, .05), (p - 1.0, .12)]: drop(L, a, d)
# 7. He calls back.
net.add(end + .45, K('call-lost'), -13); near.add(end + 1.4, S('jacket', 4), -30); r0 = end + 5
for i, f in enumerate([(697, 1209), (770, 1336), (852, 1477)]): net.add(end + 3 + i * .17, tones(f, .08), -20)
rings = [r0 + 6 * i for i in range(3)]
for r in rings: net.add(r, K('ringback', 0, 2), -13)
c = at('D56', 'oh god', .5); e = put(near, 'D56', r0 + 2.2, -13, b=c); gap = next((r + 2.1 for r in rings if r + 2.1 > e), e); put(near, 'D56', gap, -12, a=c)
pick = say('voicemail', max(rings[-1] + 2.6, cap['D56'][1] + .4)); vm = Bus(T); vm.add(pick, tones((90, 180), .06), -24); e = put(vm, 'N32', pick + .5, -14); beep = say('beep', e + .5); net.add(beep, K('voicemail-beep'), -16)
e = put(near, 'D57', beep + .75, -14); hang = say('he hangs up', e + .5); near.add(e + .4, S('jacketTurn', 3), -27); t = put(near, 'D58', hang + .7, -12)
near.add(t + .15, S('key', 0)[:int(1.1 * R)], -22)
for i in range(5): near.add(t + .7 + i * .27, S('boards', i), -23 - i)
near.add(t + 1.9, S('doorOpen', 1), -23); near.add(t + 2.75, S('doorSlam', 0), -17); near.add(t + 3.7, fade(K('his-car-start-drive', 0, 12), .05, 4.5), -17); stop = t + 15.7
# 8. The phone at his right ear, his own voice in his room.
n = int(stop * R); N = bp(opus(net.o[:n]), 300, 3400, 3); M = phone(vm.o[:n]); lvl = lambda x, l: x * 10 ** ((l - lv(x)) / 20)
ph = lvl(L[:n], -12) + lvl(N, -20) + lvl(M, -17); v = near.o[:n]; v = v + fftconvolve(v, room)[:n] * .035; air = db(filt(np.tile(S('airHouse'), 30)[:n], 1200), -52)
o = np.stack([v + filt(ph, 900, n=1) * .17 + air, v + ph + np.roll(air, 9000)], 1); k = int(.6 * R); o[-k:] *= np.linspace(1, 0, k)[:, None]; o *= .89 / abs(o).max()
def save(x, f, ch): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', str(ch), '-i', '-', f], input=x.astype(np.float32).tobytes())
save(o, OUT + '.wav', 2); save(ph, OUT + '-phone.wav', 1)
def curve(x): h = R // 20; m = len(x) // h; e = np.sqrt((x[:m * h].reshape(m, h) ** 2).mean(1)); return [int(q) for q in np.clip(np.sqrt(e / max(1e-9, np.percentile(e, 99.5))) * 100, 0, 100)]
import glob, re
SAID = {q[0]: re.sub(r'\s*<[^>]+>\s*', ' ', q[2]).strip().replace('Dreema', 'Drema').replace("'", '’') for f in glob.glob('/mnt/project-files/voice-auditions/gemini/new-story-4/*.txt') for q in (l.rstrip('\n').split(' || ') for l in open(f)) if len(q) == 3}
from phrases import phrases
from concurrent.futures import ThreadPoolExecutor
import base64, hashlib, time
def hear(i):  # exact word times of the line as it is in the mix, asked once
    x = clips[i]; f = os.path.expanduser(f'~/w/heard-{hashlib.md5(x.tobytes()).hexdigest()[:12]}.json')
    if os.path.exists(f): return [tuple(q) for q in json.load(open(f))]
    m = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-ar', '24000', '-b:a', '96k', '-f', 'mp3', '-'], input=x.astype(np.float32).tobytes(), capture_output=True).stdout
    body = json.dumps({"contents": [{"role": "user", "parts": [{"inlineData": {"mimeType": "audio/mpeg", "data": base64.b64encode(m).decode()}}]}], "generationConfig": {"audioTranscriptionConfig": {"diarization": True, "wordTimestamp": True}}})
    for k in range(12):
        r = subprocess.run(['curl', '-sS', '-m', '60', '-H', 'content-type: application/json', '-d', '@-', 'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent' % ('gemini-transcribe-1', 'gemini-3.5-transcribe')[k % 2]], input=body, capture_output=True, text=True).stdout
        try: w = [(float(v['startOffset'][:-1]) if 'startOffset' in v else 0., v['word']) for p in json.loads(r)['candidates'][0]['content']['parts'] for v in p.get('audioTranscription', {}).get('words', [])]
        except Exception: w = []
        w = [(t + j * .12, v) for t, q in w for j, v in enumerate(q.split())]
        if w: json.dump(w, open(f, 'w')); return w
        time.sleep(8)
    print('not heard', i); return []
def captions():
    with ThreadPoolExecutor(4) as p: H = dict(zip(cap, p.map(hear, cap)))
    r = []
    for i in sorted(cap, key=lambda q: cap[q][0]):
        g = lambda t: next((t0 + t - a0 for t0, a0, d in bits_[i] if a0 - .02 <= t < a0 + d), None)
        for a, b, w in phrases(re.sub(r'\s+', ' ', SAID[i]), H[i], clips[i], R):
            s0 = g(a); s1 = g(b) or (s0 and s0 + b - a)
            if s0 is not None: r.append([round(s0, 2), round(min(s1, cap[i][1]), 2), w, i])
            else: print('outside the mix', i, w)
    return sorted(r, key=lambda q: q[0])
json.dump({'her': curve(ph), 'him': curve(near.o[:n]), 'per_second': 20, 'says': captions(), 'events': {'answered': 0, 'lost': round(end, 2), 'dials': round(end + 3, 2), 'voicemail': round(pick, 2), 'beep': round(beep, 2), 'hangs_up': round(hang, 2)}}, open(OUT + '-waves.json', 'w'), ensure_ascii=False)  # 0 to 100, to draw the call
json.dump({'length': round(stop, 2), 'lines': {i: [round(a, 2), round(b, 2)] for i, (a, b) in sorted(cap.items(), key=lambda q: q[1][0])}, 'marks': marks}, open(OUT + '.json', 'w'), indent=1)
print(round(stop, 1), marks); print(' '.join(f'{i}:{a:.1f}-{b:.1f}' for i, (a, b) in sorted(cap.items(), key=lambda q: q[1][0]))); print('no word time yet:', len(missing))
