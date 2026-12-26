import sys,os,subprocess; ROOT=os.path.dirname(os.path.abspath(__file__)); os.chdir(ROOT); sys.path.insert(0,'cat')
from rows import rows
from PIL import Image
OUT=ROOT+'/../public/skills'; os.makedirs(OUT,exist_ok=True)
AT={'explosion':.24,'lightning':.61,'dissolve':.12,'slash':.64,'recast':.6,'path-before':.6,'jolt':.5,'fire':.4}
stills,loops=set(),set()
for r in rows:
    for s in r['samples']:
        stills|={s['before'],s['after']}
        if s['video']: loops.add(s['after'])
need=[f'{n}@{AT[n]}' if n in AT else n for n in sorted(stills) if n not in('blender','relief','relief-before','imgly','imgly-before','upscaler','upscale-before','autoeditor-before','auto-editor','hyperframes')]
if '--render' in sys.argv: subprocess.run(['python3','shot.py','8840',*need],check=True,stdout=subprocess.DEVNULL)
for n in stills:
    im=Image.open(f'shots/{n}.jpg').convert('RGB'); assert im.size==(960,600),(n,im.size); im.save(f'{OUT}/{n}.webp',quality=80,method=6)
for n in loops:
    src=ROOT+'/media/hyperframes.mp4' if n=='hyperframes' else f'media/{n}.mp4'; crf=30
    while True:
        subprocess.run(['ffmpeg','-y','-loglevel','error','-i',src,'-vf','scale=640:400:flags=lanczos','-c:v','libx264','-preset','slow','-crf',str(crf),'-pix_fmt','yuv420p','-movflags','+faststart','-an',f'{OUT}/{n}.mp4'],check=True)
        if os.path.getsize(f'{OUT}/{n}.mp4')<300_000 or crf>=38: break
        crf+=3
files=os.listdir(OUT); print(len(files),sum(os.path.getsize(f'{OUT}/{f}') for f in files)/1e6,'MB', sorted((os.path.getsize(f'{OUT}/{f}')//1000,f) for f in files)[-6:])
import json
M=lambda s:{'subject':s['subject'],'before':f"/skills/{s['before']}.webp",'after':f"/skills/{s['after']}.webp",'video':f"/skills/{s['after']}.mp4" if s['video'] else None,'made_with':s['made'],'note':s['note']}
json.dump([{**r,'sort':(i+1)*10,'samples':[M(s) for s in r['samples']]} for i,r in enumerate(rows)],open(ROOT+'/../server/data/skill-rows.json','w'),ensure_ascii=False,indent=1)
