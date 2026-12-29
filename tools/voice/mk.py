# mk.py OUT id=direction... from stdin "id || direction"; the words come from new-story-4
import sys,glob
W={};G='/mnt/project-files/voice-auditions/gemini/'
for f in glob.glob(G+'new-story-4/*.txt'):
    for l in open(f):
        q=l.rstrip('\n').split(' || ')
        if len(q)==3:W[q[0]]=q[2]
o=''
for l in sys.stdin:
    if ' || ' in l:i,d=l.rstrip('\n').split(' || ');o+=f'{i} || {d} || {W[i]}\n'
open(G+f'drama/{sys.argv[1]}.txt','w').write(o)
