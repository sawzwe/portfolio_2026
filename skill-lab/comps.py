import wave,numpy as np,base64,sys
from playwright.sync_api import sync_playwright
b64=lambda f:'data:image/'+('png' if f.endswith('png') else 'jpeg')+';base64,'+base64.b64encode(open(f,'rb').read()).decode()
def peaks(f,n):
    w=wave.open(f); a=np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(float); a=a.reshape(-1,w.getnchannels()).mean(1)/32768; d=len(a)/w.getframerate(); k=np.array_split(np.abs(a),n); return [float(x.max()) for x in k],d
def wav(f,full,title,note):
    d=wave.open(f); dur=d.getnframes()/d.getframerate(); n=int(150*dur/full); p,_=peaks(f,n); W=860
    r=''.join(f'<rect x="{50+i*W/150:.1f}" y="{300-max(2,v*380):.1f}" width="3.6" height="{max(4,v*760):.1f}" rx="1.8" fill="{"#0f6b4a" if v>.03 else "#d7a08f"}"/>' for i,v in enumerate(p))
    tick=''.join(f'<text x="{50+s*W/full}" y="505" font-size="17" fill="#7d8a82" text-anchor="middle">{s}s</text>' for s in range(0,int(full)+1,5))
    return f'<svg width=960 height=600 style="background:#f4f6f3;font-family:Inter"><text x=50 y=82 font-size=34 font-weight=700 fill="#101512">{title}</text><text x=50 y=114 font-size=20 fill="#5d6962">{note}</text><line x1=50 x2=910 y1=478 y2=478 stroke="#cfd8d0"/>{r}{tick}</svg>'
A,B='out/talk.wav','out/talk_cut.wav'; _,da=peaks(A,10); _,db=peaks(B,10)
chk='background:conic-gradient(#fff 25%,#dfe5de 0 50%,#fff 0 75%,#dfe5de 0) 0 0/40px 40px'
pages={'autoeditor-before':wav(A,da,f'{da:.1f} seconds','Test voice track with 7 pauses'),'auto-editor':wav(B,da,f'{db:.1f} seconds','Pauses cut by Auto-Editor, margin 0.12 s'),
 'imgly-before':f'<div style="width:960px;height:600px;background:#fff url({b64("shots/cart.png")}) center/cover"></div>','imgly':f'<div style="width:960px;height:600px;{chk}"><div style="width:960px;height:600px;background:url({b64("out/cut.png")}) center/cover"></div></div>',
 'upscale-before':f'<img src="{b64("out/small.png")}" style="width:960px;height:600px;display:block">','upscaler':f'<img src="{b64("out/up.png")}" style="width:960px;height:600px;display:block">'}
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':960,'height':600})
    for k,h in pages.items(): pg.set_content(f'<body style="margin:0">{h}'); pg.wait_for_timeout(250); pg.screenshot(path=f'shots/{k}.jpg',type='jpeg',quality=95)
print(da,db)
