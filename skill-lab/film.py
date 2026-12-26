import sys,base64,subprocess,time,os
from shot import serve,browser
from playwright.sync_api import sync_playwright
part=int(sys.argv[1]); port=8820+part; serve(port); os.makedirs('media',exist_ok=True)
ART={'dark-pixel-grunge':6,'stick-figure':3,'paper-cutout':6,'voxel':12,'cardboard':6,'rubber-hose':6,'felt':6,'whiteboard':6,'retro-pixel':6,'anime':12,'lowpoly-neon':12,'woodblock':4,'blueprint':12,'shadow-puppet':8,'clay':6,'comic':6,'origami':6,'pixelated-3d':12}
FX=dict.fromkeys('fire smoke explosion beam magic-circle portal lightning rain snow mist fireflies grass dissolve shield slash water path-before recast jolt meshoptimizer'.split(),24)
jobs=list({**ART,**FX}.items()); jobs=[j for i,j in enumerate(jobs) if i%2==part]
if len(sys.argv)>2: jobs=[j for j in {**ART,**FX}.items() if j[0] in sys.argv[2:]]
with sync_playwright() as p:
    b=browser(p); pg=b.new_page(); pg.on('pageerror',lambda e:print('E',e)); pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_function('window.names')
    for n,f in jobs:
        t0=time.time(); N=4*f; out=f'media/{n}.mp4'; pr=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-framerate',str(f),'-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','slow','-crf','26','-g',str(f*2),'-movflags','+faststart','-an','/tmp/'+n+'.mp4'],stdin=subprocess.PIPE)
        for i in range(N): pr.stdin.write(base64.b64decode(pg.evaluate('([n,t])=>draw(n,t,800,500)',[n,i/N]).split(',')[1]))
        pr.stdin.close(); assert pr.wait()==0; os.replace('/tmp/'+n+'.mp4',out); print(n,N,round(time.time()-t0,1),os.path.getsize(out)//1024,'KB',flush=True)
print('DONE',flush=True)
