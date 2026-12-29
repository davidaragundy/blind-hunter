# How the voices were recorded

Every spoken line is Google `gemini-3.8-flash-tts`. One text file is one take of a whole scene, so that each person stays one person.

- `drama/`: the scenes recorded with stronger acting (directions and words). `words/`: the words of every line.
- `mk.py` writes a scene file, `say3.py OUT SCRIPT` records it, `scene2.py SCENE TAKE.wav` cuts it into lines, `hear.py` transcribes them, `voiced.py` finds whispering, `put.py` copies them into the game and writes `voices.json`, `caps.py` writes what is said into the captions in the code. `call7.py` mixes the opening call.
- The scripts keep the absolute paths of the machine they ran on (`/mnt/project-files`, `/root/w`); change those first. The uncut recordings are not in this repository, only the finished lines in `public/assets/sounds/voices`.
- The API key goes in the header `x-goog-api-key`; none is stored here. The designed voices belong to the Google project of the key they were made with. Another key has to design them again.

People: Eric is 46 (slowed 5 %), Kayla 20, Arlie 82, Randy 57, Deputy Bragg 29, Cody 22, Lindsey 32. All are plain Americans. Voices must match their age. No whispering, except in a rare dramatic moment. Loudest tenth of a second: whisper -26 dB, talk -17, raised -13, scream -9. Files are dry, mono and never denoised.

## Unfinished

- `drama/patch-1.txt` was never recorded, because the free daily limit refused it: J15 A96 A97 A32 A37 A85 D102 D143 D19 R18 R48. All of them have an earlier take in the game.
- Weak or not quite clear, worth another take: R51 R52 R29 D13 D86 A36 N63 D88.
- Kayla's grief, the stove, the dispatcher, Cody and the opening call were not redone with the stronger directions.
- D149 (at the graves) is recorded, but nothing plays it yet.
- The takes were checked by transcription and measurement, not judged by ear.
