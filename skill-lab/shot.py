import sys,base64,time,http.server,threading,functools,os
from playwright.sync_api import sync_playwright
import os
ROOT=os.path.dirname(os.path.abspath(__file__)); os.chdir(ROOT)
os.makedirs(ROOT+'/shots',exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
def serve(port):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),functools.partial(H,directory=ROOT)); threading.Thread(target=s.serve_forever,daemon=True).start()
def browser(p): return p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
if __name__=='__main__':
    port=int(sys.argv[1]); serve(port)
    with sync_playwright() as p:
        b=browser(p); pg=b.new_page(); pg.on('console',lambda m:print('  C',m.text[:400]) if m.type in('error',) and 'GPU stall' not in m.text else None); pg.on('pageerror',lambda e:print('  E',e)); pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_function('window.names')
        names=sys.argv[2:] or pg.evaluate('names')
        for n in names:
            t=time.time(); n,_,at=n.partition('@'); d=pg.evaluate('([n,t])=>draw(n,t,960,600)',[n,float(at or .86)]); open(f'{ROOT}/shots/{n}.jpg','wb').write(base64.b64decode(d.split(',')[1])); print(n,round(time.time()-t,1))
