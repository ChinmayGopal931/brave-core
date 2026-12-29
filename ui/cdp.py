# Tiny DevTools-protocol helper, runs inside the container.
import json, sys, time, base64, urllib.request
import websocket
class Page:
    def __init__(self, port, url=None, match=None):
        self.port=port
        if url:
            req=urllib.request.Request(f'http://127.0.0.1:{port}/json/new?{url}',method='PUT')
            t=json.load(urllib.request.urlopen(req))
        else:
            ts=json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json/list'))
            t=[x for x in ts if x['type']=='page' and match in x['url']][0]
        self.t=t
        self.ws=websocket.create_connection(t['webSocketDebuggerUrl'],timeout=30,suppress_origin=True)
        self.i=0
        self.cmd('Page.enable'); self.cmd('Runtime.enable')
    def cmd(self,m,**p):
        self.i+=1; i=self.i
        self.ws.send(json.dumps({'id':i,'method':m,'params':p}))
        while True:
            r=json.loads(self.ws.recv())
            if r.get('id')==i:
                if 'error' in r: raise Exception(r['error'])
                return r.get('result')
    def ev(self,js):
        r=self.cmd('Runtime.evaluate',expression=js,returnByValue=True,awaitPromise=True)
        if 'exceptionDetails' in r: return 'EXC '+json.dumps(r['exceptionDetails'].get('exception',{}).get('description',r['exceptionDetails']))[:500]
        return r['result'].get('value')
    def shot(self,p):
        d=self.cmd('Page.captureScreenshot',format='png')['data']; open(p,'wb').write(base64.b64decode(d))
    def click(self,x,y):
        for t in('mousePressed','mouseReleased'): self.cmd('Input.dispatchMouseEvent',type=t,x=x,y=y,button='left',clickCount=1)
    def type(self,s): self.cmd('Input.insertText',text=s)
    def key(self,k,code=None,vk=0):
        for t in('keyDown','keyUp'): self.cmd('Input.dispatchKeyEvent',type=t,key=k,code=code or k,windowsVirtualKeyCode=vk)
# JS helpers that look through shadow roots
JS=r'''
window.__all=function(root,out){out=out||[];const w=(n)=>{for(const e of n.querySelectorAll('*')){out.push(e);if(e.shadowRoot)w(e.shadowRoot)}};w(root||document);return out};
window.__txt=function(e){return ((e.innerText||e.textContent||'')+'').trim().replace(/\s+/g,' ')};
window.__find=function(sel,re){return __all().filter(e=>e.matches&&e.matches(sel)&&(!re||new RegExp(re,'i').test(__txt(e)+' '+(e.getAttribute('aria-label')||'')+' '+(e.getAttribute('placeholder')||''))))};
window.__box=function(e){e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width,r.height]};
window.__dump=function(){return __all().filter(e=>/^(BUTTON|A|INPUT|TEXTAREA|LEO-BUTTON|LEO-INPUT|LEO-CHECKBOX|LEO-DROPDOWN|LEO-OPTION|LEO-RADIOBUTTON|LEO-SEGMENTEDCONTROLITEM|LEO-TEXTAREA|H1|H2|LABEL)$/.test(e.tagName)).map(e=>{const r=e.getBoundingClientRect();return e.tagName+' ['+__txt(e).slice(0,70)+'] '+(e.getAttribute('type')||'')+' ph='+(e.getAttribute('placeholder')||'')+' '+Math.round(r.x)+','+Math.round(r.y)+' '+Math.round(r.width)+'x'+Math.round(r.height)+(e.disabled||e.isDisabled?' DISABLED':'')}).join('\n')};
'''
