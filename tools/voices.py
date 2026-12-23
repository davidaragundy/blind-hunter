#!/usr/bin/env python3
"""Cuts the story's voice takes into one file a line. python3 tools/voices.py <folder with rows.json and the takes> [ids...]
Every line keeps the name it has in the script (A3, N7, D16). Nothing is cleaned: only cut in the silence, a short fade, and one level a line, so a scream is really louder than talk."""
import json, os, subprocess, sys, numpy as np
src, only, R, out = sys.argv[1], set(sys.argv[2:]), 48000, 'public/assets/sounds/voices/'; os.makedirs(out, exist_ok=True)
rows = json.load(open(src + '/rows.json')); rows.setdefault('cody-1', [{'id': 'C1', 'start': 0, 'end': 99, 'words': ''}]); listing = 'public/assets/sounds/voices.json'; J = json.load(open(listing)) if os.path.exists(listing) else {}
hand = json.load(open('tools/voices.json')); fix, loud = hand['edges'], hand['loud']  # set by hand: edges {"A13": [start, end]}, and how loud a line is (dB, loudest 100 ms): -26 whisper, -17 talk (when not listed), -13 raised, -9 scream
load = lambda p: np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).copy()
def level(x, h=4800): n = max(1, len(x) // h); return 20 * np.log10(np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)).max() + 1e-9) if len(x) > h else -60
for take, L in rows.items():
    x = load(f'{src}/{take}.wav'); w = 7200; e = np.convolve(x ** 2, np.ones(w) / w, 'same')
    def quiet(t):  # the calmest 150 ms close to where the line should end
        if t <= .05: return 0
        if t >= len(x) / R - .3: return len(x)
        a, b = int((t - .45) * R), min(len(x), int((t + .45) * R)); s = np.arange(a, b, 240); d = abs(s / R - t); return int(s[np.argmin(10 * np.log10(e[s] + 1e-9) + d * 14)])
    cuts = [(r['id'], *([int(v * R) for v in fix[r['id']]] if r['id'] in fix else (quiet(r['start']), quiet(min(r['end'], len(x) / R))))) for r in L]
    for id, a, b in cuts:
        if only and id not in only: continue
        s = x[a:b].copy(); k = np.sqrt(np.convolve(s ** 2, np.ones(960) / 960, 'same')); on = np.flatnonzero(k > k.max() * .012); s = s[max(0, on[0] - 1400):min(len(s), on[-1] + 6000)]
        g = loud.get(id, -17) - level(s); g = min(g, -1 - 20 * np.log10(abs(s).max())); s *= 10 ** (g / 20); s[:240] *= np.linspace(0, 1, 240); s[-2880:] *= np.cos(np.linspace(0, np.pi / 2, 2880)) ** 2
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-b:a', '96k', f'{out}{id}.mp3'], input=s.astype(np.float32).tobytes(), check=True)
        J[id] = [{'f': 'voices/' + id, 'len': round(len(s) / R, 4), 'first': round(float(np.argmax(abs(s) >= abs(s).max() * .05)) / R, 4)}]
        print(id, f'{a / R:.2f}-{b / R:.2f}', f'{len(s) / R:.2f}s', f'{level(s):.0f} dB', end=' | ')
json.dump(J, open(listing, 'w'), separators=(',', ':')); print()
