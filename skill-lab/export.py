import sys,base64,json,time; sys.path.insert(0,'.')
from shot import serve,browser
from playwright.sync_api import sync_playwright
from PIL import Image
serve(8811)
with sync_playwright() as p:
    b=browser(p); pg=b.new_page(); pg.on('pageerror',lambda e:print('E',e)); pg.goto('http://127.0.0.1:8811/index.html'); pg.wait_for_function('window.names')
    d=lambda n,t=.86,w=960,h=600: open(f'shots/{n}.jpg','wb').write(base64.b64decode(pg.evaluate('([n,t,w,h])=>draw(n,t,w,h)',[n,t,w,h]).split(',')[1]))
    d('metal'); d('metal-before'); d('lit',.86,1920,1200); Image.open('shots/lit.jpg').save('shots/lit-big.png'); d('lit')
    g=pg.evaluate("glb('lit')"); open('out/world.glb','wb').write(base64.b64decode(g)); print('glb',len(g)*3//4)
    for k in('raw','eroded'): json.dump(pg.evaluate("k=>heights(k)",k),open(f'out/{k}.json','w'))
    im=Image.open('shots/lit-big.png').convert('RGB'); c=im.crop((520,960,1040,1200)); c.save('shots/cart.png')
    s=im.crop((60,560,700,960)).resize((160,100),Image.LANCZOS); s.save('out/small.png')
    pg2=b.new_page(); pg2.on('console',lambda m:print('U',m.text[:200])); pg2.goto('http://127.0.0.1:8811/up.html'); t=time.time(); r=pg2.evaluate("up('/out/small.png')"); open('out/up.png','wb').write(base64.b64decode(r.split(',')[1])); print('up',Image.open('out/up.png').size,round(time.time()-t))
